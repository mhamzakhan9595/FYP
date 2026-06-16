/**
 * ValidatorScanPanel.jsx
 *
 * Full-featured ticket validation panel for a specific event.
 *
 * Features:
 *  - QR scanner using html5-qrcode
 *  - Manual token ID entry fallback
 *  - Ticket list with used/active filter
 *  - Real-time stats (total / used / remaining)
 *  - Audit log of scans in current session
 */
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { validatorAPI, qrAPI, eventsAPI } from '../services/api.js';
import {
    ShieldCheck,
    ScanLine,
    CheckCircle2,
    XCircle,
    Ticket,
    CalendarDays,
    ChevronLeft,
    RefreshCw,
    Users,
    AlertCircle,
    Loader2,
    Hash,
    Camera,
    CameraOff,
    Clock,
    ListFilter,
} from 'lucide-react';

/* ─── html5-qrcode lazy import ──────────────────────────────────────── */
let Html5Qrcode = null;

const loadQrLib = async () => {
    if (!Html5Qrcode) {
        const mod = await import('html5-qrcode');
        Html5Qrcode = mod.Html5Qrcode;
    }
    return Html5Qrcode;
};

/* ─── Helpers ────────────────────────────────────────────────────────── */
const formatTime = (date) =>
    date instanceof Date
        ? date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        : '';

const SCAN_RESULT_DURATION_MS = 3500;

const ValidatorScanPanel = () => {
    const { eventId } = useParams();
    const navigate = useNavigate();
    const { user } = useAuth();

    /* ─── State ───────────────────────────────────────────────────────── */
    const [event, setEvent] = useState(null);
    const [stats, setStats] = useState({ total: 0, used: 0, remaining: 0 });
    const [tickets, setTickets] = useState([]);
    const [ticketFilter, setTicketFilter] = useState('all');
    const [ticketPage, setTicketPage] = useState(1);
    const [ticketTotal, setTicketTotal] = useState(0);
    const [loadingTickets, setLoadingTickets] = useState(false);

    const [scanMode, setScanMode] = useState('manual'); // 'camera' | 'manual'
    const [manualToken, setManualToken] = useState('');
    const [scanning, setScanning] = useState(false);
    const [scanResult, setScanResult] = useState(null); // { success, message, ticket }
    const [sessionLog, setSessionLog] = useState([]); // audit log for this session

    const [loadingEvent, setLoadingEvent] = useState(true);
    const [error, setError] = useState(null);

    const qrContainerRef = useRef(null);
    const html5QrCodeRef = useRef(null);
    const scanResultTimerRef = useRef(null);
    const isScanningRef = useRef(false);

    /* ─── Load event & stats ──────────────────────────────────────────── */
    const loadEventData = useCallback(async () => {
        try {
            setLoadingEvent(true);
            setError(null);

            const numericId = parseInt(eventId, 10);

            // Fetch event metadata from main events API
            const [statsRes] = await Promise.all([
                validatorAPI.getStats(numericId),
            ]);

            setStats(statsRes.stats || { total: 0, used: 0, remaining: 0 });

            // Try fetching event metadata
            try {
                const evtRes = await eventsAPI.getEvents({ eventId: numericId });
                const found = evtRes?.events?.find(
                    (e) => String(e.eventId) === String(numericId)
                );
                if (found) setEvent(found);
            } catch {
                // Event metadata not critical
                setEvent({ eventId: numericId, name: `Event #${numericId}` });
            }
        } catch (e) {
            if (e?.error?.includes('Not authorized')) {
                setError('You are not authorized as a validator for this event.');
            } else {
                setError(e?.error || 'Failed to load event data');
            }
        } finally {
            setLoadingEvent(false);
        }
    }, [eventId]);

    const loadTickets = useCallback(async () => {
        try {
            setLoadingTickets(true);
            const res = await validatorAPI.getTickets(parseInt(eventId, 10), {
                filter: ticketFilter,
                page: ticketPage,
                limit: 20,
            });
            setTickets(res.tickets || []);
            setTicketTotal(res.pagination?.total || 0);
        } catch {
            // Non-critical; tickets list is supplementary
        } finally {
            setLoadingTickets(false);
        }
    }, [eventId, ticketFilter, ticketPage]);

    useEffect(() => {
        loadEventData();
    }, [loadEventData]);

    useEffect(() => {
        if (!loadingEvent && !error) loadTickets();
    }, [loadTickets, loadingEvent, error]);

    /* ─── Camera QR Scanner ───────────────────────────────────────────── */
    const startCamera = useCallback(async () => {
        try {
            const Lib = await loadQrLib();
            if (!qrContainerRef.current) return;

            // Stop any existing scanner
            if (html5QrCodeRef.current) {
                try { await html5QrCodeRef.current.stop(); } catch { /* ignore */ }
            }

            const qrCode = new Lib('qr-scanner-container');
            html5QrCodeRef.current = qrCode;

            await qrCode.start(
                { facingMode: 'environment' },
                { fps: 10, qrbox: { width: 260, height: 260 } },
                async (decodedText) => {
                    if (isScanningRef.current) return;
                    isScanningRef.current = true;
                    await processQRData(decodedText);
                    // Brief pause before allowing next scan
                    setTimeout(() => { isScanningRef.current = false; }, 2000);
                },
                () => {} // parse error; ignored (many frames fail before one works)
            );
        } catch (e) {
            console.error('Camera start error:', e);
            setScanMode('manual');
        }
    }, []);

    const stopCamera = useCallback(async () => {
        if (html5QrCodeRef.current) {
            try { await html5QrCodeRef.current.stop(); } catch { /* ignore */ }
            html5QrCodeRef.current = null;
        }
    }, []);

    useEffect(() => {
        if (scanMode === 'camera') {
            startCamera();
        } else {
            stopCamera();
        }
        return () => { stopCamera(); };
    }, [scanMode, startCamera, stopCamera]);

    /* ─── QR / Manual Scan Processing ───────────────────────────────── */
    const showResult = (result) => {
        setScanResult(result);
        // Add to session log
        setSessionLog((prev) => [
            { ...result, time: new Date() },
            ...prev.slice(0, 49), // keep max 50
        ]);
        // Refresh stats
        validatorAPI.getStats(parseInt(eventId, 10)).then((r) => {
            if (r?.stats) setStats(r.stats);
        }).catch(() => {});
        // Auto-clear result after delay
        if (scanResultTimerRef.current) clearTimeout(scanResultTimerRef.current);
        scanResultTimerRef.current = setTimeout(() => setScanResult(null), SCAN_RESULT_DURATION_MS);
    };

    const processQRData = async (rawData) => {
        setScanning(true);
        try {
            let qrPayload;
            try {
                qrPayload = typeof rawData === 'string' ? JSON.parse(rawData) : rawData;
            } catch {
                showResult({ success: false, message: 'Invalid QR code format' });
                return;
            }

            if (!qrPayload?.tokenId || !qrPayload?.t || !qrPayload?.hmac) {
                showResult({ success: false, message: 'QR code missing required fields' });
                return;
            }

            const res = await qrAPI.verifyQR(qrPayload);
            showResult({
                success: true,
                message: `Ticket #${qrPayload.tokenId} validated successfully!`,
                tokenId: qrPayload.tokenId,
            });
            // Refresh ticket list
            loadTickets();
        } catch (e) {
            const raw = e?.error || e?.message || '';
            let msg = 'Verification failed';
            if (raw.includes('organizer inventory') || raw.includes('not been purchased')) {
                msg = `Ticket #${e?.tokenId ?? ''} — not yet purchased by any attendee`;
            } else if (raw.includes('refunded')) {
                msg = 'Ticket has been refunded — entry not permitted';
            } else if (raw.includes('Already used') || raw.includes('already used')) {
                msg = `Ticket already scanned`;
            } else if (raw.includes('QR expired')) {
                msg = 'QR code expired — ask attendee to refresh';
            } else if (raw) {
                msg = raw;
            }
            showResult({ success: false, message: msg, tokenId: null });
        } finally {
            setScanning(false);
        }
    };

    const handleManualScan = async () => {
        const tokenId = parseInt(manualToken.trim(), 10);
        if (Number.isNaN(tokenId)) {
            showResult({ success: false, message: 'Enter a valid ticket token ID' });
            return;
        }
        setScanning(true);
        try {
            // Generate QR data from the backend then immediately verify it
            const genRes = await qrAPI.generateQR(tokenId);
            if (!genRes?.qrData) {
                showResult({ success: false, message: 'Could not generate QR for this ticket' });
                return;
            }
            await qrAPI.verifyQR(genRes.qrData);
            setManualToken('');
            showResult({
                success: true,
                message: `Ticket #${tokenId} validated successfully!`,
                tokenId,
            });
            loadTickets();
        } catch (e) {
            const raw = e?.error || e?.message || '';
            let msg = 'Verification failed';
            if (raw.includes('organizer inventory') || raw.includes('not been purchased')) {
                msg = `Ticket #${tokenId} — not purchased by any attendee (organizer inventory)`;
            } else if (raw.includes('refunded')) {
                msg = `Ticket #${tokenId} — refunded, entry not permitted`;
            } else if (raw.includes('Already used') || raw.includes('already used')) {
                msg = `Ticket #${tokenId} already scanned`;
            } else if (raw.includes('QR expired')) {
                msg = 'QR code expired — please try again';
            } else if (raw) {
                msg = raw;
            }
            showResult({ success: false, message: msg, tokenId });
        } finally {
            setScanning(false);
        }
    };

    /* ─── Render: Loading / Error ─────────────────────────────────────── */
    if (loadingEvent) {
        return (
            <div className="validator-scan-panel">
                <div className="validator-scan-panel__loading">
                    <Loader2 size={32} className="spin" />
                    <p>Loading event data…</p>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="validator-scan-panel">
                <button
                    className="validator-btn validator-btn--ghost"
                    onClick={() => navigate('/validator')}
                >
                    <ChevronLeft size={16} /> Back to Dashboard
                </button>
                <div className="validator-scan-panel__error">
                    <AlertCircle size={40} strokeWidth={1.5} />
                    <h2>Access Denied</h2>
                    <p>{error}</p>
                </div>
            </div>
        );
    }

    /* ─── Main Render ────────────────────────────────────────────────── */
    return (
        <div className="validator-scan-panel">
            {/* Top bar */}
            <div className="validator-scan-panel__topbar">
                <button
                    className="validator-btn validator-btn--ghost"
                    onClick={() => navigate('/validator')}
                >
                    <ChevronLeft size={16} /> All Events
                </button>
                <div className="validator-scan-panel__event-label">
                    <ShieldCheck size={16} strokeWidth={2} />
                    <span>{event?.name || `Event #${eventId}`}</span>
                </div>
                <button
                    className="validator-btn validator-btn--ghost validator-btn--sm"
                    onClick={() => { loadEventData(); loadTickets(); }}
                    title="Refresh"
                >
                    <RefreshCw size={14} />
                </button>
            </div>

            {/* Stats bar */}
            <div className="validator-scan-panel__stats">
                <div className="vsp-stat vsp-stat--total">
                    <div className="vsp-stat__val">{stats.total}</div>
                    <div className="vsp-stat__label">Total</div>
                </div>
                <div className="vsp-stat vsp-stat--used">
                    <div className="vsp-stat__val">{stats.used}</div>
                    <div className="vsp-stat__label">Scanned</div>
                </div>
                <div className="vsp-stat vsp-stat--remaining">
                    <div className="vsp-stat__val">{stats.remaining}</div>
                    <div className="vsp-stat__label">Remaining</div>
                </div>
                <div className="vsp-stat vsp-stat--pct">
                    <div className="vsp-stat__val">
                        {stats.total > 0 ? Math.round((stats.used / stats.total) * 100) : 0}%
                    </div>
                    <div className="vsp-stat__label">Complete</div>
                </div>
            </div>

            {/* Progress bar */}
            <div className="validator-scan-panel__progress-track">
                <div
                    className="validator-scan-panel__progress-fill"
                    style={{
                        width: stats.total > 0
                            ? `${(stats.used / stats.total) * 100}%`
                            : '0%',
                    }}
                />
            </div>

            {/* Main body: scanner + ticket list */}
            <div className="validator-scan-panel__body">
                {/* Left: Scanner */}
                <div className="validator-scan-panel__scanner-col">
                    {/* Scan result feedback */}
                    {scanResult && (
                        <div
                            className={`vsp-result ${
                                scanResult.success ? 'vsp-result--success' : 'vsp-result--error'
                            }`}
                        >
                            {scanResult.success ? (
                                <CheckCircle2 size={28} strokeWidth={1.8} />
                            ) : (
                                <XCircle size={28} strokeWidth={1.8} />
                            )}
                            <div>
                                <div className="vsp-result__msg">{scanResult.message}</div>
                                {scanResult.tokenId && (
                                    <div className="vsp-result__sub">Token #{scanResult.tokenId}</div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Mode toggle */}
                    <div className="vsp-mode-toggle">
                        <button
                            className={`vsp-mode-btn ${scanMode === 'camera' ? 'vsp-mode-btn--active' : ''}`}
                            onClick={() => setScanMode('camera')}
                        >
                            <Camera size={15} /> Camera QR
                        </button>
                        <button
                            className={`vsp-mode-btn ${scanMode === 'manual' ? 'vsp-mode-btn--active' : ''}`}
                            onClick={() => setScanMode('manual')}
                        >
                            <Hash size={15} /> Manual Entry
                        </button>
                    </div>

                    {/* Camera mode */}
                    {scanMode === 'camera' && (
                        <div className="vsp-camera-wrap">
                            <div id="qr-scanner-container" ref={qrContainerRef} className="vsp-camera-box" />
                            <p className="vsp-camera-hint">
                                Point camera at attendee's QR code
                            </p>
                            <button
                                className="validator-btn validator-btn--ghost validator-btn--sm"
                                onClick={() => setScanMode('manual')}
                            >
                                <CameraOff size={14} /> Switch to Manual
                            </button>
                        </div>
                    )}

                    {/* Manual entry mode */}
                    {scanMode === 'manual' && (
                        <div className="vsp-manual-wrap">
                            <label className="vsp-manual-label">
                                <Ticket size={15} /> Ticket Token ID
                            </label>
                            <div className="vsp-manual-row">
                                <input
                                    type="number"
                                    min="0"
                                    className="vsp-manual-input"
                                    placeholder="e.g. 42"
                                    value={manualToken}
                                    onChange={(e) => setManualToken(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') handleManualScan();
                                    }}
                                    disabled={scanning}
                                />
                                <button
                                    className="validator-btn validator-btn--primary"
                                    onClick={handleManualScan}
                                    disabled={scanning || !manualToken.trim()}
                                >
                                    {scanning ? (
                                        <Loader2 size={15} className="spin" />
                                    ) : (
                                        <ScanLine size={15} />
                                    )}
                                    {scanning ? 'Verifying…' : 'Verify'}
                                </button>
                            </div>
                            <p className="vsp-manual-hint">
                                Enter the numeric token ID printed on the ticket or shown in wallet.
                            </p>
                        </div>
                    )}

                    {/* Session log */}
                    {sessionLog.length > 0 && (
                        <div className="vsp-session-log">
                            <div className="vsp-session-log__header">
                                <Clock size={14} />
                                Session Log ({sessionLog.length})
                            </div>
                            <div className="vsp-session-log__list">
                                {sessionLog.slice(0, 10).map((entry, i) => (
                                    <div
                                        key={i}
                                        className={`vsp-log-entry ${
                                            entry.success ? 'vsp-log-entry--ok' : 'vsp-log-entry--fail'
                                        }`}
                                    >
                                        <span className="vsp-log-entry__icon">
                                            {entry.success ? (
                                                <CheckCircle2 size={13} />
                                            ) : (
                                                <XCircle size={13} />
                                            )}
                                        </span>
                                        <span className="vsp-log-entry__msg">{entry.message}</span>
                                        <span className="vsp-log-entry__time">
                                            {formatTime(entry.time)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* Right: Ticket list */}
                <div className="validator-scan-panel__ticket-col">
                    <div className="vsp-ticket-list-header">
                        <div className="vsp-ticket-list-header__title">
                            <ListFilter size={15} />
                            Tickets
                            <span className="vsp-ticket-count">
                                {ticketTotal}
                            </span>
                        </div>
                        <div className="vsp-filter-tabs">
                            {['all', 'active', 'used'].map((f) => (
                                <button
                                    key={f}
                                    className={`vsp-filter-tab ${ticketFilter === f ? 'vsp-filter-tab--active' : ''}`}
                                    onClick={() => {
                                        setTicketFilter(f);
                                        setTicketPage(1);
                                    }}
                                >
                                    {f.charAt(0).toUpperCase() + f.slice(1)}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="vsp-ticket-list">
                        {loadingTickets ? (
                            <div className="vsp-ticket-list__loading">
                                <Loader2 size={20} className="spin" />
                            </div>
                        ) : tickets.length === 0 ? (
                            <div className="vsp-ticket-list__empty">
                                <Ticket size={24} strokeWidth={1.2} />
                                <p>No tickets found</p>
                            </div>
                        ) : (
                            tickets.map((t) => (
                                <TicketRow key={t.tokenId} ticket={t} />
                            ))
                        )}
                    </div>

                    {/* Pagination */}
                    {Math.ceil(ticketTotal / 20) > 1 && (
                        <div className="vsp-pagination">
                            <button
                                className="validator-btn validator-btn--ghost validator-btn--sm"
                                disabled={ticketPage <= 1}
                                onClick={() => setTicketPage((p) => p - 1)}
                            >
                                ‹ Prev
                            </button>
                            <span>
                                {ticketPage} / {Math.ceil(ticketTotal / 20)}
                            </span>
                            <button
                                className="validator-btn validator-btn--ghost validator-btn--sm"
                                disabled={ticketPage >= Math.ceil(ticketTotal / 20)}
                                onClick={() => setTicketPage((p) => p + 1)}
                            >
                                Next ›
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

/* ─── Ticket Row ─────────────────────────────────────────────────────── */
const TicketRow = ({ ticket }) => {
    const formatDate = (d) =>
        d ? new Date(d).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : '';
    const truncate = (addr) => (addr ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : '');

    return (
        <div className={`vsp-ticket-row ${ticket.isUsed ? 'vsp-ticket-row--used' : 'vsp-ticket-row--active'}`}>
            <div className="vsp-ticket-row__icon">
                {ticket.isUsed ? (
                    <CheckCircle2 size={16} strokeWidth={2} />
                ) : (
                    <Ticket size={16} strokeWidth={2} />
                )}
            </div>
            <div className="vsp-ticket-row__info">
                <span className="vsp-ticket-row__id">#{ticket.tokenId}</span>
                <span className="vsp-ticket-row__owner">{truncate(ticket.owner)}</span>
            </div>
            <div className="vsp-ticket-row__status">
                {ticket.isUsed ? (
                    <span className="vsp-badge vsp-badge--used">
                        Used {ticket.usedAt && `· ${formatDate(ticket.usedAt)}`}
                    </span>
                ) : (
                    <span className="vsp-badge vsp-badge--active">Active</span>
                )}
            </div>
        </div>
    );
};

export default ValidatorScanPanel;
