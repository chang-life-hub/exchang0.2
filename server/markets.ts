import { INITIAL_ASSETS } from '../src/data/marketEngine.ts';
import type { MarketAsset } from '../src/types/crypto.ts';

interface CachedMarkets {
  assets: MarketAsset[];
  source: 'coinmarketcap' | 'coingecko' | 'fallback';
  updatedAt: string;
  expiresAt: number;
}

let cachedSnapshot: CachedMarkets | null = null;

// CoinMarketCap ID mapping matching INITIAL_ASSETS symbols
const CMC_IDS: Record<string, number> = {
  BTC: 1,
  ETH: 1027,
  SOL: 5426,
  AVAX: 5805,
  LINK: 1975,
  ARB: 11841,
  SUI: 20947,
  AAVE: 7278,
  UNI: 7083,
  XRP: 52,
};

function getCmcApiKey(): string {
  return (process.env.CMC_PRO_API_KEY || '').trim();
}

async function fetchFromCoinMarketCap(baseAssets: MarketAsset[]): Promise<MarketAsset[] | null> {
  const apiKey = getCmcApiKey();
  if (!apiKey) return null;

  const symbols = baseAssets.map((a) => a.symbol).join(',');
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(
      `https://pro-api.coinmarketcap.com/v1/cryptocurrency/quotes/latest?symbol=${encodeURIComponent(
        symbols
      )}&convert=USD`,
      {
        headers: {
          'X-CMC_PRO_API_KEY': apiKey,
          Accept: 'application/json',
        },
        signal: controller.signal,
      }
    );
    clearTimeout(timer);

    if (res.ok) {
      const json = (await res.json()) as {
        data?: Record<
          string,
          | {
              quote?: {
                USD?: {
                  price?: number;
                  volume_24h?: number;
                  percent_change_24h?: number;
                  market_cap?: number;
                };
              };
            }
          | Array<{
              quote?: {
                USD?: {
                  price?: number;
                  volume_24h?: number;
                  percent_change_24h?: number;
                  market_cap?: number;
                };
              };
            }>
        >;
      };

      if (json.data) {
        return baseAssets.map((asset) => {
          const entryRaw = json.data?.[asset.symbol];
          const entry = Array.isArray(entryRaw) ? entryRaw[0] : entryRaw;
          const usd = entry?.quote?.USD;
          if (!usd || typeof usd.price !== 'number' || !Number.isFinite(usd.price)) {
            return asset;
          }
          const livePrice = usd.price;
          const pct =
            typeof usd.percent_change_24h === 'number' && Number.isFinite(usd.percent_change_24h)
              ? Number(usd.percent_change_24h.toFixed(2))
              : asset.change24h;
          const approxOpen = pct !== -100 ? livePrice / (1 + pct / 100) : livePrice;
          const high24h = Math.max(livePrice, approxOpen) * 1.012;
          const low24h = Math.min(livePrice, approxOpen) * 0.988;

          return {
            ...asset,
            price: livePrice,
            change24h: pct,
            high24h,
            low24h,
            volume24h: typeof usd.volume_24h === 'number' && usd.volume_24h > 0 ? usd.volume_24h : asset.volume24h,
            marketCap: typeof usd.market_cap === 'number' && usd.market_cap > 0 ? usd.market_cap : asset.marketCap,
            sparkline: [...asset.sparkline.slice(1), livePrice],
          };
        });
      }
    }

    // Fallback to CMC v2/simple/price if quotes/latest plan restriction occurs
    const idList = baseAssets
      .map((a) => CMC_IDS[a.symbol])
      .filter(Boolean)
      .join(',');
    const c2 = new AbortController();
    const t2 = setTimeout(() => c2.abort(), 4500);
    const simpleRes = await fetch(
      `https://pro-api.coinmarketcap.com/v2/simple/price?id=${encodeURIComponent(idList)}`,
      {
        headers: {
          'X-CMC_PRO_API_KEY': apiKey,
          Accept: 'application/json',
        },
        signal: c2.signal,
      }
    );
    clearTimeout(t2);
    if (!simpleRes.ok) return null;

    const simpleJson = (await simpleRes.json()) as {
      data?: Array<{
        symbol?: string;
        quotes?: Array<{ symbol?: string; price?: number }>;
      }>;
    };
    if (!Array.isArray(simpleJson.data)) return null;

    const priceMap = new Map<string, number>();
    for (const row of simpleJson.data) {
      const sym = row.symbol?.toUpperCase();
      const usdQuote = row.quotes?.find((q) => q.symbol === 'USD');
      if (sym && typeof usdQuote?.price === 'number') {
        priceMap.set(sym, usdQuote.price);
      }
    }
    if (priceMap.size === 0) return null;

    return baseAssets.map((asset) => {
      const p = priceMap.get(asset.symbol);
      if (!p) return asset;
      return {
        ...asset,
        price: p,
        high24h: Math.max(asset.high24h, p),
        low24h: Math.min(asset.low24h, p),
        sparkline: [...asset.sparkline.slice(1), p],
      };
    });
  } catch {
    return null;
  }
}

async function fetchFromCoinGeckoFallback(baseAssets: MarketAsset[]): Promise<MarketAsset[] | null> {
  try {
    const ids = baseAssets.map((a) => a.id).join(',');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(
      `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${encodeURIComponent(
        ids
      )}&sparkline=true&price_change_percentage=24h`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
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
    return baseAssets.map((asset) => {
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
            ? Number(live.price_change_percentage_24h.toFixed(2))
            : asset.change24h,
        high24h: live.high_24h || asset.high24h,
        low24h: live.low_24h || asset.low24h,
        volume24h: live.total_volume || asset.volume24h,
        marketCap: live.market_cap || asset.marketCap,
        sparkline,
      };
    });
  } catch {
    return null;
  }
}

export async function getLiveMarketSnapshot(force = false): Promise<{
  assets: MarketAsset[];
  source: 'coinmarketcap' | 'coingecko' | 'fallback';
  updatedAt: string;
}> {
  if (!force && cachedSnapshot && Date.now() < cachedSnapshot.expiresAt) {
    return {
      assets: cachedSnapshot.assets,
      source: cachedSnapshot.source,
      updatedAt: cachedSnapshot.updatedAt,
    };
  }

  const base = cachedSnapshot?.assets ?? INITIAL_ASSETS;
  const cmcAssets = await fetchFromCoinMarketCap(base);
  if (cmcAssets) {
    const snap: CachedMarkets = {
      assets: cmcAssets,
      source: 'coinmarketcap',
      updatedAt: new Date().toISOString(),
      expiresAt: Date.now() + 25_000,
    };
    cachedSnapshot = snap;
    return { assets: snap.assets, source: snap.source, updatedAt: snap.updatedAt };
  }

  const cgAssets = await fetchFromCoinGeckoFallback(base);
  if (cgAssets) {
    const snap: CachedMarkets = {
      assets: cgAssets,
      source: 'coingecko',
      updatedAt: new Date().toISOString(),
      expiresAt: Date.now() + 25_000,
    };
    cachedSnapshot = snap;
    return { assets: snap.assets, source: snap.source, updatedAt: snap.updatedAt };
  }

  return {
    assets: base,
    source: 'fallback',
    updatedAt: new Date().toISOString(),
  };
}
