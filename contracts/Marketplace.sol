// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
import "./BlockPassNFT.sol";

contract Marketplace is ReentrancyGuard, Ownable, Pausable {

    BlockPassNFT public immutable blockPassNFT;

    struct Listing {
        address seller;
        uint256 price;
        uint256 maxPrice;
        bool active;
    }

    mapping(uint256 => Listing) public listings;

    // FIX CR-4: Pull-payment escrow
    mapping(address => uint256) public pendingWithdrawals;

    uint256 public marketplaceFeeBps = 250;

    /// @notice Max tickets listed in one tx (gas safety); use multiple calls for larger batches.
    uint256 public constant MAX_LIST_BATCH = 150;

    /// @notice Max listings cancelled in one tx (gas safety); chunk large cleanups.
    uint256 public constant MAX_CANCEL_BATCH = 80;

    /// @notice Max listing price rows updated in one tx (gas safety).
    uint256 public constant MAX_PRICE_UPDATE_BATCH = 80;

    // ==================== EVENTS ====================
    event TicketListed(uint256 indexed tokenId, address indexed seller, uint256 price, uint256 maxPrice);
    event TicketSold(uint256 indexed tokenId, address indexed seller, address indexed buyer, uint256 price, uint256 royaltyAmount, uint256 marketplaceFee);
    event ListingCancelled(uint256 indexed tokenId, address indexed seller);
    event ListingPriceUpdated(uint256 indexed tokenId, address indexed seller, uint256 newPrice, uint256 maxPriceCap);
    /// @notice Audit: organizer/admin ran event-scoped cleanup after cancellation (may span multiple txs).
    event EventListingCleanup(uint256 indexed eventId, address indexed initiatedBy, uint256 processedInTx);
    event MarketplaceFeeUpdated(uint256 oldFee, uint256 newFee);
    event PaymentDeposited(address indexed payee, uint256 amount);
    event PaymentWithdrawn(address indexed payee, uint256 amount);

    constructor(address _nft) Ownable(msg.sender) {
        require(_nft != address(0), "nft!");
        blockPassNFT = BlockPassNFT(_nft);
    }

    function pause() external onlyOwner { _pause(); }
    function unpause() external onlyOwner { _unpause(); }

    // ==================== LISTING ====================
    function listTicket(uint256 tokenId, uint256 price) external nonReentrant whenNotPaused {
        require(blockPassNFT.ownerOf(tokenId) == msg.sender, "owner!");
        require(!listings[tokenId].active, "listed");
        require(price > 0, "price=0");
        require(blockPassNFT.isTicketUsable(tokenId), "unusable");
        require(blockPassNFT.getResaleCount(tokenId) < blockPassNFT.getMaxResales(tokenId), "max resales");

        uint256 cap = blockPassNFT.getEffectiveMaxResalePrice(tokenId);
        if (cap > 0) require(price <= cap, "price>cap");

        listings[tokenId] = Listing(msg.sender, price, cap, true);
        blockPassNFT.transferFrom(msg.sender, address(this), tokenId);

        emit TicketListed(tokenId, msg.sender, price, cap);
    }

    /// @notice List many owned tickets in one transaction (one wallet confirmation).
    function listTicketsBatch(uint256[] calldata tokenIds, uint256[] calldata prices)
        external
        nonReentrant
        whenNotPaused
    {
        uint256 n = tokenIds.length;
        require(n > 0, "empty");
        require(n <= MAX_LIST_BATCH, "batch max");
        require(n == prices.length, "len!");

        for (uint256 i; i < n; i++) {
            uint256 tokenId = tokenIds[i];
            uint256 price = prices[i];

            require(blockPassNFT.ownerOf(tokenId) == msg.sender, "owner!");
            require(!listings[tokenId].active, "listed");
            require(price > 0, "price=0");
            require(blockPassNFT.isTicketUsable(tokenId), "unusable");
            require(blockPassNFT.getResaleCount(tokenId) < blockPassNFT.getMaxResales(tokenId), "max resales");

            uint256 cap = blockPassNFT.getEffectiveMaxResalePrice(tokenId);
            if (cap > 0) require(price <= cap, "price>cap");

            listings[tokenId] = Listing(msg.sender, price, cap, true);
            blockPassNFT.transferFrom(msg.sender, address(this), tokenId);

            emit TicketListed(tokenId, msg.sender, price, cap);
        }
    }

    // ==================== PURCHASE ====================
    function buyTicket(uint256 tokenId) external payable nonReentrant whenNotPaused {
        Listing storage L = listings[tokenId];
        require(L.active, "!active");
        require(msg.value == L.price, "value!");
        require(msg.sender != L.seller, "self");
        require(blockPassNFT.isTicketUsable(tokenId), "unusable");
        require(blockPassNFT.getResaleCount(tokenId) < blockPassNFT.getMaxResales(tokenId), "max resales");

        uint256 cap = blockPassNFT.getEffectiveMaxResalePrice(tokenId);
        if (cap > 0) require(L.price <= cap, "price>cap");

        (address royaltyReceiver, uint256 royaltyAmount) = blockPassNFT.royaltyInfo(tokenId, L.price);
        uint256 fee = (L.price * marketplaceFeeBps) / 10000;
        require(royaltyAmount + fee <= L.price, "fees>price");

        uint256 sellerAmount = L.price - royaltyAmount - fee;

        // ===== EFFECTS =====
        address seller = L.seller;
        L.active = false;

        // FIX CR-4: Deposit into withdrawal escrow instead of push
        if (sellerAmount > 0) {
            pendingWithdrawals[seller] += sellerAmount;
            emit PaymentDeposited(seller, sellerAmount);
        }
        if (royaltyAmount > 0 && royaltyReceiver != address(0)) {
            pendingWithdrawals[royaltyReceiver] += royaltyAmount;
            emit PaymentDeposited(royaltyReceiver, royaltyAmount);
        } else if (royaltyAmount > 0) {
            pendingWithdrawals[owner()] += royaltyAmount;
        }
        if (fee > 0) {
            pendingWithdrawals[owner()] += fee;
            emit PaymentDeposited(owner(), fee);
        }

        // ===== INTERACTIONS =====
        blockPassNFT.marketplaceTransfer(address(this), msg.sender, tokenId);
        emit TicketSold(tokenId, seller, msg.sender, L.price, royaltyAmount, fee);
    }

    // ==================== WITHDRAWAL (Pull Payment) ====================
    function withdraw() external nonReentrant {
        uint256 amount = pendingWithdrawals[msg.sender];
        require(amount > 0, "nothing");
        pendingWithdrawals[msg.sender] = 0;
        (bool ok, ) = payable(msg.sender).call{value: amount}("");
        require(ok, "send fail");
        emit PaymentWithdrawn(msg.sender, amount);
    }

    // ==================== LISTING MANAGEMENT ====================
    function cancelListing(uint256 tokenId) external nonReentrant whenNotPaused {
        Listing storage L = listings[tokenId];
        require(L.active, "!active");
        require(L.seller == msg.sender, "!seller");

        address s = L.seller;
        L.active = false;
        blockPassNFT.returnFromEscrow(tokenId, s);

        emit ListingCancelled(tokenId, s);
    }

    /// @notice Seller: change ask price without moving the NFT (no cancel/relist; resaleCount unchanged).
    function updateListingPrice(uint256 tokenId, uint256 newPrice) external nonReentrant whenNotPaused {
        Listing storage L = listings[tokenId];
        require(L.active, "!active");
        require(L.seller == msg.sender, "!seller");
        require(blockPassNFT.ownerOf(tokenId) == address(this), "!escrow");
        require(newPrice > 0, "price=0");
        require(blockPassNFT.isTicketUsable(tokenId), "unusable");
        require(blockPassNFT.getResaleCount(tokenId) < blockPassNFT.getMaxResales(tokenId), "max resales");

        uint256 cap = blockPassNFT.getEffectiveMaxResalePrice(tokenId);
        if (cap > 0) require(newPrice <= cap, "price>cap");

        L.price = newPrice;
        L.maxPrice = cap;
        emit ListingPriceUpdated(tokenId, L.seller, newPrice, cap);
    }

    /// @notice Batch price updates for the seller’s own active escrow listings.
    function updateListingsPricesBatch(uint256[] calldata tokenIds, uint256[] calldata newPrices)
        external
        nonReentrant
        whenNotPaused
    {
        uint256 n = tokenIds.length;
        require(n > 0, "empty");
        require(n <= MAX_PRICE_UPDATE_BATCH, "batch max");
        require(n == newPrices.length, "len!");

        for (uint256 i; i < n; i++) {
            uint256 tokenId = tokenIds[i];
            uint256 newPrice = newPrices[i];

            Listing storage L = listings[tokenId];
            require(L.active, "!active");
            require(L.seller == msg.sender, "!seller");
            require(blockPassNFT.ownerOf(tokenId) == address(this), "!escrow");
            require(newPrice > 0, "price=0");
            require(blockPassNFT.isTicketUsable(tokenId), "unusable");
            require(blockPassNFT.getResaleCount(tokenId) < blockPassNFT.getMaxResales(tokenId), "max resales");

            uint256 cap = blockPassNFT.getEffectiveMaxResalePrice(tokenId);
            if (cap > 0) require(newPrice <= cap, "price>cap");

            L.price = newPrice;
            L.maxPrice = cap;
            emit ListingPriceUpdated(tokenId, L.seller, newPrice, cap);
        }
    }

    /// @notice Sellers: cancel many of their own active listings in one transaction (chunk if needed).
    function batchCancelListings(uint256[] calldata tokenIds) external nonReentrant whenNotPaused {
        uint256 n = tokenIds.length;
        require(n > 0, "empty");
        require(n <= MAX_CANCEL_BATCH, "batch max");

        for (uint256 i; i < n; i++) {
            uint256 tokenId = tokenIds[i];
            Listing storage L = listings[tokenId];
            if (!L.active) continue;
            require(L.seller == msg.sender, "!seller");
            require(blockPassNFT.ownerOf(tokenId) == address(this), "!escrow");

            address s = L.seller;
            L.active = false;
            blockPassNFT.returnFromEscrow(tokenId, s);
            emit ListingCancelled(tokenId, s);
        }
    }

    /// @notice After an event is cancelled on-chain, event organizer or NFT DEFAULT_ADMIN may delist
    ///         active marketplace rows for that event only. NFTs return to each listing's seller.
    /// @dev Pass tokenIds discovered off-chain (DB/indexer). Invalid / inactive ids are skipped.
    ///      Chunk calls to stay under block gas limits.
    function cancelListingsForCancelledEvent(uint256 eventId, uint256[] calldata tokenIds)
        external
        nonReentrant
        whenNotPaused
    {
        uint256 n = tokenIds.length;
        require(n > 0, "empty");
        require(n <= MAX_CANCEL_BATCH, "batch max");

        (address org,,,, bool evtActive) = blockPassNFT.eventInfo(eventId);
        require(org != address(0), "no event");
        require(!evtActive, "event active");

        bool isNftAdmin = blockPassNFT.hasRole(blockPassNFT.DEFAULT_ADMIN_ROLE(), msg.sender);
        require(msg.sender == org || isNftAdmin, "!auth");

        uint256 processed;
        for (uint256 i; i < n; i++) {
            uint256 tokenId = tokenIds[i];
            if (blockPassNFT.getEventId(tokenId) != eventId) continue;

            Listing storage L = listings[tokenId];
            if (!L.active) continue;
            if (blockPassNFT.ownerOf(tokenId) != address(this)) continue;

            address s = L.seller;
            L.active = false;
            blockPassNFT.returnFromEscrow(tokenId, s);
            emit ListingCancelled(tokenId, s);
            unchecked { processed++; }
        }

        emit EventListingCleanup(eventId, msg.sender, processed);
    }

    // ==================== ADMIN ====================
    function setMarketplaceFee(uint256 bps) external onlyOwner {
        require(bps <= 1000, ">10%");
        uint256 old = marketplaceFeeBps;
        marketplaceFeeBps = bps;
        emit MarketplaceFeeUpdated(old, bps);
    }

    function rescueNFT(uint256 tokenId, address to) external onlyOwner nonReentrant {
        require(to != address(0), "to=0");
        require(blockPassNFT.ownerOf(tokenId) == address(this), "!escrow");

        if (listings[tokenId].active) {
            address s = listings[tokenId].seller;
            listings[tokenId].active = false;
            emit ListingCancelled(tokenId, s);
        }
        blockPassNFT.returnFromEscrow(tokenId, to);
    }

    // ==================== VIEWS ====================
    function getListing(uint256 tokenId) external view returns (Listing memory) { return listings[tokenId]; }
    function isListed(uint256 tokenId) external view returns (bool) { return listings[tokenId].active; }
    function isPriceValid(uint256 tokenId, uint256 price) external view returns (bool) {
        uint256 cap = blockPassNFT.getEffectiveMaxResalePrice(tokenId);
        return cap == 0 || price <= cap;
    }

    receive() external payable { revert("no direct"); }
}



