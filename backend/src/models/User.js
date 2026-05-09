// ─────────────────────────────────────────────────────────────────────────────
// User.js — NEW MODEL
// Stores role and block status for every wallet that has authenticated.
// Created automatically on first login in auth.js verifyAuthSignature().
// ─────────────────────────────────────────────────────────────────────────────
import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  wallet: {
    type:     String,
    required: true,
    unique:   true,
    lowercase: true,
    trim:     true,
  },
  role: {
    type:    String,
    enum:    ['user', 'organizer', 'admin'],
    default: 'user',
  },
  isBlocked: {
    type:    Boolean,
    default: false,
  },
  // AFTER isBlocked field, ADD:
  isSuperAdmin: {
    type: Boolean,
    default: false,
  },
  displayName: {
    type:    String,
    default: '',
    trim:    true,
  },
  /** Platform-trusted organizer (admin-set groundwork; not on-chain). */
  organizerVerified: {
    type:    Boolean,
    default: false,
  },
  // Track when role was last changed and by whom (audit trail)
  roleChangedAt: { type: Date },
  roleChangedBy: { type: String, lowercase: true },
}, {
  timestamps: true,
});

userSchema.index({ wallet: 1 });
userSchema.index({ role: 1 });
userSchema.index({ isBlocked: 1 });

export default mongoose.model('User', userSchema);