import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { eventsAPI, marketplaceAPI } from '../../services/api.js';
import blockchainService from '../../services/blockchain.js';
import { useAuth } from '../../contexts/AuthContext';
import { navigateToPrevious } from '../../utils/navigation.js';
import {
  Sparkles,
  CalendarDays,
  TrendingUp,
  Store,
  ShieldCheck,
  ArrowRight,
  ArrowLeft,
  Ticket,
  Zap,
} from 'lucide-react';
import '../../AvailableEvents.css';
import '../../Common.css';
import '../../TicketDesignSystem.css';
import './MarketplaceHub.css';

async function buildTrendingListings(listingsRaw, eventMap, targetCount = 6) {
  const out = [];
  for (const listing of listingsRaw || []) {
    try {
      const directOnChain = await blockchainService.getListing(listing.tokenId).catch(() => null);
      const cachedOnChain = listing.blockchainVerified || null;
      const onChainListing = directOnChain || cachedOnChain;
      const isActive = Boolean(onChainListing?.active ?? listing.active);
      if (!isActive) continue;

      const resolvedEventId = listing.eventId ?? await blockchainService.getEventId(listing.tokenId).catch(() => null);
      const eventDetails = eventMap[String(resolvedEventId)] || {};
      out.push({
        ...listing,
        eventId: resolvedEventId,
        eventName: listing.eventName || eventDetails.name || null,
        eventVenue: listing.eventVenue || eventDetails.venue || null,
        eventDate: listing.eventDate || eventDetails.date || null,
        organizerLabel: eventDetails.organizer || listing.organizer || null,
        basePrice: parseFloat(eventDetails.ticketPrice || listing.ticketPrice || 0),
      });
      if (out.length >= targetCount) break;
    } catch {
      if (listing.active) {
        out.push({ ...listing, verified: false });
        if (out.length >= targetCount) break;
      }
    }
  }
  return out;
}

const MarketplaceHub = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [events, setEvents] = useState([]);
  const [trending, setTrending] = useState([]);
  const [listingCount, setListingCount] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError('');
        const [listingsResponse, eventsResponse] = await Promise.all([
          marketplaceAPI.getListings(true),
          eventsAPI.getEvents(),
        ]);
        if (cancelled) return;
        const evs = eventsResponse.events || [];
        setEvents(evs);
        const raw = listingsResponse.listings || [];
        setListingCount(raw.length);
        const eventMap = {};
        evs.forEach((e) => {
          eventMap[String(e.eventId)] = e;
        });
        const sorted = [...raw].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
        const trend = await buildTrendingListings(sorted, eventMap, 6);
        if (!cancelled) setTrending(trend);
      } catch (e) {
        console.error(e);
        if (!cancelled) setError('Unable to load marketplace snapshot. Open Resale for full data.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const now = useMemo(() => new Date(), []);

  const upcomingEvents = useMemo(() => {
    return [...events]
      .filter((e) => new Date(e.date) > now)
      .sort((a, b) => new Date(a.date) - new Date(b.date))
      .slice(0, 4);
  }, [events, now]);

  const featuredEvents = useMemo(() => upcomingEvents.slice(0, 3), [upcomingEvents]);

  const formatEth = (p) => (parseFloat(p || 0)).toFixed(4);
  const formatOrganizer = (address) =>
    address ? `${String(address).slice(0, 6)}…${String(address).slice(-4)}` : null;
  const classifyListing = (listing) => {
    const organizer = listing.organizerLabel?.toLowerCase();
    const seller = listing.seller?.toLowerCase();
    const resaleCount = Number(listing.resaleCount || 0);
    const listingType = organizer && seller && organizer === seller && resaleCount === 0 ? 'official' : 'resale';
    const basePrice = Number(listing.basePrice || 0);
    const listPrice = Number(listing.price || 0);
    const premiumPercent = basePrice > 0 ? ((listPrice - basePrice) / basePrice) * 100 : null;
    return { ...listing, listingType, premiumPercent };
  };
  const trendingClassified = useMemo(() => trending.map(classifyListing), [trending]);
  const trendingOfficial = useMemo(
    () => trendingClassified.filter((l) => l.listingType === 'official'),
    [trendingClassified]
  );
  const trendingResale = useMemo(
    () => trendingClassified.filter((l) => l.listingType === 'resale'),
    [trendingClassified]
  );
  const premiumLabel = (p) => {
    if (p == null) return 'Base unavailable';
    if (p > 30) return 'High premium';
    if (p >= -5) return 'At/Fair price';
    return 'Discount';
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="browse-listings-page ticket-ui"
    >
      {error && <div className="error-message" style={{ marginBottom: 16 }}>{error}</div>}
      <div style={{ marginBottom: 12 }}>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => navigateToPrevious(navigate, '/dashboard')}
        >
          Back <ArrowLeft size={16} strokeWidth={1.8} style={{ marginLeft: 6 }} />
        </button>
      </div>

      <section className="mp-hub-hero">
        <div className="mp-hub-hero-inner">
          <div>
            <p className="mp-hub-kicker">Ticket Economy Hub</p>
            <h1 className="mp-hub-title">Trade tickets with on-chain trust</h1>
            <p className="mp-hub-desc">
              Discover events, browse verified resale, list your tickets, and stay inside one connected marketplace
              flow — without leaving BlockPass.
            </p>
            <div className="mp-hub-stat-row">
              <span className="mp-hub-pill"><ShieldCheck size={14} strokeWidth={1.8} /> Verified contracts</span>
              <span className="mp-hub-pill"><Store size={14} strokeWidth={1.8} /> {listingCount} API listings</span>
              <span className="mp-hub-pill"><CalendarDays size={14} strokeWidth={1.8} /> {events.length} events live</span>
            </div>
          </div>
          <div className="mp-hub-actions">
            <button type="button" className="btn btn-primary" onClick={() => navigate('/marketplace/browse')}>
              Browse resale <ArrowRight size={16} strokeWidth={1.8} style={{ marginLeft: 6 }} />
            </button>
            <button type="button" className="btn btn-outline" onClick={() => navigate('/marketplace/events')}>
              Discover events
            </button>
            {user && (
              <button type="button" className="btn btn-secondary" onClick={() => navigate('/marketplace/sell')}>
                Sell tickets
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="mp-section">
        <div className="mp-section-head">
          <h3><Sparkles size={18} strokeWidth={1.8} /> Marketplace actions</h3>
        </div>
        <div className="mp-action-tiles">
          <button type="button" className="mp-action-tile" onClick={() => navigate('/marketplace/browse')}>
            <TrendingUp size={18} strokeWidth={1.8} />
            Resale market
            <span className="desc">Buy and cancel your own listings</span>
          </button>
          <button type="button" className="mp-action-tile" onClick={() => navigate('/marketplace/events')}>
            <CalendarDays size={18} strokeWidth={1.8} />
            Event discovery
            <span className="desc">Upcoming drops and venues</span>
          </button>
          <button type="button" className="mp-action-tile" onClick={() => navigate(user ? '/marketplace/sell' : '/connect')}>
            <Ticket size={18} strokeWidth={1.8} />
            List inventory
            <span className="desc">Sell from My Tickets</span>
          </button>
          <button type="button" className="mp-action-tile" onClick={() => navigate('/marketplace/my-listings')}>
            <Store size={18} strokeWidth={1.8} />
            Manage listings
            <span className="desc">Jump to your resale activity</span>
          </button>
          <button type="button" className="mp-action-tile" onClick={() => navigate('/marketplace/activity')}>
            <Zap size={18} strokeWidth={1.8} />
            Recent activity
            <span className="desc">Latest marketplace motion</span>
          </button>
          <button type="button" className="mp-action-tile" onClick={() => navigate('/analytics')}>
            <TrendingUp size={18} strokeWidth={1.8} />
            Analytics
            <span className="desc">Open platform analytics</span>
          </button>
        </div>
      </section>

      <section className="mp-section">
        <div className="mp-section-head">
          <h3><Sparkles size={18} strokeWidth={1.8} /> Featured events</h3>
          <button type="button" className="btn btn-outline" onClick={() => navigate('/marketplace/events')}>
            View all
          </button>
        </div>
        {loading ? (
          <div className="mp-card-grid">
            {[1, 2, 3].map((k) => (
              <div key={k} className="mp-skeleton" />
            ))}
          </div>
        ) : featuredEvents.length === 0 ? (
          <div className="card ticket-empty-state" style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8' }}>
            No upcoming events yet. Check back soon.
          </div>
        ) : (
          <div className="mp-card-grid">
            {featuredEvents.map((event) => {
              const d = new Date(event.date);
              return (
                <article key={event.eventId} className="mp-event-card">
                  <div className="mp-event-banner">
                    <h4 title={event.name}>{event.name}</h4>
                  </div>
                  <div className="mp-event-body">
                    {event.description && (
                      <p className="mp-event-description" title={event.description}>
                        {event.description}
                      </p>
                    )}
                    <div className="mp-event-meta">
                      <span>
                        {d.toLocaleDateString()} ·{' '}
                        {d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                      <span>{event.venue}</span>
                      {event.organizer && (
                        <span>Organizer {formatOrganizer(event.organizer)}</span>
                      )}
                    </div>
                    <div className="mp-event-actions">
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ fontSize: '0.8rem' }}
                        onClick={() => navigate(`/marketplace/browse?eventId=${event.eventId}`)}
                      >
                        Browse tickets
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline"
                        style={{ fontSize: '0.8rem' }}
                        onClick={() => navigate(`/marketplace/event/${event.eventId}`)}
                      >
                        Event page
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="mp-section">
        <div className="mp-section-head">
          <h3><TrendingUp size={18} strokeWidth={1.8} /> Trending resale</h3>
          <button type="button" className="btn btn-outline" onClick={() => navigate('/marketplace/browse')}>
            Open resale
          </button>
        </div>
        {loading ? (
          <div className="mp-skeleton" style={{ minHeight: 120 }} />
        ) : trending.length === 0 ? (
          <div className="card ticket-empty-state" style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8' }}>
            No active listings passed on-chain checks yet. Try refreshing on the resale screen.
          </div>
        ) : (
          <div>
            {trendingOfficial.length > 0 && (
              <div style={{ marginBottom: '0.9rem' }}>
                <div className="mp-section-head" style={{ marginBottom: '0.55rem' }}>
                  <h3 style={{ fontSize: '0.95rem' }}><ShieldCheck size={16} strokeWidth={1.8} /> Primary Listings (Official)</h3>
                </div>
                {trendingOfficial.map((listing) => (
                  <div key={listing.tokenId} className="mp-ticket-row">
                    <div className="mp-ticket-thumb" title="Event-first">
                      {listing.eventName ? listing.eventName.slice(0, 28) : `Token ${listing.tokenId}`}
                    </div>
                    <div className="mp-ticket-main">
                      <p className="mp-ticket-title">{listing.eventName || `Event #${listing.eventId ?? '—'}`}</p>
                      <p className="mp-ticket-sub">
                        {listing.eventVenue && <>{listing.eventVenue} · </>}
                        {listing.eventDate ? new Date(listing.eventDate).toLocaleString() : 'Date TBC'}
                        {listing.organizerLabel && <> · Org {formatOrganizer(listing.organizerLabel)}</>}
                      </p>
                      <p className="mp-ticket-sub" style={{ marginTop: 4 }}>
                        Listing #{listing.tokenId} · Seller {listing.seller ? formatOrganizer(listing.seller) : '—'}
                      </p>
                    </div>
                    <div className="mp-ticket-price">
                      <span className="eth">{formatEth(listing.price)} ETH</span>
                      <span className="badge">Official Seller</span>
                      <button type="button" className="btn btn-primary" style={{ marginTop: 8, display: 'block', width: '100%' }} onClick={() => navigate('/marketplace/browse')}>
                        Buy there
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {trendingResale.length > 0 && (
              <div>
                <div className="mp-section-head" style={{ marginBottom: '0.55rem' }}>
                  <h3 style={{ fontSize: '0.95rem' }}><TrendingUp size={16} strokeWidth={1.8} /> Resale Listings (Community)</h3>
                </div>
                {trendingResale.map((listing) => (
                  <div key={listing.tokenId} className="mp-ticket-row">
                    <div className="mp-ticket-thumb" title="Event-first">
                      {listing.eventName ? listing.eventName.slice(0, 28) : `Token ${listing.tokenId}`}
                    </div>
                    <div className="mp-ticket-main">
                      <p className="mp-ticket-title">{listing.eventName || `Event #${listing.eventId ?? '—'}`}</p>
                      <p className="mp-ticket-sub">
                        {listing.eventVenue && <>{listing.eventVenue} · </>}
                        {listing.eventDate ? new Date(listing.eventDate).toLocaleString() : 'Date TBC'}
                        {listing.organizerLabel && <> · Org {formatOrganizer(listing.organizerLabel)}</>}
                      </p>
                      <p className="mp-ticket-sub" style={{ marginTop: 4 }}>
                        Listing #{listing.tokenId} · Seller {listing.seller ? formatOrganizer(listing.seller) : '—'}
                      </p>
                      <p className="mp-ticket-sub" style={{ marginTop: 2, color: listing.premiumPercent > 30 ? '#ef4444' : '#94a3b8' }}>
                        {listing.premiumPercent == null
                          ? 'Base unavailable'
                          : `${listing.premiumPercent >= 0 ? '+' : ''}${listing.premiumPercent.toFixed(1)}% vs base`} ({premiumLabel(listing.premiumPercent)})
                      </p>
                    </div>
                    <div className="mp-ticket-price">
                      <span className="eth">{formatEth(listing.price)} ETH</span>
                      <span className="badge">Resale</span>
                      <button type="button" className="btn btn-primary" style={{ marginTop: 8, display: 'block', width: '100%' }} onClick={() => navigate('/marketplace/browse')}>
                        Buy there
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      <section className="mp-section">
        <div className="mp-section-head">
          <h3><CalendarDays size={18} strokeWidth={1.8} /> Upcoming events</h3>
        </div>
        {!loading && upcomingEvents.length === 0 ? (
          <p style={{ color: '#6b7280', fontSize: '0.9rem' }}>No upcoming events in the catalogue.</p>
        ) : (
          <div className="card" style={{ padding: '0.85rem 1rem', borderRadius: 12 }}>
            <ul className="mp-upcoming-list">
              {upcomingEvents.map((event) => {
                const d = new Date(event.date);
                return (
                  <li key={event.eventId} className="mp-upcoming-item">
                    <div className="mp-upcoming-main">
                      <p className="mp-upcoming-title" title={event.name}>{event.name}</p>
                      <p className="mp-upcoming-meta">
                        <span>{d.toLocaleDateString()} {d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        <span>{event.venue}</span>
                      </p>
                    </div>
                    <div className="mp-upcoming-actions">
                      <button
                        type="button"
                        className="btn btn-outline"
                        onClick={() => navigate(`/marketplace/browse?eventId=${event.eventId}`)}
                      >
                        Shop
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>
    </motion.div>
  );
};

export default MarketplaceHub;
