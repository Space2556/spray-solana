import { NextRequest, NextResponse } from "next/server";
import { Connection, LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { getGlobalRates } from "@/lib/coingecko";
import {
  CurrencyCode,
  CURRENCIES,
  fiatToUsd,
  isValidCurrency,
  usdToFiat,
} from "@/lib/currencies";
import { decodeEventId, SprayMemoData } from "@/lib/events";

export const dynamic = "force-dynamic";

const RPC_URL = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://api.devnet.solana.com";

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

function extractMemoTexts(instructions: unknown[]): string[] {
  const texts: string[] = [];
  for (const ix of instructions) {
    if (!ix || typeof ix !== "object") continue;
    const rec = ix as Record<string, unknown>;
    if (rec.program === "spl-memo" && typeof rec.parsed === "string") {
      texts.push(rec.parsed);
    } else if (
      rec.programId &&
      String(rec.programId) === "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr" &&
      typeof rec.parsed === "string"
    ) {
      texts.push(rec.parsed);
    }
  }
  return texts;
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const event = decodeEventId(id);
  if (!event) {
    return NextResponse.json({ error: "Invalid celebration ID" }, { status: 404 });
  }

  try {
    const [rates, signatures] = await Promise.all([
      getGlobalRates(),
      (async () => {
        const connection = new Connection(RPC_URL, "confirmed");
        return connection.getSignaturesForAddress(new PublicKey(event.recipient), {
          limit: 20,
        });
      })(),
    ]);

    const sprays: ParsedSprayItem[] = [];
    if (signatures.length > 0) {
      const connection = new Connection(RPC_URL, "confirmed");
      const validSigs = signatures.filter((s) => !s.err).map((s) => s.signature);
      if (validSigs.length > 0) {
        const parsedTxs = await connection.getParsedTransactions(validSigs, {
          maxSupportedTransactionVersion: 0,
        });

        for (let i = 0; i < parsedTxs.length; i++) {
          const tx = parsedTxs[i];
          const sig = validSigs[i];
          if (!tx || !tx.transaction?.message?.instructions) continue;

          const memos = extractMemoTexts(tx.transaction.message.instructions as unknown[]);
          let sprayMemo: Partial<SprayMemoData> | null = null;
          for (const raw of memos) {
            try {
              const parsed = JSON.parse(raw) as Partial<SprayMemoData>;
              if (parsed && parsed.app === "spray") {
                sprayMemo = parsed;
                break;
              }
            } catch {
              // ignore non-JSON memos
            }
          }

          if (!sprayMemo) continue;
          const isDemo = event.id.startsWith("demo-");
          if (!isDemo && sprayMemo.ev && sprayMemo.ev !== event.eventKey && sprayMemo.ev !== event.id) {
            continue;
          }

          const cur: CurrencyCode =
            sprayMemo.cur && isValidCurrency(sprayMemo.cur) ? sprayMemo.cur : event.currency;
          const fiatAmount = Number(sprayMemo.amt ?? 0);
          const scale = Number(sprayMemo.sc ?? 1) || 1;

          // Compute actual SOL transferred to recipient from pre/post balances
          const accountKeys = tx.transaction.message.accountKeys ?? [];
          const recipientIdx = accountKeys.findIndex(
            (k) => k.pubkey.toBase58() === event.recipient
          );
          let lamportsReceived = 0;
          if (recipientIdx >= 0 && tx.meta?.postBalances && tx.meta?.preBalances) {
            lamportsReceived = Math.max(
              0,
              tx.meta.postBalances[recipientIdx] - tx.meta.preBalances[recipientIdx]
            );
          }
          const solSent = lamportsReceived / LAMPORTS_PER_SOL;
          const usdValue =
            fiatAmount > 0
              ? fiatToUsd(fiatAmount, cur, rates.prices)
              : solSent * (rates.prices.solana?.usd ?? 0) * (1 / scale);
          const hostCurrencyValue = usdToFiat(usdValue, event.currency, rates.prices);
          const payerKey = accountKeys[0]?.pubkey?.toBase58?.() ?? "";

          sprays.push({
            signature: sig,
            blockTime: tx.blockTime ?? null,
            sender: payerKey,
            guestName: (sprayMemo.from || "Anonymous Guest").slice(0, 24),
            currency: cur,
            fiatAmount: fiatAmount > 0 ? fiatAmount : Math.round(usdToFiat(usdValue, cur, rates.prices) * 100) / 100,
            usdValue: Math.round(usdValue * 100) / 100,
            hostCurrencyValue: Math.round(hostCurrencyValue * 100) / 100,
            solSent: Math.round(solSent * 100000) / 100000,
            devnetScale: scale,
            blessing: (sprayMemo.msg || "").slice(0, 64),
            explorerUrl: `https://explorer.solana.com/tx/${sig}?cluster=devnet`,
          });
        }
      }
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

    return NextResponse.json(
      {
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
      },
      { status: 200 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load on-chain feed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
