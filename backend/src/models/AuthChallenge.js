import mongoose from 'mongoose';

const authChallengeSchema = new mongoose.Schema({
  wallet: {
    type: String,
    required: true,
    lowercase: true,
    index: true
  },
  challenge: {
    type: String,
    required: true
  },
  expiresAt: {
    type: Date,
    required: true,
    index: { expires: '5m' } // Auto-delete after 5 minutes
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

export default mongoose.model('AuthChallenge', authChallengeSchema);