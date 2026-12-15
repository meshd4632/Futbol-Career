import React from 'react';
import type { Formation, Player, PositionGroup } from '../types/game';
import { getPositionGroup } from '../utils/helpers';

interface PitchFormationViewProps {
  formation: Formation;
  xiPlayers: Player[];
  captainId?: string;
  penaltyTakerId?: string;
  freeKickTakerId?: string;
  cornerTakerId?: string;
  primaryColor?: string;
}

export const PitchFormationView: React.FC<PitchFormationViewProps> = ({
  formation,
  xiPlayers,
  captainId,
  penaltyTakerId,
  freeKickTakerId,
  cornerTakerId,
  primaryColor = '#10b981',
}) => {
  const lineCounts = formation
    .split('-')
    .map((n) => Number(n))
    .filter((n) => Number.isFinite(n) && n > 0);

  // Assign players to rows from GK -> Defense -> Midfield -> Attack
  const remaining = [...xiPlayers];
  const takeBestForGroup = (preferred: PositionGroup[]): { player?: Player; outOfPos: boolean } => {
    for (const grp of preferred) {
      const idx = remaining.findIndex((p) => getPositionGroup(p.position) === grp);
      if (idx !== -1) {
        const [picked] = remaining.splice(idx, 1);
        return { player: picked, outOfPos: grp !== preferred[0] };
      }
    }
    const fallback = remaining.shift();
    return { player: fallback, outOfPos: Boolean(fallback) };
  };

  const gkSlot = takeBestForGroup(['GK', 'DEF', 'MID', 'FWD']);

  // Outfield rows from bottom (defense) to top (attack)
  const outfieldRows = lineCounts.map((count, rowIdx) => {
    const isDef = rowIdx === 0;
    const isAtt = rowIdx === lineCounts.length - 1;
    const pref: PositionGroup[] = isDef
      ? ['DEF', 'MID', 'FWD', 'GK']
      : isAtt
      ? ['FWD', 'MID', 'DEF', 'GK']
      : ['MID', 'FWD', 'DEF', 'GK'];

    const slots: { player?: Player; outOfPos: boolean }[] = [];
    for (let i = 0; i < count; i++) {
      slots.push(takeBestForGroup(pref));
    }
    return slots;
  });

  // Render top-to-bottom: Attack -> Midfield -> Defense -> GK
  const displayRows = [...outfieldRows].reverse();

  const renderNode = (slot: { player?: Player; outOfPos: boolean }, key: string) => {
    const p = slot.player;
    if (!p) {
      return (
        <div
          key={key}
          className="w-16 sm:w-20 py-1.5 px-1 rounded-xl border border-dashed border-slate-600/80 bg-slate-950/50 text-center"
        >
          <div className="text-[10px] font-bold text-slate-500">EMPTY</div>
        </div>
      );
    }

    const tags: string[] = [];
    if (p.id === captainId) tags.push('C');
    if (p.id === penaltyTakerId) tags.push('P');
    if (p.id === freeKickTakerId) tags.push('FK');
    if (p.id === cornerTakerId) tags.push('CK');

    const lastName = p.name.split(' ').slice(-1)[0];
    const stam = Math.round(p.stamina ?? 100);

    return (
      <div
        key={key}
        title={`${p.name} (${p.position}) • OVR ${p.ovr} • Stamina ${stam}%${slot.outOfPos ? ' • Out of Position' : ''}`}
        className={`relative w-16 sm:w-20 rounded-xl border px-1.5 py-1 text-center shadow-md transition ${
          slot.outOfPos
            ? 'border-amber-400/70 bg-slate-950/90'
            : 'border-white/20 bg-slate-950/85'
        }`}
      >
        {tags.length > 0 && (
          <div className="absolute -top-2 right-1 flex gap-0.5">
            {tags.map((t) => (
              <span
                key={t}
                className="px-1 rounded bg-amber-400 text-slate-950 text-[8px] font-black leading-tight"
              >
                {t}
              </span>
            ))}
          </div>
        )}
        <div className="flex items-center justify-center gap-1 text-[9px] font-black">
          <span
            className="px-1 rounded text-slate-950"
            style={{ backgroundColor: slot.outOfPos ? '#fbbf24' : primaryColor }}
          >
            {p.position}
          </span>
          <span className="text-white">{p.ovr}</span>
        </div>
        <div className="text-[10px] font-bold text-slate-100 truncate mt-0.5">{lastName}</div>
        <div className="w-full h-1 rounded-full bg-slate-800 overflow-hidden mt-0.5">
          <div
            className={`h-full ${stam >= 70 ? 'bg-emerald-400' : stam >= 50 ? 'bg-amber-400' : 'bg-rose-500'}`}
            style={{ width: `${Math.max(10, Math.min(100, stam))}%` }}
          />
        </div>
      </div>
    );
  };

  return (
    <div className="relative rounded-2xl border border-emerald-500/30 bg-linear-to-b from-emerald-950/70 via-emerald-900/40 to-emerald-950/70 p-4 overflow-hidden">
      {/* Pitch Markings */}
      <div className="pointer-events-none absolute inset-3 rounded-xl border border-emerald-400/20">
        <div className="absolute left-0 right-0 top-1/2 border-t border-emerald-400/20" />
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-20 h-20 rounded-full border border-emerald-400/20" />
        <div className="absolute left-1/2 -translate-x-1/2 top-0 w-32 h-10 border-b border-x border-emerald-400/20" />
        <div className="absolute left-1/2 -translate-x-1/2 bottom-0 w-32 h-10 border-t border-x border-emerald-400/20" />
      </div>

      <div className="relative z-10 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-emerald-300/80 mb-3">
        <span>2D Tactical Pitch ({formation})</span>
        <span className="text-slate-300 font-normal normal-case">
          <span className="text-amber-300 font-bold">Amber border</span> = Out of Position
        </span>
      </div>

      <div className="relative z-10 space-y-3.5 py-1">
        {displayRows.map((row, rIdx) => (
          <div key={rIdx} className="flex items-center justify-around gap-1.5 flex-wrap">
            {row.map((slot, cIdx) => renderNode(slot, `${rIdx}-${cIdx}`))}
          </div>
        ))}
        <div className="flex items-center justify-center pt-1">
          {renderNode(gkSlot, 'gk')}
        </div>
      </div>
    </div>
  );
};
