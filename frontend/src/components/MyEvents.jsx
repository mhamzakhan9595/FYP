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

import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { eventsAPI } from '../services/api.js';
import blockchainService from '../services/blockchain.js';
import {
  Settings,
  Wallet,
  CalendarDays,
  Clock3,
  CheckCircle2,
  Ticket,
  RefreshCw,
  Search,
  Eye,
  Sparkles,
  Store,
  BarChart3,
} from 'lucide-react';
import '../AvailableEvents.css';
import '../Common.css';
import '../MyEvents.css';
import '../TicketDesignSystem.css';
import '../ResaleDiscovery.css';
import ExpandingEventCards from './ui/ExpandingEventCards';
import ResalePathCard from './ui/ResalePathCard';

const MyEvents = ({
  mode = 'chooser', // chooser | upcoming | past | all
} = {}) => {
  const { user } = useAuth();
  const navigate  = useNavigate();

  const [events,      setEvents]      = useState([]);
  const [loading,     setLoading]     = useState(true);
  const [error,       setError]       = useState('');
  const [filter,      setFilter]      = useState('all');
  const [search,      setSearch]      = useState('');
  const [realBalance, setRealBalance] = useState('');
  const [stats, setStats] = useState({
    total: 0, upcoming: 0, past: 0, active: 0, totalTickets: 0, revenue: '0',
  });

  useEffect(() => {
    if (user?.wallet) {
      fetchEvents();
      checkBalance();
    } else {
      navigate('/connect');
    }
  }, [user?.wallet]);

  const checkBalance = async () => {
    try {
      const balance = await blockchainService.getRealBalance();
      setRealBalance(balance);
    } catch (err) {
      console.error('Balance error:', err);
    }
  };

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

  const formatAddress = (address) =>
    address ? `${address.slice(0, 6)}...${address.slice(-4)}` : '';

  const formatDate = (dateString) =>
    new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric', month: 'short', day: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });

  const filteredEvents = events.filter(event => {
    const eventDate = new Date(event.date);
    const now       = new Date();
    const effectiveFilter = mode === 'upcoming' || mode === 'past' ? mode : filter;

    const matchesSearch = search === '' ||
      (event.name && event.name.toLowerCase().includes(search.toLowerCase())) ||
      (event.description && event.description.toLowerCase().includes(search.toLowerCase())) ||
      (event.venue && event.venue.toLowerCase().includes(search.toLowerCase()));

    if (effectiveFilter === 'upcoming') return eventDate > now && matchesSearch;
    if (effectiveFilter === 'past')     return eventDate <= now && matchesSearch;
    if (effectiveFilter === 'active')   return event.isActive && matchesSearch;
    return matchesSearch;
  });

  const getEventStatus = (event) => {
    const eventDate = new Date(event.date);
    const now       = new Date();
    if (eventDate > now) return { label: 'Upcoming', class: 'upcoming' };
    return { label: 'Past', class: 'past' };
  };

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
      {/* Header */}
      <div className="page-header">
        <div>
          <h2>My Events</h2>
          <p className="page-subtitle">Manage all your created events</p>
          <div className="organizer-info">
            <div className="status-dot connected" />
            <span className="organizer-address">Organizer: {formatAddress(user?.wallet)}</span>
          </div>
        </div>
        <div className="header-actions">
          <button className="btn btn-primary" onClick={() => navigate('/organizer')}>
            <span className="btn-icon"><Settings size={16} strokeWidth={1.8} aria-hidden="true" /></span> Event Management
          </button>
          <button onClick={() => navigate(eventsBasePath)} className="btn btn-outline" style={{ fontSize: '13px', padding: '6px 12px' }}>
            Back
          </button>



          
        </div>
      </div>

      {error && <div className="error-message">{error}</div>}

      <div className="resale-discovery-panel card" style={{ marginBottom: 14 }}>
        <div className="resale-discovery-head">
          <div>
            <h3>Resale Discovery Intelligence</h3>
            <p>
              {mode === 'past'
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
              <div className="filter-tabs">
                {[
                  { id: 'all',      label: 'All Events' },
                  { id: 'upcoming', label: 'Upcoming' },
                  { id: 'past',     label: 'Past' },
                  { id: 'active',   label: 'Active' },
                ].map(tab => (
                  <button
                    key={tab.id}
                    className={`tab-btn ${filter === tab.id ? 'active' : ''}`}
                    onClick={() => setFilter(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {search && (
                <button className="btn btn-outline" onClick={() => setSearch('')}>
                  Clear Search
                </button>
              )}
              <button className="btn btn-outline" onClick={() => navigate(myEventsBasePath)}>
                Back to My Events Home
              </button>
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
        </div>
      ) : (
        <div className="organizer-events-section">
          <div className="section-header">
            <h3>
              {mode === 'upcoming' ? 'My Upcoming / Ongoing Events' : mode === 'past' ? 'My Past Events' : 'My Events'}
              <span className="badge">{filteredEvents.length}</span>
            </h3>
            <button className="btn btn-outline" onClick={fetchEvents}>
              <span className="btn-icon"><RefreshCw size={14} strokeWidth={1.8} aria-hidden="true" /></span> Refresh
            </button>
          </div>

          {filteredEvents.length === 0 ? (
            <div className="empty-state card">
              <div className="empty-icon">{search ? <Search size={34} strokeWidth={1.8} aria-hidden="true" /> : <CalendarDays size={34} strokeWidth={1.8} aria-hidden="true" />}</div>
              <p className="empty-title">
                {search ? 'No events match your search' : 'No events found'}
              </p>
              <p className="empty-description">
                {search ? 'Try different search terms' : 'Create your first event to get started'}
              </p>
              <div className="empty-actions">
                {search && (
                  <button className="btn btn-secondary" onClick={() => setSearch('')}>
                    Clear Search
                  </button>
                )}
                <button className="btn btn-primary" onClick={() => navigate('/organizer')}>
                  Create New Event
                </button>
              </div>
            </div>
          ) : (
            <div>
              <p style={{ margin: '0 0 14px', color: '#64748b', fontSize: '0.85rem' }}>
                Use the buttons on each event card to open public details or jump to minting.
              </p>
              <div style={{ marginBottom: '1rem' }}>
                <ExpandingEventCards
                  items={filteredEvents.map((event) => ({
                    id: String(event.eventId),
                    eventId: event.eventId,
                    eventName: event.name,
                    eventVenue: event.venue || 'Venue unavailable',
                    eventDateLabel: event.date ? new Date(event.date).toLocaleString() : 'Date TBC',
                    ticketsCount: Number(event.maxTickets || 0),
                  }))}
                  onSelect={() => {}}
                  hideDefaultSelect
                  renderActions={(item) => {
                    const selected = filteredEvents.find((e) => String(e.eventId) === String(item.eventId));
                    const isPast = selected ? new Date(selected.date) <= new Date() : false;
                    return (
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-outline"
                          onClick={() => navigate(`/events/${item.eventId}`)}
                        >
                          <span className="btn-icon"><Eye size={14} strokeWidth={1.8} aria-hidden="true" /></span> Description
                        </button>
                        {isPast ? (
                          <button type="button" className="btn btn-secondary" disabled>
                            <span className="btn-icon"><Clock3 size={14} strokeWidth={1.8} aria-hidden="true" /></span> Minting Closed
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => navigate(`/organizer?tab=mint&eventId=${item.eventId}`)}
                          >
                            <span className="btn-icon"><Ticket size={14} strokeWidth={1.8} aria-hidden="true" /></span> Mint Tickets
                          </button>
                        )}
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