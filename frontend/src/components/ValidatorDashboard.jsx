/**
 * ValidatorDashboard.jsx
 *
 * Displays all events where the connected wallet is an on-chain validator.
 * Design matches the existing organizer/admin dashboard style.
 */
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { validatorAPI } from '../services/api.js';
import {
    ShieldCheck,
    CalendarDays,
    Ticket,
    ScanLine,
    Users,
    AlertCircle,
    Loader2,
    ChevronRight,
    RefreshCw,
} from 'lucide-react';

const ValidatorDashboard = () => {
    const { user } = useAuth();
    const navigate = useNavigate();

    const [events, setEvents] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [refreshing, setRefreshing] = useState(false);

    const fetchEvents = async (showRefreshing = false) => {
        try {
            if (showRefreshing) setRefreshing(true);
            else setLoading(true);
            setError(null);
            const res = await validatorAPI.getEvents();
            setEvents(res.events || []);
        } catch (e) {
            setError(e?.error || 'Failed to load validator events');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useEffect(() => {
        fetchEvents();
    }, []);

    const formatDate = (dateStr) => {
        if (!dateStr) return 'TBD';
        return new Date(dateStr).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
        });
    };

    const truncateAddress = (addr) =>
        addr ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : '';

    /* ─── Empty / Loading ─────────────────────────────────────────────── */
    if (loading) {
        return (
            <div className="validator-dashboard">
                <div className="validator-dashboard__hero">
                    <div className="validator-dashboard__hero-icon">
                        <ShieldCheck size={32} strokeWidth={1.5} />
                    </div>
                    <div>
                        <h1 className="validator-dashboard__title">Validator Panel</h1>
                        <p className="validator-dashboard__subtitle">
                            Checking on-chain assignments…
                        </p>
                    </div>
                </div>
                <div className="validator-dashboard__loading">
                    <Loader2 size={28} className="spin" />
                    <p>Checking blockchain for validator assignments…</p>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="validator-dashboard">
                <div className="validator-dashboard__hero">
                    <div className="validator-dashboard__hero-icon validator-dashboard__hero-icon--error">
                        <AlertCircle size={32} strokeWidth={1.5} />
                    </div>
                    <div>
                        <h1 className="validator-dashboard__title">Validator Panel</h1>
                        <p className="validator-dashboard__subtitle">{error}</p>
                    </div>
                </div>
                <button
                    className="validator-btn validator-btn--primary"
                    onClick={() => fetchEvents()}
                >
                    <RefreshCw size={16} /> Retry
                </button>
            </div>
        );
    }

    /* ─── Main Render ────────────────────────────────────────────────── */
    return (
        <div className="validator-dashboard">
            {/* Hero Header */}
            <div className="validator-dashboard__hero">
                <div className="validator-dashboard__hero-icon">
                    <ShieldCheck size={32} strokeWidth={1.5} />
                </div>
                <div className="validator-dashboard__hero-text">
                    <h1 className="validator-dashboard__title">Validator Panel</h1>
                    <p className="validator-dashboard__subtitle">
                        Connected as{' '}
                        <span className="validator-dashboard__wallet">
                            {truncateAddress(user?.wallet)}
                        </span>
                        &nbsp;·&nbsp;
                        {events.length} event{events.length !== 1 ? 's' : ''} assigned
                    </p>
                </div>
                <button
                    className="validator-btn validator-btn--ghost validator-btn--sm"
                    onClick={() => fetchEvents(true)}
                    disabled={refreshing}
                    title="Refresh validator assignments"
                >
                    <RefreshCw size={15} className={refreshing ? 'spin' : ''} />
                    {refreshing ? 'Refreshing…' : 'Refresh'}
                </button>
            </div>

            {/* Info banner */}
            <div className="validator-dashboard__info-banner">
                <ShieldCheck size={16} strokeWidth={2} />
                <span>
                    Your validator access is managed on-chain by each event's organizer.
                    Scan QR codes to check in attendees in the <strong>Scan Panel</strong>.
                </span>
            </div>

            {/* No events */}
            {events.length === 0 ? (
                <div className="validator-dashboard__empty">
                    <div className="validator-dashboard__empty-icon">
                        <ScanLine size={48} strokeWidth={1.2} />
                    </div>
                    <h2>No events assigned</h2>
                    <p>
                        You haven't been assigned as a validator for any events yet.
                        Ask the event organizer to grant you validator access.
                    </p>
                </div>
            ) : (
                <div className="validator-dashboard__grid">
                    {events.map((evt) => (
                        <EventCard
                            key={evt._id}
                            event={evt}
                            onScan={() => navigate(`/validator/event/${evt.eventId}`)}
                        />
                    ))}
                </div>
            )}
        </div>
    );
};

/* ─── Event Card ─────────────────────────────────────────────────────── */
const EventCard = ({ event, onScan }) => {
    const formatDate = (dateStr) => {
        if (!dateStr) return 'TBD';
        return new Date(dateStr).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
        });
    };

    const isUpcoming = event.date && new Date(event.date) > new Date();

    return (
        <div className="validator-event-card">
            {/* Cover image */}
            {event.coverImageUrl ? (
                <div
                    className="validator-event-card__cover"
                    style={{ backgroundImage: `url(${event.coverImageUrl})` }}
                >
                    <div className="validator-event-card__cover-overlay" />
                </div>
            ) : (
                <div className="validator-event-card__cover validator-event-card__cover--placeholder">
                    <CalendarDays size={32} strokeWidth={1.2} />
                </div>
            )}

            <div className="validator-event-card__body">
                <div className="validator-event-card__meta">
                    <span
                        className={`validator-event-card__badge ${
                            isUpcoming ? 'validator-event-card__badge--upcoming' : 'validator-event-card__badge--past'
                        }`}
                    >
                        {isUpcoming ? 'Upcoming' : 'Past'}
                    </span>
                    <span className="validator-event-card__id">Event #{event.eventId}</span>
                </div>

                <h3 className="validator-event-card__name">{event.name}</h3>

                <div className="validator-event-card__details">
                    <span>
                        <CalendarDays size={13} strokeWidth={2} />
                        {formatDate(event.date)}
                    </span>
                    {event.venue && (
                        <span>
                            <Users size={13} strokeWidth={2} />
                            {event.venue}
                        </span>
                    )}
                </div>

                <button
                    className="validator-btn validator-btn--primary validator-btn--full"
                    onClick={onScan}
                >
                    <ScanLine size={16} strokeWidth={2} />
                    Open Scan Panel
                    <ChevronRight size={15} strokeWidth={2} />
                </button>
            </div>
        </div>
    );
};

export default ValidatorDashboard;
