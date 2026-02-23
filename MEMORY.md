# Tether USDT Checkout Demo – Memory

## What this app is
This is a **static, GitHub Pages-deployable demo dApp** that showcases non-custodial **USDT (ERC‑20) payments on Ethereum** plus a **transparency dashboard** (supply/metrics via public data sources).

It is designed as a portfolio piece to send to **Tether** ([Tether site](https://tether.to/en/)) to demonstrate real-world wallet + token integration skills quickly and safely, without any private backend or API keys.

## Core goals
- **Non-custodial USDT payments**: connect wallet (MetaMask), show USDT balance, send USDT via `transfer`.
- **Invoice links**: create/share a payment link (amount, recipient, memo), then pay from a separate wallet.
- **Receipts**: confirm tx hash, link to block explorer, show status.
- **Transparency**: show USDT-related high-level stats (e.g., supply/chain distribution) from public endpoints.
- **Zero build step**: pure HTML/CSS/JS (CDN libraries) so it deploys easily (GitHub Pages / static hosting).

## Tech choices (constraints-aware)
- **Frontend**: vanilla HTML + Tailwind (CDN) for a modern UI.
- **Web3**: Ethers v6 (CDN) + `window.ethereum` provider (MetaMask).
- **RPC**: public Ethereum RPC for read-only queries; signed transactions go through the user’s wallet.
- **No `.env`**: avoid secrets/keys; keeps setup trivial.

## Project structure
- `index.html`: UI shell (Checkout, Merchant, Transparency tabs)
- `app.js`: state, routing, chain + contract calls, invoice encoding/decoding
- `styles.css`: small custom styles (beyond Tailwind)
- `README.md`: pitch + run/deploy steps

## Work log
- 2026-02-23: Started project. Workspace lacks Node/npm, so chose a static dApp approach (no build tooling).
- 2026-02-23: Implemented:
  - Checkout tab: MetaMask connect, network status, USDT balance + `transfer` send flow, receipt with Etherscan link.
  - Merchant tab: invoice URL generator + QR code.
  - Transparency tab: live fetch (CORS-safe via read-only proxy) of `https://app.tether.to/transparency.json` and per-chain table.
  - Switched public read-only RPC to `https://ethereum-rpc.publicnode.com` for browser CORS.
  - Invoice `#pay` links confirmed to prefill checkout fields.

## Next tasks
- (Optional) Connect MetaMask and send a small USDT transfer on mainnet to capture a real receipt screenshot.
- Polish UX edge cases (no MetaMask, wrong network, invalid inputs).
- Prep GitHub Pages deployment instructions + add screenshots.

