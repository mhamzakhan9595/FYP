import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { marketplaceAPI, eventsAPI } from '../../services/api.js';
import { useMarketplaceChrome } from '../../hooks/useMarketplaceChrome.js';
import { ArrowRight, RefreshCw, Radio, Tag, ShieldCheck, Calendar, TrendingUp, Ticket } from 'lucide-react';
import '../../AvailableEvents.css';
import '../../Common.css';
import '../../TicketDesignSystem.css';
import './MarketplaceHub.css';
import './MarketplaceFeed.css';
import EventCoverMedia from '../ui/EventCoverMedia.jsx';
import { getEventImageUrlFromPayload, getEventCoverHue } from '../../utils/eventCoverArt.js';
import {
  computeEventLifecycleVariant,
  getLifecycleVariantMeta,
} from '../../utils/eventCardPresentation.js';

const FEED_LIMIT = 40;
const MS_DAY = 86400000;

function formatEth(price) {
  const n = parseFloat(price || 0);
  if (!Number.isFinite(n)) return null;
  return `${n.toFixed(4)} ETH`;
}

function parseMs(iso) {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  return Number.isNaN(t) ? null : t;
}

function relativeListedPhrase(iso) {
  const then = parseMs(iso);
  if (then == null) return 'Recently listed';
  const diffMs = Date.now() - then;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function classifyListing(listing, eventOrganizer) {
  const organizer = (listing.organizerLabel || eventOrganizer || '').toLowerCase();
  const seller = (listing.seller || '').toLowerCase();
  const resaleCount = Number(listing.resaleCount ?? 0);
  if (organizer && seller && organizer === seller && resaleCount === 0) return 'official';
  return 'resale';
}

function feedEventIdentityKey(l) {
  if (l.eventId != null && String(l.eventId).trim() !== '') return `id:${String(l.eventId)}`;
  const n = l.eventName && String(l.eventName).trim();
  if (n) return `name:${n.toLowerCase()}`;
  return `tok:${l.tokenId}`;
}

function trendingIdentityKeys(listings, minCount = 2) {
  const counts = new Map();
  for (const x of listings) {
    const k = feedEventIdentityKey(x);
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  return new Set([...counts.entries()].filter(([, n]) => n >= minCount).map(([k]) => k));
}

function listingLooksUpdated(l) {
  const c = parseMs(l.createdAt);
  const u = parseMs(l.updatedAt);
  if (c == null || u == null) return false;
  return u - c > 120000;
}

function ageHoursSince(iso) {
  const t = parseMs(iso);
  if (t == null) return null;
  return (Date.now() - t) / 3600000;
}

function deriveHeadline(l, kind, updatedListing, ageH) {
  if (updatedListing) {
    return { headline: 'Listing updated', detail: 'Price or listing details changed recently' };
  }
  if (kind === 'official') {
    if (ageH != null && ageH < 48) {
      return { headline: 'Official inventory added', detail: 'Organizer-listed tickets on the marketplace' };
    }
    return { headline: 'Verified organizer inventory', detail: 'Primary inventory from the event host' };
  }
  const rc = Number(l.resaleCount ?? 0);
  if (rc > 0) {
    return {
      headline: 'Community resale',
      detail: 'Ticket has traded before — secondary marketplace inventory',
    };
  }
  return {
    headline: 'New community listing',
    detail: 'Fresh resale from a ticket holder',
  };
}

function faceValueLine(listEth, ticketPriceStr) {
  const face = parseFloat(ticketPriceStr);
  const list = parseFloat(listEth);
  if (!Number.isFinite(face) || face <= 0 || !Number.isFinite(list)) return null;
  const pct = ((list - face) / face) * 100;
  if (Math.abs(pct) < 4) return 'Priced near face value';
  if (pct > 0) return `Above face · +${pct.toFixed(0)}% vs organizer price`;
  return `Below face · ${pct.toFixed(0)}% vs organizer price`;
}

function supplyContextLine(ev) {
  const max = Number(ev?.maxTickets || 0);
  const raw = ev?.lifecycle?.ticketsMinted ?? ev?.chain?.ticketsMinted;
  const minted = raw != null && raw !== '' ? Number(raw) : NaN;
  if (!max || !Number.isFinite(minted) || minted < 0) return null;
  const ratio = minted / max;
  if (ratio >= 0.92) return 'Nearly sold out on primary — resale may be your route in';
  if (ratio >= 0.72) return 'Strong demand · primary supply tightening';
  return null;
}

export default function MarketplaceActivity() {
  const navigate = useNavigate();
  const { mergeChrome } = useMarketplaceChrome();
  const [listings, setListings] = useState([]);
  const [totalLive, setTotalLive] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const now = useMemo(() => new Date(), []);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const [lr, er] = await Promise.all([
        marketplaceAPI.getListings(true),
        eventsAPI.getEvents(),
      ]);
      const eventMap = {};
      (er.events || []).forEach((e) => {
        eventMap[String(e.eventId)] = e;
      });
      const raw = lr.listings || [];
      setTotalLive(raw.length);

      const merged = raw.map((listing) => {
        const eid = listing.eventId != null ? String(listing.eventId) : null;
        const ev = eid ? eventMap[eid] : null;
        const eventOrganizer = ev?.organizer || listing.organizer || listing.organizerLabel || '';
        const kind = classifyListing(
          { ...listing, organizerLabel: listing.organizerLabel || eventOrganizer },
          eventOrganizer
        );
        return {
          ...listing,
          eventName: listing.eventName || ev?.name || null,
          eventVenue: listing.eventVenue || ev?.venue || null,
          eventDate: listing.eventDate || ev?.date || null,
          eventOrganizer,
          coverImageUrl: getEventImageUrlFromPayload(ev || listing),
          listingKind: kind,
          eventRef: ev || null,
        };
      });
      merged.sort((a, b) => {
        const tb = parseMs(b.createdAt || b.listedAt) || 0;
        const ta = parseMs(a.createdAt || a.listedAt) || 0;
        return tb - ta;
      });
      setListings(merged.slice(0, FEED_LIMIT));
    } catch (e) {
      console.error(e);
      setError('We couldn’t refresh the marketplace feed. Try again in a moment.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const trendingKeys = useMemo(() => trendingIdentityKeys(listings, 2), [listings]);

  const metrics = useMemo(() => {
    const prices = listings.map((l) => parseFloat(l.price)).filter((n) => Number.isFinite(n) && n > 0);
    const hi = prices.length ? Math.max(...prices) : null;
    const since = Date.now() - MS_DAY;
    const fresh24 = listings.filter((l) => {
      const t = parseMs(l.createdAt || l.listedAt);
      return t != null && t >= since;
    }).length;
    const uniqueEvents = new Set(listings.map(feedEventIdentityKey)).size;
    const officialN = listings.filter((l) => l.listingKind === 'official').length;
    return {
      totalLive,
      pulseEvents: uniqueEvents,
      hi,
      fresh24,
      officialN,
      resaleN: listings.length - officialN,
    };
  }, [listings, totalLive]);

  const headerActions = useMemo(
    () => (
      <>
        <button type="button" className="btn btn-outline btn-compact" onClick={load} disabled={loading}>
          <RefreshCw size={14} strokeWidth={1.8} aria-hidden />
          Refresh
        </button>
        <button
          type="button"
          className="btn btn-primary btn-compact"
          onClick={() => navigate('/marketplace/browse')}
        >
          Browse marketplace <ArrowRight size={16} strokeWidth={1.8} aria-hidden />
        </button>
      </>
    ),
    [load, loading, navigate]
  );

  useEffect(() => {
    mergeChrome({
      title: 'Marketplace Feed',
      subtitle: 'Live marketplace activity across official inventory and community resale.',
      backFallback: '/marketplace',
      showBack: false,
      actions: headerActions,
    });
  }, [mergeChrome, headerActions]);

  const goToListing = (listing) => {
    const tid = String(listing.tokenId);
    const eid = listing.eventId != null ? String(listing.eventId) : '';
    const kind = listing.listingKind;
    if (kind === 'official' && eid) {
      navigate(`/marketplace/browse/official/event/${eid}?tokenId=${encodeURIComponent(tid)}`);
      return;
    }
    if (kind === 'resale' && eid) {
      navigate(`/marketplace/browse/resale/event/${eid}?tokenId=${encodeURIComponent(tid)}`);
      return;
    }
    const q = new URLSearchParams();
    if (eid) q.set('eventId', eid);
    q.set('tokenId', tid);
    navigate(`/marketplace/browse?${q.toString()}`);
  };

  const metricBlocks = useMemo(() => {
    const blocks = [
      {
        key: 'live',
        label: 'Live listings',
        value: String(metrics.totalLive),
        helper: 'Verified inventory on the marketplace',
      },
      {
        key: 'slice',
        label: 'This feed',
        value: String(listings.length),
        helper: 'Newest listings in view',
      },
      {
        key: 'events',
        label: 'Events represented',
        value: String(metrics.pulseEvents),
        helper: 'Unique drops in this snapshot',
      },
    ];
    if (listings.length > 0) {
      blocks.push({
        key: 'mix',
        label: 'Inventory mix',
        value: `${metrics.officialN} official · ${metrics.resaleN} resale`,
        helper: 'How this slice splits',
      });
    }
    if (metrics.fresh24 > 0) {
      blocks.push({
        key: 'fresh',
        label: 'New (24h)',
        value: String(metrics.fresh24),
        helper: 'Fresh listings in the last day',
      });
    }
    if (metrics.hi != null && listings.length > 0) {
      blocks.push({
        key: 'top',
        label: 'Top ask (feed)',
        value: formatEth(metrics.hi),
        helper: 'Highest price among items shown',
      });
    }
    return blocks;
  }, [metrics, listings.length]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="browse-listings-page ticket-ui mp-feed-root"
    >
      {error && <div className="error-message">{error}</div>}

      <div className="mp-feed-page-intro">
        <p className="mp-feed-intro-copy">
          Discover what is moving across BlockPass — official drops and holder resale in one event-first stream.
          Each row links into checkout when you are ready.
        </p>
      </div>

      {loading ? (
        <div className="mp-feed-skeleton-list" aria-busy="true" aria-label="Loading marketplace feed">
          {[1, 2, 3, 4].map((k) => (
            <div key={k} className="mp-feed-skeleton-card">
              <div className="mp-feed-skeleton-media" />
              <div className="mp-feed-skeleton-lines">
                <div className="mp-feed-skeleton-line" />
                <div className="mp-feed-skeleton-line" />
                <div className="mp-feed-skeleton-line" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <>
          <section className="mp-feed-metrics" aria-label="Marketplace pulse">
            {metricBlocks.map((m) => (
              <div key={m.key} className={`mp-feed-metric${m.key === 'fresh' ? ' mp-feed-metric--pulse' : ''}`}>
                <label>{m.label}</label>
                <strong>{m.value}</strong>
                <span>{m.helper}</span>
              </div>
            ))}
          </section>

          {listings.length === 0 ? (
            <div className="mp-feed-empty">
              <Radio size={40} strokeWidth={1.6} aria-hidden style={{ color: 'var(--primary-500)' }} />
              <h3>Quiet marketplace moment</h3>
              <p>No listings to show yet. Browse tickets to explore official and resale inventory as it appears.</p>
              <div style={{ marginTop: '1.25rem', display: 'flex', gap: '0.5rem', justifyContent: 'center', flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-primary btn-compact" onClick={() => navigate('/marketplace/browse')}>
                  Browse marketplace
                </button>
                <button type="button" className="btn btn-outline btn-compact" onClick={() => navigate('/marketplace/events')}>
                  Discover events
                </button>
              </div>
            </div>
          ) : (
            <ul className="mp-feed-list" aria-label="Marketplace listings feed">
              {listings.map((l, idx) => {
                const kind = l.listingKind || 'resale';
                const ev = l.eventRef;
                const eventPayloadForLifecycle =
                  ev ||
                  ({
                    eventId: l.eventId,
                    date: l.eventDate,
                    name: l.eventName,
                  });
                const lifecycleVariant = computeEventLifecycleVariant(eventPayloadForLifecycle, { now });
                const lifecycleMeta = getLifecycleVariantMeta(lifecycleVariant);
                const updatedListing = listingLooksUpdated(l);
                const ageH = ageHoursSince(l.createdAt || l.listedAt);
                const { headline, detail } = deriveHeadline(l, kind, updatedListing, ageH);
                const eventTitle =
                  l.eventName ||
                  (l.eventId != null ? `Event ${l.eventId}` : `Listing · token ${l.tokenId}`);
                const venueLine = l.eventVenue ? l.eventVenue : null;
                const dateLine =
                  l.eventDate && !Number.isNaN(new Date(l.eventDate).getTime())
                    ? new Date(l.eventDate).toLocaleString(undefined, {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : null;
                const when = relativeListedPhrase(l.createdAt || l.listedAt);
                const trending = trendingKeys.has(feedEventIdentityKey(l));
                const faceLine = kind === 'resale' ? faceValueLine(l.price, ev?.ticketPrice) : null;
                const supplyLine = supplyContextLine(ev);
                const accentHue = getEventCoverHue(l.eventId ?? l.tokenId);

                return (
                  <li
                    key={`${l.tokenId}-${l.createdAt || l.listedAt || ''}-${idx}`}
                    className={`mp-feed-card mp-feed-card--${kind}${trending ? ' mp-feed-card--trending' : ''}`}
                    style={{ ['--mp-feed-accent-h']: String(accentHue) }}
                  >
                    <div className="mp-feed-card__media">
                      <div className="mp-feed-card__media-wrap">
                        <EventCoverMedia
                          variant="feed"
                          dnaEvent={
                            ev && typeof ev === 'object'
                              ? ev
                              : {
                                  eventId: l.eventId,
                                  name: l.eventName,
                                  venue: l.eventVenue,
                                  date: l.eventDate,
                                }
                          }
                          imageUrl={l.coverImageUrl}
                          eventId={l.eventId ?? l.tokenId}
                          eventName={eventTitle}
                          alt=""
                        />
                      </div>
                    </div>
                    <div className="mp-feed-card__body">
                      <div className="mp-feed-card__eyebrow">
                        <span className="mp-feed-eyebrow-dot" aria-hidden />
                        Marketplace listing
                        {l.eventId != null ? (
                          <span className="mp-feed-eyebrow-id">Event #{l.eventId}</span>
                        ) : null}
                      </div>
                      <div className="mp-feed-card__row-top">
                        <h3 className="mp-feed-card__title">{eventTitle}</h3>
                        <span className="mp-feed-card__price">{formatEth(l.price) ?? 'See marketplace'}</span>
                      </div>
                      <div className="mp-feed-card__chips">
                        <span
                          className={`mp-feed-chip mp-feed-chip--pulse ${kind === 'official' ? 'mp-feed-chip--official' : 'mp-feed-chip--resale'}`}
                        >
                          {kind === 'official' ? (
                            <ShieldCheck size={12} strokeWidth={2} aria-hidden />
                          ) : (
                            <Tag size={12} strokeWidth={2} aria-hidden />
                          )}
                          {headline}
                        </span>
                        <span className="mp-feed-chip mp-feed-chip--lifecycle">{lifecycleMeta.label}</span>
                        <span className="mp-feed-chip mp-feed-chip--time">{when}</span>
                        {trending ? (
                          <span className="mp-feed-chip mp-feed-chip--trending">
                            <TrendingUp size={12} strokeWidth={2} aria-hidden />
                            Trending in feed
                          </span>
                        ) : null}
                        {dateLine ? (
                          <span className="mp-feed-chip mp-feed-chip--time">
                            <Calendar size={11} strokeWidth={2} aria-hidden />
                            {dateLine}
                          </span>
                        ) : null}
                      </div>
                      {venueLine ? <p className="mp-feed-card__venue">{venueLine}</p> : null}
                      <p className="mp-feed-card__context">{detail}</p>
                      {(faceLine || supplyLine) && (
                        <div className="mp-feed-card__insights">
                          {supplyLine ? (
                            <p className="mp-feed-insight">
                              <Ticket size={13} strokeWidth={1.9} aria-hidden />
                              {supplyLine}
                            </p>
                          ) : null}
                          {faceLine ? <p className="mp-feed-insight">{faceLine}</p> : null}
                        </div>
                      )}
                      <div className="mp-feed-card__actions">
                        <button type="button" className="btn btn-primary btn-compact" onClick={() => goToListing(l)}>
                          View listing <ArrowRight size={14} strokeWidth={1.8} aria-hidden />
                        </button>
                        {l.eventId != null ? (
                          <button
                            type="button"
                            className="btn btn-outline btn-compact"
                            onClick={() => navigate(`/marketplace/event/${l.eventId}`)}
                          >
                            Event hub
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </motion.div>
  );
}
