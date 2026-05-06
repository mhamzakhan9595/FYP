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

const MyEvents = () => {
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

  const matchesSearch = search === '' ||
    (event.name && event.name.toLowerCase().includes(search.toLowerCase())) ||
    (event.description && event.description.toLowerCase().includes(search.toLowerCase())) ||
    (event.venue && event.venue.toLowerCase().includes(search.toLowerCase()));

    if (filter === 'upcoming') return eventDate > now && matchesSearch;
    if (filter === 'past')     return eventDate <= now && matchesSearch;
    if (filter === 'active')   return event.isActive && matchesSearch;
    return matchesSearch;
  });

  const getEventStatus = (event) => {
    const eventDate = new Date(event.date);
    const now       = new Date();
    if (eventDate > now) return { label: 'Upcoming', class: 'upcoming' };
    return { label: 'Past', class: 'past' };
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
          <button className="btn btn-secondary" onClick={() => navigate('/dashboard')}>
            Back to Dashboard
          </button>
        </div>
      </div>

      {error && <div className="error-message">{error}</div>}

      {/* Stats */}
      <div className="stats-overview card">
        <div className="stats-header">
          <h3>Event Statistics</h3>
          {realBalance && (
            <div className="balance-display">
              <span className="balance-icon"><Wallet size={16} strokeWidth={1.8} aria-hidden="true" /></span>
              Balance: {realBalance} ETH
            </div>
          )}
        </div>
        <div className="stats-grid">
          {[
            { icon: CalendarDays, value: stats.total, label: 'Total Events', onClick: () => setFilter('all') },
            { icon: Clock3, value: stats.upcoming, label: 'Upcoming', onClick: () => setFilter('upcoming') },
            { icon: CheckCircle2, value: stats.past, label: 'Past Events', onClick: () => setFilter('past') },
            { icon: Ticket, value: stats.totalTickets, label: 'Total Tickets', onClick: () => navigate('/organizer') },
            { icon: Wallet, value: `${stats.revenue} ETH`, label: 'Potential Revenue', onClick: fetchEvents },
          ].map(s => (
            <div key={s.label} className="stat-card primary" onClick={s.onClick} style={{ cursor: 'pointer' }}>
              <div className="stat-icon"><s.icon size={18} strokeWidth={1.8} aria-hidden="true" /></div>
              <div className="stat-content">
                <div className="stat-value">{s.value}</div>
                <div className="stat-label">{s.label}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Search & Filter */}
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
        </div>
      </div>

      {/* Events Grid */}
      <div className="organizer-events-section">
        <div className="section-header">
          <h3>
            {filter === 'all'      && 'All Events'}
            {filter === 'upcoming' && 'Upcoming Events'}
            {filter === 'past'     && 'Past Events'}
            {filter === 'active'   && 'Active Events'}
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
          <div className="organizer-events-grid">
            {filteredEvents.map(event => {
              const status    = getEventStatus(event);
              const eventDate = new Date(event.date);

              return (
                <div key={event.eventId} className={`card organizer-event-card ${status.class === 'past' ? 'past-event' : ''}`}>
                  <div className="event-header">
                    <div className="event-title-row">
                      <h4>{event.name}</h4>
                      <div className="event-id">ID: #{event.eventId}</div>
                    </div>
                    <p className="event-description">{event.description}</p>
                    <div className="event-meta">
                      <span className={`status-badge ${status.class}`}>{status.label}</span>
                      <span className="event-date">
                        <span className="date-icon"><CalendarDays size={14} strokeWidth={1.8} aria-hidden="true" /></span>
                        {formatDate(event.date)}
                      </span>
                    </div>
                  </div>

                  <div className="event-details-grid">
                    <div className="detail-item">
                      <div className="detail-label">Venue</div>
                      <div className="detail-value">{event.venue}</div>
                    </div>
                    <div className="detail-item">
                      <div className="detail-label">Tickets</div>
                      <div className="detail-value">{event.maxTickets}</div>
                    </div>
                    <div className="detail-item">
                      <div className="detail-label">Price</div>
                      <div className="detail-value price">{event.ticketPrice} ETH</div>
                    </div>
                    <div className="detail-item">
                      <div className="detail-label">Max Resales</div>
                      <div className="detail-value">{event.maxResales || 3}</div>
                    </div>
                    <div className="detail-item">
                      <div className="detail-label">Royalty</div>
                      <div className="detail-value">{(event.royaltyBps / 100) || 5}%</div>
                    </div>
                    <div className="detail-item">
                      <div className="detail-label">Created</div>
                      <div className="detail-value">
                        {event.createdAt ? formatDate(event.createdAt) : 'N/A'}
                      </div>
                    </div>
                  </div>

                  <div className="event-actions">
                    {status.class !== 'past' ? (
                      <button
                        className="btn btn-primary"
                        onClick={() => navigate(`/organizer?tab=mint&eventId=${event.eventId}`)}
                      >
                        <span className="btn-icon"><Ticket size={14} strokeWidth={1.8} aria-hidden="true" /></span> Mint Tickets
                      </button>
                    ) : (
                      <button className="btn btn-secondary" disabled>
                        <span className="btn-icon"><Clock3 size={14} strokeWidth={1.8} aria-hidden="true" /></span> Minting Closed
                      </button>
                    )}

                    <button
                      className="btn btn-outline"
                      onClick={() => navigate(`/events`)}
                    >
                      <span className="btn-icon"><Eye size={14} strokeWidth={1.8} aria-hidden="true" /></span> View Public
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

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