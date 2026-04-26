// scripts/demo.js
// ─────────────────────────────────────────────────────────────
//  Full end-to-end demo of the SupplyChain contract.
//  Deploys the contract, registers all stakeholders, walks a
//  product from Manufacturer → Distributor → Retailer → Sold,
//  and prints the full audit trail.
//
//  Run:  npx hardhat run scripts/demo.js --network localhost
// ─────────────────────────────────────────────────────────────

const hre = require("hardhat");

const STATUS_LABELS = [
  "Created",
  "In Transit to Distributor",
  "Received by Distributor",
  "In Transit to Retailer",
  "Received by Retailer",
  "Sold",
];

function ts(unixTs) {
  return new Date(Number(unixTs) * 1000).toLocaleString();
}

function sep(title = "") {
  const line = "─".repeat(55);
  if (title) {
    console.log(`\n┌${line}┐`);
    console.log(`│  ${title.padEnd(53)}│`);
    console.log(`└${line}┘`);
  } else {
    console.log(`\n${line}`);
  }
}

async function main() {
  // ── Accounts ───────────────────────────────────────────────
  const [admin, manufacturer, distributor, retailer] =
    await hre.ethers.getSigners();

  sep("🚀  Supply Chain Demo – Blockchain Project");
  console.log(`Admin:        ${admin.address}`);
  console.log(`Manufacturer: ${manufacturer.address}`);
  console.log(`Distributor:  ${distributor.address}`);
  console.log(`Retailer:     ${retailer.address}`);

  // ── Deploy ─────────────────────────────────────────────────
  sep("1️⃣   Deploying Contract");
  const SupplyChain = await hre.ethers.getContractFactory("SupplyChain");
  const sc = await SupplyChain.deploy();
  await sc.waitForDeployment();
  const addr = await sc.getAddress();
  console.log(`✅ Deployed at: ${addr}`);

  // ── Register stakeholders ──────────────────────────────────
  sep("2️⃣   Registering Stakeholders");

  // Role enum: None=0, Admin=1, Manufacturer=2, Distributor=3, Retailer=4
  await (await sc.connect(admin).registerStakeholder(manufacturer.address, "PharmaCo Ltd",    2)).wait();
  console.log("✅  Manufacturer registered: PharmaCo Ltd");

  await (await sc.connect(admin).registerStakeholder(distributor.address,  "FastTrack Distrib", 3)).wait();
  console.log("✅  Distributor registered:  FastTrack Distrib");

  await (await sc.connect(admin).registerStakeholder(retailer.address,     "MediMart Retail",  4)).wait();
  console.log("✅  Retailer registered:     MediMart Retail");

  // ── Create Product ─────────────────────────────────────────
  sep("3️⃣   Manufacturer Creates a Product");

  const tx1 = await sc.connect(manufacturer).createProduct(
    "Paracetamol 500mg",
    "Pain relief tablet, 500 mg, batch expiry 2026-12",
    "BATCH-2025-001",
    5000,                                        // 5000 units
    hre.ethers.parseEther("0.001"),              // 0.001 ETH per unit
  );
  const receipt1 = await tx1.wait();
  // Parse ProductCreated event
  const createdEvent = receipt1.logs
    .map((l) => { try { return sc.interface.parseLog(l); } catch { return null; } })
    .find((e) => e && e.name === "ProductCreated");

  const productId = createdEvent.args.productId;
  console.log(`✅  Product created  →  ID: ${productId}`);
  console.log(`    Name: Paracetamol 500mg`);
  console.log(`    Batch: BATCH-2025-001 | Qty: 5000`);

  // ── Ship to Distributor ────────────────────────────────────
  sep("4️⃣   Manufacturer Ships to Distributor");

  await (await sc.connect(manufacturer).shipToDistributor(productId, distributor.address)).wait();
  console.log(`✅  Product ${productId} shipped  →  FastTrack Distrib`);

  // ── Distributor Confirms Receipt ───────────────────────────
  sep("5️⃣   Distributor Confirms Receipt");

  await (await sc.connect(distributor).confirmReceiptFromManufacturer(
    productId,
    "Received in good condition. Verified quantity: 5000.",
  )).wait();
  console.log(`✅  Distributor confirmed receipt`);

  // ── Ship to Retailer ───────────────────────────────────────
  sep("6️⃣   Distributor Ships to Retailer");

  await (await sc.connect(distributor).shipToRetailer(productId, retailer.address)).wait();
  console.log(`✅  Product ${productId} shipped  →  MediMart Retail`);

  // ── Retailer Confirms Receipt ──────────────────────────────
  sep("7️⃣   Retailer Confirms Receipt");

  await (await sc.connect(retailer).confirmReceiptFromDistributor(
    productId,
    "Goods received and shelved. Cold chain maintained.",
  )).wait();
  console.log(`✅  Retailer confirmed receipt`);

  // ── Mark as Sold ───────────────────────────────────────────
  sep("8️⃣   Retailer Marks Product as Sold");

  await (await sc.connect(retailer).markAsSold(productId)).wait();
  console.log(`✅  Product ${productId} marked as SOLD`);

  // ── Final Product State ────────────────────────────────────
  sep("📦   Final Product State");

  const product = await sc.getProduct(productId);
  console.log(`  ID:           ${product.productId}`);
  console.log(`  Name:         ${product.name}`);
  console.log(`  Description:  ${product.description}`);
  console.log(`  Batch:        ${product.batchNumber}`);
  console.log(`  Quantity:     ${product.quantity}`);
  console.log(`  Status:       ${STATUS_LABELS[product.status]} (${product.status})`);
  console.log(`  Manufacturer: ${product.manufacturer}`);
  console.log(`  Distributor:  ${product.distributor}`);
  console.log(`  Retailer:     ${product.retailer}`);
  console.log(`  Owner Now:    ${product.currentOwner}`);
  console.log(`  Created At:   ${ts(product.manufacturedAt)}`);
  console.log(`  Last Updated: ${ts(product.lastUpdatedAt)}`);

  // ── Audit Trail ────────────────────────────────────────────
  sep("🔍   Immutable Audit Trail");

  const history = await sc.getProductHistory(productId);
  history.forEach((record, i) => {
    console.log(`\n  Step ${i + 1}:`);
    console.log(`    Status:    ${STATUS_LABELS[record.status]}`);
    console.log(`    Actor:     ${record.actor}`);
    console.log(`    Note:      ${record.note}`);
    console.log(`    Timestamp: ${ts(record.timestamp)}`);
  });

  sep("✅   Demo Complete – All Steps Verified on Chain!");
  console.log(`   Contract: ${addr}`);
  console.log(`   Total Products: ${await sc.totalProducts()}\n`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
