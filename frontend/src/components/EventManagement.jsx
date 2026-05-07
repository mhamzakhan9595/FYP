// components/EventManagement.jsx — UPDATED
// Changes:
//   • After createEvent, shows "Pending Approval" message instead of success
//   • Removed blockchain createEvent call from form submit — organizer should
//     call it AFTER admin approves (from MyEvents page once approved)
//   • handleCreateEvent now clearly separates backend-save from on-chain-register
//   • Shows organizer's own events with status badges (pending/approved/rejected)
import React, { useState, useEffect, useRef } from 'react';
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
  ChevronDown,
  Search,
  Zap,
} from 'lucide-react';
import '../AvailableEvents.css';
import '../Common.css';
import '../EventManagement.css';

const matchesMintEventSearch = (ev, rawQuery) => {
  const q = String(rawQuery || '').trim().toLowerCase();
  if (!q) return true;
  const dateStr = ev.date ? new Date(ev.date).toLocaleDateString() : '';
  return (
    String(ev.eventId).toLowerCase().includes(q) ||
    String(ev.name || '').toLowerCase().includes(q) ||
    String(ev.venue || '').toLowerCase().includes(q) ||
    dateStr.toLowerCase().includes(q)
  );
};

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
  const [mintPickerOpen, setMintPickerOpen] = useState(false);
  const [mintPickerQuery, setMintPickerQuery] = useState('');
  const [registerOnlySearchQuery, setRegisterOnlySearchQuery] = useState('');
  const mintComboRef = useRef(null);
  const mintComboSearchRef = useRef(null);
  const [mintConfirmOpen, setMintConfirmOpen] = useState(false);
  const [mintConfirmData, setMintConfirmData] = useState(null);
  const [mintConfirmLoading, setMintConfirmLoading] = useState(false);

  // Read tab + eventId + highlight from URL (?tab=mint&eventId=5 | ?tab=myevents&highlightEventId=5)
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const tab = params.get('tab');
    const eventId = params.get('eventId');
    const highlightEventId = params.get('highlightEventId');
    if (tab) setActiveTab(tab);
    else if (highlightEventId) setActiveTab('myevents');
    if (eventId) setMintForm((prev) => ({ ...prev, eventId }));
  }, [location.search]);

  // Drop mint selection if that event is approved but still not on-chain (after events load).
  useEffect(() => {
    if (!myEvents.length) return;
    setMintForm((prev) => {
      const id = prev.eventId;
      if (!id) return prev;
      const ev = myEvents.find((e) => e.status === 'approved' && String(e.eventId) === String(id));
      if (ev && !ev.onChainRegistered) return { ...prev, eventId: '' };
      return prev;
    });
  }, [myEvents]);

  // Scroll to + highlight event card when arriving from Mint tab "Register".
  useEffect(() => {
    const highlightEventId = new URLSearchParams(location.search).get('highlightEventId');
    if (!highlightEventId || activeTab !== 'myevents') return undefined;

    const id = String(highlightEventId);
    const frame = requestAnimationFrame(() => {
      document.getElementById(`organizer-event-card-${id}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    });

    const clearTimer = setTimeout(() => {
      const params = new URLSearchParams(location.search);
      if (!params.get('highlightEventId')) return;
      params.delete('highlightEventId');
      const qs = params.toString();
      navigate(qs ? `/organizer?${qs}` : '/organizer', { replace: true });
    }, 7000);

    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(clearTimer);
    };
  }, [location.search, activeTab, myEvents.length, navigate]);

  // Load organizer's events
  useEffect(() => {
    if (user?.wallet) loadMyEvents();
  }, [user?.wallet]);

  useEffect(() => {
    setEventErrors(buildEventFormErrors(eventForm));
  }, [eventForm]);

  useEffect(() => {
    const sel = myEvents
      .filter((e) => e.status === 'approved')
      .find(
        (event) =>
          String(event.eventId) === String(mintForm.eventId) && event.onChainRegistered
      );
    setMintErrors(buildMintFormErrors(mintForm, sel));
  }, [mintForm, myEvents]);

  useEffect(() => {
    if (activeTab !== 'mint') {
      setMintPickerOpen(false);
      setMintPickerQuery('');
      setRegisterOnlySearchQuery('');
      setMintConfirmOpen(false);
      setMintConfirmData(null);
    }
  }, [activeTab]);

  useEffect(() => {
    if (!mintPickerOpen) return undefined;
    const onDocMouseDown = (e) => {
      if (mintComboRef.current && !mintComboRef.current.contains(e.target)) {
        setMintPickerOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setMintPickerOpen(false);
    };
    document.addEventListener('mousedown', onDocMouseDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [mintPickerOpen]);

  useEffect(() => {
    if (mintPickerOpen && mintComboSearchRef.current) {
      mintComboSearchRef.current.focus();
    }
  }, [mintPickerOpen]);

  useEffect(() => {
    if (!mintConfirmOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setMintConfirmOpen(false);
        setMintConfirmData(null);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mintConfirmOpen]);

  const loadMyEvents = async () => {
    try {
      const res = await eventsAPI.getEvents({ organizer: user.wallet });
      const source = res.events || [];
      const enriched = await Promise.all(
        source.map(async (event) => {
          if (event.status !== 'approved') {
            return { ...event, onChainRegistered: false, onChainSource: 'none' };
          }
          const hadBackendTx = Boolean(event.onChainTxHash && String(event.onChainTxHash).trim() !== '');
          const mintReadyOnChain = await blockchainService
            .isEventActive(Number(event.eventId))
            .catch(() => false);

          let onChainSource = 'none';
          if (mintReadyOnChain) {
            onChainSource = 'contract';
          } else if (hadBackendTx) {
            onChainSource = 'stale-backend-tx';
          }

          return {
            ...event,
            onChainRegistered: Boolean(mintReadyOnChain),
            onChainSource,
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
  const handleMintPrepare = async (e) => {
    e.preventDefault();
    try {
      setMintConfirmLoading(true);
      setMessage('');

      const selectedEvent = approvedEvents.find((event) => String(event.eventId) === String(mintForm.eventId));
      const localErrors = buildMintFormErrors(mintForm, selectedEvent);
      setMintTouched({ eventId: true, count: true, maxResales: true, maxResalePrice: true });
      if (Object.keys(localErrors).length > 0) {
        setMessage('❌ Please fix mint form validation errors.');
        return;
      }
      const onChainPick = approvedEvents.find(
        (ev) => String(ev.eventId) === String(mintForm.eventId) && ev.onChainRegistered
      );
      if (!onChainPick) {
        setMessage('❌ Choose an event that is registered on-chain, or register it from My Events first.');
        return;
      }

      const preview = await blockchainService.previewMintTicketsGas(
        Number(mintForm.eventId),
        Number(mintForm.count),
        Number(mintForm.maxResales),
        mintForm.maxResalePrice || '0'
      );

      if (!preview.ok) {
        setMessage(`❌ ${preview.error}`);
        return;
      }

      setMintConfirmData({
        preview,
        snapshot: {
          eventId: Number(mintForm.eventId),
          count: Number(mintForm.count),
          maxResales: Number(mintForm.maxResales),
          maxResalePrice: mintForm.maxResalePrice || '0',
        },
      });
      setMintConfirmOpen(true);
    } catch (err) {
      setMessage(`❌ ${err.message}`);
    } finally {
      setMintConfirmLoading(false);
    }
  };

  const handleMintConfirmExecute = async () => {
    if (!mintConfirmData?.snapshot) return;
    const { preview, snapshot } = mintConfirmData;
    if (preview.exceedsBlockLimit) return;

    setMintConfirmOpen(false);
    setMintConfirmData(null);

    try {
      setLoading(true);
      setMessage('');
      setMessage(`⛓️ Minting ${snapshot.count} tickets for event ${snapshot.eventId}…`);

      const result = await blockchainService.mintTickets(
        snapshot.eventId,
        snapshot.count,
        snapshot.maxResales,
        snapshot.maxResalePrice
      );

      if (result.success) {
        setMessage(`✅ Successfully minted ${snapshot.count} tickets! Check your tickets in My Tickets.`);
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

  const closeMintConfirmModal = () => {
    setMintConfirmOpen(false);
    setMintConfirmData(null);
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
  const approvedOnChainForMint = approvedEvents.filter((e) => e.onChainRegistered);
  const approvedOffChain = approvedEvents.filter((e) => !e.onChainRegistered);
  const highlightEventIdFromUrl = new URLSearchParams(location.search).get('highlightEventId');

  const mintPickerFiltered = approvedEvents
    .filter((ev) => matchesMintEventSearch(ev, mintPickerQuery))
    .sort((a, b) => Number(a.eventId) - Number(b.eventId));

  const registerOnlyFiltered = approvedOffChain
    .filter((ev) => matchesMintEventSearch(ev, registerOnlySearchQuery))
    .sort((a, b) => Number(a.eventId) - Number(b.eventId));

  const mintTriggerSummary = (() => {
    const id = mintForm.eventId;
    if (!id) return '';
    const ev = approvedOnChainForMint.find((e) => String(e.eventId) === String(id));
    return ev ? `[${ev.eventId}] ${ev.name}` : '';
  })();

  const selectedMintEvent = approvedEvents.find(
    (event) =>
      String(event.eventId) === String(mintForm.eventId) &&
      event.onChainRegistered
  );
  const liveEventErrors = buildEventFormErrors(eventForm);
  const liveMintErrors = buildMintFormErrors(mintForm, selectedMintEvent);
  const isCreateSubmitDisabled = loading || Object.keys(liveEventErrors).length > 0;
  const isMintSubmitDisabled =
    loading ||
    mintConfirmLoading ||
    Object.keys(liveMintErrors).length > 0 ||
    !selectedMintEvent;

  const goRegisterFromMint = (ev) => {
    navigate(`/organizer?tab=myevents&highlightEventId=${ev.eventId}`);
  };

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
          ) : approvedOnChainForMint.length === 0 ? (
            <div style={{ display: 'grid', gap: '16px' }}>
              <p style={{ color: '#94a3b8', fontSize: '14px', margin: 0 }}>
                None of your approved events are registered on-chain yet. Register first, then mint.
              </p>
              <div
                style={{
                  padding: '14px 16px',
                  borderRadius: '12px',
                  border: '1px solid rgba(245,158,11,0.4)',
                  background: 'rgba(245,158,11,0.08)',
                }}
              >
                <div style={{ fontSize: '13px', fontWeight: 700, color: '#fbbf24', marginBottom: '10px' }}>
                  Register on-chain (required before minting)
                </div>
                <div className="mint-register-search">
                  <Search size={17} strokeWidth={2} aria-hidden="true" />
                  <input
                    type="search"
                    value={registerOnlySearchQuery}
                    onChange={(e) => setRegisterOnlySearchQuery(e.target.value)}
                    placeholder="Search events by name, ID, venue, or date…"
                    aria-label="Search events awaiting registration"
                  />
                </div>
                <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {registerOnlyFiltered.length === 0 ? (
                    <li style={{ fontSize: '13px', color: '#94a3b8', padding: '8px 0' }}>
                      No events match your search.
                    </li>
                  ) : (
                    registerOnlyFiltered.map((ev) => (
                    <li
                      key={ev.eventId}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '12px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <span style={{ fontSize: '14px', color: '#e2e8f0' }}>
                        [{ev.eventId}] {ev.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => goRegisterFromMint(ev)}
                        style={{
                          padding: '8px 14px',
                          background: 'rgba(245,158,11,0.2)',
                          border: '1px solid #f59e0b',
                          color: '#f59e0b',
                          borderRadius: '8px',
                          cursor: 'pointer',
                          fontSize: '13px',
                          fontWeight: 600,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        <Link2 size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />
                        Register on-chain
                      </button>
                    </li>
                  ))
                  )}
                </ul>
              </div>
            </div>
          ) : (
            <form className="web3-form" onSubmit={handleMintPrepare} noValidate>
              <div className="web3-form-grid-single" style={{ display: 'grid', gap: '16px' }}>
                <div>
                  <label
                    className="web3-form-label"
                    id="mint-event-picker-label"
                    style={{ display: 'block', fontSize: '13px', color: '#94a3b8', marginBottom: '6px' }}
                  >
                    Event *
                  </label>
                  <div ref={mintComboRef} className="mint-event-combobox">
                    <button
                      type="button"
                      id="mint-event-combobox-trigger"
                      className={`mint-event-combobox__trigger ${
                        mintTouched.eventId && mintErrors.eventId ? 'mint-event-combobox__trigger--error' : ''
                      }`}
                      aria-expanded={mintPickerOpen}
                      aria-haspopup="listbox"
                      aria-controls="mint-event-combobox-list"
                      aria-labelledby="mint-event-picker-label"
                      aria-invalid={Boolean(mintTouched.eventId && mintErrors.eventId)}
                      onClick={() => setMintPickerOpen((open) => !open)}
                    >
                      <span
                        className={`mint-event-combobox__trigger-text ${
                          !mintTriggerSummary ? 'mint-event-combobox__trigger-placeholder' : ''
                        }`}
                      >
                        {mintTriggerSummary || 'Open to search — all approved events (on-chain & not yet)'}
                      </span>
                      <ChevronDown
                        className={`mint-event-combobox__chevron ${mintPickerOpen ? 'mint-event-combobox__chevron--open' : ''}`}
                        size={18}
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                    </button>
                    {mintPickerOpen && (
                      <div className="mint-event-combobox__panel" role="presentation">
                        <div className="mint-event-combobox__search">
                          <Search size={17} strokeWidth={2} aria-hidden="true" />
                          <input
                            ref={mintComboSearchRef}
                            type="search"
                            value={mintPickerQuery}
                            onChange={(e) => setMintPickerQuery(e.target.value)}
                            placeholder="Search name, ID, venue, or date…"
                            aria-label="Filter approved events"
                          />
                        </div>
                        <ul
                          id="mint-event-combobox-list"
                          role="listbox"
                          aria-label="Approved events"
                          className="mint-event-combobox__list"
                        >
                          {mintPickerFiltered.length === 0 ? (
                            <li className="mint-event-combobox__empty" role="presentation">
                              {mintPickerQuery.trim()
                                ? `No events match “${mintPickerQuery.trim()}”.`
                                : 'No approved events to show.'}
                            </li>
                          ) : (
                            mintPickerFiltered.map((ev) => {
                              const isChain = ev.onChainRegistered;
                              const isActive =
                                isChain && String(mintForm.eventId) === String(ev.eventId);
                              if (isChain) {
                                return (
                                  <li
                                    key={ev.eventId}
                                    role="option"
                                    aria-selected={isActive}
                                    className={`mint-event-combobox__option mint-event-combobox__option--chain ${
                                      isActive ? 'mint-event-combobox__option--active' : ''
                                    }`}
                                    onClick={() => {
                                      handleChange('mint', 'eventId', String(ev.eventId));
                                      setMintPickerOpen(false);
                                      setMintPickerQuery('');
                                    }}
                                  >
                                    <div className="mint-event-combobox__option-main">
                                      <div className="mint-event-combobox__option-title">
                                        [{ev.eventId}] {ev.name}
                                      </div>
                                      <div className="mint-event-combobox__option-meta">
                                        {(ev.venue ? `${ev.venue} · ` : '') +
                                          (ev.date ? new Date(ev.date).toLocaleString() : '')}
                                      </div>
                                    </div>
                                    <span className="mint-event-combobox__badge mint-event-combobox__badge--chain">
                                      On-chain
                                    </span>
                                  </li>
                                );
                              }
                              return (
                                <li
                                  key={ev.eventId}
                                  role="presentation"
                                  className="mint-event-combobox__option mint-event-combobox__option--offchain"
                                >
                                  <div className="mint-event-combobox__option-main">
                                    <div className="mint-event-combobox__option-title">
                                      [{ev.eventId}] {ev.name}
                                    </div>
                                    <div className="mint-event-combobox__option-meta">
                                      {(ev.venue ? `${ev.venue} · ` : '') +
                                        (ev.date ? new Date(ev.date).toLocaleString() : '')}
                                      {' · '}
                                      <span style={{ color: '#fcd34d' }}>Not on-chain — register to mint</span>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    className="mint-event-combobox__register"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      goRegisterFromMint(ev);
                                      setMintPickerOpen(false);
                                    }}
                                  >
                                    <Link2 size={12} strokeWidth={2} aria-hidden="true" />
                                    Register
                                  </button>
                                </li>
                              );
                            })
                          )}
                        </ul>
                      </div>
                    )}
                  </div>
                  <p className="mint-event-combobox-hint">
                    Search covers every approved event. Only rows marked{' '}
                    <span style={{ color: '#34d399', fontWeight: 600 }}>On-chain</span> are live on the current NFT
                    contract—old DB transaction hashes do not count after a redeploy. Use{' '}
                    <span style={{ color: '#fbbf24', fontWeight: 600 }}>Register</span> for events that still need{' '}
                    <code style={{ fontSize: '11px' }}>createEvent</code> on this chain.
                  </p>
                  {mintTouched.eventId && mintErrors.eventId && (
                    <div id="mint-event-error" style={fieldErrorStyle}>{mintErrors.eventId}</div>
                  )}
                </div>

                {approvedOffChain.length > 0 && (
                  <p
                    style={{
                      margin: 0,
                      padding: '10px 12px',
                      fontSize: '12px',
                      color: '#94a3b8',
                      lineHeight: 1.45,
                      borderRadius: '10px',
                      border: '1px dashed rgba(245, 158, 11, 0.35)',
                      background: 'rgba(245, 158, 11, 0.05)',
                    }}
                  >
                    <strong style={{ color: '#fbbf24', fontWeight: 700 }}>{approvedOffChain.length}</strong> approved event
                    {approvedOffChain.length === 1 ? '' : 's'} still need on-chain registration — find them via search
                    above or use Register on each row.
                  </p>
                )}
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
                {mintConfirmLoading ? (
                  <>Estimating gas…</>
                ) : loading ? (
                  'Minting…'
                ) : (
                  <><Ticket size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />Review fee & mint</>
                )}
              </button>
            </form>
          )}
        </div>
      )}

      {mintConfirmOpen && mintConfirmData && (
        <div
          className="mint-gas-modal-overlay"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeMintConfirmModal();
          }}
        >
          <div
            className="mint-gas-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mint-gas-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h4 id="mint-gas-modal-title">Confirm mint & network fee</h4>

            <div className="mint-gas-modal__fee-alert">
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                <Zap size={20} strokeWidth={2} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                <div>
                  <span style={{ fontWeight: 700, display: 'block', marginBottom: 6, color: '#fef3c7' }}>
                    Network fee (gas) will be deducted from your wallet
                  </span>
                  Executing this mint on-chain costs gas. Your wallet will charge you in ETH (or this chain’s native
                  token). That fee pays validators — it is not the ticket sale price. Unused gas is partially refunded
                  on many networks; the wallet shows the final upper bound before you sign.
                </div>
              </div>
            </div>

            <dl className="mint-gas-modal__stats">
              <dt>Tickets to mint</dt>
              <dd>{mintConfirmData.snapshot.count}</dd>
              <dt>Estimated gas (simulation)</dt>
              <dd>{Number(mintConfirmData.preview.estimatedGas).toLocaleString()} units</dd>
              <dt>Gas limit we’ll request</dt>
              <dd>{Number(mintConfirmData.preview.gasLimitWithBuffer).toLocaleString()} units (includes safety buffer)</dd>
              <dt>Approximate max network fee</dt>
              <dd>
                {mintConfirmData.preview.approxFeeEth != null
                  ? `${Number(mintConfirmData.preview.approxFeeEth).toLocaleString(undefined, {
                      maximumFractionDigits: 8,
                      minimumFractionDigits: 0,
                    })} ETH`
                  : '— your wallet will show the exact amount before signing'}
              </dd>
              <dt>Network gas ceiling (per transaction)</dt>
              <dd>{Number(mintConfirmData.preview.safeGasCeiling).toLocaleString()} units</dd>
            </dl>

            <p style={{ fontSize: 12, color: '#94a3b8', lineHeight: 1.45, margin: '0 0 14px' }}>
              {mintConfirmData.preview.feeDetailNote}
            </p>

            {mintConfirmData.preview.exceedsBlockLimit && (
              <div className="mint-gas-modal__block-error">
                This batch is too large for a single transaction on this network (gas would exceed the block limit).
                {mintConfirmData.preview.suggestedMaxTickets != null && (
                  <>
                    {' '}
                    Try minting about{' '}
                    <strong>{mintConfirmData.preview.suggestedMaxTickets}</strong> tickets or fewer per transaction,
                    then repeat until you reach your total.
                  </>
                )}
              </div>
            )}

            <div className="mint-gas-modal__actions">
              <button
                type="button"
                className="web3-primary-submit"
                onClick={closeMintConfirmModal}
                style={{
                  padding: '10px 18px',
                  background: 'rgba(51, 65, 85, 0.95)',
                  border: '1px solid rgba(148,163,184,0.35)',
                  color: '#e2e8f0',
                  borderRadius: '10px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              {!mintConfirmData.preview.exceedsBlockLimit && (
                <button
                  type="button"
                  className="web3-primary-submit"
                  onClick={handleMintConfirmExecute}
                  disabled={loading}
                  style={{
                    padding: '10px 22px',
                    background: loading ? '#4b4f7c' : '#6366f1',
                    border: 'none',
                    color: '#fff',
                    borderRadius: '10px',
                    fontWeight: 600,
                    cursor: loading ? 'not-allowed' : 'pointer',
                  }}
                >
                  {loading ? 'Minting…' : 'Confirm & mint'}
                </button>
              )}
            </div>
          </div>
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
              <div
                key={event.eventId}
                id={`organizer-event-card-${event.eventId}`}
                className={
                  highlightEventIdFromUrl &&
                  activeTab === 'myevents' &&
                  String(highlightEventIdFromUrl) === String(event.eventId)
                    ? 'organizer-event-card--highlight'
                    : undefined
                }
                style={{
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
                          {event.onChainSource === 'contract'
                            ? 'verified on current NFT contract'
                            : event.onChainSource === 'stale-backend-tx'
                              ? 'DB tx only — not on this NFT contract (re-register)'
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








