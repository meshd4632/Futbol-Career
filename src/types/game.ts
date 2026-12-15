export type Position =
  | 'GK'
  | 'RB'
  | 'CB'
  | 'LB'
  | 'CDM'
  | 'RM'
  | 'CM'
  | 'LM'
  | 'CAM'
  | 'RW'
  | 'ST'
  | 'LW';

export type PositionGroup = 'GK' | 'DEF' | 'MID' | 'FWD';

export type Archetype =
  | 'Shot-Stopping'
  | 'Hybrid'
  | 'Ball-Playing'
  | 'Defensive'
  | 'Balanced'
  | 'Falseback'
  | 'Stopper'
  | 'Deep-Lying Playmaker'
  | 'Playmaker'
  | 'Winger'
  | 'Second Striker'
  | 'Finisher'
  | 'False 9';

export type SquadRole = 'Prospect' | 'Sporadic' | 'Rotation' | 'Important' | 'Crucial';

export type Formation = string;

export type TacticalMentality = 'Park the Bus' | 'Defensive' | 'Balanced' | 'Attacking' | 'High Pressure';

export type Playstyle =
  | 'Balanced'
  | 'Gegenpressing'
  | 'Tiki-Taka'
  | 'Wing Play'
  | 'Counter-Attack'
  | 'Long Ball';

export type UnitSystem = 'CUSTOMARY' | 'METRIC';

export type TrainingFocus =
  | 'Shot-Stopping'
  | 'Hybrid'
  | 'Ball-Playing'
  | 'Balanced'
  | 'Attacking'
  | 'Playmaking'
  | 'Defensive'
  | 'Physical';

export interface DetailedAttributes {
  // Pace
  acceleration: number;
  sprintSpeed: number;
  // Shooting
  finishing: number;
  shotPower: number;
  longShots: number;
  volleys: number;
  penalties: number;
  // Passing
  vision: number;
  crossing: number;
  shortPassing: number;
  longPassing: number;
  curve: number;
  // Dribbling
  agility: number;
  balance: number;
  reactions: number;
  ballControl: number;
  dribbling: number;
  // Defending
  interceptions: number;
  headingAccuracy: number;
  defensiveAwareness: number;
  standingTackle: number;
  slidingTackle: number;
  // Physical
  jumping: number;
  stamina: number;
  strength: number;
  aggression: number;
}

export interface PlayerAttributes {
  pac: number; // Pace
  sho: number; // Shooting (or Reflexes for GK)
  pas: number; // Passing (or Kicking for GK)
  dri: number; // Dribbling (or Handling for GK)
  def: number; // Defending (or Positioning for GK)
  phy: number; // Physicality
}

export interface PlayerSeasonStats {
  season: number;
  clubId: string;
  clubName: string;
  leagueName: string;
  appearances: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  avgRating: number;
  yellowCards: number;
  redCards: number;
  motmAwards: number;
}

export interface Player {
  id: string;
  name: string;
  nationality: string;
  age: number;
  heightCm: number;
  weightKg: number;
  position: Position;
  archetype: Archetype;
  playstyle?: Playstyle;
  trainingFocus?: TrainingFocus;
  ovr: number;
  pot: number;
  seasonStartOvr?: number;
  developmentRate?: number; // 0.7 (Slow) to 1.5 (Wonderkid)
  attributes: PlayerAttributes;
  detailed?: DetailedAttributes;
  clubId: string;
  wage: number; // weekly wage in $
  value: number; // market value in $
  contractYears: number;
  releaseClause?: number; // release clause in $ (undefined/0 = none)
  squadRole?: SquadRole;
  sellOnClausePct?: number;
  sellOnClubId?: string;
  signingBonus?: number;
  performanceBonus?: number;
  form: number; // 1-100
  stamina: number; // 1-100
  morale?: number; // 0-100
  injuredWeeks?: number;
  injuryLabel?: string;
  yellowCards?: number;
  suspendedMatches?: number;
  loanFromClubId?: string;
  loanWeeksRemaining?: number;
  loanBuyOptionFee?: number;
  transferListed?: boolean;
  seasonGoals: number;
  seasonAssists: number;
  seasonApps: number;
  seasonRatingSum: number;
  seasonMotm: number;
  isUser?: boolean;
}

export interface Club {
  id: string;
  name: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  leagueId: string; // 'tier-1' | 'tier-2' | 'tier-3' | 'euro-foreign'
  country: string;
  reputation: number; // 1-100
  attack: number; // 1-99
  midfield: number; // 1-99
  defense: number; // 1-99
  ovr: number;
  formation: Formation;
  mentality: TacticalMentality;
  playstyle?: Playstyle;
  stadium: string;
  stadiumCapacity?: number;
  stadiumTier?: number;
  popularity?: number; // 1-100
  budget: number;
  playerIds: string[];
}

export interface StandingRow {
  clubId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  pts: number;
  form: ('W' | 'D' | 'L')[];
}

export type CompetitionType = 'LEAGUE' | 'DOMESTIC_CUP' | 'CONTINENTAL_CUP' | 'INTERNATIONAL' | 'WORLD_CUP' | 'CLUB_WORLD_CUP' | 'PRESEASON';

export interface FixtureMatchStats {
  homePossession: number;
  awayPossession: number;
  homeShots: number;
  awayShots: number;
  homeShotsOnTarget: number;
  awayShotsOnTarget: number;
  homeXg: number;
  awayXg: number;
  motmPlayerName?: string;
  motmRating?: number;
}

export interface Fixture {
  id: string;
  competitionType: CompetitionType;
  competitionId: string;
  competitionName: string;
  round: number;
  roundLabel: string;
  week: number;
  day?: number; // 1..365 (July 1 -> June 30)
  tieId?: string;
  leg?: 1 | 2;
  firstLegHomeGoals?: number;
  firstLegAwayGoals?: number;
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeGoals?: number;
  awayGoals?: number;
  penaltyWinnerId?: string; // for knockout ties
  goalScorers?: { playerId: string; playerName: string; clubId: string; minute: number }[];
  matchStats?: FixtureMatchStats;
}

export interface League {
  id: string;
  name: string;
  shortName: string;
  country: string;
  tier: 1 | 2 | 3 | 4 | 5;
  clubIds: string[];
  standings: StandingRow[];
  fixtures: Fixture[];
  promotionSpots: number;
  playoffSpots: number; // simplified: top 2 auto + 3rd-4th? Or top 3 up, bottom 3 down for clarity
  relegationSpots: number;
}

export interface CupCompetition {
  id: string;
  name: string;
  country?: string;
  type: 'DOMESTIC_CUP' | 'CONTINENTAL_CUP' | 'WORLD_CUP' | 'CLUB_WORLD_CUP';
  currentRound: number;
  rounds: {
    roundNumber: number;
    label: string;
    fixtures: Fixture[];
  }[];
  // For Continental Cup 36-team UEFA-style League Phase
  leaguePhase?: {
    clubIds: string[];
    standings: StandingRow[];
    fixtures: Fixture[];
  };
  // Legacy group stage (optional)
  groups?: {
    name: string;
    clubIds: string[];
    standings: StandingRow[];
    fixtures: Fixture[];
  }[];
  championId?: string;
}

export interface TransferOffer {
  id: string;
  fromClubId: string;
  type: 'TRANSFER' | 'LOAN';
  fee: number;
  offeredWage: number;
  contractYears: number;
  squadRole: SquadRole;
  releaseClause?: number; // undefined or 0 = no release clause
  patience?: number; // 0-100 club negotiation patience
  negotiationRounds?: number;
  negotiationStatus?: 'OPEN' | 'COUNTERED' | 'ACCEPTED' | 'WALKED_AWAY';
  lastResponse?: string;
  expiresWeek: number;
  message: string;
}

export interface NewsItem {
  id: string;
  week: number;
  season: number;
  category: 'MATCH' | 'TRANSFER' | 'AWARD' | 'CAREER' | 'CUP';
  headline: string;
  body: string;
}

export interface CareerTrophy {
  season: number;
  name: string;
  clubName: string;
}

export interface InterviewOption {
  id: string;
  label: string;
  tone: 'Humble' | 'Confident' | 'Fiery';
  trustDelta: number;
  moraleDelta: number;
  popDelta: number;
  reply: string;
}

export interface PendingInterview {
  id: string;
  question: string;
  context: string;
  options: InterviewOption[];
}

export type CareerMode = 'PLAYER' | 'MANAGER';

export type MatchIntensity = 'CONSERVE' | 'BALANCED' | 'ALL_OUT';

export interface ManagerSeasonHistory {
  season: number;
  clubName: string;
  leagueName: string;
  position: number;
  won: number;
  drawn: number;
  lost: number;
  pts: number;
}

export interface ManagerJobOffer {
  id: string;
  type: 'CLUB' | 'INTERNATIONAL';
  targetId: string;
  targetName: string;
  country: string;
  leagueName?: string;
  reputation: number;
  offeredBudget: number;
  message: string;
  expiresWeek: number;
}

export interface YouthScout {
  id: string;
  name: string;
  nationality: string;
  experienceStars: 1 | 2 | 3 | 4 | 5;
  judgementStars: 1 | 2 | 3 | 4 | 5;
  hireCost: number;
  weeklyWage: number; // non-negotiable weekly contract fee
  assignedCountry?: string;
  lastReportMonth?: string;
  missionDurationMonths?: number;
  monthsRemaining?: number;
  focusPosition?: string;
  focusPlaystyle?: Playstyle | 'ANY';
  focusArchetype?: Archetype | 'ANY';
}

export interface Coach {
  id: string;
  name: string;
  nationality: string;
  playstyle: Playstyle;
  gkStars: 1 | 2 | 3 | 4 | 5;
  defStars: 1 | 2 | 3 | 4 | 5;
  midStars: 1 | 2 | 3 | 4 | 5;
  attStars: 1 | 2 | 3 | 4 | 5;
  hireCost: number;
  weeklyWage: number;
}

export interface IncomingTransferOffer {
  id: string;
  playerId: string;
  buyingClubId: string;
  offerType?: 'TRANSFER' | 'LOAN';
  offerFee: number;
  isReleaseClause: boolean;
  expiresWeek: number;
  sellOnPct?: number;
  patience?: number;
  maxFee?: number;
}

export interface ManagerPressPrompt {
  id: string;
  context: string;
  question: string;
  options: {
    id: string;
    label: string;
    boardDelta: number;
    popularityDelta: number;
    moraleDelta: number;
  }[];
}

export interface ManagerNotification {
  id: string;
  week: number;
  season: number;
  category:
    | 'CONTRACT'
    | 'SCOUT_REPORT'
    | 'SCOUT_FINISHED'
    | 'FINANCE'
    | 'JOB'
    | 'CLUB'
    | 'INJURY'
    | 'OFFER'
    | 'MORALE';
  title: string;
  body: string;
}

export interface BoardObjective {
  leagueTargetPos: number;
  label: string;
  rewardBudget: number;
  rewardRep: number;
}

export interface ClubAwardWinner {
  season: number;
  clubName: string;
  playerOfSeason: string;
  goldenBoot: string;
  playmaker: string;
  youngPlayer: string;
}

export type PreseasonTourRegion = 'EUROPE' | 'NORTH_AMERICA' | 'ASIA';

export interface TacticalPreset {
  id: string;
  name: string;
  formation: Formation;
  mentality: TacticalMentality;
  playstyle: Playstyle;
}

export interface WorldRecords {
  topSeasonGoals?: { playerName: string; clubName: string; goals: number; season: number };
  biggestWin?: { winnerName: string; loserName: string; score: string; margin: number; season: number };
  longestUnbeatenStreak?: { clubName: string; streak: number; season: number };
  youngestScorer?: { playerName: string; clubName: string; age: number; season: number };
}

export interface HeadToHeadRecord {
  clubAId: string;
  clubBId: string;
  aWins: number;
  bWins: number;
  draws: number;
  aGoals: number;
  bGoals: number;
  lastScore?: string;
  lastWinnerId?: string | 'DRAW';
  lastSeason?: number;
}

export interface ClubAllTimePlayerStat {
  playerId: string;
  playerName: string;
  goals: number;
  assists: number;
  apps: number;
}

export interface ClubRecords {
  topScorer?: ClubAllTimePlayerStat;
  mostApps?: ClubAllTimePlayerStat;
  topAssister?: ClubAllTimePlayerStat;
  biggestWin?: { opponentName: string; score: string; margin: number; season: number };
  playerTotals?: Record<string, ClubAllTimePlayerStat>;
}

export interface ManagerCareerState {
  clubId: string;
  managerName: string;
  managerNationality: string;
  managerReputation?: number; // 1-100
  boardConfidence: number; // 0-100
  internationalTeamId?: string;
  jobOffers?: ManagerJobOffer[];
  incomingOffers?: IncomingTransferOffer[];
  trophies: CareerTrophy[];
  history: ManagerSeasonHistory[];
  careerWins?: number;
  careerDraws?: number;
  careerLosses?: number;
  biggestSigningFee?: number;
  biggestSigningPlayer?: string;
  biggestSaleFee?: number;
  biggestSalePlayer?: string;
  youthProspects: Player[];
  youthScoutReports?: Player[];
  shortlistPlayerIds?: string[];
  youthScouts?: YouthScout[];
  availableScouts?: YouthScout[];
  notifications?: ManagerNotification[];
  pendingPress?: ManagerPressPrompt | null;
  coaches?: Coach[];
  availableCoaches?: Coach[];
  scoutedThisSeason: boolean;
  startingXiIds?: string[];
  seasonTicketRevenue?: number;
  seasonMerchRevenue?: number;
  seasonWageExpense?: number;
  seasonScoutWageExpense?: number;
  seasonCoachWageExpense?: number;
  seasonStadiumMaintenance?: number;
  seasonPrizeMoney?: number;
  seasonStadiumSpend?: number;
  merchSpikeWeeks?: number;
  boardObjective?: BoardObjective;
  clubAwardsHistory?: ClubAwardWinner[];
  captainId?: string;
  penaltyTakerId?: string;
  freeKickTakerId?: string;
  cornerTakerId?: string;
  tacticalPresets?: TacticalPreset[];
  preseasonTourPickedSeason?: number;
  preseasonTourRegion?: PreseasonTourRegion;
  preseasonTourPrize?: number;
  currentUnbeatenStreak?: number;
  midSeasonReviewedSeason?: number;
  negotiationCooldowns?: Record<string, number>;
  isSacked?: boolean;
  preContracts?: {
    playerId: string;
    toClubId: string;
    wage: number;
    contractYears: number;
    squadRole: SquadRole;
  }[];
}

export interface PlayerCareerState {
  playerId: string;
  squadRole: SquadRole;
  managerTrust: number; // 0-100
  morale: number; // 0-100
  fanPopularity: number; // 0-100
  xp: number;
  xpToNext: number;
  skillPoints: number;
  trainedThisWeek: boolean;
  transferRequested: boolean;
  loanRequested: boolean;
  recentRatings?: number[];
  pendingOffers: TransferOffer[];
  agreedTransfer?: TransferOffer;
  transferCooldownUntil?: { season: number; week: number };
  history: PlayerSeasonStats[];
  trophies: CareerTrophy[];
  careerGoals: number;
  careerAssists: number;
  careerApps: number;
  bankBalance?: number;
  ownedItems?: string[];
  peakOvr?: number;
  awards?: CareerTrophy[];
  seasonYellowCards?: number;
  suspendedMatches?: number;
  injuredWeeks?: number;
  injuryLabel?: string;
  pendingInterview?: PendingInterview | null;
  retired?: boolean;
  activeSponsorId?: string;
  activeSponsorIds?: string[];
  rivalPlayerId?: string;
  stockPrices?: Record<string, number>;
  stockPrevPrices?: Record<string, number>;
  stockHoldings?: Record<string, number>;
  stockCostBasis?: Record<string, number>;
  intlCaps?: number;
  intlGoals?: number;
  intlAssists?: number;
  intlCalledUp?: boolean;
  seasonsAtClub?: number;
  achievedMilestones?: string[];
  records?: {
    mostGoalsInSeason: number;
    mostAssistsInSeason: number;
    bestMatchRating: number;
    hatTricks: number;
    currentScoringStreak: number;
    bestScoringStreak: number;
  };
}

export interface WorldState {
  season: number;
  currentWeek: number;
  totalWeeks: number;
  currentDay?: number; // 1..365
  totalDays?: number; // 365
  phase: 'REGULAR_SEASON' | 'END_OF_SEASON' | 'OFFSEASON_TRANSFERS';
  clubs: Record<string, Club>;
  players: Record<string, Player>;
  leagues: League[];
  domesticCup: CupCompetition;
  domesticCups?: CupCompetition[];
  continentalCup: CupCompetition;
  continentalCups?: CupCompetition[];
  internationalFixtures?: Fixture[];
  worldCup?: CupCompetition;
  clubWorldCup?: CupCompetition;
  preseasonFixtures?: Fixture[];
  mode?: CareerMode;
  career: PlayerCareerState;
  managerCareer?: ManagerCareerState;
  news: NewsItem[];
  records?: WorldRecords;
  headToHead?: Record<string, HeadToHeadRecord>;
  clubRecords?: Record<string, ClubRecords>;
  lastMatchReport?: Fixture;
  preseasonTournamentAwardedSeason?: number;
  lastSeasonSummary?: {
    season: number;
    championsByTier: { leagueName: string; clubName: string }[];
    promoted: { clubName: string; toLeague: string }[];
    relegated: { clubName: string; toLeague: string }[];
    domesticCupWinner: string;
    continentalCupWinner: string;
    worldCupWinner?: string;
    clubWorldCupWinner?: string;
    goldenBoot: { playerName: string; clubName: string; goals: number };
    playerOfTheYear: { playerName: string; clubName: string; ovr: number };
    playmakerAward?: { playerName: string; clubName: string; assists: number };
    youngPlayerAward?: { playerName: string; clubName: string; ovr: number };
    goldenGlove?: { playerName: string; clubName: string; ovr: number; cleanSheets: number };
    leagueBestXi?: {
      leagueName: string;
      players: {
        position: string;
        playerName: string;
        clubName: string;
        ovr: number;
        avgRating: number;
      }[];
    };
    userAwardsWon?: string[];
  };
}

// Live Match Engine Types
export type MatchEventType =
  | 'KICKOFF'
  | 'CHANCE'
  | 'GOAL'
  | 'SAVE'
  | 'MISS'
  | 'TACKLE'
  | 'CARD_YELLOW'
  | 'CARD_RED'
  | 'SUB'
  | 'HALFTIME'
  | 'FULLTIME'
  | 'COMMENTARY';

export interface MatchEvent {
  id: string;
  minute: number;
  type: MatchEventType;
  teamId?: string;
  playerId?: string;
  text: string;
  highlight?: boolean;
}

export interface KeyMomentChoice {
  id: string;
  label: string;
  description: string;
  statUsed: keyof PlayerAttributes;
  difficulty: number; // 1-100
  riskLevel: 'Safe' | 'Balanced' | 'High Risk';
}

export interface KeyMomentPrompt {
  id: string;
  minute: number;
  title: string;
  situation: string;
  category: 'ATTACK' | 'PASS' | 'DEFENSE' | 'SET_PIECE';
  choices: KeyMomentChoice[];
}

export interface UserMatchPerformance {
  started: boolean;
  onPitch: boolean;
  minutesPlayed: number;
  goals: number;
  assists: number;
  shots: number;
  shotsOnTarget: number;
  keyPasses: number;
  tackles: number;
  saves: number;
  rating: number; // 4.0 - 10.0
  stamina: number; // 0 - 100
  yellowCards: number;
  redCard: boolean;
}

export interface LiveMatchState {
  fixture: Fixture;
  homeClub: Club;
  awayClub: Club;
  userTeamSide: 'HOME' | 'AWAY';
  minute: number;
  status: 'PRE_MATCH' | 'FIRST_HALF' | 'HALFTIME' | 'SECOND_HALF' | 'FINISHED';
  homeGoals: number;
  awayGoals: number;
  homePossession: number;
  homeShots: number;
  awayShots: number;
  homeShotsOnTarget: number;
  awayShotsOnTarget: number;
  homeXG: number;
  awayXG: number;
  momentum: number; // -100 (away) to +100 (home)
  events: MatchEvent[];
  pendingKeyMoment: KeyMomentPrompt | null;
  userPerf: UserMatchPerformance;
  intensity?: MatchIntensity;
  isDerby?: boolean;
  derbyLabel?: string;
  managerOnPitchIds?: string[];
  managerBenchIds?: string[];
  managerSubbedOffIds?: string[];
  managerStamina?: Record<string, number>;
  managerSubsUsed?: number;
  lastShoutMinute?: number;
  lastShoutLabel?: string;
  teamTalkUsedPreMatch?: boolean;
  teamTalkUsedHalftime?: boolean;
}
