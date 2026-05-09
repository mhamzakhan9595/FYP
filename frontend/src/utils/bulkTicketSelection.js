/**
 * Pure helpers for bulk ticket inventory selection (UI only; no chain logic).
 */

/**
 * @param {Array<{ tokenId: number | string }>} listableTickets
 * @returns {number[]}
 */
export function getOrderedListableTokenIds(listableTickets) {
  return [...listableTickets]
    .map((t) => Number(t.tokenId))
    .filter((n) => !Number.isNaN(n))
    .sort((a, b) => a - b);
}

/**
 * First N listable tickets by ascending tokenId.
 * @param {number[]} orderedIds
 * @param {number} n
 * @returns {number[]}
 */
export function selectFirstNTokens(orderedIds, n) {
  const cap = Math.max(0, Math.floor(Math.min(n, orderedIds.length)));
  return orderedIds.slice(0, cap);
}

/**
 * Add up to `delta` more ids from `orderedIds` that are not yet selected (stable order).
 * @param {number[]} orderedIds
 * @param {number[]} currentSelected
 * @param {number} delta
 * @returns {number[]}
 */
export function expandSelectionByCount(orderedIds, currentSelected, delta) {
  const want = Math.max(0, Math.floor(delta));
  if (want === 0) return [...currentSelected];
  const set = new Set(currentSelected);
  const out = [...currentSelected];
  let added = 0;
  for (const id of orderedIds) {
    if (added >= want) break;
    if (!set.has(id)) {
      out.push(id);
      set.add(id);
      added++;
    }
  }
  return out;
}

/**
 * If selection is exactly the first K tokenIds in order, return K; otherwise null (custom mix).
 * @param {number[]} orderedIds
 * @param {number[]} selectedIds
 * @returns {number | null}
 */
export function getPrefixSelectionLength(orderedIds, selectedIds) {
  if (selectedIds.length === 0) return 0;
  const selected = new Set(selectedIds);
  let prefix = 0;
  for (const id of orderedIds) {
    if (!selected.has(id)) break;
    prefix++;
  }
  if (prefix !== selectedIds.length) return null;
  for (let i = prefix; i < orderedIds.length; i++) {
    if (selected.has(orderedIds[i])) return null;
  }
  return prefix;
}

/**
 * Remove one selected id: highest index in ordered list (peel from "end" of inventory order).
 * @param {number[]} orderedIds
 * @param {number[]} selectedIds
 * @returns {number[]}
 */
export function shrinkSelectionOneFromOrderedEnd(orderedIds, selectedIds) {
  const set = new Set(selectedIds);
  for (let i = orderedIds.length - 1; i >= 0; i--) {
    const id = orderedIds[i];
    if (set.has(id)) {
      return selectedIds.filter((x) => x !== id);
    }
  }
  return [...selectedIds];
}

/**
 * @param {string} raw
 * @returns {number | null} non-negative integer or null
 */
export function parseQuantityInput(raw) {
  const n = parseInt(String(raw ?? '').trim(), 10);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

/**
 * @param {number} batchSize
 * @param {number} count
 * @returns {number}
 */
export function previewBatchTxCount(batchSize, count) {
  const b = Math.max(1, Math.floor(batchSize));
  const c = Math.max(0, Math.floor(count));
  if (c === 0) return 0;
  return Math.ceil(c / b);
}
