import React, { useState } from 'react';
import type { Archetype, Fixture, Playstyle, Position, PositionGroup, SquadRole, TacticalMentality, TrainingFocus, WorldState } from '../types/game';
import { FORMATIONS, MENTALITIES, PLAYSTYLES } from '../data/worldGenerator';
import { RECOGNIZED_NATIONALITIES } from '../data/nationalities';
import { getDerbyInfo } from '../data/careerExtras';
import {
  type TransferNegotiationSession,
  ALL_ARCHETYPES,
  ALL_POSITIONS,
  SQUAD_ROLES,
  STADIUM_TIERS,
  YOUTH_ACADEMY_SIGNING_FEE,
  acceptIncomingOffer,
  acceptManagerJobOffer,
  answerManagerPress,
  applyForClubJob,
  applyTacticalPreset,
  autoPickBestXi,
  autoRotateTiredXi,
  buildOrUpgradeStadium,
  clearManagerNotifications,
  counterIncomingOffer,
  declineIncomingOffer,
  declineManagerJobOffer,
  deleteTacticalPreset,
  dismissManagerNotification,
  dismissScoutReport,
  exerciseLoanBuyOption,
  fireCoach,
  fireYouthScout,
  generateCoachMarket,
  generateManagerJobOffers,
  generateScoutMarket,
  getClubFinancesBreakdown,
  getClubStaffLimit,
  getDefaultTrainingFocus,
  getDressingRoomAtmosphere,
  getFormationFitSummary,
  getOpponentScoutingBrief,
  getPreseasonToursForWorld,
  getScoutingMissionCost,
  getTrainingFocusDescription,
  getTrainingFocusOptions,
  getYouthAcademyCapacity,
  hireCoach,
  hireYouthScout,
  isPlayerFreeTransferEligible,
  loanInPlayer,
  loanOutSquadPlayer,
  recallLoanedPlayer,
  recallYouthScout,
  refreshCoachMarket,
  refreshScoutMarket,
  releaseYouthProspect,
  saveTacticalPreset,
  selectPreseasonTour,
  sendScoutToCountry,
  setClubCaptain,
  setClubTactics,
  setPlayerTrainingPlan,
  setSetPieceTakers,
  signPreContract,
  signProspectToYouthAcademy,
  signTransferTarget,
  startContractRenewalNegotiation,
  startTransferNegotiation,
  startYouthPromotionNegotiation,
  submitClubOffer,
  submitPlayerOffer,
  toggleStartingXi,
  toggleTransferListPlayer,
  toggleTransferShortlist,
} from '../engine/managerEngine';
import {
  calculateOvr,
  clamp,
  formatMoney,
  formatShortSeasonDate,
  getDayFromWeek,
  getNextTransferWindowLabelFromDay,
  getPositionGroup,
  getSeasonMonthFromDay,
  isDeadlineDay,
  isTransferWindowOpenOnDay,
} from '../utils/helpers';
import { ClubBadge } from './ClubBadge';
import { PitchFormationView } from './PitchFormationView';
import {
  ArrowRightLeft,
  Bell,
  Briefcase,
  CalendarClock,
  Check,
  FastForward,
  Flame,
  Globe,
  Landmark,
  Newspaper,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Trash2,
  Trophy,
  UserPlus,
  X,
} from 'lucide-react';

export type ManagerTab = 'HUB' | 'TACTICS' | 'TRANSFERS' | 'ACADEMY' | 'FINANCES' | 'NOTIFICATIONS';
type MgrSquadSortKey =
  | 'xi'
  | 'position'
  | 'name'
  | 'age'
  | 'ovr'
  | 'pot'
  | 'wage'
  | 'contractYears'
  | 'goalsAssists'
  | 'avgRating'
  | 'stamina';

type MarketSortKey = 'name' | 'club' | 'position' | 'age' | 'ovr' | 'pot' | 'fee' | 'wage';

const POSITION_ORDER: Record<string, number> = {
  GK: 1, RB: 2, CB: 3, LB: 4, CDM: 5, RM: 6, CM: 7, LM: 8, CAM: 9, RW: 10, ST: 11, LW: 12,
};

interface ManagerDashboardProps {
  world: WorldState;
  tab: ManagerTab;
  nextFixture: Fixture | null;
  upcomingFixture?: Fixture | null;
  onUpdateWorld: (next: WorldState) => void;
  onPlayLiveMatch: () => void;
  onQuickSimWeek: () => void;
  onSimToNextMatch?: () => void;
  onSelectTab?: (tab: ManagerTab) => void;
}

export const ManagerDashboard: React.FC<ManagerDashboardProps> = ({
  world,
  tab,
  nextFixture,
  upcomingFixture,
  onUpdateWorld,
  onPlayLiveMatch,
  onQuickSimWeek,
  onSimToNextMatch,
  onSelectTab,
}) => {
  const mgr = world.managerCareer!;
  const club = world.clubs[mgr.clubId];
  const staffLimit = getClubStaffLimit(club, world.leagues);
  const league = world.leagues.find((l) => l.clubIds.includes(club.id));
  const standingIdx = league?.standings.findIndex((s) => s.clubId === club.id) ?? -1;
  const leaguePos = standingIdx >= 0 ? standingIdx + 1 : 1;

  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [posFilter, setPosFilter] = useState<string>('ALL');
  const [ageFilter, setAgeFilter] = useState<'ALL' | 'U18' | '19-22' | '23-27' | '28-32' | '33+'>('ALL');
  const [leagueFilter, setLeagueFilter] = useState<string>('ALL');
  const [freeOnly, setFreeOnly] = useState(false);
  const [expiringOnly, setExpiringOnly] = useState(false);
  const [sortKey, setSortKey] = useState<MgrSquadSortKey>('ovr');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [marketSortKey, setMarketSortKey] = useState<MarketSortKey>('ovr');
  const [marketSortDir, setMarketSortDir] = useState<'asc' | 'desc'>('desc');
  const [scoutCountrySelection, setScoutCountrySelection] = useState<Record<string, string>>({});
  const [scoutDurationSelection, setScoutDurationSelection] = useState<Record<string, number>>({});
  const [scoutPosFocusSelection, setScoutPosFocusSelection] = useState<Record<string, string>>({});
  const [scoutPlaystyleSelection, setScoutPlaystyleSelection] = useState<
    Record<string, Playstyle | 'ANY'>
  >({});
  const [scoutArchetypeSelection, setScoutArchetypeSelection] = useState<
    Record<string, Archetype | 'ANY'>
  >({});
  const [editingPlanPlayerId, setEditingPlanPlayerId] = useState<string | null>(null);
  const [presetNameInput, setPresetNameInput] = useState('');
  const [compareIds, setCompareIds] = useState<[string, string]>(['', '']);
  const [planPosition, setPlanPosition] = useState<Position>('CM');
  const [planFocus, setPlanFocus] = useState<TrainingFocus>('Balanced');
  const [negSession, setNegSession] = useState<TransferNegotiationSession | null>(null);
  const [offerFee, setOfferFee] = useState<number>(0);
  const [offerSellOn, setOfferSellOn] = useState<number>(0);
  const [offerSwapId, setOfferSwapId] = useState<string>('');
  const [offerRole, setOfferRole] = useState<SquadRole>('Rotation');
  const [offerWage, setOfferWage] = useState<number>(0);
  const [offerYears, setOfferYears] = useState<number>(3);
  const [offerReleaseClause, setOfferReleaseClause] = useState<number>(0);
  const [offerSigningBonus, setOfferSigningBonus] = useState<number>(0);
  const [offerPerfBonus, setOfferPerfBonus] = useState<number>(0);
  const [clubBrowseLeague, setClubBrowseLeague] = useState<string>('ALL');
  const [clubBrowseSearch, setClubBrowseSearch] = useState<string>('');
  const [showCoachMarket, setShowCoachMarket] = useState<boolean>(false);
  const [counterOfferId, setCounterOfferId] = useState<string | null>(null);
  const [counterFee, setCounterFee] = useState<number>(0);
  const [counterSellOn, setCounterSellOn] = useState<number>(0);
  const [compareVsStarter, setCompareVsStarter] = useState<boolean>(false);

  const renderStars = (n: number) => '★'.repeat(Math.max(1, n));

  const handleSort = (key: MgrSquadSortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'position' || key === 'name' ? 'asc' : 'desc');
    }
  };

  const handleMarketSort = (key: MarketSortKey) => {
    if (marketSortKey === key) {
      setMarketSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setMarketSortKey(key);
      setMarketSortDir(key === 'name' || key === 'club' || key === 'position' ? 'asc' : 'desc');
    }
  };

  const currentDay = world.currentDay ?? getDayFromWeek(world.currentWeek);
  const windowOpen = isTransferWindowOpenOnDay(currentDay, world.phase);
  const currentMonth = getSeasonMonthFromDay(currentDay);
  const nextWindowLabel = getNextTransferWindowLabelFromDay(currentDay);

  const rawSquad = club.playerIds.map((id) => world.players[id]).filter(Boolean);
  const defaultXi = [...rawSquad].sort((a, b) => b.ovr - a.ovr).slice(0, 11).map((p) => p.id);
  const xiIds = mgr.startingXiIds ?? defaultXi;
  const xiSet = new Set(xiIds);
  const fitSummary = getFormationFitSummary(club, xiIds, world.players);
  const outOfPosSet = new Set(fitSummary.outOfPositionIds);
  const squad = [...rawSquad].sort((a, b) => {
    const dir = sortDir === 'asc' ? 1 : -1;
    if (sortKey === 'xi') {
      return ((xiSet.has(a.id) ? 1 : 0) - (xiSet.has(b.id) ? 1 : 0)) * dir;
    }
    if (sortKey === 'position') {
      return ((POSITION_ORDER[a.position] ?? 99) - (POSITION_ORDER[b.position] ?? 99)) * dir;
    }
    if (sortKey === 'name') {
      return a.name.localeCompare(b.name) * dir;
    }
    if (sortKey === 'goalsAssists') {
      return (a.seasonGoals + a.seasonAssists - (b.seasonGoals + b.seasonAssists)) * dir;
    }
    if (sortKey === 'avgRating') {
      const aRat = a.seasonApps > 0 ? a.seasonRatingSum / a.seasonApps : 0;
      const bRat = b.seasonApps > 0 ? b.seasonRatingSum / b.seasonApps : 0;
      return (aRat - bRat) * dir;
    }
    return (a[sortKey] - b[sortKey]) * dir;
  });

  const marketTargets = Object.values(world.players)
    .filter((p) => {
      if (p.clubId === club.id) return false;
      if (posFilter !== 'ALL') {
        if (posFilter.startsWith('GROUP:')) {
          const grp = posFilter.replace('GROUP:', '') as PositionGroup;
          if (getPositionGroup(p.position) !== grp) return false;
        } else if (p.position !== posFilter) {
          return false;
        }
      }
      if (ageFilter !== 'ALL') {
        if (ageFilter === 'U18' && p.age > 18) return false;
        if (ageFilter === '19-22' && (p.age < 19 || p.age > 22)) return false;
        if (ageFilter === '23-27' && (p.age < 23 || p.age > 27)) return false;
        if (ageFilter === '28-32' && (p.age < 28 || p.age > 32)) return false;
        if (ageFilter === '33+' && p.age < 33) return false;
      }
      if (leagueFilter !== 'ALL') {
        const pClub = world.clubs[p.clubId];
        if (!pClub || pClub.leagueId !== leagueFilter) return false;
      }
      if (freeOnly && !isPlayerFreeTransferEligible(p, world.currentWeek)) return false;
      if (expiringOnly && p.contractYears > 1) return false;
      if (searchQuery.trim() && !p.name.toLowerCase().includes(searchQuery.trim().toLowerCase())) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      const dir = marketSortDir === 'asc' ? 1 : -1;
      if (marketSortKey === 'name') {
        return a.name.localeCompare(b.name) * dir;
      }
      if (marketSortKey === 'club') {
        const aClub = world.clubs[a.clubId]?.name ?? '';
        const bClub = world.clubs[b.clubId]?.name ?? '';
        return aClub.localeCompare(bClub) * dir;
      }
      if (marketSortKey === 'position') {
        return ((POSITION_ORDER[a.position] ?? 99) - (POSITION_ORDER[b.position] ?? 99)) * dir;
      }
      if (marketSortKey === 'fee') {
        const aFee = isPlayerFreeTransferEligible(a, world.currentWeek) ? 0 : a.value;
        const bFee = isPlayerFreeTransferEligible(b, world.currentWeek) ? 0 : b.value;
        return (aFee - bFee) * dir;
      }
      return (a[marketSortKey] - b[marketSortKey]) * dir;
    })
    .slice(0, 30);

  return (
    <div className="space-y-5">
      {feedback && (
        <div
          className={`rounded-xl border px-4 py-2.5 flex items-center justify-between text-xs ${
            feedback.ok
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
              : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            onClick={() => setFeedback(null)}
            className="text-slate-400 hover:text-white font-bold ml-3 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {mgr.isSacked && (
        <div className="rounded-2xl border border-rose-500/50 bg-rose-500/15 p-4 text-xs text-rose-200">
          <div className="font-black text-sm text-rose-300">
            SACKED BY THE BOARD ({club.name})
          </div>
          <p className="mt-1">
            Your Board Confidence dropped below 20% following a disappointing season. Use{' '}
            <strong>Choose a Club to Manage</strong> below to take over an available club and rebuild your reputation!
          </p>
        </div>
      )}

      {/* HUB */}
      {tab === 'HUB' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
              <div className="flex items-center gap-3">
                <ClubBadge club={club} size="lg" />
                <div>
                  <div className="text-xs font-bold uppercase text-sky-400">Manager Mode</div>
                  <div className="text-xl font-black text-white">{club.name}</div>
                  <div className="text-xs text-slate-400">
                    Mgr. {mgr.managerName} • {league?.name} (#{leaguePos})
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="p-2 rounded-xl bg-slate-950/70">
                  <div className="text-lg font-black text-emerald-400">{club.ovr}</div>
                  <div className="text-[10px] text-slate-400">OVR</div>
                </div>
                <div className="p-2 rounded-xl bg-slate-950/70">
                  <div className="text-lg font-black text-white">{club.attack}</div>
                  <div className="text-[10px] text-slate-400">ATT</div>
                </div>
                <div className="p-2 rounded-xl bg-slate-950/70">
                  <div className="text-lg font-black text-white">{club.midfield}</div>
                  <div className="text-[10px] text-slate-400">MID</div>
                </div>
                <div className="p-2 rounded-xl bg-slate-950/70">
                  <div className="text-lg font-black text-white">{club.defense}</div>
                  <div className="text-[10px] text-slate-400">DEF</div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                <div className="text-[11px] font-bold uppercase text-emerald-300">BUDGET</div>
                <div className="text-2xl font-black text-white">{formatMoney(club.budget)}</div>
                <div className="text-[11px] text-slate-300 mt-0.5">
                  Tactics: <strong>{club.formation}</strong> • <strong>{club.mentality}</strong> •{' '}
                  <strong>{club.playstyle ?? 'Balanced'}</strong>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-400">
                      Manager Reputation (
                      {(mgr.managerReputation ?? 40) >= 80
                        ? 'Elite'
                        : (mgr.managerReputation ?? 40) >= 65
                        ? 'Proven'
                        : (mgr.managerReputation ?? 40) >= 45
                        ? 'Regional'
                        : 'Unproven'}
                      )
                    </span>
                    <span className="font-bold text-amber-300">{mgr.managerReputation ?? 40}/100</span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-amber-400"
                      style={{ width: `${mgr.managerReputation ?? 40}%` }}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-400">Board Confidence</span>
                    <span className="font-bold text-sky-400">{mgr.boardConfidence}%</span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-sky-400"
                      style={{ width: `${mgr.boardConfidence}%` }}
                    />
                  </div>
                </div>

                {mgr.boardObjective && (
                  <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[10px] font-bold uppercase text-amber-300">
                        Board Season Objective
                      </div>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                          leaguePos <= mgr.boardObjective.leagueTargetPos
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        #{leaguePos} • {leaguePos <= mgr.boardObjective.leagueTargetPos ? 'On Track' : 'At Risk'}
                      </span>
                    </div>
                    <div className="font-extrabold text-white mt-0.5">
                      {mgr.boardObjective.label}
                    </div>
                    <div className="text-[10px] text-slate-300 mt-0.5">
                      Reward: +{formatMoney(mgr.boardObjective.rewardBudget)} &amp; +
                      {mgr.boardObjective.rewardRep} Rep
                      {mgr.midSeasonReviewedSeason === world.season && ' • Mid-Season Reviewed'}
                    </div>
                  </div>
                )}

                {mgr.internationalTeamId && world.clubs[mgr.internationalTeamId] && (
                  <div className="p-2.5 rounded-xl bg-sky-500/10 border border-sky-500/30 text-xs flex items-center gap-2">
                    <Globe className="w-4 h-4 text-sky-400 shrink-0" />
                    <div>
                      <div className="text-[10px] font-bold uppercase text-sky-300">National Team</div>
                      <div className="font-extrabold text-white">
                        {world.clubs[mgr.internationalTeamId].name}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Manager Career Record & Trophy Cabinet */}
            {(() => {
              const w = mgr.careerWins ?? 0;
              const d = mgr.careerDraws ?? 0;
              const l = mgr.careerLosses ?? 0;
              const total = w + d + l;
              const winPct = total > 0 ? Math.round((w / total) * 100) : 0;
              return (
                <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                    <Trophy className="w-4 h-4 text-amber-400" /> Career Record &amp; Trophy Room
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-center text-xs">
                    <div className="p-2 rounded-xl bg-slate-950/70">
                      <div className="font-black text-emerald-400 text-base">{w}</div>
                      <div className="text-[10px] text-slate-400">WINS</div>
                    </div>
                    <div className="p-2 rounded-xl bg-slate-950/70">
                      <div className="font-black text-slate-200 text-base">{d}</div>
                      <div className="text-[10px] text-slate-400">DRAWS</div>
                    </div>
                    <div className="p-2 rounded-xl bg-slate-950/70">
                      <div className="font-black text-rose-400 text-base">{l}</div>
                      <div className="text-[10px] text-slate-400">LOSSES</div>
                    </div>
                    <div className="p-2 rounded-xl bg-slate-950/70">
                      <div className="font-black text-amber-300 text-base">{winPct}%</div>
                      <div className="text-[10px] text-slate-400">WIN %</div>
                    </div>
                  </div>

                  {(mgr.biggestSigningPlayer || mgr.biggestSalePlayer) && (
                    <div className="space-y-1 text-[11px] pt-1 border-t border-slate-800/80">
                      {mgr.biggestSigningPlayer && (
                        <div className="flex justify-between text-slate-300">
                          <span>Record Signing:</span>
                          <span className="font-bold text-white">
                            {mgr.biggestSigningPlayer} ({formatMoney(mgr.biggestSigningFee ?? 0)})
                          </span>
                        </div>
                      )}
                      {mgr.biggestSalePlayer && (
                        <div className="flex justify-between text-slate-300">
                          <span>Record Sale:</span>
                          <span className="font-bold text-emerald-300">
                            {mgr.biggestSalePlayer} ({formatMoney(mgr.biggestSaleFee ?? 0)})
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {mgr.history.length > 0 && (
                    <div className="space-y-1.5 text-[11px] pt-2 border-t border-slate-800/80">
                      <div className="flex items-center justify-between">
                        <div className="text-[10px] font-bold uppercase text-slate-400">
                          Career Timeline ({mgr.history.length} Seasons)
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {mgr.careerWins ?? 0}W-{mgr.careerDraws ?? 0}D-{mgr.careerLosses ?? 0}L
                        </div>
                      </div>
                      <div className="max-h-36 overflow-y-auto space-y-1 pr-1">
                        {[...mgr.history].reverse().map((h) => (
                          <div
                            key={`${h.season}-${h.clubName}`}
                            className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-slate-950/60 border border-slate-800/80 text-slate-300"
                          >
                            <div className="min-w-0 truncate">
                              <span className="text-amber-300 font-bold">S{h.season}</span>{' '}
                              <span className="font-semibold text-white">{h.clubName}</span>{' '}
                              <span className="text-[10px] text-slate-400">({h.leagueName})</span>
                            </div>
                            <span className="font-bold text-emerald-300 shrink-0">
                              #{h.position} • {h.won}W-{h.drawn}D-{h.lost}L ({h.pts} pts)
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="pt-1 border-t border-slate-800/80">
                    <div className="text-[10px] uppercase tracking-wider text-slate-400 mb-1.5">
                      Trophies Won ({mgr.trophies.length})
                    </div>
                    {mgr.trophies.length === 0 ? (
                      <p className="text-[11px] text-slate-500">No silverware lifted yet.</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {mgr.trophies.map((t, idx) => (
                          <span
                            key={`${t.season}-${t.name}-${idx}`}
                            className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px] font-bold"
                          >
                            🏆 S{t.season} {t.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {(mgr.clubAwardsHistory ?? []).length > 0 && (() => {
                    const latest = mgr.clubAwardsHistory![0];
                    return (
                      <div className="pt-2 border-t border-slate-800/80 space-y-1 text-[11px]">
                        <div className="text-[10px] uppercase tracking-wider text-slate-400">
                          Season {latest.season} Club Awards ({latest.clubName})
                        </div>
                        <div className="flex justify-between text-slate-300">
                          <span>Player of Season:</span>
                          <span className="font-bold text-white">{latest.playerOfSeason}</span>
                        </div>
                        <div className="flex justify-between text-slate-300">
                          <span>Golden Boot:</span>
                          <span className="font-bold text-emerald-300">{latest.goldenBoot}</span>
                        </div>
                        <div className="flex justify-between text-slate-300">
                          <span>Playmaker:</span>
                          <span className="font-bold text-sky-300">{latest.playmaker}</span>
                        </div>
                        <div className="flex justify-between text-slate-300">
                          <span>Young Player:</span>
                          <span className="font-bold text-amber-300">{latest.youngPlayer}</span>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              );
            })()}
          </div>

          <div className="lg:col-span-8 space-y-5">
            {currentDay <= 18 && mgr.preseasonTourPickedSeason !== world.season && (
              <div className="rounded-2xl border border-sky-500/40 bg-sky-500/10 p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-black uppercase tracking-wider text-sky-300">
                      July Preseason Tournament Invitation (8 Clubs • 3 Matches)
                    </div>
                    <p className="text-xs text-slate-300 mt-0.5">
                      Choose your summer tournament. You only win the prize money if you finish 1st after 3 matches!
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {getPreseasonToursForWorld(world).map((tour) => (
                    <button
                      key={tour.region}
                      onClick={() => onUpdateWorld(selectPreseasonTour(world, tour.region))}
                      className="p-3.5 rounded-xl border border-slate-700 hover:border-sky-400 bg-slate-950/70 text-left transition cursor-pointer flex flex-col justify-between gap-2"
                    >
                      <div>
                        <div className="text-xs font-black text-white">{tour.title}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{tour.subtitle}</div>
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-bold pt-2 border-t border-slate-800">
                        <span className="text-emerald-400">Winner: {formatMoney(tour.fee)}</span>
                        <span className="text-sky-300">+{tour.popBonus}% Pop</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {isDeadlineDay(currentDay, world.phase) && (
              <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-black uppercase tracking-wider text-rose-300">
                    Transfer Deadline Day
                  </div>
                  <p className="text-xs text-slate-200 mt-0.5">
                    Final day before the window closes! Complete any last-minute signings, loans, or sales now.
                  </p>
                </div>
                {onSelectTab && (
                  <button
                    onClick={() => onSelectTab('TRANSFERS')}
                    className="px-3.5 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-slate-950 font-black text-xs cursor-pointer"
                  >
                    Open Transfer Market
                  </button>
                )}
              </div>
            )}

            {/* Next Match Card */}
            <div className="rounded-2xl border border-emerald-500/30 bg-linear-to-br from-slate-900 via-slate-900 to-emerald-950/30 p-6 shadow-xl">
              {nextFixture ? (
                <>
                  <div className="flex items-center justify-between text-xs mb-4">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 font-bold uppercase tracking-wider">
                        {nextFixture.competitionName} • {nextFixture.roundLabel}
                      </span>
                      {(() => {
                        const hClub = world.clubs[nextFixture.homeClubId];
                        const aClub = world.clubs[nextFixture.awayClubId];
                        const derby =
                          hClub && aClub
                            ? getDerbyInfo(
                                hClub.name,
                                aClub.name,
                                hClub.ovr,
                                aClub.ovr,
                                hClub.leagueId === aClub.leagueId
                              )
                            : { isDerby: false };
                        return derby.isDerby ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300 font-black uppercase">
                            <Flame className="w-3 h-3" /> {derby.label}
                          </span>
                        ) : null;
                      })()}
                    </div>
                    <span className="text-slate-400">{world.clubs[nextFixture.homeClubId].stadium}</span>
                  </div>

                  <div className="flex flex-col sm:flex-row items-center justify-between gap-4 my-2">
                    <div className="flex items-center gap-3">
                      <ClubBadge club={world.clubs[nextFixture.homeClubId]} size="lg" />
                      <div>
                        <div className="font-black text-lg text-white">
                          {world.clubs[nextFixture.homeClubId].name}
                        </div>
                        <div className="text-xs text-slate-400">
                          OVR {world.clubs[nextFixture.homeClubId].ovr} • Home
                        </div>
                        <div className="text-[11px] text-sky-300/90 font-semibold">
                          {world.clubs[nextFixture.homeClubId].formation} •{' '}
                          {world.clubs[nextFixture.homeClubId].mentality}
                        </div>
                      </div>
                    </div>

                    <div className="text-xl font-black text-slate-500">VS</div>

                    <div className="flex items-center gap-3 sm:flex-row-reverse sm:text-right">
                      <ClubBadge club={world.clubs[nextFixture.awayClubId]} size="lg" />
                      <div>
                        <div className="font-black text-lg text-white">
                          {world.clubs[nextFixture.awayClubId].name}
                        </div>
                        <div className="text-xs text-slate-400">
                          OVR {world.clubs[nextFixture.awayClubId].ovr} • Away
                        </div>
                        <div className="text-[11px] text-sky-300/90 font-semibold">
                          {world.clubs[nextFixture.awayClubId].formation} •{' '}
                          {world.clubs[nextFixture.awayClubId].mentality}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 mt-6 pt-4 border-t border-slate-800/80">
                    <button
                      onClick={onPlayLiveMatch}
                      className="flex-1 min-w-45 py-3 px-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 transition cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-current" /> Manage Match (Live Text)
                    </button>

                    <button
                      onClick={onQuickSimWeek}
                      className="py-3 px-5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <FastForward className="w-4 h-4" /> Quick Sim
                    </button>
                  </div>

                  {/* Fatigue & Rotation Alert + Pre-Match Opponent Scouting Brief */}
                  {(() => {
                    const tiredStarters = xiIds
                      .map((id) => world.players[id])
                      .filter((p) => Boolean(p) && (p.stamina ?? 100) < 55);
                    const brief = getOpponentScoutingBrief(world, nextFixture, club.id);
                    return (
                      <div className="mt-4 space-y-3">
                        {tiredStarters.length > 0 && (
                          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                            <div className="text-xs text-amber-200">
                              <strong className="font-black text-amber-300">Fatigue Alert:</strong>{' '}
                              {tiredStarters.length} starter{tiredStarters.length > 1 ? 's' : ''} below 55% stamina (
                              {tiredStarters.map((p) => `${p!.name} ${Math.round(p!.stamina ?? 100)}%`).slice(0, 3).join(', ')}
                              {tiredStarters.length > 3 ? '...' : ''}).
                            </div>
                            <button
                              onClick={() => onUpdateWorld(autoRotateTiredXi(world, 55))}
                              className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-[11px] cursor-pointer shrink-0"
                            >
                              Auto-Rotate Tired XI
                            </button>
                          </div>
                        )}
                        {brief && (
                          <div className="rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold uppercase text-slate-400 text-[10px]">
                                Scouting Brief:
                              </span>
                              <span className="flex items-center gap-1">
                                {brief.recentForm.length > 0 ? (
                                  brief.recentForm.map((r, idx) => (
                                    <span
                                      key={idx}
                                      className={`w-5 h-5 rounded text-[10px] font-black inline-flex items-center justify-center ${
                                        r === 'W'
                                          ? 'bg-emerald-500/20 text-emerald-300'
                                          : r === 'D'
                                          ? 'bg-amber-500/20 text-amber-300'
                                          : 'bg-rose-500/20 text-rose-300'
                                      }`}
                                    >
                                      {r}
                                    </span>
                                  ))
                                ) : (
                                  <span className="text-slate-500">No recent matches</span>
                                )}
                              </span>
                              {brief.topScorer && (
                                <span className="text-slate-300">
                                  • Threat: <strong>{brief.topScorer.name}</strong> ({brief.topScorer.goals}G)
                                </span>
                              )}
                              {brief.h2h && brief.h2h.played > 0 && (
                                <span className="text-slate-300">
                                  • H2H:{' '}
                                  <strong className="text-emerald-300">{brief.h2h.wins}W</strong>-
                                  <strong className="text-amber-300">{brief.h2h.draws}D</strong>-
                                  <strong className="text-rose-300">{brief.h2h.losses}L</strong>
                                  {brief.h2h.lastResult && (
                                    <span className="text-slate-400"> (Last: {brief.h2h.lastResult})</span>
                                  )}
                                </span>
                              )}
                            </div>
                            <span className="text-sky-300 font-semibold">{brief.tacticalEdge}</span>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </>
              ) : (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-bold uppercase text-amber-300">
                      {upcomingFixture ? 'Between Matchdays' : 'Off-Day / Season Break'}
                    </div>
                    <h3 className="text-lg font-black text-white mt-1">No Club Match Today</h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {upcomingFixture
                        ? `Next: vs ${
                            world.clubs[
                              upcomingFixture.homeClubId === club.id
                                ? upcomingFixture.awayClubId
                                : upcomingFixture.homeClubId
                            ]?.name ?? 'Opponent'
                          } (${upcomingFixture.competitionName}) on ${formatShortSeasonDate(
                            world.season,
                            upcomingFixture.day ?? getDayFromWeek(upcomingFixture.week)
                          )}`
                        : 'Adjust tactics, scout youth, or advance to the next day.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      onClick={onQuickSimWeek}
                      className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm flex items-center gap-2 cursor-pointer"
                    >
                      <FastForward className="w-4 h-4" /> Advance 1 Day
                    </button>
                    {upcomingFixture && onSimToNextMatch && (
                      <button
                        onClick={onSimToNextMatch}
                        className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm flex items-center gap-2 cursor-pointer"
                      >
                        <FastForward className="w-4 h-4" /> Sim to Next Match
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Manager Press Conference */}
            {mgr.pendingPress && (
              <div className="rounded-2xl border border-sky-500/40 bg-sky-500/10 p-5 space-y-3">
                <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                  Press Conference • {mgr.pendingPress.context}
                </div>
                <div className="text-sm font-bold text-white">{mgr.pendingPress.question}</div>
                <div className="grid grid-cols-1 gap-2">
                  {mgr.pendingPress.options.map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => {
                        onUpdateWorld(answerManagerPress(world, opt.id));
                        setFeedback({ ok: true, text: 'Press conference response delivered.' });
                      }}
                      className="text-left px-3.5 py-2.5 rounded-xl border border-slate-700 bg-slate-950/80 hover:border-sky-400 text-xs font-semibold text-slate-200 hover:text-white transition cursor-pointer"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Club News */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2 mb-3">
                <Newspaper className="w-4 h-4 text-emerald-400" /> Latest Club &amp; League News
              </div>
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {world.news.slice(0, 8).map((n) => (
                  <div key={n.id} className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80">
                    <div className="flex items-center justify-between text-[10px] text-slate-500 mb-0.5">
                      <span className="font-bold text-emerald-400">{n.category}</span>
                      <span>
                        S{n.season} • Wk {n.week}
                      </span>
                    </div>
                    <div className="text-sm font-bold text-white">{n.headline}</div>
                    <div className="text-xs text-slate-400 mt-0.5">{n.body}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Job Offers & International Approaches */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                    <Briefcase className="w-4 h-4 text-amber-400" /> Club &amp; International Job Offers
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Clubs and FAs approach you based on your Manager Reputation ({mgr.managerReputation ?? 40}/100).
                  </p>
                </div>
                <button
                  onClick={() => {
                    const offers = generateManagerJobOffers(world, 2);
                    onUpdateWorld({
                      ...world,
                      managerCareer: {
                        ...mgr,
                        jobOffers: offers,
                      },
                    });
                  }}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-amber-300 cursor-pointer"
                >
                  Check Job Market
                </button>
              </div>

              {(mgr.jobOffers ?? []).length === 0 ? (
                <p className="text-xs text-slate-500">
                  No active job offers right now. Build your reputation with strong league &amp; cup finishes or check the job market.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {(mgr.jobOffers ?? []).map((offer) => (
                    <div
                      key={offer.id}
                      className={`p-3.5 rounded-xl border flex flex-col justify-between gap-2.5 ${
                        offer.type === 'INTERNATIONAL'
                          ? 'border-sky-500/40 bg-sky-500/10'
                          : 'border-slate-700 bg-slate-950/70'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold text-sm text-white">{offer.targetName}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              offer.type === 'INTERNATIONAL'
                                ? 'bg-sky-500/20 text-sky-300'
                                : 'bg-emerald-500/20 text-emerald-300'
                            }`}
                          >
                            {offer.type === 'INTERNATIONAL' ? 'National Team' : `Rep ${offer.reputation}`}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {offer.country}
                          {offer.leagueName ? ` • ${offer.leagueName}` : ''}
                          {offer.offeredBudget > 0 ? ` • Budget ${formatMoney(offer.offeredBudget)}` : ''}
                        </div>
                        <p className="text-xs text-slate-300 mt-1.5">{offer.message}</p>
                      </div>
                      <div className="flex items-center gap-2 pt-2 border-t border-slate-800/80">
                        <button
                          onClick={() => onUpdateWorld(acceptManagerJobOffer(world, offer.id))}
                          className="flex-1 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" /> Accept Job
                        </button>
                        <button
                          onClick={() => onUpdateWorld(declineManagerJobOffer(world, offer.id))}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Browse & Pick Any Club */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                    <Globe className="w-4 h-4 text-sky-400" /> Choose a Club to Manage
                  </div>
                  <p className="text-[11px] text-slate-500">
                    All clubs are listed below. Clubs requiring higher reputation than {mgr.managerReputation ?? 40}/100 are locked until you build your reputation.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    placeholder="Search club..."
                    value={clubBrowseSearch}
                    onChange={(e) => setClubBrowseSearch(e.target.value)}
                    className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white w-36"
                  />
                  <select
                    value={clubBrowseLeague}
                    onChange={(e) => setClubBrowseLeague(e.target.value)}
                    className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs font-bold text-white max-w-48"
                  >
                    <option value="ALL">All Leagues</option>
                    {world.leagues.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name} ({l.country})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
                {Object.values(world.clubs)
                  .filter((c) => {
                    if (c.id === club.id || c.leagueId === 'intl') return false;
                    if (clubBrowseLeague !== 'ALL' && c.leagueId !== clubBrowseLeague) return false;
                    if (
                      clubBrowseSearch.trim() &&
                      !c.name.toLowerCase().includes(clubBrowseSearch.trim().toLowerCase())
                    ) {
                      return false;
                    }
                    return true;
                  })
                  .sort((a, b) => b.reputation - a.reputation)
                  .map((targetClub) => {
                    const mgrRep = mgr.managerReputation ?? 40;
                    const qualified = mgrRep >= targetClub.reputation;
                    const targetLeague = world.leagues.find((l) => l.id === targetClub.leagueId);
                    return (
                      <div
                        key={targetClub.id}
                        className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                          qualified
                            ? 'border-slate-700 bg-slate-950/70'
                            : 'border-slate-800/80 bg-slate-950/40 opacity-80'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ClubBadge club={targetClub} size="sm" />
                          <div className="min-w-0">
                            <div className="font-bold text-xs text-white truncate">{targetClub.name}</div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {targetLeague?.name ?? targetClub.country} • OVR {targetClub.ovr} •{' '}
                              {formatMoney(targetClub.budget)}
                            </div>
                          </div>
                        </div>
                        <button
                          onClick={() => {
                            const res = applyForClubJob(world, targetClub.id);
                            setFeedback({ ok: res.accepted, text: res.message });
                            if (res.accepted) onUpdateWorld(res.world);
                          }}
                          disabled={!qualified}
                          className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black shrink-0 cursor-pointer disabled:cursor-not-allowed ${
                            qualified
                              ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                              : 'bg-slate-800 text-rose-300 border border-rose-500/30'
                          }`}
                        >
                          {qualified ? 'Join Club' : `Req. ${targetClub.reputation} Rep`}
                        </button>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TACTICS & SQUAD */}
      {tab === 'TACTICS' && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-black text-white text-base flex items-center gap-2">
                Club Tactics &amp; Lineup
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                    fitSummary.fitPct >= 95
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : fitSummary.fitPct >= 80
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-rose-500/20 text-rose-300'
                  }`}
                >
                  {fitSummary.fitPct}% Fit
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                Formation &amp; mentality directly affect match possession, defense, and tempo.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <select
                value={club.formation}
                onChange={(e) => onUpdateWorld(setClubTactics(world, e.target.value, club.mentality))}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-bold"
              >
                {FORMATIONS.map((f) => (
                  <option key={f} value={f}>
                    Formation: {f}
                  </option>
                ))}
              </select>
              <select
                value={club.mentality}
                onChange={(e) =>
                  onUpdateWorld(setClubTactics(world, club.formation, e.target.value as TacticalMentality, club.playstyle))
                }
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-bold"
              >
                {MENTALITIES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <select
                value={club.playstyle ?? 'Balanced'}
                onChange={(e) =>
                  onUpdateWorld(setClubTactics(world, club.formation, club.mentality, e.target.value as Playstyle))
                }
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-white font-bold"
              >
                {PLAYSTYLES.map((ps) => (
                  <option key={ps} value={ps}>
                    Playstyle: {ps}
                  </option>
                ))}
              </select>
              <button
                onClick={() => onUpdateWorld(autoPickBestXi(world))}
                className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black cursor-pointer"
              >
                Auto-Pick Best XI ({xiSet.size}/11)
              </button>
            </div>
          </div>

          {/* Saved Tactical Presets & Club Captain / Dressing Room Atmosphere */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-black text-white">Saved Tactical Presets</h3>
                  <p className="text-[11px] text-slate-400">
                    Save up to 3 setups to switch formation, mentality &amp; playstyle in 1 click.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={presetNameInput}
                  onChange={(e) => setPresetNameInput(e.target.value)}
                  placeholder="e.g. Home Attack or Park & Counter"
                  className="flex-1 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                />
                <button
                  onClick={() => {
                    onUpdateWorld(saveTacticalPreset(world, presetNameInput));
                    setPresetNameInput('');
                  }}
                  className="px-3 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs cursor-pointer shrink-0"
                >
                  Save Current
                </button>
              </div>
              {(mgr.tacticalPresets ?? []).length > 0 ? (
                <div className="space-y-1.5">
                  {(mgr.tacticalPresets ?? []).map((pr) => (
                    <div
                      key={pr.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-800 text-xs"
                    >
                      <div>
                        <span className="font-bold text-white">{pr.name}</span>
                        <span className="text-slate-400 ml-2 text-[11px]">
                          {pr.formation} • {pr.mentality} • {pr.playstyle}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => onUpdateWorld(applyTacticalPreset(world, pr.id))}
                          className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 font-bold text-[11px] cursor-pointer"
                        >
                          Apply
                        </button>
                        <button
                          onClick={() => onUpdateWorld(deleteTacticalPreset(world, pr.id))}
                          className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 text-[11px] cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-[11px] text-slate-500">No tactical presets saved yet.</div>
              )}
            </div>

            {(() => {
              const atm = getDressingRoomAtmosphere(world);
              return (
                <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-black text-white">Club Captain &amp; Dressing Room</h3>
                      <p className="text-[11px] text-slate-400">
                        Your captain cushions morale drops after defeats and lifts squad harmony.
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-black ${
                        atm.score >= 80
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : atm.score >= 60
                          ? 'bg-sky-500/20 text-sky-300'
                          : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {atm.label} ({atm.score}%)
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <label className="text-slate-400 font-bold">Captain:</label>
                    <select
                      value={mgr.captainId ?? ''}
                      onChange={(e) => onUpdateWorld(setClubCaptain(world, e.target.value))}
                      className="flex-1 min-w-44 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-bold"
                    >
                      <option value="">-- Select Club Captain --</option>
                      {[...rawSquad]
                        .sort((a, b) => b.ovr - a.ovr)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.position} • {p.ovr} OVR • Age {p.age})
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="text-[11px] text-slate-400 flex items-center justify-between">
                    <span>Unbeaten Streak: <strong className="text-white">{mgr.currentUnbeatenStreak ?? 0}</strong></span>
                    <span>
                      {atm.captainName ? `Led by ${atm.captainName}` : 'No captain appointed'}
                    </span>
                  </div>

                  {/* Set-Piece Takers */}
                  <div className="pt-2 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Penalties (P)</label>
                      <select
                        value={mgr.penaltyTakerId ?? ''}
                        onChange={(e) => onUpdateWorld(setSetPieceTakers(world, { penaltyTakerId: e.target.value }))}
                        className="w-full px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-semibold"
                      >
                        <option value="">Auto (Best SHO)</option>
                        {[...rawSquad].sort((a, b) => b.attributes.sho - a.attributes.sho).map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.attributes.sho} SHO)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Free Kicks (FK)</label>
                      <select
                        value={mgr.freeKickTakerId ?? ''}
                        onChange={(e) => onUpdateWorld(setSetPieceTakers(world, { freeKickTakerId: e.target.value }))}
                        className="w-full px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-semibold"
                      >
                        <option value="">Auto (Best PAS/SHO)</option>
                        {[...rawSquad].sort((a, b) => (b.attributes.sho + b.attributes.pas) - (a.attributes.sho + a.attributes.pas)).map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.attributes.pas} PAS)
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Corners (CK)</label>
                      <select
                        value={mgr.cornerTakerId ?? ''}
                        onChange={(e) => onUpdateWorld(setSetPieceTakers(world, { cornerTakerId: e.target.value }))}
                        className="w-full px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-semibold"
                      >
                        <option value="">Auto (Best PAS)</option>
                        {[...rawSquad].sort((a, b) => b.attributes.pas - a.attributes.pas).map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.attributes.pas} PAS)
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* 2D Pitch Formation View */}
          <PitchFormationView
            formation={club.formation}
            xiPlayers={xiIds.map((id) => world.players[id]).filter((p): p is NonNullable<typeof p> => Boolean(p))}
            captainId={mgr.captainId}
            penaltyTakerId={mgr.penaltyTakerId}
            freeKickTakerId={mgr.freeKickTakerId}
            cornerTakerId={mgr.cornerTakerId}
            primaryColor={club.primaryColor}
          />

          {/* Coaching Staff (Boosts Senior & Youth Player Progression) */}
          {(() => {
            const hiredCoaches = mgr.coaches ?? [];
            const availableCoaches = mgr.availableCoaches ?? generateCoachMarket(club.country);
            return (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-black text-white text-sm flex items-center gap-2">
                      <Star className="w-4 h-4 text-amber-400" /> Coaching Staff ({hiredCoaches.length}/{staffLimit})
                    </h3>
                    <p className="text-xs text-slate-400">
                      Hire coaches (1–5★ for GK, DEF, MID, ATT) to accelerate senior &amp; youth player progression. Matching your club&apos;s playstyle ({club.playstyle ?? 'Balanced'}) grants a bonus boost.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setShowCoachMarket((v) => !v)}
                      className="px-3 py-1.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 text-sky-300 font-bold text-xs cursor-pointer"
                    >
                      {showCoachMarket ? 'Hide Coach Market' : 'Hire Coaches'}
                    </button>
                  </div>
                </div>

                {hiredCoaches.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                    {hiredCoaches.map((c) => {
                      const matchesClubStyle = c.playstyle === (club.playstyle ?? 'Balanced');
                      return (
                        <div
                          key={c.id}
                          className="p-3.5 rounded-xl border border-slate-800 bg-slate-950/70 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="font-extrabold text-xs text-white">{c.name}</div>
                              <div className="text-[10px] text-slate-400">{c.nationality}</div>
                            </div>
                            <button
                              onClick={() => {
                                onUpdateWorld(fireCoach(world, c.id));
                                setFeedback({ ok: true, text: `Released coach ${c.name}.` });
                              }}
                              title="Release Coach"
                              className="p-1 rounded-lg border border-slate-800 hover:border-rose-500/50 hover:text-rose-400 text-slate-400 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                          <div className="flex items-center justify-between text-[10px]">
                            <span
                              className={`px-2 py-0.5 rounded font-bold ${
                                matchesClubStyle
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                  : 'bg-slate-800 text-slate-300'
                              }`}
                            >
                              {c.playstyle}
                              {matchesClubStyle ? ' ★' : ''}
                            </span>
                            <span className="text-rose-300 font-bold">{formatMoney(c.weeklyWage)}/wk</span>
                          </div>
                          <div className="grid grid-cols-2 gap-1 text-[10px] pt-1">
                            <div>
                              <span className="text-slate-400">GK:</span>{' '}
                              <span className="text-amber-400">{renderStars(c.gkStars)}</span>
                            </div>
                            <div>
                              <span className="text-slate-400">DEF:</span>{' '}
                              <span className="text-sky-400">{renderStars(c.defStars)}</span>
                            </div>
                            <div>
                              <span className="text-slate-400">MID:</span>{' '}
                              <span className="text-emerald-400">{renderStars(c.midStars)}</span>
                            </div>
                            <div>
                              <span className="text-slate-400">ATT:</span>{' '}
                              <span className="text-rose-400">{renderStars(c.attStars)}</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {showCoachMarket && (
                  <div className="pt-3 border-t border-slate-800 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-300">Available Coaches</span>
                      <button
                        onClick={() => onUpdateWorld(refreshCoachMarket(world))}
                        className="px-2.5 py-1 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" /> Refresh
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {availableCoaches.map((c) => {
                        const canHire = hiredCoaches.length < staffLimit && club.budget >= c.hireCost;
                        const matchesClubStyle = c.playstyle === (club.playstyle ?? 'Balanced');
                        return (
                          <div
                            key={c.id}
                            className="p-3.5 rounded-xl border border-slate-800 bg-slate-950/70 flex flex-col justify-between gap-2.5"
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-extrabold text-xs text-white">{c.name}</span>
                                <span className="text-[11px] font-bold text-emerald-400">
                                  {formatMoney(c.hireCost)}
                                </span>
                              </div>
                              <div className="flex items-center justify-between text-[10px]">
                                <span
                                  className={`px-2 py-0.5 rounded font-bold ${
                                    matchesClubStyle
                                      ? 'bg-emerald-500/20 text-emerald-300'
                                      : 'bg-slate-800 text-slate-300'
                                  }`}
                                >
                                  {c.playstyle}
                                </span>
                                <span className="text-rose-300 font-bold">
                                  {formatMoney(c.weeklyWage)}/wk
                                </span>
                              </div>
                              <div className="grid grid-cols-2 gap-1 text-[10px] pt-1">
                                <div>
                                  <span className="text-slate-400">GK:</span>{' '}
                                  <span className="text-amber-400">{renderStars(c.gkStars)}</span>
                                </div>
                                <div>
                                  <span className="text-slate-400">DEF:</span>{' '}
                                  <span className="text-sky-400">{renderStars(c.defStars)}</span>
                                </div>
                                <div>
                                  <span className="text-slate-400">MID:</span>{' '}
                                  <span className="text-emerald-400">{renderStars(c.midStars)}</span>
                                </div>
                                <div>
                                  <span className="text-slate-400">ATT:</span>{' '}
                                  <span className="text-rose-400">{renderStars(c.attStars)}</span>
                                </div>
                              </div>
                            </div>
                            <button
                              onClick={() => {
                                const res = hireCoach(world, c.id);
                                setFeedback({ ok: res.accepted, text: res.message });
                                if (res.accepted) onUpdateWorld(res.world);
                              }}
                              disabled={!canHire}
                              className="w-full py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-black text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                            >
                              <UserPlus className="w-3 h-3" />
                              {hiredCoaches.length >= staffLimit
                                ? `Coach Slots Full (${staffLimit}/${staffLimit})`
                                : `Hire (${formatMoney(c.hireCost)})`}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Player Training Plan & Position Change Editor */}
          {editingPlanPlayerId && world.players[editingPlanPlayerId] && (() => {
            const tp = world.players[editingPlanPlayerId];
            const focusOptions = getTrainingFocusOptions(planPosition);
            const activeFocus = focusOptions.includes(planFocus)
              ? planFocus
              : getDefaultTrainingFocus(planPosition);
            const projectedOvr = calculateOvr(planPosition, tp.attributes);
            const isGk = planPosition === 'GK';

            return (
              <div className="rounded-2xl border border-sky-500/40 bg-slate-900/90 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
                      Individual Training Plan
                    </div>
                    <h3 className="font-black text-white text-base">
                      {tp.name} • {tp.position} ({tp.ovr} OVR / {tp.pot} POT) • Age {tp.age}
                    </h3>
                  </div>
                  <button
                    onClick={() => setEditingPlanPlayerId(null)}
                    className="p-1.5 rounded-lg border border-slate-700 text-slate-400 hover:text-white cursor-pointer"
                    title="Close Training Plan"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-6 gap-2 text-center text-xs">
                  {(
                    [
                      ['PAC', tp.attributes.pac],
                      [tp.position === 'GK' ? 'REF' : 'SHO', tp.attributes.sho],
                      [tp.position === 'GK' ? 'KIC' : 'PAS', tp.attributes.pas],
                      [tp.position === 'GK' ? 'HAN' : 'DRI', tp.attributes.dri],
                      [tp.position === 'GK' ? 'POS' : 'DEF', tp.attributes.def],
                      ['PHY', tp.attributes.phy],
                    ] as [string, number][]
                  ).map(([lbl, val]) => (
                    <div key={lbl} className="rounded-lg bg-slate-950/80 border border-slate-800 py-1.5">
                      <div className="text-[10px] text-slate-400">{lbl}</div>
                      <div className="font-black text-white">{val}</div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 mb-1">
                      Position Change (Projected OVR:{' '}
                      <span
                        className={
                          projectedOvr > tp.ovr
                            ? 'text-emerald-400'
                            : projectedOvr < tp.ovr
                            ? 'text-amber-400'
                            : 'text-white'
                        }
                      >
                        {projectedOvr}
                      </span>
                      )
                    </label>
                    <select
                      value={planPosition}
                      onChange={(e) => {
                        const nextPos = e.target.value as Position;
                        setPlanPosition(nextPos);
                        const nextOpts = getTrainingFocusOptions(nextPos);
                        if (!nextOpts.includes(planFocus)) {
                          setPlanFocus(getDefaultTrainingFocus(nextPos));
                        }
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm font-bold text-white"
                    >
                      {ALL_POSITIONS.map((pos) => (
                        <option key={pos} value={pos}>
                          {pos} ({calculateOvr(pos, tp.attributes)} OVR)
                          {pos === tp.position ? ' — Current' : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-400 mb-1">
                      Training Focus ({isGk ? 'Goalkeeper' : 'Outfield'})
                    </label>
                    <select
                      value={activeFocus}
                      onChange={(e) => setPlanFocus(e.target.value as TrainingFocus)}
                      className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm font-bold text-white"
                    >
                      {focusOptions.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                    <p className="text-[11px] text-slate-400 mt-1">
                      {getTrainingFocusDescription(activeFocus)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    onClick={() => setEditingPlanPlayerId(null)}
                    className="px-4 py-2 rounded-xl border border-slate-700 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => {
                      const res = setPlayerTrainingPlan(world, tp.id, activeFocus, planPosition);
                      setFeedback({ ok: res.accepted, text: res.message });
                      if (res.accepted) {
                        onUpdateWorld(res.world);
                        setEditingPlanPlayerId(null);
                      }
                    }}
                    className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs cursor-pointer"
                  >
                    Save Training Plan
                  </button>
                </div>
              </div>
            );
          })()}

          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-slate-400 uppercase text-[10px] border-b border-slate-800 select-none">
                <tr>
                  {(
                    [
                      ['xi', 'XI', 'text-left'],
                      ['position', 'Pos', 'text-left'],
                      ['name', 'Player', 'text-left'],
                      ['age', 'Age', 'text-center'],
                      ['ovr', 'OVR', 'text-center'],
                      ['pot', 'POT', 'text-center'],
                      ['wage', 'Wage', 'text-right'],
                      ['contractYears', 'Contract', 'text-center'],
                      ['goalsAssists', 'G / A', 'text-center'],
                      ['avgRating', 'Rating', 'text-center'],
                      ['stamina', 'Stamina', 'text-center'],
                    ] as [MgrSquadSortKey, string, string][]
                  ).map(([key, label, align]) => (
                    <th
                      key={key}
                      onClick={() => handleSort(key)}
                      className={`py-2 ${align} cursor-pointer hover:text-white transition`}
                    >
                      <span className="inline-flex items-center gap-1">
                        {label}
                        {sortKey === key && (
                          <span className="text-emerald-400">{sortDir === 'asc' ? '▲' : '▼'}</span>
                        )}
                      </span>
                    </th>
                  ))}
                  <th className="py-2 text-center">Training</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {squad.map((p) => {
                  const isStarter = xiSet.has(p.id);
                  const isInjured = (p.injuredWeeks ?? 0) > 0;
                  const isSuspended = (p.suspendedMatches ?? 0) > 0;
                  const morale = Math.round(p.morale ?? 75);
                  return (
                    <tr key={p.id} className={isStarter ? 'bg-emerald-500/5' : ''}>
                      <td className="py-2.5">
                        <button
                          onClick={() => onUpdateWorld(toggleStartingXi(world, p.id))}
                          disabled={!isStarter && (isInjured || isSuspended)}
                          className={`px-2 py-0.5 rounded text-[10px] font-black cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                            isStarter
                              ? 'bg-emerald-500 text-slate-950'
                              : 'bg-slate-800 text-slate-400 hover:text-white'
                          }`}
                        >
                          {isInjured ? 'INJ' : isSuspended ? 'BAN' : isStarter ? 'XI' : 'SUB'}
                        </button>
                      </td>
                      <td className="py-2.5 font-extrabold text-emerald-400">{p.position}</td>
                      <td className="py-2.5">
                        <div className="font-bold text-white flex items-center gap-1.5 flex-wrap">
                          <span>{p.name}</span>
                          {isInjured && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[9px] font-black">
                              INJ {p.injuredWeeks}w
                            </span>
                          )}
                          {isSuspended && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[9px] font-black">
                              BAN {p.suspendedMatches}m
                            </span>
                          )}
                          {p.loanFromClubId && (
                            <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[9px] font-black">
                              LOAN
                            </span>
                          )}
                          {isStarter && outOfPosSet.has(p.id) && (
                            <span
                              title="Playing out of natural formation slot"
                              className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[9px] font-black"
                            >
                              OOP
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {p.archetype} • {p.playstyle ?? 'Balanced'} • {p.squadRole ?? 'Rotation'} •{' '}
                          <span
                            className={
                              morale >= 65
                                ? 'text-emerald-400'
                                : morale >= 45
                                ? 'text-amber-300'
                                : 'text-rose-400'
                            }
                          >
                            Morale {morale}%
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 text-center text-slate-300">{p.age}</td>
                      <td className="py-2.5 text-center font-black text-white">{p.ovr}</td>
                      <td className="py-2.5 text-center text-amber-300 font-bold">{p.pot}</td>
                      <td className="py-2.5 text-right text-slate-300">{formatMoney(p.wage)}/wk</td>
                      <td
                        className={`py-2.5 text-center font-bold ${
                          p.contractYears <= 1 ? 'text-rose-400' : 'text-slate-300'
                        }`}
                      >
                        {p.contractYears}y
                      </td>
                      <td className="py-2.5 text-center text-slate-300">
                        <span className="text-emerald-400 font-bold">{p.seasonGoals}</span> /{' '}
                        <span className="text-sky-400 font-bold">{p.seasonAssists}</span>
                      </td>
                      <td className="py-2.5 text-center font-bold text-amber-300">
                        {p.seasonApps > 0 ? (p.seasonRatingSum / p.seasonApps).toFixed(2) : '—'}
                      </td>
                      <td className="py-2.5 text-center">
                        {(() => {
                          const stam = Math.round(p.stamina ?? 100);
                          const color =
                            stam >= 75
                              ? 'text-emerald-300'
                              : stam >= 50
                              ? 'text-amber-300'
                              : 'text-rose-400';
                          const bar =
                            stam >= 75
                              ? 'bg-emerald-400'
                              : stam >= 50
                              ? 'bg-amber-400'
                              : 'bg-rose-500';
                          return (
                            <div className="inline-flex flex-col items-center w-12">
                              <span className={`text-[10px] font-black tabular-nums ${color}`}>
                                {stam}%
                              </span>
                              <div className="w-full h-1 bg-slate-800 rounded-full overflow-hidden mt-0.5">
                                <div className={`h-full ${bar}`} style={{ width: `${stam}%` }} />
                              </div>
                            </div>
                          );
                        })()}
                      </td>
                      <td className="py-2.5 text-center">
                        <span className="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-500/30 text-sky-300 text-[10px] font-bold whitespace-nowrap">
                          {p.trainingFocus ?? getDefaultTrainingFocus(p.position)}
                        </span>
                      </td>
                      <td className="py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => {
                              setEditingPlanPlayerId(p.id);
                              setPlanPosition(p.position);
                              setPlanFocus(p.trainingFocus ?? getDefaultTrainingFocus(p.position));
                            }}
                            className="px-2 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 font-bold text-[10px] cursor-pointer"
                          >
                            Plan
                          </button>
                          <button
                            onClick={() => {
                              const res = startContractRenewalNegotiation(world, p.id);
                              if (!res.ok || !res.session) {
                                setFeedback({ ok: false, text: res.message });
                                return;
                              }
                              setNegSession(res.session);
                              setOfferRole(res.session.expectedRole);
                              setOfferWage(res.session.askingWage);
                              setOfferYears(res.session.askingYears);
                              setOfferReleaseClause(p.releaseClause ?? 0);
                              setOfferSigningBonus(res.session.askingSigningBonus);
                              setOfferPerfBonus(res.session.askingPerformanceBonus);
                            }}
                            className="px-2 py-1 rounded bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 font-bold text-[10px] cursor-pointer"
                          >
                            Renew
                          </button>
                          <button
                            onClick={() => {
                              const res = loanOutSquadPlayer(world, p.id);
                              setFeedback({ ok: res.accepted, text: res.message });
                              if (res.accepted) onUpdateWorld(res.world);
                            }}
                            disabled={!windowOpen || Boolean(p.loanFromClubId)}
                            className="px-2 py-1 rounded bg-purple-500/20 hover:bg-purple-500/30 disabled:opacity-40 text-purple-300 font-bold text-[10px] cursor-pointer disabled:cursor-not-allowed"
                          >
                            Loan
                          </button>
                          <button
                            onClick={() => {
                              const res = toggleTransferListPlayer(world, p.id);
                              setFeedback({ ok: res.accepted, text: res.message });
                              if (res.accepted) onUpdateWorld(res.world);
                            }}
                            className={`px-2 py-1 rounded font-bold text-[10px] cursor-pointer ${
                              p.transferListed
                                ? 'bg-emerald-500/25 border border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/35'
                                : 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300'
                            }`}
                            title={
                              p.transferListed
                                ? 'Listed for sale — click to remove from transfer list'
                                : 'Transfer list player to attract club bids for negotiation'
                            }
                          >
                            {p.transferListed ? 'Listed' : 'Sell'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TRANSFER MARKET */}
      {tab === 'TRANSFERS' && (
        <div className="space-y-5">
          <div
            className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
              windowOpen
                ? 'border-emerald-500/40 bg-emerald-500/10'
                : 'border-amber-500/30 bg-amber-500/10'
            }`}
          >
            <div className="flex items-center gap-2.5">
              <CalendarClock className={`w-4 h-4 ${windowOpen ? 'text-emerald-400' : 'text-amber-300'}`} />
              <div>
                <div className="text-xs font-black text-white">
                  {windowOpen
                    ? `Transfer Window OPEN (${currentMonth})`
                    : `Transfer Window CLOSED (${currentMonth})`}
                </div>
                <div className="text-[11px] text-slate-300">
                  {windowOpen
                    ? `Budget: ${formatMoney(club.budget)} • Expiring players in their final window can be signed on a $0 Free Transfer.`
                    : `Next window opens in ${nextWindowLabel}.`}
                </div>
              </div>
            </div>
          </div>

          {/* Incoming Transfer & Loan Requests */}
          {(mgr.incomingOffers ?? []).length > 0 && (
            <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-5 space-y-3">
              <h3 className="font-black text-white text-sm flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-amber-400" /> Incoming Transfer &amp; Loan Requests ({(mgr.incomingOffers ?? []).length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {(mgr.incomingOffers ?? []).map((bid) => {
                  const bp = world.players[bid.playerId];
                  const buyer = world.clubs[bid.buyingClubId];
                  if (!bp || !buyer) return null;
                  return (
                    <div
                      key={bid.id}
                      className="p-3.5 rounded-xl border border-slate-700 bg-slate-950/80 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold text-xs text-white">{bp.name}</span>
                          {bid.offerType === 'LOAN' ? (
                            <span className="px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 text-[9px] font-black">
                              LOAN REQUEST
                            </span>
                          ) : bid.isReleaseClause ? (
                            <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[9px] font-black">
                              RELEASE CLAUSE
                            </span>
                          ) : null}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {bp.position} • {bp.ovr} OVR • From {buyer.name}
                        </div>
                        <div className="text-sm font-black text-emerald-400 mt-1">
                          {bid.offerType === 'LOAN' ? 'Loan Fee: ' : 'Offer: '}
                          {formatMoney(bid.offerFee)}
                        </div>
                      </div>
                      <div className="space-y-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => {
                              const res = acceptIncomingOffer(world, bid.id);
                              setFeedback({ ok: res.accepted, text: res.message });
                              if (res.accepted) onUpdateWorld(res.world);
                            }}
                            className="flex-1 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-[11px] cursor-pointer"
                          >
                            Accept
                          </button>
                          {!bid.isReleaseClause && bid.offerType !== 'LOAN' && (
                            <button
                              onClick={() => {
                                if (counterOfferId === bid.id) {
                                  setCounterOfferId(null);
                                } else {
                                  setCounterOfferId(bid.id);
                                  setCounterFee(Math.round((bid.offerFee * 1.15) / 50000) * 50000);
                                  setCounterSellOn(bid.sellOnPct ?? 0);
                                }
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 font-bold text-[11px] cursor-pointer"
                            >
                              Counter
                            </button>
                          )}
                          <button
                            onClick={() => onUpdateWorld(declineIncomingOffer(world, bid.id))}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-700 text-slate-300 hover:text-white font-bold text-[11px] cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>

                        {counterOfferId === bid.id && (
                          <div className="pt-2 border-t border-slate-800 space-y-2 text-[11px]">
                            <div>
                              <label className="block text-slate-400 mb-0.5">Counter Fee ($)</label>
                              <input
                                type="number"
                                min={bid.offerFee}
                                step={50000}
                                value={counterFee}
                                onChange={(e) => setCounterFee(Math.max(0, Number(e.target.value)))}
                                className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white font-bold"
                              />
                            </div>
                            <div>
                              <label className="block text-slate-400 mb-0.5">
                                Sell-On Clause: <span className="text-sky-300">{counterSellOn}%</span>
                              </label>
                              <input
                                type="range"
                                min={0}
                                max={25}
                                step={1}
                                value={counterSellOn}
                                onChange={(e) => setCounterSellOn(Number(e.target.value))}
                                className="w-full accent-sky-400 cursor-pointer"
                              />
                            </div>
                            <button
                              onClick={() => {
                                const res = counterIncomingOffer(
                                  world,
                                  bid.id,
                                  counterFee,
                                  counterSellOn
                                );
                                setFeedback({ ok: res.accepted, text: res.message });
                                onUpdateWorld(res.world);
                                setCounterOfferId(null);
                              }}
                              className="w-full py-1.5 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-black cursor-pointer"
                            >
                              Send Counter-Offer
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Your Transfer-Listed Players */}
          {(() => {
            const listedSquad = rawSquad.filter((p) => Boolean(p.transferListed));
            const incomingPlayerIds = new Set((mgr.incomingOffers ?? []).map((o) => o.playerId));
            return (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                    <ArrowRightLeft className="w-3.5 h-3.5" /> Your Transfer-Listed Players ({listedSquad.length})
                  </div>
                  <span className="text-[11px] text-slate-400">
                    Clubs are much more likely to submit bids for listed players while the window is open.
                  </span>
                </div>
                {listedSquad.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No players transfer-listed yet. Click <strong className="text-slate-300">Sell</strong> on a player in Tactics &amp; Squad to list them here.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {listedSquad.map((lp) => {
                      const hasBid = incomingPlayerIds.has(lp.id);
                      return (
                        <div
                          key={lp.id}
                          className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-white truncate">
                              {lp.name}{' '}
                              <span className="text-emerald-400 font-black">({lp.position})</span>
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {lp.ovr} OVR / {lp.pot} POT • Age {lp.age} • Val {formatMoney(lp.value)}
                            </div>
                            {hasBid && (
                              <div className="text-[10px] font-bold text-amber-300 mt-0.5">
                                Active bid received above ↑
                              </div>
                            )}
                          </div>
                          <button
                            onClick={() => {
                              const res = toggleTransferListPlayer(world, lp.id);
                              setFeedback({ ok: res.accepted, text: res.message });
                              if (res.accepted) onUpdateWorld(res.world);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 font-bold text-[11px] cursor-pointer shrink-0"
                            title="Remove from Transfer List"
                          >
                            Unlist
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Two-Step Transfer Negotiation Panel */}
          {negSession &&
            !negSession.isContractRenewal &&
            !negSession.isYouthPromotion &&
            world.players[negSession.playerId] && (() => {
            const np = world.players[negSession.playerId];
            const nClub = world.clubs[np.clubId];
            const currentPatience =
              negSession.step === 'CLUB' ? negSession.clubPatience : negSession.playerPatience;
            const swapPlayer = offerSwapId ? world.players[offerSwapId] : undefined;

            return (
              <div className="rounded-2xl border border-sky-500/40 bg-slate-900/90 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider">
                      <span
                        className={`px-2 py-0.5 rounded ${
                          negSession.step === 'CLUB'
                            ? 'bg-sky-500 text-slate-950'
                            : 'bg-emerald-500/20 text-emerald-300'
                        }`}
                      >
                        1. Club Talks
                      </span>
                      <span className="text-slate-500">→</span>
                      <span
                        className={`px-2 py-0.5 rounded ${
                          negSession.step === 'PLAYER'
                            ? 'bg-sky-500 text-slate-950'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        2. Player &amp; Agent
                      </span>
                    </div>
                    <h3 className="font-black text-white text-base mt-1.5">
                      {np.name} ({np.position} • {np.ovr} OVR / {np.pot} POT) — {nClub?.name ?? 'Free Agent'}
                    </h3>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-bold text-slate-300">
                      Patience:{' '}
                      <span className={currentPatience <= 1 ? 'text-rose-400' : 'text-amber-300'}>
                        {currentPatience}/3
                      </span>
                    </span>
                    <button
                      onClick={() => setNegSession(null)}
                      className="p-1.5 rounded-lg border border-slate-700 text-slate-400 hover:text-white cursor-pointer"
                      title="Close Negotiation"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-slate-200">
                  {negSession.lastResponse}
                </div>

                {negSession.step === 'CLUB' ? (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 mb-1">
                        Transfer Fee ($) — Club Valuation: {formatMoney(negSession.askingFee)}
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={50000}
                        disabled={negSession.status !== 'ACTIVE'}
                        value={offerFee}
                        onChange={(e) => setOfferFee(Math.max(0, Number(e.target.value)))}
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm font-bold text-white disabled:opacity-50"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 mb-1">
                        Sell-On Clause: <span className="text-sky-300">{offerSellOn}%</span> (of future sale)
                      </label>
                      <div className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 flex items-center gap-3">
                        <input
                          type="range"
                          min={0}
                          max={25}
                          step={1}
                          disabled={negSession.status !== 'ACTIVE'}
                          value={offerSellOn}
                          onChange={(e) => setOfferSellOn(Number(e.target.value))}
                          className="w-full accent-sky-400 cursor-pointer disabled:opacity-50"
                        />
                        <span className="text-xs font-black text-white w-9 text-right">{offerSellOn}%</span>
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-400 mb-1">
                        Include Player in Exchange {swapPlayer ? `(+${formatMoney(Math.round(swapPlayer.value * 0.9))})` : ''}
                      </label>
                      <select
                        value={offerSwapId}
                        disabled={negSession.status !== 'ACTIVE'}
                        onChange={(e) => setOfferSwapId(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm font-bold text-white disabled:opacity-50"
                      >
                        <option value="">No Player Swap</option>
                        {rawSquad
                          .slice()
                          .sort((a, b) => b.ovr - a.ovr)
                          .map((sp) => (
                            <option key={sp.id} value={sp.id}>
                              {sp.name} ({sp.position} • {sp.ovr} OVR • {formatMoney(sp.value)})
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 font-bold">
                      {negSession.isFree
                        ? 'Free Transfer ($0 Club Fee)'
                        : `Club Agreement: ${formatMoney(negSession.agreedFee)}${
                            negSession.agreedSwapPlayerId && world.players[negSession.agreedSwapPlayerId]
                              ? ` + ${world.players[negSession.agreedSwapPlayerId].name}`
                              : ''
                          }${negSession.agreedSellOnPct > 0 ? ` + ${negSession.agreedSellOnPct}% Sell-On` : ''}`}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-400 mb-1">
                          Squad Role (Expects: {negSession.expectedRole})
                        </label>
                        <select
                          value={offerRole}
                          disabled={negSession.status !== 'ACTIVE'}
                          onChange={(e) => setOfferRole(e.target.value as SquadRole)}
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm font-bold text-white disabled:opacity-50"
                        >
                          {SQUAD_ROLES.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-400 mb-1">
                          Contract Length (Asking: {negSession.askingYears}y)
                        </label>
                        <select
                          value={offerYears}
                          disabled={negSession.status !== 'ACTIVE'}
                          onChange={(e) => setOfferYears(Number(e.target.value))}
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm font-bold text-white disabled:opacity-50"
                        >
                          {[1, 2, 3, 4, 5].map((y) => (
                            <option key={y} value={y}>
                              {y} {y === 1 ? 'Year' : 'Years'}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-400 mb-1">
                          Release Clause ($ — 0 = None)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={500000}
                          disabled={negSession.status !== 'ACTIVE'}
                          value={offerReleaseClause}
                          onChange={(e) => setOfferReleaseClause(Math.max(0, Number(e.target.value)))}
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm font-bold text-white disabled:opacity-50"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-400 mb-1">
                          Weekly Wage ($/wk) (Asking: {formatMoney(negSession.askingWage)})
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={500}
                          disabled={negSession.status !== 'ACTIVE'}
                          value={offerWage}
                          onChange={(e) => setOfferWage(Math.max(0, Number(e.target.value)))}
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm font-bold text-white disabled:opacity-50"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-400 mb-1">
                          Signing Bonus ($) (Asking: {formatMoney(negSession.askingSigningBonus)})
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={5000}
                          disabled={negSession.status !== 'ACTIVE'}
                          value={offerSigningBonus}
                          onChange={(e) => setOfferSigningBonus(Math.max(0, Number(e.target.value)))}
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm font-bold text-white disabled:opacity-50"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-400 mb-1">
                          Performance / Goal Bonus ($) (Asking: {formatMoney(negSession.askingPerformanceBonus)})
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={500}
                          disabled={negSession.status !== 'ACTIVE'}
                          value={offerPerfBonus}
                          onChange={(e) => setOfferPerfBonus(Math.max(0, Number(e.target.value)))}
                          className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm font-bold text-white disabled:opacity-50"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-end gap-2">
                  <button
                    onClick={() => setNegSession(null)}
                    className="px-4 py-2 rounded-xl border border-slate-700 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
                  >
                    {negSession.status === 'ACTIVE' ? 'Walk Away' : 'Close'}
                  </button>
                  {negSession.status === 'ACTIVE' && negSession.step === 'CLUB' && (
                    <button
                      onClick={() => {
                        const res = submitClubOffer(world, negSession, {
                          fee: offerFee,
                          sellOnPct: offerSellOn,
                          swapPlayerId: offerSwapId || undefined,
                        });
                        setNegSession(res.session);
                        if (res.world) onUpdateWorld(res.world);
                        setFeedback({
                          ok: res.advancedToPlayer || res.session.status === 'ACTIVE',
                          text: res.message,
                        });
                      }}
                      disabled={club.budget < offerFee}
                      className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-black text-xs cursor-pointer disabled:cursor-not-allowed"
                    >
                      Submit Club Offer
                    </button>
                  )}
                  {negSession.status === 'ACTIVE' && negSession.step === 'PLAYER' && (
                    <button
                      onClick={() => {
                        const res = submitPlayerOffer(world, negSession, {
                          role: offerRole,
                          years: offerYears,
                          wage: offerWage,
                          releaseClause: offerReleaseClause,
                          signingBonus: offerSigningBonus,
                          performanceBonus: offerPerfBonus,
                        });
                        setNegSession(res.session);
                        setFeedback({
                          ok: res.completed || res.session.status === 'ACTIVE',
                          text: res.message,
                        });
                        if (res.completed || res.session.status === 'WALKED_AWAY') {
                          onUpdateWorld(res.world);
                          if (res.completed) setNegSession(null);
                        }
                      }}
                      disabled={club.budget < negSession.agreedFee + offerSigningBonus}
                      className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-black text-xs cursor-pointer disabled:cursor-not-allowed"
                    >
                      Submit Contract Offer
                    </button>
                  )}
                </div>
              </div>
            );
          })()}

          {/* Transfer Shortlist & Comparison (Max 5) */}
          {(() => {
            const shortlistIds = mgr.shortlistPlayerIds ?? [];
            const shortlisted = shortlistIds
              .map((id) => world.players[id])
              .filter((p): p is NonNullable<typeof p> => Boolean(p) && p.clubId !== club.id);
            const bestOvr = shortlisted.length > 0 ? Math.max(...shortlisted.map((p) => p.ovr)) : 0;
            const bestPot = shortlisted.length > 0 ? Math.max(...shortlisted.map((p) => p.pot)) : 0;

            return (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-black text-white text-sm flex items-center gap-2">
                      <Star className="w-4 h-4 text-amber-400" /> Transfer Shortlist &amp; Comparison ({shortlisted.length}/5)
                    </h3>
                    <p className="text-xs text-slate-400">
                      Star up to 5 targets from the market below to compare attributes, fees, and wages side-by-side.
                    </p>
                  </div>
                  {shortlisted.length > 0 && (
                    <button
                      onClick={() => setCompareVsStarter((v) => !v)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                        compareVsStarter
                          ? 'bg-sky-500 text-slate-950 border-sky-400'
                          : 'bg-slate-800 text-sky-300 border-slate-700 hover:bg-slate-700'
                      }`}
                    >
                      {compareVsStarter ? 'Comparing vs Starter' : 'Compare vs Current Starter'}
                    </button>
                  )}
                </div>

                {shortlisted.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No players shortlisted yet. Click the ★ button on any player below to add them for comparison.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-3">
                    {shortlisted.map((sp) => {
                      const spClub = world.clubs[sp.clubId];
                      const spFree = isPlayerFreeTransferEligible(sp, world.currentWeek);
                      const spFee = spFree ? 0 : sp.value;
                      const starterPool = rawSquad
                        .filter((m) => xiSet.has(m.id))
                        .sort((a, b) => b.ovr - a.ovr);
                      const curStarter = compareVsStarter
                        ? starterPool.find((m) => m.position === sp.position) ??
                          starterPool.find(
                            (m) => getPositionGroup(m.position) === getPositionGroup(sp.position)
                          )
                        : undefined;
                      const renderDiff = (val: number, base?: number) => {
                        if (base === undefined) return null;
                        const d = val - base;
                        if (d === 0) return <span className="text-slate-500 ml-0.5">(0)</span>;
                        return (
                          <span className={`ml-0.5 ${d > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            ({d > 0 ? `+${d}` : d})
                          </span>
                        );
                      };
                      return (
                        <div
                          key={sp.id}
                          className="p-3.5 rounded-xl border border-amber-500/30 bg-slate-950/80 flex flex-col justify-between gap-2.5"
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-start justify-between gap-1">
                              <div className="min-w-0">
                                <div className="font-extrabold text-xs text-white truncate">
                                  {sp.name}
                                </div>
                                <div className="text-[10px] text-slate-400 truncate">
                                  {sp.position} • Age {sp.age} • {spClub?.shortName ?? spClub?.name}
                                </div>
                              </div>
                              <button
                                onClick={() =>
                                  onUpdateWorld(toggleTransferShortlist(world, sp.id).world)
                                }
                                title="Remove from Shortlist"
                                className="p-1 rounded text-slate-400 hover:text-rose-400 cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            {curStarter && (
                              <div className="text-[9px] text-sky-300 bg-sky-500/10 border border-sky-500/20 rounded px-1.5 py-0.5 truncate">
                                vs {curStarter.name} ({curStarter.position}, {curStarter.ovr})
                              </div>
                            )}

                            <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-800">
                              <span>
                                OVR:{' '}
                                <strong
                                  className={
                                    sp.ovr === bestOvr ? 'text-emerald-400' : 'text-white'
                                  }
                                >
                                  {sp.ovr}
                                </strong>
                                {renderDiff(sp.ovr, curStarter?.ovr)}
                              </span>
                              <span>
                                POT:{' '}
                                <strong
                                  className={
                                    sp.pot === bestPot ? 'text-amber-300' : 'text-slate-200'
                                  }
                                >
                                  {sp.pot}
                                </strong>
                                {renderDiff(sp.pot, curStarter?.pot)}
                              </span>
                            </div>

                            <div className="text-[10px] text-slate-400 truncate">
                              {sp.archetype} • {sp.playstyle ?? 'Balanced'}
                            </div>

                            <div className="grid grid-cols-3 gap-1 text-center text-[10px]">
                              {(
                                [
                                  ['PAC', sp.attributes.pac, curStarter?.attributes.pac],
                                  [
                                    sp.position === 'GK' ? 'REF' : 'SHO',
                                    sp.attributes.sho,
                                    curStarter?.attributes.sho,
                                  ],
                                  [
                                    sp.position === 'GK' ? 'KIC' : 'PAS',
                                    sp.attributes.pas,
                                    curStarter?.attributes.pas,
                                  ],
                                  [
                                    sp.position === 'GK' ? 'HAN' : 'DRI',
                                    sp.attributes.dri,
                                    curStarter?.attributes.dri,
                                  ],
                                  [
                                    sp.position === 'GK' ? 'POS' : 'DEF',
                                    sp.attributes.def,
                                    curStarter?.attributes.def,
                                  ],
                                  ['PHY', sp.attributes.phy, curStarter?.attributes.phy],
                                ] as [string, number, number | undefined][]
                              ).map(([lbl, val, base]) => (
                                <div key={lbl} className="rounded bg-slate-900 px-1 py-0.5">
                                  <span className="text-slate-500">{lbl} </span>
                                  <span className="font-bold text-white">{val}</span>
                                  {base !== undefined && (
                                    <span
                                      className={`ml-0.5 text-[9px] ${
                                        val - base > 0
                                          ? 'text-emerald-400'
                                          : val - base < 0
                                          ? 'text-rose-400'
                                          : 'text-slate-500'
                                      }`}
                                    >
                                      {val - base > 0 ? `+${val - base}` : val - base === 0 ? '' : val - base}
                                    </span>
                                  )}
                                </div>
                              ))}
                            </div>

                            <div className="flex items-center justify-between text-[10px] pt-1">
                              <span className={spFree ? 'text-emerald-300 font-bold' : 'text-slate-200 font-bold'}>
                                {spFree ? 'FREE ($0)' : formatMoney(spFee)}
                              </span>
                              <span className="text-slate-400">{formatMoney(sp.wage)}/wk</span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => {
                                const res = startTransferNegotiation(world, sp.id);
                                if (!res.ok || !res.session) {
                                  setFeedback({ ok: false, text: res.message });
                                  return;
                                }
                                setNegSession(res.session);
                                setOfferFee(res.session.askingFee);
                                setOfferSellOn(0);
                                setOfferSwapId('');
                                setOfferRole(res.session.expectedRole);
                                setOfferWage(res.session.askingWage);
                                setOfferYears(res.session.askingYears);
                                setOfferReleaseClause(0);
                                setOfferSigningBonus(res.session.askingSigningBonus);
                                setOfferPerfBonus(res.session.askingPerformanceBonus);
                              }}
                              disabled={!windowOpen}
                              className="flex-1 py-1 rounded bg-sky-500/20 hover:bg-sky-500/30 disabled:opacity-40 text-sky-300 font-bold text-[10px] cursor-pointer disabled:cursor-not-allowed"
                            >
                              Negotiate
                            </button>
                            <button
                              onClick={() => {
                                const res = signTransferTarget(world, sp.id);
                                setFeedback({ ok: res.accepted, text: res.message });
                                if (res.accepted) onUpdateWorld(res.world);
                              }}
                              disabled={!windowOpen || club.budget < spFee}
                              className="py-1 px-2 rounded bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-black text-[10px] cursor-pointer disabled:cursor-not-allowed"
                            >
                              Sign
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}

          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-52">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search player name..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={posFilter}
                  onChange={(e) => setPosFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-bold text-white"
                  title="Filter by Position"
                >
                  <option value="ALL">All Positions</option>
                  <optgroup label="Position Groups">
                    <option value="GROUP:GK">All Goalkeepers (GK)</option>
                    <option value="GROUP:DEF">All Defenders (DEF)</option>
                    <option value="GROUP:MID">All Midfielders (MID)</option>
                    <option value="GROUP:FWD">All Forwards (FWD)</option>
                  </optgroup>
                  <optgroup label="Specific Positions">
                    {ALL_POSITIONS.map((pos) => (
                      <option key={pos} value={pos}>
                        {pos}
                      </option>
                    ))}
                  </optgroup>
                </select>

                <select
                  value={ageFilter}
                  onChange={(e) =>
                    setAgeFilter(e.target.value as 'ALL' | 'U18' | '19-22' | '23-27' | '28-32' | '33+')
                  }
                  className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-bold text-white"
                  title="Filter by Age"
                >
                  <option value="ALL">All Ages</option>
                  <option value="U18">15–18 (U18)</option>
                  <option value="19-22">19–22 (Young)</option>
                  <option value="23-27">23–27 (Prime)</option>
                  <option value="28-32">28–32 (Experienced)</option>
                  <option value="33+">33+ (Veteran)</option>
                </select>

                <select
                  value={leagueFilter}
                  onChange={(e) => setLeagueFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs font-bold text-white max-w-52"
                  title="Filter by League"
                >
                  <option value="ALL">All Leagues</option>
                  {world.leagues.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} ({l.country})
                    </option>
                  ))}
                </select>

                <button
                  onClick={() => setFreeOnly((v) => !v)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                    freeOnly
                      ? 'bg-sky-400 text-slate-950'
                      : 'bg-slate-800 text-sky-300 border border-sky-500/30'
                  }`}
                >
                  Free Transfers Only
                </button>
                <button
                  onClick={() => setExpiringOnly((v) => !v)}
                  title="Players with 1 year left on their contract (Bosman pre-contract eligible)"
                  className={`px-3 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                    expiringOnly
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-slate-800 text-amber-300 border border-amber-500/30'
                  }`}
                >
                  Expiring (Bosman)
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-slate-400 uppercase text-[10px] border-b border-slate-800 select-none">
                  <tr>
                    {(
                      [
                        ['name', 'Player', 'text-left'],
                        ['club', 'Club', 'text-left'],
                        ['position', 'Pos', 'text-center'],
                        ['age', 'Age', 'text-center'],
                      ] as [MarketSortKey, string, string][]
                    ).map(([key, label, align]) => (
                      <th
                        key={key}
                        onClick={() => handleMarketSort(key)}
                        className={`py-2 ${align} cursor-pointer hover:text-white transition`}
                      >
                        <span className="inline-flex items-center gap-1">
                          {label}
                          {marketSortKey === key && (
                            <span className="text-emerald-400">
                              {marketSortDir === 'asc' ? '▲' : '▼'}
                            </span>
                          )}
                        </span>
                      </th>
                    ))}
                    <th className="py-2 text-center">
                      <span className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleMarketSort('ovr')}
                          className="cursor-pointer hover:text-white transition uppercase"
                        >
                          OVR{marketSortKey === 'ovr' ? (marketSortDir === 'asc' ? ' ▲' : ' ▼') : ''}
                        </button>
                        <span className="text-slate-600">/</span>
                        <button
                          type="button"
                          onClick={() => handleMarketSort('pot')}
                          className="cursor-pointer hover:text-white transition uppercase"
                        >
                          POT{marketSortKey === 'pot' ? (marketSortDir === 'asc' ? ' ▲' : ' ▼') : ''}
                        </button>
                      </span>
                    </th>
                    {(
                      [
                        ['fee', 'Fee', 'text-right'],
                        ['wage', 'Wage', 'text-right'],
                      ] as [MarketSortKey, string, string][]
                    ).map(([key, label, align]) => (
                      <th
                        key={key}
                        onClick={() => handleMarketSort(key)}
                        className={`py-2 ${align} cursor-pointer hover:text-white transition`}
                      >
                        <span className="inline-flex items-center gap-1">
                          {label}
                          {marketSortKey === key && (
                            <span className="text-emerald-400">
                              {marketSortDir === 'asc' ? '▲' : '▼'}
                            </span>
                          )}
                        </span>
                      </th>
                    ))}
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {marketTargets.map((p) => {
                    const pClub = world.clubs[p.clubId];
                    const isFree = isPlayerFreeTransferEligible(p, world.currentWeek);
                    const fee = isFree ? 0 : p.value;
                    const isShortlisted = (mgr.shortlistPlayerIds ?? []).includes(p.id);
                    return (
                      <tr key={p.id} className="hover:bg-slate-800/40">
                        <td className="py-2.5">
                        <div className="font-bold text-white">{p.name}</div>
                        <div className="text-[10px] text-slate-400">
                          {p.archetype} • {p.playstyle ?? 'Balanced'}
                        </div>
                      </td>
                        <td className="py-2.5 text-slate-300">
                          {pClub?.name} ({pClub?.country})
                        </td>
                        <td className="py-2.5 text-center font-extrabold text-emerald-400">{p.position}</td>
                        <td className="py-2.5 text-center text-slate-300">{p.age}</td>
                        <td className="py-2.5 text-center font-bold text-white">
                          {p.ovr} / <span className="text-amber-300">{p.pot}</span>
                        </td>
                        <td className="py-2.5 text-right font-bold">
                          {isFree ? (
                            <span className="text-emerald-300">FREE ($0)</span>
                          ) : (
                            <span className="text-white">{formatMoney(fee)}</span>
                          )}
                        </td>
                        <td className="py-2.5 text-right text-slate-300">{formatMoney(p.wage)}/wk</td>
                        <td className="py-2.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => {
                                const res = toggleTransferShortlist(world, p.id);
                                setFeedback({ ok: res.accepted, text: res.message });
                                if (res.accepted) onUpdateWorld(res.world);
                              }}
                              title={isShortlisted ? 'Remove from Shortlist' : 'Add to Shortlist (Max 5)'}
                              className={`p-1.5 rounded-lg border text-[11px] cursor-pointer ${
                                isShortlisted
                                  ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                                  : 'bg-slate-800/70 border-slate-700 text-slate-400 hover:text-amber-300'
                              }`}
                            >
                              <Star className={`w-3 h-3 ${isShortlisted ? 'fill-current' : ''}`} />
                            </button>
                            <button
                              onClick={() => {
                                const res = startTransferNegotiation(world, p.id);
                                if (!res.ok || !res.session) {
                                  setFeedback({ ok: false, text: res.message });
                                  return;
                                }
                                setNegSession(res.session);
                                setOfferFee(res.session.askingFee);
                                setOfferSellOn(0);
                                setOfferSwapId('');
                                setOfferRole(res.session.expectedRole);
                                setOfferWage(res.session.askingWage);
                                setOfferYears(res.session.askingYears);
                                setOfferReleaseClause(0);
                                setOfferSigningBonus(res.session.askingSigningBonus);
                                setOfferPerfBonus(res.session.askingPerformanceBonus);
                              }}
                              disabled={!windowOpen}
                              className="px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 disabled:opacity-40 text-sky-300 font-bold text-[11px] cursor-pointer disabled:cursor-not-allowed"
                            >
                              Negotiate
                            </button>
                            <button
                              onClick={() => {
                                setCompareIds((prev) => [prev[1] || p.id, p.id]);
                              }}
                              className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-[11px] cursor-pointer"
                              title="Add to Side-by-Side Comparison"
                            >
                              VS
                            </button>
                            <button
                              onClick={() => {
                                const res = loanInPlayer(world, p.id, false);
                                setFeedback({ ok: res.accepted, text: res.message });
                                if (res.accepted) onUpdateWorld(res.world);
                              }}
                              disabled={!windowOpen || Boolean(p.loanFromClubId)}
                              className="px-2 py-1 rounded-lg bg-purple-500/20 hover:bg-purple-500/30 disabled:opacity-40 text-purple-300 font-bold text-[11px] cursor-pointer disabled:cursor-not-allowed"
                              title="Season Loan (10% value)"
                            >
                              Loan
                            </button>
                            <button
                              onClick={() => {
                                const res = loanInPlayer(world, p.id, true);
                                setFeedback({ ok: res.accepted, text: res.message });
                                if (res.accepted) onUpdateWorld(res.world);
                              }}
                              disabled={!windowOpen || Boolean(p.loanFromClubId)}
                              className="px-2 py-1 rounded-lg bg-fuchsia-500/20 hover:bg-fuchsia-500/30 disabled:opacity-40 text-fuchsia-300 font-bold text-[11px] cursor-pointer disabled:cursor-not-allowed"
                              title="Season Loan with Optional Future Buy Fee (95% value)"
                            >
                              Loan+Buy
                            </button>
                            {p.contractYears <= 1 && (
                              <button
                                onClick={() => {
                                  const res = signPreContract(world, p.id);
                                  if (res.error) {
                                    setFeedback({ ok: false, text: res.error });
                                  } else {
                                    setFeedback({
                                      ok: true,
                                      text: `Pre-contract agreed with ${p.name}! Joins free next season.`,
                                    });
                                    onUpdateWorld(res.world);
                                  }
                                }}
                                disabled={
                                  !windowOpen ||
                                  (mgr.preContracts ?? []).some((pc) => pc.playerId === p.id)
                                }
                                title="Agree a $0 Bosman pre-contract to join next season"
                                className="px-2 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 disabled:opacity-40 text-amber-300 font-bold text-[11px] cursor-pointer disabled:cursor-not-allowed"
                              >
                                {(mgr.preContracts ?? []).some((pc) => pc.playerId === p.id)
                                  ? 'Agreed'
                                  : 'Pre-Contract'}
                              </button>
                            )}
                            <button
                              onClick={() => {
                                const res = signTransferTarget(world, p.id);
                                setFeedback({ ok: res.accepted, text: res.message });
                                if (res.accepted) onUpdateWorld(res.world);
                              }}
                              disabled={!windowOpen || club.budget < fee}
                              className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-black text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                            >
                              <ArrowRightLeft className="w-3 h-3" /> Sign
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Active Loans (Buy Options & Early Recall) + Side-by-Side Player Comparison */}
          {(() => {
            const loanedInWithOption = rawSquad.filter((p) => Boolean(p.loanFromClubId && p.loanBuyOptionFee));
            const loanedOutPlayers = Object.values(world.players).filter((p) => p.loanFromClubId === club.id);
            const pA = world.players[compareIds[0]] ?? rawSquad[0];
            const pB = world.players[compareIds[1]] ?? rawSquad[1];
            const pool = [...rawSquad, ...marketTargets.slice(0, 60)];
            return (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
                  <h3 className="text-sm font-black text-white">Active Loans (Buy Options &amp; Recall)</h3>
                  {loanedInWithOption.length === 0 && loanedOutPlayers.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No active loan buy options or loaned-out players. Use Loan+Buy in the market or loan out squad players.
                    </p>
                  ) : (
                    <div className="space-y-2 text-xs">
                      {loanedInWithOption.map((lp) => (
                        <div
                          key={lp.id}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-950/70 border border-slate-800"
                        >
                          <div>
                            <div className="font-bold text-white">
                              {lp.name} ({lp.position} • {lp.ovr} OVR)
                            </div>
                            <div className="text-[10px] text-fuchsia-300">
                              On loan from {world.clubs[lp.loanFromClubId!]?.name ?? 'Club'} • Buy Option:{' '}
                              {formatMoney(lp.loanBuyOptionFee!)}
                            </div>
                          </div>
                          <button
                            onClick={() => {
                              const res = exerciseLoanBuyOption(world, lp.id);
                              setFeedback({ ok: res.accepted, text: res.message });
                              if (res.accepted) onUpdateWorld(res.world);
                            }}
                            disabled={club.budget < (lp.loanBuyOptionFee ?? 0)}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-black text-[11px] cursor-pointer"
                          >
                            Buy Now
                          </button>
                        </div>
                      ))}
                      {loanedOutPlayers.map((op) => {
                        const avgRat =
                          op.seasonApps > 0 ? (op.seasonRatingSum / op.seasonApps).toFixed(1) : '—';
                        const ovrDelta = op.ovr - (op.seasonStartOvr ?? op.ovr);
                        return (
                          <div
                            key={op.id}
                            className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-950/70 border border-slate-800"
                          >
                            <div>
                              <div className="font-bold text-white flex items-center gap-1.5 flex-wrap">
                                <span>
                                  {op.name} ({op.position} • {op.ovr} OVR)
                                </span>
                                {ovrDelta !== 0 && (
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-black ${
                                      ovrDelta > 0
                                        ? 'bg-emerald-500/20 text-emerald-300'
                                        : 'bg-rose-500/20 text-rose-300'
                                    }`}
                                  >
                                    {ovrDelta > 0 ? `+${ovrDelta}` : ovrDelta} OVR
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-sky-300">
                                Loaned to {world.clubs[op.clubId]?.name ?? 'Club'} • {op.seasonApps} Apps •{' '}
                                {op.seasonGoals}G {op.seasonAssists}A • Avg {avgRat}
                              </div>
                            </div>
                            <button
                              onClick={() => {
                                const res = recallLoanedPlayer(world, op.id);
                                setFeedback({ ok: res.accepted, text: res.message });
                                if (res.accepted) onUpdateWorld(res.world);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-[11px] cursor-pointer shrink-0"
                            >
                              Recall
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-black text-white">Side-by-Side Player Comparison</h3>
                    <span className="text-[10px] text-slate-400">Click VS in market or select below</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <select
                      value={pA?.id ?? ''}
                      onChange={(e) => setCompareIds(([_, b]) => [e.target.value, b])}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-bold"
                    >
                      {pool.map((pl) => (
                        <option key={`a-${pl.id}`} value={pl.id}>
                          {pl.name} ({pl.position} • {pl.ovr})
                        </option>
                      ))}
                    </select>
                    <select
                      value={pB?.id ?? ''}
                      onChange={(e) => setCompareIds(([a]) => [a, e.target.value])}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-white font-bold"
                    >
                      {pool.map((pl) => (
                        <option key={`b-${pl.id}`} value={pl.id}>
                          {pl.name} ({pl.position} • {pl.ovr})
                        </option>
                      ))}
                    </select>
                  </div>
                  {pA && pB && (
                    <div className="space-y-1.5 text-xs bg-slate-950/70 border border-slate-800 rounded-xl p-3">
                      <div className="flex justify-between font-black border-b border-slate-800 pb-1.5">
                        <span className="text-emerald-300 truncate">{pA.name} ({pA.ovr}/{pA.pot})</span>
                        <span className="text-slate-500 px-2">vs</span>
                        <span className="text-sky-300 truncate">{pB.name} ({pB.ovr}/{pB.pot})</span>
                      </div>
                      {(
                        [
                          { label: 'PAC', a: pA.attributes.pac, b: pB.attributes.pac },
                          { label: 'SHO', a: pA.attributes.sho, b: pB.attributes.sho },
                          { label: 'PAS', a: pA.attributes.pas, b: pB.attributes.pas },
                          { label: 'DRI', a: pA.attributes.dri, b: pB.attributes.dri },
                          { label: 'DEF', a: pA.attributes.def, b: pB.attributes.def },
                          { label: 'PHY', a: pA.attributes.phy, b: pB.attributes.phy },
                        ] as const
                      ).map((row) => (
                        <div key={row.label} className="flex items-center justify-between text-[11px]">
                          <span className={row.a > row.b ? 'font-black text-emerald-400' : 'text-slate-300'}>
                            {row.a}
                          </span>
                          <span className="text-slate-500 font-bold">{row.label}</span>
                          <span className={row.b > row.a ? 'font-black text-sky-400' : 'text-slate-300'}>
                            {row.b}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* YOUTH ACADEMY */}
      {tab === 'ACADEMY' && (() => {
        const hiredScouts = mgr.youthScouts ?? [];
        const availableScouts = mgr.availableScouts ?? generateScoutMarket(club.country);
        const sortedCountries = [
          club.country,
          ...RECOGNIZED_NATIONALITIES.filter((c) => c !== club.country),
        ];

        return (
          <div className="space-y-6">
            {/* Academy Header & Budget */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-black text-white text-base flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400" /> Youth Academy &amp; Scouting Network
                </h2>
                <p className="text-xs text-slate-400">
                  Hire up to {staffLimit} scouts (1–5★ Experience &amp; Judgement) and assign them to any country for monthly youth reports. Big Five European nations yield higher-potential prospects, while domestic scouting in {club.country} costs 50% less.
                </p>
              </div>
              <div className="flex items-center gap-4">
                <div className="px-3 py-2 rounded-xl border border-slate-800 bg-slate-950/70 text-right">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">BUDGET</div>
                  <div className="text-sm font-black text-emerald-400">{formatMoney(club.budget)}</div>
                </div>
                <div className="px-3 py-2 rounded-xl border border-slate-800 bg-slate-950/70 text-right">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Active Scouts</div>
                  <div className="text-sm font-black text-white">{hiredScouts.length} / {staffLimit}</div>
                </div>
              </div>
            </div>

            {/* Hired Scouts */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
              <h3 className="font-black text-white text-sm flex items-center gap-2">
                <Globe className="w-4 h-4 text-sky-400" /> Your Youth Scouts ({hiredScouts.length}/{staffLimit})
              </h3>

              {hiredScouts.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No scouts hired yet. Recruit a scout from the Scout Market below to begin monthly youth scouting.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {hiredScouts.map((scout) => {
                    const selectedCountry =
                      scoutCountrySelection[scout.id] ?? scout.assignedCountry ?? club.country;
                    const selectedDuration =
                      scoutDurationSelection[scout.id] ?? scout.missionDurationMonths ?? 3;
                    const selectedPosFocus =
                      scoutPosFocusSelection[scout.id] ?? scout.focusPosition ?? 'ALL';
                    const selectedPlaystyle =
                      scoutPlaystyleSelection[scout.id] ?? scout.focusPlaystyle ?? 'ANY';
                    const selectedArchetype =
                      scoutArchetypeSelection[scout.id] ?? scout.focusArchetype ?? 'ANY';
                    const missionCost = getScoutingMissionCost(
                      scout,
                      selectedCountry,
                      club.country,
                      selectedDuration
                    );
                    const isDomestic = selectedCountry === club.country;
                    const isCurrentAssignment = scout.assignedCountry === selectedCountry;

                    return (
                      <div
                        key={scout.id}
                        className="p-4 rounded-xl border border-slate-800 bg-slate-950/70 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="font-extrabold text-sm text-white">{scout.name}</div>
                              <div className="text-[11px] text-slate-400">{scout.nationality}</div>
                            </div>
                            <button
                              onClick={() => {
                                onUpdateWorld(fireYouthScout(world, scout.id));
                                setFeedback({ ok: true, text: `Released scout ${scout.name}.` });
                              }}
                              title="Release Scout"
                              className="p-1.5 rounded-lg border border-slate-800 hover:border-rose-500/50 hover:text-rose-400 text-slate-400 transition cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-[11px] pt-1">
                            <div className="p-2 rounded-lg bg-slate-900/80 border border-slate-800/80">
                              <div className="text-slate-400">Experience (Qty)</div>
                              <div className="text-amber-400 font-bold tracking-tight">
                                {renderStars(scout.experienceStars)}
                              </div>
                            </div>
                            <div className="p-2 rounded-lg bg-slate-900/80 border border-slate-800/80">
                              <div className="text-slate-400">Judgement (Quality)</div>
                              <div className="text-emerald-400 font-bold tracking-tight">
                                {renderStars(scout.judgementStars)}
                              </div>
                            </div>
                          </div>

                          <div className="text-xs text-slate-300 flex items-center justify-between gap-2">
                            <span>
                              Status:{' '}
                              {scout.assignedCountry ? (
                                <span className="text-emerald-300 font-bold">
                                  Scouting {scout.assignedCountry}
                                  {scout.monthsRemaining ? ` (${scout.monthsRemaining} mo left)` : ''}
                                </span>
                              ) : (
                                <span className="text-slate-400">Unassigned</span>
                              )}
                            </span>
                            <span className="text-[11px] text-rose-300 font-bold">
                              Contract: {formatMoney(scout.weeklyWage ?? 3500)}/wk
                            </span>
                          </div>
                        </div>

                        <div className="space-y-2 pt-2 border-t border-slate-800/80">
                          <label className="block text-[11px] text-slate-400">
                            Target Country
                            <select
                              value={selectedCountry}
                              onChange={(e) =>
                                setScoutCountrySelection((prev) => ({
                                  ...prev,
                                  [scout.id]: e.target.value,
                                }))
                              }
                              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500"
                            >
                              {sortedCountries.map((country) => (
                                <option key={country} value={country}>
                                  {country}
                                  {country === club.country ? ' (Domestic - 50% off)' : ''}
                                </option>
                              ))}
                            </select>
                          </label>

                          <div>
                            <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                              <span>Mission Length</span>
                              <span className="text-sky-300 font-bold">
                                {selectedDuration} {selectedDuration === 1 ? 'Month' : 'Months'}
                              </span>
                            </div>
                            <input
                              type="range"
                              min={1}
                              max={12}
                              step={1}
                              value={selectedDuration}
                              onChange={(e) =>
                                setScoutDurationSelection((prev) => ({
                                  ...prev,
                                  [scout.id]: Number(e.target.value),
                                }))
                              }
                              className="w-full accent-sky-400 cursor-pointer"
                            />
                          </div>

                          <div className="grid grid-cols-3 gap-1.5">
                            <select
                              value={selectedPosFocus}
                              onChange={(e) =>
                                setScoutPosFocusSelection((prev) => ({
                                  ...prev,
                                  [scout.id]: e.target.value,
                                }))
                              }
                              title="Position Focus"
                              className="rounded-lg border border-slate-700 bg-slate-900 px-1.5 py-1 text-[10px] text-white"
                            >
                              <option value="ALL">Any Pos</option>
                              <option value="GROUP:GK">GK</option>
                              <option value="GROUP:DEF">DEF</option>
                              <option value="GROUP:MID">MID</option>
                              <option value="GROUP:FWD">FWD</option>
                              {ALL_POSITIONS.map((pos) => (
                                <option key={pos} value={pos}>
                                  {pos}
                                </option>
                              ))}
                            </select>
                            <select
                              value={selectedPlaystyle}
                              onChange={(e) =>
                                setScoutPlaystyleSelection((prev) => ({
                                  ...prev,
                                  [scout.id]: e.target.value as Playstyle | 'ANY',
                                }))
                              }
                              title="Playstyle Focus"
                              className="rounded-lg border border-slate-700 bg-slate-900 px-1.5 py-1 text-[10px] text-white"
                            >
                              <option value="ANY">Any Style</option>
                              {PLAYSTYLES.map((ps) => (
                                <option key={ps} value={ps}>
                                  {ps}
                                </option>
                              ))}
                            </select>
                            <select
                              value={selectedArchetype}
                              onChange={(e) =>
                                setScoutArchetypeSelection((prev) => ({
                                  ...prev,
                                  [scout.id]: e.target.value as Archetype | 'ANY',
                                }))
                              }
                              title="Archetype Focus"
                              className="rounded-lg border border-slate-700 bg-slate-900 px-1.5 py-1 text-[10px] text-white"
                            >
                              <option value="ANY">Any Arch.</option>
                              {ALL_ARCHETYPES.map((arch) => (
                                <option key={arch} value={arch}>
                                  {arch}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => {
                                const res = sendScoutToCountry(world, scout.id, selectedCountry, {
                                  durationMonths: selectedDuration,
                                  focusPosition: selectedPosFocus,
                                  focusPlaystyle: selectedPlaystyle,
                                  focusArchetype: selectedArchetype,
                                });
                                setFeedback({ ok: res.accepted, text: res.message });
                                if (res.accepted) onUpdateWorld(res.world);
                              }}
                              disabled={isCurrentAssignment || club.budget < missionCost}
                              className="flex-1 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-black text-xs cursor-pointer disabled:cursor-not-allowed"
                            >
                              {isCurrentAssignment
                                ? `Assigned to ${selectedCountry}`
                                : `Send Scout (${formatMoney(missionCost)}${isDomestic ? ' • Domestic' : ''})`}
                            </button>
                            {scout.assignedCountry && (
                              <button
                                onClick={() => {
                                  const res = recallYouthScout(world, scout.id);
                                  setFeedback({ ok: res.accepted, text: res.message });
                                  if (res.accepted) onUpdateWorld(res.world);
                                }}
                                className="px-3 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs cursor-pointer shrink-0"
                                title="Recall Scout Early (50% refund on unused months)"
                              >
                                Recall
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Scout Market */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-black text-white text-sm flex items-center gap-2">
                    <Star className="w-4 h-4 text-amber-400" /> Scout Recruitment Market
                  </h3>
                  <p className="text-xs text-slate-400">
                    Higher Experience scouts find more players each month; higher Judgement scouts uncover better OVR &amp; potential.
                  </p>
                </div>
                <button
                  onClick={() => onUpdateWorld(refreshScoutMarket(world))}
                  className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Refresh Market
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {availableScouts.map((s) => {
                  const canHire = hiredScouts.length < staffLimit && club.budget >= s.hireCost;
                  return (
                    <div
                      key={s.id}
                      className="p-3.5 rounded-xl border border-slate-800 bg-slate-950/70 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold text-sm text-white">{s.name}</span>
                          <span className="text-[11px] font-bold text-emerald-400">
                            {formatMoney(s.hireCost)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-400">
                          <span>{s.nationality}</span>
                          <span className="text-rose-300 font-bold">
                            Contract: {formatMoney(s.weeklyWage ?? 3500)}/wk (Fixed)
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] pt-1">
                          <span className="text-slate-400">
                            Exp:{' '}
                            <span className="text-amber-400 font-bold">{renderStars(s.experienceStars)}</span>
                          </span>
                          <span className="text-slate-400">
                            Jud:{' '}
                            <span className="text-emerald-400 font-bold">{renderStars(s.judgementStars)}</span>
                          </span>
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          const res = hireYouthScout(world, s.id);
                          setFeedback({ ok: res.accepted, text: res.message });
                          if (res.accepted) onUpdateWorld(res.world);
                        }}
                        disabled={!canHire}
                        className="w-full py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-black text-xs inline-flex items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        {hiredScouts.length >= staffLimit
                          ? `Scout Slots Full (${staffLimit}/${staffLimit})`
                          : `Hire (${formatMoney(s.hireCost)})`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Scouted Reports (Sign to Youth Academy for fixed fee) */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-black text-white text-sm flex items-center gap-2">
                    <Search className="w-4 h-4 text-sky-400" /> Scouted Reports ({(mgr.youthScoutReports ?? []).length})
                  </h3>
                  <p className="text-xs text-slate-400">
                    Sign promising scouted players into your Youth Academy for a fixed {formatMoney(YOUTH_ACADEMY_SIGNING_FEE)} fee (regardless of age or OVR).
                  </p>
                </div>
              </div>

              {(mgr.youthScoutReports ?? []).length === 0 ? (
                <p className="text-xs text-slate-500">
                  No new scout reports. Dispatch a scout to a country to discover prospects.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {(mgr.youthScoutReports ?? []).map((r) => {
                    const academyFull =
                      mgr.youthProspects.length >= getYouthAcademyCapacity(club, world.leagues);
                    const canSign = !academyFull && club.budget >= YOUTH_ACADEMY_SIGNING_FEE;
                    return (
                      <div
                        key={r.id}
                        className="p-4 rounded-xl border border-slate-800 bg-slate-950/70 flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="font-extrabold text-sm text-white">{r.name}</span>
                            <span className="text-xs font-black text-emerald-400">{r.position}</span>
                          </div>
                          <div className="text-xs text-slate-400 mt-1">
                            {r.nationality} • Age {r.age} • {r.archetype} • {r.playstyle ?? 'Balanced'}
                          </div>
                          <div className="flex items-center gap-4 text-xs mt-2">
                            <span>
                              OVR: <strong className="text-white">{r.ovr}</strong>
                            </span>
                            <span>
                              POT: <strong className="text-amber-300">{r.pot}</strong>
                            </span>
                            <span>
                              Dev: <strong className="text-sky-300">{(r.developmentRate ?? 1).toFixed(2)}x</strong>
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => {
                              const res = signProspectToYouthAcademy(world, r.id);
                              setFeedback({ ok: res.accepted, text: res.message });
                              if (res.accepted) onUpdateWorld(res.world);
                            }}
                            disabled={!canSign}
                            className="flex-1 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-black text-xs cursor-pointer disabled:cursor-not-allowed"
                          >
                            {academyFull
                              ? 'Academy Full'
                              : `Sign (${formatMoney(YOUTH_ACADEMY_SIGNING_FEE)})`}
                          </button>
                          <button
                            onClick={() => onUpdateWorld(dismissScoutReport(world, r.id))}
                            className="px-3 py-2 rounded-lg border border-slate-700 hover:border-rose-500/60 hover:text-rose-400 text-slate-300 text-xs font-bold cursor-pointer"
                          >
                            Dismiss
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Youth Prospects */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
              <h3 className="font-black text-white text-sm flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-400" /> Youth Academy Prospects ({mgr.youthProspects.length} / {getYouthAcademyCapacity(club, world.leagues)})
              </h3>

              {/* Senior Contract Negotiation for Youth Promotion */}
              {negSession && negSession.isYouthPromotion && (() => {
                const yp = mgr.youthProspects.find((p) => p.id === negSession.playerId);
                if (!yp) return null;
                return (
                  <div className="rounded-2xl border border-emerald-500/40 bg-slate-950/90 p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                          Senior Squad Contract Negotiation • Academy Graduate
                        </div>
                        <h4 className="font-black text-white text-base">
                          {yp.name} ({yp.position} • {yp.ovr} OVR / {yp.pot} POT) • Age {yp.age}
                        </h4>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-bold text-slate-300">
                          Patience:{' '}
                          <span className={negSession.playerPatience <= 1 ? 'text-rose-400' : 'text-amber-300'}>
                            {negSession.playerPatience}/3
                          </span>
                        </span>
                        <button
                          onClick={() => setNegSession(null)}
                          className="p-1.5 rounded-lg border border-slate-700 text-slate-400 hover:text-white cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-200">
                      {negSession.lastResponse}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-400 mb-1">
                          Squad Role (Expects: {negSession.expectedRole})
                        </label>
                        <select
                          value={offerRole}
                          disabled={negSession.status !== 'ACTIVE'}
                          onChange={(e) => setOfferRole(e.target.value as SquadRole)}
                          className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm font-bold text-white"
                        >
                          {SQUAD_ROLES.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-400 mb-1">
                          Contract Length (Asking: {negSession.askingYears}y)
                        </label>
                        <select
                          value={offerYears}
                          disabled={negSession.status !== 'ACTIVE'}
                          onChange={(e) => setOfferYears(Number(e.target.value))}
                          className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm font-bold text-white"
                        >
                          {[1, 2, 3, 4, 5].map((y) => (
                            <option key={y} value={y}>
                              {y} {y === 1 ? 'Year' : 'Years'}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-400 mb-1">
                          Release Clause ($ — 0 = None)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={250000}
                          disabled={negSession.status !== 'ACTIVE'}
                          value={offerReleaseClause}
                          onChange={(e) => setOfferReleaseClause(Math.max(0, Number(e.target.value)))}
                          className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm font-bold text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-400 mb-1">
                          Weekly Wage ($/wk) (Asking: {formatMoney(negSession.askingWage)})
                        </label>
                        <input
                          type="number"
                          min={500}
                          step={250}
                          disabled={negSession.status !== 'ACTIVE'}
                          value={offerWage}
                          onChange={(e) => setOfferWage(Math.max(500, Number(e.target.value)))}
                          className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm font-bold text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-400 mb-1">
                          Signing Bonus ($) (Asking: {formatMoney(negSession.askingSigningBonus)})
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={1000}
                          disabled={negSession.status !== 'ACTIVE'}
                          value={offerSigningBonus}
                          onChange={(e) => setOfferSigningBonus(Math.max(0, Number(e.target.value)))}
                          className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm font-bold text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-400 mb-1">
                          Performance Bonus ($) (Asking: {formatMoney(negSession.askingPerformanceBonus)})
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={250}
                          disabled={negSession.status !== 'ACTIVE'}
                          value={offerPerfBonus}
                          onChange={(e) => setOfferPerfBonus(Math.max(0, Number(e.target.value)))}
                          className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm font-bold text-white"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2">
                      <button
                        onClick={() => setNegSession(null)}
                        className="px-4 py-2 rounded-xl border border-slate-700 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
                      >
                        Cancel
                      </button>
                      {negSession.status === 'ACTIVE' && (
                        <button
                          onClick={() => {
                            const res = submitPlayerOffer(world, negSession, {
                              role: offerRole,
                              years: offerYears,
                              wage: offerWage,
                              releaseClause: offerReleaseClause,
                              signingBonus: offerSigningBonus,
                              performanceBonus: offerPerfBonus,
                            });
                            setNegSession(res.session);
                            setFeedback({
                              ok: res.completed || res.session.status === 'ACTIVE',
                              text: res.message,
                            });
                            if (res.completed || res.session.status === 'WALKED_AWAY') {
                              onUpdateWorld(res.world);
                              if (res.completed) setNegSession(null);
                            }
                          }}
                          disabled={club.budget < offerSigningBonus}
                          className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-black text-xs cursor-pointer disabled:cursor-not-allowed"
                        >
                          Submit Senior Contract
                        </button>
                      )}
                    </div>
                  </div>
                );
              })()}

              {mgr.youthProspects.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No prospects currently signed to your academy. Sign prospects from Scouted Reports above!
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {mgr.youthProspects.map((y) => {
                    const yGroup = getPositionGroup(y.position);
                    const seniorPeers = rawSquad
                      .filter((p) => getPositionGroup(p.position) === yGroup)
                      .sort((a, b) => b.ovr - a.ovr);
                    const topPeer = seniorPeers[0];
                    const ovrGap = topPeer ? y.ovr - topPeer.ovr : 0;
                    const rolePreview =
                      !topPeer || ovrGap >= -2
                        ? { label: 'Starter-Ready', cls: 'bg-emerald-500/20 text-emerald-300' }
                        : ovrGap >= -7
                        ? { label: 'Rotation Option', cls: 'bg-sky-500/20 text-sky-300' }
                        : { label: 'Development Backup', cls: 'bg-slate-800 text-slate-300' };
                    return (
                    <div
                      key={y.id}
                      className="p-4 rounded-xl border border-slate-800 bg-slate-950/70 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="font-extrabold text-sm text-white">{y.name}</span>
                          <span className="text-xs font-black text-emerald-400">{y.position}</span>
                        </div>
                        <div className="text-xs text-slate-400 mt-1">
                          {y.nationality} • Age {y.age} • {y.archetype} • {y.playstyle ?? 'Balanced'}
                        </div>
                        <div className="flex items-center gap-4 text-xs mt-2">
                          <span>
                            OVR: <strong className="text-white">{y.ovr}</strong>
                          </span>
                          <span>
                            POT: <strong className="text-amber-300">{y.pot}</strong>
                          </span>
                          <span>
                            Dev: <strong className="text-sky-300">{(y.developmentRate ?? 1).toFixed(2)}x</strong>
                          </span>
                        </div>
                        <div className="mt-2 pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2 text-[10px]">
                          <span className={`px-1.5 py-0.5 rounded font-black ${rolePreview.cls}`}>
                            {rolePreview.label}
                          </span>
                          <span className="text-slate-400 truncate">
                            {topPeer
                              ? `Top ${yGroup}: ${topPeer.name} (${topPeer.ovr})`
                              : `No senior ${yGroup} in squad`}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => {
                            const res = startYouthPromotionNegotiation(world, y.id);
                            if (!res.ok || !res.session) {
                              setFeedback({ ok: false, text: res.message });
                              return;
                            }
                            setNegSession(res.session);
                            setOfferRole(res.session.expectedRole);
                            setOfferWage(res.session.askingWage);
                            setOfferYears(res.session.askingYears);
                            setOfferReleaseClause(0);
                            setOfferSigningBonus(res.session.askingSigningBonus);
                            setOfferPerfBonus(res.session.askingPerformanceBonus);
                          }}
                          className="flex-1 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" /> Promote (Negotiate)
                        </button>
                        <button
                          onClick={() => onUpdateWorld(releaseYouthProspect(world, y.id))}
                          title="Release Prospect"
                          className="px-3 py-2 rounded-lg border border-slate-700 hover:border-rose-500/60 hover:text-rose-400 text-slate-300 text-xs font-bold cursor-pointer"
                        >
                          Release
                        </button>
                      </div>
                    </div>
                  );
                  })}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* CLUB FINANCES & STADIUM BUILDING */}
      {tab === 'FINANCES' && (() => {
        const hiredScouts = mgr.youthScouts ?? [];
        const hiredCoaches = mgr.coaches ?? [];
        const finances = getClubFinancesBreakdown(
          club,
          world.players,
          hiredScouts,
          hiredCoaches,
          world.currentWeek,
          world.totalWeeks,
          mgr.merchSpikeWeeks ?? 0
        );
        const seasonTicketRev = mgr.seasonTicketRevenue ?? 0;
        const seasonMerchRev = mgr.seasonMerchRevenue ?? 0;
        const seasonWageCost = mgr.seasonWageExpense ?? 0;
        const seasonScoutWageCost = mgr.seasonScoutWageExpense ?? 0;
        const seasonCoachWageCost = mgr.seasonCoachWageExpense ?? 0;
        const seasonStadiumSpend = mgr.seasonStadiumSpend ?? 0;

        return (
          <div className="space-y-6">
            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                <div className="text-[11px] font-bold uppercase text-emerald-300">BUDGET</div>
                <div className="text-2xl font-black text-white mt-1">{formatMoney(club.budget)}</div>
                <div className="text-[11px] text-slate-300 mt-1">Available for transfers &amp; stadium</div>
              </div>
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
                <div className="text-[11px] font-bold uppercase text-amber-300">Club Popularity</div>
                <div className="text-2xl font-black text-white mt-1">{finances.popularity} / 100</div>
                <div className="text-[11px] text-slate-300 mt-1">
                  Drives ticket fill (~{finances.fillRatePct}% ±5% σ) &amp; merch
                </div>
              </div>
              <div className="rounded-2xl border border-sky-500/30 bg-sky-500/10 p-4">
                <div className="text-[11px] font-bold uppercase text-sky-300">Current Stadium</div>
                <div className="text-lg font-black text-white mt-1 truncate">{club.stadium}</div>
                <div className="text-[11px] text-slate-300 mt-1">
                  {finances.stadiumCapacity.toLocaleString()} seats • Tier {finances.stadiumTier}/6
                </div>
              </div>
              <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
                <div className="text-[11px] font-bold uppercase text-slate-400">Projected Weekly Net</div>
                <div
                  className={`text-2xl font-black mt-1 ${
                    finances.projectedWeeklyNet >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {finances.projectedWeeklyNet >= 0 ? '+' : ''}
                  {formatMoney(finances.projectedWeeklyNet)}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">Ticket avg + Merch − Wages</div>
              </div>
            </div>

            {/* Weekly Cashflow & Season Ledger */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
                <h3 className="font-black text-white text-sm flex items-center gap-2">
                  <Landmark className="w-4 h-4 text-emerald-400" /> Revenue &amp; Expense Projections
                </h3>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div>
                      <div className="font-bold text-white">Matchday Ticket Revenue (Home)</div>
                      <div className="text-[11px] text-slate-400">
                        ~{finances.expectedAttendance.toLocaleString()} / {finances.stadiumCapacity.toLocaleString()} attendance (${finances.avgTicketPrice} avg ticket)
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-black text-emerald-400">
                        +{formatMoney(finances.perHomeMatchTicketRevenue)}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        ~{formatMoney(finances.weeklyAvgTicketRevenue)}/wk avg
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div>
                      <div className="font-bold text-white flex items-center gap-2">
                        <span>Weekly Merchandise Revenue</span>
                        {finances.merchSpikeActive && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[9px] font-black">
                            TROPHY SPIKE +45%
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Popularity {finances.popularity}/100 • Seasonal demand {finances.merchSeasonalFactor.toFixed(2)}x (peaks Wk 1)
                      </div>
                    </div>
                    <div className="font-black text-emerald-400">
                      +{formatMoney(finances.weeklyMerchRevenue)}/wk
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div>
                      <div className="font-bold text-white">Weekly Squad Wage Bill</div>
                      <div className="text-[11px] text-slate-400">
                        {rawSquad.length} contracted players
                      </div>
                    </div>
                    <div className="font-black text-rose-400">
                      -{formatMoney(finances.weeklyWageBill)}/wk
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div>
                      <div className="font-bold text-white">Weekly Scout Contracts</div>
                      <div className="text-[11px] text-slate-400">
                        {hiredScouts.length} active youth scouts (non-negotiable)
                      </div>
                    </div>
                    <div className="font-black text-rose-400">
                      -{formatMoney(finances.weeklyScoutWageBill)}/wk
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div>
                      <div className="font-bold text-white">Weekly Coach Contracts</div>
                      <div className="text-[11px] text-slate-400">
                        {hiredCoaches.length} active coaches
                      </div>
                    </div>
                    <div className="font-black text-rose-400">
                      -{formatMoney(finances.weeklyCoachWageBill)}/wk
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div>
                      <div className="font-bold text-white">Weekly Stadium Maintenance</div>
                      <div className="text-[11px] text-slate-400">
                        Fixed upkeep for Tier {finances.stadiumTier} ({finances.stadiumCapacity.toLocaleString()} seats)
                      </div>
                    </div>
                    <div className="font-black text-rose-400">
                      -{formatMoney(finances.weeklyStadiumMaintenance)}/wk
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
                <h3 className="font-black text-white text-sm">Season {world.season} Ledger</h3>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-slate-400">Ticket Revenue</div>
                    <div className="text-base font-black text-emerald-400 mt-1">
                      +{formatMoney(seasonTicketRev)}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-slate-400">Merchandise Revenue</div>
                    <div className="text-base font-black text-emerald-400 mt-1">
                      +{formatMoney(seasonMerchRev)}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-slate-400">Player Wages Paid</div>
                    <div className="text-base font-black text-rose-400 mt-1">
                      -{formatMoney(seasonWageCost)}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-slate-400">Scout &amp; Coach Contracts</div>
                    <div className="text-base font-black text-rose-400 mt-1">
                      -{formatMoney(seasonScoutWageCost + seasonCoachWageCost)}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-slate-400">Stadium Maintenance</div>
                    <div className="text-base font-black text-rose-400 mt-1">
                      -{formatMoney(mgr.seasonStadiumMaintenance ?? 0)}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div className="text-slate-400">Stadium Investment</div>
                    <div className="text-base font-black text-amber-300 mt-1">
                      -{formatMoney(seasonStadiumSpend)}
                    </div>
                  </div>
                </div>
                <p className="text-[11px] text-slate-400">
                  Tip: Winning matches and expanding your stadium boosts Club Popularity, increasing both ticket prices and merchandise income.
                </p>
              </div>
            </div>

            {/* Stadium Building */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
              <div>
                <h3 className="font-black text-white text-base flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-sky-400" /> Stadium Building &amp; Expansion
                </h3>
                <p className="text-xs text-slate-400">
                  Upgrade your club&apos;s stadium to unlock higher seating capacity, larger matchday gate receipts, and permanent popularity growth.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {STADIUM_TIERS.map((tier) => {
                  const isCurrent = finances.stadiumTier === tier.tier;
                  const isCompleted = finances.stadiumTier > tier.tier;
                  const canAfford = club.budget >= tier.cost;
                  const projectedTicketAtTier =
                    Math.round(tier.capacity * clamp(finances.popularity / 100, 0.05, 1.0)) *
                    finances.avgTicketPrice;

                  return (
                    <div
                      key={tier.tier}
                      className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                        isCurrent
                          ? 'border-emerald-500/60 bg-emerald-500/10'
                          : isCompleted
                          ? 'border-slate-800 bg-slate-950/40 opacity-70'
                          : 'border-slate-800 bg-slate-950/70'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-black uppercase tracking-wider text-sky-400">
                            Tier {tier.tier}
                          </span>
                          {isCurrent && (
                            <span className="px-2 py-0.5 rounded bg-emerald-500 text-slate-950 text-[10px] font-black">
                              Current
                            </span>
                          )}
                          {isCompleted && (
                            <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-400 text-[10px] font-bold">
                              Surpassed
                            </span>
                          )}
                        </div>
                        <div className="font-black text-sm text-white">{tier.name}</div>
                        <div className="text-xs font-extrabold text-emerald-300">
                          {tier.capacity.toLocaleString()} Seats
                        </div>
                        <p className="text-[11px] text-slate-400">{tier.description}</p>
                        <div className="pt-1 text-[11px] space-y-0.5 text-slate-300">
                          <div>
                            Est. Home Gate:{' '}
                            <strong className="text-white">{formatMoney(projectedTicketAtTier)}</strong>
                          </div>
                          {tier.popularityBoost > 0 && (
                            <div>
                              Popularity Boost:{' '}
                              <strong className="text-amber-300">+{tier.popularityBoost}</strong>
                            </div>
                          )}
                        </div>
                      </div>

                      {!isCurrent && !isCompleted && (
                        <button
                          onClick={() => {
                            const res = buildOrUpgradeStadium(world, tier.tier);
                            setFeedback({ ok: res.accepted, text: res.message });
                            if (res.accepted) onUpdateWorld(res.world);
                          }}
                          disabled={!canAfford}
                          className="w-full py-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-black text-xs cursor-pointer disabled:cursor-not-allowed"
                        >
                          Build ({formatMoney(tier.cost)})
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}

      {/* NOTIFICATIONS & ACTION ALERTS */}
      {tab === 'NOTIFICATIONS' && (() => {
        const expiringPlayers = rawSquad
          .filter((p) => p.contractYears <= 1)
          .sort((a, b) => a.contractYears - b.contractYears || b.ovr - a.ovr);
        const scoutReports = mgr.youthScoutReports ?? [];
        const hiredScouts = mgr.youthScouts ?? [];
        const unassignedScouts = hiredScouts.filter((s) => !s.assignedCountry);
        const hiredCoaches = mgr.coaches ?? [];
        const finances = getClubFinancesBreakdown(
          club,
          world.players,
          hiredScouts,
          hiredCoaches,
          world.currentWeek,
          world.totalWeeks,
          mgr.merchSpikeWeeks ?? 0
        );
        const jobOffers = mgr.jobOffers ?? [];
        const inbox = mgr.notifications ?? [];
        const validXiCount = (mgr.startingXiIds ?? []).filter((id) =>
          club.playerIds.includes(id)
        ).length;

        return (
          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-black text-white text-base flex items-center gap-2">
                  <Bell className="w-4 h-4 text-amber-400" /> Manager Notifications &amp; Reminders
                </h2>
                <p className="text-xs text-slate-400">
                  Expiring contracts, youth scouting reports, finished scout terms, and club alerts.
                </p>
              </div>
              {inbox.length > 0 && (
                <button
                  onClick={() => onUpdateWorld(clearManagerNotifications(world))}
                  className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-300 cursor-pointer"
                >
                  Clear Inbox ({inbox.length})
                </button>
              )}
            </div>

            {/* Expiring Contracts */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-black text-white text-sm">
                  Expiring Contracts ({expiringPlayers.length})
                </h3>
                {onSelectTab && (
                  <button
                    onClick={() => onSelectTab('TACTICS')}
                    className="text-xs font-bold text-sky-400 hover:text-sky-300 cursor-pointer"
                  >
                    Open Squad →
                  </button>
                )}
              </div>
              {expiringPlayers.length === 0 ? (
                <p className="text-xs text-slate-500">All contracted players have 2+ years remaining.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {expiringPlayers.map((p) => {
                    const freeEligible = isPlayerFreeTransferEligible(p, world.currentWeek);
                    return (
                      <div
                        key={p.id}
                        className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                          freeEligible
                            ? 'border-rose-500/40 bg-rose-500/10'
                            : 'border-amber-500/30 bg-amber-500/10'
                        }`}
                      >
                        <div>
                          <div className="font-bold text-xs text-white">
                            {p.name} ({p.position} • {p.ovr} OVR)
                          </div>
                          <div className="text-[11px] text-slate-300">
                            {p.contractYears <= 0
                              ? 'Contract Expired — Free Transfer Risk!'
                              : freeEligible
                              ? 'Final Transfer Window — Other clubs can sign for FREE!'
                              : '1 Year Left on Contract'}
                          </div>
                        </div>
                        <button
                          onClick={() => {
                            const res = startContractRenewalNegotiation(world, p.id);
                            if (!res.ok || !res.session) {
                              setFeedback({ ok: false, text: res.message });
                              return;
                            }
                            setNegSession(res.session);
                            setOfferRole(res.session.expectedRole);
                            setOfferWage(res.session.askingWage);
                            setOfferYears(res.session.askingYears);
                            setOfferReleaseClause(p.releaseClause ?? 0);
                            setOfferSigningBonus(res.session.askingSigningBonus);
                            setOfferPerfBonus(res.session.askingPerformanceBonus);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-[11px] shrink-0 cursor-pointer"
                        >
                          Renew (Negotiate)
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Youth Scouting Alerts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-black text-white text-sm">
                    Youth Scouting Reports ({scoutReports.length})
                  </h3>
                  {onSelectTab && (
                    <button
                      onClick={() => onSelectTab('ACADEMY')}
                      className="text-xs font-bold text-sky-400 hover:text-sky-300 cursor-pointer"
                    >
                      Open Academy →
                    </button>
                  )}
                </div>
                {scoutReports.length === 0 ? (
                  <p className="text-xs text-slate-500">No unreviewed youth scout reports.</p>
                ) : (
                  <p className="text-xs text-sky-300">
                    You have <strong>{scoutReports.length}</strong> scouted prospect(s) waiting in Youth Academy (including up to{' '}
                    <strong>{Math.max(...scoutReports.map((r) => r.pot))} POT</strong>).
                  </p>
                )}

                <div className="pt-2 border-t border-slate-800">
                  <div className="text-xs font-bold text-slate-300 mb-1.5">
                    Idle / Finished Scouts ({unassignedScouts.length})
                  </div>
                  {unassignedScouts.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      {hiredScouts.length === 0
                        ? 'No youth scouts hired yet.'
                        : 'All hired scouts are currently on assignment.'}
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {unassignedScouts.map((s) => (
                        <div
                          key={s.id}
                          className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs flex items-center justify-between"
                        >
                          <span className="text-amber-200 font-bold">
                            {s.name} ({renderStars(s.experienceStars)} Exp / {renderStars(s.judgementStars)} Jud)
                          </span>
                          <span className="text-[11px] text-slate-300">Needs assignment</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Other Club Reminders */}
              <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-2.5">
                <h3 className="font-black text-white text-sm">Club &amp; Tactical Reminders</h3>

                {(mgr.incomingOffers ?? []).length > 0 && (
                  <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs flex items-center justify-between gap-2">
                    <span className="text-amber-200">
                      <strong>Incoming Transfer / Loan Requests ({(mgr.incomingOffers ?? []).length}):</strong> Other clubs have submitted offers for your players.
                    </span>
                    {onSelectTab && (
                      <button
                        onClick={() => onSelectTab('TRANSFERS')}
                        className="px-2.5 py-1 rounded bg-amber-400 text-slate-950 font-black text-[11px] shrink-0 cursor-pointer"
                      >
                        Review Offers
                      </button>
                    )}
                  </div>
                )}

                {windowOpen && (
                  <div className="p-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs flex items-center justify-between gap-2">
                    <span className="text-emerald-200">
                      <strong>Transfer Window Open ({currentMonth}):</strong> Sign targets or sell surplus players before it closes.
                    </span>
                    {onSelectTab && (
                      <button
                        onClick={() => onSelectTab('TRANSFERS')}
                        className="px-2.5 py-1 rounded bg-emerald-500 text-slate-950 font-black text-[11px] shrink-0 cursor-pointer"
                      >
                        Market
                      </button>
                    )}
                  </div>
                )}

                {jobOffers.length > 0 && (
                  <div className="p-3 rounded-xl border border-sky-500/30 bg-sky-500/10 text-xs flex items-center justify-between gap-2">
                    <span className="text-sky-200">
                      <strong>{jobOffers.length} Pending Job Offer(s):</strong> Review club or international approaches.
                    </span>
                    {onSelectTab && (
                      <button
                        onClick={() => onSelectTab('HUB')}
                        className="px-2.5 py-1 rounded bg-sky-500 text-slate-950 font-black text-[11px] shrink-0 cursor-pointer"
                      >
                        Hub
                      </button>
                    )}
                  </div>
                )}

                {validXiCount < 11 && (
                  <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs flex items-center justify-between gap-2">
                    <span className="text-amber-200">
                      <strong>Incomplete Starting XI ({validXiCount}/11):</strong> Update your lineup before matchday.
                    </span>
                    <button
                      onClick={() => onUpdateWorld(autoPickBestXi(world))}
                      className="px-2.5 py-1 rounded bg-amber-400 text-slate-950 font-black text-[11px] shrink-0 cursor-pointer"
                    >
                      Auto-Pick XI
                    </button>
                  </div>
                )}

                {finances.projectedWeeklyNet < 0 && (
                  <div className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs flex items-center justify-between gap-2">
                    <span className="text-rose-200">
                      <strong>Negative Weekly Cashflow ({formatMoney(finances.projectedWeeklyNet)}/wk):</strong> Consider upgrading your stadium or trimming wages.
                    </span>
                    {onSelectTab && (
                      <button
                        onClick={() => onSelectTab('FINANCES')}
                        className="px-2.5 py-1 rounded bg-rose-500 text-white font-black text-[11px] shrink-0 cursor-pointer"
                      >
                        Finances
                      </button>
                    )}
                  </div>
                )}

                {mgr.boardConfidence < 45 && (
                  <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-xs text-rose-200">
                    <strong>Low Board Confidence ({mgr.boardConfidence}%):</strong> Results must improve to keep your job secure.
                  </div>
                )}

                {!windowOpen &&
                  jobOffers.length === 0 &&
                  validXiCount >= 11 &&
                  finances.projectedWeeklyNet >= 0 &&
                  mgr.boardConfidence >= 45 && (
                    <p className="text-xs text-slate-500">No urgent club or tactical warnings.</p>
                  )}
              </div>
            </div>

            {/* Event Inbox */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
              <h3 className="font-black text-white text-sm">Notification Inbox ({inbox.length})</h3>
              {inbox.length === 0 ? (
                <p className="text-xs text-slate-500">Inbox is empty.</p>
              ) : (
                <div className="space-y-2">
                  {inbox.map((n) => (
                    <div
                      key={n.id}
                      className="p-3 rounded-xl border border-slate-800 bg-slate-950/70 flex items-start justify-between gap-3"
                    >
                      <div>
                        <div className="text-[10px] font-bold uppercase text-amber-300">
                          {n.category.replace('_', ' ')} • S{n.season} Wk {n.week}
                        </div>
                        <div className="text-xs font-extrabold text-white mt-0.5">{n.title}</div>
                        <div className="text-xs text-slate-400 mt-0.5">{n.body}</div>
                      </div>
                      <button
                        onClick={() => onUpdateWorld(dismissManagerNotification(world, n.id))}
                        className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
                        title="Dismiss"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Contract Renewal Negotiation Modal (Accessible from Squad & Notifications) */}
      {negSession && negSession.isContractRenewal && world.players[negSession.playerId] && (() => {
        const rp = world.players[negSession.playerId];
        return (
          <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-2xl rounded-2xl border border-sky-500/40 bg-slate-900 p-5 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
                    Contract Renewal Negotiation • Player &amp; Agent
                  </div>
                  <h3 className="font-black text-white text-base mt-0.5">
                    {rp.name} ({rp.position} • {rp.ovr} OVR / {rp.pot} POT) • Age {rp.age}
                  </h3>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs font-bold text-slate-300">
                    Patience:{' '}
                    <span className={negSession.playerPatience <= 1 ? 'text-rose-400' : 'text-amber-300'}>
                      {negSession.playerPatience}/3
                    </span>
                  </span>
                  <button
                    onClick={() => setNegSession(null)}
                    className="p-1.5 rounded-lg border border-slate-700 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 text-xs text-slate-200">
                {negSession.lastResponse}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">
                    Squad Role (Expected: {negSession.expectedRole})
                  </label>
                  <select
                    value={offerRole}
                    disabled={negSession.status !== 'ACTIVE'}
                    onChange={(e) => setOfferRole(e.target.value as SquadRole)}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm font-bold text-white disabled:opacity-50"
                  >
                    {SQUAD_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">
                    Contract Length (Asking: {negSession.askingYears} yrs)
                  </label>
                  <select
                    value={offerYears}
                    disabled={negSession.status !== 'ACTIVE'}
                    onChange={(e) => setOfferYears(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm font-bold text-white disabled:opacity-50"
                  >
                    {[1, 2, 3, 4, 5].map((y) => (
                      <option key={y} value={y}>
                        {y} {y === 1 ? 'Year' : 'Years'}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">
                    Release Clause ($ — 0 = None)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={500000}
                    disabled={negSession.status !== 'ACTIVE'}
                    value={offerReleaseClause}
                    onChange={(e) => setOfferReleaseClause(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm font-bold text-white disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">
                    Weekly Wage ($/wk) (Asking: {formatMoney(negSession.askingWage)})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    disabled={negSession.status !== 'ACTIVE'}
                    value={offerWage}
                    onChange={(e) => setOfferWage(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm font-bold text-white disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">
                    Signing Bonus ($) (Asking: {formatMoney(negSession.askingSigningBonus)})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={5000}
                    disabled={negSession.status !== 'ACTIVE'}
                    value={offerSigningBonus}
                    onChange={(e) => setOfferSigningBonus(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm font-bold text-white disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">
                    Performance / Goal Bonus ($) (Asking: {formatMoney(negSession.askingPerformanceBonus)})
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    disabled={negSession.status !== 'ACTIVE'}
                    value={offerPerfBonus}
                    onChange={(e) => setOfferPerfBonus(Math.max(0, Number(e.target.value)))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm font-bold text-white disabled:opacity-50"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  onClick={() => setNegSession(null)}
                  className="px-4 py-2 rounded-xl border border-slate-700 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
                >
                  {negSession.status === 'ACTIVE' ? 'Walk Away' : 'Close'}
                </button>
                {negSession.status === 'ACTIVE' && (
                  <button
                    onClick={() => {
                      const res = submitPlayerOffer(world, negSession, {
                        role: offerRole,
                        years: offerYears,
                        wage: offerWage,
                        releaseClause: offerReleaseClause,
                        signingBonus: offerSigningBonus,
                        performanceBonus: offerPerfBonus,
                      });
                      setNegSession(res.session);
                      setFeedback({ ok: res.completed, text: res.message });
                      if (res.completed || res.session.status === 'WALKED_AWAY') {
                        onUpdateWorld(res.world);
                        if (res.completed) setNegSession(null);
                      }
                    }}
                    className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs cursor-pointer"
                  >
                    Submit Contract Offer
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
