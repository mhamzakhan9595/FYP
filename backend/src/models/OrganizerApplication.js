import mongoose from 'mongoose';

const organizerApplicationSchema = new mongoose.Schema({
  wallet: {
    type: String,
    required: true,
    lowercase: true,
    index: true
  },
  fullName: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100
  },
  organization: {
    type: String,
    required: true,
    trim: true,
    maxlength: 200
  },
  reason: {
    type: String,
    required: true,
    trim: true,
    maxlength: 1000
  },
  experience: {
    type: String,
    trim: true,
    maxlength: 500
  },
  website: {
    type: String,
    trim: true,
    maxlength: 200
  },
  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected'],
    default: 'pending',
    index: true
  },
  reviewedBy: {
    type: String,
    lowercase: true
  },
  reviewedAt: Date,
  reviewNotes: {
    type: String,
    maxlength: 500
  }
}, {
  timestamps: true
});

// One application per wallet (only pending/rejected can re-apply)
organizerApplicationSchema.index({ wallet: 1, status: 1 });

export default mongoose.model('OrganizerApplication', organizerApplicationSchema);