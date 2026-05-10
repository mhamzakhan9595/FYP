/**
 * Event artwork helpers — shared by marketplace hub, expanding cards, and discovery.
 * Supports optional API fields; deterministic branded fallback when no URL exists.
 */

const URL_FIELDS = ['imageUrl', 'coverImage', 'image', 'posterUrl', 'bannerUrl', 'heroImage', 'photoUrl'];

/** @param {object|null|undefined} event */
export function getEventImageUrlFromPayload(event) {
  if (!event || typeof event !== 'object') return null;
  for (const key of URL_FIELDS) {
    const v = event[key];
    if (typeof v !== 'string') continue;
    const t = v.trim();
    if (!t) continue;
    if (/^https?:\/\//i.test(t)) return t;
  }
  return null;
}

/** Stable hue 0–359 for gradients and accents */
export function getEventCoverHue(eventId) {
  const s = String(eventId ?? '0');
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) % 360;
  return h;
}

/** Second hue for layered placeholders (event name / title entropy) */
export function getSecondaryHueFromString(str) {
  if (!str || typeof str !== 'string') return 200;
  let h = 7;
  for (let i = 0; i < str.length; i += 1) h = (h * 37 + str.charCodeAt(i)) % 360;
  return h;
}

/** Two-letter monogram for placeholder art */
export function getEventMonogram(eventName) {
  if (!eventName || typeof eventName !== 'string') return 'BP';
  const parts = eventName.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase().slice(0, 2) || 'BP';
  }
  const w = parts[0] || eventName.trim();
  return w.slice(0, 2).toUpperCase() || 'BP';
}
