import React, { useRef, useEffect, useCallback, useState } from 'react';
import {
  CalendarDays,
  Ticket,
  History,
  Ban,
  Sparkles,
  CircleDollarSign,
  Clock3,
} from 'lucide-react';
import { getLifecycleVariantMeta } from '../../utils/eventCardPresentation.js';
import EventCoverMedia from './EventCoverMedia.jsx';
import './DiscoveryEventRail.css';

const LIFECYCLE_ICONS = {
  calendar: CalendarDays,
  history: History,
  ban: Ban,
  sparkles: Sparkles,
  credit: CircleDollarSign,
  clock: Clock3,
};

/**
 * Premium horizontal discovery rail — large cards, scroll-snap, subtle auto-advance.
 * Same item shape as ExpandingEventCards / buildExpandingEventCardItem.
 */
const DiscoveryEventRail = ({
  items,
  onSelect,
  renderActions,
  hideDefaultSelect = false,
  defaultButtonLabel = 'Select Event',
  heading = 'Featured & discovery',
  subheading = 'Scroll or pause — cards advance gently to surface what is live.',
  autoAdvanceMs = 11000,
}) => {
  const scrollerRef = useRef(null);
  const [paused, setPaused] = useState(false);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const reduceMotionRef = useRef(false);
  const scrollRafRef = useRef(0);

  useEffect(() => {
    reduceMotionRef.current =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const updateNearestSlide = useCallback(() => {
    const root = scrollerRef.current;
    if (!root || !items?.length) return;
    const slides = root.querySelectorAll('.discovery-rail__slide');
    if (!slides.length) return;
    const rr = root.getBoundingClientRect();
    const cx = rr.left + rr.width / 2;
    let bestIdx = 0;
    let bestDist = Infinity;
    slides.forEach((slide, i) => {
      const r = slide.getBoundingClientRect();
      const mid = (r.left + r.right) / 2;
      const d = Math.abs(mid - cx);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    });
    setActiveSlideIndex((prev) => (prev === bestIdx ? prev : bestIdx));
  }, [items?.length]);

  useEffect(() => {
    const root = scrollerRef.current;
    if (!root || !items?.length) return undefined;

    const schedule = () => {
      if (scrollRafRef.current) return;
      scrollRafRef.current = window.requestAnimationFrame(() => {
        scrollRafRef.current = 0;
        updateNearestSlide();
      });
    };

    updateNearestSlide();

    const slideNodes = root.querySelectorAll('.discovery-rail__slide');
    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(schedule, {
            root,
            threshold: [0, 0.08, 0.15, 0.25, 0.4, 0.55, 0.7, 0.85, 1],
          })
        : null;
    slideNodes.forEach((node) => io?.observe(node));

    root.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);

    return () => {
      if (scrollRafRef.current) window.cancelAnimationFrame(scrollRafRef.current);
      scrollRafRef.current = 0;
      io?.disconnect();
      root.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [items?.length, updateNearestSlide]);

  const advance = useCallback(() => {
    const el = scrollerRef.current;
    if (!el || items.length < 2 || paused || reduceMotionRef.current) return;
    const slide = el.querySelector('.discovery-rail__slide');
    if (!slide) return;
    const gap = 17;
    const step = slide.offsetWidth + gap;
    const maxScroll = el.scrollWidth - el.clientWidth;
    let next = el.scrollLeft + step;
    if (next > maxScroll - 2) next = 0;
    el.scrollTo({ left: next, behavior: 'smooth' });
  }, [items.length, paused]);

  useEffect(() => {
    if (items.length < 2 || reduceMotionRef.current || paused) return undefined;
    const id = window.setInterval(advance, autoAdvanceMs);
    return () => window.clearInterval(id);
  }, [advance, autoAdvanceMs, items.length, paused]);

  if (!items?.length) return null;

  return (
    <div className="discovery-rail-wrap">
      {(heading || subheading) && (
        <header className="discovery-rail-wrap__head">
          {heading ? <h3 className="discovery-rail-wrap__title">{heading}</h3> : null}
          {subheading ? <p className="discovery-rail-wrap__sub">{subheading}</p> : null}
        </header>
      )}
      <div className="discovery-rail-viewport">
        <div className="discovery-rail-viewport__fade discovery-rail-viewport__fade--left" aria-hidden />
        <div className="discovery-rail-viewport__fade discovery-rail-viewport__fade--right" aria-hidden />
        <div
          className="discovery-rail-scroller"
          ref={scrollerRef}
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setPaused(false);
          }}
          role="region"
          aria-roledescription="carousel"
          aria-label={heading || 'Event discovery'}
          tabIndex={0}
        >
        <ul className="discovery-rail">
          {items.map((item, slideIndex) => {
            const variant = item.lifecycleVariant || 'upcoming';
            const variantClass =
              variant === 'live' || variant === 'ended'
                ? 'ended'
                : variant === 'past'
                  ? 'collectible'
                  : variant;
            const meta = getLifecycleVariantMeta(variant);
            const Icon = LIFECYCLE_ICONS[meta.icon] || CalendarDays;
            const ticketLine =
              item.ticketLine ||
              `${item.ticketsCount ?? 0} ticket${Number(item.ticketsCount) === 1 ? '' : 's'}`;
            const badgeLabel = item.lifecycleLabel || meta.label;
            const metaLine = [item.eventDateLabel, item.eventVenue || 'Venue TBC'].filter(Boolean).join(' · ');

            return (
              <li
                key={item.id}
                className="discovery-rail__slide"
                data-active={slideIndex === activeSlideIndex ? 'true' : 'false'}
              >
                <div
                  className={`discovery-rail__card discovery-rail__card--${variantClass}`}
                  onClick={() => onSelect(item)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelect(item);
                    }
                  }}
                  role="group"
                  tabIndex={0}
                  aria-label={`${item.eventName}. Press Enter to open.`}
                >
                  <div className="discovery-rail__media">
                    <EventCoverMedia
                      imageUrl={item.coverImageUrl}
                      eventId={item.eventId}
                      eventName={item.eventName}
                      category={item.category}
                      visualMood={item.visualMood}
                      alt=""
                    />
                    <div className="discovery-rail__media-scrim" aria-hidden />
                  </div>
                  <div className="discovery-rail__body">
                    <div className="discovery-rail__badge" role="status">
                      <Icon size={13} strokeWidth={1.75} aria-hidden />
                      {badgeLabel}
                    </div>
                    <h4 className="discovery-rail__title">{item.eventName}</h4>
                    <p className="discovery-rail__meta">{metaLine}</p>
                    <p className="discovery-rail__ticket">{ticketLine}</p>
                    {item.atmosphericLine ? (
                      <p className="discovery-rail__atmosphere">{item.atmosphericLine}</p>
                    ) : null}
                    {renderActions ? (
                      <div className="discovery-rail__actions" onClick={(e) => e.stopPropagation()}>
                        {renderActions(item)}
                      </div>
                    ) : !hideDefaultSelect ? (
                      <button
                        type="button"
                        className="btn btn-primary btn-compact discovery-rail__cta"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelect(item);
                        }}
                      >
                        {defaultButtonLabel}
                      </button>
                    ) : null}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        </div>
      </div>
    </div>
  );
};

export default DiscoveryEventRail;
