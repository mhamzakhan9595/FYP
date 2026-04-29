// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/token/common/ERC2981.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";

// ─────────────────────────────────────────────────────────────────────────────
// CHANGES FROM ORIGINAL — read this before touching anything:
//
// 1. Ownable  → AccessControl
//    WHY: Ownable has one admin. AccessControl lets us define multiple roles
//    (ORGANIZER, VALIDATOR) without sharing the deployer private key.
//    The deployer still gets DEFAULT_ADMIN_ROLE (same power as old owner).
//
// 2. Added Pausable
//    WHY: If a bug is found after deployment, the admin can pause all
//    state-changing functions instantly without redeploying.
//
// 3. Added ORGANIZER_ROLE and VALIDATOR_ROLE
//    WHY: Previously anyone could auto-create events via mintTickets().
//    Now only addresses granted ORGANIZER_ROLE can create events or mint.
//    Only VALIDATOR_ROLE can mark tickets as used (prevents self-invalidation).
//
// 4. createEvent() now callable by ORGANIZER_ROLE (not only admin)
//    WHY: Multiple organizers can run events independently.
//
// 5. mintTickets() now requires event to be pre-created
//    WHY: Removes the implicit event creation path which bypassed access control.
//    Organizer must call createEvent() first, then mintTickets().
//
// 6. Added _isEscrowReturn flag to adminTransfer()
//    WHY: adminTransfer() calls _transfer() which triggers _update().
//    Without a flag, _update() would increment resaleCount on admin moves.
//    The flag tells _update() to skip rule enforcement for this transfer.
//    Same flag is used by the marketplace cancel/rescue path.
//
// 7. markTicketUsed() now requires VALIDATOR_ROLE
//    WHY: Ticket holders were able to self-invalidate their tickets.
//    Only a validator (venue scanner) should be able to mark a ticket used.
//
// 8. Added cancelEvent() for organizer
//    WHY: Events get cancelled in the real world. Without this, tickets
//    remain buyable/transferable forever even after an event is cancelled.
//
// 9. Added eventEndTime to EventInfo
//    WHY: Provides lifecycle awareness. After end time, minting is blocked.
// ─────────────────────────────────────────────────────────────────────────────

contract BlockPassNFT is ERC721, ERC721URIStorage, AccessControl, ERC2981, ReentrancyGuard, Pausable {

    // ── Roles ────────────────────────────────────────────────────────────────
    // DEFAULT_ADMIN_ROLE is inherited from AccessControl — this is the deployer
    bytes32 public constant ORGANIZER_ROLE = keccak256("ORGANIZER_ROLE");
    bytes32 public constant VALIDATOR_ROLE  = keccak256("VALIDATOR_ROLE");

    // ── Token ID counter ─────────────────────────────────────────────────────
    uint256 private _nextTokenId;

    // ── Core mappings ────────────────────────────────────────────────────────
    mapping(uint256 => uint256)   public eventIdForToken;
    mapping(uint256 => EventInfo) public eventInfo;

    // ── Resale restrictions ──────────────────────────────────────────────────
    mapping(uint256 => uint256) public organizerMaxResalePrice;  // tokenId → organizer price cap (0 = no cap)
    mapping(uint256 => uint256) public userSetMaxResalePrice;    // tokenId → user price cap
    mapping(uint256 => uint256) public resaleCount;              // tokenId → times resold
    mapping(uint256 => uint256) public maxResaleCountPerToken;   // tokenId → max resales allowed
    mapping(uint256 => uint256) public maxResaleCountPerEvent;   // eventId → default max resales

    // ── Ticket usage ─────────────────────────────────────────────────────────
    mapping(uint256 => bool)    public ticketUsed;
    mapping(uint256 => address) public ticketValidator;

    // ── Marketplace ──────────────────────────────────────────────────────────
    address public marketplaceAddress;

    // ── Internal transfer flag ───────────────────────────────────────────────
    // Set to true ONLY during adminTransfer() and escrow-return transfers.
    // Tells _update() to skip resale rule enforcement for this specific call.
    bool private _isEscrowReturn;

    // ── Royalty default ──────────────────────────────────────────────────────
    uint96 public defaultRoyaltyBps = 500; // 5%

    // ── Event struct ─────────────────────────────────────────────────────────
    struct EventInfo {
        address organizer;
        uint256 maxTickets;
        uint256 ticketsMinted;
        uint256 endTime;      // NEW: unix timestamp — 0 means no end time set
        bool    active;
    }

    /*//////////////////////////////////////////////////////////////
                            SOLIDITY EVENTS
    //////////////////////////////////////////////////////////////*/
    event TicketMinted(
        uint256 indexed tokenId,
        uint256 indexed eventId,
        address indexed to,
        uint256 maxResales,
        uint256 maxResalePrice
    );

    event TicketTransferred(
        uint256 indexed tokenId,
        address indexed from,
        address indexed to,
        uint256 newResaleCount
    );

    event MarketplaceTransfer(
        uint256 indexed tokenId,
        address indexed from,
        address indexed to,
        uint256 newResaleCount
    );

    event MaxResalePriceSet(
        uint256 indexed tokenId,
        uint256 maxPrice,
        address indexed setBy
    );

    event EventCreated(
        uint256 indexed eventId,
        address indexed organizer,
        uint256 maxTickets,
        uint256 maxResales,
        uint256 endTime,
        uint256 timestamp
    );

    event EventCancelled(
        uint256 indexed eventId,
        address indexed cancelledBy
    );

    event TicketUsed(
        uint256 indexed tokenId,
        address indexed validator,
        uint256 timestamp
    );

    event MarketplaceAddressUpdated(address indexed oldAddress, address indexed newAddress);

    /*//////////////////////////////////////////////////////////////
                            CONSTRUCTOR
    //////////////////////////////////////////////////////////////*/
    constructor() ERC721("BlockPass", "BPASS") {
        // Grant deployer the admin role — same power as old Ownable owner()
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
    }

    /*//////////////////////////////////////////////////////////////
                            MODIFIERS
    //////////////////////////////////////////////////////////////*/
    // Replaces onlyOwner from Ownable
    modifier onlyAdmin() {
        require(hasRole(DEFAULT_ADMIN_ROLE, msg.sender), "Caller is not admin");
        _;
    }

    modifier onlyOrganizer() {
        require(hasRole(ORGANIZER_ROLE, msg.sender) || hasRole(DEFAULT_ADMIN_ROLE, msg.sender),
                "Caller is not an organizer");
        _;
    }

    modifier onlyValidator() {
        require(hasRole(VALIDATOR_ROLE, msg.sender) || hasRole(DEFAULT_ADMIN_ROLE, msg.sender),
                "Caller is not a validator");
        _;
    }

    /*//////////////////////////////////////////////////////////////
                        ROLE MANAGEMENT
    //////////////////////////////////////////////////////////////*/
    /// @notice Grant organizer role to an address. Only admin can call.
    function grantOrganizerRole(address account) external onlyAdmin {
        _grantRole(ORGANIZER_ROLE, account);
    }

    /// @notice Revoke organizer role from an address. Only admin can call.
    function revokeOrganizerRole(address account) external onlyAdmin {
        _revokeRole(ORGANIZER_ROLE, account);
    }

    /// @notice Grant validator role to an address. Only admin or organizer can call.
    /// Organizers should be able to assign their own venue scanners.
    function grantValidatorRole(address account) external {
        require(
            hasRole(DEFAULT_ADMIN_ROLE, msg.sender) || hasRole(ORGANIZER_ROLE, msg.sender),
            "Only admin or organizer"
        );
        _grantRole(VALIDATOR_ROLE, account);
    }

    /// @notice Revoke validator role. Only admin or organizer can call.
    function revokeValidatorRole(address account) external {
        require(
            hasRole(DEFAULT_ADMIN_ROLE, msg.sender) || hasRole(ORGANIZER_ROLE, msg.sender),
            "Only admin or organizer"
        );
        _revokeRole(VALIDATOR_ROLE, account);
    }

    /*//////////////////////////////////////////////////////////////
                        PAUSE / UNPAUSE  (admin only)
    //////////////////////////////////////////////////////////////*/
    /// @notice Pause all state-changing functions. Use in emergencies.
    function pause() external onlyAdmin {
        _pause();
    }

    /// @notice Unpause the contract.
    function unpause() external onlyAdmin {
        _unpause();
    }

    /*//////////////////////////////////////////////////////////////
                        EVENT MANAGEMENT
    //////////////////////////////////////////////////////////////*/
    /**
     * @notice Create a new event. Must be called before minting tickets.
     * @param eventId     Unique ID for this event (generated off-chain, e.g. MongoDB counter)
     * @param maxTickets  Maximum tickets that can be minted (0 = unlimited)
     * @param maxResales  Default max resale count for all tickets in this event
     * @param endTime     Unix timestamp when event ends (0 = no restriction)
     *
     * CHANGE: Was onlyOwner. Now any ORGANIZER_ROLE address can create events.
     * CHANGE: Added endTime parameter for event lifecycle.
     */
    function createEvent(
        uint256 eventId,
        uint256 maxTickets,
        uint256 maxResales,
        uint256 endTime
    ) external onlyOrganizer whenNotPaused {
        require(eventInfo[eventId].organizer == address(0), "Event already exists");

        uint256 actualMaxTickets = (maxTickets == 0) ? type(uint256).max : maxTickets;

        eventInfo[eventId] = EventInfo({
            organizer:     msg.sender,
            maxTickets:    actualMaxTickets,
            ticketsMinted: 0,
            endTime:       endTime,
            active:        true
        });

        maxResaleCountPerEvent[eventId] = maxResales;

        emit EventCreated(eventId, msg.sender, actualMaxTickets, maxResales, endTime, block.timestamp);
    }

    /**
     * @notice Cancel an event. Stops new minting for this event.
     * @param eventId The event to cancel.
     *
     * NEW: This was completely missing. Without it, tickets stay buyable forever
     * even after an event is cancelled or has passed.
     */
    function cancelEvent(uint256 eventId) external whenNotPaused {
        EventInfo storage evt = eventInfo[eventId];
        require(evt.organizer != address(0), "Event does not exist");
        require(evt.active, "Event already cancelled");
        require(
            evt.organizer == msg.sender || hasRole(DEFAULT_ADMIN_ROLE, msg.sender),
            "Not event organizer or admin"
        );

        evt.active = false;
        emit EventCancelled(eventId, msg.sender);
    }

    /*//////////////////////////////////////////////////////////////
                        MINTING
    //////////////////////////////////////////////////////////////*/
    /**
     * @notice Mint tickets for a pre-created event.
     * @param eventId       Must already exist via createEvent()
     * @param to            Recipient address
     * @param count         Number of tickets to mint
     * @param maxResales    Per-token resale limit (overrides event default if > 0)
     * @param maxResalePrice Organizer price cap in wei (0 = no cap)
     *
     * CHANGE: Event must be pre-created — implicit event creation is removed.
     * WHY: Implicit creation allowed any address to become an organizer by
     * just calling mintTickets() first. Now you must have ORGANIZER_ROLE.
     *
     * CHANGE: Only the event's own organizer can mint for that event.
     * WHY: Prevents one organizer from minting tickets for another's event.
     */
    function mintTickets(
        uint256 eventId,
        address to,
        uint256 count,
        uint256 maxResales,
        uint256 maxResalePrice
    ) external onlyOrganizer nonReentrant whenNotPaused {
        require(count > 0, "Count must be positive");
        require(to != address(0), "Cannot mint to zero address");

        EventInfo storage eventData = eventInfo[eventId];

        // Event must be pre-created
        require(eventData.organizer != address(0), "Event does not exist - call createEvent() first");
        
        // Only the event's organizer (or admin) can mint for this event
        require(
            eventData.organizer == msg.sender || hasRole(DEFAULT_ADMIN_ROLE, msg.sender),
            "Not this event's organizer"
        );

        require(eventData.active, "Event is not active");

        // Check event has not ended (if endTime is set)
        if (eventData.endTime > 0) {
            require(block.timestamp < eventData.endTime, "Event has ended");
        }

        // Check ticket supply cap
        if (eventData.maxTickets != type(uint256).max) {
            require(
                eventData.ticketsMinted + count <= eventData.maxTickets,
                "Exceeds max tickets for event"
            );
        }

        // Determine per-token resale limit
        // If caller passes 0, fall back to event-level default
        uint256 tokenMaxResales = (maxResales > 0) ? maxResales : maxResaleCountPerEvent[eventId];

        for (uint256 i = 0; i < count; i++) {
            uint256 tokenId = _nextTokenId++;
            _safeMint(to, tokenId);

            eventIdForToken[tokenId]      = eventId;
            maxResaleCountPerToken[tokenId] = tokenMaxResales;

            if (maxResalePrice > 0) {
                organizerMaxResalePrice[tokenId] = maxResalePrice;
            }

            eventData.ticketsMinted++;

            // Set per-token royalty pointing to event organizer as receiver
            _setTokenRoyalty(tokenId, eventData.organizer, defaultRoyaltyBps);

            emit TicketMinted(tokenId, eventId, to, tokenMaxResales, maxResalePrice);
        }
    }

    /*//////////////////////////////////////////////////////////////
                        MARKETPLACE & TRANSFERS
    //////////////////////////////////////////////////////////////*/
    /**
     * @notice Set the marketplace contract address. Only admin.
     */
    function setMarketplaceAddress(address _marketplace) external onlyAdmin {
        require(_marketplace != address(0), "Invalid address");
        address old = marketplaceAddress;
        marketplaceAddress = _marketplace;
        emit MarketplaceAddressUpdated(old, _marketplace);
    }

    /**
     * @notice Called exclusively by the Marketplace contract to transfer a ticket
     *         during a purchase. Enforces resale rules here — NOT in _update().
     *
     * CHANGE: resaleCount is incremented ONLY here for marketplace transfers.
     * _update() skips the increment when msg.sender == marketplaceAddress.
     * This prevents the double-increment race condition.
     */
    function marketplaceTransfer(
        address from,
        address to,
        uint256 tokenId
    ) external nonReentrant whenNotPaused {
        require(msg.sender == marketplaceAddress, "Only marketplace");
        require(_ownerOf(tokenId) == from, "Not token owner");
        require(to != address(0), "Cannot transfer to zero address");
        require(!ticketUsed[tokenId], "Ticket already used");

        uint256 eventId    = eventIdForToken[tokenId];
        uint256 maxAllowed = maxResaleCountPerToken[tokenId];
        if (maxAllowed == 0) {
            maxAllowed = maxResaleCountPerEvent[eventId];
        }

        require(resaleCount[tokenId] < maxAllowed, "Max resales reached");
        resaleCount[tokenId]++;

        _transfer(from, to, tokenId);

        emit MarketplaceTransfer(tokenId, from, to, resaleCount[tokenId]);
    }

    /**
     * @notice Admin transfer — moves a ticket without consuming a resale slot.
     *         Used for: customer support, event organisers reassigning tickets.
     *
     * CHANGE: Sets _isEscrowReturn = true before calling _transfer().
     * This tells _update() to skip the resale count check entirely.
     * WHY: Without this flag, every admin move burns a resale slot.
     */
    function adminTransfer(
        uint256 tokenId,
        address to
    ) external onlyAdmin nonReentrant whenNotPaused {
        address from = _ownerOf(tokenId);
        require(from != address(0), "Token does not exist");
        require(to != address(0), "Cannot transfer to zero address");
        require(!ticketUsed[tokenId], "Ticket already used");

        _isEscrowReturn = true;          // ← tell _update() to skip rules
        _transfer(from, to, tokenId);
        _isEscrowReturn = false;         // ← always reset, even if transfer reverts? 
                                         //   _transfer reverts internally so this line
                                         //   is only reached on success — safe.

        emit TicketTransferred(tokenId, from, to, resaleCount[tokenId]);
    }

    /**
     * @notice Returns an NFT from escrow without consuming a resale slot.
     *         Called by Marketplace.cancelListing() and Marketplace.rescueNFT().
     *
     * NEW FUNCTION: This replaces the raw transferFrom() that Marketplace was
     * calling for cancellations. Raw transferFrom() hit _update() and consumed
     * a resale slot every time a listing was cancelled. That was bug SEC-04.
     *
     * Only the marketplace can call this.
     */
    function returnFromEscrow(
        uint256 tokenId,
        address to
    ) external nonReentrant whenNotPaused {
        require(msg.sender == marketplaceAddress, "Only marketplace");
        require(to != address(0), "Cannot return to zero address");

        address from = _ownerOf(tokenId);
        require(from == marketplaceAddress, "Token not in escrow");

        _isEscrowReturn = true;
        _transfer(from, to, tokenId);
        _isEscrowReturn = false;

        // No resaleCount change — this is a return, not a sale
        emit TicketTransferred(tokenId, from, to, resaleCount[tokenId]);
    }

    /*//////////////////////////////////////////////////////////////
                            _update() HOOK
    //////////////////////////////////////////////////////////////*/
    /**
     * @dev Internal hook called on every transfer (mint, transfer, burn).
     *
     * RULES ENFORCED HERE:
     * - Used tickets cannot be transferred (all paths)
     * - Wallet-to-wallet transfers consume a resale slot
     *
     * PATHS THAT SKIP RESALE INCREMENT (via _isEscrowReturn flag or msg.sender check):
     * - Marketplace purchases  → handled in marketplaceTransfer() instead
     * - adminTransfer()        → uses _isEscrowReturn flag
     * - returnFromEscrow()     → uses _isEscrowReturn flag
     * - Minting (from == 0)    → skipped by the from != address(0) check
     */
    function _update(
        address to,
        uint256 tokenId,
        address auth
    ) internal override(ERC721) returns (address) {
        address from = _ownerOf(tokenId);

        // Only enforce rules on real transfers (not mints or burns)
        if (from != address(0) && to != address(0)) {

            // Rule 1: used tickets can never move — no exceptions
            require(!ticketUsed[tokenId], "Ticket already used");

            // Skip resale rule enforcement for:
            // (a) marketplace purchases — they already ran checks in marketplaceTransfer()
            // (b) admin moves and escrow returns — they set _isEscrowReturn = true
            bool skip = (msg.sender == marketplaceAddress) || _isEscrowReturn;

            if (!skip) {
                // This is a wallet-to-wallet transfer — enforce resale limits
                uint256 eventId    = eventIdForToken[tokenId];
                uint256 maxAllowed = maxResaleCountPerToken[tokenId];
                if (maxAllowed == 0) {
                    maxAllowed = maxResaleCountPerEvent[eventId];
                }

                require(resaleCount[tokenId] < maxAllowed, "Max resales reached");
                resaleCount[tokenId]++;

                emit TicketTransferred(tokenId, from, to, resaleCount[tokenId]);
            }
        }

        return super._update(to, tokenId, auth);
    }

    /*//////////////////////////////////////////////////////////////
                        TICKET USAGE
    //////////////////////////////////////////////////////////////*/
    /**
     * @notice Mark a ticket as used at the venue. Irreversible.
     * @param tokenId The ticket to mark as used.
     *
     * CHANGE: Was callable by ticket owner OR contract owner.
     * Now only VALIDATOR_ROLE (or admin) can call this.
     *
     * WHY: Ticket holders were able to self-invalidate their tickets,
     * which could be used as a griefing or fraud vector. The venue
     * scanner (validator) is the only legitimate caller.
     *
     * HOW TO USE: Organizer calls grantValidatorRole(scannerAddress)
     * before the event. The scanner app calls markTicketUsed() after
     * the QR code is verified by the backend.
     */
    function markTicketUsed(uint256 tokenId) external onlyValidator whenNotPaused {
        require(_ownerOf(tokenId) != address(0), "Token does not exist");
        require(!ticketUsed[tokenId], "Ticket already used");

        ticketUsed[tokenId]    = true;
        ticketValidator[tokenId] = msg.sender;

        emit TicketUsed(tokenId, msg.sender, block.timestamp);
    }

    function isTicketUsable(uint256 tokenId) external view returns (bool) {
        return !ticketUsed[tokenId];
    }

    /*//////////////////////////////////////////////////////////////
                        RESALE & PRICE
    //////////////////////////////////////////////////////////////*/
    function setMaxResalePrice(uint256 tokenId, uint256 maxPrice) external whenNotPaused {
        require(_ownerOf(tokenId) == msg.sender, "Not ticket owner");

        uint256 organizerMax = organizerMaxResalePrice[tokenId];
        if (organizerMax > 0) {
            require(maxPrice <= organizerMax, "Price exceeds organizer limit");
        }

        userSetMaxResalePrice[tokenId] = maxPrice;
        emit MaxResalePriceSet(tokenId, maxPrice, msg.sender);
    }

    function getEffectiveMaxResalePrice(uint256 tokenId) external view returns (uint256) {
        uint256 organizerMax = organizerMaxResalePrice[tokenId];
        uint256 userMax      = userSetMaxResalePrice[tokenId];

        if (organizerMax == 0) return userMax;
        if (userMax      == 0) return organizerMax;
        return userMax < organizerMax ? userMax : organizerMax;
    }

    function getResaleCount(uint256 tokenId) external view returns (uint256) {
        return resaleCount[tokenId];
    }

    function getMaxResales(uint256 tokenId) external view returns (uint256) {
        uint256 maxAllowed = maxResaleCountPerToken[tokenId];
        if (maxAllowed == 0) {
            maxAllowed = maxResaleCountPerEvent[eventIdForToken[tokenId]];
        }
        return maxAllowed;
    }

    function getEventId(uint256 tokenId) external view returns (uint256) {
        return eventIdForToken[tokenId];
    }

    function getLatestTokenId() external view returns (uint256) {
        return _nextTokenId > 0 ? _nextTokenId - 1 : 0;
    }

    /// @notice Check if an event exists and is active
    function isEventActive(uint256 eventId) external view returns (bool) {
        EventInfo storage evt = eventInfo[eventId];
        if (!evt.active) return false;
        if (evt.endTime > 0 && block.timestamp >= evt.endTime) return false;
        return true;
    }

    /*//////////////////////////////////////////////////////////////
                            ROYALTIES
    //////////////////////////////////////////////////////////////*/
    function setTokenRoyalty(
        uint256 tokenId,
        address receiver,
        uint96 feeNumerator
    ) external onlyAdmin {
        _setTokenRoyalty(tokenId, receiver, feeNumerator);
    }

    function setDefaultRoyalty(address receiver, uint96 feeNumerator) external onlyAdmin {
        defaultRoyaltyBps = feeNumerator;
        _setDefaultRoyalty(receiver, feeNumerator);
    }

    /*//////////////////////////////////////////////////////////////
                        REQUIRED OVERRIDES
    //////////////////////////////////////////////////////////////*/
    function tokenURI(uint256 tokenId)
        public view
        override(ERC721, ERC721URIStorage)
        returns (string memory)
    {
        return super.tokenURI(tokenId);
    }

    /**
     * @dev AccessControl replaces Ownable, so supportsInterface must include it.
     * We remove Ownable from the override list and add AccessControl instead.
     */
    function supportsInterface(bytes4 interfaceId)
        public view
        override(ERC721, ERC721URIStorage, AccessControl, ERC2981)
        returns (bool)
    {
        return super.supportsInterface(interfaceId);
    }
}
