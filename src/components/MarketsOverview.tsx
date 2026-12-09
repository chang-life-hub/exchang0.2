import { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpDown,
  ArrowUpRight,
  Search,
  Star,
} from 'lucide-react';
import { formatCompactUsd, formatPrice } from '../data/marketEngine';
import { AssetCategory, MarketAsset, Timeframe } from '../types/crypto';
import { PriceChart } from './PriceChart';
import { ResilientImage } from './ResilientImage';
import { Sparkline } from './Sparkline';
import { CoinIcon } from './CoinIcon';

interface MarketsOverviewProps {
  assets: MarketAsset[];
  watchlist: string[];
  onToggleWatchlist: (symbol: string) => void;
  onTradeAsset: (symbol: string) => void;
  onGoToPlans: () => void;
  onGoToCharts: () => void;
}

type FilterMode = 'All' | AssetCategory | 'Watchlist';
type SortKey = 'marketCap' | 'price' | 'change24h' | 'volume24h';

export function MarketsOverview({
  assets,
  watchlist,
  onToggleWatchlist,
  onTradeAsset,
  onGoToPlans,
  onGoToCharts,
}: MarketsOverviewProps) {
  const [heroSymbol, setHeroSymbol] = useState<string>('BTC');
  const [heroTimeframe, setHeroTimeframe] = useState<Timeframe>('1H');
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('All');
  const [sortKey, setSortKey] = useState<SortKey>('marketCap');
  const [sortAsc, setSortAsc] = useState(false);

  const heroAsset = useMemo(
    () => assets.find((a) => a.symbol === heroSymbol) ?? assets[0],
    [assets, heroSymbol]
  );

  const pulseMetrics = useMemo(() => {
    const totalVolume = assets.reduce((acc, a) => acc + a.volume24h, 0);
    const totalOi = assets.reduce((acc, a) => acc + a.openInterest, 0);
    const totalCap = assets.reduce((acc, a) => acc + a.marketCap, 0);
    const btc = assets.find((a) => a.symbol === 'BTC');
    const btcDom = btc && totalCap > 0 ? (btc.marketCap / totalCap) * 100 : 54.2;
    return {
      totalVolume,
      totalOi,
      btcDom,
      activeContracts: assets.length,
    };
  }, [assets]);

  const filteredAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assets
      .filter((a) => {
        if (filterMode === 'Watchlist') {
          if (!watchlist.includes(a.symbol)) return false;
        } else if (filterMode !== 'All' && a.category !== filterMode) {
          return false;
        }
        if (!q) return true;
        return (
          a.symbol.toLowerCase().includes(q) ||
          a.name.toLowerCase().includes(q) ||
          a.category.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const diff = a[sortKey] - b[sortKey];
        return sortAsc ? diff : -diff;
      });
  }, [assets, search, filterMode, watchlist, sortKey, sortAsc]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  const heroPositive = heroAsset.change24h >= 0;

  return (
    <div className="space-y-8 sm:space-y-12 pb-12 sm:pb-16">
      {/* Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-8 items-stretch pt-2 sm:pt-4">
        <div className="lg:col-span-5 flex flex-col justify-between bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-5 sm:p-7 lg:p-8">
          <div className="space-y-4 sm:space-y-5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-500 dark:text-[#848E9C]">
              <span>Spot & Perpetual Liquidity</span>
              <span aria-hidden="true">·</span>
              <span>Up to 50x Margin</span>
              <span aria-hidden="true">·</span>
              <span>Segregated Custody</span>
            </div>

            <h1 className="font-display text-2xl sm:text-4xl lg:text-[2.65rem] font-bold tracking-tight leading-[1.15] text-slate-900 dark:text-[#EAECEF] text-balance">
              Institutional futures and spot markets, built for precision.
            </h1>

            <p className="text-sm sm:text-base text-slate-600 dark:text-[#848E9C] leading-relaxed max-w-xl">
              Execute perpetual contracts with sub-millisecond order routing, inspect multi-timeframe
              technical charts, and allocate idle capital into structured plans from one unified desk.
            </p>
          </div>

          <div className="pt-6 sm:pt-8 space-y-5 sm:space-y-6">
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
              <button
                type="button"
                onClick={() => onTradeAsset(heroAsset.symbol)}
                className="px-5 min-h-[44px] rounded-lg bg-[#F0B90B] hover:bg-[#FCD535] text-[#0B0E11] text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open Futures Terminal
              </button>
              <button
                type="button"
                onClick={onGoToPlans}
                className="px-5 min-h-[44px] rounded-lg border border-slate-300 dark:border-[#2B3139] hover:bg-slate-100 dark:hover:bg-[#2B3139]/60 text-slate-800 dark:text-[#EAECEF] text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Compare Plans & Yield
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:gap-4 pt-4 sm:pt-5 border-t border-slate-200 dark:border-white/8 text-xs">
              <div>
                <div className="text-slate-500 dark:text-slate-400">Maker Rebate</div>
                <div className="mt-1 font-mono font-semibold text-xs sm:text-sm text-slate-900 dark:text-white tabular-nums">
                  -0.5 bps
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Settlement</div>
                <div className="mt-1 font-mono font-semibold text-xs sm:text-sm text-slate-900 dark:text-white tabular-nums">
                  8h Funding
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Staking Yield</div>
                <div className="mt-1 font-mono font-semibold text-xs sm:text-sm text-emerald-600 dark:text-emerald-400 tabular-nums">
                  Up to 8.9%
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Hero Interactive Chart Preview */}
        <div className="lg:col-span-7 bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-4 sm:p-6 flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 pb-3 sm:pb-4 border-b border-slate-200 dark:border-[#2B3139] mb-3">
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#0B0E11] p-1 rounded-lg border border-slate-200 dark:border-[#2B3139] overflow-x-auto no-scrollbar max-w-full">
              {['BTC', 'ETH', 'SOL'].map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => setHeroSymbol(sym)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 sm:py-1 text-xs font-mono font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    heroSymbol === sym
                      ? 'bg-white dark:bg-[#2B3139] text-slate-900 dark:text-[#F0B90B] shadow-sm'
                      : 'text-slate-500 dark:text-[#848E9C] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <CoinIcon symbol={sym} size={16} />
                  <span>{sym}-PERP</span>
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-4">
              <div className="sm:text-right">
                <div className="font-mono font-bold text-lg text-slate-900 dark:text-white tabular-nums">
                  {formatPrice(heroAsset.price)}
                </div>
                <div
                  className={`inline-flex items-center gap-0.5 text-xs font-mono font-semibold tabular-nums ${
                    heroPositive
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {heroPositive ? (
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  ) : (
                    <ArrowDownRight className="w-3.5 h-3.5" />
                  )}
                  {heroPositive ? '+' : ''}
                  {heroAsset.change24h.toFixed(2)}% (24h)
                </div>
              </div>

              <button
                type="button"
                onClick={() => onTradeAsset(heroAsset.symbol)}
                className="px-4 min-h-[40px] rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
              >
                Trade {heroAsset.symbol}
              </button>
            </div>
          </div>

          <PriceChart
            asset={heroAsset}
            timeframe={heroTimeframe}
            onTimeframeChange={setHeroTimeframe}
            height={290}
            compact
          />
        </div>
      </section>

      {/* Full-Width 4-Column Market Pulse KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-xl p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-[#848E9C]">24h Exchange Volume</div>
          <div className="mt-1.5 sm:mt-2 font-mono text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {formatCompactUsd(pulseMetrics.totalVolume)}
          </div>
          <div className="mt-1 text-xs text-emerald-600 dark:text-[#0ECB81] font-mono tabular-nums">
            +12.4% vs 7d avg
          </div>
        </div>

        <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-xl p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-[#848E9C]">Total Open Interest</div>
          <div className="mt-1.5 sm:mt-2 font-mono text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {formatCompactUsd(pulseMetrics.totalOi)}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-[#848E9C]">
            Across perpetual books
          </div>
        </div>

        <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-xl p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-[#848E9C]">BTC Market Dominance</div>
          <div className="mt-1.5 sm:mt-2 font-mono text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {pulseMetrics.btcDom.toFixed(1)}%
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-[#848E9C]">
            Tracked index share
          </div>
        </div>

        <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-xl p-4 sm:p-5 flex flex-col justify-between">
          <div>
            <div className="text-xs text-slate-500 dark:text-[#848E9C]">Active Perpetual Pairs</div>
            <div className="mt-1.5 sm:mt-2 font-mono text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {pulseMetrics.activeContracts} Markets
            </div>
          </div>
          <button
            type="button"
            onClick={onGoToCharts}
            className="mt-2 text-left text-xs font-semibold text-amber-600 dark:text-[#F0B90B] hover:underline cursor-pointer"
          >
            View Analytics
          </button>
        </div>
      </section>

      {/* Live Market Screener Table */}
      <section className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl overflow-hidden">
        <div className="p-4 sm:p-6 border-b border-slate-200 dark:border-[#2B3139] flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
              Live Cryptocurrency Markets
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-[#848E9C] mt-0.5">
              Real-time spot prices, 24h perpetual volume, and 7-day trend curves.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3 w-full md:w-auto">
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#0B0E11] p-1 rounded-lg border border-slate-200 dark:border-[#2B3139] overflow-x-auto no-scrollbar max-w-full">
              {(['All', 'Layer 1', 'Layer 2', 'DeFi', 'Watchlist'] as FilterMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setFilterMode(mode)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    filterMode === mode
                      ? 'bg-white dark:bg-[#2B3139] text-slate-900 dark:text-[#F0B90B] shadow-sm'
                      : 'text-slate-600 dark:text-[#848E9C] hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-56">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search symbol or name..."
                className="pl-9 pr-3 min-h-[40px] w-full text-sm rounded-lg bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] text-slate-900 dark:text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
              />
            </div>
          </div>
        </div>

        {/* Mobile Card Tap-List (< sm screens) */}
        <div className="sm:hidden divide-y divide-slate-200/70 dark:divide-white/6">
          {filteredAssets.length === 0 ? (
            <div className="py-10 px-4 text-center text-sm text-slate-500 dark:text-slate-400">
              No matching assets found. Clear your search or switch category filter.
            </div>
          ) : (
            filteredAssets.map((asset) => {
              const isUp = asset.change24h >= 0;
              const starred = watchlist.includes(asset.symbol);
              return (
                <div
                  key={`m-${asset.id}`}
                  className="px-4 py-3.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => onToggleWatchlist(asset.symbol)}
                      aria-label={`Toggle ${asset.symbol} watchlist`}
                      className="min-w-[36px] min-h-[44px] flex items-center justify-center -ml-1.5 text-slate-400 hover:text-amber-400 cursor-pointer shrink-0"
                    >
                      <Star className={`w-4 h-4 ${starred ? 'fill-amber-400 text-amber-400' : ''}`} />
                    </button>
                    <CoinIcon symbol={asset.symbol} size={32} />
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                        {asset.symbol}
                        <span className="text-xs font-normal text-slate-500 dark:text-slate-400 ml-1">
                          / USDT
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {asset.name} · Vol {formatCompactUsd(asset.volume24h)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">
                        {formatPrice(asset.price)}
                      </div>
                      <div
                        className={`text-xs font-medium ${
                          isUp
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {isUp ? '+' : ''}
                        {asset.change24h.toFixed(2)}%
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onTradeAsset(asset.symbol)}
                      className="px-3 min-h-[40px] rounded-lg bg-[#F0B90B] text-[#0B0E11] text-xs font-bold whitespace-nowrap cursor-pointer"
                    >
                      Trade
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Data Table (>= sm screens) */}
        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-white/8 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-[#0E131C]">
                <th className="py-3 pl-5 pr-2 w-10"></th>
                <th className="py-3 px-3">Asset</th>
                <th className="py-3 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('price')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    Price <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3 text-right">
                  <button
                    type="button"
                    onClick={() => handleSort('change24h')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    24h Change <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3 text-right hidden sm:table-cell">
                  <button
                    type="button"
                    onClick={() => handleSort('volume24h')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    24h Volume <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3 text-right hidden md:table-cell">
                  <button
                    type="button"
                    onClick={() => handleSort('marketCap')}
                    className="inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    Market Cap <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3 text-right hidden lg:table-cell">Funding (8h)</th>
                <th className="py-3 px-3 text-center hidden md:table-cell">7D Graph</th>
                <th className="py-3 pl-3 pr-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-white/6 text-sm">
              {filteredAssets.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-500 dark:text-slate-400">
                    No matching assets found. Clear your search or switch category filter.
                  </td>
                </tr>
              ) : (
                filteredAssets.map((asset) => {
                  const isUp = asset.change24h >= 0;
                  const starred = watchlist.includes(asset.symbol);
                  return (
                    <tr
                      key={asset.id}
                      className="hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors"
                    >
                      <td className="py-3 pl-5 pr-2">
                        <button
                          type="button"
                          onClick={() => onToggleWatchlist(asset.symbol)}
                          aria-label={`Toggle ${asset.symbol} watchlist`}
                          className="text-slate-400 hover:text-amber-400 transition-colors cursor-pointer"
                        >
                          <Star
                            className={`w-4 h-4 ${
                              starred ? 'fill-amber-400 text-amber-400' : ''
                            }`}
                          />
                        </button>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-3">
                          <CoinIcon symbol={asset.symbol} size={32} />
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-white leading-tight">
                              {asset.name}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                              <span className="font-mono">{asset.symbol}</span>
                              <span aria-hidden="true">·</span>
                              <span>{asset.category}</span>
                              {asset.marketStatus === 'halted' && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-[#F6465D] font-semibold">Halted</span>
                                </>
                              )}
                              {asset.marketStatus === 'post_only' && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-amber-600 dark:text-[#F0B90B] font-semibold">
                                    Post-Only
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                        {formatPrice(asset.price)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-medium tabular-nums">
                        <span
                          className={`inline-flex items-center justify-end gap-0.5 ${
                            isUp
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {isUp ? (
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          ) : (
                            <ArrowDownRight className="w-3.5 h-3.5" />
                          )}
                          {isUp ? '+' : ''}
                          {asset.change24h.toFixed(2)}%
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-600 dark:text-slate-300 tabular-nums hidden sm:table-cell">
                        {formatCompactUsd(asset.volume24h)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-slate-600 dark:text-slate-300 tabular-nums hidden md:table-cell">
                        {formatCompactUsd(asset.marketCap)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums hidden lg:table-cell">
                        +{asset.fundingRate.toFixed(4)}%
                      </td>
                      <td className="py-3 px-3 hidden md:table-cell">
                        <div className="flex justify-center">
                          <Sparkline data={asset.sparkline} positive={isUp} />
                        </div>
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right">
                        <button
                          type="button"
                          onClick={() => onTradeAsset(asset.symbol)}
                          className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-[#2B3139] hover:bg-[#F0B90B] hover:text-[#0B0E11] dark:hover:bg-[#F0B90B] dark:hover:text-[#0B0E11] text-slate-800 dark:text-[#EAECEF] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Trade Futures
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Institutional Investing, Custody & Infrastructure Showcase */}
      <section className="space-y-5 pt-2">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              Institutional Custody & Wealth Architecture
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-[#848E9C] mt-1">
              Built for long-horizon capital allocation, segregated hardware custody, and low-latency execution.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToPlans}
            className="self-start sm:self-auto text-xs font-semibold text-amber-600 dark:text-[#F0B90B] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Explore Investment Plans
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-white/8 bg-slate-900 min-h-[300px] flex flex-col justify-end">
            <ResilientImage
              src="/src/assets/images/wealth_boardroom_investment_1796775428922.jpg"
              alt="Private wealth management and digital asset investment boardroom"
              className="absolute inset-0 w-full h-full object-cover"
              fallbackTitle="Managed Capital & Structured Yield"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/50 to-black/15" />
            <div className="relative p-6 sm:p-7 space-y-2.5">
              <div className="text-xs font-medium text-slate-300">
                01. Managed Capital Desk · Structured Allocation
              </div>
              <h3 className="font-display text-xl font-bold text-white">
                Structured wealth plans built for disciplined daily yield
              </h3>
              <p className="text-sm text-slate-300 max-w-lg leading-relaxed">
                Deploy capital across Starter, Business, and Elite investment horizons with transparent
                daily target rates, flexible lock terms, and scheduled settlement.
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={onGoToPlans}
                  className="px-4 py-2 rounded-lg bg-[#F0B90B] hover:bg-[#FCD535] text-[#0B0E11] text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  View Investment Plans
                </button>
              </div>
            </div>
          </div>

          <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-white/8 bg-slate-900 min-h-[300px] flex flex-col justify-end">
            <ResilientImage
              src="/src/assets/images/quantitative_portfolio_terminal_1796775429867.jpg"
              alt="Institutional portfolio analytics and capital curve workstation"
              className="absolute inset-0 w-full h-full object-cover"
              fallbackTitle="Quantitative Portfolio Analytics"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/50 to-black/15" />
            <div className="relative p-6 sm:p-7 space-y-2.5">
              <div className="text-xs font-medium text-slate-300">
                02. Quantitative Analytics · Capital Projection
              </div>
              <h3 className="font-display text-xl font-bold text-white">
                Real-time portfolio telemetry and multi-timeframe charts
              </h3>
              <p className="text-sm text-slate-300 max-w-lg leading-relaxed">
                Benchmark perpetual funding spreads, evaluate 24h orderbook depth, and monitor cumulative
                portfolio performance from a single analytical terminal.
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={onGoToCharts}
                  className="px-4 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white border border-white/25 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Open Analytics Terminal
                </button>
              </div>
            </div>
          </div>

          <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-white/8 bg-slate-900 min-h-[290px] flex flex-col justify-end">
            <ResilientImage
              src="/src/assets/images/custody_vault_hardware_1796343261159.jpg"
              alt="Hardware security module custody vault"
              className="absolute inset-0 w-full h-full object-cover"
              fallbackTitle="Multi-Signature Hardware Custody"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />
            <div className="relative p-6 sm:p-7 space-y-2">
              <div className="text-xs font-medium text-slate-300">
                03. Hardware Security Custody · Cold Storage Vaults
              </div>
              <h3 className="font-display text-xl font-bold text-white">
                Segregated HSM vaults with real-time reserve attestations
              </h3>
              <p className="text-sm text-slate-300 max-w-lg leading-relaxed">
                96% of user assets remain offline across geographically distributed hardware security
                modules with deterministic cryptographic proof of solvency.
              </p>
            </div>
          </div>

          <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-white/8 bg-slate-900 min-h-[290px] flex flex-col justify-end">
            <ResilientImage
              src="/src/assets/images/treasury_reserve_datacenter_1796775430233.jpg"
              alt="Institutional cryptographic reserve infrastructure corridor"
              className="absolute inset-0 w-full h-full object-cover"
              fallbackTitle="Cryptographic Reserve Infrastructure"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />
            <div className="relative p-6 sm:p-7 space-y-2">
              <div className="text-xs font-medium text-slate-300">
                04. Treasury Infrastructure · Reserve Settlement
              </div>
              <h3 className="font-display text-xl font-bold text-white">
                Redundant reserve architecture built for institutional scale
              </h3>
              <p className="text-sm text-slate-300 max-w-lg leading-relaxed">
                Dedicated server corridors coordinate cross-collateral perpetual execution, automated
                treasury sweeps, and multi-signature withdrawal verification.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
