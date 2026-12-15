import { NextRequest, NextResponse } from "next/server";
import { Connection, PublicKey } from "@solana/web3.js";
import { getGlobalRates } from "@/lib/coingecko";
import {
  CurrencyCode,
  CURRENCIES,
  fiatToSol,
  fiatToUsd,
  isValidCurrency,
  usdToFiat,
} from "@/lib/currencies";
import { decodeEventId, SprayMemoData } from "@/lib/events";

export const dynamic = "force-dynamic";

const RPC_URL = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://api.devnet.solana.com";
const CACHE_TTL_MS = 4000;

const feedCache = new Map<string, { ts: number; body: Record<string, unknown> }>();

export interface ParsedSprayItem {
  signature: string;
  blockTime: number | null;
  sender: string;
  guestName: string;
  currency: CurrencyCode;
  fiatAmount: number;
  usdValue: number;
  hostCurrencyValue: number;
  solSent: number;
  devnetScale: number;
  blessing: string;
  explorerUrl: string;
}

function parseSprayMemo(rawMemo: string | null | undefined): Partial<SprayMemoData> | null {
  if (!rawMemo) return null;
  const firstBrace = rawMemo.indexOf("{");
  if (firstBrace < 0) return null;

  const candidates = [rawMemo.slice(firstBrace)];
  const lastBrace = rawMemo.lastIndexOf("}");
  if (lastBrace > firstBrace) {
    candidates.push(rawMemo.slice(firstBrace, lastBrace + 1));
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as Partial<SprayMemoData>;
      if (parsed && parsed.app === "spray") {
        return parsed;
      }
    } catch {
      // keep trying candidate slices
    }
  }
  return null;
}

async function fetchSignaturesWithRetry(recipient: string) {
  const connection = new Connection(RPC_URL, "confirmed");
  const key = new PublicKey(recipient);
  try {
    return await connection.getSignaturesForAddress(key, { limit: 25 });
  } catch {
    await new Promise((resolve) => setTimeout(resolve, 450));
    return await connection.getSignaturesForAddress(key, { limit: 25 });
  }
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const event = decodeEventId(id);
  if (!event) {
    return NextResponse.json({ error: "Invalid celebration ID" }, { status: 404 });
  }

  const fresh = req.nextUrl.searchParams.get("fresh") === "1";
  const cacheKey = event.id;
  const cached = feedCache.get(cacheKey);
  if (!fresh && cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return NextResponse.json(cached.body, { status: 200 });
  }

  try {
    const [rates, signatures] = await Promise.all([
      getGlobalRates(),
      fetchSignaturesWithRetry(event.recipient),
    ]);

    const sprays: ParsedSprayItem[] = [];
    const isDemo = event.id.startsWith("demo-");

    for (const sigInfo of signatures) {
      if (sigInfo.err || !sigInfo.memo) continue;

      const sprayMemo = parseSprayMemo(sigInfo.memo);
      if (!sprayMemo) continue;

      if (!isDemo && sprayMemo.ev && sprayMemo.ev !== event.eventKey && sprayMemo.ev !== event.id) {
        continue;
      }

      const cur: CurrencyCode =
        sprayMemo.cur && isValidCurrency(sprayMemo.cur) ? sprayMemo.cur : event.currency;
      const fiatAmount = Number(sprayMemo.amt ?? 0);
      const scale = Number(sprayMemo.sc ?? 1) || 1;
      const usdValue = fiatToUsd(fiatAmount, cur, rates.prices);
      const hostCurrencyValue = usdToFiat(usdValue, event.currency, rates.prices);
      const solSent = fiatToSol(fiatAmount, cur, rates.prices) * scale;
      const guestName = (sprayMemo.from || "Anonymous Guest").slice(0, 24);

      sprays.push({
        signature: sigInfo.signature,
        blockTime: sigInfo.blockTime ?? null,
        sender: sprayMemo.from?.trim() || sigInfo.signature.slice(0, 8),
        guestName,
        currency: cur,
        fiatAmount: Math.round(fiatAmount * 100) / 100,
        usdValue: Math.round(usdValue * 100) / 100,
        hostCurrencyValue: Math.round(hostCurrencyValue * 100) / 100,
        solSent: Math.round(solSent * 100000) / 100000,
        devnetScale: scale,
        blessing: (sprayMemo.msg || "").slice(0, 64),
        explorerUrl: `https://explorer.solana.com/tx/${sigInfo.signature}?cluster=devnet`,
      });
    }

    const totalUsd = sprays.reduce((acc, s) => acc + s.usdValue, 0);
    const totalHostCurrency = usdToFiat(totalUsd, event.currency, rates.prices);
    const totalSolOnChain = sprays.reduce((acc, s) => acc + s.solSent, 0);

    const byGuest = new Map<
      string,
      { guestName: string; usdValue: number; count: number; currencies: Set<string> }
    >();
    for (const s of sprays) {
      const key = s.guestName.toLowerCase();
      const prev = byGuest.get(key) ?? {
        guestName: s.guestName,
        usdValue: 0,
        count: 0,
        currencies: new Set<string>(),
      };
      prev.usdValue += s.usdValue;
      prev.count += 1;
      prev.currencies.add(CURRENCIES[s.currency].label);
      byGuest.set(key, prev);
    }

    const leaderboard = Array.from(byGuest.values())
      .sort((a, b) => b.usdValue - a.usdValue)
      .slice(0, 10)
      .map((entry, idx) => ({
        rank: idx + 1,
        guestName: entry.guestName,
        usdValue: Math.round(entry.usdValue * 100) / 100,
        hostCurrencyValue: Math.round(usdToFiat(entry.usdValue, event.currency, rates.prices) * 100) / 100,
        count: entry.count,
        currencies: Array.from(entry.currencies),
      }));

    const body: Record<string, unknown> = {
      event,
      sprays,
      totals: {
        count: sprays.length,
        totalUsd: Math.round(totalUsd * 100) / 100,
        totalHostCurrency: Math.round(totalHostCurrency * 100) / 100,
        totalSolOnChain: Math.round(totalSolOnChain * 100000) / 100000,
        distinctCurrencies: Array.from(new Set(sprays.map((s) => CURRENCIES[s.currency].label))),
      },
      leaderboard,
      ratesUpdatedAt: rates.updatedAt,
      attribution: rates.attribution,
    };

    feedCache.set(cacheKey, { ts: Date.now(), body });
    return NextResponse.json(body, { status: 200 });
  } catch (err) {
    if (cached) {
      return NextResponse.json(cached.body, { status: 200 });
    }
    const message = err instanceof Error ? err.message : "Failed to load on-chain feed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
