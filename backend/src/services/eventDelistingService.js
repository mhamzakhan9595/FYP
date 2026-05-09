import { ethers } from 'ethers';
import Ticket from '../models/Ticket.js';
import blockchainService from './blockchainService.js';

/** Keep in sync with Marketplace.MAX_CANCEL_BATCH. */
export const MARKETPLACE_MAX_CANCEL_BATCH = 80;

/**
 * Active on-chain marketplace listings for an event (DB tickets ∩ chain isListed ∩ eventId match).
 */
export async function collectEscrowedListingTokenIdsForEvent(eventId) {
  const eid = Number(eventId);
  const tickets = await Ticket.find({ eventId: eid }).select('tokenId').lean();
  const out = [];
  for (const t of tickets) {
    const tid = Number(t.tokenId);
    if (!Number.isFinite(tid)) continue;
    try {
      const [listed, tidEvent] = await Promise.all([
        blockchainService.mk.isListed(tid),
        blockchainService.getEventId(tid),
      ]);
      if (listed && tidEvent === eid) out.push(tid);
    } catch {
      /* skip */
    }
  }
  return [...new Set(out)].sort((a, b) => a - b);
}

/**
 * Optional automatic cleanup after EventCancelled: relayer wallet must hold NFT DEFAULT_ADMIN_ROLE
 * or be the event organizer (same key as cancelEvent).
 * Uses ADMIN_PRIVATE_KEY or EVENT_DELIST_RELAYER_PRIVATE_KEY.
 */
export async function tryAutoDelistAfterEventCancel(eventId) {
  const pk = process.env.EVENT_DELIST_RELAYER_PRIVATE_KEY || process.env.ADMIN_PRIVATE_KEY;
  if (!pk) {
    return { skipped: true, reason: 'no_relayer_key' };
  }

  const eid = Number(eventId);
  const info = await blockchainService.getEventInfo(eid);
  if (!info || !info.organizer || info.organizer === ethers.ZeroAddress) {
    return { skipped: true, reason: 'no_event_on_chain' };
  }
  if (info.active) {
    return { skipped: true, reason: 'event_still_active_on_chain' };
  }

  const ids = await collectEscrowedListingTokenIdsForEvent(eid);
  if (ids.length === 0) {
    return { skipped: false, success: true, tokenIds: [], batches: 0, message: 'no_active_listings' };
  }

  const txHashes = [];
  for (let i = 0; i < ids.length; i += MARKETPLACE_MAX_CANCEL_BATCH) {
    const slice = ids.slice(i, i + MARKETPLACE_MAX_CANCEL_BATCH);
    const receipt = await blockchainService.relayCancelListingsForCancelledEventBatch(eid, slice);
    txHashes.push(receipt.hash);
  }

  return {
    success: true,
    tokenIds: ids,
    batches: txHashes.length,
    transactionHashes: txHashes,
  };
}
