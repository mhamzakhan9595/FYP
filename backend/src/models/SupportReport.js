import mongoose from 'mongoose';

const supportReportSchema = new mongoose.Schema({
  reporterWallet: { type: String, required: true, lowercase: true, index: true },
  targetType: {
    type: String,
    enum: ['listing', 'event', 'user', 'general'],
    required: true,
  },
  targetId: { type: String, default: '' },
  message: { type: String, required: true, maxlength: 4000 },
  status: {
    type: String,
    enum: ['open', 'reviewed', 'closed'],
    default: 'open',
    index: true,
  },
}, { timestamps: true });

export default mongoose.model('SupportReport', supportReportSchema);
