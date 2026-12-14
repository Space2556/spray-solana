export type CurrencyCode =
  | "usd"
  | "ngn"
  | "eur"
  | "gbp"
  | "jpy"
  | "inr"
  | "php"
  | "cad"
  | "brl"
  | "kes";

export interface CurrencyConfig {
  code: CurrencyCode;
  label: string;
  symbol: string;
  name: string;
  ritualHint: string;
  denominations: number[];
  noteColor: string;
}

export const CURRENCIES: Record<CurrencyCode, CurrencyConfig> = {
  usd: {
    code: "usd",
    label: "USD",
    symbol: "$",
    name: "US Dollar",
    ritualHint: "Wedding Money Dance",
    denominations: [1, 5, 10, 20, 50, 100],
    noteColor: "#10B981",
  },
  ngn: {
    code: "ngn",
    label: "NGN",
    symbol: "₦",
    name: "Nigerian Naira",
    ritualHint: "Owambe Spray",
    denominations: [500, 1000, 2000, 5000, 10000],
    noteColor: "#22C55E",
  },
  eur: {
    code: "eur",
    label: "EUR",
    symbol: "€",
    name: "Euro",
    ritualHint: "Celebration Toast",
    denominations: [5, 10, 20, 50, 100],
    noteColor: "#3B82F6",
  },
  gbp: {
    code: "gbp",
    label: "GBP",
    symbol: "£",
    name: "British Pound",
    ritualHint: "Reception Gift",
    denominations: [5, 10, 20, 50],
    noteColor: "#8B5CF6",
  },
  jpy: {
    code: "jpy",
    label: "JPY",
    symbol: "¥",
    name: "Japanese Yen",
    ritualHint: "Shugi / Stage Tip",
    denominations: [1000, 2000, 5000, 10000],
    noteColor: "#EC4899",
  },
  inr: {
    code: "inr",
    label: "INR",
    symbol: "₹",
    name: "Indian Rupee",
    ritualHint: "Shagun Blessing",
    denominations: [100, 200, 500, 2000],
    noteColor: "#F59E0B",
  },
  php: {
    code: "php",
    label: "PHP",
    symbol: "₱",
    name: "Philippine Peso",
    ritualHint: "Sabit Money Dance",
    denominations: [100, 200, 500, 1000],
    noteColor: "#06B6D4",
  },
  cad: {
    code: "cad",
    label: "CAD",
    symbol: "C$",
    name: "Canadian Dollar",
    ritualHint: "Party Envelope",
    denominations: [5, 10, 20, 50],
    noteColor: "#EF4444",
  },
  brl: {
    code: "brl",
    label: "BRL",
    symbol: "R$",
    name: "Brazilian Real",
    ritualHint: "Gravata / Party Gift",
    denominations: [10, 20, 50, 100],
    noteColor: "#14B8A6",
  },
  kes: {
    code: "kes",
    label: "KES",
    symbol: "KSh",
    name: "Kenyan Shilling",
    ritualHint: "Harambee / Wedding",
    denominations: [200, 500, 1000],
    noteColor: "#84CC16",
  },
};

export const CURRENCY_LIST: CurrencyConfig[] = Object.values(CURRENCIES);

export type SimplePrices = Record<
  "solana" | "usd-coin" | "pax-gold" | "tether-gold",
  Record<string, number>
>;

export interface TokenizedStockItem {
  id: string;
  symbol: string;
  name: string;
  image?: string;
  current_price: number;
  market_cap: number;
  price_change_percentage_24h?: number;
  price_change_percentage_30d_in_currency?: number;
}

export interface RatesPayload {
  prices: SimplePrices;
  tokenizedStocks: TokenizedStockItem[];
  updatedAt: string;
  attribution: string;
}

export function isValidCurrency(code: string): code is CurrencyCode {
  return code in CURRENCIES;
}

export function formatFiat(amount: number, code: CurrencyCode): string {
  const cfg = CURRENCIES[code] ?? CURRENCIES.usd;
  const zeroDec = code === "jpy" || code === "ngn" || code === "kes" || code === "inr";
  const formatted = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: zeroDec && Math.abs(amount) >= 10 ? 0 : 2,
    maximumFractionDigits: zeroDec && Math.abs(amount) >= 10 ? 0 : 2,
  }).format(Number.isFinite(amount) ? amount : 0);
  return `${cfg.symbol}${formatted}`;
}

export function fiatToUsd(
  amount: number,
  currency: CurrencyCode,
  prices: SimplePrices
): number {
  if (currency === "usd") return amount;
  const solInFiat = prices.solana?.[currency] ?? 0;
  const solInUsd = prices.solana?.usd ?? 0;
  if (solInFiat > 0 && solInUsd > 0) {
    return (amount / solInFiat) * solInUsd;
  }
  const usdcInFiat = prices["usd-coin"]?.[currency] ?? 0;
  if (usdcInFiat > 0) return amount / usdcInFiat;
  return amount;
}

export function usdToFiat(
  usd: number,
  currency: CurrencyCode,
  prices: SimplePrices
): number {
  if (currency === "usd") return usd;
  const solInFiat = prices.solana?.[currency] ?? 0;
  const solInUsd = prices.solana?.usd ?? 0;
  if (solInFiat > 0 && solInUsd > 0) {
    return (usd / solInUsd) * solInFiat;
  }
  const usdcInFiat = prices["usd-coin"]?.[currency] ?? 0;
  if (usdcInFiat > 0) return usd * usdcInFiat;
  return usd;
}

export function fiatToSol(
  amount: number,
  currency: CurrencyCode,
  prices: SimplePrices
): number {
  const solPriceInCurrency = prices.solana?.[currency] ?? 0;
  if (solPriceInCurrency > 0) {
    return amount / solPriceInCurrency;
  }
  const usd = fiatToUsd(amount, currency, prices);
  const solUsd = prices.solana?.usd ?? 100;
  return solUsd > 0 ? usd / solUsd : 0;
}
