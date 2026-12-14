import { PublicKey, SystemProgram, Transaction, TransactionInstruction } from "@solana/web3.js";
import { CurrencyCode, isValidCurrency } from "./currencies";

export type CulturalTheme = "wedding" | "owambe" | "lunar" | "shagun" | "stage";

export interface SprayEventMeta {
  id: string;
  eventKey: string;
  title: string;
  host: string;
  recipient: string;
  currency: CurrencyCode;
  theme: CulturalTheme;
  goalAsset: string;
  subtitle: string;
}

export const MEMO_PROGRAM_ID = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");

export const DEFAULT_DEMO_RECIPIENT = "GsbwXfJraMomNxBcjYLcG3mxkBUiyWXAB32fGbSQQRre";

export const BUILTIN_EVENTS: Record<string, SprayEventMeta> = {
  "demo-wedding": {
    id: "demo-wedding",
    eventKey: "demo-wedding",
    title: "Ada & Tunde's Global Wedding",
    host: "Ada & Tunde",
    recipient: DEFAULT_DEMO_RECIPIENT,
    currency: "usd",
    theme: "wedding",
    goalAsset: "pax-gold",
    subtitle: "Money Dance & Global Cashless Spray • Friends from 10+ currencies welcome",
  },
  "demo-owambe": {
    id: "demo-owambe",
    eventKey: "demo-owambe",
    title: "Chief Balogun 60th Owambe",
    host: "Balogun Family",
    recipient: DEFAULT_DEMO_RECIPIENT,
    currency: "ngn",
    theme: "owambe",
    goalAsset: "pax-gold",
    subtitle: "Zero paper waste • Spray Naira, Dollars, Pounds or Euros straight onto the wall",
  },
  "demo-lunar": {
    id: "demo-lunar",
    eventKey: "demo-lunar",
    title: "Lin Family Lunar Reunion",
    host: "Mei & Wei Lin",
    recipient: DEFAULT_DEMO_RECIPIENT,
    currency: "jpy",
    theme: "lunar",
    goalAsset: "nvidia-xstock",
    subtitle: "Digital Red Envelopes (Hongbao) settled instantly on Solana",
  },
  "demo-dj": {
    id: "demo-dj",
    eventKey: "demo-dj",
    title: "Midnight Rooftop DJ Set",
    host: "DJ Kairo Live",
    recipient: DEFAULT_DEMO_RECIPIENT,
    currency: "eur",
    theme: "stage",
    goalAsset: "usd-coin",
    subtitle: "Tip the stage live in your own currency • See your shoutout on the big screen",
  },
};

export const THEME_STYLES: Record<
  CulturalTheme,
  { label: string; emoji: string; badge: string; accent: string; gradient: string }
> = {
  wedding: {
    label: "Wedding Money Dance",
    emoji: "💍",
    badge: "Wedding Celebration",
    accent: "#F59E0B",
    gradient: "from-amber-500/20 via-emerald-500/10 to-slate-950",
  },
  owambe: {
    label: "Owambe / Party Spray",
    emoji: "🥁",
    badge: "Owambe Party",
    accent: "#10B981",
    gradient: "from-emerald-500/25 via-amber-500/10 to-slate-950",
  },
  lunar: {
    label: "Red Envelope / Hongbao",
    emoji: "🧧",
    badge: "Red Envelope",
    accent: "#EF4444",
    gradient: "from-rose-500/25 via-amber-500/10 to-slate-950",
  },
  shagun: {
    label: "Shagun / Blessing",
    emoji: "🪔",
    badge: "Shagun Gift",
    accent: "#F97316",
    gradient: "from-orange-500/25 via-yellow-500/10 to-slate-950",
  },
  stage: {
    label: "Live DJ / Creator Stage",
    emoji: "🎧",
    badge: "Live Stage Tip",
    accent: "#06B6D4",
    gradient: "from-cyan-500/20 via-purple-500/15 to-slate-950",
  },
};

interface CompactEventPayload {
  t: string;
  h: string;
  r: string;
  c: string;
  th: string;
  g: string;
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(b64u: string): string {
  const b64 = b64u.replace(/-/g, "+").replace(/_/g, "/");
  const pad = b64.length % 4 === 0 ? "" : "=".repeat(4 - (b64.length % 4));
  const bin = atob(b64 + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function deriveEventKey(id: string): string {
  if (BUILTIN_EVENTS[id]) return id;
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `ev_${(hash >>> 0).toString(36)}`;
}

export function encodeEventId(input: {
  title: string;
  host: string;
  recipient: string;
  currency: CurrencyCode;
  theme: CulturalTheme;
  goalAsset: string;
}): string {
  const payload: CompactEventPayload = {
    t: input.title.trim().slice(0, 48) || "Global Celebration",
    h: input.host.trim().slice(0, 32) || "Celebrant",
    r: input.recipient.trim(),
    c: input.currency,
    th: input.theme,
    g: input.goalAsset || "pax-gold",
  };
  return `ev_${toBase64Url(JSON.stringify(payload))}`;
}

export function decodeEventId(id: string): SprayEventMeta | null {
  if (BUILTIN_EVENTS[id]) {
    return BUILTIN_EVENTS[id];
  }
  if (!id.startsWith("ev_")) return null;
  try {
    const raw = JSON.parse(fromBase64Url(id.slice(3))) as Partial<CompactEventPayload>;
    if (!raw.r) return null;
    new PublicKey(raw.r);
    const currency: CurrencyCode = raw.c && isValidCurrency(raw.c) ? raw.c : "usd";
    const theme: CulturalTheme =
      raw.th && raw.th in THEME_STYLES ? (raw.th as CulturalTheme) : "wedding";
    return {
      id,
      eventKey: deriveEventKey(id),
      title: (raw.t || "Global Celebration").slice(0, 48),
      host: (raw.h || "Celebrant").slice(0, 32),
      recipient: raw.r,
      currency,
      theme,
      goalAsset: raw.g || "pax-gold",
      subtitle: `${THEME_STYLES[theme].label} • Hosted by ${raw.h || "Celebrant"}`,
    };
  } catch {
    return null;
  }
}

export interface SprayMemoData {
  app: "spray";
  ev: string;
  from: string;
  cur: CurrencyCode;
  amt: number;
  sc: number;
  msg: string;
}

export function buildSprayMemoText(input: {
  eventKey: string;
  guestName: string;
  currency: CurrencyCode;
  fiatAmount: number;
  devnetScale: number;
  blessing: string;
}): string {
  const payload: SprayMemoData = {
    app: "spray",
    ev: input.eventKey,
    from: (input.guestName.trim() || "Anonymous Guest").slice(0, 24),
    cur: input.currency,
    amt: Math.round(input.fiatAmount * 100) / 100,
    sc: input.devnetScale,
    msg: input.blessing.trim().slice(0, 64),
  };
  return JSON.stringify(payload);
}

export function buildSprayTransaction(params: {
  payer: PublicKey;
  recipient: PublicKey;
  lamports: number;
  recentBlockhash: string;
  eventKey: string;
  guestName: string;
  currency: CurrencyCode;
  fiatAmount: number;
  devnetScale: number;
  blessing: string;
}): Transaction {
  const safeLamports = Math.max(5_000, Math.round(params.lamports));
  const memoText = buildSprayMemoText(params);

  const tx = new Transaction();
  tx.recentBlockhash = params.recentBlockhash;
  tx.feePayer = params.payer;
  tx.add(
    SystemProgram.transfer({
      fromPubkey: params.payer,
      toPubkey: params.recipient,
      lamports: safeLamports,
    }),
    new TransactionInstruction({
      keys: [{ pubkey: params.payer, isSigner: true, isWritable: false }],
      programId: MEMO_PROGRAM_ID,
      data: Buffer.from(memoText, "utf8"),
    })
  );
  return tx;
}
