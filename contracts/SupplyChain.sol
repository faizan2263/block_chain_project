// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title SupplyChain
 * @author Group Project – Blockchain Supply Chain Management
 * @notice Tracks products from Manufacturer → Distributor → Retailer
 *         with role-based access control, full event history, and
 *         immutable on-chain audit trail.
 */
contract SupplyChain {

    // ─────────────────────────────────────────────────────────
    //  ENUMERATIONS
    // ─────────────────────────────────────────────────────────

    /// @notice Stakeholder roles in the supply chain
    enum Role { None, Admin, Manufacturer, Distributor, Retailer }

    /// @notice Lifecycle stages a product passes through
    enum ProductStatus {
        Created,        // 0 – Manufacturer created the product
        InTransitToDistributor,  // 1 – Shipped to distributor
        ReceivedByDistributor,   // 2 – Distributor confirmed receipt
        InTransitToRetailer,     // 3 – Shipped to retailer
        ReceivedByRetailer,      // 4 – Retailer confirmed receipt
        Sold                     // 5 – Sold to end consumer
    }

    // ─────────────────────────────────────────────────────────
    //  DATA STRUCTURES
    // ─────────────────────────────────────────────────────────

    struct Stakeholder {
        string  name;
        Role    role;
        bool    isActive;
        uint256 registeredAt;
    }

    struct Product {
        uint256       productId;
        string        name;
        string        description;
        string        batchNumber;
        uint256       quantity;
        uint256       priceWei;          // price in wei
        address       manufacturer;
        address       currentOwner;
        address       distributor;       // assigned distributor
        address       retailer;          // assigned retailer
        ProductStatus status;
        uint256       manufacturedAt;
        uint256       lastUpdatedAt;
    }

    struct HistoryRecord {
        ProductStatus status;
        address       actor;
        string        note;
        uint256       timestamp;
    }

    // ─────────────────────────────────────────────────────────
    //  STATE
    // ─────────────────────────────────────────────────────────

    address public admin;

    uint256 private _productCounter;

    mapping(address => Stakeholder)            public stakeholders;
    mapping(uint256 => Product)                public products;
    mapping(uint256 => HistoryRecord[])        private _history;

    // ─────────────────────────────────────────────────────────
    //  EVENTS
    // ─────────────────────────────────────────────────────────

    event StakeholderRegistered(address indexed account, string name, Role role);
    event StakeholderDeactivated(address indexed account);

    event ProductCreated(
        uint256 indexed productId,
        string  name,
        string  batchNumber,
        address indexed manufacturer,
        uint256 timestamp
    );

    event ProductStatusUpdated(
        uint256       indexed productId,
        ProductStatus oldStatus,
        ProductStatus newStatus,
        address       indexed actor,
        string        note,
        uint256       timestamp
    );

    event OwnershipTransferred(
        uint256 indexed productId,
        address indexed from,
        address indexed to,
        uint256 timestamp
    );

    // ─────────────────────────────────────────────────────────
    //  MODIFIERS
    // ─────────────────────────────────────────────────────────

    modifier onlyAdmin() {
        require(msg.sender == admin, "SC: caller is not admin");
        _;
    }

    modifier onlyRole(Role _role) {
        require(stakeholders[msg.sender].role == _role, "SC: wrong role");
        require(stakeholders[msg.sender].isActive,      "SC: account inactive");
        _;
    }

    modifier onlyActiveStakeholder() {
        require(stakeholders[msg.sender].isActive, "SC: account inactive");
        require(stakeholders[msg.sender].role != Role.None, "SC: unregistered");
        _;
    }

    modifier productExists(uint256 _id) {
        require(_id > 0 && _id <= _productCounter, "SC: product not found");
        _;
    }

    // ─────────────────────────────────────────────────────────
    //  CONSTRUCTOR
    // ─────────────────────────────────────────────────────────

    constructor() {
        admin = msg.sender;
        // Register deployer as Admin stakeholder
        stakeholders[msg.sender] = Stakeholder({
            name:         "Admin",
            role:         Role.Admin,
            isActive:     true,
            registeredAt: block.timestamp
        });
        emit StakeholderRegistered(msg.sender, "Admin", Role.Admin);
    }

    // ─────────────────────────────────────────────────────────
    //  ADMIN FUNCTIONS
    // ─────────────────────────────────────────────────────────

    /**
     * @notice Register a new stakeholder (only admin)
     * @param _account Ethereum address of the stakeholder
     * @param _name    Human-readable name
     * @param _role    Role enum value (1=Admin,2=Manufacturer,3=Distributor,4=Retailer)
     */
    function registerStakeholder(
        address _account,
        string  calldata _name,
        Role    _role
    ) external onlyAdmin {
        require(_account != address(0),                        "SC: zero address");
        require(_role != Role.None,                            "SC: invalid role");
        require(stakeholders[_account].role == Role.None,      "SC: already registered");

        stakeholders[_account] = Stakeholder({
            name:         _name,
            role:         _role,
            isActive:     true,
            registeredAt: block.timestamp
        });

        emit StakeholderRegistered(_account, _name, _role);
    }

    /**
     * @notice Deactivate a stakeholder account
     */
    function deactivateStakeholder(address _account) external onlyAdmin {
        require(_account != admin,                        "SC: cannot deactivate admin");
        require(stakeholders[_account].isActive,          "SC: already inactive");
        stakeholders[_account].isActive = false;
        emit StakeholderDeactivated(_account);
    }

    // ─────────────────────────────────────────────────────────
    //  MANUFACTURER FUNCTIONS
    // ─────────────────────────────────────────────────────────

    /**
     * @notice Create (manufacture) a new product
     */
    function createProduct(
        string  calldata _name,
        string  calldata _description,
        string  calldata _batchNumber,
        uint256          _quantity,
        uint256          _priceWei
    ) external onlyRole(Role.Manufacturer) returns (uint256 productId) {
        require(bytes(_name).length > 0,        "SC: name required");
        require(_quantity > 0,                  "SC: quantity must be > 0");

        _productCounter++;
        productId = _productCounter;

        products[productId] = Product({
            productId:      productId,
            name:           _name,
            description:    _description,
            batchNumber:    _batchNumber,
            quantity:       _quantity,
            priceWei:       _priceWei,
            manufacturer:   msg.sender,
            currentOwner:   msg.sender,
            distributor:    address(0),
            retailer:       address(0),
            status:         ProductStatus.Created,
            manufacturedAt: block.timestamp,
            lastUpdatedAt:  block.timestamp
        });

        _addHistory(productId, ProductStatus.Created, msg.sender, "Product manufactured");

        emit ProductCreated(productId, _name, _batchNumber, msg.sender, block.timestamp);
        emit ProductStatusUpdated(productId, ProductStatus.Created, ProductStatus.Created,
            msg.sender, "Product manufactured", block.timestamp);
    }

    /**
     * @notice Assign a distributor to a product and ship it
     * @param _productId   ID of the product
     * @param _distributor Address of the distributor
     */
    function shipToDistributor(
        uint256 _productId,
        address _distributor
    ) external onlyRole(Role.Manufacturer) productExists(_productId) {
        Product storage p = products[_productId];

        require(p.manufacturer == msg.sender,                          "SC: not your product");
        require(p.status == ProductStatus.Created,                     "SC: wrong status");
        require(stakeholders[_distributor].role == Role.Distributor,   "SC: not a distributor");
        require(stakeholders[_distributor].isActive,                   "SC: distributor inactive");

        ProductStatus old = p.status;
        p.distributor    = _distributor;
        p.status         = ProductStatus.InTransitToDistributor;
        p.lastUpdatedAt  = block.timestamp;

        _addHistory(_productId, p.status, msg.sender, "Shipped to distributor");

        emit ProductStatusUpdated(_productId, old, p.status, msg.sender,
            "Shipped to distributor", block.timestamp);
        emit OwnershipTransferred(_productId, msg.sender, _distributor, block.timestamp);
    }

    // ─────────────────────────────────────────────────────────
    //  DISTRIBUTOR FUNCTIONS
    // ─────────────────────────────────────────────────────────

    /**
     * @notice Distributor confirms receipt of goods from manufacturer
     */
    function confirmReceiptFromManufacturer(
        uint256 _productId,
        string calldata _note
    ) external onlyRole(Role.Distributor) productExists(_productId) {
        Product storage p = products[_productId];

        require(p.distributor == msg.sender,                             "SC: not assigned distributor");
        require(p.status == ProductStatus.InTransitToDistributor,        "SC: wrong status");

        ProductStatus old = p.status;
        p.currentOwner  = msg.sender;
        p.status        = ProductStatus.ReceivedByDistributor;
        p.lastUpdatedAt = block.timestamp;

        _addHistory(_productId, p.status, msg.sender, _note);

        emit ProductStatusUpdated(_productId, old, p.status, msg.sender, _note, block.timestamp);
    }

    /**
     * @notice Distributor assigns a retailer and ships the product
     */
    function shipToRetailer(
        uint256 _productId,
        address _retailer
    ) external onlyRole(Role.Distributor) productExists(_productId) {
        Product storage p = products[_productId];

        require(p.distributor == msg.sender,                        "SC: not assigned distributor");
        require(p.status == ProductStatus.ReceivedByDistributor,    "SC: wrong status");
        require(stakeholders[_retailer].role == Role.Retailer,      "SC: not a retailer");
        require(stakeholders[_retailer].isActive,                   "SC: retailer inactive");

        ProductStatus old = p.status;
        p.retailer      = _retailer;
        p.status        = ProductStatus.InTransitToRetailer;
        p.lastUpdatedAt = block.timestamp;

        _addHistory(_productId, p.status, msg.sender, "Shipped to retailer");

        emit ProductStatusUpdated(_productId, old, p.status, msg.sender,
            "Shipped to retailer", block.timestamp);
        emit OwnershipTransferred(_productId, msg.sender, _retailer, block.timestamp);
    }

    // ─────────────────────────────────────────────────────────
    //  RETAILER FUNCTIONS
    // ─────────────────────────────────────────────────────────

    /**
     * @notice Retailer confirms receipt of goods from distributor
     */
    function confirmReceiptFromDistributor(
        uint256 _productId,
        string calldata _note
    ) external onlyRole(Role.Retailer) productExists(_productId) {
        Product storage p = products[_productId];

        require(p.retailer == msg.sender,                          "SC: not assigned retailer");
        require(p.status == ProductStatus.InTransitToRetailer,     "SC: wrong status");

        ProductStatus old = p.status;
        p.currentOwner  = msg.sender;
        p.status        = ProductStatus.ReceivedByRetailer;
        p.lastUpdatedAt = block.timestamp;

        _addHistory(_productId, p.status, msg.sender, _note);

        emit ProductStatusUpdated(_productId, old, p.status, msg.sender, _note, block.timestamp);
    }

    /**
     * @notice Retailer marks product as sold to end consumer
     */
    function markAsSold(
        uint256 _productId
    ) external onlyRole(Role.Retailer) productExists(_productId) {
        Product storage p = products[_productId];

        require(p.retailer == msg.sender,                       "SC: not assigned retailer");
        require(p.status == ProductStatus.ReceivedByRetailer,   "SC: wrong status");

        ProductStatus old = p.status;
        p.status        = ProductStatus.Sold;
        p.lastUpdatedAt = block.timestamp;

        _addHistory(_productId, p.status, msg.sender, "Product sold to consumer");

        emit ProductStatusUpdated(_productId, old, p.status, msg.sender,
            "Product sold to consumer", block.timestamp);
    }

    // ─────────────────────────────────────────────────────────
    //  VIEW FUNCTIONS
    // ─────────────────────────────────────────────────────────

    /**
     * @notice Fetch full product details
     */
    function getProduct(uint256 _productId)
        external
        view
        productExists(_productId)
        returns (Product memory)
    {
        return products[_productId];
    }

    /**
     * @notice Fetch the complete audit trail for a product
     */
    function getProductHistory(uint256 _productId)
        external
        view
        productExists(_productId)
        returns (HistoryRecord[] memory)
    {
        return _history[_productId];
    }

    /**
     * @notice Get total number of products created
     */
    function totalProducts() external view returns (uint256) {
        return _productCounter;
    }

    /**
     * @notice Get human-readable status label
     */
    function getStatusLabel(ProductStatus _status) public pure returns (string memory) {
        if (_status == ProductStatus.Created)                  return "Created";
        if (_status == ProductStatus.InTransitToDistributor)   return "In Transit to Distributor";
        if (_status == ProductStatus.ReceivedByDistributor)    return "Received by Distributor";
        if (_status == ProductStatus.InTransitToRetailer)      return "In Transit to Retailer";
        if (_status == ProductStatus.ReceivedByRetailer)       return "Received by Retailer";
        if (_status == ProductStatus.Sold)                     return "Sold";
        return "Unknown";
    }

    // ─────────────────────────────────────────────────────────
    //  INTERNAL HELPERS
    // ─────────────────────────────────────────────────────────

    function _addHistory(
        uint256       _productId,
        ProductStatus _status,
        address       _actor,
        string memory _note
    ) internal {
        _history[_productId].push(HistoryRecord({
            status:    _status,
            actor:     _actor,
            note:      _note,
            timestamp: block.timestamp
        }));
    }
}
