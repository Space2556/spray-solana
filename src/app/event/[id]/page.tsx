"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { LAMPORTS_PER_SOL, Transaction, TransactionMessage, VersionedTransaction } from "@solana/web3.js";
import confetti from "canvas-confetti";
import { QRCodeSVG } from "qrcode.react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Flame,
  QrCode,
  RefreshCw,
  Send,
  Sparkles,
  TrendingUp,
  Tv,
  Volume2,
  VolumeX,
  Wallet,
} from "lucide-react";
import { ConnectWalletButton, WalletHelp } from "@/components/SolanaWalletProvider";
import {
  CURRENCIES,
  CURRENCY_LIST,
  CurrencyCode,
  fiatToSol,
  fiatToUsd,
  formatFiat,
  RatesPayload,
  usdToFiat,
} from "@/lib/currencies";
import { decodeEventId, THEME_STYLES } from "@/lib/events";

interface FeedSpray {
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

interface FeedResponse {
  event: NonNullable<ReturnType<typeof decodeEventId>>;
  sprays: FeedSpray[];
  totals: {
    count: number;
    totalUsd: number;
    totalHostCurrency: number;
    totalSolOnChain: number;
    distinctCurrencies: string[];
  };
  leaderboard: Array<{
    rank: number;
    guestName: string;
    usdValue: number;
    hostCurrencyValue: number;
    count: number;
    currencies: string[];
  }>;
  ratesUpdatedAt: string;
  attribution: string;
}

interface GrowthSeries {
  id: string;
  label: string;
  category: string;
  changePct: number;
  startPriceUsd: number;
  endPriceUsd: number;
  points: Array<{ date: string; pct: number }>;
}

interface FlyingBill {
  id: number;
  label: string;
  leftPct: number;
  color: string;
}

const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function encodeBase58(bytes: Uint8Array): string {
  if (bytes.length === 0) return "";
  const digits = [0];
  for (let i = 0; i < bytes.length; i++) {
    let carry = bytes[i];
    for (let j = 0; j < digits.length; j++) {
      carry += digits[j] << 8;
      digits[j] = carry % 58;
      carry = (carry / 58) | 0;
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = (carry / 58) | 0;
    }
  }
  let out = "";
  for (let i = 0; i < bytes.length && bytes[i] === 0; i++) {
    out += "1";
  }
  for (let i = digits.length - 1; i >= 0; i--) {
    out += BASE58_ALPHABET[digits[i]];
  }
  return out;
}

function normalizeSignatureToBase58(sig: string): string {
  if (/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(sig)) {
    return sig;
  }
  try {
    const bin = atob(sig);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return encodeBase58(bytes);
  } catch {
    return sig;
  }
}

function playBillFlickSound() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(520, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(980, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 200);
  } catch {
    // ignore audio block
  }
}

export default function EventSprayPage() {
  const params = useParams<{ id: string }>();
  const rawId = decodeURIComponent(params?.id || "demo-wedding");
  const event = useMemo(() => decodeEventId(rawId), [rawId]);

  const { connection } = useConnection();
  const { publicKey, sendTransaction, signTransaction } = useWallet();

  const [activeTab, setActiveTab] = useState<"spray" | "vault" | "share">("spray");
  const [rates, setRates] = useState<RatesPayload | null>(null);
  const [feed, setFeed] = useState<FeedResponse | null>(null);
  const [growth, setGrowth] = useState<GrowthSeries[]>([]);
  const [loadingFeed, setLoadingFeed] = useState(true);

  const [sprayCurrency, setSprayCurrency] = useState<CurrencyCode>(event?.currency ?? "usd");
  const [stackAmount, setStackAmount] = useState<number>(20);
  const [billsCount, setBillsCount] = useState<number>(0);
  const [guestName, setGuestName] = useState<string>("");
  const [blessing, setBlessing] = useState<string>("");
  const [devnetScale, setDevnetScale] = useState<0.1 | 1>(0.1);
  const [soundOn, setSoundOn] = useState<boolean>(true);
  const [flyingBills, setFlyingBills] = useState<FlyingBill[]>([]);
  const billSeq = useRef(0);

  const [sending, setSending] = useState(false);
  const [airdropping, setAirdropping] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: "ok" | "err"; text: string; url?: string } | null>(
    null
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [walletSolBalance, setWalletSolBalance] = useState<number | null>(null);

  useEffect(() => {
    if (event) {
      setSprayCurrency(event.currency);
      const denoms = CURRENCIES[event.currency].denominations;
      setStackAmount(denoms[1] ?? denoms[0] ?? 10);
    }
  }, [event]);

  const refreshAll = useCallback(async (fresh = false) => {
    if (!event) return;
    try {
      const feedUrl = `/api/events/${encodeURIComponent(rawId)}/feed${fresh ? "?fresh=1" : ""}`;
      const [ratesRes, feedRes] = await Promise.all([
        fetch("/api/rates").then((r) => r.json()),
        fetch(feedUrl).then((r) => r.json()),
      ]);
      if (!ratesRes.error) setRates(ratesRes);
      if (!feedRes.error) setFeed(feedRes);
    } catch {
      // handled gracefully
    } finally {
      setLoadingFeed(false);
    }
  }, [event, rawId]);

  useEffect(() => {
    refreshAll();
    fetch("/api/growth?days=90")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.series)) setGrowth(d.series);
      })
      .catch(() => {});
  }, [refreshAll]);

  useEffect(() => {
    if (!publicKey) {
      setWalletSolBalance(null);
      return;
    }
    connection
      .getBalance(publicKey)
      .then((lam) => setWalletSolBalance(lam / LAMPORTS_PER_SOL))
      .catch(() => {});
  }, [publicKey, connection]);

  if (!event) {
    return (
      <div className="min-h-screen bg-[#06090F] text-white flex flex-col items-center justify-center p-6 text-center space-y-4">
        <h1 className="text-2xl font-black">Celebration Room Not Found</h1>
        <p className="text-sm text-slate-400">
          This celebration link may be malformed or missing its recipient address.
        </p>
        <Link
          href="/"
          className="rounded-xl bg-emerald-400 px-5 py-2.5 text-sm font-bold text-slate-950"
        >
          Back to Home
        </Link>
      </div>
    );
  }

  const theme = THEME_STYLES[event.theme];
  const curCfg = CURRENCIES[sprayCurrency];
  const hostCfg = CURRENCIES[event.currency];

  const estUsd = rates ? fiatToUsd(stackAmount, sprayCurrency, rates.prices) : 0;
  const estSolFull = rates ? fiatToSol(stackAmount, sprayCurrency, rates.prices) : 0;
  const estSolSend = Math.max(0.0001, estSolFull * devnetScale);

  function flickBill(denom: number) {
    setStackAmount((prev) => Math.round((prev + denom) * 100) / 100);
    setBillsCount((c) => c + 1);
    if (soundOn) playBillFlickSound();
    const id = ++billSeq.current;
    const leftPct = 20 + Math.floor(Math.random() * 60);
    setFlyingBills((prev) => [
      ...prev.slice(-10),
      { id, label: formatFiat(denom, sprayCurrency), leftPct, color: curCfg.noteColor },
    ]);
    setTimeout(() => {
      setFlyingBills((prev) => prev.filter((b) => b.id !== id));
    }, 750);
  }

  async function handleAirdrop() {
    if (!publicKey) {
      setStatusMsg({ type: "err", text: "Connect your Solana wallet first to get test SOL." });
      return;
    }
    setAirdropping(true);
    setStatusMsg(null);
    try {
      const sig = await connection.requestAirdrop(publicKey, LAMPORTS_PER_SOL);
      await connection.confirmTransaction(sig, "confirmed");
      const bal = await connection.getBalance(publicKey);
      setWalletSolBalance(bal / LAMPORTS_PER_SOL);
      setStatusMsg({
        type: "ok",
        text: "Received 1 free Devnet SOL! You are ready to spray.",
        url: `https://explorer.solana.com/tx/${sig}?cluster=devnet`,
      });
    } catch {
      try {
        await navigator.clipboard.writeText(publicKey.toBase58());
      } catch {
        // ignore clipboard denial
      }
      window.open("https://faucet.solana.com/", "_blank", "noopener,noreferrer");
      setStatusMsg({
        type: "ok",
        text: "Devnet web faucet opened and your wallet address was copied. Paste at faucet.solana.com for free test SOL.",
        url: "https://faucet.solana.com/",
      });
    } finally {
      setAirdropping(false);
    }
  }

  async function handleSprayOnChain() {
    if (!publicKey) {
      setStatusMsg({ type: "err", text: "Please connect a Solana wallet (Devnet) at top right." });
      return;
    }
    if (stackAmount <= 0) {
      setStatusMsg({ type: "err", text: "Tap at least one bill to add to your spray stack." });
      return;
    }

    setSending(true);
    setStatusMsg(null);
    try {
      const bal = await connection.getBalance(publicKey);
      setWalletSolBalance(bal / LAMPORTS_PER_SOL);
      const estLamports = Math.round(estSolSend * LAMPORTS_PER_SOL);
      if (bal < Math.max(20000, estLamports + 10000)) {
        setStatusMsg({
          type: "err",
          text: "Your wallet has no Devnet SOL. Tap Get 1 Devnet SOL, fund this address, then spray again.",
        });
        return;
      }

      const qs = new URLSearchParams({
        amount: String(stackAmount),
        currency: sprayCurrency,
        from: guestName.trim() || "Celebration Guest",
        msg: blessing.trim(),
        scale: String(devnetScale),
      });

      const res = await fetch(`/api/actions/spray/${encodeURIComponent(rawId)}?${qs.toString()}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ account: publicKey.toBase58() }),
      });
      const json = (await res.json()) as { transaction?: string; message?: string; error?: string };
      if (!res.ok || !json.transaction) {
        throw new Error(json.message || json.error || "Failed to construct Solana transaction");
      }

      const rawBytes = Uint8Array.from(atob(json.transaction), (c) => c.charCodeAt(0));
      const decoded = Transaction.from(rawBytes);
      const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");
      const messageV0 = new TransactionMessage({
        payerKey: publicKey,
        recentBlockhash: blockhash,
        instructions: decoded.instructions,
      }).compileToV0Message();
      const vtx = new VersionedTransaction(messageV0);

      let rawSig: string;
      try {
        rawSig = await sendTransaction(vtx, connection, { preflightCommitment: "confirmed" });
      } catch (sendErr) {
        const msg = sendErr instanceof Error ? sendErr.message : String(sendErr);
        const isRejected = /user rejected|rejected|cancelled|canceled/i.test(msg);
        if (signTransaction && !isRejected) {
          const signed = await signTransaction(vtx);
          rawSig = await connection.sendRawTransaction(signed.serialize(), {
            preflightCommitment: "confirmed",
          });
        } else {
          throw sendErr;
        }
      }
      const sig = normalizeSignatureToBase58(rawSig);
      await connection.confirmTransaction(
        { signature: sig, blockhash, lastValidBlockHeight },
        "confirmed"
      );

      confetti({
        particleCount: 95,
        spread: 75,
        origin: { y: 0.6 },
        colors: ["#10B981", "#F59E0B", "#34D399", "#FBBF24"],
      });

      setStatusMsg({
        type: "ok",
        text: json.message || `Sprayed ${formatFiat(stackAmount, sprayCurrency)} on Solana!`,
        url: `https://explorer.solana.com/tx/${sig}?cluster=devnet`,
      });
      setBillsCount(0);
      const newBal = await connection.getBalance(publicKey);
      setWalletSolBalance(newBal / LAMPORTS_PER_SOL);
      setTimeout(() => refreshAll(true), 1500);
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      let friendly = rawMsg || "Transaction cancelled or failed";
      if (/insufficient|0x1|debit an account/i.test(rawMsg)) {
        friendly =
          "Your wallet has no Devnet SOL. Tap Get 1 Devnet SOL, fund this address, then spray again.";
      } else if (/user rejected|rejected|cancelled|canceled/i.test(rawMsg)) {
        friendly = "You cancelled the request in your wallet.";
      } else if (/missing signature|signature verification/i.test(rawMsg)) {
        friendly =
          "Your wallet did not sign. Make sure it is set to Devnet and has test SOL, then try again.";
      }
      setStatusMsg({
        type: "err",
        text: friendly,
      });
    } finally {
      setSending(false);
    }
  }

  function downloadThankYouCsv() {
    if (!feed) return;
    const rows = [
      ["Guest Name", "Original Amount", "Currency", "USD Equivalent", "Blessing", "Solana Tx"],
      ...feed.sprays.map((s) => [
        `"${s.guestName.replace(/"/g, '""')}"`,
        String(s.fiatAmount),
        s.currency.toUpperCase(),
        s.usdValue.toFixed(2),
        `"${s.blessing.replace(/"/g, '""')}"`,
        s.explorerUrl,
      ]),
    ];
    const blob = new Blob([rows.map((r) => r.join(",")).join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${event?.eventKey || "spray"}-thank-you-list.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const pageUrl = origin ? `${origin}/event/${rawId}` : `/event/${rawId}`;
  const wallUrl = origin ? `${origin}/event/${rawId}/wall` : `/event/${rawId}/wall`;
  const actionUrl = origin ? `${origin}/api/actions/spray/${rawId}` : `/api/actions/spray/${rawId}`;
  const dialBlinkUrl = origin ? `https://dial.to/?action=solana-action:${encodeURIComponent(actionUrl)}` : "#";

  function copyText(key: string, text: string) {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    });
  }

  // Vault RWA calculations
  const vaultBaseUsd = feed && feed.totals.totalUsd > 0 ? feed.totals.totalUsd : 1000;
  const vaultBaseIsSample = !feed || feed.totals.totalUsd <= 0;

  return (
    <div className="min-h-screen bg-[#06090F] text-slate-50 flex flex-col overflow-x-hidden">
      {/* Header */}
      <header className="border-b border-white/10 bg-[#06090F]/95 backdrop-blur sticky top-0 z-30">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 gap-2 sm:gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
            <Link
              href="/"
              className="shrink-0 rounded-xl border border-white/10 bg-white/5 p-2 hover:bg-white/10 transition"
              title="Back to Home"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <span className="text-lg shrink-0">{theme.emoji}</span>
                <h1 className="font-black text-sm sm:text-lg truncate">{event.title}</h1>
              </div>
              <p className="text-xs text-slate-400 truncate">
                Host: {event.host} • Default {hostCfg.symbol} {hostCfg.label}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href={`/event/${encodeURIComponent(rawId)}/wall`}
              className="shrink-0 inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/10 px-2.5 sm:px-3 py-2 text-xs font-bold text-amber-300 hover:bg-amber-500/20 transition"
            >
              <Tv className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Projector Wall</span>
            </Link>
            <ConnectWalletButton />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 space-y-6">
        {/* Live Celebration Summary Banner */}
        <section
          className={`rounded-3xl border border-white/15 bg-gradient-to-br ${theme.gradient} p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4`}
        >
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-0.5 text-[11px] font-bold text-emerald-300">
              <Sparkles className="h-3 w-3" /> {theme.badge} • Solana Devnet
            </span>
            <div className="text-3xl sm:text-4xl font-black tracking-tight">
              {feed ? formatFiat(feed.totals.totalHostCurrency, event.currency) : "..."}
            </div>
            <div className="text-xs text-slate-300">
              {feed
                ? `${feed.totals.count} on-chain sprays • ~$${feed.totals.totalUsd.toLocaleString()} USD across ${
                    feed.totals.distinctCurrencies.length || 1
                  } currencies`
                : "Fetching live on-chain spray ledger..."}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(["spray", "vault", "share"] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`rounded-xl px-4 py-2.5 text-xs font-extrabold transition cursor-pointer ${
                  activeTab === tab
                    ? "bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-500/20"
                    : "border border-white/15 bg-slate-950/60 text-slate-300 hover:bg-white/10"
                }`}
              >
                {tab === "spray"
                  ? "💸 Spray Bills"
                  : tab === "vault"
                  ? "🪙 Gift Vault & RWA"
                  : "🔗 Share & Blink"}
              </button>
            ))}
          </div>
        </section>

        {/* TAB 1: SPRAY BILLS */}
        {activeTab === "spray" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Interactive Bill Pad */}
            <div className="lg:col-span-7 min-w-0 rounded-3xl border border-white/15 bg-slate-900/70 p-5 sm:p-6 space-y-5 relative overflow-hidden">
              {/* Flying animated bills */}
              <div className="pointer-events-none absolute inset-x-0 bottom-20 h-56 overflow-hidden z-20">
                {flyingBills.map((b) => (
                  <div
                    key={b.id}
                    style={{ left: `${b.leftPct}%`, borderColor: b.color }}
                    className="animate-bill-fly absolute bottom-0 rounded-xl border-2 bg-slate-900/95 px-4 py-2 text-sm font-black text-emerald-300 shadow-xl"
                  >
                    {b.label}
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-extrabold">Tap Bills to Build Your Spray</h2>
                  <p className="text-xs text-slate-400">
                    Pick your own home currency. CoinGecko converts live at checkout.
                  </p>
                </div>
                <div className="flex items-center gap-2 min-w-0 max-w-full">
                  <button
                    type="button"
                    onClick={() => setSoundOn((s) => !s)}
                    className="shrink-0 rounded-xl border border-white/15 bg-slate-950 p-2 text-slate-300 hover:text-white cursor-pointer"
                    title="Toggle bill flick sound"
                  >
                    {soundOn ? <Volume2 className="h-4 w-4 text-emerald-400" /> : <VolumeX className="h-4 w-4" />}
                  </button>
                  <select
                    value={sprayCurrency}
                    onChange={(e) => {
                      const next = e.target.value as CurrencyCode;
                      setSprayCurrency(next);
                      setStackAmount(CURRENCIES[next].denominations[1] ?? 10);
                      setBillsCount(0);
                    }}
                    className="min-w-0 max-w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-xs font-bold text-white"
                  >
                    {CURRENCY_LIST.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.symbol} {c.label} ({c.ritualHint})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Banknote Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {curCfg.denominations.map((denom) => (
                  <button
                    key={denom}
                    type="button"
                    onClick={() => flickBill(denom)}
                    className="group relative rounded-2xl border border-emerald-400/30 bg-gradient-to-br from-emerald-950/80 via-slate-900 to-amber-950/40 p-4 text-left hover:border-emerald-300 active:scale-95 transition cursor-pointer shadow-md"
                  >
                    <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-emerald-400/80">
                      <span>{curCfg.label} NOTE</span>
                      <span>+TAP</span>
                    </div>
                    <div className="mt-2 text-2xl font-black text-white">
                      {formatFiat(denom, sprayCurrency)}
                    </div>
                    <div className="mt-1 text-[11px] text-slate-400">
                      {rates
                        ? `≈ $${fiatToUsd(denom, sprayCurrency, rates.prices).toFixed(2)} USD`
                        : "Live FX"}
                    </div>
                  </button>
                ))}
              </div>

              {/* Stack Summary + Custom Amount */}
              <div className="rounded-2xl border border-white/10 bg-slate-950/80 p-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs text-slate-400">
                    Your Spray Stack {billsCount > 0 ? `(${billsCount} bills flicked)` : ""}
                  </div>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-2xl font-black text-emerald-300">
                      {formatFiat(stackAmount, sprayCurrency)}
                    </span>
                    <span className="text-xs text-slate-400">
                      ≈ ${estUsd.toFixed(2)} USD → {estSolSend.toFixed(4)} devnet SOL
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={stackAmount}
                    onChange={(e) => setStackAmount(Math.max(0, Number(e.target.value)))}
                    className="w-28 rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-sm font-mono text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setStackAmount(0);
                      setBillsCount(0);
                    }}
                    className="rounded-xl border border-white/15 px-3 py-2 text-xs text-slate-400 hover:text-white cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>

              {/* Guest Details + Devnet Controls */}
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Your Name (shown on Projector Wall)
                  </label>
                  <input
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="e.g. Uncle Chidi / Maya"
                    maxLength={24}
                    className="w-full rounded-xl border border-white/15 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Blessing / Shoutout
                  </label>
                  <input
                    value={blessing}
                    onChange={(e) => setBlessing(e.target.value)}
                    placeholder="e.g. Forever happy! 🎉"
                    maxLength={64}
                    className="w-full rounded-xl border border-white/15 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/20 bg-amber-500/5 px-3.5 py-2.5 text-xs">
                <label className="flex items-center gap-2 cursor-pointer text-amber-200 font-semibold">
                  <input
                    type="checkbox"
                    checked={devnetScale === 0.1}
                    onChange={(e) => setDevnetScale(e.target.checked ? 0.1 : 1)}
                    className="accent-amber-400"
                  />
                  Devnet 1/10x Test Scale (saves test SOL while recording full face value)
                </label>
                <div className="flex items-center gap-2">
                  {walletSolBalance !== null && (
                    <span className="text-slate-300 font-mono">
                      Bal: {walletSolBalance.toFixed(3)} SOL
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={handleAirdrop}
                    disabled={airdropping}
                    className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold text-emerald-300 hover:bg-white/20 disabled:opacity-50 cursor-pointer"
                  >
                    <Wallet className="h-3 w-3" />
                    {airdropping ? "Airdropping..." : "Get 1 Devnet SOL"}
                  </button>
                </div>
              </div>

              {statusMsg && (
                <div
                  className={`rounded-xl border p-3 text-xs flex flex-wrap items-start justify-between gap-2 min-w-0 ${
                    statusMsg.type === "ok"
                      ? "border-emerald-400/40 bg-emerald-500/10 text-emerald-200"
                      : "border-rose-400/40 bg-rose-500/10 text-rose-200"
                  }`}
                >
                  <div className="flex items-start gap-2 min-w-0 flex-1">
                    {statusMsg.type === "ok" ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    )}
                    <span className="min-w-0 break-words [overflow-wrap:anywhere]">
                      {statusMsg.text}
                    </span>
                  </div>
                  {statusMsg.url && (
                    <a
                      href={statusMsg.url}
                      target="_blank"
                      rel="noreferrer"
                      className="shrink-0 inline-flex items-center gap-1 font-bold underline"
                    >
                      Solana Explorer <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              )}

              <WalletHelp />

              <button
                type="button"
                onClick={handleSprayOnChain}
                disabled={sending}
                className="w-full rounded-2xl bg-gradient-to-r from-emerald-400 to-amber-400 py-4 text-sm font-black text-slate-950 shadow-xl shadow-emerald-500/20 hover:opacity-95 disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Send className="h-4 w-4" />
                {sending
                  ? "Confirming on Solana Devnet..."
                  : `Spray ${formatFiat(stackAmount, sprayCurrency)} Now (On-Chain)`}
              </button>
            </div>

            {/* Live On-Chain Guestbook & Top Sprayers */}
            <div className="lg:col-span-5 min-w-0 space-y-4">
              <div className="rounded-3xl border border-white/15 bg-slate-900/70 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Flame className="h-4 w-4 text-amber-400" />
                    <h3 className="font-extrabold text-sm">Top Sprayers Leaderboard</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => refreshAll(true)}
                    className="text-xs text-slate-400 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Refresh
                  </button>
                </div>

                {loadingFeed ? (
                  <p className="text-xs text-slate-400">Loading on-chain ledger...</p>
                ) : feed && feed.leaderboard.length > 0 ? (
                  <div className="space-y-2">
                    {feed.leaderboard.map((row) => (
                      <div
                        key={row.guestName}
                        className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/70 px-3.5 py-2.5 text-xs"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-400/20 font-black text-amber-300">
                            {row.rank}
                          </span>
                          <div>
                            <div className="font-bold text-white">{row.guestName}</div>
                            <div className="text-[11px] text-slate-400">
                              {row.count} spray{row.count > 1 ? "s" : ""} •{" "}
                              {row.currencies.join(", ")}
                            </div>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-bold text-emerald-300">
                            {formatFiat(row.hostCurrencyValue, event.currency)}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            ${row.usdValue.toFixed(2)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-white/15 p-5 text-center text-xs text-slate-400">
                    No on-chain sprays yet for this wallet. Connect your Devnet wallet and be the
                    first to rain bills!
                  </div>
                )}
              </div>

              <div className="rounded-3xl border border-white/15 bg-slate-900/70 p-5 space-y-3">
                <h3 className="font-extrabold text-sm">Recent On-Chain Sprays</h3>
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {feed?.sprays.slice(0, 10).map((s) => (
                    <div
                      key={s.signature}
                      className="rounded-xl border border-white/10 bg-slate-950/70 p-3 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white">{s.guestName}</span>
                        <span className="font-bold text-emerald-300">
                          {formatFiat(s.fiatAmount, s.currency)}
                        </span>
                      </div>
                      {s.blessing && <p className="text-slate-300 italic">“{s.blessing}”</p>}
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span>
                          {s.solSent.toFixed(4)} SOL • {s.currency.toUpperCase()}
                        </span>
                        <a
                          href={s.explorerUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-emerald-400 hover:underline inline-flex items-center gap-1"
                        >
                          Verify Tx <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    </div>
                  ))}
                  {(!feed || feed.sprays.length === 0) && (
                    <p className="text-xs text-slate-500">Waiting for first celebration gift...</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: CELEBRANT GIFT VAULT & RWA GROWTH */}
        {activeTab === "vault" && (
          <div className="space-y-6">
            <div className="rounded-3xl border border-white/15 bg-slate-900/70 p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-black flex items-center gap-2">
                    <TrendingUp className="h-5 w-5 text-amber-400" />
                    Celebrant Gift Vault: What If You Stack Your Gifts?
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">
                    {vaultBaseIsSample
                      ? `Previewing a $1,000 gift pool until this celebration receives its first spray. Live 90-day asset history from CoinGecko API.`
                      : `Comparing your live $${vaultBaseUsd.toFixed(
                          2
                        )} celebration pool across Cash, Digital Dollars, Tokenized Gold & Tokenized Stocks over the last 90 days.`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={downloadThankYouCsv}
                  disabled={!feed || feed.sprays.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-40 px-4 py-2 text-xs font-bold cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" /> Download Thank-You CSV
                </button>
              </div>

              {/* Comparison Cards */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {growth.map((s) => {
                  const endValUsd = vaultBaseUsd * (1 + s.changePct / 100);
                  const endValHost = rates
                    ? usdToFiat(endValUsd, event.currency, rates.prices)
                    : endValUsd;
                  return (
                    <div
                      key={s.id}
                      className="rounded-2xl border border-white/10 bg-slate-950/80 p-4 space-y-2"
                    >
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        {s.category}
                      </div>
                      <div className="font-bold text-sm text-white">{s.label}</div>
                      <div className="text-2xl font-black text-emerald-300">
                        {rates ? formatFiat(endValHost, event.currency) : `$${endValUsd.toFixed(0)}`}
                      </div>
                      <div
                        className={`text-xs font-bold ${
                          s.changePct >= 0 ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        90d CoinGecko return: {s.changePct >= 0 ? "+" : ""}
                        {s.changePct}%
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* SVG Multi-Series 90-Day Chart */}
              {growth.length > 0 && (
                <div className="rounded-2xl border border-white/10 bg-slate-950/70 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-200">
                      90-Day Normalized Asset Performance (% Change from Day 0)
                    </span>
                    <div className="flex flex-wrap gap-3">
                      {growth.map((s, idx) => {
                        const colors = ["#94A3B8", "#F59E0B", "#10B981", "#38BDF8"];
                        return (
                          <span key={s.id} className="inline-flex items-center gap-1.5 text-slate-300">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: colors[idx % colors.length] }}
                            />
                            {s.label}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <GrowthSvgChart series={growth} />
                </div>
              )}

              <p className="text-[11px] text-slate-500">
                Historical performance comparisons are calculated by SPRAY using CoinGecko API market
                data and are not CoinGecko investment ratings or future guarantees.{" "}
                <a
                  href="https://www.coingecko.com/en/api"
                  target="_blank"
                  rel="noreferrer"
                  className="text-emerald-400 hover:underline"
                >
                  Data powered by CoinGecko API
                </a>
                .
              </p>
            </div>
          </div>
        )}

        {/* TAB 3: SHARE & SOLANA BLINK */}
        {activeTab === "share" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-5 min-w-0 rounded-3xl border border-white/15 bg-slate-900/70 p-6 flex flex-col items-center text-center space-y-4">
              <div className="flex items-center gap-2 text-sm font-extrabold">
                <QrCode className="h-4 w-4 text-emerald-400" /> Table & Screen QR Code
              </div>
              <div className="rounded-2xl bg-white p-3 max-w-full">
                <QRCodeSVG
                  value={pageUrl}
                  size={200}
                  style={{ width: "100%", height: "auto", maxWidth: 200 }}
                />
              </div>
              <p className="text-xs text-slate-400">
                Print for wedding tables or display on screens. Guests scan and spray in under 10
                seconds.
              </p>
              <Link
                href={`/event/${encodeURIComponent(rawId)}/wall`}
                className="w-full rounded-xl bg-amber-400 text-slate-950 font-black py-3 text-xs flex items-center justify-center gap-2"
              >
                <Tv className="h-4 w-4" /> Open Live Venue Projector Wall
              </Link>
            </div>

            <div className="lg:col-span-7 min-w-0 rounded-3xl border border-white/15 bg-slate-900/70 p-6 space-y-4">
              <h2 className="text-lg font-extrabold">Solana Actions & Blinks v2 Links</h2>
              <p className="text-xs text-slate-400">
                Share the Blink URL on X, WhatsApp, or Telegram. Compatible Solana wallets render
                quick-spray buttons directly inline.
              </p>

              {[
                { key: "page", label: "Celebration Spray Link", value: pageUrl },
                { key: "wall", label: "Venue Projector Wall Link", value: wallUrl },
                { key: "action", label: "Solana Action API Endpoint", value: actionUrl },
                { key: "blink", label: "Dial.to Blink Inspector Link", value: dialBlinkUrl },
              ].map((item) => (
                <div
                  key={item.key}
                  className="rounded-xl border border-white/10 bg-slate-950 p-3 flex items-center justify-between gap-3 min-w-0"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-bold text-emerald-400">{item.label}</div>
                    <div className="text-xs font-mono text-slate-300 truncate">{item.value}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyText(item.key, item.value)}
                    className="shrink-0 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold hover:bg-white/10 cursor-pointer inline-flex items-center gap-1"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {copiedKey === item.key ? "Copied!" : "Copy"}
                  </button>
                </div>
              ))}

              {/* In-App Blink Card Preview */}
              <div className="rounded-2xl border border-emerald-400/30 bg-slate-950 p-4 space-y-3">
                <div className="text-[11px] font-bold text-amber-300 uppercase">
                  Live Blink Card Preview
                </div>
                <div className="text-sm font-black">{event.title}</div>
                <p className="text-xs text-slate-400">
                  Live CoinGecko FX:{" "}
                  {rates
                    ? `1 SOL = ${formatFiat(rates.prices.solana?.[event.currency] ?? 0, event.currency)}`
                    : "Loading..."}
                </p>
                <div className="flex flex-wrap gap-2">
                  {CURRENCIES[event.currency].denominations.slice(0, 3).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        setSprayCurrency(event.currency);
                        setStackAmount(d);
                        setActiveTab("spray");
                      }}
                      className="rounded-xl bg-emerald-400/15 border border-emerald-400/40 px-3 py-1.5 text-xs font-bold text-emerald-300 hover:bg-emerald-400/25 cursor-pointer"
                    >
                      Spray {formatFiat(d, event.currency)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function GrowthSvgChart({ series }: { series: GrowthSeries[] }) {
  const colors = ["#94A3B8", "#F59E0B", "#10B981", "#38BDF8"];
  const allPcts = series.flatMap((s) => s.points.map((p) => p.pct));
  const minPct = Math.min(-5, ...allPcts);
  const maxPct = Math.max(10, ...allPcts);
  const range = Math.max(1, maxPct - minPct);
  const w = 720;
  const h = 210;
  const pad = 24;

  const zeroY = h - pad - ((0 - minPct) / range) * (h - pad * 2);

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-48">
      <line
        x1={pad}
        y1={zeroY}
        x2={w - pad}
        y2={zeroY}
        stroke="#334155"
        strokeDasharray="4 4"
        strokeWidth="1"
      />
      <text x={4} y={zeroY - 4} fill="#64748B" fontSize="10">
        0%
      </text>
      {series.map((s, idx) => {
        if (s.points.length < 2) return null;
        const pts = s.points
          .map((p, i) => {
            const x = pad + (i / (s.points.length - 1)) * (w - pad * 2);
            const y = h - pad - ((p.pct - minPct) / range) * (h - pad * 2);
            return `${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(" ");
        return (
          <polyline
            key={s.id}
            fill="none"
            stroke={colors[idx % colors.length]}
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={pts}
          />
        );
      })}
    </svg>
  );
}
