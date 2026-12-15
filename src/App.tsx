import React, { Suspense, lazy, useEffect, useState } from 'react';
import type { LiveMatchState, UnitSystem, WorldState } from './types/game';
import { createNewWorld, type CreateCareerConfig } from './data/worldGenerator';
import { initLiveMatch, quickSimFixture } from './engine/matchEngine';
import {
  advanceDay,
  getNextUnplayedUserFixture,
  getUserFixtureForDay,
  simToDate,
  simToNextMatch,
  startNextSeason,
} from './engine/seasonEngine';
import { getManagerAlertCount, getOpponentScoutingBrief } from './engine/managerEngine';
import {
  answerPostMatchInterview,
  getRetirementManagerOptions,
  retireCareer,
  transitionRetiredPlayerToManager,
} from './engine/playerProgression';
import { ALL_TIME_LEGENDS, calculateLegacyScore, getDerbyInfo, getLegacyTier } from './data/careerExtras';
import {
  formatMoney,
  formatSeasonDate,
  formatShortSeasonDate,
  getDayFromWeek,
  getPositionalDepth,
  isDeadlineDay,
  isTransferWindowOpenOnDay,
} from './utils/helpers';
import {
  deleteSlotWorld,
  getActiveSlot,
  getAllSaveSlotSummaries,
  loadSlotWorld,
  loadSlotWorldAsync,
  migrateLegacySaveIfNeeded,
  saveSlotWorld,
  setActiveSlotStorage,
  type SaveSlotId,
  type SaveSlotSummary,
} from './utils/saveManager';
import { CareerWizard } from './components/CareerWizard';
import { PlayerCard } from './components/PlayerCard';
import { ClubBadge } from './components/ClubBadge';
import type { ManagerTab } from './components/ManagerDashboard';

const MatchDayView = lazy(() =>
  import('./components/MatchDayView').then((m) => ({ default: m.MatchDayView }))
);
const CompetitionsView = lazy(() =>
  import('./components/CompetitionsView').then((m) => ({ default: m.CompetitionsView }))
);
const TrainingAndAttributesView = lazy(() =>
  import('./components/TrainingAndAttributesView').then((m) => ({
    default: m.TrainingAndAttributesView,
  }))
);
const TransfersAndCareerView = lazy(() =>
  import('./components/TransfersAndCareerView').then((m) => ({
    default: m.TransfersAndCareerView,
  }))
);
const LifestyleAndLegacyView = lazy(() =>
  import('./components/LifestyleAndLegacyView').then((m) => ({
    default: m.LifestyleAndLegacyView,
  }))
);
const ManagerDashboard = lazy(() =>
  import('./components/ManagerDashboard').then((m) => ({ default: m.ManagerDashboard }))
);
const EndOfSeasonModal = lazy(() =>
  import('./components/EndOfSeasonModal').then((m) => ({ default: m.EndOfSeasonModal }))
);
const CalendarModal = lazy(() =>
  import('./components/CalendarModal').then((m) => ({ default: m.CalendarModal }))
);
const PostMatchReportModal = lazy(() =>
  import('./components/PostMatchReportModal').then((m) => ({ default: m.PostMatchReportModal }))
);
import {
  AlertTriangle,
  Award,
  Bell,
  Briefcase,
  Calendar,
  Crown,
  Dumbbell,
  FastForward,
  Flag,
  Flame,
  Home,
  Landmark,
  MessageSquareQuote,
  Newspaper,
  Play,
  RotateCcw,
  Trophy,
  Users,
} from 'lucide-react';

const UNIT_KEY = 'futbol_fc_units_v1';

type NavTab = 'HUB' | 'SQUAD' | 'TRAINING' | 'COMPETITIONS' | 'TRANSFERS' | 'LIFESTYLE';
type SquadSortKey = 'position' | 'name' | 'age' | 'ovr' | 'seasonApps' | 'seasonGoals' | 'seasonAssists';

const POSITION_ORDER: Record<string, number> = {
  GK: 1, RB: 2, CB: 3, LB: 4, CDM: 5, RM: 6, CM: 7, LM: 8, CAM: 9, RW: 10, ST: 11, LW: 12,
};

migrateLegacySaveIfNeeded();

function AppInner() {
  const [activeSlot, setActiveSlot] = useState<SaveSlotId>(() => getActiveSlot());
  const [world, setWorld] = useState<WorldState | null>(() => loadSlotWorld(getActiveSlot()));
  const [hydratingSave, setHydratingSave] = useState<boolean>(() => !loadSlotWorld(getActiveSlot()));
  const [showWizard, setShowWizard] = useState<boolean>(() => !loadSlotWorld(getActiveSlot()));
  const [slotSummaries, setSlotSummaries] = useState<Record<SaveSlotId, SaveSlotSummary | null>>(() =>
    getAllSaveSlotSummaries()
  );
  const [activeTab, setActiveTab] = useState<NavTab>('HUB');
  const [managerTab, setManagerTab] = useState<ManagerTab | 'COMPETITIONS'>('HUB');
  const [liveMatch, setLiveMatch] = useState<LiveMatchState | null>(null);
  const [squadSortKey, setSquadSortKey] = useState<SquadSortKey>('ovr');
  const [squadSortDir, setSquadSortDir] = useState<'asc' | 'desc'>('desc');
  const [interviewReply, setInterviewReply] = useState<string | null>(null);
  const [confirmRetire, setConfirmRetire] = useState<boolean>(false);
  const [showCalendar, setShowCalendar] = useState<boolean>(false);
  const [unitSystem, setUnitSystem] = useState<UnitSystem>(() => {
    const saved = localStorage.getItem(UNIT_KEY);
    return saved === 'METRIC' ? 'METRIC' : 'CUSTOMARY';
  });

  const toggleUnits = () => {
    setUnitSystem((prev) => {
      const next: UnitSystem = prev === 'CUSTOMARY' ? 'METRIC' : 'CUSTOMARY';
      localStorage.setItem(UNIT_KEY, next);
      return next;
    });
  };

  useEffect(() => {
    let cancelled = false;
    if (world) return;
    loadSlotWorldAsync(activeSlot).then((loaded) => {
      if (cancelled) return;
      if (loaded) {
        setWorld(loaded);
        setShowWizard(false);
      }
      setHydratingSave(false);
    });
    return () => {
      cancelled = true;
    };
  }, [activeSlot, world]);

  useEffect(() => {
    if (!world) return;
    const saveNow = () => {
      saveSlotWorld(activeSlot, world);
      setSlotSummaries(getAllSaveSlotSummaries());
    };
    saveNow();
    window.addEventListener('beforeunload', saveNow);
    return () => window.removeEventListener('beforeunload', saveNow);
  }, [world, activeSlot]);

  const handleContinueSlot = async (slot: SaveSlotId) => {
    const loaded = await loadSlotWorldAsync(slot);
    if (!loaded) return;
    setActiveSlot(slot);
    setActiveSlotStorage(slot);
    setWorld(loaded);
    setLiveMatch(null);
    setActiveTab('HUB');
    setShowWizard(false);
  };

  const handleDeleteSlot = (slot: SaveSlotId) => {
    deleteSlotWorld(slot);
    if (activeSlot === slot) {
      setWorld(null);
    }
    setSlotSummaries(getAllSaveSlotSummaries());
  };

  const handleStartNew = (config: CreateCareerConfig, slot: SaveSlotId) => {
    const newWorld = createNewWorld(config);
    setActiveSlot(slot);
    setActiveSlotStorage(slot);
    saveSlotWorld(slot, newWorld);
    setSlotSummaries(getAllSaveSlotSummaries());
    setWorld(newWorld);
    setLiveMatch(null);
    setActiveTab('HUB');
    setShowWizard(false);
  };

  if (hydratingSave) {
    return (
      <div className="min-h-screen bg-[#060913] text-slate-300 flex items-center justify-center text-sm font-bold">
        Loading saved career...
      </div>
    );
  }

  if (showWizard || !world) {
    return (
      <CareerWizard
        saveSlots={slotSummaries}
        activeSlot={activeSlot}
        unitSystem={unitSystem}
        onContinueSlot={handleContinueSlot}
        onDeleteSlot={handleDeleteSlot}
        onStartNew={handleStartNew}
      />
    );
  }

  const isManagerMode = world.mode === 'MANAGER' && Boolean(world.managerCareer);
  const user = isManagerMode ? undefined : world.players[world.career.playerId];
  const userClub = isManagerMode
    ? world.clubs[world.managerCareer!.clubId]
    : world.clubs[user!.clubId];
  const userLeague = world.leagues.find((l) => l.clubIds.includes(userClub.id));
  const currentDay = world.currentDay ?? getDayFromWeek(world.currentWeek);
  const nextFixture = getUserFixtureForDay(world, currentDay);
  const upcomingFixture = nextFixture ?? getNextUnplayedUserFixture(world);

  const handlePlayLiveMatch = () => {
    if (!nextFixture) return;
    setLiveMatch(initLiveMatch(nextFixture, world));
  };

  const handleFinishLiveMatch = (finalState: LiveMatchState) => {
    const isKnockout =
      finalState.fixture.competitionType === 'DOMESTIC_CUP' ||
      (finalState.fixture.competitionType === 'CONTINENTAL_CUP' &&
        !finalState.fixture.roundLabel.includes('Group') &&
        !finalState.fixture.roundLabel.includes('League Phase')) ||
      (finalState.fixture.competitionType === 'WORLD_CUP' && !finalState.fixture.roundLabel.includes('Group')) ||
      (finalState.fixture.competitionType === 'CLUB_WORLD_CUP' && !finalState.fixture.roundLabel.includes('Group'));

    let penaltyWinnerId: string | undefined;
    if (isKnockout && finalState.fixture.leg !== 1) {
      const isAggDraw =
        finalState.fixture.leg === 2
          ? finalState.homeGoals + (finalState.fixture.firstLegAwayGoals ?? 0) ===
            finalState.awayGoals + (finalState.fixture.firstLegHomeGoals ?? 0)
          : finalState.homeGoals === finalState.awayGoals;
      if (isAggDraw) {
        penaltyWinnerId = Math.random() < 0.5 ? finalState.homeClub.id : finalState.awayClub.id;
      }
    }

    const goalScorers = finalState.events
      .filter((e) => e.type === 'GOAL' && e.playerId && e.teamId)
      .map((e) => {
        const p = world.players[e.playerId!];
        return {
          playerId: e.playerId!,
          playerName: p?.name ?? 'Unknown',
          clubId: e.teamId!,
          minute: e.minute,
        };
      });

    const homePossession = Math.max(
      30,
      Math.min(70, Math.round(50 + (finalState.homeClub.ovr - finalState.awayClub.ovr) * 0.7))
    );
    const homeChances = finalState.events.filter(
      (e) => e.teamId === finalState.homeClub.id && (e.type === 'GOAL' || e.type === 'SAVE' || e.type === 'MISS')
    ).length;
    const awayChances = finalState.events.filter(
      (e) => e.teamId === finalState.awayClub.id && (e.type === 'GOAL' || e.type === 'SAVE' || e.type === 'MISS')
    ).length;
    const homeShots = Math.max(finalState.homeGoals + 2, homeChances + 3);
    const awayShots = Math.max(finalState.awayGoals + 2, awayChances + 3);
    const homeShotsOnTarget = Math.max(finalState.homeGoals, Math.round(homeShots * 0.45));
    const awayShotsOnTarget = Math.max(finalState.awayGoals, Math.round(awayShots * 0.45));
    const homeXg = Number((finalState.homeGoals * 0.68 + homeShots * 0.08).toFixed(2));
    const awayXg = Number((finalState.awayGoals * 0.68 + awayShots * 0.08).toFixed(2));
    const motmScorer =
      goalScorers.find((g) => g.clubId === (finalState.homeGoals >= finalState.awayGoals ? finalState.homeClub.id : finalState.awayClub.id)) ??
      goalScorers[0];

    const playedFixture = {
      ...finalState.fixture,
      played: true,
      homeGoals: finalState.homeGoals,
      awayGoals: finalState.awayGoals,
      penaltyWinnerId,
      goalScorers,
      matchStats: {
        homePossession,
        awayPossession: 100 - homePossession,
        homeShots,
        awayShots,
        homeShotsOnTarget,
        awayShotsOnTarget,
        homeXg,
        awayXg,
        motmPlayerName: motmScorer?.playerName ?? user?.name ?? finalState.homeClub.name,
        motmRating: Number(
          Math.min(9.8, Math.max(7.4, 7.6 + Math.abs(finalState.homeGoals - finalState.awayGoals) * 0.35)).toFixed(1)
        ),
      },
    };

    const baseWorld: WorldState = isManagerMode
      ? {
          ...world,
          clubs: {
            ...world.clubs,
            [userClub.id]: {
              ...userClub,
              formation:
                finalState.userTeamSide === 'HOME'
                  ? finalState.homeClub.formation
                  : finalState.awayClub.formation,
              mentality:
                finalState.userTeamSide === 'HOME'
                  ? finalState.homeClub.mentality
                  : finalState.awayClub.mentality,
            },
          },
        }
      : world;

    const nextWorld = advanceDay(
      baseWorld,
      playedFixture,
      isManagerMode ? undefined : finalState.userPerf,
      isManagerMode ? finalState.managerStamina : undefined
    );
    setWorld(nextWorld);
    setLiveMatch(null);
    if (isManagerMode) {
      setManagerTab('HUB');
    } else {
      setActiveTab('HUB');
    }
  };

  const handleQuickSimWeek = () => {
    if (nextFixture) {
      const simmed = quickSimFixture(nextFixture, world);
      setWorld(advanceDay(world, simmed));
    } else {
      setWorld(advanceDay(world));
    }
  };

  const handleSimToNextMatch = () => {
    setWorld(simToNextMatch(world));
  };

  const handleSimToDate = (targetDay: number) => {
    setWorld(simToDate(world, targetDay));
  };

  const handleStartNextSeason = () => {
    setWorld(startNextSeason(world));
    setActiveTab('HUB');
    setManagerTab('HUB');
  };

  // Live Match Screen
  if (liveMatch) {
    return (
      <div className="min-h-screen bg-[#060913] text-slate-100 p-4 md:p-6">
        <MatchDayView
          initialMatch={liveMatch}
          world={world}
          onFinishMatch={handleFinishLiveMatch}
        />
      </div>
    );
  }

  // Retired Hall of Fame Summary (Player Mode)
  if (!isManagerMode && user && world.career.retired) {
    const peakOvr = Math.max(world.career.peakOvr ?? user!.ovr, user!.ovr);
    const awardsList = world.career.awards ?? [];
    const userScore = calculateLegacyScore({
      goals: world.career.careerGoals,
      assists: world.career.careerAssists,
      apps: world.career.careerApps,
      trophies: world.career.trophies.length,
      awards: awardsList.length,
      peakOvr,
    });
    const tier = getLegacyTier(userScore);
    const allScores = [
      ...ALL_TIME_LEGENDS.map((l) => calculateLegacyScore(l)),
      userScore,
    ].sort((a, b) => b - a);
    const finalRank = allScores.indexOf(userScore) + 1;

    return (
      <div className="min-h-screen bg-[#060913] text-slate-100 p-4 md:p-8 flex items-center justify-center">
        <div className="max-w-3xl w-full rounded-2xl border border-amber-500/40 bg-slate-900/95 p-6 md:p-8 shadow-2xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <div className="text-xs font-black uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                <Crown className="w-4 h-4" /> Career Hall of Fame
              </div>
              <h1 className="text-3xl font-black text-white mt-1">{user.name} Retired</h1>
              <p className="text-sm text-slate-400">
                Final Club: {userClub.name} • Retired at Age {user.age} ({world.season})
              </p>
            </div>
            <div className="text-right">
              <div className={`text-lg font-black ${tier.color}`}>{tier.label}</div>
              <div className="text-xs text-slate-400">
                All-Time Legacy Rank <strong className="text-white">#{finalRank}</strong> ({userScore.toLocaleString()} pts)
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
            <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
              <div className="text-xl font-black text-amber-300">{peakOvr}</div>
              <div className="text-[11px] text-slate-400">Peak OVR</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
              <div className="text-xl font-black text-white">{world.career.careerApps}</div>
              <div className="text-[11px] text-slate-400">Apps</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
              <div className="text-xl font-black text-emerald-400">{world.career.careerGoals}</div>
              <div className="text-[11px] text-slate-400">Goals</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
              <div className="text-xl font-black text-sky-400">{world.career.careerAssists}</div>
              <div className="text-[11px] text-slate-400">Assists</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
              <div className="text-xl font-black text-amber-400">
                {world.career.trophies.length + awardsList.length}
              </div>
              <div className="text-[11px] text-slate-400">Honors</div>
            </div>
          </div>

          {(world.career.trophies.length > 0 || awardsList.length > 0) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800">
                <div className="text-xs font-bold uppercase text-amber-300 mb-2 flex items-center gap-1.5">
                  <Trophy className="w-3.5 h-3.5" /> Team Trophies ({world.career.trophies.length})
                </div>
                <div className="space-y-1 text-xs text-slate-300 max-h-36 overflow-y-auto">
                  {world.career.trophies.map((t, i) => (
                    <div key={i}>
                      S{t.season} • <strong>{t.name}</strong> ({t.clubName})
                    </div>
                  ))}
                </div>
              </div>
              <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800">
                <div className="text-xs font-bold uppercase text-sky-300 mb-2 flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5" /> Individual Awards ({awardsList.length})
                </div>
                <div className="space-y-1 text-xs text-slate-300 max-h-36 overflow-y-auto">
                  {awardsList.length === 0 ? (
                    <div className="text-slate-500">No individual awards won.</div>
                  ) : (
                    awardsList.map((a, i) => (
                      <div key={i}>
                        S{a.season} • <strong>{a.name}</strong> ({a.clubName})
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {(() => {
            const { startingRep, options } = getRetirementManagerOptions(world);
            if (options.length === 0) return null;
            return (
              <div className="p-4 rounded-xl bg-slate-950/70 border border-emerald-500/30 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-black uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                      <Briefcase className="w-3.5 h-3.5" /> Continue as a Manager
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Step into the dugout in this same world (keeps all regens, histories & records). Starting Manager Rep:{' '}
                      <strong className="text-emerald-300">{startingRep}</strong>
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {options.map((opt) => (
                    <button
                      key={opt.club.id}
                      onClick={() => {
                        setWorld(transitionRetiredPlayerToManager(world, opt.club.id));
                        setManagerTab('HUB');
                      }}
                      className="text-left p-3 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-800 hover:border-emerald-500/50 transition cursor-pointer flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ClubBadge club={opt.club} size="sm" />
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-white truncate">{opt.club.name}</div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {opt.leagueName} • OVR {opt.club.ovr}
                          </div>
                          <div className="text-[10px] text-emerald-300/90 mt-0.5 line-clamp-1">{opt.reason}</div>
                        </div>
                      </div>
                      <span className="text-[11px] font-black text-emerald-400 shrink-0">Take Job →</span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })()}

          <div className="flex justify-end pt-2 border-t border-slate-800">
            <button
              onClick={() => {
                setSlotSummaries(getAllSaveSlotSummaries());
                setShowWizard(true);
              }}
              className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm cursor-pointer"
            >
              Return to Save Slots
            </button>
          </div>
        </div>
      </div>
    );
  }

  // End of Season Review
  if (world.phase === 'END_OF_SEASON') {
    return (
      <div className="min-h-screen bg-[#060913] text-slate-100 p-4 md:p-8 flex items-center">
        <EndOfSeasonModal world={world} onStartNextSeason={handleStartNextSeason} />
      </div>
    );
  }

  // Manager Mode Workspace
  if (isManagerMode && world.managerCareer) {
    const mgrAlertCount = getManagerAlertCount(world);
    const mgrNavItems: {
      id: ManagerTab | 'COMPETITIONS';
      label: string;
      icon: React.ReactNode;
      badge?: number;
    }[] = [
      { id: 'HUB', label: 'Manager Hub', icon: <Home className="w-4 h-4" /> },
      {
        id: 'NOTIFICATIONS',
        label: 'Notifications',
        icon: <Bell className="w-4 h-4" />,
        badge: mgrAlertCount > 0 ? mgrAlertCount : undefined,
      },
      { id: 'TACTICS', label: 'Tactics & Squad', icon: <Users className="w-4 h-4" /> },
      { id: 'TRANSFERS', label: 'Transfer Market', icon: <Briefcase className="w-4 h-4" /> },
      { id: 'ACADEMY', label: 'Youth Academy', icon: <Dumbbell className="w-4 h-4" /> },
      { id: 'FINANCES', label: 'Finances', icon: <Landmark className="w-4 h-4" /> },
      { id: 'COMPETITIONS', label: 'Competitions', icon: <Trophy className="w-4 h-4" /> },
    ];

    return (
      <div className="min-h-screen bg-[#060913] text-slate-100 flex flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
          <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <ClubBadge club={userClub} size="sm" />
              <div>
                <div className="font-black text-sm tracking-tight text-white">
                  Futbol <span className="text-sky-400">FC • Manager</span>
                </div>
                <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span>
                    {userClub.name} • {userLeague?.name} • {userClub.formation} ({userClub.mentality} • {userClub.playstyle ?? 'Balanced'})
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-extrabold text-[10px]">
                    Budget: {formatMoney(userClub.budget)}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={() => setShowCalendar(true)}
                className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-bold flex items-center gap-2 cursor-pointer transition"
                title="Open Season Calendar & Sim to Date"
              >
                <Calendar className="w-3.5 h-3.5 text-emerald-400" />
                <span>
                  {formatSeasonDate(world.season, currentDay)}
                </span>
                {isDeadlineDay(currentDay, world.phase) ? (
                  <span className="px-1.5 py-0.5 rounded bg-rose-500/25 text-rose-300 text-[10px] font-extrabold">
                    Deadline Day
                  </span>
                ) : isTransferWindowOpenOnDay(currentDay, world.phase) ? (
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-extrabold">
                    Window Open
                  </span>
                ) : null}
              </button>

              <button
                onClick={() => {
                  setSlotSummaries(getAllSaveSlotSummaries());
                  setShowWizard(true);
                }}
                className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white transition cursor-pointer inline-flex items-center gap-1.5 text-[11px] font-bold"
                title="Switch Save Slot / New Career"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Slot {activeSlot}</span>
              </button>
            </div>
          </div>

          <div className="max-w-7xl mx-auto px-4 flex items-center gap-1 overflow-x-auto pb-2">
            {mgrNavItems.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setManagerTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 transition whitespace-nowrap cursor-pointer ${
                  managerTab === tab.id
                    ? 'bg-sky-400 text-slate-950 shadow'
                    : 'text-slate-400 hover:text-white hover:bg-slate-900'
                }`}
              >
                {tab.icon}
                {tab.label}
                {tab.badge !== undefined && (
                  <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-black leading-none">
                    {tab.badge}
                  </span>
                )}
              </button>
            ))}
          </div>
        </header>

        <main className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-6">
          {managerTab === 'COMPETITIONS' ? (
            <CompetitionsView world={world} />
          ) : (
            <ManagerDashboard
              world={world}
              tab={managerTab}
              nextFixture={nextFixture}
              upcomingFixture={upcomingFixture}
              onUpdateWorld={setWorld}
              onPlayLiveMatch={handlePlayLiveMatch}
              onQuickSimWeek={handleQuickSimWeek}
              onSimToNextMatch={handleSimToNextMatch}
              onSelectTab={setManagerTab}
            />
          )}
        </main>
        {showCalendar && (
          <CalendarModal
            world={world}
            userClubId={userClub.id}
            onSimToDate={handleSimToDate}
            onClose={() => setShowCalendar(false)}
          />
        )}
        {world.lastMatchReport?.matchStats && (
          <PostMatchReportModal
            world={world}
            fixture={world.lastMatchReport}
            onClose={() => setWorld({ ...world, lastMatchReport: undefined })}
          />
        )}
      </div>
    );
  }

  if (!user) return null;

  const avgRating =
    user.seasonApps > 0 ? (user.seasonRatingSum / user.seasonApps).toFixed(1) : '—';

  const navItems: { id: NavTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'HUB', label: 'Career Hub', icon: <Home className="w-4 h-4" /> },
    { id: 'SQUAD', label: 'Squad', icon: <Users className="w-4 h-4" /> },
    {
      id: 'TRAINING',
      label: 'Training',
      icon: <Dumbbell className="w-4 h-4" />,
      badge: world.career.skillPoints > 0 ? world.career.skillPoints : undefined,
    },
    { id: 'COMPETITIONS', label: 'Competitions', icon: <Trophy className="w-4 h-4" /> },
    {
      id: 'TRANSFERS',
      label: 'Transfers & Bio',
      icon: <Briefcase className="w-4 h-4" />,
      badge: world.career.pendingOffers.length > 0 ? world.career.pendingOffers.length : undefined,
    },
    { id: 'LIFESTYLE', label: 'Lifestyle & Legacy', icon: <Crown className="w-4 h-4" /> },
  ];

  const handleSquadSort = (key: SquadSortKey) => {
    if (squadSortKey === key) {
      setSquadSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSquadSortKey(key);
      setSquadSortDir(key === 'position' || key === 'name' ? 'asc' : 'desc');
    }
  };

  const clubSquad = userClub.playerIds
    .map((id) => world.players[id])
    .filter(Boolean)
    .sort((a, b) => {
      const dir = squadSortDir === 'asc' ? 1 : -1;
      if (squadSortKey === 'position') {
        return ((POSITION_ORDER[a.position] ?? 99) - (POSITION_ORDER[b.position] ?? 99)) * dir;
      }
      if (squadSortKey === 'name') {
        return a.name.localeCompare(b.name) * dir;
      }
      return (a[squadSortKey] - b[squadSortKey]) * dir;
    });

  return (
    <div className="min-h-screen bg-[#060913] text-slate-100 flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <ClubBadge club={userClub} size="sm" />
            <div>
              <div className="font-black text-sm tracking-tight text-white">
                Futbol <span className="text-emerald-400">FC</span>
              </div>
              <div className="text-[11px] text-slate-400">
                {userClub.name} • {userLeague?.name} • {userClub.formation} ({userClub.mentality} • {userClub.playstyle ?? 'Balanced'})
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowCalendar(true)}
              className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs font-bold flex items-center gap-2 cursor-pointer transition"
              title="Open Season Calendar & Sim to Date"
            >
              <Calendar className="w-3.5 h-3.5 text-emerald-400" />
              <span>
                {formatSeasonDate(world.season, currentDay)}
              </span>
              {isDeadlineDay(currentDay, world.phase) ? (
                <span className="px-1.5 py-0.5 rounded bg-rose-500/25 text-rose-300 text-[10px] font-extrabold">
                  Deadline Day
                </span>
              ) : isTransferWindowOpenOnDay(currentDay, world.phase) ? (
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-extrabold">
                  Window Open
                </span>
              ) : null}
            </button>

            <button
              onClick={toggleUnits}
              className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[11px] font-bold text-slate-300 hover:text-white transition cursor-pointer"
              title="Toggle Customary / Metric Units"
            >
              {unitSystem === 'CUSTOMARY' ? 'ft / lbs' : 'cm / kg'}
            </button>

            <button
              onClick={() => {
                setSlotSummaries(getAllSaveSlotSummaries());
                setShowWizard(true);
              }}
              className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white transition cursor-pointer inline-flex items-center gap-1.5 text-[11px] font-bold"
              title="Switch Save Slot / New Career"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Slot {activeSlot}</span>
            </button>
          </div>
        </div>

        {/* Nav Tabs */}
        <div className="max-w-7xl mx-auto px-4 flex items-center gap-1 overflow-x-auto pb-2">
          {navItems.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-2 transition whitespace-nowrap cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-emerald-500 text-slate-950 shadow'
                  : 'text-slate-400 hover:text-white hover:bg-slate-900'
              }`}
            >
              {tab.icon}
              {tab.label}
              {tab.badge !== undefined && (
                <span className="px-1.5 py-0.2 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black">
                  {tab.badge}
                </span>
              )}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-6">
        {activeTab === 'HUB' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Column: Player Card & Status */}
            <div className="lg:col-span-4 space-y-4">
              <PlayerCard player={user} club={userClub} unitSystem={unitSystem} />

              <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Season {world.season} Stats
                </div>
                <div className="grid grid-cols-4 gap-2 text-center">
                  <div className="p-2 rounded-xl bg-slate-950/70">
                    <div className="text-lg font-black text-white">{user.seasonApps}</div>
                    <div className="text-[10px] text-slate-400">Apps</div>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-950/70">
                    <div className="text-lg font-black text-emerald-400">{user.seasonGoals}</div>
                    <div className="text-[10px] text-slate-400">Goals</div>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-950/70">
                    <div className="text-lg font-black text-sky-400">{user.seasonAssists}</div>
                    <div className="text-[10px] text-slate-400">Assists</div>
                  </div>
                  <div className="p-2 rounded-xl bg-slate-950/70">
                    <div className="text-lg font-black text-amber-300">{avgRating}</div>
                    <div className="text-[10px] text-slate-400">Rating</div>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-800">
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-slate-400">
                        Manager Trust ({world.career.squadRole} •{' '}
                        {getPositionalDepth(world.players, userClub, user).label})
                      </span>
                      <span className="font-bold text-emerald-400">{world.career.managerTrust}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-500"
                        style={{ width: `${world.career.managerTrust}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-slate-400">Popularity</span>
                      <span className="font-bold text-sky-400">{world.career.fanPopularity}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-sky-400"
                        style={{ width: `${world.career.fanPopularity}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                    <div className="p-2 rounded-lg bg-slate-950/70 border border-slate-800">
                      <div className="text-slate-400">Club Chemistry</div>
                      <div className="font-bold text-emerald-300">
                        +{Math.min(6, Math.max(0, (world.career.seasonsAtClub ?? 1) - 1) * 2)}% (Yr {world.career.seasonsAtClub ?? 1})
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-slate-950/70 border border-slate-800">
                      <div className="text-slate-400">{user.nationality}</div>
                      <div className="font-bold text-sky-300">
                        {world.career.intlCaps ?? 0} Caps • {world.career.intlGoals ?? 0}G
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-800">
                  {!confirmRetire ? (
                    <button
                      onClick={() => setConfirmRetire(true)}
                      className="w-full py-1.5 rounded-lg bg-slate-800/80 hover:bg-rose-500/20 border border-slate-700 hover:border-rose-500/40 text-slate-400 hover:text-rose-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Flag className="w-3.5 h-3.5" /> Retire Career {user.age >= 35 ? '(Recommended)' : ''}
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          setConfirmRetire(false);
                          setWorld(retireCareer(world));
                        }}
                        className="flex-1 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-xs font-black cursor-pointer"
                      >
                        Confirm Retire
                      </button>
                      <button
                        onClick={() => setConfirmRetire(false)}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Right Column: Next Match & News */}
            <div className="lg:col-span-8 space-y-5">
              {/* Contract Renewal Reminder */}
              {user.contractYears <= 1 && !world.career.agreedTransfer && (
                <div className="rounded-2xl border border-sky-500/40 bg-sky-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Briefcase className="w-5 h-5 text-sky-300 shrink-0" />
                    <div className="text-xs text-sky-100">
                      <strong>
                        {user.contractYears === 0
                          ? 'Contract Expired (Free Transfer Available):'
                          : 'Final Year of Contract:'}
                      </strong>{' '}
                      {user.contractYears === 0
                        ? 'Your contract has expired. Negotiate a renewal or sign anywhere on a free transfer!'
                        : 'Your contract expires at the end of this season. Negotiate a renewal or enter the last window as a free transfer.'}
                    </div>
                  </div>
                  <button
                    onClick={() => setActiveTab('TRANSFERS')}
                    className="px-3.5 py-1.5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-black text-xs cursor-pointer"
                  >
                    Contract Talks
                  </button>
                </div>
              )}

              {/* Incoming Transfer / Loan Offers Banner */}
              {world.career.pendingOffers.length > 0 && (
                <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Bell className="w-5 h-5 text-emerald-300 shrink-0" />
                    <div className="text-xs text-emerald-100">
                      <strong>
                        {world.career.pendingOffers.length} New Transfer / Loan Offer
                        {world.career.pendingOffers.length > 1 ? 's' : ''}:
                      </strong>{' '}
                      Clubs are interested in signing you! Review and respond before the offers expire.
                    </div>
                  </div>
                  <button
                    onClick={() => setActiveTab('TRANSFERS')}
                    className="px-3.5 py-1.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-xs cursor-pointer"
                  >
                    View Offers
                  </button>
                </div>
              )}

              {/* Weekly Training Reminder */}
              {!world.career.trainedThisWeek && (
                <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <Dumbbell className="w-5 h-5 text-amber-300 shrink-0" />
                    <div className="text-xs text-amber-100">
                      <strong>Weekly Training Reminder:</strong> You haven&apos;t completed your training session this week. Train now to gain XP and boost Manager Trust!
                    </div>
                  </div>
                  <button
                    onClick={() => setActiveTab('TRAINING')}
                    className="px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs cursor-pointer"
                  >
                    Go to Training
                  </button>
                </div>
              )}

              {/* Injury / Suspension Banner */}
              {((world.career.injuredWeeks ?? 0) > 0 || (world.career.suspendedMatches ?? 0) > 0) && (
                <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-4 flex items-center gap-3">
                  <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
                  <div className="text-xs text-rose-200">
                    {(world.career.injuredWeeks ?? 0) > 0 ? (
                      <span>
                        <strong>Injured ({world.career.injuryLabel ?? 'Knock'}):</strong> Sidelined for{' '}
                        <strong>{world.career.injuredWeeks}</strong> more week(s). Use Quick Sim to recover.
                      </span>
                    ) : (
                      <span>
                        <strong>Suspended:</strong> Serving a{' '}
                        <strong>{world.career.suspendedMatches}</strong>-match ban. Use Quick Sim to serve your suspension.
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Post-Match Interview Prompt */}
              {world.career.pendingInterview && (
                <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                      <MessageSquareQuote className="w-4 h-4" /> Post-Match Press Interview
                    </div>
                    <span className="text-[11px] text-slate-400">{world.career.pendingInterview.context}</span>
                  </div>
                  <p className="text-sm font-bold text-white">{world.career.pendingInterview.question}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {world.career.pendingInterview.options.map((opt) => (
                      <button
                        key={opt.id}
                        onClick={() => {
                          const res = answerPostMatchInterview(world, opt.id);
                          setInterviewReply(res.reply);
                          setWorld(res.world);
                        }}
                        className="p-3 rounded-xl border border-slate-700 hover:border-amber-400 bg-slate-950/80 text-left transition cursor-pointer"
                      >
                        <div className="text-[10px] font-black uppercase text-amber-300">{opt.tone}</div>
                        <div className="text-xs font-bold text-white mt-0.5">{opt.label}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {interviewReply && !world.career.pendingInterview && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 flex items-center justify-between text-xs text-emerald-200">
                  <span>{interviewReply}</span>
                  <button
                    onClick={() => setInterviewReply(null)}
                    className="text-slate-400 hover:text-white font-bold ml-3 cursor-pointer"
                  >
                    Dismiss
                  </button>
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
                              <Flame className="w-3 h-3" /> {derby.label} (+30% XP)
                            </span>
                          ) : null;
                        })()}
                      </div>
                      <span className="text-slate-400">
                        {world.clubs[nextFixture.homeClubId].stadium}
                      </span>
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
                            {world.clubs[nextFixture.homeClubId].formation} • {world.clubs[nextFixture.homeClubId].mentality}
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
                            {world.clubs[nextFixture.awayClubId].formation} • {world.clubs[nextFixture.awayClubId].mentality}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 mt-6 pt-4 border-t border-slate-800/80">
                      <button
                        onClick={handlePlayLiveMatch}
                        disabled={(world.career.injuredWeeks ?? 0) > 0 || (world.career.suspendedMatches ?? 0) > 0}
                        className="flex-1 min-w-45 py-3 px-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 transition cursor-pointer disabled:cursor-not-allowed"
                      >
                        <Play className="w-4 h-4 fill-current" />{' '}
                        {(world.career.injuredWeeks ?? 0) > 0
                          ? 'Unavailable (Injured)'
                          : (world.career.suspendedMatches ?? 0) > 0
                          ? 'Unavailable (Suspended)'
                          : 'Play Match (Live Text)'}
                      </button>

                      <button
                        onClick={handleQuickSimWeek}
                        className="py-3 px-5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
                      >
                        <FastForward className="w-4 h-4" /> Quick Sim
                      </button>
                    </div>

                    {(() => {
                      const brief = getOpponentScoutingBrief(world, nextFixture, userClub.id);
                      if (!brief) return null;
                      return (
                        <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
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
                      );
                    })()}
                  </>
                ) : (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <div className="text-xs font-bold uppercase text-amber-300">
                        {upcomingFixture ? 'Between Matchdays' : 'Off-Day / Season Break'}
                      </div>
                      <h3 className="text-lg font-black text-white mt-1">
                        No Match Today
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {upcomingFixture
                          ? `Next: vs ${
                              world.clubs[
                                upcomingFixture.homeClubId === userClub.id
                                  ? upcomingFixture.awayClubId
                                  : upcomingFixture.homeClubId
                              ]?.name ?? 'Opponent'
                            } (${upcomingFixture.competitionName}) on ${formatShortSeasonDate(
                              world.season,
                              upcomingFixture.day ?? getDayFromWeek(upcomingFixture.week)
                            )}`
                          : 'Train, check offers, or advance to the next day.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        onClick={handleQuickSimWeek}
                        className="py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm flex items-center gap-2 cursor-pointer"
                      >
                        <FastForward className="w-4 h-4" /> Advance 1 Day
                      </button>
                      {upcomingFixture && (
                        <button
                          onClick={handleSimToNextMatch}
                          className="py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm flex items-center gap-2 cursor-pointer"
                        >
                          <FastForward className="w-4 h-4" /> Sim to Next Match
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* News Feed */}
              <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
                <h3 className="font-black text-white text-sm flex items-center gap-2 mb-3">
                  <Newspaper className="w-4 h-4 text-emerald-400" /> Latest Headlines
                </h3>
                <div className="space-y-3">
                  {world.news.slice(0, 5).map((item) => (
                    <div
                      key={item.id}
                      className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80"
                    >
                      <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1">
                        <span className="font-bold text-emerald-400 uppercase">{item.category}</span>
                        <span>Season {item.season} • Wk {item.week}</span>
                      </div>
                      <div className="font-bold text-sm text-white">{item.headline}</div>
                      <p className="text-xs text-slate-400 mt-0.5">{item.body}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'SQUAD' && (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-3">
                <ClubBadge club={userClub} size="md" />
                <div>
                  <h2 className="font-black text-white text-lg">{userClub.name} Squad</h2>
                  <p className="text-xs text-slate-400">
                    Formation: {userClub.formation} • Mentality: {userClub.mentality} • Playstyle: {userClub.playstyle ?? 'Balanced'} • Team OVR: {userClub.ovr}
                  </p>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-slate-400 uppercase text-[10px] border-b border-slate-800 select-none">
                  <tr>
                    {(
                      [
                        ['position', 'Pos', 'text-left px-3'],
                        ['name', 'Player', 'text-left px-3'],
                        ['age', 'Age', 'text-center px-2'],
                        ['ovr', 'OVR', 'text-center px-2'],
                        ['seasonApps', 'Apps', 'text-center px-2'],
                        ['seasonGoals', 'Goals', 'text-center px-2'],
                        ['seasonAssists', 'Assists', 'text-center px-2'],
                      ] as [SquadSortKey, string, string][]
                    ).map(([key, label, cls]) => (
                      <th
                        key={key}
                        onClick={() => handleSquadSort(key)}
                        className={`py-2.5 ${cls} cursor-pointer hover:text-white transition`}
                      >
                        <span className="inline-flex items-center gap-1">
                          {label}
                          {squadSortKey === key && (
                            <span className="text-emerald-400">{squadSortDir === 'asc' ? '▲' : '▼'}</span>
                          )}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {clubSquad.map((p) => (
                    <tr
                      key={p.id}
                      className={p.isUser ? 'bg-emerald-500/15 font-bold' : 'hover:bg-slate-800/40'}
                    >
                      <td className="py-2.5 px-3 font-extrabold text-emerald-400">{p.position}</td>
                      <td className="py-2.5 px-3 text-white">
                        <div>
                          {p.name} {p.isUser && <span className="text-[10px] text-amber-300 ml-1">(YOU)</span>}
                        </div>
                        <div className="text-[10px] text-slate-400 font-normal">
                          {p.archetype} • {p.playstyle ?? 'Balanced'}
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-center text-slate-300">{p.age}</td>
                      <td className="py-2.5 px-2 text-center font-black text-white">{p.ovr}</td>
                      <td className="py-2.5 px-2 text-center text-slate-300">{p.seasonApps}</td>
                      <td className="py-2.5 px-2 text-center text-emerald-400">{p.seasonGoals}</td>
                      <td className="py-2.5 px-2 text-center text-sky-400">{p.seasonAssists}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'TRAINING' && (
          <TrainingAndAttributesView world={world} unitSystem={unitSystem} onUpdateWorld={setWorld} />
        )}

        {activeTab === 'COMPETITIONS' && <CompetitionsView world={world} />}

        {activeTab === 'TRANSFERS' && (
          <TransfersAndCareerView world={world} onUpdateWorld={setWorld} />
        )}

        {activeTab === 'LIFESTYLE' && (
          <LifestyleAndLegacyView world={world} onUpdateWorld={setWorld} />
        )}
      </main>
      {showCalendar && (
        <CalendarModal
          world={world}
          userClubId={userClub.id}
          onSimToDate={handleSimToDate}
          onClose={() => setShowCalendar(false)}
        />
      )}
      {world.lastMatchReport?.matchStats && (
        <PostMatchReportModal
          world={world}
          fixture={world.lastMatchReport}
          onClose={() => setWorld({ ...world, lastMatchReport: undefined })}
        />
      )}
    </div>
  );
}

export function App() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#060913] text-slate-300 flex items-center justify-center text-sm font-bold">
          Loading Futbol FC...
        </div>
      }
    >
      <AppInner />
    </Suspense>
  );
}

export default App;
