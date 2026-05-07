import React, { useState, useEffect } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { eventsAPI } from '../services/api.js';
import { useAuth } from '../contexts/AuthContext';
import { CalendarDays, MapPin, ShoppingBag, ChevronLeft, Ticket, RefreshCw } from 'lucide-react';
import '../AvailableEvents.css';
import '../Common.css';

const EventDetailPage = () => {
  const { eventId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const marketplaceContext = location.pathname.startsWith('/marketplace');
  const eventsListPath = marketplaceContext ? '/marketplace/events' : '/events';

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError('');
        let ev = null;
        try {
          const res = await eventsAPI.getEventById(eventId);
          ev = res?.event ?? res;
        } catch {
          const list = await eventsAPI.getEvents();
          ev = (list.events || []).find((e) => String(e.eventId) === String(eventId)) || null;
        }
        if (!cancelled) setEvent(ev);
      } catch (e) {
        console.error(e);
        if (!cancelled) setError('Failed to load this event.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [eventId]);

  const formatOrganizer = (address) =>
    address ? `${String(address).slice(0, 10)}…${String(address).slice(-8)}` : null;

  if (loading) {
    return (
      <div className="loading-container">
        <div className="loading-spinner-large">
          <div className="spinner" />
          <p>Loading event…</p>
        </div>
      </div>
    );
  }

  if (error || !event) {
    return (
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="card" style={{ padding: '2rem' }}>
        <p className="error-message">{error || 'Event not found.'}</p>
        <button type="button" className="btn btn-secondary" onClick={() => navigate(eventsListPath)}>
          Back to events
        </button>
      </motion.div>
    );
  }

  const eventDate = new Date(event.date);
  const isPast = eventDate <= new Date();

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
      <div className="page-header">
        <div>
          <button
            type="button"
            className="btn btn-outline"
            style={{ marginBottom: 12, fontSize: '0.8125rem' }}
            onClick={() => navigate(eventsListPath)}
          >
            <ChevronLeft size={16} strokeWidth={1.8} style={{ marginRight: 4 }} />
            {marketplaceContext ? 'Marketplace events' : 'All events'}
          </button>
          <h2>{event.name}</h2>
          <p className="page-subtitle" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="status-dot connected" />
            {isPast ? 'Past event' : 'Upcoming'} · ID {event.eventId}
          </p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-outline" onClick={() => navigate(0)}>
            <RefreshCw size={14} strokeWidth={1.8} style={{ marginRight: 6 }} />
            Refresh
          </button>
        </div>
      </div>

      <div className="card" style={{ padding: '1.25rem', marginBottom: '1.25rem', borderRadius: 12 }}>
        <p style={{ margin: '0 0 0.75rem', color: '#94a3b8', lineHeight: 1.6 }}>{event.description}</p>
        <div style={{ display: 'grid', gap: '0.65rem', fontSize: '0.9rem', color: '#e2e8f0' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CalendarDays size={16} strokeWidth={1.8} style={{ color: '#a5b4fc' }} />
            {eventDate.toLocaleString()}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <MapPin size={16} strokeWidth={1.8} style={{ color: '#a5b4fc' }} />
            {event.venue}
          </div>
          {event.organizer && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Ticket size={16} strokeWidth={1.8} style={{ color: '#a5b4fc' }} />
              Organizer {formatOrganizer(event.organizer)}
            </div>
          )}
          <div><strong>{event.ticketPrice}</strong> ETH primary mint · capacity {event.maxTickets}</div>
          {event.maxResales > 0 && (
            <div>Max resales per ticket: {event.maxResales}</div>
          )}
        </div>
      </div>

      {!isPast ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}>
          {user ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => navigate(`/marketplace/browse?eventId=${event.eventId}`)}
            >
              <ShoppingBag size={16} strokeWidth={1.8} style={{ marginRight: 6 }} />
              Browse resale tickets
            </button>
          ) : (
            <button type="button" className="btn btn-secondary" onClick={() => navigate('/connect')}>
              Connect wallet
            </button>
          )}
          <button type="button" className="btn btn-outline" onClick={() => navigate('/tickets')}>
            View My Tickets
          </button>
        </div>
      ) : (
        <p style={{ color: '#94a3b8' }}>This event has ended — resale browsing may still show historical listings.</p>
      )}
    </motion.div>
  );
};

export default EventDetailPage;
