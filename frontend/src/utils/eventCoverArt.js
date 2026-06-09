/**
 * Event artwork helpers — shared by marketplace hub, expanding cards, and discovery.
 * Supports optional API fields; deterministic branded fallback when no URL exists.
 * Organizer `category`, `visualMood`, and `coverImageUrl` drive “event DNA” when present.
 */

import { EVENT_CATEGORY_IDS } from '../constants/eventIdentity.js';
import { CONFIG } from '../config.js';

const URL_FIELDS = [
  'coverImageUrl',
  'imageUrl',
  'coverImage',
  'image',
  'posterUrl',
  'bannerUrl',
  'heroImage',
  'photoUrl',
];

const CANONICAL_CATEGORIES = new Set(EVENT_CATEGORY_IDS);

const CATEGORY_KEYWORDS = [
  { id: 'concert', words: ['concert', 'gig', 'live', 'music', 'dj', 'tour', 'band'] },
  { id: 'festival', words: ['festival', 'carnival', 'rave', 'edm'] },
  { id: 'sports', words: ['sport', 'match', 'league', 'cup', 'vs', 'stadium', 'final'] },
  { id: 'conference', words: ['conference', 'summit', 'symposium', 'forum'] },
  { id: 'expo', words: ['expo', 'trade show', 'exhibition', 'vendor hall'] },
  { id: 'workshop', words: ['workshop', 'masterclass', 'training day'] },
  { id: 'theater', words: ['theatre', 'theater', 'opera', 'ballet', 'stage', 'play', 'drama'] },
  { id: 'comedy', words: ['comedy', 'standup', 'stand-up', 'improv'] },
  { id: 'gaming', words: ['gaming', 'esports', 'e-sports', 'tournament', 'lan party'] },
  { id: 'club_night', words: ['club night', 'nightclub', 'afterparty'] },
  { id: 'crypto_web3', words: ['web3', 'crypto', 'nft', 'token', 'dao'] },
  { id: 'university', words: ['university', 'college', 'campus', 'graduation'] },
  { id: 'community', words: ['community', 'block party', 'town hall'] },
];

/** Hue shifts / copy per category — deterministic, distinct silhouettes. */
const CATEGORY_THEME = {
  concert: { h1Shift: 0, h2Shift: 32, vibe: 'Live energy' },
  festival: { h1Shift: 18, h2Shift: 62, vibe: 'Festival field' },
  sports: { h1Shift: -22, h2Shift: 14, vibe: 'Arena intensity' },
  conference: { h1Shift: -40, h2Shift: -8, vibe: 'Editorial stage' },
  theater: { h1Shift: 42, h2Shift: 70, vibe: 'Cinematic night' },
  comedy: { h1Shift: 28, h2Shift: 48, vibe: 'Spotlight & punchline' },
  gaming: { h1Shift: -12, h2Shift: 52, vibe: 'Digital arena' },
  club_night: { h1Shift: 8, h2Shift: 44, vibe: 'After-hours pulse' },
  expo: { h1Shift: -34, h2Shift: 12, vibe: 'Trade floor' },
  university: { h1Shift: -18, h2Shift: 24, vibe: 'Campus energy' },
  crypto_web3: { h1Shift: 52, h2Shift: -18, vibe: 'On-chain culture' },
  community: { h1Shift: 6, h2Shift: 20, vibe: 'Together mode' },
  workshop: { h1Shift: -28, h2Shift: 8, vibe: 'Hands-on session' },
  mixed_experience: { h1Shift: 4, h2Shift: 30, vibe: 'Multi-format' },
  general: { h1Shift: 0, h2Shift: 28, vibe: 'Live experience' },
};

/** Extra hue nudges when organizer picks a mood (subtle, no randomness). */
const MOOD_SHIFTS = {
  neon: { h1: 14, h2: 22 },
  cinematic: { h1: -6, h2: 16 },
  luxury: { h1: -18, h2: -10 },
  underground: { h1: 22, h2: -24 },
  retro: { h1: 26, h2: 8 },
  high_energy: { h1: 10, h2: 34 },
  elegant: { h1: -10, h2: 6 },
  dark: { h1: 4, h2: -18 },
  futuristic: { h1: 18, h2: -12 },
  minimal: { h1: -4, h2: -4 },
  atmospheric: { h1: 2, h2: 26 },
};

/**
 * Normalize stored cover URLs for display.
 * Dev: route backend uploads through the Vite `/api` proxy (same-origin, CSP-safe).
 */
export function resolveCoverImageUrl(url) {
  if (!url || typeof url !== 'string') return null;
  const t = url.trim();
  if (!t) return null;

  if (t.startsWith('/api/uploads/')) {
    if (import.meta.env.DEV) return t;
    const base = CONFIG.backendUrl.replace(/\/api\/?$/, '');
    return `${base}${t}`;
  }

  if (import.meta.env.DEV) {
    try {
      const u = new URL(t);
      if (
        (u.hostname === 'localhost' || u.hostname === '127.0.0.1') &&
        u.pathname.startsWith('/api/uploads/')
      ) {
        return u.pathname;
      }
    } catch {
      /* keep absolute URL */
    }
  }

  return t;
}

/** @param {object|null|undefined} event */
export function getEventImageUrlFromPayload(event) {
  if (!event || typeof event !== 'object') return null;
  for (const key of URL_FIELDS) {
    const v = event[key];
    if (typeof v !== 'string') continue;
    const t = v.trim();
    if (!t) continue;
    if (/^https?:\/\//i.test(t) || t.startsWith('/api/uploads/')) {
      return resolveCoverImageUrl(t);
    }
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

/**
 * Resolve marketplace category: prefer stored organizer category, else keyword inference.
 * @param {object|null|undefined} event
 */
export function inferEventCategory(event) {
  if (!event || typeof event !== 'object') return 'general';
  const stored = event.category;
  if (typeof stored === 'string') {
    const k = stored.trim();
    if (CANONICAL_CATEGORIES.has(k)) return k;
  }
  const raw = [event.type, event.name, event.description, event.venue]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  for (const c of CATEGORY_KEYWORDS) {
    if (c.words.some((w) => raw.includes(w))) return c.id;
  }
  return 'general';
}

/**
 * Stable themed fallback config per event/category + optional mood DNA.
 * @param {object|null|undefined} event
 */
export function getEventVisualTheme(event) {
  const eventId = event?.eventId ?? event?.id ?? '0';
  const baseH = getEventCoverHue(eventId);
  const secSeed = getSecondaryHueFromString(String(event?.name || eventId));
  const category = inferEventCategory(event);
  const cfg = CATEGORY_THEME[category] || CATEGORY_THEME.general;
  const moodRaw = typeof event?.visualMood === 'string' ? event.visualMood.trim() : '';
  const mood = MOOD_SHIFTS[moodRaw] ? moodRaw : null;
  const m = mood ? MOOD_SHIFTS[moodRaw] : { h1: 0, h2: 0 };
  const venueSalt = getSecondaryHueFromString(String(event?.venue || '')) % 18;
  const hue = (baseH + cfg.h1Shift + m.h1 + venueSalt + 360) % 360;
  const hue2 = (secSeed + cfg.h2Shift + m.h2 + 360) % 360;
  return {
    category,
    vibeLabel: cfg.vibe,
    hue,
    hue2,
    mood,
  };
}
