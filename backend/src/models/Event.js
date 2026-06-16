// ─────────────────────────────────────────────────────────────────────────────
// Event.js — UPDATED
// Added: status (pending/approved/rejected), rejectedReason, approvedAt,
//        approvedBy — for the admin approval workflow.
// ─────────────────────────────────────────────────────────────────────────────
import mongoose from 'mongoose';

const eventSchema = new mongoose.Schema({
  eventId: {
    type:     Number,
    required: true,
    unique:   true,
  },
  name: {
    type:     String,
    required: true,
    trim:     true,
  },
  description: {
    type:     String,
    required: true,
  },
  organizer: {
    type:      String,
    required:  true,
    lowercase: true,
  },
  date: {
    type:     Date,
    required: true,
  },
  venue: {
    type:     String,
    required: true,
  },
  /** Marketplace + poster DNA (organizer-selected). */
  category: {
    type: String,
    enum: [
      'concert',
      'festival',
      'sports',
      'theater',
      'conference',
      'comedy',
      'gaming',
      'club_night',
      'expo',
      'university',
      'crypto_web3',
      'community',
      'workshop',
      'mixed_experience',
    ],
    default: 'mixed_experience',
  },
  /** Optional mood hint for gradients / motion tone (frontend-only tuning). */
  visualMood: {
    type:    String,
    default: '',
    maxlength: 32,
  },
  /** HTTPS cover / poster URL when organizer hosts artwork elsewhere. */
  coverImageUrl: {
    type:    String,
    default: '',
    maxlength: 2000,
  },
  maxTickets: {
    type:     Number,
    required: true,
  },
  ticketPrice: {
    type:     String,
    required: true,
  },
  maxResalePrice: {
    type:    String,
    default: '0',
  },
  royaltyBps: {
    type:    Number,
    default: 500,
  },
  maxResales: {
    type:    Number,
    default: 3,
  },
  isActive: {
    type:    Boolean,
    default: true,
  },

  // ── NEW: Approval workflow ────────────────────────────────────────────────
  // pending  → event submitted by organizer, waiting admin review
  // approved → admin approved, visible to all users, can be minted on-chain
  // rejected → admin rejected, not visible, organizer sees reason
  status: {
    type:    String,
    enum:    ['pending', 'approved', 'rejected'],
    default: 'pending',
  },
  rejectedReason: {
    type:    String,
    default: '',
  },
  approvedAt: {
    type: Date,
  },
  approvedBy: {
    type:      String,
    lowercase: true,
  },
   onChainTxHash: {
    type: String,
    default: '',
  },
  createdBlockNumber: {
    type:    Number,
     required: false,
    default: 0,
  },

  /** Last known on-chain event.active + indexer sync (EventCancelled listener). */
  chainActive: {
    type:    Boolean,
    default: true,
  },
  /** cancelled | ended | active | unknown — ended/timeouts resolved in API via live chain read. */
  chainLifecycle: {
    type:    String,
    enum:    ['unknown', 'active', 'cancelled', 'ended'],
    default: 'unknown',
  },
  chainCancelledBy: {
    type:      String,
    lowercase: true,
    default:   '',
  },
  chainLastSyncedAt: {
    type: Date,
  },

  /** Organizer-configurable refund rules (operational; no auto on-chain payout). */
  refundPolicy: {
    refundsOpen: { type: Boolean, default: true },
    includeUsedTickets: { type: Boolean, default: false },
    /** 10000 = 100% refund guidance for ops */
    defaultPartialRefundBps: { type: Number, default: 10000, min: 0, max: 10000 },
    creditsNote: { type: String, default: '', maxlength: 2000 },
    replacementEventId: { type: Number, default: null },
    /** Shown on event page / refund exports */
    compensationMessage: { type: String, default: '', maxlength: 2000 },
 }, validators: {
    type:      [String],
    default:   [],
  },
}, {
  timestamps: true,
});

eventSchema.index({ organizer: 1, isActive: 1 });
eventSchema.index({ date: 1 });
eventSchema.index({ status: 1 });

export default mongoose.model('Event', eventSchema);









// import mongoose from 'mongoose';

// const eventSchema = new mongoose.Schema({
//   eventId: {
//     type: Number,
//     required: true,
//     unique: true
//   },
//   name: {
//     type: String,
//     required: true,
//     trim: true
//   },
//   description: {
//     type: String,
//     required: true
//   },
//   organizer: {
//     type: String,
//     required: true,
//     lowercase: true
//   },
//   date: {
//     type: Date,
//     required: true
//   },
//   venue: {
//     type: String,
//     required: true
//   },
//   maxTickets: {
//     type: Number,
//     required: true
//   },
//   ticketPrice: {
//     type: String, // Store as string to handle large numbers
//     required: true
//   },
//   maxResalePrice: { // ✅ NEW: Maximum allowed resale price
//     type: String,
//     default: '0' // 0 means no limit
//   },
//   royaltyBps: {
//     type: Number,
//     default: 500 // 5%
//   },
//   maxResales: {
//     type: Number,
//     default: 3
//   },
//   isActive: {
//     type: Boolean,
//     default: true
//   },
//   createdBlockNumber: {
//     type: Number,
//     default: 0
//   }
// }, {
//   timestamps: true
// });

// // Index for efficient queries
// eventSchema.index({ organizer: 1, isActive: 1 });
// eventSchema.index({ date: 1 });

// export default mongoose.model('Event', eventSchema);