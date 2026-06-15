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
  Ticket,
  TrendingUp,
  Sparkles,
  Users,
  MapPin,
  CalendarDays,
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
import './EventDetailPage.css';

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
    const subtitle = listingSummary.loading
      ? 'Syncing marketplace…'
      : isPastEvent
        ? listingSummary.total > 0
          ? `Past event · ${listingSummary.total} live listing${listingSummary.total === 1 ? '' : 's'}`
          : 'Past event · browse memories or listings'
        : listingSummary.total > 0
          ? `${listingSummary.total} live listing${listingSummary.total === 1 ? '' : 's'} · ${listingSummary.official} official · ${listingSummary.resale} resale`
          : 'Upcoming · listings update as inventory goes live';
    mergeChrome({
      title: event.name,
      subtitle,
      backFallback: '/marketplace/events',
      showBack: true,
      actions: eventHeaderActions,
    });
  }, [
    marketplaceContext,
    event,
    mergeChrome,
    eventHeaderActions,
    listingSummary.total,
    listingSummary.loading,
    listingSummary.official,
    listingSummary.resale,
  ]);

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
  const demandSignal =
    listingSummary.lowestEth != null
      ? `Lowest ask ${listingSummary.lowestEth} ETH`
      : listingSummary.total > 0
        ? 'Live asks on marketplace'
        : 'No public asks yet';
  const confidenceLine = listingSummary.loading
    ? 'Checking marketplace…'
    : listingSummary.total > 0
      ? `${listingSummary.total} live listing${listingSummary.total === 1 ? '' : 's'} · ${listingSummary.official} official · ${listingSummary.resale} resale`
      : 'No active listings for this event right now';

  const primaryCta = (() => {
    if (isPast) {
      if (listingSummary.total > 0) {
        return {
          label: 'Shop listings',
          action: () => navigate(`/marketplace/browse?eventId=${event.eventId}`),
        };
      }
      return {
        label: 'Past memories',
        action: () => navigate(`/marketplace/browse/memories/event/${event.eventId}`),
      };
    }
    if (listingSummary.official > 0) {
      return {
        label: 'Buy tickets',
        action: () => navigate(`/marketplace/browse/official/event/${event.eventId}`),
      };
    }
    if (listingSummary.resale > 0) {
      return {
        label: 'View resale',
        action: () => navigate(`/marketplace/browse/resale/event/${event.eventId}`),
      };
    }
    return {
      label: 'Browse marketplace',
      action: () => navigate(`/marketplace/browse?eventId=${event.eventId}`),
    };
  })();

  const primaryIsListingFocus =
    primaryCta.label === 'Shop listings' || primaryCta.label === 'View resale' || primaryCta.label === 'Browse marketplace';

  return (
    <motion.div
      className="edp-root"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
    >
      <section
        className="edp-hero"
        role="img"
        aria-label={event.name}
        style={{
          background: `linear-gradient(135deg, hsl(${heroHue}, 42%, 28%) 0%, hsl(${(heroHue + 48) % 360}, 38%, 16%) 48%, #020617 100%)`,
        }}
      >
        <div className="edp-hero__bg">
          <EventCoverMedia
            dnaEvent={event}
            imageUrl={eventImage}
            eventId={event.eventId}
            eventName={event.name}
            category={event.category}
            showVibeTag
            alt=""
          />
        </div>
        <div className="edp-hero__tint" aria-hidden />
        <div className="edp-hero__top">
          <span className="edp-hero__chip">{event.lifecycle?.label || (isPast ? 'Past event' : 'Upcoming event')}</span>
          <span className={`edp-hero__chip ${listingSummary.total > 0 ? 'edp-hero__chip--pulse' : ''}`}>{trendSignal}</span>
        </div>
        <div className="edp-hero__bottom">
          <h1 className="edp-hero__title">{event.name}</h1>
          <p className="edp-hero__meta">
            <span>
              <CalendarDays size={15} strokeWidth={1.75} aria-hidden />
              {eventDate.toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
            </span>
            <span>
              <MapPin size={15} strokeWidth={1.75} aria-hidden />
              {event.venue}
            </span>
          </p>
          <p className="edp-hero__confidence">{demandSignal}</p>
          <p className="edp-hero__confidence" style={{ marginTop: '0.35rem', opacity: 0.92 }}>
            {confidenceLine}
          </p>
          <div className="edp-hero__actions">
            <button type="button" className="btn btn-primary edp-cta-primary" onClick={primaryCta.action}>
              {primaryCta.label === 'Buy tickets' ? (
                <ShoppingBag size={17} strokeWidth={1.8} style={{ marginRight: 8 }} aria-hidden />
              ) : (
                <Ticket size={17} strokeWidth={1.8} style={{ marginRight: 8 }} aria-hidden />
              )}
              {primaryCta.label}
            </button>
            <button
              type="button"
              className="btn btn-outline edp-cta-secondary"
              onClick={() => {
                if (!user) {
                  navigate(`/connect?from=/tickets/event/${event.eventId}`);
                } else {
                  navigate(`/tickets/event/${event.eventId}`);
                }
              }}
            >
              My tickets
            </button>
            {!primaryIsListingFocus && (
              <button
                type="button"
                className="btn btn-outline edp-cta-secondary"
                onClick={() => navigate(`/marketplace/browse?eventId=${event.eventId}`)}
              >
                All listings for event
              </button>
            )}
            {listingSummary.official > 0 && primaryCta.label !== 'Buy tickets' && (
              <button
                type="button"
                className="btn edp-cta-ghost"
                onClick={() => navigate(`/marketplace/browse/official/event/${event.eventId}`)}
              >
                Official inventory
              </button>
            )}
            {listingSummary.resale > 0 && primaryCta.label !== 'View resale' && (
              <button
                type="button"
                className="btn edp-cta-ghost"
                onClick={() => navigate(`/marketplace/browse/resale/event/${event.eventId}`)}
              >
                Community resale
              </button>
            )}
          </div>
        </div>
      </section>

      <div className="edp-grid edp-grid--split">
        <section className="edp-section">
          <p className="edp-section__head">Experience</p>
          <h2 className="edp-section__title">Event overview</h2>
          <p className="edp-section__lead">{event.description}</p>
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
            <summary style={{ cursor: 'pointer', fontWeight: 600, color: 'var(--text-secondary)' }}>Pricing and resale rules</summary>
            <p style={{ margin: '0.45rem 0 0', lineHeight: 1.55 }}>
              Resale cap: {event.maxResales > 0 ? formatMaxResalesAllowed(event.maxResales) : 'N/A'}. Seller prices can differ
              from face value, but community resale stays within organizer limits.
            </p>
          </details>
        </section>

        <section className="edp-section">
          <p className="edp-section__head">Marketplace</p>
          <h2 className="edp-section__title">Activity &amp; availability</h2>
          <div className="edp-activity-grid">
            <div className="resale-discovery-card">
              <p>Live listings</p>
              <strong>{listingSummary.loading ? '…' : listingSummary.total}</strong>
              <span>{listingSummary.official} official · {listingSummary.resale} resale</span>
            </div>
            <div className="resale-discovery-card">
              <p>Market signal</p>
              <strong>{trendSignal}</strong>
              <span>{demandSignal}</span>
            </div>
          </div>
          {!listingSummary.loading && listingSummary.total === 0 && (
            <div className="edp-empty-market">
              <strong>No active listings yet</strong>
              <span>Be the first collector to list tickets for this event — or check back as inventory updates.</span>
            </div>
          )}
          <div className="edp-foot">
            <button type="button" className="btn btn-outline btn-sm" onClick={() => navigate('/marketplace/activity')}>
              <TrendingUp size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden />
              Live feed
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={hardRefresh}>
              <RefreshCw size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden />
              Refresh
            </button>
          </div>
        </section>
      </div>

      <div className="edp-grid edp-grid--pair">
        <section className="edp-section">
          <p className="edp-section__head">Wallet</p>
          <h2 className="edp-section__title">Your ownership</h2>
          {user?.wallet && holderTickets.loading ? (
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.86rem' }}>Loading your tickets…</p>
          ) : user?.wallet && heldCount > 0 ? (
            <>
              <p style={{ margin: '0 0 8px', color: 'var(--text-secondary)', fontSize: '0.86rem' }}>
                You hold <strong>{heldCount}</strong> ticket{heldCount === 1 ? '' : 's'} · {heldActive} usable · {heldUsed} used
              </p>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  if (!user) {
                    navigate(`/connect?from=/tickets/event/${event.eventId}`);
                  } else {
                    navigate(`/tickets/event/${event.eventId}`);
                  }
                }}
              >
                Open my tickets
              </button>
            </>
          ) : user?.wallet ? (
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.86rem' }}>
              No tickets for this event in your wallet yet.
            </p>
          ) : (
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.86rem' }}>
              Connect your wallet to see tickets you own for this event.
            </p>
          )}
        </section>

        <section className="edp-section">
          <p className="edp-section__head">Host</p>
          <h2 className="edp-section__title">Organizer notes</h2>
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

      <section className="edp-section">
        <p className="edp-section__head">Trust</p>
        <h2 className="edp-section__title">Refunds &amp; status</h2>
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

      <section className="edp-section">
        <p className="edp-section__head">Continue</p>
        <h2 className="edp-section__title">Related activity</h2>
        <div className="edp-foot">
          <button type="button" className="btn btn-outline btn-sm" onClick={() => navigate('/marketplace/activity')}>
            <Sparkles size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden />
            Marketplace feed
          </button>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => navigate('/marketplace/events')}>
            <Users size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden />
            More events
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
