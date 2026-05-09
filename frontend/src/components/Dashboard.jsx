import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ticketsAPI, eventsAPI, marketplaceAPI } from '../services/api.js';
import blockchainService from '../services/blockchain.js';
import {
  Ticket,
  CalendarDays,
  ShoppingBag,
  Wallet,
  Briefcase,
  BarChart3,
  RefreshCw,
  AlertTriangle,
  X,
  CheckCircle2,
  ArrowRight,
  Link2,
  Zap,
  ShieldCheck,
} from 'lucide-react';
import { DashboardHero } from './ui/AppPageHeader';
import { listTxHistory } from '../utils/txHistory.js';
import { explorerTxUrl } from '../utils/explorerTxUrl.js';
import "../AvailableEvents.css";
import "../Common.css";
import "../TicketDesignSystem.css";

import "../Dashboard.css";
const Dashboard = () => {
  const { user, userRole } = useAuth();
  const navigate = useNavigate();
  const [tickets, setTickets] = useState([]);
  const [events, setEvents] = useState([]);
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [realBalance, setRealBalance] = useState('');
  const [quickStats, setQuickStats] = useState({
    totalTickets: 0,
    activeTickets: 0,
    usedTickets: 0,
    totalEvents: 0,
    activeListings: 0,
    walletBalance: '0.00'
  });

  useEffect(() => {
    if (user?.wallet) {
      fetchDashboardData();
    }
  }, [user?.wallet]);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      
      // Fetch all data in parallel for better performance
      const [ticketsResponse, eventsResponse, listingsResponse] = await Promise.all([
        ticketsAPI.getOwnedTickets(user.wallet),
        eventsAPI.getEvents(),
        marketplaceAPI.getListings(true)
      ]);

      setTickets(ticketsResponse.tickets || []);
      setEvents(eventsResponse.events || []);
      setListings(listingsResponse.listings || []);

      // Get wallet balance
      const balance = await blockchainService.getRealBalance();
      setRealBalance(balance);

      // Calculate stats
      const userTickets = ticketsResponse.tickets || [];
      const allEvents = eventsResponse.events || [];
      const activeListings = listingsResponse.listings || [];

      setQuickStats({
        totalTickets: userTickets.length,
        activeTickets: userTickets.filter(t => !t.isUsed).length,
        usedTickets: userTickets.filter(t => t.isUsed).length,
        totalEvents: allEvents.length,
        activeListings: activeListings.length,
        walletBalance: balance || '0.00'
      });

    } catch (error) {
      console.error('Error fetching dashboard data:', error);
      setError('Failed to load dashboard data. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const formatNumber = (num) => {
    return new Intl.NumberFormat('en-US').format(num);
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  };

  const getRecentTickets = () => {
    return [...tickets]
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 3);
  };

  const getUpcomingEvents = () => {
    const now = new Date();
    return [...events]
      .filter(event => new Date(event.date) > now)
      .sort((a, b) => new Date(a.date) - new Date(b.date))
      .slice(0, 3);
  };

  const quickActions = [
    {
      id: 'my-tickets',
      title: 'View My Tickets',
      description: 'Manage all your tickets',
      icon: Ticket,
      path: '/tickets',
      color: 'primary',
      count: quickStats.totalTickets
    },
    {
      id: 'browse-events',
      title: 'Browse Events',
      description: 'Discover events to attend',
      icon: CalendarDays,
      path: '/marketplace/events',
      color: 'success',
      count: quickStats.totalEvents
    },
    {
      id: 'buy-tickets',
      title: 'Buy Tickets',
      description: 'Purchase from marketplace',
      icon: ShoppingBag,
      path: '/marketplace/browse',
      color: 'warning',
      count: quickStats.activeListings
    },
    {
      id: 'sell-tickets',
      title: 'Sell Tickets',
      description: 'List tickets for sale',
      icon: Wallet,
      path: '/marketplace/sell',
      color: 'info',
      count: quickStats.activeTickets
    },
    {
      id: 'organizer',
      title: 'Organizer Tools',
      description: 'Manage your events',
      icon: Briefcase,
      path: '/organizer',
      color: 'secondary',
      count: 0,
      roles: ['organizer', 'admin']
    },
    {
      id: 'analytics',
      title: 'Analytics',
      description: 'View insights & reports',
      icon: BarChart3,
      path: '/analytics',
      color: 'dark',
      count: 0,
      roles: ['organizer', 'admin']
    }
  ];

  const visibleQuickActions = quickActions.filter(
    (action) => !action.roles || !userRole || action.roles.includes(userRole)
  );

  if (loading) {
    return (
      <div className="loading-container">
        <div className="loading-spinner-large">
          <div className="spinner"></div>
          <p>Loading dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <motion.div 
      className="dashboard ticket-ui"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
    >
      <DashboardHero title="Welcome back" subtitle="Here's what's happening with your tickets today." />

      {listTxHistory().length > 0 && (
        <div className="card" style={{ marginBottom: '1.25rem', padding: '1rem 1.1rem' }}>
          <h3 style={{ margin: '0 0 0.5rem', fontSize: '1.05rem' }}>Recent transactions</h3>
          <p style={{ margin: '0 0 0.75rem', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
            Stored locally in this browser after you sign. Set <code>VITE_EXPLORER_TX_URL</code> for explorer links.
          </p>
          <ul style={{ margin: 0, paddingLeft: '1.1rem', fontSize: '0.88rem' }}>
            {listTxHistory().slice(0, 8).map((row) => {
              const url = explorerTxUrl(row.hash);
              return (
                <li key={`${row.hash}-${row.at}`} style={{ marginBottom: 8 }}>
                  <span style={{ opacity: 0.8 }}>{row.kind}</span>
                  {row.tokenId != null && <> · token #{row.tokenId}</>}
                  {' · '}
                  {url ? (
                    <a href={url} target="_blank" rel="noreferrer">
                      {String(row.hash).slice(0, 10)}…
                    </a>
                  ) : (
                    <code style={{ fontSize: '0.8rem' }}>{String(row.hash).slice(0, 14)}…</code>
                  )}
                  <span style={{ opacity: 0.65, marginLeft: 6 }}>{new Date(row.at).toLocaleString()}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {error && (
        <div className="error-message">
          <div className="error-content">
            <span className="error-icon"><AlertTriangle size={16} strokeWidth={1.8} aria-hidden="true" /></span>
            {error}
          </div>
          <button 
            className="error-close"
            onClick={() => setError('')}
          >
            <X size={14} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Quick Stats Overview */}
      <div className="quick-stats-overview">
        <div className="quick-stats-overview__head">
          <h3 className="quick-stats-overview__title">Live overview</h3>
          <button type="button" className="btn btn-outline btn-sm dashboard-sync-btn" onClick={fetchDashboardData}>
            <RefreshCw size={16} strokeWidth={1.8} aria-hidden="true" />
            Sync data
          </button>
        </div>
        <div className="stats-grid">
          <div className="stat-card primary">
            <div className="stat-icon"><Ticket size={18} strokeWidth={1.8} aria-hidden="true" /></div>
            <div className="stat-content">
              <div className="stat-value">{formatNumber(quickStats.totalTickets)}</div>
              <div className="stat-label">Total Tickets</div>
            </div>
          </div>
          
          <div className="stat-card success">
            <div className="stat-icon"><CheckCircle2 size={18} strokeWidth={1.8} aria-hidden="true" /></div>
            <div className="stat-content">
              <div className="stat-value">{formatNumber(quickStats.activeTickets)}</div>
              <div className="stat-label">Active Tickets</div>
            </div>
          </div>
          
          <div className="stat-card warning">
            <div className="stat-icon"><CalendarDays size={18} strokeWidth={1.8} aria-hidden="true" /></div>
            <div className="stat-content">
              <div className="stat-value">{formatNumber(quickStats.totalEvents)}</div>
              <div className="stat-label">Available Events</div>
            </div>
          </div>
          
          <div className="stat-card info">
            <div className="stat-icon"><ShoppingBag size={18} strokeWidth={1.8} aria-hidden="true" /></div>
            <div className="stat-content">
              <div className="stat-value">{formatNumber(quickStats.activeListings)}</div>
              <div className="stat-label">Market Listings</div>
            </div>
          </div>
          
          <div className="stat-card secondary">
            <div className="stat-icon"><Wallet size={18} strokeWidth={1.8} aria-hidden="true" /></div>
            <div className="stat-content">
              <div className="stat-value">{quickStats.walletBalance}</div>
              <div className="stat-label">Wallet Balance (ETH)</div>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Actions Grid */}
      <div className="quick-actions-section">
        <div className="section-header">
          <h3>Quick Actions</h3>
          <p className="section-subtitle">Navigate to different sections of the platform</p>
        </div>
        
        <div className="actions-grid">
          {visibleQuickActions.map(action => (
            <motion.div
              key={action.id}
              className={`action-card ${action.color}`}
              whileHover={{ scale: 1.02, y: -4 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => navigate(action.path)}
              style={{ cursor: 'pointer' }}
            >
              <div className="action-header">
                <div className="action-icon"><action.icon size={18} strokeWidth={1.8} aria-hidden="true" /></div>
                {action.count > 0 && (
                  <div className="action-badge">{action.count}</div>
                )}
              </div>
              
              <div className="action-content">
                <h4 className="action-title">{action.title}</h4>
                <p className="action-description">{action.description}</p>
              </div>
              
              <div className="action-footer">
                <span className="action-arrow"><ArrowRight size={16} strokeWidth={1.8} aria-hidden="true" /></span>
              </div>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Recent Activity Section */}
      <div className="recent-activity-section">
        <div className="activity-grid">
          {/* Recent Tickets */}
          <div className="activity-card">
            <div className="card-header">
              <h3>Recent Tickets</h3>
              <button 
                className="btn btn-sm btn-outline"
                onClick={() => navigate('/tickets')}
              >
                View All
              </button>
            </div>
            
            {getRecentTickets().length > 0 ? (
              <div className="activity-list">
                {getRecentTickets().map(ticket => (
                  <div key={ticket.tokenId} className="activity-item">
                    <div className="activity-icon"><Ticket size={16} strokeWidth={1.8} aria-hidden="true" /></div>
                    <div className="activity-content">
                      <div className="activity-title">
                        Ticket #{ticket.tokenId}
                        <span className={`activity-status ${ticket.isUsed ? 'used' : 'active'}`}>
                          {ticket.isUsed ? 'Used' : 'Active'}
                        </span>
                      </div>
                      <div className="activity-meta">
                        <span>Event #{ticket.eventId}</span>
                        <span>•</span>
                        <span>{formatDate(ticket.createdAt)}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-activity">
                <div className="empty-icon"><Ticket size={34} strokeWidth={1.8} aria-hidden="true" /></div>
                <p>No tickets yet</p>
                <button 
                  className="btn btn-sm btn-primary"
                  onClick={() => navigate('/marketplace/events')}
                >
                  Browse Events
                </button>
              </div>
            )}
          </div>

          {/* Upcoming Events */}
          <div className="activity-card">
            <div className="card-header">
              <h3>Upcoming Events</h3>
              <button 
                className="btn btn-sm btn-outline"
                onClick={() => navigate('/marketplace/events')}
              >
                View All
              </button>
            </div>
            
            {getUpcomingEvents().length > 0 ? (
              <div className="activity-list">
                {getUpcomingEvents().map(event => (
                  <div key={event.eventId} className="activity-item">
                    <div className="activity-icon"><CalendarDays size={16} strokeWidth={1.8} aria-hidden="true" /></div>
                    <div className="activity-content">
                      <div className="activity-title">
                        {event.name}
                        <span className="activity-price">{event.ticketPrice} ETH</span>
                      </div>
                      <div className="activity-meta">
                        <span>{event.venue}</span>
                        <span>•</span>
                        <span>{formatDate(event.date)}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-activity">
                <div className="empty-icon"><CalendarDays size={34} strokeWidth={1.8} aria-hidden="true" /></div>
                <p>No upcoming events</p>
                <button 
                  className="btn btn-sm btn-primary"
                  onClick={() => navigate('/organizer')}
                >
                  Create Event
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* System Status */}
      <div className="system-status card">
        <div className="status-header">
          <h3>System Status</h3>
          <div className="status-indicator connected">
            <div className="status-dot"></div>
            All Systems Operational
          </div>
        </div>
        
        <div className="status-grid">
          <div className="status-item">
            <div className="status-icon"><Link2 size={16} strokeWidth={1.8} aria-hidden="true" /></div>
            <div className="status-content">
              <div className="status-title">Blockchain Network</div>
              <div className="status-value">Connected</div>
            </div>
          </div>
          
          <div className="status-item">
            <div className="status-icon"><Zap size={16} strokeWidth={1.8} aria-hidden="true" /></div>
            <div className="status-content">
              <div className="status-title">Backend API</div>
              <div className="status-value">Online</div>
            </div>
          </div>
          
          <div className="status-item">
            <div className="status-icon"><ShieldCheck size={16} strokeWidth={1.8} aria-hidden="true" /></div>
            <div className="status-content">
              <div className="status-title">Security</div>
              <div className="status-value">Protected</div>
            </div>
          </div>
          
          <div className="status-item">
            <div className="status-icon"><BarChart3 size={16} strokeWidth={1.8} aria-hidden="true" /></div>
            <div className="status-content">
              <div className="status-title">Performance</div>
              <div className="status-value">Optimal</div>
            </div>
          </div>
        </div>
      </div>

    </motion.div>
  );
};

export default Dashboard;