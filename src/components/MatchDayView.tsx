import React, { useEffect, useRef, useState } from 'react';
import type { KeyMomentChoice, LiveMatchState, MatchIntensity, Playstyle, TacticalMentality, WorldState } from '../types/game';
import { FORMATIONS, MENTALITIES, PLAYSTYLES } from '../data/worldGenerator';
import {
  advanceMatchMinute,
  applyTeamTalk,
  issueTouchlineShout,
  makeManagerSubstitution,
  requestUserSubstitution,
  resolveKeyMoment,
  setMatchIntensity,
  type TeamTalkType,
  type TouchlineShoutType,
} from '../engine/matchEngine';
import { ClubBadge } from './ClubBadge';
import { ArrowDownCircle, ArrowRightLeft, FastForward, Flame, Pause, Play, Sparkles, Volume2, VolumeX, Zap } from 'lucide-react';

const SFX_KEY = 'futbol_fc_sfx_v1';

function playMatchSfx(kind: 'whistle' | 'goal' | 'card') {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    if (kind === 'whistle') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2600, now);
      osc.frequency.setValueAtTime(2750, now + 0.08);
      osc.frequency.setValueAtTime(2600, now + 0.16);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.3);
    } else if (kind === 'goal') {
      [523.25, 659.25, 783.99].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.07);
        gain.gain.setValueAtTime(0.09, now + idx * 0.07);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.07);
        osc.stop(now + idx * 0.07 + 0.36);
      });
    } else {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(320, now);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.18);
    }
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 600);
  } catch {
    // Ignore audio errors if blocked by browser policy
  }
}

interface MatchDayViewProps {
  initialMatch: LiveMatchState;
  world: WorldState;
  onFinishMatch: (finalState: LiveMatchState) => void;
}

export const MatchDayView: React.FC<MatchDayViewProps> = ({
  initialMatch,
  world,
  onFinishMatch,
}) => {
  const [match, setMatch] = useState<LiveMatchState>(initialMatch);
  const [speed, setSpeed] = useState<number>(2); // 1, 2, 4
  const [paused, setPaused] = useState<boolean>(true);
  const [sfxEnabled, setSfxEnabled] = useState<boolean>(() => localStorage.getItem(SFX_KEY) !== 'off');
  const [showSubPanel, setShowSubPanel] = useState<boolean>(false);
  const [subOutId, setSubOutId] = useState<string>('');
  const [subInId, setSubInId] = useState<string>('');
  const feedRef = useRef<HTMLDivElement>(null);
  const lastEventCountRef = useRef<number>(initialMatch.events.length);

  const toggleSfx = () => {
    setSfxEnabled((prev) => {
      const next = !prev;
      localStorage.setItem(SFX_KEY, next ? 'on' : 'off');
      return next;
    });
  };

  const isManagerMode = world.mode === 'MANAGER';
  const userPlayer = isManagerMode ? undefined : world.players[world.career.playerId];

  useEffect(() => {
    if (paused || match.status === 'FINISHED' || match.status === 'HALFTIME' || match.pendingKeyMoment) {
      return;
    }
    const intervalMs = speed === 4 ? 140 : speed === 2 ? 320 : 620;
    const timer = setInterval(() => {
      setMatch((prev) => advanceMatchMinute(prev, world));
    }, intervalMs);
    return () => clearInterval(timer);
  }, [paused, speed, match.status, match.pendingKeyMoment, world]);

  useEffect(() => {
    if (feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
    if (sfxEnabled && match.events.length > lastEventCountRef.current) {
      const newEvents = match.events.slice(lastEventCountRef.current);
      if (newEvents.some((e) => e.type === 'GOAL')) {
        playMatchSfx('goal');
      } else if (newEvents.some((e) => e.type === 'KICKOFF' || e.type === 'HALFTIME' || e.type === 'FULLTIME')) {
        playMatchSfx('whistle');
      } else if (newEvents.some((e) => e.type === 'CARD_YELLOW' || e.type === 'CARD_RED')) {
        playMatchSfx('card');
      }
    }
    lastEventCountRef.current = match.events.length;
  }, [match.events, sfxEnabled]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (match.status === 'PRE_MATCH') setPaused(false);
        else if (match.status === 'HALFTIME') {
          setMatch((prev) => ({ ...prev, status: 'SECOND_HALF' }));
          setPaused(false);
        } else if (match.status === 'FIRST_HALF' || match.status === 'SECOND_HALF') {
          setPaused((p) => !p);
        }
      } else if (e.key === '1') setSpeed(1);
      else if (e.key === '2') setSpeed(2);
      else if (e.key === '4') setSpeed(4);
      else if (e.key.toLowerCase() === 'm') toggleSfx();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [match.status]);

  const handleChoice = (choice: KeyMomentChoice) => {
    setMatch((prev) => resolveKeyMoment(prev, choice, world));
  };

  const handleSimRest = () => {
    setPaused(true);
    setMatch((prev) => {
      let cur = { ...prev };
      let guard = 0;
      while (cur.status !== 'FINISHED' && guard < 120) {
        guard++;
        if (cur.status === 'HALFTIME') {
          cur = { ...cur, status: 'SECOND_HALF' };
        }
        if (cur.pendingKeyMoment && userPlayer) {
          // Auto-pick best attribute choice
          const best = [...cur.pendingKeyMoment.choices].sort(
            (a, b) => userPlayer.attributes[b.statUsed] - userPlayer.attributes[a.statUsed]
          )[0];
          cur = resolveKeyMoment(cur, best, world);
        }
        cur = advanceMatchMinute(cur, world);
      }
      return cur;
    });
  };

  const handleStartSecondHalf = () => {
    setMatch((prev) => ({ ...prev, status: 'SECOND_HALF' }));
    setPaused(false);
  };

  const handleRequestSub = () => {
    setMatch((prev) => requestUserSubstitution(prev, world));
  };

  const canRequestSub =
    match.userPerf.onPitch &&
    !match.userPerf.redCard &&
    (match.status === 'FIRST_HALF' || match.status === 'HALFTIME' || match.status === 'SECOND_HALF');

  const ratingColor =
    match.userPerf.rating >= 8.0
      ? 'bg-emerald-500 text-slate-950'
      : match.userPerf.rating >= 6.8
      ? 'bg-sky-500 text-slate-950'
      : 'bg-amber-500 text-slate-950';

  return (
    <div className="max-w-5xl mx-auto space-y-4">
      {/* Scoreboard Header */}
      <div className="rounded-2xl border border-slate-800 bg-linear-to-b from-slate-900 to-slate-950 p-5 shadow-2xl">
        <div className="flex items-center justify-between text-xs text-slate-400 mb-4">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold uppercase tracking-wider text-emerald-400">
              {match.fixture.competitionName} • {match.fixture.roundLabel}
            </span>
            {match.isDerby && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[10px] font-black uppercase">
                <Flame className="w-3 h-3" /> {match.derbyLabel ?? 'Derby'} (+30% XP)
              </span>
            )}
          </div>
          <span>{match.homeClub.stadium}</span>
        </div>

        <div className="grid grid-cols-3 items-center gap-4">
          {/* Home */}
          <div className="flex items-center justify-end gap-3 text-right">
            <div>
              <div className="font-extrabold text-base md:text-xl text-white">{match.homeClub.name}</div>
              <div className="text-[11px] text-slate-400">
                {match.userTeamSide === 'HOME' ? 'YOUR CLUB' : 'HOME'} • {match.homeClub.formation} ({match.homeClub.mentality})
              </div>
            </div>
            <ClubBadge club={match.homeClub} size="lg" />
          </div>

          {/* Score & Clock */}
          <div className="flex flex-col items-center justify-center">
            <div className="text-4xl md:text-5xl font-black tracking-tight text-white tabular-nums">
              {match.homeGoals} <span className="text-slate-600">:</span> {match.awayGoals}
            </div>
            <div className="mt-1.5 px-3 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-xs font-extrabold text-emerald-400 tabular-nums">
              {match.status === 'PRE_MATCH'
                ? 'PRE-MATCH'
                : match.status === 'HALFTIME'
                ? 'HALF-TIME'
                : match.status === 'FINISHED'
                ? 'FULL-TIME'
                : `${match.minute}'`}
            </div>
            {match.fixture.leg === 2 && (
              <div className="mt-1 text-[11px] font-bold text-amber-300 tabular-nums">
                Agg: {match.homeGoals + (match.fixture.firstLegAwayGoals ?? 0)} -{' '}
                {match.awayGoals + (match.fixture.firstLegHomeGoals ?? 0)}
              </div>
            )}
          </div>

          {/* Away */}
          <div className="flex items-center justify-start gap-3 text-left">
            <ClubBadge club={match.awayClub} size="lg" />
            <div>
              <div className="font-extrabold text-base md:text-xl text-white">{match.awayClub.name}</div>
              <div className="text-[11px] text-slate-400">
                {match.userTeamSide === 'AWAY' ? 'YOUR CLUB' : 'AWAY'} • {match.awayClub.formation} ({match.awayClub.mentality})
              </div>
            </div>
          </div>
        </div>

        {/* Stats Bar */}
        <div className="grid grid-cols-4 gap-3 mt-5 pt-4 border-t border-slate-800/80 text-center text-xs">
          <div>
            <div className="text-slate-400">Possession</div>
            <div className="font-bold text-white mt-0.5">
              {match.homePossession}% - {100 - match.homePossession}%
            </div>
          </div>
          <div>
            <div className="text-slate-400">Shots (On Target)</div>
            <div className="font-bold text-white mt-0.5">
              {match.homeShots} ({match.homeShotsOnTarget}) - {match.awayShots} ({match.awayShotsOnTarget})
            </div>
          </div>
          <div>
            <div className="text-slate-400">xG</div>
            <div className="font-bold text-white mt-0.5">
              {match.homeXG.toFixed(2)} - {match.awayXG.toFixed(2)}
            </div>
          </div>
          <div>
            <div className="text-slate-400">Momentum</div>
            <div className="w-full h-2 bg-slate-800 rounded-full mt-2 overflow-hidden flex">
              <div
                className="h-full bg-emerald-400 transition-all"
                style={{ width: `${50 + match.momentum / 2}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* User Performance Strip (Player Mode) or Touchline Tactics (Manager Mode) */}
      {isManagerMode ? (
        <div className="rounded-xl border border-sky-500/30 bg-slate-900/80 px-4 py-3 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-black uppercase text-sky-300">Manager Touchline Tactics</div>
            <div className="text-[11px] text-slate-400">
              Adjust formation or mentality live to influence possession, defense, and tempo.
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={match.userTeamSide === 'HOME' ? match.homeClub.formation : match.awayClub.formation}
              onChange={(e) => {
                const nextForm = e.target.value;
                setMatch((prev) =>
                  prev.userTeamSide === 'HOME'
                    ? { ...prev, homeClub: { ...prev.homeClub, formation: nextForm } }
                    : { ...prev, awayClub: { ...prev.awayClub, formation: nextForm } }
                );
              }}
              className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white font-bold"
            >
              {FORMATIONS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
            <select
              value={match.userTeamSide === 'HOME' ? match.homeClub.mentality : match.awayClub.mentality}
              onChange={(e) => {
                const nextMent = e.target.value as TacticalMentality;
                setMatch((prev) =>
                  prev.userTeamSide === 'HOME'
                    ? { ...prev, homeClub: { ...prev.homeClub, mentality: nextMent } }
                    : { ...prev, awayClub: { ...prev.awayClub, mentality: nextMent } }
                );
              }}
              className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white font-bold"
            >
              {MENTALITIES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <select
              value={
                (match.userTeamSide === 'HOME'
                  ? match.homeClub.playstyle
                  : match.awayClub.playstyle) ?? 'Balanced'
              }
              onChange={(e) => {
                const nextPs = e.target.value as Playstyle;
                setMatch((prev) =>
                  prev.userTeamSide === 'HOME'
                    ? { ...prev, homeClub: { ...prev.homeClub, playstyle: nextPs } }
                    : { ...prev, awayClub: { ...prev.awayClub, playstyle: nextPs } }
                );
              }}
              className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white font-bold"
            >
              {PLAYSTYLES.map((ps) => (
                <option key={ps} value={ps}>
                  {ps}
                </option>
              ))}
            </select>
            <button
              onClick={() => {
                const onPitch = match.managerOnPitchIds ?? [];
                const bench = match.managerBenchIds ?? [];
                if (!subOutId && onPitch.length > 0) {
                  // Default to lowest-stamina on-pitch player
                  const tiredest = [...onPitch].sort(
                    (a, b) => (match.managerStamina?.[a] ?? 100) - (match.managerStamina?.[b] ?? 100)
                  )[0];
                  setSubOutId(tiredest);
                }
                if (!subInId && bench.length > 0) {
                  setSubInId(bench[0]);
                }
                setShowSubPanel((v) => !v);
              }}
              disabled={match.status === 'FINISHED' || (match.managerSubsUsed ?? 0) >= 5}
              className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-black inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              Substitutions ({match.managerSubsUsed ?? 0}/5)
            </button>
          </div>

          {/* Touchline Shouts */}
          <div className="w-full pt-2 border-t border-slate-800/80 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[11px] font-bold uppercase text-slate-400 mr-1">
              Touchline Shouts:
            </span>
            {(
              [
                { id: 'ENCOURAGE', label: 'Encourage' },
                { id: 'DEMAND_MORE', label: 'Demand More' },
                { id: 'CALM_DOWN', label: 'Calm Down' },
                { id: 'PUSH_FORWARD', label: 'Push Forward' },
              ] as { id: TouchlineShoutType; label: string }[]
            ).map((s) => {
              const onCooldown =
                match.lastShoutMinute !== undefined && match.minute - match.lastShoutMinute < 15;
              const disabled =
                match.status === 'PRE_MATCH' || match.status === 'FINISHED' || onCooldown;
              return (
                <button
                  key={s.id}
                  disabled={disabled}
                  onClick={() => setMatch((prev) => issueTouchlineShout(prev, s.id))}
                  className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-sky-500/20 border border-slate-700 hover:border-sky-400 disabled:opacity-40 text-slate-200 font-bold text-[11px] cursor-pointer disabled:cursor-not-allowed transition"
                >
                  {s.label}
                </button>
              );
            })}
            {match.lastShoutMinute !== undefined && match.minute - match.lastShoutMinute < 15 && (
              <span className="text-[10px] text-amber-300 font-semibold ml-auto">
                {match.lastShoutLabel} active ({15 - (match.minute - match.lastShoutMinute)}&apos; cooldown)
              </span>
            )}
          </div>

          {/* Substitution Drawer */}
          {showSubPanel && (match.managerSubsUsed ?? 0) < 5 && (
            <div className="w-full pt-3 mt-1 border-t border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                  Sub Off (On Pitch)
                </label>
                <select
                  value={subOutId}
                  onChange={(e) => setSubOutId(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs font-bold text-white"
                >
                  {(match.managerOnPitchIds ?? []).map((pid) => {
                    const p = world.players[pid];
                    if (!p) return null;
                    const stam = Math.round(match.managerStamina?.[pid] ?? 100);
                    return (
                      <option key={pid} value={pid}>
                        {p.position} • {p.name} ({stam}% stam)
                      </option>
                    );
                  })}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                  Sub On (Bench)
                </label>
                <select
                  value={subInId}
                  onChange={(e) => setSubInId(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs font-bold text-white"
                >
                  {(match.managerBenchIds ?? []).map((pid) => {
                    const p = world.players[pid];
                    if (!p) return null;
                    const stam = Math.round(match.managerStamina?.[pid] ?? 100);
                    return (
                      <option key={pid} value={pid}>
                        {p.position} • {p.name} ({p.ovr} OVR • {stam}% stam)
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    if (!subOutId || !subInId) return;
                    setMatch((prev) => makeManagerSubstitution(prev, world, subOutId, subInId));
                    setShowSubPanel(false);
                    setSubOutId('');
                    setSubInId('');
                  }}
                  disabled={!subOutId || !subInId}
                  className="flex-1 py-1.5 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-black text-xs cursor-pointer"
                >
                  Confirm Sub
                </button>
                <button
                  onClick={() => setShowSubPanel(false)}
                  className="py-1.5 px-3 rounded-lg border border-slate-700 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Live On-Pitch Player Stamina */}
          {match.managerOnPitchIds && match.managerOnPitchIds.length > 0 && (
            <div className="w-full pt-3 mt-1 border-t border-slate-800/80">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                On-Pitch Squad Stamina
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
                {match.managerOnPitchIds.map((pid) => {
                  const p = world.players[pid];
                  if (!p) return null;
                  const stam = Math.round(match.managerStamina?.[pid] ?? 100);
                  const barColor =
                    stam >= 65 ? 'bg-emerald-400' : stam >= 40 ? 'bg-amber-400' : 'bg-rose-500';
                  const textColor =
                    stam >= 65 ? 'text-emerald-300' : stam >= 40 ? 'text-amber-300' : 'text-rose-400';

                  return (
                    <div
                      key={pid}
                      className="rounded-lg border border-slate-800 bg-slate-950/80 px-2.5 py-1.5"
                    >
                      <div className="flex items-center justify-between text-[10px] gap-1">
                        <span className="font-extrabold text-emerald-400">{p.position}</span>
                        <span className={`font-black tabular-nums ${textColor}`}>{stam}%</span>
                      </div>
                      <div className="text-[11px] font-bold text-white truncate">{p.name}</div>
                      <div className="w-full h-1 bg-slate-800 rounded-full mt-1 overflow-hidden">
                        <div
                          className={`h-full transition-all ${barColor}`}
                          style={{ width: `${stam}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        userPlayer && (
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 px-4 py-3 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className={`px-2.5 py-1 rounded-lg font-black text-sm ${ratingColor}`}>
                {match.userPerf.rating.toFixed(1)}
              </div>
              <div>
                <div className="text-sm font-bold text-white">
                  {userPlayer.name} <span className="text-xs text-slate-400">({userPlayer.position})</span>
                </div>
                <div className="text-xs text-slate-400">
                  {match.userPerf.onPitch ? 'On Pitch' : match.userPerf.started ? 'Subbed Off' : 'On Bench'} • {match.userPerf.minutesPlayed}' played
                </div>
              </div>
            </div>

            <div className="flex items-center gap-5 text-xs">
              <div className="text-center">
                <div className="text-slate-400">Goals</div>
                <div className="font-extrabold text-white text-sm">{match.userPerf.goals}</div>
              </div>
              <div className="text-center">
                <div className="text-slate-400">Assists</div>
                <div className="font-extrabold text-white text-sm">{match.userPerf.assists}</div>
              </div>
              <div className="text-center">
                <div className="text-slate-400">Key Passes</div>
                <div className="font-extrabold text-white text-sm">{match.userPerf.keyPasses}</div>
              </div>
              <div className="text-center">
                <div className="text-slate-400">Stamina</div>
                <div className="font-extrabold text-emerald-400 text-sm">{Math.round(match.userPerf.stamina)}%</div>
              </div>
            </div>
          </div>
        )
      )}

      {/* Team Talk (Manager Mode: Pre-Match & Halftime) */}
      {isManagerMode &&
        ((match.status === 'PRE_MATCH' && !match.teamTalkUsedPreMatch) ||
          (match.status === 'HALFTIME' && !match.teamTalkUsedHalftime)) && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-black uppercase text-amber-300">
                {match.status === 'PRE_MATCH' ? 'Pre-Match Team Talk' : 'Halftime Dressing Room Talk'}
              </div>
              <div className="text-[11px] text-slate-300">
                Deliver a dressing room message to shift live team momentum (1 per half).
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'CALM', label: 'Calm & Focused' },
                  { id: 'PASSION', label: 'Show Passion' },
                  { id: 'NO_PRESSURE', label: 'No Pressure' },
                  { id: 'DEMAND_RESPONSE', label: 'Demand Response' },
                ] as { id: TeamTalkType; label: string }[]
              ).map((t) => (
                <button
                  key={t.id}
                  onClick={() => setMatch((prev) => applyTeamTalk(prev, t.id))}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-amber-400 hover:text-slate-950 border border-amber-500/40 text-amber-200 font-bold text-xs cursor-pointer transition"
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        )}

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {match.status === 'PRE_MATCH' && (
            <button
              onClick={() => setPaused(false)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" /> Kick Off
            </button>
          )}
          {(match.status === 'FIRST_HALF' || match.status === 'SECOND_HALF') && (
            <>
              <button
                onClick={() => setPaused((p) => !p)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm cursor-pointer"
              >
                {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                {paused ? 'Resume' : 'Pause'}
              </button>
              {[1, 2, 4].map((spd) => (
                <button
                  key={spd}
                  onClick={() => setSpeed(spd)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                    speed === spd
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-slate-900 border border-slate-800 text-slate-300'
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </>
          )}
          {match.status === 'HALFTIME' && (
            <button
              onClick={handleStartSecondHalf}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-sm cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" /> Start 2nd Half
            </button>
          )}
          <button
            onClick={toggleSfx}
            title="Toggle match sound effects (M)"
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
              sfxEnabled
                ? 'bg-slate-900 border-slate-700 text-emerald-300'
                : 'bg-slate-900 border-slate-800 text-slate-500'
            }`}
          >
            {sfxEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            SFX
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isManagerMode && match.userPerf.onPitch && !match.userPerf.redCard && match.status !== 'FINISHED' && (
            <div className="inline-flex items-center rounded-xl bg-slate-900 border border-slate-800 p-1">
              {(
                [
                  ['CONSERVE', 'Conserve', 'text-sky-300'],
                  ['BALANCED', 'Balanced', 'text-emerald-300'],
                  ['ALL_OUT', 'All-Out', 'text-rose-300'],
                ] as [MatchIntensity, string, string][]
              ).map(([mode, label, activeCls]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setMatch((prev) => setMatchIntensity(prev, mode))}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    (match.intensity ?? 'BALANCED') === mode
                      ? `bg-slate-800 ${activeCls}`
                      : 'text-slate-400 hover:text-white'
                  }`}
                  title={
                    mode === 'CONSERVE'
                      ? 'Conserve: -40% stamina drain, -5% key moment success'
                      : mode === 'ALL_OUT'
                      ? 'All-Out: +45% stamina drain, +7% key moment success'
                      : 'Balanced: standard stamina drain and success'
                  }
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {canRequestSub && (
            <button
              onClick={handleRequestSub}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 font-bold text-xs cursor-pointer"
              title="Come off the pitch to conserve stamina for the next match"
            >
              <ArrowDownCircle className="w-4 h-4" /> Request Sub
            </button>
          )}
          {match.status !== 'FINISHED' ? (
            <button
              onClick={handleSimRest}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs cursor-pointer"
            >
              <FastForward className="w-4 h-4" /> Sim Rest of Match
            </button>
          ) : (
            <button
              onClick={() => onFinishMatch(match)}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm shadow-lg shadow-emerald-500/20 cursor-pointer"
            >
              Continue Career
            </button>
          )}
        </div>
      </div>

      {/* Interactive Key Moment Prompt */}
      {match.pendingKeyMoment && (
        <div className="rounded-2xl border-2 border-amber-400/80 bg-linear-to-br from-amber-500/15 via-slate-900 to-slate-950 p-5 shadow-2xl animate-pulse-once">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="inline-flex items-center gap-2 text-amber-300 font-black text-sm uppercase tracking-wider">
              <Zap className="w-4 h-4 fill-current" /> Key Moment • {match.pendingKeyMoment.minute}'
            </div>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-200 font-bold">
              Decision Required
            </span>
          </div>
          <h3 className="text-xl font-extrabold text-white">{match.pendingKeyMoment.title}</h3>
          <p className="text-sm text-slate-300 mt-1 mb-4">{match.pendingKeyMoment.situation}</p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {match.pendingKeyMoment.choices.map((ch) => {
              const riskBadge =
                ch.riskLevel === 'High Risk'
                  ? 'text-rose-300 bg-rose-500/15'
                  : ch.riskLevel === 'Balanced'
                  ? 'text-amber-300 bg-amber-500/15'
                  : 'text-emerald-300 bg-emerald-500/15';
              return (
                <button
                  key={ch.id}
                  onClick={() => handleChoice(ch)}
                  className="p-3.5 rounded-xl border border-slate-700 hover:border-emerald-400 bg-slate-950/90 hover:bg-slate-900 text-left transition cursor-pointer group"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-white group-hover:text-emerald-300 text-sm">
                      {ch.label}
                    </span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${riskBadge}`}>
                      {ch.riskLevel}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">{ch.description}</p>
                  <div className="text-[11px] font-bold text-sky-400 mt-2 uppercase">
                    Uses {ch.statUsed}: {userPlayer?.attributes[ch.statUsed] ?? 70}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Text Commentary Feed */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
        <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-emerald-400" /> Live Match Commentary
        </div>
        <div ref={feedRef} className="h-72 overflow-y-auto space-y-2 pr-2">
          {match.events.map((evt) => {
            const badgeStyle =
              evt.type === 'GOAL'
                ? 'bg-emerald-500 text-slate-950 font-black'
                : evt.type === 'SAVE' || evt.type === 'TACKLE'
                ? 'bg-sky-500/20 text-sky-300 font-bold'
                : evt.type === 'CARD_YELLOW'
                ? 'bg-amber-400 text-slate-950 font-bold'
                : evt.type === 'SUB'
                ? 'bg-purple-500/20 text-purple-300 font-bold'
                : evt.type === 'HALFTIME' || evt.type === 'FULLTIME'
                ? 'bg-slate-700 text-white font-bold'
                : 'bg-slate-800 text-slate-400';

            return (
              <div
                key={evt.id}
                className={`flex items-start gap-3 p-2.5 rounded-xl text-sm ${
                  evt.highlight ? 'bg-slate-800/80 border border-slate-700/70' : 'bg-slate-950/40'
                }`}
              >
                <span className={`px-2 py-0.5 rounded text-xs tabular-nums shrink-0 ${badgeStyle}`}>
                  {evt.minute}'
                </span>
                <span className={evt.type === 'GOAL' ? 'text-emerald-300 font-bold' : 'text-slate-200'}>
                  {evt.text}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
