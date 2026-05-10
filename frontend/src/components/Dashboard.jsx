import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ticketsAPI, eventsAPI, notificationsAPI, refundsAPI } from '../services/api.js';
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
  Bell,
  Banknote,
  Sparkles,
  ExternalLink,
  ChevronRight,
} from 'lucide-react';
import { DashboardHero } from './ui/AppPageHeader';
import { listTxHistory } from '../utils/txHistory.js';
import { explorerTxUrl } from '../utils/explorerTxUrl.js';
import '../AvailableEvents.css';
import '../Common.css';
import '../TicketDesignSystem.css';

import '../Dashboard.css';

const REFUND_STATUS_LABEL = {
  pending: 'Pending review',
  approved: 'Approved',
  rejected: 'Not approved',
  paid: 'Paid out',
  failed: 'Payout issue',
  partially_paid: 'Partially paid',
};

const TX_KIND_LABELS = {
  mint: 'Ticket minted',
  list: 'Listed for resale',
  buy: 'Purchase',
  delist: 'Removed listing',
  transfer: 'Transfer',
  approve: 'Approved',
  cancel: 'Cancelled',
};

function formatTxKind(kind) {
  if (kind == null || kind === '') return 'Wallet activity';
  const key = String(kind).toLowerCase();
  if (TX_KIND_LABELS[key]) return TX_KIND_LABELS[key];
  return String(kind).replace(/_/g, ' ');
}

function refundStatusLabel(status) {
  if (!status) return 'Update';
  return REFUND_STATUS_LABEL[status] || status.replace(/_/g, ' ');
}

const Dashboard = () => {
  const { user, userRole, isOrganizer } = useAuth();
  const navigate = useNavigate();
  const [tickets, setTickets] = useState([]);
  const [events, setEvents] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [refundRecords, setRefundRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [quickStats, setQuickStats] = useState({
    totalTickets: 0,
    activeTickets: 0,
    upcomingTicketsCount: 0,
    upcomingEventsCount: 0,
    walletBalance: '0.00',
  });

  useEffect(() => {
    if (user?.wallet) {
      fetchDashboardData();
    }
  }, [user?.wallet]);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);

      const [ticketsResponse, eventsResponse, notifRes, refundRes] = await Promise.all([
        ticketsAPI.getOwnedTickets(user.wallet),
        eventsAPI.getEvents(),
        notificationsAPI.list({ limit: 6 }).catch(() => ({ notifications: [], unreadCount: 0 })),
        refundsAPI.my().catch(() => ({ records: [] })),
      ]);

      const userTickets = ticketsResponse.tickets || [];
      const allEvents = eventsResponse.events || [];

      setTickets(userTickets);
      setEvents(allEvents);

      setNotifications(notifRes.notifications || []);
      setUnreadNotifications(typeof notifRes.unreadCount === 'number' ? notifRes.unreadCount : 0);
      setRefundRecords((refundRes.records || []).slice(0, 5));

      const balance = await blockchainService.getRealBalance();

      const now = new Date();
      const eventById = new Map(allEvents.map((e) => [String(e.eventId), e]));
      const upcomingTicketsCount = userTickets.filter((t) => {
        const ev = eventById.get(String(t.eventId));
        return ev?.date && new Date(ev.date) > now;
      }).length;

      const upcomingEventsCount = allEvents.filter((e) => e?.date && new Date(e.date) > now).length;

      setQuickStats({
        totalTickets: userTickets.length,
        activeTickets: userTickets.filter((t) => !t.isUsed).length,
        upcomingTicketsCount,
        upcomingEventsCount,
        walletBalance: balance || '0.00',
      });
    } catch (err) {
      console.error('Error fetching dashboard data:', err);
      setError('Failed to load dashboard data. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const eventById = useMemo(() => {
    const m = new Map();
    (events || []).forEach((e) => m.set(String(e.eventId), e));
    return m;
  }, [events]);

  const formatNumber = (num) => new Intl.NumberFormat('en-US').format(num);

  const formatDate = (dateString) =>
    new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

  const upcomingTicketsList = useMemo(() => {
    const now = new Date();
    return [...tickets]
      .filter((t) => {
        const ev = eventById.get(String(t.eventId));
        return ev?.date && new Date(ev.date) > now;
      })
      .sort((a, b) => {
        const da = eventById.get(String(a.eventId))?.date;
        const db = eventById.get(String(b.eventId))?.date;
        return new Date(da) - new Date(db);
      })
      .slice(0, 5);
  }, [tickets, eventById]);

  const recentTicketsList = useMemo(
    () => [...tickets].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 4),
    [tickets]
  );

  const upcomingEventsList = useMemo(() => {
    const now = new Date();
    return [...events]
      .filter((event) => new Date(event.date) > now)
      .sort((a, b) => new Date(a.date) - new Date(b.date))
      .slice(0, 4);
  }, [events]);

  const onNotificationClick = async (n) => {
    if (!n?._id || n.read) return;
    try {
      await notificationsAPI.markRead(n._id);
      setNotifications((prev) => prev.map((x) => (x._id === n._id ? { ...x, read: true } : x)));
      setUnreadNotifications((c) => Math.max(0, c - 1));
    } catch {
      /* ignore */
    }
  };

  const quickActions = [
    {
      id: 'my-tickets',
      title: 'My tickets',
      description: 'Passes and entry details',
      icon: Ticket,
      path: '/tickets',
      color: 'primary',
      badge: quickStats.totalTickets > 0 ? quickStats.totalTickets : null,
    },
    {
      id: 'browse-events',
      title: 'Browse events',
      description: 'Discover what is live next',
      icon: CalendarDays,
      path: '/marketplace/events',
      color: 'success',
      badge: null,
    },
    {
      id: 'buy-tickets',
      title: 'Marketplace',
      description: 'Buy official or resale listings',
      icon: ShoppingBag,
      path: '/marketplace/browse',
      color: 'warning',
      badge: null,
    },
    {
      id: 'sell-tickets',
      title: 'Sell tickets',
      description: 'List tickets you own',
      icon: Wallet,
      path: '/marketplace/sell',
      color: 'info',
      badge: quickStats.activeTickets > 0 ? quickStats.activeTickets : null,
    },
    {
      id: 'organizer',
      title: 'Organizer hub',
      description: 'Events, listings, and payouts',
      icon: Briefcase,
      path: '/organizer',
      color: 'secondary',
      badge: null,
      roles: ['organizer', 'admin'],
    },
    {
      id: 'analytics',
      title: 'Analytics',
      description: 'Performance for your events',
      icon: BarChart3,
      path: '/analytics',
      color: 'dark',
      badge: null,
      roles: ['organizer', 'admin'],
    },
  ];

  const visibleQuickActions = quickActions.filter(
    (action) => !action.roles || !userRole || action.roles.includes(userRole)
  );

  const txRows = listTxHistory();
  const shortWallet =
    user?.wallet && user.wallet.length > 10
      ? `${user.wallet.slice(0, 6)}…${user.wallet.slice(-4)}`
      : user?.wallet || '';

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
      <DashboardHero
        title="Your ticket home"
        subtitle={
          shortWallet
            ? `Signed in as ${shortWallet}. Upcoming passes, purchases, and updates stay here.`
            : 'Upcoming passes, purchases, and updates stay here.'
        }
      />

      {error && (
        <div className="error-message">
          <div className="error-content">
            <span className="error-icon">
              <AlertTriangle size={16} strokeWidth={1.8} aria-hidden="true" />
            </span>
            {error}
          </div>
          <button type="button" className="error-close" onClick={() => setError('')}>
            <X size={14} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="quick-stats-overview">
        <div className="quick-stats-overview__head">
          <h3 className="quick-stats-overview__title">At a glance</h3>
          <div className="dashboard-overview-actions">
            <span className="dashboard-wallet-pill" title="Connected wallet balance">
              <Wallet size={14} strokeWidth={1.8} aria-hidden="true" />
              {quickStats.walletBalance} ETH
            </span>
            <button type="button" className="btn btn-outline btn-sm dashboard-sync-btn" onClick={fetchDashboardData}>
              <RefreshCw size={16} strokeWidth={1.8} aria-hidden="true" />
              Refresh
            </button>
          </div>
        </div>
        <div className="stats-grid">
          <div className="stat-card primary">
            <div className="stat-icon">
              <CalendarDays size={18} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div className="stat-content">
              <div className="stat-value">{formatNumber(quickStats.upcomingTicketsCount)}</div>
              <div className="stat-label">Upcoming tickets</div>
            </div>
          </div>

          <div className="stat-card success">
            <div className="stat-icon">
              <Ticket size={18} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div className="stat-content">
              <div className="stat-value">{formatNumber(quickStats.totalTickets)}</div>
              <div className="stat-label">In your wallet</div>
            </div>
          </div>

          <div className="stat-card warning">
            <div className="stat-icon">
              <CheckCircle2 size={18} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div className="stat-content">
              <div className="stat-value">{formatNumber(quickStats.activeTickets)}</div>
              <div className="stat-label">Unused passes</div>
            </div>
          </div>

          <div className="stat-card info">
            <div className="stat-icon">
              <Sparkles size={18} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div className="stat-content">
              <div className="stat-value">{formatNumber(quickStats.upcomingEventsCount)}</div>
              <div className="stat-label">Upcoming events</div>
            </div>
          </div>
        </div>
      </div>

      <div className="dashboard-primary-grid">
        <section className="dashboard-panel activity-card">
          <div className="card-header">
            <h3>Upcoming tickets</h3>
            <button type="button" className="btn btn-sm btn-outline" onClick={() => navigate('/tickets/upcoming')}>
              View all
            </button>
          </div>
          {upcomingTicketsList.length > 0 ? (
            <div className="activity-list">
              {upcomingTicketsList.map((ticket) => {
                const ev = eventById.get(String(ticket.eventId));
                return (
                  <button
                    key={ticket.tokenId}
                    type="button"
                    className="activity-item dashboard-clickable-row"
                    onClick={() => navigate(`/tickets/event/${ticket.eventId}`)}
                  >
                    <div className="activity-icon">
                      <Ticket size={16} strokeWidth={1.8} aria-hidden="true" />
                    </div>
                    <div className="activity-content">
                      <div className="activity-title">
                        <span className="dashboard-clamp">{ev?.name || `Event #${ticket.eventId}`}</span>
                        <span className={`activity-status ${ticket.isUsed ? 'used' : 'active'}`}>
                          {ticket.isUsed ? 'Used' : 'Ready'}
                        </span>
                      </div>
                      <div className="activity-meta">
                        <span>Ticket #{ticket.tokenId}</span>
                        <span aria-hidden="true">•</span>
                        <span>{ev?.date ? formatDate(ev.date) : '—'}</span>
                      </div>
                    </div>
                    <ChevronRight className="dashboard-row-chevron" size={18} strokeWidth={1.8} aria-hidden="true" />
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="empty-activity">
              <div className="empty-icon">
                <Ticket size={34} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <p>No upcoming tickets yet</p>
              <button type="button" className="btn btn-sm btn-primary" onClick={() => navigate('/marketplace/events')}>
                Browse events
              </button>
            </div>
          )}
        </section>

        <section className="dashboard-panel activity-card">
          <div className="card-header">
            <h3>
              Notifications
              {unreadNotifications > 0 && (
                <span className="dashboard-muted-count"> ({unreadNotifications} new)</span>
              )}
            </h3>
          </div>
          {notifications.length > 0 ? (
            <ul className="dashboard-notif-list">
              {notifications.map((n) => (
                <li key={n._id}>
                  <button
                    type="button"
                    className={`dashboard-notif-item ${n.read ? '' : 'dashboard-notif-item--unread'}`}
                    onClick={() => onNotificationClick(n)}
                  >
                    <span className="dashboard-notif-icon" aria-hidden="true">
                      <Bell size={16} strokeWidth={1.8} />
                    </span>
                    <span className="dashboard-notif-body">
                      <span className="dashboard-notif-title">{n.title}</span>
                      {n.body ? <span className="dashboard-notif-preview">{n.body}</span> : null}
                      <span className="dashboard-notif-time">
                        {n.createdAt ? new Date(n.createdAt).toLocaleString() : ''}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="dashboard-empty-quiet">
              <p>You are all caught up.</p>
            </div>
          )}
        </section>
      </div>

      <section className="dashboard-refund-strip activity-card">
          <div className="card-header">
            <h3>
              <Banknote size={20} strokeWidth={1.8} className="dashboard-inline-icon" aria-hidden="true" />
              Refund updates
            </h3>
            <button type="button" className="btn btn-sm btn-outline" onClick={() => navigate('/refunds')}>
              Refund center
            </button>
          </div>
          {refundRecords.length > 0 ? (
            <ul className="dashboard-refund-list">
              {refundRecords.map((r) => (
                <li key={`${r.tokenId}-${r.status}-${r.updatedAt}`} className="dashboard-refund-row">
                  <div>
                    <div className="dashboard-refund-main">
                      Event #{r.eventId} · Ticket #{r.tokenId}
                    </div>
                    <div className="dashboard-refund-status">{refundStatusLabel(r.status)}</div>
                  </div>
                  <button type="button" className="btn btn-sm btn-outline" onClick={() => navigate('/refunds')}>
                    Details
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="dashboard-empty-quiet">
              <p>No active refund requests. If an event is cancelled, you can request support from your ticket.</p>
            </div>
          )}
        </section>

      <button
        type="button"
        className="dashboard-collectibles-cta"
        onClick={() => navigate('/marketplace/browse/memories')}
      >
        <Sparkles size={22} strokeWidth={1.8} aria-hidden="true" />
        <div className="dashboard-collectibles-cta__text">
          <span className="dashboard-collectibles-cta__title">Collectibles &amp; memories</span>
          <span className="dashboard-collectibles-cta__sub">Browse proof-of-attendance and past drops</span>
        </div>
        <ArrowRight size={20} strokeWidth={1.8} aria-hidden="true" />
      </button>

      <div className="quick-actions-section">
        <div className="section-header">
          <h3>Shortcuts</h3>
          <p className="section-subtitle">Jump to tickets, discovery, and resale</p>
        </div>

        <div className="actions-grid">
          {visibleQuickActions.map((action) => (
            <motion.div
              key={action.id}
              className={`action-card ${action.color}`}
              whileHover={{ scale: 1.02, y: -4 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => navigate(action.path)}
              style={{ cursor: 'pointer' }}
            >
              <div className="action-header">
                <div className="action-icon">
                  <action.icon size={18} strokeWidth={1.8} aria-hidden="true" />
                </div>
                {action.badge != null && action.badge > 0 && (
                  <div className="action-badge">{action.badge > 99 ? '99+' : action.badge}</div>
                )}
              </div>

              <div className="action-content">
                <h4 className="action-title">{action.title}</h4>
                <p className="action-description">{action.description}</p>
              </div>

              <div className="action-footer">
                <span className="action-arrow">
                  <ArrowRight size={16} strokeWidth={1.8} aria-hidden="true" />
                </span>
              </div>
            </motion.div>
          ))}
        </div>
      </div>

      <div className="recent-activity-section">
        <div className="activity-grid">
          <div className="activity-card">
            <div className="card-header">
              <h3>Upcoming events</h3>
              <button type="button" className="btn btn-sm btn-outline" onClick={() => navigate('/marketplace/events')}>
                Discover
              </button>
            </div>

            {upcomingEventsList.length > 0 ? (
              <div className="activity-list">
                {upcomingEventsList.map((event) => (
                  <button
                    key={event.eventId}
                    type="button"
                    className="activity-item dashboard-clickable-row"
                    onClick={() => navigate(`/marketplace/event/${event.eventId}`)}
                  >
                    <div className="activity-icon">
                      <CalendarDays size={16} strokeWidth={1.8} aria-hidden="true" />
                    </div>
                    <div className="activity-content">
                      <div className="activity-title">
                        <span className="dashboard-clamp">{event.name}</span>
                        <span className="activity-price">{event.ticketPrice} ETH</span>
                      </div>
                      <div className="activity-meta">
                        <span>{event.venue}</span>
                        <span aria-hidden="true">•</span>
                        <span>{formatDate(event.date)}</span>
                      </div>
                    </div>
                    <ChevronRight className="dashboard-row-chevron" size={18} strokeWidth={1.8} aria-hidden="true" />
                  </button>
                ))}
              </div>
            ) : (
              <div className="empty-activity">
                <div className="empty-icon">
                  <CalendarDays size={34} strokeWidth={1.8} aria-hidden="true" />
                </div>
                <p>No upcoming events listed</p>
                <button type="button" className="btn btn-sm btn-primary" onClick={() => navigate('/marketplace/events')}>
                  Browse events
                </button>
                {isOrganizer && (
                  <button
                    type="button"
                    className="btn btn-sm btn-outline dashboard-second-cta"
                    onClick={() => navigate('/organizer')}
                  >
                    Organizer hub
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="activity-card">
            <div className="card-header">
              <h3>Recent ticket activity</h3>
              <button type="button" className="btn btn-sm btn-outline" onClick={() => navigate('/tickets')}>
                View all
              </button>
            </div>

            {recentTicketsList.length > 0 ? (
              <div className="activity-list">
                {recentTicketsList.map((ticket) => {
                  const ev = eventById.get(String(ticket.eventId));
                  return (
                    <div key={ticket.tokenId} className="activity-item">
                      <div className="activity-icon">
                        <Ticket size={16} strokeWidth={1.8} aria-hidden="true" />
                      </div>
                      <div className="activity-content">
                        <div className="activity-title">
                          <span className="dashboard-clamp">{ev?.name || `Event #${ticket.eventId}`}</span>
                          <span className={`activity-status ${ticket.isUsed ? 'used' : 'active'}`}>
                            {ticket.isUsed ? 'Used' : 'Active'}
                          </span>
                        </div>
                        <div className="activity-meta">
                          <span>Ticket #{ticket.tokenId}</span>
                          <span aria-hidden="true">•</span>
                          <span>Added {formatDate(ticket.createdAt)}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="empty-activity">
                <div className="empty-icon">
                  <Ticket size={34} strokeWidth={1.8} aria-hidden="true" />
                </div>
                <p>No tickets yet</p>
                <button type="button" className="btn btn-sm btn-primary" onClick={() => navigate('/marketplace/browse')}>
                  Go to marketplace
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {txRows.length > 0 && (
        <section className="dashboard-compact-tx card">
          <div className="dashboard-compact-tx__head">
            <h3>Recent wallet activity</h3>
            <span className="dashboard-compact-tx__hint">Shown on this device after you sign transactions.</span>
          </div>
          <ul className="dashboard-compact-tx__list">
            {txRows.slice(0, 5).map((row) => {
              const url = explorerTxUrl(row.hash);
              return (
                <li key={`${row.hash}-${row.at}`} className="dashboard-compact-tx__row">
                  <div className="dashboard-compact-tx__main">
                    <span className="dashboard-compact-tx__kind">{formatTxKind(row.kind)}</span>
                    {row.tokenId != null && (
                      <span className="dashboard-compact-tx__meta">Ticket #{row.tokenId}</span>
                    )}
                  </div>
                  <div className="dashboard-compact-tx__tail">
                    {url ? (
                      <a className="dashboard-tx-link" href={url} target="_blank" rel="noreferrer">
                        View <ExternalLink size={14} strokeWidth={1.8} aria-hidden="true" />
                      </a>
                    ) : (
                      <span className="dashboard-compact-tx__hash" title={row.hash}>
                        {String(row.hash).slice(0, 10)}…
                      </span>
                    )}
                    <span className="dashboard-compact-tx__time">{new Date(row.at).toLocaleString()}</span>
                  </div>
                </li>
              );
            })}
          </ul>
          {txRows.length > 5 && (
            <p className="dashboard-compact-tx__more">Showing 5 of {txRows.length} — history stays in your wallet flow.</p>
          )}
        </section>
      )}
    </motion.div>
  );
};

export default Dashboard;
