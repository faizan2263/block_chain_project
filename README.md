# ⛓️ SupplyChain Smart Contract – Blockchain Group Project

A production-grade **Ethereum supply chain management system** built with Solidity, Hardhat, and ethers.js. Tracks products from **Manufacturer → Distributor → Retailer** with full on-chain transparency, immutability, and role-based access control.

---

## 🏗️ Project Structure

```
block_chain_projects/
├── contracts/
│   └── SupplyChain.sol        ← Main smart contract
├── scripts/
│   ├── deploy.js              ← Deployment script
│   └── demo.js                ← End-to-end demo script
├── test/
│   └── SupplyChain.test.js    ← 32 automated tests
├── frontend/
│   ├── index.html             ← Interactive dApp UI
│   ├── style.css              ← Premium dark-mode styles
│   └── app.js                 ← ethers.js wallet integration
├── hardhat.config.js
├── package.json
└── .env.example
```

---

## 📋 Smart Contract Features

### Role-Based Access Control
| Role         | Permissions |
|--------------|-------------|
| **Admin**    | Register/deactivate stakeholders |
| **Manufacturer** | Create products, ship to distributor |
| **Distributor**  | Confirm receipt, ship to retailer |
| **Retailer**     | Confirm receipt, mark as sold |

### Product Lifecycle
```
Created → InTransitToDistributor → ReceivedByDistributor
       → InTransitToRetailer → ReceivedByRetailer → Sold
```

### Key Mechanisms
- ✅ **Immutable audit trail** – every state change logged on-chain
- ✅ **Role enforcement** – only authorized actors can advance a product
- ✅ **Assignment checks** – only the assigned distributor/retailer can act
- ✅ **Event emissions** – all changes emit indexed events for off-chain tracking
- ✅ **Owner tracking** – `currentOwner` changes with every transfer

---

## 🚀 Quick Start

### 1. Install Dependencies
```bash
npm install
```

### 2. Compile the Contract
```bash
npx hardhat compile
```

### 3. Run All Tests (32 tests)
```bash
npx hardhat test
```

### 4. Start Local Blockchain
```bash
npx hardhat node
```
> This prints 20 test accounts with private keys. Keep this terminal open.

### 5. Deploy to Local Network
Open a **new terminal**:
```bash
npx hardhat run scripts/deploy.js --network localhost
```
Copy the deployed address — you'll need it for the frontend.

### 6. Run End-to-End Demo
```bash
npx hardhat run scripts/demo.js --network localhost
```
This automatically:
- Registers Manufacturer, Distributor, Retailer
- Creates a product
- Walks it through the entire supply chain
- Prints the full audit trail

---

## 🌐 Using the Frontend dApp

1. Install [MetaMask](https://metamask.io/) browser extension
2. Add **Custom Network** in MetaMask:
   - Network Name: `Hardhat Local`
   - RPC URL: `http://127.0.0.1:8545`
   - Chain ID: `1337`
   - Currency: `ETH`
3. Import a test account using a private key from `npx hardhat node` output
4. Open `frontend/index.html` in your browser
5. Paste your deployed contract address into `app.js` line:
   ```js
   const CONTRACT_ADDRESS = "0xYOUR_DEPLOYED_ADDRESS";
   ```
6. Click **Connect MetaMask**

---

## 🌍 Deploy to Sepolia Testnet

1. Get free Sepolia ETH from a [faucet](https://sepoliafaucet.com/)
2. Create a free [Alchemy](https://alchemy.com) account → get Sepolia RPC URL
3. Get an [Etherscan API key](https://etherscan.io/apis)
4. Copy `.env.example` → `.env` and fill in:
   ```
   PRIVATE_KEY=your_wallet_private_key
   SEPOLIA_RPC_URL=https://eth-sepolia.g.alchemy.com/v2/YOUR_KEY
   ETHERSCAN_API_KEY=your_etherscan_api_key
   ```
5. Deploy:
   ```bash
   npx hardhat run scripts/deploy.js --network sepolia
   ```
   The script auto-verifies the contract on Etherscan.

---

## 🔑 Key Contract Functions

```solidity
// Admin
registerStakeholder(address, string name, Role role)
deactivateStakeholder(address)

// Manufacturer
createProduct(string name, string desc, string batch, uint256 qty, uint256 priceWei)
shipToDistributor(uint256 productId, address distributor)

// Distributor
confirmReceiptFromManufacturer(uint256 productId, string note)
shipToRetailer(uint256 productId, address retailer)

// Retailer
confirmReceiptFromDistributor(uint256 productId, string note)
markAsSold(uint256 productId)

// Anyone (view)
getProduct(uint256 productId)        → Full product details
getProductHistory(uint256 productId) → Full audit trail
totalProducts()                      → Product count
getStatusLabel(ProductStatus)        → Human-readable status
```

---

## 🧪 Test Coverage

```
32 passing tests covering:
✅ Deployment & admin setup
✅ Stakeholder registration & deactivation
✅ Role-based access (all unauthorized paths)
✅ Full product lifecycle end-to-end
✅ Assignment enforcement
✅ Status transition validation
✅ Event emissions
✅ Audit trail recording
✅ Edge cases (zero address, empty fields, wrong status)
```

---

## 👥 Group Members

| # | Name | Role |
|---|------|------|
| 1 | Member 1 | Smart Contract Development |
| 2 | Member 2 | Testing & Deployment |
| 3 | Member 3 | Frontend dApp |
| 4 | Member 4 | Documentation & Presentation |

---

## 🛡️ Security Properties

| Property | Implementation |
|----------|---------------|
| **Immutability** | All state changes are permanent on-chain |
| **Transparency** | All data is publicly readable via view functions |
| **Access Control** | Role enum + modifier guards on every function |
| **Non-repudiation** | `msg.sender` recorded in every history entry |
| **Integrity** | Status can only advance in valid order |

---

*Built with Solidity 0.8.20 · Hardhat · ethers.js v6 · OpenZeppelin patterns*
