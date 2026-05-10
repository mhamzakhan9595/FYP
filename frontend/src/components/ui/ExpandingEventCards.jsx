import React, { useMemo, useState, useEffect } from 'react';
import {
  CalendarDays,
  MapPin,
  Ticket,
  Radio,
  History,
  Ban,
  Sparkles,
  CircleDollarSign,
} from 'lucide-react';
import { getLifecycleVariantMeta } from '../../utils/eventCardPresentation.js';

const DEFAULT_IMAGES = [
  'https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=1200&q=80',
  'https://images.unsplash.com/photo-1429962714451-bb934ecdc4ec?auto=format&fit=crop&w=1200&q=80',
];

const LIFECYCLE_ICONS = {
  calendar: CalendarDays,
  radio: Radio,
  history: History,
  ban: Ban,
  sparkles: Sparkles,
  credit: CircleDollarSign,
};

const ExpandingEventCards = ({
  items,
  onSelect,
  renderActions,
  hideDefaultSelect = false,
  defaultButtonLabel = 'Select Event',
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    const handleResize = () => setIsDesktop(window.innerWidth >= 900);
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (!items?.length) {
      setActiveIndex(0);
      return;
    }
    if (activeIndex >= items.length) {
      setActiveIndex(0);
    }
  }, [items, activeIndex]);

  const gridStyle = useMemo(() => {
    if (!items?.length) return {};
    if (!isDesktop) return {};
    const columns = items
      .map((_, idx) => (idx === activeIndex ? 'minmax(0, 3fr)' : 'minmax(0, 1fr)'))
      .join(' ');
    return { gridTemplateColumns: columns };
  }, [items, isDesktop, activeIndex]);

  return (
    <ul className="expanding-events-grid" style={gridStyle}>
      {items.map((item, idx) => {
        const image = DEFAULT_IMAGES[idx % DEFAULT_IMAGES.length];
        const variant = item.lifecycleVariant || 'upcoming';
        const meta = getLifecycleVariantMeta(variant);
        const Icon = LIFECYCLE_ICONS[meta.icon] || CalendarDays;
        const ticketLine =
          item.ticketLine ||
          `${item.ticketsCount ?? 0} ticket${Number(item.ticketsCount) === 1 ? '' : 's'}`;
        const badgeLabel = item.lifecycleLabel || meta.label;

        return (
          <li
            key={item.id}
            className={`expanding-event-card lifecycle-${variant} ${activeIndex === idx ? 'is-active' : ''}`}
            onMouseEnter={() => setActiveIndex(idx)}
            onFocus={() => setActiveIndex(idx)}
            onClick={() => onSelect(item)}
            tabIndex={0}
          >
            <div className="expanding-event-bg" style={{ backgroundImage: `url(${image})` }} />
            <div className="expanding-event-overlay" />

            <article className="expanding-event-content">
              <div className="expanding-collapsed-title" title={item.eventName}>
                {item.eventName}
              </div>
              <div className="expanding-active-body">
                <div className="event-card-lifecycle-badges" role="status" aria-label={`Event status: ${badgeLabel}`}>
                  <span className={`event-card-badge event-card-badge--${variant}`}>
                    <Icon size={12} strokeWidth={1.8} aria-hidden="true" />
                    {badgeLabel}
                  </span>
                  {Array.isArray(item.extraBadges) &&
                    item.extraBadges.map((b) => (
                      <span key={b.key || b.label} className="event-card-badge event-card-badge--neutral">
                        {b.label}
                      </span>
                    ))}
                </div>
                <h4 className="expanding-event-title" title={item.eventName}>
                  {item.eventName}
                </h4>
                <div className="expanding-event-meta">
                  <span>
                    <CalendarDays size={14} strokeWidth={1.8} aria-hidden="true" /> {item.eventDateLabel}
                  </span>
                  <span>
                    <MapPin size={14} strokeWidth={1.8} aria-hidden="true" /> {item.eventVenue || 'Venue TBC'}
                  </span>
                  <span>
                    <Ticket size={14} strokeWidth={1.8} aria-hidden="true" /> {ticketLine}
                  </span>
                </div>
                {renderActions ? (
                  <div onClick={(e) => e.stopPropagation()}>{renderActions(item)}</div>
                ) : (
                  !hideDefaultSelect && (
                    <button type="button" className="btn btn-primary">
                      {defaultButtonLabel}
                    </button>
                  )
                )}
              </div>
            </article>
          </li>
        );
      })}
    </ul>
  );
};

export default ExpandingEventCards;
