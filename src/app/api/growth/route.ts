import { NextRequest, NextResponse } from "next/server";
import { getAssetHistory } from "@/lib/coingecko";

export const dynamic = "force-dynamic";

interface GrowthSeries {
  id: string;
  label: string;
  category: string;
  changePct: number;
  startPriceUsd: number;
  endPriceUsd: number;
  points: Array<{ date: string; pct: number }>;
}

function normalizeSeries(
  id: string,
  label: string,
  category: string,
  prices: [number, number][]
): GrowthSeries | null {
  if (!prices || prices.length < 2) return null;
  const start = prices[0][1];
  const end = prices[prices.length - 1][1];
  if (!start || start <= 0) return null;

  const step = Math.max(1, Math.floor(prices.length / 24));
  const points: Array<{ date: string; pct: number }> = [];
  for (let i = 0; i < prices.length; i += step) {
    const [ts, p] = prices[i];
    points.push({
      date: new Date(ts).toISOString().slice(0, 10),
      pct: Math.round(((p - start) / start) * 1000) / 10,
    });
  }
  const last = prices[prices.length - 1];
  if (points[points.length - 1]?.date !== new Date(last[0]).toISOString().slice(0, 10)) {
    points.push({
      date: new Date(last[0]).toISOString().slice(0, 10),
      pct: Math.round(((end - start) / start) * 1000) / 10,
    });
  }

  return {
    id,
    label,
    category,
    changePct: Math.round(((end - start) / start) * 1000) / 10,
    startPriceUsd: Math.round(start * 100) / 100,
    endPriceUsd: Math.round(end * 100) / 100,
    points,
  };
}

export async function GET(req: NextRequest) {
  const daysParam = Number(req.nextUrl.searchParams.get("days") ?? "90");
  const days = [7, 30, 90, 180].includes(daysParam) ? daysParam : 90;

  try {
    const candidates = [
      { id: "usd-coin", label: "Digital Dollar (USDC)", category: "Stablecoin" },
      { id: "pax-gold", label: "Tokenized Gold (PAXG)", category: "Tokenized Gold" },
      { id: "nvidia-xstock", label: "NVIDIA xStock", category: "Tokenized Stock" },
      { id: "spacex-bstocks-tokenized-stock", label: "SpaceX bStock", category: "Tokenized Stock" },
    ];

    const settled = await Promise.allSettled(
      candidates.map(async (c) => {
        const res = await getAssetHistory(c.id, days);
        return normalizeSeries(c.id, c.label, c.category, res.prices);
      })
    );

    const series: GrowthSeries[] = [];
    for (const item of settled) {
      if (item.status === "fulfilled" && item.value) {
        series.push(item.value);
      }
    }

    return NextResponse.json(
      {
        days,
        series,
        attribution: "Data powered by CoinGecko API",
        disclaimer:
          "Historical comparisons are computed by SPRAY from CoinGecko market_chart data and are not investment advice or guarantees.",
      },
      { status: 200 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to fetch growth history";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
