// ─────────────────────────────────────────────────────────────
//  app.js – SupplyChain dApp Frontend
//  Connects to MetaMask, reads/writes the deployed contract.
//
//  HOW TO USE:
//  1. Run: npx hardhat node
//  2. Run: npx hardhat run scripts/deploy.js --network localhost
//  3. Copy the deployed address into CONTRACT_ADDRESS below
//  4. Open frontend/index.html in a browser (with MetaMask on
//     Custom RPC: http://127.0.0.1:8545, chainId 1337)
// ─────────────────────────────────────────────────────────────

// ⚠️  PASTE YOUR DEPLOYED CONTRACT ADDRESS HERE ⚠️
const CONTRACT_ADDRESS = "0x5FbDB2315678afecb367f032d93F642f64180aa3";

// ABI – only the functions and events used by this UI
const ABI = [
  "function admin() view returns (address)",
  "function totalProducts() view returns (uint256)",
  "function stakeholders(address) view returns (string name, uint8 role, bool isActive, uint256 registeredAt)",
  "function registerStakeholder(address _account, string _name, uint8 _role) external",
  "function deactivateStakeholder(address _account) external",
  "function createProduct(string _name, string _desc, string _batch, uint256 _qty, uint256 _price) external returns (uint256)",
  "function shipToDistributor(uint256 _id, address _dist) external",
  "function confirmReceiptFromManufacturer(uint256 _id, string _note) external",
  "function shipToRetailer(uint256 _id, address _ret) external",
  "function confirmReceiptFromDistributor(uint256 _id, string _note) external",
  "function markAsSold(uint256 _id) external",
  "function getProduct(uint256 _id) view returns (tuple(uint256 productId,string name,string description,string batchNumber,uint256 quantity,uint256 priceWei,address manufacturer,address currentOwner,address distributor,address retailer,uint8 status,uint256 manufacturedAt,uint256 lastUpdatedAt))",
  "function getProductHistory(uint256 _id) view returns (tuple(uint8 status,address actor,string note,uint256 timestamp)[])",
  "event ProductCreated(uint256 indexed productId, string name, string batchNumber, address indexed manufacturer, uint256 timestamp)",
  "event ProductStatusUpdated(uint256 indexed productId, uint8 oldStatus, uint8 newStatus, address indexed actor, string note, uint256 timestamp)",
];

const STATUS_LABELS = [
  "Created", "In Transit to Distributor", "Received by Distributor",
  "In Transit to Retailer", "Received by Retailer", "Sold"
];
const STATUS_ICONS = ["🏭","🚚","📦","🚛","🏪","✅"];
const ROLE_LABELS  = ["None","Admin","Manufacturer","Distributor","Retailer"];

let provider, signer, contract, userAddress;

// ── Helpers ───────────────────────────────────────────────────
function shortAddr(addr) {
  return addr === "0x0000000000000000000000000000000000000000"
    ? "—"
    : `${addr.slice(0,6)}…${addr.slice(-4)}`;
}
function fmtTs(ts) {
  return new Date(Number(ts) * 1000).toLocaleString();
}
function alert$(msg, type = "info") {
  const area = document.getElementById("alertArea");
  const div  = document.createElement("div");
  div.className = `alert alert-${type}`;
  div.innerHTML = `<span>${type==="success"?"✅":type==="error"?"❌":"ℹ️"}</span>${msg}`;
  area.prepend(div);
  setTimeout(() => div.remove(), 6000);
}
function setLoading(btn, loading) {
  btn.disabled = loading;
  btn.dataset.orig = btn.dataset.orig || btn.textContent;
  btn.textContent  = loading ? "⏳ Processing…" : btn.dataset.orig;
}

// ── Connect Wallet ────────────────────────────────────────────
document.getElementById("connectBtn").addEventListener("click", async () => {
  if (!window.ethereum) {
    alert$("MetaMask not detected. Please install it.", "error"); return;
  }
  try {
    provider    = new ethers.BrowserProvider(window.ethereum);
    await provider.send("eth_requestAccounts", []);
    signer      = await provider.getSigner();
    userAddress = await signer.getAddress();
    contract    = new ethers.Contract(CONTRACT_ADDRESS, ABI, signer);

    document.getElementById("connectBtn").textContent = shortAddr(userAddress);
    document.getElementById("networkBadge").className = "badge badge-green";
    document.getElementById("networkBadge").textContent = (await provider.getNetwork()).name;

    await refreshStats();
    alert$(`Connected: ${userAddress}`, "success");
  } catch(e) {
    alert$(e.message || "Connection failed", "error");
  }
});

// ── Refresh Stats ─────────────────────────────────────────────
async function refreshStats() {
  if (!contract) return;
  const total = await contract.totalProducts();
  document.getElementById("statProducts").textContent = total.toString();
  document.getElementById("statContract").textContent = shortAddr(CONTRACT_ADDRESS);

  const sh = await contract.stakeholders(userAddress);
  document.getElementById("statRole").textContent = ROLE_LABELS[sh.role] || "Unknown";
}

// ── Admin: Register Stakeholder ───────────────────────────────
document.getElementById("registerBtn").addEventListener("click", async () => {
  const btn  = document.getElementById("registerBtn");
  const addr = document.getElementById("shAddress").value.trim();
  const name = document.getElementById("shName").value.trim();
  const role = parseInt(document.getElementById("shRole").value);
  if (!addr || !name) { alert$("Fill all fields", "error"); return; }
  setLoading(btn, true);
  try {
    const tx = await contract.registerStakeholder(addr, name, role);
    await tx.wait();
    alert$(`Stakeholder registered: ${name} as ${ROLE_LABELS[role]}`, "success");
  } catch(e) { alert$(e.reason || e.message, "error"); }
  setLoading(btn, false);
});

// ── Manufacturer: Create Product ──────────────────────────────
document.getElementById("createProductBtn").addEventListener("click", async () => {
  const btn = document.getElementById("createProductBtn");
  const name  = document.getElementById("pName").value.trim();
  const desc  = document.getElementById("pDesc").value.trim();
  const batch = document.getElementById("pBatch").value.trim();
  const qty   = document.getElementById("pQty").value;
  const price = document.getElementById("pPrice").value || "0";
  if (!name || !qty) { alert$("Name and quantity required", "error"); return; }
  setLoading(btn, true);
  try {
    const priceWei = ethers.parseEther(price);
    const tx = await contract.createProduct(name, desc, batch, qty, priceWei);
    const rc = await tx.wait();
    const ev = rc.logs.map(l => { try { return contract.interface.parseLog(l); } catch { return null; } })
                      .find(e => e && e.name === "ProductCreated");
    alert$(`✅ Product created! ID: ${ev?.args?.productId ?? "?"}`, "success");
    await refreshStats();
  } catch(e) { alert$(e.reason || e.message, "error"); }
  setLoading(btn, false);
});

// ── Manufacturer: Ship to Distributor ─────────────────────────
document.getElementById("shipToDistBtn").addEventListener("click", async () => {
  const btn  = document.getElementById("shipToDistBtn");
  const id   = document.getElementById("shipProductId").value;
  const dist = document.getElementById("shipDistAddr").value.trim();
  if (!id || !dist) { alert$("Fill all fields", "error"); return; }
  setLoading(btn, true);
  try {
    const tx = await contract.shipToDistributor(id, dist);
    await tx.wait();
    alert$(`Product ${id} shipped to distributor`, "success");
  } catch(e) { alert$(e.reason || e.message, "error"); }
  setLoading(btn, false);
});

// ── Distributor: Confirm from Manufacturer ────────────────────
document.getElementById("distConfirmBtn").addEventListener("click", async () => {
  const btn  = document.getElementById("distConfirmBtn");
  const id   = document.getElementById("distConfirmId").value;
  const note = document.getElementById("distConfirmNote").value.trim() || "Receipt confirmed";
  if (!id) { alert$("Enter product ID", "error"); return; }
  setLoading(btn, true);
  try {
    const tx = await contract.confirmReceiptFromManufacturer(id, note);
    await tx.wait();
    alert$(`Product ${id}: receipt confirmed by distributor`, "success");
  } catch(e) { alert$(e.reason || e.message, "error"); }
  setLoading(btn, false);
});

// ── Distributor: Ship to Retailer ─────────────────────────────
document.getElementById("distShipBtn").addEventListener("click", async () => {
  const btn = document.getElementById("distShipBtn");
  const id  = document.getElementById("distShipId").value;
  const ret = document.getElementById("distShipRetAddr").value.trim();
  if (!id || !ret) { alert$("Fill all fields", "error"); return; }
  setLoading(btn, true);
  try {
    const tx = await contract.shipToRetailer(id, ret);
    await tx.wait();
    alert$(`Product ${id} shipped to retailer`, "success");
  } catch(e) { alert$(e.reason || e.message, "error"); }
  setLoading(btn, false);
});

// ── Retailer: Confirm from Distributor ───────────────────────
document.getElementById("retConfirmBtn").addEventListener("click", async () => {
  const btn  = document.getElementById("retConfirmBtn");
  const id   = document.getElementById("retConfirmId").value;
  const note = document.getElementById("retConfirmNote").value.trim() || "Receipt confirmed";
  if (!id) { alert$("Enter product ID", "error"); return; }
  setLoading(btn, true);
  try {
    const tx = await contract.confirmReceiptFromDistributor(id, note);
    await tx.wait();
    alert$(`Product ${id}: receipt confirmed by retailer`, "success");
  } catch(e) { alert$(e.reason || e.message, "error"); }
  setLoading(btn, false);
});

// ── Retailer: Mark as Sold ────────────────────────────────────
document.getElementById("retSellBtn").addEventListener("click", async () => {
  const btn = document.getElementById("retSellBtn");
  const id  = document.getElementById("retSellId").value;
  if (!id) { alert$("Enter product ID", "error"); return; }
  setLoading(btn, true);
  try {
    const tx = await contract.markAsSold(id);
    await tx.wait();
    alert$(`Product ${id} marked as SOLD ✅`, "success");
  } catch(e) { alert$(e.reason || e.message, "error"); }
  setLoading(btn, false);
});

// ── Product Lookup ────────────────────────────────────────────
document.getElementById("lookupBtn").addEventListener("click", async () => {
  if (!contract) { alert$("Connect wallet first", "error"); return; }
  const id = document.getElementById("lookupId").value;
  if (!id) { alert$("Enter a product ID", "error"); return; }
  try {
    const p = await contract.getProduct(id);
    const h = await contract.getProductHistory(id);

    // Fill product card
    document.getElementById("pCardName").textContent  = p.name;
    document.getElementById("pCardBatch").textContent = `Batch: ${p.batchNumber}`;
    const pill = document.getElementById("pCardStatus");
    pill.textContent  = STATUS_LABELS[p.status];
    pill.className    = `status-pill status-${p.status}`;
    document.getElementById("pCardQty").textContent   = p.quantity.toString();
    document.getElementById("pCardMfr").textContent   = p.manufacturer;
    document.getElementById("pCardDist").textContent  = p.distributor === "0x0000000000000000000000000000000000000000" ? "Not assigned" : p.distributor;
    document.getElementById("pCardRet").textContent   = p.retailer   === "0x0000000000000000000000000000000000000000" ? "Not assigned" : p.retailer;
    document.getElementById("pCardOwner").textContent = p.currentOwner;
    document.getElementById("pCardTs").textContent    = fmtTs(p.manufacturedAt);

    document.getElementById("productCard").classList.remove("hidden");

    // Update pipeline nodes
    ["pn-mfr","pn-dist","pn-ret","pn-sold"].forEach(id => {
      document.getElementById(id).className = "pipe-node";
    });
    const nodeMap = [
      ["pn-mfr"],
      ["pn-mfr","pn-dist"],
      ["pn-mfr","pn-dist"],
      ["pn-mfr","pn-dist","pn-ret"],
      ["pn-mfr","pn-dist","pn-ret"],
      ["pn-mfr","pn-dist","pn-ret","pn-sold"],
    ];
    nodeMap[p.status]?.forEach(nid => {
      document.getElementById(nid).classList.add("done");
    });

    // Build timeline
    const timeline = document.getElementById("historyTimeline");
    timeline.innerHTML = "";
    h.forEach((rec, i) => {
      const item = document.createElement("div");
      item.className = "timeline-item";
      item.innerHTML = `
        <div class="timeline-dot" style="background:rgba(99,102,241,.15)">${STATUS_ICONS[rec.status]}</div>
        <div class="timeline-body">
          <div class="timeline-status">${STATUS_LABELS[rec.status]}</div>
          <div class="timeline-actor">Actor: ${rec.actor}</div>
          <div class="timeline-note">${rec.note}</div>
          <div class="timeline-time">🕒 ${fmtTs(rec.timestamp)}</div>
        </div>`;
      timeline.appendChild(item);
    });
    document.getElementById("historySection").classList.remove("hidden");

  } catch(e) { alert$(e.reason || e.message || "Product not found", "error"); }
});

// ── Load ethers from CDN if not present ─────────────────────
if (!window.ethers) {
  const s = document.createElement("script");
  s.src = "https://cdn.jsdelivr.net/npm/ethers@6.11.1/dist/ethers.umd.min.js";
  document.head.appendChild(s);
}
