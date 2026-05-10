import { CONFIG } from '../config.js';

/**
 * Canonical marketplace listing states for UI (no contract changes).
 * Combines chain listing active, escrow owner, event lifecycle, schedule, usability, redemption.
 */
export const LISTING_MARKET_CODES = {
  BUYABLE: 'buyable',
  LISTING_INACTIVE: 'listing_inactive',
  EVENT_CANCELLED: 'event_cancelled',
  EVENT_ENDED: 'event_ended',
  TICKET_REDEEMED: 'ticket_redeemed',
  MAX_RESALES: 'max_resales',
  TICKET_UNUSABLE: 'ticket_unusable',
  UNKNOWN: 'unknown',
};

const MP_ADDR = (CONFIG.contracts?.marketplace || '').toLowerCase();

function isEscrowOwner(owner) {
  if (!owner || !MP_ADDR) return false;
  return String(owner).toLowerCase() === MP_ADDR;
}

/**
 * @param {object} params
 * @param {number|string} params.tokenId
 * @param {object|null} params.chainListing - getListing result { active, seller, price }
 * @param {string|null} params.owner - ownerOf
 * @param {boolean} params.ticketUsed
 * @param {boolean} params.usable - isTicketUsable
 * @param {number} params.eventId
 * @param {{ exists: boolean, active: boolean }|null} params.eventControl - getEventOnChainControl
 * @param {boolean} params.eventScheduleActive - isEventActive(eventId)
 * @param {number} params.resaleCount
 * @param {number} params.maxResales
 */
export function resolveListingMarketStatus({
  tokenId,
  chainListing,
  owner,
  ticketUsed: used,
  usable,
  eventId,
  eventControl,
  eventScheduleActive,
  resaleCount,
  maxResales,
}) {
  const listingActive = Boolean(chainListing?.active);
  const inEscrow = isEscrowOwner(owner);
  const eventExists = Boolean(eventControl?.exists);
  const eventChainActive = eventExists ? Boolean(eventControl?.active) : true;

  let code = LISTING_MARKET_CODES.UNKNOWN;
  let label = 'Unavailable';
  let labelShort = 'Unavailable';
  let variant = 'neutral';
  let buyerHint = 'This listing cannot be purchased.';
  let sellerHint = '';

  if (!listingActive) {
    code = LISTING_MARKET_CODES.LISTING_INACTIVE;
    label = 'Listing inactive';
    labelShort = 'Inactive';
    variant = 'muted';
    buyerHint = 'This listing is no longer active on-chain.';
    sellerHint = '';
  } else if (used) {
    code = LISTING_MARKET_CODES.TICKET_REDEEMED;
    label = 'Ticket redeemed';
    labelShort = 'Redeemed';
    variant = 'info';
    buyerHint = 'This ticket was already used or marked redeemed.';
    sellerHint =
      'Your NFT may still be in marketplace escrow. Cancel the listing from My Listings to return it to your wallet.';
  } else if (eventExists && !eventChainActive) {
    code = LISTING_MARKET_CODES.EVENT_CANCELLED;
    label = 'Event cancelled';
    labelShort = 'Event cancelled';
    variant = 'danger';
    buyerHint = 'The organizer cancelled this event. Purchases are blocked.';
    sellerHint =
      'The event was cancelled on-chain. Cancel this listing manually so your ticket returns from escrow.';
  } else if (eventExists && eventChainActive && !eventScheduleActive) {
    code = LISTING_MARKET_CODES.EVENT_ENDED;
    label = 'Event ended';
    labelShort = 'Event ended';
    variant = 'warning';
    buyerHint = 'The event window has ended. This ticket is not valid for entry.';
    sellerHint =
      'If this listing is still active, cancel it from My Listings to withdraw from escrow.';
  } else if (Number(resaleCount) >= Number(maxResales)) {
    code = LISTING_MARKET_CODES.MAX_RESALES;
    label = 'Resale limit reached';
    labelShort = 'Max resales';
    variant = 'warning';
    buyerHint = 'This ticket reached its maximum resale count.';
    sellerHint = 'Cancel the listing if the NFT is still held in marketplace escrow.';
  } else if (!usable) {
    code = LISTING_MARKET_CODES.TICKET_UNUSABLE;
    label = 'Ticket unusable';
    labelShort = 'Unusable';
    variant = 'warning';
    buyerHint = 'This ticket cannot be used for entry under current on-chain rules.';
    sellerHint =
      'If you still see an active listing, cancel it from My Listings — the NFT may be escrowed while unusable.';
  } else {
    code = LISTING_MARKET_CODES.BUYABLE;
    label = 'Available';
    labelShort = 'Active';
    variant = 'success';
    buyerHint = '';
    sellerHint = '';
  }

  const canBuy = listingActive && code === LISTING_MARKET_CODES.BUYABLE;
  const staleEscrow =
    listingActive && inEscrow && code !== LISTING_MARKET_CODES.BUYABLE;

  if (staleEscrow && !sellerHint) {
    sellerHint =
      'This listing may be stale while the NFT is in marketplace escrow. Cancel the listing manually to retrieve your ticket.';
  }

  let buyerHintOut = buyerHint;
  if (
    staleEscrow &&
    buyerHintOut &&
    !/escrow/i.test(buyerHintOut)
  ) {
    buyerHintOut = `${buyerHintOut} The NFT may remain in marketplace escrow until the seller cancels this listing.`;
  }

  return {
    code,
    label,
    labelShort,
    variant,
    buyerHint: buyerHintOut,
    sellerHint,
    canBuy,
    staleEscrow,
    inEscrow,
    listingActive,
    tokenId: String(tokenId),
  };
}

/**
 * Batch-resolve statuses with bounded concurrency (same pattern as BrowseListings).
 */
export async function enrichListingsWithMarketStatus(rows, blockchainService, { concurrency = 6 } = {}) {
  if (!Array.isArray(rows) || rows.length === 0) return [];

  const queue = [...rows];
  const out = new Array(rows.length);
  let idx = 0;

  async function worker() {
    while (idx < queue.length) {
      const i = idx++;
      const row = queue[i];
      const tokenId = row.tokenId ?? row.token_id;
      try {
        const eventId = await blockchainService.getEventId(tokenId);
        const [
          chainListing,
          owner,
          used,
          usable,
          eventControl,
          eventScheduleActive,
          resaleCount,
          maxResales,
        ] = await Promise.all([
          blockchainService.getListing(tokenId),
          blockchainService.getOwner(tokenId),
          blockchainService.ticketUsed(tokenId),
          blockchainService.isTicketUsable(tokenId),
          blockchainService.getEventOnChainControl(eventId),
          blockchainService.isEventActive(eventId),
          blockchainService.getResaleCount(tokenId),
          blockchainService.getMaxResales(tokenId),
        ]);

        const marketStatus = resolveListingMarketStatus({
          tokenId,
          chainListing,
          owner,
          usable,
          ticketUsed: used,
          eventId,
          eventControl,
          eventScheduleActive,
          resaleCount,
          maxResales,
        });

        out[i] = {
          ...row,
          marketStatus,
          chainListing,
          owner,
          resaleCount,
          maxResales,
        };
      } catch {
        out[i] = {
          ...row,
          marketStatus: resolveListingMarketStatus({
            tokenId,
            chainListing: { active: false },
            owner: null,
            ticketUsed: false,
            usable: false,
            eventId: 0,
            eventControl: null,
            eventScheduleActive: false,
            resaleCount: 0,
            maxResales: 1,
          }),
        };
      }
    }
  }

  const n = Math.min(concurrency, rows.length);
  await Promise.all(Array.from({ length: n }, () => worker()));
  return out;
}
