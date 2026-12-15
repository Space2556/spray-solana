# SPRAY: Cashless Global Celebrations on Solana

**Spray money at any celebration: zero cash, any currency, live on the venue screen.**

Whether it's a Wedding Money Dance, an Owambe party, Lunar Red Envelopes (Hongbao), Indian Shagun, Brazilian Gravata, or a Live DJ stage, guests spray tactile bills in their own home currency, rain animated notes onto the venue projector wall with their name and blessing, and help the celebrant track and grow their gifts in Digital Dollars (`USDC`), Tokenized Gold (`PAXG`), or Solana Tokenized Stocks.

## Live Links
- **Live Web App:** https://spray-solana.vercel.app
- **Live Demo Wedding Room:** https://spray-solana.vercel.app/event/demo-wedding
- **Live Venue Projector Wall:** https://spray-solana.vercel.app/event/demo-wedding/wall
- **Solana Actions (`actions.json`):** https://spray-solana.vercel.app/actions.json
- **Solana Action Endpoint (Blink):** https://spray-solana.vercel.app/api/actions/spray/demo-wedding
- **Dial.to Blink Inspector:** https://dial.to/?action=solana-action:https%3A%2F%2Fspray-solana.vercel.app%2Fapi%2Factions%2Fspray%2Fdemo-wedding

## Screenshots

| Global Landing & Celebration Creator | Multi-Currency Spray Studio |
| :---: | :---: |
| ![Landing](docs/screenshots/01-landing.png) | ![Spray Studio](docs/screenshots/02-spray-studio.png) |

| Celebrant RWA Gift Vault (90-Day CoinGecko) | Venue Projector Money Rain Wall |
| :---: | :---: |
| ![Gift Vault](docs/screenshots/03-gift-vault-rwa.png) | ![Projector Wall](docs/screenshots/04-projector-wall.png) |

## Why SPRAY?
- **Cash is disappearing, rituals aren't:** Guests rarely carry crisp bills anymore, relatives abroad can't participate in person, and celebrants never have a record of who gave what.
- **Zero crypto jargon for everyday guests:** Pick your own currency (`USD`, `NGN`, `EUR`, `GBP`, `JPY`, `INR`, `PHP`, `CAD`, `BRL`, `KES`), tap bills, enter your name and blessing, and spray in seconds.
- **Turn party cash into lasting wealth:** Celebrants download a one-click Thank-You CSV from the on-chain guestbook and compare holding their gift pool in cash vs. Tokenized Gold (`PAXG`) and Solana Tokenized Stocks (`NVIDIA xStock`, `SpaceX bStock`).

## How Coingecko API is used
All CoinGecko API requests are executed exclusively on the server (`src/lib/coingecko.ts`) with a 30 to 120 second cache so `COINGECKO_API_KEY` is never exposed to browsers.

1. **Live 10-Currency FX & RWA Ticker (`/simple/price`):** Fetches live prices and 24h changes for `solana`, `usd-coin`, `pax-gold`, and `tether-gold` across `usd, ngn, eur, gbp, jpy, inr, php, cad, brl, kes` via `GET /api/rates`.
   - Powers real-time guest currency-to-SOL conversion in both the web Spray Studio (`src/app/event/[id]/page.tsx`) and the Solana Action `POST` handler (`src/app/api/actions/spray/[id]/route.ts`).
   - Unifies multi-currency on-chain sprays into the celebrant's preferred display currency and USD leaderboard (`src/app/api/events/[id]/feed/route.ts`).
2. **Tokenized Stocks Discovery (`/coins/markets?category=tokenized-stock`):** Fetches top tokenized equities (`NVIDIA xStock`, `SpaceX bStock`, `Circle xStock`, etc.) to populate RWA gift-vault targets.
3. **90-Day Gift Vault Growth Chart (`/coins/{id}/market_chart`):** `GET /api/growth` fetches 90-day daily price histories for `usd-coin`, `pax-gold`, `nvidia-xstock`, and `spacex-bstocks-tokenized-stock`, computing normalized return curves in the Celebrant Gift Vault tab.
4. **UI Attribution & Disclosure:** Every rate ticker, Blink response, and RWA vault view includes explicit `"Data powered by CoinGecko API"` attribution and clarifies that historical comparisons are computed by SPRAY rather than CoinGecko investment ratings.

## How Solana is used
- **Direct On-Chain Settlement (Devnet):** Every spray executes a `SystemProgram.transfer` directly to the celebrant's Solana wallet (`src/lib/events.ts`), with an optional `0.1x` Devnet test scale toggle so testers can try large bills without draining test SOL.
- **Immutable On-Chain Guestbook (`spl-memo`):** Each transaction pairs the SOL transfer with a structured `MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr` JSON payload (`app`, `ev`, `from`, `cur`, `amt`, `sc`, `msg`). `GET /api/events/[id]/feed` parses confirmed Devnet signatures and memos to power the live Projector Wall rain, leaderboard, and Thank-You CSV export with zero external database.
- **Solana Actions & Blinks v2:** `src/app/actions.json/route.ts` and `src/app/api/actions/spray/[id]/route.ts` implement full Solana Actions v2 `GET` metadata, dynamic SVG `/api/og/[id]`, and `POST` unsigned transaction building with CORS headers, allowing guests to spray directly from social feeds or Blink wallets.
- **Wallet Support:** Uses `@solana/wallet-adapter-react` with Phantom, Solflare (including web wallet), Wallet Standard auto-discovery, and Mobile Wallet Adapter on Android.

## Local Setup

1. Clone and install:
   ```bash
   git clone https://github.com/Space2556/spray-solana.git
   cd spray-solana
   npm install
   ```
2. Configure environment variables from `.env.example`:
   ```bash
   cp .env.example .env.local
   ```
   Fill in `COINGECKO_API_KEY` and `COINGECKO_API_TYPE` (`pro` or `demo`).
3. Run locally:
   ```bash
   npm run dev
   ```
4. Build production bundle:
   ```bash
   npm run build
   ```

*Built from scratch Dec 2026 for the Long Tail Solana Hackathon (Consumer Apps track).*
