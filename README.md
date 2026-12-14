# Rachma

What did your Solana trading really make, and why? Sign in with your wallet, and Rachma reads your history, prices every swap and transfer in US dollars at the moment it happened, and shows your realized profit and loss for the year, token by token. A home-screen widget and move alerts show what your holdings are doing now. A trade journal asks why you bought, and AI notes, written by a model reached through [Rachma's verified inference marketplace](https://github.com/thisisbigmike/rachma), tell you which habits make or lose you money.

**Download the APK:** [Rachma 1.0.0](https://github.com/thisisbigmike/rachma-mobile/releases/tag/v1.0.0). Sign in with any Mobile Wallet Adapter wallet; it's one signature and moves no funds.

The design follows Rachma's Crimson Depth design system: obsidian and pearl, with sand for gains and crimson for losses, in solid blocks and filled pills.

An Android app for the Solana Seeker, built with Expo and React Native from `npx solana-mobile@latest create` (template `expo-kit-minimal`), with a small API in [`server/`](server).

## What it does

1. **Sign in with your wallet.** One Sign-in with Solana signature proves the wallet is yours. It costs nothing and moves no funds.
2. **Every trade priced.** The API reads up to 2,000 of the wallet's transactions, works out the wallet's own balance change in each one, and values each change in USD at that time.
3. **Profit and loss by token.** Realized profit and loss, proceeds and cost for each calendar year, plus a breakdown by token. Cost is first in, first out per token, built from the whole history, so tokens bought in earlier years carry their real cost. Transfers in and out move tokens without counting as a sale.
4. **Every transaction.** A list of the year's swaps and transfers, each with its USD value and where the price came from.
5. **Now.** What the wallet holds right now, refreshed every minute: total value, today's change, unrealized profit and loss from your real cost, and what moved each token (price, volume, buyers and sellers in the last day).
6. **Home-screen widget.** Holdings value, today's change and the biggest movers, refreshed by a background task about every 15 minutes.
7. **Move alerts.** A notification when a holding moves 5, 10 or 20% in a day, saying what moved it.
8. **Trade journal.** After each buy the app asks "why did you buy?", with one-tap answers right on the notification (Chart, Tip, FOMO) and more in the app. The Journal tab shows the profit and loss behind each reason.
9. **AI notes.** The app sends the year's totals and the reasons (never the wallet or its transactions) to the API, which asks `gpt-oss-120b` (served by Groq) through Rachma for three plain notes on your habits. Rachma routes the call to the cheapest provider above a 90% reputation from its spot-checks, pays it per call in USDC over x402 when the gateway runs in paid mode, and returns a receipt signed by the provider. The API checks that signature, and that the receipt covers exactly the request it sent and the answer it got, before the app shows "Receipt signed by the provider".
10. **Export and record.** Share the year as a CSV or a PDF report. "Record this report on Solana" sends a memo with the CSV's SHA-256, signed by your wallet, so you can show later that the records existed in that form on that date.

The report also lists what it couldn't work out: sales with no price, tokens that arrived before the wallet's history starts, and wallets with more history than one report reads.

## How CoinGecko API is used

CoinGecko is the price source for every number in the report. The app never calls CoinGecko itself: the API in `server/` holds the key and makes these calls.

| Endpoint                                           | What Rachma uses it for                                                                            |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `/coins/solana/market_chart/range`                 | SOL's USD price at the time of each transaction (hourly for spans up to 90 days, daily beyond).    |
| `/coins/solana/contract/{mint}/market_chart/range` | The USD price history of every SPL token CoinGecko lists, looked up by mint address.               |
| `/onchain/networks/solana/tokens/{mint}/pools`     | For tokens CoinGecko doesn't list: finds the token's busiest pool.                                 |
| `/onchain/networks/solana/pools/{pool}/ohlcv/day`  | Daily closing prices from that pool (GeckoTerminal data), so unlisted memecoins still get a price. |
| `/onchain/networks/solana/tokens/multi/{mints}`    | Token names, symbols and logos for the report; with `include=top_pools`, live prices, 24 h change, volume and buyers and sellers for the Now tab, the widget and move alerts. |

A swap's two sides are worth the same, so when one side is SOL or a stablecoin, its CoinGecko value is used for the other side too. That prices tokens CoinGecko has no price for, and keeps a swap's proceeds and cost consistent. Each value in the app and the CSV says where it came from: `market`, `pool` or `implied` (taken from the other side of the swap).

Every screen that shows prices says "Data by CoinGecko API".

## How Solana Mobile is used

- **Seeker Connect and Mobile Wallet Adapter.** `@solana-mobile/seeker-connect-react-native` connects to the wallet on the phone (Seeker's built-in wallet or any Mobile Wallet Adapter wallet). The "Sign in with Seeker" button starts the flow.
- **Sign-in with Solana.** The app asks the API for a nonce, then the wallet signs a Sign-in with Solana message (`signIn`). The API checks the signature, domain and nonce before it returns a session token. The token only unlocks that wallet's own history, so nobody can use the app to pull someone else's report or spend the API's credits.
- **Signing a transaction.** "Record this report on Solana" builds a memo transaction with `@solana/kit` and `@solana-program/memo`. The wallet signs and sends it with `signAndSendTransactions`, then the app links to it on Solscan.
- **No keys in the APK.** The CoinGecko and Helius keys live only on the server, as the track requires.

## How it fits together

```
Phone (Expo app)                          server/ (Hono on Vercel)
─────────────────                          ────────────────────────
Sign in with Seeker ── POST /auth/nonce ─▶ issue a signed nonce
wallet signs SIWS   ── POST /auth/verify ▶ verify ed25519 signature, domain, nonce → session token
Now tab, widget     ── GET  /holdings ───▶ Helius: balances · CoinGecko: live prices and pool activity
Year tab, Journal   ── GET  /history ────▶ Helius: wallet transactions (parsed)
                                           wallet's net change per token per transaction
                                           CoinGecko: USD price at each timestamp
                   ◀── priced events ────
profit and loss engine (FIFO, per year, on the phone)
CSV / PDF / memo on Solana (signed by the wallet)
AI notes            ── POST /insights ───▶ Rachma gateway: route, pay (x402, USDC), signed receipt
                   ◀── notes + receipt ──  receipt signature and hashes checked here
```

## Run it

You need Node 24, pnpm, an Android SDK with NDK 27.1, and an emulator or an Android phone with a Mobile Wallet Adapter wallet. For testing on an emulator, [fakewallet](https://github.com/solana-mobile/mobile-wallet-adapter/releases) is the easiest wallet to use.

**API.** In `server/`, create `.env.local` with `COINGECKO_API_KEY`, `COINGECKO_API_PLAN` (`pro` or `demo`), `HELIUS_API_KEY` and a random `SESSION_SECRET`. For AI notes, also set `RACHMA_GATEWAY_URL` (a running [Rachma](https://github.com/thisisbigmike/rachma) gateway) and, if that gateway takes payment, `RACHMA_PAYER_KEY` (base58 secret key of a wallet holding devnet USDC). Then:

```bash
cd server && pnpm install && pnpm dev
```

**App.** Point it at the local API (the Android emulator reaches your computer at `10.0.2.2`) and build the development app:

```bash
pnpm install
EXPO_PUBLIC_API_URL=http://10.0.2.2:8787 pnpm android
```

Without `EXPO_PUBLIC_API_URL` the app uses the hosted API.

**Release APK.**

```bash
npx expo prebuild -p android
cd android && ./gradlew assembleRelease
```

## Tests

```bash
pnpm test                 # profit and loss engine, live engine, journal, exports
pnpm exec tsc --noEmit
cd server && pnpm test     # sign-in, pricing, Rachma receipt checks
```

## Limits

- Values are in US dollars.
- AI notes need a Rachma gateway the API can reach. Without `RACHMA_GATEWAY_URL` the app says AI notes aren't switched on.
- One report reads up to 2,000 transactions and prices up to 80 tokens; the report says when it hit either limit.
- Network fees aren't included in cost or proceeds.
- Airdrops, staking rewards and NFT sales show up as plain transfers and swaps.

Data by CoinGecko API.
