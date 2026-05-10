import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useMarketplaceChrome } from '../hooks/useMarketplaceChrome.js';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { eventsAPI, marketplaceAPI, ticketsAPI } from '../services/api.js';
import blockchainService from '../services/blockchain.js';
import { useAuth } from '../contexts/AuthContext';
import { ShoppingBag, RefreshCw, ArrowRight, ShieldCheck, Ban, Ticket } from 'lucide-react';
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
        const [listingsRes, eventsRes] = await Promise.all([
          marketplaceAPI.getListings(true),
          eventsAPI.getEvents(),
        ]);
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
            const ask = Number(listing.price);
            if (Number.isFinite(ask)) {
              if (summary.lowestEth == null || ask < summary.lowestEth) summary.lowestEth = ask;
            }
          }
        }

        if (!cancelled) {
          setListingSummary({ loading: false, ...summary });
        }
      } catch {
        if (!cancelled) {
          setListingSummary({ loading: false, official: 0, resale: 0, total: 0, lowestEth: null });
        }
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
    const isOrg =
      user?.wallet &&
      event?.organizer &&
      user.wallet.toLowerCase() === String(event.organizer).toLowerCase();
    const cap = Number(event.maxTickets || 0);
    const minted = getMintedTicketCount(event);

    let subtitle = `${isPastEvent ? 'Past event' : 'Upcoming'} · Ref. ${event.eventId}`;
    if (isOrg) {
      subtitle =
        minted != null && cap
          ? `Your event · Minted ${minted} / ${cap}`
          : `Your event · Up to ${cap || '—'} seats`;
    } else if (!listingSummary.loading && listingSummary.total > 0) {
      const low =
        listingSummary.lowestEth != null && Number.isFinite(Number(listingSummary.lowestEth))
          ? `${listingSummary.lowestEth} ETH`
          : null;
      subtitle = low
        ? `${listingSummary.total} listing${listingSummary.total === 1 ? '' : 's'} · from ${low}`
        : `${listingSummary.total} active listing${listingSummary.total === 1 ? '' : 's'}`;
    } else if (user?.wallet && holderTickets.items.length > 0) {
      const n = holderTickets.items.length;
      subtitle = `${isPastEvent ? 'Past event' : 'Upcoming'} · You hold ${n} ticket${n === 1 ? '' : 's'}`;
    }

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
    user?.wallet,
    listingSummary.loading,
    listingSummary.total,
    listingSummary.lowestEth,
    holderTickets.items,
  ]);

  const formatOrganizer = (address) =>
    address ? `${String(address).slice(0, 10)}…${String(address).slice(-8)}` : null;

  const reloadEventFromApi = useCallback(async () => {
    try {
      const res = await eventsAPI.getEventById(eventId);
      const ev = res?.event ?? res;
      if (ev) setEvent(ev);
    } catch {
      /* keep existing */
    }
  }, [eventId]);

  const handleConfirmCancelEvent = async () => {
    setCancelBusy(true);
    setCancelErr('');
    setCancelOk('');
    try {
      const r = await blockchainService.cancelEventOnChain(eventId);
      if (r.success) {
        setCancelOk(`Cancelled on-chain. Tx: ${r.transactionHash}`);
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

  const isOrganizerViewer =
    user?.wallet && event?.organizer && user.wallet.toLowerCase() === event.organizer.toLowerCase();

  const cap = Number(event.maxTickets || 0);
  const mintedOnChain = getMintedTicketCount(event);
  const capacityLabel = isOrganizerViewer ? 'Capacity & minting' : 'Admission capacity';
  const capacityDetail = (() => {
    if (isOrganizerViewer && mintedOnChain != null && cap) {
      return `Minted: ${mintedOnChain} / ${cap}`;
    }
    if (cap) return `Up to ${cap} seats`;
    return 'To be confirmed';
  })();
  const hasRoyalty = event.royaltyBps != null && event.royaltyBps !== '' && !Number.isNaN(Number(event.royaltyBps));

  const heldCount = holderTickets.items.length;
  const heldUsed = holderTickets.items.filter((t) => t.isUsed).length;
  const heldActive = heldCount - heldUsed;

  const canManageCancel = isAdmin || Boolean(isOrganizerViewer);
  const showCancelOnDetail =
    canManageCancel &&
    event.status === 'approved' &&
    event.chain &&
    event.chain.organizer &&
    event.chain.active === true &&
    event.lifecycle?.key !== 'cancelled' &&
    event.lifecycle?.key !== 'not_on_chain';

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
      <EventLifecycleBanner lifecycle={event.lifecycle} status={event.status} eventId={event.eventId} />
      {event.refundPolicy?.compensationMessage && (
        <div className="bp-lifecycle-banner bp-lifecycle-banner--info" role="status" style={{ marginBottom: '0.75rem' }}>
          <div>
            <strong>Organizer note</strong>
            <p className="bp-lifecycle-banner__sub">{event.refundPolicy.compensationMessage}</p>
          </div>
        </div>
      )}
      {event.organizerVerified && (
        <div className="bp-lifecycle-banner bp-lifecycle-banner--ok" role="status" style={{ marginBottom: '0.75rem' }}>
          <ShieldCheck size={18} strokeWidth={1.8} aria-hidden />
          <div>
            <strong>Verified organizer</strong>
            <p className="bp-lifecycle-banner__sub">This organizer is marked as verified on the platform.</p>
          </div>
        </div>
      )}
      {user?.wallet && !holderTickets.loading && heldCount > 0 && (
        <div
          className="bp-lifecycle-banner bp-lifecycle-banner--ok"
          role="status"
          style={{ marginBottom: '0.75rem', display: 'flex', alignItems: 'flex-start', gap: 12 }}
        >
          <Ticket size={20} strokeWidth={1.8} aria-hidden style={{ flexShrink: 0, marginTop: 2 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <strong>
              You hold {heldCount} ticket{heldCount === 1 ? '' : 's'} for this event
            </strong>
            <p className="bp-lifecycle-banner__sub" style={{ marginBottom: 10 }}>
              {heldActive > 0 && heldUsed > 0 && `${heldActive} usable · ${heldUsed} already used. `}
              {heldActive > 0 && heldUsed === 0 && `${heldActive} usable pass${heldActive === 1 ? '' : 'es'}. `}
              {heldActive === 0 && heldUsed > 0 && `All ${heldUsed} pass${heldUsed === 1 ? '' : 'es'} have been used. `}
              Manage passes, resale, and refunds from your ticket collection.
            </p>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => navigate(`/tickets/event/${event.eventId}`)}
            >
              Open my tickets for this event
            </button>
          </div>
        </div>
      )}
      {(event.lifecycle?.key === 'cancelled' || event?.chain?.active === false) &&
        (canManageCancel || user?.wallet) && (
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

      {(event.lifecycle?.key === 'cancelled' || event?.chain?.active === false) &&
        (isOrganizerViewer || isAdmin) && (
          <div className="card" style={{ marginBottom: '1rem', padding: '0.85rem 1rem' }}>
            <h4 style={{ margin: '0 0 0.5rem', fontSize: '1rem' }}>Refund queue &amp; holder messaging</h4>
            <p style={{ margin: '0 0 10px', fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              Approve refund requests, log payouts, export CSV, and notify ticket holders from the Organizer Hub (same
              tools as before, grouped with your other organizer workflows).
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => navigate(`/organizer?tab=refunds&eventId=${event.eventId}`)}
            >
              Open refund tools in Organizer Hub
            </button>
          </div>
        )}

      {showCancelOnDetail && (
        <div
          className="card"
          style={{
            marginBottom: '1rem',
            padding: '0.85rem 1rem',
            borderColor: 'rgba(185, 28, 28, 0.4)',
            background: 'rgba(239, 68, 68, 0.06)',
          }}
        >
          <strong style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <Ban size={18} strokeWidth={1.8} aria-hidden />
            Cancel event (on-chain)
          </strong>
          <p style={{ margin: '0 0 10px', fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            Irreversible for attendees and tickets. Review the confirmation dialog before signing.
          </p>
          <button
            type="button"
            className="btn btn-outline"
            style={{ borderColor: 'var(--danger-dark)', color: 'var(--danger-dark)' }}
            onClick={() => {
              setCancelErr('');
              setCancelOk('');
              setCancelModalOpen(true);
            }}
          >
            Open cancel confirmation…
          </button>
        </div>
      )}
      {broadcasts.length > 0 && (
        <div className="card" style={{ marginBottom: '1rem', padding: '0.85rem 1rem' }}>
          <h4 style={{ margin: '0 0 0.5rem', fontSize: '1rem' }}>Updates from organizer</h4>
          <ul style={{ margin: 0, paddingLeft: '1.1rem', color: 'var(--text-secondary)' }}>
            {broadcasts.map((b) => (
              <li key={b._id} style={{ marginBottom: 6 }}>
                <span style={{ fontSize: '0.8rem', opacity: 0.85 }}>
                  {b.createdAt ? new Date(b.createdAt).toLocaleString() : ''}
                </span>
                <div>{b.body}</div>
              </li>
            ))}
          </ul>
        </div>
      )}
      {!marketplaceContext && (
        <div className="page-header">
          <div>
            <h2>{event.name}</h2>
            <p className="page-subtitle" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="status-dot connected" />
              {isOrganizerViewer
                ? mintedOnChain != null && cap
                  ? `Your event · Minted ${mintedOnChain} / ${cap}`
                  : `Your event · Ref. ${event.eventId}`
                : !listingSummary.loading && listingSummary.total > 0
                  ? listingSummary.lowestEth != null
                    ? `${listingSummary.total} listings · from ${listingSummary.lowestEth} ETH`
                    : `${listingSummary.total} active listings`
                  : user?.wallet && heldCount > 0
                    ? `${isPast ? 'Past event' : 'Upcoming'} · You hold ${heldCount} ticket${heldCount === 1 ? '' : 's'}`
                    : `${isPast ? 'Past event' : 'Upcoming'} · Ref. ${event.eventId}`}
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
        <div
          role="img"
          aria-label={event.name}
          style={{
            position: 'relative',
            minHeight: 280,
            background: `linear-gradient(135deg, hsl(${heroHue}, 42%, 28%) 0%, hsl(${(heroHue + 48) % 360}, 38%, 16%) 48%, #020617 100%)`,
          }}
        >
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: 'linear-gradient(to top, rgba(2,6,23,0.85), rgba(2,6,23,0.15))',
            }}
          />
          <div style={{ position: 'absolute', top: 12, left: 12, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <span className="resale-chip">BlockPass event</span>
            {isPast && <span className="resale-chip neutral">Archive</span>}
          </div>
          <div style={{ position: 'absolute', bottom: 14, left: 14, right: 14, color: '#fff' }}>
            <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800 }}>{event.name}</h3>
            <p style={{ margin: '4px 0 0', color: '#cbd5e1', fontSize: '0.85rem' }}>
              {isOrganizerViewer
                ? mintedOnChain != null && cap
                  ? `Your drop · Minted ${mintedOnChain} / ${cap}`
                  : `Your drop · Up to ${cap || '—'} seats`
                : !listingSummary.loading && listingSummary.total > 0
                  ? listingSummary.lowestEth != null
                    ? `${listingSummary.total} listings · from ${listingSummary.lowestEth} ETH`
                    : `${listingSummary.total} active listings`
                  : user?.wallet && heldCount > 0
                    ? `${isPast ? 'Past event' : 'Upcoming'} · You hold ${heldCount} ticket${heldCount === 1 ? '' : 's'}`
                    : `${isPast ? 'Past event' : 'Upcoming'} · Ref. ${event.eventId}`}
            </p>
          </div>
        </div>

        <div style={{ padding: '1rem 1.1rem 1.1rem' }}>
          <p style={{ margin: '0 0 0.75rem', color: 'var(--text-tertiary)', lineHeight: 1.6 }}>{event.description}</p>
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
              <div className="detail-label">Original ticket price (face value)</div>
              <div className="detail-value price">{event.ticketPrice} ETH</div>
            </div>
            <div className="detail-item">
              <div className="detail-label">{capacityLabel}</div>
              <div className="detail-value">{capacityDetail}</div>
            </div>
            {user?.wallet && !holderTickets.loading && heldCount > 0 && (
              <div className="detail-item">
                <div className="detail-label">Your tickets</div>
                <div className="detail-value">
                  You own {heldCount} ticket{heldCount === 1 ? '' : 's'}
                  {heldActive > 0 && heldUsed > 0 ? ` · ${heldActive} usable` : heldUsed === heldCount ? ' · All used' : ''}
                </div>
              </div>
            )}
            {hasRoyalty && (
              <div className="detail-item">
                <div className="detail-label">
                  {isOrganizerViewer ? 'Your resale royalty (secondary)' : 'Organizer resale royalty'}
                </div>
                <div className="detail-value">{formatRoyaltyPercentLabel(event.royaltyBps)}</div>
              </div>
            )}
            <div className="detail-item">
              <div className="detail-label">Organizer listing price ceiling</div>
              <div className="detail-value">{formatEffectiveListingPriceCap(event.maxResalePrice)}</div>
            </div>
            <div className="detail-item">
              <div className="detail-label">Resale cap (per ticket, mint rule)</div>
              <div className="detail-value">
                {event.maxResales > 0 ? formatMaxResalesAllowed(event.maxResales) : 'N/A'}
              </div>
            </div>
          </div>

          <p style={{ margin: '0 0 0', fontSize: '0.82rem', color: 'var(--text-tertiary)', lineHeight: 1.55 }}>
            Marketplace <strong>listing asks</strong> are set by sellers and can differ from face value. Community resale prices
            must stay within the organizer ceiling above. The resale cap limits how many completed secondary sales each NFT can
            go through, not how often a seller may edit an active listing.
          </p>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontWeight: 700 }}>
              {listingSummary.loading
                ? 'Checking available listings for this event...'
                : listingSummary.total > 0
                  ? `${listingSummary.total} active listing${listingSummary.total === 1 ? '' : 's'} (${listingSummary.official} official, ${listingSummary.resale} resale)${listingSummary.lowestEth != null ? ` · lowest ask ${listingSummary.lowestEth} ETH` : ''}. Prefer official inventory when available.`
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
            <span style={{ color: 'var(--text-muted)', alignSelf: 'center' }}>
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
        <p style={{ color: 'var(--text-muted)' }}>This event has ended — resale browsing may still show historical listings.</p>
      )}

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
            ? 'You are signed in as a platform admin. This transaction only succeeds if your wallet has DEFAULT_ADMIN_ROLE on the NFT contract (or connect as the event organizer).'
            : ''
        }
      />
    </motion.div>
  );
};

export default EventDetailPage;
