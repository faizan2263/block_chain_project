// scripts/deploy.js
// ─────────────────────────────────────────────────────────────
//  Deploys SupplyChain contract and logs the contract address.
//  Run with:
//    npx hardhat run scripts/deploy.js --network localhost
//    npx hardhat run scripts/deploy.js --network sepolia
// ─────────────────────────────────────────────────────────────

const hre = require("hardhat");
const fs  = require("fs");
const path = require("path");

async function main() {
  const [deployer] = await hre.ethers.getSigners();

  console.log("\n╔══════════════════════════════════════════════╗");
  console.log("║      SupplyChain Contract Deployment         ║");
  console.log("╚══════════════════════════════════════════════╝\n");
  console.log(`Network:   ${hre.network.name}`);
  console.log(`Deployer:  ${deployer.address}`);

  const balance = await hre.ethers.provider.getBalance(deployer.address);
  console.log(`Balance:   ${hre.ethers.formatEther(balance)} ETH\n`);

  // Deploy
  console.log("Deploying SupplyChain...");
  const SupplyChain = await hre.ethers.getContractFactory("SupplyChain");
  const supplyChain = await SupplyChain.deploy();
  await supplyChain.waitForDeployment();

  const contractAddress = await supplyChain.getAddress();
  console.log(`✅ SupplyChain deployed at: ${contractAddress}\n`);

  // Save deployment info
  const deploymentInfo = {
    network:         hre.network.name,
    contractAddress: contractAddress,
    deployer:        deployer.address,
    deployedAt:      new Date().toISOString(),
    blockNumber:     (await hre.ethers.provider.getBlockNumber()),
  };

  const outDir = path.join(__dirname, "..", "deployments");
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  const outFile = path.join(outDir, `${hre.network.name}.json`);
  fs.writeFileSync(outFile, JSON.stringify(deploymentInfo, null, 2));
  console.log(`📄 Deployment info saved to: deployments/${hre.network.name}.json`);

  // Verify on Etherscan if not local
  if (hre.network.name !== "localhost" && hre.network.name !== "hardhat") {
    console.log("\nWaiting 5 block confirmations before verification...");
    await supplyChain.deploymentTransaction().wait(5);

    try {
      await hre.run("verify:verify", {
        address: contractAddress,
        constructorArguments: [],
      });
      console.log("✅ Contract verified on Etherscan!");
    } catch (err) {
      console.log("⚠️  Verification failed:", err.message);
    }
  }

  console.log("\n════════════════════════════════════════════════");
  console.log("  Deployment complete. Use the address above in");
  console.log("  the frontend/demo script.");
  console.log("════════════════════════════════════════════════\n");

  return contractAddress;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
