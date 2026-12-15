import React, { useState } from 'react';
import type { DetailedAttributes, PlayerAttributes, UnitSystem, WorldState } from '../types/game';
import { formatHeight, formatWeight } from '../utils/helpers';
import {
  getPlayerOvrCeiling,
  runTrainingDrill,
  spendSkillPoint,
  TRAINING_DRILLS,
  type TrainingDrill,
  type TrainingGrade,
} from '../engine/playerProgression';
import { Dumbbell, Plus, Sparkles } from 'lucide-react';

interface TrainingAndAttributesViewProps {
  world: WorldState;
  unitSystem?: UnitSystem;
  onUpdateWorld: (next: WorldState) => void;
}

export const TrainingAndAttributesView: React.FC<TrainingAndAttributesViewProps> = ({
  world,
  unitSystem = 'CUSTOMARY',
  onUpdateWorld,
}) => {
  const [lastResult, setLastResult] = useState<{
    name: string;
    grade: TrainingGrade;
    trustDelta: number;
    xp: number;
    leveledUp: boolean;
  } | null>(null);
  const user = world.players[world.career.playerId];
  const career = world.career;
  const { leagueName, leagueCap, seasonCap, effectiveCap } = getPlayerOvrCeiling(world, user);
  const hitLeagueCap = user.ovr >= leagueCap && leagueCap < user.pot;
  const hitSeasonCap = user.ovr >= seasonCap && seasonCap < user.pot;

  const statList: { key: keyof PlayerAttributes; label: string; desc: string }[] =
    user.position === 'GK'
      ? [
          { key: 'pac', label: 'Speed', desc: 'Rushing out & sweep coverage' },
          { key: 'sho', label: 'Reflexes', desc: 'Shot-stopping & reaction saves' },
          { key: 'pas', label: 'Kicking', desc: 'Distribution & long passes' },
          { key: 'dri', label: 'Handling', desc: 'Clean catches & parries' },
          { key: 'def', label: 'Positioning', desc: 'Angles & cross claiming' },
          { key: 'phy', label: 'Physical', desc: 'Strength in aerial duels' },
        ]
      : [
          { key: 'pac', label: 'Pace', desc: 'Sprint speed & acceleration' },
          { key: 'sho', label: 'Shooting', desc: 'Finishing, power & volleys' },
          { key: 'pas', label: 'Passing', desc: 'Vision, through-balls & crosses' },
          { key: 'dri', label: 'Dribbling', desc: 'Ball control & 1v1 take-ons' },
          { key: 'def', label: 'Defending', desc: 'Tackles, interceptions & marking' },
          { key: 'phy', label: 'Physical', desc: 'Stamina & shoulder strength' },
        ];

  const handleTrain = (drill: TrainingDrill) => {
    const res = runTrainingDrill(world, drill);
    setLastResult({
      name: drill.name,
      grade: res.grade,
      trustDelta: res.trustDelta,
      xp: res.xpGained,
      leveledUp: res.leveledUp,
    });
    onUpdateWorld(res.world);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Attribute Upgrades */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-black text-white text-base">Player Attributes</h2>
            <p className="text-xs text-slate-400">
              Current OVR: <span className="text-emerald-400 font-bold">{user.ovr}</span> • Potential: {user.pot} • Dev Rate: {(user.developmentRate ?? 1).toFixed(2)}x
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {leagueName} Cap: <strong className="text-slate-300">{leagueCap}</strong> • Season Cap: <strong className="text-slate-300">{seasonCap}</strong> (Max +10/season)
            </p>
          </div>
          <div className="px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-black">
            {career.skillPoints} Skill Points
          </div>
        </div>

        {(hitLeagueCap || hitSeasonCap) && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
            {hitLeagueCap
              ? `League OVR ceiling reached (${leagueCap} in ${leagueName}). Earn promotion or transfer to a stronger division to unlock higher growth!`
              : `Season OVR growth cap reached (${effectiveCap} max this season, +10 OVR limit). Advance to next season to continue growing!`}
          </div>
        )}

        {/* XP Progress */}
        <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
          <div className="flex justify-between text-xs mb-1.5">
            <span className="text-slate-400 font-semibold">Next Skill Point Progress</span>
            <span className="text-emerald-400 font-bold">
              {career.xp} / {career.xpToNext} XP
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-emerald-500 transition-all"
              style={{ width: `${Math.min(100, (career.xp / career.xpToNext) * 100)}%` }}
            />
          </div>
        </div>

        <div className="space-y-2.5">
          {statList.map(({ key, label, desc }) => {
            const val = user.attributes[key];
            return (
              <div
                key={key}
                className="flex items-center justify-between p-3 rounded-xl bg-slate-950/60 border border-slate-800/80"
              >
                <div className="flex-1 pr-4">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-white">{label}</span>
                    <span className="text-sm font-black text-emerald-400">{val}</span>
                  </div>
                  <div className="text-[11px] text-slate-400">{desc}</div>
                  <div className="w-full h-1.5 bg-slate-800 rounded-full mt-1.5 overflow-hidden">
                    <div
                      className="h-full bg-linear-to-r from-emerald-500 to-sky-400"
                      style={{ width: `${val}%` }}
                    />
                  </div>
                </div>
                <button
                  disabled={career.skillPoints <= 0 || val >= 100}
                  onClick={() => onUpdateWorld(spendSkillPoint(world, key))}
                  className="p-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-600 text-slate-950 font-black transition cursor-pointer disabled:cursor-not-allowed"
                  title="Upgrade +1"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>

        {user.detailed && (
          <div className="pt-3 border-t border-slate-800">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2.5">
              Detailed Sub-Attributes ({formatHeight(user.heightCm, unitSystem)} • {formatWeight(user.weightKg, unitSystem)})
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
              {(
                [
                  ['Acceleration', 'acceleration'],
                  ['Sprint Speed', 'sprintSpeed'],
                  ['Finishing', 'finishing'],
                  ['Shot Power', 'shotPower'],
                  ['Long Shots', 'longShots'],
                  ['Volleys', 'volleys'],
                  ['Penalties', 'penalties'],
                  ['Vision', 'vision'],
                  ['Crossing', 'crossing'],
                  ['Short Pass', 'shortPassing'],
                  ['Long Pass', 'longPassing'],
                  ['Curve', 'curve'],
                  ['Agility', 'agility'],
                  ['Balance', 'balance'],
                  ['Reactions', 'reactions'],
                  ['Ball Control', 'ballControl'],
                  ['Dribbling', 'dribbling'],
                  ['Interceptions', 'interceptions'],
                  ['Heading', 'headingAccuracy'],
                  ['Def. Aware', 'defensiveAwareness'],
                  ['Stand Tackle', 'standingTackle'],
                  ['Slide Tackle', 'slidingTackle'],
                  ['Jumping', 'jumping'],
                  ['Stamina', 'stamina'],
                  ['Strength', 'strength'],
                  ['Aggression', 'aggression'],
                ] as [string, keyof DetailedAttributes][]
              ).map(([subLabel, subKey]) => {
                const subVal = user.detailed![subKey];
                return (
                  <div
                    key={subKey}
                    className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-950/60 border border-slate-800/70"
                  >
                    <span className="text-slate-400 truncate pr-1">{subLabel}</span>
                    <span className={`font-black ${subVal >= 80 ? 'text-emerald-400' : 'text-slate-200'}`}>
                      {subVal}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Weekly Training Drills */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-black text-white text-base flex items-center gap-2">
              <Dumbbell className="w-4 h-4 text-emerald-400" /> Weekly Training
            </h2>
            <p className="text-xs text-slate-400">
              Complete 1 session per week to earn XP and impress the manager.
            </p>
          </div>
          <span
            className={`text-xs font-bold px-2.5 py-1 rounded-full ${
              career.trainedThisWeek
                ? 'bg-slate-800 text-slate-400'
                : 'bg-emerald-500/15 text-emerald-400'
            }`}
          >
            {career.trainedThisWeek ? 'Completed' : 'Available'}
          </span>
        </div>

        {lastResult && (() => {
          const isBad = lastResult.grade === 'D' || lastResult.grade === 'F';
          const isMid = lastResult.grade === 'C';
          const boxStyle = isBad
            ? 'bg-rose-500/15 border-rose-500/40'
            : isMid
            ? 'bg-amber-500/15 border-amber-500/40'
            : 'bg-emerald-500/15 border-emerald-500/40';
          const badgeStyle = isBad
            ? 'bg-rose-500 text-white'
            : isMid
            ? 'bg-amber-400 text-slate-950'
            : 'bg-emerald-500 text-slate-950';
          const trustLabel =
            lastResult.trustDelta > 0
              ? `+${lastResult.trustDelta}% Trust`
              : lastResult.trustDelta < 0
              ? `${lastResult.trustDelta}% Trust`
              : '0% Trust';
          return (
            <div className={`p-3.5 rounded-xl border flex items-center justify-between ${boxStyle}`}>
              <div>
                <div className="text-xs font-bold text-white">{lastResult.name}</div>
                <div className="text-xs text-slate-200">
                  Earned <span className="font-black">+{lastResult.xp} XP</span> •{' '}
                  <span className={lastResult.trustDelta < 0 ? 'text-rose-300 font-bold' : 'text-emerald-300 font-bold'}>
                    {trustLabel}
                  </span>
                  {lastResult.leveledUp && ' • +1 Skill Point Unlocked!'}
                </div>
              </div>
              <div className={`w-9 h-9 rounded-lg font-black text-lg flex items-center justify-center ${badgeStyle}`}>
                {lastResult.grade}
              </div>
            </div>
          );
        })()}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {TRAINING_DRILLS.map((drill) => (
            <button
              key={drill.id}
              disabled={career.trainedThisWeek}
              onClick={() => handleTrain(drill)}
              className="p-3.5 rounded-xl border border-slate-800 bg-slate-950/70 hover:border-emerald-500/60 disabled:opacity-50 text-left transition cursor-pointer disabled:cursor-not-allowed"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-white">{drill.name}</span>
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              </div>
              <p className="text-xs text-slate-400 mt-1">{drill.description}</p>
              <div className="text-[11px] font-bold text-emerald-400 mt-2">{drill.gradeBonus}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
