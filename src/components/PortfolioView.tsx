import { useMemo, useState, useId } from 'react';
import { ArrowDownUp } from 'lucide-react';
import { formatPrice } from '../data/marketEngine';
import {
  ActiveStake,
  FuturesPosition,
  HoldingsMap,
  MarketAsset,
  TradeHistoryEntry,
} from '../types/crypto';
import { CoinIcon } from './CoinIcon';

interface PortfolioViewProps {
  assets: MarketAsset[];
  holdings: HoldingsMap;
  positions: FuturesPosition[];
  activeStakes: ActiveStake[];
  history: TradeHistoryEntry[];
  onExecuteSwap: (fromSym: string, toSym: string, amountFrom: number) => void;
  onUnstake: (stakeId: string) => void;
  onTradeAsset: (symbol: string) => void;
}

export function PortfolioView({
  assets,
  holdings,
  positions,
  activeStakes,
  history,
  onExecuteSwap,
  onUnstake,
  onTradeAsset,
}: PortfolioViewProps) {
  const [swapFrom, setSwapFrom] = useState('USDT');
  const [swapTo, setSwapTo] = useState('BTC');
  const [swapAmount, setSwapAmount] = useState('2500');
  const [swapNotice, setSwapNotice] = useState<string | null>(null);
  const [equityRange, setEquityRange] = useState<'7D' | '30D' | '90D'>('30D');
  const eqGradId = useId();

  const priceOf = (sym: string): number => {
    if (sym === 'USDT' || sym === 'USDC') return 1;
    return assets.find((a) => a.symbol === sym)?.price ?? 0;
  };

  const spotSummary = useMemo(() => {
    const entries = Object.entries(holdings)
      .filter(([, amt]) => amt > 0.000001)
      .map(([symbol, amount]) => {
        const unitPrice = priceOf(symbol);
        const usdValue = amount * unitPrice;
        const assetMeta = assets.find((a) => a.symbol === symbol);
        return {
          symbol,
          name:
            symbol === 'USDT'
              ? 'Tether USD'
              : symbol === 'USDC'
              ? 'USD Coin'
              : assetMeta?.name ?? symbol,
          amount,
          unitPrice,
          usdValue,
          change24h: assetMeta?.change24h ?? 0,
          color:
            symbol === 'USDT'
              ? '#10B981'
              : symbol === 'USDC'
              ? '#2563EB'
              : assetMeta?.color ?? '#64748B',
        };
      })
      .sort((a, b) => b.usdValue - a.usdValue);

    const spotTotal = entries.reduce((sum, e) => sum + e.usdValue, 0);
    return { entries, spotTotal };
  }, [holdings, assets]);

  const futuresSummary = useMemo(() => {
    let lockedMargin = 0;
    let unrealizedPnl = 0;
    positions.forEach((pos) => {
      lockedMargin += pos.margin;
      const mark = priceOf(pos.symbol);
      unrealizedPnl +=
        pos.side === 'long'
          ? (mark - pos.entryPrice) * pos.sizeAsset
          : (pos.entryPrice - mark) * pos.sizeAsset;
    });
    return { lockedMargin, unrealizedPnl };
  }, [positions, assets]);

  const stakedUsd = useMemo(
    () => activeStakes.reduce((sum, s) => sum + s.amount * priceOf(s.symbol), 0),
    [activeStakes, assets]
  );

  const totalEquity =
    spotSummary.spotTotal + futuresSummary.lockedMargin + futuresSummary.unrealizedPnl + stakedUsd;

  // Equity curve series anchored to totalEquity
  const equitySeries = useMemo(() => {
    const len = equityRange === '7D' ? 14 : equityRange === '30D' ? 30 : 45;
    const pts: { label: string; value: number }[] = [];
    const startFactor = equityRange === '7D' ? 0.94 : equityRange === '30D' ? 0.86 : 0.74;
    for (let i = 0; i < len; i++) {
      const progress = i / (len - 1);
      const wave = Math.sin(i * 0.55) * 0.018 + Math.cos(i * 0.3) * 0.012;
      const factor = startFactor + (1 - startFactor) * progress + wave * (1 - progress);
      const val = i === len - 1 ? totalEquity : totalEquity * factor;
      const d = new Date(Date.now() - (len - 1 - i) * 86400000);
      pts.push({
        label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        value: Math.max(0, val),
      });
    }
    return pts;
  }, [totalEquity, equityRange]);

  const swappableSymbols = ['USDT', 'USDC', ...assets.map((a) => a.symbol)];
  const parsedSwap = Math.max(0, Number(swapAmount) || 0);
  const fromPrice = priceOf(swapFrom);
  const toPrice = priceOf(swapTo);
  const rawToAmount = toPrice > 0 ? (parsedSwap * fromPrice) / toPrice : 0;
  const receivedAfterFee = rawToAmount * 0.9995;

  const handleSwapSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (swapFrom === swapTo) {
      setSwapNotice('Select two different assets to swap.');
      return;
    }
    if (parsedSwap <= 0) {
      setSwapNotice('Enter a valid amount to convert.');
      return;
    }
    const bal = holdings[swapFrom] ?? 0;
    if (parsedSwap > bal) {
      setSwapNotice(`Insufficient ${swapFrom} balance.`);
      return;
    }
    onExecuteSwap(swapFrom, swapTo, parsedSwap);
    setSwapNotice(
      `Converted ${parsedSwap} ${swapFrom} into ${receivedAfterFee.toFixed(5)} ${swapTo}.`
    );
    setTimeout(() => setSwapNotice(null), 3500);
  };

  return (
    <div className="space-y-6 sm:space-y-8 pb-12 sm:pb-16 pt-2 sm:pt-4">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          Portfolio & Instant Convert
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
          Track net account equity across spot holdings, perpetual margin, and active staking vaults.
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-xl p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Total Account Equity</div>
          <div className="mt-1.5 sm:mt-2 font-mono text-lg sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums truncate">
            {formatPrice(totalEquity)}
          </div>
          <div className="mt-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
            Spot + Futures + Staked
          </div>
        </div>

        <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-xl p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Available USDT</div>
          <div className="mt-1.5 sm:mt-2 font-mono text-lg sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums truncate">
            {formatPrice(holdings['USDT'] ?? 0)}
          </div>
          <div className="mt-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
            Ready for futures
          </div>
        </div>

        <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-xl p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Futures Unrealized</div>
          <div
            className={`mt-1.5 sm:mt-2 font-mono text-lg sm:text-2xl font-bold tabular-nums truncate ${
              futuresSummary.unrealizedPnl >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {futuresSummary.unrealizedPnl >= 0 ? '+' : '-'}$
            {Math.abs(futuresSummary.unrealizedPnl).toFixed(2)}
          </div>
          <div className="mt-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
            Margin: ${futuresSummary.lockedMargin.toFixed(0)}
          </div>
        </div>

        <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-xl p-4 sm:p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Staked Principal</div>
          <div className="mt-1.5 sm:mt-2 font-mono text-lg sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums truncate">
            {formatPrice(stakedUsd)}
          </div>
          <div className="mt-1 text-[11px] sm:text-xs text-emerald-600 dark:text-emerald-400">
            {activeStakes.length} active vault{activeStakes.length === 1 ? '' : 's'}
          </div>
        </div>
      </div>

      {/* Equity Curve + Instant Swap Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch">
        {/* Equity Graph */}
        <div className="lg:col-span-7 bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-4 sm:p-6 flex flex-col justify-between space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                Historical Equity Curve
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Estimated portfolio valuation across selected window
              </p>
            </div>
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#0B0E11] p-1 rounded-lg border border-slate-200 dark:border-[#2B3139]">
              {(['7D', '30D', '90D'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setEquityRange(r)}
                  className={`px-2.5 py-1.5 sm:py-1 text-xs font-mono font-semibold rounded-md cursor-pointer ${
                    equityRange === r
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <svg viewBox="0 0 640 210" className="w-full h-auto block">
            <defs>
              <linearGradient id={eqGradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10B981" stopOpacity="0.26" />
                <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
              </linearGradient>
            </defs>
            {(() => {
              const vals = equitySeries.map((p) => p.value);
              const min = Math.min(...vals) * 0.98;
              const max = Math.max(...vals) * 1.02 || 1;
              const w = 640;
              const h = 185;
              const pts = equitySeries.map((p, i) => {
                const x = (i / Math.max(1, equitySeries.length - 1)) * w;
                const y = h - ((p.value - min) / (max - min)) * (h - 20) - 10;
                return `${x.toFixed(1)},${y.toFixed(1)}`;
              });
              const area = `M 0,${h} L ${pts.join(' L ')} L ${w},${h} Z`;
              const line = `M ${pts.join(' L ')}`;
              return (
                <>
                  <path d={area} fill={`url(#${eqGradId})`} />
                  <path d={line} fill="none" stroke="#10B981" strokeWidth={2.2} />
                  <text
                    x={4}
                    y={202}
                    className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
                  >
                    {equitySeries[0]?.label}
                  </text>
                  <text
                    x={w - 4}
                    y={202}
                    textAnchor="end"
                    className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
                  >
                    {equitySeries[equitySeries.length - 1]?.label} · {formatPrice(totalEquity)}
                  </text>
                </>
              );
            })()}
          </svg>

          {/* Allocation Bar */}
          <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-[#2B3139]">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Spot Asset Allocation
            </div>
            <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-slate-100 dark:bg-white/6">
              {spotSummary.entries.map((e) => {
                const share = spotSummary.spotTotal > 0 ? (e.usdValue / spotSummary.spotTotal) * 100 : 0;
                return (
                  <div
                    key={e.symbol}
                    style={{ width: `${share}%`, backgroundColor: e.color }}
                    title={`${e.symbol}: ${share.toFixed(1)}%`}
                  />
                );
              })}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-mono tabular-nums">
              {spotSummary.entries.slice(0, 5).map((e) => {
                const share = spotSummary.spotTotal > 0 ? (e.usdValue / spotSummary.spotTotal) * 100 : 0;
                return (
                  <span key={e.symbol} className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: e.color }} />
                    {e.symbol} {share.toFixed(1)}%
                  </span>
                );
              })}
            </div>
          </div>
        </div>

        {/* Instant Swap Widget */}
        <form
          onSubmit={handleSwapSubmit}
          className="lg:col-span-5 bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-4 sm:p-6 flex flex-col justify-between space-y-4"
        >
          <div className="space-y-4">
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                Instant Spot Convert
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Zero slippage institutional quote · 0.05% conversion fee
              </p>
            </div>

            <div className="bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Pay With</span>
                <span className="font-mono tabular-nums">
                  Bal: {(holdings[swapFrom] ?? 0).toLocaleString('en-US', { maximumFractionDigits: 4 })}{' '}
                  {swapFrom}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  step="any"
                  value={swapAmount}
                  onChange={(e) => setSwapAmount(e.target.value)}
                  className="w-full min-w-0 bg-transparent font-mono text-xl font-bold text-slate-900 dark:text-white focus:outline-none"
                />
                <div className="flex items-center gap-2 shrink-0">
                  <CoinIcon symbol={swapFrom} size={22} />
                  <select
                    value={swapFrom}
                    onChange={(e) => setSwapFrom(e.target.value)}
                    className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-[#2B3139] rounded-lg px-3 min-h-[38px] font-mono text-sm font-semibold text-slate-900 dark:text-white cursor-pointer"
                  >
                    {swappableSymbols.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="flex justify-center -my-1">
              <button
                type="button"
                onClick={() => {
                  setSwapFrom(swapTo);
                  setSwapTo(swapFrom);
                }}
                aria-label="Swap conversion direction"
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-[#2B3139] bg-white dark:bg-[#181A20] text-slate-600 dark:text-slate-300 hover:text-[#F0B90B] transition-colors cursor-pointer"
              >
                <ArrowDownUp className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Receive Estimated</span>
                <span className="font-mono tabular-nums">
                  Bal: {(holdings[swapTo] ?? 0).toLocaleString('en-US', { maximumFractionDigits: 4 })}{' '}
                  {swapTo}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-full min-w-0 font-mono text-xl font-bold text-slate-900 dark:text-white tabular-nums truncate">
                  {receivedAfterFee.toLocaleString('en-US', { maximumFractionDigits: 5 })}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <CoinIcon symbol={swapTo} size={22} />
                  <select
                    value={swapTo}
                    onChange={(e) => setSwapTo(e.target.value)}
                    className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-[#2B3139] rounded-lg px-3 min-h-[38px] font-mono text-sm font-semibold text-slate-900 dark:text-white cursor-pointer"
                  >
                    {swappableSymbols.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="text-xs font-mono text-slate-500 dark:text-slate-400 flex justify-between tabular-nums">
              <span>Rate</span>
              <span>
                1 {swapFrom} ≈ {(toPrice > 0 ? fromPrice / toPrice : 0).toFixed(5)} {swapTo}
              </span>
            </div>
          </div>

          <div className="space-y-3">
            {swapNotice && (
              <div className="text-xs font-medium text-amber-700 dark:text-[#F0B90B] bg-[#F0B90B]/10 border border-[#F0B90B]/25 rounded-lg px-3 py-2">
                {swapNotice}
              </div>
            )}
            <button
              type="submit"
              className="w-full min-h-[46px] rounded-lg bg-[#F0B90B] hover:bg-[#FCD535] text-[#0B0E11] text-sm font-bold transition-colors cursor-pointer"
            >
              Convert {swapFrom} to {swapTo}
            </button>
          </div>
        </form>
      </div>

      {/* Holdings & Active Staking */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-[#2B3139]">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Spot Balances
            </h2>
          </div>

          {/* Mobile Spot Balance Tap-List (< sm) */}
          <div className="sm:hidden divide-y divide-slate-200/70 dark:divide-white/6">
            {spotSummary.entries.map((item) => (
              <div key={`m-${item.symbol}`} className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <CoinIcon symbol={item.symbol} size={28} />
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-slate-900 dark:text-white">{item.symbol}</div>
                    <div className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                      {item.amount.toLocaleString('en-US', { maximumFractionDigits: 4 })} · {formatPrice(item.unitPrice)}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      {formatPrice(item.usdValue)}
                    </div>
                    {item.symbol !== 'USDT' && item.symbol !== 'USDC' ? (
                      <button
                        type="button"
                        onClick={() => onTradeAsset(item.symbol)}
                        className="text-xs font-sans font-semibold text-amber-600 dark:text-[#F0B90B] hover:underline cursor-pointer"
                      >
                        Trade
                      </button>
                    ) : (
                      <span className="text-[11px] font-sans text-slate-400">Margin</span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Spot Balances Table (>= sm) */}
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm font-mono tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#2B3139] text-slate-500 dark:text-slate-400 font-sans text-xs">
                  <th className="py-2.5 px-5">Asset</th>
                  <th className="py-2.5 px-3 text-right">Balance</th>
                  <th className="py-2.5 px-3 text-right">Price</th>
                  <th className="py-2.5 px-3 text-right">Value</th>
                  <th className="py-2.5 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-white/6">
                {spotSummary.entries.map((item) => (
                  <tr key={item.symbol}>
                    <td className="py-3 px-5 font-sans">
                      <div className="flex items-center gap-3">
                        <CoinIcon symbol={item.symbol} size={28} />
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white">{item.symbol}</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">{item.name}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right text-slate-800 dark:text-slate-200">
                      {item.amount.toLocaleString('en-US', { maximumFractionDigits: 4 })}
                    </td>
                    <td className="py-3 px-3 text-right text-slate-600 dark:text-slate-400">
                      {formatPrice(item.unitPrice)}
                    </td>
                    <td className="py-3 px-3 text-right font-semibold text-slate-900 dark:text-white">
                      {formatPrice(item.usdValue)}
                    </td>
                    <td className="py-3 px-5 text-right font-sans">
                      {item.symbol !== 'USDT' && item.symbol !== 'USDC' ? (
                        <button
                          type="button"
                          onClick={() => onTradeAsset(item.symbol)}
                          className="text-xs font-semibold text-amber-600 dark:text-[#F0B90B] hover:underline cursor-pointer"
                        >
                          Trade
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">Margin</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Active Staking & Recent Activity */}
        <div className="lg:col-span-5 bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-[#2B3139]">
            <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Active Staking Positions ({activeStakes.length})
            </h2>
          </div>

          <div className="p-5 space-y-3 flex-1">
            {activeStakes.length === 0 ? (
              <div className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                No active stakes. Visit Plans & Yield to stake assets for up to 8.9% APY.
              </div>
            ) : (
              activeStakes.map((st) => (
                <div
                  key={st.id}
                  className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200/70 dark:border-white/6 last:border-0 last:pb-0 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <CoinIcon symbol={st.symbol} size={24} />
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white font-mono tabular-nums">
                        {st.amount} {st.symbol}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                        {st.lockTerm} · {st.apy.toFixed(1)}% APY
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-slate-900 dark:text-white font-semibold">
                        {formatPrice(st.amount * priceOf(st.symbol))}
                      </div>
                      <div className="text-emerald-600 dark:text-emerald-400">Earning</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onUnstake(st.id)}
                      className="px-2.5 py-1 rounded bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 text-slate-800 dark:text-slate-200 font-semibold cursor-pointer"
                    >
                      Redeem
                    </button>
                  </div>
                </div>
              ))
            )}

            {history.length > 0 && (
              <div className="pt-3 border-t border-slate-200 dark:border-[#2B3139]">
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                  Latest Activity
                </div>
                <div className="space-y-1.5 text-xs font-mono tabular-nums">
                  {history.slice(0, 4).map((h) => (
                    <div key={h.id} className="flex justify-between text-slate-600 dark:text-slate-300">
                      <span className="truncate max-w-[60%] font-sans">{h.action}</span>
                      <span>{h.amountLabel}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
