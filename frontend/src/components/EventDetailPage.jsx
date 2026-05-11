import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useMarketplaceChrome } from '../hooks/useMarketplaceChrome.js';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { eventsAPI, marketplaceAPI, ticketsAPI } from '../services/api.js';
import blockchainService from '../services/blockchain.js';
import { useAuth } from '../contexts/AuthContext';
import {
  ShoppingBag,
  RefreshCw,
  ShieldCheck,
  Ban,
  Ticket,
  TrendingUp,
  Sparkles,
  Users,
} from 'lucide-react';
import EventLifecycleBanner from './EventLifecycleBanner.jsx';
import CancelEventConfirmModal from './CancelEventConfirmModal.jsx';
import EventEscrowCleanupPanel from './EventEscrowCleanupPanel.jsx';
import '../AvailableEvents.css';
import '../Common.css';
import '../ResaleDiscovery.css';
import {
  formatEffectiveListingPriceCap,
  formatMaxResalesAllowed,
} from '../utils/marketplaceDisplay.js';
import { formatRoyaltyPercentLabel } from '../utils/royaltyDisplay.js';
import EventCoverMedia from './ui/EventCoverMedia.jsx';
import { getEventImageUrlFromPayload } from '../utils/eventCoverArt.js';

function getMintedTicketCount(event) {
  if (!event) return null;
  const raw = event.lifecycle?.ticketsMinted ?? event.chain?.ticketsMinted;
  if (raw == null || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

const EventDetailPage = () => {
  const { eventId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAdmin } = useAuth();
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [listingSummary, setListingSummary] = useState({
    loading: true,
    official: 0,
    resale: 0,
    total: 0,
    lowestEth: null,
  });
  const [broadcasts, setBroadcasts] = useState([]);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelErr, setCancelErr] = useState('');
  const [cancelOk, setCancelOk] = useState('');
  const [listingsTick, setListingsTick] = useState(0);
  const [holderTickets, setHolderTickets] = useState({ loading: false, items: [] });

  const marketplaceContext = location.pathname.startsWith('/marketplace');
  const eventsListPath = '/marketplace/events';
  const { mergeChrome } = useMarketplaceChrome();

  const hardRefresh = useCallback(() => navigate(0), [navigate]);
  const heroHue = useMemo(() => {
    const id = String(eventId ?? '0');
    let h = 0;
    for (let i = 0; i < id.length; i += 1) h = (h * 31 + id.charCodeAt(i)) % 360;
    return h;
  }, [eventId]);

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
      } catch {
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
    if (!user?.wallet || !eventId) {
      setHolderTickets({ loading: false, items: [] });
      return undefined;
    }
    let cancelled = false;
    (async () => {
      setHolderTickets((p) => ({ ...p, loading: true }));
      try {
        const res = await ticketsAPI.getOwnedTickets(user.wallet);
        const mine = (res.tickets || []).filter((t) => String(t.eventId) === String(eventId));
        if (!cancelled) setHolderTickets({ loading: false, items: mine });
      } catch {
        if (!cancelled) setHolderTickets({ loading: false, items: [] });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.wallet, eventId, listingsTick]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setListingSummary((prev) => ({ ...prev, loading: true }));
        const [listingsRes, eventsRes] = await Promise.all([marketplaceAPI.getListings(true), eventsAPI.getEvents()]);
        const source = listingsRes?.listings || [];
        const eventMap = {};
        (eventsRes?.events || []).forEach((ev) => {
          eventMap[String(ev.eventId)] = ev;
        });

        const summary = { official: 0, resale: 0, total: 0, lowestEth: null };
        for (const listing of source) {
          const cachedOnChain = listing.blockchainVerified || null;
          const directOnChain = await blockchainService.getListing(listing.tokenId).catch(() => null);
          const onChainListing = directOnChain || cachedOnChain;
          const isActive = Boolean(onChainListing?.active ?? listing.active);
          if (!isActive) continue;

          const resolvedEventId = listing.eventId ?? (await blockchainService.getEventId(listing.tokenId).catch(() => null));
          const eventDetails = eventMap[String(resolvedEventId)] || {};
          const effectiveEventId = resolvedEventId ?? eventDetails.eventId ?? null;
          if (String(effectiveEventId ?? '') !== String(eventId)) continue;

          const resaleCount = Number(listing.resaleCount || 0);
          const sellerRole = listing.sellerRole || (
            (listing.eventOrganizer || eventDetails.organizer) &&
            listing.seller &&
            String(listing.eventOrganizer || eventDetails.organizer).toLowerCase() === listing.seller.toLowerCase()
              ? 'organizer'
              : 'user'
          );
          const type = (sellerRole === 'organizer' || sellerRole === 'admin') && resaleCount === 0 ? 'official' : 'resale';
          if (type === 'official') summary.official += 1;
          if (type === 'resale') summary.resale += 1;
          summary.total += 1;
          const ask = Number(listing.price);
          if (Number.isFinite(ask)) {
            if (summary.lowestEth == null || ask < summary.lowestEth) summary.lowestEth = ask;
          }
        }

        if (!cancelled) setListingSummary({ loading: false, ...summary });
      } catch {
        if (!cancelled) setListingSummary({ loading: false, official: 0, resale: 0, total: 0, lowestEth: null });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [eventId, listingsTick]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await eventsAPI.getEventMessages(eventId);
        if (!cancelled) setBroadcasts(res?.broadcasts || []);
      } catch {
        if (!cancelled) setBroadcasts([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [eventId]);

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
    const eventDate = new Date(event.date);
    const isPastEvent = eventDate <= new Date();
    const subtitle = isPastEvent
      ? 'Past event destination'
      : listingSummary.total > 0
        ? `${listingSummary.total} live listing${listingSummary.total === 1 ? '' : 's'}`
        : 'Upcoming event destination';
    mergeChrome({
      title: event.name,
      subtitle,
      backFallback: '/marketplace/events',
      showBack: true,
      actions: eventHeaderActions,
    });
  }, [marketplaceContext, event, mergeChrome, eventHeaderActions, listingSummary.total]);

  const reloadEventFromApi = useCallback(async () => {
    try {
      const res = await eventsAPI.getEventById(eventId);
      const ev = res?.event ?? res;
      if (ev) setEvent(ev);
    } catch {
      /* no-op */
    }
  }, [eventId]);

  const handleConfirmCancelEvent = async () => {
    setCancelBusy(true);
    setCancelErr('');
    setCancelOk('');
    try {
      const r = await blockchainService.cancelEventOnChain(eventId);
      if (r.success) {
        setCancelOk(`Event updated. Tx: ${r.transactionHash}`);
        await reloadEventFromApi();
        setTimeout(() => {
          setCancelModalOpen(false);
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
  const eventImage = getEventImageUrlFromPayload(event);
  const isOrganizerViewer =
    user?.wallet && event?.organizer && user.wallet.toLowerCase() === event.organizer.toLowerCase();
  const canManageCancel = isAdmin || Boolean(isOrganizerViewer);
  const showCancelOnDetail =
    canManageCancel &&
    event.status === 'approved' &&
    event.chain &&
    event.chain.organizer &&
    event.chain.active === true &&
    event.lifecycle?.key !== 'cancelled' &&
    event.lifecycle?.key !== 'not_on_chain';
  const heldCount = holderTickets.items.length;
  const heldUsed = holderTickets.items.filter((t) => t.isUsed).length;
  const heldActive = heldCount - heldUsed;
  const cap = Number(event.maxTickets || 0);
  const mintedOnChain = getMintedTicketCount(event);
  const capacityDetail =
    isOrganizerViewer && mintedOnChain != null && cap ? `Minted ${mintedOnChain} / ${cap}` : cap ? `Up to ${cap} seats` : 'TBD';
  const hasRoyalty = event.royaltyBps != null && event.royaltyBps !== '' && !Number.isNaN(Number(event.royaltyBps));
  const trendSignal = listingSummary.total >= 10 ? 'Trending resale activity' : listingSummary.total > 0 ? 'Active market' : 'Pre-market';
  const demandSignal = listingSummary.lowestEth != null ? `From ${listingSummary.lowestEth} ETH` : 'No active resale listings';
  const primaryCta =
    listingSummary.official > 0
      ? { label: 'Buy Tickets', action: () => navigate(`/marketplace/browse/official/event/${event.eventId}`) }
      : listingSummary.resale > 0
        ? { label: 'View Listings', action: () => navigate(`/marketplace/browse/resale/event/${event.eventId}`) }
        : { label: 'Join Waitlist', action: () => navigate('/marketplace/browse') };

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
      <section className="card resale-discovery-panel" style={{ overflow: 'hidden', marginBottom: '1rem' }}>
        <div
          role="img"
          aria-label={event.name}
          style={{
            position: 'relative',
            minHeight: 300,
            background: `linear-gradient(135deg, hsl(${heroHue}, 42%, 28%) 0%, hsl(${(heroHue + 48) % 360}, 38%, 16%) 48%, #020617 100%)`,
          }}
        >
          <div style={{ position: 'absolute', inset: 0, zIndex: 0 }}>
            <EventCoverMedia
              imageUrl={eventImage}
              eventId={event.eventId}
              eventName={event.name}
              category={event.category}
              showVibeTag
              alt=""
            />
          </div>
          <div
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 1,
              background: 'linear-gradient(to top, rgba(2,6,23,0.88), rgba(2,6,23,0.25) 50%, rgba(2,6,23,0.18))',
            }}
          />
          <div style={{ position: 'absolute', top: 12, left: 12, zIndex: 2, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <span className="resale-chip">{event.lifecycle?.label || (isPast ? 'Past event' : 'Upcoming event')}</span>
            <span className="resale-chip">{trendSignal}</span>
          </div>
          <div style={{ position: 'absolute', bottom: 14, left: 14, right: 14, color: '#fff', zIndex: 2 }}>
            <h2 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 820, letterSpacing: '-0.02em' }}>{event.name}</h2>
            <p style={{ margin: '5px 0 0', color: '#dbeafe', fontSize: '0.85rem' }}>{demandSignal}</p>
            <div style={{ marginTop: 10, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {!isPast && (
                <button type="button" className="btn btn-primary" onClick={primaryCta.action}>
                  <ShoppingBag size={16} strokeWidth={1.8} style={{ marginRight: 6 }} />
                  {primaryCta.label}
                </button>
              )}
              <button type="button" className="btn btn-outline" onClick={() => navigate(`/tickets/event/${event.eventId}`)}>
                Open My Tickets
              </button>
              <button type="button" className="btn btn-outline" onClick={() => navigate(`/marketplace/browse?eventId=${event.eventId}`)}>
                View Listings
              </button>
            </div>
          </div>
        </div>
      </section>

      <div style={{ display: 'grid', gridTemplateColumns: '1.25fr 1fr', gap: 12, marginBottom: '1rem' }}>
        <section className="card" style={{ padding: '1rem 1.1rem' }}>
          <h4 style={{ margin: '0 0 0.6rem', fontSize: '1rem' }}>Event Overview</h4>
          <p style={{ margin: '0 0 0.75rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>{event.description}</p>
          <div className="event-details" style={{ marginBottom: 0 }}>
            <div className="detail-item">
              <div className="detail-label">Date & Time</div>
              <div className="detail-value">{eventDate.toLocaleString()}</div>
            </div>
            <div className="detail-item">
              <div className="detail-label">Venue</div>
              <div className="detail-value">{event.venue}</div>
            </div>
            <div className="detail-item">
              <div className="detail-label">From</div>
              <div className="detail-value price">{event.ticketPrice} ETH</div>
            </div>
            <div className="detail-item">
              <div className="detail-label">Capacity</div>
              <div className="detail-value">{capacityDetail}</div>
            </div>
            {hasRoyalty && (
              <div className="detail-item">
                <div className="detail-label">{isOrganizerViewer ? 'Your resale royalty' : 'Organizer royalty'}</div>
                <div className="detail-value">{formatRoyaltyPercentLabel(event.royaltyBps)}</div>
              </div>
            )}
            <div className="detail-item">
              <div className="detail-label">Resale price cap</div>
              <div className="detail-value">{formatEffectiveListingPriceCap(event.maxResalePrice)}</div>
            </div>
          </div>
          <details style={{ marginTop: 10, fontSize: '0.82rem', color: 'var(--text-tertiary)' }}>
            <summary style={{ cursor: 'pointer', fontWeight: 600, color: 'var(--text-secondary)' }}>Rules and details</summary>
            <p style={{ margin: '0.45rem 0 0', lineHeight: 1.55 }}>
              Resale cap: {event.maxResales > 0 ? formatMaxResalesAllowed(event.maxResales) : 'N/A'}. Seller prices can differ
              from face value, but community resale stays within organizer limits.
            </p>
          </details>
        </section>

        <section className="card" style={{ padding: '1rem 1.1rem' }}>
          <h4 style={{ margin: '0 0 0.6rem', fontSize: '1rem' }}>Marketplace Activity</h4>
          <div className="resale-discovery-grid">
            <div className="resale-discovery-card">
              <p>Live listings</p>
              <strong>{listingSummary.loading ? '…' : listingSummary.total}</strong>
              <span>{listingSummary.official} official · {listingSummary.resale} resale</span>
            </div>
            <div className="resale-discovery-card">
              <p>Demand</p>
              <strong>{trendSignal}</strong>
              <span>{demandSignal}</span>
            </div>
          </div>
          {!listingSummary.loading && listingSummary.total === 0 && (
            <div className="resale-discovery-card" style={{ marginTop: 10 }}>
              <p>Ticket availability</p>
              <strong>No active resale listings yet</strong>
              <span>Be the first collector to list tickets for this event.</span>
            </div>
          )}
          <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => navigate('/marketplace/activity')}>
              <TrendingUp size={14} strokeWidth={1.8} style={{ marginRight: 6 }} />
              Marketplace feed
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={hardRefresh}>
              <RefreshCw size={14} strokeWidth={1.8} style={{ marginRight: 6 }} />
              Refresh
            </button>
          </div>
        </section>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: '1rem' }}>
        <section className="card" style={{ padding: '0.9rem 1rem' }}>
          <h4 style={{ margin: '0 0 0.5rem', fontSize: '0.98rem' }}>Your Ownership</h4>
          {user?.wallet && !holderTickets.loading && heldCount > 0 ? (
            <>
              <p style={{ margin: '0 0 8px', color: 'var(--text-secondary)', fontSize: '0.86rem' }}>
                You own <strong>{heldCount}</strong> ticket{heldCount === 1 ? '' : 's'} · {heldActive} usable · {heldUsed} used
              </p>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate(`/tickets/event/${event.eventId}`)}>
                Open My Tickets
              </button>
            </>
          ) : (
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.86rem' }}>
              Connect wallet to view ownership for this event.
            </p>
          )}
        </section>

        <section className="card" style={{ padding: '0.9rem 1rem' }}>
          <h4 style={{ margin: '0 0 0.5rem', fontSize: '0.98rem' }}>Organizer Notes</h4>
          {broadcasts.length > 0 ? (
            <ul style={{ margin: 0, paddingLeft: '1.1rem', color: 'var(--text-secondary)' }}>
              {broadcasts.slice(0, 3).map((b) => (
                <li key={b._id} style={{ marginBottom: 6 }}>
                  <span style={{ fontSize: '0.76rem', opacity: 0.85 }}>
                    {b.createdAt ? new Date(b.createdAt).toLocaleString() : ''}
                  </span>
                  <div>{b.body}</div>
                </li>
              ))}
            </ul>
          ) : (
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.86rem' }}>No organizer announcements yet.</p>
          )}
        </section>
      </div>

      <section className="card" style={{ padding: '0.9rem 1rem', marginBottom: '1rem' }}>
        <h4 style={{ margin: '0 0 0.5rem', fontSize: '0.98rem' }}>Refunds / Status</h4>
        <EventLifecycleBanner lifecycle={event.lifecycle} status={event.status} eventId={event.eventId} />
        {event.refundPolicy?.compensationMessage && (
          <div className="bp-lifecycle-banner bp-lifecycle-banner--info" role="status" style={{ marginTop: '0.6rem' }}>
            <div>
              <strong>Organizer update</strong>
              <p className="bp-lifecycle-banner__sub">{event.refundPolicy.compensationMessage}</p>
            </div>
          </div>
        )}
        {(event.lifecycle?.key === 'cancelled' || event?.chain?.active === false) && (isOrganizerViewer || isAdmin) && (
          <div className="bp-lifecycle-banner bp-lifecycle-banner--info" role="status" style={{ marginTop: '0.6rem' }}>
            <div>
              <strong>Refund center ready</strong>
              <p className="bp-lifecycle-banner__sub">Review refund requests and holder communications in Organizer Hub.</p>
            </div>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate(`/organizer?tab=refunds&eventId=${event.eventId}`)}>
              Open refund tools
            </button>
          </div>
        )}
        {showCancelOnDetail && (
          <details style={{ marginTop: 8 }}>
            <summary style={{ cursor: 'pointer', fontWeight: 600, color: 'var(--danger-dark)' }}>Cancel event options</summary>
            <p style={{ margin: '8px 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              This ends ticket usage and active market activity for attendees.
            </p>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              style={{ borderColor: 'var(--danger-dark)', color: 'var(--danger-dark)' }}
              onClick={() => {
                setCancelErr('');
                setCancelOk('');
                setCancelModalOpen(true);
              }}
            >
              Review cancellation
            </button>
          </details>
        )}
      </section>

      {(event.lifecycle?.key === 'cancelled' || event?.chain?.active === false) && (canManageCancel || user?.wallet) && (
        <EventEscrowCleanupPanel
          eventId={event.eventId}
          canManage={canManageCancel}
          userWallet={user?.wallet}
          onCleanupComplete={() => {
            reloadEventFromApi();
            setListingsTick((t) => t + 1);
          }}
        />
      )}

      <section className="card" style={{ padding: '0.9rem 1rem', marginBottom: '1rem' }}>
        <h4 style={{ margin: '0 0 0.5rem', fontSize: '0.98rem' }}>Related Activity</h4>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => navigate('/marketplace/activity')}>
            <Sparkles size={14} strokeWidth={1.8} style={{ marginRight: 6 }} />
            Live marketplace feed
          </button>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => navigate('/marketplace/events')}>
            <Users size={14} strokeWidth={1.8} style={{ marginRight: 6 }} />
            Explore more events
          </button>
        </div>
      </section>

      <CancelEventConfirmModal
        open={cancelModalOpen}
        onClose={() => {
          if (!cancelBusy) setCancelModalOpen(false);
        }}
        eventName={event.name}
        eventId={event.eventId}
        onConfirm={handleConfirmCancelEvent}
        busy={cancelBusy}
        error={cancelErr}
        success={cancelOk}
        chainHint={
          isAdmin && user?.wallet?.toLowerCase() !== event.organizer?.toLowerCase()
            ? 'Admin wallet must have event-management permission. Use organizer wallet if needed.'
            : ''
        }
      />
    </motion.div>
  );
};

export default EventDetailPage;
