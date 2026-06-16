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
import { eventsAPI, uploadsAPI }                   from '../services/api.js';
import blockchainService               from '../services/blockchain.js';
import {
  buildEventFormErrors,
  buildMintFormErrors,
  sanitizeDecimalInput,
  sanitizeIntegerInput,
  sanitizeText,
  trimCollapseSpaces,
} from '../utils/formValidation.js';
import { resolveCoverImageUrl } from '../utils/eventCoverArt.js';
import { percentInputToBps } from '../utils/royaltyDisplay.js';
import {
  Plus,
  Ticket,
  ListChecks,
  CalendarDays,
  Send,
  Clock3,
  Link2,
  CheckCircle2,
  XCircle,
  ChevronDown,
  Search,
  Zap,
  Briefcase,
  Ban,
  Eye,
  Banknote,
  ImagePlus,
  Upload,
  X,
} from 'lucide-react';
import { WorkspaceHeader } from './ui/AppPageHeader';
import CancelEventConfirmModal from './CancelEventConfirmModal.jsx';
import OrganizerEventRefundTools, { isRefundToolingEligible } from './OrganizerEventRefundTools.jsx';
import '../AvailableEvents.css';
import '../Common.css';
import '../EventManagement.css';
import { EVENT_CATEGORY_OPTIONS, VISUAL_MOOD_OPTIONS } from '../constants/eventIdentity.js';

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
  const { user, isAdmin } = useAuth();
  const navigate    = useNavigate();
  const location    = useLocation();

  const [activeTab,    setActiveTab]    = useState('create');
  const [loading,      setLoading]      = useState(false);
  const [message,      setMessage]      = useState('');
  const [myEvents,     setMyEvents]     = useState([]);
  const [eventForm, setEventForm] = useState({
    name: '',
    description: '',
    category: '',
    visualMood: '',
    coverImageUrl: '',
    date: '',
    venue: '',
    maxTickets: '',
    ticketPrice: '',
    maxResalePrice: '',
    royaltyPercent: '5',
    maxResales: '3',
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
  const [validatorInputs, setValidatorInputs] = useState({});
  const [validatorBusyId, setValidatorBusyId] = useState(null);
  const [cancelModalEvent, setCancelModalEvent] = useState(null);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelErr, setCancelErr] = useState('');
  const [cancelOk, setCancelOk] = useState('');
  const [coverUploadBusy, setCoverUploadBusy] = useState(false);
  const [coverUploadError, setCoverUploadError] = useState('');
  const [coverPreviewUrl, setCoverPreviewUrl] = useState('');
  const coverFileInputRef = useRef(null);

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

  useEffect(() => () => {
    if (coverPreviewUrl?.startsWith('blob:')) URL.revokeObjectURL(coverPreviewUrl);
  }, [coverPreviewUrl]);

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

  const handleCancelEventOnChain = async () => {
    if (!cancelModalEvent) return;
    setCancelBusy(true);
    setCancelErr('');
    setCancelOk('');
    try {
      const r = await blockchainService.cancelEventOnChain(cancelModalEvent.eventId);
      if (r.success) {
        setCancelOk(`Cancelled on-chain. Tx: ${r.transactionHash}`);
        await loadMyEvents();
        setTimeout(() => {
          setCancelModalEvent(null);
          setCancelOk('');
        }, 2200);
      } else {
        setCancelErr(r.error || 'Transaction failed');
      }
    } catch (e) {
      setCancelErr(e?.message || 'Transaction failed');
    } finally {
      setCancelBusy(false);
    }
  };

  const handleGrantEventValidator = async (eventId) => {
    const addr = String(validatorInputs[eventId] || '').trim();
    if (!addr) {
      setMessage('Enter the wallet address that should scan QR codes.');
      return;
    }
    setValidatorBusyId(eventId);
    setMessage('');
    try {
      const r = await blockchainService.grantEventValidator(Number(eventId), addr);
      if (r.success) {
        try {
          await eventsAPI.addValidator(Number(eventId), addr);
        } catch (dbErr) {
          console.error('Failed to sync validator to DB:', dbErr);
        }
        setValidatorInputs(p => ({ ...p, [eventId]: '' }));
        setMessage(`Check-in validator granted on-chain. Tx: ${r.transactionHash}`);
        loadMyEvents();
      } else {
        setMessage(r.error || 'Could not grant validator');
      }
    } catch (e) {
      setMessage(e?.message || 'Could not grant validator');
    } finally {
      setValidatorBusyId(null);
    }
  };

  const handleRevokeEventValidator = async (eventId, addr) => {
    if (!window.confirm(`Are you sure you want to revoke validator ${addr}?`)) return;
    setValidatorBusyId(eventId);
    setMessage('');
    try {
      const r = await blockchainService.revokeEventValidator(Number(eventId), addr);
      if (r.success) {
        try {
          await eventsAPI.removeValidator(Number(eventId), addr);
        } catch (dbErr) {
          console.error('Failed to remove validator from DB:', dbErr);
        }
        setMessage(`Check-in validator revoked on-chain. Tx: ${r.transactionHash}`);
        loadMyEvents();
      } else {
        setMessage(r.error || 'Could not revoke validator');
      }
    } catch (e) {
      setMessage(e?.message || 'Could not revoke validator');
    } finally {
      setValidatorBusyId(null);
    }
  };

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

          const control = await blockchainService
            .getEventOnChainControl(Number(event.eventId))
            .catch(() => ({ exists: false, active: false, organizer: null }));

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
            onChainEventExists: control.exists,
            onChainEventActive: control.active,
          };
        })
      );
      
      enriched.sort((a, b) => Number(a.eventId) - Number(b.eventId));
      enriched.forEach((ev, idx) => {
        ev.localEventId = idx + 1;
      });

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

      if (coverUploadBusy) {
        setMessage('❌ Please wait for the cover image upload to finish.');
        return;
      }

      const localErrors = buildEventFormErrors(eventForm);
      setEventTouched({
        name: true,
        description: true,
        category: true,
        visualMood: true,
        coverImageUrl: true,
        date: true,
        venue: true,
        maxTickets: true,
        ticketPrice: true,
        maxResalePrice: true,
        royaltyPercent: true,
        maxResales: true,
      });
      if (Object.keys(localErrors).length > 0) {
        setMessage('❌ Please review the highlighted fields before submitting.');
        return;
      }
      const {
        name,
        description,
        category,
        visualMood,
        coverImageUrl,
        date,
        venue,
        maxTickets,
        ticketPrice,
        maxResalePrice,
        royaltyPercent,
        maxResales,
      } = eventForm;
      const royaltyBps = percentInputToBps(royaltyPercent);
      if (!Number.isFinite(royaltyBps)) {
        setMessage('❌ Please enter a valid resale royalty percent.');
        return;
      }

      // Step 1: Backend save (event gets status = 'pending')
      setMessage('📤 Submitting event for admin approval...');
      const result = await eventsAPI.createEvent({
        name: trimCollapseSpaces(name),
        description: trimCollapseSpaces(description),
        category: String(category).trim(),
        visualMood: trimCollapseSpaces(visualMood || ''),
        coverImageUrl: trimCollapseSpaces(coverImageUrl || ''),
        date,
        venue: trimCollapseSpaces(venue),
        maxTickets: Number(maxTickets),
        ticketPrice,
        maxResalePrice: maxResalePrice || '0',
        royaltyBps,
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
      setEventForm({
        name: '',
        description: '',
        category: '',
        visualMood: '',
        coverImageUrl: '',
        date: '',
        venue: '',
        maxTickets: '',
        ticketPrice: '',
        maxResalePrice: '',
        royaltyPercent: '5',
        maxResales: '3',
      });
      resetCoverImage();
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

    const endTime = Math.floor(new Date(event.date).getTime() / 1000) + (24 * 60 * 60);
    
    const result = await blockchainService.createEvent(
      Number(event.eventId),
      Number(event.maxTickets),
      Number(event.maxResales) || 3,
      endTime
    );

    if (result.success) {
      setMessage(`✅ Event ${event.eventId} registered on blockchain!`);

      try {
        await eventsAPI.updateOnChainTxHash(event.eventId, result.transactionHash);
      } catch (err) {
        console.warn('Could not update backend tx hash:', err.message);
      }

      await loadMyEvents();

      setTimeout(() => {
        setMessage('✅ Ready to mint!');
        setActiveTab('mint');
        setMintForm((p) => ({ ...p, eventId: String(event.eventId) }));
      }, 1000);
    } else if (result.error?.includes('EventAlreadyExists')) {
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
      if (field === 'description') return sanitizeText(value, { maxLength: 5000 });
      if (field === 'coverImageUrl') return sanitizeText(value, { maxLength: 2000 });
      if (field === 'category' || field === 'visualMood') return sanitizeText(value, { maxLength: 48 });
      if (field === 'royaltyPercent') return sanitizeDecimalInput(value, 2);
      if (['maxTickets', 'maxResales'].includes(field)) return sanitizeIntegerInput(value);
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

  const resetCoverImage = () => {
    if (coverPreviewUrl?.startsWith('blob:')) URL.revokeObjectURL(coverPreviewUrl);
    setCoverPreviewUrl('');
    setCoverUploadError('');
    setEventForm(prev => ({ ...prev, coverImageUrl: '' }));
    if (coverFileInputRef.current) coverFileInputRef.current.value = '';
  };

  const handleCoverFileSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setCoverUploadError('');
    setEventTouched(prev => ({ ...prev, coverImageUrl: true }));

    const allowedTypes = ['image/jpeg', 'image/jpg', 'image/pjpeg', 'image/png', 'image/x-png', 'image/webp', 'image/gif'];
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const allowedExt = ['jpg', 'jpeg', 'png', 'webp', 'gif'];
    if (!allowedTypes.includes(file.type) && !allowedExt.includes(ext)) {
      setCoverUploadError('Please choose a JPEG, PNG, WebP, or GIF image.');
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setCoverUploadError('Image must be 5 MB or smaller.');
      e.target.value = '';
      return;
    }

    if (coverPreviewUrl?.startsWith('blob:')) URL.revokeObjectURL(coverPreviewUrl);
    const localPreview = URL.createObjectURL(file);
    setCoverPreviewUrl(localPreview);

    try {
      setCoverUploadBusy(true);
      const result = await uploadsAPI.uploadEventCover(file);
      if (!result?.success || !result.url) throw new Error(result?.error || 'Upload failed');
      setEventForm(prev => ({ ...prev, coverImageUrl: result.url }));
      setCoverPreviewUrl(result.url);
    } catch (err) {
      console.error('Cover upload error:', err);
      setCoverUploadError(err?.error || err?.message || 'Failed to upload image.');
      if (coverPreviewUrl?.startsWith('blob:')) URL.revokeObjectURL(coverPreviewUrl);
      setCoverPreviewUrl('');
      setEventForm(prev => ({ ...prev, coverImageUrl: '' }));
    } finally {
      setCoverUploadBusy(false);
      e.target.value = '';
    }
  };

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
    return ev ? `[Event #${ev.localEventId}] ${ev.name}` : '';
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
      <WorkspaceHeader
        eyebrow="Creator studio"
        icon={Briefcase}
        title="Organizer Hub"
        subtitle="Operations workspace: submissions, on-chain registration, minting, listings, refunds, and holder updates."
      />

      {/* Tabs */}
      <div className="management-tabs web3-tabs">
        {[
          { id: 'create',   label: `Create Event` },
          { id: 'mint',     label: `Mint Tickets` },
          { id: 'myevents', label: `My Events (${myEvents.length})` },
          { id: 'refunds', label: 'Refunds & holders' },
          { id: 'all-events', label: 'My All Events', href: '/organizer/events' },
        ].map(tab => (
          <button
            key={tab.id}
            type="button"
            className={`web3-tab-btn ${!tab.href && activeTab === tab.id ? 'web3-tab-btn--active' : ''}`}
            onClick={() => {
              if (tab.href) {
                navigate(tab.href);
                return;
              }
              setActiveTab(tab.id);
              const p = new URLSearchParams(location.search);
              p.set('tab', tab.id);
              navigate(`/organizer?${p.toString()}`, { replace: true });
            }}
          >
            {tab.id === 'create' && <Plus size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />}
            {tab.id === 'mint' && <Ticket size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />}
            {tab.id === 'myevents' && <ListChecks size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />}
            {tab.id === 'refunds' && <Banknote size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />}
            {tab.id === 'all-events' && <CalendarDays size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />}
            {tab.label}
          </button>
        ))}
      </div>

      {/* Message */}
      {message && (
        <div
          className={`organizer-flash ${message.startsWith('❌') ? 'organizer-flash--error' : 'organizer-flash--info'}`}
          role="status"
        >
          {message}
        </div>
      )}

      {/* ── CREATE EVENT TAB ── */}
      {activeTab === 'create' && (
        <div className="card web3-form-card">
          <h3 className="web3-form-card-title">Create New Event</h3>
          <p className="web3-form-card-lead">
            Events are submitted for admin approval before becoming visible to users.
          </p>
          <form className="web3-form" onSubmit={handleCreateEvent} noValidate>
            <div className="web3-form-grid">
              <div className="web3-form-group web3-form-group--full">
                <label className="web3-form-label" htmlFor="event-field-name">Event name *</label>
                <input
                  id="event-field-name"
                  type="text"
                  value={eventForm.name}
                  onChange={(e) => handleChange('event', 'name', e.target.value)}
                  onBlur={() => handleBlur('event', 'name')}
                  aria-invalid={Boolean(eventTouched.name && eventErrors.name)}
                  aria-describedby={eventTouched.name && eventErrors.name ? 'name-error' : undefined}
                  className={`web3-form-input ${eventTouched.name && eventErrors.name ? 'web3-form-input--error' : ''}`}
                />
                {eventTouched.name && eventErrors.name && (
                  <div id="name-error" className="web3-form-error">{eventErrors.name}</div>
                )}
              </div>

              <div className="web3-form-group web3-form-group--full">
                <label className="web3-form-label" htmlFor="event-field-description">Description *</label>
                <textarea
                  id="event-field-description"
                  value={eventForm.description}
                  onChange={(e) => handleChange('event', 'description', e.target.value)}
                  onBlur={() => handleBlur('event', 'description')}
                  rows={4}
                  placeholder="Describe the atmosphere, audience, or experience attendees can expect — energy, format, notable acts, dress code, or what makes this drop different from a generic listing."
                  aria-invalid={Boolean(eventTouched.description && eventErrors.description)}
                  aria-describedby={eventTouched.description && eventErrors.description ? 'description-error' : undefined}
                  className={`web3-form-input ${eventTouched.description && eventErrors.description ? 'web3-form-input--error' : ''}`}
                />
                <p className="web3-form-hint" id="description-hint">
                  This copy powers discovery and poster tone. Aim for at least a few vivid sentences (minimum 20 characters).
                </p>
                {eventTouched.description && eventErrors.description && (
                  <div id="description-error" className="web3-form-error">{eventErrors.description}</div>
                )}
              </div>

              <div className="web3-form-group">
                <label className="web3-form-label" htmlFor="event-field-category">Event category *</label>
                <select
                  id="event-field-category"
                  value={eventForm.category}
                  onChange={(e) => handleChange('event', 'category', e.target.value)}
                  onBlur={() => handleBlur('event', 'category')}
                  aria-invalid={Boolean(eventTouched.category && eventErrors.category)}
                  aria-describedby={eventTouched.category && eventErrors.category ? 'category-error' : 'category-hint'}
                  className={`web3-form-input ${eventTouched.category && eventErrors.category ? 'web3-form-input--error' : ''}`}
                >
                  <option value="" disabled>
                    Select a category
                  </option>
                  {EVENT_CATEGORY_OPTIONS.map((o) => (
                    <option key={o.id} value={o.id}>{o.label}</option>
                  ))}
                </select>
                <p className="web3-form-hint" id="category-hint">
                  Drives marketplace colors, poster mood, and browse filters — pick the closest fit.
                </p>
                {eventTouched.category && eventErrors.category && (
                  <div id="category-error" className="web3-form-error">{eventErrors.category}</div>
                )}
              </div>

              <div className="web3-form-group">
                <label className="web3-form-label" htmlFor="event-field-date">Date &amp; time *</label>
                <input
                  id="event-field-date"
                  type="datetime-local"
                  value={eventForm.date}
                  onChange={(e) => handleChange('event', 'date', e.target.value)}
                  onBlur={() => handleBlur('event', 'date')}
                  aria-invalid={Boolean(eventTouched.date && eventErrors.date)}
                  aria-describedby={eventTouched.date && eventErrors.date ? 'date-error' : undefined}
                  className={`web3-form-input ${eventTouched.date && eventErrors.date ? 'web3-form-input--error' : ''}`}
                />
                {eventTouched.date && eventErrors.date && (
                  <div id="date-error" className="web3-form-error">{eventErrors.date}</div>
                )}
              </div>

              <div className="web3-form-group">
                <label className="web3-form-label" htmlFor="event-field-venue">Venue *</label>
                <input
                  id="event-field-venue"
                  type="text"
                  value={eventForm.venue}
                  onChange={(e) => handleChange('event', 'venue', e.target.value)}
                  onBlur={() => handleBlur('event', 'venue')}
                  aria-invalid={Boolean(eventTouched.venue && eventErrors.venue)}
                  aria-describedby={eventTouched.venue && eventErrors.venue ? 'venue-error' : undefined}
                  className={`web3-form-input ${eventTouched.venue && eventErrors.venue ? 'web3-form-input--error' : ''}`}
                />
                {eventTouched.venue && eventErrors.venue && (
                  <div id="venue-error" className="web3-form-error">{eventErrors.venue}</div>
                )}
              </div>
            </div>

            <details className="organizer-event-details">
              <summary className="organizer-event-details__summary">Visual identity (optional)</summary>
              <div className="web3-form-grid" style={{ marginTop: '0.75rem' }}>
                <div className="web3-form-group web3-form-group--full">
                  <label className="web3-form-label" htmlFor="event-field-coverImageUrl">Cover / poster image</label>

                  <div className="cover-image-upload">
                    <input
                      ref={coverFileInputRef}
                      id="event-field-coverFile"
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      className="cover-image-upload__input"
                      onChange={handleCoverFileSelect}
                      disabled={coverUploadBusy || loading}
                      aria-describedby="coverImageUrl-hint"
                    />
                    <div className="cover-image-upload__actions">
                      <button
                        type="button"
                        className="cover-image-upload__btn"
                        onClick={() => coverFileInputRef.current?.click()}
                        disabled={coverUploadBusy || loading}
                      >
                        {coverUploadBusy ? (
                          <>Uploading…</>
                        ) : (
                          <>
                            <Upload size={16} aria-hidden />
                            Upload from device
                          </>
                        )}
                      </button>
                      <span className="cover-image-upload__or">or paste URL</span>
                    </div>

                    <input
                      id="event-field-coverImageUrl"
                      type="text"
                      inputMode="url"
                      autoComplete="off"
                      placeholder="https://your-cdn.com/poster.jpg"
                      value={eventForm.coverImageUrl}
                      onChange={(e) => {
                        handleChange('event', 'coverImageUrl', e.target.value);
                        setCoverUploadError('');
                        const next = e.target.value.trim();
                        if (next) setCoverPreviewUrl(next);
                        else if (coverPreviewUrl && !coverPreviewUrl.startsWith('blob:')) setCoverPreviewUrl('');
                      }}
                      onBlur={() => handleBlur('event', 'coverImageUrl')}
                      aria-invalid={Boolean(eventTouched.coverImageUrl && eventErrors.coverImageUrl)}
                      aria-describedby={
                        eventTouched.coverImageUrl && eventErrors.coverImageUrl ? 'coverImageUrl-error' : 'coverImageUrl-hint'
                      }
                      className={`web3-form-input ${eventTouched.coverImageUrl && eventErrors.coverImageUrl ? 'web3-form-input--error' : ''}`}
                    />

                    {(coverPreviewUrl || eventForm.coverImageUrl) && (() => {
                      const raw = coverPreviewUrl || eventForm.coverImageUrl;
                      const displaySrc = raw.startsWith('blob:') ? raw : (resolveCoverImageUrl(raw) || raw);
                      return (
                      <div className="cover-image-upload__preview">
                        <img
                          src={displaySrc}
                          alt="Cover preview"
                          className="cover-image-upload__preview-img"
                          onError={() => {
                            if (!raw.startsWith('blob:')) {
                              setCoverUploadError('Could not load cover image preview.');
                            }
                          }}
                        />
                        <button
                          type="button"
                          className="cover-image-upload__remove"
                          onClick={resetCoverImage}
                          aria-label="Remove cover image"
                        >
                          <X size={14} aria-hidden />
                        </button>
                      </div>
                      );
                    })()}

                    {!coverPreviewUrl && !eventForm.coverImageUrl && (
                      <div className="cover-image-upload__placeholder" aria-hidden>
                        <ImagePlus size={28} />
                        <span>No cover selected — upload or paste a URL</span>
                      </div>
                    )}
                  </div>

                  <p className="web3-form-hint" id="coverImageUrl-hint">
                    Upload JPEG, PNG, WebP, or GIF (max 5 MB), or paste an HTTPS link. When set, marketplace cards use this image first.
                  </p>
                  {coverUploadError && (
                    <div className="web3-form-error">{coverUploadError}</div>
                  )}
                  {eventTouched.coverImageUrl && eventErrors.coverImageUrl && (
                    <div id="coverImageUrl-error" className="web3-form-error">{eventErrors.coverImageUrl}</div>
                  )}
                </div>
                <div className="web3-form-group web3-form-group--full">
                  <label className="web3-form-label" htmlFor="event-field-visualMood">Visual mood</label>
                  <select
                    id="event-field-visualMood"
                    value={eventForm.visualMood}
                    onChange={(e) => handleChange('event', 'visualMood', e.target.value)}
                    onBlur={() => handleBlur('event', 'visualMood')}
                    aria-invalid={Boolean(eventTouched.visualMood && eventErrors.visualMood)}
                    aria-describedby={
                      eventTouched.visualMood && eventErrors.visualMood ? 'visualMood-error' : 'visualMood-hint'
                    }
                    className={`web3-form-input ${eventTouched.visualMood && eventErrors.visualMood ? 'web3-form-input--error' : ''}`}
                  >
                    {VISUAL_MOOD_OPTIONS.map((o) => (
                      <option key={o.id || 'auto'} value={o.id}>{o.label}</option>
                    ))}
                  </select>
                  <p className="web3-form-hint" id="visualMood-hint">
                    Subtly nudges deterministic poster gradients. Auto keeps tuning based on category only.
                  </p>
                  {eventTouched.visualMood && eventErrors.visualMood && (
                    <div id="visualMood-error" className="web3-form-error">{eventErrors.visualMood}</div>
                  )}
                </div>
              </div>
            </details>

            <h4 className="organizer-form-section-title">Tickets &amp; resale</h4>
            <div className="web3-form-grid">
              {[
                { label: 'Max Tickets *', field: 'maxTickets', type: 'number' },
                { label: 'Ticket Price (ETH)*', field: 'ticketPrice', type: 'number', step: '0.001' },
                { label: 'Max Resale Price', field: 'maxResalePrice', type: 'number', step: '0.001' },
                {
                  label: 'Resale royalty (%) *',
                  field: 'royaltyPercent',
                  type: 'number',
                  step: '0.01',
                  max: '100',
                  hint: 'Your share of secondary sales (e.g. 5 = 5%). Saved as basis points for ERC-2981.',
                },
                { label: 'Max Resales', field: 'maxResales', type: 'number' },
              ].map((f) => (
                <div key={f.field} className={`web3-form-group ${f.full ? 'web3-form-group--full' : ''}`}>
                  <label className="web3-form-label" htmlFor={`event-field-${f.field}`}>
                    {f.label}
                  </label>
                  <input
                    id={`event-field-${f.field}`}
                    type={f.type}
                    value={eventForm[f.field]}
                    onChange={(e) => handleChange('event', f.field, e.target.value)}
                    onBlur={() => handleBlur('event', f.field)}
                    step={f.step}
                    max={f.max}
                    min={f.type === 'number' ? '0' : undefined}
                    inputMode={f.type === 'number' ? 'decimal' : undefined}
                    aria-invalid={Boolean(eventTouched[f.field] && eventErrors[f.field])}
                    aria-describedby={eventTouched[f.field] && eventErrors[f.field] ? `${f.field}-error` : undefined}
                    className={`web3-form-input ${eventTouched[f.field] && eventErrors[f.field] ? 'web3-form-input--error' : ''}`}
                  />
                  {f.hint && (
                    <p className="web3-form-hint" id={`${f.field}-hint`}>
                      {f.hint}
                    </p>
                  )}
                  {eventTouched[f.field] && eventErrors[f.field] && (
                    <div id={`${f.field}-error`} className="web3-form-error">
                      {eventErrors[f.field]}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="organizer-inline-hint organizer-inline-hint--pending">
              <Clock3 size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />Your event will be submitted for admin review. Once approved, you can register it on-chain and mint tickets.
            </div>

            <button type="submit" className="web3-primary-submit web3-primary-submit--full" disabled={isCreateSubmitDisabled}>
              {loading ? 'Submitting...' : (<><Send size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />Submit for Approval</>)}
            </button>
          </form>
        </div>
      )}

      {/* ── MINT TICKETS TAB ── */}
      {activeTab === 'mint' && (
        <div className="card web3-form-card">
          <h3 className="web3-form-card-title">Mint Tickets</h3>
          <p className="web3-form-card-lead">
            Only approved events that have been registered on-chain can have tickets minted.
          </p>

          {approvedEvents.length === 0 ? (
            <div className="mint-empty-panel">
              <div className="mint-empty-panel__icon">
                <Clock3 size={38} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <p>No approved events yet. Create an event and wait for admin approval.</p>
            </div>
          ) : approvedOnChainForMint.length === 0 ? (
            <div className="mint-register-hint-wrap">
              <p>
                None of your approved events are registered on-chain yet. Register first, then mint.
              </p>
              <div className="mint-register-callout">
                <div className="mint-register-callout__title">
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
                <ul className="mint-register-list">
                  {registerOnlyFiltered.length === 0 ? (
                    <li className="mint-register-list__empty">
                      No events match your search.
                    </li>
                  ) : (
                    registerOnlyFiltered.map((ev) => (
                    <li key={ev.eventId} className="mint-register-list__row">
                      <span className="mint-register-list__name">
                        [Event #{ev.localEventId}] {ev.name}
                      </span>
                      <button
                        type="button"
                        className="organizer-btn organizer-btn--register"
                        onClick={() => goRegisterFromMint(ev)}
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
              <div className="web3-form-grid-single">
                <div>
                  <label
                    className="web3-form-label"
                    id="mint-event-picker-label"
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
                                        [Event #{ev.localEventId}] {ev.name}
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
                                      [Event #{ev.localEventId}] {ev.name}
                                    </div>
                                    <div className="mint-event-combobox__option-meta">
                                      {(ev.venue ? `${ev.venue} · ` : '') +
                                        (ev.date ? new Date(ev.date).toLocaleString() : '')}
                                      {' · '}
                                      <span className="mint-offchain-note">Not on-chain — register to mint</span>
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
                    <span className="mint-hint-emphasis mint-hint-emphasis--success">On-chain</span> are live on the current NFT
                    contract—old DB transaction hashes do not count after a redeploy. Use{' '}
                    <span className="mint-hint-emphasis mint-hint-emphasis--warning">Register</span> for events that still need{' '}
                    <code className="mint-hint-code">createEvent</code> on this chain.
                  </p>
                  {mintTouched.eventId && mintErrors.eventId && (
                    <div id="mint-event-error" className="web3-form-error">{mintErrors.eventId}</div>
                  )}
                </div>

                {approvedOffChain.length > 0 && (
                  <p className="organizer-inline-hint organizer-inline-hint--dash">
                    <strong className="organizer-inline-hint__strong">{approvedOffChain.length}</strong> approved event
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
                    <label className="web3-form-label" htmlFor={`mint-field-${f.field}`}>
                      {f.label}
                    </label>
                    <input
                      id={`mint-field-${f.field}`}
                      type={f.type}
                      value={mintForm[f.field]}
                      step={f.step}
                      onChange={e => handleChange('mint', f.field, e.target.value)}
                      onBlur={() => handleBlur('mint', f.field)}
                      min={f.type === 'number' ? '0' : undefined}
                      inputMode={f.type === 'number' ? 'decimal' : undefined}
                      aria-invalid={Boolean(mintTouched[f.field] && mintErrors[f.field])}
                      aria-describedby={mintTouched[f.field] && mintErrors[f.field] ? `mint-${f.field}-error` : undefined}
                      className={`web3-form-input ${mintTouched[f.field] && mintErrors[f.field] ? 'web3-form-input--error' : ''}`}
                    />
                    {mintTouched[f.field] && mintErrors[f.field] && (
                      <div id={`mint-${f.field}-error`} className="web3-form-error">
                        {mintErrors[f.field]}
                      </div>
                    )}
                  </div>
                ))}
              </div>
              <button type="submit" className="web3-primary-submit web3-primary-submit--full" disabled={isMintSubmitDisabled}>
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
                  <strong>
                    Network fee (gas) will be deducted from your wallet
                  </strong>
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

            <p className="mint-event-combobox-hint" style={{ margin: '0 0 14px' }}>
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
                className="mint-gas-modal__btn"
                onClick={closeMintConfirmModal}
              >
                Cancel
              </button>
              {!mintConfirmData.preview.exceedsBlockLimit && (
                <button
                  type="button"
                  className="mint-gas-modal__btn mint-gas-modal__btn--primary"
                  onClick={handleMintConfirmExecute}
                  disabled={loading}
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
            <div className="organizer-events-empty">
              <div className="organizer-events-empty__icon">
                <ListChecks size={44} strokeWidth={1.8} aria-hidden="true" />
              </div>
              <p>No events yet. Create your first event!</p>
              <button type="button" className="btn btn-primary organizer-events-empty__cta" onClick={() => setActiveTab('create')}>
                Create Event
              </button>
            </div>
          ) : (
            myEvents.map(event => (
              <div
                key={event.eventId}
                id={`organizer-event-card-${event.eventId}`}
                className={[
                  'organizer-event-card',
                  highlightEventIdFromUrl &&
                  activeTab === 'myevents' &&
                  String(highlightEventIdFromUrl) === String(event.eventId)
                    ? 'organizer-event-card--highlight'
                    : '',
                ].filter(Boolean).join(' ')}
              >
                <div className="organizer-event-card__top">
                  <div className="organizer-event-card__main">
                    <div className="organizer-event-card__title-row">
                      <span className="organizer-event-card__title">[Event #{event.localEventId}] {event.name}</span>
                      {event.lifecycle?.key === 'cancelled' || event.chainLifecycle === 'cancelled' ? (
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '2px' }}>
                          <span className="organizer-status-badge organizer-status-badge--rejected" style={{ backgroundColor: 'var(--danger-alpha)' }}>
                            CANCELLED
                          </span>
                          <span style={{ fontSize: '0.65rem', color: 'var(--text-secondary)', textTransform: 'uppercase', fontWeight: 600 }}>
                            (APPROVED)
                          </span>
                        </div>
                      ) : (
                        <span
                          className={`organizer-status-badge organizer-status-badge--${['pending', 'approved', 'rejected'].includes(event.status) ? event.status : 'pending'}`}
                        >
                          {event.status?.toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="organizer-event-card__meta">
                      {event.venue} · {new Date(event.date).toLocaleDateString()} · {event.ticketPrice} ETH
                    </div>
                    {event.status === 'approved' && (
                      <div className="organizer-chain-meta">
                        On-chain source:{' '}
                        <span
                          className={`organizer-chain-meta__state ${
                            event.onChainEventExists && event.onChainEventActive
                              ? 'organizer-chain-meta__state--ok'
                              : 'organizer-chain-meta__state--warn'
                          }`}
                        >
                          {event.onChainEventExists && event.onChainEventActive
                            ? event.onChainSource === 'contract'
                              ? 'verified on current NFT contract'
                              : 'active on-chain'
                            : event.onChainEventExists && !event.onChainEventActive
                              ? 'record exists on-chain but inactive (cancelled or ended)'
                              : event.onChainSource === 'stale-backend-tx'
                                ? 'DB tx only — not on this NFT contract (re-register)'
                                : 'not registered'}
                        </span>
                      </div>
                    )}
                    {event.status === 'approved' && event.onChainRegistered && (
                      <div className="organizer-validator-box" style={{ marginTop: 10 }}>
                        <div className="detail-label" style={{ marginBottom: 4 }}>
                          Check-in validators
                        </div>
                        <p className="mint-event-combobox-hint" style={{ margin: '0 0 8px' }}>
                          Grant a wallet permission to scan QR codes and mark tickets as used for this event.
                        </p>

                        {/* Existing validators list */}
                        {Array.isArray(event.validators) && event.validators.length > 0 && (
                          <div style={{ marginBottom: 10 }}>
                            <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                              Assigned ({event.validators.length})
                            </div>
                            {event.validators.map((addr) => (
                              <div
                                key={addr}
                                style={{
                                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                  gap: 8, padding: '5px 10px', marginBottom: 4,
                                  background: 'var(--surface-secondary, rgba(255,255,255,0.04))',
                                  borderRadius: 6, border: '1px solid var(--border-subtle, rgba(255,255,255,0.08))',
                                }}
                              >
                                <span style={{ fontFamily: 'monospace', fontSize: '0.82rem', wordBreak: 'break-all', color: 'var(--text-primary)' }}>
                                  {addr}
                                </span>
                                <button
                                  type="button"
                                  className="btn btn-outline"
                                  style={{ flexShrink: 0, padding: '2px 10px', fontSize: '0.75rem', color: 'var(--danger, #e05252)' }}
                                  disabled={validatorBusyId === event.eventId}
                                  onClick={() => handleRevokeEventValidator(event.eventId, addr)}
                                >
                                  Revoke
                                </button>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Grant new validator */}
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                          <input
                            className="web3-form-input"
                            style={{ flex: '1 1 220px', minWidth: 180 }}
                            placeholder="0x… new validator address"
                            value={validatorInputs[event.eventId] || ''}
                            onChange={(e) =>
                              setValidatorInputs((p) => ({ ...p, [event.eventId]: e.target.value }))
                            }
                            disabled={validatorBusyId === event.eventId}
                          />
                          <button
                            type="button"
                            className="btn btn-outline"
                            disabled={validatorBusyId === event.eventId}
                            onClick={() => handleGrantEventValidator(event.eventId)}
                          >
                            {validatorBusyId === event.eventId ? 'Signing…' : 'Grant on-chain'}
                          </button>
                        </div>
                      </div>
                    )}
                    {event.rejectedReason && (
                      <div className="organizer-reject-msg">
                        Rejected: {event.rejectedReason}
                      </div>
                    )}
                  </div>
                  <div className="organizer-card-actions">
                    {event.status === 'approved' && (
                      <>
                        <button
                          type="button"
                          className="organizer-btn organizer-btn--details"
                          onClick={() => {
                            const isUpcoming = event.date && new Date(event.date) > new Date();
                            const segment = isUpcoming ? 'upcoming' : 'past';
                            navigate(`/organizer/events/${segment}?eventId=${event.eventId}`);
                          }}
                        >
                          <Eye size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />
                          Details
                        </button>
                        {!event.onChainEventExists && (
                          <button
                            type="button"
                            className="organizer-btn organizer-btn--register organizer-btn--register--pulse"
                            onClick={() => handleRegisterOnChain(event)}
                            disabled={loading}
                          >
                            <Link2 size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />
                            Register On-Chain
                          </button>
                        )}
                        {event.onChainEventExists && event.onChainEventActive && (
                          <span className="organizer-pill-ok">
                            <CheckCircle2 size={14} strokeWidth={1.8} aria-hidden="true" />
                            On-Chain
                          </span>
                        )}
                        {event.onChainEventExists && !event.onChainEventActive && (
                          <span className="organizer-hint-warn">
                            On-chain record inactive (cancelled or ended) — registration is not available.
                          </span>
                        )}
                        {isRefundToolingEligible(event) && (
                          <button
                            type="button"
                            className="organizer-btn organizer-btn--secondary"
                            onClick={() => navigate(`/organizer?tab=refunds&eventId=${event.eventId}`)}
                          >
                            <Banknote size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />
                            Refund tools
                          </button>
                        )}
                        {event.onChainRegistered && (
                          <button
                            type="button"
                            className="organizer-btn organizer-btn--mint"
                            onClick={() => {
                              setActiveTab('mint');
                              setMintForm((p) => ({ ...p, eventId: String(event.eventId) }));
                            }}
                          >
                            <Ticket size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />
                            Mint Tickets
                          </button>
                        )}
                        {event.status === 'approved' &&
                          event.onChainEventExists &&
                          event.onChainEventActive &&
                          event.chainLifecycle !== 'cancelled' &&
                          (isAdmin ||
                            user?.wallet?.toLowerCase() === event.organizer?.toLowerCase()) && (
                            <button
                              type="button"
                              className="organizer-btn organizer-btn--danger"
                              onClick={() => {
                                setCancelErr('');
                                setCancelOk('');
                                setCancelModalEvent(event);
                              }}
                            >
                              <Ban size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />
                              Cancel event
                            </button>
                          )}
                        {!event.onChainEventExists && (
                          <span className="organizer-hint-warn">
                            Register on-chain first, then mint
                          </span>
                        )}
                      </>
                    )}
                    {event.status === 'pending' && (
                      <span className="organizer-hint-pending">
                        <Clock3 size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />
                        Awaiting approval
                      </span>
                    )}
                    {event.status === 'rejected' && (
                      <span className="organizer-hint-reject">
                        <XCircle size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />
                        Rejected — edit and resubmit
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'refunds' && (
        <OrganizerEventRefundTools myEvents={myEvents} onReloadMyEvents={loadMyEvents} />
      )}

      <CancelEventConfirmModal
        open={Boolean(cancelModalEvent)}
        onClose={() => {
          if (!cancelBusy) setCancelModalEvent(null);
        }}
        eventName={cancelModalEvent?.name}
        eventId={cancelModalEvent?.eventId}
        onConfirm={handleCancelEventOnChain}
        busy={cancelBusy}
        error={cancelErr}
        success={cancelOk}
        chainHint={
          isAdmin &&
          cancelModalEvent &&
          user?.wallet?.toLowerCase() !== cancelModalEvent.organizer?.toLowerCase()
            ? 'You are signed in as a platform admin. This transaction only succeeds if your wallet has DEFAULT_ADMIN_ROLE on the NFT contract (or use the organizer wallet).'
            : ''
        }
      />
    </motion.div>
  );
};

export default EventManagement;








