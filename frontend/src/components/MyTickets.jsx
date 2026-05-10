import React, { useMemo, useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate, useParams, useSearchParams, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { eventsAPI, ticketsAPI } from '../services/api.js';
import TicketCard from './TicketCard';
import {
  RefreshCw,
  Ticket,
  CheckCircle2,
  Inbox,
  ShoppingBag,
  Wallet,
  BarChart3,
  CalendarDays,
  Eye,
  Tag,
  TicketCheck,
} from 'lucide-react';
import "../AvailableEvents.css";
import "../Common.css";
import "../MyTickets.css";
import "../TicketDesignSystem.css";
import "../ResaleDiscovery.css";
import ExpandingEventCards from './ui/ExpandingEventCards';
import {
  buildExpandingEventCardItem,
  eventIsCancelled,
} from '../utils/eventCardPresentation.js';
import { ticketLifecycleBlocksSecondaryMarketActions } from '../utils/marketplaceDisplay.js';
import ResalePathCard from './ui/ResalePathCard';
import { MarketplacePageHero } from './ui/AppPageHeader';

function ticketMatchesLifecycleFilter(ticket, ev, lifecycleFilter, now) {
  const rs = ticket.refundState || 'none';
  const refunded = rs === 'refunded' || rs === 'partially_refunded';
  const eventDate = ev?.date ? new Date(ev.date) : null;
  const evPast = eventDate && !Number.isNaN(eventDate.getTime()) && eventDate <= now;

  switch (lifecycleFilter) {
    case 'all':
      return true;
    case 'active':
      return (
        !ticket.isUsed &&
        !eventIsCancelled(ev) &&
        eventDate &&
        !Number.isNaN(eventDate.getTime()) &&
        eventDate > now
      );
    case 'past':
      return Boolean(evPast && !eventIsCancelled(ev));
    case 'cancelled':
      return eventIsCancelled(ev);
    case 'collectible':
      return rs === 'collectible_only' || Boolean(ticket.isUsed && evPast);
    case 'refunded':
      return refunded;
    default:
      return true;
  }
}

const MyTickets = ({
  mode = 'all', // all | chooser | upcoming | past | event
} = {}) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const ticketsBackFromNav =
    typeof location.state?.ticketsBack === 'string' && location.state.ticketsBack.startsWith('/tickets/')
      ? location.state.ticketsBack
      : null;
  const { eventId: routeEventId } = useParams();
  const [searchParams] = useSearchParams();
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all'); // all | active | used (route-scoped modes)
  const [lifecycleFilter, setLifecycleFilter] = useState('all');
  const [sortOrder, setSortOrder] = useState('default'); // default | new | old
  const [selectedEventKey, setSelectedEventKey] = useState('');
  const [eventMap, setEventMap] = useState({});
  const tokenIdQuery = searchParams.get('tokenId');
  const isEventMode = mode === 'event' && Boolean(routeEventId);

  useEffect(() => {
    if (user?.wallet) {
      fetchTickets();
    } else {
      navigate('/connect');
    }
  }, [user?.wallet]);

  const fetchTickets = async () => {
    try {
      setLoading(true);
      const [ticketsResponse, eventsResponse] = await Promise.all([
        ticketsAPI.getOwnedTickets(user.wallet),
        eventsAPI.getEvents(),
      ]);
      const nextEventMap = {};
      (eventsResponse.events || []).forEach((event) => {
        nextEventMap[String(event.eventId)] = event;
      });
      setEventMap(nextEventMap);
      setTickets(ticketsResponse.tickets || []);
    } catch (error) {
      console.error('Error fetching tickets:', error);
      setError('Failed to load your tickets. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const now = new Date();
  const timelineFilteredTickets = useMemo(() => {
    if (tokenIdQuery) {
      return tickets.filter((ticket) => String(ticket.tokenId) === String(tokenIdQuery));
    }
    if (isEventMode) {
      return tickets.filter((ticket) => String(ticket.eventId) === String(routeEventId));
    }
    if (mode === 'upcoming') {
      return tickets.filter((ticket) => {
        const ev = eventMap[String(ticket.eventId)];
        if (!ev?.date) return true;
        return new Date(ev.date) > now;
      });
    }
    if (mode === 'past') {
      return tickets.filter((ticket) => {
        const ev = eventMap[String(ticket.eventId)];
        if (!ev?.date) return false;
        return new Date(ev.date) <= now;
      });
    }
    return tickets;
  }, [tickets, eventMap, mode, tokenIdQuery, isEventMode, routeEventId]);

  const filteredTickets = useMemo(() => {
    let list = timelineFilteredTickets;
    if (mode === 'all') {
      list = list.filter((ticket) => {
        const ev = eventMap[String(ticket.eventId)];
        return ticketMatchesLifecycleFilter(ticket, ev, lifecycleFilter, now);
      });
    } else {
      list = list.filter((ticket) => {
        if (filter === 'active') return !ticket.isUsed;
        if (filter === 'used') return ticket.isUsed;
        return true;
      });
    }
    return list;
    // `now` is read from outer scope; omitting it avoids recomputing every render. Data/ticket updates still refresh.
  }, [timelineFilteredTickets, eventMap, mode, lifecycleFilter, filter]);

  const groupedTickets = useMemo(() => filteredTickets.reduce((acc, ticket) => {
    const ev = eventMap[String(ticket.eventId)] || {};
    const key = `${ticket.eventId ?? 'unknown'}::${ev.name || `Event #${ticket.eventId || 'N/A'}`}`;
    if (!acc[key]) {
      acc[key] = {
        eventId: ticket.eventId,
        eventName: ev.name || `Event #${ticket.eventId || 'N/A'}`,
        eventVenue: ev.venue || null,
        eventDate: ev.date || null,
        items: [],
      };
    }
    acc[key].items.push(ticket);
    return acc;
  }, {}), [filteredTickets, eventMap]);
  const groupedEntries = Object.entries(groupedTickets);

  const sortedGroupedEntries = useMemo(() => {
    const entries = [...groupedEntries];
    if (mode !== 'all') return entries;

    const meta = ([, group]) => {
      const ev = eventMap[String(group.eventId)] || {};
      const created = ev.createdAt ? new Date(ev.createdAt).getTime() : Number(group.eventId) || 0;
      const date = ev.date ? new Date(ev.date).getTime() : 0;
      return { created, date };
    };

    if (sortOrder === 'new') {
      entries.sort((a, b) => meta(b).created - meta(a).created);
    } else if (sortOrder === 'old') {
      entries.sort((a, b) => meta(a).created - meta(b).created);
    } else {
      entries.sort((a, b) => meta(b).date - meta(a).date);
    }
    return entries;
  }, [groupedEntries, mode, sortOrder, eventMap]);

  useEffect(() => {
    if (!groupedEntries.length) setSelectedEventKey('');
  }, [groupedEntries]);

  useEffect(() => {
    setLifecycleFilter('all');
    setSortOrder('default');
  }, [mode, routeEventId, tokenIdQuery]);

  const stats = {
    total: timelineFilteredTickets.length,
    active: timelineFilteredTickets.filter(t => !t.isUsed).length,
    used: timelineFilteredTickets.filter(t => t.isUsed).length
  };
  const ticketsBasePath = '/tickets';

  const marketplaceSellBack =
    mode === 'past'
      ? '/marketplace/sell/past'
      : mode === 'upcoming'
        ? '/marketplace/sell/upcoming'
        : '/marketplace/sell';
  const ticketsCollectionBack =
    mode === 'past' ? '/tickets/past' : mode === 'upcoming' ? '/tickets/upcoming' : '/tickets';

  const goSellTicketsForEvent = (eventId) => {
    navigate(`/marketplace/sell/event/${eventId}`, {
      state: { sellBack: marketplaceSellBack },
    });
  };

  const goViewMyTicketsForEvent = (eventId) => {
    navigate(`/tickets/event/${eventId}`, {
      state: { ticketsBack: ticketsCollectionBack },
    });
  };

  if (loading) {
    return (
      <div className="loading-container">
        <div className="loading-spinner-large">
          <div className="spinner"></div>
          <p>Loading your tickets...</p>
        </div>
      </div>
    );
  }

  return (
    <motion.div 
      className="my-tickets-page ticket-ui"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
    >
      <MarketplacePageHero
        eyebrow="NFT ticket inventory"
        icon={Ticket}
        title="My Tickets"
        subtitle="Your collection — status, redemption, and resale in one premium view."
      />

      {error && (
        <div className="error-message">
          {error}
        </div>
      )}

      {tokenIdQuery &&
        !loading &&
        timelineFilteredTickets.length === 0 && (
          <div className="card" style={{ marginBottom: 14, padding: '1rem', border: '1px solid var(--border-subtle, rgba(245,158,11,0.45))' }}>
            <p style={{ margin: 0, fontWeight: 600 }}>
              {tickets.length === 0
                ? `No tickets in your wallet (requested #${tokenIdQuery})`
                : `Ticket #${tokenIdQuery} is not in your wallet`}
            </p>
            <p style={{ margin: '8px 0 0', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
              From marketplace browse, “View details” goes to your tickets only when you are the listing seller. Otherwise
              you are sent to the event page.
            </p>
            <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button type="button" className="btn btn-primary" onClick={() => navigate('/tickets')}>
                Show all my tickets
              </button>
              <button type="button" className="btn btn-outline" onClick={() => navigate('/marketplace/browse')}>
                Back to marketplace
              </button>
            </div>
          </div>
        )}

      <div className="resale-discovery-panel card" style={{ marginBottom: 14 }}>
        <div className="resale-discovery-head">
          <div>
            <h3>{mode === 'all' ? 'Your ticket portfolio' : 'Resale Discovery Intelligence'}</h3>
            <p>
              {mode === 'all'
                ? 'One list for every event you hold — filter by lifecycle, then open tickets or list for resale.'
                : mode === 'past'
                  ? 'Past-event ticket ownership and redemption scope.'
                  : mode === 'upcoming'
                    ? 'Upcoming-event tickets ready for entry or resale.'
                    : 'Ticket portfolio intelligence grouped by event timelines.'}
            </p>
          </div>
        </div>
        <div className="resale-discovery-grid">
          <div className="resale-discovery-card">
            <p>Total Tickets</p>
            <strong>{stats.total}</strong>
            <span>Tickets in current scope</span>
          </div>
          <div className="resale-discovery-card">
            <p>Active Tickets</p>
            <strong>{stats.active}</strong>
            <span>Available for entry or transfer</span>
          </div>
          <div className="resale-discovery-card">
            <p>Used Tickets</p>
            <strong>{stats.used}</strong>
            <span>Already redeemed</span>
          </div>
          <div className="resale-discovery-card">
            <p>Events Covered</p>
            <strong>{groupedEntries.length}</strong>
            <span>Distinct events in this view</span>
          </div>
        </div>
        <div className="resale-benchmark-actions">
          <button type="button" className="btn btn-outline" onClick={fetchTickets}>
            <RefreshCw size={14} strokeWidth={1.8} aria-hidden="true" />Refresh
          </button>
        </div>
      </div>

      {mode === 'chooser' && !tokenIdQuery ? (
        <div className="resale-discovery-panel card" style={{ marginTop: 14 }}>
          <div className="resale-discovery-head">
            <div>
              <h3>Choose Ticket Timeline</h3>
              <p>Open upcoming/ongoing tickets or browse your past-event tickets.</p>
            </div>
          </div>
          <div className="resale-destination-grid">
            <ResalePathCard
              variant="official"
              title="Upcoming / Ongoing Tickets"
              subtitle="Live + Future"
              description="Tickets for events that are upcoming or ongoing"
              ctaLabel="Explore ongoing"
              onClick={() => navigate('/tickets/upcoming')}
            />
            <ResalePathCard
              variant="resale"
              title="Past Tickets Archive"
              subtitle="Completed"
              description="Tickets for events that already concluded"
              ctaLabel="Explore past"
              onClick={() => navigate('/tickets/past')}
            />
          </div>
          <div style={{ marginTop: 14 }}>
            <button type="button" className="btn btn-outline" onClick={() => navigate('/tickets')}>
              Open unified ticket list
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="filter-tabs card">
            <div className="tabs" style={{ flexWrap: 'wrap', gap: 8 }}>
              {mode === 'all' ? (
                <>
                  {[
                    { id: 'all', label: 'All' },
                    { id: 'active', label: 'Active' },
                    { id: 'past', label: 'Past' },
                    { id: 'cancelled', label: 'Cancelled' },
                    { id: 'collectible', label: 'Collectible' },
                    { id: 'refunded', label: 'Refunded' },
                  ].map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      className={`tab-btn ${lifecycleFilter === chip.id ? 'active' : ''}`}
                      onClick={() => setLifecycleFilter(chip.id)}
                    >
                      {chip.label}
                    </button>
                  ))}
                  <span style={{ width: '100%', height: 0, flexBasis: '100%' }} aria-hidden />
                  {[
                    { id: 'default', label: 'Sort · Default' },
                    { id: 'new', label: 'New' },
                    { id: 'old', label: 'Old' },
                  ].map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      className={`tab-btn ${sortOrder === chip.id ? 'active' : ''}`}
                      onClick={() => setSortOrder(chip.id)}
                    >
                      {chip.label}
                    </button>
                  ))}
                  <button type="button" className="tab-btn" onClick={() => navigate('/tickets/timeline')}>
                    Classic timeline
                  </button>
                </>
              ) : (
                <>
                  <button
                    className={`tab-btn ${filter === 'all' ? 'active' : ''}`}
                    onClick={() => setFilter('all')}
                  >
                    All Tickets ({stats.total})
                  </button>
                  <button
                    className={`tab-btn ${filter === 'active' ? 'active' : ''}`}
                    onClick={() => setFilter('active')}
                  >
                    Active ({stats.active})
                  </button>
                  <button
                    className={`tab-btn ${filter === 'used' ? 'active' : ''}`}
                    onClick={() => setFilter('used')}
                  >
                    Used ({stats.used})
                  </button>
                  <button className="tab-btn" onClick={() => navigate(ticketsBasePath)}>
                    Tickets Home
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="tickets-section">
            <div className="section-header">
              <h3>
                {isEventMode
                  ? `Tickets for ${eventMap[String(routeEventId)]?.name || `Event #${routeEventId}`}`
                  : mode === 'upcoming'
                    ? 'My Upcoming / Ongoing Tickets'
                    : mode === 'past'
                      ? 'My Past Tickets'
                      : mode === 'all'
                        ? 'My Tickets'
                        : 'My Tickets'}
                <span className="badge">{filteredTickets.length}</span>
              </h3>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {isEventMode && ticketsBackFromNav && (
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => navigate(ticketsBackFromNav)}
                    title={ticketsBackFromNav}
                  >
                    Back to timeline
                  </button>
                )}
                <button 
                  className="btn btn-outline"
                  onClick={fetchTickets}
                >
                  Refresh
                </button>
              </div>
            </div>
            
            {filteredTickets.length === 0 ? (
              <div className="empty-state ticket-empty-state">
                <div className="empty-icon">
                  {filter === 'active' ? <Ticket size={34} strokeWidth={1.8} aria-hidden="true" /> : filter === 'used' ? <CheckCircle2 size={34} strokeWidth={1.8} aria-hidden="true" /> : <Inbox size={34} strokeWidth={1.8} aria-hidden="true" />}
                </div>
                <p className="empty-title">
                  {filter === 'all' && 'No tickets yet'}
                  {filter === 'active' && 'No active tickets'}
                  {filter === 'used' && 'No used tickets'}
                </p>
                <p className="empty-description">
                  {filter === 'all' && 'Purchase tickets from events to get started'}
                  {filter === 'active' && 'All your tickets have been used or check other filters'}
                  {filter === 'used' && 'Your used tickets will appear here'}
                </p>
                {filter !== 'all' && (
                  <button 
                    className="btn btn-primary"
                    onClick={() => setFilter('all')}
                  >
                    View All Tickets
                  </button>
                )}
              </div>
            ) : isEventMode ? (
              <div className="tickets-grid">
                {filteredTickets.map(ticket => (
                  <TicketCard 
                    key={ticket.tokenId} 
                    ticket={ticket} 
                    eventInfo={eventMap[String(ticket.eventId)]}
                    onRefresh={fetchTickets}
                  />
                ))}
              </div>
            ) : (
              <div>
                <p className="ticket-ui-hint">
                  {mode === 'all'
                    ? 'Ownership-focused cards: open your tickets for this event, or list eligible seats for resale.'
                    : 'Use the buttons on each event card to view your ticket inventory or list for resale.'}
                </p>
                <div style={{ marginBottom: '1rem' }}>
                  <ExpandingEventCards
                    items={sortedGroupedEntries.map(([key, group]) => {
                      const ev = eventMap[String(group.eventId)] || {};
                      const merged = {
                        ...ev,
                        eventId: group.eventId,
                        name: group.eventName || ev.name,
                        venue: group.eventVenue ?? ev.venue,
                        date: group.eventDate || ev.date,
                      };
                      return buildExpandingEventCardItem(merged, {
                        metricsContext: 'myTickets',
                        ticketsOwned: group.items.length,
                        now: new Date(),
                      });
                    })}
                    onSelect={() => {}}
                    hideDefaultSelect
                    renderActions={(item) => {
                      const ev = eventMap[String(item.eventId)];
                      const group = sortedGroupedEntries.find(
                        ([, g]) => String(g.eventId) === String(item.eventId)
                      )?.[1];
                      const items = group?.items || [];
                      const canSell = items.some(
                        (t) =>
                          !t.isUsed &&
                          !ticketLifecycleBlocksSecondaryMarketActions(t) &&
                          !eventIsCancelled(ev)
                      );
                      return (
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                          <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => goViewMyTicketsForEvent(item.eventId)}
                          >
                            <span className="btn-icon">
                              <TicketCheck size={14} strokeWidth={1.8} aria-hidden="true" />
                            </span>{' '}
                            View tickets
                          </button>
                          {canSell ? (
                            <button
                              type="button"
                              className="btn btn-secondary"
                              onClick={() => goSellTicketsForEvent(item.eventId)}
                            >
                              <span className="btn-icon"><Tag size={14} strokeWidth={1.8} aria-hidden="true" /></span>{' '}
                              Sell eligible tickets
                            </button>
                          ) : null}
                          <button
                            type="button"
                            className="btn btn-outline"
                            style={{ fontSize: '0.85rem' }}
                            onClick={() => navigate(`/marketplace/event/${item.eventId}`)}
                          >
                            <span className="btn-icon"><Eye size={14} strokeWidth={1.8} aria-hidden="true" /></span>
                            Event page
                          </button>
                        </div>
                      );
                    }}
                  />
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* Quick Actions */}
      <div className="quick-actions card">
        <h3>Quick Actions</h3>
        <div className="actions-grid">
          <button 
            className="btn btn-secondary"
            onClick={() => navigate('/marketplace/browse')}
          >
            <span className="action-icon"><ShoppingBag size={16} strokeWidth={1.8} aria-hidden="true" /></span>
            Buy More Tickets
          </button>
          <button 
            className="btn btn-secondary"
            onClick={() => navigate('/marketplace/sell')}
            disabled={stats.active === 0}
          >
            <span className="action-icon"><Wallet size={16} strokeWidth={1.8} aria-hidden="true" /></span>
            Sell Tickets
          </button>
          <button 
            className="btn btn-secondary"
            onClick={() => navigate('/dashboard')}
          >
            <span className="action-icon"><BarChart3 size={16} strokeWidth={1.8} aria-hidden="true" /></span>
            View Dashboard
          </button>
          <button 
            className="btn btn-secondary"
            onClick={() => navigate('/marketplace/events')}
          >
            <span className="action-icon"><CalendarDays size={16} strokeWidth={1.8} aria-hidden="true" /></span>
            Browse Events
          </button>
        </div>
      </div>
    </motion.div>
  );
};

export default MyTickets;