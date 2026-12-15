import type {
  Archetype,
  Club,
  Coach,
  Fixture,
  Formation,
  IncomingTransferOffer,
  League,
  ManagerJobOffer,
  ManagerNotification,
  Player,
  Playstyle,
  Position,
  PositionGroup,
  PreseasonTourRegion,
  SquadRole,
  TacticalMentality,
  TacticalPreset,
  TrainingFocus,
  WorldState,
  YouthScout,
} from '../types/game';
import { buildPreseasonFixtures, PLAYSTYLES } from '../data/worldGenerator';
import { RECOGNIZED_NATIONALITIES } from '../data/nationalities';
import {
  calculateMarketValue,
  calculateOvr,
  calculateWeeklyWage,
  clamp,
  formatMoney,
  getDayFromWeek,
  getPopularityCapForClub,
  getPositionGroup,
  getSeasonMonth,
  isTransferWindowOpen,
  pick,
  randInt,
  uid,
} from '../utils/helpers';
import { generatePlayerName } from '../data/playerNames';

export function recalculateClubRatings(club: Club, players: Record<string, Player>): Club {
  const squad = club.playerIds.map((id) => players[id]).filter(Boolean);
  if (squad.length === 0) return club;

  const avgTop = (list: Player[], fallback: number) => {
    if (list.length === 0) return fallback;
    const top = [...list].sort((a, b) => b.ovr - a.ovr).slice(0, Math.min(4, list.length));
    return Math.round(top.reduce((s, p) => s + p.ovr, 0) / top.length);
  };

  const fwds = squad.filter((p) => getPositionGroup(p.position) === 'FWD');
  const mids = squad.filter((p) => getPositionGroup(p.position) === 'MID');
  const defs = squad.filter(
    (p) => getPositionGroup(p.position) === 'DEF' || getPositionGroup(p.position) === 'GK'
  );

  const attack = avgTop(fwds, club.attack);
  const midfield = avgTop(mids, club.midfield);
  const defense = avgTop(defs, club.defense);
  const ovr = Math.round(attack * 0.34 + midfield * 0.33 + defense * 0.33);

  return {
    ...club,
    attack,
    midfield,
    defense,
    ovr,
  };
}

export function setClubTactics(
  world: WorldState,
  formation: Formation,
  mentality: TacticalMentality,
  playstyle?: Playstyle
): WorldState {
  if (!world.managerCareer) return world;
  const club = world.clubs[world.managerCareer.clubId];
  if (!club) return world;

  return {
    ...world,
    clubs: {
      ...world.clubs,
      [club.id]: {
        ...club,
        formation,
        mentality,
        playstyle: playstyle ?? club.playstyle ?? 'Balanced',
      },
    },
  };
}

export function toggleStartingXi(world: WorldState, playerId: string): WorldState {
  if (!world.managerCareer) return world;
  const p = world.players[playerId];
  const current = world.managerCareer.startingXiIds ?? [];
  if (!current.includes(playerId) && p && ((p.injuredWeeks ?? 0) > 0 || (p.suspendedMatches ?? 0) > 0)) {
    return world;
  }
  let next: string[];
  if (current.includes(playerId)) {
    next = current.filter((id) => id !== playerId);
  } else if (current.length < 11) {
    next = [...current, playerId];
  } else {
    next = [...current.slice(1), playerId];
  }

  return {
    ...world,
    managerCareer: {
      ...world.managerCareer,
      startingXiIds: next,
    },
  };
}

export function computeBestXiIds(club: Club, players: Record<string, Player>): string[] {
  const squad = club.playerIds
    .map((id) => players[id])
    .filter((p): p is Player => Boolean(p) && (p.injuredWeeks ?? 0) <= 0 && (p.suspendedMatches ?? 0) <= 0);
  const used = new Set<string>();
  const picked: string[] = [];

  const pickBestFrom = (positions: Position[], count: number) => {
    const posSet = new Set(positions);
    const candidates = squad
      .filter((p) => !used.has(p.id) && p.position !== 'GK' && posSet.has(p.position))
      .sort((a, b) => b.ovr - a.ovr);
    for (let i = 0; i < count && i < candidates.length; i++) {
      used.add(candidates[i].id);
      picked.push(candidates[i].id);
    }
    return count - Math.min(count, candidates.length);
  };

  // Evaluates candidate exact-slot combos (e.g. ['CB','CB','CB'] vs ['CB','LB','RB']) and commits the highest-OVR valid combo
  const pickBestSlotCombo = (combos: Position[][]): number => {
    let bestIds: string[] = [];
    let bestScore = -1;

    for (const slots of combos) {
      const tempUsed = new Set(used);
      const ids: string[] = [];
      let totalOvr = 0;
      for (const pos of slots) {
        const match = squad
          .filter((p) => !tempUsed.has(p.id) && p.position === pos)
          .sort((a, b) => b.ovr - a.ovr)[0];
        if (match) {
          tempUsed.add(match.id);
          ids.push(match.id);
          totalOvr += match.ovr;
        }
      }
      const score = ids.length * 1000 + totalOvr;
      if (score > bestScore) {
        bestScore = score;
        bestIds = ids;
      }
    }

    for (const id of bestIds) {
      used.add(id);
      picked.push(id);
    }
    const targetLen = combos[0]?.length ?? 0;
    return Math.max(0, targetLen - bestIds.length);
  };

  const pickLineByRole = (
    count: number,
    centerPos: Position,
    leftPos: Position,
    rightPos: Position,
    fallbackPool: Position[]
  ) => {
    let rem = 0;
    if (count === 1) {
      rem = pickBestFrom([centerPos], 1);
    } else if (count === 2) {
      rem = pickBestSlotCombo([
        [centerPos, centerPos],
        [leftPos, rightPos],
      ]);
    } else if (count >= 3) {
      const centers = Array(count - 2).fill(centerPos) as Position[];
      rem = pickBestSlotCombo([[leftPos, ...centers, rightPos]]);
    }
    if (rem > 0) pickBestFrom(fallbackPool, rem);
  };

  // 1. Strictly max 1 Goalkeeper
  const bestGk = squad.filter((p) => p.position === 'GK').sort((a, b) => b.ovr - a.ovr)[0];
  if (bestGk) {
    used.add(bestGk.id);
    picked.push(bestGk.id);
  }

  // 2. Parse formation lines
  const parts = club.formation.split('-').map(Number).filter((n) => !Number.isNaN(n));
  const defCount = parts[0] ?? 4;
  const fwdCount = parts.length >= 2 ? parts[parts.length - 1] : 2;
  const midLines = parts.length > 2 ? parts.slice(1, -1) : [Math.max(1, 10 - defCount - fwdCount)];

  // Defense: 3-back = best OVR of [3 CB] vs [CB, LB, RB]; 4/5-back = LB, RB + CBs
  let defRem = 0;
  if (defCount === 3) {
    defRem = pickBestSlotCombo([
      ['CB', 'CB', 'CB'],
      ['CB', 'LB', 'RB'],
    ]);
  } else if (defCount >= 4) {
    const cbs = Array(defCount - 2).fill('CB') as Position[];
    defRem = pickBestSlotCombo([['LB', ...cbs, 'RB']]);
  } else {
    defRem = pickBestFrom(['CB'], defCount);
  }
  if (defRem > 0) pickBestFrom(['CB', 'LB', 'RB', 'CDM'], defRem);

  // Midfield:
  // - 5 total lines (3 mid lines): line 0 = CDM, line 1 = CM/LM/RM, line 2 = CAM
  // - 4 total lines (2 mid lines): line 0 = CDM, line 1 = CAM/LM/RM
  // - 3 total lines (1 mid line): CM/LM/RM
  const midFallback: Position[] = ['CM', 'CDM', 'CAM', 'LM', 'RM', 'LW', 'RW'];
  if (parts.length === 5 && midLines.length === 3) {
    const rem0 = pickBestFrom(['CDM'], midLines[0]);
    if (rem0 > 0) pickBestFrom(midFallback, rem0);

    pickLineByRole(midLines[1], 'CM', 'LM', 'RM', midFallback);

    const rem2 = pickBestFrom(['CAM'], midLines[2]);
    if (rem2 > 0) pickBestFrom(midFallback, rem2);
  } else if (parts.length === 4 && midLines.length === 2) {
    const isDefensive = club.mentality === 'Park the Bus' || club.mentality === 'Defensive';
    const isCounter = club.playstyle === 'Counter-Attack' || club.playstyle === 'Long Ball';
    const isAttacking =
      club.mentality === 'Attacking' ||
      club.mentality === 'High Pressure' ||
      club.playstyle === 'Gegenpressing' ||
      club.playstyle === 'Tiki-Taka';

    if (isDefensive) {
      // Defensive: 2nd line CDM, 3rd line CM/LM/RM
      const rem0 = pickBestFrom(['CDM'], midLines[0]);
      if (rem0 > 0) pickBestFrom(midFallback, rem0);
      pickLineByRole(midLines[1], 'CM', 'LM', 'RM', midFallback);
    } else if (isCounter) {
      // Counter-Attack: 2nd line CDM, 3rd line CAM/LM/RM
      const rem0 = pickBestFrom(['CDM'], midLines[0]);
      if (rem0 > 0) pickBestFrom(midFallback, rem0);
      pickLineByRole(midLines[1], 'CAM', 'LM', 'RM', midFallback);
    } else if (isAttacking || midLines[0] >= 3) {
      // Attacking: 2nd line CM/LM/RM, 3rd line CAM/LM/RM
      pickLineByRole(midLines[0], 'CM', 'LM', 'RM', midFallback);
      pickLineByRole(midLines[1], 'CAM', 'LM', 'RM', midFallback);
    } else {
      // Balanced default: 2nd line CDM, 3rd line CAM/LM/RM
      const rem0 = pickBestFrom(['CDM'], midLines[0]);
      if (rem0 > 0) pickBestFrom(midFallback, rem0);
      pickLineByRole(midLines[1], 'CAM', 'LM', 'RM', midFallback);
    }
  } else {
    midLines.forEach((lineCount) => {
      pickLineByRole(lineCount, 'CM', 'LM', 'RM', midFallback);
    });
  }

  // Forwards: mirrors midfield (1 = ST, 2 = best of [2 ST] vs [LW, RW], 3 = LW/ST/RW, 4 = LW/2 ST/RW)
  pickLineByRole(fwdCount, 'ST', 'LW', 'RW', ['ST', 'LW', 'RW', 'CAM']);

  // Fill any remaining outfield spots up to 11 (never picking a second GK)
  const targetSize = Math.min(11, squad.length);
  if (picked.length < targetSize) {
    const remainingOutfield = squad
      .filter((p) => !used.has(p.id) && p.position !== 'GK')
      .sort((a, b) => b.ovr - a.ovr);
    for (const p of remainingOutfield) {
      if (picked.length >= targetSize) break;
      used.add(p.id);
      picked.push(p.id);
    }
  }

  return picked;
}

export function autoPickBestXi(world: WorldState): WorldState {
  if (!world.managerCareer) return world;
  const club = world.clubs[world.managerCareer.clubId];
  if (!club) return world;

  return {
    ...world,
    managerCareer: {
      ...world.managerCareer,
      startingXiIds: computeBestXiIds(club, world.players),
    },
  };
}

export function toggleTransferShortlist(
  world: WorldState,
  playerId: string
): { world: WorldState; accepted: boolean; message: string } {
  if (!world.managerCareer) {
    return { world, accepted: false, message: 'Manager career not active.' };
  }
  const current = world.managerCareer.shortlistPlayerIds ?? [];
  const player = world.players[playerId];
  if (!player) {
    return { world, accepted: false, message: 'Player not found.' };
  }

  if (current.includes(playerId)) {
    return {
      accepted: true,
      message: `Removed ${player.name} from your transfer shortlist.`,
      world: {
        ...world,
        managerCareer: {
          ...world.managerCareer,
          shortlistPlayerIds: current.filter((id) => id !== playerId),
        },
      },
    };
  }

  if (current.length >= 5) {
    return {
      world,
      accepted: false,
      message: 'Transfer shortlist is full (maximum 5 players). Remove a target first.',
    };
  }

  return {
    accepted: true,
    message: `Added ${player.name} to your transfer shortlist (${current.length + 1}/5).`,
    world: {
      ...world,
      managerCareer: {
        ...world.managerCareer,
        shortlistPlayerIds: [...current, playerId],
      },
    },
  };
}

export function isPlayerFreeTransferEligible(player: Player, currentWeek: number): boolean {
  return player.contractYears <= 0 || (player.contractYears === 1 && currentWeek >= 27);
}

export const SQUAD_ROLES: SquadRole[] = [
  'Prospect',
  'Sporadic',
  'Rotation',
  'Important',
  'Crucial',
];

const ROLE_RANK: Record<SquadRole, number> = {
  Prospect: 1,
  Sporadic: 2,
  Rotation: 3,
  Important: 4,
  Crucial: 5,
};

function getExpectedSquadRole(target: Player, club: Club): SquadRole {
  const diff = target.ovr - club.ovr;
  if (diff >= 3) return 'Crucial';
  if (diff >= 0) return 'Important';
  if (diff >= -4) return 'Rotation';
  if (diff >= -8) return 'Sporadic';
  return 'Prospect';
}

export interface TransferNegotiationSession {
  playerId: string;
  isFree: boolean;
  isYouthPromotion?: boolean;
  isContractRenewal?: boolean;
  step: 'CLUB' | 'PLAYER';
  // Step 1: Club-to-club
  askingFee: number;
  agreedFee: number;
  agreedSellOnPct: number;
  agreedSwapPlayerId?: string;
  clubPatience: number;
  // Step 2: Player & Agent
  expectedRole: SquadRole;
  askingWage: number;
  askingYears: number;
  askingSigningBonus: number;
  askingPerformanceBonus: number;
  playerPatience: number;
  status: 'ACTIVE' | 'ACCEPTED' | 'WALKED_AWAY';
  lastResponse: string;
}

export function getNegotiationCooldownDaysLeft(world: WorldState, playerId: string): number {
  const untilDay = world.managerCareer?.negotiationCooldowns?.[playerId];
  if (!untilDay) return 0;
  const curDay = world.currentDay ?? getDayFromWeek(world.currentWeek);
  return Math.max(0, untilDay - curDay);
}

function applyNegotiationCooldown(world: WorldState, playerId: string): WorldState {
  if (!world.managerCareer) return world;
  const curDay = world.currentDay ?? getDayFromWeek(world.currentWeek);
  return {
    ...world,
    managerCareer: {
      ...world.managerCareer,
      negotiationCooldowns: {
        ...(world.managerCareer.negotiationCooldowns ?? {}),
        [playerId]: curDay + 7,
      },
    },
  };
}

export function startTransferNegotiation(
  world: WorldState,
  targetPlayerId: string
): { ok: boolean; session?: TransferNegotiationSession; message: string } {
  if (!world.managerCareer) {
    return { ok: false, message: 'Manager career not active.' };
  }
  const cooldownDays = getNegotiationCooldownDaysLeft(world, targetPlayerId);
  if (cooldownDays > 0) {
    return {
      ok: false,
      message: `Negotiations recently collapsed. Wait ${cooldownDays} more day${cooldownDays === 1 ? '' : 's'} (1-week break) before negotiating again.`,
    };
  }
  if (!isTransferWindowOpen(world.currentWeek, world.phase)) {
    return {
      ok: false,
      message: 'Transfer window is closed! Negotiations can only be completed in July–August or January.',
    };
  }
  const managerClub = world.clubs[world.managerCareer.clubId];
  const target = world.players[targetPlayerId];
  if (!managerClub || !target || target.clubId === managerClub.id) {
    return { ok: false, message: 'Invalid transfer target.' };
  }

  const oldClub = world.clubs[target.clubId];
  const isFree = isPlayerFreeTransferEligible(target, world.currentWeek);
  const askingFee = isFree ? 0 : target.value;
  const askingWage = isFree
    ? Math.max(500, Math.round((target.wage * 1.15) / 100) * 100)
    : Math.max(500, Math.round((target.wage * 1.05) / 100) * 100);
  const askingYears = target.age >= 31 ? 2 : target.age <= 22 ? 4 : 3;
  const expectedRole = getExpectedSquadRole(target, managerClub);
  const askingSigningBonus = Math.round((askingWage * 4) / 500) * 500;
  const askingPerformanceBonus = Math.round((askingWage * 0.15) / 100) * 100;

  return {
    ok: true,
    message: isFree
      ? `Opened free transfer contract talks with ${target.name}'s agent.`
      : `Step 1: Opened club talks with ${oldClub?.name ?? 'club'} for ${target.name}.`,
    session: {
      playerId: target.id,
      isFree,
      step: isFree ? 'PLAYER' : 'CLUB',
      askingFee,
      agreedFee: 0,
      agreedSellOnPct: 0,
      clubPatience: 3,
      expectedRole,
      askingWage,
      askingYears,
      askingSigningBonus,
      askingPerformanceBonus,
      playerPatience: 3,
      status: 'ACTIVE',
      lastResponse: isFree
        ? `${target.name} is available on a free transfer. Seeking ${expectedRole} role, $${askingWage.toLocaleString()}/wk (${askingYears}y), $${askingSigningBonus.toLocaleString()} signing bonus.`
        : `${oldClub?.name ?? 'The club'} wants $${askingFee.toLocaleString()} for ${target.name}. You can offer cash, a sell-on clause (%), and/or a player swap.`,
    },
  };
}

export function submitClubOffer(
  world: WorldState,
  session: TransferNegotiationSession,
  offer: { fee: number; sellOnPct: number; swapPlayerId?: string }
): { world?: WorldState; session: TransferNegotiationSession; advancedToPlayer: boolean; message: string } {
  if (session.status !== 'ACTIVE' || session.step !== 'CLUB') {
    return { session, advancedToPlayer: false, message: 'Club negotiation is not active.' };
  }
  if (!world.managerCareer) {
    return { session, advancedToPlayer: false, message: 'Manager career not active.' };
  }
  const managerClub = world.clubs[world.managerCareer.clubId];
  const target = world.players[session.playerId];
  if (!managerClub || !target) {
    return { session, advancedToPlayer: false, message: 'Target player no longer available.' };
  }

  const cleanFee = Math.max(0, Math.round(offer.fee));
  const cleanSellOn = clamp(Math.round(offer.sellOnPct), 0, 25);
  const swapPlayer = offer.swapPlayerId ? world.players[offer.swapPlayerId] : undefined;

  if (swapPlayer) {
    if (swapPlayer.clubId !== managerClub.id) {
      return { session, advancedToPlayer: false, message: 'Swap player must belong to your squad.' };
    }
    if (managerClub.playerIds.length <= 14) {
      return {
        session,
        advancedToPlayer: false,
        message: 'Squad is too small to include a player in exchange (min 14 players).',
      };
    }
  }

  if (managerClub.budget < cleanFee) {
    return {
      session,
      advancedToPlayer: false,
      message: `Insufficient transfer budget for $${cleanFee.toLocaleString()} fee.`,
    };
  }

  const swapValue = swapPlayer ? Math.round(swapPlayer.value * 0.9) : 0;
  // Clubs value sell-on clauses more on younger/high-potential players
  const potentialFactor = target.age <= 24 ? 0.55 : 0.35;
  const sellOnValue = Math.round(session.askingFee * (cleanSellOn / 100) * potentialFactor);
  const effectiveOffer = cleanFee + swapValue + sellOnValue;
  const ratio = effectiveOffer / Math.max(1, session.askingFee);

  if (ratio >= 0.95) {
    const oldClub = world.clubs[target.clubId];
    const parts = [`$${cleanFee.toLocaleString()}`];
    if (swapPlayer) parts.push(`${swapPlayer.name} (swap)`);
    if (cleanSellOn > 0) parts.push(`${cleanSellOn}% sell-on`);
    const msg = `${oldClub?.name ?? 'Club'} accepted (${parts.join(' + ')})! Step 2: Negotiate contract terms with ${target.name}.`;
    return {
      advancedToPlayer: true,
      message: msg,
      session: {
        ...session,
        step: 'PLAYER',
        agreedFee: cleanFee,
        agreedSellOnPct: cleanSellOn,
        agreedSwapPlayerId: swapPlayer?.id,
        lastResponse: msg,
      },
    };
  }

  const severeLowball = ratio < 0.7;
  const nextPatience = session.clubPatience - (severeLowball ? 2 : 1);
  if (nextPatience <= 0) {
    const walkMsg = `Club talks collapsed! ${world.clubs[target.clubId]?.name ?? 'The selling club'} walked away (1-week cooldown before next talks).`;
    return {
      world: applyNegotiationCooldown(world, target.id),
      advancedToPlayer: false,
      message: walkMsg,
      session: {
        ...session,
        clubPatience: 0,
        status: 'WALKED_AWAY',
        lastResponse: walkMsg,
      },
    };
  }

  // Lower asking fee partway toward effective offer
  const nextAsking = Math.max(
    cleanFee,
    Math.round((session.askingFee * 0.65 + effectiveOffer * 0.35) / 1000) * 1000
  );
  const counterMsg = `Club counter-offer: Wants total value around $${nextAsking.toLocaleString()} (cash + swap/sell-on). Patience: ${nextPatience}/3.`;
  return {
    advancedToPlayer: false,
    message: counterMsg,
    session: {
      ...session,
      askingFee: nextAsking,
      clubPatience: nextPatience,
      lastResponse: counterMsg,
    },
  };
}

export function startYouthPromotionNegotiation(
  world: WorldState,
  prospectId: string
): { ok: boolean; session?: TransferNegotiationSession; message: string } {
  if (!world.managerCareer) {
    return { ok: false, message: 'Manager career not active.' };
  }
  const cooldownDays = getNegotiationCooldownDaysLeft(world, prospectId);
  if (cooldownDays > 0) {
    return {
      ok: false,
      message: `Negotiations recently collapsed. Wait ${cooldownDays} more day${cooldownDays === 1 ? '' : 's'} (1-week break) before negotiating again.`,
    };
  }
  const managerClub = world.clubs[world.managerCareer.clubId];
  const prospect = world.managerCareer.youthProspects.find((p) => p.id === prospectId);
  if (!managerClub || !prospect) {
    return { ok: false, message: 'Youth prospect not found in your academy.' };
  }

  const expectedRole = getExpectedSquadRole(prospect, managerClub);
  const askingWage = Math.max(800, Math.round((prospect.wage * 1.05) / 100) * 100);
  const askingYears = 3;
  const askingSigningBonus = Math.max(5000, Math.round((askingWage * 3) / 500) * 500);
  const askingPerformanceBonus = Math.max(500, Math.round((askingWage * 0.15) / 100) * 100);

  return {
    ok: true,
    message: `Opened senior contract talks with youth prospect ${prospect.name}.`,
    session: {
      playerId: prospect.id,
      isFree: true,
      isYouthPromotion: true,
      step: 'PLAYER',
      askingFee: 0,
      agreedFee: 0,
      agreedSellOnPct: 0,
      clubPatience: 3,
      expectedRole,
      askingWage,
      askingYears,
      askingSigningBonus,
      askingPerformanceBonus,
      playerPatience: 3,
      status: 'ACTIVE',
      lastResponse: `${prospect.name} (${prospect.position}, ${prospect.ovr} OVR) is ready to sign a senior deal: seeking ${expectedRole} role, $${askingWage.toLocaleString()}/wk (${askingYears}y), $${askingSigningBonus.toLocaleString()} signing bonus.`,
    },
  };
}

export function startContractRenewalNegotiation(
  world: WorldState,
  playerId: string
): { ok: boolean; session?: TransferNegotiationSession; message: string } {
  if (!world.managerCareer) {
    return { ok: false, message: 'Manager career not active.' };
  }
  const cooldownDays = getNegotiationCooldownDaysLeft(world, playerId);
  if (cooldownDays > 0) {
    return {
      ok: false,
      message: `Contract talks recently collapsed. Wait ${cooldownDays} more day${cooldownDays === 1 ? '' : 's'} (1-week break) before negotiating again.`,
    };
  }
  const managerClub = world.clubs[world.managerCareer.clubId];
  const player = world.players[playerId];
  if (!managerClub || !player || player.clubId !== managerClub.id) {
    return { ok: false, message: 'Player not found in your squad.' };
  }

  const expectedRole = player.squadRole ?? getExpectedSquadRole(player, managerClub);
  const marketWage = calculateWeeklyWage(player.ovr, player.age, player.position);
  const askingWage = Math.max(player.wage, Math.round((marketWage * 1.04) / 100) * 100);
  const askingYears = player.age >= 32 ? 2 : 3;
  const askingSigningBonus = Math.max(5000, Math.round((askingWage * 3.5) / 500) * 500);
  const askingPerformanceBonus = Math.max(500, Math.round((askingWage * 0.15) / 100) * 100);

  return {
    ok: true,
    message: `Opened contract renewal talks with ${player.name}.`,
    session: {
      playerId: player.id,
      isFree: true,
      isContractRenewal: true,
      step: 'PLAYER',
      askingFee: 0,
      agreedFee: 0,
      agreedSellOnPct: 0,
      clubPatience: 3,
      expectedRole,
      askingWage,
      askingYears,
      askingSigningBonus,
      askingPerformanceBonus,
      playerPatience: 3,
      status: 'ACTIVE',
      lastResponse: `${player.name} (${player.position}, ${player.ovr} OVR) wants to renew: seeking ${expectedRole} role, $${askingWage.toLocaleString()}/wk (${askingYears}y), $${askingSigningBonus.toLocaleString()} signing bonus.`,
    },
  };
}

export function submitPlayerOffer(
  world: WorldState,
  session: TransferNegotiationSession,
  offer: {
    role: SquadRole;
    years: number;
    wage: number;
    releaseClause: number;
    signingBonus: number;
    performanceBonus: number;
  }
): { world: WorldState; session: TransferNegotiationSession; completed: boolean; message: string } {
  if (session.status !== 'ACTIVE' || session.step !== 'PLAYER') {
    return { world, session, completed: false, message: 'Player contract talks are not active.' };
  }
  if (!world.managerCareer) {
    return { world, session, completed: false, message: 'Manager career not active.' };
  }
  const managerClub = world.clubs[world.managerCareer.clubId];
  const target = session.isYouthPromotion
    ? world.managerCareer.youthProspects.find((p) => p.id === session.playerId)
    : world.players[session.playerId];
  if (!managerClub || !target) {
    return { world, session, completed: false, message: 'Target player no longer available.' };
  }

  const cleanWage = Math.max(0, Math.round(offer.wage));
  const cleanYears = clamp(Math.round(offer.years), 1, 5);
  const cleanReleaseClause = Math.max(0, Math.round(offer.releaseClause));
  const cleanSigningBonus = Math.max(0, Math.round(offer.signingBonus));
  const cleanPerfBonus = Math.max(0, Math.round(offer.performanceBonus));

  const totalUpfront = session.agreedFee + cleanSigningBonus;
  if (managerClub.budget < totalUpfront) {
    return {
      world,
      session,
      completed: false,
      message: `Insufficient budget for fee + signing bonus ($${totalUpfront.toLocaleString()} needed).`,
    };
  }

  const roleGap = ROLE_RANK[offer.role] - ROLE_RANK[session.expectedRole];
  const effectiveWeeklyOffer =
    cleanWage +
    Math.round(cleanSigningBonus / Math.max(1, cleanYears * 40)) +
    Math.round(cleanPerfBonus * 0.45);
  const askingPackage =
    session.askingWage +
    Math.round(session.askingSigningBonus / Math.max(1, session.askingYears * 40)) +
    Math.round(session.askingPerformanceBonus * 0.45);

  const releaseClauseFactor =
    cleanReleaseClause > 0 && cleanReleaseClause <= Math.max(target.value * 1.25, session.agreedFee * 1.25)
      ? 0.04
      : cleanReleaseClause > target.value * 2.5
      ? -0.04
      : 0;
  const roleFactor = roleGap * 0.06;
  const packageRatio = effectiveWeeklyOffer / Math.max(1, askingPackage) + roleFactor + releaseClauseFactor;

  if (roleGap >= -1 && packageRatio >= 0.94) {
    if (session.isYouthPromotion) {
      const nextWorld = promoteYouthProspect(world, target.id, {
        wage: cleanWage,
        contractYears: cleanYears,
        squadRole: offer.role,
        releaseClause: cleanReleaseClause > 0 ? cleanReleaseClause : undefined,
        signingBonus: cleanSigningBonus,
        performanceBonus: cleanPerfBonus,
      });
      const msg = `Promoted ${target.name} to the Senior Squad (${offer.role}, $${cleanWage.toLocaleString()}/wk, ${cleanYears}y)!`;
      return {
        world: nextWorld,
        completed: true,
        message: msg,
        session: {
          ...session,
          status: 'ACCEPTED',
          lastResponse: msg,
        },
      };
    }

    if (session.isContractRenewal) {
      const updatedPlayer: Player = {
        ...target,
        wage: cleanWage,
        contractYears: cleanYears,
        squadRole: offer.role,
        releaseClause: cleanReleaseClause > 0 ? cleanReleaseClause : undefined,
        signingBonus: cleanSigningBonus,
        performanceBonus: cleanPerfBonus,
        morale: clamp((target.morale ?? 75) + 6, 10, 100),
      };
      const nextWorld: WorldState = {
        ...world,
        clubs: {
          ...world.clubs,
          [managerClub.id]: {
            ...managerClub,
            budget: managerClub.budget - cleanSigningBonus,
          },
        },
        players: {
          ...world.players,
          [target.id]: updatedPlayer,
        },
      };
      const msg = `Renewed ${target.name}'s contract (${offer.role}, $${cleanWage.toLocaleString()}/wk, ${cleanYears}y)!`;
      return {
        world: nextWorld,
        completed: true,
        message: msg,
        session: {
          ...session,
          status: 'ACCEPTED',
          lastResponse: msg,
        },
      };
    }

    const res = signTransferTarget(world, target.id, {
      fee: session.agreedFee,
      wage: cleanWage,
      contractYears: cleanYears,
      squadRole: offer.role,
      releaseClause: cleanReleaseClause > 0 ? cleanReleaseClause : undefined,
      sellOnClausePct: session.agreedSellOnPct,
      swapPlayerId: session.agreedSwapPlayerId,
      signingBonus: cleanSigningBonus,
      performanceBonus: cleanPerfBonus,
    });
    if (!res.accepted) {
      return { world, session, completed: false, message: res.message };
    }
    return {
      world: res.world,
      completed: true,
      message: res.message,
      session: {
        ...session,
        status: 'ACCEPTED',
        lastResponse: res.message,
      },
    };
  }

  const severeLowball = roleGap <= -2 || packageRatio < 0.72;
  const nextPatience = session.playerPatience - (severeLowball ? 2 : 1);
  if (nextPatience <= 0) {
    const walkMsg = `Contract talks collapsed! ${target.name} rejected the personal terms and walked away (1-week cooldown before next talks).`;
    return {
      world: applyNegotiationCooldown(world, target.id),
      completed: false,
      message: walkMsg,
      session: {
        ...session,
        playerPatience: 0,
        status: 'WALKED_AWAY',
        lastResponse: walkMsg,
      },
    };
  }

  const nextWage = Math.max(
    cleanWage,
    Math.round((session.askingWage * 0.65 + cleanWage * 0.35) / 100) * 100
  );
  const nextSigning = Math.max(
    cleanSigningBonus,
    Math.round((session.askingSigningBonus * 0.7 + cleanSigningBonus * 0.3) / 500) * 500
  );

  const roleHint =
    roleGap < 0 ? ` Expects at least a ${session.expectedRole} role.` : '';
  const counterMsg = `${target.name}'s agent countered: $${nextWage.toLocaleString()}/wk + $${nextSigning.toLocaleString()} signing bonus (${session.askingYears}y).${roleHint} Patience: ${nextPatience}/3.`;

  return {
    world,
    completed: false,
    message: counterMsg,
    session: {
      ...session,
      askingWage: nextWage,
      askingSigningBonus: nextSigning,
      playerPatience: nextPatience,
      lastResponse: counterMsg,
    },
  };
}

export function signTransferTarget(
  world: WorldState,
  targetPlayerId: string,
  negotiatedTerms?: {
    fee: number;
    wage: number;
    contractYears: number;
    squadRole?: SquadRole;
    releaseClause?: number;
    sellOnClausePct?: number;
    swapPlayerId?: string;
    signingBonus?: number;
    performanceBonus?: number;
  }
): { world: WorldState; accepted: boolean; message: string } {
  if (!world.managerCareer) {
    return { world, accepted: false, message: 'Manager career not active.' };
  }
  if (!isTransferWindowOpen(world.currentWeek, world.phase)) {
    return {
      world,
      accepted: false,
      message: 'Transfer window is closed! Deals can only be completed in July–August or January.',
    };
  }

  const managerClub = world.clubs[world.managerCareer.clubId];
  const target = world.players[targetPlayerId];
  if (!managerClub || !target || target.clubId === managerClub.id) {
    return { world, accepted: false, message: 'Invalid transfer target.' };
  }

  const oldClub = world.clubs[target.clubId];
  const isFree = isPlayerFreeTransferEligible(target, world.currentWeek);
  const fee = negotiatedTerms
    ? isFree
      ? 0
      : Math.max(0, negotiatedTerms.fee)
    : isFree
    ? 0
    : target.value;
  const signingBonus = negotiatedTerms?.signingBonus ?? 0;
  const finalWage = negotiatedTerms
    ? Math.max(0, negotiatedTerms.wage)
    : isFree
    ? Math.round((target.wage * 1.1) / 100) * 100
    : target.wage;
  const finalYears = negotiatedTerms ? clamp(negotiatedTerms.contractYears, 1, 5) : randInt(3, 5);
  const swapPlayer = negotiatedTerms?.swapPlayerId
    ? world.players[negotiatedTerms.swapPlayerId]
    : undefined;

  if (managerClub.budget < fee + signingBonus) {
    return {
      world,
      accepted: false,
      message: `Insufficient transfer budget (Need $${(fee + signingBonus).toLocaleString()}).`,
    };
  }

  const nextPlayers: Record<string, Player> = { ...world.players };

  const updatedPlayer: Player = {
    ...target,
    clubId: managerClub.id,
    contractYears: finalYears,
    wage: finalWage,
    squadRole: negotiatedTerms?.squadRole ?? getExpectedSquadRole(target, managerClub),
    releaseClause: negotiatedTerms?.releaseClause,
    sellOnClausePct:
      !isFree && negotiatedTerms?.sellOnClausePct && negotiatedTerms.sellOnClausePct > 0
        ? negotiatedTerms.sellOnClausePct
        : undefined,
    sellOnClubId:
      !isFree && negotiatedTerms?.sellOnClausePct && negotiatedTerms.sellOnClausePct > 0 && oldClub
        ? oldClub.id
        : undefined,
    signingBonus: signingBonus > 0 ? signingBonus : undefined,
    performanceBonus:
      negotiatedTerms?.performanceBonus && negotiatedTerms.performanceBonus > 0
        ? negotiatedTerms.performanceBonus
        : undefined,
  };
  nextPlayers[updatedPlayer.id] = updatedPlayer;

  if (swapPlayer && oldClub && swapPlayer.clubId === managerClub.id) {
    nextPlayers[swapPlayer.id] = {
      ...swapPlayer,
      clubId: oldClub.id,
      contractYears: randInt(2, 4),
    };
  }

  const updatedOldClub = oldClub
    ? recalculateClubRatings(
        {
          ...oldClub,
          budget: oldClub.budget + fee,
          playerIds: [
            ...oldClub.playerIds.filter((id) => id !== target.id),
            ...(swapPlayer ? [swapPlayer.id] : []),
          ],
        },
        nextPlayers
      )
    : undefined;

  const updatedManagerClub = recalculateClubRatings(
    {
      ...managerClub,
      budget: managerClub.budget - fee - signingBonus,
      playerIds: [
        ...managerClub.playerIds.filter((id) => id !== swapPlayer?.id),
        updatedPlayer.id,
      ],
    },
    nextPlayers
  );

  const swapNote = swapPlayer ? ` + ${swapPlayer.name}` : '';
  const sellOnNote =
    updatedPlayer.sellOnClausePct && updatedPlayer.sellOnClausePct > 0
      ? ` (${updatedPlayer.sellOnClausePct}% sell-on)`
      : '';

  return {
    accepted: true,
    message: isFree
      ? `Signed ${target.name} on a FREE TRANSFER (${updatedPlayer.squadRole}, $${finalWage.toLocaleString()}/wk)!`
      : `Signed ${target.name} from ${oldClub?.name ?? 'club'} for $${fee.toLocaleString()}${swapNote}${sellOnNote}!`,
    world: {
      ...world,
      clubs: {
        ...world.clubs,
        ...(updatedOldClub ? { [updatedOldClub.id]: updatedOldClub } : {}),
        [updatedManagerClub.id]: updatedManagerClub,
      },
      players: nextPlayers,
      managerCareer: {
        ...world.managerCareer,
        shortlistPlayerIds: (world.managerCareer.shortlistPlayerIds ?? []).filter(
          (id) => id !== updatedPlayer.id
        ),
        ...(fee > (world.managerCareer.biggestSigningFee ?? 0)
          ? { biggestSigningFee: fee, biggestSigningPlayer: updatedPlayer.name }
          : {}),
        ...(swapPlayer
          ? {
              startingXiIds: (world.managerCareer.startingXiIds ?? []).filter(
                (id) => id !== swapPlayer.id
              ),
            }
          : {}),
      },
      news: [
        {
          id: uid('news'),
          week: world.currentWeek,
          season: world.season,
          category: 'TRANSFER',
          headline: `DONE DEAL: ${managerClub.name} sign ${target.name}!`,
          body: isFree
            ? `${managerClub.name} snapped up ${target.name} (${target.ovr} OVR) on a free transfer.`
            : `${managerClub.name} completed a $${fee.toLocaleString()}${swapNote} signing of ${target.name} (${target.ovr} OVR) from ${oldClub?.name ?? 'rivals'}.`,
        },
        ...world.news.slice(0, 25),
      ],
    },
  };
}

export function toggleTransferListPlayer(
  world: WorldState,
  playerId: string
): { world: WorldState; accepted: boolean; message: string; triggeredOffer?: boolean } {
  if (!world.managerCareer) {
    return { world, accepted: false, message: 'Manager career not active.' };
  }
  const club = world.clubs[world.managerCareer.clubId];
  const player = world.players[playerId];
  if (!club || !player || player.clubId !== club.id) {
    return { world, accepted: false, message: 'Player not in your squad.' };
  }
  if (!player.transferListed && club.playerIds.length <= 14) {
    return { world, accepted: false, message: 'Squad is too small to transfer list (minimum 14 players).' };
  }

  const nextListed = !Boolean(player.transferListed);
  let nextWorld: WorldState = {
    ...world,
    players: {
      ...world.players,
      [player.id]: {
        ...player,
        transferListed: nextListed,
      },
    },
  };

  if (!nextListed) {
    return {
      world: nextWorld,
      accepted: true,
      message: `Removed ${player.name} from the transfer list.`,
    };
  }

  // When transfer listing during an open window, high chance a club approaches immediately to negotiate
  const windowOpen = isTransferWindowOpen(world.currentWeek, world.phase);
  const existing = (world.managerCareer.incomingOffers ?? []).filter(
    (o) => o.expiresWeek >= world.currentWeek
  );
  const alreadyHasOffer = existing.some((o) => o.playerId === player.id);

  if (windowOpen && !alreadyHasOffer && existing.length < 5 && Math.random() < 0.7) {
    const buyers = Object.values(world.clubs).filter(
      (c) => c.id !== club.id && c.leagueId !== 'intl' && c.budget >= player.value * 0.65
    );
    if (buyers.length > 0) {
      const buyer = pick(buyers);
      const offerFee = Math.max(
        250000,
        Math.round((player.value * (randInt(85, 112) / 100)) / 50000) * 50000
      );
      const newOffer: IncomingTransferOffer = {
        id: uid('bid'),
        playerId: player.id,
        buyingClubId: buyer.id,
        offerFee,
        isReleaseClause: false,
        expiresWeek: world.currentWeek + 3,
        sellOnPct: 0,
        patience: 3,
        maxFee: Math.round((offerFee * (randInt(115, 132) / 100)) / 50000) * 50000,
      };
      const notif: ManagerNotification = {
        id: uid('notif'),
        week: world.currentWeek,
        season: world.season,
        category: 'OFFER',
        title: `Bid for Listed Player: ${buyer.name} want ${player.name}`,
        body: `${buyer.name} submitted an opening $${offerFee.toLocaleString()} bid for transfer-listed ${player.name}. Negotiate in the Transfers tab!`,
      };
      nextWorld = {
        ...nextWorld,
        managerCareer: {
          ...nextWorld.managerCareer!,
          incomingOffers: [newOffer, ...existing].slice(0, 5),
          notifications: [notif, ...(nextWorld.managerCareer!.notifications ?? [])].slice(0, 25),
        },
      };
      return {
        world: nextWorld,
        accepted: true,
        triggeredOffer: true,
        message: `${player.name} transfer-listed! ${buyer.name} approached with a $${offerFee.toLocaleString()} bid — check Incoming Transfer Bids in Transfers to negotiate.`,
      };
    }
  }

  return {
    world: nextWorld,
    accepted: true,
    message: `${player.name} is now transfer-listed. Interested clubs are much more likely to submit a bid soon.`,
  };
}

export function sellSquadPlayer(
  world: WorldState,
  playerId: string
): { world: WorldState; accepted: boolean; message: string } {
  if (!world.managerCareer) {
    return { world, accepted: false, message: 'Manager career not active.' };
  }
  if (!isTransferWindowOpen(world.currentWeek, world.phase)) {
    return {
      world,
      accepted: false,
      message: 'Transfer window is closed! Players can only be sold in July–August or January.',
    };
  }

  const managerClub = world.clubs[world.managerCareer.clubId];
  const player = world.players[playerId];
  if (!managerClub || !player || player.clubId !== managerClub.id) {
    return { world, accepted: false, message: 'Player not in your squad.' };
  }
  if (managerClub.playerIds.length <= 14) {
    return { world, accepted: false, message: 'Squad is too small to sell (minimum 14 players).' };
  }

  const buyers = Object.values(world.clubs).filter((c) => c.id !== managerClub.id);
  const buyer = pick(buyers);
  const isFree = player.contractYears <= 0;
  const fee = isFree ? 0 : Math.round(player.value * (randInt(90, 115) / 100));

  const sellOnPct = !isFree && player.sellOnClausePct ? player.sellOnClausePct : 0;
  const sellOnClub =
    sellOnPct > 0 && player.sellOnClubId && player.sellOnClubId !== managerClub.id
      ? world.clubs[player.sellOnClubId]
      : undefined;
  const sellOnCut = sellOnClub ? Math.round(fee * (sellOnPct / 100)) : 0;
  const netFee = Math.max(0, fee - sellOnCut);

  const updatedPlayer: Player = {
    ...player,
    clubId: buyer.id,
    contractYears: randInt(3, 4),
    sellOnClausePct: undefined,
    sellOnClubId: undefined,
  };
  const nextPlayers = {
    ...world.players,
    [updatedPlayer.id]: updatedPlayer,
  };

  const updatedBuyer = recalculateClubRatings(
    {
      ...buyer,
      playerIds: [...buyer.playerIds, updatedPlayer.id],
    },
    nextPlayers
  );

  const updatedManagerClub = recalculateClubRatings(
    {
      ...managerClub,
      budget: managerClub.budget + netFee,
      playerIds: managerClub.playerIds.filter((id) => id !== player.id),
    },
    nextPlayers
  );

  const updatedSellOnClub =
    sellOnClub && sellOnClub.id !== buyer.id
      ? { ...sellOnClub, budget: sellOnClub.budget + sellOnCut }
      : undefined;

  return {
    accepted: true,
    message: isFree
      ? `${player.name} departed to ${buyer.name} on a free transfer.`
      : sellOnCut > 0 && sellOnClub
      ? `Sold ${player.name} to ${buyer.name} for $${fee.toLocaleString()} ($${sellOnCut.toLocaleString()} ${sellOnPct}% sell-on paid to ${sellOnClub.name}; net $${netFee.toLocaleString()}).`
      : `Sold ${player.name} to ${buyer.name} for $${fee.toLocaleString()}!`,
    world: {
      ...world,
      clubs: {
        ...world.clubs,
        ...(updatedSellOnClub ? { [updatedSellOnClub.id]: updatedSellOnClub } : {}),
        [buyer.id]: updatedBuyer,
        [updatedManagerClub.id]: updatedManagerClub,
      },
      players: nextPlayers,
      managerCareer: {
        ...world.managerCareer,
        startingXiIds: (world.managerCareer.startingXiIds ?? []).filter((id) => id !== player.id),
        ...(netFee > (world.managerCareer.biggestSaleFee ?? 0)
          ? { biggestSaleFee: netFee, biggestSalePlayer: player.name }
          : {}),
      },
      news: [
        {
          id: uid('news'),
          week: world.currentWeek,
          season: world.season,
          category: 'TRANSFER',
          headline: `TRANSFER: ${player.name} joins ${buyer.name}`,
          body: `${managerClub.name} agreed to sell ${player.name} to ${buyer.name} for $${fee.toLocaleString()}.`,
        },
        ...world.news.slice(0, 25),
      ],
    },
  };
}

export function renewSquadPlayerContract(
  world: WorldState,
  playerId: string,
  years = 3
): { world: WorldState; accepted: boolean; message: string } {
  if (!world.managerCareer) return { world, accepted: false, message: 'No manager career.' };
  const player = world.players[playerId];
  const club = world.clubs[world.managerCareer.clubId];
  if (!player || !club || player.clubId !== club.id) {
    return { world, accepted: false, message: 'Player not found in squad.' };
  }

  const newWage = Math.max(player.wage, calculateWeeklyWage(player.ovr, player.age, player.position));
  return {
    accepted: true,
    message: `Renewed ${player.name}'s contract for ${years} yrs at $${newWage.toLocaleString()}/wk.`,
    world: {
      ...world,
      players: {
        ...world.players,
        [player.id]: {
          ...player,
          wage: newWage,
          contractYears: years,
        },
      },
    },
  };
}

const POSITIONS: Position[] = ['ST', 'LW', 'RW', 'CAM', 'CM', 'CDM', 'LB', 'RB', 'CB', 'GK'];
const ARCHETYPES: Record<Position, Archetype[]> = {
  GK: ['Shot-Stopping', 'Hybrid', 'Ball-Playing'],
  LB: ['Defensive', 'Balanced', 'Falseback'],
  RB: ['Defensive', 'Balanced', 'Falseback'],
  CB: ['Defensive', 'Hybrid', 'Ball-Playing'],
  CDM: ['Stopper', 'Balanced', 'Deep-Lying Playmaker'],
  CM: ['Defensive', 'Balanced', 'Playmaker'],
  LM: ['Defensive', 'Balanced', 'Winger'],
  RM: ['Defensive', 'Balanced', 'Winger'],
  CAM: ['Balanced', 'Playmaker', 'Second Striker'],
  LW: ['Ball-Playing', 'Playmaker', 'Finisher'],
  RW: ['Ball-Playing', 'Playmaker', 'Finisher'],
  ST: ['False 9', 'Hybrid', 'Finisher'],
};

const BIG_FIVE_COUNTRIES = new Set(['England', 'Spain', 'Germany', 'France', 'Italy']);
const TOP_TALENT_COUNTRIES = new Set(['Brazil', 'Argentina', 'Portugal', 'Netherlands', 'Belgium']);

const COUNTRY_COORDS: Record<string, [number, number]> = {
  England: [52.4, -1.5], Scotland: [56.5, -4.2], Wales: [52.1, -3.8], Ireland: [53.4, -8.2],
  'Northern Ireland': [54.6, -6.5], France: [46.6, 2.2], Spain: [40.4, -3.7], Portugal: [39.4, -8.2],
  Germany: [51.2, 10.4], Italy: [41.9, 12.6], Netherlands: [52.1, 5.3], Belgium: [50.5, 4.5],
  Switzerland: [46.8, 8.2], Austria: [47.5, 14.5], Denmark: [56.3, 9.5], Norway: [60.5, 8.5],
  Sweden: [60.1, 18.6], Finland: [61.9, 25.7], Poland: [51.9, 19.1], Czechia: [49.8, 15.5],
  Croatia: [45.1, 15.2], Serbia: [44.0, 21.0], Greece: [39.1, 21.8], Turkey: [39.0, 35.2],
  Russia: [55.8, 37.6], Ukraine: [48.4, 31.2], Romania: [45.9, 25.0], Hungary: [47.2, 19.5],
  'United States': [39.8, -98.6], Canada: [56.1, -106.3], Mexico: [23.6, -102.6],
  'Costa Rica': [9.7, -83.8], Jamaica: [18.1, -77.3], Honduras: [15.2, -86.2],
  Brazil: [-14.2, -51.9], Argentina: [-38.4, -63.6], Uruguay: [-32.5, -55.8],
  Colombia: [4.6, -74.3], Chile: [-35.7, -71.5], Ecuador: [-1.8, -78.2],
  Peru: [-9.2, -75.0], Paraguay: [-23.4, -58.4], Venezuela: [6.4, -66.6], Bolivia: [-16.3, -63.6],
  Morocco: [31.8, -7.1], Algeria: [28.0, 1.7], Tunisia: [33.9, 9.5], Egypt: [26.8, 30.8],
  Nigeria: [9.1, 8.7], Ghana: [7.9, -1.0], Senegal: [14.5, -14.5], 'Ivory Coast': [7.5, -5.5],
  Cameroon: [7.4, 12.4], 'South Africa': [-30.6, 22.9], Kenya: [-0.0, 37.9],
  'Saudi Arabia': [23.9, 45.1], Qatar: [25.4, 51.2], 'United Arab Emirates': [23.4, 53.8],
  Iran: [32.4, 53.7], Japan: [36.2, 138.3], 'South Korea': [35.9, 127.8],
  China: [35.9, 104.2], India: [20.6, 79.0], Thailand: [15.9, 101.0], Indonesia: [-0.8, 113.9],
  Australia: [-25.3, 133.8], 'New Zealand': [-40.9, 174.9],
};

function getCountryCoords(country: string): [number, number] {
  if (COUNTRY_COORDS[country]) return COUNTRY_COORDS[country];
  // Deterministic fallback hash to regional coords if not explicitly listed
  let h = 0;
  for (let i = 0; i < country.length; i++) h = (h * 31 + country.charCodeAt(i)) | 0;
  const lat = ((Math.abs(h) % 100) - 45);
  const lon = ((Math.abs(h >> 4) % 280) - 140);
  return [lat, lon];
}

export function getCountryDistanceKm(fromCountry: string, toCountry: string): number {
  if (fromCountry === toCountry) return 0;
  const [lat1, lon1] = getCountryCoords(fromCountry);
  const [lat2, lon2] = getCountryCoords(toCountry);
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export const ALL_ARCHETYPES: Archetype[] = Array.from(
  new Set(Object.values(ARCHETYPES).flat())
) as Archetype[];

export function getScoutingMissionCost(
  scout: YouthScout,
  targetCountry: string,
  clubCountry: string,
  durationMonths = 3
): number {
  const starBase = (scout.experienceStars + scout.judgementStars) * 25000;
  const countryPremium = BIG_FIVE_COUNTRIES.has(targetCountry)
    ? 120000
    : TOP_TALENT_COUNTRIES.has(targetCountry)
    ? 80000
    : 40000;
  const raw = starBase + countryPremium;
  const durationMult = 0.4 + clamp(durationMonths, 1, 12) * 0.2;
  // Domestic / national scouting is 50% cheaper
  if (targetCountry === clubCountry) {
    return Math.round((raw * 0.5 * durationMult) / 5000) * 5000;
  }
  const distanceKm = getCountryDistanceKm(clubCountry, targetCountry);
  const distanceMult = 1 + Math.min(1.75, distanceKm / 7500);
  return Math.round((raw * distanceMult * durationMult) / 5000) * 5000;
}

export function generateScoutMarket(clubCountry = 'England'): YouthScout[] {
  const presets: [1 | 2 | 3 | 4 | 5, 1 | 2 | 3 | 4 | 5][] = [
    [1, 2],
    [2, 2],
    [3, 3],
    [4, 3],
    [4, 4],
    [5, 5],
  ];
  return presets.map(([exp, jud]) => {
    const nat = Math.random() < 0.45 ? clubCountry : pick(RECOGNIZED_NATIONALITIES);
    const hireCost = Math.round((exp * exp + jud * jud) * 75000);
    const weeklyWage = Math.round((exp * 1500 + jud * 1800) / 500) * 500;
    return {
      id: uid('scout'),
      name: generatePlayerName(nat),
      nationality: nat,
      experienceStars: exp,
      judgementStars: jud,
      hireCost,
      weeklyWage,
    };
  });
}

function generateProspectsForScout(
  scout: YouthScout,
  clubId: string,
  country: string
): Player[] {
  // Experience stars (1-5) = exact number of players found each month
  const count = scout.experienceStars;

  // Country quality bonus (Big Five Europe > Top Talent > Rest of World)
  const countryOvrBonus = BIG_FIVE_COUNTRIES.has(country)
    ? 3
    : TOP_TALENT_COUNTRIES.has(country)
    ? 2
    : 0;
  const countryPotBonus = BIG_FIVE_COUNTRIES.has(country)
    ? 5
    : TOP_TALENT_COUNTRIES.has(country)
    ? 4
    : 0;

  // Judgement stars (1-5) govern OVR and Potential ceiling
  const minOvr = 45 + scout.judgementStars * 2 + countryOvrBonus;
  const maxOvr = 52 + scout.judgementStars * 3 + countryOvrBonus;
  const minPot = 64 + scout.judgementStars * 4 + countryPotBonus;
  const maxPot = Math.min(99, 73 + scout.judgementStars * 4 + countryPotBonus);

  return Array.from({ length: count }, () => {
    let posPool = [...POSITIONS];
    if (scout.focusPosition && scout.focusPosition !== 'ALL') {
      if (scout.focusPosition.startsWith('GROUP:')) {
        const grp = scout.focusPosition.replace('GROUP:', '') as PositionGroup;
        const filtered = POSITIONS.filter((p) => getPositionGroup(p) === grp);
        if (filtered.length > 0) posPool = filtered;
      } else if (POSITIONS.includes(scout.focusPosition as Position)) {
        posPool = [scout.focusPosition as Position];
      }
    }
    if (scout.focusArchetype && scout.focusArchetype !== 'ANY') {
      const compat = posPool.filter((p) => ARCHETYPES[p].includes(scout.focusArchetype as Archetype));
      if (compat.length > 0) {
        posPool = compat;
      } else {
        const allCompat = POSITIONS.filter((p) =>
          ARCHETYPES[p].includes(scout.focusArchetype as Archetype)
        );
        if (allCompat.length > 0) posPool = allCompat;
      }
    }

    const pos = pick(posPool);
    const arch =
      scout.focusArchetype &&
      scout.focusArchetype !== 'ANY' &&
      ARCHETYPES[pos].includes(scout.focusArchetype)
        ? scout.focusArchetype
        : pick(ARCHETYPES[pos]);
    const playstyle =
      scout.focusPlaystyle && scout.focusPlaystyle !== 'ANY'
        ? scout.focusPlaystyle
        : pick(PLAYSTYLES);
    const age = randInt(15, 17);
    const base = randInt(minOvr, maxOvr);
    const pot = clamp(randInt(minPot, maxPot), base + 8, 99);
    const attr = {
      pac: clamp(base + randInt(-6, 8), 38, 85),
      sho: clamp(base + randInt(-6, 8), 34, 85),
      pas: clamp(base + randInt(-6, 8), 38, 85),
      dri: clamp(base + randInt(-6, 8), 38, 85),
      def: clamp(base + randInt(-8, 8), 34, 85),
      phy: clamp(base + randInt(-6, 8), 38, 85),
    };
    const ovr = calculateOvr(pos, attr);
    return {
      id: uid('youth'),
      name: generatePlayerName(country),
      nationality: country,
      age,
      heightCm: randInt(168, 192),
      weightKg: randInt(62, 84),
      position: pos,
      archetype: arch,
      playstyle,
      ovr,
      pot,
      seasonStartOvr: ovr,
      developmentRate: Number((randInt(105 + scout.judgementStars * 4, 150) / 100).toFixed(2)),
      attributes: attr,
      clubId,
      wage: calculateWeeklyWage(ovr, age, pos),
      value: calculateMarketValue(ovr, age, pos, pot),
      contractYears: 3,
      form: 75,
      stamina: 100,
      seasonGoals: 0,
      seasonAssists: 0,
      seasonApps: 0,
      seasonRatingSum: 0,
      seasonMotm: 0,
    };
  });
}

export function getClubStaffLimit(club: Club, leagues: League[]): number {
  const league = leagues.find((l) => l.id === club.leagueId || l.clubIds.includes(club.id));
  const countryTierCount = league
    ? leagues.filter((l) => l.country === league.country).length
    : 1;

  // Single-tier leagues: scale by reputation / team OVR (90+ -> 5, 80-89 -> 4, 70-79 -> 3, 60-69 -> 2, <60 -> 1)
  if (countryTierCount <= 1) {
    const score = Math.max(club.reputation, club.ovr);
    if (score >= 90) return 5;
    if (score >= 80) return 4;
    if (score >= 70) return 3;
    if (score >= 60) return 2;
    return 1;
  }

  const tier = league?.tier ?? 1;
  if (tier >= 5 || league?.id === 'eng-5') return 1; // National League
  if (tier === 3 || tier === 4) return 2; // Tier 3 & Tier 4
  if (tier === 2) return 3; // Tier 2
  if (club.reputation >= 80 || (club.stadiumTier ?? 1) >= 4) return 5;
  return 4;
}

export function getYouthAcademyCapacity(club: Club, leagues: League[]): number {
  return getClubStaffLimit(club, leagues) * 3;
}

export function hireYouthScout(
  world: WorldState,
  scoutId: string
): { world: WorldState; accepted: boolean; message: string } {
  if (!world.managerCareer) return { world, accepted: false, message: 'No manager career.' };
  const club = world.clubs[world.managerCareer.clubId];
  const hired = world.managerCareer.youthScouts ?? [];
  const staffLimit = club ? getClubStaffLimit(club, world.leagues) : 3;
  if (hired.length >= staffLimit) {
    return {
      world,
      accepted: false,
      message: `Maximum ${staffLimit} youth scouts allowed for your club's stature/league.`,
    };
  }

  const available =
    world.managerCareer.availableScouts ?? generateScoutMarket(club?.country ?? 'England');
  const scout = available.find((s) => s.id === scoutId);
  if (!scout || !club) return { world, accepted: false, message: 'Scout not found.' };
  if (club.budget < scout.hireCost) {
    return {
      world,
      accepted: false,
      message: `Insufficient transfer budget (Need $${scout.hireCost.toLocaleString()}).`,
    };
  }

  return {
    accepted: true,
    message: `Hired scout ${scout.name} (${scout.experienceStars}★ Exp / ${scout.judgementStars}★ Jud)!`,
    world: {
      ...world,
      clubs: {
        ...world.clubs,
        [club.id]: { ...club, budget: club.budget - scout.hireCost },
      },
      managerCareer: {
        ...world.managerCareer,
        youthScouts: [...hired, scout],
        availableScouts: available.filter((s) => s.id !== scout.id),
      },
    },
  };
}

export function fireYouthScout(world: WorldState, scoutId: string): WorldState {
  if (!world.managerCareer) return world;
  return {
    ...world,
    managerCareer: {
      ...world.managerCareer,
      youthScouts: (world.managerCareer.youthScouts ?? []).filter((s) => s.id !== scoutId),
    },
  };
}

export function recallYouthScout(
  world: WorldState,
  scoutId: string
): { world: WorldState; accepted: boolean; message: string } {
  if (!world.managerCareer) return { world, accepted: false, message: 'No manager career.' };
  const club = world.clubs[world.managerCareer.clubId];
  const scouts = world.managerCareer.youthScouts ?? [];
  const scout = scouts.find((s) => s.id === scoutId);
  if (!club || !scout || !scout.assignedCountry) {
    return { world, accepted: false, message: 'Scout is not currently on a scouting mission.' };
  }
  const prevCountry = scout.assignedCountry;
  const remaining = scout.monthsRemaining ?? 0;
  const total = Math.max(1, scout.missionDurationMonths ?? 1);
  const fullCost = getScoutingMissionCost(scout, prevCountry, club.country, total);
  const refund = remaining > 0 ? Math.round((fullCost * (remaining / total) * 0.5) / 1000) * 1000 : 0;

  return {
    accepted: true,
    message: `Recalled ${scout.name} early from ${prevCountry}${refund > 0 ? ` (+${formatMoney(refund)} unused travel refund)` : ''}.`,
    world: {
      ...world,
      clubs:
        refund > 0
          ? { ...world.clubs, [club.id]: { ...club, budget: club.budget + refund } }
          : world.clubs,
      managerCareer: {
        ...world.managerCareer,
        youthScouts: scouts.map((s) =>
          s.id === scoutId
            ? {
                ...s,
                assignedCountry: undefined,
                monthsRemaining: 0,
              }
            : s
        ),
      },
    },
  };
}

export function refreshScoutMarket(world: WorldState): WorldState {
  if (!world.managerCareer) return world;
  const club = world.clubs[world.managerCareer.clubId];
  return {
    ...world,
    managerCareer: {
      ...world.managerCareer,
      availableScouts: generateScoutMarket(club?.country ?? 'England'),
    },
  };
}

export function sendScoutToCountry(
  world: WorldState,
  scoutId: string,
  country: string,
  options?: {
    durationMonths?: number;
    focusPosition?: string;
    focusPlaystyle?: Playstyle | 'ANY';
    focusArchetype?: Archetype | 'ANY';
  }
): { world: WorldState; accepted: boolean; message: string } {
  if (!world.managerCareer) return { world, accepted: false, message: 'No manager career.' };
  const club = world.clubs[world.managerCareer.clubId];
  const scouts = world.managerCareer.youthScouts ?? [];
  const scout = scouts.find((s) => s.id === scoutId);
  if (!club || !scout) return { world, accepted: false, message: 'Scout not found.' };

  const durationMonths = clamp(Math.round(options?.durationMonths ?? 3), 1, 12);
  const cost = getScoutingMissionCost(scout, country, club.country, durationMonths);
  if (club.budget < cost) {
    return {
      world,
      accepted: false,
      message: `Insufficient budget for scouting trip ($${cost.toLocaleString()} required).`,
    };
  }

  const monthKey = `${world.season}-${getSeasonMonth(world.currentWeek)}`;
  const configuredScout: YouthScout = {
    ...scout,
    assignedCountry: country,
    lastReportMonth: monthKey,
    missionDurationMonths: durationMonths,
    monthsRemaining: Math.max(0, durationMonths - 1),
    focusPosition: options?.focusPosition ?? 'ALL',
    focusPlaystyle: options?.focusPlaystyle ?? 'ANY',
    focusArchetype: options?.focusArchetype ?? 'ANY',
  };
  const newProspects = generateProspectsForScout(configuredScout, club.id, country);
  const updatedScouts = scouts.map((s) =>
    s.id === scoutId
      ? {
          ...configuredScout,
          assignedCountry: configuredScout.monthsRemaining! > 0 ? country : undefined,
        }
      : s
  );

  return {
    accepted: true,
    message: `${scout.name} scouted ${country} (${durationMonths} mo, $${cost.toLocaleString()}) — found ${newProspects.length} prospect(s)!`,
    world: {
      ...world,
      clubs: {
        ...world.clubs,
        [club.id]: { ...club, budget: club.budget - cost },
      },
      managerCareer: {
        ...world.managerCareer,
        youthScouts: updatedScouts,
        youthScoutReports: [
          ...newProspects,
          ...(world.managerCareer.youthScoutReports ?? []),
        ].slice(0, 24),
      },
    },
  };
}

export function processMonthlyYouthReports(world: WorldState): WorldState {
  if (!world.managerCareer) return world;
  const scouts = world.managerCareer.youthScouts ?? [];
  const assigned = scouts.filter((s) => Boolean(s.assignedCountry));
  if (assigned.length === 0) return world;

  const monthKey = `${world.season}-${getSeasonMonth(world.currentWeek)}`;
  const allFound: Player[] = [];
  const newNotifications: ManagerNotification[] = [];
  const updatedScouts = scouts.map((s) => {
    if (!s.assignedCountry || s.lastReportMonth === monthKey) return s;
    const batch = generateProspectsForScout(s, world.managerCareer!.clubId, s.assignedCountry);
    allFound.push(...batch);
    const nextRemaining = Math.max(0, (s.monthsRemaining ?? 1) - 1);
    if (nextRemaining === 0) {
      newNotifications.push({
        id: uid('notif'),
        week: world.currentWeek,
        season: world.season,
        category: 'SCOUT_FINISHED',
        title: `Scout Term Completed: ${s.name}`,
        body: `${s.name} has completed his ${s.missionDurationMonths ?? 1}-month scouting assignment in ${s.assignedCountry} and is ready for a new assignment.`,
      });
    }
    return {
      ...s,
      lastReportMonth: monthKey,
      monthsRemaining: nextRemaining,
      assignedCountry: nextRemaining > 0 ? s.assignedCountry : undefined,
    };
  });

  if (allFound.length === 0) return world;

  newNotifications.unshift({
    id: uid('notif'),
    week: world.currentWeek,
    season: world.season,
    category: 'SCOUT_REPORT',
    title: `${allFound.length} New Youth Scout Report(s)`,
    body: `Your scouting network delivered ${allFound.length} prospect(s) for ${getSeasonMonth(world.currentWeek)}. Review them in Youth Academy.`,
  });

  return {
    ...world,
    managerCareer: {
      ...world.managerCareer,
      youthScouts: updatedScouts,
      youthScoutReports: [
        ...allFound,
        ...(world.managerCareer.youthScoutReports ?? []),
      ].slice(0, 24),
      notifications: [
        ...newNotifications,
        ...(world.managerCareer.notifications ?? []),
      ].slice(0, 25),
    },
    news: [
      {
        id: uid('news'),
        week: world.currentWeek,
        season: world.season,
        category: 'CAREER',
        headline: `YOUTH REPORT: ${allFound.length} new academy prospect(s) scouted`,
        body: `Your scouting network delivered its ${getSeasonMonth(world.currentWeek)} youth report.`,
      },
      ...world.news.slice(0, 25),
    ],
  };
}

export const YOUTH_ACADEMY_SIGNING_FEE = 50000;

export function signProspectToYouthAcademy(
  world: WorldState,
  prospectId: string
): { world: WorldState; accepted: boolean; message: string } {
  if (!world.managerCareer) {
    return { world, accepted: false, message: 'Manager career not active.' };
  }
  const club = world.clubs[world.managerCareer.clubId];
  if (!club) {
    return { world, accepted: false, message: 'Club not found.' };
  }
  const reports = world.managerCareer.youthScoutReports ?? [];
  const prospect = reports.find((p) => p.id === prospectId);
  if (!prospect) {
    return { world, accepted: false, message: 'Scout report not found.' };
  }
  const academyCap = getYouthAcademyCapacity(club, world.leagues);
  if (world.managerCareer.youthProspects.length >= academyCap) {
    return {
      world,
      accepted: false,
      message: `Youth Academy is full (${academyCap}/${academyCap}). Promote or release a prospect first.`,
    };
  }
  if (club.budget < YOUTH_ACADEMY_SIGNING_FEE) {
    return {
      world,
      accepted: false,
      message: `Insufficient budget for Youth Academy signing fee ($${YOUTH_ACADEMY_SIGNING_FEE.toLocaleString()}).`,
    };
  }

  return {
    accepted: true,
    message: `Signed ${prospect.name} (${prospect.position}) to your Youth Academy for $${YOUTH_ACADEMY_SIGNING_FEE.toLocaleString()}!`,
    world: {
      ...world,
      clubs: {
        ...world.clubs,
        [club.id]: {
          ...club,
          budget: club.budget - YOUTH_ACADEMY_SIGNING_FEE,
        },
      },
      managerCareer: {
        ...world.managerCareer,
        youthScoutReports: reports.filter((p) => p.id !== prospectId),
        youthProspects: [prospect, ...world.managerCareer.youthProspects],
      },
    },
  };
}

export function dismissScoutReport(world: WorldState, prospectId: string): WorldState {
  if (!world.managerCareer) return world;
  return {
    ...world,
    managerCareer: {
      ...world.managerCareer,
      youthScoutReports: (world.managerCareer.youthScoutReports ?? []).filter(
        (p) => p.id !== prospectId
      ),
    },
  };
}

export function releaseYouthProspect(world: WorldState, prospectId: string): WorldState {
  if (!world.managerCareer) return world;
  return {
    ...world,
    managerCareer: {
      ...world.managerCareer,
      youthProspects: world.managerCareer.youthProspects.filter((p) => p.id !== prospectId),
    },
  };
}

export function promoteYouthProspect(
  world: WorldState,
  prospectId: string,
  negotiatedTerms?: {
    wage: number;
    contractYears: number;
    squadRole?: SquadRole;
    releaseClause?: number;
    signingBonus?: number;
    performanceBonus?: number;
  }
): WorldState {
  if (!world.managerCareer) return world;
  const prospect = world.managerCareer.youthProspects.find((p) => p.id === prospectId);
  const club = world.clubs[world.managerCareer.clubId];
  if (!prospect || !club) return world;

  const signingBonus = negotiatedTerms?.signingBonus ?? 0;
  const promotedPlayer: Player = {
    ...prospect,
    clubId: club.id,
    wage: negotiatedTerms ? Math.max(800, negotiatedTerms.wage) : prospect.wage,
    contractYears: negotiatedTerms ? clamp(negotiatedTerms.contractYears, 1, 5) : prospect.contractYears,
    squadRole: negotiatedTerms?.squadRole ?? 'Prospect',
    releaseClause: negotiatedTerms?.releaseClause,
    signingBonus: signingBonus > 0 ? signingBonus : undefined,
    performanceBonus:
      negotiatedTerms?.performanceBonus && negotiatedTerms.performanceBonus > 0
        ? negotiatedTerms.performanceBonus
        : undefined,
  };

  const nextPlayers = {
    ...world.players,
    [promotedPlayer.id]: promotedPlayer,
  };
  const updatedClub = recalculateClubRatings(
    {
      ...club,
      budget: Math.max(0, club.budget - signingBonus),
      playerIds: [...club.playerIds, promotedPlayer.id],
    },
    nextPlayers
  );

  return {
    ...world,
    clubs: {
      ...world.clubs,
      [club.id]: updatedClub,
    },
    players: nextPlayers,
    managerCareer: {
      ...world.managerCareer,
      youthProspects: world.managerCareer.youthProspects.filter((p) => p.id !== prospectId),
    },
    news: [
      {
        id: uid('news'),
        week: world.currentWeek,
        season: world.season,
        category: 'CAREER',
        headline: `ACADEMY GRADUATE: ${prospect.name} promoted at ${club.name}`,
        body: `${club.name} promoted ${prospect.age}-year-old ${prospect.position} ${prospect.name} (${prospect.ovr} OVR, ${prospect.pot} POT) to the first team.`,
      },
      ...world.news.slice(0, 25),
    ],
  };
}

export function generateManagerJobOffers(world: WorldState, count = 2): ManagerJobOffer[] {
  if (!world.managerCareer) return [];
  const mgr = world.managerCareer;
  const rep = mgr.managerReputation ?? 40;
  const currentClubId = mgr.clubId;

  const clubCandidates = Object.values(world.clubs).filter(
    (c) =>
      c.id !== currentClubId &&
      !c.id.startsWith('nat_') &&
      c.reputation >= rep - 15 &&
      c.reputation <= rep
  );

  const offers: ManagerJobOffer[] = [];
  const used = new Set<string>();

  // Optional international offer if reputation >= 55 and not already managing a national team
  if (rep >= 55 && !mgr.internationalTeamId) {
    const natCandidates = Object.values(world.clubs).filter(
      (c) =>
        c.id.startsWith('nat_') &&
        c.reputation >= rep - 20 &&
        c.reputation <= rep
    );
    if (natCandidates.length > 0 && Math.random() < 0.55) {
      const nat = pick(natCandidates);
      used.add(nat.id);
      offers.push({
        id: uid('mgr_offer'),
        type: 'INTERNATIONAL',
        targetId: nat.id,
        targetName: nat.name,
        country: nat.country,
        reputation: nat.reputation,
        offeredBudget: 0,
        message: `The ${nat.country} FA want ${mgr.managerName} (Rep ${rep}) to take charge of the national team alongside club duties.`,
        expiresWeek: world.currentWeek + 6,
      });
    }
  }

  for (let i = 0; i < count && clubCandidates.length > 0; i++) {
    const c = pick(clubCandidates);
    if (used.has(c.id)) continue;
    used.add(c.id);
    const league = world.leagues.find((l) => l.id === c.leagueId);
    offers.push({
      id: uid('mgr_offer'),
      type: 'CLUB',
      targetId: c.id,
      targetName: c.name,
      country: c.country,
      leagueName: league?.name,
      reputation: c.reputation,
      offeredBudget: c.budget,
      message: `${c.name} (${league?.name ?? c.country}) believe your ${rep} reputation makes you an ideal fit for their project.`,
      expiresWeek: world.currentWeek + 6,
    });
  }

  return offers;
}

export function acceptManagerJobOffer(world: WorldState, offerId: string): WorldState {
  if (!world.managerCareer) return world;
  const offer = (world.managerCareer.jobOffers ?? []).find((o) => o.id === offerId);
  if (!offer) return world;

  if (offer.type === 'INTERNATIONAL') {
    return {
      ...world,
      managerCareer: {
        ...world.managerCareer,
        internationalTeamId: offer.targetId,
        jobOffers: (world.managerCareer.jobOffers ?? []).filter((o) => o.id !== offerId),
      },
      news: [
        {
          id: uid('news'),
          week: world.currentWeek,
          season: world.season,
          category: 'CAREER',
          headline: `NATIONAL APPOINTMENT: ${world.managerCareer.managerName} takes over ${offer.targetName}!`,
          body: `${offer.targetName} have appointed ${world.managerCareer.managerName} as their national team head coach.`,
        },
        ...world.news.slice(0, 25),
      ],
    };
  }

  const newClub = world.clubs[offer.targetId];
  if (!newClub) return world;
  const startingXiIds = [...newClub.playerIds]
    .sort((a, b) => (world.players[b]?.ovr ?? 0) - (world.players[a]?.ovr ?? 0))
    .slice(0, 11);

  return {
    ...world,
    managerCareer: {
      ...world.managerCareer,
      clubId: newClub.id,
      boardConfidence: 68,
      isSacked: false,
      incomingOffers: [],
      youthProspects: [],
      scoutedThisSeason: false,
      startingXiIds,
      jobOffers: (world.managerCareer.jobOffers ?? []).filter((o) => o.type === 'INTERNATIONAL'),
    },
    news: [
      {
        id: uid('news'),
        week: world.currentWeek,
        season: world.season,
        category: 'CAREER',
        headline: `NEW JOB: ${world.managerCareer.managerName} appointed at ${newClub.name}!`,
        body: `${world.managerCareer.managerName} has left their previous post to manage ${newClub.name} (${offer.leagueName ?? offer.country}).`,
      },
      ...world.news.slice(0, 25),
    ],
  };
}

export function declineManagerJobOffer(world: WorldState, offerId: string): WorldState {
  if (!world.managerCareer) return world;
  return {
    ...world,
    managerCareer: {
      ...world.managerCareer,
      jobOffers: (world.managerCareer.jobOffers ?? []).filter((o) => o.id !== offerId),
    },
  };
}

export function applyForClubJob(
  world: WorldState,
  targetClubId: string
): { world: WorldState; accepted: boolean; message: string } {
  if (!world.managerCareer) {
    return { world, accepted: false, message: 'Manager career not active.' };
  }
  const newClub = world.clubs[targetClubId];
  if (!newClub || newClub.id === world.managerCareer.clubId) {
    return { world, accepted: false, message: 'Invalid club selection.' };
  }

  const mgrRep = world.managerCareer.managerReputation ?? 40;
  if (mgrRep < newClub.reputation) {
    return {
      world,
      accepted: false,
      message: `${newClub.name} declined your application — requires ${newClub.reputation}/100 Manager Reputation (you have ${mgrRep}/100).`,
    };
  }

  const startingXiIds = computeBestXiIds(newClub, world.players);
  const targetLeague = world.leagues.find((l) => l.clubIds.includes(newClub.id));

  return {
    accepted: true,
    message: `Appointed as manager of ${newClub.name}!`,
    world: {
      ...world,
      managerCareer: {
        ...world.managerCareer,
        clubId: newClub.id,
        boardConfidence: 68,
        youthProspects: [],
        scoutedThisSeason: false,
        startingXiIds,
        jobOffers: (world.managerCareer.jobOffers ?? []).filter((o) => o.type === 'INTERNATIONAL'),
      },
      news: [
        {
          id: uid('news'),
          week: world.currentWeek,
          season: world.season,
          category: 'CAREER',
          headline: `NEW JOB: ${world.managerCareer.managerName} appointed at ${newClub.name}!`,
          body: `${world.managerCareer.managerName} has taken over as manager of ${newClub.name} (${targetLeague?.name ?? newClub.country}).`,
        },
        ...world.news.slice(0, 25),
      ],
    },
  };
}

export const ALL_POSITIONS: Position[] = [
  'GK',
  'RB',
  'CB',
  'LB',
  'CDM',
  'RM',
  'CM',
  'LM',
  'CAM',
  'RW',
  'ST',
  'LW',
];

export const GK_TRAINING_FOCUSES: TrainingFocus[] = [
  'Shot-Stopping',
  'Hybrid',
  'Ball-Playing',
];

export const OUTFIELD_TRAINING_FOCUSES: TrainingFocus[] = [
  'Balanced',
  'Attacking',
  'Playmaking',
  'Defensive',
  'Physical',
];

export function getTrainingFocusOptions(position: Position): TrainingFocus[] {
  return position === 'GK' ? GK_TRAINING_FOCUSES : OUTFIELD_TRAINING_FOCUSES;
}

export function getDefaultTrainingFocus(position: Position): TrainingFocus {
  return position === 'GK' ? 'Shot-Stopping' : 'Balanced';
}

export function getTrainingFocusDescription(focus: TrainingFocus): string {
  switch (focus) {
    case 'Shot-Stopping':
      return 'Focuses on Reflexes, Positioning, Handling, Reactions & Jumping';
    case 'Hybrid':
      return 'Balanced GK training across Reflexes, Positioning, Handling & Kicking';
    case 'Ball-Playing':
      return 'Focuses on Kicking, Short/Long Passing, Vision, Ball Control & Pace';
    case 'Attacking':
      return 'Focuses on Finishing, Shot Power, Long Shots, Volleys & Dribbling';
    case 'Playmaking':
      return 'Focuses on Vision, Short/Long Passing, Crossing, Ball Control & Agility';
    case 'Defensive':
      return 'Focuses on Interceptions, Defensive Awareness, Tackling & Heading';
    case 'Physical':
      return 'Focuses on Acceleration, Sprint Speed, Stamina, Strength & Jumping';
    default:
      return 'Even progression across all core attributes';
  }
}

export function setPlayerTrainingPlan(
  world: WorldState,
  playerId: string,
  trainingFocus: TrainingFocus,
  targetPosition?: Position
): { world: WorldState; accepted: boolean; message: string } {
  if (!world.managerCareer) {
    return { world, accepted: false, message: 'Manager career not active.' };
  }
  const club = world.clubs[world.managerCareer.clubId];
  const player = world.players[playerId];
  if (!club || !player || player.clubId !== club.id) {
    return { world, accepted: false, message: 'Player not found in your squad.' };
  }

  const nextPos = targetPosition ?? player.position;
  const validOptions = getTrainingFocusOptions(nextPos);
  const nextFocus = validOptions.includes(trainingFocus)
    ? trainingFocus
    : getDefaultTrainingFocus(nextPos);

  const posChanged = nextPos !== player.position;
  const nextOvr = posChanged ? calculateOvr(nextPos, player.attributes) : player.ovr;
  const nextValue = posChanged
    ? calculateMarketValue(nextOvr, player.age, nextPos, player.pot)
    : player.value;

  const updatedPlayer: Player = {
    ...player,
    position: nextPos,
    trainingFocus: nextFocus,
    ovr: nextOvr,
    value: nextValue,
  };

  const nextPlayers = { ...world.players, [player.id]: updatedPlayer };
  const updatedClub = posChanged ? recalculateClubRatings(club, nextPlayers) : club;

  const message = posChanged
    ? `${player.name} converted to ${nextPos} (${nextOvr} OVR) with ${nextFocus} training focus.`
    : `${player.name} training focus set to ${nextFocus}.`;

  return {
    accepted: true,
    message,
    world: {
      ...world,
      clubs: { ...world.clubs, [club.id]: updatedClub },
      players: nextPlayers,
    },
  };
}

export function getTrainingFocusAttributeWeights(
  focus?: TrainingFocus
): {
  summaryKeys: (keyof Player['attributes'])[];
  detailedKeys: string[];
} {
  switch (focus) {
    case 'Shot-Stopping':
      return {
        summaryKeys: ['sho', 'def', 'dri'],
        detailedKeys: ['reactions', 'agility', 'jumping', 'defensiveAwareness'],
      };
    case 'Hybrid':
      return {
        summaryKeys: ['sho', 'def', 'dri', 'pas'],
        detailedKeys: ['reactions', 'shortPassing', 'longPassing', 'agility', 'jumping'],
      };
    case 'Ball-Playing':
      return {
        summaryKeys: ['pas', 'dri', 'pac'],
        detailedKeys: ['shortPassing', 'longPassing', 'vision', 'ballControl', 'crossing'],
      };
    case 'Attacking':
      return {
        summaryKeys: ['sho', 'dri', 'pac'],
        detailedKeys: ['finishing', 'shotPower', 'longShots', 'volleys', 'dribbling', 'ballControl'],
      };
    case 'Playmaking':
      return {
        summaryKeys: ['pas', 'dri'],
        detailedKeys: ['vision', 'shortPassing', 'longPassing', 'crossing', 'ballControl', 'agility'],
      };
    case 'Defensive':
      return {
        summaryKeys: ['def', 'phy'],
        detailedKeys: ['interceptions', 'defensiveAwareness', 'standingTackle', 'slidingTackle', 'headingAccuracy'],
      };
    case 'Physical':
      return {
        summaryKeys: ['pac', 'phy'],
        detailedKeys: ['acceleration', 'sprintSpeed', 'stamina', 'strength', 'jumping', 'aggression'],
      };
    default:
      return {
        summaryKeys: ['pac', 'sho', 'pas', 'dri', 'def', 'phy'],
        detailedKeys: [],
      };
  }
}

export function getCoachDepartmentMultiplier(
  coaches: Coach[],
  club: Club,
  player: Player
): number {
  if (!coaches || coaches.length === 0) return 1.0;
  const grp = getPositionGroup(player.position);
  let bestStars = 0;
  let styleMatchBonus = 0;

  for (const c of coaches) {
    const stars =
      grp === 'GK'
        ? c.gkStars
        : grp === 'DEF'
        ? c.defStars
        : grp === 'MID'
        ? c.midStars
        : c.attStars;
    if (stars > bestStars) bestStars = stars;
    if (c.playstyle === club.playstyle || c.playstyle === player.playstyle) {
      styleMatchBonus = Math.max(styleMatchBonus, 0.15);
    }
  }

  // 1★ = +8%, 5★ = +40%, plus +15% if playstyle matches
  return 1.0 + bestStars * 0.08 + styleMatchBonus;
}

export function generateCoachMarket(clubCountry = 'England'): Coach[] {
  const starPresets: [
    1 | 2 | 3 | 4 | 5,
    1 | 2 | 3 | 4 | 5,
    1 | 2 | 3 | 4 | 5,
    1 | 2 | 3 | 4 | 5
  ][] = [
    [4, 2, 2, 1], // GK specialist
    [1, 4, 3, 2], // Defensive coach
    [1, 3, 4, 3], // Midfield/tactical coach
    [1, 2, 3, 4], // Attacking coach
    [3, 3, 3, 3], // Balanced all-rounder
    [4, 4, 5, 5], // Elite head coach
  ];

  return starPresets.map(([gkStars, defStars, midStars, attStars]) => {
    const nat = Math.random() < 0.4 ? clubCountry : pick(RECOGNIZED_NATIONALITIES);
    const totalStars = gkStars + defStars + midStars + attStars;
    const hireCost = Math.round((totalStars * totalStars * 9000) / 25000) * 25000 + 150000;
    const weeklyWage = Math.round((totalStars * 1400) / 500) * 500;
    return {
      id: uid('coach'),
      name: generatePlayerName(nat),
      nationality: nat,
      playstyle: pick(PLAYSTYLES),
      gkStars,
      defStars,
      midStars,
      attStars,
      hireCost,
      weeklyWage,
    };
  });
}

export function hireCoach(
  world: WorldState,
  coachId: string
): { world: WorldState; accepted: boolean; message: string } {
  if (!world.managerCareer) {
    return { world, accepted: false, message: 'Manager career not active.' };
  }
  const club = world.clubs[world.managerCareer.clubId];
  if (!club) {
    return { world, accepted: false, message: 'Club not found.' };
  }
  const hired = world.managerCareer.coaches ?? [];
  const staffLimit = getClubStaffLimit(club, world.leagues);
  if (hired.length >= staffLimit) {
    return {
      world,
      accepted: false,
      message: `Maximum of ${staffLimit} coaches allowed for your club's stature/league.`,
    };
  }
  const market = world.managerCareer.availableCoaches ?? generateCoachMarket(club.country);
  const coach = market.find((c) => c.id === coachId);
  if (!coach) {
    return { world, accepted: false, message: 'Coach not found in market.' };
  }
  if (club.budget < coach.hireCost) {
    return {
      world,
      accepted: false,
      message: `Insufficient funds to hire ${coach.name} (Need $${coach.hireCost.toLocaleString()}).`,
    };
  }

  return {
    accepted: true,
    message: `Hired coach ${coach.name} (${coach.playstyle}) for $${coach.hireCost.toLocaleString()} ($${coach.weeklyWage.toLocaleString()}/wk).`,
    world: {
      ...world,
      clubs: {
        ...world.clubs,
        [club.id]: {
          ...club,
          budget: club.budget - coach.hireCost,
        },
      },
      managerCareer: {
        ...world.managerCareer,
        coaches: [...hired, coach],
        availableCoaches: market.filter((c) => c.id !== coachId),
      },
    },
  };
}

export function fireCoach(world: WorldState, coachId: string): WorldState {
  if (!world.managerCareer) return world;
  return {
    ...world,
    managerCareer: {
      ...world.managerCareer,
      coaches: (world.managerCareer.coaches ?? []).filter((c) => c.id !== coachId),
    },
  };
}

export function refreshCoachMarket(world: WorldState): WorldState {
  if (!world.managerCareer) return world;
  const club = world.clubs[world.managerCareer.clubId];
  return {
    ...world,
    managerCareer: {
      ...world.managerCareer,
      availableCoaches: generateCoachMarket(club?.country ?? 'England'),
    },
  };
}

export function processMonthlySquadTraining(world: WorldState): WorldState {
  if (world.mode !== 'MANAGER' || !world.managerCareer) return world;
  if (world.currentWeek % 4 !== 0) return world;
  const club = world.clubs[world.managerCareer.clubId];
  if (!club) return world;

  const coaches = world.managerCareer.coaches ?? [];
  const nextPlayers = { ...world.players };
  let anyChanged = false;

  for (const pid of club.playerIds) {
    const p = nextPlayers[pid];
    // Coaches allow senior players up to age 32 to continue progressing if below potential
    const maxDevAge = coaches.length > 0 ? 32 : 28;
    if (!p || p.age > maxDevAge || p.ovr >= p.pot) continue;
    const focus = p.trainingFocus ?? getDefaultTrainingFocus(p.position);
    const { summaryKeys, detailedKeys } = getTrainingFocusAttributeWeights(focus);
    const coachMult = getCoachDepartmentMultiplier(coaches, club, p);

    // Monthly training tick: developing & senior players gain +1 (or +2 with strong coaching) in focused attributes
    const ageFactor = p.age >= 29 ? 0.6 : 1.0;
    const devChance = clamp(0.45 * (p.developmentRate ?? 1.0) * coachMult * ageFactor, 0.2, 0.96);
    if (Math.random() > devChance) continue;

    const ticks = coachMult >= 1.38 && Math.random() < 0.45 ? 2 : 1;
    const newAttr = { ...p.attributes };
    for (let t = 0; t < ticks; t++) {
      const pickedSummary = pick(summaryKeys);
      newAttr[pickedSummary] = clamp(newAttr[pickedSummary] + 1, 25, 100);
    }

    let newDetailed = p.detailed ? { ...p.detailed } : undefined;
    if (newDetailed && detailedKeys.length > 0) {
      for (let t = 0; t < ticks; t++) {
        const dKey = pick(detailedKeys) as keyof typeof newDetailed;
        if (typeof newDetailed[dKey] === 'number') {
          newDetailed[dKey] = clamp(newDetailed[dKey] + 1, 25, 100);
        }
      }
    }

    const nextOvr = clamp(calculateOvr(p.position, newAttr), p.ovr, p.pot);
    nextPlayers[pid] = {
      ...p,
      attributes: newAttr,
      detailed: newDetailed,
      ovr: nextOvr,
      value: calculateMarketValue(nextOvr, p.age, p.position, p.pot),
    };
    anyChanged = true;
  }

  if (!anyChanged) return world;

  return {
    ...world,
    clubs: {
      ...world.clubs,
      [club.id]: recalculateClubRatings(club, nextPlayers),
    },
    players: nextPlayers,
  };
}

export interface StadiumTierInfo {
  tier: number;
  name: string;
  capacity: number;
  cost: number;
  popularityBoost: number;
  description: string;
}

export const STADIUM_TIERS: StadiumTierInfo[] = [
  {
    tier: 1,
    name: 'Community Ground',
    capacity: 10000,
    cost: 0,
    popularityBoost: 0,
    description: 'Compact local ground with basic standing terraces.',
  },
  {
    tier: 2,
    name: 'Municipal Arena',
    capacity: 18000,
    cost: 4500000,
    popularityBoost: 3,
    description: 'Covered two-tier stands and upgraded matchday concourses.',
  },
  {
    tier: 3,
    name: 'City Park Stadium',
    capacity: 28000,
    cost: 12000000,
    popularityBoost: 5,
    description: 'Modern bowl with corporate boxes and improved hospitality.',
  },
  {
    tier: 4,
    name: 'Metropolitan Bowl',
    capacity: 40000,
    cost: 25000000,
    popularityBoost: 7,
    description: 'Top-flight fortress built for major domestic & European nights.',
  },
  {
    tier: 5,
    name: 'Grand Cathedral',
    capacity: 55000,
    cost: 45000000,
    popularityBoost: 9,
    description: 'Iconic 55,000-seat flagship stadium with elite commercial suites.',
  },
  {
    tier: 6,
    name: 'Continental Colosseum',
    capacity: 80000,
    cost: 80000000,
    popularityBoost: 12,
    description: 'World-class 80,000-seat mega-arena attracting global attention.',
  },
];

export function getClubStadiumTier(club: Club): number {
  if (club.stadiumTier) return club.stadiumTier;
  if (club.reputation >= 88) return 5;
  if (club.reputation >= 78) return 4;
  if (club.reputation >= 68) return 3;
  if (club.reputation >= 56) return 2;
  return 1;
}

export function getClubStadiumCapacity(club: Club): number {
  if (club.stadiumCapacity) return club.stadiumCapacity;
  const tier = getClubStadiumTier(club);
  return STADIUM_TIERS.find((s) => s.tier === tier)?.capacity ?? 10000;
}

export function getClubPopularity(club: Club): number {
  return clamp(club.popularity ?? club.reputation, 10, 100);
}

export interface ClubFinancesBreakdown {
  stadiumCapacity: number;
  stadiumTier: number;
  popularity: number;
  fillRatePct: number;
  expectedAttendance: number;
  avgTicketPrice: number;
  perHomeMatchTicketRevenue: number;
  weeklyAvgTicketRevenue: number;
  weeklyMerchRevenue: number;
  merchSeasonalFactor: number;
  merchSpikeActive: boolean;
  weeklyWageBill: number;
  weeklyScoutWageBill: number;
  weeklyCoachWageBill: number;
  weeklyStadiumMaintenance: number;
  projectedWeeklyNet: number;
}

const STADIUM_MAINTENANCE_BY_TIER: Record<number, number> = {
  1: 25000,
  2: 50000,
  3: 90000,
  4: 150000,
  5: 230000,
  6: 350000,
};

export function getClubFinancesBreakdown(
  club: Club,
  players: Record<string, Player>,
  youthScouts: YouthScout[] = [],
  coaches: Coach[] = [],
  currentWeek = 1,
  totalWeeks = 44,
  merchSpikeWeeks = 0
): ClubFinancesBreakdown {
  const stadiumTier = getClubStadiumTier(club);
  const stadiumCapacity = getClubStadiumCapacity(club);
  const popularity = getClubPopularity(club);

  const fillRate = clamp(popularity / 100, 0.05, 1.0);
  const fillRatePct = Math.round(fillRate * 100);
  const expectedAttendance = Math.round(stadiumCapacity * fillRate);
  const avgTicketPrice = Math.round(18 + popularity * 0.68);
  const perHomeMatchTicketRevenue = expectedAttendance * avgTicketPrice;
  const weeklyAvgTicketRevenue = Math.round(perHomeMatchTicketRevenue * 0.5);

  const squad = club.playerIds.map((id) => players[id]).filter(Boolean);
  const weeklyWageBill = squad.reduce((sum, p) => sum + (p.wage ?? 0), 0);
  const top3OvrSum = [...squad]
    .sort((a, b) => b.ovr - a.ovr)
    .slice(0, 3)
    .reduce((sum, p) => sum + p.ovr, 0);

  const baseMerch = Math.pow(popularity, 1.85) * 85 + top3OvrSum * 350;
  const seasonProgress = clamp((currentWeek - 1) / Math.max(1, totalWeeks - 1), 0, 1);
  const merchSeasonalFactor = Number((1.45 - seasonProgress * 0.8).toFixed(2));
  const merchSpikeActive = merchSpikeWeeks > 0;
  const merchSpikeMult = merchSpikeActive ? 1.45 : 1.0;
  const weeklyMerchRevenue = Math.round(baseMerch * merchSeasonalFactor * merchSpikeMult);
  const weeklyScoutWageBill = youthScouts.reduce(
    (sum, s) =>
      sum + (s.weeklyWage ?? Math.round((s.experienceStars * 1500 + s.judgementStars * 1800) / 500) * 500),
    0
  );
  const weeklyCoachWageBill = coaches.reduce((sum, c) => sum + (c.weeklyWage ?? 0), 0);
  const weeklyStadiumMaintenance = STADIUM_MAINTENANCE_BY_TIER[stadiumTier] ?? 25000;
  const projectedWeeklyNet =
    weeklyAvgTicketRevenue +
    weeklyMerchRevenue -
    weeklyWageBill -
    weeklyScoutWageBill -
    weeklyCoachWageBill -
    weeklyStadiumMaintenance;

  return {
    stadiumCapacity,
    stadiumTier,
    popularity,
    fillRatePct,
    expectedAttendance,
    avgTicketPrice,
    perHomeMatchTicketRevenue,
    weeklyAvgTicketRevenue,
    weeklyMerchRevenue,
    merchSeasonalFactor,
    merchSpikeActive,
    weeklyWageBill,
    weeklyScoutWageBill,
    weeklyCoachWageBill,
    weeklyStadiumMaintenance,
    projectedWeeklyNet,
  };
}

export function buildOrUpgradeStadium(
  world: WorldState,
  targetTier: number
): { world: WorldState; accepted: boolean; message: string } {
  if (!world.managerCareer) {
    return { world, accepted: false, message: 'Manager career not active.' };
  }
  const club = world.clubs[world.managerCareer.clubId];
  if (!club) {
    return { world, accepted: false, message: 'Club not found.' };
  }

  const currentTier = getClubStadiumTier(club);
  const tierInfo = STADIUM_TIERS.find((t) => t.tier === targetTier);
  if (!tierInfo) {
    return { world, accepted: false, message: 'Invalid stadium tier.' };
  }
  if (targetTier <= currentTier) {
    return { world, accepted: false, message: 'Your stadium is already at or above this tier.' };
  }
  if (club.budget < tierInfo.cost) {
    return {
      world,
      accepted: false,
      message: `Insufficient funds (Need $${tierInfo.cost.toLocaleString()}).`,
    };
  }

  const nextPopularity = clamp(getClubPopularity(club) + tierInfo.popularityBoost, 10, 100);
  const nextStadiumName = `${club.shortName} ${tierInfo.name}`;

  return {
    accepted: true,
    message: `Built ${nextStadiumName} (${tierInfo.capacity.toLocaleString()} seats)! Popularity rose to ${nextPopularity}.`,
    world: {
      ...world,
      clubs: {
        ...world.clubs,
        [club.id]: {
          ...club,
          budget: club.budget - tierInfo.cost,
          stadium: nextStadiumName,
          stadiumCapacity: tierInfo.capacity,
          stadiumTier: tierInfo.tier,
          popularity: nextPopularity,
        },
      },
      managerCareer: {
        ...world.managerCareer,
        seasonStadiumSpend: (world.managerCareer.seasonStadiumSpend ?? 0) + tierInfo.cost,
      },
      news: [
        {
          id: uid('news'),
          week: world.currentWeek,
          season: world.season,
          category: 'CAREER',
          headline: `STADIUM EXPANSION: ${club.name} unveil ${nextStadiumName}!`,
          body: `${club.name} completed a $${tierInfo.cost.toLocaleString()} stadium development, expanding capacity to ${tierInfo.capacity.toLocaleString()} seats.`,
        },
        ...world.news.slice(0, 25),
      ],
    },
  };
}

export function dismissManagerNotification(world: WorldState, notifId: string): WorldState {
  if (!world.managerCareer) return world;
  return {
    ...world,
    managerCareer: {
      ...world.managerCareer,
      notifications: (world.managerCareer.notifications ?? []).filter((n) => n.id !== notifId),
    },
  };
}

export function clearManagerNotifications(world: WorldState): WorldState {
  if (!world.managerCareer) return world;
  return {
    ...world,
    managerCareer: {
      ...world.managerCareer,
      notifications: [],
    },
  };
}

export function getManagerAlertCount(world: WorldState): number {
  if (world.mode !== 'MANAGER' || !world.managerCareer) return 0;
  const mgr = world.managerCareer;
  const club = world.clubs[mgr.clubId];
  if (!club) return 0;

  let count = (mgr.notifications ?? []).length;
  const expiringCount = club.playerIds.filter((id) => {
    const p = world.players[id];
    return p && p.contractYears <= 1;
  }).length;
  if (expiringCount > 0) count += 1;
  if ((mgr.youthScoutReports ?? []).length > 0) count += 1;
  if ((mgr.youthScouts ?? []).some((s) => !s.assignedCountry)) count += 1;
  if ((mgr.jobOffers ?? []).length > 0) count += 1;
  if ((mgr.incomingOffers ?? []).length > 0) count += 1;
  if (mgr.boardConfidence < 45) count += 1;

  const finances = getClubFinancesBreakdown(
    club,
    world.players,
    mgr.youthScouts ?? [],
    mgr.coaches ?? [],
    world.currentWeek,
    world.totalWeeks,
    mgr.merchSpikeWeeks ?? 0
  );
  if (finances.projectedWeeklyNet < 0) count += 1;

  return count;
}

export function processWeeklyClubFinances(
  world: WorldState,
  playedHomeMatch: boolean
): WorldState {
  if (world.mode !== 'MANAGER' || !world.managerCareer) return world;
  const club = world.clubs[world.managerCareer.clubId];
  if (!club) return world;

  const breakdown = getClubFinancesBreakdown(
    club,
    world.players,
    world.managerCareer.youthScouts ?? [],
    world.managerCareer.coaches ?? [],
    world.currentWeek,
    world.totalWeeks,
    world.managerCareer.merchSpikeWeeks ?? 0
  );
  // Matchday fill % is normally distributed around popularity with std dev = 5
  let ticketIncome = 0;
  if (playedHomeMatch) {
    const u1 = Math.max(1e-6, Math.random());
    const u2 = Math.random();
    const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    const actualFillPct = clamp(breakdown.popularity + z * 5, 5, 100);
    const actualAttendance = Math.round(breakdown.stadiumCapacity * (actualFillPct / 100));
    ticketIncome = actualAttendance * breakdown.avgTicketPrice;
  }
  const merchIncome = breakdown.weeklyMerchRevenue;
  const wageCost = breakdown.weeklyWageBill;
  const scoutWageCost = breakdown.weeklyScoutWageBill;
  const coachWageCost = breakdown.weeklyCoachWageBill;
  const stadiumMaintCost = breakdown.weeklyStadiumMaintenance;
  const nextBudget = Math.max(
    0,
    club.budget +
      ticketIncome +
      merchIncome -
      wageCost -
      scoutWageCost -
      coachWageCost -
      stadiumMaintCost
  );

  return {
    ...world,
    clubs: {
      ...world.clubs,
      [club.id]: {
        ...club,
        budget: nextBudget,
      },
    },
    managerCareer: {
      ...world.managerCareer,
      seasonTicketRevenue: (world.managerCareer.seasonTicketRevenue ?? 0) + ticketIncome,
      seasonMerchRevenue: (world.managerCareer.seasonMerchRevenue ?? 0) + merchIncome,
      seasonWageExpense: (world.managerCareer.seasonWageExpense ?? 0) + wageCost,
      seasonScoutWageExpense: (world.managerCareer.seasonScoutWageExpense ?? 0) + scoutWageCost,
      seasonCoachWageExpense: (world.managerCareer.seasonCoachWageExpense ?? 0) + coachWageCost,
      seasonStadiumMaintenance:
        (world.managerCareer.seasonStadiumMaintenance ?? 0) + stadiumMaintCost,
      merchSpikeWeeks: Math.max(0, (world.managerCareer.merchSpikeWeeks ?? 0) - 1),
    },
  };
}

export function generateIncomingTransferOffers(world: WorldState): WorldState {
  if (world.mode !== 'MANAGER' || !world.managerCareer) return world;
  if (!isTransferWindowOpen(world.currentWeek, world.phase)) return world;

  const club = world.clubs[world.managerCareer.clubId];
  if (!club || club.playerIds.length <= 15) return world;

  const existing = (world.managerCareer.incomingOffers ?? []).filter(
    (o) => o.expiresWeek >= world.currentWeek
  );
  const existingPlayerIds = new Set(existing.map((o) => o.playerId));
  const candidates = club.playerIds
    .map((id) => world.players[id])
    .filter((p): p is Player => Boolean(p) && !p.loanFromClubId && !existingPlayerIds.has(p.id));
  if (candidates.length === 0) return world;

  const listedCandidates = candidates.filter((p) => Boolean(p.transferListed));
  const maxOffers = listedCandidates.length > 0 ? 5 : 3;
  const offerChance = listedCandidates.length > 0 ? 0.85 : 0.45;

  if (existing.length >= maxOffers || Math.random() > offerChance) {
    return {
      ...world,
      managerCareer: { ...world.managerCareer, incomingOffers: existing },
    };
  }

  // Strongly prioritize transfer-listed players, then higher-OVR or unhappy players
  const pool =
    listedCandidates.length > 0 && Math.random() < 0.82
      ? listedCandidates
      : [...candidates]
          .sort(
            (a, b) =>
              b.ovr -
              a.ovr +
              ((a.morale ?? 75) < 45 ? 10 : 0) -
              ((b.morale ?? 75) < 45 ? 10 : 0)
          )
          .slice(0, Math.min(8, candidates.length));
  const target = pick(pool);
  const buyers = Object.values(world.clubs).filter(
    (c) => c.id !== club.id && c.leagueId !== 'intl' && c.budget >= target.value * 0.7
  );
  if (buyers.length === 0) return world;

  const buyer = pick(buyers);
  const isLoanRequest = !target.transferListed && target.age <= 23 && Math.random() < 0.35;
  const isReleaseClause = Boolean(
    !isLoanRequest &&
      target.releaseClause &&
      target.releaseClause > 0 &&
      buyer.budget >= target.releaseClause &&
      Math.random() < 0.35
  );
  const offerFee = isLoanRequest
    ? Math.max(50000, Math.round((target.value * 0.1) / 25000) * 25000)
    : isReleaseClause
    ? target.releaseClause!
    : Math.max(250000, Math.round((target.value * (randInt(88, 118) / 100)) / 50000) * 50000);

  const newOffer: IncomingTransferOffer = {
    id: uid('bid'),
    playerId: target.id,
    buyingClubId: buyer.id,
    offerType: isLoanRequest ? 'LOAN' : 'TRANSFER',
    offerFee,
    isReleaseClause,
    expiresWeek: world.currentWeek + 3,
    sellOnPct: 0,
    patience: 2,
    maxFee: isLoanRequest
      ? offerFee
      : Math.round((offerFee * (randInt(112, 130) / 100)) / 50000) * 50000,
  };

  const notif: ManagerNotification = {
    id: uid('notif'),
    week: world.currentWeek,
    season: world.season,
    category: 'OFFER',
    title: isLoanRequest
      ? `Incoming Loan Request: ${buyer.name} want ${target.name} on loan`
      : isReleaseClause
      ? `RELEASE CLAUSE TRIGGERED: ${buyer.name} bid for ${target.name}!`
      : `Incoming Transfer Bid: ${buyer.name} want ${target.name}`,
    body: isLoanRequest
      ? `${buyer.name} requested ${target.name} (${target.position}, ${target.ovr} OVR) on a season loan for $${offerFee.toLocaleString()}.`
      : `${buyer.name} offered $${offerFee.toLocaleString()} for ${target.name} (${target.position}, ${target.ovr} OVR).`,
  };

  return {
    ...world,
    managerCareer: {
      ...world.managerCareer,
      incomingOffers: [newOffer, ...existing].slice(0, 3),
      notifications: [notif, ...(world.managerCareer.notifications ?? [])].slice(0, 25),
    },
  };
}

export function acceptIncomingOffer(
  world: WorldState,
  offerId: string
): { world: WorldState; accepted: boolean; message: string } {
  if (!world.managerCareer) {
    return { world, accepted: false, message: 'Manager career not active.' };
  }
  const club = world.clubs[world.managerCareer.clubId];
  const offer = (world.managerCareer.incomingOffers ?? []).find((o) => o.id === offerId);
  if (!club || !offer) {
    return { world, accepted: false, message: 'Offer no longer available.' };
  }
  const player = world.players[offer.playerId];
  const buyer = world.clubs[offer.buyingClubId];
  if (!player || !buyer || player.clubId !== club.id) {
    return { world, accepted: false, message: 'Player or buying club invalid.' };
  }
  if (club.playerIds.length <= 14) {
    return { world, accepted: false, message: 'Squad too small to sell (min 14 players).' };
  }

  const isLoan = offer.offerType === 'LOAN';
  const sellOnPct = !isLoan ? (player.sellOnClausePct ?? 0) : 0;
  const sellOnClub =
    sellOnPct > 0 && player.sellOnClubId && player.sellOnClubId !== club.id
      ? world.clubs[player.sellOnClubId]
      : undefined;
  const sellOnCut = sellOnClub ? Math.round(offer.offerFee * (sellOnPct / 100)) : 0;
  const netFee = Math.max(0, offer.offerFee - sellOnCut);

  const updatedPlayer: Player = isLoan
    ? {
        ...player,
        clubId: buyer.id,
        loanFromClubId: club.id,
        loanWeeksRemaining: Math.max(8, world.totalWeeks - world.currentWeek),
        transferListed: undefined,
        morale: clamp((player.morale ?? 75) + 8, 10, 100),
      }
    : {
        ...player,
        clubId: buyer.id,
        contractYears: randInt(3, 4),
        sellOnClausePct: offer.sellOnPct && offer.sellOnPct > 0 ? offer.sellOnPct : undefined,
        sellOnClubId: offer.sellOnPct && offer.sellOnPct > 0 ? club.id : undefined,
        transferListed: undefined,
        morale: 75,
      };
  const nextPlayers = { ...world.players, [updatedPlayer.id]: updatedPlayer };

  const updatedBuyer = recalculateClubRatings(
    {
      ...buyer,
      budget: Math.max(0, buyer.budget - offer.offerFee),
      playerIds: [...buyer.playerIds, updatedPlayer.id],
    },
    nextPlayers
  );
  const updatedClub = recalculateClubRatings(
    {
      ...club,
      budget: club.budget + netFee,
      playerIds: club.playerIds.filter((id) => id !== player.id),
    },
    nextPlayers
  );
  const updatedSellOnClub =
    sellOnClub && sellOnClub.id !== buyer.id
      ? { ...sellOnClub, budget: sellOnClub.budget + sellOnCut }
      : undefined;

  const isRecordSale = netFee > (world.managerCareer.biggestSaleFee ?? 0);

  return {
    accepted: true,
    message: sellOnCut > 0 && sellOnClub
      ? `Sold ${player.name} to ${buyer.name} for $${offer.offerFee.toLocaleString()} ($${sellOnCut.toLocaleString()} sell-on paid to ${sellOnClub.name}).`
      : `Sold ${player.name} to ${buyer.name} for $${offer.offerFee.toLocaleString()}!`,
    world: {
      ...world,
      clubs: {
        ...world.clubs,
        ...(updatedSellOnClub ? { [updatedSellOnClub.id]: updatedSellOnClub } : {}),
        [buyer.id]: updatedBuyer,
        [updatedClub.id]: updatedClub,
      },
      players: nextPlayers,
      managerCareer: {
        ...world.managerCareer,
        incomingOffers: (world.managerCareer.incomingOffers ?? []).filter((o) => o.id !== offerId),
        startingXiIds: (world.managerCareer.startingXiIds ?? []).filter((id) => id !== player.id),
        ...(isRecordSale ? { biggestSaleFee: netFee, biggestSalePlayer: player.name } : {}),
      },
      news: [
        {
          id: uid('news'),
          week: world.currentWeek,
          season: world.season,
          category: 'TRANSFER',
          headline: `TRANSFER ACCEPTED: ${player.name} joins ${buyer.name}`,
          body: `${club.name} accepted $${offer.offerFee.toLocaleString()} from ${buyer.name} for ${player.name}.`,
        },
        ...world.news.slice(0, 25),
      ],
    },
  };
}

export function declineIncomingOffer(world: WorldState, offerId: string): WorldState {
  if (!world.managerCareer) return world;
  const offer = (world.managerCareer.incomingOffers ?? []).find((o) => o.id === offerId);
  const player = offer ? world.players[offer.playerId] : undefined;

  const nextPlayers =
    player && !offer?.isReleaseClause
      ? {
          ...world.players,
          [player.id]: {
            ...player,
            morale: clamp((player.morale ?? 75) - 6, 10, 100),
          },
        }
      : world.players;

  return {
    ...world,
    players: nextPlayers,
    managerCareer: {
      ...world.managerCareer,
      incomingOffers: (world.managerCareer.incomingOffers ?? []).filter((o) => o.id !== offerId),
    },
  };
}

export function loanOutSquadPlayer(
  world: WorldState,
  playerId: string
): { world: WorldState; accepted: boolean; message: string } {
  if (!world.managerCareer) {
    return { world, accepted: false, message: 'Manager career not active.' };
  }
  if (!isTransferWindowOpen(world.currentWeek, world.phase)) {
    return {
      world,
      accepted: false,
      message: 'Transfer window is closed! Loans can only be arranged in July–August or January.',
    };
  }
  const club = world.clubs[world.managerCareer.clubId];
  const player = world.players[playerId];
  if (!club || !player || player.clubId !== club.id) {
    return { world, accepted: false, message: 'Player not in your squad.' };
  }
  if (player.loanFromClubId) {
    return { world, accepted: false, message: `${player.name} is already on loan at your club.` };
  }
  if (club.playerIds.length <= 14) {
    return { world, accepted: false, message: 'Squad is too small to loan out (min 14 players).' };
  }

  const destClubs = Object.values(world.clubs).filter(
    (c) => c.id !== club.id && c.leagueId !== 'intl'
  );
  if (destClubs.length === 0) {
    return { world, accepted: false, message: 'No loan clubs available.' };
  }
  const dest = pick(destClubs);
  const weeksLeft = Math.max(8, world.totalWeeks - world.currentWeek);

  const loanedPlayer: Player = {
    ...player,
    clubId: dest.id,
    loanFromClubId: club.id,
    loanWeeksRemaining: weeksLeft,
    morale: clamp((player.morale ?? 75) + 10, 10, 100),
  };
  const nextPlayers = { ...world.players, [loanedPlayer.id]: loanedPlayer };

  return {
    accepted: true,
    message: `Loaned ${player.name} to ${dest.name} for the season (regular playing time & development)!`,
    world: {
      ...world,
      clubs: {
        ...world.clubs,
        [club.id]: recalculateClubRatings(
          { ...club, playerIds: club.playerIds.filter((id) => id !== player.id) },
          nextPlayers
        ),
        [dest.id]: recalculateClubRatings(
          { ...dest, playerIds: [...dest.playerIds, player.id] },
          nextPlayers
        ),
      },
      players: nextPlayers,
      managerCareer: {
        ...world.managerCareer,
        startingXiIds: (world.managerCareer.startingXiIds ?? []).filter((id) => id !== player.id),
      },
    },
  };
}

export function loanInPlayer(
  world: WorldState,
  targetPlayerId: string,
  withBuyOption = false
): { world: WorldState; accepted: boolean; message: string } {
  if (!world.managerCareer) {
    return { world, accepted: false, message: 'Manager career not active.' };
  }
  if (!isTransferWindowOpen(world.currentWeek, world.phase)) {
    return {
      world,
      accepted: false,
      message: 'Transfer window is closed! Loans can only be arranged in July–August or January.',
    };
  }
  const club = world.clubs[world.managerCareer.clubId];
  const target = world.players[targetPlayerId];
  if (!club || !target || target.clubId === club.id) {
    return { world, accepted: false, message: 'Invalid loan target.' };
  }
  if (target.loanFromClubId) {
    return { world, accepted: false, message: `${target.name} is already out on loan.` };
  }

  const loanFee = Math.max(50000, Math.round((target.value * 0.1) / 25000) * 25000);
  if (club.budget < loanFee) {
    return {
      world,
      accepted: false,
      message: `Insufficient budget for $${loanFee.toLocaleString()} loan fee.`,
    };
  }

  const parentClub = world.clubs[target.clubId];
  const weeksLeft = Math.max(8, world.totalWeeks - world.currentWeek);
  const buyOptionFee = withBuyOption
    ? Math.max(500000, Math.round((target.value * 0.95) / 50000) * 50000)
    : undefined;
  const loanedIn: Player = {
    ...target,
    clubId: club.id,
    loanFromClubId: parentClub?.id ?? target.clubId,
    loanWeeksRemaining: weeksLeft,
    loanBuyOptionFee: buyOptionFee,
  };
  const nextPlayers = { ...world.players, [loanedIn.id]: loanedIn };

  return {
    accepted: true,
    message: `Signed ${target.name} on season-long loan from ${parentClub?.name ?? 'club'} for $${loanFee.toLocaleString()}${buyOptionFee ? ` (Buy option: $${buyOptionFee.toLocaleString()})` : ''}!`,
    world: {
      ...world,
      clubs: {
        ...world.clubs,
        ...(parentClub
          ? {
              [parentClub.id]: recalculateClubRatings(
                {
                  ...parentClub,
                  budget: parentClub.budget + loanFee,
                  playerIds: parentClub.playerIds.filter((id) => id !== target.id),
                },
                nextPlayers
              ),
            }
          : {}),
        [club.id]: recalculateClubRatings(
          {
            ...club,
            budget: club.budget - loanFee,
            playerIds: [...club.playerIds, target.id],
          },
          nextPlayers
        ),
      },
      players: nextPlayers,
      managerCareer: {
        ...world.managerCareer,
        shortlistPlayerIds: (world.managerCareer.shortlistPlayerIds ?? []).filter(
          (id) => id !== target.id
        ),
      },
    },
  };
}

export function counterIncomingOffer(
  world: WorldState,
  offerId: string,
  counterFee: number,
  counterSellOnPct: number
): { world: WorldState; accepted: boolean; message: string } {
  if (!world.managerCareer) {
    return { world, accepted: false, message: 'Manager career not active.' };
  }
  const offer = (world.managerCareer.incomingOffers ?? []).find((o) => o.id === offerId);
  if (!offer) {
    return { world, accepted: false, message: 'Offer no longer available.' };
  }
  const buyer = world.clubs[offer.buyingClubId];
  const player = world.players[offer.playerId];
  if (!buyer || !player) {
    return { world, accepted: false, message: 'Invalid offer.' };
  }

  const cleanFee = Math.max(offer.offerFee, Math.round(counterFee));
  const cleanSellOn = clamp(Math.round(counterSellOnPct), 0, 25);
  const maxFee = offer.maxFee ?? Math.round(offer.offerFee * 1.2);
  // Buyers discount max fee slightly when a sell-on clause is attached
  const effectiveMax = Math.round(maxFee * (1 - cleanSellOn * 0.006));

  if (cleanFee <= effectiveMax && cleanFee <= buyer.budget) {
    const updatedOffer = { ...offer, offerFee: cleanFee, sellOnPct: cleanSellOn };
    const nextWorld: WorldState = {
      ...world,
      managerCareer: {
        ...world.managerCareer,
        incomingOffers: (world.managerCareer.incomingOffers ?? []).map((o) =>
          o.id === offerId ? updatedOffer : o
        ),
      },
    };
    return acceptIncomingOffer(nextWorld, offerId);
  }

  const nextPatience = (offer.patience ?? 2) - 1;
  if (nextPatience <= 0 || cleanFee > maxFee * 1.35) {
    return {
      accepted: false,
      message: `${buyer.name} walked away from talks for ${player.name}.`,
      world: {
        ...world,
        managerCareer: {
          ...world.managerCareer,
          incomingOffers: (world.managerCareer.incomingOffers ?? []).filter((o) => o.id !== offerId),
        },
      },
    };
  }

  const bumpedOffer = Math.min(
    buyer.budget,
    Math.round(((offer.offerFee + Math.min(cleanFee, effectiveMax)) / 2) / 50000) * 50000
  );
  return {
    accepted: true,
    message: `${buyer.name} countered at $${bumpedOffer.toLocaleString()} (Patience: ${nextPatience}/2).`,
    world: {
      ...world,
      managerCareer: {
        ...world.managerCareer,
        incomingOffers: (world.managerCareer.incomingOffers ?? []).map((o) =>
          o.id === offerId
            ? { ...o, offerFee: bumpedOffer, sellOnPct: cleanSellOn, patience: nextPatience }
            : o
        ),
      },
    },
  };
}

export function getFormationFitSummary(
  club: Club,
  xiIds: string[],
  players: Record<string, Player>
): { fitPct: number; outOfPositionIds: string[] } {
  const starters = xiIds.map((id) => players[id]).filter(Boolean);
  if (starters.length === 0) return { fitPct: 100, outOfPositionIds: [] };

  const bestFitIds = new Set(computeBestXiIds(club, players));
  // Check positional group balance against formation
  const parts = club.formation.split('-').map(Number).filter((n) => !Number.isNaN(n));
  const expectedDef = parts[0] ?? 4;
  const expectedFwd = parts.length >= 2 ? parts[parts.length - 1] : 2;
  const expectedMid = Math.max(1, 10 - expectedDef - expectedFwd);

  let gkCount = 0;
  let defCount = 0;
  let midCount = 0;
  let fwdCount = 0;
  const outOfPositionIds: string[] = [];

  for (const p of starters) {
    const grp = getPositionGroup(p.position);
    if (grp === 'GK') {
      if (gkCount >= 1) outOfPositionIds.push(p.id);
      gkCount++;
    } else if (grp === 'DEF') {
      if (defCount >= expectedDef) outOfPositionIds.push(p.id);
      defCount++;
    } else if (grp === 'MID') {
      if (midCount >= expectedMid) outOfPositionIds.push(p.id);
      midCount++;
    } else {
      if (fwdCount >= expectedFwd) outOfPositionIds.push(p.id);
      fwdCount++;
    }
  }

  // Also penalize if no natural GK is in goal
  if (gkCount === 0 && starters.length > 0 && !outOfPositionIds.includes(starters[0].id)) {
    outOfPositionIds.push(starters[0].id);
  }
  void bestFitIds;

  const fitPct = Math.max(45, Math.round(((starters.length - outOfPositionIds.length) / starters.length) * 100));
  return { fitPct, outOfPositionIds };
}

export function answerManagerPress(
  world: WorldState,
  optionId: string
): WorldState {
  if (!world.managerCareer || !world.managerCareer.pendingPress) return world;
  const prompt = world.managerCareer.pendingPress;
  const chosen = prompt.options.find((o) => o.id === optionId);
  if (!chosen) return world;

  const club = world.clubs[world.managerCareer.clubId];
  if (!club) return world;

  const nextPlayers = { ...world.players };
  if (chosen.moraleDelta !== 0) {
    for (const pid of club.playerIds) {
      const p = nextPlayers[pid];
      if (!p) continue;
      nextPlayers[pid] = {
        ...p,
        morale: clamp((p.morale ?? 75) + chosen.moraleDelta, 10, 100),
      };
    }
  }

  return {
    ...world,
    clubs: {
      ...world.clubs,
      [club.id]: {
        ...club,
        popularity: clamp(
          getClubPopularity(club) + chosen.popularityDelta,
          10,
          getPopularityCapForClub(world.leagues, club.id)
        ),
      },
    },
    players: nextPlayers,
    managerCareer: {
      ...world.managerCareer,
      boardConfidence: clamp(world.managerCareer.boardConfidence + chosen.boardDelta, 0, 100),
      pendingPress: null,
    },
  };
}

export function autoRotateTiredXi(world: WorldState, threshold = 55): WorldState {
  if (!world.managerCareer) return world;
  const club = world.clubs[world.managerCareer.clubId];
  if (!club) return world;

  const available = club.playerIds
    .map((id) => world.players[id])
    .filter((p): p is Player => Boolean(p) && (p.injuredWeeks ?? 0) <= 0 && (p.suspendedMatches ?? 0) <= 0);

  const curXi = (world.managerCareer.startingXiIds ?? []).filter((id) =>
    available.some((p) => p.id === id)
  );
  const xiSet = new Set(curXi);

  // Replace any starter below threshold with the freshest available player in the same position group
  const nextXi = [...curXi];
  const used = new Set(nextXi);

  for (let i = 0; i < nextXi.length; i++) {
    const starter = world.players[nextXi[i]];
    if (!starter || (starter.stamina ?? 100) >= threshold) continue;
    const starterGroup = getPositionGroup(starter.position);
    const replacement = available
      .filter((p) => !used.has(p.id) && (p.stamina ?? 100) >= threshold && getPositionGroup(p.position) === starterGroup)
      .sort((a, b) => b.ovr + (b.stamina ?? 100) * 0.15 - (a.ovr + (a.stamina ?? 100) * 0.15))[0];
    if (replacement) {
      used.delete(starter.id);
      used.add(replacement.id);
      nextXi[i] = replacement.id;
    }
  }

  // If fewer than 11, fill remaining slots with freshest best available
  if (nextXi.length < 11) {
    const extras = available
      .filter((p) => !xiSet.has(p.id) && !used.has(p.id))
      .sort((a, b) => b.ovr + (b.stamina ?? 100) * 0.2 - (a.ovr + (a.stamina ?? 100) * 0.2));
    for (const ex of extras) {
      if (nextXi.length >= 11) break;
      nextXi.push(ex.id);
    }
  }

  return {
    ...world,
    managerCareer: {
      ...world.managerCareer,
      startingXiIds: nextXi.slice(0, 11),
    },
  };
}

export interface OpponentScoutingBrief {
  opponentId: string;
  opponentName: string;
  recentForm: ('W' | 'D' | 'L')[];
  topScorer?: { name: string; goals: number; position: string; ovr: number };
  tacticalEdge: string;
  h2h?: {
    played: number;
    wins: number;
    draws: number;
    losses: number;
    gf: number;
    ga: number;
    lastResult?: string;
  };
}

export function getOpponentScoutingBrief(
  world: WorldState,
  fixture: Fixture,
  userClubId: string
): OpponentScoutingBrief | null {
  const oppId = fixture.homeClubId === userClubId ? fixture.awayClubId : fixture.homeClubId;
  const oppClub = world.clubs[oppId];
  const userClub = world.clubs[userClubId];
  if (!oppClub || !userClub) return null;

  const allFixtures: Fixture[] = [
    ...world.leagues.flatMap((l) => l.fixtures),
    ...(world.domesticCups ?? [world.domesticCup]).flatMap((c) => c.rounds.flatMap((r) => r.fixtures)),
    ...(world.continentalCups ?? [world.continentalCup]).flatMap((c) => [
      ...(c.leaguePhase?.fixtures ?? []),
      ...c.rounds.flatMap((r) => r.fixtures),
    ]),
  ];

  const played = allFixtures
    .filter((f) => f.played && (f.homeClubId === oppId || f.awayClubId === oppId))
    .sort((a, b) => (b.day ?? b.week * 7) - (a.day ?? a.week * 7))
    .slice(0, 5)
    .reverse();

  const recentForm: ('W' | 'D' | 'L')[] = played.map((f) => {
    const isH = f.homeClubId === oppId;
    const gf = isH ? f.homeGoals ?? 0 : f.awayGoals ?? 0;
    const ga = isH ? f.awayGoals ?? 0 : f.homeGoals ?? 0;
    return gf > ga ? 'W' : gf < ga ? 'L' : 'D';
  });

  const oppPlayers = oppClub.playerIds
    .map((id) => world.players[id])
    .filter((p): p is Player => Boolean(p))
    .sort((a, b) => b.seasonGoals - a.seasonGoals || b.ovr - a.ovr);
  const top = oppPlayers[0];

  const myStyle = userClub.playstyle ?? 'Balanced';
  const oppStyle = oppClub.playstyle ?? 'Balanced';
  const counters: Record<string, string> = {
    'Gegenpressing': 'Tiki-Taka',
    'Tiki-Taka': 'Park the Bus',
    'Park the Bus': 'Counter-Attack',
    'Counter-Attack': 'Wing Play',
    'Wing Play': 'Gegenpressing',
  };
  let tacticalEdge = `Even matchup (${myStyle} vs ${oppStyle})`;
  if (counters[myStyle] === oppStyle) {
    tacticalEdge = `Tactical Edge: Your ${myStyle} counters their ${oppStyle}`;
  } else if (counters[oppStyle] === myStyle) {
    tacticalEdge = `Caution: Their ${oppStyle} can trouble your ${myStyle}`;
  }

  const [clubAId, clubBId] = userClubId < oppId ? [userClubId, oppId] : [oppId, userClubId];
  const h2hRec = world.headToHead?.[`${clubAId}::${clubBId}`];
  let h2h: OpponentScoutingBrief['h2h'];
  if (h2hRec) {
    const isUserA = userClubId === clubAId;
    const wins = isUserA ? h2hRec.aWins : h2hRec.bWins;
    const losses = isUserA ? h2hRec.bWins : h2hRec.aWins;
    const gf = isUserA ? h2hRec.aGoals : h2hRec.bGoals;
    const ga = isUserA ? h2hRec.bGoals : h2hRec.aGoals;
    const lastOutcome =
      h2hRec.lastWinnerId === 'DRAW'
        ? 'D'
        : h2hRec.lastWinnerId === userClubId
        ? 'W'
        : 'L';
    h2h = {
      played: wins + h2hRec.draws + losses,
      wins,
      draws: h2hRec.draws,
      losses,
      gf,
      ga,
      lastResult: h2hRec.lastScore ? `${lastOutcome} ${h2hRec.lastScore} (S${h2hRec.lastSeason})` : undefined,
    };
  }

  return {
    opponentId: oppId,
    opponentName: oppClub.name,
    recentForm,
    topScorer: top
      ? { name: top.name, goals: top.seasonGoals, position: top.position, ovr: top.ovr }
      : undefined,
    tacticalEdge,
    h2h,
  };
}

export function setClubCaptain(world: WorldState, playerId: string): WorldState {
  if (!world.managerCareer) return world;
  const club = world.clubs[world.managerCareer.clubId];
  const player = world.players[playerId];
  if (!club || !player || !club.playerIds.includes(playerId)) return world;

  return {
    ...world,
    players: {
      ...world.players,
      [playerId]: {
        ...player,
        morale: clamp((player.morale ?? 75) + 4, 10, 100),
      },
    },
    managerCareer: {
      ...world.managerCareer,
      captainId: playerId,
    },
  };
}

export function setSetPieceTakers(
  world: WorldState,
  takers: { penaltyTakerId?: string; freeKickTakerId?: string; cornerTakerId?: string }
): WorldState {
  if (!world.managerCareer) return world;
  return {
    ...world,
    managerCareer: {
      ...world.managerCareer,
      penaltyTakerId: takers.penaltyTakerId ?? world.managerCareer.penaltyTakerId,
      freeKickTakerId: takers.freeKickTakerId ?? world.managerCareer.freeKickTakerId,
      cornerTakerId: takers.cornerTakerId ?? world.managerCareer.cornerTakerId,
    },
  };
}

export function signPreContract(
  world: WorldState,
  playerId: string,
  offeredWage?: number,
  contractYears = 3,
  squadRole: SquadRole = 'Rotation'
): { world: WorldState; error?: string } {
  if (!world.managerCareer) return { world, error: 'Manager mode required.' };
  const club = world.clubs[world.managerCareer.clubId];
  const player = world.players[playerId];
  if (!club || !player) return { world, error: 'Player or club not found.' };
  if (player.clubId === club.id) return { world, error: 'Player is already at your club.' };
  if (player.contractYears > 1) {
    return { world, error: 'Pre-contracts are only available for players in the final year of their deal.' };
  }
  const existing = world.managerCareer.preContracts ?? [];
  if (existing.some((pc) => pc.playerId === playerId)) {
    return { world, error: 'You have already agreed a pre-contract with this player.' };
  }

  const wage = offeredWage ?? Math.max(player.wage, Math.round(player.wage * 1.1));
  if (wage < Math.round(player.wage * 0.85)) {
    return { world, error: `${player.name} rejected the wage offer (wants at least $${Math.round(player.wage * 0.85).toLocaleString()}/wk).` };
  }

  const nextWorld: WorldState = {
    ...world,
    managerCareer: {
      ...world.managerCareer,
      preContracts: [
        ...existing,
        {
          playerId,
          toClubId: club.id,
          wage,
          contractYears,
          squadRole,
        },
      ],
      notifications: [
        {
          id: uid('mnot'),
          week: world.currentWeek,
          season: world.season,
          category: 'CONTRACT',
          title: `Pre-Contract Agreed: ${player.name}`,
          body: `${player.name} (${player.ovr} OVR) will join ${club.name} on a free transfer at the start of next season.`,
        },
        ...(world.managerCareer.notifications ?? []).slice(0, 19),
      ],
    },
    news: [
      {
        id: uid('news'),
        week: world.currentWeek,
        season: world.season,
        category: 'TRANSFER',
        headline: `BOSMAN DEAL: ${club.name} agree pre-contract with ${player.name}`,
        body: `${player.name} will join ${club.name} on a free transfer when his current contract expires at the end of the season.`,
      },
      ...world.news.slice(0, 25),
    ],
  };

  return { world: nextWorld };
}

export function getDressingRoomAtmosphere(world: WorldState): {
  score: number;
  label: string;
  captainName?: string;
} {
  if (!world.managerCareer) return { score: 75, label: 'Steady' };
  const club = world.clubs[world.managerCareer.clubId];
  if (!club) return { score: 75, label: 'Steady' };
  const squad = club.playerIds.map((id) => world.players[id]).filter((p): p is Player => Boolean(p));
  const avgMorale =
    squad.length > 0
      ? squad.reduce((sum, p) => sum + (p.morale ?? 75), 0) / squad.length
      : 75;
  const cap = world.managerCareer.captainId ? world.players[world.managerCareer.captainId] : undefined;
  const capBonus = cap && club.playerIds.includes(cap.id) ? (cap.ovr >= 80 ? 6 : 3) : 0;
  const streakBonus = Math.min(8, (world.managerCareer.currentUnbeatenStreak ?? 0) * 1.5);
  const score = clamp(Math.round(avgMorale + capBonus + streakBonus), 10, 100);
  const label =
    score >= 85
      ? 'Electric'
      : score >= 70
      ? 'Harmonious'
      : score >= 52
      ? 'Steady'
      : 'Tense';
  return { score, label, captainName: cap?.name };
}

export function saveTacticalPreset(world: WorldState, name: string): WorldState {
  if (!world.managerCareer) return world;
  const club = world.clubs[world.managerCareer.clubId];
  if (!club) return world;
  const existing = world.managerCareer.tacticalPresets ?? [];
  const trimmed = name.trim() || `${club.formation} ${club.mentality}`;
  const newPreset: TacticalPreset = {
    id: uid('preset'),
    name: trimmed,
    formation: club.formation,
    mentality: club.mentality,
    playstyle: club.playstyle ?? 'Balanced',
  };
  return {
    ...world,
    managerCareer: {
      ...world.managerCareer,
      tacticalPresets: [...existing, newPreset].slice(-3),
    },
  };
}

export function applyTacticalPreset(world: WorldState, presetId: string): WorldState {
  if (!world.managerCareer) return world;
  const club = world.clubs[world.managerCareer.clubId];
  const preset = (world.managerCareer.tacticalPresets ?? []).find((p) => p.id === presetId);
  if (!club || !preset) return world;
  return {
    ...world,
    clubs: {
      ...world.clubs,
      [club.id]: {
        ...club,
        formation: preset.formation,
        mentality: preset.mentality,
        playstyle: preset.playstyle,
      },
    },
  };
}

export function deleteTacticalPreset(world: WorldState, presetId: string): WorldState {
  if (!world.managerCareer) return world;
  return {
    ...world,
    managerCareer: {
      ...world.managerCareer,
      tacticalPresets: (world.managerCareer.tacticalPresets ?? []).filter((p) => p.id !== presetId),
    },
  };
}

export const PRESEASON_TOURS: {
  region: PreseasonTourRegion;
  title: string;
  subtitle: string;
  fee: number;
  popBonus: number;
  tourLabel: string;
}[] = [
  {
    region: 'EUROPE',
    title: 'European Champions Cup',
    subtitle: 'High-intensity friendlies vs top European clubs • Low travel fatigue',
    fee: 1500000,
    popBonus: 2,
    tourLabel: 'European Preseason Cup',
  },
  {
    region: 'NORTH_AMERICA',
    title: 'North America Summer Series',
    subtitle: 'Balanced commercial tour • Strong ticket & merch exposure',
    fee: 3200000,
    popBonus: 5,
    tourLabel: 'North America Summer Series',
  },
  {
    region: 'ASIA',
    title: 'Asia-Pacific Mega Tour',
    subtitle: 'Maximum commercial payout & global fan growth',
    fee: 4800000,
    popBonus: 7,
    tourLabel: 'Asia-Pacific Preseason Tour',
  },
];

export function getPreseasonToursForWorld(world: WorldState) {
  const clubId = world.managerCareer?.clubId;
  const league = clubId ? world.leagues.find((l) => l.clubIds.includes(clubId)) : undefined;
  const tier = league?.tier ?? 1;
  const feeScale = tier === 1 ? 1 : tier === 2 ? 0.5 : tier === 3 ? 0.25 : 0.15;

  const titlesByTier: Record<number, { region: PreseasonTourRegion; title: string; subtitle: string; tourLabel: string }[]> = {
    1: [
      {
        region: 'EUROPE',
        title: 'European Champions Cup',
        subtitle: 'Preseason friendlies vs similar-strength European clubs • Low travel fatigue',
        tourLabel: 'European Preseason Cup',
      },
      {
        region: 'NORTH_AMERICA',
        title: 'North America Summer Series',
        subtitle: 'Balanced commercial tour vs comparable clubs • Strong ticket & merch exposure',
        tourLabel: 'North America Summer Series',
      },
      {
        region: 'ASIA',
        title: 'Asia-Pacific Mega Tour',
        subtitle: 'Maximum commercial payout & global fan growth vs similar-tier opposition',
        tourLabel: 'Asia-Pacific Preseason Tour',
      },
    ],
    2: [
      {
        region: 'EUROPE',
        title: 'Continental Challenger Cup',
        subtitle: 'Sharp preseason tests against similar-level second-tier sides',
        tourLabel: 'Continental Challenger Cup',
      },
      {
        region: 'NORTH_AMERICA',
        title: 'Americas Invitational Series',
        subtitle: 'Balanced summer tour vs comparable clubs • Solid commercial boost',
        tourLabel: 'Americas Invitational Series',
      },
      {
        region: 'ASIA',
        title: 'Pacific Development Cup',
        subtitle: 'Highest second-tier payout & international fan growth',
        tourLabel: 'Pacific Development Cup',
      },
    ],
  };

  const tier3List = [
    {
      region: 'EUROPE' as PreseasonTourRegion,
      title: 'Regional Preseason Shield',
      subtitle: 'Local friendlies vs similar lower-tier clubs • Ideal tactical tune-up',
      tourLabel: 'Regional Preseason Shield',
    },
    {
      region: 'NORTH_AMERICA' as PreseasonTourRegion,
      title: 'Lower-League Summer Trophy',
      subtitle: 'Competitive matches against comparable clubs • Modest gate boost',
      tourLabel: 'Lower-League Summer Trophy',
    },
    {
      region: 'ASIA' as PreseasonTourRegion,
      title: 'International Friendly Cup',
      subtitle: 'Best lower-tier commercial prize & supporter growth',
      tourLabel: 'International Friendly Cup',
    },
  ];

  const templates = tier === 1 ? titlesByTier[1] : tier === 2 ? titlesByTier[2] : tier3List;
  return PRESEASON_TOURS.map((base) => {
    const custom = templates.find((t) => t.region === base.region) ?? base;
    return {
      ...base,
      title: custom.title,
      subtitle: custom.subtitle,
      tourLabel: custom.tourLabel,
      fee: Math.round(base.fee * feeScale),
    };
  });
}

export function selectPreseasonTour(world: WorldState, region: PreseasonTourRegion): WorldState {
  if (!world.managerCareer) return world;
  const club = world.clubs[world.managerCareer.clubId];
  const tours = getPreseasonToursForWorld(world);
  const tour = tours.find((t) => t.region === region);
  if (!club || !tour) return world;

  const anyPlayed = (world.preseasonFixtures ?? []).some((f) => f.played);
  const updatedPreseason = anyPlayed
    ? (world.preseasonFixtures ?? []).map((f) =>
        !f.played ? { ...f, competitionName: tour.tourLabel } : f
      )
    : buildPreseasonFixtures(club.id, world.clubs, { region, tournamentName: tour.tourLabel });

  return {
    ...world,
    preseasonFixtures: updatedPreseason,
    clubs: {
      ...world.clubs,
      [club.id]: {
        ...club,
        popularity: clamp(
          getClubPopularity(club) + tour.popBonus,
          10,
          getPopularityCapForClub(world.leagues, club.id)
        ),
      },
    },
    managerCareer: {
      ...world.managerCareer,
      preseasonTourPickedSeason: world.season,
      preseasonTourRegion: region,
      preseasonTourPrize: tour.fee,
    },
    news: [
      {
        id: uid('news'),
        week: world.currentWeek,
        season: world.season,
        category: 'CAREER',
        headline: `${club.name} enter ${tour.title}`,
        body: `${club.name} joined the 8-club, 3-match ${tour.title} (+${tour.popBonus}% popularity). Finishing 1st wins the ${formatMoney(tour.fee)} prize!`,
      },
      ...world.news.slice(0, 29),
    ],
  };
}

export function exerciseLoanBuyOption(
  world: WorldState,
  playerId: string
): { world: WorldState; accepted: boolean; message: string } {
  if (!world.managerCareer) return { world, accepted: false, message: 'Manager career not active.' };
  const club = world.clubs[world.managerCareer.clubId];
  const player = world.players[playerId];
  if (!club || !player || player.clubId !== club.id || !player.loanFromClubId || !player.loanBuyOptionFee) {
    return { world, accepted: false, message: 'No active buy option on this player.' };
  }
  const fee = player.loanBuyOptionFee;
  if (club.budget < fee) {
    return { world, accepted: false, message: `Insufficient budget for ${formatMoney(fee)} buy option.` };
  }
  const parentClub = world.clubs[player.loanFromClubId];
  const nextPlayers: Record<string, Player> = {
    ...world.players,
    [player.id]: {
      ...player,
      loanFromClubId: undefined,
      loanWeeksRemaining: undefined,
      loanBuyOptionFee: undefined,
      contractYears: 4,
    },
  };
  return {
    accepted: true,
    message: `Triggered ${formatMoney(fee)} buy option to sign ${player.name} permanently!`,
    world: {
      ...world,
      players: nextPlayers,
      clubs: {
        ...world.clubs,
        ...(parentClub ? { [parentClub.id]: { ...parentClub, budget: parentClub.budget + fee } } : {}),
        [club.id]: { ...club, budget: club.budget - fee },
      },
    },
  };
}

export function recallLoanedPlayer(
  world: WorldState,
  playerId: string
): { world: WorldState; accepted: boolean; message: string } {
  if (!world.managerCareer) return { world, accepted: false, message: 'Manager career not active.' };
  const club = world.clubs[world.managerCareer.clubId];
  const player = world.players[playerId];
  if (!club || !player || player.loanFromClubId !== club.id) {
    return { world, accepted: false, message: 'Player is not currently loaned out from your club.' };
  }
  const loanClub = world.clubs[player.clubId];
  const nextPlayers: Record<string, Player> = {
    ...world.players,
    [player.id]: {
      ...player,
      clubId: club.id,
      loanFromClubId: undefined,
      loanWeeksRemaining: undefined,
      loanBuyOptionFee: undefined,
    },
  };
  return {
    accepted: true,
    message: `Recalled ${player.name} from ${loanClub?.name ?? 'loan'} back to ${club.name}.`,
    world: {
      ...world,
      players: nextPlayers,
      clubs: {
        ...world.clubs,
        ...(loanClub
          ? {
              [loanClub.id]: recalculateClubRatings(
                { ...loanClub, playerIds: loanClub.playerIds.filter((id) => id !== player.id) },
                nextPlayers
              ),
            }
          : {}),
        [club.id]: recalculateClubRatings(
          { ...club, playerIds: [...club.playerIds, player.id] },
          nextPlayers
        ),
      },
    },
  };
}
