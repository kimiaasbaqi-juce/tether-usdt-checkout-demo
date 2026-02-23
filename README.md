# Tether USDT Checkout Demo (Non‑custodial)

Portfolio demo dApp that showcases **USDT (ERC‑20) payments** + a **Transparency dashboard** powered by Tether’s public transparency feed.

## Why this fits Tether
- **Non-custodial UX**: user connects their own wallet and signs an on-chain ERC‑20 `transfer`.
- **Merchant checkout**: create an invoice link (amount, recipient, memo) and pay it from another wallet.
- **Transparency**: visualizes live circulation figures from Tether’s public feed (`https://app.tether.to/transparency.json`).
- **Easy deployment**: static site, perfect for GitHub Pages.

## What’s inside
- **Checkout**: connect MetaMask → read USDT balance → pay invoice or ad-hoc recipient.
- **Merchant**: generate shareable invoice URLs + QR code.
- **Transparency**: USDT per-chain totals + reserve balances + last update timestamp (from Tether feed).

## Run locally (no build step)
From this folder:

```bash
python3 -m http.server 5173
```

Then open `http://localhost:5173`.

## Deploy (GitHub Pages)
- Push this folder to a GitHub repo.
- Enable **GitHub Pages** (deploy from `/root`).

## Notes
- This demo uses `window.ethereum` (MetaMask). If MetaMask isn’t installed, it will run in **read-only mode** for Transparency, but payments require a wallet.
- USDT contract on Ethereum mainnet: `0xdAC17F958D2ee523a2206206994597C13D831ec7`
- The transparency feed does not include browser CORS headers, so the demo fetches it via a read-only proxy (`r.jina.ai`).
- Read-only chain data uses a public CORS-enabled Ethereum RPC (`ethereum-rpc.publicnode.com`).

