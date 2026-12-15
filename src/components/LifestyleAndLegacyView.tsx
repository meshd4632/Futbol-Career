import React, { useState } from 'react';
import type { WorldState } from '../types/game';
import {
  ALL_TIME_LEGENDS,
  calculateLegacyScore,
  CAR_ITEMS,
  getActiveSponsorIds,
  getInitialStockPrices,
  getLegacyTier,
  getOwnedShopTotals,
  HOUSE_ITEMS,
  LUXURY_ITEMS,
  PERSONAL_SHOP_ITEMS,
  SPONSOR_DEALS,
  STOCK_LIST,
  type ShopCategory,
} from '../data/careerExtras';
import {
  buyStock,
  findLeagueRival,
  purchasePersonalItem,
  sellPersonalItem,
  sellStock,
  signSponsorDeal,
} from '../engine/playerProgression';
import { formatMoney } from '../utils/helpers';
import {
  Award,
  Car,
  Check,
  Crown,
  DollarSign,
  Flame,
  Gem,
  Home,
  LineChart,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  Wallet,
} from 'lucide-react';

interface LifestyleAndLegacyViewProps {
  world: WorldState;
  onUpdateWorld: (next: WorldState) => void;
}

export const LifestyleAndLegacyView: React.FC<LifestyleAndLegacyViewProps> = ({
  world,
  onUpdateWorld,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<ShopCategory>('STAFF_GEAR');

  const user = world.players[world.career.playerId];
  const career = world.career;
  const bankBalance = career.bankBalance ?? 0;
  const ownedSet = new Set(career.ownedItems ?? []);
  const shopTotals = getOwnedShopTotals(career.ownedItems);
  const activeSponsorSet = new Set(getActiveSponsorIds(career));
  const totalSponsorWeekly = SPONSOR_DEALS.filter((s) => activeSponsorSet.has(s.id)).reduce(
    (sum, s) => sum + s.weeklyPay,
    0
  );
  const weeklyIncome = user.wage + totalSponsorWeekly;
  const netWeekly = weeklyIncome - shopTotals.weeklyUpkeep;
  const rival = findLeagueRival(world);
  const rivalClub = rival ? world.clubs[rival.clubId] : undefined;

  const peakOvr = Math.max(career.peakOvr ?? user.ovr, user.ovr);
  const userLegacyStats = {
    goals: career.careerGoals,
    assists: career.careerAssists,
    apps: career.careerApps,
    trophies: career.trophies.length,
    awards: career.awards?.length ?? 0,
    peakOvr,
  };
  const userScore = calculateLegacyScore(userLegacyStats);
  const userTier = getLegacyTier(userScore);

  const leaderboard = [
    ...ALL_TIME_LEGENDS.map((leg) => ({
      ...leg,
      isUser: false,
      score: calculateLegacyScore(leg),
    })),
    {
      name: user.name,
      nationality: user.nationality,
      era: 'Active Career',
      peakOvr,
      goals: career.careerGoals,
      assists: career.careerAssists,
      apps: career.careerApps,
      trophies: career.trophies.length,
      isUser: true,
      score: userScore,
    },
  ].sort((a, b) => b.score - a.score);

  const userRank = leaderboard.findIndex((entry) => entry.isUser) + 1;
  const nextLegendAbove = userRank > 1 ? leaderboard[userRank - 2] : null;
  const pointsToNext = nextLegendAbove ? Math.max(0, nextLegendAbove.score - userScore) : 0;

  const filteredItems =
    categoryFilter === 'CARS'
      ? CAR_ITEMS
      : categoryFilter === 'HOUSES'
      ? HOUSE_ITEMS
      : categoryFilter === 'LUXURY'
      ? LUXURY_ITEMS
      : PERSONAL_SHOP_ITEMS;

  const ownedLuxuryCount = LUXURY_ITEMS.filter((l) => ownedSet.has(l.id)).length;
  const ownedCarsCount = CAR_ITEMS.filter((c) => ownedSet.has(c.id)).length;
  const ownedHousesCount = HOUSE_ITEMS.filter((h) => ownedSet.has(h.id)).length;

  const stockPrices = career.stockPrices ?? getInitialStockPrices();
  const stockPrevPrices = career.stockPrevPrices ?? stockPrices;
  const stockHoldings = career.stockHoldings ?? {};
  const stockCostBasis = career.stockCostBasis ?? {};

  const portfolioValue = STOCK_LIST.reduce(
    (sum, s) => sum + (stockHoldings[s.ticker] ?? 0) * (stockPrices[s.ticker] ?? s.basePrice),
    0
  );
  const portfolioCost = STOCK_LIST.reduce(
    (sum, s) => sum + (stockHoldings[s.ticker] ?? 0) * (stockCostBasis[s.ticker] ?? stockPrices[s.ticker] ?? s.basePrice),
    0
  );
  const portfolioPL = Math.round(portfolioValue - portfolioCost);

  return (
    <div className="space-y-6">
      {/* Personal Finances & Active Perks */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
          <div className="text-xs text-emerald-300 font-bold uppercase flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5" /> Bank Balance
          </div>
          <div className="text-2xl font-black text-white mt-1">{formatMoney(bankBalance)}</div>
          <div className="text-[11px] text-slate-300 mt-0.5">
            Paid weekly from your contract wage
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="text-xs text-slate-400 font-bold uppercase flex items-center gap-1.5">
            <DollarSign className="w-3.5 h-3.5 text-emerald-400" /> Weekly Cashflow
          </div>
          <div className="text-lg font-black text-white mt-1">
            <span className={netWeekly >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
              {netWeekly >= 0 ? '+' : ''}
              {formatMoney(netWeekly)}/wk
            </span>
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Wage {formatMoney(user.wage)}
            {totalSponsorWeekly > 0 ? ` + Sponsors ${formatMoney(totalSponsorWeekly)}` : ''} • Upkeep{' '}
            {formatMoney(shopTotals.weeklyUpkeep)}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="text-xs text-slate-400 font-bold uppercase flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-sky-400" /> Active Perks
          </div>
          <div className="text-xs text-slate-200 font-semibold mt-1.5 space-y-0.5">
            <div>+{shopTotals.staminaBonus}% Weekly Stamina Recovery</div>
            <div>+{Math.round(shopTotals.xpMultBonus * 100)}% Training XP • +{shopTotals.weeklyPopBonus} Pop/wk</div>
          </div>
        </div>

        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
          <div className="text-xs text-amber-300 font-bold uppercase flex items-center gap-1.5">
            <Crown className="w-3.5 h-3.5" /> Legacy Rank
          </div>
          <div className="text-2xl font-black text-white mt-1">
            #{userRank}{' '}
            <span className={`text-xs font-bold ${userTier.color}`}>({userTier.label})</span>
          </div>
          <div className="text-[11px] text-slate-300 mt-0.5">
            Legacy Score: <strong className="text-white">{userScore.toLocaleString()}</strong>
          </div>
        </div>
      </div>

      {/* Personal Lifestyle & Gear Shop */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="font-black text-white text-base flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-emerald-400" /> Personal Shop &amp; Staff
            </h2>
            <p className="text-xs text-slate-400">
              Spend your wages and endorsement earnings on staff, gear, luxury items, cars, and houses.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => setCategoryFilter('STAFF_GEAR')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                categoryFilter === 'STAFF_GEAR'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              Staff &amp; Gear
            </button>
            <button
              onClick={() => setCategoryFilter('CARS')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 ${
                categoryFilter === 'CARS'
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-slate-800 text-amber-300 hover:bg-slate-700 border border-amber-500/30'
              }`}
            >
              <Car className="w-3.5 h-3.5" /> Cars ({ownedCarsCount}/{CAR_ITEMS.length})
            </button>
            <button
              onClick={() => setCategoryFilter('HOUSES')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 ${
                categoryFilter === 'HOUSES'
                  ? 'bg-sky-400 text-slate-950'
                  : 'bg-slate-800 text-sky-300 hover:bg-slate-700 border border-sky-500/30'
              }`}
            >
              <Home className="w-3.5 h-3.5" /> Houses ({ownedHousesCount}/{HOUSE_ITEMS.length})
            </button>
            <button
              onClick={() => setCategoryFilter('LUXURY')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 ${
                categoryFilter === 'LUXURY'
                  ? 'bg-purple-400 text-slate-950'
                  : 'bg-slate-800 text-purple-300 hover:bg-slate-700 border border-purple-500/30'
              }`}
            >
              <Gem className="w-3.5 h-3.5" /> Luxury ({ownedLuxuryCount}/{LUXURY_ITEMS.length})
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredItems.map((item) => {
            const isOwned = ownedSet.has(item.id);
            const canAfford = bankBalance >= item.cost;
            const exceedsUpkeep =
              item.weeklyUpkeep > 0 && shopTotals.weeklyUpkeep + item.weeklyUpkeep > weeklyIncome;

            const perks: string[] = [];
            if (item.staminaBonus) perks.push(`+${item.staminaBonus}% Stamina/wk`);
            if (item.xpMultBonus) perks.push(`+${Math.round(item.xpMultBonus * 100)}% Training XP`);
            if (item.drillRollBonus) perks.push(`+Drill Grade Boost`);
            if (item.weeklyPopBonus) perks.push(`+${item.weeklyPopBonus} Pop/wk`);
            if (item.weeklyMoraleBonus) perks.push(`+${item.weeklyMoraleBonus} Morale/wk`);
            if (item.instantTrustBonus) perks.push(`+${item.instantTrustBonus}% Trust`);

            return (
              <div
                key={item.id}
                className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                  isOwned
                    ? 'border-emerald-500/40 bg-emerald-500/5'
                    : 'border-slate-800 bg-slate-950/70'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-extrabold text-sm text-white">{item.name}</div>
                    <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 text-[10px] font-bold shrink-0">
                      {item.category === 'STAFF_GEAR' ? 'Staff & Gear' : item.category}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1.5">{item.description}</p>
                  <div className="flex flex-wrap gap-1.5 mt-2.5">
                    {perks.map((p) => (
                      <span
                        key={p}
                        className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 text-[10px] font-bold"
                      >
                        {p}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-2.5 border-t border-slate-800/80 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-black text-white">{formatMoney(item.cost)}</div>
                    <div className="text-[10px] text-slate-400">
                      {item.weeklyUpkeep > 0
                        ? `Upkeep: ${formatMoney(item.weeklyUpkeep)}/wk`
                        : 'No weekly upkeep'}
                    </div>
                  </div>
                  {isOwned ? (
                    <div className="flex items-center gap-1.5">
                      <span className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-extrabold inline-flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" /> Owned
                      </span>
                      {(item.category === 'CARS' || item.category === 'HOUSES') && (
                        <button
                          onClick={() => onUpdateWorld(sellPersonalItem(world, item.id))}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 text-xs font-bold cursor-pointer"
                          title={
                            item.category === 'HOUSES'
                              ? 'Sell property (105% real estate value)'
                              : 'Sell vehicle (75% resale value)'
                          }
                        >
                          Sell (
                          {formatMoney(
                            item.category === 'HOUSES'
                              ? Math.round(item.cost * 1.05)
                              : Math.round(item.cost * 0.75)
                          )}
                          )
                        </button>
                      )}
                    </div>
                  ) : (
                    <button
                      onClick={() => onUpdateWorld(purchasePersonalItem(world, item.id))}
                      disabled={!canAfford || exceedsUpkeep}
                      title={
                        exceedsUpkeep
                          ? `New total upkeep (${formatMoney(shopTotals.weeklyUpkeep + item.weeklyUpkeep)}/wk) exceeds weekly income (${formatMoney(weeklyIncome)}/wk)`
                          : undefined
                      }
                      className="px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-black text-xs transition cursor-pointer disabled:cursor-not-allowed"
                    >
                      {exceedsUpkeep ? 'Over Upkeep' : 'Buy'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Stock Market */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="font-black text-white text-base flex items-center gap-2">
              <LineChart className="w-4 h-4 text-emerald-400" /> Stock Market
            </h2>
            <p className="text-xs text-slate-400">
              Invest your wages in stocks. Prices update every week as you advance the season.
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <div className="px-3 py-1.5 rounded-xl bg-slate-950/70 border border-slate-800">
              Portfolio: <strong className="text-white">{formatMoney(Math.round(portfolioValue))}</strong>
            </div>
            <div className="px-3 py-1.5 rounded-xl bg-slate-950/70 border border-slate-800">
              Unrealized P/L:{' '}
              <strong className={portfolioPL >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                {portfolioPL >= 0 ? '+' : ''}
                {formatMoney(portfolioPL)}
              </strong>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-slate-400 uppercase text-[10px] border-b border-slate-800">
              <tr>
                <th className="py-2">Ticker</th>
                <th className="py-2">Company</th>
                <th className="py-2 text-right">Price</th>
                <th className="py-2 text-right">Wk Change</th>
                <th className="py-2 text-center">Owned</th>
                <th className="py-2 text-right">Value</th>
                <th className="py-2 text-right">Trade</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {STOCK_LIST.map((stock) => {
                const price = stockPrices[stock.ticker] ?? stock.basePrice;
                const prev = stockPrevPrices[stock.ticker] ?? price;
                const pct = prev > 0 ? ((price - prev) / prev) * 100 : 0;
                const shares = stockHoldings[stock.ticker] ?? 0;
                const val = Math.round(shares * price);
                const maxBuy = Math.floor(bankBalance / price);

                return (
                  <tr key={stock.ticker} className="hover:bg-slate-800/40">
                    <td className="py-2.5 font-black text-emerald-400">{stock.ticker}</td>
                    <td className="py-2.5">
                      <div className="font-bold text-white">{stock.name}</div>
                      <div className="text-[10px] text-slate-400">{stock.sector}</div>
                    </td>
                    <td className="py-2.5 text-right font-bold text-white">${price.toFixed(2)}</td>
                    <td
                      className={`py-2.5 text-right font-bold ${
                        pct > 0 ? 'text-emerald-400' : pct < 0 ? 'text-rose-400' : 'text-slate-400'
                      }`}
                    >
                      {pct >= 0 ? '+' : ''}
                      {pct.toFixed(1)}%
                    </td>
                    <td className="py-2.5 text-center font-bold text-slate-200">{shares}</td>
                    <td className="py-2.5 text-right font-bold text-white">{formatMoney(val)}</td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => onUpdateWorld(buyStock(world, stock.ticker, 1))}
                          disabled={maxBuy < 1}
                          className="px-2 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 disabled:opacity-40 text-emerald-300 font-bold text-[10px] cursor-pointer disabled:cursor-not-allowed"
                        >
                          +1
                        </button>
                        <button
                          onClick={() => onUpdateWorld(buyStock(world, stock.ticker, 10))}
                          disabled={maxBuy < 10}
                          className="px-2 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 disabled:opacity-40 text-emerald-300 font-bold text-[10px] cursor-pointer disabled:cursor-not-allowed"
                        >
                          +10
                        </button>
                        <button
                          onClick={() => onUpdateWorld(buyStock(world, stock.ticker, maxBuy))}
                          disabled={maxBuy < 1}
                          className="px-2 py-1 rounded bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-black text-[10px] cursor-pointer disabled:cursor-not-allowed"
                        >
                          Max
                        </button>
                        <button
                          onClick={() => onUpdateWorld(sellStock(world, stock.ticker, 1))}
                          disabled={shares < 1}
                          className="px-2 py-1 rounded bg-rose-500/20 hover:bg-rose-500/30 disabled:opacity-40 text-rose-300 font-bold text-[10px] cursor-pointer disabled:cursor-not-allowed ml-1"
                        >
                          -1
                        </button>
                        <button
                          onClick={() => onUpdateWorld(sellStock(world, stock.ticker, shares))}
                          disabled={shares < 1}
                          className="px-2 py-1 rounded bg-rose-500/20 hover:bg-rose-500/30 disabled:opacity-40 text-rose-300 font-bold text-[10px] cursor-pointer disabled:cursor-not-allowed"
                        >
                          All
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Sponsors & Endorsements */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="font-black text-white text-base flex items-center gap-2">
              <Award className="w-4 h-4 text-sky-400" /> Sponsors &amp; Endorsements ({activeSponsorSet.size}/{SPONSOR_DEALS.length} Active)
            </h2>
            <p className="text-xs text-slate-400">
              Raise your Popularity ({career.fanPopularity}%) to unlock and stack as many endorsement deals as you want.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {SPONSOR_DEALS.map((deal) => {
            const unlocked = career.fanPopularity >= deal.minPopularity;
            const isActive = activeSponsorSet.has(deal.id);
            return (
              <div
                key={deal.id}
                className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                  isActive
                    ? 'border-sky-400/60 bg-sky-500/10'
                    : 'border-slate-800 bg-slate-950/70'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-extrabold text-sm text-white">{deal.name}</div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                      {deal.minPopularity}% Pop
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">{deal.tagline}</p>
                  <div className="text-xs text-slate-200 mt-2.5 space-y-0.5">
                    <div>
                      Weekly: <strong className="text-emerald-400">{formatMoney(deal.weeklyPay)}/wk</strong>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      +{formatMoney(deal.goalBonus)}/goal • +{formatMoney(deal.assistBonus)}/assist
                    </div>
                  </div>
                </div>

                {isActive ? (
                  <span className="w-full py-1.5 rounded-lg bg-sky-500/20 border border-sky-400/40 text-sky-300 text-xs font-extrabold text-center">
                    Active Sponsor
                  </span>
                ) : (
                  <button
                    onClick={() => onUpdateWorld(signSponsorDeal(world, deal.id))}
                    disabled={!unlocked}
                    className="w-full py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-black text-xs cursor-pointer disabled:cursor-not-allowed"
                  >
                    {unlocked ? 'Sign Deal' : `Requires ${deal.minPopularity}% Pop`}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Season League Rival */}
      {rival && rivalClub && (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/5 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="font-black text-white text-base flex items-center gap-2">
                <Flame className="w-4 h-4 text-rose-400" /> Season Positional Rival
              </h2>
              <p className="text-xs text-slate-400">
                Head-to-head comparison against a top {rival.position} rival in your division.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-slate-950/70 border border-emerald-500/30">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-black text-white">{user.name} (YOU)</div>
                  <div className="text-xs text-slate-400">
                    {world.clubs[user.clubId]?.name} • {user.position}
                  </div>
                </div>
                <div className="text-xl font-black text-emerald-400">{user.ovr} OVR</div>
              </div>
              <div className="grid grid-cols-3 gap-2 mt-3 text-center text-xs">
                <div className="p-2 rounded-lg bg-slate-900">
                  <div className="font-black text-white">{user.seasonApps}</div>
                  <div className="text-[10px] text-slate-400">Apps</div>
                </div>
                <div className="p-2 rounded-lg bg-slate-900">
                  <div className="font-black text-emerald-400">{user.seasonGoals}</div>
                  <div className="text-[10px] text-slate-400">Goals</div>
                </div>
                <div className="p-2 rounded-lg bg-slate-900">
                  <div className="font-black text-sky-400">{user.seasonAssists}</div>
                  <div className="text-[10px] text-slate-400">Assists</div>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-950/70 border border-rose-500/30">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-black text-white">{rival.name}</div>
                  <div className="text-xs text-slate-400">
                    {rivalClub.name} • {rival.position}
                  </div>
                </div>
                <div className="text-xl font-black text-rose-300">{rival.ovr} OVR</div>
              </div>
              <div className="grid grid-cols-3 gap-2 mt-3 text-center text-xs">
                <div className="p-2 rounded-lg bg-slate-900">
                  <div className="font-black text-white">{rival.seasonApps}</div>
                  <div className="text-[10px] text-slate-400">Apps</div>
                </div>
                <div className="p-2 rounded-lg bg-slate-900">
                  <div className="font-black text-emerald-400">{rival.seasonGoals}</div>
                  <div className="text-[10px] text-slate-400">Goals</div>
                </div>
                <div className="p-2 rounded-lg bg-slate-900">
                  <div className="font-black text-sky-400">{rival.seasonAssists}</div>
                  <div className="text-[10px] text-slate-400">Assists</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* All-Time Legacy Board */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="font-black text-white text-base flex items-center gap-2">
              <Crown className="w-4 h-4 text-amber-400" /> All-Time Legacy Board
            </h2>
            <p className="text-xs text-slate-400">
              Compare your career goals, assists, appearances, trophies, and peak OVR against football legends.
            </p>
          </div>
          {nextLegendAbove && (
            <div className="px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-amber-400" />
              <span>
                <strong>{pointsToNext.toLocaleString()}</strong> pts behind{' '}
                <strong>{nextLegendAbove.name}</strong>
              </span>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-slate-400 uppercase text-[10px] border-b border-slate-800">
              <tr>
                <th className="py-2 pr-2">#</th>
                <th className="py-2">Player</th>
                <th className="py-2">Era</th>
                <th className="py-2 text-center">Peak OVR</th>
                <th className="py-2 text-center">Apps</th>
                <th className="py-2 text-center">Goals</th>
                <th className="py-2 text-center">Assists</th>
                <th className="py-2 text-center">Trophies</th>
                <th className="py-2 text-right">Legacy Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {leaderboard.map((entry, idx) => (
                <tr
                  key={`${entry.name}-${idx}`}
                  className={
                    entry.isUser
                      ? 'bg-emerald-500/15 text-white font-bold'
                      : 'hover:bg-slate-800/40 text-slate-200'
                  }
                >
                  <td className="py-2.5 pr-2 font-black text-slate-400">{idx + 1}</td>
                  <td className="py-2.5">
                    <div className="font-extrabold flex items-center gap-1.5">
                      <span>{entry.name}</span>
                      {entry.isUser && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500 text-slate-950 text-[10px] font-black">
                          YOU
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-400 font-normal">{entry.nationality}</div>
                  </td>
                  <td className="py-2.5 text-slate-400 font-normal">{entry.era}</td>
                  <td className="py-2.5 text-center font-bold text-amber-300">{entry.peakOvr}</td>
                  <td className="py-2.5 text-center">{entry.apps.toLocaleString()}</td>
                  <td className="py-2.5 text-center text-emerald-400 font-bold">
                    {entry.goals.toLocaleString()}
                  </td>
                  <td className="py-2.5 text-center text-sky-400 font-bold">
                    {entry.assists.toLocaleString()}
                  </td>
                  <td className="py-2.5 text-center text-amber-300 font-bold">{entry.trophies}</td>
                  <td className="py-2.5 text-right font-black text-white">
                    {entry.score.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
