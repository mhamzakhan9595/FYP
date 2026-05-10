/**
 * User-facing copy for banners, toasts, and errors (marketplace / wallet flows).
 */

export function formatTxSnippet(txHash) {
  if (!txHash || typeof txHash !== 'string') return '';
  const h = txHash.startsWith('0x') ? txHash : `0x${txHash}`;
  if (h.length < 18) return h;
  return `${h.slice(0, 10)}…${h.slice(-6)}`;
}

/** Single-line message for page-level success strips */
export function txBannerMessage(title, txHash) {
  const snip = formatTxSnippet(txHash);
  if (!snip) return title;
  const t = (title || '').trim();
  if (!t) return `Reference: ${snip}.`;
  return `${t} Reference: ${snip}.`;
}

/**
 * Normalize API / thrown values to a safe string (never "[object Object]").
 */
export function readableError(err, fallback = 'Something went wrong. Please try again.') {
  if (err == null || err === '') return fallback;
  if (typeof err === 'string') {
    const t = err.trim();
    if (!t) return fallback;
    if (/user rejected|denied transaction|rejected the request/i.test(t)) {
      return 'You cancelled the request in your wallet.';
    }
    return t;
  }
  const m = err.error ?? err.message;
  if (typeof m === 'string' && m.trim()) {
    return readableError(m.trim(), fallback);
  }
  return fallback;
}
