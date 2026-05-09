import mongoose from 'mongoose';

const userNotificationSchema = new mongoose.Schema({
  wallet: { type: String, required: true, lowercase: true, index: true },
  type: {
    type: String,
    required: true,
    index: true,
  },
  title: { type: String, required: true },
  body: { type: String, default: '' },
  read: { type: Boolean, default: false, index: true },
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: true });

userNotificationSchema.index({ wallet: 1, createdAt: -1 });

export default mongoose.model('UserNotification', userNotificationSchema);
