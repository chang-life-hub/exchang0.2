import {
  CandlePoint,
  MarketAsset,
  MembershipPlan,
  OrderBookLevel,
  RecentTrade,
  StakingVault,
  Timeframe,
} from '../types/crypto';

export const INITIAL_ASSETS: MarketAsset[] = [
  {
    id: 'bitcoin',
    symbol: 'BTC',
    name: 'Bitcoin',
    category: 'Layer 1',
    price: 96420.5,
    change24h: 2.84,
    high24h: 97180.0,
    low24h: 93610.0,
    volume24h: 41280000000,
    marketCap: 1906000000000,
    openInterest: 14820000000,
    fundingRate: 0.0114,
    maxLeverage: 50,
    sparkline: [91800, 92450, 92100, 93400, 94150, 93890, 95120, 95680, 96040, 96420.5],
    color: '#F59E0B',
  },
  {
    id: 'ethereum',
    symbol: 'ETH',
    name: 'Ethereum',
    category: 'Layer 1',
    price: 3684.2,
    change24h: 3.42,
    high24h: 3728.0,
    low24h: 3541.5,
    volume24h: 21450000000,
    marketCap: 443200000000,
    openInterest: 7940000000,
    fundingRate: 0.0128,
    maxLeverage: 50,
    sparkline: [3420, 3465, 3490, 3455, 3530, 3580, 3610, 3640, 3662, 3684.2],
    color: '#3B82F6',
  },
  {
    id: 'solana',
    symbol: 'SOL',
    name: 'Solana',
    category: 'Layer 1',
    price: 234.65,
    change24h: 5.18,
    high24h: 239.4,
    low24h: 221.1,
    volume24h: 7420000000,
    marketCap: 111400000000,
    openInterest: 3180000000,
    fundingRate: 0.0185,
    maxLeverage: 25,
    sparkline: [212, 216, 214, 219, 224, 222, 227, 231, 233, 234.65],
    color: '#10B981',
  },
  {
    id: 'avalanche-2',
    symbol: 'AVAX',
    name: 'Avalanche',
    category: 'Layer 1',
    price: 48.92,
    change24h: -1.36,
    high24h: 50.65,
    low24h: 47.8,
    volume24h: 980000000,
    marketCap: 20040000000,
    openInterest: 492000000,
    fundingRate: 0.0062,
    maxLeverage: 25,
    sparkline: [51.2, 50.8, 50.1, 49.6, 50.2, 49.4, 48.9, 49.3, 49.0, 48.92],
    color: '#EF4444',
  },
  {
    id: 'chainlink',
    symbol: 'LINK',
    name: 'Chainlink',
    category: 'DeFi',
    price: 24.18,
    change24h: 4.26,
    high24h: 24.85,
    low24h: 22.9,
    volume24h: 1240000000,
    marketCap: 15180000000,
    openInterest: 618000000,
    fundingRate: 0.0142,
    maxLeverage: 25,
    sparkline: [21.8, 22.1, 22.4, 22.2, 22.9, 23.3, 23.5, 23.9, 24.0, 24.18],
    color: '#2563EB',
  },
  {
    id: 'arbitrum',
    symbol: 'ARB',
    name: 'Arbitrum',
    category: 'Layer 2',
    price: 1.14,
    change24h: 1.79,
    high24h: 1.18,
    low24h: 1.09,
    volume24h: 645000000,
    marketCap: 4680000000,
    openInterest: 245000000,
    fundingRate: 0.0089,
    maxLeverage: 20,
    sparkline: [1.06, 1.08, 1.07, 1.09, 1.1, 1.11, 1.12, 1.13, 1.135, 1.14],
    color: '#60A5FA',
  },
  {
    id: 'sui',
    symbol: 'SUI',
    name: 'Sui',
    category: 'Layer 1',
    price: 3.84,
    change24h: -2.14,
    high24h: 4.02,
    low24h: 3.76,
    volume24h: 1520000000,
    marketCap: 11200000000,
    openInterest: 530000000,
    fundingRate: 0.0045,
    maxLeverage: 20,
    sparkline: [4.05, 4.01, 3.98, 3.95, 3.99, 3.92, 3.88, 3.9, 3.86, 3.84],
    color: '#38BDF8',
  },
  {
    id: 'aave',
    symbol: 'AAVE',
    name: 'Aave',
    category: 'DeFi',
    price: 268.4,
    change24h: 6.12,
    high24h: 274.0,
    low24h: 251.2,
    volume24h: 720000000,
    marketCap: 4030000000,
    openInterest: 312000000,
    fundingRate: 0.0161,
    maxLeverage: 20,
    sparkline: [242, 246, 249, 253, 251, 257, 261, 264, 266, 268.4],
    color: '#818CF8',
  },
  {
    id: 'uniswap',
    symbol: 'UNI',
    name: 'Uniswap',
    category: 'DeFi',
    price: 14.32,
    change24h: 0.92,
    high24h: 14.65,
    low24h: 13.95,
    volume24h: 485000000,
    marketCap: 8600000000,
    openInterest: 218000000,
    fundingRate: 0.0074,
    maxLeverage: 20,
    sparkline: [13.9, 14.0, 14.1, 13.95, 14.15, 14.2, 14.18, 14.25, 14.28, 14.32],
    color: '#EC4899',
  },
  {
    id: 'ripple',
    symbol: 'XRP',
    name: 'XRP',
    category: 'Payments',
    price: 2.38,
    change24h: -0.64,
    high24h: 2.45,
    low24h: 2.31,
    volume24h: 6890000000,
    marketCap: 136400000000,
    openInterest: 2450000000,
    fundingRate: 0.0091,
    maxLeverage: 25,
    sparkline: [2.41, 2.43, 2.4, 2.39, 2.42, 2.37, 2.36, 2.39, 2.385, 2.38],
    color: '#94A3B8',
  },
];

export const MEMBERSHIP_PLANS: MembershipPlan[] = [
  {
    id: 'starter',
    name: 'Starter Plan',
    audience: 'For entry-level portfolio allocations',
    dailyTargetRate: 4,
    minAllocation: 100,
    maxAllocation: 999,
    termHorizons: [7, 14, 30],
    makerFeeBps: 2.0,
    takerFeeBps: 5.0,
    maxLeverage: 15,
    apiRateLimit: '120 req / min',
    subAccounts: '1 Main Account',
    custodyTier: 'Standard Multi-Sig Cold Storage',
    summary:
      'Entry-tier allocation plan designed for daily return tracking and structured portfolio growth on smaller capital allocations.',
    highlights: [
      '4% daily target rate on entry allocations',
      '$100.00 – $999.00 allocation window',
      'Flexible 7, 14, or 30 day horizons',
      'Real-time spot & perpetual portfolio tracking',
    ],
  },
  {
    id: 'business',
    name: 'Business Plan',
    audience: 'For active multi-week portfolios',
    dailyTargetRate: 6,
    minAllocation: 1000,
    maxAllocation: 9999,
    termHorizons: [14, 30, 60],
    makerFeeBps: 1.0,
    takerFeeBps: 3.0,
    maxLeverage: 30,
    apiRateLimit: '600 req / min',
    subAccounts: 'Up to 10 Sub-Accounts',
    custodyTier: 'Segregated HSM Vault + Whitelist',
    summary:
      'Mid-tier portfolio plan built for multi-week digital asset exposure alongside real-time spot market performance.',
    highlights: [
      '6% daily target rate on multi-week capital',
      '$1,000.00 – $9,999.00 allocation window',
      'Structured 14, 30, or 60 day horizons',
      'Reduced maker/taker fees + 30x futures cap',
    ],
  },
  {
    id: 'elite',
    name: 'Elite Class Plan',
    audience: 'For institutional-scale allocations',
    dailyTargetRate: 10,
    minAllocation: 10000,
    maxAllocation: 99999,
    termHorizons: [30, 60, 90],
    makerFeeBps: -0.5,
    takerFeeBps: 1.8,
    maxLeverage: 50,
    apiRateLimit: '6,000 req / min + FIX',
    subAccounts: 'Unlimited Sub-Accounts',
    custodyTier: 'Dedicated Qualified Custodian + SLA',
    summary:
      'High-capacity allocation plan engineered for large portfolio deployments and extended yield horizons.',
    highlights: [
      '10% daily target rate at institutional scale',
      '$10,000.00 – $99,999.00 allocation window',
      'Extended 30, 60, or 90 day horizons',
      '-0.5 bps maker rebate + 50x futures cap',
    ],
  },
];

export const STAKING_VAULTS: StakingVault[] = [
  {
    id: 'vault-usdc',
    symbol: 'USDC',
    name: 'USD Liquidity Treasury',
    flexibleApy: 5.4,
    days30Apy: 6.8,
    days90Apy: 8.2,
    tvlUsd: 428000000,
    minStake: 100,
    payoutCadence: 'Daily in USDC',
  },
  {
    id: 'vault-eth',
    symbol: 'ETH',
    name: 'Ethereum Validator Pool',
    flexibleApy: 3.4,
    days30Apy: 4.1,
    days90Apy: 5.2,
    tvlUsd: 684000000,
    minStake: 0.05,
    payoutCadence: 'Every Epoch (6.4m)',
  },
  {
    id: 'vault-sol',
    symbol: 'SOL',
    name: 'Solana MEV-Optimized Stake',
    flexibleApy: 6.2,
    days30Apy: 7.4,
    days90Apy: 8.9,
    tvlUsd: 312000000,
    minStake: 1,
    payoutCadence: 'Every 2 Days',
  },
  {
    id: 'vault-btc',
    symbol: 'BTC',
    name: 'Covered Liquidity Vault',
    flexibleApy: 1.8,
    days30Apy: 2.6,
    days90Apy: 3.5,
    tvlUsd: 540000000,
    minStake: 0.005,
    payoutCadence: 'Weekly in BTC',
  },
];

function seededRandom(seed: number): () => number {
  let state = seed % 2147483647;
  if (state <= 0) state += 2147483646;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

export function generateCandles(
  asset: MarketAsset,
  timeframe: Timeframe,
  count = 64
): CandlePoint[] {
  const tfMinutes: Record<Timeframe, number> = {
    '15m': 15,
    '1H': 60,
    '4H': 240,
    '1D': 1440,
    '1W': 10080,
  };
  const stepMs = tfMinutes[timeframe] * 60 * 1000;
  const volScale: Record<Timeframe, number> = {
    '15m': 0.0042,
    '1H': 0.0085,
    '4H': 0.015,
    '1D': 0.026,
    '1W': 0.045,
  };

  const seedBase =
    asset.symbol.split('').reduce((acc, ch) => acc + ch.charCodeAt(0) * 31, 0) +
    tfMinutes[timeframe];
  const rand = seededRandom(seedBase);

  const now = Date.now();
  const rawCloses: number[] = [];
  let cursor = asset.price * (1 - (asset.change24h / 100) * 0.85);
  const volatility = volScale[timeframe];

  for (let i = 0; i < count; i++) {
    const progress = i / (count - 1);
    const wave = Math.sin(i * 0.34 + seedBase) * volatility * 0.7;
    const shock = (rand() - 0.485) * volatility;
    const driftToTarget = (asset.price - cursor) * (0.04 + progress * 0.14);
    cursor = Math.max(asset.price * 0.65, cursor * (1 + wave + shock) + driftToTarget);
    rawCloses.push(cursor);
  }
  rawCloses[count - 1] = asset.price;

  const candles: CandlePoint[] = [];
  for (let i = 0; i < count; i++) {
    const t = now - (count - 1 - i) * stepMs;
    const close = rawCloses[i];
    const open = i === 0 ? close * (1 + (rand() - 0.5) * volatility * 0.6) : rawCloses[i - 1];
    const bodyMax = Math.max(open, close);
    const bodyMin = Math.min(open, close);
    const wickUp = bodyMax * (rand() * volatility * 0.65);
    const wickDown = bodyMin * (rand() * volatility * 0.65);
    const high = bodyMax + wickUp;
    const low = Math.max(0.0001, bodyMin - wickDown);
    const baseVol = (asset.volume24h / 24) * (tfMinutes[timeframe] / 60);
    const volume = baseVol * (0.55 + rand() * 1.1) * (1 + Math.abs(close - open) / open * 18);

    const d = new Date(t);
    const label =
      timeframe === '1D' || timeframe === '1W'
        ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
        : d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });

    candles.push({
      time: t,
      label,
      open,
      high,
      low,
      close,
      volume,
    });
  }

  return candles;
}

export function computeEMA(candles: CandlePoint[], period = 20): number[] {
  if (candles.length === 0) return [];
  const k = 2 / (period + 1);
  const ema: number[] = [candles[0].close];
  for (let i = 1; i < candles.length; i++) {
    ema.push(candles[i].close * k + ema[i - 1] * (1 - k));
  }
  return ema;
}

export function computeBollingerBands(
  candles: CandlePoint[],
  period = 20,
  multiplier = 2
): { upper: number[]; middle: number[]; lower: number[] } {
  const upper: number[] = [];
  const middle: number[] = [];
  const lower: number[] = [];

  for (let i = 0; i < candles.length; i++) {
    const start = Math.max(0, i - period + 1);
    const slice = candles.slice(start, i + 1);
    const mean = slice.reduce((sum, c) => sum + c.close, 0) / slice.length;
    const variance =
      slice.reduce((sum, c) => sum + Math.pow(c.close - mean, 2), 0) / slice.length;
    const std = Math.sqrt(variance);
    middle.push(mean);
    upper.push(mean + std * multiplier);
    lower.push(mean - std * multiplier);
  }

  return { upper, middle, lower };
}

export function generateOrderBook(
  price: number,
  levels = 10
): { asks: OrderBookLevel[]; bids: OrderBookLevel[]; spread: number; spreadPct: number } {
  const step = price >= 10000 ? 12.5 : price >= 1000 ? 1.5 : price >= 100 ? 0.15 : price >= 10 ? 0.02 : 0.002;
  const asks: OrderBookLevel[] = [];
  const bids: OrderBookLevel[] = [];

  let askTotal = 0;
  let bidTotal = 0;

  for (let i = 0; i < levels; i++) {
    const askPrice = Number((price + step * (i + 0.6)).toFixed(price < 10 ? 4 : 2));
    const bidPrice = Number((price - step * (i + 0.6)).toFixed(price < 10 ? 4 : 2));
    const baseSize = price >= 10000 ? 0.45 : price >= 1000 ? 6.5 : price >= 100 ? 48 : 850;
    const askSize = Number((baseSize * (0.4 + ((i * 7 + 3) % 11) * 0.16)).toFixed(3));
    const bidSize = Number((baseSize * (0.45 + ((i * 5 + 2) % 11) * 0.15)).toFixed(3));

    askTotal += askSize;
    bidTotal += bidSize;

    asks.push({ price: askPrice, size: askSize, total: Number(askTotal.toFixed(3)) });
    bids.push({ price: bidPrice, size: bidSize, total: Number(bidTotal.toFixed(3)) });
  }

  const bestAsk = asks[0]?.price ?? price;
  const bestBid = bids[0]?.price ?? price;
  const spread = Math.max(0, bestAsk - bestBid);
  const spreadPct = price > 0 ? (spread / price) * 100 : 0;

  return {
    asks: asks.reverse(),
    bids,
    spread,
    spreadPct,
  };
}

export function generateRecentTrades(price: number, count = 16): RecentTrade[] {
  const trades: RecentTrade[] = [];
  const now = Date.now();
  for (let i = 0; i < count; i++) {
    const side: 'buy' | 'sell' = (i * 3 + Math.floor(price)) % 2 === 0 ? 'buy' : 'sell';
    const offset = ((i % 5) - 2) * (price * 0.00018);
    const tradePrice = price + offset;
    const baseSize = price >= 10000 ? 0.18 : price >= 1000 ? 2.4 : price >= 100 ? 18 : 340;
    const size = Number((baseSize * (0.25 + ((i * 7) % 9) * 0.18)).toFixed(3));
    const t = new Date(now - i * 4200);
    trades.push({
      id: `tr-${i}-${Math.round(now / 1000)}`,
      price: tradePrice,
      size,
      side,
      time: t.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }),
    });
  }
  return trades;
}

export function formatPrice(value: number): string {
  if (!Number.isFinite(value)) return '$0.00';
  if (value >= 1000) {
    return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (value >= 10) {
    return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return `$${value.toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 4 })}`;
}

export function formatCompactUsd(value: number): string {
  if (!Number.isFinite(value)) return '$0';
  if (value >= 1e12) return `$${(value / 1e12).toFixed(2)}T`;
  if (value >= 1e9) return `$${(value / 1e9).toFixed(2)}B`;
  if (value >= 1e6) return `$${(value / 1e6).toFixed(1)}M`;
  if (value >= 1e3) return `$${(value / 1e3).toFixed(1)}K`;
  return `$${value.toFixed(2)}`;
}

export async function fetchLiveSpotMarkets(
  currentAssets: MarketAsset[]
): Promise<{ assets: MarketAsset[]; source: string; updatedAt: string } | null> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const res = await fetch('/api/markets/live', {
      signal: controller.signal,
      cache: 'no-store',
    });
    clearTimeout(timeout);
    if (res.ok) {
      const payload = (await res.json()) as {
        assets?: MarketAsset[];
        source?: string;
        updatedAt?: string;
      };
      if (Array.isArray(payload.assets) && payload.assets.length > 0) {
        return {
          assets: payload.assets,
          source: payload.source || 'coinmarketcap',
          updatedAt: payload.updatedAt || new Date().toISOString(),
        };
      }
    }
  } catch {
    // Fall back to direct CoinGecko fetch if backend unreachable
  }

  try {
    const ids = currentAssets.map((a) => a.id).join(',');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3800);
    const res = await fetch(
      `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${encodeURIComponent(
        ids
      )}&sparkline=true&price_change_percentage=24h`,
      { signal: controller.signal }
    );
    clearTimeout(timeout);
    if (!res.ok) return null;
    const data = (await res.json()) as Array<{
      id: string;
      current_price: number;
      price_change_percentage_24h: number;
      high_24h: number;
      low_24h: number;
      total_volume: number;
      market_cap: number;
      sparkline_in_7d?: { price: number[] };
    }>;

    if (!Array.isArray(data) || data.length === 0) return null;

    const map = new Map(data.map((d) => [d.id, d]));
    const updatedAssets = currentAssets.map((asset) => {
      const live = map.get(asset.id);
      if (!live || !live.current_price) return asset;
      const rawSpark = live.sparkline_in_7d?.price;
      const sparkline =
        rawSpark && rawSpark.length >= 10
          ? rawSpark.filter((_, idx) => idx % Math.max(1, Math.floor(rawSpark.length / 16)) === 0)
          : asset.sparkline;
      return {
        ...asset,
        price: live.current_price,
        change24h:
          typeof live.price_change_percentage_24h === 'number'
            ? live.price_change_percentage_24h
            : asset.change24h,
        high24h: live.high_24h || asset.high24h,
        low24h: live.low_24h || asset.low24h,
        volume24h: live.total_volume || asset.volume24h,
        marketCap: live.market_cap || asset.marketCap,
        sparkline,
      };
    });
    return {
      assets: updatedAssets,
      source: 'coingecko',
      updatedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}
