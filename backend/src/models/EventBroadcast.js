import mongoose from 'mongoose';

const eventBroadcastSchema = new mongoose.Schema({
  eventId: { type: Number, required: true, index: true },
  organizerWallet: { type: String, required: true, lowercase: true },
  body: { type: String, required: true, maxlength: 2000 },
}, { timestamps: true });

eventBroadcastSchema.index({ eventId: 1, createdAt: -1 });

export default mongoose.model('EventBroadcast', eventBroadcastSchema);
