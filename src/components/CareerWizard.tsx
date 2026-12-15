import React, { useState } from 'react';
import type { Archetype, CareerMode, PlayerAttributes, Playstyle, Position, UnitSystem } from '../types/game';
import {
  generateStartingPlayerAttributes,
  getStarterLeaguesPreview,
  PLAYSTYLES,
  type CreateCareerConfig,
} from '../data/worldGenerator';
import { RECOGNIZED_NATIONALITIES } from '../data/nationalities';
import { generatePlayerName } from '../data/playerNames';
import { calculateOvr, clamp, formatHeight, formatWeight, pick, randInt } from '../utils/helpers';
import { SAVE_SLOTS, type SaveSlotId, type SaveSlotSummary } from '../utils/saveManager';
import { Briefcase, Play, Save, Shield, Shuffle, Sparkles, Trash2, Trophy, UserCheck } from 'lucide-react';

interface CareerWizardProps {
  saveSlots: Record<SaveSlotId, SaveSlotSummary | null>;
  activeSlot: SaveSlotId;
  unitSystem?: UnitSystem;
  onContinueSlot: (slot: SaveSlotId) => void;
  onDeleteSlot: (slot: SaveSlotId) => void;
  onStartNew: (config: CreateCareerConfig, slot: SaveSlotId) => void;
}

const POSITIONS: Position[] = ['ST', 'LW', 'RW', 'CAM', 'LM', 'RM', 'CM', 'CDM', 'LB', 'RB', 'CB', 'GK'];

const ARCHETYPES_BY_POS: Record<Position, Archetype[]> = {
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

export const CareerWizard: React.FC<CareerWizardProps> = ({
  saveSlots,
  activeSlot,
  unitSystem = 'CUSTOMARY',
  onContinueSlot,
  onDeleteSlot,
  onStartNew,
}) => {
  const firstEmptySlot = SAVE_SLOTS.find((s) => !saveSlots[s]) ?? activeSlot;
  const [targetSlot, setTargetSlot] = useState<SaveSlotId>(firstEmptySlot);
  const [careerMode, setCareerMode] = useState<CareerMode>('PLAYER');
  const [playerName, setPlayerName] = useState('Alex Mercer');
  const [nationality, setNationality] = useState('England');
  const [age, setAge] = useState(19);
  const [heightCm, setHeightCm] = useState(179);
  const [weightKg, setWeightKg] = useState(74);
  const [startingOvr, setStartingOvr] = useState(62);
  const [potential, setPotential] = useState(94);
  const [developmentRate, setDevelopmentRate] = useState(1.25);
  const [managerReputation, setManagerReputation] = useState(40);
  const [position, setPosition] = useState<Position>('ST');
  const [archetype, setArchetype] = useState<Archetype>('Finisher');
  const [playstyle, setPlaystyle] = useState<Playstyle>('Balanced');
  const [startingLeagueId, setStartingLeagueId] = useState<string>('eng-1');
  const [startingClubIndex, setStartingClubIndex] = useState<number>(0);
  const [useCustomClub, setUseCustomClub] = useState<boolean>(false);
  const [customClubName, setCustomClubName] = useState<string>('');
  const [customShortName, setCustomShortName] = useState<string>('');
  const [customPrimaryColor, setCustomPrimaryColor] = useState<string>('#10b981');
  const [customSecondaryColor, setCustomSecondaryColor] = useState<string>('#0f172a');
  const [customStadium, setCustomStadium] = useState<string>('');
  const [statsStep, setStatsStep] = useState<boolean>(false);
  const [baseStats, setBaseStats] = useState<PlayerAttributes | null>(null);
  const [customStats, setCustomStats] = useState<PlayerAttributes | null>(null);
  const [ovrCap, setOvrCap] = useState<number>(60);

  const leaguePreviews = getStarterLeaguesPreview();
  const maxAllowedClubRep = managerReputation;
  const availableLeagues =
    careerMode === 'MANAGER'
      ? leaguePreviews.filter((g) => g.clubs.some((c) => c.reputation <= maxAllowedClubRep))
      : leaguePreviews;
  const selectedLeagueGroup =
    availableLeagues.find((g) => g.league.id === startingLeagueId) ??
    availableLeagues[0] ??
    leaguePreviews[0];
  const tierClubsWithIdx = (selectedLeagueGroup?.clubs ?? [])
    .map((c, idx) => ({ club: c, idx }))
    .filter(({ club }) => careerMode !== 'MANAGER' || club.reputation <= maxAllowedClubRep);
  const resolvedClubIdx = tierClubsWithIdx.some((x) => x.idx === startingClubIndex)
    ? startingClubIndex
    : (tierClubsWithIdx[0]?.idx ?? 0);

  const availableCountries = Array.from(new Set(availableLeagues.map((g) => g.league.country)));

  const handlePosChange = (pos: Position) => {
    setPosition(pos);
    setArchetype(ARCHETYPES_BY_POS[pos][0]);
  };

  const maxOvrForAge = age <= 17 ? 60 : age <= 20 ? 65 : 90;

  const handleAgeChange = (nextAge: number) => {
    setAge(nextAge);
    const nextMax = nextAge <= 17 ? 60 : nextAge <= 20 ? 65 : 90;
    if (startingOvr > nextMax) {
      setStartingOvr(nextMax);
    }
  };

  const handleRandomizeAll = () => {
    const nextNat = pick(RECOGNIZED_NATIONALITIES);
    const nextPos = pick(POSITIONS);
    const nextArch = pick(ARCHETYPES_BY_POS[nextPos]);
    const nextAge = randInt(15, 25);
    const nextMaxOvr = nextAge <= 17 ? 60 : nextAge <= 20 ? 65 : 85;
    const nextStartOvr = randInt(50, nextMaxOvr);
    const nextPot = randInt(Math.max(75, nextStartOvr), 100);
    const nextManagerRep = randInt(50, 100);
    const nextMaxRep = nextManagerRep;
    const eligibleLeagues =
      careerMode === 'MANAGER'
        ? leaguePreviews.filter((g) => g.clubs.some((c) => c.reputation <= nextMaxRep))
        : leaguePreviews;
    const nextLeagueGroup = pick(eligibleLeagues.length > 0 ? eligibleLeagues : leaguePreviews);
    const eligibleIndices = (nextLeagueGroup?.clubs ?? [])
      .map((c, i) => ({ c, i }))
      .filter(({ c }) => careerMode !== 'MANAGER' || c.reputation <= nextMaxRep)
      .map(({ i }) => i);
    const nextClubIdx = eligibleIndices.length > 0 ? pick(eligibleIndices) : 0;

    setNationality(nextNat);
    setPlayerName(generatePlayerName(nextNat));
    setAge(nextAge);
    setHeightCm(randInt(150, 200));
    setWeightKg(randInt(50, 100));
    setStartingOvr(nextStartOvr);
    setPotential(nextPot);
    setDevelopmentRate(Number((randInt(10, 30) * 0.05).toFixed(2)));
    setManagerReputation(nextManagerRep);
    setPosition(nextPos);
    setArchetype(nextArch);
    setPlaystyle(pick(PLAYSTYLES));
    if (nextLeagueGroup) {
      setStartingLeagueId(nextLeagueGroup.league.id);
    }
    setStartingClubIndex(nextClubIdx);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (careerMode === 'PLAYER' && !statsStep) {
      const maxCap = age <= 17 ? 60 : age <= 20 ? 65 : 100;
      const cap = clamp(Math.round(startingOvr), 45, maxCap);
      const gen = generateStartingPlayerAttributes(position, archetype, cap, cap, heightCm, weightKg);
      setBaseStats(gen.attributes);
      setCustomStats({ ...gen.attributes });
      setOvrCap(cap);
      setStatsStep(true);
      return;
    }

    onStartNew(
      {
        mode: careerMode,
        playerName,
        nationality,
        age,
        heightCm,
        weightKg,
        startingOvr,
        potential,
        developmentRate,
        position,
        archetype,
        playstyle,
        startingTier: selectedLeagueGroup?.league.tier ?? 1,
        startingLeagueId: selectedLeagueGroup?.league.id,
        startingClubIndex: resolvedClubIdx,
        managerReputation,
        customAttributes: careerMode === 'PLAYER' && customStats ? customStats : undefined,
        customClub:
          useCustomClub && customClubName.trim()
            ? {
                name: customClubName.trim(),
                shortName: customShortName.trim().toUpperCase().slice(0, 3),
                primaryColor: customPrimaryColor,
                secondaryColor: customSecondaryColor,
                stadium: customStadium.trim(),
              }
            : undefined,
      },
      targetSlot
    );
  };

  if (statsStep && customStats && baseStats) {
    const statLabels: { key: keyof PlayerAttributes; label: string; desc: string }[] =
      position === 'GK'
        ? [
            { key: 'pac', label: 'PAC (Pace)', desc: 'Rushing out & sweeper-keeper speed' },
            { key: 'sho', label: 'REF (Reflexes)', desc: 'Shot-stopping reactions & diving' },
            { key: 'pas', label: 'KIC (Kicking)', desc: 'Goal kicks & long distribution' },
            { key: 'dri', label: 'HAN (Handling)', desc: 'Catching crosses & ball security' },
            { key: 'def', label: 'POS (Positioning)', desc: 'Angle coverage & 1v1 positioning' },
            { key: 'phy', label: 'PHY (Physical)', desc: 'Aerial command & strength' },
          ]
        : [
            { key: 'pac', label: 'PAC (Pace)', desc: 'Acceleration & top sprint speed' },
            { key: 'sho', label: 'SHO (Shooting)', desc: 'Finishing, shot power & volleys' },
            { key: 'pas', label: 'PAS (Passing)', desc: 'Vision, crossing & through balls' },
            { key: 'dri', label: 'DRI (Dribbling)', desc: 'Agility, ball control & 1v1s' },
            { key: 'def', label: 'DEF (Defending)', desc: 'Tackling, marking & interceptions' },
            { key: 'phy', label: 'PHY (Physical)', desc: 'Stamina, strength & jumping' },
          ];

    const bonusPool = 6;
    const totalBase =
      baseStats.pac + baseStats.sho + baseStats.pas + baseStats.dri + baseStats.def + baseStats.phy;
    const totalCurrent =
      customStats.pac + customStats.sho + customStats.pas + customStats.dri + customStats.def + customStats.phy;
    const pointsRemaining = totalBase + bonusPool - totalCurrent;
    const liveOvr = calculateOvr(position, customStats);

    return (
      <div className="min-h-screen bg-[#060913] text-slate-100 flex items-center justify-center p-4 md:p-8">
        <form
          onSubmit={handleSubmit}
          className="w-full max-w-3xl rounded-2xl border border-emerald-500/40 bg-slate-900/95 p-6 md:p-8 shadow-2xl space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <div className="text-xs font-black uppercase tracking-wider text-emerald-400">
                Pre-Season Medical &amp; Attribute Allocation
              </div>
              <h2 className="text-2xl font-black text-white mt-1">
                Customize {playerName}&apos;s Starting Stats
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {position} • {archetype} • Age {age} • Distribute bonus points or reallocate from other stats.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-center">
                <div className="text-[10px] uppercase font-bold text-slate-400">Points Left</div>
                <div className="text-xl font-black text-amber-300">{pointsRemaining}</div>
              </div>
              <div className="px-3.5 py-2 rounded-xl bg-slate-950 border border-emerald-500/40 text-center">
                <div className="text-[10px] uppercase font-bold text-slate-400">Starting OVR</div>
                <div className="text-xl font-black text-emerald-400">
                  {liveOvr} <span className="text-xs text-slate-500">/ {ovrCap}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {statLabels.map(({ key, label, desc }) => {
              const val = customStats[key];
              const minVal = Math.max(35, baseStats[key] - 8);
              const nextPlusOvr = calculateOvr(position, { ...customStats, [key]: val + 1 });
              const canInc = pointsRemaining > 0 && val < 99 && nextPlusOvr <= ovrCap;
              const canDec = val > minVal;
              return (
                <div
                  key={key}
                  className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-black text-white">{label}</div>
                    <div className="text-[11px] text-slate-400">{desc}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={!canDec}
                      onClick={() =>
                        setCustomStats((prev) => (prev ? { ...prev, [key]: prev[key] - 1 } : prev))
                      }
                      className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-white font-black text-sm cursor-pointer disabled:cursor-not-allowed"
                    >
                      -
                    </button>
                    <span className="w-9 text-center font-black text-lg text-emerald-300 tabular-nums">
                      {val}
                    </span>
                    <button
                      type="button"
                      disabled={!canInc}
                      title={
                        nextPlusOvr > ovrCap
                          ? `Increasing would exceed starting OVR cap (${ovrCap})`
                          : undefined
                      }
                      onClick={() =>
                        setCustomStats((prev) => (prev ? { ...prev, [key]: prev[key] + 1 } : prev))
                      }
                      className="w-8 h-8 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 disabled:opacity-35 text-emerald-300 font-black text-sm cursor-pointer disabled:cursor-not-allowed"
                    >
                      +
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-800">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setStatsStep(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs cursor-pointer"
              >
                ← Back to Setup
              </button>
              <button
                type="button"
                onClick={() => setCustomStats({ ...baseStats })}
                className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 font-bold text-xs cursor-pointer"
              >
                Reset Stats
              </button>
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm shadow-lg shadow-emerald-500/20 cursor-pointer"
            >
              <Shield className="w-4 h-4" /> Confirm Stats &amp; Start Career (Slot {targetSlot})
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#060913] text-slate-100 flex flex-col items-center justify-center p-4 md:p-8">
      <div className="w-full max-w-5xl">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold uppercase tracking-wider mb-2">
              <Sparkles className="w-3.5 h-3.5" /> Text-Based Football Career
            </div>
            <h1 className="text-3xl md:text-5xl font-black tracking-tight text-white">
              Futbol <span className="text-emerald-400">FC</span>
            </h1>
            <p className="text-slate-400 text-sm mt-1">
              Rise from the 3-tier pyramid to Champions Shield glory. Live text match engine & key-moment decisions.
            </p>
          </div>

        </div>

        {/* Save Slots (Up to 5 Careers) */}
        <div className="mb-6">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-1.5">
            <Save className="w-3.5 h-3.5 text-emerald-400" /> Saved Careers (5 Slots)
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-3">
            {SAVE_SLOTS.map((slot) => {
              const summary = saveSlots[slot];
              const isSelectedTarget = targetSlot === slot;
              return (
                <div
                  key={slot}
                  className={`rounded-xl border p-3.5 transition ${
                    isSelectedTarget
                      ? 'border-emerald-500/70 bg-slate-900/90'
                      : 'border-slate-800 bg-slate-900/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                      Slot {slot}
                      {summary && activeSlot === slot ? ' • Active' : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => setTargetSlot(slot)}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                        isSelectedTarget
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      {isSelectedTarget ? 'New Career Target' : 'Use for New'}
                    </button>
                  </div>

                  {summary ? (
                    <>
                      <div className="font-extrabold text-sm text-white truncate">
                        {summary.playerName}{' '}
                        <span className="text-emerald-400">
                          ({summary.ovr} {summary.position})
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 truncate mt-0.5">
                        {summary.clubName} • S{summary.season} Wk {summary.week}
                      </div>
                      <div className="flex items-center gap-2 mt-3">
                        <button
                          type="button"
                          onClick={() => onContinueSlot(slot)}
                          className="flex-1 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" /> Load
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSlot(slot)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 border border-slate-700 hover:border-rose-500/40 text-slate-400 hover:text-rose-300 text-xs cursor-pointer"
                          title={`Delete Slot ${slot}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="text-xs text-slate-500 py-3">
                      Empty Slot — select to start a new career here.
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Mode Selector Banner */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-6">
          <button
            type="button"
            onClick={() => setCareerMode('PLAYER')}
            className={`rounded-xl border-2 p-4 flex items-center gap-3 text-left transition cursor-pointer ${
              careerMode === 'PLAYER'
                ? 'border-emerald-500/80 bg-emerald-500/10'
                : 'border-slate-800 bg-slate-900/50 hover:border-slate-700'
            }`}
          >
            <div
              className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                careerMode === 'PLAYER' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-slate-800 text-slate-400'
              }`}
            >
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-white text-sm">
                Player Career {careerMode === 'PLAYER' ? '(Selected)' : ''}
              </div>
              <div className="text-xs text-slate-300">
                Create your pro, play live text key moments, train &amp; earn transfers.
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setCareerMode('MANAGER')}
            className={`rounded-xl border-2 p-4 flex items-center gap-3 text-left transition cursor-pointer ${
              careerMode === 'MANAGER'
                ? 'border-sky-400/80 bg-sky-500/10'
                : 'border-slate-800 bg-slate-900/50 hover:border-slate-700'
            }`}
          >
            <div
              className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                careerMode === 'MANAGER' ? 'bg-sky-500/20 text-sky-400' : 'bg-slate-800 text-slate-400'
              }`}
            >
              <Briefcase className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-white text-sm">
                Manager Career {careerMode === 'MANAGER' ? '(Selected)' : ''}
              </div>
              <div className="text-xs text-slate-300">
                Take charge of any club: tactics, transfers, free agents &amp; youth academy.
              </div>
            </div>
          </button>
        </div>

        {/* Creation Form */}
        <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-800 bg-slate-900/80 backdrop-blur p-6 shadow-2xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
            <div>
              <h2 className="text-sm font-black uppercase tracking-wider text-white">
                {careerMode === 'MANAGER' ? 'Appoint Manager' : 'Create Your Pro'}
              </h2>
              <p className="text-xs text-slate-400">
                {careerMode === 'MANAGER'
                  ? 'Enter your manager profile and choose the club you want to lead.'
                  : 'Customize your attributes, potential, development rate, and starting club.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleRandomizeAll}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-emerald-300 font-extrabold text-xs transition cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5" /> Randomize All
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                {careerMode === 'MANAGER' ? 'Manager Name' : 'Player Name'}
              </label>
              <input
                type="text"
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                maxLength={26}
                required
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Nationality
              </label>
              <select
                value={nationality}
                onChange={(e) => setNationality(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
              >
                {RECOGNIZED_NATIONALITIES.map((nat) => (
                  <option key={nat} value={nat}>{nat}</option>
                ))}
              </select>
            </div>

            {careerMode === 'MANAGER' && (
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  Manager Reputation ({managerReputation} •{' '}
                  {managerReputation >= 80
                    ? 'Elite'
                    : managerReputation >= 65
                    ? 'Proven'
                    : managerReputation >= 45
                    ? 'Regional'
                    : 'Unproven'}
                  )
                </label>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={managerReputation}
                  onChange={(e) => setManagerReputation(Number(e.target.value))}
                  className="w-full accent-sky-400 mt-2"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  {managerReputation < 50
                    ? 'Raise reputation to at least 50 to manage a club (lowest club Rep is 50).'
                    : `Eligible clubs: Rep ≤ ${maxAllowedClubRep}. You cannot manage a club above your reputation.`}
                </p>
              </div>
            )}

            {careerMode === 'PLAYER' && (
              <>
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    Starting Age ({age})
                  </label>
              <input
                type="range"
                min={15}
                max={25}
                value={age}
                onChange={(e) => handleAgeChange(Number(e.target.value))}
                className="w-full accent-emerald-500 mt-2"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Height ({formatHeight(heightCm, unitSystem)}{unitSystem === 'CUSTOMARY' ? ` • ${heightCm} cm` : ''})
              </label>
              <input
                type="range"
                min={150}
                max={200}
                value={heightCm}
                onChange={(e) => setHeightCm(Number(e.target.value))}
                className="w-full accent-emerald-500 mt-2"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Weight ({formatWeight(weightKg, unitSystem)}{unitSystem === 'CUSTOMARY' ? ` • ${weightKg} kg` : ''})
              </label>
              <input
                type="range"
                min={50}
                max={100}
                value={weightKg}
                onChange={(e) => setWeightKg(Number(e.target.value))}
                className="w-full accent-emerald-500 mt-2"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Starting OVR ({startingOvr} • Max {maxOvrForAge} for age {age})
              </label>
              <input
                type="range"
                min={50}
                max={maxOvrForAge}
                value={startingOvr}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setStartingOvr(val);
                  if (potential < val) setPotential(val);
                }}
                className="w-full accent-emerald-500 mt-2"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Potential Rating ({potential})
              </label>
              <input
                type="range"
                min={70}
                max={100}
                value={potential}
                onChange={(e) => setPotential(Number(e.target.value))}
                className="w-full accent-emerald-500 mt-2"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                Development Rate ({developmentRate.toFixed(2)}x •{' '}
                {developmentRate >= 1.35
                  ? 'Wonderkid'
                  : developmentRate >= 1.15
                  ? 'Fast'
                  : developmentRate >= 0.9
                  ? 'Standard'
                  : 'Slow'}
                )
              </label>
              <input
                type="range"
                min={0.5}
                max={1.5}
                step={0.05}
                value={developmentRate}
                onChange={(e) => setDevelopmentRate(Number(e.target.value))}
                className="w-full accent-emerald-500 mt-2"
              />
            </div>
              </>
            )}
          </div>

          {/* Position & Archetype */}
          {careerMode === 'PLAYER' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                Position
              </label>
              <div className="grid grid-cols-6 gap-2">
                {POSITIONS.map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    onClick={() => handlePosChange(pos)}
                    className={`py-2 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                      position === pos
                        ? 'bg-emerald-500 text-slate-950 shadow-md'
                        : 'bg-slate-950 text-slate-300 border border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    {pos}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                Playstyle Archetype
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {ARCHETYPES_BY_POS[position].map((arch) => (
                  <button
                    key={arch}
                    type="button"
                    onClick={() => setArchetype(arch)}
                    className={`p-3 rounded-xl text-left border transition cursor-pointer ${
                      archetype === arch
                        ? 'bg-amber-500/15 border-amber-400 text-amber-200'
                        : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <div className="text-xs font-bold">{arch}</div>
                  </button>
                ))}
              </div>

              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mt-4 mb-2">
                Player Playstyle
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {PLAYSTYLES.map((ps) => (
                  <button
                    key={ps}
                    type="button"
                    onClick={() => setPlaystyle(ps)}
                    className={`py-2 px-2.5 rounded-xl text-left border text-xs font-bold transition cursor-pointer ${
                      playstyle === ps
                        ? 'bg-sky-500/15 border-sky-400 text-sky-200'
                        : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    {ps}
                  </button>
                ))}
              </div>
            </div>
          </div>
          )}

          {/* Starting League & Club */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-slate-800">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                Starting League ({availableLeagues.length} Available)
              </label>
              <select
                value={selectedLeagueGroup?.league.id ?? 'eng-1'}
                onChange={(e) => {
                  setStartingLeagueId(e.target.value);
                  setStartingClubIndex(0);
                }}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
              >
                {availableCountries.map((country) => (
                  <optgroup key={country} label={country}>
                    {availableLeagues
                      .filter((g) => g.league.country === country)
                      .map(({ league }) => (
                        <option key={league.id} value={league.id}>
                          {league.name} (Tier {league.tier})
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                Starting Club ({tierClubsWithIdx.length} Eligible)
              </label>
              <select
                value={resolvedClubIdx}
                onChange={(e) => setStartingClubIndex(Number(e.target.value))}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-500"
              >
                {tierClubsWithIdx.map(({ club: c, idx }) => (
                  <option key={c.shortName} value={idx}>
                    {c.name} (Rep {c.reputation} • {c.stadium})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Optional Create-a-Club Customization */}
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  Create-a-Club (Customize Starting Club)
                </div>
                <p className="text-[11px] text-slate-400">
                  Replace the selected club&apos;s identity with your own custom name, badge colors, and stadium.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUseCustomClub((v) => !v)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  useCustomClub
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300 border border-slate-700'
                }`}
              >
                {useCustomClub ? 'Enabled' : 'Customize'}
              </button>
            </div>

            {useCustomClub && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-2 border-t border-slate-800">
                <div className="lg:col-span-2">
                  <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Club Name</label>
                  <input
                    type="text"
                    value={customClubName}
                    onChange={(e) => setCustomClubName(e.target.value)}
                    placeholder="e.g. Metro United FC"
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">3-Letter Code</label>
                  <input
                    type="text"
                    maxLength={3}
                    value={customShortName}
                    onChange={(e) => setCustomShortName(e.target.value.toUpperCase())}
                    placeholder="MUN"
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-white uppercase"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Stadium</label>
                  <input
                    type="text"
                    value={customStadium}
                    onChange={(e) => setCustomStadium(e.target.value)}
                    placeholder="Metro Arena"
                    className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-white"
                  />
                </div>
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Primary</label>
                    <input
                      type="color"
                      value={customPrimaryColor}
                      onChange={(e) => setCustomPrimaryColor(e.target.value)}
                      className="w-full h-8 rounded bg-slate-900 border border-slate-700 cursor-pointer"
                    />
                  </div>
                  <div className="flex-1">
                    <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Accent</label>
                    <input
                      type="color"
                      value={customSecondaryColor}
                      onChange={(e) => setCustomSecondaryColor(e.target.value)}
                      className="w-full h-8 rounded bg-slate-900 border border-slate-700 cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-800">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Trophy className="w-4 h-4 text-amber-400" />
              <span>
                Saving to <strong className="text-white">Slot {targetSlot}</strong>
                {saveSlots[targetSlot] && (
                  <span className="text-amber-300"> (will overwrite {saveSlots[targetSlot]!.playerName})</span>
                )}
              </span>
            </div>
            <button
              type="submit"
              disabled={careerMode === 'MANAGER' && tierClubsWithIdx.length === 0}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-black text-sm shadow-lg shadow-emerald-500/20 transition cursor-pointer disabled:cursor-not-allowed"
            >
              <Shield className="w-4 h-4" />{' '}
              {careerMode === 'MANAGER' ? 'Take Charge of Club' : 'Sign Pro Contract'} (Slot {targetSlot})
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
