// components/AdminDashboard.jsx — NEW FILE
// Full admin panel: Users management, Event approval, Platform analytics.
// Only rendered when userRole === 'admin' (enforced by RoleRoute in App.jsx).
import React, { useState, useEffect, useCallback } from 'react';
import { useAuth }    from '../contexts/AuthContext';
import { adminAPI }   from '../services/api.js';
import { motion }     from 'framer-motion';
import { Settings, BarChart3, CalendarDays, FileText, Users, CheckCircle2, Clock3, XCircle, Ticket, ShoppingBag, ShieldCheck, RefreshCw, Lock } from 'lucide-react';

// ── Helpers ───────────────────────────────────────────────────────────────────
const fmt = (addr) => addr ? `${addr.slice(0, 8)}...${addr.slice(-6)}` : '';

const Badge = ({ text, color }) => (
  <span style={{
    display: 'inline-block', padding: '3px 10px', borderRadius: '999px',
    fontSize: '12px', fontWeight: 600,
    background: `${color}22`, color, border: `1px solid ${color}44`,
  }}>
    {text}
  </span>
);

const roleColor = { user: '#6366f1', organizer: '#10b981', admin: '#f59e0b' };
const statusColor = { pending: '#f59e0b', approved: '#10b981', rejected: '#ef4444' };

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
    <div style={{ color: 'var(--text-primary, #e2e8f0)' }}>
      {/* Toast */}
      {toast && (
        <div style={{
          position: 'fixed', top: 20, right: 20, zIndex: 9999,
          background: '#10b981', color: '#fff',
          padding: '12px 20px', borderRadius: '10px',
          boxShadow: '0 4px 20px rgba(0,0,0,0.3)', fontSize: '14px',
        }}>
          <CheckCircle2 size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />{toast}
        </div>
      )}

      {/* Header */}
      <div style={{ marginBottom: '24px' }}>
        <h1 style={{ margin: 0, fontSize: '1.8rem', fontWeight: 700 }}>
          <Settings size={22} strokeWidth={1.8} style={{ marginRight: 8, verticalAlign: 'text-bottom' }} aria-hidden="true" />Admin Dashboard
        </h1>
        <p style={{ margin: '6px 0 0', color: 'var(--text-secondary, #94a3b8)', fontSize: '14px' }}>
          Signed in as <strong>{fmt(user?.wallet)}</strong> — Admin
        </p>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '24px', flexWrap: 'wrap' }}>
        {[
          { id: 'analytics', label: 'Analytics' },
          { id: 'events', label: 'Event Approvals' },
          { id: 'applications', label: 'Organizer Applications' },
          { id: 'users', label: 'Users' },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            style={{
              padding: '10px 20px', border: 'none', borderRadius: '10px',
              cursor: 'pointer', fontWeight: 600, fontSize: '14px',
              background: activeTab === tab.id ? '#6366f1' : 'rgba(255,255,255,0.08)',
              color: activeTab === tab.id ? '#fff' : 'var(--text-secondary, #94a3b8)',
              transition: 'all 0.2s',
            }}
          >
            {tab.id === 'analytics' && <BarChart3 size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />}
            {tab.id === 'events' && <CalendarDays size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />}
            {tab.id === 'applications' && <FileText size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />}
            {tab.id === 'users' && <Users size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />}
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === 'analytics'    && <AnalyticsTab />}
{activeTab === 'events'       && <EventsTab       showToast={showToast} />}
{activeTab === 'applications' && <ApplicationsTab showToast={showToast} />}
{activeTab === 'users'        && <UsersTab        showToast={showToast} currentAdmin={user?.wallet} />}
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
    { label: 'Total Users', value: data.users.total, icon: Users, color: '#6366f1' },
    { label: 'Organizers', value: data.users.organizers, icon: Users, color: '#10b981' },
    { label: 'Blocked Users', value: data.users.blocked, icon: Lock, color: '#ef4444' },
    { label: 'New This Week', value: data.users.recentWeek, icon: RefreshCw, color: '#f59e0b' },
    { label: 'Approved Events', value: data.events.approved, icon: CheckCircle2, color: '#10b981' },
    { label: 'Pending Approval', value: data.events.pending, icon: Clock3, color: '#f59e0b' },
    { label: 'Rejected Events', value: data.events.rejected, icon: XCircle, color: '#ef4444' },
    { label: 'Total Tickets', value: data.tickets.total, icon: Ticket, color: '#6366f1' },
    { label: 'Active Tickets', value: data.tickets.active, icon: CheckCircle2, color: '#10b981' },
    { label: 'Used Tickets', value: data.tickets.used, icon: ShieldCheck, color: '#94a3b8' },
    { label: 'Active Listings', value: data.marketplace.activeListings, icon: ShoppingBag, color: '#6366f1' },
    { label: 'Total Listings', value: data.marketplace.totalListings, icon: FileText, color: '#94a3b8' },
  ];

  return (
    <div>
      <h2 style={{ margin: '0 0 16px', fontSize: '1.1rem', color: 'var(--text-secondary,#94a3b8)' }}>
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
            style={{
              background: 'rgba(255,255,255,0.05)',
              border: `1px solid ${card.color}33`,
              borderRadius: '12px',
              padding: '20px',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: '28px', marginBottom: '8px' }}><card.icon size={22} strokeWidth={1.8} aria-hidden="true" /></div>
            <div style={{ fontSize: '2rem', fontWeight: 700, color: card.color }}>
              {card.value}
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-secondary,#94a3b8)', marginTop: '4px' }}>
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
      alert(`Approve failed: ${e.error || e.message}`);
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
      alert(`Reject failed: ${e.error || e.message}`);
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div>
      {/* Reject Modal */}
      {rejectModal && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)',
          zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <div style={{
            background: '#1e1b4b', border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: '16px', padding: '28px', width: '420px', maxWidth: '90vw',
          }}>
            <h3 style={{ margin: '0 0 12px', color: '#ef4444' }}>❌ Reject Event</h3>
            <p style={{ color: '#94a3b8', margin: '0 0 16px', fontSize: '14px' }}>
              Rejecting: <strong style={{ color: '#e2e8f0' }}>{rejectModal.name}</strong>
            </p>
            <textarea
              value={rejectReason}
              onChange={e => setRejectReason(e.target.value)}
              placeholder="Reason for rejection (shown to organizer)..."
              rows={3}
              style={{
                width: '100%', background: 'rgba(255,255,255,0.06)',
                border: '1px solid rgba(255,255,255,0.15)', borderRadius: '8px',
                padding: '10px', color: '#e2e8f0', fontSize: '14px',
                resize: 'vertical', boxSizing: 'border-box',
              }}
            />
            <div style={{ display: 'flex', gap: '10px', marginTop: '16px', justifyContent: 'flex-end' }}>
              <button
                onClick={() => { setRejectModal(null); setRejectReason(''); }}
                style={btnStyle('#94a3b8')}
              >
                Cancel
              </button>
              <button
                onClick={handleReject}
                disabled={!!actionLoading}
                style={btnStyle('#ef4444')}
              >
                {actionLoading ? 'Rejecting...' : 'Confirm Reject'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Filter */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '20px', flexWrap: 'wrap' }}>
        {['pending', 'approved', 'rejected', 'all'].map(s => (
          <button
            key={s}
            onClick={() => setFilterStatus(s)}
            style={{
              padding: '6px 16px', border: 'none', borderRadius: '8px',
              cursor: 'pointer', fontSize: '13px', fontWeight: 600,
              background: filterStatus === s
                ? (statusColor[s] || '#6366f1')
                : 'rgba(255,255,255,0.08)',
              color: filterStatus === s ? '#fff' : '#94a3b8',
            }}
          >
            {s.charAt(0).toUpperCase() + s.slice(1)}
          </button>
        ))}
      </div>

      {loading && <LoadingSpinner label="Loading events..." />}
      {!loading && events.length === 0 && (
        <EmptyState icon="📅" msg={`No ${filterStatus === 'all' ? '' : filterStatus + ' '}events found.`} />
      )}

      {!loading && events.map(event => (
        <motion.div
          key={event.eventId}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          style={{
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: '12px', padding: '20px',
            marginBottom: '12px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
                <span style={{ fontWeight: 700, fontSize: '1rem' }}>{event.name}</span>
                <Badge text={event.status} color={statusColor[event.status] || '#94a3b8'} />
              </div>
              <div style={{ fontSize: '13px', color: '#94a3b8', lineHeight: 1.6 }}>
                <span>📍 {event.venue}</span>
                <span style={{ margin: '0 8px' }}>|</span>
                <span>🗓️ {new Date(event.date).toLocaleDateString()}</span>
                <span style={{ margin: '0 8px' }}>|</span>
                <span>💰 {event.ticketPrice} ETH</span>
                <span style={{ margin: '0 8px' }}>|</span>
                <span>🎟️ {event.maxTickets} tickets</span>
                <br />
                <span>👤 Organizer: {fmt(event.organizer)}</span>
                {event.rejectedReason && (
                  <span style={{ color: '#ef4444', display: 'block', marginTop: '4px' }}>
                    Reason: {event.rejectedReason}
                  </span>
                )}
              </div>
              <p style={{ fontSize: '13px', color: '#64748b', margin: '8px 0 0', lineHeight: 1.5 }}>
                {event.description?.slice(0, 140)}{event.description?.length > 140 ? '...' : ''}
              </p>
            </div>

            {/* Action buttons — only show for non-approved/rejected when pending */}
            <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
              {event.status === 'pending' && (
                <>
                  <button
                    onClick={() => handleApprove(event.eventId, event.name)}
                    disabled={actionLoading === event.eventId}
                    style={btnStyle('#10b981')}
                  >
                    {actionLoading === event.eventId ? '...' : '✅ Approve'}
                  </button>
                  <button
                    onClick={() => setRejectModal({ eventId: event.eventId, name: event.name })}
                    disabled={actionLoading === event.eventId}
                    style={btnStyle('#ef4444')}
                  >
                    ❌ Reject
                  </button>
                </>
              )}
              {event.status === 'approved' && (
                <button
                  onClick={() => setRejectModal({ eventId: event.eventId, name: event.name })}
                  style={btnStyle('#ef4444', true)}
                >
                  Revoke
                </button>
              )}
              {event.status === 'rejected' && (
                <button
                  onClick={() => handleApprove(event.eventId, event.name)}
                  style={btnStyle('#10b981', true)}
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
  const [users,        setUsers]        = useState([]);
  const [loading,      setLoading]      = useState(true);
  const [actionLoading,setActionLoading]= useState(null);
  const [search,       setSearch]       = useState('');
  const [filterRole,   setFilterRole]   = useState('all');
  const { isSuperAdmin: currentUserIsSuperAdmin } = useAuth();  // ← USE THIS
    console.log('🔍 UsersTab - currentUserIsSuperAdmin:', currentUserIsSuperAdmin);
  console.log('🔍 UsersTab - full user object:', useAuth().user);
  
  // ADD THIS to check if current user is super admin
 useEffect(() => {
    const checkSuperAdmin = async () => {
        try {
            // Import apiClient if not already available
            const me = await adminAPI.getAnalytics(); // This won't work - use proper endpoint
        } catch {}
    };
    checkSuperAdmin();
}, []);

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
      alert('You cannot change your own role.');
      return;
    }
    setActionLoading(wallet + '-role');
    try {
      await adminAPI.updateUserRole(wallet, newRole);
      showToast(`Role updated to ${newRole}`);
      loadUsers();
    } catch (e) {
      alert(`Role update failed: ${e.error || e.message}`);
    } finally {
      setActionLoading(null);
    }
  };

  const handleBlock = async (wallet, currentlyBlocked) => {
    if (wallet.toLowerCase() === currentAdmin?.toLowerCase()) {
      alert('You cannot block yourself.');
      return;
    }
    setActionLoading(wallet + '-block');
    try {
      await adminAPI.blockUser(wallet, !currentlyBlocked);
      showToast(currentlyBlocked ? 'User unblocked' : 'User blocked');
      loadUsers();
    } catch (e) {
      alert(`Block action failed: ${e.error || e.message}`);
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
          style={{
            padding: '8px 14px', background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.15)', borderRadius: '8px',
            color: 'black', fontSize: '13px', width: '240px',
          }}
        />
        {['all', 'user', 'organizer', 'admin'].map(r => (
          <button
            key={r}
            onClick={() => setFilterRole(r)}
            style={{
              padding: '6px 14px', border: 'none', borderRadius: '8px',
              cursor: 'pointer', fontSize: '13px', fontWeight: 600,
              background: filterRole === r ? (roleColor[r] || '#6366f1') : 'rgba(255,255,255,0.08)',
              color: filterRole === r ? '#270707' : '#94a3b8',
            }}
          >
            {r.charAt(0).toUpperCase() + r.slice(1)}
          </button>
        ))}
        <button onClick={loadUsers} style={btnStyle('#6366f1', true)}>🔄 Refresh</button>
      </div>

      {loading && <LoadingSpinner label="Loading users..." />}
      {!loading && users.length === 0 && <EmptyState icon="👥" msg="No users found." />}

      {!loading && users.map(u => (
        <motion.div
          key={u.wallet}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          style={{
            background: u.isBlocked ? 'rgba(239,68,68,0.06)' : 'rgba(255,255,255,0.04)',
            border: `1px solid ${u.isBlocked ? '#ef444444' : 'rgba(255,255,255,0.08)'}`,
            borderRadius: '12px', padding: '16px 20px',
            marginBottom: '10px',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            flexWrap: 'wrap', gap: '12px',
          }}
        >
          {/* User Info */}
          <div style={{ flex: 1, minWidth: '200px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
              <span style={{ fontFamily: 'monospace', fontSize: '13px', color: 'black' }}>
                {fmt(u.wallet)}
                {u.wallet.toLowerCase() === currentAdmin?.toLowerCase() && (
                  <span style={{ marginLeft: '8px', color: '#f59e0b', fontSize: '11px' }}>(you)</span>
                )}
              </span>
              <Badge text={u.role} color={roleColor[u.role] || '#94a3b8'} />
              {u.isBlocked && <Badge text="BLOCKED" color="#ef4444" />}
            </div>
            <div style={{ fontSize: '12px', color: '#64748b' }}>
              Joined {new Date(u.createdAt).toLocaleDateString()}
              {u.roleChangedAt && ` · Role changed ${new Date(u.roleChangedAt).toLocaleDateString()}`}
            </div>
          </div>

  {/* Actions */}
<div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
  
  {/* CASE 1: Current user is viewing themselves */}
  {u.wallet.toLowerCase() === currentAdmin?.toLowerCase() ? (
    <span style={{
      padding: '6px 12px',
      background: currentUserIsSuperAdmin ? 'rgba(245,158,11,0.15)' : 'rgba(99,102,241,0.12)',
      border: currentUserIsSuperAdmin ? '1px solid rgba(245,158,11,0.4)' : '1px solid rgba(99,102,241,0.35)',
      borderRadius: '8px',
      color: currentUserIsSuperAdmin ? '#f59e0b' : '#6366f1',
      fontSize: '12px',
      fontWeight: 600,
    }}>
      {currentUserIsSuperAdmin ? '👑 Super Admin (You)' : '🔒 Admin (You)'}
    </span>
  ) : (
    <>
      {/* CASE 2: Target user is Super Admin — no one can change */}
      {u.isSuperAdmin ? (
        <span style={{
          padding: '6px 12px',
          background: 'rgba(245,158,11,0.15)',
          border: '1px solid rgba(245,158,11,0.4)',
          borderRadius: '8px',
          color: '#f59e0b',
          fontSize: '12px',
          fontWeight: 600,
        }}>
          👑 Super Admin
        </span>
      ) : (
        <>
          {/* CASE 3: Current user IS Super Admin — can change anyone */}
          {currentUserIsSuperAdmin ? (
            <>
              <select
                value={u.role}
                onChange={e => handleRoleChange(u.wallet, e.target.value)}
                disabled={actionLoading === u.wallet + '-role'}
                style={{
                  padding: '6px 10px',
                  background: 'rgba(68, 13, 13, 0.08)',
                  border: '1px solid rgba(255,255,255,0.15)',
                  borderRadius: '8px',
                  color: '#0f0f10',
                  fontSize: '13px',
                  cursor: 'pointer',
                }}>
                <option value="user">User</option>
                <option value="organizer">Organizer</option>
                <option value="admin">Admin</option>
              </select>
              <button
                onClick={() => handleBlock(u.wallet, u.isBlocked)}
                disabled={actionLoading === u.wallet + '-block'}
                style={btnStyle(u.isBlocked ? '#10b981' : '#ef4444', true)}>
                {actionLoading === u.wallet + '-block' ? '...' : u.isBlocked ? '🔓 Unblock' : '🚫 Block'}
              </button>
            </>
          ) : (
            <>
              {/* CASE 4: Current user is regular Admin — can change users & organizers, NOT other admins */}
              {u.role === 'admin' ? (
                <span style={{
                  padding: '6px 12px',
                  background: 'rgba(99,102,241,0.12)',
                  border: '1px solid rgba(99,102,241,0.35)',
                  borderRadius: '8px',
                  color: '#6366f1',
                  fontSize: '12px',
                  fontWeight: 600,
                }}>
                  🔒 Admin (Only Super Admin can change)
                </span>
              ) : (
                <>
                  <select
                    value={u.role}
                    onChange={e => handleRoleChange(u.wallet, e.target.value)}
                    disabled={actionLoading === u.wallet + '-role'}
                    style={{
                      padding: '6px 10px',
                      background: 'rgba(19, 231, 37, 0.08)',
                      border: '1px solid rgba(12, 1, 1, 0.15)',
                      borderRadius: '8px',
                      color: '#151516',
                      fontSize: '13px',
                      cursor: 'pointer',
                    }}>
                    <option value="user">User</option>
                    <option value="organizer">Organizer</option>
                  </select>
                  <button
                    onClick={() => handleBlock(u.wallet, u.isBlocked)}
                    disabled={actionLoading === u.wallet + '-block'}
                    style={btnStyle(u.isBlocked ? '#10b981' : '#ef4444', true)}>
                    {actionLoading === u.wallet + '-block' ? '...' : u.isBlocked ? '🔓 Unblock' : '🚫 Block'}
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
      showToast(`✅ ${app.fullName} approved as organizer`);
      loadApplications();
    } catch (e) {
      alert(`Approve failed: ${e.error || e.message}`);
    } finally {
      setActionLoading(null);
    }
  };

  const handleReject = async () => {
    if (!rejectModal) return;
    setActionLoading(rejectModal.id);
    try {
      await adminAPI.rejectApplication(rejectModal.id, rejectNotes || 'No reason provided');
      showToast(`❌ ${rejectModal.fullName} rejected`);
      setRejectModal(null);
      setRejectNotes('');
      loadApplications();
    } catch (e) {
      alert(`Reject failed: ${e.error || e.message}`);
    } finally {
      setActionLoading(null);
    }
  };

  const formatAddr = (addr) => addr ? `${addr.slice(0, 8)}...${addr.slice(-6)}` : '';
  const statusColors = { pending: '#f59e0b', approved: '#10b981', rejected: '#ef4444' };

  return (
    <div>
      {/* Reject Modal */}
      {rejectModal && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)',
          zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <div style={{
            background: '#1e1b4b', border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: '16px', padding: '28px', width: '420px', maxWidth: '90vw',
          }}>
            <h3 style={{ margin: '0 0 12px', color: '#ef4444' }}>❌ Reject Application</h3>
            <p style={{ color: '#94a3b8', margin: '0 0 16px', fontSize: '14px' }}>
              Rejecting: <strong style={{ color: '#e2e8f0' }}>{rejectModal.fullName}</strong>
            </p>
            <textarea
              value={rejectNotes}
              onChange={e => setRejectNotes(e.target.value)}
              placeholder="Reason for rejection..."
              rows={3}
              style={{
                width: '100%', background: 'rgba(255,255,255,0.06)',
                border: '1px solid rgba(255,255,255,0.15)', borderRadius: '8px',
                padding: '10px', color: '#e2e8f0', fontSize: '14px',
                resize: 'vertical', boxSizing: 'border-box',
              }}
            />
            <div style={{ display: 'flex', gap: '10px', marginTop: '16px', justifyContent: 'flex-end' }}>
              <button onClick={() => { setRejectModal(null); setRejectNotes(''); }}
                style={btnStyle('#94a3b8')}>Cancel</button>
              <button onClick={handleReject} disabled={!!actionLoading}
                style={btnStyle('#ef4444')}>
                {actionLoading ? 'Rejecting...' : 'Confirm Reject'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Filter */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '20px', flexWrap: 'wrap' }}>
        {['pending', 'approved', 'rejected', 'all'].map(s => (
          <button key={s} onClick={() => setFilterStatus(s)}
            style={{
              padding: '6px 16px', border: 'none', borderRadius: '8px',
              cursor: 'pointer', fontSize: '13px', fontWeight: 600,
              background: filterStatus === s ? (statusColors[s] || '#6366f1') : 'rgba(255,255,255,0.08)',
              color: filterStatus === s ? '#fff' : '#94a3b8',
            }}>
            {s.charAt(0).toUpperCase() + s.slice(1)}
          </button>
        ))}
        <span style={{ marginLeft: 'auto', color: '#94a3b8', fontSize: '13px', padding: '6px 0' }}>
          Total: {applications.length}
        </span>
      </div>

      {loading && <LoadingSpinner label="Loading applications..." />}
      {!loading && applications.length === 0 && (
        <EmptyState icon="📝" msg={`No ${filterStatus === 'all' ? '' : filterStatus + ' '}applications found.`} />
      )}

      {!loading && applications.map(app => (
        <div key={app.id} style={{
          background: 'rgba(255,255,255,0.04)',
          border: `1px solid ${statusColors[app.status]}44`,
          borderRadius: '12px', padding: '20px',
          marginBottom: '12px',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
                <span style={{ fontWeight: 700, fontSize: '1rem' }}>{app.fullName}</span>
                <span style={{
                  padding: '3px 10px', borderRadius: '999px', fontSize: '11px', fontWeight: 700,
                  background: `${statusColors[app.status]}22`, color: statusColors[app.status],
                }}>
                  {app.status.toUpperCase()}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '13px', color: '#94a3b8' }}>
                <div>🏢 <strong style={{ color: '#e2e8f0' }}>{app.organization}</strong></div>
                <div>👛 <span style={{ fontFamily: 'monospace' }}>{formatAddr(app.wallet)}</span></div>
                {app.website && <div>🔗 <a href={app.website} target="_blank" style={{ color: '#6366f1' }}>{app.website}</a></div>}
                {app.experience && <div>📋 Exp: {app.experience.slice(0, 80)}{app.experience.length > 80 ? '...' : ''}</div>}
              </div>

              <div style={{ marginTop: '10px', padding: '10px', background: 'rgba(255,255,255,0.03)', borderRadius: '8px', fontSize: '13px', color: '#e2e8f0' }}>
                <strong>Reason:</strong> {app.reason}
              </div>

              {app.reviewNotes && (
                <div style={{ marginTop: '8px', fontSize: '13px', color: app.status === 'rejected' ? '#ef4444' : '#10b981' }}>
                  <strong>Review Notes:</strong> {app.reviewNotes}
                </div>
              )}

              <div style={{ marginTop: '8px', fontSize: '11px', color: '#64748b' }}>
                Submitted: {new Date(app.createdAt).toLocaleDateString()}
                {app.reviewedAt && ` · Reviewed: ${new Date(app.reviewedAt).toLocaleDateString()}`}
              </div>
            </div>

            {/* Action buttons */}
            {app.status === 'pending' && (
              <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
                <button onClick={() => handleApprove(app)}
                  disabled={actionLoading === app.id}
                  style={btnStyle('#10b981')}>
                  {actionLoading === app.id ? '...' : '✅ Approve'}
                </button>
                <button onClick={() => setRejectModal(app)}
                  disabled={actionLoading === app.id}
                  style={btnStyle('#ef4444')}>
                  ❌ Reject
                </button>
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
};


// ── Shared UI atoms ───────────────────────────────────────────────────────────
const LoadingSpinner = ({ label }) => (
  <div style={{ textAlign: 'center', padding: '40px', color: '#94a3b8' }}>
    <div style={{
      width: '36px', height: '36px', border: '3px solid rgba(255,255,255,0.1)',
      borderTopColor: '#6366f1', borderRadius: '50%',
      animation: 'spin 0.8s linear infinite', margin: '0 auto 12px',
    }} />
    {label}
    <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
  </div>
);

const EmptyState = ({ icon, msg }) => (
  <div style={{ textAlign: 'center', padding: '48px 24px', color: '#64748b' }}>
    <div style={{ fontSize: '3rem', marginBottom: '12px' }}>{icon}</div>
    <p style={{ margin: 0 }}>{msg}</p>
  </div>
);

const ErrorMsg = ({ msg }) => (
  <div style={{ color: '#ef4444', padding: '20px', textAlign: 'center' }}>{msg}</div>
);

const btnStyle = (color, small = false) => ({
  padding: small ? '6px 12px' : '8px 16px',
  background: `${color}22`, border: `1px solid ${color}55`,
  color, borderRadius: '8px', cursor: 'pointer',
  fontSize: small ? '12px' : '13px', fontWeight: 600,
  whiteSpace: 'nowrap',
});

export default AdminDashboard;