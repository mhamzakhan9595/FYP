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
import {
  buildEventFormErrors,
  buildMintFormErrors,
  sanitizeDecimalInput,
  sanitizeIntegerInput,
  sanitizeText,
  trimCollapseSpaces,
} from '../utils/formValidation.js';
import {
  Plus,
  Ticket,
  ListChecks,
  Send,
  Clock3,
  Link2,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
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
  const [eventTouched, setEventTouched] = useState({});
  const [mintTouched, setMintTouched] = useState({});
  const [eventErrors, setEventErrors] = useState({});
  const [mintErrors, setMintErrors] = useState({});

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
      const source = res.events || [];
      const enriched = await Promise.all(
        source.map(async (event) => {
          if (event.status !== 'approved') return { ...event, onChainRegistered: false };
          const fromTxHash = Boolean(event.onChainTxHash && String(event.onChainTxHash).trim() !== '');
          if (fromTxHash) return { ...event, onChainRegistered: true, onChainSource: 'backend-tx-hash' };
          const fromChain = await blockchainService.isEventActive(Number(event.eventId)).catch(() => false);
          return {
            ...event,
            onChainRegistered: Boolean(fromChain),
            onChainSource: fromChain ? 'contract' : 'none',
          };
        })
      );
      setMyEvents(enriched);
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

      const localErrors = buildEventFormErrors(eventForm);
      setEventTouched({
        name: true, description: true, date: true, venue: true, maxTickets: true,
        ticketPrice: true, maxResalePrice: true, royaltyBps: true, maxResales: true,
      });
      if (Object.keys(localErrors).length > 0) {
        setMessage('❌ Please review the highlighted fields before submitting.');
        return;
      }
      const { name, description, date, venue, maxTickets, ticketPrice, maxResalePrice, royaltyBps, maxResales } = eventForm;

      // Step 1: Backend save (event gets status = 'pending')
      setMessage('📤 Submitting event for admin approval...');
      const result = await eventsAPI.createEvent({
        name: trimCollapseSpaces(name),
        description: trimCollapseSpaces(description),
        date,
        venue: trimCollapseSpaces(venue),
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
      setEventTouched({});
      await loadMyEvents();
    } catch (err) {
      console.error('Create event error:', err);
      setMessage(`❌ Failed: ${err.message || JSON.stringify(err)}`);
    } finally {
      setLoading(false);
    }
  };

// Register on blockchain - SHOULD ONLY BE CALLED IF EVENT ISN'T ALREADY ON-CHAIN
const handleRegisterOnChain = async (event) => {
  console.log('🔍 Registering event:', {
    eventId: event.eventId,
    name: event.name,
    status: event.status,
    organizer: event.organizer,
    currentUser: user?.wallet
  });
  
  if (event.status !== 'approved') {
    setMessage('❌ Event must be approved by admin before registering on-chain.');
    return;
  }
  
  // Check that current user is the organizer
  if (user?.wallet.toLowerCase() !== event.organizer.toLowerCase()) {
    setMessage('❌ Only the event organizer can register on-chain.');
    return;
  }
  
  try {
    setLoading(true);
    setMessage(`⛓️ Registering event ${event.eventId} on blockchain...`);
    
    console.log(`📤 Sending createEvent for ID ${event.eventId}...`);
    
    const endTime = Math.floor(new Date(event.date).getTime() / 1000) + (24 * 60 * 60);
    
    const result = await blockchainService.createEvent(
      Number(event.eventId),
      Number(event.maxTickets),
      Number(event.maxResales) || 3,
      endTime
    );
    
    console.log('📥 createEvent result:', result);
    
if (result.success) {
    setMessage(`✅ Event ${event.eventId} registered on blockchain!`);
    
    // Update backend with the transaction hash
    try {
        await eventsAPI.updateOnChainTxHash(event.eventId, result.transactionHash);
        console.log('✅ Backend updated with tx hash');
    } catch (err) {
        console.warn('⚠️ Could not update backend:', err.message);
    }
    
    // Refresh events from backend
    await loadMyEvents();
    
    // After refresh, switch to mint tab
    setTimeout(() => {
        setMessage('✅ Ready to mint!');
        setActiveTab('mint');
        setMintForm(p => ({ ...p, eventId: String(event.eventId) }));
    }, 1000);
}else if (result.error?.includes('EventAlreadyExists')) {
      setMessage(`⚠️ Event ${event.eventId} already on-chain. You can mint tickets now.`);
      setTimeout(async () => {
        await loadMyEvents();
        navigate(`/organizer?tab=mint&eventId=${event.eventId}`);
      }, 1500);
    } else {
      setMessage(`❌ Registration failed: ${result.error || 'Unknown error'}`);
    }
  } catch (err) {
    console.error('Registration error:', err);
    setMessage(`❌ Error: ${err.message?.slice(0, 200)}`);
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

      const selectedEvent = approvedEvents.find((event) => String(event.eventId) === String(mintForm.eventId));
      const localErrors = buildMintFormErrors(mintForm, selectedEvent);
      setMintTouched({ eventId: true, count: true, maxResales: true, maxResalePrice: true });
      if (Object.keys(localErrors).length > 0) {
        setMessage('❌ Please fix mint form validation errors.');
        return;
      }
      const { eventId, count, maxResales, maxResalePrice } = mintForm;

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
        setMintTouched({});
      } else {
        setMessage(`❌ Minting failed: ${result.error}`);
      }
    } catch (err) {
      setMessage(`❌ Error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const sanitizeValue = (form, field, value) => {
    if (form === 'event') {
      if (['name', 'venue'].includes(field)) return sanitizeText(value, { maxLength: 160 });
      if (field === 'description') return sanitizeText(value, { maxLength: 1000 });
      if (['maxTickets', 'royaltyBps', 'maxResales'].includes(field)) return sanitizeIntegerInput(value);
      if (['ticketPrice', 'maxResalePrice'].includes(field)) return sanitizeDecimalInput(value);
      return value;
    }
    if (['count', 'maxResales'].includes(field)) return sanitizeIntegerInput(value);
    if (field === 'maxResalePrice') return sanitizeDecimalInput(value);
    return value;
  };

  const handleChange = (form, field, value) => {
    const sanitized = sanitizeValue(form, field, value);
    if (form === 'event') setEventForm(prev => ({ ...prev, [field]: sanitized }));
    else setMintForm(prev => ({ ...prev, [field]: sanitized }));
  };

  const handleBlur = (form, field) => {
    if (form === 'event') setEventTouched(prev => ({ ...prev, [field]: true }));
    else setMintTouched(prev => ({ ...prev, [field]: true }));
  };

  const statusColor  = { pending: '#f59e0b', approved: '#10b981', rejected: '#ef4444' };
  const approvedEvents = myEvents.filter(e => e.status === 'approved');
  const selectedMintEvent = approvedEvents.find((event) => String(event.eventId) === String(mintForm.eventId));
  const liveEventErrors = buildEventFormErrors(eventForm);
  const liveMintErrors = buildMintFormErrors(mintForm, selectedMintEvent);
  const isCreateSubmitDisabled = loading || Object.keys(liveEventErrors).length > 0;
  const isMintSubmitDisabled = loading || Object.keys(liveMintErrors).length > 0;

  useEffect(() => {
    setEventErrors(buildEventFormErrors(eventForm));
  }, [eventForm]);

  useEffect(() => {
    setMintErrors(buildMintFormErrors(mintForm, selectedMintEvent));
  }, [mintForm, selectedMintEvent]);

  return (
    <motion.div className="event-management-page web3-form-shell" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}>
      <div className="page-header" style={{ marginBottom: '24px' }}>
        <div>
          <h2 style={{ margin: 0 }}>Organizer Hub</h2>
          <p style={{ color: 'var(--text-secondary)', margin: '4px 0 0', fontSize: '14px' }}>
            Create and manage your events
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="management-tabs web3-tabs" style={{ display: 'flex', gap: '8px', marginBottom: '24px', flexWrap: 'wrap' }}>
        {[
          { id: 'create',   label: `Create Event` },
          { id: 'mint',     label: `Mint Tickets` },
          { id: 'myevents', label: `My Events (${myEvents.length})` },
        ].map(tab => (
          <button key={tab.id} className="web3-tab-btn" onClick={() => setActiveTab(tab.id)}
            style={{
              padding: '10px 20px', border: 'none', borderRadius: '10px',
              cursor: 'pointer', fontWeight: 600, fontSize: '14px',
              background: activeTab === tab.id ? '#4f46e5' : '#334155',
              color: activeTab === tab.id ? '#ffffff' : '#e2e8f0',
            }}>
            {tab.id === 'create' && <Plus size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />}
            {tab.id === 'mint' && <Ticket size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />}
            {tab.id === 'myevents' && <ListChecks size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />}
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
        <div className="card web3-form-card" style={{ padding: '24px' }}>
          <h3 style={{ margin: '0 0 8px' }}>Create New Event</h3>
          <p style={{ color: '#94a3b8', fontSize: '13px', margin: '0 0 24px' }}>
            Events are submitted for admin approval before becoming visible to users.
          </p>
          <form className="web3-form" onSubmit={handleCreateEvent} noValidate>
            <div className="web3-form-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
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
                <div key={f.field} className="web3-form-group" style={{ gridColumn: f.full ? '1/-1' : 'auto' }}>
                  <label className="web3-form-label" style={{ display: 'block', fontSize: '13px', color: '#94a3b8', marginBottom: '6px' }}>
                    {f.label}
                  </label>
                  {f.type === 'textarea' ? (
                    <textarea
                      value={eventForm[f.field]}
                      onChange={e => handleChange('event', f.field, e.target.value)}
                      onBlur={() => handleBlur('event', f.field)}
                      rows={3}
                      aria-invalid={Boolean(eventTouched[f.field] && eventErrors[f.field])}
                      aria-describedby={eventTouched[f.field] && eventErrors[f.field] ? `${f.field}-error` : undefined}
                      className="web3-form-input"
                      style={inputStyle(Boolean(eventTouched[f.field] && eventErrors[f.field]))}
                    />
                  ) : (
                    <input
                      type={f.type}
                      value={eventForm[f.field]}
                      onChange={e => handleChange('event', f.field, e.target.value)}
                      onBlur={() => handleBlur('event', f.field)}
                      step={f.step}
                      min={f.type === 'number' ? '0' : undefined}
                      inputMode={f.type === 'number' ? 'decimal' : undefined}
                      aria-invalid={Boolean(eventTouched[f.field] && eventErrors[f.field])}
                      aria-describedby={eventTouched[f.field] && eventErrors[f.field] ? `${f.field}-error` : undefined}
                      className="web3-form-input"
                      style={inputStyle(Boolean(eventTouched[f.field] && eventErrors[f.field]))}
                    />
                  )}
                  {eventTouched[f.field] && eventErrors[f.field] && (
                    <div id={`${f.field}-error`} style={fieldErrorStyle}>
                      {eventErrors[f.field]}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div style={{ marginTop: '20px', padding: '12px', background: 'rgba(245,158,11,0.1)', borderRadius: '8px', fontSize: '13px', color: '#f59e0b' }}>
              <Clock3 size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />Your event will be submitted for admin review. Once approved, you can register it on-chain and mint tickets.
            </div>

            <button type="submit" className="web3-primary-submit" disabled={isCreateSubmitDisabled}
              style={{ marginTop: '20px', padding: '12px 28px', background: isCreateSubmitDisabled ? '#4b4f7c' : '#6366f1', color: '#fff', border: 'none', borderRadius: '10px', fontWeight: 600, cursor: isCreateSubmitDisabled ? 'not-allowed' : 'pointer', fontSize: '15px' }}>
              {loading ? 'Submitting...' : (<><Send size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />Submit for Approval</>)}
            </button>
          </form>
        </div>
      )}

      {/* ── MINT TICKETS TAB ── */}
      {activeTab === 'mint' && (
        <div className="card web3-form-card" style={{ padding: '24px' }}>
          <h3 style={{ margin: '0 0 8px' }}>Mint Tickets</h3>
          <p style={{ color: '#94a3b8', fontSize: '13px', margin: '0 0 24px' }}>
            Only approved events that have been registered on-chain can have tickets minted.
          </p>

          {approvedEvents.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '32px', color: '#64748b' }}>
                <div style={{ fontSize: '2.5rem', marginBottom: '12px' }}><Clock3 size={38} strokeWidth={1.8} aria-hidden="true" /></div>
              <p>No approved events yet. Create an event and wait for admin approval.</p>
            </div>
          ) : (
            <form className="web3-form" onSubmit={handleMintTickets} noValidate>
              <div className="web3-form-grid-single" style={{ display: 'grid', gap: '16px' }}>
                <div>
                  <label className="web3-form-label" style={{ display: 'block', fontSize: '13px', color: '#94a3b8', marginBottom: '6px' }}>
                    Event *
                  </label>
                  <select
                    value={mintForm.eventId}
                    onChange={e => handleChange('mint', 'eventId', e.target.value)}
                    onBlur={() => handleBlur('mint', 'eventId')}
                    aria-invalid={Boolean(mintTouched.eventId && mintErrors.eventId)}
                    aria-describedby={mintTouched.eventId && mintErrors.eventId ? 'mint-event-error' : undefined}
                    className="web3-form-input"
                    style={inputStyle(Boolean(mintTouched.eventId && mintErrors.eventId))}
                  >
                    <option value="">Select an approved event...</option>
                    {approvedEvents.map(ev => (
                      <option key={ev.eventId} value={ev.eventId}>
                        [{ev.eventId}] {ev.name} — {new Date(ev.date).toLocaleDateString()}
                      </option>
                    ))}
                  </select>
                  {mintTouched.eventId && mintErrors.eventId && (
                    <div id="mint-event-error" style={fieldErrorStyle}>{mintErrors.eventId}</div>
                  )}
                </div>
                {[
                  { label: 'Number of Tickets *', field: 'count',           type: 'number' },
                  { label: 'Max Resales',          field: 'maxResales',      type: 'number' },
                  { label: 'Max Resale Price (ETH 0=no limit)', field: 'maxResalePrice', type: 'number', step: '0.001' },
                ].map(f => (
                  <div key={f.field}>
                    <label className="web3-form-label" style={{ display: 'block', fontSize: '13px', color: '#94a3b8', marginBottom: '6px' }}>
                      {f.label}
                    </label>
                    <input type={f.type} value={mintForm[f.field]} step={f.step}
                      onChange={e => handleChange('mint', f.field, e.target.value)}
                      onBlur={() => handleBlur('mint', f.field)}
                      min={f.type === 'number' ? '0' : undefined}
                      inputMode={f.type === 'number' ? 'decimal' : undefined}
                      aria-invalid={Boolean(mintTouched[f.field] && mintErrors[f.field])}
                      aria-describedby={mintTouched[f.field] && mintErrors[f.field] ? `mint-${f.field}-error` : undefined}
                      className="web3-form-input"
                      style={inputStyle(Boolean(mintTouched[f.field] && mintErrors[f.field]))} />
                    {mintTouched[f.field] && mintErrors[f.field] && (
                      <div id={`mint-${f.field}-error`} style={fieldErrorStyle}>
                        {mintErrors[f.field]}
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <button type="submit" className="web3-primary-submit" disabled={isMintSubmitDisabled}
                style={{ marginTop: '20px', padding: '12px 28px', background: isMintSubmitDisabled ? '#4b4f7c' : '#6366f1', color: '#fff', border: 'none', borderRadius: '10px', fontWeight: 600, cursor: isMintSubmitDisabled ? 'not-allowed' : 'pointer', fontSize: '15px' }}>
                {loading ? 'Minting...' : (<><Ticket size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />Mint Tickets</>)}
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
              <div style={{ fontSize: '3rem', marginBottom: '12px' }}><ListChecks size={44} strokeWidth={1.8} aria-hidden="true" /></div>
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
                    {event.status === 'approved' && (
                      <div style={{ marginTop: 6, fontSize: '11px', color: '#94a3b8' }}>
                        On-chain source:{' '}
                        <span style={{ color: event.onChainRegistered ? '#10b981' : '#f59e0b', fontWeight: 700 }}>
                          {event.onChainSource === 'backend-tx-hash'
                            ? 'backend tx hash'
                            : event.onChainSource === 'contract'
                              ? 'contract'
                              : 'not registered'}
                        </span>
                      </div>
                    )}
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
    {/* Show Register button if NOT yet on-chain */}
    {!event.onChainRegistered && (
      <button
        onClick={() => handleRegisterOnChain(event)}
        disabled={loading}
        style={{
          padding: '8px 14px', 
          background: 'rgba(245,158,11,0.2)', 
          border: '1px solid #f59e0b', 
          color: '#f59e0b', 
          borderRadius: '8px', 
          cursor: 'pointer', 
          fontSize: '13px', 
          fontWeight: 600,
          animation: 'pulse 2s infinite'
        }}>
        <Link2 size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />Register On-Chain
      </button>
    )}
    
    {/* Show on-chain status if registered */}
    {event.onChainRegistered && (
      <span style={{ 
        fontSize: '12px', 
        color: '#10b981', 
        padding: '4px 8px', 
        display: 'flex', 
        alignItems: 'center', 
        gap: '4px' 
      }}>
        <CheckCircle2 size={14} strokeWidth={1.8} aria-hidden="true" />On-Chain
      </span>
    )}
    
    {/* Mint button - only show if on-chain */}
    {event.onChainRegistered && (
      <button
        onClick={() => { 
          setActiveTab('mint'); 
          setMintForm(p => ({ ...p, eventId: String(event.eventId) })); 
        }}
        style={{
          padding: '8px 14px', 
          background: 'rgba(16,185,129,0.2)', 
          border: '1px solid #10b981', 
          color: '#10b981', 
          borderRadius: '8px', 
          cursor: 'pointer', 
          fontSize: '13px', 
          fontWeight: 600 
        }}>
        <Ticket size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />Mint Tickets
      </button>
    )}
    
    {/* Info message if not on-chain yet */}
    {!event.onChainRegistered && (
      <span style={{ fontSize: '11px', color: '#f59e0b', padding: '4px 0' }}>
        Register on-chain first, then mint
      </span>
    )}
  </>
)}
                    {event.status === 'pending' && (
                      <span style={{ fontSize: '13px', color: '#f59e0b', padding: '8px' }}>
                        <Clock3 size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />Awaiting approval
                      </span>
                    )}
                    {event.status === 'rejected' && (
                      <span style={{ fontSize: '13px', color: '#ef4444', padding: '8px' }}>
                        <XCircle size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />Rejected — edit and resubmit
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

const inputStyle = (hasError = false) => ({
  width: '100%',
  padding: '10px 14px',
  background: '#0f172a',
  border: `1px solid ${hasError ? '#ef4444' : 'rgba(148,163,184,0.35)'}`,
  borderRadius: '8px',
  color: '#f8fafc',
  fontSize: '14px',
  boxSizing: 'border-box',
  transition: 'border-color 0.2s ease, box-shadow 0.2s ease',
});

const fieldErrorStyle = {
  color: '#ef4444',
  fontSize: '12px',
  marginTop: '6px',
};

export default EventManagement;








