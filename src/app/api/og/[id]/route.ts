import { NextRequest } from "next/server";
import { CURRENCIES } from "@/lib/currencies";
import { decodeEventId, THEME_STYLES } from "@/lib/events";

function escXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const event = decodeEventId(id);
  const title = event?.title ?? "SPRAY • Global Cashless Celebration";
  const host = event?.host ?? "Celebrant";
  const cur = event ? CURRENCIES[event.currency] : CURRENCIES.usd;
  const theme = event ? THEME_STYLES[event.theme] : THEME_STYLES.wedding;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" viewBox="0 0 800 450">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#07130f" />
      <stop offset="55%" stop-color="#0d1b2a" />
      <stop offset="100%" stop-color="#1a1205" />
    </linearGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#F59E0B" />
      <stop offset="100%" stop-color="#10B981" />
    </linearGradient>
  </defs>
  <rect width="800" height="450" fill="url(#bg)" rx="24"/>
  <rect x="24" y="24" width="752" height="402" rx="18" fill="none" stroke="url(#gold)" stroke-width="2" opacity="0.55"/>
  <rect x="48" y="48" width="210" height="36" rx="18" fill="#10B981" fill-opacity="0.18" stroke="#10B981" stroke-opacity="0.5"/>
  <text x="153" y="71" fill="#34D399" font-family="system-ui,Segoe UI,sans-serif" font-size="14" font-weight="700" text-anchor="middle">SPRAY • SOLANA BLINK</text>
  <text x="48" y="152" fill="#F8FAFC" font-family="system-ui,Segoe UI,sans-serif" font-size="38" font-weight="800">${escXml(title)}</text>
  <text x="48" y="196" fill="#CBD5E1" font-family="system-ui,Segoe UI,sans-serif" font-size="20">Celebrating ${escXml(host)} • ${escXml(theme.label)}</text>
  <rect x="48" y="242" width="330" height="86" rx="14" fill="#0F172A" stroke="#F59E0B" stroke-opacity="0.45"/>
  <text x="72" y="276" fill="#FBBF24" font-family="system-ui,Segoe UI,sans-serif" font-size="15" font-weight="700">SPRAY IN ANY CURRENCY</text>
  <text x="72" y="308" fill="#F8FAFC" font-family="system-ui,Segoe UI,sans-serif" font-size="22" font-weight="700">Default: ${escXml(cur.symbol)} ${escXml(cur.label)} • Instant Solana</text>
  <text x="48" y="388" fill="#94A3B8" font-family="system-ui,Segoe UI,sans-serif" font-size="15">Live FX rates &amp; RWA gift vault powered by CoinGecko API</text>
</svg>`;

  return new Response(svg, {
    status: 200,
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "public, max-age=60",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
