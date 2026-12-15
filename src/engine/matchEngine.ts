import type {
  Club,
  Fixture,
  KeyMomentChoice,
  KeyMomentPrompt,
  LiveMatchState,
  MatchEvent,
  MatchIntensity,
  Player,
  PositionGroup,
  WorldState,
} from '../types/game';
import { clamp, getPositionalDepth, getPositionGroup, pick, randInt, uid } from '../utils/helpers';
import { getDerbyInfo } from '../data/careerExtras';
import { getFormationFitSummary } from './managerEngine';

function pickScorer(club: Club, players: Record<string, Player>, allowUser = true): Player | null {
  const squad = club.playerIds
    .map((id) => players[id])
    .filter((p) => Boolean(p) && (allowUser || !p.isUser));
  if (squad.length === 0) return null;
  const weighted: Player[] = [];
  for (const p of squad) {
    let w = 1;
    if (p.position === 'ST') w = 16;
    else if (p.position === 'LW' || p.position === 'RW') w = 11;
    else if (p.position === 'CAM') w = 9;
    else if (p.position === 'LM' || p.position === 'RM') w = 7;
    else if (p.position === 'CM') w = 4;
    else if (p.position === 'CDM') w = 2;
    else if (p.position === 'CB' || p.position === 'LB' || p.position === 'RB') w = 1;
    else if (p.position === 'GK') w = 0;
    if (p.isUser) w = Math.round(w * 1.25);
    for (let i = 0; i < w; i++) weighted.push(p);
  }
  return weighted.length > 0 ? pick(weighted) : squad[0];
}

function getEffectiveClubRatings(club: Club, opp: Club, fitPct = 100): {
  attack: number;
  midfield: number;
  defense: number;
  ovr: number;
  tempo: number;
} {
  const parts = club.formation.split('-').map(Number).filter((n) => !Number.isNaN(n));
  const defenders = parts[0] ?? 4;
  const forwards = parts.length >= 2 ? parts[parts.length - 1] : 2;
  const midfielders = Math.max(2, 10 - defenders - forwards);

  let attMod = 0;
  let midMod = 0;
  let defMod = 0;
  let tempo = 1.0;

  if (defenders >= 5) {
    defMod += 2.2;
    attMod -= 1.2;
  } else if (defenders <= 3) {
    attMod += 1.8;
    defMod -= 1.4;
  }
  if (midfielders >= 5) midMod += 1.5;
  if (forwards >= 3) {
    attMod += 1.5;
    midMod -= 0.8;
  }

  switch (club.mentality) {
    case 'Park the Bus':
      attMod -= 4.0;
      midMod -= 1.5;
      defMod += 5.0;
      tempo = 0.78;
      break;
    case 'Defensive':
      attMod -= 2.0;
      defMod += 2.8;
      tempo = 0.88;
      break;
    case 'Attacking':
      attMod += 2.8;
      midMod += 0.5;
      defMod -= 1.8;
      tempo = 1.12;
      break;
    case 'High Pressure':
      attMod += 3.6;
      midMod += 1.8;
      defMod -= 2.5;
      tempo = 1.2;
      break;
    case 'Balanced':
    default:
      break;
  }

  // Playstyle tactic modifiers
  switch (club.playstyle) {
    case 'Gegenpressing':
      attMod += 1.5;
      midMod += 2.0;
      defMod -= 1.0;
      tempo *= 1.1;
      break;
    case 'Tiki-Taka':
      midMod += 3.0;
      attMod += 0.8;
      defMod -= 0.5;
      tempo *= 0.96;
      break;
    case 'Wing Play':
      attMod += 2.2;
      midMod += 0.5;
      defMod -= 0.8;
      tempo *= 1.06;
      break;
    case 'Counter-Attack':
      defMod += 2.0;
      attMod += 1.5;
      midMod -= 1.2;
      tempo *= 0.95;
      break;
    case 'Long Ball':
      attMod += 1.2;
      defMod += 1.2;
      midMod -= 1.5;
      tempo *= 1.04;
      break;
    case 'Balanced':
    default:
      break;
  }

  // Tactical matchup: Park the Bus / Defensive can frustrate High Pressure on the counter
  if (
    (club.mentality === 'Park the Bus' || club.mentality === 'Defensive') &&
    opp.mentality === 'High Pressure'
  ) {
    defMod += 1.4;
    attMod += 1.2;
  }

  const fitPenalty = fitPct < 100 ? (100 - fitPct) * 0.25 : 0;
  const attack = clamp(club.attack + attMod - fitPenalty, 35, 99);
  const midfield = clamp(club.midfield + midMod - fitPenalty, 35, 99);
  const defense = clamp(club.defense + defMod - fitPenalty, 35, 99);
  const ovr = Math.round(attack * 0.34 + midfield * 0.33 + defense * 0.33);
  return { attack, midfield, defense, ovr, tempo };
}

export function quickSimFixture(fixture: Fixture, world: WorldState): Fixture {
  const home = world.clubs[fixture.homeClubId];
  const away = world.clubs[fixture.awayClubId];
  if (!home || !away) return { ...fixture, played: true, homeGoals: 0, awayGoals: 0 };

  const mgrClubId = world.mode === 'MANAGER' ? world.managerCareer?.clubId : undefined;
  const mgrXi = world.managerCareer?.startingXiIds ?? [];
  const homeFit =
    mgrClubId === home.id && mgrXi.length > 0
      ? getFormationFitSummary(home, mgrXi, world.players).fitPct
      : 100;
  const awayFit =
    mgrClubId === away.id && mgrXi.length > 0
      ? getFormationFitSummary(away, mgrXi, world.players).fitPct
      : 100;

  const homeEff = getEffectiveClubRatings(home, away, homeFit);
  const awayEff = getEffectiveClubRatings(away, home, awayFit);

  const homeAdv = 3.2;
  const homePower = homeEff.attack * 0.4 + homeEff.midfield * 0.35 + homeEff.defense * 0.25 + homeAdv;
  const awayPower = awayEff.attack * 0.4 + awayEff.midfield * 0.35 + awayEff.defense * 0.25;

  const diff = (homePower - awayPower) / 14;
  const avgTempo = (homeEff.tempo + awayEff.tempo) / 2;
  const homeAttVsDef = (homeEff.attack - awayEff.defense) / 40;
  const awayAttVsDef = (awayEff.attack - homeEff.defense) / 40;

  const expectedHome = clamp((1.35 + diff * 0.55 + homeAttVsDef) * avgTempo, 0.3, 3.9);
  const expectedAway = clamp((1.10 - diff * 0.50 + awayAttVsDef) * avgTempo, 0.25, 3.6);

  const sampleGoals = (lambda: number) => {
    let g = 0;
    const L = Math.exp(-lambda);
    let p = 1;
    do {
      g++;
      p *= Math.random();
    } while (p > L && g < 7);
    return g - 1;
  };

  const homeGoals = sampleGoals(expectedHome);
  const awayGoals = sampleGoals(expectedAway);

  const goalScorers: NonNullable<Fixture['goalScorers']> = [];
  for (let i = 0; i < homeGoals; i++) {
    const s = pickScorer(home, world.players);
    if (s) {
      goalScorers.push({ playerId: s.id, playerName: s.name, clubId: home.id, minute: randInt(2, 90) });
    }
  }
  for (let i = 0; i < awayGoals; i++) {
    const s = pickScorer(away, world.players);
    if (s) {
      goalScorers.push({ playerId: s.id, playerName: s.name, clubId: away.id, minute: randInt(2, 90) });
    }
  }
  goalScorers.sort((a, b) => a.minute - b.minute);

  let penaltyWinnerId: string | undefined;
  const isKnockout =
    fixture.competitionType === 'DOMESTIC_CUP' ||
    (fixture.competitionType === 'CONTINENTAL_CUP' && !fixture.roundLabel.includes('Group') && !fixture.roundLabel.includes('League Phase')) ||
    (fixture.competitionType === 'WORLD_CUP' && !fixture.roundLabel.includes('Group')) ||
    (fixture.competitionType === 'CLUB_WORLD_CUP' && !fixture.roundLabel.includes('Group'));

  if (isKnockout && fixture.leg !== 1) {
    const isAggDraw =
      fixture.leg === 2
        ? homeGoals + (fixture.firstLegAwayGoals ?? 0) === awayGoals + (fixture.firstLegHomeGoals ?? 0)
        : homeGoals === awayGoals;
    if (isAggDraw) {
      const homePenProb = clamp(0.5 + (home.ovr - away.ovr) * 0.015, 0.35, 0.65);
      penaltyWinnerId = Math.random() < homePenProb ? home.id : away.id;
    }
  }

  const midDiff = homeEff.midfield - awayEff.midfield;
  const homePossession = clamp(Math.round(50 + midDiff * 0.55 + randInt(-5, 5)), 30, 70);
  const awayPossession = 100 - homePossession;
  const homeShots = Math.max(homeGoals + 1, Math.round(expectedHome * 5.2 + randInt(2, 6)));
  const awayShots = Math.max(awayGoals + 1, Math.round(expectedAway * 5.2 + randInt(2, 6)));
  const homeShotsOnTarget = clamp(Math.max(homeGoals, Math.round(homeShots * 0.42)), homeGoals, homeShots);
  const awayShotsOnTarget = clamp(Math.max(awayGoals, Math.round(awayShots * 0.42)), awayGoals, awayShots);
  const homeXg = Number(clamp(expectedHome * 0.85 + homeGoals * 0.28 + (Math.random() - 0.5) * 0.35, 0.15, 4.9).toFixed(2));
  const awayXg = Number(clamp(expectedAway * 0.85 + awayGoals * 0.28 + (Math.random() - 0.5) * 0.35, 0.15, 4.9).toFixed(2));
  const winClub = homeGoals >= awayGoals ? home : away;
  const motmScorer = goalScorers.find((g) => g.clubId === winClub.id) ?? goalScorers[0];
  const motmPlayerName = motmScorer?.playerName ?? pickScorer(winClub, world.players)?.name;
  const motmRating = Number(clamp(7.5 + Math.abs(homeGoals - awayGoals) * 0.35 + (motmScorer ? 0.5 : 0), 7.2, 9.8).toFixed(1));

  return {
    ...fixture,
    played: true,
    homeGoals,
    awayGoals,
    penaltyWinnerId,
    goalScorers,
    matchStats: {
      homePossession,
      awayPossession,
      homeShots,
      awayShots,
      homeShotsOnTarget,
      awayShotsOnTarget,
      homeXg,
      awayXg,
      motmPlayerName,
      motmRating,
    },
  };
}

export function initLiveMatch(fixture: Fixture, world: WorldState): LiveMatchState {
  const homeClub = world.clubs[fixture.homeClubId];
  const awayClub = world.clubs[fixture.awayClubId];
  const isManagerMode = world.mode === 'MANAGER';
  const userPlayer = isManagerMode ? undefined : world.players[world.career.playerId];
  const userNatId = userPlayer
    ? `nat_${userPlayer.nationality.toLowerCase().replace(/[^a-z0-9]/g, '_')}`
    : '';
  const managerClubId = world.managerCareer?.clubId ?? homeClub.id;
  const userTeamSide = isManagerMode
    ? homeClub.id === managerClubId
      ? 'HOME'
      : 'AWAY'
    : homeClub.id === userPlayer?.clubId || homeClub.id === userNatId
    ? 'HOME'
    : 'AWAY';
  const userClub = userTeamSide === 'HOME' ? homeClub : awayClub;

  // Determine if user starts (Player Mode only)
  let started = false;
  if (userPlayer) {
    const recentRatings = world.career.recentRatings ?? [];
    const recentAvg =
      recentRatings.length > 0
        ? recentRatings.reduce((sum, r) => sum + r, 0) / recentRatings.length
        : 6.6;
    const roleBonus =
      world.career.squadRole === 'Crucial'
        ? 0.22
        : world.career.squadRole === 'Important'
        ? 0.1
        : world.career.squadRole === 'Rotation'
        ? 0
        : -0.12;
    const formBonus = (recentAvg - 6.6) * 0.14;
    const transferPenalty = world.career.transferRequested ? -0.12 : 0;
    const depth = getPositionalDepth(world.players, userClub, userPlayer);
    const depthMod =
      depth.depthRank === 1
        ? 0.16
        : depth.depthRank === 2
        ? -0.18
        : -0.34 - Math.max(0, depth.depthRank - 3) * 0.08;
    const starterGapPenalty = Math.max(0, depth.starterOvr - userPlayer.ovr) * 0.025;
    const chemistryBonus = Math.min(0.06, Math.max(0, (world.career.seasonsAtClub ?? 1) - 1) * 0.02);

    const startChance = clamp(
      0.25 +
        (world.career.managerTrust - 45) * 0.012 +
        (userPlayer.ovr - userClub.ovr) * 0.045 +
        roleBonus +
        formBonus +
        transferPenalty +
        depthMod +
        chemistryBonus -
        starterGapPenalty,
      0.05,
      0.98
    );
    started = Math.random() < startChance;
  }

  const derby = getDerbyInfo(
    homeClub.name,
    awayClub.name,
    homeClub.ovr,
    awayClub.ovr,
    homeClub.leagueId === awayClub.leagueId
  );

  const initialEvents: MatchEvent[] = [
    ...(derby.isDerby
      ? [
          {
            id: uid('evt'),
            minute: 0,
            type: 'COMMENTARY' as const,
            highlight: true,
            text: `RIVALRY MATCH (${derby.label}): Electric atmosphere at ${homeClub.stadium} with bragging rights and bonus XP on the line!`,
          },
        ]
      : []),
    {
      id: uid('evt'),
      minute: 0,
      type: 'KICKOFF',
      text: isManagerMode
        ? `Matchday at ${homeClub.stadium}! ${userClub.name} line up in a ${userClub.formation} (${userClub.mentality}).`
        : started
        ? `Team news is in at ${homeClub.stadium}! ${userPlayer!.name} (${userPlayer!.position}) is in the Starting XI for ${userClub.name}.`
        : `Team news at ${homeClub.stadium}: ${userPlayer!.name} starts on the bench for ${userClub.name} today.`,
      highlight: true,
    },
  ];

  // Manager Mode starting XI, bench & initial stamina
  let managerOnPitchIds: string[] | undefined;
  let managerBenchIds: string[] | undefined;
  let managerStamina: Record<string, number> | undefined;
  if (isManagerMode) {
    const validXi = (world.managerCareer?.startingXiIds ?? []).filter(
      (id) => userClub.playerIds.includes(id) && world.players[id]
    );
    const onPitch =
      validXi.length >= 11
        ? validXi.slice(0, 11)
        : [...userClub.playerIds]
            .sort((a, b) => (world.players[b]?.ovr ?? 0) - (world.players[a]?.ovr ?? 0))
            .slice(0, 11);
    const onPitchSet = new Set(onPitch);
    managerOnPitchIds = onPitch;
    managerBenchIds = userClub.playerIds
      .filter((id) => !onPitchSet.has(id) && world.players[id])
      .sort((a, b) => (world.players[b]?.ovr ?? 0) - (world.players[a]?.ovr ?? 0));
    managerStamina = {};
    for (const pid of userClub.playerIds) {
      managerStamina[pid] = clamp(world.players[pid]?.stamina ?? 100, 15, 100);
    }
  }

  return {
    fixture,
    homeClub,
    awayClub,
    userTeamSide,
    minute: 0,
    status: 'PRE_MATCH',
    homeGoals: 0,
    awayGoals: 0,
    homePossession: 50,
    homeShots: 0,
    awayShots: 0,
    homeShotsOnTarget: 0,
    awayShotsOnTarget: 0,
    homeXG: 0,
    awayXG: 0,
    momentum: 0,
    events: initialEvents,
    pendingKeyMoment: null,
    intensity: 'BALANCED',
    isDerby: derby.isDerby,
    derbyLabel: derby.label,
    managerOnPitchIds,
    managerBenchIds,
    managerSubbedOffIds: isManagerMode ? [] : undefined,
    managerStamina,
    managerSubsUsed: isManagerMode ? 0 : undefined,
    userPerf: {
      started,
      onPitch: started,
      minutesPlayed: 0,
      goals: 0,
      assists: 0,
      shots: 0,
      shotsOnTarget: 0,
      keyPasses: 0,
      tackles: 0,
      saves: 0,
      rating: 6.2,
      stamina: clamp(userPlayer?.stamina ?? 100, 15, 100),
      yellowCards: 0,
      redCard: false,
    },
  };
}

function createKeyMoment(
  minute: number,
  posGroup: PositionGroup,
  userClub: Club,
  oppClub: Club,
  userPlayer: Player
): KeyMomentPrompt {
  const id = uid('km');

  if (posGroup === 'GK') {
    const scenarios: KeyMomentPrompt[] = [
      {
        id,
        minute,
        title: '1-on-1 Breakaway!',
        situation: `${oppClub.shortName}'s striker bursts through the high line and bears down on your goal!`,
        category: 'DEFENSE',
        choices: [
          { id: 'rush', label: 'Rush Out & Smother', description: 'Close down the angle aggressively.', statUsed: 'pac', difficulty: 66, riskLevel: 'High Risk' },
          { id: 'stay', label: 'Hold Line & React', description: 'Stay big and rely on pure reflexes.', statUsed: 'sho', difficulty: 62, riskLevel: 'Balanced' },
          { id: 'narrow', label: 'Force Wide', description: 'Show the striker onto their weaker foot.', statUsed: 'def', difficulty: 58, riskLevel: 'Safe' },
        ],
      },
      {
        id,
        minute,
        title: 'Quick Counter Distribution',
        situation: `You claim a dangerous corner cleanly. ${userClub.shortName}'s wingers are sprinting upfield!`,
        category: 'PASS',
        choices: [
          { id: 'long', label: 'Ping Long Ball', description: 'Launch an accurate 60-yard pass to spark a counter.', statUsed: 'pas', difficulty: 64, riskLevel: 'High Risk' },
          { id: 'throw', label: 'Quick Sidearm Throw', description: 'Roll it fast to your fullback.', statUsed: 'dri', difficulty: 50, riskLevel: 'Safe' },
        ],
      },
    ];
    return pick(scenarios);
  }

  if (posGroup === 'DEF') {
    const scenarios: KeyMomentPrompt[] = [
      {
        id,
        minute,
        title: 'Last-Ditch Intervention',
        situation: `${oppClub.shortName}'s forward skips past a challenge and enters the penalty area!`,
        category: 'DEFENSE',
        choices: [
          { id: 'slide', label: 'Timed Slide Tackle', description: 'Win the ball cleanly—high reward, foul risk.', statUsed: 'def', difficulty: 68, riskLevel: 'High Risk' },
          { id: 'jockey', label: 'Jockey & Delay', description: 'Contain the attacker and wait for support.', statUsed: 'pac', difficulty: 56, riskLevel: 'Safe' },
          { id: 'shoulder', label: 'Physical Shoulder Challenge', description: 'Use your strength to muscle them off the ball.', statUsed: 'phy', difficulty: 60, riskLevel: 'Balanced' },
        ],
      },
      {
        id,
        minute,
        title: 'Line-Breaking Pass',
        situation: `You win possession at the back and spot space opening up in midfield.`,
        category: 'PASS',
        choices: [
          { id: 'through', label: 'Driven Through Ball', description: 'Split their midfield lines to launch an attack.', statUsed: 'pas', difficulty: 65, riskLevel: 'High Risk' },
          { id: 'carry', label: 'Step Into Midfield', description: 'Carry the ball forward to draw a defender.', statUsed: 'dri', difficulty: 60, riskLevel: 'Balanced' },
          { id: 'recycle', label: 'Safe Recycle', description: 'Keep possession with a crisp short pass.', statUsed: 'pas', difficulty: 45, riskLevel: 'Safe' },
        ],
      },
    ];
    return pick(scenarios);
  }

  if (posGroup === 'MID') {
    const scenarios: KeyMomentPrompt[] = [
      {
        id,
        minute,
        title: 'Pocket of Space!',
        situation: `You receive the ball between ${oppClub.shortName}'s midfield and back four with ${userClub.shortName} runners ahead!`,
        category: 'PASS',
        choices: [
          { id: 'killer', label: 'Thread Killer Through-Ball', description: 'Slide a weighted pass behind the center-backs.', statUsed: 'pas', difficulty: 67, riskLevel: 'High Risk' },
          { id: 'longshot', label: 'Strike from 25 Yards', description: 'Unleash a curling effort toward the top corner.', statUsed: 'sho', difficulty: 70, riskLevel: 'High Risk' },
          { id: 'glide', label: 'Glide Past Marker', description: 'Drop a shoulder and drive into the box.', statUsed: 'dri', difficulty: 61, riskLevel: 'Balanced' },
        ],
      },
      {
        id,
        minute,
        title: 'Midfield Battle',
        situation: `${oppClub.shortName} are building momentum through the center. You can press right now!`,
        category: 'DEFENSE',
        choices: [
          { id: 'press', label: 'Aggressive Counter-Press', description: 'Snap into a tackle to win it high up the pitch.', statUsed: 'def', difficulty: 62, riskLevel: 'Balanced' },
          { id: 'sprint', label: 'Track the Runner', description: 'Sprint back to cut off the passing lane.', statUsed: 'pac', difficulty: 56, riskLevel: 'Safe' },
        ],
      },
    ];
    return pick(scenarios);
  }

  // FWD
  const scenarios: KeyMomentPrompt[] = [
    {
      id,
      minute,
      title: 'Golden 1-on-1 Chance!',
      situation: `${userPlayer.name} latches onto a brilliant ball over the top! Only the ${oppClub.shortName} keeper to beat!`,
      category: 'ATTACK',
      choices: [
        { id: 'finesse', label: 'Finesse Bottom Corner', description: 'Open your body and curl it past the keeper.', statUsed: 'sho', difficulty: 64, riskLevel: 'Balanced' },
        { id: 'power', label: 'Thump Near Post', description: 'Put your laces through it with pure power.', statUsed: 'sho', difficulty: 68, riskLevel: 'High Risk' },
        { id: 'round', label: 'Round the Keeper', description: 'Take a sharp touch around the rushing goalie.', statUsed: 'dri', difficulty: 70, riskLevel: 'High Risk' },
        { id: 'square', label: 'Square for Tap-In', description: 'Uncommonly unselfish pass to your teammate.', statUsed: 'pas', difficulty: 52, riskLevel: 'Safe' },
      ],
    },
    {
      id,
      minute,
      title: 'Edge of the Box!',
      situation: `A half-clearance falls to you 18 yards out. Defenders are closing fast!`,
      category: 'ATTACK',
      choices: [
        { id: 'volley', label: 'First-Time Half-Volley', description: 'Hit it cleanly before the block arrives.', statUsed: 'sho', difficulty: 69, riskLevel: 'High Risk' },
        { id: 'feint', label: 'Cut Inside & Shoot', description: 'Fake the shot to sit down the defender.', statUsed: 'dri', difficulty: 63, riskLevel: 'Balanced' },
        { id: 'layoff', label: 'Lay Off to Midfielder', description: 'Set up a teammate arriving late on the arc.', statUsed: 'pas', difficulty: 50, riskLevel: 'Safe' },
      ],
    },
    {
      id,
      minute,
      title: 'Counter-Attack Break!',
      situation: `${userClub.shortName} win it deep and launch you down the flank with 2v2 ahead.`,
      category: 'ATTACK',
      choices: [
        { id: 'burn', label: 'Burn Defender for Pace', description: 'Knock it past the fullback and sprint.', statUsed: 'pac', difficulty: 62, riskLevel: 'Balanced' },
        { id: 'cross', label: 'Whip Early Cross', description: 'Bend an inviting ball into the six-yard box.', statUsed: 'pas', difficulty: 60, riskLevel: 'Balanced' },
      ],
    },
    {
      id,
      minute,
      title: 'Free-Kick Opportunity!',
      situation: `You earn a dangerous free kick 22 yards from ${oppClub.shortName}'s goal, dead center!`,
      category: 'SET_PIECE',
      choices: [
        { id: 'finesse', label: 'Curl Over the Wall', description: 'Aim for the top corner with whip and dip.', statUsed: 'sho', difficulty: 66, riskLevel: 'High Risk' },
        { id: 'layoff', label: 'Quick Layoff Routine', description: 'Tap it sideways for a teammate to strike.', statUsed: 'pas', difficulty: 52, riskLevel: 'Safe' },
      ],
    },
  ];
  return pick(scenarios);
}

export function setMatchIntensity(
  state: LiveMatchState,
  intensity: MatchIntensity
): LiveMatchState {
  return {
    ...state,
    intensity,
  };
}

export function requestUserSubstitution(
  state: LiveMatchState,
  world: WorldState
): LiveMatchState {
  if (
    !state.userPerf.onPitch ||
    state.userPerf.redCard ||
    state.status === 'PRE_MATCH' ||
    state.status === 'FINISHED'
  ) {
    return state;
  }

  const userPlayer = world.players[world.career.playerId];
  const userClub = state.userTeamSide === 'HOME' ? state.homeClub : state.awayClub;

  return {
    ...state,
    pendingKeyMoment: null,
    userPerf: {
      ...state.userPerf,
      onPitch: false,
    },
    events: [
      ...state.events,
      {
        id: uid('evt'),
        minute: state.minute,
        type: 'SUB',
        teamId: userClub.id,
        highlight: true,
        text: `SUBSTITUTION (${userClub.shortName}): ${userPlayer.name} signals to the bench and is subbed off to conserve stamina (${Math.round(state.userPerf.stamina)}% remaining).`,
      },
    ],
  };
}

export function resolveKeyMoment(
  state: LiveMatchState,
  choice: KeyMomentChoice,
  world: WorldState
): LiveMatchState {
  const userPlayer = world.players[world.career.playerId];
  const userClub = state.userTeamSide === 'HOME' ? state.homeClub : state.awayClub;
  const oppClub = state.userTeamSide === 'HOME' ? state.awayClub : state.homeClub;

  const statVal = userPlayer.attributes[choice.statUsed];
  const staminaFactor = (state.userPerf.stamina - 65) * 0.15;
  const oppFactor = (oppClub.defense - 70) * 0.25;
  const intensityMod =
    state.intensity === 'ALL_OUT' ? 0.07 : state.intensity === 'CONSERVE' ? -0.05 : 0;
  const chemistryBonus = Math.min(0.06, Math.max(0, (world.career.seasonsAtClub ?? 1) - 1) * 0.02);
  const successProb = clamp(
    0.5 +
      (statVal - choice.difficulty) * 0.014 +
      staminaFactor * 0.01 -
      oppFactor * 0.01 +
      intensityMod +
      chemistryBonus,
    0.18,
    0.95
  );

  const roll = Math.random();
  const isSuccess = roll < successProb;
  const next = { ...state, pendingKeyMoment: null, events: [...state.events], userPerf: { ...state.userPerf } };
  const pm = state.pendingKeyMoment!;

  const addScore = (isUserGoal: boolean) => {
    if (isUserGoal) {
      if (state.userTeamSide === 'HOME') {
        next.homeGoals += 1;
        next.homeShots += 1;
        next.homeShotsOnTarget += 1;
        next.homeXG = Number((next.homeXG + 0.38).toFixed(2));
        next.momentum = clamp(next.momentum + 25, -100, 100);
      } else {
        next.awayGoals += 1;
        next.awayShots += 1;
        next.awayShotsOnTarget += 1;
        next.awayXG = Number((next.awayXG + 0.38).toFixed(2));
        next.momentum = clamp(next.momentum - 25, -100, 100);
      }
    }
  };

  if (pm.category === 'ATTACK') {
    if (choice.id === 'square' || choice.id === 'layoff' || choice.id === 'cross') {
      next.userPerf.keyPasses += 1;
      if (isSuccess) {
        const scorer = pickScorer(userClub, world.players, false);
        addScore(true);
        next.userPerf.assists += 1;
        next.userPerf.rating = clamp(Number((next.userPerf.rating + 0.7).toFixed(1)), 4, 10);
        next.events.push({
          id: uid('evt'),
          minute: state.minute,
          type: 'GOAL',
          teamId: userClub.id,
          playerId: scorer?.id,
          highlight: true,
          text: `GOAL! ${userPlayer.name} unselfishly sets up ${scorer?.name ?? 'a teammate'} who buries it for ${userClub.shortName}!`,
        });
      } else {
        next.userPerf.rating = clamp(Number((next.userPerf.rating + 0.1).toFixed(1)), 4, 10);
        next.events.push({
          id: uid('evt'),
          minute: state.minute,
          type: 'MISS',
          teamId: userClub.id,
          text: `${userPlayer.name}'s pass is just cut out by ${oppClub.shortName}'s covering defender.`,
        });
      }
    } else {
      next.userPerf.shots += 1;
      if (state.userTeamSide === 'HOME') {
        next.homeShots += 1;
        next.homeXG = Number((next.homeXG + 0.29).toFixed(2));
      } else {
        next.awayShots += 1;
        next.awayXG = Number((next.awayXG + 0.29).toFixed(2));
      }

      if (isSuccess) {
        addScore(true);
        next.userPerf.goals += 1;
        next.userPerf.shotsOnTarget += 1;
        next.userPerf.rating = clamp(Number((next.userPerf.rating + 1.0).toFixed(1)), 4, 10);
        next.events.push({
          id: uid('evt'),
          minute: state.minute,
          type: 'GOAL',
          teamId: userClub.id,
          playerId: userPlayer.id,
          highlight: true,
          text: `GOAL! ${userPlayer.name} ${choice.id === 'finesse' ? 'curls a clinical finish into the bottom corner' : choice.id === 'round' ? 'dances around the keeper and slots home' : 'smashes it into the roof of the net'}!`,
        });
      } else {
        const saved = Math.random() < 0.6;
        if (saved) {
          next.userPerf.shotsOnTarget += 1;
          if (state.userTeamSide === 'HOME') next.homeShotsOnTarget += 1;
          else next.awayShotsOnTarget += 1;
        }
        next.userPerf.rating = clamp(Number((next.userPerf.rating - 0.1).toFixed(1)), 4, 10);
        next.events.push({
          id: uid('evt'),
          minute: state.minute,
          type: saved ? 'SAVE' : 'MISS',
          teamId: userClub.id,
          text: saved
            ? `Big save! ${userPlayer.name}'s effort is parried away at full stretch by the ${oppClub.shortName} goalkeeper.`
            : `Agonizingly close! ${userPlayer.name} drags the shot just wide of the post.`,
        });
      }
    }
  } else if (pm.category === 'PASS') {
    next.userPerf.keyPasses += 1;
    if (isSuccess) {
      const bonusGoal = choice.riskLevel === 'High Risk' && Math.random() < 0.42;
      if (bonusGoal) {
        const scorer = pickScorer(userClub, world.players);
        addScore(true);
        next.userPerf.assists += 1;
        next.userPerf.rating = clamp(Number((next.userPerf.rating + 0.8).toFixed(1)), 4, 10);
        next.events.push({
          id: uid('evt'),
          minute: state.minute,
          type: 'GOAL',
          teamId: userClub.id,
          highlight: true,
          text: `ASSIST & GOAL! ${userPlayer.name} carves ${oppClub.shortName} open with a sublime pass and ${scorer?.name ?? 'the striker'} finishes!`,
        });
      } else {
        next.userPerf.rating = clamp(Number((next.userPerf.rating + 0.3).toFixed(1)), 4, 10);
        next.events.push({
          id: uid('evt'),
          minute: state.minute,
          type: 'CHANCE',
          teamId: userClub.id,
          text: `Crisp vision from ${userPlayer.name}! ${userClub.shortName} advance dangerously into the final third.`,
        });
      }
    } else {
      next.userPerf.rating = clamp(Number((next.userPerf.rating - 0.2).toFixed(1)), 4, 10);
      next.events.push({
        id: uid('evt'),
        minute: state.minute,
        type: 'COMMENTARY',
        teamId: oppClub.id,
        text: `${userPlayer.name}'s ambitious pass is intercepted and ${oppClub.shortName} look to counter.`,
      });
    }
  } else {
    // DEFENSE (or GK)
    if (isSuccess) {
      if (getPositionGroup(userPlayer.position) === 'GK') next.userPerf.saves += 1;
      else next.userPerf.tackles += 1;
      next.userPerf.rating = clamp(Number((next.userPerf.rating + 0.5).toFixed(1)), 4, 10);
      next.events.push({
        id: uid('evt'),
        minute: state.minute,
        type: getPositionGroup(userPlayer.position) === 'GK' ? 'SAVE' : 'TACKLE',
        teamId: userClub.id,
        highlight: true,
        text:
          getPositionGroup(userPlayer.position) === 'GK'
            ? `SENSATIONAL SAVE! ${userPlayer.name} denies ${oppClub.shortName} from point-blank range!`
            : `Crucial intervention! ${userPlayer.name} times the challenge to perfection to dispossess ${oppClub.shortName}.`,
      });
    } else {
      const conceded = Math.random() < 0.45;
      if (conceded) {
        if (state.userTeamSide === 'HOME') {
          next.awayGoals += 1;
          next.awayShots += 1;
          next.awayShotsOnTarget += 1;
        } else {
          next.homeGoals += 1;
          next.homeShots += 1;
          next.homeShotsOnTarget += 1;
        }
        next.userPerf.rating = clamp(Number((next.userPerf.rating - 0.5).toFixed(1)), 4, 10);
        next.events.push({
          id: uid('evt'),
          minute: state.minute,
          type: 'GOAL',
          teamId: oppClub.id,
          highlight: true,
          text: `GOAL ${oppClub.shortName}! ${userPlayer.name} is beaten in the duel and ${oppClub.name} punish the space!`,
        });
      } else {
        next.userPerf.rating = clamp(Number((next.userPerf.rating - 0.2).toFixed(1)), 4, 10);
        next.events.push({
          id: uid('evt'),
          minute: state.minute,
          type: 'MISS',
          teamId: oppClub.id,
          text: `${oppClub.shortName} get past ${userPlayer.name}, but the resulting shot flies harmlessly over the bar.`,
        });
      }
    }
  }

  return next;
}

export function advanceMatchMinute(state: LiveMatchState, world: WorldState): LiveMatchState {
  if (state.status === 'FINISHED' || state.status === 'HALFTIME' || state.pendingKeyMoment) {
    return state;
  }

  const nextMin = state.minute + 1;
  const userPlayer = world.players[world.career.playerId];
  const userClub = state.userTeamSide === 'HOME' ? state.homeClub : state.awayClub;
  const oppClub = state.userTeamSide === 'HOME' ? state.awayClub : state.homeClub;

  const next: LiveMatchState = {
    ...state,
    minute: nextMin,
    events: [...state.events],
    userPerf: { ...state.userPerf },
  };

  if (next.status === 'PRE_MATCH') {
    next.status = 'FIRST_HALF';
    next.events.push({
      id: uid('evt'),
      minute: 1,
      type: 'KICKOFF',
      text: `Peep! The referee blows the whistle and we're underway between ${state.homeClub.name} and ${state.awayClub.name}!`,
    });
  }

  // Drain stamina for all on-pitch players in Manager Mode
  if (world.mode === 'MANAGER' && next.managerOnPitchIds && next.managerStamina) {
    const updatedStamina = { ...next.managerStamina };
    const mentalityMult =
      userClub.mentality === 'High Pressure'
        ? 1.2
        : userClub.mentality === 'Park the Bus'
        ? 0.85
        : 1.0;
    for (const pid of next.managerOnPitchIds) {
      const p = world.players[pid];
      if (!p) continue;
      const baseDrain = getPositionGroup(p.position) === 'GK' ? 0.12 : 0.4;
      const stamStat = p.detailed?.stamina ?? p.attributes.phy;
      const statMult = clamp(1.18 - stamStat * 0.004, 0.72, 1.15);
      const drain = baseDrain * mentalityMult * statMult;
      updatedStamina[pid] = clamp(Number(((updatedStamina[pid] ?? 100) - drain).toFixed(1)), 15, 100);
    }
    next.managerStamina = updatedStamina;
  }

  // Update minutes played & stamina (Player Mode only)
  if (userPlayer) {
    if (next.userPerf.onPitch && !next.userPerf.redCard) {
      next.userPerf.minutesPlayed += 1;
      const baseDrain = getPositionGroup(userPlayer.position) === 'GK' ? 0.15 : 0.42;
      const intensityMult =
        next.intensity === 'ALL_OUT' ? 1.45 : next.intensity === 'CONSERVE' ? 0.6 : 1.0;
      const drain = baseDrain * intensityMult;
      next.userPerf.stamina = clamp(Number((next.userPerf.stamina - drain).toFixed(1)), 15, 100);
    }

    // Bench sub-on check around 58'-76', influenced by trust & recent form
    const recentRatings = world.career.recentRatings ?? [];
    const recentAvg =
      recentRatings.length > 0
        ? recentRatings.reduce((sum, r) => sum + r, 0) / recentRatings.length
        : 6.6;
    const depth = getPositionalDepth(world.players, userClub, userPlayer);
    const subOnChance = clamp(
      0.1 +
        (world.career.managerTrust - 40) * 0.0025 +
        (recentAvg - 6.5) * 0.04 +
        (depth.depthRank >= 3 ? -0.05 : 0),
      0.03,
      0.26
    );
    if (!next.userPerf.started && !next.userPerf.onPitch && nextMin >= 58 && nextMin <= 76 && Math.random() < subOnChance) {
      next.userPerf.onPitch = true;
      next.events.push({
        id: uid('evt'),
        minute: nextMin,
        type: 'SUB',
        teamId: userClub.id,
        highlight: true,
        text: `SUBSTITUTION (${userClub.shortName}): ${userPlayer.name} comes off the bench to huge cheers!`,
      });
    }

    // Sub-off if exhausted late in game (or earlier if low trust / poor recent form)
    const subOffMin = world.career.managerTrust < 45 || recentAvg < 6.2 ? 68 : 76;
    const subOffStaminaThreshold = world.career.managerTrust < 45 || recentAvg < 6.2 ? 52 : 42;
    if (next.userPerf.onPitch && nextMin >= subOffMin && next.userPerf.stamina < subOffStaminaThreshold && Math.random() < 0.09) {
      next.userPerf.onPitch = false;
      next.events.push({
        id: uid('evt'),
        minute: nextMin,
        type: 'SUB',
        teamId: userClub.id,
        text: `SUBSTITUTION (${userClub.shortName}): ${userPlayer.name} makes way after a tireless shift.`,
      });
    }
  }

  // Halftime check
  if (nextMin === 45 && next.status === 'FIRST_HALF') {
    next.status = 'HALFTIME';
    next.events.push({
      id: uid('evt'),
      minute: 45,
      type: 'HALFTIME',
      highlight: true,
      text: `HALF-TIME: ${state.homeClub.shortName} ${next.homeGoals} - ${next.awayGoals} ${state.awayClub.shortName}.`,
    });
    return next;
  }

  // Fulltime check
  if (nextMin >= 90) {
    next.status = 'FINISHED';
    next.events.push({
      id: uid('evt'),
      minute: 90,
      type: 'FULLTIME',
      highlight: true,
      text: `FULL-TIME! ${state.homeClub.name} ${next.homeGoals} - ${next.awayGoals} ${state.awayClub.name}.`,
    });
    return next;
  }

  // Key Moment trigger for user (~4-5 times per full match in Player Mode)
  if (userPlayer && next.userPerf.onPitch && !next.userPerf.redCard && nextMin > 4 && nextMin < 88 && Math.random() < 0.068) {
    next.pendingKeyMoment = createKeyMoment(
      nextMin,
      getPositionGroup(userPlayer.position),
      userClub,
      oppClub,
      userPlayer
    );
    return next;
  }

  // Background match action (incorporating club formation, tactical mentality & positional fit)
  const mgrFitPct =
    world.mode === 'MANAGER' && state.managerOnPitchIds && state.managerOnPitchIds.length > 0
      ? getFormationFitSummary(userClub, state.managerOnPitchIds, world.players).fitPct
      : 100;
  const homeEff = getEffectiveClubRatings(
    state.homeClub,
    state.awayClub,
    state.userTeamSide === 'HOME' ? mgrFitPct : 100
  );
  const awayEff = getEffectiveClubRatings(
    state.awayClub,
    state.homeClub,
    state.userTeamSide === 'AWAY' ? mgrFitPct : 100
  );
  const homePower = homeEff.midfield * 0.55 + homeEff.ovr * 0.45 + 3;
  const awayPower = awayEff.midfield * 0.55 + awayEff.ovr * 0.45;
  const homeShare = clamp(50 + (homePower - awayPower) * 1.1 + randInt(-4, 4), 28, 72);
  next.homePossession = Math.round(next.homePossession * 0.85 + homeShare * 0.15);

  const avgTempo = (homeEff.tempo + awayEff.tempo) / 2;
  const eventRoll = Math.random();
  if (eventRoll < 0.14 * avgTempo) {
    const isHomeAttack = Math.random() < homeShare / 100;
    const attClub = isHomeAttack ? state.homeClub : state.awayClub;
    const attEff = isHomeAttack ? homeEff : awayEff;
    const defEff = isHomeAttack ? awayEff : homeEff;
    const attStrength = attEff.attack - defEff.defense;
    const goalProb = clamp(0.16 + attStrength * 0.008, 0.06, 0.32);

    if (isHomeAttack) {
      next.homeShots += 1;
      next.homeXG = Number((next.homeXG + 0.12).toFixed(2));
    } else {
      next.awayShots += 1;
      next.awayXG = Number((next.awayXG + 0.12).toFixed(2));
    }

    if (Math.random() < goalProb) {
      const userCanScore =
        attClub.id === userClub.id && next.userPerf.onPitch && !next.userPerf.redCard;
      const scorer = pickScorer(attClub, world.players, userCanScore);
      if (isHomeAttack) {
        next.homeGoals += 1;
        next.homeShotsOnTarget += 1;
        next.momentum = clamp(next.momentum + 22, -100, 100);
      } else {
        next.awayGoals += 1;
        next.awayShotsOnTarget += 1;
        next.momentum = clamp(next.momentum - 22, -100, 100);
      }
      if (scorer?.isUser) {
        next.userPerf.goals += 1;
        next.userPerf.shots += 1;
        next.userPerf.shotsOnTarget += 1;
        next.userPerf.rating = clamp(Number((next.userPerf.rating + 0.9).toFixed(1)), 4, 10);
      }
      const scorerName = scorer?.name ?? attClub.shortName;
      const goalLines = [
        `GOAL! ${scorerName} finds the net for ${attClub.name}!`,
        `GOAL! Clinical finish by ${scorerName}—the ${attClub.shortName} fans erupt!`,
        `GOAL! ${scorerName} latches onto the cutback and rifles it into the bottom corner for ${attClub.name}!`,
        `GOAL! A sweeping move from ${attClub.shortName} is capped off in style by ${scorerName}!`,
        `GOAL! ${scorerName} rises highest and powers a header past the keeper for ${attClub.name}!`,
      ];
      next.events.push({
        id: uid('evt'),
        minute: nextMin,
        type: 'GOAL',
        teamId: attClub.id,
        playerId: scorer?.id,
        highlight: true,
        text: pick(goalLines),
      });
    } else {
      const onTarget = Math.random() < 0.45;
      if (onTarget) {
        if (isHomeAttack) next.homeShotsOnTarget += 1;
        else next.awayShotsOnTarget += 1;
      }
      const saveLines = [
        `${attClub.shortName} test the goalkeeper with a fierce strike, but it's tipped over!`,
        `Big save! ${attClub.shortName} fire low toward the corner, only for the keeper to parry it wide.`,
        `Acrobatic stop! The keeper flies across goal to deny ${attClub.shortName}'s curling effort.`,
        `${attClub.shortName} unleash a venomous long-range shot, beaten away at full stretch!`,
      ];
      const missLines = [
        `${attClub.shortName} work a neat opening, though the final effort drifts off target.`,
        `Close! ${attClub.shortName} rattle the woodwork from the edge of the box!`,
        `${attClub.shortName} carve out space in the area, but the snatched finish sails over the bar.`,
        `A teasing cross flashes across goal—${attClub.shortName} are inches away from a tap-in!`,
      ];
      next.events.push({
        id: uid('evt'),
        minute: nextMin,
        type: onTarget ? 'SAVE' : 'MISS',
        teamId: attClub.id,
        text: onTarget ? pick(saveLines) : pick(missLines),
      });
    }
  } else if (eventRoll < 0.175) {
    const team = Math.random() < 0.5 ? state.homeClub : state.awayClub;
    const player = pickScorer(team, world.players);
    const isRed = Math.random() < 0.04;
    const pName = player?.name ?? team.shortName;
    const yellowLines = [
      `Yellow card shown to ${pName} for a late tactical foul.`,
      `Booking for ${pName} (${team.shortName}) after hauling down a breaking attacker.`,
      `The referee reaches into his pocket—${pName} is cautioned for a mistimed sliding challenge.`,
      `${pName} goes into the book for persistent midfield fouls.`,
    ];
    const redLines = [
      `RED CARD! ${pName} is sent off for a reckless two-footed challenge!`,
      `RED CARD! ${pName} (${team.shortName}) sees straight red for denying a clear goalscoring opportunity!`,
    ];
    next.events.push({
      id: uid('evt'),
      minute: nextMin,
      type: isRed ? 'CARD_RED' : 'CARD_YELLOW',
      teamId: team.id,
      highlight: isRed,
      text: isRed ? pick(redLines) : pick(yellowLines),
    });

    if (isRed) {
      const teamReds = next.events.filter(
        (e) => e.type === 'CARD_RED' && e.teamId === team.id
      ).length;
      if (teamReds >= 5) {
        const isHomeTeam = team.id === state.homeClub.id;
        next.status = 'FINISHED';
        if (isHomeTeam) {
          next.homeGoals = 0;
          next.awayGoals = Math.max(3, next.awayGoals);
        } else {
          next.awayGoals = 0;
          next.homeGoals = Math.max(3, next.homeGoals);
        }
        next.events.push({
          id: uid('evt'),
          minute: nextMin,
          type: 'COMMENTARY',
          highlight: true,
          text: `MATCH ABANDONED / FORFEIT: ${team.name} accrued 5 red cards and automatically forfeit the match (${next.homeGoals}-${next.awayGoals})!`,
        });
      }
    }
  } else if (eventRoll < 0.24) {
    const flavor = [
      `${state.homeClub.shortName} are pressing high, forcing ${state.awayClub.shortName} to go long.`,
      `Tidy midfield interplay from ${state.awayClub.shortName} as they probe for space.`,
      `The crowd at ${state.homeClub.stadium} is roaring their side forward!`,
      `Sharp defensive shape from ${state.homeClub.shortName} frustrates the visitors.`,
    ];
    next.events.push({
      id: uid('evt'),
      minute: nextMin,
      type: 'COMMENTARY',
      text: pick(flavor),
    });
  }

  return next;
}

export type TouchlineShoutType = 'ENCOURAGE' | 'DEMAND_MORE' | 'CALM_DOWN' | 'PUSH_FORWARD';

export function issueTouchlineShout(
  state: LiveMatchState,
  shout: TouchlineShoutType
): LiveMatchState {
  if (state.status === 'FINISHED' || state.status === 'PRE_MATCH') return state;
  if (state.lastShoutMinute !== undefined && state.minute - state.lastShoutMinute < 15) {
    return state;
  }
  const dir = state.userTeamSide === 'HOME' ? 1 : -1;
  const userClub = state.userTeamSide === 'HOME' ? state.homeClub : state.awayClub;
  const meta: Record<TouchlineShoutType, { label: string; momentumBoost: number; staminaCost: number; msg: string }> = {
    ENCOURAGE: {
      label: 'Encourage',
      momentumBoost: 14,
      staminaCost: 0,
      msg: `TOUCHLINE SHOUT: Manager encourages ${userClub.shortName} from the technical area — the players respond with renewed confidence!`,
    },
    DEMAND_MORE: {
      label: 'Demand More',
      momentumBoost: 20,
      staminaCost: 2,
      msg: `TOUCHLINE SHOUT: Manager demands higher intensity from ${userClub.shortName} — pressing immediately steps up!`,
    },
    CALM_DOWN: {
      label: 'Calm Down',
      momentumBoost: 10,
      staminaCost: -2,
      msg: `TOUCHLINE SHOUT: Manager urges ${userClub.shortName} to keep their composure and control the tempo.`,
    },
    PUSH_FORWARD: {
      label: 'Push Forward',
      momentumBoost: 24,
      staminaCost: 3,
      msg: `TOUCHLINE SHOUT: Manager waves ${userClub.shortName} forward in search of a goal!`,
    },
  };
  const cfg = meta[shout];
  const nextStam = state.managerStamina ? { ...state.managerStamina } : undefined;
  if (nextStam && cfg.staminaCost !== 0) {
    for (const pid of state.managerOnPitchIds ?? []) {
      nextStam[pid] = clamp((nextStam[pid] ?? 100) - cfg.staminaCost, 15, 100);
    }
  }

  return {
    ...state,
    momentum: clamp(state.momentum + dir * cfg.momentumBoost, -100, 100),
    managerStamina: nextStam,
    lastShoutMinute: state.minute,
    lastShoutLabel: cfg.label,
    events: [
      ...state.events,
      {
        id: uid('evt'),
        minute: Math.max(1, state.minute),
        type: 'COMMENTARY',
        teamId: userClub.id,
        highlight: true,
        text: cfg.msg,
      },
    ],
  };
}

export type TeamTalkType = 'CALM' | 'PASSION' | 'NO_PRESSURE' | 'DEMAND_RESPONSE';

export function applyTeamTalk(state: LiveMatchState, talk: TeamTalkType): LiveMatchState {
  const isPre = state.status === 'PRE_MATCH';
  const isHt = state.status === 'HALFTIME';
  if (!isPre && !isHt) return state;
  if (isPre && state.teamTalkUsedPreMatch) return state;
  if (isHt && state.teamTalkUsedHalftime) return state;

  const dir = state.userTeamSide === 'HOME' ? 1 : -1;
  const userClub = state.userTeamSide === 'HOME' ? state.homeClub : state.awayClub;
  const userGoals = state.userTeamSide === 'HOME' ? state.homeGoals : state.awayGoals;
  const oppGoals = state.userTeamSide === 'HOME' ? state.awayGoals : state.homeGoals;
  const trailing = userGoals < oppGoals;

  const meta: Record<TeamTalkType, { boost: number; text: string }> = {
    CALM: {
      boost: 10,
      text: `DRESSING ROOM: Manager keeps ${userClub.shortName} calm and focused on the game plan.`,
    },
    PASSION: {
      boost: state.isDerby ? 22 : 15,
      text: `DRESSING ROOM: Manager delivers a passionate speech — ${userClub.shortName} are fired up!`,
    },
    NO_PRESSURE: {
      boost: 12,
      text: `DRESSING ROOM: Manager takes the pressure off ${userClub.shortName}, telling them to play with freedom.`,
    },
    DEMAND_RESPONSE: {
      boost: trailing ? 24 : 8,
      text: trailing
        ? `DRESSING ROOM: Manager demands an immediate response from ${userClub.shortName} — the squad looks determined!`
        : `DRESSING ROOM: Manager warns ${userClub.shortName} not to get complacent.`,
    },
  };

  const cfg = meta[talk];
  return {
    ...state,
    momentum: clamp(state.momentum + dir * cfg.boost, -100, 100),
    teamTalkUsedPreMatch: isPre ? true : state.teamTalkUsedPreMatch,
    teamTalkUsedHalftime: isHt ? true : state.teamTalkUsedHalftime,
    events: [
      ...state.events,
      {
        id: uid('evt'),
        minute: Math.max(0, state.minute),
        type: 'COMMENTARY',
        teamId: userClub.id,
        highlight: true,
        text: cfg.text,
      },
    ],
  };
}

export function makeManagerSubstitution(
  state: LiveMatchState,
  world: WorldState,
  outPlayerId: string,
  inPlayerId: string
): LiveMatchState {
  if (state.status === 'FINISHED') return state;
  const onPitch = state.managerOnPitchIds ?? [];
  const bench = state.managerBenchIds ?? [];
  const subsUsed = state.managerSubsUsed ?? 0;
  if (subsUsed >= 5) return state;
  if (!onPitch.includes(outPlayerId) || !bench.includes(inPlayerId)) return state;

  const outPlayer = world.players[outPlayerId];
  const inPlayer = world.players[inPlayerId];
  if (!outPlayer || !inPlayer) return state;

  const userClub = state.userTeamSide === 'HOME' ? state.homeClub : state.awayClub;
  const outStamina = Math.round(state.managerStamina?.[outPlayerId] ?? 100);

  return {
    ...state,
    managerOnPitchIds: onPitch.map((id) => (id === outPlayerId ? inPlayerId : id)),
    managerBenchIds: bench.filter((id) => id !== inPlayerId),
    managerSubbedOffIds: [...(state.managerSubbedOffIds ?? []), outPlayerId],
    managerSubsUsed: subsUsed + 1,
    events: [
      ...state.events,
      {
        id: uid('evt'),
        minute: Math.max(1, state.minute),
        type: 'SUB',
        teamId: userClub.id,
        highlight: true,
        text: `SUBSTITUTION (${userClub.shortName}): ${inPlayer.name} (${inPlayer.position}, ${inPlayer.ovr} OVR) replaces ${outPlayer.name} (${outStamina}% stamina).`,
      },
    ],
  };
}
