import { useMemo, useState, useId } from 'react';
import {
  computeBollingerBands,
  computeEMA,
  formatCompactUsd,
  formatPrice,
  generateCandles,
} from '../data/marketEngine';
import { MarketAsset, Timeframe } from '../types/crypto';

interface PriceChartProps {
  asset: MarketAsset;
  timeframe: Timeframe;
  onTimeframeChange: (tf: Timeframe) => void;
  height?: number;
  compact?: boolean;
}

const TIMEFRAMES: Timeframe[] = ['15m', '1H', '4H', '1D', '1W'];

export function PriceChart({
  asset,
  timeframe,
  onTimeframeChange,
  height = 380,
  compact = false,
}: PriceChartProps) {
  const [chartMode, setChartMode] = useState<'candles' | 'area'>('candles');
  const [showEma, setShowEma] = useState(true);
  const [showBollinger, setShowBollinger] = useState(false);
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const areaGradId = useId();

  const candles = useMemo(
    () => generateCandles(asset, timeframe, compact ? 42 : 64),
    [asset, timeframe, compact]
  );

  const ema20 = useMemo(() => computeEMA(candles, 20), [candles]);
  const bollinger = useMemo(() => computeBollingerBands(candles, 20, 2), [candles]);

  const svgWidth = 860;
  const svgHeight = height;
  const padLeft = 14;
  const padRight = 72;
  const padTop = 18;
  const padBottom = 28;
  const plotWidth = svgWidth - padLeft - padRight;
  const volZoneHeight = compact ? 38 : 62;
  const priceHeight = svgHeight - padTop - padBottom - volZoneHeight - 8;

  const { minPrice, maxPrice, maxVol } = useMemo(() => {
    let low = Infinity;
    let high = -Infinity;
    let maxV = 0;

    candles.forEach((c, idx) => {
      low = Math.min(low, c.low);
      high = Math.max(high, c.high);
      if (showBollinger) {
        low = Math.min(low, bollinger.lower[idx]);
        high = Math.max(high, bollinger.upper[idx]);
      }
      maxV = Math.max(maxV, c.volume);
    });

    const span = high - low || asset.price * 0.02;
    return {
      minPrice: low - span * 0.06,
      maxPrice: high + span * 0.06,
      maxVol: maxV || 1,
    };
  }, [candles, bollinger, showBollinger, asset.price]);

  const yFromPrice = (p: number) => {
    const ratio = (p - minPrice) / (maxPrice - minPrice || 1);
    return padTop + priceHeight - ratio * priceHeight;
  };

  const xFromIndex = (i: number) => {
    const step = plotWidth / candles.length;
    return padLeft + i * step + step / 2;
  };

  const candleWidth = Math.max(3, Math.min(11, (plotWidth / candles.length) * 0.62));

  const activeIndex = hoverIndex !== null ? hoverIndex : candles.length - 1;
  const activeCandle = candles[activeIndex];
  const activeIsUp = activeCandle ? activeCandle.close >= activeCandle.open : true;

  const yTicks = useMemo(() => {
    const ticks: number[] = [];
    const steps = 4;
    for (let i = 0; i <= steps; i++) {
      ticks.push(minPrice + ((maxPrice - minPrice) * i) / steps);
    }
    return ticks;
  }, [minPrice, maxPrice]);

  const areaPath = useMemo(() => {
    if (candles.length === 0) return '';
    const pts = candles.map((c, i) => `${xFromIndex(i).toFixed(1)},${yFromPrice(c.close).toFixed(1)}`);
    const baseline = padTop + priceHeight;
    return `M ${pts[0]} L ${pts.slice(1).join(' L ')} L ${xFromIndex(candles.length - 1).toFixed(
      1
    )},${baseline} L ${xFromIndex(0).toFixed(1)},${baseline} Z`;
  }, [candles, minPrice, maxPrice]);

  const linePath = useMemo(() => {
    if (candles.length === 0) return '';
    return candles
      .map((c, i) => `${i === 0 ? 'M' : 'L'} ${xFromIndex(i).toFixed(1)} ${yFromPrice(c.close).toFixed(1)}`)
      .join(' ');
  }, [candles, minPrice, maxPrice]);

  const emaPath = useMemo(() => {
    if (!showEma || ema20.length === 0) return '';
    return ema20
      .map((val, i) => `${i === 0 ? 'M' : 'L'} ${xFromIndex(i).toFixed(1)} ${yFromPrice(val).toFixed(1)}`)
      .join(' ');
  }, [ema20, showEma, minPrice, maxPrice]);

  const bbUpperPath = useMemo(() => {
    if (!showBollinger) return '';
    return bollinger.upper
      .map((val, i) => `${i === 0 ? 'M' : 'L'} ${xFromIndex(i).toFixed(1)} ${yFromPrice(val).toFixed(1)}`)
      .join(' ');
  }, [bollinger, showBollinger, minPrice, maxPrice]);

  const bbLowerPath = useMemo(() => {
    if (!showBollinger) return '';
    return bollinger.lower
      .map((val, i) => `${i === 0 ? 'M' : 'L'} ${xFromIndex(i).toFixed(1)} ${yFromPrice(val).toFixed(1)}`)
      .join(' ');
  }, [bollinger, showBollinger, minPrice, maxPrice]);

  const updateHoverFromClientX = (clientX: number, rect: DOMRect) => {
    const relX = ((clientX - rect.left) / rect.width) * svgWidth;
    const clampedX = Math.max(padLeft, Math.min(padLeft + plotWidth - 1, relX));
    const idx = Math.floor(((clampedX - padLeft) / plotWidth) * candles.length);
    if (idx >= 0 && idx < candles.length) {
      setHoverIndex(idx);
    }
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    updateHoverFromClientX(e.clientX, e.currentTarget.getBoundingClientRect());
  };

  const handleTouchMove = (e: React.TouchEvent<SVGSVGElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    updateHoverFromClientX(touch.clientX, e.currentTarget.getBoundingClientRect());
  };

  return (
    <div className="flex flex-col w-full">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-slate-200 dark:border-[#2B3139]">
        <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#0B0E11] p-1 rounded-lg border border-slate-200/80 dark:border-[#2B3139] overflow-x-auto no-scrollbar max-w-full">
          {TIMEFRAMES.map((tf) => (
            <button
              key={tf}
              type="button"
              onClick={() => onTimeframeChange(tf)}
              className={`px-2.5 py-1.5 sm:py-1 text-xs font-mono font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                timeframe === tf
                  ? 'bg-white dark:bg-[#2B3139] text-slate-900 dark:text-[#F0B90B] shadow-sm'
                  : 'text-slate-600 dark:text-[#848E9C] hover:text-slate-900 dark:hover:text-[#EAECEF]'
              }`}
            >
              {tf}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#0B0E11] p-1 rounded-lg border border-slate-200/80 dark:border-[#2B3139]">
            <button
              type="button"
              onClick={() => setChartMode('candles')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                chartMode === 'candles'
                  ? 'bg-white dark:bg-[#2B3139] text-slate-900 dark:text-[#F0B90B] shadow-sm'
                  : 'text-slate-600 dark:text-[#848E9C] hover:text-slate-900 dark:hover:text-[#EAECEF]'
              }`}
            >
              Candles
            </button>
            <button
              type="button"
              onClick={() => setChartMode('area')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                chartMode === 'area'
                  ? 'bg-white dark:bg-[#2B3139] text-slate-900 dark:text-[#F0B90B] shadow-sm'
                  : 'text-slate-600 dark:text-[#848E9C] hover:text-slate-900 dark:hover:text-[#EAECEF]'
              }`}
            >
              Area
            </button>
          </div>

          {!compact && (
            <>
              <button
                type="button"
                onClick={() => setShowEma((v) => !v)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  showEma
                    ? 'border-[#F0B90B]/40 bg-[#F0B90B]/10 text-amber-600 dark:text-[#F0B90B]'
                    : 'border-slate-200 dark:border-[#2B3139] text-slate-600 dark:text-[#848E9C] hover:text-slate-900 dark:hover:text-[#EAECEF]'
                }`}
              >
                EMA 20
              </button>
              <button
                type="button"
                onClick={() => setShowBollinger((v) => !v)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  showBollinger
                    ? 'border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400'
                    : 'border-slate-200 dark:border-[#2B3139] text-slate-600 dark:text-[#848E9C] hover:text-slate-900 dark:hover:text-[#EAECEF]'
                }`}
              >
                Bollinger
              </button>
            </>
          )}
        </div>
      </div>

      {/* OHLCV Readout Strip */}
      {activeCandle && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
          <span className="text-slate-700 dark:text-slate-300 font-medium">{activeCandle.label}</span>
          <span>
            O <strong className={activeIsUp ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>{formatPrice(activeCandle.open)}</strong>
          </span>
          <span>
            H <strong className={activeIsUp ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>{formatPrice(activeCandle.high)}</strong>
          </span>
          <span>
            L <strong className={activeIsUp ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>{formatPrice(activeCandle.low)}</strong>
          </span>
          <span>
            C <strong className={activeIsUp ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>{formatPrice(activeCandle.close)}</strong>
          </span>
          <span>
            Vol <strong className="text-slate-800 dark:text-slate-200">{formatCompactUsd(activeCandle.volume)}</strong>
          </span>
          {showEma && ema20[activeIndex] !== undefined && (
            <span className="text-amber-600 dark:text-[#F0B90B]">
              EMA(20) {formatPrice(ema20[activeIndex])}
            </span>
          )}
        </div>
      )}

      {/* Main SVG Plot */}
      <div className="relative w-full select-none">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="w-full h-auto block cursor-crosshair touch-pan-y"
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverIndex(null)}
          onTouchStart={handleTouchMove}
          onTouchMove={handleTouchMove}
          onTouchEnd={() => setHoverIndex(null)}
        >
          <defs>
            <linearGradient id={areaGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F0B90B" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#F0B90B" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Horizontal Grid & Right Price Axis */}
          {yTicks.map((tick, idx) => {
            const y = yFromPrice(tick);
            return (
              <g key={idx}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={padLeft + plotWidth}
                  y2={y}
                  stroke="currentColor"
                  className="text-slate-200 dark:text-white/6"
                  strokeDasharray="3 3"
                />
                <text
                  x={padLeft + plotWidth + 8}
                  y={y + 4}
                  className="fill-slate-500 dark:fill-slate-400 text-[12px] sm:text-[10px] font-mono tabular-nums"
                >
                  {tick >= 1000
                    ? `$${Math.round(tick).toLocaleString('en-US')}`
                    : tick >= 10
                    ? `$${tick.toFixed(2)}`
                    : `$${tick.toFixed(3)}`}
                </text>
              </g>
            );
          })}

          {/* Volume Bars */}
          {candles.map((c, i) => {
            const x = xFromIndex(i);
            const isUp = c.close >= c.open;
            const barH = Math.max(2, (c.volume / maxVol) * volZoneHeight);
            const barY = svgHeight - padBottom - barH;
            return (
              <rect
                key={`v-${i}`}
                x={x - candleWidth / 2}
                y={barY}
                width={candleWidth}
                height={barH}
                rx={1}
                fill={isUp ? 'rgba(16, 185, 129, 0.28)' : 'rgba(239, 68, 68, 0.28)'}
              />
            );
          })}

          {/* Bollinger Bands */}
          {showBollinger && (
            <>
              <path
                d={bbUpperPath}
                fill="none"
                stroke="#38BDF8"
                strokeWidth={1.1}
                strokeDasharray="4 3"
                opacity={0.75}
              />
              <path
                d={bbLowerPath}
                fill="none"
                stroke="#38BDF8"
                strokeWidth={1.1}
                strokeDasharray="4 3"
                opacity={0.75}
              />
            </>
          )}

          {/* Price Geometry: Candles vs Area */}
          {chartMode === 'area' ? (
            <>
              <path d={areaPath} fill={`url(#${areaGradId})`} />
              <path d={linePath} fill="none" stroke="#F0B90B" strokeWidth={2} strokeLinejoin="round" />
            </>
          ) : (
            candles.map((c, i) => {
              const x = xFromIndex(i);
              const isUp = c.close >= c.open;
              const color = isUp ? '#0ECB81' : '#F6465D';
              const yOpen = yFromPrice(c.open);
              const yClose = yFromPrice(c.close);
              const yHigh = yFromPrice(c.high);
              const yLow = yFromPrice(c.low);
              const bodyTop = Math.min(yOpen, yClose);
              const bodyH = Math.max(1.5, Math.abs(yClose - yOpen));

              return (
                <g key={`c-${i}`}>
                  <line x1={x} y1={yHigh} x2={x} y2={yLow} stroke={color} strokeWidth={1.25} />
                  <rect
                    x={x - candleWidth / 2}
                    y={bodyTop}
                    width={candleWidth}
                    height={bodyH}
                    rx={1}
                    fill={color}
                  />
                </g>
              );
            })
          )}

          {/* EMA 20 Overlay */}
          {showEma && (
            <path d={emaPath} fill="none" stroke="#F0B90B" strokeWidth={1.5} opacity={0.95} />
          )}

          {/* Current Price Line */}
          {candles.length > 0 && (
            <g>
              <line
                x1={padLeft}
                y1={yFromPrice(asset.price)}
                x2={padLeft + plotWidth}
                y2={yFromPrice(asset.price)}
                stroke="#F0B90B"
                strokeWidth={1}
                strokeDasharray="2 2"
                opacity={0.8}
              />
              <rect
                x={padLeft + plotWidth + 3}
                y={yFromPrice(asset.price) - 9}
                width={66}
                height={18}
                rx={4}
                fill="#F0B90B"
              />
              <text
                x={padLeft + plotWidth + 36}
                y={yFromPrice(asset.price) + 3.5}
                textAnchor="middle"
                className="fill-[#0B0E11] text-[10px] font-mono font-bold tabular-nums"
              >
                {asset.price >= 1000
                  ? Math.round(asset.price).toLocaleString('en-US')
                  : asset.price >= 10
                  ? asset.price.toFixed(2)
                  : asset.price.toFixed(3)}
              </text>
            </g>
          )}

          {/* Interactive Crosshair */}
          {hoverIndex !== null && candles[hoverIndex] && (
            <g pointerEvents="none">
              <line
                x1={xFromIndex(hoverIndex)}
                y1={padTop}
                x2={xFromIndex(hoverIndex)}
                y2={svgHeight - padBottom}
                stroke="currentColor"
                className="text-slate-400 dark:text-slate-500"
                strokeWidth={1}
                strokeDasharray="3 3"
              />
              <line
                x1={padLeft}
                y1={yFromPrice(candles[hoverIndex].close)}
                x2={padLeft + plotWidth}
                y2={yFromPrice(candles[hoverIndex].close)}
                stroke="currentColor"
                className="text-slate-400 dark:text-slate-500"
                strokeWidth={1}
                strokeDasharray="3 3"
              />
              <circle
                cx={xFromIndex(hoverIndex)}
                cy={yFromPrice(candles[hoverIndex].close)}
                r={4}
                fill="#F0B90B"
                stroke="#0B0E11"
                strokeWidth={1.5}
              />
            </g>
          )}

          {/* X-Axis Timestamps */}
          {candles.map((c, i) => {
            const interval = Math.max(1, Math.floor(candles.length / 6));
            if (i % interval !== 0 && i !== candles.length - 1) return null;
            return (
              <text
                key={`t-${i}`}
                x={xFromIndex(i)}
                y={svgHeight - 8}
                textAnchor="middle"
                className="fill-slate-500 dark:fill-slate-400 text-[12px] sm:text-[10px] font-mono tabular-nums"
              >
                {c.label}
              </text>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
