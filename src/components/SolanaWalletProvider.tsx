"use client";

import React, { useEffect, useMemo, useState } from "react";
import { WalletAdapterNetwork, WalletReadyState } from "@solana/wallet-adapter-base";
import { ConnectionProvider, WalletProvider, useWallet } from "@solana/wallet-adapter-react";
import { WalletModalProvider, WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { PhantomWalletAdapter } from "@solana/wallet-adapter-phantom";
import { SolflareWalletAdapter } from "@solana/wallet-adapter-solflare";
import "@solana/wallet-adapter-react-ui/styles.css";

const RPC_URL =
  process.env.NEXT_PUBLIC_SOLANA_RPC_URL || "https://api.devnet.solana.com";

export function SolanaWalletProvider({ children }: { children: React.ReactNode }) {
  const wallets = useMemo(
    () => [
      new PhantomWalletAdapter(),
      new SolflareWalletAdapter({ network: WalletAdapterNetwork.Devnet }),
    ],
    []
  );

  return (
    <ConnectionProvider endpoint={RPC_URL}>
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>{children}</WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}

export function ConnectWalletButton({ className = "" }: { className?: string }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return <div className="h-10 w-32 sm:w-36 animate-pulse rounded-xl bg-white/10" />;
  }

  return (
    <div className={className}>
      <WalletMultiButton />
    </div>
  );
}

export function WalletHelp() {
  const { publicKey, wallets } = useWallet();
  const [links, setLinks] = useState<{ phantom: string; solflare: string } | null>(null);

  useEffect(() => {
    const href = encodeURIComponent(window.location.href);
    const ref = encodeURIComponent(window.location.origin);
    setLinks({
      phantom: `https://phantom.app/ul/browse/${href}?ref=${ref}`,
      solflare: `https://solflare.com/ul/v1/browse/${href}?ref=${ref}`,
    });
  }, []);

  if (publicKey) return null;

  const hasInstalled = wallets.some((w) => w.readyState === WalletReadyState.Installed);

  return (
    <div className="rounded-xl border border-emerald-400/25 bg-slate-950/90 p-3.5 text-xs space-y-2.5">
      <div className="text-slate-200 leading-relaxed">
        {hasInstalled ? (
          <span>
            Wallet detected in this browser. Tap{" "}
            <strong className="text-emerald-300">Select Wallet</strong> at top right to connect, or
            open directly on mobile:
          </span>
        ) : (
          <span>
            No wallet yet? On laptop install Phantom or Solflare, or pick{" "}
            <strong className="text-amber-300">Solflare</strong> in Select Wallet to use its web
            wallet. On phone, open this page inside your wallet app:
          </span>
        )}
      </div>

      {links && (
        <div className="flex flex-wrap gap-2">
          <a
            href={links.phantom}
            target="_blank"
            rel="noreferrer"
            className="rounded-lg border border-purple-400/30 bg-purple-500/15 px-3 py-1.5 font-bold text-purple-200 hover:bg-purple-500/25 transition"
          >
            Open in Phantom
          </a>
          <a
            href={links.solflare}
            target="_blank"
            rel="noreferrer"
            className="rounded-lg border border-amber-400/30 bg-amber-500/15 px-3 py-1.5 font-bold text-amber-200 hover:bg-amber-500/25 transition"
          >
            Open in Solflare
          </a>
        </div>
      )}

      <div className="text-[11px] text-amber-300/90 font-semibold">
        Switch your wallet to Devnet before spraying.
      </div>
    </div>
  );
}
