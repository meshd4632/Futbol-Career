import React, { useState } from 'react';
import type { Fixture, WorldState } from '../types/game';
import { ClubBadge } from './ClubBadge';
import { formatShortSeasonDate, getDayFromWeek, sortStandings } from '../utils/helpers';
import { Award, Calendar, Globe, Shield, Trophy } from 'lucide-react';

interface CompetitionsViewProps {
  world: WorldState;
}

export const CompetitionsView: React.FC<CompetitionsViewProps> = ({ world }) => {
  const userClubId =
    world.mode === 'MANAGER' && world.managerCareer
      ? world.managerCareer.clubId
      : world.players[world.career.playerId]?.clubId ?? '';
  const userLeague = world.leagues.find((l) => l.clubIds.includes(userClubId)) ?? world.leagues[0];
  const [selectedTab, setSelectedTab] = useState<string>(userLeague.id);

  const majorCountries = ['England', 'Spain', 'France', 'Italy', 'Germany'];
  const getRegion = (country: string) => (majorCountries.includes(country) ? country : 'USA & World');
  const [regionFilter, setRegionFilter] = useState<string>(getRegion(userLeague.country));

  const allDomCups = world.domesticCups ?? [world.domesticCup];
  const allContCups = world.continentalCups ?? [world.continentalCup];
  const [selectedDomCupId, setSelectedDomCupId] = useState<string>(world.domesticCup.id);
  const [selectedContCupId, setSelectedContCupId] = useState<string>(world.continentalCup.id);
  const [leaderTab, setLeaderTab] = useState<'GOALS' | 'ASSISTS' | 'RATING'>('GOALS');
  const [scheduleFilter, setScheduleFilter] = useState<'ALL' | 'LEAGUE' | 'DOMESTIC_CUP' | 'CONTINENTAL_CUP'>('ALL');

  const activeDomCup = allDomCups.find((c) => c.id === selectedDomCupId) ?? allDomCups[0];
  const activeContCup = allContCups.find((c) => c.id === selectedContCupId) ?? allContCups[0];

  const activeLeague = world.leagues.find((l) => l.id === selectedTab);
  const filteredLeagues = world.leagues.filter((l) => getRegion(l.country) === regionFilter);

  const leaguePlayers = activeLeague
    ? Object.values(world.players).filter((p) => activeLeague.clubIds.includes(p.clubId))
    : [];
  const leagueLeaders =
    leaderTab === 'GOALS'
      ? [...leaguePlayers]
          .filter((p) => p.seasonGoals > 0)
          .sort((a, b) => b.seasonGoals - a.seasonGoals || b.ovr - a.ovr)
          .slice(0, 8)
      : leaderTab === 'ASSISTS'
      ? [...leaguePlayers]
          .filter((p) => p.seasonAssists > 0)
          .sort((a, b) => b.seasonAssists - a.seasonAssists || b.ovr - a.ovr)
          .slice(0, 8)
      : [...leaguePlayers]
          .filter((p) => p.seasonApps > 0)
          .sort(
            (a, b) =>
              b.seasonRatingSum / b.seasonApps - a.seasonRatingSum / a.seasonApps ||
              b.ovr - a.ovr
          )
          .slice(0, 8);

  return (
    <div className="space-y-5">
      {/* Region Filter + Cups */}
      <div className="flex flex-wrap items-center gap-2 pb-2 border-b border-slate-800">
        {['England', 'Spain', 'France', 'Italy', 'Germany', 'USA & World'].map((reg) => (
          <button
            key={reg}
            onClick={() => {
              setRegionFilter(reg);
              const first = world.leagues.find((l) => getRegion(l.country) === reg);
              if (first) setSelectedTab(first.id);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              regionFilter === reg && selectedTab !== 'national-cup' && selectedTab !== 'champions-shield'
                ? 'bg-slate-100 text-slate-950'
                : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
            }`}
          >
            {reg}
          </button>
        ))}

        <button
          onClick={() => setSelectedTab('national-cup')}
          className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer flex items-center gap-1.5 ${
            selectedTab === 'national-cup'
              ? 'bg-amber-400 text-slate-950 shadow'
              : 'bg-slate-900 border border-slate-800 text-amber-300 hover:border-amber-500/50'
          }`}
        >
          <Shield className="w-3.5 h-3.5" /> Domestic Cups
        </button>

        <button
          onClick={() => setSelectedTab('my-schedule')}
          className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer flex items-center gap-1.5 ${
            selectedTab === 'my-schedule'
              ? 'bg-emerald-400 text-slate-950 shadow'
              : 'bg-slate-900 border border-slate-800 text-emerald-300 hover:border-emerald-500/50'
          }`}
        >
          <Calendar className="w-3.5 h-3.5" /> My Schedule
        </button>

        <button
          onClick={() => setSelectedTab('champions-shield')}
          className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer flex items-center gap-1.5 ${
            selectedTab === 'champions-shield'
              ? 'bg-sky-400 text-slate-950 shadow'
              : 'bg-slate-900 border border-slate-800 text-sky-300 hover:border-sky-500/50'
          }`}
        >
          <Globe className="w-3.5 h-3.5" /> UEFA Cups
        </button>

        <button
          onClick={() => setSelectedTab('world-cup')}
          className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer flex items-center gap-1.5 ${
            selectedTab === 'world-cup'
              ? 'bg-emerald-400 text-slate-950 shadow'
              : 'bg-slate-900 border border-slate-800 text-emerald-300 hover:border-emerald-500/50'
          }`}
        >
          <Trophy className="w-3.5 h-3.5" /> {world.worldCup ? `${world.season} World Cup` : 'International'}
        </button>

        <button
          onClick={() => setSelectedTab('club-world-cup')}
          className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer flex items-center gap-1.5 ${
            selectedTab === 'club-world-cup'
              ? 'bg-purple-400 text-slate-950 shadow'
              : 'bg-slate-900 border border-slate-800 text-purple-300 hover:border-purple-500/50'
          }`}
        >
          <Globe className="w-3.5 h-3.5" /> {world.clubWorldCup ? `${world.season} Club WC` : 'Club World Cup'}
        </button>
      </div>

      {/* League Tabs for Selected Region */}
      {selectedTab !== 'national-cup' && selectedTab !== 'champions-shield' && selectedTab !== 'world-cup' && selectedTab !== 'club-world-cup' && (
        <div className="flex flex-wrap gap-2">
          {filteredLeagues.map((l) => (
            <button
              key={l.id}
              onClick={() => setSelectedTab(l.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer flex items-center gap-2 ${
                selectedTab === l.id
                  ? 'bg-emerald-500 text-slate-950 shadow'
                  : 'bg-slate-900 border border-slate-800 text-slate-300 hover:border-slate-600'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" />
              {l.name} ({regionFilter === 'USA & World' ? l.country : `Tier ${l.tier}`})
            </button>
          ))}
        </div>
      )}

      {/* League Table + Scorers */}
      {activeLeague && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 rounded-2xl border border-slate-800 bg-slate-900/70 overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="font-black text-white text-base">{activeLeague.name}</h2>
                <p className="text-xs text-slate-400">
                  {activeLeague.country} • Tier {activeLeague.tier}
                  {activeLeague.promotionSpots > 0 ? ` • Top ${activeLeague.promotionSpots}: Promoted` : ''}
                  {activeLeague.relegationSpots > 0 ? ` • Bottom ${activeLeague.relegationSpots}: Relegated` : ''}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-950/60 text-slate-400 uppercase text-[10px]">
                  <tr>
                    <th className="py-2.5 px-3">#</th>
                    <th className="py-2.5 px-3">Club</th>
                    <th className="py-2.5 px-2 text-center">P</th>
                    <th className="py-2.5 px-2 text-center">W</th>
                    <th className="py-2.5 px-2 text-center">D</th>
                    <th className="py-2.5 px-2 text-center">L</th>
                    <th className="py-2.5 px-2 text-center">GD</th>
                    <th className="py-2.5 px-3 text-center font-bold">PTS</th>
                    <th className="py-2.5 px-3 hidden sm:table-cell">Form</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {sortStandings(activeLeague.standings).map((row, idx) => {
                    const club = world.clubs[row.clubId];
                    const pos = idx + 1;
                    const isUserClub = row.clubId === userClubId;
                    const isEuro = activeLeague.tier === 1 && ['England', 'Spain', 'Germany', 'Italy', 'France'].includes(activeLeague.country) && pos <= 2;
                    const isPromo = activeLeague.promotionSpots > 0 && pos <= activeLeague.promotionSpots;
                    const isRel =
                      activeLeague.relegationSpots > 0 &&
                      pos > activeLeague.standings.length - activeLeague.relegationSpots;

                    const zoneBar = isEuro
                      ? 'border-l-4 border-l-sky-400'
                      : isPromo
                      ? 'border-l-4 border-l-emerald-400'
                      : isRel
                      ? 'border-l-4 border-l-rose-500'
                      : 'border-l-4 border-l-transparent';

                    return (
                      <tr
                        key={row.clubId}
                        className={`${zoneBar} ${
                          isUserClub ? 'bg-emerald-500/15 font-semibold' : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="py-2.5 px-3 font-bold text-slate-300">{pos}</td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2.5">
                            <ClubBadge club={club} size="sm" />
                            <span className={isUserClub ? 'text-emerald-300 font-extrabold' : 'text-slate-100'}>
                              {club.name}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-center text-slate-300">{row.played}</td>
                        <td className="py-2.5 px-2 text-center text-slate-300">{row.won}</td>
                        <td className="py-2.5 px-2 text-center text-slate-300">{row.drawn}</td>
                        <td className="py-2.5 px-2 text-center text-slate-300">{row.lost}</td>
                        <td className="py-2.5 px-2 text-center text-slate-300">{row.gf - row.ga}</td>
                        <td className="py-2.5 px-3 text-center font-black text-white">{row.pts}</td>
                        <td className="py-2.5 px-3 hidden sm:table-cell">
                          <div className="flex items-center gap-1">
                            {row.form.map((f, fIdx) => (
                              <span
                                key={fIdx}
                                className={`w-4 h-4 rounded text-[9px] font-black flex items-center justify-center ${
                                  f === 'W'
                                    ? 'bg-emerald-500 text-slate-950'
                                    : f === 'D'
                                    ? 'bg-slate-600 text-white'
                                    : 'bg-rose-500 text-white'
                                }`}
                              >
                                {f}
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* League Stat Leaders */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 h-fit">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2 font-black text-white text-sm">
                <Award className="w-4 h-4 text-amber-400" /> Stat Leaders
              </div>
              <div className="flex items-center gap-1">
                {(
                  [
                    ['GOALS', 'Goals'],
                    ['ASSISTS', 'Assists'],
                    ['RATING', 'Rating'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    onClick={() => setLeaderTab(k)}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                      leaderTab === k
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
            {leagueLeaders.length === 0 ? (
              <p className="text-xs text-slate-500">No stats recorded yet this season.</p>
            ) : (
              <div className="space-y-2.5">
                {leagueLeaders.map((p, idx) => {
                  const club = world.clubs[p.clubId];
                  const statText =
                    leaderTab === 'GOALS'
                      ? p.seasonGoals
                      : leaderTab === 'ASSISTS'
                      ? p.seasonAssists
                      : (p.seasonRatingSum / Math.max(1, p.seasonApps)).toFixed(2);
                  return (
                    <div
                      key={p.id}
                      className={`flex items-center justify-between p-2.5 rounded-xl border ${
                        p.isUser
                          ? 'bg-emerald-500/15 border-emerald-500/40'
                          : 'bg-slate-950/60 border-slate-800/80'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-xs font-black text-slate-500 w-4">{idx + 1}</span>
                        <ClubBadge club={club} size="sm" />
                        <div className="truncate">
                          <div className="text-xs font-bold text-white truncate">{p.name}</div>
                          <div className="text-[10px] text-slate-400">{club.shortName} • {p.position}</div>
                        </div>
                      </div>
                      <div className="text-sm font-black text-emerald-400 pl-2">{statText}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Domestic Cups */}
      {selectedTab === 'national-cup' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {allDomCups.map((cup) => (
              <button
                key={cup.id}
                onClick={() => setSelectedDomCupId(cup.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer ${
                  activeDomCup.id === cup.id
                    ? 'bg-amber-400 text-slate-950 shadow'
                    : 'bg-slate-900 border border-slate-800 text-slate-300 hover:border-slate-600'
                }`}
              >
                {cup.name} {cup.country ? `(${cup.country})` : ''}
              </button>
            ))}
          </div>

          {activeDomCup.championId && (
            <div className="rounded-2xl border border-amber-400/50 bg-amber-500/10 p-4 flex items-center gap-3">
              <Trophy className="w-6 h-6 text-amber-400" />
              <div>
                <div className="text-xs uppercase font-bold text-amber-300">{activeDomCup.name} Champion</div>
                <div className="text-lg font-black text-white">
                  {world.clubs[activeDomCup.championId]?.name}
                </div>
              </div>
            </div>
          )}

          {activeDomCup.rounds.map((r) => (
            <div key={r.roundNumber} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
              <h3 className="font-black text-white text-sm mb-3">
                {activeDomCup.name} • {r.label}{' '}
                <span className="text-xs font-normal text-slate-400">({r.fixtures.length} ties)</span>
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {r.fixtures.map((f) => {
                  const h = world.clubs[f.homeClubId];
                  const a = world.clubs[f.awayClubId];
                  const involvesUser = f.homeClubId === userClubId || f.awayClubId === userClubId;
                  return (
                    <div
                      key={f.id}
                      className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
                        involvesUser
                          ? 'bg-emerald-500/15 border-emerald-500/50'
                          : 'bg-slate-950/60 border-slate-800'
                      }`}
                    >
                      <span className="font-bold text-slate-200 truncate w-2/5">{h.shortName}</span>
                      <span className="font-black text-white px-2">
                        {f.played ? `${f.homeGoals} - ${f.awayGoals}` : `Wk ${f.week}`}
                      </span>
                      <span className="font-bold text-slate-200 truncate w-2/5 text-right">{a.shortName}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* UEFA Continental Cups */}
      {selectedTab === 'champions-shield' && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            {allContCups.map((cup) => (
              <button
                key={cup.id}
                onClick={() => setSelectedContCupId(cup.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer flex items-center gap-2 ${
                  activeContCup.id === cup.id
                    ? 'bg-sky-400 text-slate-950 shadow'
                    : 'bg-slate-900 border border-slate-800 text-slate-300 hover:border-slate-600'
                }`}
              >
                <Globe className="w-3.5 h-3.5" /> {cup.name}
              </button>
            ))}
          </div>

          {activeContCup.championId && (
            <div className="rounded-2xl border border-sky-400/50 bg-sky-500/10 p-4 flex items-center gap-3">
              <Globe className="w-6 h-6 text-sky-400" />
              <div>
                <div className="text-xs uppercase font-bold text-sky-300">{activeContCup.name} Winner</div>
                <div className="text-lg font-black text-white">
                  {world.clubs[activeContCup.championId]?.name}
                </div>
              </div>
            </div>
          )}

          {activeContCup.leaguePhase && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-black text-white text-base">{activeContCup.name} — 36-Team League Phase</h2>
                  <p className="text-xs text-slate-400">
                    Top 8: Direct to Round of 16 • 9th–24th: Knockout Play-in • 25th–36th: Eliminated
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-950/60 text-slate-400 uppercase text-[10px]">
                    <tr>
                      <th className="py-2.5 px-3">#</th>
                      <th className="py-2.5 px-3">Club</th>
                      <th className="py-2.5 px-2 text-center">P</th>
                      <th className="py-2.5 px-2 text-center">W</th>
                      <th className="py-2.5 px-2 text-center">D</th>
                      <th className="py-2.5 px-2 text-center">L</th>
                      <th className="py-2.5 px-2 text-center">GD</th>
                      <th className="py-2.5 px-3 text-center font-bold">PTS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {sortStandings(activeContCup.leaguePhase.standings).map((row, idx) => {
                      const club = world.clubs[row.clubId];
                      const pos = idx + 1;
                      const isUserClub = row.clubId === userClubId;
                      const zoneBar =
                        pos <= 8
                          ? 'border-l-4 border-l-emerald-400'
                          : pos <= 24
                          ? 'border-l-4 border-l-sky-400'
                          : 'border-l-4 border-l-rose-500/70';

                      return (
                        <tr
                          key={row.clubId}
                          className={`${zoneBar} ${
                            isUserClub ? 'bg-emerald-500/15 font-semibold' : 'hover:bg-slate-800/40'
                          }`}
                        >
                          <td className="py-2 px-3 font-bold text-slate-300">{pos}</td>
                          <td className="py-2 px-3">
                            <div className="flex items-center gap-2.5">
                              <ClubBadge club={club} size="sm" />
                              <span className={isUserClub ? 'text-emerald-300 font-extrabold' : 'text-slate-100'}>
                                {club.name}
                              </span>
                            </div>
                          </td>
                          <td className="py-2 px-2 text-center text-slate-300">{row.played}</td>
                          <td className="py-2 px-2 text-center text-slate-300">{row.won}</td>
                          <td className="py-2 px-2 text-center text-slate-300">{row.drawn}</td>
                          <td className="py-2 px-2 text-center text-slate-300">{row.lost}</td>
                          <td className="py-2 px-2 text-center text-slate-300">{row.gf - row.ga}</td>
                          <td className="py-2 px-3 text-center font-black text-white">{row.pts}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeContCup.groups && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeContCup.groups.map((grp) => (
                <div key={grp.name} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
                  <h3 className="font-black text-white text-sm mb-2">{grp.name}</h3>
                  <table className="w-full text-xs">
                    <thead className="text-slate-400 text-[10px] uppercase">
                      <tr>
                        <th className="text-left py-1.5">Club</th>
                        <th className="text-center py-1.5">P</th>
                        <th className="text-center py-1.5">GD</th>
                        <th className="text-center py-1.5">PTS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {sortStandings(grp.standings).map((row, idx) => {
                        const club = world.clubs[row.clubId];
                        return (
                          <tr key={row.clubId} className={idx < 2 ? 'text-sky-300' : 'text-slate-300'}>
                            <td className="py-2 flex items-center gap-2">
                              <ClubBadge club={club} size="sm" />
                              <span className="font-bold">{club.name}</span>
                            </td>
                            <td className="text-center">{row.played}</td>
                            <td className="text-center">{row.gf - row.ga}</td>
                            <td className="text-center font-black">{row.pts}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
          )}

          {activeContCup.rounds.map((r) => (
            <div key={r.roundNumber} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
              <h3 className="font-black text-white text-sm mb-3">{r.label}</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {r.fixtures.map((f) => (
                  <div
                    key={f.id}
                    className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 flex items-center justify-between text-xs"
                  >
                    <span className="font-bold text-white">{world.clubs[f.homeClubId].name}</span>
                    <span className="font-black text-sky-400">
                      {f.played ? `${f.homeGoals} - ${f.awayGoals}` : `Wk ${f.week}`}
                    </span>
                    <span className="font-bold text-white">{world.clubs[f.awayClubId].name}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* World Cup & International Breaks */}
      {selectedTab === 'world-cup' && (
        <div className="space-y-5">
          {world.worldCup ? (
            <>
              {world.worldCup.championId && (
                <div className="rounded-2xl border border-amber-400/50 bg-amber-500/15 p-4 flex items-center gap-3">
                  <Trophy className="w-6 h-6 text-amber-400" />
                  <div>
                    <div className="text-xs uppercase font-bold text-amber-300">
                      {world.season} FIFA World Cup Champion
                    </div>
                    <div className="text-lg font-black text-white">
                      {world.clubs[world.worldCup.championId]?.name}
                    </div>
                  </div>
                </div>
              )}

              {world.worldCup.groups && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {world.worldCup.groups.map((grp) => (
                    <div key={grp.name} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
                      <h3 className="font-black text-white text-sm mb-2">{grp.name}</h3>
                      <table className="w-full text-xs">
                        <thead className="text-slate-400 text-[10px] uppercase">
                          <tr>
                            <th className="text-left py-1.5">Nation</th>
                            <th className="text-center py-1.5">P</th>
                            <th className="text-center py-1.5">GD</th>
                            <th className="text-center py-1.5">PTS</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/60">
                          {sortStandings(grp.standings).map((row, idx) => {
                            const natClub = world.clubs[row.clubId];
                            return (
                              <tr key={row.clubId} className={idx < 2 ? 'text-emerald-300' : 'text-slate-300'}>
                                <td className="py-1.5 flex items-center gap-2">
                                  <ClubBadge club={natClub} size="sm" />
                                  <span className="font-bold truncate">{natClub?.name}</span>
                                </td>
                                <td className="text-center">{row.played}</td>
                                <td className="text-center">{row.gf - row.ga}</td>
                                <td className="text-center font-black">{row.pts}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ))}
                </div>
              )}

              {world.worldCup.rounds.map((r) => (
                <div key={r.roundNumber} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
                  <h3 className="font-black text-white text-sm mb-3">FIFA World Cup • {r.label}</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {r.fixtures.map((f) => (
                      <div
                        key={f.id}
                        className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 flex items-center justify-between text-xs"
                      >
                        <span className="font-bold text-white">{world.clubs[f.homeClubId]?.name}</span>
                        <span className="font-black text-emerald-400">
                          {f.played ? `${f.homeGoals} - ${f.awayGoals}` : `Wk ${f.week}`}
                        </span>
                        <span className="font-bold text-white">{world.clubs[f.awayClubId]?.name}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </>
          ) : (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <h2 className="font-black text-white text-base">
                {world.season % 4 === 1 ? 'World Cup Qualifiers Year' : 'International Friendlies Year'}
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Next FIFA World Cup takes place in{' '}
                <strong className="text-emerald-400">
                  {world.season + ((4 - ((world.season - 2026) % 4)) % 4 || 4)}
                </strong>
                . International breaks occur on Weeks 7, 15, 23, and 31.
              </p>
            </div>
          )}

          {world.internationalFixtures && world.internationalFixtures.length > 0 && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
              <h3 className="font-black text-white text-sm mb-3">
                {world.season % 4 === 1 ? 'World Cup Qualifiers' : 'International Friendlies'} ({world.season})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {world.internationalFixtures.slice(0, 24).map((f) => (
                  <div
                    key={f.id}
                    className="p-2.5 rounded-xl bg-slate-950/60 border border-slate-800 flex items-center justify-between text-xs"
                  >
                    <span className="font-bold text-slate-200 truncate w-2/5">{world.clubs[f.homeClubId]?.name}</span>
                    <span className="font-black text-emerald-400">
                      {f.played ? `${f.homeGoals} - ${f.awayGoals}` : `Wk ${f.week}`}
                    </span>
                    <span className="font-bold text-slate-200 truncate w-2/5 text-right">{world.clubs[f.awayClubId]?.name}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
      {/* Club World Cup */}
      {selectedTab === 'club-world-cup' && (
        <div className="space-y-5">
          {world.clubWorldCup ? (
            <>
              {world.clubWorldCup.championId && (
                <div className="rounded-2xl border border-purple-400/50 bg-purple-500/15 p-4 flex items-center gap-3">
                  <Trophy className="w-6 h-6 text-purple-300" />
                  <div>
                    <div className="text-xs uppercase font-bold text-purple-300">
                      {world.season} FIFA Club World Cup Champion
                    </div>
                    <div className="text-lg font-black text-white">
                      {world.clubs[world.clubWorldCup.championId]?.name}
                    </div>
                  </div>
                </div>
              )}

              {world.clubWorldCup.groups && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                  {world.clubWorldCup.groups.map((grp) => (
                    <div key={grp.name} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
                      <h3 className="font-black text-white text-sm mb-2">{grp.name}</h3>
                      <table className="w-full text-xs">
                        <thead className="text-slate-400 text-[10px] uppercase">
                          <tr>
                            <th className="text-left py-1.5">Club</th>
                            <th className="text-center py-1.5">P</th>
                            <th className="text-center py-1.5">GD</th>
                            <th className="text-center py-1.5">PTS</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/60">
                          {sortStandings(grp.standings).map((row, idx) => {
                            const c = world.clubs[row.clubId];
                            return (
                              <tr key={row.clubId} className={idx < 2 ? 'text-purple-300' : 'text-slate-300'}>
                                <td className="py-1.5 flex items-center gap-2">
                                  <ClubBadge club={c} size="sm" />
                                  <span className="font-bold truncate">{c?.name}</span>
                                </td>
                                <td className="text-center">{row.played}</td>
                                <td className="text-center">{row.gf - row.ga}</td>
                                <td className="text-center font-black">{row.pts}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ))}
                </div>
              )}

              {world.clubWorldCup.rounds.map((r) => (
                <div key={r.roundNumber} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
                  <h3 className="font-black text-white text-sm mb-3">FIFA Club World Cup • {r.label}</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {r.fixtures.map((f) => (
                      <div
                        key={f.id}
                        className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 flex items-center justify-between text-xs"
                      >
                        <span className="font-bold text-white">{world.clubs[f.homeClubId]?.name}</span>
                        <span className="font-black text-purple-300">
                          {f.played ? `${f.homeGoals} - ${f.awayGoals}` : `Wk ${f.week}`}
                        </span>
                        <span className="font-bold text-white">{world.clubs[f.awayClubId]?.name}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </>
          ) : (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <h2 className="font-black text-white text-base">FIFA Club World Cup (32-Club Quadrennial)</h2>
              <p className="text-xs text-slate-400 mt-1">
                Held every 4 years (2025, 2029, 2033, …). Next Club World Cup takes place in{' '}
                <strong className="text-purple-300">
                  {world.season + ((4 - ((world.season - 2025) % 4)) % 4 || 4)}
                </strong>
                .
              </p>
            </div>
          )}
        </div>
      )}

      {/* My Club Schedule (Fixtures & Results Log) */}
      {selectedTab === 'my-schedule' && (() => {
        const allUserFixtures: Fixture[] = [];
        const addIfUser = (list?: Fixture[]) => {
          if (!list) return;
          for (const f of list) {
            if (f.homeClubId === userClubId || f.awayClubId === userClubId) {
              allUserFixtures.push(f);
            }
          }
        };
        addIfUser(world.preseasonFixtures);
        world.leagues.forEach((l) => addIfUser(l.fixtures));
        allDomCups.forEach((c) => c.rounds.forEach((r) => addIfUser(r.fixtures)));
        allContCups.forEach((c) => {
          addIfUser(c.leaguePhase?.fixtures);
          c.groups?.forEach((g) => addIfUser(g.fixtures));
          c.rounds.forEach((r) => addIfUser(r.fixtures));
        });
        if (world.clubWorldCup) {
          world.clubWorldCup.groups?.forEach((g) => addIfUser(g.fixtures));
          world.clubWorldCup.rounds.forEach((r) => addIfUser(r.fixtures));
        }

        const filtered = allUserFixtures
          .filter((f) => scheduleFilter === 'ALL' || f.competitionType === scheduleFilter)
          .sort((a, b) => (a.day ?? getDayFromWeek(a.week)) - (b.day ?? getDayFromWeek(b.week)));

        return (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-black text-white text-base">
                  {world.clubs[userClubId]?.name ?? 'Club'} • Season {world.season} Schedule
                </h2>
                <p className="text-xs text-slate-400">
                  Full-season fixtures and results ({filtered.length} matches)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {(
                  [
                    { id: 'ALL', label: 'All' },
                    { id: 'LEAGUE', label: 'League' },
                    { id: 'DOMESTIC_CUP', label: 'Domestic Cup' },
                    { id: 'CONTINENTAL_CUP', label: 'Continental' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => setScheduleFilter(opt.id)}
                    className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                      scheduleFilter === opt.id
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-slate-950 border border-slate-800 text-slate-300 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
              <table className="w-full text-xs">
                <thead className="text-slate-400 border-b border-slate-800 sticky top-0 bg-slate-900">
                  <tr>
                    <th className="py-2 px-2 text-left">Date</th>
                    <th className="py-2 px-2 text-left">Competition</th>
                    <th className="py-2 px-2 text-left">Opponent</th>
                    <th className="py-2 px-2 text-center">Venue</th>
                    <th className="py-2 px-2 text-center">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {filtered.map((f) => {
                    const isHome = f.homeClubId === userClubId;
                    const opp = world.clubs[isHome ? f.awayClubId : f.homeClubId];
                    const myG = isHome ? f.homeGoals ?? 0 : f.awayGoals ?? 0;
                    const oppG = isHome ? f.awayGoals ?? 0 : f.homeGoals ?? 0;
                    const outcome = !f.played ? 'UPCOMING' : myG > oppG ? 'W' : myG < oppG ? 'L' : 'D';
                    return (
                      <tr key={f.id} className="hover:bg-slate-800/30">
                        <td className="py-2 px-2 font-bold text-slate-300 whitespace-nowrap">
                          {formatShortSeasonDate(world.season, f.day ?? getDayFromWeek(f.week))}
                        </td>
                        <td className="py-2 px-2 text-slate-400">
                          {f.competitionName} ({f.roundLabel})
                        </td>
                        <td className="py-2 px-2 font-bold text-white">
                          {opp?.name ?? 'Opponent'}
                        </td>
                        <td className="py-2 px-2 text-center">
                          <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] font-bold">
                            {isHome ? 'HOME' : 'AWAY'}
                          </span>
                        </td>
                        <td className="py-2 px-2 text-center">
                          {f.played ? (
                            <span
                              className={`px-2 py-0.5 rounded font-black text-[11px] ${
                                outcome === 'W'
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : outcome === 'L'
                                  ? 'bg-rose-500/20 text-rose-300'
                                  : 'bg-amber-500/20 text-amber-300'
                              }`}
                            >
                              {outcome} {myG}-{oppG}
                            </span>
                          ) : (
                            <span className="text-slate-500 font-semibold">Upcoming</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {/* All-Time Club & League Records Book */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5 mb-3">
          <Award className="w-4 h-4" /> Club &amp; League Records Book
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
            <div className="text-[10px] font-bold uppercase text-slate-400">Most Goals in a Season</div>
            <div className="font-black text-white mt-1">
              {world.records?.topSeasonGoals
                ? `${world.records.topSeasonGoals.playerName} (${world.records.topSeasonGoals.goals}G)`
                : 'No record yet'}
            </div>
            {world.records?.topSeasonGoals && (
              <div className="text-[11px] text-slate-400">
                {world.records.topSeasonGoals.clubName} • {world.records.topSeasonGoals.season}
              </div>
            )}
          </div>

          <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
            <div className="text-[10px] font-bold uppercase text-slate-400">Biggest Win</div>
            <div className="font-black text-white mt-1">
              {world.records?.biggestWin
                ? `${world.records.biggestWin.winnerName} (${world.records.biggestWin.score})`
                : 'No record yet'}
            </div>
            {world.records?.biggestWin && (
              <div className="text-[11px] text-slate-400">
                vs {world.records.biggestWin.loserName} • {world.records.biggestWin.season}
              </div>
            )}
          </div>

          <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
            <div className="text-[10px] font-bold uppercase text-slate-400">Longest Unbeaten Streak</div>
            <div className="font-black text-white mt-1">
              {world.records?.longestUnbeatenStreak
                ? `${world.records.longestUnbeatenStreak.clubName} (${world.records.longestUnbeatenStreak.streak} matches)`
                : 'No record yet'}
            </div>
            {world.records?.longestUnbeatenStreak && (
              <div className="text-[11px] text-slate-400">
                Season {world.records.longestUnbeatenStreak.season}
              </div>
            )}
          </div>

          <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
            <div className="text-[10px] font-bold uppercase text-slate-400">Youngest Goalscorer</div>
            <div className="font-black text-white mt-1">
              {world.records?.youngestScorer
                ? `${world.records.youngestScorer.playerName} (Age ${world.records.youngestScorer.age})`
                : 'No record yet'}
            </div>
            {world.records?.youngestScorer && (
              <div className="text-[11px] text-slate-400">
                {world.records.youngestScorer.clubName} • {world.records.youngestScorer.season}
              </div>
            )}
          </div>
        </div>

        {(() => {
          const userClub = world.clubs[userClubId];
          const clubRec = world.clubRecords?.[userClubId];
          if (!userClub) return null;
          return (
            <div className="mt-4 pt-4 border-t border-slate-800">
              <div className="text-[11px] font-black uppercase tracking-wider text-emerald-300 mb-2.5 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5" /> {userClub.name} All-Time Club Records
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[10px] font-bold uppercase text-slate-400">All-Time Top Scorer</div>
                  <div className="font-black text-white mt-1">
                    {clubRec?.topScorer
                      ? `${clubRec.topScorer.playerName} (${clubRec.topScorer.goals}G)`
                      : 'No record yet'}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Most Appearances</div>
                  <div className="font-black text-white mt-1">
                    {clubRec?.mostApps
                      ? `${clubRec.mostApps.playerName} (${clubRec.mostApps.apps} apps)`
                      : 'No record yet'}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Top Assister</div>
                  <div className="font-black text-white mt-1">
                    {clubRec?.topAssister && clubRec.topAssister.assists > 0
                      ? `${clubRec.topAssister.playerName} (${clubRec.topAssister.assists}A)`
                      : 'No record yet'}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Club Biggest Win</div>
                  <div className="font-black text-white mt-1">
                    {clubRec?.biggestWin
                      ? `${clubRec.biggestWin.score} vs ${clubRec.biggestWin.opponentName}`
                      : 'No record yet'}
                  </div>
                  {clubRec?.biggestWin && (
                    <div className="text-[11px] text-slate-400">Season {clubRec.biggestWin.season}</div>
                  )}
                </div>
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
};
