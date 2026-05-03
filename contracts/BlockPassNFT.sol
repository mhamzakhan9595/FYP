// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/token/common/ERC2981.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/utils/Pausable.sol";

contract BlockPassNFT is ERC721, ERC721URIStorage, AccessControl, ERC2981, ReentrancyGuard, Pausable {

    // ==================== CUSTOM ERRORS (Gas Efficient) ====================
    error NotAdmin();
    error NotOrganizer();
    error NotEventOrganizer();
    error NotEventValidator();
    error EventNotExists();
    error EventInactive();
    error EventEnded();
    error EventAlreadyExists();
    error TicketUsedAlready();
    error MaxResalesReached();
    error InvalidAddress();
    error PriceExceedsCap();
    error RoyaltyTooHigh();
    error OnlyMarketplace();
    error TokenNotInEscrow();
    error SupplyExceeded();

    // ==================== ROLES ====================
    bytes32 public constant ORGANIZER_ROLE = keccak256("ORGANIZER_ROLE");
    bytes32 public constant VALIDATOR_ROLE = keccak256("VALIDATOR_ROLE"); // Legacy, kept for admin

    uint96 public constant MAX_ROYALTY_BPS = 2000; // 20% hard cap

    // ==================== STATE VARIABLES ====================
    uint256 private _nextTokenId;
    string private _baseTokenURI;

    struct EventInfo {
        address organizer;
        uint256 maxTickets;
        uint256 ticketsMinted;
        uint256 endTime;
        bool active;
    }

    mapping(uint256 => uint256) public eventIdForToken;
    mapping(uint256 => EventInfo) public eventInfo;
    mapping(uint256 => uint256) public organizerMaxResalePrice;
    mapping(uint256 => uint256) public userSetMaxResalePrice;
    mapping(uint256 => uint256) public resaleCount;
    mapping(uint256 => uint256) public maxResaleCountPerToken;
    mapping(uint256 => uint256) public maxResaleCountPerEvent;
    mapping(uint256 => bool) public ticketUsed;
    mapping(uint256 => address) public ticketValidator;

    // FIX: CR-8 - Event-scoped validators
    mapping(uint256 => mapping(address => bool)) public eventValidators;

    address public marketplaceAddress;
    bool private _isEscrowReturn;
    uint96 public defaultRoyaltyBps = 500;

    // ==================== EVENTS ====================
    event TicketMinted(uint256 indexed tokenId, uint256 indexed eventId, address indexed to, uint256 maxResales, uint256 maxResalePrice);
    event TicketTransferred(uint256 indexed tokenId, address indexed from, address indexed to, uint256 newResaleCount);
    event MarketplaceTransfer(uint256 indexed tokenId, address indexed from, address indexed to, uint256 newResaleCount);
    event MaxResalePriceSet(uint256 indexed tokenId, uint256 maxPrice, address indexed setBy);
    event EventCreated(uint256 indexed eventId, address indexed organizer, uint256 maxTickets, uint256 maxResales, uint256 endTime, uint256 timestamp);
    event EventCancelled(uint256 indexed eventId, address indexed cancelledBy);
    event TicketUsed(uint256 indexed tokenId, address indexed validator, uint256 timestamp);
    event MarketplaceAddressUpdated(address indexed oldAddress, address indexed newAddress);
    event EventValidatorGranted(uint256 indexed eventId, address indexed validator);
    event EventValidatorRevoked(uint256 indexed eventId, address indexed validator);
    event BaseURIUpdated(string newBaseURI);

    // ==================== CONSTRUCTOR ====================
    constructor(string memory baseURI_) ERC721("BlockPass", "BPASS") {
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _baseTokenURI = baseURI_;
    }

    // ==================== MODIFIERS ====================
    modifier onlyAdmin() {
        if (!hasRole(DEFAULT_ADMIN_ROLE, msg.sender)) revert NotAdmin();
        _;
    }

    modifier onlyOrganizer() {
        if (!hasRole(ORGANIZER_ROLE, msg.sender) && !hasRole(DEFAULT_ADMIN_ROLE, msg.sender)) {
            revert NotOrganizer();
        }
        _;
    }

    // ==================== PAUSE ====================
    function pause() external onlyAdmin { _pause(); }
    function unpause() external onlyAdmin { _unpause(); }

    // ==================== ROLE MANAGEMENT ====================
    function grantOrganizerRole(address account) external onlyAdmin {
        _grantRole(ORGANIZER_ROLE, account);
    }

    function revokeOrganizerRole(address account) external onlyAdmin {
        _revokeRole(ORGANIZER_ROLE, account);
    }

    /// @notice Grant validator scoped to a specific event only (FIX CR-8)
    function grantEventValidator(uint256 eventId, address validator) external {
        EventInfo storage evt = eventInfo[eventId];
        if (evt.organizer == address(0)) revert EventNotExists();
        if (evt.organizer != msg.sender && !hasRole(DEFAULT_ADMIN_ROLE, msg.sender)) {
            revert NotEventOrganizer();
        }
        if (validator == address(0)) revert InvalidAddress();
        eventValidators[eventId][validator] = true;
        emit EventValidatorGranted(eventId, validator);
    }

    function revokeEventValidator(uint256 eventId, address validator) external {
        EventInfo storage evt = eventInfo[eventId];
        if (evt.organizer == address(0)) revert EventNotExists();
        if (evt.organizer != msg.sender && !hasRole(DEFAULT_ADMIN_ROLE, msg.sender)) {
            revert NotEventOrganizer();
        }
        eventValidators[eventId][validator] = false;
        emit EventValidatorRevoked(eventId, validator);
    }

    // ==================== EVENT LIFECYCLE ====================
    function createEvent(uint256 eventId, uint256 maxTickets, uint256 maxResales, uint256 endTime)
        external onlyOrganizer whenNotPaused
    {
        if (eventInfo[eventId].organizer != address(0)) revert EventAlreadyExists();
        uint256 actualMax = (maxTickets == 0) ? type(uint256).max : maxTickets;
        eventInfo[eventId] = EventInfo({
            organizer: msg.sender,
            maxTickets: actualMax,
            ticketsMinted: 0,
            endTime: endTime,
            active: true
        });
        maxResaleCountPerEvent[eventId] = maxResales;
        emit EventCreated(eventId, msg.sender, actualMax, maxResales, endTime, block.timestamp);
    }

    function cancelEvent(uint256 eventId) external {
        EventInfo storage evt = eventInfo[eventId];
        if (evt.organizer == address(0)) revert EventNotExists();
        if (evt.organizer != msg.sender && !hasRole(DEFAULT_ADMIN_ROLE, msg.sender)) {
            revert NotEventOrganizer();
        }
        evt.active = false;
        emit EventCancelled(eventId, msg.sender);
    }

    // ==================== MINTING ====================
    function mintTickets(uint256 eventId, address to, uint256 count, uint256 maxResales, uint256 maxResalePrice)
        external onlyOrganizer nonReentrant whenNotPaused
    {
        if (count == 0) revert("count=0");
        if (to == address(0)) revert InvalidAddress();

        EventInfo storage e = eventInfo[eventId];
        if (e.organizer == address(0)) revert EventNotExists();
        if (e.organizer != msg.sender && !hasRole(DEFAULT_ADMIN_ROLE, msg.sender)) {
            revert NotEventOrganizer();
        }
        if (!e.active) revert EventInactive();
        if (e.endTime > 0 && block.timestamp >= e.endTime) revert EventEnded();
        if (e.maxTickets != type(uint256).max && e.ticketsMinted + count > e.maxTickets) {
            revert SupplyExceeded();
        }

        uint256 perTokenMax = (maxResales > 0) ? maxResales : maxResaleCountPerEvent[eventId];

        for (uint256 i; i < count; i++) {
            uint256 tokenId = _nextTokenId++;
            _safeMint(to, tokenId);
            eventIdForToken[tokenId] = eventId;
            maxResaleCountPerToken[tokenId] = perTokenMax;
            if (maxResalePrice > 0) organizerMaxResalePrice[tokenId] = maxResalePrice;
            e.ticketsMinted++;
            _setTokenRoyalty(tokenId, e.organizer, defaultRoyaltyBps);
            emit TicketMinted(tokenId, eventId, to, perTokenMax, maxResalePrice);
        }
    }

    // ==================== MARKETPLACE HOOKS ====================
    function setMarketplaceAddress(address _m) external onlyAdmin {
        if (_m == address(0)) revert InvalidAddress();
        address old = marketplaceAddress;
        marketplaceAddress = _m;
        emit MarketplaceAddressUpdated(old, _m);
    }

    function marketplaceTransfer(address from, address to, uint256 tokenId)
        external nonReentrant whenNotPaused
    {
        if (msg.sender != marketplaceAddress) revert OnlyMarketplace();
        if (_ownerOf(tokenId) != from) revert("owner!");
        if (to == address(0)) revert InvalidAddress();
        if (ticketUsed[tokenId]) revert TicketUsedAlready();

        // Enforce event lifecycle even on resales
        uint256 eventId = eventIdForToken[tokenId];
        EventInfo storage e = eventInfo[eventId];
        if (!e.active) revert EventInactive();
        if (e.endTime > 0 && block.timestamp >= e.endTime) revert EventEnded();

        uint256 maxAllowed = maxResaleCountPerToken[tokenId];
        if (maxAllowed == 0) maxAllowed = maxResaleCountPerEvent[eventId];
        if (resaleCount[tokenId] >= maxAllowed) revert MaxResalesReached();

        resaleCount[tokenId]++;
        _transfer(from, to, tokenId);
        emit MarketplaceTransfer(tokenId, from, to, resaleCount[tokenId]);
    }

    function adminTransfer(uint256 tokenId, address to) external onlyAdmin nonReentrant whenNotPaused {
        address from = _ownerOf(tokenId);
        if (from == address(0)) revert("no token");
        if (to == address(0)) revert InvalidAddress();
        if (ticketUsed[tokenId]) revert TicketUsedAlready();

        _isEscrowReturn = true;
        _transfer(from, to, tokenId);
        _isEscrowReturn = false;
        emit TicketTransferred(tokenId, from, to, resaleCount[tokenId]);
    }

    function returnFromEscrow(uint256 tokenId, address to) external nonReentrant whenNotPaused {
        if (msg.sender != marketplaceAddress) revert OnlyMarketplace();
        if (to == address(0)) revert InvalidAddress();

        address from = _ownerOf(tokenId);
        if (from != marketplaceAddress) revert TokenNotInEscrow();

        _isEscrowReturn = true;
        _transfer(from, to, tokenId);
        _isEscrowReturn = false;
        emit TicketTransferred(tokenId, from, to, resaleCount[tokenId]);
    }

    // ==================== UPDATE HOOK ====================
    function _update(address to, uint256 tokenId, address auth) internal override returns (address) {
        address from = _ownerOf(tokenId);

        if (from != address(0) && to != address(0)) {
            if (ticketUsed[tokenId]) revert TicketUsedAlready();

            bool skip = (msg.sender == marketplaceAddress) || _isEscrowReturn;

            if (!skip) {
                uint256 eventId = eventIdForToken[tokenId];
                EventInfo storage e = eventInfo[eventId];
                if (!e.active) revert EventInactive();
                if (e.endTime > 0 && block.timestamp >= e.endTime) revert EventEnded();

                uint256 maxAllowed = maxResaleCountPerToken[tokenId];
                if (maxAllowed == 0) maxAllowed = maxResaleCountPerEvent[eventId];
                if (resaleCount[tokenId] >= maxAllowed) revert MaxResalesReached();

                resaleCount[tokenId]++;
                emit TicketTransferred(tokenId, from, to, resaleCount[tokenId]);
            }
        }

        return super._update(to, tokenId, auth);
    }

    // ==================== TICKET USAGE ====================
    function markTicketUsed(uint256 tokenId) external whenNotPaused {
        if (_ownerOf(tokenId) == address(0)) revert("no token");
        if (ticketUsed[tokenId]) revert TicketUsedAlready();

        uint256 eventId = eventIdForToken[tokenId];

        // FIX CR-8: Scoped validator check
        bool isAuthorized = eventValidators[eventId][msg.sender] ||
            hasRole(DEFAULT_ADMIN_ROLE, msg.sender) ||
            eventInfo[eventId].organizer == msg.sender;

        if (!isAuthorized) revert NotEventValidator();

        ticketUsed[tokenId] = true;
        ticketValidator[tokenId] = msg.sender;
        emit TicketUsed(tokenId, msg.sender, block.timestamp);
    }

    function isTicketUsable(uint256 tokenId) external view returns (bool) {
        if (ticketUsed[tokenId]) return false;
        uint256 eventId = eventIdForToken[tokenId];
        EventInfo storage e = eventInfo[eventId];
        if (!e.active) return false;
        if (e.endTime > 0 && block.timestamp >= e.endTime) return false;
        return true;
    }

    // ==================== PRICING & RESALE VIEWS ====================
    function setMaxResalePrice(uint256 tokenId, uint256 maxPrice) external whenNotPaused {
        if (_ownerOf(tokenId) != msg.sender) revert("owner!");
        uint256 om = organizerMaxResalePrice[tokenId];
        if (om > 0 && maxPrice > om) revert PriceExceedsCap();
        userSetMaxResalePrice[tokenId] = maxPrice;
        emit MaxResalePriceSet(tokenId, maxPrice, msg.sender);
    }

    function getEffectiveMaxResalePrice(uint256 tokenId) external view returns (uint256) {
        uint256 o = organizerMaxResalePrice[tokenId];
        uint256 u = userSetMaxResalePrice[tokenId];
        if (o == 0) return u;
        if (u == 0) return o;
        return u < o ? u : o;
    }

    function getResaleCount(uint256 tokenId) external view returns (uint256) { return resaleCount[tokenId]; }
    function getMaxResales(uint256 tokenId) external view returns (uint256) {
        uint256 m = maxResaleCountPerToken[tokenId];
        if (m == 0) m = maxResaleCountPerEvent[eventIdForToken[tokenId]];
        return m;
    }
    function getEventId(uint256 tokenId) external view returns (uint256) { return eventIdForToken[tokenId]; }
    function totalMinted() external view returns (uint256) { return _nextTokenId; }

    function isEventActive(uint256 eventId) external view returns (bool) {
        EventInfo storage e = eventInfo[eventId];
        if (e.organizer == address(0)) return false;
        if (!e.active) return false;
        if (e.endTime > 0 && block.timestamp >= e.endTime) return false;
        return true;
    }

    // ==================== ROYALTIES ====================
    function setTokenRoyalty(uint256 tokenId, address receiver, uint96 feeNumerator) external onlyAdmin {
        if (feeNumerator > MAX_ROYALTY_BPS) revert RoyaltyTooHigh();
        if (receiver == address(0)) revert InvalidAddress();
        _setTokenRoyalty(tokenId, receiver, feeNumerator);
    }

    function setDefaultRoyalty(address receiver, uint96 feeNumerator) external onlyAdmin {
        if (feeNumerator > MAX_ROYALTY_BPS) revert RoyaltyTooHigh();
        if (receiver == address(0)) revert InvalidAddress();
        defaultRoyaltyBps = feeNumerator;
        _setDefaultRoyalty(receiver, feeNumerator);
    }

    // ==================== TOKEN URI ====================
    function setBaseURI(string calldata baseURI_) external onlyAdmin {
        _baseTokenURI = baseURI_;
        emit BaseURIUpdated(baseURI_);
    }

    function _baseURI() internal view override returns (string memory) { return _baseTokenURI; }

    function tokenURI(uint256 tokenId) public view override(ERC721, ERC721URIStorage) returns (string memory) {
        return super.tokenURI(tokenId);
    }

    function supportsInterface(bytes4 id)
        public view override(ERC721, ERC721URIStorage, AccessControl, ERC2981)
        returns (bool)
    {
        return super.supportsInterface(id);
    }
}

