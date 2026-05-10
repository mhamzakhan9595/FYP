/**
 * UI helpers for ERC-2981 / event resale royalty.
 * Storage and APIs remain in basis points (100 bps = 1%, 10000 = 100%).
 */

const BPS_MAX = 10000;

/**
 * @param {string|number} percentStr user-entered percent (e.g. "5" or "5.25")
 * @returns {number} bps rounded, clamped to [0, 10000], or NaN if invalid
 */
export function percentInputToBps(percentStr) {
  const n = Number(String(percentStr ?? '').trim());
  if (!Number.isFinite(n) || n < 0) return NaN;
  const bps = Math.round(n * 100);
  return Math.min(BPS_MAX, bps);
}

/**
 * @param {number|null|undefined} bps
 * @returns {string} short label e.g. "5%" or "5.25%"
 */
export function formatRoyaltyPercentLabel(bps) {
  if (bps == null || Number.isNaN(Number(bps))) return '—';
  const p = Number(bps) / 100;
  const rounded = Math.round(p * 100) / 100;
  if (Number.isInteger(rounded)) return `${rounded}%`;
  return `${rounded.toFixed(2).replace(/\.?0+$/, '')}%`;
}

/**
 * Default form string for create-event from stored bps (e.g. 500 -> "5").
 * @param {number} bps
 */
export function bpsToDefaultPercentInput(bps) {
  if (bps == null || Number.isNaN(Number(bps))) return '5';
  return String(Number(bps) / 100);
}

/**
 * Organizer-facing line for event cards.
 * @param {number|null|undefined} bps
 */
export function resaleRoyaltySummaryLine(bps) {
  if (bps == null || Number.isNaN(Number(bps))) return null;
  return `Resale royalty ${formatRoyaltyPercentLabel(bps)}`;
}
