import { useMemo, useState } from 'react';
import { formatCompactUsd, formatPrice, generateCandles, generateOrderBook } from '../data/marketEngine';
import { MarketAsset, Timeframe } from '../types/crypto';
import { CoinIcon } from './CoinIcon';

interface AnalyticsChartsProps {
  assets: MarketAsset[];
  onTradeAsset: (symbol: string) => void;
}

type Horizon = '7D' | '30D' | '90D';

export function AnalyticsCharts({ assets, onTradeAsset }: AnalyticsChartsProps) {
  const [selectedSymbols, setSelectedSymbols] = useState<string[]>(['BTC', 'ETH', 'SOL', 'LINK']);
  const [horizon, setHorizon] = useState<Horizon>('30D');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [depthSymbol, setDepthSymbol] = useState<string>('BTC');

  const toggleSymbol = (sym: string) => {
    setSelectedSymbols((prev) => {
      if (prev.includes(sym)) {
        return prev.length > 1 ? prev.filter((s) => s !== sym) : prev;
      }
      return [...prev, sym];
    });
  };

  const tfForHorizon: Record<Horizon, Timeframe> = {
    '7D': '4H',
    '30D': '1D',
    '90D': '1W',
  };

  const countForHorizon: Record<Horizon, number> = {
    '7D': 42,
    '30D': 30,
    '90D': 24,
  };

  // Multi-asset normalized % return series
  const normalizedSeries = useMemo(() => {
    const tf = tfForHorizon[horizon];
    const pts = countForHorizon[horizon];
    return assets
      .filter((a) => selectedSymbols.includes(a.symbol))
      .map((asset) => {
        const candles = generateCandles(asset, tf, pts);
        const base = candles[0]?.close || asset.price;
        const returns = candles.map((c) => ((c.close - base) / base) * 100);
        const labels = candles.map((c) => c.label);
        return {
          asset,
          returns,
          labels,
          latestReturn: returns[returns.length - 1] ?? 0,
        };
      });
  }, [assets, selectedSymbols, horizon]);

  const { minRet, maxRet, pointCount } = useMemo(() => {
    let min = 0;
    let max = 0;
    let count = 0;
    normalizedSeries.forEach((s) => {
      count = Math.max(count, s.returns.length);
      s.returns.forEach((r) => {
        min = Math.min(min, r);
        max = Math.max(max, r);
      });
    });
    const pad = Math.max(2, (max - min) * 0.12);
    return {
      minRet: min - pad,
      maxRet: max + pad,
      pointCount: count || 1,
    };
  }, [normalizedSeries]);

  const svgW = 860;
  const svgH = 300;
  const padL = 52;
  const padR = 20;
  const padT = 16;
  const padB = 26;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const yFromRet = (r: number) => {
    const ratio = (r - minRet) / (maxRet - minRet || 1);
    return padT + plotH - ratio * plotH;
  };

  const xFromIdx = (i: number) => {
    return padL + (i / Math.max(1, pointCount - 1)) * plotW;
  };

  const activeIdx = hoverIdx !== null ? hoverIdx : pointCount - 1;

  // Depth Curve for selected depthSymbol
  const depthAsset = useMemo(
    () => assets.find((a) => a.symbol === depthSymbol) ?? assets[0],
    [assets, depthSymbol]
  );
  const depthBook = useMemo(() => generateOrderBook(depthAsset.price, 14), [depthAsset.price]);

  const maxDepthTotal = useMemo(() => {
    const maxAsk = depthBook.asks[0]?.total ?? 1;
    const maxBid = depthBook.bids[depthBook.bids.length - 1]?.total ?? 1;
    return Math.max(maxAsk, maxBid, 1);
  }, [depthBook]);

  // Category distribution
  const categoryStats = useMemo(() => {
    const totals = new Map<string, number>();
    let grand = 0;
    assets.forEach((a) => {
      totals.set(a.category, (totals.get(a.category) ?? 0) + a.marketCap);
      grand += a.marketCap;
    });
    const palette: Record<string, string> = {
      'Layer 1': '#3B82F6',
      Payments: '#94A3B8',
      DeFi: '#10B981',
      'Layer 2': '#F59E0B',
    };
    return Array.from(totals.entries())
      .map(([cat, cap]) => ({
        category: cat,
        cap,
        share: grand > 0 ? (cap / grand) * 100 : 0,
        color: palette[cat] ?? '#64748B',
      }))
      .sort((a, b) => b.cap - a.cap);
  }, [assets]);

  const maxOi = useMemo(
    () => Math.max(...assets.map((a) => a.openInterest), 1),
    [assets]
  );

  return (
    <div className="space-y-6 sm:space-y-8 pb-12 sm:pb-16 pt-2 sm:pt-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Market Analytics & Graphs
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Compare relative asset returns, inspect perpetual order book liquidity depth, and track open interest distribution.
          </p>
        </div>
      </div>

      {/* 1. Multi-Asset Normalized Performance Chart */}
      <section className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              Normalized Performance Comparison (%)
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#848E9C]">
              Relative cumulative return from start of selected window
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full pb-0.5 sm:pb-0">
              {assets.slice(0, 6).map((a) => {
                const active = selectedSymbols.includes(a.symbol);
                return (
                  <button
                    key={a.symbol}
                    type="button"
                    onClick={() => toggleSymbol(a.symbol)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 sm:py-1 rounded-lg text-xs font-mono font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-slate-900 dark:bg-[#2B3139] text-white border-transparent'
                        : 'border-slate-200 dark:border-[#2B3139] text-slate-500 dark:text-[#848E9C] hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <CoinIcon symbol={a.symbol} size={16} />
                    <span>{a.symbol}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#0B0E11] p-1 rounded-lg border border-slate-200 dark:border-[#2B3139]">
              {(['7D', '30D', '90D'] as Horizon[]).map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setHorizon(h)}
                  className={`px-2.5 py-1.5 sm:py-1 text-xs font-mono font-semibold rounded-md cursor-pointer ${
                    horizon === h
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {h}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Active Readout */}
        <div className="flex flex-wrap items-center gap-5 text-xs font-mono tabular-nums py-1">
          <span className="text-slate-500 dark:text-slate-400">
            {normalizedSeries[0]?.labels[activeIdx] ?? ''}
          </span>
          {normalizedSeries.map((s) => {
            const val = s.returns[activeIdx] ?? 0;
            return (
              <div key={s.asset.symbol} className="flex items-center gap-1.5">
                <CoinIcon symbol={s.asset.symbol} size={14} />
                <span
                  className="w-2.5 h-0.5 inline-block"
                  style={{ backgroundColor: s.asset.color }}
                />
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {s.asset.symbol}
                </span>
                <span className={val >= 0 ? 'text-emerald-500' : 'text-rose-500'}>
                  {val >= 0 ? '+' : ''}
                  {val.toFixed(2)}%
                </span>
              </div>
            );
          })}
        </div>

        {/* SVG Chart */}
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="w-full h-auto block cursor-crosshair touch-pan-y"
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((e.clientX - rect.left) / rect.width) * svgW;
            const clamped = Math.max(padL, Math.min(padL + plotW, relX));
            const idx = Math.round(((clamped - padL) / plotW) * (pointCount - 1));
            setHoverIdx(Math.max(0, Math.min(pointCount - 1, idx)));
          }}
          onTouchStart={(e) => {
            const touch = e.touches[0];
            if (!touch) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((touch.clientX - rect.left) / rect.width) * svgW;
            const clamped = Math.max(padL, Math.min(padL + plotW, relX));
            const idx = Math.round(((clamped - padL) / plotW) * (pointCount - 1));
            setHoverIdx(Math.max(0, Math.min(pointCount - 1, idx)));
          }}
          onTouchMove={(e) => {
            const touch = e.touches[0];
            if (!touch) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const relX = ((touch.clientX - rect.left) / rect.width) * svgW;
            const clamped = Math.max(padL, Math.min(padL + plotW, relX));
            const idx = Math.round(((clamped - padL) / plotW) * (pointCount - 1));
            setHoverIdx(Math.max(0, Math.min(pointCount - 1, idx)));
          }}
          onTouchEnd={() => setHoverIdx(null)}
          onMouseLeave={() => setHoverIdx(null)}
        >
          {/* Horizontal grid & 0% line */}
          {[0, 0.25, 0.5, 0.75, 1].map((frac, i) => {
            const val = minRet + (maxRet - minRet) * frac;
            const y = yFromRet(val);
            return (
              <g key={i}>
                <line
                  x1={padL}
                  y1={y}
                  x2={padL + plotW}
                  y2={y}
                  stroke="currentColor"
                  className="text-slate-200 dark:text-white/6"
                  strokeDasharray="3 3"
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-500 dark:fill-slate-400 text-[12px] sm:text-[10px] font-mono tabular-nums"
                >
                  {val >= 0 ? '+' : ''}
                  {val.toFixed(1)}%
                </text>
              </g>
            );
          })}

          {minRet < 0 && maxRet > 0 && (
            <line
              x1={padL}
              y1={yFromRet(0)}
              x2={padL + plotW}
              y2={yFromRet(0)}
              stroke="currentColor"
              className="text-slate-400 dark:text-white/20"
              strokeWidth={1}
            />
          )}

          {/* Lines */}
          {normalizedSeries.map((s) => {
            const path = s.returns
              .map((r, i) => `${i === 0 ? 'M' : 'L'} ${xFromIdx(i).toFixed(1)} ${yFromRet(r).toFixed(1)}`)
              .join(' ');
            return (
              <path
                key={s.asset.symbol}
                d={path}
                fill="none"
                stroke={s.asset.color}
                strokeWidth={2.2}
                strokeLinejoin="round"
              />
            );
          })}

          {/* Crosshair */}
          {hoverIdx !== null && (
            <g pointerEvents="none">
              <line
                x1={xFromIdx(activeIdx)}
                y1={padT}
                x2={xFromIdx(activeIdx)}
                y2={svgH - padB}
                stroke="currentColor"
                className="text-slate-400 dark:text-slate-500"
                strokeDasharray="3 3"
              />
              {normalizedSeries.map((s) => (
                <circle
                  key={s.asset.symbol}
                  cx={xFromIdx(activeIdx)}
                  cy={yFromRet(s.returns[activeIdx] ?? 0)}
                  r={4}
                  fill={s.asset.color}
                  stroke="#0B0E11"
                  strokeWidth={1.5}
                />
              ))}
            </g>
          )}
        </svg>
      </section>

      {/* 2. Depth Curve + Open Interest Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
        {/* Market Depth Chart */}
        <section className="lg:col-span-7 bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                Order Book Liquidity Depth
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#848E9C]">
                Cumulative bid vs ask depth around {formatPrice(depthAsset.price)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <CoinIcon symbol={depthAsset.symbol} size={22} />
              <select
                value={depthSymbol}
                onChange={(e) => setDepthSymbol(e.target.value)}
                className="bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] rounded-lg px-3 min-h-[38px] text-xs font-mono font-semibold text-slate-900 dark:text-white cursor-pointer"
              >
                {assets.map((a) => (
                  <option key={a.symbol} value={a.symbol}>
                    {a.symbol}-PERP
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => onTradeAsset(depthAsset.symbol)}
                className="px-3.5 min-h-[38px] rounded-lg bg-[#F0B90B] text-[#0B0E11] text-xs font-bold hover:bg-[#FCD535] cursor-pointer"
              >
                Trade
              </button>
            </div>
          </div>

          <svg viewBox="0 0 600 230" className="w-full h-auto block">
            {(() => {
              const bidsAsc = [...depthBook.bids].reverse(); // low price -> mid
              const asksAsc = [...depthBook.asks].reverse(); // mid -> high price
              const w = 600;
              const h = 200;
              const half = w / 2;

              const bidPts = bidsAsc.map((b, i) => {
                const x = (i / Math.max(1, bidsAsc.length - 1)) * (half - 8);
                const y = h - (b.total / maxDepthTotal) * (h - 20);
                return `${x.toFixed(1)},${y.toFixed(1)}`;
              });
              const bidArea = `M 0,${h} L ${bidPts.join(' L ')} L ${half - 8},${h} Z`;
              const bidLine = `M ${bidPts.join(' L ')}`;

              const askPts = asksAsc.map((a, i) => {
                const x = half + 8 + (i / Math.max(1, asksAsc.length - 1)) * (half - 8);
                const y = h - (a.total / maxDepthTotal) * (h - 20);
                return `${x.toFixed(1)},${y.toFixed(1)}`;
              });
              const askArea = `M ${half + 8},${h} L ${askPts.join(' L ')} L ${w},${h} Z`;
              const askLine = `M ${askPts.join(' L ')}`;

              return (
                <>
                  <path d={bidArea} fill="rgba(16, 185, 129, 0.2)" />
                  <path d={bidLine} fill="none" stroke="#10B981" strokeWidth={2} />
                  <path d={askArea} fill="rgba(239, 68, 68, 0.2)" />
                  <path d={askLine} fill="none" stroke="#EF4444" strokeWidth={2} />
                  <line
                    x1={half}
                    y1={10}
                    x2={half}
                    y2={h}
                    stroke="currentColor"
                    className="text-slate-300 dark:text-white/15"
                    strokeDasharray="3 3"
                  />
                  <text
                    x={half}
                    y={220}
                    textAnchor="middle"
                    className="fill-slate-600 dark:fill-slate-300 text-[12px] sm:text-[11px] font-mono tabular-nums"
                  >
                    Mid {formatPrice(depthAsset.price)}
                  </text>
                  <text
                    x={10}
                    y={220}
                    className="fill-emerald-600 dark:fill-emerald-400 text-[12px] sm:text-[11px] font-mono tabular-nums"
                  >
                    Bid Depth ({bidsAsc[0]?.total.toFixed(1)} {depthAsset.symbol})
                  </text>
                  <text
                    x={w - 10}
                    y={220}
                    textAnchor="end"
                    className="fill-rose-600 dark:fill-rose-400 text-[12px] sm:text-[11px] font-mono tabular-nums"
                  >
                    Ask Depth ({asksAsc[asksAsc.length - 1]?.total.toFixed(1)} {depthAsset.symbol})
                  </text>
                </>
              );
            })()}
          </svg>
        </section>

        {/* Open Interest & Funding Bar Breakdown */}
        <section className="lg:col-span-5 bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-4 sm:p-6 space-y-4">
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              Open Interest & Funding Rates
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#848E9C]">
              Top perpetual contracts ranked by active notional open interest
            </p>
          </div>

          <div className="space-y-3">
            {[...assets]
              .sort((a, b) => b.openInterest - a.openInterest)
              .slice(0, 6)
              .map((a) => {
                const widthPct = Math.max(6, (a.openInterest / maxOi) * 100);
                return (
                  <div key={a.symbol} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                      <span className="inline-flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                        <CoinIcon symbol={a.symbol} size={18} />
                        {a.symbol}-PERP
                      </span>
                      <div className="flex items-center gap-3">
                        <span className="text-emerald-600 dark:text-[#0ECB81]">
                          +{a.fundingRate.toFixed(4)}%
                        </span>
                        <span className="text-slate-700 dark:text-slate-300 font-medium">
                          {formatCompactUsd(a.openInterest)}
                        </span>
                      </div>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-white/6 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${widthPct}%`, backgroundColor: a.color }}
                      />
                    </div>
                  </div>
                );
              })}
          </div>
        </section>
      </div>

      {/* 3. Sector Market Cap Distribution */}
      <section className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Sector Capitalization Share
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Distribution of tracked market capitalization by protocol layer
            </p>
          </div>
        </div>

        <div className="h-4 w-full rounded-lg overflow-hidden flex bg-slate-100 dark:bg-white/5">
          {categoryStats.map((c) => (
            <div
              key={c.category}
              style={{ width: `${c.share}%`, backgroundColor: c.color }}
              title={`${c.category}: ${c.share.toFixed(1)}%`}
            />
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2">
          {categoryStats.map((c) => (
            <div key={c.category} className="flex items-center justify-between text-xs font-mono tabular-nums">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: c.color }} />
                <span className="font-sans font-medium text-slate-700 dark:text-slate-300">
                  {c.category}
                </span>
              </div>
              <span className="font-semibold text-slate-900 dark:text-white">
                {c.share.toFixed(1)}%
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
