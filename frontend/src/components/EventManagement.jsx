// components/EventManagement.jsx — UPDATED
// Changes:
//   • After createEvent, shows "Pending Approval" message instead of success
//   • Removed blockchain createEvent call from form submit — organizer should
//     call it AFTER admin approves (from MyEvents page once approved)
//   • handleCreateEvent now clearly separates backend-save from on-chain-register
//   • Shows organizer's own events with status badges (pending/approved/rejected)
import React, { useState, useEffect } from 'react';
import { useAuth }                     from '../contexts/AuthContext';
import { useNavigate, useLocation }    from 'react-router-dom';
import { motion }                      from 'framer-motion';
import { eventsAPI }                   from '../services/api.js';
import blockchainService               from '../services/blockchain.js';
import '../AvailableEvents.css';
import '../Common.css';
import '../EventManagement.css';

const EventManagement = () => {
  const { user }    = useAuth();
  const navigate    = useNavigate();
  const location    = useLocation();

  const [activeTab,    setActiveTab]    = useState('create');
  const [loading,      setLoading]      = useState(false);
  const [message,      setMessage]      = useState('');
  const [myEvents,     setMyEvents]     = useState([]);
  const [realBalance,  setRealBalance]  = useState('');

  const [eventForm, setEventForm] = useState({
    name: '', description: '', date: '', venue: '',
    maxTickets: '', ticketPrice: '', maxResalePrice: '',
    royaltyBps: '500', maxResales: '3',
  });

  const [mintForm, setMintForm] = useState({
    eventId: '', count: '10', maxResales: '3', maxResalePrice: '0',
  });

  // Read tab + eventId from URL (?tab=mint&eventId=5)
  useEffect(() => {
    const params  = new URLSearchParams(location.search);
    const tab     = params.get('tab');
    const eventId = params.get('eventId');
    if (tab)     setActiveTab(tab);
    if (eventId) setMintForm(prev => ({ ...prev, eventId }));
  }, [location.search]);

  // Load organizer's events
  useEffect(() => {
    if (user?.wallet) loadMyEvents();
  }, [user?.wallet]);

  const loadMyEvents = async () => {
    try {
      const res = await eventsAPI.getEvents({ organizer: user.wallet });
      setMyEvents(res.events || []);
    } catch (err) {
      console.error('Load events error:', err);
    }
  };

  // ── Create Event ──────────────────────────────────────────────────────────
  // Step 1: Save to backend (status = 'pending', awaits admin approval)
  // Step 2: On-chain createEvent() is called AFTER admin approves, from MyEvents
  const handleCreateEvent = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);
      setMessage('');

      const { name, description, date, venue, maxTickets, ticketPrice, maxResalePrice, royaltyBps, maxResales } = eventForm;

      if (!name || !description || !date || !venue || !maxTickets || !ticketPrice) {
        setMessage('❌ All fields are required');
        return;
      }

      // Step 1: Backend save (event gets status = 'pending')
      setMessage('📤 Submitting event for admin approval...');
      const result = await eventsAPI.createEvent({
        name, description, date, venue,
        maxTickets: Number(maxTickets),
        ticketPrice, maxResalePrice: maxResalePrice || '0',
        royaltyBps: Number(royaltyBps),
        maxResales: Number(maxResales),
      });

      if (!result.success) throw new Error(result.error || 'Backend save failed');

      const eventId = result.event.eventId;

      // NEW: Show pending approval message instead of blockchain success
      setMessage(
        `✅ Event "${name}" submitted! Event ID: ${eventId}\n\n` +
        `⏳ Status: PENDING ADMIN APPROVAL\n\n` +
        `Your event will appear to users after an admin approves it. ` +
        `Once approved, you can register it on the blockchain and mint tickets ` +
        `from My Events → Mint Tickets.`
      );

      // Reset form
      setEventForm({ name: '', description: '', date: '', venue: '', maxTickets: '', ticketPrice: '', maxResalePrice: '', royaltyBps: '500', maxResales: '3' });
      await loadMyEvents();
    } catch (err) {
      console.error('Create event error:', err);
      setMessage(`❌ Failed: ${err.message || JSON.stringify(err)}`);
    } finally {
      setLoading(false);
    }
  };

  // ── Register on blockchain (called AFTER admin approval) ──────────────────
  const handleRegisterOnChain = async (event) => {
    if (event.status !== 'approved') {
      alert('Event must be approved by admin before registering on-chain.');
      return;
    }
    try {
      setLoading(true);
      setMessage(`⛓️ Registering event ${event.eventId} on blockchain...`);
      const result = await blockchainService.createEvent(
        event.eventId, event.maxTickets, event.maxResales || 3, 0
      );
      if (result.success) {
        setMessage(`✅ Event ${event.eventId} registered on blockchain! You can now mint tickets.`);
        navigate(`/organizer?tab=mint&eventId=${event.eventId}`);
      } else {
        setMessage(`❌ Blockchain registration failed: ${result.error}`);
      }
    } catch (err) {
      setMessage(`❌ Blockchain error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  // ── Mint Tickets ──────────────────────────────────────────────────────────
  const handleMintTickets = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);
      setMessage('');

      const { eventId, count, maxResales, maxResalePrice } = mintForm;

      if (!eventId || !count) {
        setMessage('❌ Please select an event and enter ticket count');
        return;
      }

      setMessage(`⛓️ Minting ${count} tickets for event ${eventId}...`);
      const result = await blockchainService.mintTickets(
        Number(eventId),
        // user.wallet,
        Number(count),
        Number(maxResales),
        Number(maxResalePrice) || 0
      );

      if (result.success) {
        setMessage(`✅ Successfully minted ${count} tickets! Check your tickets in My Tickets.`);
        setMintForm({ eventId: '', count: '10', maxResales: '3', maxResalePrice: '0' });
      } else {
        setMessage(`❌ Minting failed: ${result.error}`);
      }
    } catch (err) {
      setMessage(`❌ Error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (form, field, value) => {
    if (form === 'event') setEventForm(prev => ({ ...prev, [field]: value }));
    else setMintForm(prev => ({ ...prev, [field]: value }));
  };

  const statusColor  = { pending: '#f59e0b', approved: '#10b981', rejected: '#ef4444' };
  const approvedEvents = myEvents.filter(e => e.status === 'approved');

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}>
      <div className="page-header" style={{ marginBottom: '24px' }}>
        <div>
          <h2 style={{ margin: 0 }}>Organizer Hub</h2>
          <p style={{ color: 'var(--text-secondary)', margin: '4px 0 0', fontSize: '14px' }}>
            Create and manage your events
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '24px', flexWrap: 'wrap' }}>
        {[
          { id: 'create',   label: '➕ Create Event' },
          { id: 'mint',     label: '🎫 Mint Tickets' },
          { id: 'myevents', label: `📋 My Events (${myEvents.length})` },
        ].map(tab => (
          <button key={tab.id} onClick={() => setActiveTab(tab.id)}
            style={{
              padding: '10px 20px', border: 'none', borderRadius: '10px',
              cursor: 'pointer', fontWeight: 600, fontSize: '14px',
              background: activeTab === tab.id ? '#6366f1' : 'rgba(255,255,255,0.08)',
              color: activeTab === tab.id ? '#fff' : '#94a3b8',
            }}>
            {tab.label}
          </button>
        ))}
      </div>

      {/* Message */}
      {message && (
        <div style={{
          background: message.startsWith('❌') ? 'rgba(239,68,68,0.1)' : 'rgba(99,102,241,0.1)',
          border: `1px solid ${message.startsWith('❌') ? '#ef444444' : '#6366f144'}`,
          borderRadius: '10px', padding: '16px 20px',
          marginBottom: '20px', fontSize: '14px', whiteSpace: 'pre-line',
          color: message.startsWith('❌') ? '#ef4444' : '#e2e8f0',
        }}>
          {message}
        </div>
      )}

      {/* ── CREATE EVENT TAB ── */}
      {activeTab === 'create' && (
        <div className="card" style={{ padding: '24px' }}>
          <h3 style={{ margin: '0 0 8px' }}>Create New Event</h3>
          <p style={{ color: '#94a3b8', fontSize: '13px', margin: '0 0 24px' }}>
            Events are submitted for admin approval before becoming visible to users.
          </p>
          <form onSubmit={handleCreateEvent}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
              {[
                { label: 'Event Name *',       field: 'name',           type: 'text',     full: true  },
                { label: 'Description *',      field: 'description',    type: 'textarea', full: true  },
                { label: 'Date & Time *',      field: 'date',           type: 'datetime-local'        },
                { label: 'Venue *',            field: 'venue',          type: 'text'                  },
                { label: 'Max Tickets *',      field: 'maxTickets',     type: 'number'                },
                { label: 'Ticket Price (ETH)*',field: 'ticketPrice',    type: 'number', step: '0.001'},
                { label: 'Max Resale Price',   field: 'maxResalePrice', type: 'number', step: '0.001'},
                { label: 'Royalty (bps)',      field: 'royaltyBps',     type: 'number'                },
                { label: 'Max Resales',        field: 'maxResales',     type: 'number'                },
              ].map(f => (
                <div key={f.field} style={{ gridColumn: f.full ? '1/-1' : 'auto' }}>
                  <label style={{ display: 'block', fontSize: '13px', color: '#94a3b8', marginBottom: '6px' }}>
                    {f.label}
                  </label>
                  {f.type === 'textarea' ? (
                    <textarea
                      value={eventForm[f.field]}
                      onChange={e => handleChange('event', f.field, e.target.value)}
                      rows={3}
                      required={f.label.includes('*')}
                      style={inputStyle}
                    />
                  ) : (
                    <input
                      type={f.type}
                      value={eventForm[f.field]}
                      onChange={e => handleChange('event', f.field, e.target.value)}
                      required={f.label.includes('*')}
                      step={f.step}
                      style={inputStyle}
                    />
                  )}
                </div>
              ))}
            </div>

            <div style={{ marginTop: '20px', padding: '12px', background: 'rgba(245,158,11,0.1)', borderRadius: '8px', fontSize: '13px', color: '#f59e0b' }}>
              ⏳ Your event will be submitted for admin review. Once approved, you can register it on-chain and mint tickets.
            </div>

            <button type="submit" disabled={loading}
              style={{ marginTop: '20px', padding: '12px 28px', background: loading ? '#4b4f7c' : '#6366f1', color: '#fff', border: 'none', borderRadius: '10px', fontWeight: 600, cursor: loading ? 'not-allowed' : 'pointer', fontSize: '15px' }}>
              {loading ? 'Submitting...' : '📤 Submit for Approval'}
            </button>
          </form>
        </div>
      )}

      {/* ── MINT TICKETS TAB ── */}
      {activeTab === 'mint' && (
        <div className="card" style={{ padding: '24px' }}>
          <h3 style={{ margin: '0 0 8px' }}>Mint Tickets</h3>
          <p style={{ color: '#94a3b8', fontSize: '13px', margin: '0 0 24px' }}>
            Only approved events that have been registered on-chain can have tickets minted.
          </p>

          {approvedEvents.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '32px', color: '#64748b' }}>
              <div style={{ fontSize: '2.5rem', marginBottom: '12px' }}>⏳</div>
              <p>No approved events yet. Create an event and wait for admin approval.</p>
            </div>
          ) : (
            <form onSubmit={handleMintTickets}>
              <div style={{ display: 'grid', gap: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', color: '#94a3b8', marginBottom: '6px' }}>
                    Event *
                  </label>
                  <select value={mintForm.eventId} onChange={e => handleChange('mint', 'eventId', e.target.value)} required style={inputStyle}>
                    <option value="">Select an approved event...</option>
                    {approvedEvents.map(ev => (
                      <option key={ev.eventId} value={ev.eventId}>
                        [{ev.eventId}] {ev.name} — {new Date(ev.date).toLocaleDateString()}
                      </option>
                    ))}
                  </select>
                </div>
                {[
                  { label: 'Number of Tickets *', field: 'count',           type: 'number' },
                  { label: 'Max Resales',          field: 'maxResales',      type: 'number' },
                  { label: 'Max Resale Price (ETH 0=no limit)', field: 'maxResalePrice', type: 'number', step: '0.001' },
                ].map(f => (
                  <div key={f.field}>
                    <label style={{ display: 'block', fontSize: '13px', color: '#94a3b8', marginBottom: '6px' }}>
                      {f.label}
                    </label>
                    <input type={f.type} value={mintForm[f.field]} step={f.step}
                      onChange={e => handleChange('mint', f.field, e.target.value)}
                      required={f.label.includes('*')} style={inputStyle} />
                  </div>
                ))}
              </div>
              <button type="submit" disabled={loading}
                style={{ marginTop: '20px', padding: '12px 28px', background: loading ? '#4b4f7c' : '#6366f1', color: '#fff', border: 'none', borderRadius: '10px', fontWeight: 600, cursor: loading ? 'not-allowed' : 'pointer', fontSize: '15px' }}>
                {loading ? 'Minting...' : '🎫 Mint Tickets'}
              </button>
            </form>
          )}
        </div>
      )}

      {/* ── MY EVENTS TAB ── */}
      {activeTab === 'myevents' && (
        <div>
          {myEvents.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '48px', color: '#64748b' }}>
              <div style={{ fontSize: '3rem', marginBottom: '12px' }}>📋</div>
              <p>No events yet. Create your first event!</p>
              <button onClick={() => setActiveTab('create')}
                style={{ marginTop: '12px', padding: '10px 24px', background: '#6366f1', color: '#fff', border: 'none', borderRadius: '10px', cursor: 'pointer', fontWeight: 600 }}>
                Create Event
              </button>
            </div>
          ) : (
            myEvents.map(event => (
              <div key={event.eventId} style={{
                background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: '12px', padding: '20px', marginBottom: '12px',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
                      <span style={{ fontWeight: 700 }}>[{event.eventId}] {event.name}</span>
                      <span style={{
                        padding: '2px 10px', borderRadius: '999px', fontSize: '11px', fontWeight: 700,
                        background: `${statusColor[event.status]}22`, color: statusColor[event.status],
                      }}>
                        {event.status?.toUpperCase()}
                      </span>
                    </div>
                    <div style={{ fontSize: '13px', color: '#94a3b8' }}>
                      {event.venue} · {new Date(event.date).toLocaleDateString()} · {event.ticketPrice} ETH
                    </div>
                    {event.rejectedReason && (
                      <div style={{ color: '#ef4444', fontSize: '13px', marginTop: '4px' }}>
                        Rejected: {event.rejectedReason}
                      </div>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {/* Register on-chain only for approved events */}
                    {event.status === 'approved' && (
                      <>
                        <button
                          onClick={() => handleRegisterOnChain(event)}
                          disabled={loading}
                          style={{ padding: '8px 14px', background: 'rgba(99,102,241,0.2)', border: '1px solid #6366f1', color: '#6366f1', borderRadius: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: 600 }}>
                          ⛓️ Register On-Chain
                        </button>
                        <button
                          onClick={() => { setActiveTab('mint'); setMintForm(p => ({ ...p, eventId: String(event.eventId) })); }}
                          style={{ padding: '8px 14px', background: 'rgba(16,185,129,0.2)', border: '1px solid #10b981', color: '#10b981', borderRadius: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: 600 }}>
                          🎫 Mint Tickets
                        </button>
                      </>
                    )}
                    {event.status === 'pending' && (
                      <span style={{ fontSize: '13px', color: '#f59e0b', padding: '8px' }}>
                        ⏳ Awaiting approval
                      </span>
                    )}
                    {event.status === 'rejected' && (
                      <span style={{ fontSize: '13px', color: '#ef4444', padding: '8px' }}>
                        ❌ Rejected — edit and resubmit
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </motion.div>
  );
};

const inputStyle = {
  width: '100%', padding: '10px 14px',
  background: 'rgba(255,255,255,0.06)',
  border: '1px solid rgba(255,255,255,0.15)',
  borderRadius: '8px', color: '#e2e8f0',
  fontSize: '14px', boxSizing: 'border-box',
};

export default EventManagement;













// // ============================================================
// // EventManagement.jsx — Fixed
// //
// // FIXES APPLIED:
// //   ISSUE-02 — handleCreateEvent() now calls blockchainService
// //              .createEvent() on-chain AFTER the backend returns
// //              a successful eventId. This was the critical missing
// //              step: the new contract requires createEvent() on-chain
// //              before mintTickets() is allowed.
// //
// //   ISSUE-10 — Pre-selects eventId in mintForm from URL query param
// //              (?eventId=N) so navigate(`/organizer?tab=mint&eventId=`)
// //              from MyEvents.jsx works correctly.
// //
// //   ISSUE-16 — Removed `category` from the backend payload. The Event
// //              model does not include it; sending it was harmless but
// //              misleading. Removed from form state and payload.
// //
// //   The mint tab now shows a clear two-step explanation so the
// //   organizer understands why createEvent must precede mintTickets.
// // ============================================================

// import React, { useState, useEffect } from 'react';
// import { useAuth } from '../contexts/AuthContext';
// import { useNavigate, useLocation } from 'react-router-dom';
// import { motion } from 'framer-motion';
// import { eventsAPI } from '../services/api.js';
// import blockchainService from '../services/blockchain.js';
// import '../AvailableEvents.css';
// import '../Common.css';
// import '../EventManagement.css';

// const EventManagement = () => {
//   const { user } = useAuth();
//   const navigate  = useNavigate();
//   const location  = useLocation();

//   const [activeTab, setActiveTab] = useState('create');
//   const [loading,   setLoading]   = useState(false);
//   const [message,   setMessage]   = useState('');
//   const [myEvents,  setMyEvents]  = useState([]);
//   const [realBalance, setRealBalance] = useState('');

//   const [stats, setStats] = useState({
//     totalEvents: 0, upcomingEvents: 0, totalTickets: 0,
//     revenue: '0.00', mintedTickets: 0,
//   });

//   // FIX (ISSUE-16): removed `category` from eventForm
//   const [eventForm, setEventForm] = useState({
//     name: '', description: '', date: '', venue: '',
//     maxTickets: '', ticketPrice: '', maxResalePrice: '',
//     royaltyBps: '500', maxResales: '3',
//   });

//   const [mintForm, setMintForm] = useState({
//     eventId: '', count: '10', maxResales: '3', maxResalePrice: '0',
//   });

//   // ── Effects ──────────────────────────────────────────────

//   useEffect(() => {
//     if (user?.wallet) {
//       checkBalance();
//       fetchMyEvents();
//     }
//   }, [user?.wallet]);

//   // FIX (ISSUE-10): read tab AND eventId from URL query params
//   useEffect(() => {
//     const params = new URLSearchParams(location.search);
//     const tab    = params.get('tab');
//     const eid    = params.get('eventId');

//     if (tab && ['create', 'mint', 'analytics'].includes(tab)) {
//       setActiveTab(tab);
//     }
//     if (eid) {
//       setMintForm(prev => ({ ...prev, eventId: eid }));
//       // Also switch to mint tab if an eventId is present
//       setActiveTab('mint');
//     }
//   }, [location.search]);

//   // ── Data fetching ─────────────────────────────────────────

//   const checkBalance = async () => {
//     try {
//       const balance = await blockchainService.getRealBalance();
//       setRealBalance(balance);
//     } catch (err) {
//       console.error('Balance error:', err);
//     }
//   };

//   const fetchMyEvents = async () => {
//     try {
//       const response = await eventsAPI.getEvents({ organizer: user.wallet });
//       const events   = response.events || [];
//       setMyEvents(events);

//       const now           = new Date();
//       const upcomingEvents = events.filter(e => new Date(e.date) > now).length;
//       const totalTickets  = events.reduce((s, e) => s + parseInt(e.maxTickets || 0), 0);
//       const revenue       = events.reduce((s, e) => {
//         return s + parseFloat(e.ticketPrice || 0) * parseInt(e.maxTickets || 0);
//       }, 0).toFixed(2);

//       setStats({ totalEvents: events.length, upcomingEvents, totalTickets, revenue, mintedTickets: 0 });
//     } catch (err) {
//       console.error('fetchMyEvents error:', err);
//     }
//   };

//   // ── Create Event ──────────────────────────────────────────
//   // FIX (ISSUE-02): Two-step process:
//   //   1. POST /events/create → backend assigns eventId and saves to MongoDB
//   //   2. blockchainService.createEvent(eventId, ...) → registers on-chain
//   //      This MUST happen before mintTickets() will succeed.
//   const handleCreateEvent = async (e) => {
//     e.preventDefault();
//     try {
//       setLoading(true);
//       setMessage('');

//       // ── Step 1: Backend registration ──────────────────────
//       setMessage('📝 Registering event in backend...');

//       const response = await eventsAPI.createEvent({
//         name:           eventForm.name,
//         description:    eventForm.description,
//         date:           eventForm.date,
//         venue:          eventForm.venue,
//         maxTickets:     parseInt(eventForm.maxTickets),
//         ticketPrice:    eventForm.ticketPrice,
//         maxResalePrice: eventForm.maxResalePrice || '0',
//         royaltyBps:     parseInt(eventForm.royaltyBps),
//         maxResales:     parseInt(eventForm.maxResales),
//         // FIX (ISSUE-16): `organizer` is now set from req.wallet (JWT) on the
//         // backend — sending it in the body is harmless but unnecessary.
//         // `category` removed entirely (field doesn't exist in Event model).
//       });

//       if (!response.success) {
//         throw new Error(response.error || 'Backend event creation failed');
//       }

//       const { eventId } = response.event;
//       setMessage(`✅ Backend saved (eventId: ${eventId}). Registering on blockchain...`);

//       // ── Step 2: On-chain registration ────────────────────
//       const onChainResult = await blockchainService.createEvent(
//         eventId,
//         parseInt(eventForm.maxTickets),
//         parseInt(eventForm.maxResales),
//         0  // endTime = 0 (no expiry)
//       );

//       if (!onChainResult.success) {
//         // On-chain failed — the event is in MongoDB but not on-chain.
//         // The organizer will need to call createEvent on-chain manually
//         // or we surface a clear error with instructions.
//         throw new Error(
//           `On-chain createEvent failed: ${onChainResult.error}\n` +
//           `Event was saved to backend (ID: ${eventId}) but NOT registered on-chain. ` +
//           `Minting will fail until on-chain registration succeeds.`
//         );
//       }

//       setMessage(`🎉 Event created! Backend ID: ${eventId} · Tx: ${onChainResult.transactionHash.slice(0, 18)}...`);

//       // Reset form
//       setEventForm({
//         name: '', description: '', date: '', venue: '',
//         maxTickets: '', ticketPrice: '', maxResalePrice: '',
//         royaltyBps: '500', maxResales: '3',
//       });

//       fetchMyEvents();

//     } catch (err) {
//       console.error('handleCreateEvent error:', err);
//       setMessage(`❌ ${err.message}`);
//     } finally {
//       setLoading(false);
//     }
//   };

//   // ── Mint Tickets ──────────────────────────────────────────
//   const handleMintTickets = async () => {
//     if (!mintForm.eventId || !mintForm.count) {
//       setMessage('❌ Please select an event and enter ticket count');
//       return;
//     }
//     try {
//       setLoading(true);
//       setMessage('🎫 Minting tickets on blockchain...');

//       const result = await blockchainService.mintTickets(
//         parseInt(mintForm.eventId),
//         parseInt(mintForm.count),
//         parseInt(mintForm.maxResales),
//         mintForm.maxResalePrice || '0'
//       );

//       if (result.success) {
//         setMessage(`🎉 Minted ${mintForm.count} tickets! Tx: ${result.transactionHash.slice(0, 18)}...`);
//         setMintForm(prev => ({ ...prev, count: '10' }));
//         checkBalance();
//         fetchMyEvents();
//       } else {
//         setMessage(`❌ Minting failed: ${result.error}`);
//       }
//     } catch (err) {
//       console.error('handleMintTickets error:', err);
//       setMessage('❌ Failed to mint tickets. Please try again.');
//     } finally {
//       setLoading(false);
//     }
//   };

//   // ── Helpers ───────────────────────────────────────────────

//   const handleInputChange = (e, formType) => {
//     if (formType === 'event') {
//       setEventForm(prev => ({ ...prev, [e.target.name]: e.target.value }));
//     } else if (formType === 'mint') {
//       setMintForm(prev => ({ ...prev, [e.target.name]: e.target.value }));
//     }
//   };

//   const formatDate = (dateString) =>
//     new Date(dateString).toLocaleDateString('en-US', {
//       year: 'numeric', month: 'short', day: 'numeric',
//       hour: '2-digit', minute: '2-digit',
//     });

//   const formatAddress = (address) =>
//     address ? `${address.slice(0, 6)}...${address.slice(-4)}` : '';

//   // ── Render ────────────────────────────────────────────────

//   return (
//     <motion.div
//       className="event-management-page"
//       initial={{ opacity: 0, y: 20 }}
//       animate={{ opacity: 1, y: 0 }}
//       transition={{ duration: 0.5 }}
//     >
//       {/* Header */}
//       <div className="management-header">
//         <div className="header-content">
//           <h2>Event Management</h2>
//           <p className="header-subtitle">Professional tools for event organizers</p>
//           <div className="organizer-info">
//             <div className="status-dot connected" />
//             <span className="organizer-address">Organizer: {formatAddress(user?.wallet)}</span>
//             {realBalance && (
//               <span className="balance-badge">
//                 <span className="balance-icon">💰</span>
//                 {realBalance} ETH
//               </span>
//             )}
//           </div>
//         </div>
//         <div className="header-nav">
//           <button className="btn btn-secondary" onClick={() => navigate('/organizer/events')}>
//             <span className="btn-icon">📅</span> My Events
//           </button>
//           <button className="btn btn-secondary" onClick={() => navigate('/dashboard')}>
//             <span className="btn-icon">📊</span> Dashboard
//           </button>
//         </div>
//       </div>

//       {/* Status message */}
//       {message && (
//         <div className={`message ${message.includes('🎉') ? 'success' : message.includes('📝') || message.includes('✅') ? 'info' : 'error'}`}>
//           <div className="message-content">
//             <span className="message-text">{message}</span>
//           </div>
//           <button className="message-close" onClick={() => setMessage('')}>✕</button>
//         </div>
//       )}

//       {/* Stats */}
//       <div className="management-stats">
//         {[
//           { icon: '📅', value: stats.totalEvents,   label: 'Total Events' },
//           { icon: '⏰', value: stats.upcomingEvents, label: 'Upcoming' },
//           { icon: '🎫', value: stats.totalTickets,   label: 'Total Tickets' },
//           { icon: '💰', value: `${stats.revenue} ETH`, label: 'Potential Revenue' },
//         ].map(s => (
//           <div key={s.label} className="stat-card card">
//             <div className="stat-icon">{s.icon}</div>
//             <div className="stat-content">
//               <div className="stat-value">{s.value}</div>
//               <div className="stat-label">{s.label}</div>
//             </div>
//           </div>
//         ))}
//       </div>

//       {/* Tabs */}
//       <div className="management-tabs card">
//         <div className="tabs-header">
//           <h3>Organizer Tools</h3>
//           <div className="tabs-navigation">
//             {[
//               { id: 'create',    icon: '✨', label: 'Create Event' },
//               { id: 'mint',      icon: '🎫', label: 'Mint Tickets' },
//               { id: 'analytics', icon: '📈', label: 'Analytics' },
//             ].map(tab => (
//               <button
//                 key={tab.id}
//                 className={`tab-btn ${activeTab === tab.id ? 'active' : ''}`}
//                 onClick={() => setActiveTab(tab.id)}
//               >
//                 <span className="tab-icon">{tab.icon}</span>
//                 {tab.label}
//               </button>
//             ))}
//           </div>
//         </div>

//         {/* ── Create Event Tab ── */}
//         {activeTab === 'create' && (
//           <div className="tab-content create-event-tab">
//             <div className="form-header">
//               <h4>Create New Event</h4>
//               <p className="form-description">
//                 Creates the event in the backend database <strong>and</strong> registers it on-chain.
//                 Both steps are required before tickets can be minted.
//               </p>
//             </div>

//             <form onSubmit={handleCreateEvent} className="event-form">
//               <div className="form-grid">
//                 <div className="form-group">
//                   <label>Event Name *</label>
//                   <input type="text" name="name" value={eventForm.name}
//                     onChange={e => handleInputChange(e, 'event')} required placeholder="Enter event name" />
//                 </div>

//                 <div className="form-group full-width">
//                   <label>Description *</label>
//                   <textarea name="description" value={eventForm.description}
//                     onChange={e => handleInputChange(e, 'event')} required rows="3"
//                     placeholder="Describe your event" />
//                 </div>

//                 <div className="form-group">
//                   <label>Date & Time *</label>
//                   <input type="datetime-local" name="date" value={eventForm.date}
//                     onChange={e => handleInputChange(e, 'event')} required />
//                 </div>

//                 <div className="form-group">
//                   <label>Venue *</label>
//                   <input type="text" name="venue" value={eventForm.venue}
//                     onChange={e => handleInputChange(e, 'event')} required placeholder="Event location" />
//                 </div>

//                 <div className="form-group">
//                   <label>Max Tickets *</label>
//                   <input type="number" name="maxTickets" value={eventForm.maxTickets}
//                     onChange={e => handleInputChange(e, 'event')} required min="1" placeholder="100" />
//                 </div>

//                 <div className="form-group">
//                   <label>Ticket Price (ETH) *</label>
//                   <div className="input-with-symbol">
//                     <input type="text" name="ticketPrice" value={eventForm.ticketPrice}
//                       onChange={e => handleInputChange(e, 'event')} required placeholder="0.1" />
//                     <span className="input-symbol">ETH</span>
//                   </div>
//                 </div>

//                 <div className="form-group">
//                   <label>Max Resale Price (ETH)</label>
//                   <div className="input-with-symbol">
//                     <input type="text" name="maxResalePrice" value={eventForm.maxResalePrice}
//                       onChange={e => handleInputChange(e, 'event')} placeholder="0 for no limit" />
//                     <span className="input-symbol">ETH</span>
//                   </div>
//                   <small className="helper-text">0 = No price limit</small>
//                 </div>

//                 <div className="form-group">
//                   <label>Max Resales</label>
//                   <input type="number" name="maxResales" value={eventForm.maxResales}
//                     onChange={e => handleInputChange(e, 'event')} min="0" max="10" />
//                 </div>

//                 <div className="form-group">
//                   <label>Royalty (%)</label>
//                   <div className="input-with-symbol">
//                     <input type="number" name="royaltyBps" value={eventForm.royaltyBps}
//                       onChange={e => handleInputChange(e, 'event')} min="0" max="50" step="0.1" />
//                     <span className="input-symbol">%</span>
//                   </div>
//                 </div>
//               </div>

//               <div className="form-actions">
//                 <button type="submit" className="btn btn-primary btn-large" disabled={loading}>
//                   {loading ? (
//                     <><span className="loading-spinner" /> Creating Event...</>
//                   ) : (
//                     <><span className="btn-icon">✨</span> Create Event (Backend + On-chain)</>
//                   )}
//                 </button>
//               </div>
//             </form>
//           </div>
//         )}

//         {/* ── Mint Tickets Tab ── */}
//         {activeTab === 'mint' && (
//           <div className="tab-content mint-tickets-tab">
//             <div className="mint-header">
//               <h4>Mint NFT Tickets</h4>
//               <p className="mint-description">
//                 Mint tickets for events that have already been created (both in backend and on-chain).
//                 The event must exist on-chain before minting will succeed.
//               </p>
//             </div>

//             <div className="mint-form">
//               <div className="mint-controls">
//                 <div className="form-group">
//                   <label>Select Event *</label>
//                   <select name="eventId" value={mintForm.eventId}
//                     onChange={e => handleInputChange(e, 'mint')} className="event-select" required>
//                     <option value="">Select an event</option>
//                     {myEvents.filter(e => new Date(e.date) > new Date()).map(event => (
//                       <option key={event.eventId} value={event.eventId}>
//                         {event.name} (ID: {event.eventId})
//                       </option>
//                     ))}
//                   </select>
//                 </div>

//                 <div className="form-group">
//                   <label>Ticket Count *</label>
//                   <input type="number" name="count" value={mintForm.count}
//                     onChange={e => handleInputChange(e, 'mint')} required min="1" max="1000" placeholder="10" />
//                 </div>

//                 <div className="form-group">
//                   <label>Max Resales</label>
//                   <input type="number" name="maxResales" value={mintForm.maxResales}
//                     onChange={e => handleInputChange(e, 'mint')} min="0" max="10" />
//                 </div>

//                 <div className="form-group">
//                   <label>Max Resale Price (ETH)</label>
//                   <input type="text" name="maxResalePrice" value={mintForm.maxResalePrice}
//                     onChange={e => handleInputChange(e, 'mint')} placeholder="0 for no limit" />
//                 </div>
//               </div>

//               <div className="mint-actions">
//                 <button
//                   className="btn btn-primary btn-large"
//                   onClick={handleMintTickets}
//                   disabled={loading || !mintForm.eventId}
//                 >
//                   {loading ? (
//                     <><span className="loading-spinner" /> Minting Tickets...</>
//                   ) : (
//                     <><span className="btn-icon">🎫</span> Mint {mintForm.count} Tickets</>
//                   )}
//                 </button>

//                 <div className="mint-info">
//                   <p className="info-text">
//                     <span className="info-icon">ℹ️</span>
//                     Tickets are minted to your wallet. After minting, list them on the marketplace
//                     so users can purchase them.
//                   </p>
//                 </div>
//               </div>
//             </div>

//             {/* Event quick-select list */}
//             {myEvents.filter(e => new Date(e.date) > new Date()).length > 0 && (
//               <div className="events-list card">
//                 <h5>Your Upcoming Events</h5>
//                 <div className="events-grid">
//                   {myEvents.filter(e => new Date(e.date) > new Date()).map(event => (
//                     <div key={event.eventId} className="event-preview">
//                       <div className="event-preview-header">
//                         <strong>{event.name}</strong>
//                         <span className="event-id">ID: {event.eventId}</span>
//                       </div>
//                       <div className="event-preview-details">
//                         <span>{event.venue}</span>
//                         <span>{formatDate(event.date)}</span>
//                       </div>
//                       <button
//                         className="btn btn-sm btn-outline"
//                         onClick={() => {
//                           setMintForm(prev => ({ ...prev, eventId: event.eventId.toString() }));
//                         }}
//                       >
//                         Select for Minting
//                       </button>
//                     </div>
//                   ))}
//                 </div>
//               </div>
//             )}
//           </div>
//         )}

//         {/* ── Analytics Tab ── */}
//         {activeTab === 'analytics' && (
//           <div className="tab-content analytics-tab">
//             <div className="analytics-header">
//               <h4>Revenue Analytics</h4>
//               <p className="analytics-description">Track your event revenue and ticket sales</p>
//             </div>

//             <div className="analytics-grid">
//               {[
//                 { value: stats.totalEvents,   label: 'Total Events',          color: 'primary' },
//                 { value: stats.totalTickets,   label: 'Total Tickets',         color: 'success' },
//                 { value: realBalance || '0.00', label: 'Current Balance (ETH)', color: 'warning' },
//                 { value: stats.revenue,        label: 'Potential Revenue (ETH)', color: 'info' },
//               ].map(item => (
//                 <div key={item.label} className={`analytics-card ${item.color}`}>
//                   <div className="analytics-value">{item.value}</div>
//                   <div className="analytics-label">{item.label}</div>
//                 </div>
//               ))}
//             </div>
//           </div>
//         )}
//       </div>

//       {/* Quick Links */}
//       <div className="quick-links card">
//         <h4>Quick Navigation</h4>
//         <div className="links-grid">
//           {[
//             { path: '/organizer/events', icon: '📅', label: 'View All Events' },
//             { path: '/marketplace',      icon: '🛒', label: 'Ticket Marketplace' },
//             { path: '/tickets',          icon: '🎫', label: 'My Tickets' },
//             { path: '/dashboard',        icon: '📊', label: 'Main Dashboard' },
//           ].map(link => (
//             <button key={link.path} className="btn btn-secondary" onClick={() => navigate(link.path)}>
//               <span className="link-icon">{link.icon}</span>
//               {link.label}
//             </button>
//           ))}
//         </div>
//       </div>
//     </motion.div>
//   );
// };

// export default EventManagement;