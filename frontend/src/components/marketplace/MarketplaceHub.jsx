import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { eventsAPI, marketplaceAPI } from '../../services/api.js';
import blockchainService from '../../services/blockchain.js';
import { useAuth } from '../../contexts/AuthContext';
import {
  Sparkles,
  CalendarDays,
  TrendingUp,
  Store,
  ShieldCheck,
  ArrowRight,
  Ticket,
  Zap,
} from 'lucide-react';
import '../../AvailableEvents.css';
import '../../Common.css';
import '../../TicketDesignSystem.css';
import './MarketplaceHub.css';
import { enrichListingsWithMarketStatus } from '../../utils/listingMarketStatus.js';
import { getEventImageUrlFromPayload } from '../../utils/eventCoverArt.js';
import EventCoverMedia from '../ui/EventCoverMedia.jsx';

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
  return enrichListingsWithMarketStatus(out, blockchainService, { concurrency: 4 });
}

const MarketplaceHub = () => {
  const { user, userRole } = useAuth();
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
        if (!cancelled) setError('Unable to load marketplace overview. Open Browse tickets to try again.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const now = useMemo(() => new Date(), []);

  const eventMapById = useMemo(() => {
    const m = {};
    (events || []).forEach((e) => {
      m[String(e.eventId)] = e;
    });
    return m;
  }, [events]);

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
    if (p == null) return 'Face value n/a';
    if (p > 30) return 'High premium';
    if (p >= -5) return 'At/Fair price';
    return 'Discount';
  };
  const eventDemandLabel = (event) => {
    const d = event?.date ? new Date(event.date) : null;
    if (d && !Number.isNaN(d.getTime())) {
      const hours = Math.round((d.getTime() - Date.now()) / (1000 * 60 * 60));
      if (hours > 0 && hours <= 72) return 'Selling fast';
      if (hours > 0 && hours <= 24 * 7) return 'This week';
    }
    if (Number(event?.maxTickets || 0) > 0 && Number(event?.maxTickets || 0) <= 150) return 'Limited capacity';
    return 'Popular this week';
  };

  const listingBuzzLabel = (listing) => {
    if (listing.marketStatus && !listing.marketStatus.canBuy) return 'Watchlist';
    if (listing.premiumPercent != null && listing.premiumPercent > 35) return 'High demand';
    if (Number(listing.resaleCount || 0) >= 2) return 'Active resale';
    return 'Fresh listing';
  };

  const listingCover = (listing) =>
    getEventImageUrlFromPayload(listing) ||
    getEventImageUrlFromPayload(eventMapById[String(listing.eventId)] || {});

  const renderListingStatusChips = (listing) => {
    const ms = listing.marketStatus;
    if (!ms) return null;
    return (
      <div className="mp-hub-status-row">
        <span className={`mp-hub-listing-status mp-hub-listing-status--${ms.variant || 'neutral'}`}>
          {ms.labelShort}
        </span>
        {ms.staleEscrow && (
          <span className="mp-hub-listing-status mp-hub-listing-status--muted">Stale escrow</span>
        )}
        {!ms.canBuy && (
          <span className="mp-hub-listing-hint" title={ms.buyerHint || ''}>
            Purchase blocked
          </span>
        )}
      </div>
    );
  };

  const goToListing = (listing, listingType) => {
    const tid = String(listing.tokenId);
    const eid = listing.eventId != null ? String(listing.eventId) : '';
    if (listingType === 'official' && eid) {
      navigate(`/marketplace/browse/official/event/${eid}?tokenId=${encodeURIComponent(tid)}`);
      return;
    }
    if (listingType === 'resale' && eid) {
      navigate(`/marketplace/browse/resale/event/${eid}?tokenId=${encodeURIComponent(tid)}`);
      return;
    }
    const q = new URLSearchParams();
    if (eid) q.set('eventId', eid);
    q.set('tokenId', tid);
    navigate(`/marketplace/browse?${q.toString()}`);
  };

  const canSeeAnalytics = userRole === 'organizer' || userRole === 'admin';

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="browse-listings-page ticket-ui"
    >
      {error && <div className="error-message" style={{ marginBottom: 16 }}>{error}</div>}

      <section className="mp-hub-hero">
        <div className="mp-hub-hero-inner">
          <div>
            <p className="mp-hub-kicker">Marketplace</p>
            <h1 className="mp-hub-title">Find your next live moment</h1>
            <p className="mp-hub-desc">
              Discover immersive events, jump into hot resale activity, and collect tickets that feel like experiences.
            </p>
            <div className="mp-hub-stat-row">
              <span className="mp-hub-pill"><ShieldCheck size={14} strokeWidth={1.8} /> On-chain verified</span>
              <span className="mp-hub-pill"><Store size={14} strokeWidth={1.8} /> {listingCount} live listings</span>
              <span className="mp-hub-pill"><CalendarDays size={14} strokeWidth={1.8} /> {events.length} events</span>
            </div>
          </div>
          <div className="mp-hub-actions">
            <button type="button" className="btn btn-primary btn-compact" onClick={() => navigate('/marketplace/browse')}>
              Browse resale <ArrowRight size={16} strokeWidth={1.8} style={{ marginLeft: 6 }} />
            </button>
            <button type="button" className="btn btn-outline btn-compact" onClick={() => navigate('/marketplace/events')}>
              Discover events
            </button>
            {user && (
              <button type="button" className="btn btn-secondary btn-compact" onClick={() => navigate('/marketplace/sell')}>
                Sell tickets
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="mp-section">
        <div className="mp-section-head">
          <h3><Sparkles size={18} strokeWidth={1.8} /> Quick actions</h3>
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
            Marketplace Feed
            <span className="desc">Live pulse across listings</span>
          </button>
          {canSeeAnalytics && (
            <button type="button" className="mp-action-tile" onClick={() => navigate('/analytics')}>
              <TrendingUp size={18} strokeWidth={1.8} />
              Analytics
              <span className="desc">Organizer insights</span>
            </button>
          )}
        </div>
      </section>

      <section className="mp-section">
        <div className="mp-section-head">
          <h3><Sparkles size={18} strokeWidth={1.8} /> Featured events</h3>
          <button type="button" className="btn btn-outline btn-compact" onClick={() => navigate('/marketplace/events')}>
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
          <div className="card ticket-empty-state mp-hub-empty" style={{ padding: '2rem', textAlign: 'center' }}>
            No upcoming events yet. Check back soon.
          </div>
        ) : (
          <div className="mp-card-grid">
            {featuredEvents.map((event, featIdx) => {
              const d = new Date(event.date);
              return (
                <article key={event.eventId} className="mp-event-card">
                  <div className="mp-event-media" aria-hidden="true">
                    <EventCoverMedia
                      dnaEvent={event}
                      imageUrl={getEventImageUrlFromPayload(event)}
                      eventId={event.eventId}
                      eventName={event.name}
                      category={event.category}
                      vibeTagLabel={featIdx === 0 ? 'Featured' : undefined}
                      alt=""
                    />
                  </div>
                  <div className="mp-event-body">
                    <div className="mp-event-top-row">
                      <span className="mp-event-buzz">{eventDemandLabel(event)}</span>
                    </div>
                    <h4 className="mp-event-title" title={event.name}>
                      {event.name}
                    </h4>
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
                        className="btn btn-primary btn-compact"
                        onClick={() => navigate(`/marketplace/browse?eventId=${event.eventId}`)}
                      >
                        Explore tickets
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-compact"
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
          <button type="button" className="btn btn-outline btn-compact" onClick={() => navigate('/marketplace/browse')}>
            Open resale
          </button>
        </div>
        {loading ? (
          <div className="mp-skeleton" style={{ minHeight: 120 }} />
        ) : trending.length === 0 ? (
          <div className="card ticket-empty-state mp-hub-empty" style={{ padding: '2rem', textAlign: 'center' }}>
            No listings verified on-chain yet. Open Browse tickets to refresh.
          </div>
        ) : (
          <div>
            {trendingOfficial.length > 0 && (
              <div style={{ marginBottom: '0.9rem' }}>
                <div className="mp-section-head" style={{ marginBottom: '0.55rem' }}>
                  <h3 style={{ fontSize: '0.95rem' }}><ShieldCheck size={16} strokeWidth={1.8} /> Official (primary)</h3>
                </div>
                {trendingOfficial.map((listing) => (
                  <div
                    key={listing.tokenId}
                    className={`mp-ticket-row${listing.marketStatus && !listing.marketStatus.canBuy ? ' mp-ticket-row--stale' : ''}`}
                  >
                    <div className="mp-ticket-media" title={listing.eventName || 'Listing'}>
                      <EventCoverMedia
                        dnaEvent={eventMapById[String(listing.eventId)] || { eventId: listing.eventId, name: listing.eventName }}
                        imageUrl={listingCover(listing)}
                        eventId={listing.eventId}
                        eventName={listing.eventName}
                        category={eventMapById[String(listing.eventId)]?.category}
                        alt=""
                      />
                    </div>
                    <div className="mp-ticket-main">
                      <p className="mp-ticket-title">{listing.eventName || `Event #${listing.eventId ?? '—'}`}</p>
                      <p className="mp-ticket-sub">
                        {listing.eventVenue && <>{listing.eventVenue} · </>}
                        {listing.eventDate ? new Date(listing.eventDate).toLocaleString() : 'Date TBC'}
                        {listing.organizerLabel && <> · Org {formatOrganizer(listing.organizerLabel)}</>}
                      </p>
                      <p className="mp-ticket-sub" style={{ marginTop: 4 }}>
                        Seller {listing.seller ? formatOrganizer(listing.seller) : '—'}
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.8em' }}> · Ref. {listing.tokenId}</span>
                      </p>
                      {renderListingStatusChips(listing)}
                    </div>
                    <div className="mp-ticket-price">
                      <span className="eth">{formatEth(listing.price)} ETH</span>
                      <span className="mp-ticket-buzz">{listingBuzzLabel(listing)}</span>
                      <span className="badge">Official Seller</span>
                      <button
                        type="button"
                        className="btn btn-primary btn-compact mp-ticket-cta"
                        onClick={() => goToListing(listing, 'official')}
                      >
                        View listing
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {trendingResale.length > 0 && (
              <div>
                <div className="mp-section-head" style={{ marginBottom: '0.55rem' }}>
                  <h3 style={{ fontSize: '0.95rem' }}><TrendingUp size={16} strokeWidth={1.8} /> Community resale</h3>
                </div>
                {trendingResale.map((listing) => (
                  <div
                    key={listing.tokenId}
                    className={`mp-ticket-row${listing.marketStatus && !listing.marketStatus.canBuy ? ' mp-ticket-row--stale' : ''}`}
                  >
                    <div className="mp-ticket-media" title={listing.eventName || 'Listing'}>
                      <EventCoverMedia
                        dnaEvent={eventMapById[String(listing.eventId)] || { eventId: listing.eventId, name: listing.eventName }}
                        imageUrl={listingCover(listing)}
                        eventId={listing.eventId}
                        eventName={listing.eventName}
                        category={eventMapById[String(listing.eventId)]?.category}
                        alt=""
                      />
                    </div>
                    <div className="mp-ticket-main">
                      <p className="mp-ticket-title">{listing.eventName || `Event #${listing.eventId ?? '—'}`}</p>
                      <p className="mp-ticket-sub">
                        {listing.eventVenue && <>{listing.eventVenue} · </>}
                        {listing.eventDate ? new Date(listing.eventDate).toLocaleString() : 'Date TBC'}
                        {listing.organizerLabel && <> · Org {formatOrganizer(listing.organizerLabel)}</>}
                      </p>
                      <p className="mp-ticket-sub" style={{ marginTop: 4 }}>
                        Seller {listing.seller ? formatOrganizer(listing.seller) : '—'}
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.8em' }}> · Ref. {listing.tokenId}</span>
                      </p>
                      {renderListingStatusChips(listing)}
                      <p
                        className="mp-ticket-sub"
                        style={{
                          marginTop: 2,
                          color: listing.premiumPercent > 30 ? 'var(--danger-dark)' : 'var(--text-tertiary)',
                        }}
                      >
                        {listing.premiumPercent == null
                          ? 'Base unavailable'
                          : `${listing.premiumPercent >= 0 ? '+' : ''}${listing.premiumPercent.toFixed(1)}% vs base`} ({premiumLabel(listing.premiumPercent)})
                      </p>
                    </div>
                    <div className="mp-ticket-price">
                      <span className="eth">{formatEth(listing.price)} ETH</span>
                      <span className="mp-ticket-buzz">{listingBuzzLabel(listing)}</span>
                      <span className="badge">Resale</span>
                      <button
                        type="button"
                        className="btn btn-primary btn-compact mp-ticket-cta"
                        onClick={() => goToListing(listing, 'resale')}
                      >
                        View listing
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
          <p className="mp-muted-copy" style={{ fontSize: '0.9rem' }}>No upcoming events in the catalogue.</p>
        ) : (
          <div className="card" style={{ padding: '0.85rem 1rem', borderRadius: 12 }}>
            <ul className="mp-upcoming-list">
              {upcomingEvents.map((event) => {
                const d = new Date(event.date);
                return (
                  <li key={event.eventId} className="mp-upcoming-item">
                    <div className="mp-upcoming-thumb">
                      <EventCoverMedia
                        dnaEvent={event}
                        imageUrl={getEventImageUrlFromPayload(event)}
                        eventId={event.eventId}
                        eventName={event.name}
                        category={event.category}
                        alt=""
                      />
                    </div>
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
                        className="btn btn-outline btn-compact"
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
