/**
 * Shared lifecycle + metrics copy for ExpandingEventCards (browse, organizer, tickets, sell).
 * Keeps routing/filter logic in parents; this module only derives presentation.
 */

import { getEventImageUrlFromPayload, inferEventCategory } from './eventCoverArt.js';

/** @param {object} event */
export function eventIsCancelled(event) {
  if (!event) return false;
  if (event.lifecycle?.key === 'cancelled') return true;
  if (event.chain && event.chain.active === false) return true;
  if (event.chainLifecycle === 'cancelled') return true;
  if (event.onChainEventExists && event.onChainEventActive === false) return true;
  return false;
}

/** @param {object} event */
export function eventIsRefundedState(event) {
  return event?.lifecycle?.key === 'refunded' || event?.refundState === 'refunded';
}

/** Pending / rejected — not an approved public drop yet */
export function eventIsDraftStatus(event) {
  return event?.status === 'pending' || event?.status === 'rejected';
}

/**
 * Archive / on-chain-ended / primary closed — aligns with marketplace “past ended” filters.
 * @param {object} event
 */
export function eventInCollectiblePhase(event) {
  if (!event || eventIsCancelled(event)) return false;
  if (event.lifecycle?.key === 'ended') return true;
  if (event.chainLifecycle === 'ended') return true;
  if (event.isActive === false) return true;
  return false;
}

/**
 * Single source of truth for cards, discover chips, and organizer CTAs.
 * Schedule end uses local `event.date` (same basis as mint eligibility + event detail “ended”).
 *
 * @param {object} event
 * @param {object} [opts]
 * @param {Date} [opts.now]
 * @param {boolean} [opts.memoriesMode] past collectible / memories browse
 * @returns {'upcoming'|'ended'|'collectible'|'cancelled'|'draft'|'refunded'}
 */
export function computeEventLifecycleVariant(event, opts = {}) {
  const now = opts.now instanceof Date ? opts.now : new Date();
  if (opts.memoriesMode) return 'collectible';
  if (eventIsRefundedState(event)) return 'refunded';
  if (eventIsCancelled(event)) return 'cancelled';
  if (eventIsDraftStatus(event)) return 'draft';

  const eventDate = event?.date ? new Date(event.date) : null;
  if (!eventDate || Number.isNaN(eventDate.getTime())) return 'upcoming';

  if (eventDate > now) return 'upcoming';

  if (eventInCollectiblePhase(event)) return 'collectible';
  return 'ended';
}

const VARIANT_META = {
  upcoming: { label: 'Upcoming', short: 'Upcoming', icon: 'calendar' },
  ended: { label: 'Ended', short: 'Ended', icon: 'history' },
  cancelled: { label: 'Cancelled', short: 'Cancelled', icon: 'ban' },
  collectible: { label: 'Collectible', short: 'Collectible', icon: 'sparkles' },
  draft: { label: 'Draft', short: 'Draft', icon: 'clock' },
  refunded: { label: 'Refunded', short: 'Refunded', icon: 'credit' },
};

export function getLifecycleVariantMeta(variant) {
  if (variant === 'live') return VARIANT_META.ended;
  if (variant === 'past') return VARIANT_META.collectible;
  return VARIANT_META[variant] || VARIANT_META.upcoming;
}

/**
 * @param {'browse'|'organizer'|'myTickets'|'sell'|'marketplaceListings'|'memories'} metricsContext
 * @param {object} payload
 * @param {object} [payload.event] raw event when available
 * @param {number} [payload.maxTickets]
 * @param {number} [payload.ticketsOwned]
 * @param {number} [payload.sellableCount]
 * @param {number} [payload.listedCount]
 * @param {number|null|undefined} [payload.lowestListingPriceEth]
 */
export function buildTicketContextLine(metricsContext, payload = {}) {
  const max = Number(payload.maxTickets ?? payload.event?.maxTickets ?? 0);
  const owned = Number(payload.ticketsOwned ?? 0);
  const sellable = Number(payload.sellableCount ?? 0);
  const listed = Number(payload.listedCount ?? 0);
  const lowEth = payload.lowestListingPriceEth;

  switch (metricsContext) {
    case 'organizer':
      if (payload.mintedCount != null && Number.isFinite(Number(payload.mintedCount))) {
        return `Minted: ${payload.mintedCount} / ${max || '—'}`;
      }
      return max ? `Capacity · ${max} seats` : 'Capacity TBC';
    case 'myTickets':
      return `You own: ${owned} ticket${owned === 1 ? '' : 's'}`;
    case 'sell':
      return `${sellable} sellable ticket${sellable === 1 ? '' : 's'}`;
    case 'marketplaceListings': {
      const lowStr =
        lowEth != null && Number.isFinite(Number(lowEth)) ? `Lowest ${Number(lowEth)} ETH` : null;
      const avail = `${listed} available listing${listed === 1 ? '' : 's'}`;
      return lowStr ? `${avail} · ${lowStr}` : avail;
    }
    case 'memories':
      return 'Past drop · memorabilia';
    case 'browse':
    default: {
      const cap = max || 0;
      const rawPrice = payload.event?.ticketPrice;
      const hasPrice =
        rawPrice != null &&
        rawPrice !== '' &&
        !Number.isNaN(Number(rawPrice)) &&
        Number(rawPrice) > 0;
      if (cap && hasPrice) {
        return `From ${rawPrice} ETH · up to ${cap} seats`;
      }
      if (cap) return `Up to ${cap} seats`;
      if (hasPrice) return `From ${rawPrice} ETH`;
      return 'See event for details';
    }
  }
}

/**
 * @param {object} event
 * @param {object} opts
 * @param {'browse'|'organizer'|'myTickets'|'sell'|'marketplaceListings'|'memories'} opts.metricsContext
 * @param {Date} [opts.now]
 * @param {boolean} [opts.memoriesMode]
 * @param {number} [opts.ticketsOwned]
 * @param {number} [opts.sellableCount]
 * @param {number} [opts.listedCount]
 * @param {number} [opts.mintedCount]
 * @param {number|null|undefined} [opts.lowestListingPriceEth]
 */
export function buildExpandingEventCardItem(event, opts) {
  const variant = computeEventLifecycleVariant(event, {
    now: opts.now,
    memoriesMode: opts.memoriesMode,
  });
  const meta = getLifecycleVariantMeta(variant);
  const ticketLine = buildTicketContextLine(opts.metricsContext, {
    event,
    maxTickets: event?.maxTickets,
    ticketsOwned: opts.ticketsOwned,
    sellableCount: opts.sellableCount,
    listedCount: opts.listedCount,
    mintedCount: opts.mintedCount,
    lowestListingPriceEth: opts.lowestListingPriceEth,
  });

  const now = opts?.now instanceof Date ? opts.now : new Date();
  const eventDate = event?.date ? new Date(event.date) : null;
  const msToEvent = eventDate && !Number.isNaN(eventDate.getTime()) ? eventDate.getTime() - now.getTime() : null;
  const isSoon = msToEvent != null && msToEvent > 0 && msToEvent <= 1000 * 60 * 60 * 24 * 7;
  const listedCount = Number(opts?.listedCount || 0);
  const scarcitySeats = Number(event?.maxTickets || 0);
  const category = inferEventCategory(event);
  const excitementBadge = isSoon
    ? { key: 'soon', label: 'Selling soon' }
    : listedCount >= 8
      ? { key: 'trending', label: 'Trending now' }
      : scarcitySeats > 0 && scarcitySeats <= 120
        ? { key: 'limited', label: 'Limited seats' }
        : null;
  const categoryBadge =
    category && category !== 'general'
      ? { key: 'category', label: category.charAt(0).toUpperCase() + category.slice(1) }
      : null;

  return {
    id: String(event.eventId ?? event.id),
    eventId: event.eventId,
    eventName: event.name,
    eventVenue: event.venue || 'Venue unavailable',
    eventDateLabel: event.date ? new Date(event.date).toLocaleString() : 'Date TBC',
    ticketsCount: Number(event.maxTickets || 0),
    lifecycleVariant: variant,
    lifecycleLabel: meta.label,
    lifecycleIcon: meta.icon,
    ticketLine,
    category,
    atmosphericLine:
      listedCount > 0
        ? `${listedCount} active market listing${listedCount === 1 ? '' : 's'}`
        : isSoon
          ? 'Upcoming drop window'
          : 'Event destination',
    extraBadges: [excitementBadge, categoryBadge].filter(Boolean),
    coverImageUrl: getEventImageUrlFromPayload(event),
  };
}

/**
 * Timeline chip filters for marketplace discover when mode === 'all'.
 * Does not replace route-scoped /upcoming or /past — parents still apply those first.
 * @returns {boolean}
 */
export function eventPassesDiscoverFilter(event, filterId, now = new Date()) {
  const cancelled = eventIsCancelled(event);
  const d = event?.date ? new Date(event.date) : null;
  const t = d && !Number.isNaN(d.getTime()) ? d : null;

  if (filterId === 'all') return true;
  if (filterId === 'cancelled') return cancelled;
  if (cancelled) return false;

  if (!t) return filterId === 'upcoming';

  if (filterId === 'upcoming') return t > now;

  // Past timeline: “ongoing” = schedule ended on card, not yet archive/collectible phase (alias: live)
  if (filterId === 'ongoing' || filterId === 'live') {
    return t <= now && !eventInCollectiblePhase(event);
  }
  // “past” / ended archive scope — matches collectible phase + schedule past
  if (filterId === 'past' || filterId === 'ended') {
    return t <= now && eventInCollectiblePhase(event);
  }
  return true;
}
