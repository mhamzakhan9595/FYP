import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useMarketplaceChrome } from '../hooks/useMarketplaceChrome.js';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { eventsAPI, marketplaceAPI } from '../services/api.js';
import blockchainService from '../services/blockchain.js';
import { useAuth } from '../contexts/AuthContext';
import {
  ShoppingBag,
  ChevronLeft,
  RefreshCw,
  ChevronRight,
  Star,
  ArrowRight,
} from 'lucide-react';
import '../AvailableEvents.css';
import '../Common.css';
import '../ResaleDiscovery.css';

const EventDetailPage = () => {
  const { eventId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [currentImage, setCurrentImage] = useState(0);
  const [listingSummary, setListingSummary] = useState({
    loading: true,
    official: 0,
    resale: 0,
    total: 0,
  });
  const galleryImages = useMemo(
    () => [
      'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=1200&q=80',
    ],
    []
  );

  const marketplaceContext = location.pathname.startsWith('/marketplace');
  const eventsListPath = marketplaceContext ? '/marketplace/events' : '/events';
  const { mergeChrome } = useMarketplaceChrome();

  const hardRefresh = useCallback(() => navigate(0), [navigate]);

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

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        setListingSummary((prev) => ({ ...prev, loading: true }));
        const [listingsRes, eventsRes] = await Promise.all([
          marketplaceAPI.getListings(true),
          eventsAPI.getEvents(),
        ]);
        const source = listingsRes?.listings || [];
        const eventMap = {};
        (eventsRes?.events || []).forEach((ev) => {
          eventMap[String(ev.eventId)] = ev;
        });

        const summary = { official: 0, resale: 0, total: 0 };
        for (const listing of source) {
          const cachedOnChain = listing.blockchainVerified || null;
          const directOnChain = await blockchainService.getListing(listing.tokenId).catch(() => null);
          const onChainListing = directOnChain || cachedOnChain;
          const isActive = Boolean(onChainListing?.active ?? listing.active);
          if (!isActive) continue;

          const resolvedEventId =
            listing.eventId ?? (await blockchainService.getEventId(listing.tokenId).catch(() => null));
          const eventDetails = eventMap[String(resolvedEventId)] || {};
          const effectiveEventId = resolvedEventId ?? eventDetails.eventId ?? null;
          if (String(effectiveEventId ?? '') !== String(eventId)) continue;

          {
            const resaleCount = Number(listing.resaleCount || 0);
            const sellerRole = listing.sellerRole || (
              (listing.eventOrganizer || eventDetails.organizer) &&
              listing.seller &&
              String(listing.eventOrganizer || eventDetails.organizer).toLowerCase() === listing.seller.toLowerCase()
                ? 'organizer'
                : 'user'
            );
            const type = (sellerRole === 'organizer' || sellerRole === 'admin') && resaleCount === 0
              ? 'official'
              : 'resale';
            if (type === 'official') summary.official += 1;
            if (type === 'resale') summary.resale += 1;
            summary.total += 1;
          }
        }

        if (!cancelled) {
          setListingSummary({ loading: false, ...summary });
        }
      } catch {
        if (!cancelled) {
          setListingSummary({ loading: false, official: 0, resale: 0, total: 0 });
        }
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
          Open events list
        </button>
      </motion.div>
    );
  }

  const eventDate = new Date(event.date);
  const isPast = eventDate <= new Date();
  const nextImage = () => setCurrentImage((prev) => (prev + 1) % galleryImages.length);
  const prevImage = () => setCurrentImage((prev) => (prev - 1 + galleryImages.length) % galleryImages.length);

  const eventHeaderActions = useMemo(
    () => (
      <button type="button" className="btn btn-outline" onClick={hardRefresh}>
        <RefreshCw size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden />
        Refresh
      </button>
    ),
    [hardRefresh]
  );

  useEffect(() => {
    if (!marketplaceContext || !event) return;
    mergeChrome({
      title: event.name,
      subtitle: `${isPast ? 'Past event' : 'Upcoming'} · ID ${event.eventId}`,
      backFallback: '/marketplace/events',
      showBack: true,
      actions: eventHeaderActions,
    });
  }, [marketplaceContext, event, isPast, mergeChrome, eventHeaderActions]);

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
      {!marketplaceContext && (
        <div className="page-header">
          <div>
            <h2>{event.name}</h2>
            <p className="page-subtitle" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="status-dot connected" />
              {isPast ? 'Past event' : 'Upcoming'} · ID {event.eventId}
            </p>
          </div>
          <div className="header-actions">
            <button type="button" className="btn btn-outline" onClick={hardRefresh}>
              <RefreshCw size={14} strokeWidth={1.8} style={{ marginRight: 6 }} />
              Refresh
            </button>
          </div>
        </div>
      )}

      <div className="card resale-discovery-panel" style={{ overflow: 'hidden', marginBottom: '1.25rem' }}>
        <div style={{ position: 'relative', minHeight: 320 }}>
          <img
            src={galleryImages[currentImage]}
            alt={event.name}
            style={{ width: '100%', height: 320, objectFit: 'cover', display: 'block' }}
          />
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(2,6,23,0.8), rgba(2,6,23,0.2))' }} />
          <div style={{ position: 'absolute', top: 12, left: 12, display: 'flex', gap: 8 }}>
            <span className="resale-chip">Event Spotlight</span>
            <span className="resale-chip neutral">
              <Star size={12} strokeWidth={1.8} aria-hidden="true" /> 4.8
            </span>
          </div>
          <div style={{ position: 'absolute', top: 12, right: 12, display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-outline" onClick={prevImage}>
              <ChevronLeft size={16} strokeWidth={1.8} />
            </button>
            <button type="button" className="btn btn-outline" onClick={nextImage}>
              <ChevronRight size={16} strokeWidth={1.8} />
            </button>
          </div>
          <div style={{ position: 'absolute', bottom: 14, left: 14, right: 14, color: '#fff' }}>
            <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800 }}>{event.name}</h3>
            <p style={{ margin: '4px 0 0', color: '#cbd5e1', fontSize: '0.85rem' }}>
              {isPast ? 'Past event' : 'Upcoming'} · ID {event.eventId}
            </p>
          </div>
        </div>

        <div style={{ padding: '1rem 1.1rem 1.1rem' }}>
          <p style={{ margin: '0 0 0.75rem', color: '#64748b', lineHeight: 1.6 }}>{event.description}</p>
          <div className="event-details" style={{ marginBottom: 12 }}>
            <div className="detail-item">
              <div className="detail-label">Date & Time</div>
              <div className="detail-value">{eventDate.toLocaleString()}</div>
            </div>
            <div className="detail-item">
              <div className="detail-label">Venue</div>
              <div className="detail-value">{event.venue}</div>
            </div>
            <div className="detail-item">
              <div className="detail-label">Organizer</div>
              <div className="detail-value">{event.organizer ? formatOrganizer(event.organizer) : 'N/A'}</div>
            </div>
            <div className="detail-item">
              <div className="detail-label">Ticket Price</div>
              <div className="detail-value price">{event.ticketPrice} ETH</div>
            </div>
            <div className="detail-item">
              <div className="detail-label">Max Capacity</div>
              <div className="detail-value">{event.maxTickets} tickets</div>
            </div>
            <div className="detail-item">
              <div className="detail-label">Max Resales</div>
              <div className="detail-value">{event.maxResales > 0 ? `${event.maxResales} times` : 'N/A'}</div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <p style={{ margin: 0, color: '#334155', fontWeight: 700 }}>
              {listingSummary.loading
                ? 'Checking available listings for this event...'
                : listingSummary.total > 0
                  ? 'Buy from official listings first, then explore community resale.'
                  : 'No tickets are currently listed for this event.'}
            </p>
          </div>
        </div>
      </div>

      {!isPast ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}>
          {listingSummary.official > 0 && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => navigate(`/marketplace/browse/official/event/${event.eventId}`)}
            >
              <ShoppingBag size={16} strokeWidth={1.8} style={{ marginRight: 6 }} />
              Buy official tickets
            </button>
          )}
          {listingSummary.resale > 0 && (
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => navigate(`/marketplace/browse/resale/event/${event.eventId}`)}
            >
              Browse community resale <ArrowRight size={15} strokeWidth={1.8} style={{ marginLeft: 6 }} />
            </button>
          )}
          {!listingSummary.loading && listingSummary.total === 0 && (
            <span style={{ color: '#94a3b8', alignSelf: 'center' }}>
              Tickets are not listed yet.
            </span>
          )}
          {!user && (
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
