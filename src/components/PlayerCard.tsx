import React from 'react';
import type { Club, Player, UnitSystem } from '../types/game';
import { formatHeight, formatWeight } from '../utils/helpers';
import { ClubBadge } from './ClubBadge';

interface PlayerCardProps {
  player: Player;
  club?: Club;
  unitSystem?: UnitSystem;
}

export const PlayerCard: React.FC<PlayerCardProps> = ({ player, club, unitSystem = 'CUSTOMARY' }) => {
  const isGold = player.ovr >= 75;
  const isElite = player.ovr >= 85;

  const cardGradient = isElite
    ? 'from-amber-400/25 via-slate-900 to-emerald-500/20 border-amber-400/50'
    : isGold
    ? 'from-amber-500/20 via-slate-900 to-slate-900 border-amber-500/40'
    : 'from-slate-400/15 via-slate-900 to-slate-900 border-slate-500/40';

  const statItems: [string, number][] =
    player.position === 'GK'
      ? [
          ['SPD', player.attributes.pac],
          ['REF', player.attributes.sho],
          ['KIC', player.attributes.pas],
          ['HAN', player.attributes.dri],
          ['POS', player.attributes.def],
          ['PHY', player.attributes.phy],
        ]
      : [
          ['PAC', player.attributes.pac],
          ['SHO', player.attributes.sho],
          ['PAS', player.attributes.pas],
          ['DRI', player.attributes.dri],
          ['DEF', player.attributes.def],
          ['PHY', player.attributes.phy],
        ];

  return (
    <div className={`relative rounded-2xl border bg-linear-to-br ${cardGradient} p-4 shadow-xl overflow-hidden`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-4xl font-black tracking-tight text-white leading-none">{player.ovr}</div>
          <div className="text-xs font-bold uppercase tracking-widest text-emerald-400 mt-1">
            {player.position}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">{player.nationality} • {player.age} yrs</div>
          <div className="text-[10px] text-slate-500 mt-0.5">
            {formatHeight(player.heightCm, unitSystem)} • {formatWeight(player.weightKg, unitSystem)}
          </div>
        </div>
        <ClubBadge club={club} size="md" />
      </div>

      <div className="mt-3 pt-2 border-t border-white/10">
        <div className="text-base font-extrabold text-white truncate">{player.name}</div>
        <div className="text-[11px] font-medium text-amber-300/90">
          {player.archetype} • {player.playstyle ?? 'Balanced'}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-x-3 gap-y-1.5 mt-3 pt-2 border-t border-white/10 text-xs">
        {statItems.map(([label, val]) => (
          <div key={label} className="flex items-center justify-between">
            <span className="text-slate-400 font-semibold">{label}</span>
            <span className={`font-bold ${val >= 80 ? 'text-emerald-400' : val >= 68 ? 'text-slate-100' : 'text-slate-400'}`}>
              {val}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};
