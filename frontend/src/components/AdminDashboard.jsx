// components/AdminDashboard.jsx — NEW FILE
// Full admin panel: Users management, Event approval, Platform analytics.
// Only rendered when userRole === 'admin' (enforced by RoleRoute in App.jsx).
import React, { useState, useEffect, useCallback } from 'react';
import { useAuth }    from '../contexts/AuthContext';
import { useToast }   from '../contexts/ToastContext.jsx';
import { readableError } from '../utils/feedback.js';
import { adminAPI }   from '../services/api.js';
import { motion }     from 'framer-motion';
import { Settings, BarChart3, CalendarDays, FileText, Users, CheckCircle2, Clock3, XCircle, Ticket, ShoppingBag, ShieldCheck, RefreshCw, Lock, AlertCircle } from 'lucide-react';
import './admin-dashboard.css';

// ── Helpers ───────────────────────────────────────────────────────────────────
const fmt = (addr) => addr ? `${addr.slice(0, 8)}...${addr.slice(-6)}` : '';

const Badge = ({ text, color }) => (
  <span style={{
    display: 'inline-block', padding: '3px 10px', borderRadius: '999px',
    fontSize: '12px', fontWeight: 600,
    background: `color-mix(in srgb, ${color} 18%, transparent)`,
    color,
    border: `1px solid color-mix(in srgb, ${color} 42%, transparent)`,
  }}>
    {text}
  </span>
);

const roleColor = { user: 'var(--primary-dark)', organizer: 'var(--success-dark)', admin: 'var(--warning-dark)' };
const statusColor = { pending: 'var(--warning-dark)', approved: 'var(--success-dark)', rejected: 'var(--danger-dark)' };

// ── Main Component ────────────────────────────────────────────────────────────
const AdminDashboard = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('analytics');
  const [toast,     setToast]     = useState('');

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3000);
  };

  return (
    <div className="admin-dashboard">
      {toast && (
        <div className="admin-dashboard__toast">
          <CheckCircle2 size={14} strokeWidth={1.8} aria-hidden="true" />
          {toast}
        </div>
      )}

      {/* Header */}
      <div style={{ marginBottom: '24px' }}>
        <h1 style={{ margin: 0, fontSize: '1.8rem', fontWeight: 700 }}>
          <Settings size={22} strokeWidth={1.8} style={{ marginRight: 8, verticalAlign: 'text-bottom' }} aria-hidden="true" />Admin Dashboard
        </h1>
        <p style={{ margin: '6px 0 0', color: 'var(--text-secondary)', fontSize: '14px' }}>
          Signed in as <strong>{fmt(user?.wallet)}</strong> — Admin
        </p>
      </div>

      {/* Tabs */}
      <div className="admin-dashboard__tabs">
        {[
          { id: 'analytics', label: 'Analytics' },
          { id: 'events', label: 'Event Approvals' },
          { id: 'applications', label: 'Organizer Applications' },
          { id: 'users', label: 'Users' },
          { id: 'support', label: 'Support Reports' },
        ].map(tab => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`admin-dashboard__tab${activeTab === tab.id ? ' admin-dashboard__tab--active' : ''}`}
          >
            {tab.id === 'analytics' && <BarChart3 size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />}
            {tab.id === 'events' && <CalendarDays size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />}
            {tab.id === 'applications' && <FileText size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />}
            {tab.id === 'users' && <Users size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />}
            {tab.id === 'support' && <AlertCircle size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />}
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === 'analytics'    && <AnalyticsTab />}
      {activeTab === 'events'       && <EventsTab       showToast={showToast} />}
      {activeTab === 'applications' && <ApplicationsTab showToast={showToast} />}
      {activeTab === 'users'        && <UsersTab        showToast={showToast} currentAdmin={user?.wallet} />}
      {activeTab === 'support'      && <SupportTab      showToast={showToast} />}
    </div>
  );
};

// ══════════════════════════════════════════════════════════════════════════════
// ANALYTICS TAB
// ══════════════════════════════════════════════════════════════════════════════
const AnalyticsTab = () => {
  const [data,    setData]    = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    adminAPI.getAnalytics()
      .then(r => setData(r.analytics))
      .catch(e => console.error('Analytics error:', e))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner label="Loading analytics..." />;
  if (!data)   return <ErrorMsg msg="Failed to load analytics." />;

  const cards = [
    { label: 'Total Users', value: data.users.total, icon: Users, color: 'var(--primary-dark)' },
    { label: 'Organizers', value: data.users.organizers, icon: Users, color: 'var(--success-dark)' },
    { label: 'Blocked Users', value: data.users.blocked, icon: Lock, color: 'var(--danger-dark)' },
    { label: 'New This Week', value: data.users.recentWeek, icon: RefreshCw, color: 'var(--warning-dark)' },
    { label: 'Approved Events', value: data.events.approved, icon: CheckCircle2, color: 'var(--success-dark)' },
    { label: 'Pending Approval', value: data.events.pending, icon: Clock3, color: 'var(--warning-dark)' },
    { label: 'Rejected Events', value: data.events.rejected, icon: XCircle, color: 'var(--danger-dark)' },
    { label: 'Total Tickets', value: data.tickets.total, icon: Ticket, color: 'var(--primary-dark)' },
    { label: 'Active Tickets', value: data.tickets.active, icon: CheckCircle2, color: 'var(--success-dark)' },
    { label: 'Used Tickets', value: data.tickets.used, icon: ShieldCheck, color: 'var(--text-tertiary)' },
    { label: 'Active Listings', value: data.marketplace.activeListings, icon: ShoppingBag, color: 'var(--primary-dark)' },
    { label: 'Total Listings', value: data.marketplace.totalListings, icon: FileText, color: 'var(--text-tertiary)' },
  ];

  return (
    <div>
      <h2 style={{ margin: '0 0 16px', fontSize: '1.1rem', color: 'var(--text-secondary)' }}>
        Platform Overview
      </h2>
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
        gap: '16px',
      }}>
        {cards.map(card => (
          <motion.div
            key={card.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="admin-dashboard__analytics-card"
            style={{
              borderColor: `color-mix(in srgb, ${card.color} 32%, var(--border-medium))`,
            }}
          >
            <div style={{ fontSize: '28px', marginBottom: '8px' }}><card.icon size={22} strokeWidth={1.8} aria-hidden="true" /></div>
            <div style={{ fontSize: '2rem', fontWeight: 700, color: card.color }}>
              {card.value}
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-tertiary)', marginTop: '4px' }}>
              {card.label}
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
};

// ══════════════════════════════════════════════════════════════════════════════
// EVENTS APPROVAL TAB
// ══════════════════════════════════════════════════════════════════════════════
const EventsTab = ({ showToast }) => {
  const { showToast: notify } = useToast();
  const [events,       setEvents]       = useState([]);
  const [loading,      setLoading]      = useState(true);
  const [actionLoading,setActionLoading]= useState(null);
  const [filterStatus, setFilterStatus] = useState('pending');
  const [rejectModal,  setRejectModal]  = useState(null); // { eventId, name }
  const [rejectReason, setRejectReason] = useState('');

  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const params = filterStatus !== 'all' ? { status: filterStatus } : {};
      const r = await adminAPI.getAllEvents(params);
      setEvents(r.events || []);
    } catch (e) {
      console.error('Load events error:', e);
    } finally {
      setLoading(false);
    }
  }, [filterStatus]);

  useEffect(() => { loadEvents(); }, [loadEvents]);

  const handleApprove = async (eventId, name) => {
    setActionLoading(eventId);
    try {
      await adminAPI.approveEvent(eventId);
      showToast(`"${name}" approved — now visible to users`);
      loadEvents();
    } catch (e) {
      notify(readableError(e, 'Could not approve the event.'), { variant: 'error', duration: 5500 });
    } finally {
      setActionLoading(null);
    }
  };

  const handleReject = async () => {
    if (!rejectModal) return;
    setActionLoading(rejectModal.eventId);
    try {
      await adminAPI.rejectEvent(rejectModal.eventId, rejectReason || 'No reason provided');
      showToast(`"${rejectModal.name}" rejected`);
      setRejectModal(null);
      setRejectReason('');
      loadEvents();
    } catch (e) {
      notify(readableError(e, 'Could not reject the event.'), { variant: 'error', duration: 5500 });
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div>
      {/* Reject Modal */}
      {rejectModal && (
        <div className="admin-dashboard__modal-overlay">
          <div className="admin-dashboard__modal-card">
            <h3 className="admin-dashboard__modal-title--danger">Reject event</h3>
            <p className="admin-dashboard__modal-muted">
              Rejecting: <strong style={{ color: 'var(--text-primary)' }}>{rejectModal.name}</strong>
            </p>
            <textarea
              value={rejectReason}
              onChange={e => setRejectReason(e.target.value)}
              placeholder="Reason for rejection (shown to organizer)..."
              rows={3}
              className="admin-dashboard__modal-input"
            />
            <div className="admin-dashboard__modal-actions">
              <button
                type="button"
                className="admin-dashboard__btn admin-dashboard__btn--secondary"
                onClick={() => { setRejectModal(null); setRejectReason(''); }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-dashboard__btn admin-dashboard__btn--danger"
                onClick={handleReject}
                disabled={!!actionLoading}
              >
                {actionLoading ? 'Rejecting...' : 'Confirm Reject'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Filter */}
      <div className="admin-dashboard__filter-row">
        {['pending', 'approved', 'rejected', 'all'].map(s => (
          <button
            key={s}
            type="button"
            onClick={() => setFilterStatus(s)}
            className="admin-dashboard__filter-btn"
            style={{
              background: filterStatus === s
                ? (statusColor[s] || 'var(--primary)')
                : undefined,
              color: filterStatus === s ? 'var(--text-on-primary)' : undefined,
              borderColor: filterStatus === s ? 'transparent' : undefined,
            }}
          >
            {s.charAt(0).toUpperCase() + s.slice(1)}
          </button>
        ))}
      </div>

      {loading && <LoadingSpinner label="Loading events..." />}
      {!loading && events.length === 0 && (
        <EmptyState msg={`No ${filterStatus === 'all' ? '' : filterStatus + ' '}events found.`} />
      )}

      {!loading && events.map(event => (
        <motion.div
          key={event.eventId}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="admin-dashboard__list-card"
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
                <span style={{ fontWeight: 700, fontSize: '1rem' }}>{event.name}</span>
                <Badge text={event.status} color={statusColor[event.status] || 'var(--text-tertiary)'} />
              </div>
              <div style={{ fontSize: '13px', color: 'var(--text-tertiary)', lineHeight: 1.6 }}>
                <span>Venue: {event.venue}</span>
                <span style={{ margin: '0 8px' }}>|</span>
                <span>Date: {new Date(event.date).toLocaleDateString()}</span>
                <span style={{ margin: '0 8px' }}>|</span>
                <span>Price: {event.ticketPrice} ETH</span>
                <span style={{ margin: '0 8px' }}>|</span>
                <span>Capacity: {event.maxTickets} seats</span>
                <br />
                <span>Organizer: {fmt(event.organizer)}</span>
                {event.rejectedReason && (
                  <span style={{ color: 'var(--danger-dark)', display: 'block', marginTop: '4px' }}>
                    Reason: {event.rejectedReason}
                  </span>
                )}
              </div>
              <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '8px 0 0', lineHeight: 1.5 }}>
                {event.description?.slice(0, 140)}{event.description?.length > 140 ? '...' : ''}
              </p>
            </div>

            {/* Action buttons — only show for non-approved/rejected when pending */}
            <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
              {event.status === 'pending' && (
                <>
                  <button
                    type="button"
                    className="admin-dashboard__btn admin-dashboard__btn--success"
                    onClick={() => handleApprove(event.eventId, event.name)}
                    disabled={actionLoading === event.eventId}
                  >
                    {actionLoading === event.eventId ? '...' : 'Approve'}
                  </button>
                  <button
                    type="button"
                    className="admin-dashboard__btn admin-dashboard__btn--danger"
                    onClick={() => setRejectModal({ eventId: event.eventId, name: event.name })}
                    disabled={actionLoading === event.eventId}
                  >
                    Reject
                  </button>
                </>
              )}
              {event.status === 'approved' && (
                <button
                  type="button"
                  className="admin-dashboard__btn admin-dashboard__btn--danger admin-dashboard__btn--sm"
                  onClick={() => setRejectModal({ eventId: event.eventId, name: event.name })}
                >
                  Revoke
                </button>
              )}
              {event.status === 'rejected' && (
                <button
                  type="button"
                  className="admin-dashboard__btn admin-dashboard__btn--success admin-dashboard__btn--sm"
                  onClick={() => handleApprove(event.eventId, event.name)}
                >
                  Re-approve
                </button>
              )}
            </div>
          </div>
        </motion.div>
      ))}
    </div>
  );
};

// ══════════════════════════════════════════════════════════════════════════════
// USERS TAB
// ══════════════════════════════════════════════════════════════════════════════
const UsersTab = ({ showToast, currentAdmin }) => {
  const { showToast: notify } = useToast();
  const [users,        setUsers]        = useState([]);
  const [loading,      setLoading]      = useState(true);
  const [actionLoading,setActionLoading]= useState(null);
  const [search,       setSearch]       = useState('');
  const [filterRole,   setFilterRole]   = useState('all');
  const { isSuperAdmin: currentUserIsSuperAdmin } = useAuth();

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (filterRole !== 'all') params.role = filterRole;
      if (search)               params.search = search;
      const r = await adminAPI.getUsers(params);
      setUsers(r.users || []);
    } catch (e) {
      console.error('Load users error:', e);
    } finally {
      setLoading(false);
    }
  }, [filterRole, search]);

  useEffect(() => { loadUsers(); }, [loadUsers]);

  const handleRoleChange = async (wallet, newRole) => {
    if (wallet.toLowerCase() === currentAdmin?.toLowerCase()) {
      notify('You cannot change your own role.', { variant: 'error' });
      return;
    }
    setActionLoading(wallet + '-role');
    try {
      await adminAPI.updateUserRole(wallet, newRole);
      showToast(`Role updated to ${newRole}`);
      loadUsers();
    } catch (e) {
      notify(readableError(e, "Could not update that user's role."), { variant: 'error', duration: 5500 });
    } finally {
      setActionLoading(null);
    }
  };

  const handleBlock = async (wallet, currentlyBlocked) => {
    if (wallet.toLowerCase() === currentAdmin?.toLowerCase()) {
      notify('You cannot block your own account.', { variant: 'error' });
      return;
    }
    setActionLoading(wallet + '-block');
    try {
      await adminAPI.blockUser(wallet, !currentlyBlocked);
      showToast(currentlyBlocked ? 'User unblocked' : 'User blocked');
      loadUsers();
    } catch (e) {
      notify(readableError(e, 'Could not update block status.'), { variant: 'error', duration: 5500 });
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div>
      {/* Filters */}
      <div style={{ display: 'flex', gap: '10px', marginBottom: '20px', flexWrap: 'wrap', alignItems: 'center' }}>
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search by wallet..."
          className="admin-dashboard__search-input"
        />
        {['all', 'user', 'organizer', 'admin'].map(r => (
          <button
            key={r}
            type="button"
            onClick={() => setFilterRole(r)}
            className="admin-dashboard__filter-btn"
            style={{
              background: filterRole === r ? (roleColor[r] || 'var(--primary)') : undefined,
              color: filterRole === r ? 'var(--text-on-primary)' : undefined,
              borderColor: filterRole === r ? 'transparent' : undefined,
            }}
          >
            {r.charAt(0).toUpperCase() + r.slice(1)}
          </button>
        ))}
        <button type="button" className="admin-dashboard__btn admin-dashboard__btn--primary admin-dashboard__btn--sm" onClick={loadUsers}>
          Refresh
        </button>
      </div>

      {loading && <LoadingSpinner label="Loading users..." />}
      {!loading && users.length === 0 && <EmptyState msg="No users found." />}

      {!loading && users.map(u => (
        <motion.div
          key={u.wallet}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className={`admin-dashboard__user-row${u.isBlocked ? ' admin-dashboard__user-row--blocked' : ''}`}
        >
          {/* User Info */}
          <div style={{ flex: 1, minWidth: '200px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
              <span style={{ fontFamily: 'monospace', fontSize: '13px', color: 'var(--text-primary)' }}>
                {fmt(u.wallet)}
                {u.wallet.toLowerCase() === currentAdmin?.toLowerCase() && (
                  <span style={{ marginLeft: '8px', color: 'var(--warning-dark)', fontSize: '11px' }}>(you)</span>
                )}
              </span>
              <Badge text={u.role} color={roleColor[u.role] || 'var(--text-tertiary)'} />
              {u.isBlocked && <Badge text="BLOCKED" color="var(--danger-dark)" />}
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
              Joined {new Date(u.createdAt).toLocaleDateString()}
              {u.roleChangedAt && ` · Role changed ${new Date(u.roleChangedAt).toLocaleDateString()}`}
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            {u.wallet.toLowerCase() === currentAdmin?.toLowerCase() ? (
              <span className={`admin-dashboard__pill ${currentUserIsSuperAdmin ? 'admin-dashboard__pill--warning' : 'admin-dashboard__pill--primary'}`}>
                {currentUserIsSuperAdmin ? 'Super Admin (you)' : 'Admin (you)'}
              </span>
            ) : (
              <>
                {u.isSuperAdmin ? (
                  <span className="admin-dashboard__pill admin-dashboard__pill--warning">
                    Super Admin
                  </span>
                ) : (
                  <>
                    {currentUserIsSuperAdmin ? (
                      <>
                        <select
                          className="admin-dashboard__inline-select"
                          value={u.role}
                          onChange={e => handleRoleChange(u.wallet, e.target.value)}
                          disabled={actionLoading === u.wallet + '-role'}
                        >
                          <option value="user">User</option>
                          <option value="organizer">Organizer</option>
                          <option value="admin">Admin</option>
                        </select>
                        <button
                          type="button"
                          className={`admin-dashboard__btn admin-dashboard__btn--sm ${u.isBlocked ? 'admin-dashboard__btn--success' : 'admin-dashboard__btn--danger'}`}
                          onClick={() => handleBlock(u.wallet, u.isBlocked)}
                          disabled={actionLoading === u.wallet + '-block'}
                        >
                          {actionLoading === u.wallet + '-block' ? '...' : u.isBlocked ? 'Unblock' : 'Block'}
                        </button>
                      </>
                    ) : (
                      <>
                        {u.role === 'admin' ? (
                          <span className="admin-dashboard__pill admin-dashboard__pill--primary">
                            Admin (only Super Admin can change)
                          </span>
                        ) : (
                          <>
                            <select
                              className="admin-dashboard__inline-select"
                              value={u.role}
                              onChange={e => handleRoleChange(u.wallet, e.target.value)}
                              disabled={actionLoading === u.wallet + '-role'}
                            >
                              <option value="user">User</option>
                              <option value="organizer">Organizer</option>
                            </select>
                            <button
                              type="button"
                              className={`admin-dashboard__btn admin-dashboard__btn--sm ${u.isBlocked ? 'admin-dashboard__btn--success' : 'admin-dashboard__btn--danger'}`}
                              onClick={() => handleBlock(u.wallet, u.isBlocked)}
                              disabled={actionLoading === u.wallet + '-block'}
                            >
                              {actionLoading === u.wallet + '-block' ? '...' : u.isBlocked ? 'Unblock' : 'Block'}
                            </button>
                          </>
                        )}
                      </>
                    )}
                  </>
                )}
              </>
            )}
          </div>
        </motion.div>
      ))}
    </div>
  );
};

// ══════════════════════════════════════════════════════════════════════════════
// ORGANIZER APPLICATIONS TAB
// ══════════════════════════════════════════════════════════════════════════════
const ApplicationsTab = ({ showToast }) => {
  const { showToast: notify } = useToast();
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [filterStatus, setFilterStatus] = useState('pending');
  const [rejectModal, setRejectModal] = useState(null);
  const [rejectNotes, setRejectNotes] = useState('');

  const loadApplications = useCallback(async () => {
    setLoading(true);
    try {
      const params = filterStatus !== 'all' ? { status: filterStatus } : {};
      const r = await adminAPI.getApplications(params);
      setApplications(r.applications || []);
    } catch (e) {
      console.error('Load applications error:', e);
    } finally {
      setLoading(false);
    }
  }, [filterStatus]);

  useEffect(() => { loadApplications(); }, [loadApplications]);

  const handleApprove = async (app) => {
    setActionLoading(app.id);
    try {
      await adminAPI.approveApplication(app.id, 'Approved');
      showToast(`${app.fullName} approved as organizer`);
      loadApplications();
    } catch (e) {
      notify(readableError(e, 'Could not approve the application.'), { variant: 'error', duration: 5500 });
    } finally {
      setActionLoading(null);
    }
  };

  const handleReject = async () => {
    if (!rejectModal) return;
    setActionLoading(rejectModal.id);
    try {
      await adminAPI.rejectApplication(rejectModal.id, rejectNotes || 'No reason provided');
      showToast(`${rejectModal.fullName}'s application was rejected`);
      setRejectModal(null);
      setRejectNotes('');
      loadApplications();
    } catch (e) {
      notify(readableError(e, 'Could not reject the application.'), { variant: 'error', duration: 5500 });
    } finally {
      setActionLoading(null);
    }
  };

  const formatAddr = (addr) => addr ? `${addr.slice(0, 8)}...${addr.slice(-6)}` : '';

  return (
    <div>
      {/* Reject Modal */}
      {rejectModal && (
        <div className="admin-dashboard__modal-overlay">
          <div className="admin-dashboard__modal-card">
            <h3 className="admin-dashboard__modal-title--danger">Reject application</h3>
            <p className="admin-dashboard__modal-muted">
              Rejecting: <strong style={{ color: 'var(--text-primary)' }}>{rejectModal.fullName}</strong>
            </p>
            <textarea
              value={rejectNotes}
              onChange={e => setRejectNotes(e.target.value)}
              placeholder="Reason for rejection..."
              rows={3}
              className="admin-dashboard__modal-input"
            />
            <div className="admin-dashboard__modal-actions">
              <button
                type="button"
                className="admin-dashboard__btn admin-dashboard__btn--secondary"
                onClick={() => { setRejectModal(null); setRejectNotes(''); }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-dashboard__btn admin-dashboard__btn--danger"
                onClick={handleReject}
                disabled={!!actionLoading}
              >
                {actionLoading ? 'Rejecting...' : 'Confirm Reject'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Filter */}
      <div className="admin-dashboard__filter-row">
        {['pending', 'approved', 'rejected', 'all'].map(s => (
          <button
            key={s}
            type="button"
            onClick={() => setFilterStatus(s)}
            className="admin-dashboard__filter-btn"
            style={{
              background: filterStatus === s ? (statusColor[s] || 'var(--primary)') : undefined,
              color: filterStatus === s ? 'var(--text-on-primary)' : undefined,
              borderColor: filterStatus === s ? 'transparent' : undefined,
            }}
          >
            {s.charAt(0).toUpperCase() + s.slice(1)}
          </button>
        ))}
        <span style={{ marginLeft: 'auto', color: 'var(--text-tertiary)', fontSize: '13px', padding: '6px 0' }}>
          Total: {applications.length}
        </span>
      </div>

      {loading && <LoadingSpinner label="Loading applications..." />}
      {!loading && applications.length === 0 && (
        <EmptyState msg={`No ${filterStatus === 'all' ? '' : filterStatus + ' '}applications found.`} />
      )}

      {!loading && applications.map(app => (
        <div
          key={app.id}
          className="admin-dashboard__list-card"
          style={{
            borderColor: `color-mix(in srgb, ${statusColor[app.status] || 'var(--text-tertiary)'} 40%, var(--border-medium))`,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                <span style={{ fontWeight: 700, fontSize: '1rem' }}>{app.fullName}</span>
                <span style={{
                  padding: '3px 10px', borderRadius: '999px', fontSize: '11px', fontWeight: 700,
                  background: `color-mix(in srgb, ${statusColor[app.status] || 'var(--text-tertiary)'} 18%, transparent)`,
                  color: statusColor[app.status] || 'var(--text-tertiary)',
                  border: `1px solid color-mix(in srgb, ${statusColor[app.status] || 'var(--text-tertiary)'} 42%, transparent)`,
                }}>
                  {app.status.toUpperCase()}
                </span>
              </div>

              <div className="admin-dashboard__app-meta-grid">
                <div>Org: <strong>{app.organization}</strong></div>
                <div>Wallet: <span style={{ fontFamily: 'monospace' }}>{formatAddr(app.wallet)}</span></div>
                {app.website && (
                  <div>
                    Site:{' '}
                    <a href={app.website} target="_blank" rel="noopener noreferrer" className="admin-dashboard__app-link">
                      {app.website}
                    </a>
                  </div>
                )}
                {app.experience && <div>Experience: {app.experience.slice(0, 80)}{app.experience.length > 80 ? '...' : ''}</div>}
              </div>

              <div className="admin-dashboard__app-quote">
                <strong>Reason:</strong> {app.reason}
              </div>

              {app.reviewNotes && (
                <div style={{
                  marginTop: '8px',
                  fontSize: '13px',
                  color: app.status === 'rejected' ? 'var(--danger-dark)' : 'var(--success-dark)',
                }}>
                  <strong>Review Notes:</strong> {app.reviewNotes}
                </div>
              )}

              <div style={{ marginTop: '8px', fontSize: '11px', color: 'var(--text-muted)' }}>
                Submitted: {new Date(app.createdAt).toLocaleDateString()}
                {app.reviewedAt && ` · Reviewed: ${new Date(app.reviewedAt).toLocaleDateString()}`}
              </div>
            </div>

            {/* Action buttons */}
            {app.status === 'pending' && (
              <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
                <button
                  type="button"
                  className="admin-dashboard__btn admin-dashboard__btn--success"
                  onClick={() => handleApprove(app)}
                  disabled={actionLoading === app.id}
                >
                  {actionLoading === app.id ? '...' : 'Approve'}
                </button>
                <button
                  type="button"
                  className="admin-dashboard__btn admin-dashboard__btn--danger"
                  onClick={() => setRejectModal(app)}
                  disabled={actionLoading === app.id}
                >
                  Reject
                </button>
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
};


// ══════════════════════════════════════════════════════════════════════════════
// SUPPORT REPORTS TAB
// ══════════════════════════════════════════════════════════════════════════════
const supportStatusColor = {
  open: 'var(--warning-dark)',
  reviewed: 'var(--primary-dark)',
  closed: 'var(--text-tertiary)',
};

const SupportTab = ({ showToast }) => {
  const { showToast: notify } = useToast();
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [filterStatus, setFilterStatus] = useState('open');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const limit = 10;

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, limit };
      if (filterStatus !== 'all') {
        params.status = filterStatus;
      }
      const r = await adminAPI.getSupportReports(params);
      setReports(r.reports || []);
      setTotal(r.total || 0);
    } catch (e) {
      console.error('Load support reports error:', e);
    } finally {
      setLoading(false);
    }
  }, [filterStatus, page]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  // Reset page when filter changes
  useEffect(() => {
    setPage(1);
  }, [filterStatus]);

  const handleStatusChange = async (id, status) => {
    setActionLoading(id);
    try {
      await adminAPI.updateSupportReportStatus(id, status);
      showToast(`Status updated to ${status}`);
      loadReports();
    } catch (e) {
      notify(readableError(e, 'Could not update report status.'), { variant: 'error', duration: 5500 });
    } finally {
      setActionLoading(null);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const formatTargetId = (id) => (id && id.startsWith('0x') && id.length === 42) ? fmt(id) : id;

  return (
    <div>
      {/* Filters and Metadata */}
      <div className="admin-dashboard__filter-row">
        {['open', 'reviewed', 'closed', 'all'].map(s => (
          <button
            key={s}
            type="button"
            onClick={() => setFilterStatus(s)}
            className="admin-dashboard__filter-btn"
            style={{
              background: filterStatus === s
                ? (supportStatusColor[s] || 'var(--primary)')
                : undefined,
              color: filterStatus === s ? 'var(--text-on-primary)' : undefined,
              borderColor: filterStatus === s ? 'transparent' : undefined,
            }}
          >
            {s.charAt(0).toUpperCase() + s.slice(1)}
          </button>
        ))}
        <span style={{ marginLeft: 'auto', color: 'var(--text-tertiary)', fontSize: '13px', padding: '6px 0' }}>
          Total Reports: {total}
        </span>
      </div>

      {loading && <LoadingSpinner label="Loading support reports..." />}
      {!loading && reports.length === 0 && (
        <EmptyState msg={`No ${filterStatus === 'all' ? '' : filterStatus + ' '}reports found.`} />
      )}

      {!loading && reports.map(report => (
        <motion.div
          key={report._id}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="admin-dashboard__list-card admin-dashboard__support-item"
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ flex: 1, minWidth: '280px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                <span style={{ fontWeight: 700, fontSize: '1rem' }}>
                  Reporter: <span style={{ fontFamily: 'monospace', fontSize: '13px' }}>{fmt(report.reporterWallet)}</span>
                </span>
                <Badge text={report.status} color={supportStatusColor[report.status] || 'var(--text-tertiary)'} />
              </div>

              <div className="admin-dashboard__app-meta-grid">
                <div>Type: <strong style={{ textTransform: 'capitalize' }}>{report.targetType}</strong></div>
                {report.targetId && (
                  <div>Reference ID: <span style={{ fontFamily: 'monospace', fontSize: '12px' }}>{formatTargetId(report.targetId)}</span></div>
                )}
              </div>

              <div className="admin-dashboard__app-quote" style={{ marginTop: '12px', whiteSpace: 'pre-wrap' }}>
                <strong>Details:</strong> {report.message}
              </div>

              <div style={{ marginTop: '12px', fontSize: '11px', color: 'var(--text-muted)' }}>
                Submitted: {new Date(report.createdAt).toLocaleString()}
                {report.updatedAt !== report.createdAt && ` · Updated: ${new Date(report.updatedAt).toLocaleString()}`}
              </div>
            </div>

            {/* Action Buttons */}
            <div style={{ display: 'flex', gap: '8px', flexShrink: 0, marginTop: '4px' }}>
              {report.status !== 'reviewed' && (
                <button
                  type="button"
                  className="admin-dashboard__btn admin-dashboard__btn--primary admin-dashboard__btn--sm"
                  onClick={() => handleStatusChange(report._id, 'reviewed')}
                  disabled={actionLoading === report._id}
                >
                  Mark Reviewed
                </button>
              )}
              {report.status !== 'closed' && (
                <button
                  type="button"
                  className="admin-dashboard__btn admin-dashboard__btn--danger admin-dashboard__btn--sm"
                  onClick={() => handleStatusChange(report._id, 'closed')}
                  disabled={actionLoading === report._id}
                >
                  Close Issue
                </button>
              )}
              {report.status !== 'open' && (
                <button
                  type="button"
                  className="admin-dashboard__btn admin-dashboard__btn--secondary admin-dashboard__btn--sm"
                  onClick={() => handleStatusChange(report._id, 'open')}
                  disabled={actionLoading === report._id}
                >
                  Re-open
                </button>
              )}
            </div>
          </div>
        </motion.div>
      ))}

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '16px', marginTop: '24px' }}>
          <button
            type="button"
            className="admin-dashboard__btn admin-dashboard__btn--secondary admin-dashboard__btn--sm"
            onClick={() => setPage(p => Math.max(1, p - 1))}
            disabled={page === 1}
          >
            &larr; Previous
          </button>
          <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
            Page <strong>{page}</strong> of <strong>{totalPages}</strong>
          </span>
          <button
            type="button"
            className="admin-dashboard__btn admin-dashboard__btn--secondary admin-dashboard__btn--sm"
            onClick={() => setPage(p => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
          >
            Next &rarr;
          </button>
        </div>
      )}
    </div>
  );
};


// ── Shared UI atoms ───────────────────────────────────────────────────────────
const LoadingSpinner = ({ label }) => (
  <div className="admin-dashboard__loading">
    <div className="admin-dashboard__spinner" />
    {label}
  </div>
);

const EmptyState = ({ icon, msg }) => (
  <div className="admin-dashboard__empty">
    {icon ? <div style={{ fontSize: '3rem', marginBottom: '12px' }}>{icon}</div> : null}
    <p style={{ margin: 0 }}>{msg}</p>
  </div>
);

const ErrorMsg = ({ msg }) => (
  <div className="admin-dashboard__error">{msg}</div>
);

export default AdminDashboard;