import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { eventsAPI, ticketsAPI } from '../services/api.js';
import TicketCard from './TicketCard';
import { RefreshCw, Ticket, CheckCircle2, Inbox, ShoppingBag, Wallet, BarChart3, CalendarDays } from 'lucide-react';
import "../AvailableEvents.css";
import "../Common.css";
import "../MyTickets.css";
import "../TicketDesignSystem.css";
const MyTickets = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all'); // 'all', 'active', 'used'
  const [eventMap, setEventMap] = useState({});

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

  const handleLogout = () => {
    logout();
    navigate('/connect');
  };

  const formatAddress = (address) => {
    if (!address) return '';
    return `${address.slice(0, 10)}...${address.slice(-8)}`;
  };

  const filteredTickets = tickets.filter(ticket => {
    if (filter === 'active') return !ticket.isUsed;
    if (filter === 'used') return ticket.isUsed;
    return true;
  });

  const stats = {
    total: tickets.length,
    active: tickets.filter(t => !t.isUsed).length,
    used: tickets.filter(t => t.isUsed).length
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
      <div className="page-header">
        <div>
          <h2>My Tickets</h2>
          <div className="wallet-info">
            <div className="status-dot connected" />
            <span className="wallet-address">
              {formatAddress(user?.wallet)}
            </span>
          </div>
        </div>
        <div className="header-actions">
          <button 
            className="btn btn-secondary" 
            onClick={() => navigate('/dashboard')}
          >
            Back to Dashboard
          </button>
          <button 
            className="btn btn-secondary" 
            onClick={handleLogout}
          >
            Logout
          </button>
        </div>
      </div>

      {error && (
        <div className="error-message">
          {error}
        </div>
      )}

      {/* Stats Overview */}
      <div className="stats-overview card">
        <h3>Ticket Overview</h3>
        <div className="stats-grid">
          <div className="stat-item" onClick={() => setFilter('all')}>
            <div className="stat-value">{stats.total}</div>
            <p>Total Tickets</p>
          </div>
          <div className="stat-item" onClick={() => setFilter('active')}>
            <div className="stat-value">{stats.active}</div>
            <p>Active Tickets</p>
          </div>
          <div className="stat-item" onClick={() => setFilter('used')}>
            <div className="stat-value">{stats.used}</div>
            <p>Used Tickets</p>
          </div>
          <div className="stat-item" onClick={fetchTickets}>
            <div className="stat-value"><RefreshCw size={16} strokeWidth={1.8} aria-hidden="true" /></div>
            <p>Refresh Data</p>
          </div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="filter-tabs card">
        <div className="tabs">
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
        </div>
      </div>

      {/* Tickets Grid */}
      <div className="tickets-section">
        <div className="section-header">
          <h3>
            {filter === 'all' && 'All Tickets'}
            {filter === 'active' && 'Active Tickets'}
            {filter === 'used' && 'Used Tickets'}
            <span className="badge">{filteredTickets.length}</span>
          </h3>
          <button 
            className="btn btn-outline"
            onClick={fetchTickets}
          >
            Refresh
          </button>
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
        ) : (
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
        )}
      </div>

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
            onClick={() => navigate('/events')}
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