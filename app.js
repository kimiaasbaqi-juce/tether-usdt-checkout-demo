/* global QRCode, ethers */

const USDT = {
  chainId: 1,
  address: "0xdAC17F958D2ee523a2206206994597C13D831ec7",
  symbol: "USDT",
};

const ERC20_ABI = [
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function totalSupply() view returns (uint256)",
  "function balanceOf(address) view returns (uint256)",
  "function transfer(address to, uint256 amount) returns (bool)",
  "event Transfer(address indexed from, address indexed to, uint256 value)",
];

// Needs to support browser CORS (static site / GitHub Pages).
const PUBLIC_RPC_MAINNET = "https://ethereum-rpc.publicnode.com";
const ETHERSCAN_TX = (hash) => `https://etherscan.io/tx/${hash}`;
const erc20Iface = new ethers.Interface(ERC20_ABI);

const el = {
  walletStatus: document.getElementById("walletStatus"),
  networkStatus: document.getElementById("networkStatus"),
  btnConnect: document.getElementById("btnConnect"),
  btnSwitchMainnet: document.getElementById("btnSwitchMainnet"),

  navBtns: Array.from(document.querySelectorAll("[data-route]")),
  views: {
    checkout: document.getElementById("view-checkout"),
    merchant: document.getElementById("view-merchant"),
    transparency: document.getElementById("view-transparency"),
  },

  // Checkout
  invoiceBanner: document.getElementById("invoiceBanner"),
  invoiceTo: document.getElementById("invoiceTo"),
  invoiceAmount: document.getElementById("invoiceAmount"),
  invoiceMemo: document.getElementById("invoiceMemo"),
  btnClearInvoice: document.getElementById("btnClearInvoice"),

  payTo: document.getElementById("payTo"),
  payAmount: document.getElementById("payAmount"),
  payMemo: document.getElementById("payMemo"),
  btnPay: document.getElementById("btnPay"),
  btnFillSelf: document.getElementById("btnFillSelf"),
  checkoutMsg: document.getElementById("checkoutMsg"),

  // Overview box
  meAddr: document.getElementById("meAddr"),
  usdtBal: document.getElementById("usdtBal"),
  usdtSupply: document.getElementById("usdtSupply"),

  // Receipt
  receiptEmpty: document.getElementById("receiptEmpty"),
  receiptBox: document.getElementById("receiptBox"),
  receiptLink: document.getElementById("receiptLink"),
  receiptStatus: document.getElementById("receiptStatus"),
  receiptFrom: document.getElementById("receiptFrom"),
  receiptTo: document.getElementById("receiptTo"),
  receiptAmount: document.getElementById("receiptAmount"),
  receiptBlock: document.getElementById("receiptBlock"),

  // Merchant
  mTo: document.getElementById("mTo"),
  mAmount: document.getElementById("mAmount"),
  mMemo: document.getElementById("mMemo"),
  btnUseMyAddr: document.getElementById("btnUseMyAddr"),
  btnCreateInvoice: document.getElementById("btnCreateInvoice"),
  invoiceOut: document.getElementById("invoiceOut"),
  invoiceUrl: document.getElementById("invoiceUrl"),
  btnCopyInvoice: document.getElementById("btnCopyInvoice"),
  btnOpenInvoice: document.getElementById("btnOpenInvoice"),
  merchantMsg: document.getElementById("merchantMsg"),
  qrBox: document.getElementById("qrBox"),

  // Transparency
  btnRefreshTransparency: document.getElementById("btnRefreshTransparency"),
  tTotal: document.getElementById("tTotal"),
  tReserve: document.getElementById("tReserve"),
  tUpdated: document.getElementById("tUpdated"),
  tTable: document.getElementById("tTable"),
};

let browserProvider = null;
let signer = null;
let me = null;
let chainId = null;
let usdtDecimals = null;
let isSending = false;

// Static network avoids noisy "failed to detect network" retries at startup.
const publicProvider = new ethers.JsonRpcProvider(
  PUBLIC_RPC_MAINNET,
  1,
  { staticNetwork: true },
);
const usdtPublic = new ethers.Contract(USDT.address, ERC20_ABI, publicProvider);

function setMsg(target, msg, kind = "info") {
  const colors = {
    info: "text-slate-200",
    ok: "text-emerald-200",
    warn: "text-amber-200",
    err: "text-rose-200",
  };
  target.className = `text-sm ${colors[kind] || colors.info}`;
  target.textContent = msg;
}

function shortAddr(addr) {
  if (!addr) return "—";
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

function fmtNum(n, digits = 2) {
  const num = Number(n);
  if (!Number.isFinite(num)) return "—";
  return new Intl.NumberFormat(undefined, {
    maximumFractionDigits: digits,
  }).format(num);
}

function fmtLarge(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return "—";
  const abs = Math.abs(num);
  if (abs >= 1e12) return `${fmtNum(num / 1e12, 2)}T`;
  if (abs >= 1e9) return `${fmtNum(num / 1e9, 2)}B`;
  if (abs >= 1e6) return `${fmtNum(num / 1e6, 2)}M`;
  if (abs >= 1e3) return `${fmtNum(num / 1e3, 2)}K`;
  return fmtNum(num, 2);
}

function parseHash() {
  const raw = (location.hash || "").replace(/^#/, "");
  if (!raw) return { route: "checkout", query: new URLSearchParams() };
  const [routePart, queryPart] = raw.split("?");
  const route = routePart || "checkout";
  const query = new URLSearchParams(queryPart || "");
  return { route, query };
}

function setRoute(route) {
  Object.values(el.views).forEach((v) => v.classList.add("hidden"));
  const view = el.views[route] || el.views.checkout;
  view.classList.remove("hidden");

  el.navBtns.forEach((b) => {
    const active = b.getAttribute("data-route") === route;
    b.classList.toggle("navbtn-active", active);
    b.classList.toggle("navbtn", !active);
    if (!b.classList.contains("navbtn")) b.classList.add("navbtn");
  });
}

function setInvoiceFromQuery(q) {
  const to = q.get("to") || "";
  const amount = q.get("amount") || "";
  const memo = q.get("memo") || "";

  if (to && amount) {
    el.invoiceBanner.classList.remove("hidden");
    el.invoiceTo.textContent = to;
    el.invoiceAmount.textContent = amount;
    el.invoiceMemo.textContent = memo || "—";

    el.payTo.value = to;
    el.payAmount.value = amount;
    el.payMemo.value = memo;
  } else {
    el.invoiceBanner.classList.add("hidden");
  }
}

async function refreshNetworkStatus() {
  if (!window.ethereum) {
    chainId = null;
    el.networkStatus.textContent = "No wallet";
    return;
  }

  const hex = await window.ethereum.request({ method: "eth_chainId" });
  chainId = parseInt(hex, 16);
  el.networkStatus.textContent =
    chainId === 1 ? "Ethereum Mainnet (1)" : `Chain ${chainId}`;
}

function refreshWalletStatusUI() {
  if (!me) {
    el.walletStatus.textContent = "Not connected";
    el.meAddr.textContent = "—";
    el.btnPay.disabled = true;
    el.btnFillSelf.disabled = true;
    el.btnUseMyAddr.disabled = true;
    return;
  }

  el.walletStatus.textContent = shortAddr(me);
  el.meAddr.textContent = shortAddr(me);

  const canPay = chainId === USDT.chainId;
  el.btnPay.disabled = !canPay || isSending || !inputsLookValid();
  el.btnFillSelf.disabled = false;
  el.btnUseMyAddr.disabled = false;
}

function inputsLookValid() {
  const to = (el.payTo.value || "").trim();
  const amount = (el.payAmount.value || "").trim();
  if (!to || !amount) return false;
  try {
    ethers.getAddress(to);
  } catch {
    return false;
  }
  return Number(amount) > 0;
}

function refreshPayButtonState() {
  if (!me) {
    el.btnPay.disabled = true;
    return;
  }
  const canPay = chainId === USDT.chainId;
  el.btnPay.disabled = !canPay || isSending || !inputsLookValid();
}

async function refreshUsdtSupply() {
  try {
    usdtDecimals = usdtDecimals ?? (await usdtPublic.decimals());
    const supply = await usdtPublic.totalSupply();
    const formatted = ethers.formatUnits(supply, usdtDecimals);
    el.usdtSupply.textContent = fmtLarge(formatted);
  } catch {
    el.usdtSupply.textContent = "—";
  }
}

async function refreshUsdtBalance() {
  if (!me) {
    el.usdtBal.textContent = "—";
    return;
  }

  try {
    usdtDecimals = usdtDecimals ?? (await usdtPublic.decimals());
    const bal = await usdtPublic.balanceOf(me);
    const formatted = ethers.formatUnits(bal, usdtDecimals);
    el.usdtBal.textContent = fmtNum(formatted, 2);
  } catch {
    el.usdtBal.textContent = "—";
  }
}

async function connectWallet() {
  if (!window.ethereum) {
    setMsg(el.checkoutMsg, "MetaMask not found. Install MetaMask to make payments.", "warn");
    return;
  }

  browserProvider = new ethers.BrowserProvider(window.ethereum);
  const accounts = await browserProvider.send("eth_requestAccounts", []);
  me = ethers.getAddress(accounts[0]);
  signer = await browserProvider.getSigner();

  await refreshNetworkStatus();
  refreshWalletStatusUI();

  setMsg(el.checkoutMsg, "Wallet connected.", "ok");
  await Promise.all([refreshUsdtBalance(), refreshUsdtSupply()]);
}

async function switchToMainnet() {
  if (!window.ethereum) return;
  try {
    await window.ethereum.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: "0x1" }],
    });
    await refreshNetworkStatus();
    refreshWalletStatusUI();
    setMsg(el.checkoutMsg, "Switched to Ethereum mainnet.", "ok");
    await refreshUsdtBalance();
  } catch (e) {
    setMsg(el.checkoutMsg, `Network switch cancelled or failed: ${e?.message || e}`, "warn");
  }
}

function setReceipt(hash, statusText, statusKind = "info") {
  el.receiptEmpty.classList.add("hidden");
  el.receiptBox.classList.remove("hidden");
  el.receiptLink.textContent = shortAddr(hash);
  el.receiptLink.href = ETHERSCAN_TX(hash);
  el.receiptStatus.textContent = statusText;
  el.receiptStatus.className =
    statusKind === "ok"
      ? "font-medium text-emerald-200"
      : statusKind === "err"
        ? "font-medium text-rose-200"
        : "font-medium text-slate-200";
}

function resetReceiptDetails() {
  fillReceiptDetails({ from: null, to: null, amount: null, blockNumber: null });
}

function fillReceiptDetails({ from, to, amount, blockNumber }) {
  el.receiptFrom.textContent = from ? shortAddr(from) : "—";
  el.receiptTo.textContent = to ? shortAddr(to) : "—";
  el.receiptAmount.textContent = amount ?? "—";
  el.receiptBlock.textContent = blockNumber ? String(blockNumber) : "—";
}

function decodeUsdtTransferFromReceipt(receipt) {
  const logs = receipt?.logs || [];
  for (const log of logs) {
    if (!log?.address) continue;
    if (log.address.toLowerCase() !== USDT.address.toLowerCase()) continue;
    try {
      const parsed = erc20Iface.parseLog({ topics: log.topics, data: log.data });
      if (parsed?.name !== "Transfer") continue;
      const from = parsed.args?.from;
      const to = parsed.args?.to;
      const value = parsed.args?.value;
      if (!from || !to || value == null) continue;
      const amt = usdtDecimals != null ? ethers.formatUnits(value, usdtDecimals) : String(value);
      return { from, to, amount: amt };
    } catch {
      // ignore non-matching logs
    }
  }
  return null;
}

async function sendUsdt() {
  if (!me || !signer) return;
  if (chainId !== USDT.chainId) {
    setMsg(el.checkoutMsg, "Please switch to Ethereum mainnet to send USDT.", "warn");
    return;
  }

  let to;
  try {
    to = ethers.getAddress(el.payTo.value.trim());
  } catch {
    setMsg(el.checkoutMsg, "Invalid recipient address.", "err");
    return;
  }

  const amountStr = (el.payAmount.value || "").trim();
  if (!amountStr) {
    setMsg(el.checkoutMsg, "Enter an amount in USDT.", "err");
    return;
  }
  if (!(Number(amountStr) > 0)) {
    setMsg(el.checkoutMsg, "Amount must be greater than 0.", "err");
    return;
  }

  const memo = (el.payMemo.value || "").trim();
  try {
    isSending = true;
    refreshPayButtonState();
    setMsg(el.checkoutMsg, "Preparing transaction…", "info");

    const walletUsdt = usdtPublic.connect(signer);
    usdtDecimals = usdtDecimals ?? (await usdtPublic.decimals());
    const amount = ethers.parseUnits(amountStr, usdtDecimals);

    setMsg(el.checkoutMsg, "Sending USDT transfer… Confirm in your wallet.", "info");
    const tx = await walletUsdt.transfer(to, amount);
    setReceipt(tx.hash, "Pending…", "info");
    resetReceiptDetails();

    setMsg(el.checkoutMsg, "Waiting for confirmation…", "info");
    const receipt = await tx.wait();

    if (receipt?.status === 1) {
      setReceipt(tx.hash, "Confirmed", "ok");
      const xfer = decodeUsdtTransferFromReceipt(receipt);
      if (xfer) {
        fillReceiptDetails({
          from: xfer.from,
          to: xfer.to,
          amount: fmtNum(xfer.amount, 6),
          blockNumber: receipt.blockNumber,
        });
      } else {
        fillReceiptDetails({ from: me, to, amount: amountStr, blockNumber: receipt.blockNumber });
      }
      setMsg(
        el.checkoutMsg,
        `Payment confirmed. ${memo ? `Memo: ${memo}` : ""}`.trim(),
        "ok",
      );
    } else {
      setReceipt(tx.hash, "Failed", "err");
      setMsg(el.checkoutMsg, "Transaction failed.", "err");
    }

    await refreshUsdtBalance();
  } catch (e) {
    setMsg(el.checkoutMsg, e?.shortMessage || e?.message || String(e), "err");
  } finally {
    isSending = false;
    refreshWalletStatusUI();
  }
}

function buildInvoiceUrl({ to, amount, memo }) {
  const url = new URL(window.location.href);
  url.hash = "";
  const q = new URLSearchParams();
  q.set("to", to);
  q.set("amount", amount);
  if (memo) q.set("memo", memo);
  url.hash = `pay?${q.toString()}`;
  return url.toString();
}

async function createInvoice() {
  let to;
  try {
    to = ethers.getAddress(el.mTo.value.trim());
  } catch {
    setMsg(el.merchantMsg, "Invalid recipient address.", "err");
    return;
  }

  const amount = (el.mAmount.value || "").trim();
  if (!amount) {
    setMsg(el.merchantMsg, "Enter an amount.", "err");
    return;
  }

  const memo = (el.mMemo.value || "").trim();
  const url = buildInvoiceUrl({ to, amount, memo });

  el.invoiceOut.classList.remove("hidden");
  el.invoiceUrl.value = url;
  el.btnOpenInvoice.href = url;
  el.qrBox.innerHTML = "";
  // qrcodejs renders into a container element.
  // eslint-disable-next-line no-new
  new QRCode(el.qrBox, {
    text: url,
    width: 280,
    height: 280,
    correctLevel: QRCode.CorrectLevel.M,
  });
  setMsg(el.merchantMsg, "Invoice created. Share the URL or QR code.", "ok");
}

async function copyInvoice() {
  const v = el.invoiceUrl.value;
  if (!v) return;
  try {
    await navigator.clipboard.writeText(v);
    setMsg(el.merchantMsg, "Copied to clipboard.", "ok");
  } catch {
    setMsg(el.merchantMsg, "Copy failed (browser blocked clipboard).", "warn");
  }
}

async function refreshTransparency() {
  el.tTable.innerHTML = "";
  el.tTotal.textContent = "Loading…";
  el.tReserve.textContent = "Loading…";
  el.tUpdated.textContent = "Loading…";

  try {
    let json;
    // Tether feed is public but does not send CORS headers; use a read-only proxy.
    const proxyUrl = "https://r.jina.ai/http://https://app.tether.to/transparency.json";
    const res = await fetch(proxyUrl, { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    const idx = text.indexOf("{");
    if (idx < 0) throw new Error("Proxy response did not include JSON");
    json = JSON.parse(text.slice(idx));

    const list = Array.isArray(json?.data_formatted) ? json.data_formatted : [];
    const usdt = list.find((x) => (x?.iso || "").toLowerCase() === "usdt");
    const chains = Array.isArray(usdt?.blockChains) ? usdt.blockChains : [];

    const totalTokens = chains.reduce((acc, c) => acc + Number(c?.totalAuthorized || 0), 0);
    const notIssued = chains.reduce((acc, c) => acc + Number(c?.notIssued || 0), 0);
    const quarantined = chains.reduce((acc, c) => acc + Number(c?.quarantined || 0), 0);
    const net = totalTokens - notIssued - quarantined;

    el.tTotal.textContent = fmtLarge(net);
    el.tReserve.textContent = fmtLarge(notIssued);

    const ts = Number(usdt?.id);
    if (Number.isFinite(ts) && ts > 0) {
      el.tUpdated.textContent = new Date(ts * 1000).toISOString().replace("T", " ").slice(0, 19) + " UTC";
    } else {
      el.tUpdated.textContent = "—";
    }

    chains
      .slice()
      .sort((a, b) => Number(b?.totalAuthorized || 0) - Number(a?.totalAuthorized || 0))
      .forEach((c) => {
        const tr = document.createElement("tr");
        tr.className = "text-slate-200";
        tr.innerHTML = `
          <td class="px-4 py-3">${c?.name || "—"}</td>
          <td class="px-4 py-3 font-mono">${fmtLarge(c?.totalAuthorized)}</td>
          <td class="px-4 py-3 font-mono">${fmtLarge(c?.notIssued)}</td>
          <td class="px-4 py-3 font-mono">${fmtLarge(c?.quarantined)}</td>
        `;
        el.tTable.appendChild(tr);
      });
  } catch (e) {
    el.tTotal.textContent = "—";
    el.tReserve.textContent = "—";
    el.tUpdated.textContent = "—";
    const tr = document.createElement("tr");
    tr.innerHTML = `<td class="px-4 py-4 text-rose-200" colspan="4">Failed to load transparency feed: ${e?.message || e}</td>`;
    el.tTable.appendChild(tr);
  }
}

function bindEvents() {
  el.btnConnect.addEventListener("click", () => connectWallet().catch((e) => setMsg(el.checkoutMsg, e?.message || e, "err")));
  el.btnSwitchMainnet.addEventListener("click", () => switchToMainnet());

  el.btnClearInvoice.addEventListener("click", () => {
    el.invoiceBanner.classList.add("hidden");
    el.payTo.value = "";
    el.payAmount.value = "";
    el.payMemo.value = "";
    if (location.hash.startsWith("#pay")) location.hash = "";
    refreshPayButtonState();
  });

  el.btnFillSelf.addEventListener("click", () => {
    if (!me) return;
    el.payTo.value = me;
    refreshPayButtonState();
  });

  el.btnPay.addEventListener("click", () => sendUsdt());

  el.payTo.addEventListener("input", () => refreshPayButtonState());
  el.payAmount.addEventListener("input", () => refreshPayButtonState());

  el.btnUseMyAddr.addEventListener("click", () => {
    if (!me) return;
    el.mTo.value = me;
  });

  el.btnCreateInvoice.addEventListener("click", () => createInvoice());
  el.btnCopyInvoice.addEventListener("click", () => copyInvoice());
  el.btnRefreshTransparency.addEventListener("click", () => refreshTransparency());

  el.navBtns.forEach((b) => {
    b.addEventListener("click", () => {
      const r = b.getAttribute("data-route");
      location.hash = r === "checkout" ? "" : `#${r}`;
    });
  });

  window.addEventListener("hashchange", () => {
    const { route, query } = parseHash();
    if (route === "pay") {
      setRoute("checkout");
      setInvoiceFromQuery(query);
    } else if (route === "merchant" || route === "transparency") {
      setRoute(route);
      el.invoiceBanner.classList.add("hidden");
    } else {
      setRoute("checkout");
      el.invoiceBanner.classList.add("hidden");
    }
  });

  if (window.ethereum) {
    window.ethereum.on("accountsChanged", async (accounts) => {
      if (!accounts?.length) {
        me = null;
        signer = null;
      } else {
        me = ethers.getAddress(accounts[0]);
        if (browserProvider) signer = await browserProvider.getSigner();
      }
      refreshWalletStatusUI();
      await refreshUsdtBalance();
    });

    window.ethereum.on("chainChanged", async () => {
      await refreshNetworkStatus();
      refreshWalletStatusUI();
      await refreshUsdtBalance();
    });
  }
}

async function bootstrap() {
  bindEvents();

  const { route, query } = parseHash();
  if (route === "pay") {
    setRoute("checkout");
    setInvoiceFromQuery(query);
  } else if (route === "merchant" || route === "transparency") {
    setRoute(route);
  } else {
    setRoute("checkout");
  }

  await refreshNetworkStatus().catch(() => {});
  refreshWalletStatusUI();

  setMsg(el.checkoutMsg, "Connect your wallet to send USDT. Transparency works without a wallet.", "info");

  await Promise.all([refreshUsdtSupply(), refreshTransparency()]);
}

bootstrap().catch((e) => {
  setMsg(el.checkoutMsg, e?.message || String(e), "err");
});

