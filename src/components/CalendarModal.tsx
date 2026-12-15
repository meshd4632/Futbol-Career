import React, { useMemo, useState } from 'react';
import type { Fixture, WorldState } from '../types/game';
import {
  formatSeasonDate,
  formatShortSeasonDate,
  getDayFromWeek,
  getSeasonDayFromDate,
  getSeasonMonthOptions,
  isDeadlineDay,
  isTransferWindowOpenOnDay,
} from '../utils/helpers';
import { Calendar, ChevronLeft, ChevronRight, FastForward, X } from 'lucide-react';

interface CalendarModalProps {
  world: WorldState;
  userClubId: string;
  onSimToDate: (targetDay: number) => void;
  onClose: () => void;
}

export const CalendarModal: React.FC<CalendarModalProps> = ({
  world,
  userClubId,
  onSimToDate,
  onClose,
}) => {
  const currentDay = world.currentDay ?? getDayFromWeek(world.currentWeek);
  const months = useMemo(() => getSeasonMonthOptions(world.season), [world.season]);

  // Default to the month containing currentDay
  const initialMonthIdx = useMemo(() => {
    const found = months.findIndex((m) => {
      const firstDay = getSeasonDayFromDate(world.season, m.year, m.monthIndex, 1);
      const lastDay = firstDay + m.daysInMonth - 1;
      return currentDay >= firstDay && currentDay <= lastDay;
    });
    return found >= 0 ? found : 0;
  }, [months, world.season, currentDay]);

  const [monthIdx, setMonthIdx] = useState(initialMonthIdx);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);

  const fixtureByDay = useMemo(() => {
    const map = new Map<number, Fixture>();
    const collect = (list?: Fixture[]) => {
      if (!list) return;
      for (const f of list) {
        if (f.homeClubId !== userClubId && f.awayClubId !== userClubId) continue;
        const d = f.day ?? getDayFromWeek(f.week);
        if (!map.has(d)) map.set(d, f);
      }
    };
    collect(world.preseasonFixtures);
    world.leagues.forEach((l) => collect(l.fixtures));
    (world.domesticCups ?? [world.domesticCup]).forEach((c) => c.rounds.forEach((r) => collect(r.fixtures)));
    (world.continentalCups ?? [world.continentalCup]).forEach((c) => {
      collect(c.leaguePhase?.fixtures);
      c.groups?.forEach((g) => collect(g.fixtures));
      c.rounds.forEach((r) => collect(r.fixtures));
    });
    if (world.clubWorldCup) {
      world.clubWorldCup.groups?.forEach((g) => collect(g.fixtures));
      world.clubWorldCup.rounds.forEach((r) => collect(r.fixtures));
    }
    return map;
  }, [world, userClubId]);

  const activeMonth = months[monthIdx] ?? months[0];
  const leadingBlanks = Array.from({ length: activeMonth.firstWeekday });
  const days = Array.from({ length: activeMonth.daysInMonth }, (_, i) => i + 1);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-4xl rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" /> Season {world.season}/{world.season + 1} Calendar
            </div>
            <h2 className="text-lg font-black text-white">
              Today: {formatSeasonDate(world.season, currentDay)}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setMonthIdx((m) => Math.max(0, m - 1))}
              disabled={monthIdx === 0}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 cursor-pointer"
              title="Previous Month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="min-w-36 text-center text-sm font-black text-white">
              {activeMonth.label}
            </div>
            <button
              onClick={() => setMonthIdx((m) => Math.min(months.length - 1, m + 1))}
              disabled={monthIdx === months.length - 1}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 cursor-pointer"
              title="Next Month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="ml-2 p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
              title="Close Calendar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 overflow-y-auto flex-1">
          <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-bold uppercase text-slate-400 mb-2">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {leadingBlanks.map((_, idx) => (
              <div key={`blank-${idx}`} className="h-20 rounded-xl bg-slate-950/30 border border-slate-800/40" />
            ))}
            {days.map((dateNum) => {
              const seasonDay = getSeasonDayFromDate(
                world.season,
                activeMonth.year,
                activeMonth.monthIndex,
                dateNum
              );
              const isToday = seasonDay === currentDay;
              const isPast = seasonDay < currentDay;
              const isFuture = seasonDay > currentDay && seasonDay <= (world.totalDays ?? 365);
              const isSelected = selectedDay === seasonDay;
              const fix = fixtureByDay.get(seasonDay);
              const deadline = isDeadlineDay(seasonDay, world.phase);
              const windowOpen = isTransferWindowOpenOnDay(seasonDay, world.phase);

              const oppId = fix
                ? fix.homeClubId === userClubId
                  ? fix.awayClubId
                  : fix.homeClubId
                : undefined;
              const oppName = oppId ? world.clubs[oppId]?.shortName ?? world.clubs[oppId]?.name ?? 'OPP' : '';
              const isHome = fix ? fix.homeClubId === userClubId : false;

              return (
                <button
                  key={dateNum}
                  type="button"
                  disabled={!isFuture}
                  onClick={() => isFuture && setSelectedDay(seasonDay)}
                  className={`h-20 p-1.5 rounded-xl border text-left flex flex-col justify-between transition ${
                    isSelected
                      ? 'border-sky-400 bg-sky-500/15 ring-1 ring-sky-400 cursor-pointer'
                      : isToday
                      ? 'border-emerald-400 bg-emerald-500/15'
                      : isPast
                      ? 'border-slate-800/50 bg-slate-950/40 opacity-60'
                      : 'border-slate-800 bg-slate-950/80 hover:border-slate-600 cursor-pointer'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`text-xs font-black ${
                        isToday ? 'text-emerald-300' : isSelected ? 'text-sky-300' : 'text-slate-200'
                      }`}
                    >
                      {dateNum}
                    </span>
                    {deadline ? (
                      <span className="px-1 py-0.5 rounded bg-rose-500/25 text-rose-300 text-[9px] font-black uppercase">
                        Deadline
                      </span>
                    ) : windowOpen ? (
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" title="Transfer Window Open" />
                    ) : null}
                  </div>

                  {fix ? (
                    <div
                      className={`px-1.5 py-1 rounded-lg text-[10px] font-bold leading-tight truncate ${
                        fix.played
                          ? 'bg-slate-800/90 text-slate-300'
                          : fix.competitionType === 'PRESEASON'
                          ? 'bg-sky-500/15 border border-sky-500/30 text-sky-200'
                          : 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-200'
                      }`}
                      title={`${fix.competitionName}: ${isHome ? 'vs' : '@'} ${oppName}`}
                    >
                      <div>
                        {isHome ? 'vs' : '@'} {oppName}
                      </div>
                      <div className="text-[9px] opacity-80">
                        {fix.played
                          ? `${fix.homeGoals ?? 0}-${fix.awayGoals ?? 0}`
                          : fix.competitionType === 'LEAGUE'
                          ? 'League'
                          : fix.competitionType === 'PRESEASON'
                          ? 'Preseason'
                          : 'Cup'}
                      </div>
                    </div>
                  ) : (
                    <div className="text-[9px] text-slate-500">
                      {isToday ? 'Today' : ''}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="px-5 py-3 border-t border-slate-800 bg-slate-950/60 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4 text-[11px] text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400" /> Transfer Window Open
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="px-1 py-0.5 rounded bg-rose-500/25 text-rose-300 text-[9px] font-black">
                Deadline
              </span>{' '}
              Deadline Day
            </span>
          </div>

          {selectedDay && selectedDay > currentDay ? (
            <button
              onClick={() => {
                onSimToDate(selectedDay);
                onClose();
              }}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs inline-flex items-center gap-2 cursor-pointer"
            >
              <FastForward className="w-3.5 h-3.5" />
              Sim to {formatShortSeasonDate(world.season, selectedDay)}
            </button>
          ) : (
            <span className="text-xs text-slate-400">
              Select any future date to simulate up to that day.
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
