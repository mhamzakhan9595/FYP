/**
 * Shared lifecycle + metrics copy for ExpandingEventCards (browse, organizer, tickets, sell).
 * Keeps routing/filter logic in parents; this module only derives presentation.
 */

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

/**
 * @param {object} event
 * @param {object} [opts]
 * @param {Date} [opts.now]
 * @param {boolean} [opts.memoriesMode] past collectible / memories browse
 * @returns {'upcoming'|'live'|'past'|'cancelled'|'collectible'|'refunded'}
 */
export function computeEventLifecycleVariant(event, opts = {}) {
  const now = opts.now instanceof Date ? opts.now : new Date();
  if (opts.memoriesMode) return 'collectible';
  if (eventIsRefundedState(event)) return 'refunded';
  if (eventIsCancelled(event)) return 'cancelled';
  const eventDate = event?.date ? new Date(event.date) : null;
  if (!eventDate || Number.isNaN(eventDate.getTime())) return 'upcoming';
  if (eventDate > now) return 'upcoming';
  if (event.isActive !== false) return 'live';
  return 'past';
}

const VARIANT_META = {
  upcoming: { label: 'Upcoming', short: 'Upcoming', icon: 'calendar' },
  live: { label: 'Live', short: 'Live', icon: 'radio' },
  past: { label: 'Past event', short: 'Past', icon: 'history' },
  cancelled: { label: 'Cancelled', short: 'Cancelled', icon: 'ban' },
  collectible: { label: 'Collectible', short: 'Memory', icon: 'sparkles' },
  refunded: { label: 'Refunded', short: 'Refunded', icon: 'credit' },
};

export function getLifecycleVariantMeta(variant) {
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
 */
export function buildTicketContextLine(metricsContext, payload = {}) {
  const max = Number(payload.maxTickets ?? payload.event?.maxTickets ?? 0);
  const owned = Number(payload.ticketsOwned ?? 0);
  const sellable = Number(payload.sellableCount ?? 0);
  const listed = Number(payload.listedCount ?? 0);

  switch (metricsContext) {
    case 'organizer':
      if (payload.mintedCount != null && Number.isFinite(Number(payload.mintedCount))) {
        return `Minted: ${payload.mintedCount} / ${max || '—'}`;
      }
      return `Capacity: ${max || 0} tickets`;
    case 'myTickets':
      return `You own: ${owned} ticket${owned === 1 ? '' : 's'}`;
    case 'sell':
      return `${sellable} sellable ticket${sellable === 1 ? '' : 's'}`;
    case 'marketplaceListings':
      return `${listed} listing${listed === 1 ? '' : 's'} in view`;
    case 'memories':
      return 'Past drop · memorabilia';
    case 'browse':
    default: {
      const cap = max || 0;
      return cap ? `Tickets · capacity ${cap}` : 'Tickets · capacity TBC';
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
  });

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
  if (filterId === 'live') {
    return t <= now && event.isActive !== false;
  }
  if (filterId === 'past') {
    return t <= now && event.isActive === false;
  }
  return true;
}
