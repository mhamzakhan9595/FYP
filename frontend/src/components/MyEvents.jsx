// ============================================================
// MyEvents.jsx — Fixed
//
// FIX (ISSUE-10): Two navigation calls pointed to routes that
// don't exist in App.jsx, causing 404s:
//
//   BEFORE:
//     navigate(`/organizer/mint?eventId=${event.eventId}`)
//     → Route /organizer/mint is NOT defined anywhere.
//
//     navigate(`/organizer/edit?eventId=${event.eventId}`)
//     → Route /organizer/edit is NOT defined anywhere.
//
//   AFTER:
//     "Mint Tickets" → navigate(`/organizer?tab=mint&eventId=${event.eventId}`)
//       → This goes to /organizer (EventManagement), which reads
//         both `tab` and `eventId` from URL params in its useEffect,
//         switches to the mint tab, and pre-selects the event.
//         (See EventManagement.jsx useEffect fix.)
//
//     "Edit Event" button → removed. No edit route or form exists.
//       Replaced with "View Details" which links to the event on
//       the public events page.
// ============================================================

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { eventsAPI } from '../services/api.js';
import blockchainService from '../services/blockchain.js';
import {
  Briefcase,
  CalendarDays,
  Ticket,
  RefreshCw,
  Search,
  Eye,
  Sparkles,
  Store,
  BarChart3,
  Wallet,
  Tag,
  TicketCheck,
  MoreHorizontal,
  LayoutList,
} from 'lucide-react';
import '../AvailableEvents.css';
import '../Common.css';
import '../MyEvents.css';
import '../TicketDesignSystem.css';
import '../ResaleDiscovery.css';
import ExpandingEventCards from './ui/ExpandingEventCards';
import ResalePathCard from './ui/ResalePathCard';
import { WorkspaceHeader } from './ui/AppPageHeader';
import {
  buildExpandingEventCardItem,
  eventIsCancelled,
  eventPassesDiscoverFilter,
} from '../utils/eventCardPresentation.js';

const MyEvents = ({
  mode = 'all', // all | chooser | upcoming | past
} = {}) => {
  const { user } = useAuth();
  const navigate  = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const scopedEventRef = useRef(null);

  const [events,      setEvents]      = useState([]);
  const [loading,     setLoading]     = useState(true);
  const [error,       setError]       = useState('');
  const [filter,      setFilter]      = useState('all');
  const [segmentFilter, setSegmentFilter] = useState('all');
  const [hubFilter, setHubFilter] = useState('all');
  const [sortOrder, setSortOrder] = useState('default');
  const [search,      setSearch]      = useState('');
  const [opsByEventId, setOpsByEventId] = useState({});
  const [stats, setStats] = useState({
    total: 0, upcoming: 0, past: 0, active: 0, totalTickets: 0, revenue: '0',
  });
  const [realBalance, setRealBalance] = useState('');
  const scopedEventId = searchParams.get('eventId');

  useEffect(() => {
    if (user?.wallet) {
      fetchEvents();
    } else {
      navigate('/connect');
    }
  }, [user?.wallet]);

  useEffect(() => {
    if (!user?.wallet) return;
    (async () => {
      try {
        const balance = await blockchainService.getRealBalance();
        setRealBalance(balance);
      } catch (err) {
        console.error('Balance error:', err);
      }
    })();
  }, [user?.wallet]);

  useEffect(() => {
    setSegmentFilter('all');
    setHubFilter('all');
    setSortOrder('default');
  }, [mode, scopedEventId]);

  useEffect(() => {
    if (!events.length) {
      setOpsByEventId({});
      return;
    }
    let cancelled = false;
    (async () => {
      const results = await Promise.all(
        events.map(async (e) => {
          try {
            const r = await eventsAPI.getEventOps(e.eventId);
            return [String(e.eventId), r.ops];
          } catch {
            return [String(e.eventId), null];
          }
        })
      );
      if (!cancelled) {
        const next = {};
        results.forEach(([id, ops]) => {
          if (ops) next[id] = ops;
        });
        setOpsByEventId(next);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [events]);

  const fetchEvents = async () => {
    try {
      setLoading(true);
      const response = await eventsAPI.getEvents({ organizer: user.wallet });
      const myEvents  = response.events || [];
      setEvents(myEvents);

      const now          = new Date();
      const upcoming     = myEvents.filter(e => new Date(e.date) > now).length;
      const past         = myEvents.filter(e => new Date(e.date) <= now).length;
      const totalTickets = myEvents.reduce((s, e) => s + parseInt(e.maxTickets || 0), 0);
      const revenue      = myEvents.reduce((s, e) => {
        return s + parseFloat(e.ticketPrice || 0) * parseInt(e.maxTickets || 0);
      }, 0).toFixed(2);

      setStats({ total: myEvents.length, upcoming, past, active: upcoming, totalTickets, revenue });
    } catch (err) {
      console.error('fetchEvents error:', err);
      setError('Failed to load your events. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateString) =>
    new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric', month: 'short', day: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });

  const filteredEvents = useMemo(() => {
    const now = new Date();
    return events.filter((event) => {
      const eventDate = new Date(event.date);

      const matchesSearch =
        search === '' ||
        (event.name && event.name.toLowerCase().includes(search.toLowerCase())) ||
        (event.description && event.description.toLowerCase().includes(search.toLowerCase())) ||
        (event.venue && event.venue.toLowerCase().includes(search.toLowerCase()));

      if (scopedEventId) {
        if (String(event.eventId) !== String(scopedEventId)) return false;
        if (mode === 'upcoming') return eventDate > now;
        if (mode === 'past') return eventDate <= now;
        return true;
      }

      if (mode === 'upcoming') {
        if (eventDate <= now) return false;
        if (!matchesSearch) return false;
        if (segmentFilter === 'cancelled') return eventIsCancelled(event);
        if (segmentFilter === 'active') return !eventIsCancelled(event);
        return true;
      }
      if (mode === 'past') {
        if (eventDate > now) return false;
        if (!matchesSearch) return false;
        if (segmentFilter === 'cancelled') return eventIsCancelled(event);
        if (segmentFilter === 'live') return !eventIsCancelled(event) && event.isActive !== false;
        if (segmentFilter === 'ended') return !eventIsCancelled(event) && event.isActive === false;
        return true;
      }

      if (mode === 'all') {
        if (!matchesSearch) return false;
        switch (hubFilter) {
          case 'all':
            return true;
          case 'active':
            if (eventIsCancelled(event)) return false;
            if (event.status !== 'approved') return false;
            return eventDate > now || (eventDate <= now && event.isActive !== false);
          case 'cancelled':
            return eventIsCancelled(event);
          case 'past':
            return !eventIsCancelled(event) && eventDate <= now;
          case 'draft':
            return event.status === 'pending' || event.status === 'rejected';
          case 'collectible':
            return (
              !eventIsCancelled(event) &&
              (event.chainLifecycle === 'ended' ||
                (eventDate <= now && event.isActive === false))
            );
          default:
            return true;
        }
      }

      const effectiveFilter = filter;
      if (effectiveFilter === 'live') {
        return matchesSearch && eventPassesDiscoverFilter(event, 'live', now);
      }
      if (effectiveFilter === 'cancelled') {
        return matchesSearch && eventIsCancelled(event);
      }
      if (effectiveFilter === 'ended') {
        return matchesSearch && eventPassesDiscoverFilter(event, 'past', now);
      }
      if (effectiveFilter === 'upcoming') return eventDate > now && matchesSearch;
      if (effectiveFilter === 'past') return eventDate <= now && matchesSearch;
      if (effectiveFilter === 'active') return event.isActive && matchesSearch;
      return matchesSearch;
    });
  }, [events, search, scopedEventId, mode, segmentFilter, hubFilter, filter]);

  const displayedEvents = useMemo(() => {
    const arr = [...filteredEvents];
    if (mode !== 'all') return arr;
    const meta = (e) => ({
      created: e.createdAt ? new Date(e.createdAt).getTime() : Number(e.eventId) || 0,
      date: e.date ? new Date(e.date).getTime() : 0,
    });
    if (sortOrder === 'new') arr.sort((a, b) => meta(b).created - meta(a).created);
    else if (sortOrder === 'old') arr.sort((a, b) => meta(a).created - meta(b).created);
    else arr.sort((a, b) => meta(a).date - meta(b).date);
    return arr;
  }, [filteredEvents, mode, sortOrder]);

  const scopedEventMatch = scopedEventId
    ? events.find((e) => String(e.eventId) === String(scopedEventId))
    : null;
  const scopedUnknownId = Boolean(scopedEventId && !scopedEventMatch);
  const nowForScope = new Date();
  const scopedWrongTimeline =
    Boolean(scopedEventId && scopedEventMatch && (mode === 'upcoming' || mode === 'past')) &&
    ((mode === 'upcoming' && new Date(scopedEventMatch.date) <= nowForScope) ||
      (mode === 'past' && new Date(scopedEventMatch.date) > nowForScope));

  const marketplaceSellBack =
    mode === 'past'
      ? '/marketplace/sell/past'
      : mode === 'upcoming'
        ? '/marketplace/sell/upcoming'
        : '/marketplace/sell';

  const goSellTicketsForEvent = (eventId) => {
    navigate(`/marketplace/sell/event/${eventId}`, {
      state: { sellBack: marketplaceSellBack },
    });
  };

  const ticketsCollectionBack =
    mode === 'past' ? '/tickets/past' : '/tickets/upcoming';

  const goViewMyTicketsForEvent = (eventId) => {
    navigate(`/tickets/event/${eventId}`, {
      state: { ticketsBack: ticketsCollectionBack },
    });
  };

  useEffect(() => {
    if (mode !== 'chooser' || !scopedEventId || loading || !events.length) return;
    const ev = events.find((e) => String(e.eventId) === String(scopedEventId));
    if (!ev?.date) return;
    const segment = new Date(ev.date) > new Date() ? 'upcoming' : 'past';
    navigate(`/organizer/events/${segment}?eventId=${scopedEventId}`, { replace: true });
  }, [mode, scopedEventId, loading, events, navigate]);

  useEffect(() => {
    if (!scopedEventId || loading) return;
    if (displayedEvents.length === 0) return;
    scopedEventRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [scopedEventId, loading, displayedEvents.length]);

  const myEventsBasePath = '/organizer/events';
  const highPremiumShare = 0;

  const handleCopySnapshot = async () => {
    try {
      const text = `My Events Intelligence
All Events: ${stats.total}
Upcoming/Ongoing: ${stats.upcoming}
Past: ${stats.past}
Total Tickets: ${stats.totalTickets}
Potential Revenue: ${stats.revenue} ETH`;
      await navigator.clipboard.writeText(text);
    } catch {
      // ignore silently
    }
  };

  if (loading) {
    return (
      <div className="loading-container">
        <div className="loading-spinner-large">
          <div className="spinner"></div>
          <p>Loading your events...</p>
        </div>
      </div>
    );
  }

  return (
    <motion.div
      className="organizer-events-page ticket-ui"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
    >
      <WorkspaceHeader
        eyebrow="Organizer workspace"
        icon={CalendarDays}
        title="My Events"
        subtitle="Manage timelines, capacity, and minting — without the noise."
        actions={
          <button type="button" className="btn btn-outline" onClick={() => navigate('/organizer')}>
            <Briefcase size={16} strokeWidth={1.8} aria-hidden="true" />
            Organizer Hub
          </button>
        }
      />

      {error && <div className="error-message">{error}</div>}

      <div className="resale-discovery-panel card" style={{ marginBottom: 14 }}>
        <div className="resale-discovery-head">
          <div>
            <h3>{mode === 'all' ? 'Organizer overview' : 'Resale Discovery Intelligence'}</h3>
            <p>
              {mode === 'all'
                ? 'All of your events in one grid — filter lifecycle, then jump to minting, resale, or refunds.'
                : mode === 'past'
                  ? 'Past organizer events and archived distribution scope.'
                  : mode === 'upcoming'
                    ? 'Upcoming organizer events ready for minting and discovery.'
                    : 'Organizer event intelligence and marketplace readiness.'}
            </p>
          </div>
          {realBalance && (
            <div className="balance-display">
              <span className="balance-icon"><Wallet size={16} strokeWidth={1.8} aria-hidden="true" /></span>
              Balance: {realBalance} ETH
            </div>
          )}
        </div>
        <div className="resale-discovery-grid">
          <div className="resale-discovery-card">
            <p>All Events</p>
            <strong>{stats.total}</strong>
            <span>Events created by your organizer wallet</span>
          </div>
          <div className="resale-discovery-card">
            <p>Upcoming / Ongoing</p>
            <strong>{stats.upcoming}</strong>
            <span>Events available for active operations</span>
          </div>
          <div className="resale-discovery-card">
            <p>Past Events</p>
            <strong>{stats.past}</strong>
            <span>Completed event history</span>
          </div>
          <div className="resale-discovery-card">
            <p>Total Tickets</p>
            <strong>{stats.totalTickets}</strong>
            <span>Total configured ticket capacity</span>
          </div>
          <div className="resale-discovery-card warning">
            <p>Potential Revenue</p>
            <strong>{stats.revenue} ETH</strong>
            <span>{highPremiumShare.toFixed(1)}% high-premium share</span>
          </div>
        </div>
        <div className="resale-benchmark-actions">
          <button type="button" className="btn btn-secondary" onClick={() => navigate(myEventsBasePath)}>
            Share view
          </button>
          <button type="button" className="btn btn-outline" onClick={handleCopySnapshot}>
            Copy snapshot
          </button>
          <button type="button" className="btn btn-outline" onClick={fetchEvents}>
            <RefreshCw size={14} strokeWidth={1.8} aria-hidden="true" />Refresh
          </button>
        </div>
      </div>

      {mode !== 'chooser' && (
        <div className="events-controls card">
          <div className="controls-grid">
            <div className="search-box">
              <input
                type="text"
                placeholder="Search events by name, venue, or description..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="search-input"
              />
              <span className="search-icon"><Search size={14} strokeWidth={1.8} aria-hidden="true" /></span>
            </div>

            {mode === 'all' && (
              <div className="filter-tabs" style={{ flexWrap: 'wrap', gap: 8 }}>
                {[
                  { id: 'all', label: 'All' },
                  { id: 'active', label: 'Active' },
                  { id: 'cancelled', label: 'Cancelled' },
                  { id: 'past', label: 'Past' },
                  { id: 'draft', label: 'Draft' },
                  { id: 'collectible', label: 'Collectible' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    className={`tab-btn ${hubFilter === tab.id ? 'active' : ''}`}
                    onClick={() => setHubFilter(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
                <span style={{ width: '100%', height: 0, flexBasis: '100%' }} aria-hidden />
                {[
                  { id: 'default', label: 'Sort · Default' },
                  { id: 'new', label: 'New' },
                  { id: 'old', label: 'Old' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    className={`tab-btn ${sortOrder === tab.id ? 'active' : ''}`}
                    onClick={() => setSortOrder(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
                <button type="button" className="tab-btn" onClick={() => navigate('/organizer/events/timeline')}>
                  Classic timeline
                </button>
              </div>
            )}
            {(mode === 'upcoming' || mode === 'past') && !scopedEventId && (
              <div className="filter-tabs" style={{ flexWrap: 'wrap' }}>
                {mode === 'upcoming' &&
                  [
                    { id: 'all', label: 'All' },
                    { id: 'active', label: 'Active' },
                    { id: 'cancelled', label: 'Cancelled' },
                  ].map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      className={`tab-btn ${segmentFilter === chip.id ? 'active' : ''}`}
                      onClick={() => setSegmentFilter(chip.id)}
                    >
                      {chip.label}
                    </button>
                  ))}
                {mode === 'past' &&
                  [
                    { id: 'all', label: 'All' },
                    { id: 'live', label: 'Live' },
                    { id: 'ended', label: 'Ended' },
                    { id: 'cancelled', label: 'Cancelled' },
                  ].map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      className={`tab-btn ${segmentFilter === chip.id ? 'active' : ''}`}
                      onClick={() => setSegmentFilter(chip.id)}
                    >
                      {chip.label}
                    </button>
                  ))}
              </div>
            )}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {scopedEventId && (
                <button
                  className="btn btn-secondary"
                  onClick={() => {
                    const next = new URLSearchParams(searchParams);
                    next.delete('eventId');
                    setSearchParams(next, { replace: true });
                  }}
                >
                  Clear Focus
                </button>
              )}
              {search && (
                <button className="btn btn-outline" onClick={() => setSearch('')}>
                  Clear Search
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {mode === 'chooser' ? (
        <div className="resale-discovery-panel card" style={{ marginTop: 14 }}>
          <div className="resale-discovery-head">
            <div>
              <h3>Choose Event Timeline</h3>
              <p>Open your upcoming/ongoing events or browse your past events in separate pages.</p>
            </div>
          </div>
          <div className="resale-destination-grid">
            <ResalePathCard
              variant="official"
              title="My Upcoming / Ongoing Events"
              subtitle="Live + Future"
              description="Manage active events and mint tickets"
              ctaLabel="Explore ongoing"
              onClick={() => navigate('/organizer/events/upcoming')}
            />
            <ResalePathCard
              variant="resale"
              title="My Past Events Archive"
              subtitle="Completed"
              description="Review completed events and historical details"
              ctaLabel="Explore past"
              onClick={() => navigate('/organizer/events/past')}
            />
          </div>
          <div style={{ marginTop: 14 }}>
            <button type="button" className="btn btn-outline" onClick={() => navigate('/organizer/events')}>
              Open unified event list
            </button>
          </div>
        </div>
      ) : (
        <div className="organizer-events-section">
          {scopedEventId && displayedEvents.length > 0 && (
            <div ref={scopedEventRef} className="card" style={{ marginBottom: 12, border: '1px solid var(--primary-300)' }}>
              <strong style={{ color: 'var(--primary-dark)' }}>Focused event</strong>
              <p style={{ margin: '6px 0 0', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                Showing organizer event #{scopedEventId} from direct Details navigation.
              </p>
              {(mode === 'upcoming' || mode === 'past') && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => goViewMyTicketsForEvent(scopedEventId)}
                  >
                    <span className="btn-icon">
                      <TicketCheck size={14} strokeWidth={1.8} aria-hidden="true" />
                    </span>
                    My tickets
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => goSellTicketsForEvent(scopedEventId)}
                  >
                    <span className="btn-icon">
                      <Tag size={14} strokeWidth={1.8} aria-hidden="true" />
                    </span>
                    Sell tickets
                  </button>
                </div>
              )}
            </div>
          )}
          <div className="section-header">
            <h3>
              {mode === 'upcoming' ? 'My Upcoming / Ongoing Events' : mode === 'past' ? 'My Past Events' : 'My Events'}
              <span className="badge">{displayedEvents.length}</span>
            </h3>
            <button className="btn btn-outline" onClick={fetchEvents}>
              <span className="btn-icon"><RefreshCw size={14} strokeWidth={1.8} aria-hidden="true" /></span> Refresh
            </button>
          </div>

          {displayedEvents.length === 0 ? (
            <div className="empty-state card">
              <div className="empty-icon">{search ? <Search size={34} strokeWidth={1.8} aria-hidden="true" /> : <CalendarDays size={34} strokeWidth={1.8} aria-hidden="true" />}</div>
              <p className="empty-title">
                {search
                  ? 'No events match your search'
                  : scopedUnknownId
                    ? `No event #${scopedEventId}`
                    : scopedWrongTimeline
                      ? 'Wrong timeline for this link'
                      : 'No events found'}
              </p>
              <p className="empty-description">
                {search
                  ? 'Try different search terms'
                  : scopedUnknownId
                    ? 'That organizer event ID is not in your list, or it was removed.'
                    : scopedWrongTimeline
                      ? mode === 'upcoming'
                        ? 'This event date is in the past — open it under Past events.'
                        : 'This event date is still upcoming — open it under Upcoming events.'
                      : 'Create your first event to get started'}
              </p>
              <div className="empty-actions">
                {scopedWrongTimeline && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() =>
                      navigate(
                        `/organizer/events/${mode === 'upcoming' ? 'past' : 'upcoming'}?eventId=${scopedEventId}`
                      )
                    }
                  >
                    Open {mode === 'upcoming' ? 'past' : 'upcoming'} events
                  </button>
                )}
                {search && (
                  <button className="btn btn-secondary" onClick={() => setSearch('')}>
                    Clear Search
                  </button>
                )}
                {!scopedWrongTimeline && (
                  <button className="btn btn-primary" onClick={() => navigate('/organizer')}>
                    Create New Event
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div>
              <p className="ticket-ui-hint">
                Primary actions stay on the card; open <strong>More</strong> for tickets, resale, listings cleanup, refunds, and hub tools.
              </p>
              <div style={{ marginBottom: '1rem' }}>
                <ExpandingEventCards
                  items={displayedEvents.map((event) => {
                    const ops = opsByEventId[String(event.eventId)];
                    const minted =
                      ops?.ticketsIndexed != null
                        ? ops.ticketsIndexed
                        : event.chain?.ticketsMinted != null
                          ? event.chain.ticketsMinted
                          : undefined;
                    const base = buildExpandingEventCardItem(event, {
                      metricsContext: 'organizer',
                      now: new Date(),
                      mintedCount: minted,
                    });
                    const extra =
                      event.status && event.status !== 'approved'
                        ? [{ key: `st-${event.eventId}`, label: String(event.status) }]
                        : undefined;
                    let ticketLine = base.ticketLine;
                    if (ops) {
                      const bits = [];
                      if (Number.isFinite(ops.activeListings)) bits.push(`${ops.activeListings} active listings`);
                      const pend = ops.refundSummary?.counts?.pending;
                      if (pend) bits.push(`${pend} refund requests`);
                      if (bits.length) ticketLine = `${ticketLine} · ${bits.join(' · ')}`;
                    }
                    return { ...base, ticketLine, extraBadges: extra };
                  })}
                  onSelect={() => {}}
                  hideDefaultSelect
                  renderActions={(item) => {
                    const selected = displayedEvents.find((e) => String(e.eventId) === String(item.eventId));
                    const isPast = selected ? new Date(selected.date) <= new Date() : false;
                    return (
                      <div className="organizer-event-card-actions">
                        <div className="organizer-event-card-actions__primary">
                          <button
                            type="button"
                            className="btn btn-outline"
                            onClick={() => navigate(`/marketplace/event/${item.eventId}`)}
                          >
                            <span className="btn-icon"><Eye size={14} strokeWidth={1.8} aria-hidden="true" /></span>
                            View details
                          </button>
                          <button
                            type="button"
                            className="btn btn-primary"
                            disabled={isPast}
                            onClick={() => navigate(`/organizer?tab=mint&eventId=${item.eventId}`)}
                          >
                            <span className="btn-icon"><Ticket size={14} strokeWidth={1.8} aria-hidden="true" /></span>
                            Mint tickets
                          </button>
                          <details className="organizer-event-card-actions__more">
                            <summary
                              className="btn btn-outline organizer-event-card-actions__more-trigger"
                              aria-label={`More actions for event ${item.eventId}`}
                            >
                              <MoreHorizontal size={16} strokeWidth={1.8} aria-hidden="true" />
                              <span className="organizer-event-card-actions__more-label">More</span>
                            </summary>
                            <div className="organizer-event-card-actions__menu" role="menu">
                              <button
                                type="button"
                                className="btn btn-secondary organizer-event-card-actions__menu-item"
                                role="menuitem"
                                onClick={() => goViewMyTicketsForEvent(item.eventId)}
                              >
                                <span className="btn-icon">
                                  <TicketCheck size={14} strokeWidth={1.8} aria-hidden="true" />
                                </span>
                                View tickets
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary organizer-event-card-actions__menu-item"
                                role="menuitem"
                                onClick={() => goSellTicketsForEvent(item.eventId)}
                              >
                                <span className="btn-icon"><Tag size={14} strokeWidth={1.8} aria-hidden="true" /></span>
                                Sell tickets
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary organizer-event-card-actions__menu-item"
                                role="menuitem"
                                onClick={() => navigate(`/marketplace/my-listings/event/${item.eventId}`)}
                              >
                                <span className="btn-icon"><LayoutList size={14} strokeWidth={1.8} aria-hidden="true" /></span>
                                Delist inventory
                              </button>
                              <div className="organizer-event-card-actions__menu-divider" aria-hidden="true" />
                              <button
                                type="button"
                                className="btn btn-outline organizer-event-card-actions__menu-item"
                                role="menuitem"
                                onClick={() => navigate('/analytics')}
                              >
                                <span className="btn-icon"><BarChart3 size={14} strokeWidth={1.8} aria-hidden="true" /></span>
                                Analytics
                              </button>
                              <button
                                type="button"
                                className="btn btn-outline organizer-event-card-actions__menu-item"
                                role="menuitem"
                                onClick={() => navigate(`/organizer?tab=refunds&eventId=${item.eventId}`)}
                              >
                                Refunds &amp; holder messages
                              </button>
                              <button
                                type="button"
                                className="btn btn-outline organizer-event-card-actions__menu-item"
                                role="menuitem"
                                onClick={() =>
                                  navigate(`/organizer?tab=myevents&highlightEventId=${item.eventId}`)
                                }
                              >
                                Validators &amp; hub
                              </button>
                            </div>
                          </details>
                        </div>
                      </div>
                    );
                  }}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Quick Actions */}
      <div className="quick-actions card">
        <h3>Quick Actions</h3>
        <div className="actions-grid">
          {[
            { path: '/organizer', icon: Sparkles, label: 'Create New Event' },
            { path: '/organizer?tab=mint', icon: Ticket, label: 'Mint Tickets' },
            { path: '/marketplace', icon: Store, label: 'View Marketplace' },
            { path: '/dashboard', icon: BarChart3, label: 'Main Dashboard' },
          ].map(link => (
            <button key={link.path} className="btn btn-secondary" onClick={() => navigate(link.path)}>
              <span className="action-icon"><link.icon size={16} strokeWidth={1.8} aria-hidden="true" /></span>
              {link.label}
            </button>
          ))}
        </div>
      </div>
    </motion.div>
  );
};

export default MyEvents;