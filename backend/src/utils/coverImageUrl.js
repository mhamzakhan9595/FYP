const LOCAL_UPLOAD_PATH = /^\/api\/uploads\/event-covers\/[a-z0-9-]+\.(jpe?g|png|webp|gif)$/i;

/** Shared cover-image URL rules (backend + mirrored on frontend). */
export function isValidCoverImageUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 2000) return false;
  if (/^https:\/\//i.test(trimmed)) return true;
  // Local uploads served by this API during development
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(trimmed)) return true;
  if (LOCAL_UPLOAD_PATH.test(trimmed)) return true;
  return false;
}

export function coverImageUrlError(url) {
  if (!url) return null;
  if (url.length > 2000) return 'URL is too long (max 2000 characters).';
  if (!isValidCoverImageUrl(url)) {
    return 'Cover image must be an https:// link or a local upload URL (or leave blank).';
  }
  return null;
}
