// test/SupplyChain.test.js
// ─────────────────────────────────────────────────────────────
//  Full test suite for the SupplyChain smart contract.
//  Run: npx hardhat test
// ─────────────────────────────────────────────────────────────

const { expect }        = require("chai");
const { ethers }        = require("hardhat");
const { loadFixture }   = require("@nomicfoundation/hardhat-toolbox/network-helpers");

// Role constants (matches enum in contract)
const Role = { None: 0, Admin: 1, Manufacturer: 2, Distributor: 3, Retailer: 4 };
const Status = {
  Created:                  0,
  InTransitToDistributor:   1,
  ReceivedByDistributor:    2,
  InTransitToRetailer:      3,
  ReceivedByRetailer:       4,
  Sold:                     5,
};

// ── Fixture ───────────────────────────────────────────────────
async function deployFixture() {
  const [admin, manufacturer, distributor, retailer, outsider] =
    await ethers.getSigners();

  const SupplyChain = await ethers.getContractFactory("SupplyChain");
  const sc = await SupplyChain.deploy();
  await sc.waitForDeployment();

  // Register stakeholders
  await sc.connect(admin).registerStakeholder(manufacturer.address, "Test Manufacturer", Role.Manufacturer);
  await sc.connect(admin).registerStakeholder(distributor.address,  "Test Distributor",  Role.Distributor);
  await sc.connect(admin).registerStakeholder(retailer.address,     "Test Retailer",     Role.Retailer);

  return { sc, admin, manufacturer, distributor, retailer, outsider };
}

// Helper: create a product and return its ID
async function createProduct(sc, manufacturer) {
  const tx = await sc.connect(manufacturer).createProduct(
    "Test Product",
    "A test product description",
    "BATCH-001",
    1000,
    ethers.parseEther("0.01"),
  );
  const receipt = await tx.wait();
  const event = receipt.logs
    .map((l) => { try { return sc.interface.parseLog(l); } catch { return null; } })
    .find((e) => e && e.name === "ProductCreated");
  return event.args.productId;
}

// ─────────────────────────────────────────────────────────────
describe("SupplyChain", function () {

  // ── Deployment ──────────────────────────────────────────────
  describe("Deployment", function () {
    it("should set the admin correctly", async function () {
      const { sc, admin } = await loadFixture(deployFixture);
      expect(await sc.admin()).to.equal(admin.address);
    });

    it("should register the deployer as Admin stakeholder", async function () {
      const { sc, admin } = await loadFixture(deployFixture);
      const sh = await sc.stakeholders(admin.address);
      expect(sh.role).to.equal(Role.Admin);
      expect(sh.isActive).to.be.true;
    });

    it("should start with zero products", async function () {
      const { sc } = await loadFixture(deployFixture);
      expect(await sc.totalProducts()).to.equal(0n);
    });
  });

  // ── Stakeholder Management ──────────────────────────────────
  describe("Stakeholder Management", function () {
    it("admin can register a manufacturer", async function () {
      const { sc, manufacturer } = await loadFixture(deployFixture);
      const sh = await sc.stakeholders(manufacturer.address);
      expect(sh.role).to.equal(Role.Manufacturer);
      expect(sh.name).to.equal("Test Manufacturer");
      expect(sh.isActive).to.be.true;
    });

    it("non-admin cannot register stakeholders", async function () {
      const { sc, outsider, manufacturer } = await loadFixture(deployFixture);
      await expect(
        sc.connect(outsider).registerStakeholder(manufacturer.address, "X", Role.Manufacturer)
      ).to.be.revertedWith("SC: caller is not admin");
    });

    it("cannot register the same address twice", async function () {
      const { sc, admin, manufacturer } = await loadFixture(deployFixture);
      await expect(
        sc.connect(admin).registerStakeholder(manufacturer.address, "Dup", Role.Manufacturer)
      ).to.be.revertedWith("SC: already registered");
    });

    it("cannot register with zero address", async function () {
      const { sc, admin } = await loadFixture(deployFixture);
      await expect(
        sc.connect(admin).registerStakeholder(ethers.ZeroAddress, "Zero", Role.Manufacturer)
      ).to.be.revertedWith("SC: zero address");
    });

    it("admin can deactivate a stakeholder", async function () {
      const { sc, admin, manufacturer } = await loadFixture(deployFixture);
      await sc.connect(admin).deactivateStakeholder(manufacturer.address);
      const sh = await sc.stakeholders(manufacturer.address);
      expect(sh.isActive).to.be.false;
    });

    it("admin cannot deactivate themselves", async function () {
      const { sc, admin } = await loadFixture(deployFixture);
      await expect(
        sc.connect(admin).deactivateStakeholder(admin.address)
      ).to.be.revertedWith("SC: cannot deactivate admin");
    });

    it("emits StakeholderRegistered event", async function () {
      const { sc, admin, outsider } = await loadFixture(deployFixture);
      await expect(
        sc.connect(admin).registerStakeholder(outsider.address, "New", Role.Retailer)
      ).to.emit(sc, "StakeholderRegistered").withArgs(outsider.address, "New", Role.Retailer);
    });
  });

  // ── Product Creation ────────────────────────────────────────
  describe("Product Creation", function () {
    it("manufacturer can create a product", async function () {
      const { sc, manufacturer } = await loadFixture(deployFixture);
      const id = await createProduct(sc, manufacturer);
      expect(id).to.equal(1n);

      const p = await sc.getProduct(id);
      expect(p.name).to.equal("Test Product");
      expect(p.status).to.equal(Status.Created);
      expect(p.manufacturer).to.equal(manufacturer.address);
      expect(p.currentOwner).to.equal(manufacturer.address);
      expect(p.quantity).to.equal(1000n);
    });

    it("non-manufacturer cannot create a product", async function () {
      const { sc, distributor } = await loadFixture(deployFixture);
      await expect(
        sc.connect(distributor).createProduct("P", "D", "B", 10, 0)
      ).to.be.revertedWith("SC: wrong role");
    });

    it("cannot create product with empty name", async function () {
      const { sc, manufacturer } = await loadFixture(deployFixture);
      await expect(
        sc.connect(manufacturer).createProduct("", "D", "B", 10, 0)
      ).to.be.revertedWith("SC: name required");
    });

    it("cannot create product with zero quantity", async function () {
      const { sc, manufacturer } = await loadFixture(deployFixture);
      await expect(
        sc.connect(manufacturer).createProduct("P", "D", "B", 0, 0)
      ).to.be.revertedWith("SC: quantity must be > 0");
    });

    it("increments product counter", async function () {
      const { sc, manufacturer } = await loadFixture(deployFixture);
      await createProduct(sc, manufacturer);
      await createProduct(sc, manufacturer);
      expect(await sc.totalProducts()).to.equal(2n);
    });

    it("emits ProductCreated event", async function () {
      const { sc, manufacturer } = await loadFixture(deployFixture);
      await expect(
        sc.connect(manufacturer).createProduct("P", "D", "B", 10, 0)
      ).to.emit(sc, "ProductCreated").withArgs(
        1n, "P", "B", manufacturer.address, (v) => v > 0n
      );
    });
  });

  // ── Ship to Distributor ─────────────────────────────────────
  describe("Ship to Distributor", function () {
    it("manufacturer can ship to distributor", async function () {
      const { sc, manufacturer, distributor } = await loadFixture(deployFixture);
      const id = await createProduct(sc, manufacturer);

      await sc.connect(manufacturer).shipToDistributor(id, distributor.address);

      const p = await sc.getProduct(id);
      expect(p.status).to.equal(Status.InTransitToDistributor);
      expect(p.distributor).to.equal(distributor.address);
    });

    it("only the owning manufacturer can ship", async function () {
      const { sc, admin, manufacturer, distributor } = await loadFixture(deployFixture);
      // register another manufacturer
      const [, , , , , anotherMfr] = await ethers.getSigners();
      await sc.connect(admin).registerStakeholder(anotherMfr.address, "Other", Role.Manufacturer);
      const id = await createProduct(sc, manufacturer);

      await expect(
        sc.connect(anotherMfr).shipToDistributor(id, distributor.address)
      ).to.be.revertedWith("SC: not your product");
    });

    it("cannot ship if status is not Created", async function () {
      const { sc, manufacturer, distributor } = await loadFixture(deployFixture);
      const id = await createProduct(sc, manufacturer);
      await sc.connect(manufacturer).shipToDistributor(id, distributor.address);

      await expect(
        sc.connect(manufacturer).shipToDistributor(id, distributor.address)
      ).to.be.revertedWith("SC: wrong status");
    });

    it("cannot ship to non-distributor address", async function () {
      const { sc, manufacturer, retailer } = await loadFixture(deployFixture);
      const id = await createProduct(sc, manufacturer);

      await expect(
        sc.connect(manufacturer).shipToDistributor(id, retailer.address)
      ).to.be.revertedWith("SC: not a distributor");
    });

    it("emits OwnershipTransferred event", async function () {
      const { sc, manufacturer, distributor } = await loadFixture(deployFixture);
      const id = await createProduct(sc, manufacturer);

      await expect(
        sc.connect(manufacturer).shipToDistributor(id, distributor.address)
      ).to.emit(sc, "OwnershipTransferred")
        .withArgs(id, manufacturer.address, distributor.address, (v) => v > 0n);
    });
  });

  // ── Distributor Confirms Receipt ────────────────────────────
  describe("Distributor confirms receipt from Manufacturer", function () {
    it("assigned distributor can confirm receipt", async function () {
      const { sc, manufacturer, distributor } = await loadFixture(deployFixture);
      const id = await createProduct(sc, manufacturer);
      await sc.connect(manufacturer).shipToDistributor(id, distributor.address);
      await sc.connect(distributor).confirmReceiptFromManufacturer(id, "All good");

      const p = await sc.getProduct(id);
      expect(p.status).to.equal(Status.ReceivedByDistributor);
      expect(p.currentOwner).to.equal(distributor.address);
    });

    it("non-assigned distributor cannot confirm", async function () {
      const { sc, admin, manufacturer, distributor } = await loadFixture(deployFixture);
      const [, , , , , , otherDist] = await ethers.getSigners();
      await sc.connect(admin).registerStakeholder(otherDist.address, "Other Dist", Role.Distributor);

      const id = await createProduct(sc, manufacturer);
      await sc.connect(manufacturer).shipToDistributor(id, distributor.address);

      await expect(
        sc.connect(otherDist).confirmReceiptFromManufacturer(id, "note")
      ).to.be.revertedWith("SC: not assigned distributor");
    });
  });

  // ── Ship to Retailer ────────────────────────────────────────
  describe("Ship to Retailer", function () {
    it("distributor can ship to retailer", async function () {
      const { sc, manufacturer, distributor, retailer } = await loadFixture(deployFixture);
      const id = await createProduct(sc, manufacturer);
      await sc.connect(manufacturer).shipToDistributor(id, distributor.address);
      await sc.connect(distributor).confirmReceiptFromManufacturer(id, "ok");
      await sc.connect(distributor).shipToRetailer(id, retailer.address);

      const p = await sc.getProduct(id);
      expect(p.status).to.equal(Status.InTransitToRetailer);
      expect(p.retailer).to.equal(retailer.address);
    });

    it("cannot ship to non-retailer", async function () {
      const { sc, manufacturer, distributor } = await loadFixture(deployFixture);
      const id = await createProduct(sc, manufacturer);
      await sc.connect(manufacturer).shipToDistributor(id, distributor.address);
      await sc.connect(distributor).confirmReceiptFromManufacturer(id, "ok");

      await expect(
        sc.connect(distributor).shipToRetailer(id, manufacturer.address)
      ).to.be.revertedWith("SC: not a retailer");
    });
  });

  // ── Retailer Flow ────────────────────────────────────────────
  describe("Retailer confirms and sells", function () {
    async function shippedToRetailerFixture() {
      const { sc, manufacturer, distributor, retailer, ...rest } =
        await loadFixture(deployFixture);
      const id = await createProduct(sc, manufacturer);
      await sc.connect(manufacturer).shipToDistributor(id, distributor.address);
      await sc.connect(distributor).confirmReceiptFromManufacturer(id, "ok");
      await sc.connect(distributor).shipToRetailer(id, retailer.address);
      return { sc, manufacturer, distributor, retailer, id, ...rest };
    }

    it("retailer confirms receipt", async function () {
      const { sc, retailer, id } = await shippedToRetailerFixture();
      await sc.connect(retailer).confirmReceiptFromDistributor(id, "Received!");
      const p = await sc.getProduct(id);
      expect(p.status).to.equal(Status.ReceivedByRetailer);
      expect(p.currentOwner).to.equal(retailer.address);
    });

    it("retailer marks as sold", async function () {
      const { sc, retailer, id } = await shippedToRetailerFixture();
      await sc.connect(retailer).confirmReceiptFromDistributor(id, "ok");
      await sc.connect(retailer).markAsSold(id);

      const p = await sc.getProduct(id);
      expect(p.status).to.equal(Status.Sold);
    });

    it("non-assigned retailer cannot confirm receipt", async function () {
      const { sc, admin, retailer, id, outsider } = await shippedToRetailerFixture();
      await sc.connect(admin).registerStakeholder(outsider.address, "Other Retailer", Role.Retailer);
      await expect(
        sc.connect(outsider).confirmReceiptFromDistributor(id, "hack")
      ).to.be.revertedWith("SC: not assigned retailer");
    });
  });

  // ── Audit Trail ─────────────────────────────────────────────
  describe("Audit Trail (History)", function () {
    it("records full history for a product", async function () {
      const { sc, manufacturer, distributor, retailer } = await loadFixture(deployFixture);
      const id = await createProduct(sc, manufacturer);

      await sc.connect(manufacturer).shipToDistributor(id, distributor.address);
      await sc.connect(distributor).confirmReceiptFromManufacturer(id, "Checked");
      await sc.connect(distributor).shipToRetailer(id, retailer.address);
      await sc.connect(retailer).confirmReceiptFromDistributor(id, "Shelved");
      await sc.connect(retailer).markAsSold(id);

      const history = await sc.getProductHistory(id);
      expect(history.length).to.equal(6);
      expect(history[0].status).to.equal(Status.Created);
      expect(history[5].status).to.equal(Status.Sold);
    });

    it("reverts for non-existent product", async function () {
      const { sc } = await loadFixture(deployFixture);
      await expect(sc.getProductHistory(999n)).to.be.revertedWith("SC: product not found");
    });
  });

  // ── View Functions ───────────────────────────────────────────
  describe("View Functions", function () {
    it("getStatusLabel returns correct strings", async function () {
      const { sc } = await loadFixture(deployFixture);
      expect(await sc.getStatusLabel(0)).to.equal("Created");
      expect(await sc.getStatusLabel(1)).to.equal("In Transit to Distributor");
      expect(await sc.getStatusLabel(2)).to.equal("Received by Distributor");
      expect(await sc.getStatusLabel(3)).to.equal("In Transit to Retailer");
      expect(await sc.getStatusLabel(4)).to.equal("Received by Retailer");
      expect(await sc.getStatusLabel(5)).to.equal("Sold");
    });

    it("getProduct reverts for invalid ID", async function () {
      const { sc } = await loadFixture(deployFixture);
      await expect(sc.getProduct(0n)).to.be.revertedWith("SC: product not found");
      await expect(sc.getProduct(999n)).to.be.revertedWith("SC: product not found");
    });
  });
});
