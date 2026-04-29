import Listing from '../models/Listing.js';
import blockchainService from '../services/blockchainService.js';  // CORRECT

// =========================
// Marketplace Controller (READ-ONLY)
// =========================

// Get all listings (cache only)
export const getListings = async (req, res) => {
  try {
    const { active } = req.query;
    const filter = active !== undefined ? { active: active === 'true' } : {};

    const listings = await Listing.find(filter).sort({ createdAt: -1 });
    const response = [];

    for (const listing of listings) {
      let blockchainVerified = null;
      try {
        blockchainVerified = await blockchainService.getListing(listing.tokenId);
      } catch (error) {
        console.error(`Blockchain read error for listing ${listing.tokenId}:`, error);
      }

      response.push({
        tokenId: listing.tokenId,
        seller: listing.seller,
        price: listing.price,
        maxPrice: listing.maxPrice,
        active: listing.active,
        listedAt: listing.listedAt,
        soldAt: listing.soldAt,
        cancelledAt: listing.cancelledAt,
        source: 'cache',
        blockchainVerified
      });
    }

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
