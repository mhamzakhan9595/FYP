// components/AvailableEvents.jsx — UPDATED
// Changes:
//   • Shows approved events to all users (backend already filters)
//   • If organizer is viewing, also shows their own pending/rejected events
//     with status badges so they can track approval state
//   • No change to the purchase flow (still routes to marketplace)
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  buildExpandingEventCardItem,
  eventPassesDiscoverFilter,
  eventIsCancelled,
  eventInCollectiblePhase,
} from '../utils/eventCardPresentation.js';
import { useMarketplaceChrome } from '../hooks/useMarketplaceChrome.js';
import { useAuth }     from '../contexts/AuthContext';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { motion }      from 'framer-motion';
import { eventsAPI }   from '../services/api.js';
import { Search, CalendarDays, Clock3, RefreshCw, ShoppingBag, Activity, Archive, BarChart3, Sparkles, TrendingUp, SlidersHorizontal, X } from 'lucide-react';
import { MarketplacePageHero } from './ui/AppPageHeader';
import '../AvailableEvents.css';
import '../Common.css';
import '../ResaleDiscovery.css';
import './marketplace/MarketplaceBrowseToolbar.css';
import DiscoveryEventRail from './ui/DiscoveryEventRail';
import MarketplaceDiscoveryContinuity from './ui/MarketplaceDiscoveryContinuity';
import ResalePathCard from './ui/ResalePathCard';
import MarketplaceInsightsPanel from './ui/MarketplaceInsightsPanel';
import MarketplacePulseStrip from './ui/MarketplacePulseStrip';

const AvailableEvents = ({
  eventDetailBasePath = '/marketplace/event',
  pageTitle = 'Available Events',
  pageSubtitle = null,
  mode = 'chooser',
} = {}) => {
  const { user, isOrganizer } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const isMarketplacePage = location.pathname.startsWith('/marketplace');
  const { mergeChrome } = useMarketplaceChrome();

  const [events, setEvents] = useState([]);
  const [myDraftEvents, setMyDraftEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');
  const [segmentFilter, setSegmentFilter] = useState('all');
  const [lifecycleSegment, setLifecycleSegment] = useState('all');
  const [sortOrder, setSortOrder] = useState('default');
  const [search, setSearch] = useState('');
  const [refineOpen, setRefineOpen] = useState(false);
  const [pendingPanelVisible, setPendingPanelVisible] = useState(true);
  const closeBtnRef = useRef(null);
  const openBtnRef = useRef(null);
  const focusedEventId = String(searchParams.get('focus') || searchParams.get('eventId') || '').trim();
  const eventsChrome = useMemo(() => {
    if (!isMarketplacePage) return null;
    const path = location.pathname;
    const isDiscoverIndex = path === '/marketplace/events';
    const subtitle =
      pageSubtitle != null
        ? pageSubtitle
        : mode === 'past'
          ? 'Past-event timeline and archive scope'
          : mode === 'upcoming'
            ? 'Upcoming and ongoing market scope'
            : null;
    return {
      title: pageTitle,
      subtitle,
      backFallback: isDiscoverIndex ? '/marketplace' : '/marketplace/events',
      showBack: !isDiscoverIndex,
    };
  }, [isMarketplacePage, location.pathname, pageTitle, pageSubtitle, mode]);

  useEffect(() => {
    if (!eventsChrome) return;
    mergeChrome(eventsChrome);
  }, [eventsChrome, mergeChrome]);

  useEffect(() => { fetchEvents(); }, [user?.wallet]);

  useEffect(() => {
    setSegmentFilter('all');
    setLifecycleSegment('all');
    setSortOrder('default');
  }, [mode, focusedEventId]);

  useEffect(() => {
    if (!refineOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setRefineOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [refineOpen]);

  useEffect(() => {
    if (refineOpen) {
      const t = window.setTimeout(() => closeBtnRef.current?.focus(), 50);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [refineOpen]);

  const closeRefineDrawer = () => {
    setRefineOpen(false);
    window.setTimeout(() => openBtnRef.current?.focus(), 0);
  };

  const fetchEvents = async () => {
    try {
      setLoading(true);
      // Public approved events
      const eventsResponse = await eventsAPI.getEvents();
      setEvents(eventsResponse.events || []);

      // NEW: If organizer, also fetch their own pending/rejected events
      if (isOrganizer && user?.wallet) {
        const draftRes = await eventsAPI.getEvents({ organizer: user.wallet, status: 'pending' });
        const rejRes   = await eventsAPI.getEvents({ organizer: user.wallet, status: 'rejected' });
        const drafts   = [
          ...(draftRes.events  || []),
          ...(rejRes.events    || []),
        ];
        // Exclude any that are already in approved list
        const approvedIds = new Set((eventsResponse.events || []).map(e => e.eventId));
        setMyDraftEvents(drafts.filter(e => !approvedIds.has(e.eventId)));
      }
    } catch (err) {
      console.error('Error fetching events:', err);
      setError('Failed to load events. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleBrowseTickets = (event) => {
    navigate(`/marketplace/browse?eventId=${event.eventId}`);
  };

  const now = new Date();

  const eventsPageSubtitle =
    pageSubtitle != null
      ? pageSubtitle
      : mode === 'past'
        ? 'Archive timelines and completed drops.'
        : mode === 'upcoming'
          ? 'Live and upcoming experiences.'
          : null;

  const activeFilter = mode === 'upcoming' || mode === 'past' ? mode : filter;
  const filteredEvents = events.filter((event) => {
    if (focusedEventId && String(event.eventId) !== focusedEventId) return false;
    const eventDate = new Date(event.date);
    const matchSearch =
      search === '' ||
      event.name.toLowerCase().includes(search.toLowerCase()) ||
      event.description.toLowerCase().includes(search.toLowerCase()) ||
      event.venue.toLowerCase().includes(search.toLowerCase());

    if (!matchSearch) return false;

    if (mode === 'upcoming') {
      if (eventDate <= now) return false;
      if (segmentFilter === 'cancelled') return eventIsCancelled(event);
      if (segmentFilter === 'active') return !eventIsCancelled(event);
      return true;
    }
    if (mode === 'past') {
      if (eventDate > now) return false;
      if (segmentFilter === 'cancelled') return eventIsCancelled(event);
      if (segmentFilter === 'ongoing' || segmentFilter === 'live') {
        return !eventIsCancelled(event) && !eventInCollectiblePhase(event);
      }
      if (segmentFilter === 'ended') {
        return !eventIsCancelled(event) && eventInCollectiblePhase(event);
      }
      return true;
    }
    if (mode === 'chooser' && focusedEventId) {
      return eventPassesDiscoverFilter(event, segmentFilter, now);
    }
    if (mode === 'all') {
      if (filter === 'upcoming' && eventDate <= now) return false;
      if (filter === 'past' && eventDate > now) return false;
      if (lifecycleSegment === 'active') {
        if (eventIsCancelled(event)) return false;
        if (event.isActive === false) return false;
        if (event.chainLifecycle === 'ended') return false;
        return true;
      }
      if (lifecycleSegment === 'cancelled') return eventIsCancelled(event);
      if (lifecycleSegment === 'past_ended') {
        if (eventIsCancelled(event)) return false;
        if (event.isActive === false) return true;
        if (event.chainLifecycle === 'ended') return true;
        return false;
      }
      return true;
    }
    if (activeFilter === 'upcoming') return eventDate > now;
    if (activeFilter === 'past') return eventDate <= now;
    return true;
  });
  const hasFocusedEvent = Boolean(focusedEventId);

  const displayedEvents = useMemo(() => {
    const list = [...filteredEvents];
    if (sortOrder === 'new') {
      list.sort((a, b) => {
        const ca = new Date(a.createdAt || 0).getTime();
        const cb = new Date(b.createdAt || 0).getTime();
        if (cb !== ca) return cb - ca;
        return Number(b.eventId) - Number(a.eventId);
      });
    } else if (sortOrder === 'old') {
      list.sort((a, b) => {
        const ca = new Date(a.createdAt || 0).getTime();
        const cb = new Date(b.createdAt || 0).getTime();
        if (ca !== cb) return ca - cb;
        return Number(a.eventId) - Number(b.eventId);
      });
    }
    return list;
  }, [filteredEvents, sortOrder]);

  const upcomingCount = events.filter(e => new Date(e.date) > now).length;
  const pastCount     = events.filter(e => new Date(e.date) <= now).length;

  const statusColor = { pending: 'var(--warning-dark)', approved: 'var(--success-dark)', rejected: 'var(--danger-dark)' };
  const eventsBasePath = eventDetailBasePath.startsWith('/marketplace/') ? '/marketplace/events' : '/events';
  const highPremiumShare = 0;
  const pulseSignals = useMemo(() => {
    const timelineLabel =
      activeFilter === 'upcoming' ? 'Upcoming / ongoing focus' : activeFilter === 'past' ? 'Past / archive focus' : 'All timelines';
    const organizerFrag =
      isOrganizer && myDraftEvents.length > 0
        ? ` · ${myDraftEvents.length} submission${myDraftEvents.length === 1 ? '' : 's'} awaiting review`
        : '';
    return [
      `${displayedEvents.length} visible · ${upcomingCount} upcoming · ${pastCount} past${organizerFrag}`,
      `${timelineLabel}`,
    ];
  }, [displayedEvents.length, upcomingCount, pastCount, activeFilter, isOrganizer, myDraftEvents.length]);
  const activeAdvancedEventFilterCount =
    (mode === 'all' && lifecycleSegment !== 'all' ? 1 : 0) +
    ((mode === 'upcoming' || mode === 'past' || (mode === 'chooser' && hasFocusedEvent)) &&
    segmentFilter !== 'all'
      ? 1
      : 0);

  const eventFilterDrawer = refineOpen
    ? createPortal(
        <>
          <div
            className="mp-browse-drawer-overlay mp-browse-drawer-overlay--open"
            role="presentation"
            aria-hidden={!refineOpen}
            onClick={closeRefineDrawer}
          />
          <div
            className="mp-browse-drawer mp-browse-drawer--open"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ae-filters-title"
          >
            <div className="mp-browse-drawer__head">
              <div>
                <h2 id="ae-filters-title">Refine events</h2>
                <p>Optional filters for lifecycle and status visibility.</p>
              </div>
              <button
                type="button"
                ref={closeBtnRef}
                className="mp-browse-drawer__close"
                aria-label="Close filters"
                onClick={closeRefineDrawer}
              >
                <X size={20} strokeWidth={1.8} aria-hidden />
              </button>
            </div>

            <div className="mp-browse-drawer__body">
              {mode === 'all' && (
                <section className="mp-browse-drawer__section" aria-labelledby="ae-drawer-lifecycle">
                  <h3 id="ae-drawer-lifecycle" className="mp-browse-drawer__section-title">
                    Lifecycle
                  </h3>
                  <div className="ae-discover-toolbar__chip-row">
                    {[
                      { id: 'all', label: 'All' },
                      { id: 'active', label: 'Active' },
                      { id: 'cancelled', label: 'Cancelled' },
                      { id: 'past_ended', label: 'Ended' },
                    ].map((chip) => (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => setLifecycleSegment(chip.id)}
                        className={`btn ${lifecycleSegment === chip.id ? 'btn-primary' : 'btn-outline'}`}
                        style={{ fontSize: '12px', padding: '5px 11px' }}
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {(mode === 'upcoming' || mode === 'past' || (mode === 'chooser' && hasFocusedEvent)) && (
                <section className="mp-browse-drawer__section" aria-labelledby="ae-drawer-status">
                  <h3 id="ae-drawer-status" className="mp-browse-drawer__section-title">
                    Status
                  </h3>
                  <div className="ae-discover-toolbar__chip-row">
                    {(mode === 'upcoming'
                      ? [
                          { id: 'all', label: 'All' },
                          { id: 'active', label: 'Active' },
                          { id: 'cancelled', label: 'Cancelled' },
                        ]
                      : mode === 'past'
                        ? [
                            { id: 'all', label: 'All' },
                            { id: 'ongoing', label: 'Ongoing' },
                            { id: 'ended', label: 'Ended' },
                            { id: 'cancelled', label: 'Cancelled' },
                          ]
                        : [
                            { id: 'all', label: 'All' },
                            { id: 'ongoing', label: 'Ongoing' },
                            { id: 'upcoming', label: 'Upcoming' },
                            { id: 'past', label: 'Past' },
                            { id: 'cancelled', label: 'Cancelled' },
                          ]
                    ).map((chip) => (
                      <button
                        key={chip.id}
                        type="button"
                        className={`btn ${segmentFilter === chip.id ? 'btn-primary' : 'btn-outline'}`}
                        style={{ fontSize: '12px', padding: '5px 11px' }}
                        onClick={() => setSegmentFilter(chip.id)}
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </div>

            <div className="mp-browse-drawer__footer">
              <button
                type="button"
                className="btn btn-outline btn-compact"
                onClick={() => {
                  setLifecycleSegment('all');
                  setSegmentFilter('all');
                }}
              >
                Reset filters
              </button>
              <button type="button" className="btn btn-secondary btn-compact" onClick={closeRefineDrawer}>
                Done
              </button>
            </div>
          </div>
        </>,
        document.body
      )
    : null;

  const handleCopyEventSnapshot = async () => {
    try {
      const text = `Resale Discovery Intelligence
All Events: ${events.length}
Upcoming/Ongoing: ${upcomingCount}
Past: ${pastCount}
High-premium share: ${highPremiumShare.toFixed(1)}%`;
      await navigator.clipboard.writeText(text);
    } catch {
      // intentionally silent for UX consistency with existing pages
    }
  };

  if (loading) {
    return (
      <div className="loading-container">
        <div className="loading-spinner-large">
          <div className="spinner" />
          <p>Loading events...</p>
        </div>
      </div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}>
      {!isMarketplacePage && (
        <MarketplacePageHero
          eyebrow="Events"
          icon={CalendarDays}
          title={pageTitle}
          subtitle={eventsPageSubtitle}
        />
      )}

      {error && <div className="error-message">{error}</div>}

      <MarketplaceInsightsPanel
        title="Event Snapshot"
        subtitle={
          mode === 'past'
            ? 'Past-event timeline intelligence and archived market scope.'
            : mode === 'upcoming'
              ? 'Upcoming and ongoing event market scope.'
              : 'Event market scope and timeline intelligence.'
        }
        badgeText="Live market snapshot"
        headerRight={
          <div className="resale-benchmark-actions" style={{ marginTop: 0 }}>
            <button type="button" className="btn btn-outline" onClick={handleCopyEventSnapshot}>
              Copy snapshot
            </button>
            <button type="button" className="btn btn-outline" onClick={fetchEvents}>
              <RefreshCw size={14} strokeWidth={1.8} aria-hidden="true" />Refresh
            </button>
          </div>
        }
        primary={{
          label: 'All Events',
          value: `${events.length}`,
          sub: 'Live event universe',
          pill: (
            <>
              <CalendarDays size={14} strokeWidth={1.8} style={{ marginRight: 4 }} aria-hidden="true" />
              Timeline scope
            </>
          ),
          footLeft: (
            <>
              Upcoming / Ongoing:&nbsp;<strong>{upcomingCount}</strong>
            </>
          ),
          footRight: (
            <>
              Past:&nbsp;<strong>{pastCount}</strong>
            </>
          ),
        }}
        miniCards={[
          {
            icon: <Activity size={13} strokeWidth={1.8} aria-hidden="true" />,
            label: 'Upcoming / Ongoing',
            value: upcomingCount,
            meta: 'Live and future event inventory',
          },
          {
            icon: <Archive size={13} strokeWidth={1.8} aria-hidden="true" />,
            label: 'Past Events',
            value: pastCount,
            meta: 'Completed event archive',
          },
          {
            icon: <TrendingUp size={13} strokeWidth={1.8} aria-hidden="true" />,
            label: 'High Premium',
            value: 0,
            meta: `${highPremiumShare.toFixed(1)}% high-premium share`,
          },
          {
            icon: <BarChart3 size={13} strokeWidth={1.8} aria-hidden="true" />,
            label: isOrganizer && myDraftEvents.length > 0 ? 'Awaiting Approval' : 'Market signal',
            value: isOrganizer && myDraftEvents.length > 0 ? myDraftEvents.length : 'Stable',
            meta: isOrganizer && myDraftEvents.length > 0
              ? 'Organizer submissions pending review'
              : 'No premium volatility flagged in this snapshot.',
            pill: isOrganizer && myDraftEvents.length > 0 ? <><Sparkles size={12} strokeWidth={1.8} aria-hidden="true" /> Organizer</> : null,
          },
        ]}
        footerLeft={
          <>
            View:&nbsp;
            <strong>
              {activeFilter === 'upcoming'
                ? 'Upcoming / Ongoing'
                : activeFilter === 'past'
                  ? 'Past Events'
                  : 'All Events'}
            </strong>
          </>
        }
        footerRight={
          <>
            <span className="resale-insights-footer-chip-dot" />
            Snapshot actions preserve existing share/copy behavior.
          </>
        }
      />
      <MarketplacePulseStrip items={pulseSignals} ariaLabel="Events marketplace pulse" />

      {/* NEW: Organizer's Pending/Rejected Events section */}
      {isOrganizer && myDraftEvents.length > 0 && pendingPanelVisible && (
        <section className="ae-pending-panel">
          <div className="ae-pending-panel__head">
            <div>
              <h3>
                <Clock3 size={16} strokeWidth={1.8} aria-hidden="true" />
                Your Pending Events
              </h3>
              <p>Awaiting approval before going live in marketplace discovery.</p>
            </div>
            <button
              type="button"
              className="ae-pending-panel__close"
              aria-label="Hide pending events"
              onClick={() => setPendingPanelVisible(false)}
            >
              <X size={16} strokeWidth={1.9} aria-hidden />
            </button>
          </div>
          <div className="ae-pending-panel__list">
            {myDraftEvents.map((event) => (
              <article key={event.eventId} className="ae-pending-item">
                <div className="ae-pending-item__row">
                  <h4>{event.name}</h4>
                  <span
                    className="ae-pending-item__status"
                    style={{
                      background: `color-mix(in srgb, ${statusColor[event.status]} 14%, transparent)`,
                      color: statusColor[event.status],
                      borderColor: `color-mix(in srgb, ${statusColor[event.status]} 42%, var(--border-medium))`,
                    }}
                  >
                    {event.status.toUpperCase()}
                  </span>
                </div>
                <p className="ae-pending-item__meta">
                  {event.venue} · {new Date(event.date).toLocaleDateString()} · {event.ticketPrice} ETH
                </p>
                {event.rejectedReason ? (
                  <p className="ae-pending-item__reason">Reason: {event.rejectedReason}</p>
                ) : null}
              </article>
            ))}
          </div>
        </section>
      )}

      {mode !== 'chooser' && (
        <div className="ae-discover-toolbar card">
          <div className="ae-discover-toolbar__row">
            <div className="ae-discover-toolbar__search">
              <label htmlFor="ae-discover-search">Search</label>
              <input
                id="ae-discover-search"
                type="search"
                placeholder="Search by name, venue, or description…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="ae-discover-toolbar__search-input"
              />
            </div>
            <div className="ae-discover-toolbar__controls">
            <div className="ae-discover-toolbar__field">
              <label htmlFor="ae-sort">Sort</label>
              <select
                id="ae-sort"
                className="ae-discover-toolbar__select"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value)}
              >
                <option value="default">Recommended</option>
                <option value="new">Newest added</option>
                <option value="old">Oldest added</option>
              </select>
            </div>
            <button
              type="button"
              ref={openBtnRef}
              className="btn btn-outline btn-compact"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginLeft: 'auto' }}
              aria-expanded={refineOpen}
              onClick={() => setRefineOpen(true)}
            >
              <SlidersHorizontal size={15} strokeWidth={1.8} aria-hidden />
                More filters
                {activeAdvancedEventFilterCount > 0 && (
                <span
                  className="ae-discover-toolbar__badge"
                >
                    {activeAdvancedEventFilterCount}
                </span>
              )}
            </button>
            </div>
          </div>
        </div>
      )}

      {mode === 'chooser' && !hasFocusedEvent ? (
        <div className="resale-discovery-panel card" style={{ marginTop: 14 }}>
          <div className="resale-discovery-head">
            <div>
              <h3>Choose Event Timeline</h3>
              <p>
                Open ongoing/upcoming events or browse archived past events on separate pages — or go straight to the{' '}
                <button type="button" className="btn btn-outline btn-sm" onClick={() => navigate(eventsBasePath)}>
                  unified event grid
                </button>
                .
              </p>
            </div>
          </div>
          <div className="resale-destination-grid">
            <ResalePathCard
              variant="official"
              title="Upcoming / Ongoing Events"
              subtitle="Live + Future"
              description="Active event cards ready for discovery and ticket browsing"
              ctaLabel="Explore ongoing"
              onClick={() => navigate(`${eventsBasePath}/upcoming`)}
            />
            <ResalePathCard
              variant="resale"
              title="Past Events Archive"
              subtitle="Completed"
              description="Historical events and completed timelines"
              ctaLabel="Explore past"
              onClick={() => navigate(`${eventsBasePath}/past`)}
            />
          </div>
        </div>
      ) : (
        <>
          {hasFocusedEvent && (
            <div className="card" style={{ marginBottom: '12px', padding: '10px 12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                  Focused event view: showing event #{focusedEventId}
                </p>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    const next = new URLSearchParams(searchParams);
                    next.delete('focus');
                    next.delete('eventId');
                    setSearchParams(next, { replace: true });
                  }}
                >
                  Clear focus
                </button>
              </div>
            </div>
          )}
          {displayedEvents.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '48px', color: 'var(--text-muted)' }}>
              <div style={{ fontSize: '3rem', marginBottom: '12px' }}><CalendarDays size={44} strokeWidth={1.8} aria-hidden="true" /></div>
              <p>{search ? 'No events match your search.' : 'No events found.'}</p>
            </div>
          ) : (
            <div>
              <DiscoveryEventRail
                heading={mode === 'past' ? 'Archive discovery' : mode === 'upcoming' ? 'Live & upcoming' : 'Event discovery'}
                subheading="Large-format cards — scroll the rail or let it drift slowly. Select a show to open its marketplace page."
                items={displayedEvents.map((event) =>
                  buildExpandingEventCardItem(event, { metricsContext: 'browse', now })
                )}
                defaultButtonLabel="Event details"
                onSelect={(item) => navigate(`${eventDetailBasePath.replace(/\/$/, '')}/${item.eventId}`)}
              />
              {isMarketplacePage && displayedEvents.length > 0 ? <MarketplaceDiscoveryContinuity /> : null}
            </div>
          )}
        </>
      )}
      {eventFilterDrawer}
    </motion.div>
  );
};

export default AvailableEvents;










// // ============================================================
// // AvailableEvents.jsx — Fixed
// //
// // FIX (ISSUE-06): The "Purchase Ticket" button was calling
// //   blockchainService.mintTickets() directly. This is wrong for
// //   two reasons:
// //
// //   1. Only wallets with ORGANIZER_ROLE can call mintTickets()
// //      on the new AccessControl-based contract. Regular user
// //      wallets will always get a revert: "Caller is not an
// //      organizer". The button could never succeed for any user.
// //
// //   2. The correct purchase flow is:
// //      Organizer mints → Organizer lists on marketplace →
// //      User buys from marketplace using buyTicket().
// //
// //   Fix: The "Purchase Ticket" button now navigates the user to
// //   the marketplace browse page filtered by eventId. If no
// //   listings exist yet, the user sees an empty state with a
// //   helpful message instead of a failed transaction.
// //
// //   The purchaseTicket() function is removed entirely.
// // ============================================================

// import React, { useState, useEffect } from 'react';
// import { useAuth } from '../contexts/AuthContext';
// import { useNavigate } from 'react-router-dom';
// import { motion } from 'framer-motion';
// import { eventsAPI } from '../services/api.js';
// import '../AvailableEvents.css';
// import '../Common.css';

// const AvailableEvents = () => {
//   const { user, logout } = useAuth();
//   const navigate = useNavigate();

//   const [events,  setEvents]  = useState([]);
//   const [loading, setLoading] = useState(true);
//   const [error,   setError]   = useState('');
//   const [filter,  setFilter]  = useState('all');
//   const [search,  setSearch]  = useState('');

//   useEffect(() => {
//     fetchEvents();
//   }, []);

//   const fetchEvents = async () => {
//     try {
//       setLoading(true);
//       const eventsResponse = await eventsAPI.getEvents();
//       setEvents(eventsResponse.events || []);
//     } catch (err) {
//       console.error('Error fetching events:', err);
//       setError('Failed to load events. Please try again.');
//     } finally {
//       setLoading(false);
//     }
//   };

//   // FIX (ISSUE-06): Navigate to marketplace filtered by this event.
//   // Users purchase tickets from marketplace listings created by the organizer.
//   // They cannot mint tickets directly — only ORGANIZER_ROLE wallets can mint.
//   const handleBrowseTickets = (event) => {
//     navigate(`/marketplace/browse?eventId=${event.eventId}`);
//   };

//   const handleLogout = () => {
//     logout();
//     navigate('/connect');
//   };

//   const formatAddress = (address) =>
//     address ? `${address.slice(0, 10)}...${address.slice(-8)}` : '';

//   const now = new Date();

//   const filteredEvents = events.filter(event => {
//     const eventDate = new Date(event.date);
//     const matchesSearch = search === '' ||
//       event.name.toLowerCase().includes(search.toLowerCase()) ||
//       event.description.toLowerCase().includes(search.toLowerCase()) ||
//       event.venue.toLowerCase().includes(search.toLowerCase());

//     if (filter === 'upcoming') return eventDate > now && matchesSearch;
//     if (filter === 'past')     return eventDate <= now && matchesSearch;
//     return matchesSearch;
//   });

//   const stats = {
//     total:    events.length,
//     upcoming: events.filter(e => new Date(e.date) > now).length,
//     past:     events.filter(e => new Date(e.date) <= now).length,
//   };

//   if (loading) {
//     return (
//       <div className="loading-container">
//         <div className="loading-spinner-large">
//           <div className="spinner"></div>
//           <p>Loading events...</p>
//         </div>
//       </div>
//     );
//   }

//   return (
//     <motion.div
//       className="available-events-page"
//       initial={{ opacity: 0, y: 20 }}
//       animate={{ opacity: 1, y: 0 }}
//       transition={{ duration: 0.5 }}
//     >
//       {/* Header */}
//       <div className="page-header">
//         <div>
//           <h2>Available Events</h2>
//           {user && (
//             <div className="wallet-info">
//               <div className="status-dot connected" />
//               <span className="wallet-address">{formatAddress(user?.wallet)}</span>
//             </div>
//           )}
//         </div>
//         <div className="header-actions">
//           <button className="btn btn-secondary" onClick={() => navigate('/dashboard')}>
//             Back to Dashboard
//           </button>
//           {user && (
//             <button className="btn btn-secondary" onClick={handleLogout}>
//               Logout
//             </button>
//           )}
//         </div>
//       </div>

//       {error && <div className="error-message">{error}</div>}

//       {/* Search + Stats */}
//       <div className="events-controls card">
//         <div className="controls-header">
//           <h3>Event Discovery</h3>
//           <div className="search-box">
//             <input
//               type="text"
//               placeholder="Search events by name, description, or venue..."
//               value={search}
//               onChange={e => setSearch(e.target.value)}
//               className="search-input"
//             />
//             <span className="search-icon">🔍</span>
//           </div>
//         </div>

//         <div className="stats-grid">
//           <div className="stat-item" onClick={() => setFilter('all')}>
//             <div className="stat-value">{stats.total}</div>
//             <p>All Events</p>
//           </div>
//           <div className="stat-item" onClick={() => setFilter('upcoming')}>
//             <div className="stat-value">{stats.upcoming}</div>
//             <p>Upcoming</p>
//           </div>
//           <div className="stat-item" onClick={() => setFilter('past')}>
//             <div className="stat-value">{stats.past}</div>
//             <p>Past Events</p>
//           </div>
//           <div className="stat-item" onClick={fetchEvents}>
//             <div className="stat-value">🔄</div>
//             <p>Refresh</p>
//           </div>
//         </div>
//       </div>

//       {/* Filter Tabs */}
//       <div className="filter-tabs card">
//         <div className="tabs">
//           {[
//             { id: 'all',      label: `All Events (${stats.total})` },
//             { id: 'upcoming', label: `Upcoming (${stats.upcoming})` },
//             { id: 'past',     label: `Past Events (${stats.past})` },
//           ].map(tab => (
//             <button
//               key={tab.id}
//               className={`tab-btn ${filter === tab.id ? 'active' : ''}`}
//               onClick={() => setFilter(tab.id)}
//             >
//               {tab.label}
//             </button>
//           ))}
//         </div>
//       </div>

//       {/* Events Grid */}
//       <div className="events-section">
//         <div className="section-header">
//           <h3>
//             {filter === 'all' && 'All Events'}
//             {filter === 'upcoming' && 'Upcoming Events'}
//             {filter === 'past' && 'Past Events'}
//             <span className="badge success">{filteredEvents.length}</span>
//           </h3>
//           <div className="sort-options">
//             <select className="sort-select">
//               <option value="date">Sort by Date</option>
//               <option value="price">Sort by Price</option>
//               <option value="name">Sort by Name</option>
//             </select>
//           </div>
//         </div>

//         {filteredEvents.length === 0 ? (
//           <div className="empty-state">
//             <div className="empty-icon">
//               {filter === 'upcoming' ? '📅' : filter === 'past' ? '🗓️' : '🔍'}
//             </div>
//             <p className="empty-title">
//               {search ? 'No events match your search' :
//                filter === 'upcoming' ? 'No upcoming events' :
//                filter === 'past' ? 'No past events' : 'No events available'}
//             </p>
//             <p className="empty-description">
//               {search ? 'Try different search terms' : 'Check back later for new events'}
//             </p>
//             {search && (
//               <button className="btn btn-primary" onClick={() => setSearch('')}>
//                 Clear Search
//               </button>
//             )}
//           </div>
//         ) : (
//           <div className="events-grid">
//             {filteredEvents.map(event => {
//               const eventDate = new Date(event.date);
//               const isPast    = eventDate <= now;

//               return (
//                 <div key={event.eventId} className={`card event-card ${isPast ? 'past-event' : ''}`}>
//                   <div className="event-header">
//                     <h4>{event.name}</h4>
//                     <p className="event-description">{event.description}</p>
//                     <div className="event-status">
//                       <span className={`status-badge ${isPast ? 'past' : 'upcoming'}`}>
//                         {isPast ? 'Past Event' : 'Upcoming'}
//                       </span>
//                       {event.organizer && (
//                         <span className="organizer-badge">
//                           Organizer: {formatAddress(event.organizer)}
//                         </span>
//                       )}
//                     </div>
//                   </div>

//                   <div className="event-details">
//                     <div className="detail-item">
//                       <div className="detail-label">Date & Time</div>
//                       <div className="detail-value">
//                         {eventDate.toLocaleDateString()} at{' '}
//                         {eventDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
//                       </div>
//                     </div>
//                     <div className="detail-item">
//                       <div className="detail-label">Venue</div>
//                       <div className="detail-value">{event.venue}</div>
//                     </div>
//                     <div className="detail-item">
//                       <div className="detail-label">Ticket Price</div>
//                       <div className="detail-value price">{event.ticketPrice} ETH</div>
//                     </div>
//                     <div className="detail-item">
//                       <div className="detail-label">Max Capacity</div>
//                       <div className="detail-value">{event.maxTickets} tickets</div>
//                     </div>
//                     {event.maxResales > 0 && (
//                       <div className="detail-item">
//                         <div className="detail-label">Max Resales</div>
//                         <div className="detail-value">{event.maxResales} times</div>
//                       </div>
//                     )}
//                   </div>

//                   {/* FIX (ISSUE-06): "Purchase Ticket" replaced with
//                       "Browse Tickets on Marketplace".
//                       Users buy from marketplace listings, not by minting directly.
//                       Minting requires ORGANIZER_ROLE which regular users don't have. */}
//                   {!isPast && (
//                     <div className="event-actions">
//                       {user ? (
//                         <button
//                           className="btn btn-primary"
//                           onClick={() => handleBrowseTickets(event)}
//                         >
//                           🛒 Browse Tickets on Marketplace
//                         </button>
//                       ) : (
//                         <button className="btn btn-primary" onClick={() => navigate('/connect')}>
//                           Connect Wallet to Browse
//                         </button>
//                       )}

//                       <button
//                         className="btn btn-secondary"
//                         onClick={() => navigate(`/dashboard?event=${event.eventId}`)}
//                       >
//                         View Details
//                       </button>
//                     </div>
//                   )}

//                   {isPast && (
//                     <div className="past-event-notice">
//                       <span className="notice-icon">⏰</span>
//                       This event has already taken place
//                     </div>
//                   )}
//                 </div>
//               );
//             })}
//           </div>
//         )}
//       </div>

//       {/* Quick Links */}
//       <div className="quick-links card">
//         <h3>Quick Navigation</h3>
//         <div className="links-grid">
//           <button className="btn btn-secondary" onClick={() => navigate('/dashboard')}>
//             <span className="link-icon">📊</span> Dashboard
//           </button>
//           <button className="btn btn-secondary" onClick={() => navigate('/tickets')}>
//             <span className="link-icon">🎫</span> My Tickets
//           </button>
//           <button className="btn btn-secondary" onClick={() => navigate('/marketplace/browse')}>
//             <span className="link-icon">🛒</span> Marketplace
//           </button>
//           {user && (
//             <button className="btn btn-secondary" onClick={() => navigate('/organizer')}>
//               <span className="link-icon">🏢</span> Organizer Dashboard
//             </button>
//           )}
//         </div>
//       </div>
//     </motion.div>
//   );
// };

// export default AvailableEvents;