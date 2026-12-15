import type { Club, DetailedAttributes, League, Player, PlayerAttributes, Position, PositionGroup, StandingRow, UnitSystem } from '../types/game';

export function uid(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}_${Date.now().toString(36).slice(-4)}`;
}

export function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function summarizeDetailedAttributes(d: DetailedAttributes): PlayerAttributes {
  const avg = (...vals: number[]) => clamp(Math.round(vals.reduce((s, v) => s + v, 0) / vals.length), 25, 100);
  return {
    pac: avg(d.acceleration, d.sprintSpeed),
    sho: avg(d.finishing, d.shotPower, d.longShots, d.volleys, d.penalties),
    pas: avg(d.vision, d.crossing, d.shortPassing, d.longPassing, d.curve),
    dri: avg(d.agility, d.balance, d.reactions, d.ballControl, d.dribbling),
    def: avg(d.interceptions, d.headingAccuracy, d.defensiveAwareness, d.standingTackle, d.slidingTackle),
    phy: avg(d.jumping, d.stamina, d.strength, d.aggression),
  };
}

export function getPositionGroup(pos: Position): PositionGroup {
  if (pos === 'GK') return 'GK';
  if (pos === 'CB' || pos === 'LB' || pos === 'RB') return 'DEF';
  if (pos === 'CDM' || pos === 'CM' || pos === 'CAM' || pos === 'LM' || pos === 'RM') return 'MID';
  return 'FWD';
}

export function calculateOvr(pos: Position, attr: PlayerAttributes): number {
  const { pac, sho, pas, dri, def, phy } = attr;
  let ovr = 60;
  switch (pos) {
    case 'ST':
      ovr = sho * 0.35 + pac * 0.25 + dri * 0.20 + phy * 0.15 + pas * 0.10;
      break;
    case 'LW':
    case 'RW':
      ovr = pac * 0.30 + dri * 0.30 + sho * 0.20 + pas * 0.15 + phy * 0.05;
      break;
    case 'CAM':
      ovr = pas * 0.30 + dri * 0.30 + sho * 0.20 + pac * 0.10 + phy * 0.05;
      break;
    case 'LM':
    case 'RM':
      ovr = pac * 0.25 + dri * 0.25 + pas * 0.25 + sho * 0.15 + def * 0.05 + phy * 0.05;
      break;
    case 'CM':
      ovr = pas * 0.30 + dri * 0.20 + def * 0.20 + phy * 0.15 + sho * 0.10 + pac * 0.05;
      break;
    case 'CDM':
      ovr = def * 0.35 + phy * 0.25 + pas * 0.25 + dri * 0.10 + pac * 0.1;
      break;
    case 'LB':
    case 'RB':
      ovr = pac * 0.26 + def * 0.30 + pas * 0.18 + dri * 0.14 + phy * 0.10;
      break;
    case 'CB':
      ovr = def * 0.45 + phy * 0.30 + pas * 0.10 + pac * 0.10 + dri * 0.05;
      break;
    case 'GK':
      // For GK: sho=Reflexes, dri=Handling, def=Positioning, pas=Kicking, pac=Speed, phy=Physical
      ovr = sho * 0.30 + def * 0.30 + dri * 0.25 + pas * 0.10 + phy * 0.05;
      break;
  }
  return clamp(Math.round(ovr), 45, 100);
}

export function formatHeight(cm: number, unit: UnitSystem = 'CUSTOMARY'): string {
  if (unit === 'METRIC') return `${cm} cm`;
  const totalInches = Math.round(cm / 2.54);
  const feet = Math.floor(totalInches / 12);
  const inches = totalInches % 12;
  return `${feet}'${inches}"`;
}

export function formatWeight(kg: number, unit: UnitSystem = 'CUSTOMARY'): string {
  if (unit === 'METRIC') return `${kg} kg`;
  return `${Math.round(kg * 2.20462)} lbs`;
}

export function formatMoney(amount: number): string {
  if (amount >= 1_000_000) {
    return `$${(amount / 1_000_000).toFixed(1)}M`;
  }
  if (amount >= 1_000) {
    return `$${Math.round(amount / 1_000)}K`;
  }
  return `$${amount}`;
}

function getSmoothMarketAgeFactor(age: number): number {
  if (age <= 20) return 1.05;
  if (age <= 25) return 1.05 - ((age - 20) / 5) * 0.05; // 1.05 -> 1.00
  if (age <= 30) return 1.0 - ((age - 25) / 5) * 0.25;  // 1.00 -> 0.75
  if (age <= 35) return 0.75 - ((age - 30) / 5) * 0.25; // 0.75 -> 0.50
  if (age <= 40) return 0.5 - ((age - 35) / 5) * 0.25;  // 0.50 -> 0.25
  return 0.25;
}

function getSmoothWageAgeFactor(age: number): number {
  if (age <= 15) return 0.6;
  if (age <= 20) return 0.6 + ((age - 15) / 5) * 0.15;  // 0.60 -> 0.75
  if (age <= 25) return 0.75 + ((age - 20) / 5) * 0.3;  // 0.75 -> 1.05
  if (age <= 30) return 1.05 - ((age - 25) / 5) * 0.05; // 1.05 -> 1.00
  if (age <= 35) return 1.0 - ((age - 30) / 5) * 0.25;  // 1.00 -> 0.75
  if (age <= 40) return 0.75 - ((age - 35) / 5) * 0.25; // 0.75 -> 0.50
  return 0.5;
}

export function calculateMarketValue(
  ovr: number,
  age: number,
  position?: Position,
  pot?: number
): number {
  const base = Math.pow(Math.max(1, ovr - 48), 4.35) * 10.5;
  const ageFactor = getSmoothMarketAgeFactor(age);

  let posFactor = 1.0;
  const effectivePot = pot ?? ovr;

  switch (position) {
    case 'ST':
      posFactor = 1.00;
      break;
    case 'LW':
    case 'RW':
      posFactor = 0.75;
      break;
    case 'CAM':
    case 'CM':
    case 'CDM':
    case 'LM':
    case 'RM':
      posFactor = 0.50;
      break;
    case 'LB':
    case 'RB':
    case 'CB':
    case 'GK':
      posFactor = 0.25;
      break;
  }

  const potGap = Math.max(0, effectivePot - ovr);
  const potBonus = age <= 23 && potGap >= 8 ? 1 + Math.min(0.25, potGap * 0.012) : 1.0;

  return Math.round((base * ageFactor * posFactor * potBonus) / 50000) * 50000 + 100000;
}

export function calculateWeeklyWage(ovr: number, age = 24, position?: Position): number {
  const base = Math.pow(Math.max(1, ovr - 48), 3.6) * 0.52;
  const ageFactor = getSmoothWageAgeFactor(age);

  let posFactor = 1.0;
  switch (position) {
    case 'ST':
      posFactor = 1.0;
      break;
    case 'LW':
    case 'RW':
      posFactor = 0.75;
      break;
    case 'CAM':
    case 'CM':
    case 'CDM':
    case 'LM':
    case 'RM':
      posFactor = 0.5;
      break;
    case 'LB':
    case 'RB':
    case 'CB':
    case 'GK':
      posFactor = 0.25;
      break;
  }

  return Math.max(800, Math.round((base * ageFactor * posFactor) / 500) * 500);
}

export function sortStandings(rows: StandingRow[]): StandingRow[] {
  return [...rows].sort((a, b) => {
    if (b.pts !== a.pts) return b.pts - a.pts;
    const gdA = a.gf - a.ga;
    const gdB = b.gf - b.ga;
    if (gdB !== gdA) return gdB - gdA;
    if (b.gf !== a.gf) return b.gf - a.gf;
    return a.clubId.localeCompare(b.clubId);
  });
}

/**
 * Generates a double round-robin schedule (home & away) for any list of clubIds (even or odd).
 * Returns rounds[0..2*(n-1)-1] where each round is an array of [homeId, awayId].
 */
export function generateDoubleRoundRobin(clubIds: string[]): [string, string][][] {
  const teams = shuffle(clubIds);
  if (teams.length % 2 === 1) {
    teams.push('__BYE__');
  }
  const n = teams.length;
  const half = n / 2;
  const firstHalfRounds: [string, string][][] = [];
  const fixed = teams[0];
  let rotating = teams.slice(1);

  for (let r = 0; r < n - 1; r++) {
    const roundPairs: [string, string][] = [];
    const roundTeams = [fixed, ...rotating];
    for (let i = 0; i < half; i++) {
      const t1 = roundTeams[i];
      const t2 = roundTeams[n - 1 - i];
      if (t1 === '__BYE__' || t2 === '__BYE__') continue;
      if (r % 2 === 0) {
        roundPairs.push([t1, t2]);
      } else {
        roundPairs.push([t2, t1]);
      }
    }
    firstHalfRounds.push(roundPairs);
    const last = rotating[rotating.length - 1];
    rotating = [last, ...rotating.slice(0, rotating.length - 1)];
  }

  const secondHalfRounds: [string, string][][] = firstHalfRounds.map((pairs) =>
    pairs.map(([h, a]) => [a, h])
  );

  return [...firstHalfRounds, ...secondHalfRounds];
}

export const SEASON_TOTAL_DAYS = 365;

export function getDayFromWeek(week: number): number {
  return clamp((week - 1) * 7 + 1, 1, SEASON_TOTAL_DAYS);
}

export function getSeasonDate(season: number, day: number): Date {
  // Day 1 = July 1 of `season`
  return new Date(Date.UTC(season, 6, 1 + Math.max(0, day - 1)));
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function formatSeasonDate(season: number, day: number): string {
  const d = getSeasonDate(season, day);
  return `${SHORT_DAYS[d.getUTCDay()]}, ${SHORT_MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

export function formatShortSeasonDate(season: number, day: number): string {
  const d = getSeasonDate(season, day);
  return `${SHORT_MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

export function getSeasonMonthFromDay(day: number): string {
  const d = getSeasonDate(2026, day);
  return MONTH_NAMES[d.getUTCMonth()];
}

export function isTransferWindowOpenOnDay(day: number, phase = 'REGULAR_SEASON'): boolean {
  if (phase !== 'REGULAR_SEASON') return false;
  // July 1 - Aug 31 (days 1..62) and Jan 1 - Jan 31 (days 185..215)
  return (day >= 1 && day <= 62) || (day >= 185 && day <= 215);
}

export function isDeadlineDay(day: number, phase = 'REGULAR_SEASON'): boolean {
  return phase === 'REGULAR_SEASON' && (day === 62 || day === 215);
}

export function getSeasonDayFromDate(season: number, year: number, monthIndex: number, dateNum: number): number {
  const start = Date.UTC(season, 6, 1);
  const target = Date.UTC(year, monthIndex, dateNum);
  return Math.floor((target - start) / 86400000) + 1;
}

export function getSeasonMonthOptions(season: number): {
  index: number;
  label: string;
  year: number;
  monthIndex: number;
  daysInMonth: number;
  firstWeekday: number;
}[] {
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(Date.UTC(season, 6 + i, 1));
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth();
    const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return {
      index: i,
      label: `${MONTH_NAMES[m]} ${y}`,
      year: y,
      monthIndex: m,
      daysInMonth,
      firstWeekday: d.getUTCDay(),
    };
  });
}

export function getPopularityCapForTier(tier: number): number {
  return clamp((6 - tier) * 20, 20, 100);
}

export function getPopularityCapForClub(leagues: League[], clubId: string): number {
  const league = leagues.find((l) => l.clubIds.includes(clubId));
  return getPopularityCapForTier(league?.tier ?? 1);
}

export function getNextTransferWindowLabelFromDay(day: number): string {
  if (day > 62 && day < 185) return 'January 1';
  if (day > 215) return 'July 1 next season';
  return 'Open Now';
}

export function getSeasonMonth(week: number): string {
  if (week <= 4) return 'July';
  if (week <= 9) return 'August';
  if (week <= 13) return 'September';
  if (week <= 17) return 'October';
  if (week <= 22) return 'November';
  if (week <= 26) return 'December';
  if (week <= 31) return 'January';
  if (week <= 35) return 'February';
  if (week <= 39) return 'March';
  if (week <= 44) return 'April';
  if (week <= 49) return 'May';
  return 'June';
}

export function isTransferWindowOpen(week: number, phase = 'REGULAR_SEASON'): boolean {
  if (phase !== 'REGULAR_SEASON') return false;
  return (week >= 1 && week <= 9) || (week >= 27 && week <= 31);
}

export function getNextTransferWindowLabel(week: number): string {
  if (week >= 10 && week <= 26) return 'January (Week 27)';
  if (week >= 32) return 'July (Week 1 next season)';
  return 'Open Now';
}

export function isTransferCooldownActive(
  season: number,
  week: number,
  cooldown?: { season: number; week: number }
): boolean {
  if (!cooldown) return false;
  return season < cooldown.season || (season === cooldown.season && week < cooldown.week);
}

export function getPositionalDepth(
  players: Record<string, Player>,
  club: Club | undefined,
  userPlayer: Player | undefined
): { depthRank: number; totalAtPosition: number; starterOvr: number; label: string } {
  if (!club || !userPlayer) {
    return { depthRank: 1, totalAtPosition: 1, starterOvr: userPlayer?.ovr ?? 65, label: '1st Choice' };
  }

  const squad = club.playerIds.map((id) => players[id]).filter(Boolean);
  const samePos = squad.filter((p) => p.position === userPlayer.position);
  const pool =
    samePos.length >= 2
      ? samePos
      : squad.filter((p) => getPositionGroup(p.position) === getPositionGroup(userPlayer.position));

  const sorted = [...pool].sort((a, b) => b.ovr - a.ovr || (a.isUser ? -1 : 1));
  const idx = sorted.findIndex((p) => p.id === userPlayer.id);
  const depthRank = idx >= 0 ? idx + 1 : 1;
  const starterOvr = sorted[0]?.ovr ?? userPlayer.ovr;
  const label =
    depthRank === 1
      ? '1st Choice'
      : depthRank === 2
      ? '2nd Choice'
      : depthRank === 3
      ? '3rd Choice'
      : `${depthRank}th Choice`;

  return {
    depthRank,
    totalAtPosition: Math.max(1, sorted.length),
    starterOvr,
    label,
  };
}
