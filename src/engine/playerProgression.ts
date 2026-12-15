import type { Club, DetailedAttributes, PlayerAttributes, SquadRole, TransferOffer, WorldState } from '../types/game';
import { generateBoardObjective } from '../data/worldGenerator';
import {
  ALL_SHOP_ITEMS,
  getActiveSponsorIds,
  getInitialStockPrices,
  getOwnedShopTotals,
  SPONSOR_DEALS,
} from '../data/careerExtras';
import {
  calculateMarketValue,
  calculateOvr,
  calculateWeeklyWage,
  clamp,
  getNextTransferWindowLabel,
  getPopularityCapForClub,
  getPositionalDepth,
  getPositionGroup,
  isTransferCooldownActive,
  isTransferWindowOpen,
  pick,
  randInt,
  uid,
} from '../utils/helpers';

export interface TrainingDrill {
  id: string;
  name: string;
  description: string;
  primaryStat: keyof PlayerAttributes;
  xpReward: number;
  gradeBonus: string;
}

export const TRAINING_DRILLS: TrainingDrill[] = [
  {
    id: 'shooting',
    name: 'Clinical Finishing Drill',
    description: '1v1s, volleys, and edge-of-box target practice.',
    primaryStat: 'sho',
    xpReward: 48,
    gradeBonus: '+XP & Sharpness',
  },
  {
    id: 'passing',
    name: 'Rondo & Vision',
    description: 'Tight-space one-touch triangles and long switches.',
    primaryStat: 'pas',
    xpReward: 48,
    gradeBonus: '+XP & Composure',
  },
  {
    id: 'dribbling',
    name: 'Slalom & 1v1 Skill',
    description: 'Close-control agility cones and beat-the-man duels.',
    primaryStat: 'dri',
    xpReward: 48,
    gradeBonus: '+XP & Flair',
  },
  {
    id: 'pace',
    name: 'Explosive Sprint & HIIT',
    description: 'Acceleration bursts and match-engine stamina work.',
    primaryStat: 'pac',
    xpReward: 48,
    gradeBonus: '+XP & Stamina',
  },
  {
    id: 'defending',
    name: 'Pressing & Tackling',
    description: 'Timed interceptions, blocks, and shoulder duels.',
    primaryStat: 'def',
    xpReward: 48,
    gradeBonus: '+XP & Positioning',
  },
  {
    id: 'physical',
    name: 'Strength & Aerials',
    description: 'Gym power work and contested box headers.',
    primaryStat: 'phy',
    xpReward: 48,
    gradeBonus: '+XP & Strength',
  },
];

export function getLeagueOvrCap(world: WorldState, clubId: string): {
  leagueName: string;
  leagueMaxOvr: number;
  leagueCap: number;
} {
  const league = world.leagues.find((l) => l.clubIds.includes(clubId));
  if (!league) {
    return { leagueName: 'League', leagueMaxOvr: 95, leagueCap: 100 };
  }
  const leagueMaxOvr = Math.max(
    ...league.clubIds.map((id) => world.clubs[id]?.ovr ?? 60)
  );
  return {
    leagueName: league.name,
    leagueMaxOvr,
    leagueCap: Math.min(100, leagueMaxOvr + 5),
  };
}

export function getPlayerOvrCeiling(world: WorldState, player: { clubId: string; ovr: number; pot: number; seasonStartOvr?: number }): {
  leagueName: string;
  leagueCap: number;
  seasonCap: number;
  effectiveCap: number;
} {
  const { leagueName, leagueCap } = getLeagueOvrCap(world, player.clubId);
  const seasonCap = Math.min(100, (player.seasonStartOvr ?? player.ovr) + 10);
  return {
    leagueName,
    leagueCap,
    seasonCap,
    effectiveCap: Math.min(100, player.pot, leagueCap, seasonCap),
  };
}

export type TrainingGrade = 'A' | 'B' | 'C' | 'D' | 'F';

const TRAINING_GRADE_CONFIG: Record<
  TrainingGrade,
  { mult: number; trustDelta: number; formDelta: number; moraleDelta: number }
> = {
  A: { mult: 1.4, trustDelta: 5, formDelta: 3, moraleDelta: 2 },
  B: { mult: 1.1, trustDelta: 3, formDelta: 2, moraleDelta: 2 },
  C: { mult: 0.85, trustDelta: 0, formDelta: 1, moraleDelta: 1 },
  D: { mult: 0.6, trustDelta: -3, formDelta: -1, moraleDelta: 0 },
  F: { mult: 0.35, trustDelta: -5, formDelta: -2, moraleDelta: -2 },
};

export function runTrainingDrill(
  world: WorldState,
  drill: TrainingDrill
): { world: WorldState; grade: TrainingGrade; trustDelta: number; xpGained: number; leveledUp: boolean } {
  if (world.career.trainedThisWeek) {
    return { world, grade: 'C', trustDelta: 0, xpGained: 0, leveledUp: false };
  }

  const user = world.players[world.career.playerId];
  const teamOvr = world.clubs[user.clubId]?.ovr ?? 65;
  const statVal = user.attributes[drill.primaryStat];
  const shopTotals = getOwnedShopTotals(world.career.ownedItems);
  const roll = Math.random() + (statVal - teamOvr) * 0.012 + shopTotals.drillRollBonus;
  const grade: TrainingGrade =
    roll >= 0.80 ? 'A' : roll >= 0.50 ? 'B' : roll >= 0.25 ? 'C' : roll >= 0.10 ? 'D' : 'F';

  const { mult, trustDelta, formDelta, moraleDelta } = TRAINING_GRADE_CONFIG[grade];
  const devRate = user.developmentRate ?? 1.0;
  const xpGained = Math.round(drill.xpReward * mult * devRate * (1 + shopTotals.xpMultBonus));

  let xp = world.career.xp + xpGained;
  let xpToNext = world.career.xpToNext;
  let skillPoints = world.career.skillPoints;
  let leveledUp = false;

  while (xp >= xpToNext) {
    xp -= xpToNext;
    skillPoints += 1;
    xpToNext = Math.round(xpToNext * 1.15);
    leveledUp = true;
  }

  const nextUser = {
    ...user,
    form: clamp(user.form + formDelta, 40, 99),
  };

  return {
    grade,
    trustDelta,
    xpGained,
    leveledUp,
    world: {
      ...world,
      players: { ...world.players, [user.id]: nextUser },
      career: {
        ...world.career,
        xp,
        xpToNext,
        skillPoints,
        trainedThisWeek: true,
        managerTrust: clamp(world.career.managerTrust + trustDelta, 0, 100),
        morale: clamp(world.career.morale + moraleDelta, 0, 100),
      },
    },
  };
}

export function sellPersonalItem(world: WorldState, itemId: string): WorldState {
  const item = ALL_SHOP_ITEMS.find((i) => i.id === itemId);
  if (!item || (item.category !== 'CARS' && item.category !== 'HOUSES')) return world;

  const owned = world.career.ownedItems ?? [];
  if (!owned.includes(item.id)) return world;

  const resaleValue =
    item.category === 'HOUSES' ? Math.round(item.cost * 1.05) : Math.round(item.cost * 0.75);

  return {
    ...world,
    career: {
      ...world.career,
      bankBalance: (world.career.bankBalance ?? 0) + resaleValue,
      ownedItems: owned.filter((id) => id !== item.id),
    },
  };
}

export function spendSkillPoint(world: WorldState, stat: keyof PlayerAttributes): WorldState {
  if (world.career.skillPoints <= 0) return world;
  const user = world.players[world.career.playerId];
  if (user.attributes[stat] >= 100) return world;

  const newAttr = {
    ...user.attributes,
    [stat]: clamp(user.attributes[stat] + 1, 1, 100),
  };

  let newDetailed: DetailedAttributes | undefined = user.detailed ? { ...user.detailed } : undefined;
  if (newDetailed) {
    const statGroups: Record<keyof PlayerAttributes, (keyof DetailedAttributes)[]> = {
      pac: ['acceleration', 'sprintSpeed'],
      sho: ['finishing', 'shotPower', 'longShots', 'volleys', 'penalties'],
      pas: ['vision', 'crossing', 'shortPassing', 'longPassing', 'curve'],
      dri: ['agility', 'balance', 'reactions', 'ballControl', 'dribbling'],
      def: ['interceptions', 'headingAccuracy', 'defensiveAwareness', 'standingTackle', 'slidingTackle'],
      phy: ['jumping', 'stamina', 'strength', 'aggression'],
    };
    for (const sub of statGroups[stat]) {
      newDetailed[sub] = clamp(newDetailed[sub] + 1, 1, 100);
    }
  }

  const newOvr = calculateOvr(user.position, newAttr);
  const { effectiveCap } = getPlayerOvrCeiling(world, user);
  if (newOvr > user.ovr && newOvr > effectiveCap) {
    return world;
  }

  const newValue = calculateMarketValue(newOvr, user.age, user.position, user.pot);

  return {
    ...world,
    players: {
      ...world.players,
      [user.id]: {
        ...user,
        attributes: newAttr,
        detailed: newDetailed,
        ovr: newOvr,
        value: newValue,
      },
    },
    career: {
      ...world.career,
      skillPoints: world.career.skillPoints - 1,
      peakOvr: Math.max(world.career.peakOvr ?? user.ovr, newOvr),
    },
  };
}

export function purchasePersonalItem(world: WorldState, itemId: string): WorldState {
  const item = ALL_SHOP_ITEMS.find((i) => i.id === itemId);
  if (!item) return world;

  const owned = world.career.ownedItems ?? [];
  if (owned.includes(item.id)) return world;

  const balance = world.career.bankBalance ?? 0;
  if (balance < item.cost) return world;

  const user = world.players[world.career.playerId];
  const activeSponsorIds = new Set(getActiveSponsorIds(world.career));
  const totalSponsorWeekly = SPONSOR_DEALS.filter((s) => activeSponsorIds.has(s.id)).reduce(
    (sum, s) => sum + s.weeklyPay,
    0
  );
  const weeklyIncome = (user?.wage ?? 0) + totalSponsorWeekly;
  const currentUpkeep = getOwnedShopTotals(owned).weeklyUpkeep;
  if (item.weeklyUpkeep > 0 && currentUpkeep + item.weeklyUpkeep > weeklyIncome) {
    return world;
  }

  return {
    ...world,
    career: {
      ...world.career,
      bankBalance: balance - item.cost,
      ownedItems: [...owned, item.id],
      managerTrust: clamp(world.career.managerTrust + (item.instantTrustBonus ?? 0), 0, 100),
      morale: clamp(world.career.morale + (item.instantMoraleBonus ?? 0), 0, 100),
    },
  };
}

export function generateTransferOffers(world: WorldState, count = 2): TransferOffer[] {
  if (
    isTransferCooldownActive(
      world.season,
      world.currentWeek,
      world.career.transferCooldownUntil
    )
  ) {
    return [];
  }

  const user = world.players[world.career.playerId];
  const currentClub = world.clubs[user.clubId];

  // Find domestic + euro clubs whose OVR matches user's level (within -5 to +7)
  const candidates = Object.values(world.clubs).filter((c) => {
    if (c.id === currentClub.id) return false;
    const diff = c.ovr - user.ovr;
    return diff >= -6 && diff <= 8;
  });

  if (candidates.length === 0) return [];

  const offers: TransferOffer[] = [];
  const used = new Set<string>();

  for (let i = 0; i < count; i++) {
    const club = pick(candidates);
    if (used.has(club.id)) continue;
    used.add(club.id);

    const extremelyLowTrust = world.career.managerTrust <= 25;
    const isFreeTransfer =
      user.contractYears === 0 || (user.contractYears === 1 && world.currentWeek >= 27);
    const isLoan =
      !isFreeTransfer &&
      (world.career.loanRequested ||
        (extremelyLowTrust && !world.career.transferRequested && Math.random() < 0.75) ||
        (user.ovr < club.ovr - 2 && Math.random() < 0.35));
    const role: SquadRole =
      user.ovr >= club.ovr + 2
        ? 'Crucial'
        : user.ovr >= club.ovr - 1
        ? 'Important'
        : user.ovr >= club.ovr - 4
        ? 'Rotation'
        : 'Prospect';

    const baseOfferedWage = Math.max(
      user.wage + 500,
      calculateWeeklyWage(Math.max(user.ovr, club.ovr - 2))
    );
    const offeredWage = isFreeTransfer
      ? Math.round((baseOfferedWage * 1.12) / 100) * 100
      : baseOfferedWage;
    const fee = isLoan || isFreeTransfer ? 0 : Math.round(user.value * (randInt(95, 125) / 100));
    const releaseClause = isLoan
      ? undefined
      : Math.random() < 0.3
      ? 0
      : Math.max(50000, Math.round((user.value * (randInt(140, 200) / 100)) / 50000) * 50000);

    offers.push({
      id: uid('offer'),
      fromClubId: club.id,
      type: isLoan ? 'LOAN' : 'TRANSFER',
      fee,
      offeredWage,
      contractYears: isLoan ? 1 : randInt(3, 5),
      squadRole: role,
      releaseClause,
      patience: randInt(75, 100),
      negotiationRounds: 0,
      negotiationStatus: 'OPEN',
      expiresWeek: world.currentWeek + 5,
      message: isLoan
        ? `${club.name} want to bring ${user.name} in on a 1-year loan as a ${role} player.`
        : isFreeTransfer
        ? `${club.name} have offered a FREE TRANSFER ${
            user.contractYears === 1 ? 'pre-contract ' : ''
          }deal to make ${user.name} a ${role} player.`
        : `${club.name} have tabled a formal bid to make ${user.name} a ${role} squad member.`,
    });
  }

  return offers;
}

const ROLE_ORDER: SquadRole[] = ['Prospect', 'Rotation', 'Important', 'Crucial'];

export interface ContractNegotiationProposal {
  wage: number;
  contractYears: number;
  squadRole: SquadRole;
  releaseClause: number; // 0 = no release clause
}

export function negotiateTransferOffer(
  world: WorldState,
  offerId: string,
  proposal: ContractNegotiationProposal
): WorldState {
  const offer = world.career.pendingOffers.find((o) => o.id === offerId);
  if (!offer || offer.negotiationStatus === 'WALKED_AWAY') return world;

  const user = world.players[world.career.playerId];
  const fromClub = world.clubs[offer.fromClubId];
  if (!user || !fromClub) return world;

  const round = (offer.negotiationRounds ?? 0) + 1;
  const currentPatience = offer.patience ?? 85;
  const isLoan = offer.type === 'LOAN';

  // Club's expected monetary values
  const expectedWage = Math.max(user.wage + 500, calculateWeeklyWage(Math.max(user.ovr, fromClub.ovr - 2)));
  const naturalRole: SquadRole =
    user.ovr >= fromClub.ovr + 2
      ? 'Crucial'
      : user.ovr >= fromClub.ovr - 1
      ? 'Important'
      : user.ovr >= fromClub.ovr - 4
      ? 'Rotation'
      : 'Prospect';

  const naturalRoleIdx = ROLE_ORDER.indexOf(naturalRole);
  const proposedRoleIdx = ROLE_ORDER.indexOf(proposal.squadRole);
  const roleDiff = proposedRoleIdx - naturalRoleIdx;

  // Accept any non-negative wage, contract length >= 1, and release clause >= 0 without hard caps
  const proposedWage = Math.max(0, Math.round(proposal.wage));
  const proposedYears = Math.max(1, Math.round(proposal.contractYears));
  const proposedClause = isLoan ? 0 : Math.max(0, Math.round(proposal.releaseClause));

  // Release clause expectation (permanent transfers only)
  const minAcceptableClause = Math.max(50000, Math.round((user.value * 1.15) / 50000) * 50000);
  const targetClause = Math.max(50000, Math.round((user.value * 1.6) / 50000) * 50000);
  const clauseIsLow = !isLoan && proposedClause > 0 && proposedClause < minAcceptableClause;
  const clauseBonus = !isLoan && (proposedClause === 0 || proposedClause >= targetClause) ? 0.06 : 0;

  // Contract length expectation
  const idealMinYears = isLoan ? 1 : user.age >= 32 ? 1 : 3;
  const idealMaxYears = isLoan ? 1 : 6;
  const lengthPenalty = !isLoan
    ? proposedYears < idealMinYears
      ? (idealMinYears - proposedYears) * 0.05
      : proposedYears > idealMaxYears
      ? (proposedYears - idealMaxYears) * 0.04
      : 0
    : proposedYears > 1
    ? (proposedYears - 1) * 0.06
    : 0;

  // Wage ceiling adjusted by role concession, length & release clause generosity
  const roleAdjustment = roleDiff > 0 ? -roleDiff * 0.08 : Math.abs(roleDiff) * 0.04;
  const maxWageFactor = 1.25 + clauseBonus + roleAdjustment - lengthPenalty;
  const maxAcceptableWage = Math.round((expectedWage * Math.max(1.0, maxWageFactor)) / 100) * 100;

  // Measure how close the player's request is to the club's expected monetary values & terms
  const wageGapRatio =
    proposedWage <= maxAcceptableWage
      ? 0
      : (proposedWage - maxAcceptableWage) / Math.max(1, expectedWage);
  const clauseGapRatio = clauseIsLow
    ? (minAcceptableClause - proposedClause) / Math.max(1, minAcceptableClause)
    : 0;
  const roleGap = Math.max(0, roleDiff) * 0.16;
  const lengthGap = lengthPenalty * 1.8;

  const totalGap = wageGapRatio + clauseGapRatio * 0.85 + roleGap + lengthGap;

  let nextOffer: TransferOffer;

  if (totalGap <= 0) {
    nextOffer = {
      ...offer,
      offeredWage: proposedWage,
      contractYears: proposedYears,
      squadRole: proposal.squadRole,
      releaseClause: isLoan ? undefined : proposedClause,
      patience: currentPatience,
      negotiationRounds: round,
      negotiationStatus: 'ACCEPTED',
      lastResponse: `${fromClub.name} accepted your contract terms! Click "Accept & Sign" to complete the move.`,
    };
  } else {
    // Patience drops based on how far the request is from the club's expected values
    const patienceLoss = clamp(Math.round(10 + totalGap * 48), 8, 100);
    const nextPatience = Math.max(0, currentPatience - patienceLoss);

    if (nextPatience <= 0) {
      nextOffer = {
        ...offer,
        patience: 0,
        negotiationRounds: round,
        negotiationStatus: 'WALKED_AWAY',
        lastResponse: `${fromClub.name} ran out of patience with the gap in valuation and walked away.`,
      };
    } else {
      // Counter-offer flexibility scales with remaining patience and closeness to expected values
      const closeness = clamp(1 - totalGap / 1.5, 0.12, 0.75);
      const patienceFactor = clamp(nextPatience / 100, 0.2, 1);
      const concession = clamp(closeness * (0.55 + patienceFactor * 0.45), 0.1, 0.75);

      const wageTarget = Math.min(proposedWage, Math.round(maxAcceptableWage * (1 + 0.08 * patienceFactor)));
      const counterWage =
        proposedWage <= maxAcceptableWage
          ? proposedWage
          : Math.round((offer.offeredWage + (wageTarget - offer.offeredWage) * concession) / 100) * 100;

      const counterRoleIdx = clamp(
        roleDiff > 0 ? Math.min(proposedRoleIdx, naturalRoleIdx + (nextPatience >= 50 ? 1 : 0)) : proposedRoleIdx,
        0,
        ROLE_ORDER.length - 1
      );
      const counterRole = ROLE_ORDER[counterRoleIdx];

      const counterYears = isLoan
        ? Math.min(proposedYears, 2)
        : clamp(
            Math.round(proposedYears < idealMinYears ? (proposedYears + idealMinYears) / 2 : Math.min(proposedYears, idealMaxYears)),
            1,
            Math.max(idealMaxYears, proposedYears)
          );

      const counterClause = isLoan
        ? undefined
        : proposedClause === 0
        ? 0
        : clauseIsLow
        ? Math.max(
            minAcceptableClause,
            Math.round(((proposedClause + targetClause * (1 - concession * 0.35)) / (2 - concession * 0.35)) / 50000) * 50000
          )
        : proposedClause;

      nextOffer = {
        ...offer,
        offeredWage: Math.max(0, counterWage),
        contractYears: counterYears,
        squadRole: counterRole,
        releaseClause: counterClause,
        patience: nextPatience,
        negotiationRounds: round,
        negotiationStatus: 'COUNTERED',
        lastResponse: `${fromClub.name} countered with updated terms (Patience: ${nextPatience}%).`,
      };
    }
  }

  return {
    ...world,
    career: {
      ...world.career,
      pendingOffers: world.career.pendingOffers.map((o) => (o.id === offerId ? nextOffer : o)),
    },
  };
}

export function executeTransferMove(world: WorldState, offer: TransferOffer): WorldState {
  const user = world.players[world.career.playerId];
  const oldClub = world.clubs[user.clubId];
  const newClub = world.clubs[offer.fromClubId];
  if (!oldClub || !newClub) return world;

  const updatedOldClub = {
    ...oldClub,
    playerIds: oldClub.playerIds.filter((id) => id !== user.id),
  };
  const updatedNewClub = {
    ...newClub,
    playerIds: [...newClub.playerIds, user.id],
  };

  const updatedUser = {
    ...user,
    clubId: newClub.id,
    wage: offer.offeredWage,
    contractYears: offer.contractYears,
    releaseClause: offer.type === 'LOAN' ? undefined : offer.releaseClause || undefined,
  };

  const nextPlayers = {
    ...world.players,
    [user.id]: updatedUser,
  };
  const newClubDepth = getPositionalDepth(nextPlayers, updatedNewClub, updatedUser);
  const baseRoleTrust = offer.squadRole === 'Crucial' ? 78 : offer.squadRole === 'Important' ? 66 : 54;
  const depthTrustOffset =
    newClubDepth.depthRank === 1 ? 6 : newClubDepth.depthRank === 2 ? 0 : -8;

  return {
    ...world,
    clubs: {
      ...world.clubs,
      [oldClub.id]: updatedOldClub,
      [newClub.id]: updatedNewClub,
    },
    players: nextPlayers,
    career: {
      ...world.career,
      squadRole: offer.squadRole,
      managerTrust: clamp(baseRoleTrust + depthTrustOffset, 20, 95),
      morale: 85,
      transferRequested: false,
      loanRequested: false,
      seasonsAtClub: 1,
      pendingOffers: [],
      agreedTransfer: undefined,
      transferCooldownUntil:
        world.currentWeek < 27
          ? { season: world.season, week: 27 }
          : { season: world.season + 1, week: 1 },
    },
    news: [
      {
        id: uid('news'),
        week: world.currentWeek,
        season: world.season,
        category: 'TRANSFER',
        headline: `OFFICIAL: ${user.name} joins ${newClub.name}!`,
        body: `${newClub.name} have completed the ${offer.type === 'LOAN' ? 'loan' : 'signing'} of ${user.name} from ${oldClub.name} on a ${offer.contractYears}-year deal.`,
      },
      ...world.news.slice(0, 20),
    ],
  };
}

export function acceptTransferOffer(world: WorldState, offerId: string): WorldState {
  if (
    isTransferCooldownActive(
      world.season,
      world.currentWeek,
      world.career.transferCooldownUntil
    )
  ) {
    return world;
  }
  const offer = world.career.pendingOffers.find((o) => o.id === offerId);
  if (!offer || offer.negotiationStatus === 'WALKED_AWAY') return world;

  if (isTransferWindowOpen(world.currentWeek, world.phase)) {
    return executeTransferMove(world, offer);
  }

  // Outside the transfer window: agree to the contract now, complete move when the next window opens
  const user = world.players[world.career.playerId];
  const newClub = world.clubs[offer.fromClubId];
  if (!user || !newClub) return world;

  const nextWindow = getNextTransferWindowLabel(world.currentWeek);

  return {
    ...world,
    career: {
      ...world.career,
      agreedTransfer: offer,
      pendingOffers: world.career.pendingOffers.filter((o) => o.id !== offerId),
    },
    news: [
      {
        id: uid('news'),
        week: world.currentWeek,
        season: world.season,
        category: 'TRANSFER',
        headline: `PRE-AGREED: ${user.name} agrees terms with ${newClub.name}`,
        body: `${user.name} has agreed a ${offer.contractYears}-year ${offer.type === 'LOAN' ? 'loan' : 'transfer'} deal with ${newClub.name}, but cannot leave until the transfer window opens in ${nextWindow}.`,
      },
      ...world.news.slice(0, 20),
    ],
  };
}

export function negotiateCurrentContract(
  world: WorldState,
  proposal: ContractNegotiationProposal
): { world: WorldState; accepted: boolean; message: string } {
  const user = world.players[world.career.playerId];
  const club = world.clubs[user.clubId];
  if (!user || !club) {
    return { world, accepted: false, message: 'Club not found.' };
  }

  const naturalRole: SquadRole =
    user.ovr >= club.ovr + 2
      ? 'Crucial'
      : user.ovr >= club.ovr - 1
      ? 'Important'
      : user.ovr >= club.ovr - 4
      ? 'Rotation'
      : 'Prospect';
  const roleDiff = ROLE_ORDER.indexOf(proposal.squadRole) - ROLE_ORDER.indexOf(naturalRole);

  const expectedWage = Math.max(user.wage, calculateWeeklyWage(Math.max(user.ovr, club.ovr - 1)));
  const trustBonus = (world.career.managerTrust - 50) * 0.004;
  const maxWage = Math.round((expectedWage * clamp(1.22 + trustBonus - Math.max(0, roleDiff) * 0.08, 0.95, 1.45)) / 100) * 100;
  const minClause = Math.max(50000, Math.round((user.value * 1.15) / 50000) * 50000);

  const proposedWage = Math.max(0, Math.round(proposal.wage));
  const proposedYears = Math.max(1, Math.round(proposal.contractYears));
  const proposedClause = Math.max(0, Math.round(proposal.releaseClause));

  if (proposedWage > maxWage) {
    return {
      world,
      accepted: false,
      message: `${club.name} rejected the wage demand. They are willing to go up to ~$${maxWage.toLocaleString()}/wk.`,
    };
  }
  if (roleDiff > 1) {
    return {
      world,
      accepted: false,
      message: `${club.name} cannot guarantee a ${proposal.squadRole} role right now (best fit: ${naturalRole}).`,
    };
  }
  if (proposedClause > 0 && proposedClause < minClause) {
    return {
      world,
      accepted: false,
      message: `${club.name} want a release clause of at least $${minClause.toLocaleString()} (or no clause).`,
    };
  }

  return {
    accepted: true,
    message: `${club.name} agreed to your new ${proposedYears}-year contract at $${proposedWage.toLocaleString()}/wk!`,
    world: {
      ...world,
      players: {
        ...world.players,
        [user.id]: {
          ...user,
          wage: proposedWage,
          contractYears: proposedYears,
          releaseClause: proposedClause || undefined,
        },
      },
      career: {
        ...world.career,
        squadRole: proposal.squadRole,
        morale: clamp(world.career.morale + 6, 0, 100),
      },
      news: [
        {
          id: uid('news'),
          week: world.currentWeek,
          season: world.season,
          category: 'CAREER',
          headline: `NEW DEAL: ${user.name} extends stay at ${club.name}`,
          body: `${user.name} signed a new ${proposedYears}-year contract worth $${proposedWage.toLocaleString()}/wk as a ${proposal.squadRole} player.`,
        },
        ...world.news.slice(0, 20),
      ],
    },
  };
}

export function answerPostMatchInterview(world: WorldState, optionId: string): { world: WorldState; reply: string } {
  const interview = world.career.pendingInterview;
  if (!interview) return { world, reply: '' };

  const opt = interview.options.find((o) => o.id === optionId);
  if (!opt) return { world, reply: '' };

  const popCap = getPopularityCapForClub(
    world.leagues,
    world.players[world.career.playerId]?.clubId ?? ''
  );
  return {
    reply: opt.reply,
    world: {
      ...world,
      career: {
        ...world.career,
        pendingInterview: null,
        managerTrust: clamp(world.career.managerTrust + opt.trustDelta, 0, 100),
        morale: clamp(world.career.morale + opt.moraleDelta, 0, 100),
        fanPopularity: clamp(world.career.fanPopularity + opt.popDelta, 0, popCap),
      },
    },
  };
}

export function retireCareer(world: WorldState): WorldState {
  return {
    ...world,
    career: {
      ...world.career,
      retired: true,
    },
  };
}

export interface RetirementManagerOption {
  club: Club;
  leagueName: string;
  reason: string;
}

export function getRetirementManagerOptions(world: WorldState): {
  startingRep: number;
  options: RetirementManagerOption[];
} {
  const user = world.players[world.career.playerId];
  const peakOvr = Math.max(world.career.peakOvr ?? user?.ovr ?? 70, user?.ovr ?? 70);
  const trophies = world.career.trophies.length;
  const awards = (world.career.awards ?? []).length;
  const startingRep = clamp(Math.round(28 + Math.max(0, peakOvr - 65) * 0.8 + trophies * 3 + awards * 4), 30, 85);

  const leagueById = new Map(world.leagues.map((l) => [l.id, l]));
  const allClubs = Object.values(world.clubs).filter((c) => leagueById.has(c.leagueId));
  const pickedIds = new Set<string>();
  const options: RetirementManagerOption[] = [];

  const addOption = (club: Club | undefined, reason: string) => {
    if (!club || pickedIds.has(club.id)) return;
    pickedIds.add(club.id);
    options.push({
      club,
      leagueName: leagueById.get(club.leagueId)?.name ?? 'League',
      reason,
    });
  };

  const finalClub = user ? world.clubs[user.clubId] : undefined;
  if (finalClub && leagueById.has(finalClub.leagueId)) {
    addOption(finalClub, 'Your final club — step straight from the dressing room to the dugout');
  }

  const domesticClubs = allClubs
    .filter((c) => !pickedIds.has(c.id) && (!finalClub || c.country === finalClub.country))
    .sort((a, b) => Math.abs(a.reputation - startingRep) - Math.abs(b.reputation - startingRep));
  if (domesticClubs[0]) {
    addOption(domesticClubs[0], 'Domestic club matching your managerial reputation');
  }

  const underdogClubs = allClubs
    .filter((c) => !pickedIds.has(c.id) && (leagueById.get(c.leagueId)?.tier ?? 1) >= 2)
    .sort((a, b) => Math.abs(a.reputation - Math.max(35, startingRep - 12)) - Math.abs(b.reputation - Math.max(35, startingRep - 12)));
  if (underdogClubs[0]) {
    addOption(underdogClubs[0], 'Lower-tier project offering patience & a promotion push');
  }

  const abroadClubs = allClubs
    .filter((c) => !pickedIds.has(c.id) && (!finalClub || c.country !== finalClub.country))
    .sort((a, b) => Math.abs(a.reputation - startingRep) - Math.abs(b.reputation - startingRep));
  if (abroadClubs[0]) {
    addOption(abroadClubs[0], 'Foreign league challenge to test your tactics abroad');
  }

  return { startingRep, options };
}

export function transitionRetiredPlayerToManager(world: WorldState, targetClubId: string): WorldState {
  const user = world.players[world.career.playerId];
  const targetClub = world.clubs[targetClubId];
  if (!user || !targetClub) return world;

  const { startingRep } = getRetirementManagerOptions(world);
  const targetLeague = world.leagues.find((l) => l.id === targetClub.leagueId);
  const boardObjective = generateBoardObjective(targetClub, targetLeague);

  // Remove the retired user player from active club rosters so they don't appear on the pitch
  const updatedClubs: Record<string, Club> = { ...world.clubs };
  const oldClub = updatedClubs[user.clubId];
  if (oldClub) {
    updatedClubs[oldClub.id] = {
      ...oldClub,
      playerIds: oldClub.playerIds.filter((id) => id !== user.id),
    };
  }
  const cleanTargetClub = updatedClubs[targetClub.id];
  const startingXiIds = [...cleanTargetClub.playerIds]
    .sort((a, b) => (world.players[b]?.ovr ?? 0) - (world.players[a]?.ovr ?? 0))
    .slice(0, 11);

  return {
    ...world,
    mode: 'MANAGER',
    clubs: updatedClubs,
    players: {
      ...world.players,
      [user.id]: {
        ...user,
        isUser: false,
      },
    },
    managerCareer: {
      clubId: cleanTargetClub.id,
      managerName: user.name,
      managerNationality: user.nationality,
      managerReputation: startingRep,
      boardConfidence: 75,
      boardObjective,
      jobOffers: [],
      trophies: [],
      history: [],
      youthProspects: [],
      scoutedThisSeason: false,
      startingXiIds,
    },
    news: [
      {
        id: uid('news'),
        week: world.currentWeek,
        season: world.season,
        category: 'CAREER',
        headline: `FROM PITCH TO DUGOUT: ${user.name} named ${cleanTargetClub.name} manager!`,
        body: `After ${world.career.careerApps} appearances, ${world.career.careerGoals} goals, and ${world.career.trophies.length} trophies as a player, ${user.name} begins a new chapter as head coach of ${cleanTargetClub.name}.`,
      },
      ...world.news.slice(0, 25),
    ],
  };
}

export function signSponsorDeal(world: WorldState, sponsorId: string): WorldState {
  const deal = SPONSOR_DEALS.find((s) => s.id === sponsorId);
  if (!deal) return world;
  if (world.career.fanPopularity < deal.minPopularity) return world;

  const currentIds = getActiveSponsorIds(world.career);
  if (currentIds.includes(deal.id)) return world;

  return {
    ...world,
    career: {
      ...world.career,
      activeSponsorIds: [...currentIds, deal.id],
    },
  };
}

export function findLeagueRival(world: WorldState) {
  const user = world.players[world.career.playerId];
  if (!user) return undefined;

  if (world.career.rivalPlayerId && world.players[world.career.rivalPlayerId]) {
    const existing = world.players[world.career.rivalPlayerId];
    if (existing.clubId !== user.clubId) return existing;
  }

  const userLeague = world.leagues.find((l) => l.clubIds.includes(user.clubId));
  if (!userLeague) return undefined;

  const userGroup = getPositionGroup(user.position);
  const leagueClubSet = new Set(userLeague.clubIds);

  const candidates = Object.values(world.players).filter(
    (p) => !p.isUser && leagueClubSet.has(p.clubId) && p.clubId !== user.clubId
  );
  const sameGroup = candidates.filter((p) => getPositionGroup(p.position) === userGroup);
  const pool = sameGroup.length > 0 ? sameGroup : candidates;

  return [...pool].sort(
    (a, b) => Math.abs(a.ovr - Math.max(user.ovr, 72)) - Math.abs(b.ovr - Math.max(user.ovr, 72)) || b.ovr - a.ovr
  )[0];
}

export function buyStock(world: WorldState, ticker: string, shares: number): WorldState {
  const qty = Math.floor(shares);
  if (qty <= 0) return world;

  const prices = world.career.stockPrices ?? getInitialStockPrices();
  const price = prices[ticker];
  if (!price || price <= 0) return world;

  const totalCost = Number((qty * price).toFixed(2));
  const balance = world.career.bankBalance ?? 0;
  if (balance < totalCost) return world;

  const prevHoldings = world.career.stockHoldings ?? {};
  const prevQty = prevHoldings[ticker] ?? 0;
  const prevBasis = (world.career.stockCostBasis ?? {})[ticker] ?? price;
  const newQty = prevQty + qty;
  const newBasis = Number(((prevQty * prevBasis + totalCost) / newQty).toFixed(2));

  return {
    ...world,
    career: {
      ...world.career,
      bankBalance: Math.round(balance - totalCost),
      stockPrices: prices,
      stockHoldings: { ...prevHoldings, [ticker]: newQty },
      stockCostBasis: { ...(world.career.stockCostBasis ?? {}), [ticker]: newBasis },
    },
  };
}

export function sellStock(world: WorldState, ticker: string, shares: number): WorldState {
  const qty = Math.floor(shares);
  if (qty <= 0) return world;

  const prevHoldings = world.career.stockHoldings ?? {};
  const held = prevHoldings[ticker] ?? 0;
  const sellQty = Math.min(qty, held);
  if (sellQty <= 0) return world;

  const prices = world.career.stockPrices ?? getInitialStockPrices();
  const price = prices[ticker];
  if (!price || price <= 0) return world;

  const proceeds = Math.round(sellQty * price);
  const remaining = held - sellQty;
  const nextHoldings = { ...prevHoldings };
  const nextBasis = { ...(world.career.stockCostBasis ?? {}) };
  if (remaining > 0) {
    nextHoldings[ticker] = remaining;
  } else {
    delete nextHoldings[ticker];
    delete nextBasis[ticker];
  }

  return {
    ...world,
    career: {
      ...world.career,
      bankBalance: (world.career.bankBalance ?? 0) + proceeds,
      stockHoldings: nextHoldings,
      stockCostBasis: nextBasis,
    },
  };
}
