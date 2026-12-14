import { NextRequest, NextResponse } from "next/server";
import { Connection, LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { getGlobalRates } from "@/lib/coingecko";
import {
  CURRENCIES,
  CurrencyCode,
  fiatToSol,
  formatFiat,
  isValidCurrency,
} from "@/lib/currencies";
import { buildSprayTransaction, decodeEventId } from "@/lib/events";

export const dynamic = "force-dynamic";

const RPC_URL = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://api.devnet.solana.com";

const ACTION_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Accept-Action-Version, X-Accept-Blockchain-Ids",
  "Access-Control-Expose-Headers": "X-Action-Version, X-Blockchain-Ids",
  "X-Action-Version": "2.2.1",
  "X-Blockchain-Ids": "solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1",
};

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: ACTION_HEADERS });
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const event = decodeEventId(id);
  if (!event) {
    return NextResponse.json(
      { error: "Celebration not found" },
      { status: 404, headers: ACTION_HEADERS }
    );
  }

  const origin = req.nextUrl.origin;
  const cur = CURRENCIES[event.currency];
  let rateLine = "Live CoinGecko FX conversion at spray time.";
  try {
    const rates = await getGlobalRates();
    const solInCur = rates.prices.solana?.[event.currency];
    if (solInCur) {
      rateLine = `Live CoinGecko FX: 1 SOL = ${formatFiat(solInCur, event.currency)}.`;
    }
  } catch {
    // keep fallback description if rate API temporarily fails
  }

  const presets = cur.denominations.slice(0, 3);
  const baseHref = `/api/actions/spray/${encodeURIComponent(id)}`;

  return NextResponse.json(
    {
      type: "action",
      icon: `${origin}/api/og/${encodeURIComponent(id)}`,
      title: `Spray ${event.title}`,
      description: `Send cashless celebration bills to ${event.host} with your name on the live spray wall. ${rateLine} (Devnet 0.1x test scale enabled)`,
      label: "Spray Bills",
      links: {
        actions: [
          ...presets.map((amt) => ({
            type: "transaction",
            label: `Spray ${formatFiat(amt, event.currency)}`,
            href: `${baseHref}?amount=${amt}&currency=${event.currency}&from=Blink+Guest&scale=0.1`,
          })),
          {
            type: "transaction",
            label: "Spray Custom Amount",
            href: `${baseHref}?amount={amount}&currency={currency}&from={from}&msg={msg}&scale=0.1`,
            parameters: [
              {
                name: "currency",
                label: "Currency (usd, ngn, eur, gbp, jpy, inr)",
                type: "text",
                required: false,
              },
              {
                name: "amount",
                label: `Amount (${cur.label})`,
                type: "number",
                required: true,
              },
              {
                name: "from",
                label: "Your name for the spray wall",
                type: "text",
                required: false,
              },
              {
                name: "msg",
                label: "Blessing or shoutout (optional)",
                type: "text",
                required: false,
              },
            ],
          },
        ],
      },
    },
    { status: 200, headers: ACTION_HEADERS }
  );
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const event = decodeEventId(id);
  if (!event) {
    return NextResponse.json(
      { message: "Celebration not found" },
      { status: 404, headers: ACTION_HEADERS }
    );
  }

  try {
    const body = (await req.json()) as { account?: string };
    if (!body?.account) {
      return NextResponse.json(
        { message: "Missing payer account public key" },
        { status: 400, headers: ACTION_HEADERS }
      );
    }

    const payer = new PublicKey(body.account);
    const recipient = new PublicKey(event.recipient);

    const sp = req.nextUrl.searchParams;
    const rawCur = (sp.get("currency") || event.currency).toLowerCase();
    const currency: CurrencyCode = isValidCurrency(rawCur) ? rawCur : event.currency;
    const amount = Number(sp.get("amount") || CURRENCIES[currency].denominations[1] || 10);
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { message: "Amount must be greater than zero" },
        { status: 400, headers: ACTION_HEADERS }
      );
    }

    const scaleParam = Number(sp.get("scale") ?? "0.1");
    const devnetScale = scaleParam === 1 ? 1 : 0.1;
    const guestName = (sp.get("from") || "Celebration Guest").slice(0, 24);
    const blessing = (sp.get("msg") || "").slice(0, 64);

    const rates = await getGlobalRates();
    const solAmountFull = fiatToSol(amount, currency, rates.prices);
    const solToSend = Math.max(0.0001, solAmountFull * devnetScale);
    const lamports = Math.round(solToSend * LAMPORTS_PER_SOL);

    const connection = new Connection(RPC_URL, "confirmed");
    const { blockhash } = await connection.getLatestBlockhash("confirmed");

    const tx = buildSprayTransaction({
      payer,
      recipient,
      lamports,
      recentBlockhash: blockhash,
      eventKey: event.eventKey,
      guestName,
      currency,
      fiatAmount: amount,
      devnetScale,
      blessing,
    });

    const serialized = tx.serialize({
      requireAllSignatures: false,
      verifySignatures: false,
    });

    return NextResponse.json(
      {
        type: "transaction",
        transaction: Buffer.from(serialized).toString("base64"),
        message: `Sprayed ${formatFiat(amount, currency)} (~${solToSend.toFixed(4)} devnet SOL${devnetScale < 1 ? ", 0.1x test scale" : ""}) to ${event.host}!`,
      },
      { status: 200, headers: ACTION_HEADERS }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to build spray transaction";
    return NextResponse.json({ message }, { status: 400, headers: ACTION_HEADERS });
  }
}
