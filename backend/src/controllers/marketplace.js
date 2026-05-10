import Listing from '../models/Listing.js';
import Ticket from '../models/Ticket.js';
import blockchainService from '../services/blockchainService.js';
import { MARKETPLACE_BLOCKED_REFUND_STATES } from '../services/refundService.js';

// =========================
// Marketplace Controller (READ-ONLY)
// =========================

/**
 * DB snapshot of marketplace listings only.
 *
 * IMPORTANT: Do not RPC-read the chain once per listing here — with many rows the route
 * runs past client timeouts (axios 10s). Callers such as BrowseListings already refresh
 * each token on-chain when rendering; GET /listing/:tokenId stays available for detail.
 *
 * Opt-in enrichment: GET /marketplace/listings?enrich=true (parallel, capped) for dashboards.
 */
const ENRICH_CONCURRENCY = 15;

async function mapWithConcurrency(items, concurrency, mapper) {
  const out = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await mapper(items[idx], idx);
    }
  });
  await Promise.all(workers);
  return out;
}

export const getListings = async (req, res) => {
  try {
    const { active, enrich } = req.query;
    const filter = active !== undefined ? { active: active === 'true' } : {};

    const listings = await Listing.find(filter).sort({ createdAt: -1 });
    let response;

    const tokenIds = [...new Set(listings.map((l) => l.tokenId))];
    const blockedRefund = tokenIds.length
      ? await Ticket.find({
          tokenId: { $in: tokenIds },
          refundState: { $in: MARKETPLACE_BLOCKED_REFUND_STATES },
        })
          .select('tokenId refundState')
          .lean()
      : [];
    const blockedSet = new Set(blockedRefund.map((t) => t.tokenId));

    const ticketMetaRows = tokenIds.length
      ? await Ticket.find({ tokenId: { $in: tokenIds } })
          .select('tokenId eventId resaleCount')
          .lean()
      : [];
    const ticketByToken = new Map(ticketMetaRows.map((t) => [t.tokenId, t]));

    const toRow = (listing, blockchainVerified = null) => ({
      tokenId: listing.tokenId,
      seller: listing.seller,
      price: listing.price,
      maxPrice: listing.maxPrice,
      active: listing.active,
      listedAt: listing.listedAt,
      soldAt: listing.soldAt,
      cancelledAt: listing.cancelledAt,
      listingState: listing.listingState || 'buyable',
      createdAt: listing.createdAt,
      updatedAt: listing.updatedAt,
      source: 'cache',
      blockchainVerified,
      refundBlocked: blockedSet.has(listing.tokenId),
    });

    const wantEnrich = enrich === 'true' || enrich === '1';
    const capEnrich = 200;

    const filterRefundBlocked = (rows) =>
      rows.filter((row) => !row.refundBlocked && row.listingState !== 'refunded' && row.listingState !== 'permanently_unavailable');

    if (wantEnrich && listings.length > 0) {
      const slice = listings.slice(0, capEnrich);
      response = await mapWithConcurrency(slice, ENRICH_CONCURRENCY, async (listing) => {
        let blockchainVerified = null;
        try {
          blockchainVerified = await blockchainService.getListing(listing.tokenId);
        } catch (error) {
          console.error(`Blockchain read error for listing ${listing.tokenId}:`, error.message);
        }
        return toRow(listing, blockchainVerified);
      });
      if (listings.length > capEnrich) {
        response.push(
          ...listings.slice(capEnrich).map((l) => toRow(l, null))
        );
      }
    } else {
      response = listings.map((listing) => toRow(listing, null));
    }

    const activeFilter = active !== undefined && active === 'true';
    if (activeFilter) {
      response = filterRefundBlocked(response);
    }

    response = response.map((row) => {
      const t = ticketByToken.get(row.tokenId);
      return {
        ...row,
        eventId: t?.eventId ?? null,
        resaleCount: Number(t?.resaleCount ?? 0),
      };
    });

    res.json({ success: true, listings: response });

  } catch (error) {
    console.error('Get listings error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Get single listing details (read-only)
export const getListingDetails = async (req, res) => {
  try {
    const { tokenId } = req.params;

    // Get listing details from blockchain
    const listing = await blockchainService.getListing(tokenId);

    if (!listing) {
      return res.status(404).json({ error: 'Listing not found' });
    }

    // Send the response with listing details
    return res.json({
      success: true,
      listing: {
        tokenId,
        seller: listing.seller,
        price: listing.price,
        maxPrice: listing.maxPrice,
        active: listing.active,
        source: 'blockchain' // indicate that data came from blockchain
      }
    });

  } catch (error) {
    console.error('Get listing details error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};
