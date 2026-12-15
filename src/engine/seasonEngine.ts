import type {
  Club,
  ClubRecords,
  CupCompetition,
  Fixture,
  HeadToHeadRecord,
  League,
  ManagerNotification,
  ManagerPressPrompt,
  Player,
  PlayerSeasonStats,
  StandingRow,
  UserMatchPerformance,
  WorldState,
} from '../types/game';
import {
  buildAllDomesticCups,
  buildAllUefaCups,
  buildClubWorldCup,
  buildInternationalFixtures,
  buildLeagueFixtures,
  buildPreseasonFixtures,
  buildWorldCup,
  ensureNationalTeams,
  generateBoardObjective,
  getNationalTeamId,
  isClubWorldCupYear,
  isWorldCupYear,
  SEASON_SCHEDULE,
} from '../data/worldGenerator';
import {
  SEASON_TOTAL_DAYS,
  calculateMarketValue,
  calculateOvr,
  calculateWeeklyWage,
  clamp,
  getDayFromWeek,
  getPopularityCapForClub,
  getPositionalDepth,
  getSeasonMonthFromDay,
  isTransferCooldownActive,
  isTransferWindowOpenOnDay,
  pick,
  randInt,
  shuffle,
  sortStandings,
  summarizeDetailedAttributes,
  uid,
} from '../utils/helpers';
import { quickSimFixture } from './matchEngine';
import { executeTransferMove, generateTransferOffers, getLeagueOvrCap } from './playerProgression';
import {
  generateIncomingTransferOffers,
  generateManagerJobOffers,
  getClubPopularity,
  getCoachDepartmentMultiplier,
  getTrainingFocusAttributeWeights,
  processMonthlySquadTraining,
  processMonthlyYouthReports,
  processWeeklyClubFinances,
} from './managerEngine';
import {
  getActiveSponsorIds,
  getDerbyInfo,
  getInitialStockPrices,
  getOwnedShopTotals,
  SPONSOR_DEALS,
  STOCK_LIST,
} from '../data/careerExtras';

function updateStandingRow(row: StandingRow, gf: number, ga: number): StandingRow {
  const won = gf > ga ? 1 : 0;
  const drawn = gf === ga ? 1 : 0;
  const lost = gf < ga ? 1 : 0;
  const pts = won * 3 + drawn;
  const res: 'W' | 'D' | 'L' = won ? 'W' : drawn ? 'D' : 'L';
  return {
    ...row,
    played: row.played + 1,
    won: row.won + won,
    drawn: row.drawn + drawn,
    lost: row.lost + lost,
    gf: row.gf + gf,
    ga: row.ga + ga,
    pts: row.pts + pts,
    form: [...row.form.slice(-4), res],
  };
}

export function getUserFixtureForWeek(world: WorldState, week = world.currentWeek): Fixture | null {
  return getUserFixtureForDay(world, world.currentDay ?? getDayFromWeek(week));
}

export function getUserFixtureForDay(
  world: WorldState,
  day = world.currentDay ?? getDayFromWeek(world.currentWeek)
): Fixture | null {
  const isManager = world.mode === 'MANAGER';
  const userPlayer = isManager ? undefined : world.players[world.career.playerId];
  const userClubId = isManager ? world.managerCareer?.clubId : userPlayer?.clubId;
  if (!userClubId) return null;

  const isTargetDay = (fx: Fixture) =>
    (fx.day ?? getDayFromWeek(fx.week)) === day &&
    (fx.homeClubId === userClubId || fx.awayClubId === userClubId);

  if (world.preseasonFixtures) {
    const pre = world.preseasonFixtures.find(isTargetDay);
    if (pre) return pre;
  }

  for (const league of world.leagues) {
    const f = league.fixtures.find(isTargetDay);
    if (f) return f;
  }

  const domCups = world.domesticCups ?? [world.domesticCup];
  for (const cup of domCups) {
    for (const round of cup.rounds) {
      const f = round.fixtures.find(isTargetDay);
      if (f) return f;
    }
  }

  const contCups = world.continentalCups ?? [world.continentalCup];
  for (const cup of contCups) {
    if (cup.leaguePhase) {
      const f = cup.leaguePhase.fixtures.find(isTargetDay);
      if (f) return f;
    }
    if (cup.groups) {
      for (const grp of cup.groups) {
        const f = grp.fixtures.find(isTargetDay);
        if (f) return f;
      }
    }
    for (const round of cup.rounds) {
      const f = round.fixtures.find(isTargetDay);
      if (f) return f;
    }
  }

  if (world.clubWorldCup) {
    if (world.clubWorldCup.groups) {
      for (const grp of world.clubWorldCup.groups) {
        const f = grp.fixtures.find(isTargetDay);
        if (f) return f;
      }
    }
    for (const round of world.clubWorldCup.rounds) {
      const f = round.fixtures.find(isTargetDay);
      if (f) return f;
    }
  }

  // International Duty & World Cup call-up check (Player Mode or Manager Intl)
  const userNatId = isManager
    ? world.managerCareer?.internationalTeamId
    : userPlayer
    ? getNationalTeamId(userPlayer.nationality)
    : undefined;
  if (!userNatId) return null;
  const natTeam = world.clubs[userNatId];
  const isCalledUp = isManager || Boolean(natTeam && userPlayer && userPlayer.ovr >= natTeam.ovr - 8);
  if (isCalledUp) {
    const isIntlDay = (fx: Fixture) =>
      (fx.day ?? getDayFromWeek(fx.week)) === day &&
      (fx.homeClubId === userNatId || fx.awayClubId === userNatId);

    if (world.internationalFixtures) {
      const f = world.internationalFixtures.find(isIntlDay);
      if (f) return f;
    }
    if (world.worldCup) {
      if (world.worldCup.groups) {
        for (const grp of world.worldCup.groups) {
          const f = grp.fixtures.find(isIntlDay);
          if (f) return f;
        }
      }
      for (const round of world.worldCup.rounds) {
        const f = round.fixtures.find(isIntlDay);
        if (f) return f;
      }
    }
  }

  return null;
}

export function getNextUnplayedUserFixture(world: WorldState): Fixture | null {
  const curDay = world.currentDay ?? getDayFromWeek(world.currentWeek);
  const isManager = world.mode === 'MANAGER';
  const userPlayer = isManager ? undefined : world.players[world.career.playerId];
  const userClubId = isManager ? world.managerCareer?.clubId : userPlayer?.clubId;
  if (!userClubId) return null;

  const userNatId = isManager
    ? world.managerCareer?.internationalTeamId
    : userPlayer
    ? getNationalTeamId(userPlayer.nationality)
    : undefined;

  const all: Fixture[] = [
    ...(world.preseasonFixtures ?? []),
    ...world.leagues.flatMap((l) => l.fixtures),
    ...(world.domesticCups ?? [world.domesticCup]).flatMap((c) =>
      c.rounds.flatMap((r) => r.fixtures)
    ),
    ...(world.continentalCups ?? [world.continentalCup]).flatMap((c) => [
      ...(c.leaguePhase?.fixtures ?? []),
      ...(c.groups?.flatMap((g) => g.fixtures) ?? []),
      ...c.rounds.flatMap((r) => r.fixtures),
    ]),
    ...(world.clubWorldCup
      ? [
          ...(world.clubWorldCup.groups?.flatMap((g) => g.fixtures) ?? []),
          ...world.clubWorldCup.rounds.flatMap((r) => r.fixtures),
        ]
      : []),
  ].filter(
    (fx) =>
      !fx.played &&
      (fx.day ?? getDayFromWeek(fx.week)) >= curDay &&
      (fx.homeClubId === userClubId || fx.awayClubId === userClubId)
  );

  if (userNatId) {
    const intlAll = [
      ...(world.internationalFixtures ?? []),
      ...(world.worldCup?.groups?.flatMap((g) => g.fixtures) ?? []),
      ...(world.worldCup?.rounds.flatMap((r) => r.fixtures) ?? []),
    ].filter(
      (fx) =>
        !fx.played &&
        (fx.day ?? getDayFromWeek(fx.week)) >= curDay &&
        (fx.homeClubId === userNatId || fx.awayClubId === userNatId)
    );
    all.push(...intlAll);
  }

  all.sort((a, b) => (a.day ?? getDayFromWeek(a.week)) - (b.day ?? getDayFromWeek(b.week)));
  return all[0] ?? null;
}

function getWinnerId(f: Fixture): string {
  if (f.leg === 2) {
    const aggHome = (f.homeGoals ?? 0) + (f.firstLegAwayGoals ?? 0);
    const aggAway = (f.awayGoals ?? 0) + (f.firstLegHomeGoals ?? 0);
    if (aggHome > aggAway) return f.homeClubId;
    if (aggAway > aggHome) return f.awayClubId;
    return f.penaltyWinnerId ?? f.homeClubId;
  }
  if ((f.homeGoals ?? 0) > (f.awayGoals ?? 0)) return f.homeClubId;
  if ((f.awayGoals ?? 0) > (f.homeGoals ?? 0)) return f.awayClubId;
  return f.penaltyWinnerId ?? f.homeClubId;
}

function pickAiAssister(
  club: Club | undefined,
  players: Record<string, Player>,
  excludePlayerId: string
): Player | null {
  if (!club) return null;
  const candidates = club.playerIds
    .map((id) => players[id])
    .filter((p) => Boolean(p) && !p.isUser && p.id !== excludePlayerId && p.position !== 'GK');
  if (candidates.length === 0) return null;
  const weighted: Player[] = [];
  for (const p of candidates) {
    let w = 2;
    if (p.position === 'CAM' || p.position === 'CM') w = 10;
    else if (p.position === 'LW' || p.position === 'RW' || p.position === 'LM' || p.position === 'RM') w = 8;
    else if (p.position === 'LB' || p.position === 'RB' || p.position === 'ST') w = 5;
    else if (p.position === 'CDM') w = 4;
    for (let i = 0; i < w; i++) weighted.push(p);
  }
  return weighted.length > 0 ? pick(weighted) : candidates[0];
}

function applyFixtureResultToPlayers(world: WorldState, f: Fixture, userPerf?: UserMatchPerformance) {
  const players = { ...world.players };
  if (f.goalScorers) {
    for (const gs of f.goalScorers) {
      const p = players[gs.playerId];
      if (p && !p.isUser) {
        players[gs.playerId] = { ...p, seasonGoals: p.seasonGoals + 1 };
      }
      // Credit an AI teammate with an assist on ~75% of goals
      if (Math.random() < 0.75) {
        const assister = pickAiAssister(world.clubs[gs.clubId], players, gs.playerId);
        if (assister) {
          players[assister.id] = { ...players[assister.id], seasonAssists: players[assister.id].seasonAssists + 1 };
        }
      }
    }
  }

  // Update AI appearances
  [f.homeClubId, f.awayClubId].forEach((cid) => {
    const club = world.clubs[cid];
    if (!club) return;
    club.playerIds.forEach((pid) => {
      const p = players[pid];
      if (p && !p.isUser) {
        players[pid] = {
          ...p,
          seasonApps: p.seasonApps + 1,
          seasonRatingSum: p.seasonRatingSum + randInt(60, 78) / 10,
        };
      }
    });
  });

  // Update user if user's club or national team played
  const userPlayer = players[world.career.playerId];
  const userNatId = userPlayer ? getNationalTeamId(userPlayer.nationality) : '';
  const isIntl = f.competitionType === 'INTERNATIONAL' || f.competitionType === 'WORLD_CUP';
  const userInMatch =
    userPlayer &&
    (isIntl
      ? f.homeClubId === userNatId || f.awayClubId === userNatId
      : f.homeClubId === userPlayer.clubId || f.awayClubId === userPlayer.clubId);
  let career = { ...world.career };

  if (userInMatch && userPlayer) {
    const isInjured = (career.injuredWeeks ?? 0) > 0;
    const isSuspended = (career.suspendedMatches ?? 0) > 0;

    let goals = 0;
    let assists = 0;
    let rating = 6.5;
    let played = !isInjured && !isSuspended;
    let yellowCards = 0;
    let redCard = false;

    if (!played) {
      if (isSuspended && !isInjured) {
        career = {
          ...career,
          suspendedMatches: Math.max(0, (career.suspendedMatches ?? 0) - 1),
        };
      }
    } else if (userPerf) {
      played = userPerf.minutesPlayed > 0;
      goals = userPerf.goals;
      assists = userPerf.assists;
      rating = userPerf.rating;
      yellowCards = userPerf.yellowCards;
      redCard = userPerf.redCard;
    } else {
      // Quick sim user contribution: trust, recent form, depth order, and transfer request affect playing time
      const userClubObj = world.clubs[userPlayer.clubId];
      const depth = getPositionalDepth(players, userClubObj, userPlayer);
      const depthMod =
        depth.depthRank === 1 ? 0.15 : depth.depthRank === 2 ? -0.15 : -0.32;
      const prevRatings = career.recentRatings ?? [];
      const recentAvg =
        prevRatings.length > 0
          ? prevRatings.reduce((sum, r) => sum + r, 0) / prevRatings.length
          : 6.6;
      const playChance = clamp(
        0.4 +
          (career.managerTrust - 45) * 0.011 +
          (recentAvg - 6.6) * 0.12 +
          depthMod +
          (career.transferRequested ? -0.12 : 0),
        0.08,
        0.97
      );
      played = Math.random() < playChance;
      if (played) {
        goals = f.goalScorers?.filter((g) => g.playerId === userPlayer.id).length ?? 0;
        assists = Math.random() < (userPlayer.attributes.pas - 50) * 0.008 ? 1 : 0;
        rating = clamp(Number((6.2 + goals * 0.9 + assists * 0.5 + randInt(-4, 7) * 0.1).toFixed(1)), 5.0, 9.8);
        yellowCards = Math.random() < 0.11 ? 1 : 0;
        redCard = Math.random() < 0.012;
      }
    }

    if (played) {
      const isMotm = rating >= 8.3;
      const homeClub = world.clubs[f.homeClubId];
      const awayClub = world.clubs[f.awayClubId];
      const derby =
        homeClub && awayClub
          ? getDerbyInfo(
              homeClub.name,
              awayClub.name,
              homeClub.ovr,
              awayClub.ovr,
              homeClub.leagueId === awayClub.leagueId
            )
          : { isDerby: false };

      const postMatchStamina = userPerf
        ? clamp(Math.round(userPerf.stamina), 15, 100)
        : clamp((userPlayer.stamina ?? 100) - randInt(28, 38), 25, 100);
      players[userPlayer.id] = {
        ...userPlayer,
        stamina: postMatchStamina,
        seasonApps: userPlayer.seasonApps + 1,
        seasonGoals: userPlayer.seasonGoals + goals,
        seasonAssists: userPlayer.seasonAssists + assists,
        seasonRatingSum: userPlayer.seasonRatingSum + rating,
        seasonMotm: userPlayer.seasonMotm + (isMotm ? 1 : 0),
      };

      const xpGain = Math.round(
        (18 + rating * 4 + goals * 18 + assists * 12 + (isMotm ? 20 : 0)) *
          (userPlayer.developmentRate ?? 1.0) *
          (derby.isDerby ? 1.3 : 1.0)
      );
      let newXp = career.xp + xpGain;
      let newSkillPoints = career.skillPoints;
      let newXpToNext = career.xpToNext;
      while (newXp >= newXpToNext) {
        newXp -= newXpToNext;
        newSkillPoints += 1;
        newXpToNext = Math.round(newXpToNext * 1.15);
      }

      const recentRatings = [...(career.recentRatings ?? []), rating].slice(-5);
      const recentAvg = recentRatings.reduce((sum, r) => sum + r, 0) / recentRatings.length;
      const matchTrustDelta =
        rating >= 8.0 ? 3 : rating >= 7.2 ? 2 : rating >= 6.5 ? 1 : rating >= 6.0 ? -1 : -3;
      const formTrustDelta =
        recentRatings.length >= 3
          ? recentAvg >= 7.5
            ? 1
            : recentAvg < 6.3
            ? -2
            : 0
          : 0;
      const userClubObj = world.clubs[userPlayer.clubId];
      const depth = getPositionalDepth(players, userClubObj, userPlayer);
      const depthTrustMod = depth.depthRank === 1 ? 1 : depth.depthRank >= 3 ? -1 : 0;
      const trustDelta = matchTrustDelta + formTrustDelta + depthTrustMod;
      const popDelta = goals * 2 + assists + (isMotm ? 3 : 0) + (derby.isDerby ? 2 : 0);
      const activeIds = new Set(getActiveSponsorIds(career));
      const sponsorMatchBonus = SPONSOR_DEALS.filter((s) => activeIds.has(s.id)).reduce(
        (sum, deal) => sum + goals * deal.goalBonus + assists * deal.assistBonus,
        0
      );

      // Card suspensions (instant red card or 3rd yellow card)
      const prevYellows = career.seasonYellowCards ?? 0;
      const nextYellows = prevYellows + yellowCards;
      const hitYellowLimit = Math.floor(nextYellows / 3) > Math.floor(prevYellows / 3);
      const addedBan = (redCard ? 1 : 0) + (hitYellowLimit ? 1 : 0);

      // Fatigue & smooth age-based match injury check (gradual curve across every year)
      const baseInjuryChance = postMatchStamina < 25 ? 0.1 : 0.01;
      const ageInjuryMult =
        userPlayer.age <= 20
          ? 1.5 + Math.max(0, 20 - userPlayer.age) * 0.05 // 15yo: 1.75x -> 20yo: 1.50x
          : userPlayer.age <= 25
          ? 1.5 - ((userPlayer.age - 20) / 3) * 0.5 // 20yo: 1.50x -> 23yo: 1.00x
          : userPlayer.age <= 30
          ? 1.0
          : 1.0 + (userPlayer.age - 30) * 0.1; // 31yo: 1.1x -> 35yo: 1.50x -> 40yo: 2.0x
      const injuryChance = baseInjuryChance * ageInjuryMult;
      const gotInjured = Math.random() < injuryChance;
      let newInjuryWeeks = career.injuredWeeks ?? 0;
      let newInjuryLabel = career.injuryLabel;
      let careerEndingInjury = false;

      if (gotInjured) {
        const roll = Math.random();
        if (roll < 0.01) {
          // 1% of injuries: Career-ending
          careerEndingInjury = true;
          newInjuryWeeks = 52;
          newInjuryLabel = pick([
            'Career-Ending Knee Trauma',
            'Career-Ending Achilles Rupture',
            'Career-Ending Spinal Injury',
          ]);
        } else if (roll < 0.11) {
          // 10% of injuries: ~1 year out
          newInjuryWeeks = randInt(44, 52);
          newInjuryLabel = pick([
            'ACL Tear (1-Year Layoff)',
            'Achilles Tendon Rupture',
            'Multiple Knee Ligament Tears',
          ]);
        } else if (roll < 0.18) {
          // 7% of injuries: Long-term (13–36 weeks)
          newInjuryWeeks = randInt(13, 36);
          newInjuryLabel = pick([
            'MCL Rupture',
            'Fractured Tibia',
            'Complex Hamstring Tear',
            'Patellar Tendon Surgery',
          ]);
        } else if (roll < 0.30) {
          // 12% of injuries: Medium-term (5–12 weeks)
          newInjuryWeeks = randInt(5, 12);
          newInjuryLabel = pick([
            'Meniscus Tear',
            'Metatarsal Fracture',
            'High Ankle Sprain',
            'Shoulder Dislocation',
          ]);
        } else if (roll < 0.50) {
          // 20% of injuries: Short-term (2–4 weeks)
          newInjuryWeeks = randInt(2, 4);
          newInjuryLabel = pick([
            'Hamstring Strain',
            'Ankle Sprain',
            'Groin Strain',
            'Thigh Contusion',
          ]);
        } else {
          // 50% of injuries: 1 week
          newInjuryWeeks = 1;
          newInjuryLabel = pick([
            'Minor Knock',
            'Calf Tightness',
            'Bruised Shin',
            'Muscle Fatigue',
          ]);
        }
      }

      // Occasional post-match interview prompt
      let pendingInterview = career.pendingInterview ?? null;
      if (!pendingInterview && (isMotm || goals >= 2 || rating < 6.1 || Math.random() < 0.25)) {
        const isPositive = rating >= 7.2 || goals > 0;
        pendingInterview = {
          id: uid('int'),
          context: `${f.competitionName} • Rating ${rating.toFixed(1)}`,
          question: isPositive
            ? `After a strong display (${goals}G, ${assists}A), reporters ask what drove the performance.`
            : `After a frustrating match, reporters press you on the team's tactical approach.`,
          options: isPositive
            ? [
                {
                  id: 'humble',
                  label: 'Credit the teammates & manager',
                  tone: 'Humble',
                  trustDelta: 3,
                  moraleDelta: 2,
                  popDelta: 1,
                  reply: 'The gaffer and teammates loved your team-first attitude.',
                },
                {
                  id: 'confident',
                  label: 'Promise even bigger things ahead',
                  tone: 'Confident',
                  trustDelta: 1,
                  moraleDelta: 3,
                  popDelta: 4,
                  reply: 'Fans ate up your ambition and confidence.',
                },
                {
                  id: 'fiery',
                  label: 'Demand more minutes and higher standards',
                  tone: 'Fiery',
                  trustDelta: -2,
                  moraleDelta: 1,
                  popDelta: 3,
                  reply: 'Supporters liked the fire, though the manager raised an eyebrow.',
                },
              ]
            : [
                {
                  id: 'humble',
                  label: 'Take responsibility and vow to work harder',
                  tone: 'Humble',
                  trustDelta: 3,
                  moraleDelta: 1,
                  popDelta: 2,
                  reply: 'The manager appreciated your accountability.',
                },
                {
                  id: 'confident',
                  label: 'Brush it off as one off-day',
                  tone: 'Confident',
                  trustDelta: 0,
                  moraleDelta: 3,
                  popDelta: 1,
                  reply: 'You kept spirits steady in the dressing room.',
                },
                {
                  id: 'fiery',
                  label: 'Question the tactics publicly',
                  tone: 'Fiery',
                  trustDelta: -5,
                  moraleDelta: -2,
                  popDelta: 2,
                  reply: 'The manager was furious with your public criticism.',
                },
              ],
        };
      }

      // Career Records & Milestones
      const updatedCareerGoals = career.careerGoals + goals;
      const updatedCareerAssists = career.careerAssists + assists;
      const updatedCareerApps = career.careerApps + 1;
      const updatedSeasonGoals = userPlayer.seasonGoals + goals;
      const updatedSeasonAssists = userPlayer.seasonAssists + assists;

      const prevRecords = career.records ?? {
        mostGoalsInSeason: 0,
        mostAssistsInSeason: 0,
        bestMatchRating: 0,
        hatTricks: 0,
        currentScoringStreak: 0,
        bestScoringStreak: 0,
      };
      const nextStreak = goals > 0 ? prevRecords.currentScoringStreak + 1 : 0;
      const nextRecords = {
        mostGoalsInSeason: Math.max(prevRecords.mostGoalsInSeason, updatedSeasonGoals),
        mostAssistsInSeason: Math.max(prevRecords.mostAssistsInSeason, updatedSeasonAssists),
        bestMatchRating: Math.max(prevRecords.bestMatchRating, rating),
        hatTricks: prevRecords.hatTricks + (goals >= 3 ? 1 : 0),
        currentScoringStreak: nextStreak,
        bestScoringStreak: Math.max(prevRecords.bestScoringStreak, nextStreak),
      };

      const achieved = new Set(career.achievedMilestones ?? []);
      let milestoneBonusXp = goals >= 3 ? 50 : 0;
      let milestonePopBonus = goals >= 3 ? 3 : 0;
      const milestoneChecks: [string, boolean][] = [
        ['goals_10', updatedCareerGoals >= 10],
        ['goals_50', updatedCareerGoals >= 50],
        ['goals_100', updatedCareerGoals >= 100],
        ['goals_200', updatedCareerGoals >= 200],
        ['goals_500', updatedCareerGoals >= 500],
        ['assists_25', updatedCareerAssists >= 25],
        ['assists_50', updatedCareerAssists >= 50],
        ['assists_100', updatedCareerAssists >= 100],
        ['apps_50', updatedCareerApps >= 50],
        ['apps_100', updatedCareerApps >= 100],
        ['apps_250', updatedCareerApps >= 250],
        ['apps_500', updatedCareerApps >= 500],
      ];
      for (const [mKey, reached] of milestoneChecks) {
        if (reached && !achieved.has(mKey)) {
          achieved.add(mKey);
          milestoneBonusXp += 60;
          milestonePopBonus += 4;
        }
      }
      newXp += milestoneBonusXp;
      while (newXp >= newXpToNext) {
        newXp -= newXpToNext;
        newSkillPoints += 1;
        newXpToNext = Math.round(newXpToNext * 1.15);
      }

      career = {
        ...career,
        xp: newXp,
        xpToNext: newXpToNext,
        skillPoints: newSkillPoints,
        recentRatings,
        seasonYellowCards: nextYellows,
        suspendedMatches: (career.suspendedMatches ?? 0) + addedBan,
        injuredWeeks: newInjuryWeeks,
        injuryLabel: newInjuryLabel,
        retired: careerEndingInjury ? true : career.retired,
        pendingInterview,
        bankBalance: (career.bankBalance ?? 0) + sponsorMatchBonus,
        managerTrust: clamp(career.managerTrust + trustDelta, 0, 100),
        fanPopularity: clamp(
          career.fanPopularity + popDelta + milestonePopBonus,
          5,
          getPopularityCapForClub(world.leagues, userPlayer.clubId)
        ),
        careerApps: updatedCareerApps,
        careerGoals: updatedCareerGoals,
        careerAssists: updatedCareerAssists,
        intlCaps: (career.intlCaps ?? 0) + (isIntl ? 1 : 0),
        intlGoals: (career.intlGoals ?? 0) + (isIntl ? goals : 0),
        intlAssists: (career.intlAssists ?? 0) + (isIntl ? assists : 0),
        achievedMilestones: Array.from(achieved),
        records: nextRecords,
      };
    }
  }

  return { players, career };
}

function advanceSingleDomesticCup(
  cup: CupCompetition,
  world: WorldState,
  news: WorldState['news']
): CupCompetition {
  const nextCup: CupCompetition = { ...cup, rounds: [...cup.rounds] };
  const latest = nextCup.rounds[nextCup.rounds.length - 1];
  if (!latest || !latest.fixtures.every((f) => f.played)) return nextCup;

  const winners = latest.fixtures.map(getWinnerId);
  if (winners.length === 1 && !nextCup.championId) {
    nextCup.championId = winners[0];
    const champClub = world.clubs[winners[0]];
    if (champClub) {
      news.unshift({
        id: uid('news'),
        week: world.currentWeek,
        season: world.season,
        category: 'CUP',
        headline: `${champClub.name} win the ${nextCup.name}!`,
        body: `${champClub.name} lifted the ${nextCup.name} trophy after a thrilling final!`,
      });
    }
    return nextCup;
  }

  if (winners.length > 1) {
    const nextRoundNum = latest.roundNumber + 1;
    let pool = [...winners];

    // 48-team Preliminary Round: 16 winners join 16 bye clubs from the same country
    if (latest.label === 'Preliminary Round' && pool.length === 16) {
      const playedInR1 = new Set<string>();
      latest.fixtures.forEach((f) => {
        playedInR1.add(f.homeClubId);
        playedInR1.add(f.awayClubId);
      });
      const countryIds = world.leagues
        .filter((l) => !nextCup.country || l.country === nextCup.country)
        .flatMap((l) => l.clubIds);
      const byeTeams = countryIds.filter((id) => !playedInR1.has(id)).slice(0, 16);
      pool = [...pool, ...byeTeams];
    }

    pool = shuffle(pool);
    const labelBySize: Record<number, { label: string; weekIdx: number }> = {
      32: { label: 'Round of 32', weekIdx: 1 },
      16: { label: 'Round of 16', weekIdx: 2 },
      8: { label: 'Quarter-Finals', weekIdx: 3 },
      4: { label: 'Semi-Finals', weekIdx: 4 },
      2: { label: 'Final', weekIdx: 5 },
    };
    const meta = labelBySize[pool.length] ?? { label: `Round ${nextRoundNum}`, weekIdx: Math.min(5, nextRoundNum) };
    const day = SEASON_SCHEDULE.domCupDays[meta.weekIdx] ?? Math.min(SEASON_SCHEDULE.totalDays, (world.currentDay ?? getDayFromWeek(world.currentWeek)) + 28);
    const week = Math.ceil(day / 7);

    const nextFixtures: Fixture[] = [];
    for (let i = 0; i < pool.length; i += 2) {
      if (!pool[i + 1]) break;
      nextFixtures.push({
        id: uid('cupfix'),
        competitionType: 'DOMESTIC_CUP',
        competitionId: nextCup.id,
        competitionName: nextCup.name,
        round: nextRoundNum,
        roundLabel: meta.label,
        day,
        week,
        homeClubId: pool[i],
        awayClubId: pool[i + 1],
        played: false,
      });
    }
    nextCup.currentRound = nextRoundNum;
    nextCup.rounds.push({ roundNumber: nextRoundNum, label: meta.label, fixtures: nextFixtures });
  }

  return nextCup;
}

function advanceSingleContinentalCup(
  cup: CupCompetition,
  world: WorldState,
  news: WorldState['news']
): CupCompetition {
  const nextCup: CupCompetition = { ...cup, rounds: [...cup.rounds] };

  if (nextCup.leaguePhase && nextCup.rounds.length === 0) {
    const allLeagueDone = nextCup.leaguePhase.fixtures.every((f) => f.played);
    if (allLeagueDone) {
      const sorted = sortStandings(nextCup.leaguePhase.standings);
      const playoffTeams = sorted.slice(8, 24).map((s) => s.clubId);
      const playoffFixtures: Fixture[] = [];
      for (let i = 0; i < 8; i++) {
        const highSeed = playoffTeams[i];
        const lowSeed = playoffTeams[15 - i];
        if (!highSeed || !lowSeed) break;
        playoffFixtures.push({
          id: uid('contfix'),
          tieId: uid('tie'),
          leg: 1,
          competitionType: 'CONTINENTAL_CUP',
          competitionId: nextCup.id,
          competitionName: nextCup.name,
          round: 1,
          roundLabel: 'Knockout Play-offs (Leg 1)',
          day: SEASON_SCHEDULE.contPlayoffDay,
          week: SEASON_SCHEDULE.contPlayoffWeek,
          homeClubId: lowSeed,
          awayClubId: highSeed,
          played: false,
        });
      }
      nextCup.currentRound = 1;
      nextCup.rounds.push({ roundNumber: 1, label: 'Knockout Play-offs (Leg 1)', fixtures: playoffFixtures });
    }
    return nextCup;
  }

  if (nextCup.groups && nextCup.rounds.length === 0) {
    const allGroupDone = nextCup.groups.every((g) => g.fixtures.every((f) => f.played));
    if (allGroupDone) {
      const qualifiers: string[] = [];
      nextCup.groups.forEach((g) => {
        const sorted = sortStandings(g.standings);
        qualifiers.push(sorted[0].clubId, sorted[1].clubId);
      });
      const paired = shuffle(qualifiers);
      const qfFixtures: Fixture[] = [];
      for (let i = 0; i < paired.length; i += 2) {
        qfFixtures.push({
          id: uid('contfix'),
          competitionType: 'CONTINENTAL_CUP',
          competitionId: nextCup.id,
          competitionName: nextCup.name,
          round: 1,
          roundLabel: 'Quarter-Finals',
          week: SEASON_SCHEDULE.contQfWeek,
          homeClubId: paired[i],
          awayClubId: paired[i + 1],
          played: false,
        });
      }
      nextCup.rounds.push({ roundNumber: 1, label: 'Quarter-Finals', fixtures: qfFixtures });
    }
    return nextCup;
  }

  if (nextCup.rounds.length > 0) {
    const latestCont = nextCup.rounds[nextCup.rounds.length - 1];
    if (latestCont.fixtures.every((f) => f.played)) {
      // If latest round was Leg 1 of a two-legged tie, generate Leg 2 with reversed home/away
      if (latestCont.label.endsWith('(Leg 1)')) {
        const baseLabel = latestCont.label.replace(' (Leg 1)', '');
        const leg2Day =
          baseLabel === 'Knockout Play-offs'
            ? SEASON_SCHEDULE.contPlayoffLeg2Day
            : baseLabel === 'Round of 16'
            ? SEASON_SCHEDULE.contR16Day
            : baseLabel === 'Quarter-Finals'
            ? SEASON_SCHEDULE.contQfDay
            : SEASON_SCHEDULE.contSfLeg2Day;
        const leg2Week = Math.ceil(leg2Day / 7);
        const nextRoundNum = latestCont.roundNumber + 1;
        const leg2Fixtures: Fixture[] = latestCont.fixtures.map((leg1) => ({
          id: uid('contfix'),
          tieId: leg1.tieId ?? uid('tie'),
          leg: 2,
          firstLegHomeGoals: leg1.homeGoals ?? 0,
          firstLegAwayGoals: leg1.awayGoals ?? 0,
          competitionType: 'CONTINENTAL_CUP',
          competitionId: nextCup.id,
          competitionName: nextCup.name,
          round: nextRoundNum,
          roundLabel: `${baseLabel} (Leg 2)`,
          day: leg2Day,
          week: leg2Week,
          homeClubId: leg1.awayClubId,
          awayClubId: leg1.homeClubId,
          played: false,
        }));
        nextCup.currentRound = nextRoundNum;
        nextCup.rounds.push({
          roundNumber: nextRoundNum,
          label: `${baseLabel} (Leg 2)`,
          fixtures: leg2Fixtures,
        });
        return nextCup;
      }

      const winners = latestCont.fixtures.map(getWinnerId);
      if (winners.length === 1 && !nextCup.championId) {
        nextCup.championId = winners[0];
        const champClub = world.clubs[winners[0]];
        if (champClub) {
          news.unshift({
            id: uid('news'),
            week: world.currentWeek,
            season: world.season,
            category: 'CUP',
            headline: `${champClub.name} are ${nextCup.name} Winners!`,
            body: `${champClub.name} conquered Europe to claim the ${nextCup.name}!`,
          });
        }
      } else if (latestCont.label.startsWith('Knockout Play-offs') && nextCup.leaguePhase) {
        const top8 = sortStandings(nextCup.leaguePhase.standings)
          .slice(0, 8)
          .map((s) => s.clubId);
        const r16Pool = shuffle(winners);
        const nextRoundNum = latestCont.roundNumber + 1;
        const r16Fixtures: Fixture[] = [];
        for (let i = 0; i < 8; i++) {
          if (!top8[i] || !r16Pool[i]) break;
          r16Fixtures.push({
            id: uid('contfix'),
            tieId: uid('tie'),
            leg: 1,
            competitionType: 'CONTINENTAL_CUP',
            competitionId: nextCup.id,
            competitionName: nextCup.name,
            round: nextRoundNum,
            roundLabel: 'Round of 16 (Leg 1)',
            day: SEASON_SCHEDULE.contR16Leg1Day,
            week: Math.ceil(SEASON_SCHEDULE.contR16Leg1Day / 7),
            homeClubId: r16Pool[i],
            awayClubId: top8[i],
            played: false,
          });
        }
        nextCup.currentRound = nextRoundNum;
        nextCup.rounds.push({ roundNumber: nextRoundNum, label: 'Round of 16 (Leg 1)', fixtures: r16Fixtures });
      } else if (winners.length > 1) {
        const nextRoundNum = latestCont.roundNumber + 1;
        const isFinal = winners.length === 2;
        const label =
          winners.length === 8
            ? 'Quarter-Finals (Leg 1)'
            : winners.length === 4
            ? 'Semi-Finals (Leg 1)'
            : 'Final';
        const day =
          winners.length === 8
            ? SEASON_SCHEDULE.contQfLeg1Day
            : winners.length === 4
            ? SEASON_SCHEDULE.contSfDay
            : SEASON_SCHEDULE.contFinalDay;
        const week = Math.ceil(day / 7);
        const nextFixtures: Fixture[] = [];
        for (let i = 0; i < winners.length; i += 2) {
          if (!winners[i + 1]) break;
          nextFixtures.push({
            id: uid('contfix'),
            tieId: isFinal ? undefined : uid('tie'),
            leg: isFinal ? undefined : 1,
            competitionType: 'CONTINENTAL_CUP',
            competitionId: nextCup.id,
            competitionName: nextCup.name,
            round: nextRoundNum,
            roundLabel: label,
            day,
            week,
            homeClubId: winners[i],
            awayClubId: winners[i + 1],
            played: false,
          });
        }
        nextCup.currentRound = nextRoundNum;
        nextCup.rounds.push({ roundNumber: nextRoundNum, label, fixtures: nextFixtures });
      }
    }
  }

  return nextCup;
}

function advanceWorldCup(
  cup: CupCompetition,
  world: WorldState,
  news: WorldState['news']
): CupCompetition {
  const nextCup: CupCompetition = { ...cup, rounds: [...cup.rounds] };
  const compType = cup.type === 'CLUB_WORLD_CUP' ? 'CLUB_WORLD_CUP' : 'WORLD_CUP';

  if (nextCup.groups && nextCup.rounds.length === 0) {
    const allGroupDone = nextCup.groups.every((g) => g.fixtures.every((f) => f.played));
    if (allGroupDone) {
      const sortedGroups = nextCup.groups.map((g) => sortStandings(g.standings));
      const r16Fixtures: Fixture[] = [];
      for (let i = 0; i < 8; i += 2) {
        const g1 = sortedGroups[i];
        const g2 = sortedGroups[i + 1];
        if (!g1 || !g2) break;
        r16Fixtures.push({
          id: uid('tfix'),
          competitionType: compType,
          competitionId: nextCup.id,
          competitionName: nextCup.name,
          round: 1,
          roundLabel: 'Round of 16',
          week: SEASON_SCHEDULE.wcR16Week,
          homeClubId: g1[0].clubId,
          awayClubId: g2[1].clubId,
          played: false,
        });
        r16Fixtures.push({
          id: uid('tfix'),
          competitionType: compType,
          competitionId: nextCup.id,
          competitionName: nextCup.name,
          round: 1,
          roundLabel: 'Round of 16',
          week: SEASON_SCHEDULE.wcR16Week,
          homeClubId: g2[0].clubId,
          awayClubId: g1[1].clubId,
          played: false,
        });
      }
      nextCup.currentRound = 1;
      nextCup.rounds.push({ roundNumber: 1, label: 'Round of 16', fixtures: r16Fixtures });
    }
    return nextCup;
  }

  if (nextCup.rounds.length > 0) {
    const latest = nextCup.rounds[nextCup.rounds.length - 1];
    if (latest.fixtures.every((f) => f.played)) {
      const winners = latest.fixtures.map(getWinnerId);
      if (winners.length === 1 && !nextCup.championId) {
        nextCup.championId = winners[0];
        const champ = world.clubs[winners[0]];
        if (champ) {
          news.unshift({
            id: uid('news'),
            week: world.currentWeek,
            season: world.season,
            category: 'CUP',
            headline: `${champ.name} WIN THE ${world.season} ${nextCup.name.toUpperCase()}!`,
            body: `${champ.name} lifted the ${nextCup.name} trophy after a historic tournament!`,
          });
        }
      } else if (winners.length > 1) {
        const nextRoundNum = latest.roundNumber + 1;
        const label =
          winners.length === 8 ? 'Quarter-Finals' : winners.length === 4 ? 'Semi-Finals' : 'Final';
        const day =
          winners.length === 8
            ? SEASON_SCHEDULE.wcQfDay
            : winners.length === 4
            ? SEASON_SCHEDULE.wcSfDay
            : SEASON_SCHEDULE.wcFinalDay;
        const week = Math.ceil(day / 7);
        const nextFixtures: Fixture[] = [];
        for (let i = 0; i < winners.length; i += 2) {
          if (!winners[i + 1]) break;
          nextFixtures.push({
            id: uid('tfix'),
            competitionType: compType,
            competitionId: nextCup.id,
            competitionName: nextCup.name,
            round: nextRoundNum,
            roundLabel: label,
            day,
            week,
            homeClubId: winners[i],
            awayClubId: winners[i + 1],
            played: false,
          });
        }
        nextCup.currentRound = nextRoundNum;
        nextCup.rounds.push({ roundNumber: nextRoundNum, label, fixtures: nextFixtures });
      }
    }
  }

  return nextCup;
}

function advanceCupRoundsIfReady(world: WorldState): {
  domesticCups: CupCompetition[];
  continentalCups: CupCompetition[];
  news: WorldState['news'];
} {
  const news = [...world.news];
  const domCups = (world.domesticCups ?? [world.domesticCup]).map((c) =>
    advanceSingleDomesticCup(c, world, news)
  );
  const contCups = (world.continentalCups ?? [world.continentalCup]).map((c) =>
    advanceSingleContinentalCup(c, world, news)
  );
  return { domesticCups: domCups, continentalCups: contCups, news };
}

export function advanceDay(
  world: WorldState,
  userPlayedFixture?: Fixture,
  userPerf?: UserMatchPerformance,
  managerPostMatchStamina?: Record<string, number>
): WorldState {
  const curDay = world.currentDay ?? getDayFromWeek(world.currentWeek);
  const totalDays = world.totalDays ?? SEASON_TOTAL_DAYS;
  const isToday = (f: Fixture) => (f.day ?? getDayFromWeek(f.week)) === curDay;

  const cloneCup = (c: CupCompetition): CupCompetition => ({
    ...c,
    rounds: c.rounds.map((r) => ({ ...r, fixtures: [...r.fixtures] })),
    leaguePhase: c.leaguePhase
      ? {
          clubIds: [...c.leaguePhase.clubIds],
          standings: [...c.leaguePhase.standings],
          fixtures: [...c.leaguePhase.fixtures],
        }
      : undefined,
    groups: c.groups?.map((g) => ({
      ...g,
      standings: [...g.standings],
      fixtures: [...g.fixtures],
    })),
  });

  let nextWorld: WorldState = {
    ...world,
    leagues: world.leagues.map((l) => ({
      ...l,
      standings: [...l.standings],
      fixtures: [...l.fixtures],
    })),
    domesticCup: cloneCup(world.domesticCup),
    domesticCups: (world.domesticCups ?? [world.domesticCup]).map(cloneCup),
    continentalCup: cloneCup(world.continentalCup),
    continentalCups: (world.continentalCups ?? [world.continentalCup]).map(cloneCup),
    internationalFixtures: world.internationalFixtures ? [...world.internationalFixtures] : undefined,
    worldCup: world.worldCup ? cloneCup(world.worldCup) : undefined,
    clubWorldCup: world.clubWorldCup ? cloneCup(world.clubWorldCup) : undefined,
  };

  const applyStandingUpdate = (standings: StandingRow[], f: Fixture): StandingRow[] => {
    const hg = f.homeGoals ?? 0;
    const ag = f.awayGoals ?? 0;
    return sortStandings(
      standings.map((row) => {
        if (row.clubId === f.homeClubId) return updateStandingRow(row, hg, ag);
        if (row.clubId === f.awayClubId) return updateStandingRow(row, ag, hg);
        return row;
      })
    );
  };

  const updateRecordsFromFixture = (done: Fixture) => {
    const hg = done.homeGoals ?? 0;
    const ag = done.awayGoals ?? 0;
    const margin = Math.abs(hg - ag);
    const recs = { ...(nextWorld.records ?? {}) };
    if (margin > 0 && (!recs.biggestWin || margin > recs.biggestWin.margin)) {
      const winner = nextWorld.clubs[hg >= ag ? done.homeClubId : done.awayClubId];
      const loser = nextWorld.clubs[hg >= ag ? done.awayClubId : done.homeClubId];
      if (winner && loser) {
        recs.biggestWin = {
          winnerName: winner.name,
          loserName: loser.name,
          score: `${Math.max(hg, ag)}-${Math.min(hg, ag)}`,
          margin,
          season: nextWorld.season,
        };
      }
    }
    for (const g of done.goalScorers ?? []) {
      const scorer = nextWorld.players[g.playerId];
      if (scorer && (!recs.youngestScorer || scorer.age < recs.youngestScorer.age)) {
        recs.youngestScorer = {
          playerName: scorer.name,
          clubName: nextWorld.clubs[g.clubId]?.name ?? 'Club',
          age: scorer.age,
          season: nextWorld.season,
        };
      }
    }
    nextWorld.records = recs;

    // Update Head-to-Head & Club Records for club fixtures
    const homeClubObj = nextWorld.clubs[done.homeClubId];
    const awayClubObj = nextWorld.clubs[done.awayClubId];
    if (homeClubObj && awayClubObj) {
      const [clubAId, clubBId] =
        done.homeClubId < done.awayClubId
          ? [done.homeClubId, done.awayClubId]
          : [done.awayClubId, done.homeClubId];
      const h2hKey = `${clubAId}::${clubBId}`;
      const h2hMap: Record<string, HeadToHeadRecord> = { ...(nextWorld.headToHead ?? {}) };
      const prevH2h = h2hMap[h2hKey] ?? {
        clubAId,
        clubBId,
        aWins: 0,
        bWins: 0,
        draws: 0,
        aGoals: 0,
        bGoals: 0,
      };
      const isHomeA = done.homeClubId === clubAId;
      const aG = isHomeA ? hg : ag;
      const bG = isHomeA ? ag : hg;
      h2hMap[h2hKey] = {
        ...prevH2h,
        aWins: prevH2h.aWins + (aG > bG ? 1 : 0),
        bWins: prevH2h.bWins + (bG > aG ? 1 : 0),
        draws: prevH2h.draws + (aG === bG ? 1 : 0),
        aGoals: prevH2h.aGoals + aG,
        bGoals: prevH2h.bGoals + bG,
        lastScore: `${Math.max(hg, ag)}-${Math.min(hg, ag)}`,
        lastWinnerId: hg > ag ? done.homeClubId : ag > hg ? done.awayClubId : 'DRAW',
        lastSeason: nextWorld.season,
      };
      nextWorld.headToHead = h2hMap;

      // Update Club Records (biggestWin, topScorer, mostApps)
      const clubRecsMap: Record<string, ClubRecords> = { ...(nextWorld.clubRecords ?? {}) };
      const ensureClubRec = (cid: string): ClubRecords => {
        const cur = clubRecsMap[cid] ?? {};
        return {
          ...cur,
          playerTotals: { ...(cur.playerTotals ?? {}) },
        };
      };

      if (margin > 0) {
        const winId = hg > ag ? done.homeClubId : done.awayClubId;
        const loseName = hg > ag ? awayClubObj.name : homeClubObj.name;
        const winRec = ensureClubRec(winId);
        if (!winRec.biggestWin || margin > winRec.biggestWin.margin) {
          winRec.biggestWin = {
            opponentName: loseName,
            score: `${Math.max(hg, ag)}-${Math.min(hg, ag)}`,
            margin,
            season: nextWorld.season,
          };
        }
        clubRecsMap[winId] = winRec;
      }

      // Tally appearances for both clubs
      for (const clubObj of [homeClubObj, awayClubObj]) {
        const rec = ensureClubRec(clubObj.id);
        const totals = rec.playerTotals!;
        for (const pid of clubObj.playerIds) {
          const p = nextWorld.players[pid];
          if (!p) continue;
          if (p.isUser && userPerf && userPerf.minutesPlayed <= 0) continue;
          const prev = totals[pid] ?? {
            playerId: pid,
            playerName: p.name,
            goals: 0,
            assists: 0,
            apps: 0,
          };
          const updatedStat = {
            ...prev,
            playerName: p.name,
            apps: prev.apps + 1,
            assists: prev.assists + (p.isUser && userPerf ? userPerf.assists : 0),
          };
          totals[pid] = updatedStat;
          if (!rec.mostApps || updatedStat.apps > rec.mostApps.apps) {
            rec.mostApps = updatedStat;
          }
          if (!rec.topAssister || updatedStat.assists > rec.topAssister.assists) {
            rec.topAssister = updatedStat;
          }
        }
        clubRecsMap[clubObj.id] = rec;
      }

      // Tally goals from goalScorers
      for (const g of done.goalScorers ?? []) {
        if (!nextWorld.clubs[g.clubId]) continue;
        const rec = ensureClubRec(g.clubId);
        const totals = rec.playerTotals!;
        const pName = nextWorld.players[g.playerId]?.name ?? g.playerName;
        const prev = totals[g.playerId] ?? {
          playerId: g.playerId,
          playerName: pName,
          goals: 0,
          assists: 0,
          apps: 0,
        };
        const updatedStat = {
          ...prev,
          playerName: pName,
          goals: prev.goals + 1,
        };
        totals[g.playerId] = updatedStat;
        if (!rec.topScorer || updatedStat.goals > rec.topScorer.goals) {
          rec.topScorer = updatedStat;
        }
        clubRecsMap[g.clubId] = rec;
      }

      nextWorld.clubRecords = clubRecsMap;
    }
  };

  const processFixture = (f: Fixture): Fixture => {
    if (f.played) return f;
    if (userPlayedFixture && f.id === userPlayedFixture.id) {
      const res = applyFixtureResultToPlayers(nextWorld, userPlayedFixture, userPerf);
      nextWorld.players = res.players;
      nextWorld.career = res.career;
      updateRecordsFromFixture(userPlayedFixture);
      return userPlayedFixture;
    }
    const simmed = quickSimFixture(f, nextWorld);
    const res = applyFixtureResultToPlayers(nextWorld, simmed);
    nextWorld.players = res.players;
    nextWorld.career = res.career;
    updateRecordsFromFixture(simmed);
    return simmed;
  };

  // 1. League fixtures for current week
  nextWorld.leagues = nextWorld.leagues.map((league) => {
    let standings = [...league.standings];
    const fixtures = league.fixtures.map((f) => {
      if (isToday(f) && !f.played) {
        const done = processFixture(f);
        standings = applyStandingUpdate(standings, done);
        return done;
      }
      return f;
    });
    return { ...league, standings, fixtures };
  });

  // 2. Domestic Cup fixtures for current day (all nations)
  nextWorld.domesticCups = (nextWorld.domesticCups ?? [nextWorld.domesticCup]).map((cup) => ({
    ...cup,
    rounds: cup.rounds.map((r) => ({
      ...r,
      fixtures: r.fixtures.map((f) => (isToday(f) && !f.played ? processFixture(f) : f)),
    })),
  }));

  // 3. Continental Cup fixtures for current day (Champions, Europa, Conference)
  nextWorld.continentalCups = (nextWorld.continentalCups ?? [nextWorld.continentalCup]).map((cup) => {
    const updated = { ...cup };
    if (updated.leaguePhase) {
      let standings = [...updated.leaguePhase.standings];
      const fixtures = updated.leaguePhase.fixtures.map((f) => {
        if (isToday(f) && !f.played) {
          const done = processFixture(f);
          standings = applyStandingUpdate(standings, done);
          return done;
        }
        return f;
      });
      updated.leaguePhase = { ...updated.leaguePhase, standings, fixtures };
    }
    if (updated.groups) {
      updated.groups = updated.groups.map((g) => {
        let standings = [...g.standings];
        const fixtures = g.fixtures.map((f) => {
          if (isToday(f) && !f.played) {
            const done = processFixture(f);
            standings = applyStandingUpdate(standings, done);
            return done;
          }
          return f;
        });
        return { ...g, standings, fixtures };
      });
    }
    updated.rounds = updated.rounds.map((r) => ({
      ...r,
      fixtures: r.fixtures.map((f) => (isToday(f) && !f.played ? processFixture(f) : f)),
    }));
    return updated;
  });

  // 4. International Break, Preseason & World Cup fixtures
  if (nextWorld.preseasonFixtures) {
    nextWorld.preseasonFixtures = nextWorld.preseasonFixtures.map((f) => {
      if (!isToday(f) || f.played) return f;
      const done =
        userPlayedFixture && f.id === userPlayedFixture.id
          ? userPlayedFixture
          : quickSimFixture(f, nextWorld);

      // Apply stamina loss to participating clubs & XP to user player in preseason
      const updatedPlayers = { ...nextWorld.players };
      for (const cid of [done.homeClubId, done.awayClubId]) {
        const clubObj = nextWorld.clubs[cid];
        if (!clubObj) continue;
        for (const pid of clubObj.playerIds) {
          const p = updatedPlayers[pid];
          if (!p) continue;
          if (p.isUser) {
            const isInjured = (nextWorld.career.injuredWeeks ?? 0) > 0;
            const isSuspended = (nextWorld.career.suspendedMatches ?? 0) > 0;
            if (!isInjured && !isSuspended) {
              const playedLive = Boolean(userPlayedFixture && f.id === userPlayedFixture.id && userPerf);
              const postStam =
                playedLive && userPerf
                  ? clamp(Math.round(userPerf.stamina), 15, 100)
                  : clamp((p.stamina ?? 100) - randInt(22, 32), 25, 100);
              updatedPlayers[pid] = { ...p, stamina: postStam };

              if (nextWorld.mode !== 'MANAGER') {
                const rating = playedLive && userPerf ? userPerf.rating : randInt(63, 77) / 10;
                const goals = playedLive && userPerf ? userPerf.goals : 0;
                const assists = playedLive && userPerf ? userPerf.assists : 0;
                const xpGain = Math.round(
                  (14 + rating * 3.5 + goals * 14 + assists * 10) * (p.developmentRate ?? 1.0)
                );
                let newXp = nextWorld.career.xp + xpGain;
                let newSkillPoints = nextWorld.career.skillPoints;
                let newXpToNext = nextWorld.career.xpToNext;
                while (newXp >= newXpToNext) {
                  newXp -= newXpToNext;
                  newSkillPoints += 1;
                  newXpToNext = Math.round(newXpToNext * 1.15);
                }
                nextWorld.career = {
                  ...nextWorld.career,
                  xp: newXp,
                  skillPoints: newSkillPoints,
                  xpToNext: newXpToNext,
                };
              }
            }
          } else {
            updatedPlayers[pid] = {
              ...p,
              stamina: clamp((p.stamina ?? 100) - randInt(14, 24), 25, 100),
            };
          }
        }
      }
      nextWorld.players = updatedPlayers;
      return done;
    });

    // Award Preseason Tournament winner after all 3 matchdays (8 clubs, best table score)
    if (
      nextWorld.preseasonFixtures.length > 0 &&
      nextWorld.preseasonFixtures.every((f) => f.played) &&
      nextWorld.preseasonTournamentAwardedSeason !== nextWorld.season
    ) {
      const table = new Map<string, { clubId: string; pts: number; gd: number; gf: number }>();
      for (const f of nextWorld.preseasonFixtures) {
        const hg = f.homeGoals ?? 0;
        const ag = f.awayGoals ?? 0;
        const h = table.get(f.homeClubId) ?? { clubId: f.homeClubId, pts: 0, gd: 0, gf: 0 };
        const a = table.get(f.awayClubId) ?? { clubId: f.awayClubId, pts: 0, gd: 0, gf: 0 };
        h.gf += hg;
        h.gd += hg - ag;
        a.gf += ag;
        a.gd += ag - hg;
        if (hg > ag) h.pts += 3;
        else if (ag > hg) a.pts += 3;
        else {
          h.pts += 1;
          a.pts += 1;
        }
        table.set(f.homeClubId, h);
        table.set(f.awayClubId, a);
      }
      const ranked = [...table.values()].sort(
        (x, y) => y.pts - x.pts || y.gd - x.gd || y.gf - x.gf
      );
      const winnerId = ranked[0]?.clubId;
      const winnerClub = winnerId ? nextWorld.clubs[winnerId] : undefined;
      const tourName = nextWorld.preseasonFixtures[0]?.competitionName ?? 'Pre-Season Tournament';
      nextWorld.preseasonTournamentAwardedSeason = nextWorld.season;

      if (winnerClub) {
        nextWorld.news = [
          {
            id: uid('news'),
            week: nextWorld.currentWeek,
            season: nextWorld.season,
            category: 'CUP',
            headline: `${winnerClub.name} WIN THE ${tourName.toUpperCase()}!`,
            body: `${winnerClub.name} finished top of the 8-club table (${ranked[0].pts} pts) after 3 matches.`,
          },
          ...nextWorld.news.slice(0, 29),
        ];
      }

      if (
        nextWorld.mode === 'MANAGER' &&
        nextWorld.managerCareer &&
        winnerId === nextWorld.managerCareer.clubId
      ) {
        const mgr = nextWorld.managerCareer;
        const prize = mgr.preseasonTourPrize ?? 2000000;
        const mgrClub = nextWorld.clubs[mgr.clubId];
        if (mgrClub) {
          nextWorld.clubs = {
            ...nextWorld.clubs,
            [mgrClub.id]: { ...mgrClub, budget: mgrClub.budget + prize },
          };
        }
        nextWorld.managerCareer = {
          ...mgr,
          seasonPrizeMoney: (mgr.seasonPrizeMoney ?? 0) + prize,
          notifications: [
            {
              id: uid('notif'),
              week: nextWorld.currentWeek,
              season: nextWorld.season,
              category: 'CLUB' as const,
              title: `${tourName} Champions! (+$${prize.toLocaleString()})`,
              body: `You finished 1st out of 8 clubs (${ranked[0].pts} pts) and won the $${prize.toLocaleString()} tournament prize!`,
            },
            ...(mgr.notifications ?? []),
          ].slice(0, 25),
        };
      }
    }
  }
  if (nextWorld.internationalFixtures) {
    nextWorld.internationalFixtures = nextWorld.internationalFixtures.map((f) =>
      isToday(f) && !f.played ? processFixture(f) : f
    );
  }
  const runGroupTournamentWeek = (cup: CupCompetition): CupCompetition => {
    const t = { ...cup };
    if (t.groups) {
      t.groups = t.groups.map((g) => {
        let standings = [...g.standings];
        const fixtures = g.fixtures.map((f) => {
          if (isToday(f) && !f.played) {
            const done = processFixture(f);
            standings = applyStandingUpdate(standings, done);
            return done;
          }
          return f;
        });
        return { ...g, standings, fixtures };
      });
    }
    t.rounds = t.rounds.map((r) => ({
      ...r,
      fixtures: r.fixtures.map((f) => (isToday(f) && !f.played ? processFixture(f) : f)),
    }));
    return t;
  };

  if (nextWorld.worldCup) {
    nextWorld.worldCup = runGroupTournamentWeek(nextWorld.worldCup);
  }
  if (nextWorld.clubWorldCup) {
    nextWorld.clubWorldCup = runGroupTournamentWeek(nextWorld.clubWorldCup);
  }

  // Advance cups if rounds finished
  const prevCupChampCount =
    world.mode === 'MANAGER' && world.managerCareer
      ? [
          ...(nextWorld.domesticCups ?? [nextWorld.domesticCup]),
          ...(nextWorld.continentalCups ?? [nextWorld.continentalCup]),
          ...(nextWorld.clubWorldCup ? [nextWorld.clubWorldCup] : []),
        ].filter((c) => c.championId === world.managerCareer!.clubId).length
      : 0;

  const cupUpdates = advanceCupRoundsIfReady(nextWorld);
  nextWorld.domesticCups = cupUpdates.domesticCups;
  nextWorld.continentalCups = cupUpdates.continentalCups;
  if (nextWorld.worldCup) {
    nextWorld.worldCup = advanceWorldCup(nextWorld.worldCup, nextWorld, cupUpdates.news);
  }
  if (nextWorld.clubWorldCup) {
    nextWorld.clubWorldCup = advanceWorldCup(nextWorld.clubWorldCup, nextWorld, cupUpdates.news);
  }
  if (nextWorld.mode === 'MANAGER' && nextWorld.managerCareer) {
    const newCupChampCount = [
      ...nextWorld.domesticCups,
      ...nextWorld.continentalCups,
      ...(nextWorld.clubWorldCup ? [nextWorld.clubWorldCup] : []),
    ].filter((c) => c.championId === nextWorld.managerCareer!.clubId).length;
    if (newCupChampCount > prevCupChampCount) {
      nextWorld.managerCareer = {
        ...nextWorld.managerCareer,
        merchSpikeWeeks: 4,
      };
    }
  }
  const userCountry = nextWorld.clubs[nextWorld.players[nextWorld.career.playerId]?.clubId]?.country;
  nextWorld.domesticCup =
    cupUpdates.domesticCups.find((c) => c.country === userCountry) ?? cupUpdates.domesticCups[0];
  nextWorld.continentalCup = cupUpdates.continentalCups[0];
  nextWorld.news = cupUpdates.news.slice(0, 30);

  // Advance day or trigger end-of-season
  const nextDay = curDay + 1;
  const nextWeek = Math.ceil(nextDay / 7);
  const isWeeklyTick = curDay % 7 === 0;
  const isMonthBoundary = getSeasonMonthFromDay(nextDay) !== getSeasonMonthFromDay(curDay);

  // Transfer & loan offers (weekly check)
  const userForContract = nextWorld.players[nextWorld.career.playerId];
  const inFreeTransferWindow =
    Boolean(userForContract) &&
    (userForContract.contractYears === 0 ||
      (userForContract.contractYears === 1 && curDay >= 185));
  if (
    isWeeklyTick &&
    !isTransferCooldownActive(
      nextWorld.season,
      nextWorld.currentWeek,
      nextWorld.career.transferCooldownUntil
    ) &&
    (nextWeek === 20 ||
      inFreeTransferWindow ||
      nextWorld.career.transferRequested ||
      nextWorld.career.loanRequested ||
      nextWorld.career.managerTrust <= 25)
  ) {
    if (nextWorld.career.pendingOffers.length < 3 && Math.random() < 0.55) {
      const offers = generateTransferOffers(nextWorld, 2);
      if (offers.length > 0) {
        nextWorld.career = {
          ...nextWorld.career,
          pendingOffers: [...nextWorld.career.pendingOffers, ...offers].slice(0, 4),
        };
      }
    }
  }

  if (nextDay > totalDays) {
    return processEndOfSeason(nextWorld);
  }

  const activeUser = nextWorld.players[nextWorld.career.playerId];
  const shopTotals = getOwnedShopTotals(nextWorld.career.ownedItems);
  const dailyStaminaRecovery = Math.max(3, Math.round((25 + shopTotals.staminaBonus) / 7));
  const recoveredPlayers = activeUser
    ? {
        ...nextWorld.players,
        [activeUser.id]: {
          ...activeUser,
          stamina: clamp((activeUser.stamina ?? 100) + dailyStaminaRecovery, 15, 100),
        },
      }
    : nextWorld.players;

  const activeSponsorIds = new Set(getActiveSponsorIds(nextWorld.career));
  const totalSponsorWeeklyPay = SPONSOR_DEALS.filter((s) => activeSponsorIds.has(s.id)).reduce(
    (sum, s) => sum + s.weeklyPay,
    0
  );
  const netWeeklyCash = (activeUser?.wage ?? 0) + totalSponsorWeeklyPay - shopTotals.weeklyUpkeep;
  const nextBankBalance = isWeeklyTick
    ? Math.max(0, (nextWorld.career.bankBalance ?? 0) + netWeeklyCash)
    : (nextWorld.career.bankBalance ?? 0);

  const nextInjuredWeeks = isWeeklyTick
    ? Math.max(0, (nextWorld.career.injuredWeeks ?? 0) - 1)
    : (nextWorld.career.injuredWeeks ?? 0);

  // Weekly Stock Market update
  const prevStockPrices = nextWorld.career.stockPrices ?? getInitialStockPrices();
  let nextStockPrices = prevStockPrices;
  if (isWeeklyTick) {
    nextStockPrices = {};
    for (const s of STOCK_LIST) {
      const cur = prevStockPrices[s.ticker] ?? s.basePrice;
      const pctChange = s.drift + (Math.random() * 2 - 1) * s.volatility;
      nextStockPrices[s.ticker] = Math.max(5, Number((cur * (1 + pctChange)).toFixed(2)));
    }
  }

  // Check International Call-Up status for upcoming day
  let intlCalledUp = nextWorld.career.intlCalledUp;
  let extraNews = nextWorld.news;
  if (activeUser) {
    const userNatId = getNationalTeamId(activeUser.nationality);
    const isNextDay = (f: Fixture) => (f.day ?? getDayFromWeek(f.week)) === nextDay;
    const hasUpcomingIntl =
      (nextWorld.internationalFixtures ?? []).some(
        (f) => isNextDay(f) && (f.homeClubId === userNatId || f.awayClubId === userNatId)
      ) ||
      (nextWorld.worldCup?.rounds.some((r) =>
        r.fixtures.some((f) => isNextDay(f) && (f.homeClubId === userNatId || f.awayClubId === userNatId))
      ) ??
        false);
    if (hasUpcomingIntl) {
      const compatriots = Object.values(nextWorld.players)
        .filter((p) => p.nationality === activeUser.nationality)
        .sort((a, b) => b.ovr - a.ovr);
      const rank = compatriots.findIndex((p) => p.id === activeUser.id);
      const selected = activeUser.ovr >= 66 || (rank >= 0 && rank < 23);
      if (selected && !intlCalledUp) {
        extraNews = [
          {
            id: uid('news'),
            week: nextWeek,
            season: nextWorld.season,
            category: 'CAREER',
            headline: `CALL-UP: ${activeUser.name} selected for ${activeUser.nationality}!`,
            body: `${activeUser.name} (${activeUser.ovr} OVR) has earned a spot in the ${activeUser.nationality} national squad.`,
          },
          ...extraNews.slice(0, 29),
        ];
      }
      intlCalledUp = selected;
    }
  }

  let advancedWorld: WorldState = {
    ...nextWorld,
    players: recoveredPlayers,
    currentDay: nextDay,
    currentWeek: nextWeek,
    news: extraNews,
    career: {
      ...nextWorld.career,
      trainedThisWeek: isWeeklyTick ? false : nextWorld.career.trainedThisWeek,
      intlCalledUp,
      injuredWeeks: nextInjuredWeeks,
      injuryLabel: nextInjuredWeeks > 0 ? nextWorld.career.injuryLabel : undefined,
      bankBalance: nextBankBalance,
      stockPrevPrices: isWeeklyTick ? prevStockPrices : nextWorld.career.stockPrevPrices,
      stockPrices: nextStockPrices,
      peakOvr: Math.max(nextWorld.career.peakOvr ?? activeUser?.ovr ?? 60, activeUser?.ovr ?? 60),
      fanPopularity: isWeeklyTick
        ? clamp(
            nextWorld.career.fanPopularity + shopTotals.weeklyPopBonus,
            0,
            getPopularityCapForClub(nextWorld.leagues, activeUser?.clubId ?? '')
          )
        : nextWorld.career.fanPopularity,
      morale: isWeeklyTick
        ? clamp(nextWorld.career.morale + shopTotals.weeklyMoraleBonus, 0, 100)
        : nextWorld.career.morale,
      pendingOffers: nextWorld.career.pendingOffers.filter((o) => o.expiresWeek >= nextWeek),
    },
  };

  if (advancedWorld.career.agreedTransfer && isTransferWindowOpenOnDay(nextDay, advancedWorld.phase)) {
    advancedWorld = executeTransferMove(advancedWorld, advancedWorld.career.agreedTransfer);
  }

  // Transfer Deadline Day (Aug 31 = Day 62, Jan 31 = Day 215)
  const isNextDeadlineDay = nextDay === 62 || nextDay === 215;
  if (isNextDeadlineDay) {
    advancedWorld = {
      ...advancedWorld,
      news: [
        {
          id: uid('news'),
          week: nextWeek,
          season: advancedWorld.season,
          category: 'TRANSFER',
          headline: `TRANSFER DEADLINE DAY: Final hours before the window slams shut!`,
          body: `Clubs across the pyramid are scrambling for late deals and loan moves on ${nextDay === 62 ? 'August 31' : 'January 31'}.`,
        },
        ...advancedWorld.news.slice(0, 29),
      ],
    };
    if (
      advancedWorld.mode !== 'MANAGER' &&
      !isTransferCooldownActive(
        advancedWorld.season,
        nextWeek,
        advancedWorld.career.transferCooldownUntil
      ) &&
      advancedWorld.career.pendingOffers.length < 4
    ) {
      const deadlineOffers = generateTransferOffers(advancedWorld, 2);
      if (deadlineOffers.length > 0) {
        advancedWorld = {
          ...advancedWorld,
          career: {
            ...advancedWorld.career,
            pendingOffers: [...advancedWorld.career.pendingOffers, ...deadlineOffers].slice(0, 4),
          },
        };
      }
    }
  }

  if (advancedWorld.mode === 'MANAGER' && advancedWorld.managerCareer) {
    // Mid-Season Board Review around January 15 (day 199)
    if (nextDay >= 199 && advancedWorld.managerCareer.midSeasonReviewedSeason !== advancedWorld.season) {
      const mgrState = advancedWorld.managerCareer!;
      const mgrClub = advancedWorld.clubs[mgrState.clubId];
      const mgrLeague = advancedWorld.leagues.find((l) => l.clubIds.includes(mgrState.clubId));
      const posIdx = mgrLeague?.standings.findIndex((s) => s.clubId === mgrState.clubId) ?? -1;
      const curPos = posIdx >= 0 ? posIdx + 1 : 1;
      const targetPos = mgrState.boardObjective?.leagueTargetPos ?? 10;
      const onTrack = curPos <= targetPos;
      const confDelta = onTrack ? 6 : curPos <= targetPos + 3 ? -3 : -8;
      const bonusCash = onTrack ? 1500000 : 0;
      advancedWorld = {
        ...advancedWorld,
        clubs:
          bonusCash > 0 && mgrClub
            ? { ...advancedWorld.clubs, [mgrClub.id]: { ...mgrClub, budget: mgrClub.budget + bonusCash } }
            : advancedWorld.clubs,
        managerCareer: {
          ...mgrState,
          midSeasonReviewedSeason: advancedWorld.season,
          boardConfidence: clamp(mgrState.boardConfidence + confDelta, 0, 100),
          notifications: [
            {
              id: uid('notif'),
              week: nextWeek,
              season: advancedWorld.season,
              category: 'CLUB' as const,
              title: `Mid-Season Board Review: ${onTrack ? 'On Track' : 'Under Pressure'}`,
              body: onTrack
                ? `Sitting #${curPos} (target top ${targetPos}). The board is pleased (+6 Confidence, +$1.5M budget boost)!`
                : `Sitting #${curPos} (target top ${targetPos}). The board expects stronger results in the second half (${confDelta} Confidence).`,
            },
            ...(mgrState.notifications ?? []),
          ].slice(0, 25),
        },
      };
    }

    if (isNextDeadlineDay) {
      advancedWorld = generateIncomingTransferOffers(advancedWorld);
      const mgrState = advancedWorld.managerCareer!;
      advancedWorld = {
        ...advancedWorld,
        managerCareer: {
          ...mgrState,
          notifications: [
            {
              id: uid('notif'),
              week: nextWeek,
              season: advancedWorld.season,
              category: 'OFFER' as const,
              title: 'Transfer Deadline Day!',
              body: `Today (${nextDay === 62 ? 'Aug 31' : 'Jan 31'}) is the final day of the transfer window. Complete any signings or sales before midnight!`,
            },
            ...(mgrState.notifications ?? []),
          ].slice(0, 25),
        },
      };
    }
    if (isWeeklyTick) {
      const mgrState = advancedWorld.managerCareer!;
      const activeOffers = (mgrState.jobOffers ?? []).filter(
        (o) => o.expiresWeek >= nextWeek
      );
      const shouldGenerate =
        activeOffers.length < 3 && (nextWeek === 18 || nextWeek === 34 || Math.random() < 0.12);
      const extraOffers = shouldGenerate ? generateManagerJobOffers(advancedWorld, 1) : [];
      advancedWorld = {
        ...advancedWorld,
        managerCareer: {
          ...mgrState,
          jobOffers: [...activeOffers, ...extraOffers].slice(0, 3),
        },
      };
      advancedWorld = processMonthlySquadTraining(advancedWorld);

      // 0.5% weekly chance for 18+ youth prospects to threaten cancelling contract for senior call-up
      const updatedMgr = advancedWorld.managerCareer!;
      const youthNotifs: ManagerNotification[] = [];
      for (const yp of updatedMgr.youthProspects ?? []) {
        if (yp.age >= 18 && Math.random() < 0.005) {
          youthNotifs.push({
            id: uid('notif'),
            week: nextWeek,
            season: advancedWorld.season,
            category: 'CONTRACT' as const,
            title: `Youth Ultimatum: ${yp.name} (Age ${yp.age})`,
            body: `${yp.name} (${yp.position}, ${yp.ovr} OVR) is threatening to cancel their youth contract unless called up to the senior squad!`,
          });
        }
      }
      if (youthNotifs.length > 0) {
        advancedWorld = {
          ...advancedWorld,
          managerCareer: {
            ...updatedMgr,
            notifications: [...youthNotifs, ...(updatedMgr.notifications ?? [])].slice(0, 25),
          },
        };
      }
    }
    if (isMonthBoundary) {
      advancedWorld = processMonthlyYouthReports(advancedWorld);
    }

    // Update club popularity from today's match result & process weekly finances
    const mgrClubId = advancedWorld.managerCareer!.clubId;
    const mgrClub = advancedWorld.clubs[mgrClubId];
    const weekFixture = getUserFixtureForDay(advancedWorld, curDay);

    // Continuous squad stamina, injuries, suspensions & morale in Manager Mode
    if (mgrClub) {
      const nextPlayers = { ...advancedWorld.players };
      const xiList = (advancedWorld.managerCareer!.startingXiIds ?? []).slice(0, 11);
      const xiSet = new Set(xiList);
      const mentalityMult =
        mgrClub.mentality === 'High Pressure'
          ? 1.2
          : mgrClub.mentality === 'Park the Bus'
          ? 0.85
          : 1.0;

      const unavailableIds = new Set<string>();
      const extraMgrNotifs: ManagerNotification[] = [];

      for (const pid of mgrClub.playerIds) {
        const p = nextPlayers[pid];
        if (!p) continue;
        let curStam = p.stamina ?? 100;
        const playedThisWeek = Boolean(weekFixture && weekFixture.played && xiSet.has(pid));

        if (managerPostMatchStamina && typeof managerPostMatchStamina[pid] === 'number') {
          curStam = managerPostMatchStamina[pid];
        } else if (playedThisWeek) {
          const baseDrain = p.position === 'GK' ? 10 : randInt(24, 34);
          const stamStat = p.detailed?.stamina ?? p.attributes.phy;
          const statMult = clamp(1.18 - stamStat * 0.004, 0.72, 1.15);
          curStam = clamp(Math.round(curStam - baseDrain * mentalityMult * statMult), 15, 100);
        }

        // Injury & suspension tick-down
        let nextInjWeeks = isWeeklyTick
          ? Math.max(0, (p.injuredWeeks ?? 0) - 1)
          : (p.injuredWeeks ?? 0);
        let nextInjLabel = nextInjWeeks > 0 ? p.injuryLabel : undefined;
        let nextYellows = p.yellowCards ?? 0;
        let nextSusp = playedThisWeek ? 0 : Math.max(0, (p.suspendedMatches ?? 0) - (weekFixture?.played ? 1 : 0));

        // Roll new injury & card suspension if player played this week
        if (playedThisWeek && nextInjWeeks === 0) {
          const baseInj = curStam < 25 ? 0.08 : 0.008;
          const ageMult =
            p.age <= 20
              ? 1.5 + Math.max(0, 20 - p.age) * 0.05
              : p.age <= 23
              ? 1.5 - ((p.age - 20) / 3) * 0.5
              : p.age <= 30
              ? 1.0
              : 1.0 + (p.age - 30) * 0.1;
          if (Math.random() < baseInj * ageMult) {
            const r = Math.random();
            if (r < 0.08) {
              nextInjWeeks = randInt(36, 52);
              nextInjLabel = pick(['ACL Tear', 'Achilles Rupture']);
            } else if (r < 0.18) {
              nextInjWeeks = randInt(10, 24);
              nextInjLabel = pick(['MCL Rupture', 'Fractured Tibia']);
            } else if (r < 0.35) {
              nextInjWeeks = randInt(3, 8);
              nextInjLabel = pick(['Meniscus Tear', 'Hamstring Tear']);
            } else {
              nextInjWeeks = randInt(1, 2);
              nextInjLabel = pick(['Minor Knock', 'Ankle Sprain', 'Calf Tightness']);
            }
            extraMgrNotifs.push({
              id: uid('notif'),
              week: world.currentWeek,
              season: world.season,
              category: 'INJURY',
              title: `Injury Alert: ${p.name} (${nextInjWeeks} wks)`,
              body: `${p.name} (${p.position}, ${p.ovr} OVR) suffered a ${nextInjLabel} and is out for ${nextInjWeeks} week(s).`,
            });
          }

          // Card check (3 yellows = 1-match ban, or instant red = 1-match ban)
          if (Math.random() < 0.11) {
            nextYellows += 1;
            if (nextYellows % 3 === 0) {
              nextSusp += 1;
              extraMgrNotifs.push({
                id: uid('notif'),
                week: world.currentWeek,
                season: world.season,
                category: 'INJURY',
                title: `Suspension: ${p.name} (3 Yellows)`,
                body: `${p.name} accumulated 3 yellow cards and is suspended for the next match.`,
              });
            }
          } else if (Math.random() < 0.012) {
            nextSusp += 1;
            extraMgrNotifs.push({
              id: uid('notif'),
              week: world.currentWeek,
              season: world.season,
              category: 'INJURY',
              title: `Red Card Ban: ${p.name}`,
              body: `${p.name} was sent off and will miss the next match.`,
            });
          }
        }

        if (nextInjWeeks > 0 || nextSusp > 0) {
          unavailableIds.add(pid);
        }

        // Squad Role Morale & Playing-Time Happiness
        let nextMorale = p.morale ?? 75;
        if (weekFixture && weekFixture.played && nextInjWeeks === 0 && nextSusp === 0) {
          const role = p.squadRole ?? 'Rotation';
          if (xiSet.has(pid)) {
            nextMorale = clamp(nextMorale + 2, 10, 100);
          } else {
            const benchPenalty =
              role === 'Crucial' ? -5 : role === 'Important' ? -3 : role === 'Rotation' ? -1 : 0;
            nextMorale = clamp(nextMorale + benchPenalty, 10, 100);
            if (nextMorale <= 35 && (p.morale ?? 75) > 35) {
              extraMgrNotifs.push({
                id: uid('notif'),
                week: world.currentWeek,
                season: world.season,
                category: 'MORALE',
                title: `Unhappy Player: ${p.name}`,
                body: `${p.name} (${role}) is frustrated with limited playing time (Morale ${nextMorale}%).`,
              });
            }
          }
        }

        // Daily stamina recovery between matchdays
        const agePenalty = p.age >= 33 ? -1 : p.age <= 22 ? 1 : 0;
        const recovery = 3 + agePenalty;
        nextPlayers[pid] = {
          ...p,
          stamina: clamp(Math.round(curStam + recovery), 15, 100),
          injuredWeeks: nextInjWeeks,
          injuryLabel: nextInjLabel,
          yellowCards: nextYellows,
          suspendedMatches: nextSusp,
          morale: nextMorale,
        };
      }

      advancedWorld = {
        ...advancedWorld,
        players: nextPlayers,
        managerCareer: {
          ...advancedWorld.managerCareer!,
          startingXiIds: xiList.filter((id) => !unavailableIds.has(id)),
          notifications: [
            ...extraMgrNotifs,
            ...(advancedWorld.managerCareer!.notifications ?? []),
          ].slice(0, 25),
        },
      };
    }

    if (mgrClub && weekFixture && weekFixture.played) {
      const isHome = weekFixture.homeClubId === mgrClubId;
      const myGoals = isHome ? weekFixture.homeGoals ?? 0 : weekFixture.awayGoals ?? 0;
      const oppGoals = isHome ? weekFixture.awayGoals ?? 0 : weekFixture.homeGoals ?? 0;
      const oppClub = advancedWorld.clubs[isHome ? weekFixture.awayClubId : weekFixture.homeClubId];
      let popDelta = 0;
      let wInc = 0;
      let dInc = 0;
      let lInc = 0;
      let nextStreak = advancedWorld.managerCareer!.currentUnbeatenStreak ?? 0;
      if (myGoals > oppGoals) {
        popDelta = (oppClub?.ovr ?? 0) > mgrClub.ovr ? 2 : 1;
        wInc = 1;
        nextStreak += 1;
      } else if (myGoals < oppGoals) {
        popDelta = -1;
        lInc = 1;
        nextStreak = 0;
      } else {
        dInc = 1;
        nextStreak += 1;
      }
      const nextRecords = { ...(advancedWorld.records ?? {}) };
      if (!nextRecords.longestUnbeatenStreak || nextStreak > nextRecords.longestUnbeatenStreak.streak) {
        if (nextStreak >= 3) {
          nextRecords.longestUnbeatenStreak = {
            clubName: mgrClub.name,
            streak: nextStreak,
            season: advancedWorld.season,
          };
        }
      }
      // Captain leadership cushion after a loss
      const hasCaptain = Boolean(
        advancedWorld.managerCareer!.captainId && mgrClub.playerIds.includes(advancedWorld.managerCareer!.captainId)
      );
      if (lInc > 0 && hasCaptain) {
        const cushioned = { ...advancedWorld.players };
        for (const pid of mgrClub.playerIds) {
          const pl = cushioned[pid];
          if (pl) cushioned[pid] = { ...pl, morale: clamp((pl.morale ?? 75) + 1, 10, 100) };
        }
        advancedWorld = { ...advancedWorld, players: cushioned };
      }
      advancedWorld = {
        ...advancedWorld,
        records: nextRecords,
        lastMatchReport: weekFixture,
        clubs: popDelta !== 0
          ? {
              ...advancedWorld.clubs,
              [mgrClubId]: {
                ...mgrClub,
                popularity: clamp(
                  getClubPopularity(mgrClub) + popDelta,
                  10,
                  getPopularityCapForClub(advancedWorld.leagues, mgrClubId)
                ),
              },
            }
          : advancedWorld.clubs,
        managerCareer: {
          ...advancedWorld.managerCareer!,
          currentUnbeatenStreak: nextStreak,
          careerWins: (advancedWorld.managerCareer!.careerWins ?? 0) + wInc,
          careerDraws: (advancedWorld.managerCareer!.careerDraws ?? 0) + dInc,
          careerLosses: (advancedWorld.managerCareer!.careerLosses ?? 0) + lInc,
        },
      };
    }
    if (isWeeklyTick) {
      const playedHomeRecently = [
        ...advancedWorld.leagues.flatMap((l) => l.fixtures),
        ...(advancedWorld.domesticCups ?? []).flatMap((c) => c.rounds.flatMap((r) => r.fixtures)),
        ...(advancedWorld.continentalCups ?? []).flatMap((c) => [
          ...(c.leaguePhase?.fixtures ?? []),
          ...c.rounds.flatMap((r) => r.fixtures),
        ]),
      ].some((f) => {
        const d = f.day ?? getDayFromWeek(f.week);
        return f.played && f.homeClubId === mgrClubId && d > curDay - 7 && d <= curDay;
      });
      advancedWorld = processWeeklyClubFinances(advancedWorld, playedHomeRecently);
      advancedWorld = generateIncomingTransferOffers(advancedWorld);
    }

    // Context-aware Manager Press Conference prompt after matches
    if (
      mgrClub &&
      weekFixture &&
      weekFixture.played &&
      !advancedWorld.managerCareer!.pendingPress &&
      Math.random() < 0.35
    ) {
      const isHome = weekFixture.homeClubId === mgrClubId;
      const myGoals = isHome ? weekFixture.homeGoals ?? 0 : weekFixture.awayGoals ?? 0;
      const oppGoals = isHome ? weekFixture.awayGoals ?? 0 : weekFixture.homeGoals ?? 0;
      const oppClub = advancedWorld.clubs[isHome ? weekFixture.awayClubId : weekFixture.homeClubId];
      const oppName = oppClub?.name ?? 'the opposition';
      const won = myGoals > oppGoals;
      const drew = myGoals === oppGoals;
      const margin = myGoals - oppGoals;
      const derbyInfo = oppClub
        ? getDerbyInfo(
            mgrClub.name,
            oppClub.name,
            mgrClub.ovr,
            oppClub.ovr,
            mgrClub.leagueId === oppClub.leagueId
          )
        : { isDerby: false };
      const derby = derbyInfo.isDerby ? derbyInfo.label ?? 'Derby' : undefined;

      const scorerCounts = new Map<string, { name: string; count: number }>();
      for (const g of weekFixture.goalScorers ?? []) {
        if (g.clubId !== mgrClubId) continue;
        const prev = scorerCounts.get(g.playerId) ?? { name: g.playerName, count: 0 };
        scorerCounts.set(g.playerId, { name: prev.name, count: prev.count + 1 });
      }
      const starScorer = [...scorerCounts.values()].sort((a, b) => b.count - a.count)[0];

      let question: string;
      let options: ManagerPressPrompt['options'];

      if (starScorer && starScorer.count >= 2 && won) {
        const feat = starScorer.count >= 3 ? 'hat-trick' : 'brace';
        question = `${starScorer.name} fired a clinical ${feat} in the ${myGoals}-${oppGoals} win over ${oppName}. How do you assess that display?`;
        options = [
          {
            id: 'praise-star',
            label: `Single out ${starScorer.name} for world-class finishing (+4 Morale, +2 Popularity)`,
            boardDelta: 1,
            popularityDelta: 2,
            moraleDelta: 4,
          },
          {
            id: 'team-effort',
            label: 'Credit the whole squad for creating the chances (+3 Morale, +2 Board)',
            boardDelta: 2,
            popularityDelta: 1,
            moraleDelta: 3,
          },
          {
            id: 'raise-bar',
            label: 'Acknowledge the goals but demand consistency every week (+3 Board)',
            boardDelta: 3,
            popularityDelta: 0,
            moraleDelta: 0,
          },
        ];
      } else if (derby) {
        question = won
          ? `Bragging rights in the ${derby}! After beating ${oppName} ${myGoals}-${oppGoals}, what's your message to the fans?`
          : `A painful ${myGoals}-${oppGoals} result against rivals ${oppName} in the ${derby}. How do you respond?`;
        options = won
          ? [
              {
                id: 'for-the-fans',
                label: 'Dedicate the derby win to the supporters (+4 Popularity, +3 Morale)',
                boardDelta: 2,
                popularityDelta: 4,
                moraleDelta: 3,
              },
              {
                id: 'stay-calm',
                label: 'Enjoy tonight, but it is still just three points (+3 Board, +1 Morale)',
                boardDelta: 3,
                popularityDelta: 1,
                moraleDelta: 1,
              },
            ]
          : [
              {
                id: 'own-it',
                label: 'Apologize to the fans and take full responsibility (+2 Popularity, +2 Morale, -1 Board)',
                boardDelta: -1,
                popularityDelta: 2,
                moraleDelta: 2,
              },
              {
                id: 'bounce-back',
                label: 'Promise an immediate reaction on the training ground (+2 Board, -1 Morale)',
                boardDelta: 2,
                popularityDelta: 0,
                moraleDelta: -1,
              },
            ];
      } else if (won && oppGoals === 0) {
        question = `A composed ${myGoals}-0 clean sheet against ${oppName}. Reporters ask about your side's defensive organization.`;
        options = [
          {
            id: 'praise-defense',
            label: 'Praise the backline and goalkeeper for total discipline (+3 Morale, +1 Board)',
            boardDelta: 1,
            popularityDelta: 1,
            moraleDelta: 3,
          },
          {
            id: 'clean-sheet-standard',
            label: 'Say clean sheets are the foundation for our season goals (+3 Board, +1 Popularity)',
            boardDelta: 3,
            popularityDelta: 1,
            moraleDelta: 1,
          },
        ];
      } else if (won) {
        question = `After a ${myGoals}-${oppGoals} victory over ${oppName}, reporters ask what made the difference today.`;
        options = [
          {
            id: 'praise-squad',
            label: 'Credit the players for executing the game plan (+4 Morale, +2 Popularity, +1 Board)',
            boardDelta: 1,
            popularityDelta: 2,
            moraleDelta: 4,
          },
          {
            id: 'stay-hungry',
            label: 'Keep focus on the next fixture and high standards (+3 Board, +1 Morale)',
            boardDelta: 3,
            popularityDelta: 1,
            moraleDelta: 1,
          },
          {
            id: 'fan-energy',
            label: 'Thank the supporters for lifting the team (+3 Popularity, +2 Morale)',
            boardDelta: 1,
            popularityDelta: 3,
            moraleDelta: 2,
          },
        ];
      } else if (drew) {
        question = `It finished ${myGoals}-${oppGoals} against ${oppName}. Was that a point gained or two points dropped?`;
        options = [
          {
            id: 'take-point',
            label: 'Highlight the positives and build on the point (+2 Morale, +1 Popularity)',
            boardDelta: 0,
            popularityDelta: 1,
            moraleDelta: 2,
          },
          {
            id: 'wanted-win',
            label: 'Be honest—we should have killed the game off (+2 Board, -1 Morale)',
            boardDelta: 2,
            popularityDelta: 1,
            moraleDelta: -1,
          },
        ];
      } else if (margin <= -3) {
        question = `A heavy ${myGoals}-${oppGoals} defeat to ${oppName} has sparked tough questions from the media.`;
        options = [
          {
            id: 'shield-squad',
            label: 'Shield the players and take the blame yourself (+3 Morale, -2 Board)',
            boardDelta: -2,
            popularityDelta: 1,
            moraleDelta: 3,
          },
          {
            id: 'unacceptable',
            label: 'Call the display unacceptable and demand a response (+2 Board, -3 Morale)',
            boardDelta: 2,
            popularityDelta: 0,
            moraleDelta: -3,
          },
        ];
      } else {
        question = `Following the ${myGoals}-${oppGoals} defeat against ${oppName}, the press questions your tactical approach.`;
        options = [
          {
            id: 'back-players',
            label: 'Defend the squad publicly and absorb the pressure (+4 Morale, +1 Popularity, -1 Board)',
            boardDelta: -1,
            popularityDelta: 1,
            moraleDelta: 4,
          },
          {
            id: 'demand-better',
            label: 'Demand sharper intensity on the training pitch (+2 Board, -2 Morale)',
            boardDelta: 2,
            popularityDelta: 0,
            moraleDelta: -2,
          },
          {
            id: 'tactical-tweak',
            label: 'Admit tactical adjustments are needed ahead of next week (+1 Board, +1 Morale)',
            boardDelta: 1,
            popularityDelta: 1,
            moraleDelta: 1,
          },
        ];
      }

      const press: ManagerPressPrompt = {
        id: uid('press'),
        context: `${weekFixture.competitionName} • ${myGoals}-${oppGoals} vs ${oppName}${derby ? ` (${derby})` : ''}`,
        question,
        options,
      };
      advancedWorld = {
        ...advancedWorld,
        managerCareer: {
          ...advancedWorld.managerCareer!,
          pendingPress: press,
        },
      };
    }
  }

  // Also store lastMatchReport for Player Career if user's club played today
  if (advancedWorld.mode !== 'MANAGER') {
    const pFix = getUserFixtureForDay(advancedWorld, curDay);
    if (pFix && pFix.played) {
      advancedWorld = { ...advancedWorld, lastMatchReport: pFix };
    }
  }

  return advancedWorld;
}

export const commitWeekAndAdvance = advanceDay;

export function simToNextMatch(world: WorldState): WorldState {
  let cur = world;
  let guard = 0;
  while (guard < 60 && cur.phase === 'REGULAR_SEASON' && !getUserFixtureForDay(cur)) {
    cur = advanceDay(cur);
    guard += 1;
  }
  return cur;
}

export function simToDate(world: WorldState, targetDay: number): WorldState {
  let cur = world;
  let guard = 0;
  const maxDay = Math.min(targetDay, cur.totalDays ?? SEASON_TOTAL_DAYS);
  while (
    guard < 365 &&
    cur.phase === 'REGULAR_SEASON' &&
    (cur.currentDay ?? getDayFromWeek(cur.currentWeek)) < maxDay
  ) {
    cur = advanceDay(cur);
    guard += 1;
  }
  return cur;
}

export function processEndOfSeason(world: WorldState): WorldState {
  const leagues = world.leagues.map((l) => ({
    ...l,
    standings: sortStandings(l.standings),
  }));

  const championsByTier = leagues
    .filter((l) => l.tier === 1)
    .slice(0, 6)
    .map((l) => ({
      leagueName: l.name,
      clubName: world.clubs[l.standings[0].clubId]?.name ?? 'Unknown',
    }));

  const promoted: { clubName: string; toLeague: string }[] = [];
  const relegated: { clubName: string; toLeague: string }[] = [];

  const byCountry = new Map<string, League[]>();
  leagues.forEach((l) => {
    const arr = byCountry.get(l.country) ?? [];
    arr.push(l);
    byCountry.set(l.country, arr);
  });
  byCountry.forEach((countryLeagues) => {
    const ordered = [...countryLeagues].sort((a, b) => a.tier - b.tier);
    for (let i = 0; i < ordered.length - 1; i++) {
      const upper = ordered[i];
      const lower = ordered[i + 1];
      const relCount = upper.relegationSpots;
      const proCount = lower.promotionSpots;
      if (relCount > 0) {
        upper.standings.slice(-relCount).forEach((s) => {
          relegated.push({ clubName: world.clubs[s.clubId].name, toLeague: lower.name });
        });
      }
      if (proCount > 0) {
        lower.standings.slice(0, proCount).forEach((s) => {
          promoted.push({ clubName: world.clubs[s.clubId].name, toLeague: upper.name });
        });
      }
    }
  });

  // Top scorer, Playmaker, Young Player & Ballon d'Or (POTY)
  const allPlayers = Object.values(world.players);
  const topScorer = [...allPlayers].sort((a, b) => b.seasonGoals - a.seasonGoals)[0];
  const updatedRecords = { ...(world.records ?? {}) };
  if (
    topScorer &&
    topScorer.seasonGoals > 0 &&
    (!updatedRecords.topSeasonGoals || topScorer.seasonGoals > updatedRecords.topSeasonGoals.goals)
  ) {
    updatedRecords.topSeasonGoals = {
      playerName: topScorer.name,
      clubName: world.clubs[topScorer.clubId]?.name ?? 'N/A',
      goals: topScorer.seasonGoals,
      season: world.season,
    };
  }
  const topPlaymaker = [...allPlayers].sort(
    (a, b) => b.seasonAssists - a.seasonAssists || b.ovr - a.ovr
  )[0];
  const youngPlayers = allPlayers.filter((p) => p.age <= 21);
  const youngPlayer = [...youngPlayers].sort(
    (a, b) => b.ovr + b.seasonGoals * 0.4 - (a.ovr + a.seasonGoals * 0.4)
  )[0];
  const poty = [...allPlayers].sort(
    (a, b) => b.ovr + b.seasonGoals * 0.25 + b.seasonAssists * 0.15 - (a.ovr + a.seasonGoals * 0.25 + a.seasonAssists * 0.15)
  )[0];

  // Golden Glove (best GK by clean sheets proxy & rating)
  const standingByClub = new Map<string, StandingRow>();
  leagues.forEach((l) => l.standings.forEach((s) => standingByClub.set(s.clubId, s)));
  const gkCandidates = allPlayers
    .filter((p) => p.position === 'GK' && p.seasonApps >= 10)
    .map((p) => {
      const row = standingByClub.get(p.clubId);
      const gaPerGame = row && row.played > 0 ? row.ga / row.played : 1.2;
      const estCleanSheets = Math.max(0, Math.round(p.seasonApps * clamp(0.62 - gaPerGame * 0.25, 0.08, 0.58)));
      const avgR = p.seasonApps > 0 ? p.seasonRatingSum / p.seasonApps : 6.5;
      return { player: p, cleanSheets: estCleanSheets, score: estCleanSheets * 2 + avgR * 3 + p.ovr * 0.3 };
    })
    .sort((a, b) => b.score - a.score);
  const goldenGloveWinner = gkCandidates[0];

  // Record user season history & trophies (Manager Mode or Player Mode)
  const isManager = world.mode === 'MANAGER' && Boolean(world.managerCareer);
  const userPlayer = isManager ? undefined : world.players[world.career.playerId];
  const userClub = isManager
    ? world.clubs[world.managerCareer!.clubId]
    : world.clubs[userPlayer!.clubId];
  const userLeague = leagues.find((l) => l.clubIds.includes(userClub.id));

  // League Best XI (Team of the Season) for user's league
  const leagueClubSet = new Set(userLeague?.clubIds ?? []);
  const leaguePlayers = allPlayers
    .filter((p) => leagueClubSet.has(p.clubId) && p.seasonApps >= 8)
    .map((p) => {
      const avgRating = p.seasonApps > 0 ? Number((p.seasonRatingSum / p.seasonApps).toFixed(2)) : 6.5;
      return {
        player: p,
        avgRating,
        score: avgRating * 10 + p.ovr * 0.4 + p.seasonGoals * 0.7 + p.seasonAssists * 0.45,
      };
    })
    .sort((a, b) => b.score - a.score);
  const bestGk = leaguePlayers.filter((x) => x.player.position === 'GK').slice(0, 1);
  const bestDef = leaguePlayers.filter((x) => ['CB', 'LB', 'RB'].includes(x.player.position)).slice(0, 4);
  const bestMid = leaguePlayers.filter((x) => ['CDM', 'CM', 'CAM', 'LM', 'RM'].includes(x.player.position)).slice(0, 3);
  const bestAtt = leaguePlayers.filter((x) => ['LW', 'RW', 'ST'].includes(x.player.position)).slice(0, 3);
  const bestXiEntries = [...bestGk, ...bestDef, ...bestMid, ...bestAtt];
  const leagueBestXi =
    userLeague && bestXiEntries.length > 0
      ? {
          leagueName: userLeague.name,
          players: bestXiEntries.map((x) => ({
            position: x.player.position,
            playerName: x.player.name,
            clubName: world.clubs[x.player.clubId]?.name ?? 'N/A',
            ovr: x.player.ovr,
            avgRating: x.avgRating,
          })),
        }
      : undefined;

  const trophies = [...(isManager ? world.managerCareer!.trophies : world.career.trophies)];
  leagues.forEach((l) => {
    if (l.standings[0]?.clubId === userClub.id) {
      trophies.push({ season: world.season, name: `${l.name} Champions`, clubName: userClub.name });
    }
  });
  (world.domesticCups ?? [world.domesticCup]).forEach((cup) => {
    if (cup.championId === userClub.id) {
      trophies.push({ season: world.season, name: `${cup.name} Winners`, clubName: userClub.name });
    }
  });
  (world.continentalCups ?? [world.continentalCup]).forEach((cup) => {
    if (cup.championId === userClub.id) {
      trophies.push({ season: world.season, name: `${cup.name} Winners`, clubName: userClub.name });
    }
  });
  if (userPlayer) {
    const userNatId = getNationalTeamId(userPlayer.nationality);
    if (world.worldCup?.championId === userNatId) {
      trophies.push({ season: world.season, name: 'FIFA World Cup Winners', clubName: userPlayer.nationality });
    }
  }
  if (world.clubWorldCup?.championId === userClub.id) {
    trophies.push({ season: world.season, name: 'FIFA Club World Cup Winners', clubName: userClub.name });
  }

  if (isManager && world.managerCareer) {
    const standingIdx = userLeague?.standings.findIndex((s) => s.clubId === userClub.id) ?? -1;
    const row = standingIdx >= 0 ? userLeague!.standings[standingIdx] : undefined;
    const position = standingIdx >= 0 ? standingIdx + 1 : 1;
    const totalTeams = userLeague?.standings.length ?? 20;
    const tier = userLeague?.tier ?? 1;
    const tierScale =
      tier === 1 ? 1.0 : tier === 2 ? 0.55 : tier === 3 ? 0.3 : tier === 4 ? 0.18 : 0.1;

    // Manager reputation & board confidence based on season success
    const wonLeague = position === 1;
    const wonDomCup = (world.domesticCups ?? [world.domesticCup]).some(
      (c) => c.championId === userClub.id
    );
    const wonContCup = (world.continentalCups ?? [world.continentalCup]).some(
      (c) => c.championId === userClub.id
    );
    const wonCwc = world.clubWorldCup?.championId === userClub.id;
    const wonWc =
      Boolean(world.managerCareer.internationalTeamId) &&
      world.worldCup?.championId === world.managerCareer.internationalTeamId;

    const leaguePrize = Math.round(
      Math.max(500000, (totalTeams + 2 - position) * 1250000) * tierScale
    );
    const trophyPrize =
      (wonLeague ? Math.round(15000000 * tierScale) : 0) +
      (wonDomCup ? Math.round(8000000 * tierScale) : 0) +
      (wonContCup ? 25000000 : 0) +
      (wonCwc ? 35000000 : 0);
    const prizeMoney = leaguePrize + trophyPrize;

    let repDelta = 0;
    if (wonLeague) repDelta += 7;
    else if (position <= 3) repDelta += 4;
    else if (position <= Math.ceil(totalTeams / 2)) repDelta += 1;
    else if (position >= totalTeams - 2) repDelta -= 5;
    else repDelta -= 1;

    if (wonDomCup) repDelta += 4;
    if (wonContCup) repDelta += 7;
    if (wonCwc) repDelta += 8;
    if (wonWc) {
      repDelta += 10;
      trophies.push({
        season: world.season,
        name: 'FIFA World Cup Winners',
        clubName: world.clubs[world.managerCareer.internationalTeamId!]?.name ?? 'National Team',
      });
    }

    const obj = world.managerCareer.boardObjective;
    const metObjective = obj ? position <= obj.leagueTargetPos : position <= Math.ceil(totalTeams / 2);
    const missedBadly = obj ? position > obj.leagueTargetPos + 4 : position >= totalTeams - 2;
    const objBudgetBonus = metObjective && obj ? obj.rewardBudget : 0;
    const objRepBonus = metObjective && obj ? obj.rewardRep : 0;
    const objConfDelta = metObjective ? 10 : missedBadly ? -22 : -6;

    const nextManagerRep = clamp(
      (world.managerCareer.managerReputation ?? 40) + repDelta + objRepBonus,
      0,
      100
    );
    const nextBoardConf = clamp(
      world.managerCareer.boardConfidence + repDelta * 2 + objConfDelta,
      0,
      100
    );
    const isSacked = nextBoardConf < 20;

    // End-of-season Club Awards
    const squad = userClub.playerIds.map((id) => world.players[id]).filter(Boolean);
    const clubPots = [...squad].sort(
      (a, b) =>
        (b.seasonApps > 0 ? b.seasonRatingSum / b.seasonApps : 6.0) * 10 +
        b.ovr -
        ((a.seasonApps > 0 ? a.seasonRatingSum / a.seasonApps : 6.0) * 10 + a.ovr)
    )[0];
    const clubScorer = [...squad].sort((a, b) => b.seasonGoals - a.seasonGoals || b.ovr - a.ovr)[0];
    const clubAssister = [...squad].sort(
      (a, b) => b.seasonAssists - a.seasonAssists || b.ovr - a.ovr
    )[0];
    const clubYoung = [...squad]
      .filter((p) => p.age <= 22)
      .sort((a, b) => b.ovr + b.seasonGoals - (a.ovr + a.seasonGoals))[0];

    const clubAward = {
      season: world.season,
      clubName: userClub.name,
      playerOfSeason: clubPots ? `${clubPots.name} (${clubPots.ovr} OVR)` : 'N/A',
      goldenBoot: clubScorer ? `${clubScorer.name} (${clubScorer.seasonGoals}G)` : 'N/A',
      playmaker: clubAssister ? `${clubAssister.name} (${clubAssister.seasonAssists}A)` : 'N/A',
      youngPlayer: clubYoung ? `${clubYoung.name} (Age ${clubYoung.age}, ${clubYoung.ovr} OVR)` : 'N/A',
    };

    const updatedClubs = {
      ...world.clubs,
      [userClub.id]: {
        ...userClub,
        budget: userClub.budget + prizeMoney + objBudgetBonus,
      },
    };
    const mgrEntry = {
      season: world.season,
      clubName: userClub.name,
      leagueName: userLeague?.name ?? 'League',
      position,
      won: row?.won ?? 0,
      drawn: row?.drawn ?? 0,
      lost: row?.lost ?? 0,
      pts: row?.pts ?? 0,
    };

    const updatedWorldForOffers: WorldState = {
      ...world,
      records: updatedRecords,
      clubs: updatedClubs,
      managerCareer: {
        ...world.managerCareer,
        managerReputation: nextManagerRep,
        boardConfidence: nextBoardConf,
        isSacked,
        seasonPrizeMoney: prizeMoney + objBudgetBonus,
        merchSpikeWeeks:
          wonLeague || wonDomCup || wonContCup || wonCwc
            ? 4
            : world.managerCareer.merchSpikeWeeks ?? 0,
        trophies,
        history: [...world.managerCareer.history, mgrEntry],
        clubAwardsHistory: [clubAward, ...(world.managerCareer.clubAwardsHistory ?? [])].slice(0, 10),
      },
    };
    const offseasonOffers = generateManagerJobOffers(updatedWorldForOffers, 3);

    return {
      ...updatedWorldForOffers,
      phase: 'END_OF_SEASON',
      managerCareer: {
        ...updatedWorldForOffers.managerCareer!,
        jobOffers: offseasonOffers,
      },
      lastSeasonSummary: {
        season: world.season,
        championsByTier,
        promoted,
        relegated,
        domesticCupWinner: world.clubs[world.domesticCup.championId ?? '']?.name ?? 'TBD',
        continentalCupWinner: world.clubs[world.continentalCup.championId ?? '']?.name ?? 'TBD',
        worldCupWinner: world.worldCup?.championId
          ? world.clubs[world.worldCup.championId]?.name
          : undefined,
        clubWorldCupWinner: world.clubWorldCup?.championId
          ? world.clubs[world.clubWorldCup.championId]?.name
          : undefined,
        goldenBoot: {
          playerName: topScorer?.name ?? 'N/A',
          clubName: world.clubs[topScorer?.clubId ?? '']?.name ?? 'N/A',
          goals: topScorer?.seasonGoals ?? 0,
        },
        playerOfTheYear: {
          playerName: poty?.name ?? 'N/A',
          clubName: world.clubs[poty?.clubId ?? '']?.name ?? 'N/A',
          ovr: poty?.ovr ?? 80,
        },
        playmakerAward: {
          playerName: topPlaymaker?.name ?? 'N/A',
          clubName: world.clubs[topPlaymaker?.clubId ?? '']?.name ?? 'N/A',
          assists: topPlaymaker?.seasonAssists ?? 0,
        },
        youngPlayerAward: youngPlayer
          ? {
              playerName: youngPlayer.name,
              clubName: world.clubs[youngPlayer.clubId]?.name ?? 'N/A',
              ovr: youngPlayer.ovr,
            }
          : undefined,
        goldenGlove: goldenGloveWinner
          ? {
              playerName: goldenGloveWinner.player.name,
              clubName: world.clubs[goldenGloveWinner.player.clubId]?.name ?? 'N/A',
              ovr: goldenGloveWinner.player.ovr,
              cleanSheets: goldenGloveWinner.cleanSheets,
            }
          : undefined,
        leagueBestXi,
      },
    };
  }

  const avgRating =
    userPlayer!.seasonApps > 0
      ? Number((userPlayer!.seasonRatingSum / userPlayer!.seasonApps).toFixed(2))
      : 0;

  const historyEntry: PlayerSeasonStats = {
    season: world.season,
    clubId: userClub.id,
    clubName: userClub.name,
    leagueName: userLeague?.name ?? 'League',
    appearances: userPlayer!.seasonApps,
    goals: userPlayer!.seasonGoals,
    assists: userPlayer!.seasonAssists,
    cleanSheets: 0,
    avgRating,
    yellowCards: world.career.seasonYellowCards ?? 0,
    redCards: 0,
    motmAwards: userPlayer!.seasonMotm,
  };

  const awards = [...(world.career.awards ?? [])];
  const userAwardsWon: string[] = [];
  if (topScorer?.id === userPlayer!.id && userPlayer!.seasonGoals > 0) {
    awards.push({ season: world.season, name: 'Golden Boot', clubName: userClub.name });
    userAwardsWon.push('Golden Boot');
  }
  if (topPlaymaker?.id === userPlayer!.id && userPlayer!.seasonAssists > 0) {
    awards.push({ season: world.season, name: 'Playmaker Award', clubName: userClub.name });
    userAwardsWon.push('Playmaker Award');
  }
  if (youngPlayer?.id === userPlayer!.id) {
    awards.push({ season: world.season, name: 'Young Player of the Year', clubName: userClub.name });
    userAwardsWon.push('Young Player of the Year');
  }
  if (poty?.id === userPlayer!.id) {
    awards.push({ season: world.season, name: "Ballon d'Or (World POTY)", clubName: userClub.name });
    userAwardsWon.push("Ballon d'Or");
  }
  if (goldenGloveWinner?.player.id === userPlayer!.id) {
    awards.push({ season: world.season, name: 'Golden Glove', clubName: userClub.name });
    userAwardsWon.push('Golden Glove');
  }
  if (bestXiEntries.some((x) => x.player.id === userPlayer!.id)) {
    awards.push({
      season: world.season,
      name: `${userLeague?.name ?? 'League'} Team of the Season`,
      clubName: userClub.name,
    });
    userAwardsWon.push('Team of the Season');
  }

  // Generate offseason transfer offers
  const offers = generateTransferOffers(world, 3);

  return {
    ...world,
    records: updatedRecords,
    phase: 'END_OF_SEASON',
    career: {
      ...world.career,
      history: [...world.career.history, historyEntry],
      trophies,
      awards,
      pendingOffers: offers,
    },
    lastSeasonSummary: {
      season: world.season,
      championsByTier,
      promoted,
      relegated,
      domesticCupWinner: world.clubs[world.domesticCup.championId ?? '']?.name ?? 'TBD',
      continentalCupWinner: world.clubs[world.continentalCup.championId ?? '']?.name ?? 'TBD',
      worldCupWinner: world.worldCup?.championId
        ? world.clubs[world.worldCup.championId]?.name
        : undefined,
      clubWorldCupWinner: world.clubWorldCup?.championId
        ? world.clubs[world.clubWorldCup.championId]?.name
        : undefined,
      goldenBoot: {
        playerName: topScorer?.name ?? 'N/A',
        clubName: world.clubs[topScorer?.clubId ?? '']?.name ?? 'N/A',
        goals: topScorer?.seasonGoals ?? 0,
      },
      playerOfTheYear: {
        playerName: poty?.name ?? 'N/A',
        clubName: world.clubs[poty?.clubId ?? '']?.name ?? 'N/A',
        ovr: poty?.ovr ?? 80,
      },
      playmakerAward: {
        playerName: topPlaymaker?.name ?? 'N/A',
        clubName: world.clubs[topPlaymaker?.clubId ?? '']?.name ?? 'N/A',
        assists: topPlaymaker?.seasonAssists ?? 0,
      },
      youngPlayerAward: youngPlayer
        ? {
            playerName: youngPlayer.name,
            clubName: world.clubs[youngPlayer.clubId]?.name ?? 'N/A',
            ovr: youngPlayer.ovr,
          }
        : undefined,
      goldenGlove: goldenGloveWinner
        ? {
            playerName: goldenGloveWinner.player.name,
            clubName: world.clubs[goldenGloveWinner.player.clubId]?.name ?? 'N/A',
            ovr: goldenGloveWinner.player.ovr,
            cleanSheets: goldenGloveWinner.cleanSheets,
          }
        : undefined,
      leagueBestXi,
      userAwardsWon,
    },
  };
}

export function startNextSeason(world: WorldState): WorldState {
  const sortedLeagues = world.leagues.map((l) => ({
    ...l,
    standings: sortStandings(l.standings),
  }));

  const clubs: Record<string, Club> = { ...world.clubs };
  const nextClubIdsByLeague = new Map<string, string[]>();
  sortedLeagues.forEach((l) => nextClubIdsByLeague.set(l.id, [...l.clubIds]));

  const byCountry = new Map<string, League[]>();
  sortedLeagues.forEach((l) => {
    const arr = byCountry.get(l.country) ?? [];
    arr.push(l);
    byCountry.set(l.country, arr);
  });

  byCountry.forEach((countryLeagues) => {
    const ordered = [...countryLeagues].sort((a, b) => a.tier - b.tier);
    for (let i = 0; i < ordered.length - 1; i++) {
      const upper = ordered[i];
      const lower = ordered[i + 1];
      const relIds = upper.relegationSpots > 0 ? upper.standings.slice(-upper.relegationSpots).map((s) => s.clubId) : [];
      const proIds = lower.promotionSpots > 0 ? lower.standings.slice(0, lower.promotionSpots).map((s) => s.clubId) : [];
      const relSet = new Set(relIds);
      const proSet = new Set(proIds);

      const upperList = (nextClubIdsByLeague.get(upper.id) ?? []).filter((id) => !relSet.has(id));
      const lowerList = (nextClubIdsByLeague.get(lower.id) ?? []).filter((id) => !proSet.has(id));
      nextClubIdsByLeague.set(upper.id, [...upperList, ...proIds]);
      nextClubIdsByLeague.set(lower.id, [...lowerList, ...relIds]);
    }
  });

  nextClubIdsByLeague.forEach((ids, lid) => {
    ids.forEach((cid) => {
      if (clubs[cid]) clubs[cid] = { ...clubs[cid], leagueId: lid };
    });
  });

  // Age & reset players (respecting 100 cap, leagueMax+5 cap, +10/season growth, and 30+ inverse skill/physical regression)
  const players: Record<string, Player> = {};
  const leagueCapCache = new Map<string, number>();
  Object.values(world.players).forEach((p) => {
    const newAge = p.age + 1;
    let newAttr = { ...p.attributes };
    let newDetailed = p.detailed ? { ...p.detailed } : undefined;

    const isMgrClubPlayer =
      world.mode === 'MANAGER' && world.managerCareer?.clubId === p.clubId;
    const hiredCoaches = isMgrClubPlayer ? world.managerCareer?.coaches ?? [] : [];
    const maxRolloverGrowthAge = isMgrClubPlayer && hiredCoaches.length > 0 ? 29 : 25;

    if (!p.isUser && newAge <= maxRolloverGrowthAge) {
      const club = clubs[p.clubId];
      const leagueId = club?.leagueId ?? '';
      let leagueCap = leagueCapCache.get(leagueId);
      if (leagueCap === undefined) {
        leagueCap = getLeagueOvrCap(world, p.clubId).leagueCap;
        leagueCapCache.set(leagueId, leagueCap);
      }

      const maxAllowedOvr = Math.min(100, p.pot, leagueCap, p.ovr + 10);
      if (p.ovr < maxAllowedOvr) {
        const room = maxAllowedOvr - p.ovr;
        const coachMult =
          isMgrClubPlayer && club ? getCoachDepartmentMultiplier(hiredCoaches, club, p) : 1.0;
        const ageScale = newAge > 25 ? 0.55 : 1.0;
        const rawGrowth = Math.round(randInt(1, 7) * (p.developmentRate ?? 1.0) * coachMult * ageScale);
        const delta = clamp(rawGrowth, 0, Math.min(10, room));
        if (delta > 0) {
          const { summaryKeys, detailedKeys } = getTrainingFocusAttributeWeights(p.trainingFocus);
          const focusSummarySet = new Set(summaryKeys);
          const focusDetailedSet = new Set(detailedKeys);
          const bonus = p.trainingFocus && p.trainingFocus !== 'Balanced' ? 1 : 0;

          newAttr = {
            pac: clamp(newAttr.pac + delta + (focusSummarySet.has('pac') ? bonus : 0), 30, 100),
            sho: clamp(newAttr.sho + delta + (focusSummarySet.has('sho') ? bonus : 0), 25, 100),
            pas: clamp(newAttr.pas + delta + (focusSummarySet.has('pas') ? bonus : 0), 30, 100),
            dri: clamp(newAttr.dri + delta + (focusSummarySet.has('dri') ? bonus : 0), 30, 100),
            def: clamp(newAttr.def + delta + (focusSummarySet.has('def') ? bonus : 0), 25, 100),
            phy: clamp(newAttr.phy + delta + (focusSummarySet.has('phy') ? bonus : 0), 35, 100),
          };
          if (newDetailed) {
            (Object.keys(newDetailed) as (keyof typeof newDetailed)[]).forEach((k) => {
              const extra = focusDetailedSet.has(String(k)) ? bonus : 0;
              newDetailed![k] = clamp(newDetailed![k] + delta + extra, 25, 100);
            });
          }
        }
      }
    } else if (newAge >= 30) {
      // Inverse aging curves starting at age 30:
      // 1. Technical/skill attributes drop quicker 30-34, then asymptote (0 to -1 at 35+)
      const skillDelta =
        newAge < 35
          ? -randInt(1, 2)
          : Math.random() < 0.25
          ? -1
          : 0;

      // 2. Physical attributes barely drop 30-34 (0 to -1), then accelerate at 35+
      const physDelta =
        newAge < 35
          ? Math.random() < 0.25
            ? -1
            : 0
          : -clamp(randInt(1 + Math.floor((newAge - 35) * 0.5), 2 + (newAge - 35)), 1, 5);

      // 3. Intellectual/mental attributes (vision, reactions, awareness, interceptions) barely decline
      const mentalDelta = newAge >= 35 && Math.random() < 0.25 ? -1 : 0;

      if (newDetailed) {
        const physicalKeys = new Set([
          'acceleration',
          'sprintSpeed',
          'agility',
          'balance',
          'jumping',
          'stamina',
          'strength',
        ]);
        const mentalKeys = new Set([
          'vision',
          'reactions',
          'interceptions',
          'defensiveAwareness',
          'aggression',
        ]);

        (Object.keys(newDetailed) as (keyof typeof newDetailed)[]).forEach((k) => {
          const d = physicalKeys.has(k) ? physDelta : mentalKeys.has(k) ? mentalDelta : skillDelta;
          newDetailed![k] = clamp(newDetailed![k] + d, 25, 100);
        });
        newAttr = summarizeDetailedAttributes(newDetailed);
      } else {
        newAttr = {
          pac: clamp(newAttr.pac + physDelta, 30, 100),
          sho: clamp(newAttr.sho + skillDelta, 25, 100),
          pas: clamp(newAttr.pas + skillDelta, 30, 100),
          dri: clamp(newAttr.dri + skillDelta, 30, 100),
          def: clamp(newAttr.def + Math.round((skillDelta + mentalDelta) / 2), 25, 100),
          phy: clamp(newAttr.phy + physDelta, 35, 100),
        };
      }
    }

    const ovr = calculateOvr(p.position, newAttr);
    players[p.id] = {
      ...p,
      age: newAge,
      attributes: newAttr,
      detailed: newDetailed,
      ovr,
      seasonStartOvr: ovr,
      value: calculateMarketValue(ovr, newAge, p.position, p.pot),
      wage: p.isUser ? p.wage : calculateWeeklyWage(ovr, newAge, p.position),
      contractYears: p.isUser
        ? Math.max(0, p.contractYears - 1)
        : p.contractYears <= 1
        ? randInt(2, 4)
        : p.contractYears - 1,
      stamina: 100,
      yellowCards: 0,
      suspendedMatches: 0,
      injuredWeeks: p.injuredWeeks ?? 0,
      injuryLabel: (p.injuredWeeks ?? 0) > 0 ? p.injuryLabel : undefined,
      clubId: p.loanFromClubId && clubs[p.loanFromClubId] ? p.loanFromClubId : p.clubId,
      loanFromClubId: undefined,
      loanWeeksRemaining: undefined,
      loanBuyOptionFee: undefined,
      seasonGoals: 0,
      seasonAssists: 0,
      seasonApps: 0,
      seasonRatingSum: 0,
      seasonMotm: 0,
    };
  });

  // Ensure club playerIds reflect any returning loan players
  const rebuiltPlayerIdsByClub = new Map<string, string[]>();
  Object.values(players).forEach((p) => {
    const arr = rebuiltPlayerIdsByClub.get(p.clubId) ?? [];
    arr.push(p.id);
    rebuiltPlayerIdsByClub.set(p.clubId, arr);
  });
  Object.keys(clubs).forEach((cid) => {
    if (clubs[cid].leagueId !== 'intl') {
      clubs[cid] = {
        ...clubs[cid],
        playerIds: rebuiltPlayerIdsByClub.get(cid) ?? clubs[cid].playerIds,
      };
    }
  });

  const makeLeague = (old: League, clubIds: string[]): League => ({
    ...old,
    clubIds,
    standings: clubIds.map((clubId) => ({
      clubId,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      gf: 0,
      ga: 0,
      pts: 0,
      form: [],
    })),
    fixtures: buildLeagueFixtures(old.id, old.name, clubIds),
  });

  const newLeagues: League[] = sortedLeagues.map((l) =>
    makeLeague(l, nextClubIdsByLeague.get(l.id) ?? l.clubIds)
  );

  // Rebuild all domestic cups & all 3 UEFA-style continental cups from finished standings
  const newDomesticCups = buildAllDomesticCups(newLeagues);
  const userClubCountry = clubs[players[world.career.playerId]?.clubId]?.country;
  const primaryDomCup = newDomesticCups.find((c) => c.country === userClubCountry) ?? newDomesticCups[0];

  const newContinentalCups = buildAllUefaCups((lid, start, end) =>
    (sortedLeagues.find((l) => l.id === lid)?.standings ?? []).slice(start, end).map((s) => s.clubId)
  );

  const newSeason = world.season + 1;

  // Execute Bosman pre-contract arrivals at start of new season
  const preContracts = world.managerCareer?.preContracts ?? [];
  for (const pc of preContracts) {
    const p = players[pc.playerId];
    const destClub = clubs[pc.toClubId];
    if (!p || !destClub) continue;
    const oldClub = clubs[p.clubId];
    if (oldClub && oldClub.id !== destClub.id) {
      clubs[oldClub.id] = {
        ...oldClub,
        playerIds: oldClub.playerIds.filter((id) => id !== p.id),
      };
    }
    if (!destClub.playerIds.includes(p.id)) {
      clubs[destClub.id] = {
        ...clubs[destClub.id],
        playerIds: [...clubs[destClub.id].playerIds, p.id],
      };
    }
    players[p.id] = {
      ...p,
      clubId: destClub.id,
      wage: pc.wage,
      contractYears: pc.contractYears,
      squadRole: pc.squadRole,
      transferListed: false,
    };
  }

  const userPlayer = players[world.career.playerId];
  const nationalTeamIds = ensureNationalTeams(clubs, players, userPlayer?.nationality ?? 'England');
  const newIntlFixtures = buildInternationalFixtures(newSeason, nationalTeamIds);
  const newWorldCup = isWorldCupYear(newSeason) ? buildWorldCup(nationalTeamIds) : undefined;
  const newClubWorldCup = isClubWorldCupYear(newSeason)
    ? buildClubWorldCup((lid, start, end) =>
        (sortedLeagues.find((l) => l.id === lid)?.standings ?? []).slice(start, end).map((s) => s.clubId)
      )
    : undefined;

  let nextSeasonWorld: WorldState = {
    ...world,
    season: newSeason,
    currentDay: 1,
    totalDays: SEASON_SCHEDULE.totalDays,
    currentWeek: 1,
    totalWeeks: SEASON_SCHEDULE.totalWeeks,
    phase: 'REGULAR_SEASON',
    clubs,
    players,
    leagues: newLeagues,
    domesticCup: primaryDomCup,
    domesticCups: newDomesticCups,
    continentalCup: newContinentalCups[0],
    continentalCups: newContinentalCups,
    internationalFixtures: newIntlFixtures,
    worldCup: newWorldCup,
    clubWorldCup: newClubWorldCup,
    career: {
      ...world.career,
      trainedThisWeek: false,
      transferRequested: false,
      loanRequested: false,
      seasonsAtClub: (world.career.seasonsAtClub ?? 1) + 1,
      seasonYellowCards: 0,
      suspendedMatches: 0,
      injuredWeeks: world.career.injuredWeeks ?? 0,
      injuryLabel: (world.career.injuredWeeks ?? 0) > 0 ? world.career.injuryLabel : undefined,
      retired: world.mode !== 'MANAGER' && (userPlayer?.age ?? 20) >= 40 ? true : world.career.retired,
    },
    managerCareer: world.managerCareer
      ? {
          ...world.managerCareer,
          youthProspects: (world.managerCareer.youthProspects ?? []).map((yp) => ({
            ...yp,
            age: yp.age + 1,
            ovr: yp.ovr < yp.pot ? Math.min(yp.pot, yp.ovr + (Math.random() < 0.6 ? 1 : 0)) : yp.ovr,
          })),
          preContracts: [],
          boardObjective: (() => {
            const c = clubs[world.managerCareer!.clubId];
            const l = newLeagues.find((lg) => lg.clubIds.includes(c?.id ?? ''));
            return c ? generateBoardObjective(c, l) : world.managerCareer!.boardObjective;
          })(),
          scoutedThisSeason: false,
          seasonTicketRevenue: 0,
          seasonMerchRevenue: 0,
          seasonWageExpense: 0,
          seasonScoutWageExpense: 0,
          seasonCoachWageExpense: 0,
          seasonStadiumMaintenance: 0,
          seasonPrizeMoney: 0,
          seasonStadiumSpend: 0,
        }
      : undefined,
    preseasonTournamentAwardedSeason: undefined,
    preseasonFixtures: buildPreseasonFixtures(
      world.managerCareer
        ? world.managerCareer.clubId
        : players[world.career.playerId]?.clubId ?? Object.keys(clubs)[0],
      clubs
    ),
    news: [
      {
        id: uid('news'),
        week: 1,
        season: newSeason,
        category: 'CAREER',
        headline: `Season ${newSeason} Kicks Off!`,
        body: `A brand new campaign begins across the 3-tier pyramid, National Cup, and Champions Shield.`,
      },
      ...world.news.slice(0, 15),
    ],
  };

  if (nextSeasonWorld.career.agreedTransfer) {
    nextSeasonWorld = executeTransferMove(nextSeasonWorld, nextSeasonWorld.career.agreedTransfer);
  }

  return nextSeasonWorld;
}
