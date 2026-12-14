import { CURRENCY_LIST, RatesPayload, SimplePrices, TokenizedStockItem } from "./currencies";

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const CACHE_TTL_RATES_MS = 30_000;
const CACHE_TTL_HISTORY_MS = 120_000;

const globalCache = globalThis as typeof globalThis & {
  __sprayCgCache?: Map<string, CacheEntry<unknown>>;
};

function getCache(): Map<string, CacheEntry<unknown>> {
  if (!globalCache.__sprayCgCache) {
    globalCache.__sprayCgCache = new Map();
  }
  return globalCache.__sprayCgCache;
}

async function cgFetch<T>(path: string, ttlMs: number): Promise<T> {
  const cache = getCache();
  const cached = cache.get(path);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data as T;
  }

  const key = process.env.COINGECKO_API_KEY?.trim() ?? "";
  const apiType = (process.env.COINGECKO_API_TYPE ?? "pro").toLowerCase();

  const attempts: Array<{ base: string; headerName: string }> =
    apiType === "demo"
      ? [
          { base: "https://api.coingecko.com/api/v3", headerName: "x-cg-demo-api-key" },
          { base: "https://pro-api.coingecko.com/api/v3", headerName: "x-cg-pro-api-key" },
        ]
      : [
          { base: "https://pro-api.coingecko.com/api/v3", headerName: "x-cg-pro-api-key" },
          { base: "https://api.coingecko.com/api/v3", headerName: "x-cg-demo-api-key" },
        ];

  let lastErr: Error | null = null;
  for (const attempt of attempts) {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (key) {
      headers[attempt.headerName] = key;
    }
    try {
      const res = await fetch(`${attempt.base}${path}`, {
        headers,
        cache: "no-store",
      });
      if (res.status === 401 || res.status === 403) {
        lastErr = new Error(`CoinGecko ${attempt.base} returned ${res.status}`);
        continue;
      }
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(`CoinGecko error ${res.status}: ${text.slice(0, 160)}`);
      }
      const data = (await res.json()) as T;
      cache.set(path, { data, expiresAt: Date.now() + ttlMs });
      return data;
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error(String(err));
    }
  }

  throw lastErr ?? new Error("Failed to fetch from CoinGecko API");
}

export async function getGlobalRates(): Promise<RatesPayload> {
  const vsCurrencies = CURRENCY_LIST.map((c) => c.code).join(",");
  const [prices, tokenizedStocks] = await Promise.all([
    cgFetch<SimplePrices>(
      `/simple/price?ids=solana,usd-coin,pax-gold,tether-gold&vs_currencies=${vsCurrencies}&include_24hr_change=true`,
      CACHE_TTL_RATES_MS
    ),
    cgFetch<TokenizedStockItem[]>(
      `/coins/markets?vs_currency=usd&category=tokenized-stock&order=market_cap_desc&per_page=6&page=1&price_change_percentage=24h,30d`,
      CACHE_TTL_RATES_MS
    ).catch(() => []),
  ]);

  return {
    prices,
    tokenizedStocks,
    updatedAt: new Date().toISOString(),
    attribution: "Data powered by CoinGecko API",
  };
}

export interface MarketChartResponse {
  prices: [number, number][];
}

export async function getAssetHistory(coinId: string, days = 90): Promise<MarketChartResponse> {
  return cgFetch<MarketChartResponse>(
    `/coins/${encodeURIComponent(coinId)}/market_chart?vs_currency=usd&days=${days}&interval=daily`,
    CACHE_TTL_HISTORY_MS
  );
}
