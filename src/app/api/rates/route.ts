import { NextResponse } from "next/server";
import { getGlobalRates } from "@/lib/coingecko";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const data = await getGlobalRates();
    return NextResponse.json(data, { status: 200 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load CoinGecko rates";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
