import React from 'react';
import type { WorldState } from '../types/game';
import { ArrowDown, ArrowUp, Award, Crown, Play } from 'lucide-react';

interface EndOfSeasonModalProps {
  world: WorldState;
  onStartNextSeason: () => void;
}

export const EndOfSeasonModal: React.FC<EndOfSeasonModalProps> = ({
  world,
  onStartNextSeason,
}) => {
  const summary = world.lastSeasonSummary;
  if (!summary) return null;

  return (
    <div className="max-w-4xl mx-auto rounded-2xl border border-emerald-500/40 bg-slate-900/95 p-6 shadow-2xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-emerald-400">
            End of Season {summary.season}
          </div>
          <h2 className="text-2xl font-black text-white">Season Review & Pyramid Movement</h2>
        </div>
        <button
          onClick={onStartNextSeason}
          className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm cursor-pointer"
        >
          <Play className="w-4 h-4 fill-current" /> Start Season {summary.season + 1}
        </button>
      </div>

      {/* Champions & Cups */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {summary.championsByTier.map((c) => (
          <div key={c.leagueName} className="p-4 rounded-xl bg-slate-950/70 border border-slate-800">
            <div className="text-[11px] text-slate-400 uppercase font-bold">{c.leagueName} Winner</div>
            <div className="text-base font-black text-amber-300 mt-1 flex items-center gap-2">
              <Crown className="w-4 h-4" /> {c.clubName}
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800">
          <div className="text-xs text-slate-400 font-bold uppercase">Cup Winners</div>
          <div className="text-sm text-white mt-2">
            National Cup: <strong className="text-amber-300">{summary.domesticCupWinner}</strong>
          </div>
          <div className="text-sm text-white mt-1">
            Champions Shield: <strong className="text-sky-300">{summary.continentalCupWinner}</strong>
          </div>
          {summary.worldCupWinner && (
            <div className="text-sm text-white mt-1">
              FIFA World Cup: <strong className="text-emerald-400">{summary.worldCupWinner}</strong>
            </div>
          )}
          {summary.clubWorldCupWinner && (
            <div className="text-sm text-white mt-1">
              FIFA Club World Cup: <strong className="text-purple-300">{summary.clubWorldCupWinner}</strong>
            </div>
          )}
        </div>

        <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800">
          <div className="text-xs text-slate-400 font-bold uppercase flex items-center gap-1.5">
            <Award className="w-3.5 h-3.5 text-amber-400" /> Individual Awards
          </div>
          <div className="text-sm text-white mt-2">
            Golden Boot: <strong className="text-emerald-400">{summary.goldenBoot.playerName}</strong> ({summary.goldenBoot.goals} goals • {summary.goldenBoot.clubName})
          </div>
          {summary.playmakerAward && (
            <div className="text-sm text-white mt-1">
              Playmaker: <strong className="text-purple-300">{summary.playmakerAward.playerName}</strong> ({summary.playmakerAward.assists} assists • {summary.playmakerAward.clubName})
            </div>
          )}
          {summary.youngPlayerAward && (
            <div className="text-sm text-white mt-1">
              Young Player: <strong className="text-amber-300">{summary.youngPlayerAward.playerName}</strong> ({summary.youngPlayerAward.ovr} OVR • {summary.youngPlayerAward.clubName})
            </div>
          )}
          {summary.goldenGlove && (
            <div className="text-sm text-white mt-1">
              Golden Glove: <strong className="text-cyan-300">{summary.goldenGlove.playerName}</strong> ({summary.goldenGlove.cleanSheets} CS • {summary.goldenGlove.clubName})
            </div>
          )}
          <div className="text-sm text-white mt-1">
            Ballon d&apos;Or: <strong className="text-sky-400">{summary.playerOfTheYear.playerName}</strong> ({summary.playerOfTheYear.ovr} OVR • {summary.playerOfTheYear.clubName})
          </div>
          {summary.userAwardsWon && summary.userAwardsWon.length > 0 && (
            <div className="mt-2.5 px-2.5 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/40 text-xs font-extrabold text-amber-300">
              You won: {summary.userAwardsWon.join(' • ')}!
            </div>
          )}
        </div>
      </div>

      {/* League Team of the Season */}
      {summary.leagueBestXi && summary.leagueBestXi.players.length > 0 && (
        <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800">
          <div className="text-xs text-slate-400 font-bold uppercase mb-3">
            {summary.leagueBestXi.leagueName} — Team of the Season
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {summary.leagueBestXi.players.map((p, idx) => (
              <div
                key={`${p.playerName}-${idx}`}
                className="px-3 py-2 rounded-lg bg-slate-900/90 border border-slate-800 flex items-center justify-between text-xs"
              >
                <div>
                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-black mr-2">
                    {p.position}
                  </span>
                  <span className="font-bold text-white">{p.playerName}</span>
                  <div className="text-[10px] text-slate-400 mt-0.5">{p.clubName}</div>
                </div>
                <div className="text-right">
                  <div className="font-black text-amber-300">{p.ovr} OVR</div>
                  <div className="text-[10px] text-slate-400">{p.avgRating.toFixed(1)} avg</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Promotion & Relegation */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
          <div className="text-xs font-black uppercase text-emerald-300 flex items-center gap-1.5 mb-2">
            <ArrowUp className="w-4 h-4" /> Promoted Clubs
          </div>
          <ul className="space-y-1 text-xs text-slate-200">
            {summary.promoted.map((p, i) => (
              <li key={i}>
                <strong>{p.clubName}</strong> → {p.toLeague}
              </li>
            ))}
          </ul>
        </div>

        <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30">
          <div className="text-xs font-black uppercase text-rose-300 flex items-center gap-1.5 mb-2">
            <ArrowDown className="w-4 h-4" /> Relegated Clubs
          </div>
          <ul className="space-y-1 text-xs text-slate-200">
            {summary.relegated.map((r, i) => (
              <li key={i}>
                <strong>{r.clubName}</strong> → {r.toLeague}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};
