import mongoose from 'mongoose';

const ticketSchema = new mongoose.Schema({
  tokenId: {
    type: Number,
    required: true,
    unique: true,
    index: true
  },
  eventId: {
    type: Number,
    required: true,
    index: true
  },
  owner: {
    type: String,
    required: true,
    lowercase: true,
    index: true
  },
  
  isUsed: {
    type: Boolean,
    default: false
  },
  usedAt: {
    type: Date
  },
  qrSecret: {
    type: String,
    required: true
  },
  resaleCount: {
    type: Number,
    default: 0,
    index: true
  },
  maxResales: {
    type: Number,
    default: 3
  },
  maxResalePrice: {
    type: String,
    default: '0'
  },
  createdBlockNumber: {
    type: Number,
    required: true,
    index: true
  },
  lastUpdated: {
    type: Date,
    default: Date.now,
    index: true
  },
  /** Mirrors product lifecycle for UI (on-chain ownership unchanged). */
  ticketState: {
    type: String,
    enum: ['active', 'used', 'cancelled'],
    default: 'active',
    index: true,
  },
  /**
   * Refund / collectible workflow (backend ops; NFT not burned).
   * collectible_only = proof-only after settlement or ineligible used ticket.
   */
  refundState: {
    type: String,
    enum: [
      'none',
      'refundable',
      'refund_pending',
      'refunded',
      'refund_rejected',
      'partially_refunded',
      'collectible_only',
    ],
    default: 'none',
    index: true,
  },
  refundLastRecordId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'RefundRecord',
    default: null,
  },
}, {
  timestamps: true
});

ticketSchema.pre('save', function(next) {
  // Always allow blockchain-sourced updates
  if (this.isNew) {
    next();
    return;
  }
  
  if (this.$isBlockchainUpdate || this.$isCatchUp || this.$isRefundUpdate) {
    next();
    return;
  }
  
  // Check if modified fields are only block-related
  const allowedFields = [
    'owner', 'resaleCount', 'isUsed', 'usedAt', 'lastUpdated', 'ticketState',
    'refundState', 'refundLastRecordId',
  ];
  const modifiedPaths = this.modifiedPaths();
  const isAllowedUpdate = modifiedPaths.every(path => 
    allowedFields.includes(path) || path.startsWith('$')
  );
  
  if (isAllowedUpdate) {
    console.warn(`⚠️ Ticket ${this.tokenId} update without flag — allowing (fields: ${modifiedPaths.join(', ')})`);
    next();
    return;
  }
  
  const error = new Error(`Ticket updates must come from blockchain listener. Modified: ${modifiedPaths.join(', ')}`);
  next(error);
});
export default mongoose.model('Ticket', ticketSchema);