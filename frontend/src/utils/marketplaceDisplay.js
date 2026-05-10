/**
 * Shared marketplace / ticket copy helpers (UI only; mirrors listing validation rules).
 */

/** Refund / proof-only states where new listings and listing edits must not be offered. */
export function ticketLifecycleBlocksSecondaryMarketActions(ticket) {
  if (!ticket) return true;
  const rs = ticket.refundState || 'none';
  if (
    ['refund_pending', 'refunded', 'partially_refunded', 'collectible_only'].includes(rs)
  ) {
    return true;
  }
  if (ticket.ticketState === 'cancelled') return true;
  return false;
}

/** Human-readable max secondary transfers allowed for this NFT (from mint / on-chain). */
export function formatMaxResalesAllowed(maxResales) {
  if (maxResales == null || maxResales === '' || Number.isNaN(Number(maxResales))) {
    return '—';
  }
  const n = Number(maxResales);
  return `${n} resale${n === 1 ? '' : 's'} allowed`;
}

/** Effective price ceiling for listings (organizer rule); pass formatted wei→ETH string or '0'. */
export function formatEffectiveListingPriceCap(maxResalePriceEth) {
  if (maxResalePriceEth == null || maxResalePriceEth === '' || maxResalePriceEth === '0') {
    return 'No organizer price ceiling';
  }
  return `≤ ${maxResalePriceEth} ETH per listing`;
}
