import { useEffect, useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Calculator, Check, X } from 'lucide-react';
import {
  formatCompactUsd,
  formatPrice,
  generateOrderBook,
  generateRecentTrades,
} from '../data/marketEngine';
import {
  FuturesOrder,
  FuturesPosition,
  MarketAsset,
  MembershipPlan,
  Timeframe,
  TradeHistoryEntry,
} from '../types/crypto';
import { PriceChart } from './PriceChart';
import { CoinIcon } from './CoinIcon';

interface FuturesTerminalProps {
  assets: MarketAsset[];
  selectedSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  availableUsdt: number;
  activePlan: MembershipPlan;
  positions: FuturesPosition[];
  openOrders: FuturesOrder[];
  history: TradeHistoryEntry[];
  onPlaceOrder: (payload: {
    symbol: string;
    side: 'long' | 'short';
    type: 'market' | 'limit';
    limitPrice: number;
    sizeAsset: number;
    leverage: number;
    margin: number;
    takeProfit?: number;
    stopLoss?: number;
  }) => void;
  onClosePosition: (positionId: string) => void;
  onCancelOrder: (orderId: string) => void;
  onFillOrderNow: (orderId: string) => void;
  futuresMatchingEnabled?: boolean;
}

export function FuturesTerminal({
  assets,
  selectedSymbol,
  onSelectSymbol,
  availableUsdt,
  activePlan,
  positions,
  openOrders,
  history,
  onPlaceOrder,
  onClosePosition,
  onCancelOrder,
  onFillOrderNow,
  futuresMatchingEnabled = true,
}: FuturesTerminalProps) {
  const asset = useMemo(
    () => assets.find((a) => a.symbol === selectedSymbol) ?? assets[0],
    [assets, selectedSymbol]
  );

  const [timeframe, setTimeframe] = useState<Timeframe>('15m');
  const [mobilePanel, setMobilePanel] = useState<'ticket' | 'book'>('ticket');
  const [bookTab, setBookTab] = useState<'book' | 'trades'>('book');
  const [bottomTab, setBottomTab] = useState<'positions' | 'orders' | 'history' | 'calculator'>(
    'positions'
  );

  // Order ticket state
  const [side, setSide] = useState<'long' | 'short'>('long');
  const [orderType, setOrderType] = useState<'market' | 'limit'>('market');
  const [limitPriceInput, setLimitPriceInput] = useState<string>(asset.price.toFixed(2));
  const [marginInput, setMarginInput] = useState<string>('500');
  const [leverage, setLeverage] = useState<number>(Math.min(10, activePlan.maxLeverage));
  const [tpInput, setTpInput] = useState<string>('');
  const [slInput, setSlInput] = useState<string>('');
  const [feedback, setFeedback] = useState<string | null>(null);

  // Calculator state
  const [calcSide, setCalcSide] = useState<'long' | 'short'>('long');
  const [calcEntry, setCalcEntry] = useState<string>(asset.price.toFixed(2));
  const [calcExit, setCalcExit] = useState<string>((asset.price * 1.05).toFixed(2));
  const [calcMargin, setCalcMargin] = useState<string>('1000');
  const [calcLev, setCalcLev] = useState<number>(10);

  // Funding countdown
  const [countdownSec, setCountdownSec] = useState(14280);
  useEffect(() => {
    const timer = setInterval(() => {
      setCountdownSec((s) => (s <= 1 ? 28800 : s - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Keep limit price synced when switching contract
  useEffect(() => {
    setLimitPriceInput(asset.price >= 10 ? asset.price.toFixed(2) : asset.price.toFixed(4));
    setCalcEntry(asset.price >= 10 ? asset.price.toFixed(2) : asset.price.toFixed(4));
    setCalcExit(
      asset.price >= 10 ? (asset.price * 1.05).toFixed(2) : (asset.price * 1.05).toFixed(4)
    );
    setLeverage((prev) => Math.min(prev, Math.min(asset.maxLeverage, activePlan.maxLeverage)));
  }, [asset.symbol, activePlan.maxLeverage, asset.maxLeverage]);

  const maxAllowedLev = Math.min(asset.maxLeverage, activePlan.maxLeverage);

  const orderBook = useMemo(() => generateOrderBook(asset.price, 9), [asset.price]);
  const recentTrades = useMemo(() => generateRecentTrades(asset.price, 16), [asset.price]);

  const maxBookTotal = useMemo(() => {
    const maxAsk = orderBook.asks[0]?.total ?? 1;
    const maxBid = orderBook.bids[orderBook.bids.length - 1]?.total ?? 1;
    return Math.max(maxAsk, maxBid, 1);
  }, [orderBook]);

  const parsedMargin = Math.max(0, Number(marginInput) || 0);
  const execPrice =
    orderType === 'market' ? asset.price : Math.max(0.0001, Number(limitPriceInput) || asset.price);
  const notionalUsd = parsedMargin * leverage;
  const sizeAsset = execPrice > 0 ? notionalUsd / execPrice : 0;
  const feeBps = orderType === 'market' ? activePlan.takerFeeBps : activePlan.makerFeeBps;
  const estFee = notionalUsd * (feeBps / 10000);
  const maintMarginRate = 0.005;
  const estLiqPrice =
    side === 'long'
      ? Math.max(0, execPrice * (1 - 1 / leverage + maintMarginRate))
      : execPrice * (1 + 1 / leverage - maintMarginRate);

  const handleSubmitOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!futuresMatchingEnabled) {
      setFeedback('Perpetual futures matching is paused by Exchange Admin.');
      return;
    }
    if (asset.marketStatus === 'halted') {
      setFeedback(`${asset.symbol}-PERP trading is temporarily halted by Risk Desk.`);
      return;
    }
    if (asset.marketStatus === 'post_only' && orderType === 'market') {
      setFeedback(`${asset.symbol}-PERP is in Post-Only mode. Switch to Limit order.`);
      return;
    }
    if (parsedMargin <= 0) {
      setFeedback('Enter a positive margin amount.');
      return;
    }
    if (parsedMargin > availableUsdt) {
      setFeedback('Insufficient available USDT margin.');
      return;
    }
    onPlaceOrder({
      symbol: asset.symbol,
      side,
      type: orderType,
      limitPrice: execPrice,
      sizeAsset,
      leverage,
      margin: parsedMargin,
      takeProfit: tpInput ? Number(tpInput) : undefined,
      stopLoss: slInput ? Number(slInput) : undefined,
    });
    setFeedback(
      `${orderType === 'market' ? 'Opened' : 'Placed limit'} ${side.toUpperCase()} ${
        asset.symbol
      }-PERP (${leverage}x)`
    );
    setTimeout(() => setFeedback(null), 3200);
  };

  const formatCountdown = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(
      2,
      '0'
    )}`;
  };

  // Calculator math
  const cEntry = Math.max(0.0001, Number(calcEntry) || asset.price);
  const cExit = Math.max(0.0001, Number(calcExit) || asset.price);
  const cMargin = Math.max(0, Number(calcMargin) || 0);
  const cNotional = cMargin * calcLev;
  const cQty = cNotional / cEntry;
  const cPnl = calcSide === 'long' ? (cExit - cEntry) * cQty : (cEntry - cExit) * cQty;
  const cRoe = cMargin > 0 ? (cPnl / cMargin) * 100 : 0;
  const cLiq =
    calcSide === 'long'
      ? Math.max(0, cEntry * (1 - 1 / calcLev + 0.005))
      : cEntry * (1 + 1 / calcLev - 0.005);

  const isUp = asset.change24h >= 0;

  return (
    <div className="space-y-4 pb-12">
      {/* Contract Ticker & Selector Bar */}
      <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-xl p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center justify-between sm:justify-start gap-3 sm:gap-4 flex-wrap">
          <div className="flex items-center gap-2.5 min-w-0">
            <CoinIcon symbol={asset.symbol} size={28} />
            <select
              value={asset.symbol}
              onChange={(e) => onSelectSymbol(e.target.value)}
              aria-label="Select perpetual contract"
              className="bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] rounded-lg px-3 min-h-[40px] max-w-[190px] sm:max-w-none font-mono font-bold text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B] cursor-pointer"
            >
              {assets.map((a) => (
                <option key={a.symbol} value={a.symbol}>
                  {a.symbol}-PERP ({a.name})
                </option>
              ))}
            </select>
          </div>

          <div className="text-right sm:text-left">
            <div className="font-mono text-lg sm:text-xl font-bold text-slate-900 dark:text-white tabular-nums">
              {formatPrice(asset.price)}
            </div>
            <div
              className={`inline-flex items-center gap-0.5 text-xs font-mono font-semibold tabular-nums ${
                isUp ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {isUp ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
              {isUp ? '+' : ''}
              {asset.change24h.toFixed(2)}%
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 sm:gap-x-6 gap-y-2.5 text-xs pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-200 dark:border-[#2B3139]">
          <div>
            <div className="text-slate-500 dark:text-slate-400">24h High / Low</div>
            <div className="font-mono font-medium text-slate-900 dark:text-slate-200 tabular-nums mt-0.5 truncate">
              {formatPrice(asset.high24h)} / {formatPrice(asset.low24h)}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">Funding / Countdown</div>
            <div className="font-mono font-medium text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5 truncate">
              +{asset.fundingRate.toFixed(4)}% · {formatCountdown(countdownSec)}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">24h Volume</div>
            <div className="font-mono font-medium text-slate-900 dark:text-slate-200 tabular-nums mt-0.5">
              {formatCompactUsd(asset.volume24h)}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">Open Interest</div>
            <div className="font-mono font-medium text-slate-900 dark:text-slate-200 tabular-nums mt-0.5">
              {formatCompactUsd(asset.openInterest)}
            </div>
          </div>
        </div>
      </div>

      {/* Main 3-Column Trading Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Chart Area (7 cols) */}
        <div className="lg:col-span-6 xl:col-span-7 bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-xl p-3.5 sm:p-4 flex flex-col justify-between">
          <PriceChart
            asset={asset}
            timeframe={timeframe}
            onTimeframeChange={setTimeframe}
            height={410}
          />
        </div>

        {/* Mobile Panel Switcher (< lg screens) */}
        <div className="lg:hidden grid grid-cols-2 gap-1 bg-slate-100 dark:bg-[#181A20] p-1 rounded-xl border border-slate-200 dark:border-[#2B3139]">
          <button
            type="button"
            onClick={() => setMobilePanel('ticket')}
            className={`min-h-[40px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              mobilePanel === 'ticket'
                ? 'bg-[#F0B90B] text-[#0B0E11]'
                : 'text-slate-600 dark:text-[#848E9C]'
            }`}
          >
            Trade Order Ticket
          </button>
          <button
            type="button"
            onClick={() => setMobilePanel('book')}
            className={`min-h-[40px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              mobilePanel === 'book'
                ? 'bg-[#F0B90B] text-[#0B0E11]'
                : 'text-slate-600 dark:text-[#848E9C]'
            }`}
          >
            Order Book & Trades
          </button>
        </div>

        {/* Order Book & Recent Trades (2.5 / 3 cols) */}
        <div
          className={`lg:col-span-3 xl:col-span-2 bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-xl p-3.5 sm:p-3 flex-col ${
            mobilePanel === 'book' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#0B0E11] p-1 rounded-lg mb-3">
            <button
              type="button"
              onClick={() => setBookTab('book')}
              className={`flex-1 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                bookTab === 'book'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Order Book
            </button>
            <button
              type="button"
              onClick={() => setBookTab('trades')}
              className={`flex-1 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                bookTab === 'trades'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Trades
            </button>
          </div>

          {bookTab === 'book' ? (
            <div className="flex-1 flex flex-col justify-between text-[11px] font-mono tabular-nums">
              <div className="grid grid-cols-3 text-slate-400 pb-1.5 px-1">
                <span>Price</span>
                <span className="text-right">Size</span>
                <span className="text-right">Total</span>
              </div>

              {/* Asks */}
              <div className="space-y-0.5">
                {orderBook.asks.map((lvl, idx) => {
                  const pct = Math.min(100, (lvl.total / maxBookTotal) * 100);
                  return (
                    <button
                      key={`ask-${idx}`}
                      type="button"
                      onClick={() => {
                        setOrderType('limit');
                        setLimitPriceInput(String(lvl.price));
                      }}
                      className="w-full relative grid grid-cols-3 px-1 py-0.5 rounded hover:bg-rose-500/10 text-left cursor-pointer"
                    >
                      <div
                        className="absolute right-0 top-0 bottom-0 bg-rose-500/12 pointer-events-none"
                        style={{ width: `${pct}%` }}
                      />
                      <span className="relative text-rose-500 font-medium">
                        {lvl.price.toLocaleString('en-US', { maximumFractionDigits: 4 })}
                      </span>
                      <span className="relative text-right text-slate-700 dark:text-slate-300">
                        {lvl.size.toFixed(2)}
                      </span>
                      <span className="relative text-right text-slate-500 dark:text-slate-400">
                        {lvl.total.toFixed(1)}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Spread */}
              <div className="my-2 py-1.5 px-2 rounded bg-slate-100 dark:bg-[#0B0E11] flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-900 dark:text-white">
                  {formatPrice(asset.price)}
                </span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                  Spread {orderBook.spreadPct.toFixed(3)}%
                </span>
              </div>

              {/* Bids */}
              <div className="space-y-0.5">
                {orderBook.bids.map((lvl, idx) => {
                  const pct = Math.min(100, (lvl.total / maxBookTotal) * 100);
                  return (
                    <button
                      key={`bid-${idx}`}
                      type="button"
                      onClick={() => {
                        setOrderType('limit');
                        setLimitPriceInput(String(lvl.price));
                      }}
                      className="w-full relative grid grid-cols-3 px-1 py-0.5 rounded hover:bg-emerald-500/10 text-left cursor-pointer"
                    >
                      <div
                        className="absolute right-0 top-0 bottom-0 bg-emerald-500/12 pointer-events-none"
                        style={{ width: `${pct}%` }}
                      />
                      <span className="relative text-emerald-500 font-medium">
                        {lvl.price.toLocaleString('en-US', { maximumFractionDigits: 4 })}
                      </span>
                      <span className="relative text-right text-slate-700 dark:text-slate-300">
                        {lvl.size.toFixed(2)}
                      </span>
                      <span className="relative text-right text-slate-500 dark:text-slate-400">
                        {lvl.total.toFixed(1)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex-1 text-[11px] font-mono tabular-nums space-y-1 overflow-y-auto max-h-[420px]">
              <div className="grid grid-cols-3 text-slate-400 pb-1 px-1">
                <span>Price</span>
                <span className="text-right">Size</span>
                <span className="text-right">Time</span>
              </div>
              {recentTrades.map((tr) => (
                <div key={tr.id} className="grid grid-cols-3 px-1 py-0.5">
                  <span className={tr.side === 'buy' ? 'text-emerald-500' : 'text-rose-500'}>
                    {formatPrice(tr.price)}
                  </span>
                  <span className="text-right text-slate-700 dark:text-slate-300">
                    {tr.size.toFixed(3)}
                  </span>
                  <span className="text-right text-slate-500 dark:text-slate-400">{tr.time}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Order Execution Ticket (3 cols) */}
        <form
          onSubmit={handleSubmitOrder}
          className={`lg:col-span-3 bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-xl p-4 flex-col justify-between space-y-4 ${
            mobilePanel === 'ticket' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="space-y-4">
            {/* Long / Short Switch */}
            <div className="grid grid-cols-2 gap-1.5 bg-slate-100 dark:bg-[#0B0E11] p-1 rounded-lg">
              <button
                type="button"
                onClick={() => setSide('long')}
                className={`min-h-[42px] sm:py-2 sm:min-h-0 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  side === 'long'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Long / Buy
              </button>
              <button
                type="button"
                onClick={() => setSide('short')}
                className={`min-h-[42px] sm:py-2 sm:min-h-0 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  side === 'short'
                    ? 'bg-rose-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Short / Sell
              </button>
            </div>

            {/* Market / Limit Switch */}
            <div className="flex items-center justify-between text-xs border-b border-slate-200 dark:border-[#2B3139] pb-2">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setOrderType('market')}
                  className={`font-semibold pb-1 border-b-2 transition-colors cursor-pointer ${
                    orderType === 'market'
                      ? 'border-[#F0B90B] text-slate-900 dark:text-[#F0B90B]'
                      : 'border-transparent text-slate-500 dark:text-[#848E9C]'
                  }`}
                >
                  Market
                </button>
                <button
                  type="button"
                  onClick={() => setOrderType('limit')}
                  className={`font-semibold pb-1 border-b-2 transition-colors cursor-pointer ${
                    orderType === 'limit'
                      ? 'border-[#F0B90B] text-slate-900 dark:text-[#F0B90B]'
                      : 'border-transparent text-slate-500 dark:text-[#848E9C]'
                  }`}
                >
                  Limit
                </button>
              </div>
              <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                Avail: ${availableUsdt.toLocaleString('en-US', { maximumFractionDigits: 2 })}
              </span>
            </div>

            {/* Price Input */}
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                {orderType === 'market' ? 'Execution Price (Mark)' : 'Limit Price (USDT)'}
              </label>
              {orderType === 'market' ? (
                <div className="w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-sm text-slate-500 dark:text-slate-400 tabular-nums">
                  {formatPrice(asset.price)} · Best Market
                </div>
              ) : (
                <input
                  type="number"
                  step="any"
                  value={limitPriceInput}
                  onChange={(e) => setLimitPriceInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                />
              )}
            </div>

            {/* Margin Input */}
            <div>
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1">
                <span>Margin Collateral (USDT)</span>
                <span className="font-mono tabular-nums">
                  Size: {sizeAsset.toFixed(4)} {asset.symbol}
                </span>
              </div>
              <input
                type="number"
                min="1"
                step="any"
                value={marginInput}
                onChange={(e) => setMarginInput(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
              />
              <div className="grid grid-cols-4 gap-1.5 mt-2">
                {[0.1, 0.25, 0.5, 0.9].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setMarginInput((availableUsdt * pct).toFixed(2))}
                    className="py-1 rounded bg-slate-100 dark:bg-white/6 hover:bg-slate-200 dark:hover:bg-white/12 text-[11px] font-mono text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    {Math.round(pct * 100)}%
                  </button>
                ))}
              </div>
            </div>

            {/* Leverage Slider */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-slate-500 dark:text-slate-400">
                  Leverage (Plan Cap {activePlan.maxLeverage}x)
                </span>
                <span className="font-mono font-bold text-amber-600 dark:text-[#F0B90B] tabular-nums">
                  {leverage}x
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={maxAllowedLev}
                value={leverage}
                onChange={(e) => setLeverage(Number(e.target.value))}
                className="w-full accent-[#F0B90B] cursor-pointer"
              />
              <div className="flex justify-between text-[10px] font-mono text-slate-400">
                <span>1x</span>
                <span>{Math.round(maxAllowedLev / 2)}x</span>
                <span>{maxAllowedLev}x</span>
              </div>
            </div>

            {/* Optional TP / SL */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Take Profit
                </label>
                <input
                  type="number"
                  step="any"
                  placeholder="Optional"
                  value={tpInput}
                  onChange={(e) => setTpInput(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Stop Loss
                </label>
                <input
                  type="number"
                  step="any"
                  placeholder="Optional"
                  value={slInput}
                  onChange={(e) => setSlInput(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                />
              </div>
            </div>
          </div>

          {/* Summary & Submit */}
          <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-[#2B3139]">
            <div className="space-y-1.5 text-xs font-mono tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Position Notional</span>
                <span className="text-slate-900 dark:text-white font-medium">
                  {formatPrice(notionalUsd)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Est. Liquidation</span>
                <span className="text-amber-600 dark:text-amber-400 font-medium">
                  {formatPrice(estLiqPrice)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">
                  Est. Fee ({activePlan.name})
                </span>
                <span className="text-slate-700 dark:text-slate-300">
                  {estFee < 0 ? `-$${Math.abs(estFee).toFixed(2)} Rebate` : `$${estFee.toFixed(2)}`}
                </span>
              </div>
            </div>

            {feedback && (
              <div className="text-xs font-medium text-amber-700 dark:text-[#F0B90B] bg-[#F0B90B]/10 border border-[#F0B90B]/25 rounded-lg px-3 py-2">
                {feedback}
              </div>
            )}

            <button
              type="submit"
              className={`w-full min-h-[46px] sm:py-2.5 sm:min-h-0 rounded-lg text-sm font-bold transition-colors cursor-pointer ${
                side === 'long'
                  ? 'bg-[#0ECB81] hover:bg-[#0bb874] text-[#0B0E11]'
                  : 'bg-[#F6465D] hover:bg-[#e13b51] text-white'
              }`}
            >
              {orderType === 'market' ? 'Execute' : 'Place Limit'}{' '}
              {side === 'long' ? 'Long' : 'Short'} {asset.symbol}-PERP
            </button>
          </div>
        </form>
      </div>

      {/* Bottom Workspace: Positions / Open Orders / History / Calculator */}
      <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-xl overflow-hidden">
        <div className="px-3.5 sm:px-4 py-3 border-b border-slate-200 dark:border-[#2B3139] flex items-center gap-2 overflow-x-auto no-scrollbar">
          {[
            { id: 'positions', label: `Open Positions (${positions.length})` },
            { id: 'orders', label: `Open Orders (${openOrders.length})` },
            { id: 'history', label: `History (${history.length})` },
            { id: 'calculator', label: 'PnL Calculator' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() =>
                setBottomTab(tab.id as 'positions' | 'orders' | 'history' | 'calculator')
              }
              className={`px-3 min-h-[38px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                bottomTab === tab.id
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/6'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {bottomTab === 'positions' && (
          <div>
            {positions.length === 0 ? (
              <div className="py-10 px-4 text-center text-sm text-slate-500 dark:text-slate-400">
                No active perpetual positions. Submit an order in the ticket above to open a position.
              </div>
            ) : (
              <>
                {/* Mobile Position Cards (< sm) */}
                <div className="sm:hidden divide-y divide-slate-200/70 dark:divide-white/6">
                  {positions.map((pos) => {
                    const mark = assets.find((a) => a.symbol === pos.symbol)?.price ?? pos.entryPrice;
                    const pnl =
                      pos.side === 'long'
                        ? (mark - pos.entryPrice) * pos.sizeAsset
                        : (pos.entryPrice - mark) * pos.sizeAsset;
                    const roe = pos.margin > 0 ? (pnl / pos.margin) * 100 : 0;
                    const posUp = pnl >= 0;
                    return (
                      <div key={`m-${pos.id}`} className="p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <CoinIcon symbol={pos.symbol} size={22} />
                            <span className="font-mono font-bold text-sm text-slate-900 dark:text-white">
                              {pos.symbol}-PERP
                            </span>
                            <span
                              className={`text-xs font-mono font-semibold ${
                                pos.side === 'long'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {pos.side.toUpperCase()} {pos.leverage}x
                            </span>
                          </div>
                          <div
                            className={`text-right font-mono text-xs font-bold tabular-nums ${
                              posUp ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {posUp ? '+' : '-'}${Math.abs(pnl).toFixed(2)} ({posUp ? '+' : ''}
                            {roe.toFixed(1)}%)
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
                          <div>
                            <div className="text-[11px] font-sans text-slate-500 dark:text-slate-400">Size</div>
                            <div className="text-slate-900 dark:text-white mt-0.5">
                              {pos.sizeAsset.toFixed(3)} {pos.symbol}
                            </div>
                          </div>
                          <div>
                            <div className="text-[11px] font-sans text-slate-500 dark:text-slate-400">Entry / Mark</div>
                            <div className="text-slate-900 dark:text-white mt-0.5">
                              {formatPrice(pos.entryPrice)}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-[11px] font-sans text-slate-500 dark:text-slate-400">Liq. Price</div>
                            <div className="text-amber-600 dark:text-amber-400 mt-0.5">
                              {formatPrice(pos.liquidationPrice)}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onClosePosition(pos.id)}
                          className="w-full min-h-[40px] rounded-lg bg-slate-100 dark:bg-white/10 hover:bg-rose-600 hover:text-white text-slate-800 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                        >
                          Close Position at Market ({formatPrice(mark)})
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Positions Table (>= sm) */}
                <div className="hidden sm:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#2B3139] text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4">Contract</th>
                    <th className="py-2.5 px-3">Side · Lev</th>
                    <th className="py-2.5 px-3 text-right">Size</th>
                    <th className="py-2.5 px-3 text-right">Entry Price</th>
                    <th className="py-2.5 px-3 text-right">Mark Price</th>
                    <th className="py-2.5 px-3 text-right">Liq. Price</th>
                    <th className="py-2.5 px-3 text-right">Margin</th>
                    <th className="py-2.5 px-3 text-right">Unrealized PnL (ROE)</th>
                    <th className="py-2.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-white/6">
                  {positions.map((pos) => {
                    const mark = assets.find((a) => a.symbol === pos.symbol)?.price ?? pos.entryPrice;
                    const pnl =
                      pos.side === 'long'
                        ? (mark - pos.entryPrice) * pos.sizeAsset
                        : (pos.entryPrice - mark) * pos.sizeAsset;
                    const roe = pos.margin > 0 ? (pnl / pos.margin) * 100 : 0;
                    const posUp = pnl >= 0;
                    return (
                      <tr key={pos.id} className="hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                        <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                          <div className="inline-flex items-center gap-2">
                            <CoinIcon symbol={pos.symbol} size={18} />
                            <span>{pos.symbol}-PERP</span>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={
                              pos.side === 'long'
                                ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                : 'text-rose-600 dark:text-rose-400 font-semibold'
                            }
                          >
                            {pos.side.toUpperCase()} {pos.leverage}x
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right text-slate-700 dark:text-slate-200">
                          {pos.sizeAsset.toFixed(4)} {pos.symbol}
                        </td>
                        <td className="py-3 px-3 text-right text-slate-700 dark:text-slate-200">
                          {formatPrice(pos.entryPrice)}
                        </td>
                        <td className="py-3 px-3 text-right text-slate-900 dark:text-white">
                          {formatPrice(mark)}
                        </td>
                        <td className="py-3 px-3 text-right text-amber-600 dark:text-amber-400">
                          {formatPrice(pos.liquidationPrice)}
                        </td>
                        <td className="py-3 px-3 text-right text-slate-700 dark:text-slate-200">
                          ${pos.margin.toFixed(2)}
                        </td>
                        <td
                          className={`py-3 px-3 text-right font-semibold ${
                            posUp
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {posUp ? '+' : '-'}${Math.abs(pnl).toFixed(2)} ({posUp ? '+' : ''}
                          {roe.toFixed(2)}%)
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => onClosePosition(pos.id)}
                            className="px-2.5 py-1 rounded bg-slate-100 dark:bg-white/10 hover:bg-rose-600 hover:text-white text-slate-800 dark:text-slate-200 font-sans font-semibold transition-colors cursor-pointer"
                          >
                            Close Market
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
                </div>
              </>
            )}
          </div>
        )}

        {bottomTab === 'orders' && (
          <div className="overflow-x-auto">
            {openOrders.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                No pending limit orders. Switch order type to Limit to rest orders on the book.
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#2B3139] text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4">Contract</th>
                    <th className="py-2.5 px-3">Side · Lev</th>
                    <th className="py-2.5 px-3 text-right">Limit Price</th>
                    <th className="py-2.5 px-3 text-right">Size</th>
                    <th className="py-2.5 px-3 text-right">Reserved Margin</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-white/6">
                  {openOrders.map((ord) => (
                    <tr key={ord.id}>
                      <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                        <div className="flex items-center gap-2">
                          <CoinIcon symbol={ord.symbol} size={18} />
                          <span>{ord.symbol}-PERP</span>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span className={ord.side === 'long' ? 'text-emerald-500' : 'text-rose-500'}>
                          {ord.side.toUpperCase()} {ord.leverage}x
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right text-slate-900 dark:text-white">
                        {formatPrice(ord.limitPrice)}
                      </td>
                      <td className="py-3 px-3 text-right text-slate-700 dark:text-slate-300">
                        {ord.sizeAsset.toFixed(4)} {ord.symbol}
                      </td>
                      <td className="py-3 px-3 text-right text-slate-700 dark:text-slate-300">
                        ${ord.margin.toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => onFillOrderNow(ord.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#F0B90B] text-[#0B0E11] font-sans font-bold hover:bg-[#FCD535] cursor-pointer"
                        >
                          <Check className="w-3 h-3" /> Fill Now
                        </button>
                        <button
                          type="button"
                          onClick={() => onCancelOrder(ord.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-300 font-sans font-semibold hover:bg-rose-600 hover:text-white cursor-pointer"
                        >
                          <X className="w-3 h-3" /> Cancel
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {bottomTab === 'history' && (
          <div className="overflow-x-auto">
            {history.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                No executed trades yet.
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#2B3139] text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4">Time</th>
                    <th className="py-2.5 px-3">Market</th>
                    <th className="py-2.5 px-3">Action</th>
                    <th className="py-2.5 px-3 text-right">Price</th>
                    <th className="py-2.5 px-3 text-right">Amount</th>
                    <th className="py-2.5 px-4 text-right">Realized PnL</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-white/6">
                  {history.map((item) => (
                    <tr key={item.id}>
                      <td className="py-3 px-4 text-slate-500 dark:text-slate-400">
                        {item.timestamp}
                      </td>
                      <td className="py-3 px-3 font-semibold text-slate-900 dark:text-white">
                        <div className="flex items-center gap-2">
                          {!item.symbol.includes(' ') && !item.symbol.includes('/') && (
                            <CoinIcon symbol={item.symbol.replace('-PERP', '')} size={18} />
                          )}
                          <span>{item.symbol}</span>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-slate-700 dark:text-slate-300">{item.action}</td>
                      <td className="py-3 px-3 text-right text-slate-900 dark:text-white">
                        {formatPrice(item.price)}
                      </td>
                      <td className="py-3 px-3 text-right text-slate-700 dark:text-slate-300">
                        {item.amountLabel}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {item.realizedPnl === undefined ? (
                          <span className="text-slate-400">—</span>
                        ) : (
                          <span
                            className={
                              item.realizedPnl >= 0 ? 'text-emerald-500' : 'text-rose-500'
                            }
                          >
                            {item.realizedPnl >= 0 ? '+' : '-'}$
                            {Math.abs(item.realizedPnl).toFixed(2)}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {bottomTab === 'calculator' && (
          <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-12 gap-5 sm:gap-6 items-center">
            <div className="md:col-span-7 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  Direction
                </label>
                <div className="grid grid-cols-2 gap-1 bg-slate-100 dark:bg-[#0B0E11] p-1 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setCalcSide('long')}
                    className={`min-h-[36px] text-xs font-semibold rounded cursor-pointer ${
                      calcSide === 'long' ? 'bg-emerald-600 text-white' : 'text-slate-500'
                    }`}
                  >
                    Long
                  </button>
                  <button
                    type="button"
                    onClick={() => setCalcSide('short')}
                    className={`min-h-[36px] text-xs font-semibold rounded cursor-pointer ${
                      calcSide === 'short' ? 'bg-rose-600 text-white' : 'text-slate-500'
                    }`}
                  >
                    Short
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  Entry Price ($)
                </label>
                <input
                  type="number"
                  step="any"
                  value={calcEntry}
                  onChange={(e) => setCalcEntry(e.target.value)}
                  className="w-full px-3 min-h-[40px] rounded-lg bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  Target Exit ($)
                </label>
                <input
                  type="number"
                  step="any"
                  value={calcExit}
                  onChange={(e) => setCalcExit(e.target.value)}
                  className="w-full px-3 min-h-[40px] rounded-lg bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  Margin ($) · {calcLev}x
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    value={calcMargin}
                    onChange={(e) => setCalcMargin(e.target.value)}
                    className="w-full px-2.5 min-h-[40px] rounded-lg bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-xs text-slate-900 dark:text-white"
                  />
                  <select
                    value={calcLev}
                    onChange={(e) => setCalcLev(Number(e.target.value))}
                    className="px-2 min-h-[40px] rounded-lg bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-xs text-slate-900 dark:text-white"
                  >
                    {[2, 5, 10, 20, 25, 50].map((l) => (
                      <option key={l} value={l}>
                        {l}x
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="md:col-span-5 grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] rounded-xl p-4 font-mono tabular-nums">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <Calculator className="w-3 h-3" /> Est. PnL
                </div>
                <div
                  className={`mt-1 text-base font-bold ${
                    cPnl >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {cPnl >= 0 ? '+' : '-'}${Math.abs(cPnl).toFixed(2)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Return (ROE)</div>
                <div
                  className={`mt-1 text-base font-bold ${
                    cRoe >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {cRoe >= 0 ? '+' : ''}
                  {cRoe.toFixed(1)}%
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Liq. Price</div>
                <div className="mt-1 text-base font-bold text-amber-600 dark:text-amber-400">
                  {formatPrice(cLiq)}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
