"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import confetti from "canvas-confetti";
import { ArrowLeft, Crown, ExternalLink, Sparkles, Tv } from "lucide-react";
import { CURRENCIES, CurrencyCode, formatFiat } from "@/lib/currencies";
import { decodeEventId, THEME_STYLES } from "@/lib/events";

interface WallSprayItem {
  signature: string;
  guestName: string;
  currency: CurrencyCode;
  fiatAmount: number;
  usdValue: number;
  hostCurrencyValue: number;
  blessing: string;
  explorerUrl: string;
}

interface WallFeed {
  sprays: WallSprayItem[];
  totals: {
    count: number;
    totalUsd: number;
    totalHostCurrency: number;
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
  attribution: string;
}

interface FallingDrop {
  uid: string;
  guestName: string;
  amountLabel: string;
  blessing: string;
  leftPct: number;
  delayMs: number;
  isPreview?: boolean;
}

export default function ProjectorWallPage() {
  const params = useParams<{ id: string }>();
  const rawId = decodeURIComponent(params?.id || "demo-wedding");
  const event = useMemo(() => decodeEventId(rawId), [rawId]);

  const [feed, setFeed] = useState<WallFeed | null>(null);
  const [drops, setDrops] = useState<FallingDrop[]>([]);
  const seenSigs = useRef<Set<string>>(new Set());
  const firstLoad = useRef(true);

  const spawnDrop = useCallback((item: Omit<FallingDrop, "uid" | "leftPct" | "delayMs">, delayMs = 0) => {
    const uid = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const leftPct = 6 + Math.floor(Math.random() * 72);
    setDrops((prev) => [...prev.slice(-18), { ...item, uid, leftPct, delayMs }]);
    setTimeout(() => {
      setDrops((prev) => prev.filter((d) => d.uid !== uid));
    }, 6200 + delayMs);
  }, []);

  const fetchFeed = useCallback(async () => {
    if (!event) return;
    try {
      const res = await fetch(`/api/events/${encodeURIComponent(rawId)}/feed`);
      const data = (await res.json()) as WallFeed & { error?: string };
      if (!res.ok || data.error) return;
      setFeed(data);

      const newItems = data.sprays.filter((s) => !seenSigs.current.has(s.signature));
      for (const s of data.sprays) seenSigs.current.add(s.signature);

      if (firstLoad.current) {
        firstLoad.current = false;
        // Gently cascade the latest 3 confirmed sprays on initial open
        data.sprays.slice(0, 3).forEach((s, idx) => {
          spawnDrop(
            {
              guestName: s.guestName,
              amountLabel: formatFiat(s.fiatAmount, s.currency),
              blessing: s.blessing,
            },
            idx * 650
          );
        });
      } else if (newItems.length > 0) {
        confetti({
          particleCount: 70,
          spread: 90,
          origin: { y: 0.2 },
          colors: ["#10B981", "#F59E0B", "#FDE68A"],
        });
        newItems.forEach((s, idx) => {
          spawnDrop(
            {
              guestName: s.guestName,
              amountLabel: formatFiat(s.fiatAmount, s.currency),
              blessing: s.blessing,
            },
            idx * 350
          );
        });
      }
    } catch {
      // keep polling quietly
    }
  }, [event, rawId, spawnDrop]);

  useEffect(() => {
    fetchFeed();
    const timer = setInterval(fetchFeed, 6000);
    return () => clearInterval(timer);
  }, [fetchFeed]);

  function triggerVisualPreview() {
    const samples: Array<{ guestName: string; amountLabel: string; blessing: string }> = [
      { guestName: "Maya (Preview)", amountLabel: "$50", blessing: "Visual test, cheers!" },
      { guestName: "Tunde (Preview)", amountLabel: "₦10,000", blessing: "Congratulations!" },
      { guestName: "Kenji (Preview)", amountLabel: "¥5,000", blessing: "Best wishes!" },
      { guestName: "Priya (Preview)", amountLabel: "₹2,000", blessing: "Shagun blessing!" },
    ];
    confetti({ particleCount: 60, spread: 80, origin: { y: 0.2 } });
    samples.forEach((s, i) => spawnDrop({ ...s, isPreview: true }, i * 350));
  }

  if (!event) {
    return (
      <div className="min-h-screen bg-[#06090F] text-white flex items-center justify-center">
        Celebration not found.
      </div>
    );
  }

  const theme = THEME_STYLES[event.theme];
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const scanUrl = origin ? `${origin}/event/${rawId}` : `/event/${rawId}`;

  return (
    <div className="min-h-screen bg-[#04070C] text-white relative overflow-hidden flex flex-col justify-between p-5 sm:p-8">
      {/* Animated Cash Rain Layer */}
      <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
        {drops.map((d) => (
          <div
            key={d.uid}
            style={{ left: `${d.leftPct}%`, animationDelay: `${d.delayMs}ms` }}
            className="animate-bill-rain absolute top-0 rounded-2xl border-2 border-emerald-400/70 bg-gradient-to-br from-emerald-950/95 via-slate-900/95 to-amber-950/90 px-4 py-3 shadow-2xl min-w-[180px]"
          >
            <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase text-amber-300">
              <span>{d.isPreview ? "VISUAL PREVIEW" : "ON-CHAIN SPRAY"}</span>
              <span>💸</span>
            </div>
            <div className="text-2xl font-black text-emerald-300">{d.amountLabel}</div>
            <div className="text-xs font-bold text-white">{d.guestName}</div>
            {d.blessing && <div className="text-[11px] text-slate-300 italic">“{d.blessing}”</div>}
          </div>
        ))}
      </div>

      {/* Top Bar */}
      <header className="relative z-30 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href={`/event/${encodeURIComponent(rawId)}`}
            className="rounded-xl border border-white/15 bg-white/5 p-2.5 hover:bg-white/10"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-400 uppercase tracking-wider">
              <Tv className="h-3.5 w-3.5" /> Live Venue Projector Wall
            </div>
            <h1 className="text-2xl sm:text-4xl font-black">
              {theme.emoji} {event.title}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={triggerVisualPreview}
            className="rounded-xl border border-white/20 bg-white/5 hover:bg-white/10 px-4 py-2.5 text-xs font-bold text-amber-300 cursor-pointer"
          >
            <Sparkles className="inline h-3.5 w-3.5 mr-1" />
            Preview Money Rain (Test Animation)
          </button>
        </div>
      </header>

      {/* Center Stage: Live Total + Leaderboard + QR */}
      <main className="relative z-30 grid grid-cols-1 gap-6 lg:grid-cols-12 items-center my-8">
        <div className="lg:col-span-7 min-w-0 space-y-6">
          <div className="rounded-3xl border border-emerald-400/30 bg-slate-900/80 backdrop-blur p-7 space-y-2">
            <div className="text-xs font-bold uppercase tracking-widest text-amber-300">
              Total Celebration Sprayed ({CURRENCIES[event.currency].label})
            </div>
            <div className="text-5xl sm:text-7xl font-black tracking-tight text-emerald-300">
              {feed ? formatFiat(feed.totals.totalHostCurrency, event.currency) : "..."}
            </div>
            <div className="text-sm text-slate-300">
              {feed
                ? `${feed.totals.count} confirmed Solana gifts • ~$${feed.totals.totalUsd.toLocaleString()} USD`
                : "Listening to Solana Devnet..."}
            </div>
          </div>

          <div className="rounded-3xl border border-white/10 bg-slate-900/75 backdrop-blur p-6 space-y-3">
            <div className="flex items-center gap-2 text-sm font-black text-amber-300">
              <Crown className="h-4 w-4" /> Top Sprayers (All Currencies Unified via CoinGecko)
            </div>
            {feed && feed.leaderboard.length > 0 ? (
              <div className="grid sm:grid-cols-2 gap-2.5">
                {feed.leaderboard.slice(0, 6).map((row) => (
                  <div
                    key={row.guestName}
                    className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-950/80 px-3.5 py-2.5 text-xs"
                  >
                    <span className="font-bold text-white">
                      #{row.rank} {row.guestName}
                    </span>
                    <span className="font-black text-emerald-300">
                      {formatFiat(row.hostCurrencyValue, event.currency)}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">
                Scan the QR code to send the first on-chain celebration spray!
              </p>
            )}
          </div>
        </div>

        {/* Big Corner QR Card */}
        <div className="lg:col-span-5 min-w-0 flex flex-col items-center">
          <div className="rounded-3xl border border-amber-400/40 bg-slate-900/90 p-6 text-center space-y-4 shadow-2xl">
            <div className="text-sm font-black uppercase tracking-wider text-amber-300">
              Scan to Spray in Any Currency
            </div>
            <div className="rounded-2xl bg-white p-4 inline-block">
              <QRCodeSVG value={scanUrl} size={220} />
            </div>
            <div className="text-xs text-slate-300">
              USD • NGN • EUR • GBP • JPY • INR • PHP • CAD • BRL • KES
            </div>
            {feed?.sprays[0] && (
              <a
                href={feed.sprays[0].explorerUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] text-emerald-400 hover:underline"
              >
                Latest confirmed tx: {feed.sprays[0].signature.slice(0, 12)}...
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>
      </main>

      <footer className="relative z-30 flex flex-wrap items-center justify-between text-xs text-slate-500">
        <span>SPRAY • Polling Solana Devnet every 3.5s</span>
        <span>Data powered by CoinGecko API</span>
      </footer>
    </div>
  );
}
