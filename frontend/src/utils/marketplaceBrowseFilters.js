/**
 * Shared defaults and helpers for marketplace browse (listings) filters.
 */

export function getDefaultBrowseFilters(myListingsOnly, forcedListingType) {
  return {
    priceRange: [0, Number.POSITIVE_INFINITY],
    verifiedOnly: myListingsOnly ? false : true,
    activeOnly: myListingsOnly ? false : true,
    listingType: forcedListingType || 'all',
    maxPremiumPercent: 1000,
  };
}

/** @param {ReturnType<typeof getDefaultBrowseFilters>} filters */
export function countAdvancedFilterDrift(filters, defaults) {
  let n = 0;
  if (filters.verifiedOnly !== defaults.verifiedOnly) n += 1;
  if (filters.activeOnly !== defaults.activeOnly) n += 1;
  if (Number(filters.maxPremiumPercent) !== Number(defaults.maxPremiumPercent)) n += 1;
  const pr = filters.priceRange;
  const dpr = defaults.priceRange;
  if (
    Array.isArray(pr) &&
    Array.isArray(dpr) &&
    (pr[0] !== dpr[0] || pr[1] !== dpr[1])
  ) {
    n += 1;
  }
  return n;
}

export const PREMIUM_CAP_PRESETS = [
  { value: 1000, label: 'Any premium' },
  { value: 30, label: 'Within +30% of face value' },
  { value: 10, label: 'Within +10% of face value' },
  { value: 0, label: 'At or below face value' },
];
