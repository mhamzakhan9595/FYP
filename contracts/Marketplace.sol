// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";
import "./BlockPassNFT.sol";

// ─────────────────────────────────────────────────────────────────────────────
// CHANGES FROM ORIGINAL — read this before touching anything:
//
// 1. cancelListing() — was using blockPassNFT.transferFrom() to return NFT.
//    This hit _update() and consumed a resale slot on every cancellation.
//    FIX: Now calls blockPassNFT.returnFromEscrow() — a new function added
//    to BlockPassNFT specifically for this purpose.
//
// 2. rescueNFT() — same bug as cancelListing(). Same fix.
//
// 3. buyTicket() — added underflow guard before sellerAmount subtraction.
//    If royaltyAmount + marketplaceFee > price, the old code would silently
//    underflow in Solidity 0.8+ (causing a revert AFTER the buyer already
//    sent ETH). Now we check first and give a clear error message.
//
// 4. Added Pausable — if BlockPassNFT is paused, Marketplace should be too.
//    Admin can pause/unpause.
//
// 5. listTicket() — added whenNotPaused so listings are blocked during pause.
//
// 6. buyTicket() — added whenNotPaused.
//
// 7. Payment ordering — changed to Checks-Effects-Interactions pattern.
//    listing.active = false is set BEFORE any external calls (payments).
//    This prevents a reentrancy attack where a malicious seller contract
//    could re-enter buyTicket() before the listing is marked inactive.
// ─────────────────────────────────────────────────────────────────────────────

contract Marketplace is ReentrancyGuard, Ownable, Pausable {

    BlockPassNFT public blockPassNFT;

    struct Listing {
        address seller;
        uint256 price;
        uint256 maxPrice; // Organizer price cap at time of listing
        bool    active;
    }

    mapping(uint256 => Listing) public listings;

    uint256 public marketplaceFeeBps = 250; // 2.5% — max 10% enforced in setter

    /*//////////////////////////////////////////////////////////////
                            EVENTS
    //////////////////////////////////////////////////////////////*/
    event TicketListed(
        uint256 indexed tokenId,
        address indexed seller,
        uint256 price,
        uint256 maxPrice
    );

    event TicketSold(
        uint256 indexed tokenId,
        address indexed seller,
        address indexed buyer,
        uint256 price,
        uint256 royaltyAmount,
        uint256 marketplaceFee
    );

    event ListingCancelled(uint256 indexed tokenId, address indexed seller);

    event MarketplaceFeeUpdated(uint256 oldFee, uint256 newFee);

    /*//////////////////////////////////////////////////////////////
                            CONSTRUCTOR
    //////////////////////////////////////////////////////////////*/
    constructor(address _nftContract) Ownable(msg.sender) {
        require(_nftContract != address(0), "Invalid NFT contract address");
        blockPassNFT = BlockPassNFT(_nftContract);
    }

    /*//////////////////////////////////////////////////////////////
                        PAUSE / UNPAUSE
    //////////////////////////////////////////////////////////////*/
    function pause() external onlyOwner {
        _pause();
    }

    function unpause() external onlyOwner {
        _unpause();
    }

    /*//////////////////////////////////////////////////////////////
                        LISTING FUNCTIONS
    //////////////////////////////////////////////////////////////*/
    /**
     * @notice List a ticket for sale. Transfers NFT into escrow.
     * @param tokenId Token to list.
     * @param price   Sale price in wei. Must respect organizer price cap.
     */
    function listTicket(uint256 tokenId, uint256 price)
        external
        nonReentrant
        whenNotPaused
    {
        require(blockPassNFT.ownerOf(tokenId) == msg.sender, "Not ticket owner");
        require(!listings[tokenId].active, "Ticket already listed");
        require(price > 0, "Price must be positive");

        // Check ticket is usable — no point listing a used ticket
        require(blockPassNFT.isTicketUsable(tokenId), "Ticket already used");

        // Verify resale limit has not been reached
        uint256 currentResaleCount = blockPassNFT.getResaleCount(tokenId);
        uint256 maxResales         = blockPassNFT.getMaxResales(tokenId);
        require(currentResaleCount < maxResales, "Ticket reached max resales");

        // Enforce organizer price cap
        uint256 maxResalePrice = blockPassNFT.getEffectiveMaxResalePrice(tokenId);
        if (maxResalePrice > 0) {
            require(price <= maxResalePrice, "Price exceeds maximum resale price");
        }

        listings[tokenId] = Listing({
            seller:   msg.sender,
            price:    price,
            maxPrice: maxResalePrice,
            active:   true
        });

        // Pull NFT into escrow — seller must have approved this contract first
        blockPassNFT.transferFrom(msg.sender, address(this), tokenId);

        emit TicketListed(tokenId, msg.sender, price, maxResalePrice);
    }

    /*//////////////////////////////////////////////////////////////
                        PURCHASE FUNCTIONS
    //////////////////////////////////////////////////////////////*/
    /**
     * @notice Buy a listed ticket. Sends ETH payment to seller, royalty receiver,
     *         and marketplace owner atomically.
     *
     * CHANGE: listing.active = false is now set BEFORE payment transfers.
     * WHY: Checks-Effects-Interactions pattern. Prevents reentrancy where a
     * malicious seller could re-enter buyTicket() before the listing closes.
     * ReentrancyGuard also protects this, but defence in depth is good practice.
     *
     * CHANGE: Added underflow guard for sellerAmount calculation.
     * WHY: If fees exceed price, the subtraction would revert with a cryptic
     * arithmetic error. We now give a clear require() message.
     */
    function buyTicket(uint256 tokenId)
        external
        payable
        nonReentrant
        whenNotPaused
    {
        Listing storage listing = listings[tokenId];
        require(listing.active, "Ticket not listed");
        require(msg.value == listing.price, "Incorrect payment amount");
        require(msg.sender != listing.seller, "Cannot buy your own listing");

        // Verify ticket is still usable on-chain
        require(blockPassNFT.isTicketUsable(tokenId), "Ticket already used");

        // Re-verify resale limit at time of purchase (could have changed)
        uint256 currentResaleCount = blockPassNFT.getResaleCount(tokenId);
        uint256 maxResales         = blockPassNFT.getMaxResales(tokenId);
        require(currentResaleCount < maxResales, "Ticket reached max resales");

        // Re-verify price cap at time of purchase
        uint256 currentMaxResalePrice = blockPassNFT.getEffectiveMaxResalePrice(tokenId);
        if (currentMaxResalePrice > 0) {
            require(listing.price <= currentMaxResalePrice, "Price exceeds maximum resale price");
        }

        // ── Calculate payment split ────────────────────────────────────────
        (address royaltyReceiver, uint256 royaltyAmount) =
            blockPassNFT.royaltyInfo(tokenId, listing.price);

        uint256 marketplaceFee = (listing.price * marketplaceFeeBps) / 10000;

        // CHANGE: Guard against fees exceeding price before subtraction
        require(
            royaltyAmount + marketplaceFee <= listing.price,
            "Fees exceed ticket price"
        );

        uint256 sellerAmount = listing.price - royaltyAmount - marketplaceFee;

        // ── Effects (state changes) ────────────────────────────────────────
        // IMPORTANT: Mark inactive BEFORE any external calls (CEI pattern)
        address seller = listing.seller; // cache before clearing
        listing.active = false;

        // ── Interactions (external calls) ──────────────────────────────────
        // Transfer NFT to buyer — this increments resaleCount inside NFT contract
        blockPassNFT.marketplaceTransfer(address(this), msg.sender, tokenId);

        // Pay seller
        (bool success1, ) = payable(seller).call{value: sellerAmount}("");
        // Pay royalty receiver (event organizer)
        (bool success2, ) = payable(royaltyReceiver).call{value: royaltyAmount}("");
        // Pay marketplace owner
        (bool success3, ) = payable(owner()).call{value: marketplaceFee}("");

        require(success1 && success2 && success3, "Payment transfer failed");

        emit TicketSold(
            tokenId,
            seller,
            msg.sender,
            listing.price,
            royaltyAmount,
            marketplaceFee
        );
    }

    /*//////////////////////////////////////////////////////////////
                        LISTING MANAGEMENT
    //////////////////////////////////////////////////////////////*/
    /**
     * @notice Cancel a listing and return the NFT to seller.
     *
     * CHANGE: Was calling blockPassNFT.transferFrom() which triggered _update()
     * and consumed a resale slot. Now calls blockPassNFT.returnFromEscrow()
     * which uses the _isEscrowReturn flag to skip resale counting.
     *
     * CHANGE: listing.active = false set BEFORE the NFT return (CEI pattern).
     */
    function cancelListing(uint256 tokenId) external nonReentrant whenNotPaused {
        Listing storage listing = listings[tokenId];
        require(listing.active, "Ticket not listed");
        require(listing.seller == msg.sender, "Not listing owner");

        address seller = listing.seller; // cache before clearing

        // Effects first
        listing.active = false;

        // Then interaction — returnFromEscrow does NOT increment resaleCount
        blockPassNFT.returnFromEscrow(tokenId, seller);

        emit ListingCancelled(tokenId, seller);
    }

    /*//////////////////////////////////////////////////////////////
                        ADMIN FUNCTIONS
    //////////////////////////////////////////////////////////////*/
    function setMarketplaceFee(uint256 feeBps) external onlyOwner {
        require(feeBps <= 1000, "Fee too high - max 10%");
        uint256 old = marketplaceFeeBps;
        marketplaceFeeBps = feeBps;
        emit MarketplaceFeeUpdated(old, feeBps);
    }

    /**
     * @notice Emergency: recover an NFT stuck in the marketplace.
     *
     * CHANGE: Was using blockPassNFT.transferFrom() — same cancel bug.
     * Now uses returnFromEscrow() so it doesn't burn a resale slot.
     */
    function rescueNFT(uint256 tokenId, address to) external onlyOwner {
        require(to != address(0), "Cannot rescue to zero address");
        require(blockPassNFT.ownerOf(tokenId) == address(this), "NFT not in escrow");

        // Clear listing if one exists
        if (listings[tokenId].active) {
            address seller = listings[tokenId].seller;
            listings[tokenId].active = false;
            emit ListingCancelled(tokenId, seller);
        }

        // Return without burning a resale slot
        blockPassNFT.returnFromEscrow(tokenId, to);
    }

    /*//////////////////////////////////////////////////////////////
                        VIEW FUNCTIONS
    //////////////////////////////////////////////////////////////*/
    function getListing(uint256 tokenId) external view returns (Listing memory) {
        return listings[tokenId];
    }

    function isListed(uint256 tokenId) external view returns (bool) {
        return listings[tokenId].active;
    }

    function isPriceValid(uint256 tokenId, uint256 price) external view returns (bool) {
        uint256 maxResalePrice = blockPassNFT.getEffectiveMaxResalePrice(tokenId);
        if (maxResalePrice == 0) return true;
        return price <= maxResalePrice;
    }
}
