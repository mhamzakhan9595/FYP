/**
 * Event artwork helpers — shared by marketplace hub, expanding cards, and discovery.
 * Supports optional API fields; deterministic branded fallback when no URL exists.
 */

const URL_FIELDS = ['imageUrl', 'coverImage', 'image', 'posterUrl', 'bannerUrl', 'heroImage', 'photoUrl'];

const CATEGORY_KEYWORDS = [
  { id: 'concert', words: ['concert', 'gig', 'live', 'music', 'dj', 'tour', 'band'] },
  { id: 'festival', words: ['festival', 'carnival', 'rave', 'edm'] },
  { id: 'sports', words: ['sport', 'match', 'league', 'cup', 'vs', 'stadium', 'final'] },
  { id: 'conference', words: ['conference', 'summit', 'expo', 'meetup', 'workshop', 'forum'] },
  { id: 'theater', words: ['theatre', 'theater', 'opera', 'ballet', 'stage', 'play', 'drama'] },
];

const CATEGORY_THEME = {
  concert: { h1Shift: 0, h2Shift: 32, vibe: 'Live energy' },
  festival: { h1Shift: 18, h2Shift: 62, vibe: 'Festival vibes' },
  sports: { h1Shift: -22, h2Shift: 14, vibe: 'High intensity' },
  conference: { h1Shift: -40, h2Shift: -8, vibe: 'Professional spotlight' },
  theater: { h1Shift: 42, h2Shift: 70, vibe: 'Cinematic night' },
  general: { h1Shift: 0, h2Shift: 28, vibe: 'Featured event' },
};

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

/** @param {object|null|undefined} event */
export function inferEventCategory(event) {
  if (!event || typeof event !== 'object') return 'general';
  const raw = [event.category, event.type, event.name, event.description, event.venue]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  for (const c of CATEGORY_KEYWORDS) {
    if (c.words.some((w) => raw.includes(w))) return c.id;
  }
  return 'general';
}

/** Stable themed fallback config per event/category */
export function getEventVisualTheme(event) {
  const eventId = event?.eventId ?? event?.id ?? '0';
  const baseH = getEventCoverHue(eventId);
  const secSeed = getSecondaryHueFromString(String(event?.name || eventId));
  const category = inferEventCategory(event);
  const cfg = CATEGORY_THEME[category] || CATEGORY_THEME.general;
  const hue = (baseH + cfg.h1Shift + 360) % 360;
  const hue2 = (secSeed + cfg.h2Shift + 360) % 360;
  return {
    category,
    vibeLabel: cfg.vibe,
    hue,
    hue2,
  };
}
