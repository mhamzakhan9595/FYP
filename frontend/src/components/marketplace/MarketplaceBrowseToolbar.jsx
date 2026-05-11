import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { PREMIUM_CAP_PRESETS } from '../../utils/marketplaceBrowseFilters.js';
import './MarketplaceBrowseToolbar.css';

/** Sort orders that are configured from the drawer (not the main toolbar select). */
export function listingSortIsAdvanced(sortBy, discoveryMode) {
  if (sortBy === 'event-soon') return true;
  if (discoveryMode === 'public' && sortBy === 'oldest') return true;
  return false;
}

function sortOptionGroups(discoveryMode) {
  if (discoveryMode === 'public') {
    return {
      primary: [
        { value: 'recommended', label: 'Recommended' },
        { value: 'newest', label: 'Recently listed' },
        { value: 'price-low', label: 'Price · Low to high' },
        { value: 'price-high', label: 'Price · High to low' },
      ],
      advanced: [
        { value: 'oldest', label: 'Oldest listed first' },
        { value: 'event-soon', label: 'Event date · Soonest first' },
      ],
    };
  }
  return {
    primary: [
      { value: 'newest', label: 'Recently listed' },
      { value: 'price-low', label: 'Price · Low to high' },
      { value: 'price-high', label: 'Price · High to low' },
      { value: 'oldest', label: 'Oldest listed first' },
    ],
    advanced: [{ value: 'event-soon', label: 'Event date · Soonest first' }],
  };
}

/**
 * Desktop-first marketplace browse chrome: search, sort, one category control,
 * and progressive disclosure for everything else.
 */
const MarketplaceBrowseToolbar = ({
  search,
  onSearchChange,
  searchPlaceholder = 'Search by event, ticket ref, or seller…',
  sortBy,
  onSortChange,
  discoveryMode = 'public',
  showListingType = true,
  listingType,
  onListingTypeChange,
  listingTypeDisabled = false,
  filters,
  onFiltersChange,
  defaultFilters,
  advancedActiveCount = 0,
  onResetAll,
  onResetAdvanced,
  insightsSlot = null,
  sortResetDefault = 'recommended',
}) => {
  const [open, setOpen] = useState(false);
  const closeBtnRef = useRef(null);
  const openBtnRef = useRef(null);

  const { primary: primarySortOptions, advanced: advancedSortOptions } = useMemo(
    () => sortOptionGroups(discoveryMode),
    [discoveryMode]
  );

  const allSortOptions = useMemo(() => {
    const m = new Map();
    [...primarySortOptions, ...advancedSortOptions].forEach((o) => m.set(o.value, o.label));
    return m;
  }, [primarySortOptions, advancedSortOptions]);

  const sortIsAdvanced = listingSortIsAdvanced(sortBy, discoveryMode);
  const hasSearch = Boolean(search?.trim());

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    if (open) {
      const t = window.setTimeout(() => closeBtnRef.current?.focus(), 50);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [open]);

  const handleClose = () => {
    setOpen(false);
    window.setTimeout(() => openBtnRef.current?.focus(), 0);
  };

  const drawer = open
    ? createPortal(
        <>
          <div
            className="mp-browse-drawer-overlay mp-browse-drawer-overlay--open"
            role="presentation"
            aria-hidden={!open}
            onClick={handleClose}
          />
          <div
            className="mp-browse-drawer mp-browse-drawer--open"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mp-browse-drawer-title"
          >
            <div className="mp-browse-drawer__head">
              <div>
                <h2 id="mp-browse-drawer-title">More filters</h2>
                <p>Optional filters and market context. Close when you are done — your picks stay applied.</p>
              </div>
              <button
                type="button"
                ref={closeBtnRef}
                className="mp-browse-drawer__close"
                aria-label="Close filters"
                onClick={handleClose}
              >
                <X size={20} strokeWidth={1.8} aria-hidden />
              </button>
            </div>
            <div className="mp-browse-drawer__body">
              <section className="mp-browse-drawer__section" aria-labelledby="mp-drawer-sort">
                <h3 id="mp-drawer-sort" className="mp-browse-drawer__section-title">
                  Sorting
                </h3>
                <div className="mp-browse-drawer__row">
                  <label className="mp-browse-toolbar__sort" htmlFor="mp-drawer-sort-select">
                    <span>Advanced order</span>
                    <select
                      id="mp-drawer-sort-select"
                      value={sortIsAdvanced ? sortBy : ''}
                      onChange={(e) => {
                        const v = e.target.value;
                        if (v) onSortChange(v);
                        else onSortChange(sortResetDefault);
                      }}
                    >
                      <option value="">Match toolbar quick sort</option>
                      {advancedSortOptions.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </section>

              <section className="mp-browse-drawer__section" aria-labelledby="mp-drawer-trust">
                <h3 id="mp-drawer-trust" className="mp-browse-drawer__section-title">
                  Trust and availability
                </h3>
                <label className="mp-browse-drawer__checkbox">
                  <input
                    type="checkbox"
                    checked={filters.verifiedOnly}
                    onChange={(e) => onFiltersChange({ ...filters, verifiedOnly: e.target.checked })}
                  />
                  <span>Verified on-chain only</span>
                </label>
                <label className="mp-browse-drawer__checkbox">
                  <input
                    type="checkbox"
                    checked={filters.activeOnly}
                    onChange={(e) => onFiltersChange({ ...filters, activeOnly: e.target.checked })}
                  />
                  <span>Active listings only</span>
                </label>
              </section>

              <section className="mp-browse-drawer__section" aria-labelledby="mp-drawer-premium">
                <h3 id="mp-drawer-premium" className="mp-browse-drawer__section-title">
                  Resale economics
                </h3>
                <div className="mp-browse-drawer__row">
                  <label className="mp-browse-toolbar__field" htmlFor="mp-premium-cap">
                    <span className="mp-browse-toolbar__sort" style={{ marginBottom: 4 }}>
                      Premium vs face value
                    </span>
                    <select
                      id="mp-premium-cap"
                      value={String(filters.maxPremiumPercent)}
                      onChange={(e) =>
                        onFiltersChange({
                          ...filters,
                          maxPremiumPercent: Number(e.target.value),
                        })
                      }
                    >
                      {PREMIUM_CAP_PRESETS.map((p) => (
                        <option key={p.value} value={p.value}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </section>

              {insightsSlot ? (
                <section className="mp-browse-drawer__section mp-browse-drawer__insights" aria-label="Market context">
                  <h3 className="mp-browse-drawer__section-title">Market context</h3>
                  {insightsSlot}
                </section>
              ) : null}
            </div>
            <div className="mp-browse-drawer__footer">
              <button type="button" className="btn btn-outline btn-compact" onClick={onResetAdvanced}>
                Reset optional filters
              </button>
              <button type="button" className="btn btn-secondary btn-compact" onClick={onResetAll}>
                Reset everything
              </button>
            </div>
          </div>
        </>,
        document.body
      )
    : null;

  return (
    <>
      <div className="mp-browse-toolbar">
        <div className="mp-browse-toolbar__primary">
          <div className="mp-browse-toolbar__search">
            <span className="mp-browse-toolbar__search-icon">
              <Search size={15} strokeWidth={1.8} aria-hidden />
            </span>
            <input
              type="search"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              autoComplete="off"
              aria-label="Search listings"
            />
            {hasSearch ? (
              <button
                type="button"
                className="mp-browse-toolbar__search-clear"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
              >
                <X size={14} strokeWidth={1.9} aria-hidden />
              </button>
            ) : null}
          </div>

          <div className="mp-browse-toolbar__quick-row">
            <div className="mp-browse-toolbar__sort">
              <label htmlFor="mp-toolbar-sort">Sort</label>
              <select
                id="mp-toolbar-sort"
                value={sortIsAdvanced ? '' : sortBy}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v) onSortChange(v);
                }}
              >
                {sortIsAdvanced ? (
                  <option value="" disabled>
                    Advanced sort (in filters)
                  </option>
                ) : null}
                {primarySortOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            {showListingType ? (
              <div className="mp-browse-toolbar__category">
                <label htmlFor="mp-toolbar-category">Inventory</label>
                <select
                  id="mp-toolbar-category"
                  disabled={listingTypeDisabled}
                  value={listingType}
                  onChange={(e) => onListingTypeChange(e.target.value)}
                >
                  <option value="all">All tickets</option>
                  <option value="official">Official primary</option>
                  <option value="resale">Community resale</option>
                </select>
              </div>
            ) : null}

            <div className="mp-browse-toolbar__actions">
              <button
                type="button"
                ref={openBtnRef}
                className="mp-browse-toolbar__filter-btn"
                aria-expanded={open}
                onClick={() => setOpen(true)}
              >
                <SlidersHorizontal size={16} strokeWidth={1.8} aria-hidden />
                More filters
                {advancedActiveCount > 0 ? (
                  <span className="mp-browse-toolbar__badge">{advancedActiveCount}</span>
                ) : null}
              </button>
            </div>
          </div>
        </div>
        {sortIsAdvanced ? (
          <p className="mp-browse-toolbar__hint">
            Advanced sort active: <strong>{allSortOptions.get(sortBy)}</strong>. Pick a quick sort to return to default ordering.
          </p>
        ) : null}
      </div>
      {drawer}
    </>
  );
};

export default MarketplaceBrowseToolbar;
