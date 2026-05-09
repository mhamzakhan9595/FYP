import mongoose from 'mongoose';

/**
 * Operational refund workflow (no on-chain payout in MVP).
 * One open workflow per token: pending | approved until paid/rejected/failed.
 */
const refundRecordSchema = new mongoose.Schema(
  {
    tokenId: { type: Number, required: true, index: true },
    eventId: { type: Number, required: true, index: true },
    holderWallet: { type: String, required: true, lowercase: true, index: true },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'paid', 'failed', 'partially_paid'],
      default: 'pending',
      index: true,
    },
    /** Share of original primary price in basis points (10000 = 100%). Set on approve. */
    partialRefundBps: { type: Number, default: 10000, min: 0, max: 10000 },
    /** Expected refund amount in ETH (string); informational for ops. */
    amountEth: { type: String, default: '' },
    /** Holder note at request time */
    requesterNote: { type: String, default: '', maxlength: 2000 },
    /** Organizer-facing message (approval / payout) */
    organizerMessage: { type: String, default: '', maxlength: 2000 },
    rejectionReason: { type: String, default: '', maxlength: 2000 },
    decidedByWallet: { type: String, lowercase: true, default: '' },
    decidedAt: { type: Date },
    payoutTxHash: { type: String, default: '' },
    payoutNotes: { type: String, default: '', maxlength: 2000 },
    payoutRecordedBy: { type: String, lowercase: true, default: '' },
    payoutRecordedAt: { type: Date },
    batchId: { type: String, default: '', index: true },
    failureReason: { type: String, default: '', maxlength: 2000 },
  },
  { timestamps: true }
);

refundRecordSchema.index({ eventId: 1, status: 1 });
refundRecordSchema.index({ tokenId: 1, status: 1 });

export default mongoose.model('RefundRecord', refundRecordSchema);
