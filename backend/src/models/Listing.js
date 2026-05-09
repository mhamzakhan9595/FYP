import mongoose from 'mongoose';

const listingSchema = new mongoose.Schema({
  tokenId: {
    type: Number,
    required: true,
    index: true
  },
  seller: {
    type: String,
    required: true,
    lowercase: true,
    index: true
  },
  price: {
    type: String,
    required: true
  },
  maxPrice: {
    type: String,
    default: '0'
  },
  active: {
    type: Boolean,
    default: true,
    index: true
  },
  buyer: {
    type: String,
    lowercase: true
  },
  soldAt: {
    type: Date
  },
  cancelledAt: {
    type: Date
  },
  blockchainTxHash: {
    type: String,
    index: true
  },
  /** Operational listing classification (escrow architecture unchanged). */
  listingState: {
    type: String,
    enum: ['buyable', 'auto_delisted', 'stale_escrow', 'refunded', 'permanently_unavailable'],
    default: 'buyable',
    index: true,
  },
}, {
  timestamps: true
});

export default mongoose.model('Listing', listingSchema);