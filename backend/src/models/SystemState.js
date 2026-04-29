import mongoose from 'mongoose';

// ─────────────────────────────────────────────────────────────────────────────
// NEW MODEL
//
// SystemState stores persistent operational state for the backend indexer.
// Currently used for one thing: tracking the last blockchain block that was
// successfully processed by blockchainListener.js.
//
// WHY THIS EXISTS:
// Without this, every time the backend restarts it has no idea where it left
// off. It falls back to scanning the last 5000 blocks, which means:
//   - If the backend was down for > 5000 blocks: events are MISSED permanently
//   - Every restart re-processes the same old blocks: wasteful and noisy
//
// With this model, the listener saves its progress after every block batch.
// On restart, it reads lastProcessedBlock and resumes from block+1.
// No events are missed, no duplicates processed.
//
// USAGE:
//   await SystemState.setValue('lastProcessedBlock', 12345);
//   const block = await SystemState.getValue('lastProcessedBlock');
// ─────────────────────────────────────────────────────────────────────────────

const systemStateSchema = new mongoose.Schema({
  key: {
    type:     String,
    required: true,
    unique:   true,
    index:    true,
  },
  value: {
    type: mongoose.Schema.Types.Mixed, // can store numbers, strings, objects
    required: true,
  },
  updatedAt: {
    type:    Date,
    default: Date.now,
  }
});

// ── Static helper methods ─────────────────────────────────────────────────────

// Get a value by key. Returns null if not found.
systemStateSchema.statics.getValue = async function(key) {
  const doc = await this.findOne({ key });
  return doc ? doc.value : null;
};

// Set a value by key. Creates or updates atomically.
systemStateSchema.statics.setValue = async function(key, value) {
  await this.findOneAndUpdate(
    { key },
    { key, value, updatedAt: new Date() },
    { upsert: true, new: true }
  );
};

export default mongoose.model('SystemState', systemStateSchema);