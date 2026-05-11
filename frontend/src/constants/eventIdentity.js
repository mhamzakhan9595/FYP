/**
 * Canonical event identity for creation + marketplace visuals (snake_case IDs).
 */

export const EVENT_CATEGORY_OPTIONS = [
  { id: 'concert', label: 'Concert' },
  { id: 'festival', label: 'Festival' },
  { id: 'sports', label: 'Sports' },
  { id: 'theater', label: 'Theater' },
  { id: 'conference', label: 'Conference' },
  { id: 'comedy', label: 'Comedy' },
  { id: 'gaming', label: 'Gaming' },
  { id: 'club_night', label: 'Club night' },
  { id: 'expo', label: 'Expo' },
  { id: 'university', label: 'University' },
  { id: 'crypto_web3', label: 'Crypto / Web3' },
  { id: 'community', label: 'Community' },
  { id: 'workshop', label: 'Workshop' },
  { id: 'mixed_experience', label: 'Mixed experience' },
];

export const EVENT_CATEGORY_IDS = EVENT_CATEGORY_OPTIONS.map((o) => o.id);

/** Optional visual mood — influences deterministic poster tuning only. */
export const VISUAL_MOOD_OPTIONS = [
  { id: '', label: 'Auto (from category)' },
  { id: 'neon', label: 'Neon' },
  { id: 'cinematic', label: 'Cinematic' },
  { id: 'luxury', label: 'Luxury' },
  { id: 'underground', label: 'Underground' },
  { id: 'retro', label: 'Retro' },
  { id: 'high_energy', label: 'High energy' },
  { id: 'elegant', label: 'Elegant' },
  { id: 'dark', label: 'Dark' },
  { id: 'futuristic', label: 'Futuristic' },
  { id: 'minimal', label: 'Minimal' },
  { id: 'atmospheric', label: 'Atmospheric' },
];

export const VISUAL_MOOD_IDS = VISUAL_MOOD_OPTIONS.map((o) => o.id).filter(Boolean);
