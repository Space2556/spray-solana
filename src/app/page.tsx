"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import {
  Sparkles,
  Tv,
  Globe2,
  Coins,
  ArrowRight,
  PartyPopper,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { ConnectWalletButton } from "@/components/SolanaWalletProvider";
import { CURRENCY_LIST, CurrencyCode, formatFiat, RatesPayload } from "@/lib/currencies";
import {
  BUILTIN_EVENTS,
  CulturalTheme,
  DEFAULT_DEMO_RECIPIENT,
  encodeEventId,
  THEME_STYLES,
} from "@/lib/events";

export default function HomePage() {
  const router = useRouter();
  const { publicKey } = useWallet();

  const [rates, setRates] = useState<RatesPayload | null>(null);
  const [ratesError, setRatesError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [host, setHost] = useState("");
  const [recipient, setRecipient] = useState("");
  const [currency, setCurrency] = useState<CurrencyCode>("usd");
  const [theme, setTheme] = useState<CulturalTheme>("wedding");
  const [goalAsset, setGoalAsset] = useState("pax-gold");
  const [formErr, setFormErr] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/rates")
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        if (d.error) setRatesError(d.error);
        else setRates(d);
      })
      .catch((e) => {
        if (active) setRatesError(String(e));
      });
    return () => {
      active = false;
    };
  }, []);

  function handleCreateEvent(e: React.FormEvent) {
    e.preventDefault();
    setFormErr(null);
    const rec = recipient.trim() || publicKey?.toBase58() || DEFAULT_DEMO_RECIPIENT;
    if (rec.length < 32 || rec.length > 48) {
      setFormErr("Please enter a valid Solana wallet address (or connect your wallet).");
      return;
    }
    try {
      const id = encodeEventId({
        title: title || "Global Celebration",
        host: host || "Celebrant",
        recipient: rec,
        currency,
        theme,
        goalAsset,
      });
      router.push(`/event/${encodeURIComponent(id)}`);
    } catch {
      setFormErr("Could not encode event link. Check the recipient address.");
    }
  }

  const demoList = Object.values(BUILTIN_EVENTS);

  return (
    <div className="min-h-screen bg-[#06090F] text-slate-50 flex flex-col overflow-x-hidden">
      {/* Top CoinGecko Live FX Ticker */}
      <div className="border-b border-white/10 bg-slate-950/90 px-4 py-2 text-xs">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-4 text-slate-300">
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-400">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              Live CoinGecko FX
            </span>
            {rates ? (
              <>
                <span>1 SOL = {formatFiat(rates.prices.solana?.usd ?? 0, "usd")}</span>
                <span>• {formatFiat(rates.prices.solana?.ngn ?? 0, "ngn")}</span>
                <span>• {formatFiat(rates.prices.solana?.eur ?? 0, "eur")}</span>
                <span>• {formatFiat(rates.prices.solana?.gbp ?? 0, "gbp")}</span>
                <span>• {formatFiat(rates.prices.solana?.jpy ?? 0, "jpy")}</span>
                <span className="hidden md:inline text-amber-300">
                  Gold (PAXG): ${rates.prices["pax-gold"]?.usd?.toLocaleString() ?? "..."}
                </span>
              </>
            ) : ratesError ? (
              <span className="text-rose-400">Rate feed unavailable: {ratesError}</span>
            ) : (
              <span className="text-slate-400">Loading global currency rates...</span>
            )}
          </div>
          <a
            href="https://www.coingecko.com/en/api"
            target="_blank"
            rel="noreferrer"
            className="text-slate-400 hover:text-emerald-300 transition"
          >
            Data powered by CoinGecko API ↗
          </a>
        </div>
      </div>

      {/* Header */}
      <header className="border-b border-white/10 bg-[#06090F]/90 backdrop-blur sticky top-0 z-30">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5">
          <Link href="/" className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-amber-400 text-slate-950 font-black text-lg shadow-lg shadow-emerald-500/20">
              S
            </div>
            <div className="min-w-0">
              <div className="font-black tracking-tight text-lg leading-none">SPRAY</div>
              <div className="text-[11px] text-slate-400 truncate">Global Cashless Celebrations</div>
            </div>
          </Link>
          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              href="/event/demo-wedding/wall"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/10 px-3.5 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 transition"
            >
              <Tv className="h-3.5 w-3.5" />
              Projector Wall
            </Link>
            <ConnectWalletButton />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 space-y-14">
        {/* Hero */}
        <section className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-center">
          <div className="lg:col-span-7 min-w-0 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-1 text-xs font-semibold text-emerald-300">
              <Globe2 className="h-3.5 w-3.5" />
              10+ Currencies • Solana Devnet + Blinks • Live CoinGecko FX
            </div>
            <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-[1.08]">
              Spray money at any celebration:{" "}
              <span className="bg-gradient-to-r from-emerald-400 via-amber-300 to-emerald-300 bg-clip-text text-transparent">
                zero cash, any currency.
              </span>
            </h1>
            <p className="text-base sm:text-lg text-slate-300 max-w-2xl leading-relaxed">
              Whether it’s a Wedding Money Dance, an Owambe party, Lunar Red Envelopes, Indian
              Shagun, or a live DJ set, guests tap bills in their own home currency, rain animated
              notes onto the venue screen, and help the celebrant stack gifts in Digital Dollars,
              Tokenized Gold, or Tokenized Stocks.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/event/demo-wedding"
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-400 to-amber-400 px-6 py-3.5 text-sm font-black text-slate-950 shadow-lg shadow-emerald-500/20 hover:opacity-95 transition"
              >
                <PartyPopper className="h-4 w-4" />
                Enter Live Demo Wedding
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/event/demo-wedding/wall"
                className="inline-flex items-center gap-2 rounded-2xl border border-white/15 bg-white/5 px-5 py-3.5 text-sm font-bold text-slate-100 hover:bg-white/10 transition"
              >
                <Tv className="h-4 w-4 text-amber-300" />
                Open Venue Projector Wall
              </Link>
            </div>
            <div className="grid grid-cols-3 gap-3 pt-2 max-w-lg">
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                <div className="text-xs text-slate-400">Any Currency In</div>
                <div className="text-sm font-bold text-slate-100">USD, NGN, EUR, JPY…</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                <div className="text-xs text-slate-400">Instant On-Chain</div>
                <div className="text-sm font-bold text-emerald-300">Solana + Memo</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                <div className="text-xs text-slate-400">Gift Vault RWA</div>
                <div className="text-sm font-bold text-amber-300">Gold & Stocks</div>
              </div>
            </div>
          </div>

          {/* Host a Celebration Creator Form */}
          <div className="lg:col-span-5 min-w-0 rounded-3xl border border-white/15 bg-slate-900/70 p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-lg font-extrabold">Host a Celebration</h2>
                <p className="text-xs text-slate-400">
                  Instant spray room, projector wall & Solana Blink link
                </p>
              </div>
              <Sparkles className="h-5 w-5 text-amber-400" />
            </div>

            <form onSubmit={handleCreateEvent} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Celebration Title
                </label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Maya & Liam's Reception"
                  className="w-full rounded-xl border border-white/15 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Celebrant / Host
                  </label>
                  <input
                    value={host}
                    onChange={(e) => setHost(e.target.value)}
                    placeholder="Maya & Liam"
                    className="w-full rounded-xl border border-white/15 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Cultural Style
                  </label>
                  <select
                    value={theme}
                    onChange={(e) => setTheme(e.target.value as CulturalTheme)}
                    className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
                  >
                    {Object.entries(THEME_STYLES).map(([key, val]) => (
                      <option key={key} value={key}>
                        {val.emoji} {val.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Display Currency
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                    className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
                  >
                    {CURRENCY_LIST.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.symbol} {c.label} ({c.name})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Gift Vault Goal
                  </label>
                  <select
                    value={goalAsset}
                    onChange={(e) => setGoalAsset(e.target.value)}
                    className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2.5 text-sm text-white focus:border-emerald-400 focus:outline-none"
                  >
                    <option value="pax-gold">Tokenized Gold (PAXG)</option>
                    <option value="usd-coin">Digital Dollars (USDC)</option>
                    <option value="nvidia-xstock">NVIDIA xStock</option>
                    <option value="spacex-bstocks-tokenized-stock">SpaceX bStock</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-300">
                    Celebrant Solana Wallet
                  </label>
                  {publicKey && (
                    <button
                      type="button"
                      onClick={() => setRecipient(publicKey.toBase58())}
                      className="text-[11px] font-semibold text-emerald-400 hover:underline"
                    >
                      Use My Connected Wallet
                    </button>
                  )}
                </div>
                <input
                  value={recipient}
                  onChange={(e) => setRecipient(e.target.value)}
                  placeholder={`Defaults to demo wallet (${DEFAULT_DEMO_RECIPIENT.slice(0, 8)}...)`}
                  className="w-full rounded-xl border border-white/15 bg-slate-950 px-3.5 py-2.5 text-xs font-mono text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                />
              </div>

              {formErr && <p className="text-xs text-rose-400">{formErr}</p>}

              <button
                type="submit"
                className="w-full rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black py-3 text-sm transition cursor-pointer"
              >
                Launch Celebration Room →
              </button>
            </form>
          </div>
        </section>

        {/* Global Cultural Presets */}
        <section className="space-y-4">
          <div className="flex items-end justify-between">
            <div>
              <h2 className="text-2xl font-black">Explore Global Celebration Rooms</h2>
              <p className="text-sm text-slate-400">
                Try any cultural format live. Every guest sprays in their own currency, unified
                live by CoinGecko FX.
              </p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {demoList.map((ev) => {
              const style = THEME_STYLES[ev.theme];
              return (
                <Link
                  key={ev.id}
                  href={`/event/${ev.id}`}
                  className="group rounded-2xl border border-white/10 bg-slate-900/50 p-5 hover:border-emerald-400/50 hover:bg-slate-900 transition flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-2xl">{style.emoji}</span>
                      <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-slate-300">
                        {ev.currency.toUpperCase()}
                      </span>
                    </div>
                    <h3 className="font-bold text-slate-50 group-hover:text-emerald-300 transition">
                      {ev.title}
                    </h3>
                    <p className="text-xs text-slate-400 leading-relaxed">{ev.subtitle}</p>
                  </div>
                  <div className="text-xs font-bold text-emerald-400 flex items-center gap-1">
                    Open Spray Room <ArrowRight className="h-3.5 w-3.5" />
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* Live Tokenized Stocks & Gold Preview */}
        {rates && rates.tokenizedStocks.length > 0 && (
          <section className="rounded-3xl border border-white/10 bg-slate-900/40 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-amber-400" />
                <div>
                  <h2 className="text-lg font-extrabold">
                    Celebrant RWA Gift Vault Options (Live CoinGecko)
                  </h2>
                  <p className="text-xs text-slate-400">
                    Instead of crumpled bills that lose value, celebrants see what their party
                    gifts equal in Gold & Solana Tokenized Stocks.
                  </p>
                </div>
              </div>
              <span className="text-xs text-slate-400">{rates.attribution}</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {rates.tokenizedStocks.slice(0, 6).map((s) => {
                const chg30 = s.price_change_percentage_30d_in_currency ?? 0;
                return (
                  <div
                    key={s.id}
                    className="rounded-xl border border-white/10 bg-slate-950/70 p-3.5 flex items-center justify-between"
                  >
                    <div>
                      <div className="text-sm font-bold text-white">{s.name}</div>
                      <div className="text-xs text-slate-400 uppercase">{s.symbol}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-mono font-bold text-emerald-300">
                        ${s.current_price.toFixed(2)}
                      </div>
                      <div
                        className={`text-xs font-semibold ${
                          chg30 >= 0 ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        30d: {chg30 >= 0 ? "+" : ""}
                        {chg30.toFixed(1)}%
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* How it works */}
        <section className="grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-5 space-y-2">
            <Coins className="h-5 w-5 text-emerald-400" />
            <h3 className="font-bold">1. Spray in Your Home Currency</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Guests anywhere in the world pick bills in USD, NGN, EUR, GBP, JPY, INR, PHP, CAD,
              BRL, or KES. CoinGecko converts live to SOL.
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-5 space-y-2">
            <Tv className="h-5 w-5 text-amber-400" />
            <h3 className="font-bold">2. Rain Live on the Projector Wall</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Every confirmed Solana transaction includes a permanent on-chain Memo with the
              guest’s name and blessing, triggering live cash rain at the venue.
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-5 space-y-2">
            <ShieldCheck className="h-5 w-5 text-cyan-400" />
            <h3 className="font-bold">3. Zero-Guesswork Thank-You & Vault</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              Download the on-chain guestbook CSV for thank-you notes and compare holding gifts in
              cash vs. Digital Dollars, Gold, or Tokenized Stocks.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/10 px-4 py-6 text-center text-xs text-slate-500">
        SPRAY • Built for the Long Tail Solana Hackathon • Solana Devnet + Blinks v2 •{" "}
        <a
          href="https://www.coingecko.com/en/api"
          target="_blank"
          rel="noreferrer"
          className="text-emerald-400 hover:underline"
        >
          Data powered by CoinGecko API
        </a>
      </footer>
    </div>
  );
}
