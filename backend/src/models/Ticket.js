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
  }
}, {
  timestamps: true
});

// // READ-ONLY VALIDATION
// ticketSchema.pre('save', function(next) {
//   // Only allow updates from blockchain listener
//   if (this.isNew) {
//     // New tickets can only come from blockchain events
//     next();
//   } else {
//     // Updates should only come from blockchain listener
//     // In production, add authentication here
//     next();
//   }
// });
ticketSchema.pre('save', function(next) {
  // Allow updates from blockchain listener OR during initialization
  if (this.isNew) {
    next();
  } else {
    // Check if this is a blockchain update or initialization phase
    if (this.$isBlockchainUpdate || this.$isCatchUp) {
      next();
    } else {
      const error = new Error('Ticket updates must come from blockchain listener');
      next(error);
    }
  }
});
export default mongoose.model('Ticket', ticketSchema);