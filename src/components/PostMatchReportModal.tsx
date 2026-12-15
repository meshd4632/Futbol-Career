import React from 'react';
import type { Fixture, WorldState } from '../types/game';
import { ClubBadge } from './ClubBadge';
import { Award, BarChart3, X } from 'lucide-react';

interface PostMatchReportModalProps {
  world: WorldState;
  fixture: Fixture;
  onClose: () => void;
}

export const PostMatchReportModal: React.FC<PostMatchReportModalProps> = ({
  world,
  fixture,
  onClose,
}) => {
  const home = world.clubs[fixture.homeClubId];
  const away = world.clubs[fixture.awayClubId];
  const stats = fixture.matchStats;
  if (!home || !away || !stats) return null;

  const statRows: { label: string; homeVal: string | number; awayVal: string | number; pctHome: number }[] = [
    {
      label: 'Possession',
      homeVal: `${stats.homePossession}%`,
      awayVal: `${stats.awayPossession}%`,
      pctHome: stats.homePossession,
    },
    {
      label: 'Expected Goals (xG)',
      homeVal: stats.homeXg.toFixed(2),
      awayVal: stats.awayXg.toFixed(2),
      pctHome:
        stats.homeXg + stats.awayXg > 0
          ? Math.round((stats.homeXg / (stats.homeXg + stats.awayXg)) * 100)
          : 50,
    },
    {
      label: 'Total Shots',
      homeVal: stats.homeShots,
      awayVal: stats.awayShots,
      pctHome:
        stats.homeShots + stats.awayShots > 0
          ? Math.round((stats.homeShots / (stats.homeShots + stats.awayShots)) * 100)
          : 50,
    },
    {
      label: 'Shots on Target',
      homeVal: stats.homeShotsOnTarget,
      awayVal: stats.awayShotsOnTarget,
      pctHome:
        stats.homeShotsOnTarget + stats.awayShotsOnTarget > 0
          ? Math.round((stats.homeShotsOnTarget / (stats.homeShotsOnTarget + stats.awayShotsOnTarget)) * 100)
          : 50,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <div className="text-xs font-black uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
            <BarChart3 className="w-4 h-4" /> Full-Time Match Report • {fixture.competitionName}
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div className="flex items-center justify-between gap-4 bg-slate-950/70 border border-slate-800 rounded-xl p-4">
            <div className="flex items-center gap-2.5 flex-1">
              <ClubBadge club={home} size="md" />
              <div className="font-black text-sm text-white truncate">{home.name}</div>
            </div>
            <div className="text-2xl font-black text-white px-3">
              {fixture.homeGoals ?? 0} - {fixture.awayGoals ?? 0}
            </div>
            <div className="flex items-center gap-2.5 flex-1 justify-end text-right">
              <div className="font-black text-sm text-white truncate">{away.name}</div>
              <ClubBadge club={away} size="md" />
            </div>
          </div>

          {fixture.goalScorers && fixture.goalScorers.length > 0 && (
            <div className="text-[11px] text-slate-300 flex flex-wrap gap-x-3 gap-y-1 justify-center">
              {fixture.goalScorers.map((g, i) => (
                <span key={i}>
                  ⚽ {g.playerName} ({g.minute}&apos;)
                </span>
              ))}
            </div>
          )}

          <div className="space-y-3">
            {statRows.map((row) => (
              <div key={row.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-emerald-300">{row.homeVal}</span>
                  <span className="text-slate-400 text-[11px] uppercase">{row.label}</span>
                  <span className="text-sky-300">{row.awayVal}</span>
                </div>
                <div className="h-2 rounded-full bg-slate-800 overflow-hidden flex">
                  <div
                    className="bg-emerald-500 h-full"
                    style={{ width: `${row.pctHome}%` }}
                  />
                  <div
                    className="bg-sky-500 h-full flex-1"
                  />
                </div>
              </div>
            ))}
          </div>

          {stats.motmPlayerName && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-amber-300">
                <Award className="w-4 h-4" /> Man of the Match
              </span>
              <span className="font-black text-white">
                {stats.motmPlayerName}{' '}
                {stats.motmRating ? (
                  <span className="text-amber-300 ml-1">({stats.motmRating.toFixed(1)})</span>
                ) : null}
              </span>
            </div>
          )}

          <button
            onClick={onClose}
            className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm cursor-pointer"
          >
            Continue
          </button>
        </div>
      </div>
    </div>
  );
};
