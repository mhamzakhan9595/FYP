import React, { useState, useMemo } from 'react';
import { getEventVisualTheme, getEventImageUrlFromPayload, resolveCoverImageUrl } from '../../utils/eventCoverArt.js';
import './EventCoverMedia.css';

function truncateTitle(name, max = 48) {
  if (!name || typeof name !== 'string') return '';
  const t = name.trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1)}…`;
}

/**
 * @param {object} props
 * @param {object|null|undefined} [props.dnaEvent] — full event payload for category / mood / venue DNA (preferred when available).
 * @param {string|null|undefined} props.imageUrl
 * @param {string|number|null|undefined} props.eventId
 * @param {string|null|undefined} props.eventName
 * @param {string} [props.className]
 * @param {string} [props.alt]
 * @param {'default'|'feed'} [props.variant]
 * @param {string|null|undefined} [props.category] — used when `dnaEvent` is absent.
 * @param {string|null|undefined} [props.visualMood] — used when `dnaEvent` is absent.
 * @param {boolean} [props.showVibeTag]
 * @param {string|null|undefined} [props.vibeTagLabel]
 */
export default function EventCoverMedia({
  dnaEvent,
  imageUrl,
  eventId,
  eventName,
  category,
  visualMood,
  className = '',
  alt = '',
  variant = 'default',
  showVibeTag = false,
  vibeTagLabel,
}) {
  const [imgFailed, setImgFailed] = useState(false);

  const theme = useMemo(() => {
    if (dnaEvent && typeof dnaEvent === 'object') {
      return getEventVisualTheme(dnaEvent);
    }
    return getEventVisualTheme({
      eventId,
      name: eventName,
      category,
      visualMood,
    });
  }, [dnaEvent, eventId, eventName, category, visualMood]);

  const resolvedUrl = useMemo(() => {
    const raw = imageUrl && String(imageUrl).trim()
      ? String(imageUrl).trim()
      : dnaEvent && typeof dnaEvent === 'object'
        ? getEventImageUrlFromPayload(dnaEvent)
        : null;
    if (!raw) return null;
    if (String(raw).startsWith('blob:')) return raw;
    return resolveCoverImageUrl(raw);
  }, [imageUrl, dnaEvent]);

  const showImg = Boolean(resolvedUrl && !imgFailed);
  const feedTitle = truncateTitle(eventName || dnaEvent?.name || '');
  const posterTitle = truncateTitle(eventName || dnaEvent?.name || 'Event', 72);
  const topTagText =
    vibeTagLabel != null && String(vibeTagLabel).trim() !== ''
      ? String(vibeTagLabel).trim()
      : showVibeTag
        ? theme.vibeLabel
        : null;

  const moodAttr = theme.mood ? { 'data-bp-mood': theme.mood } : {};

  return (
    <div
      className={`bp-event-cover ${variant === 'feed' ? 'bp-event-cover--feed' : ''} ${className}`.trim()}
      data-bp-category={theme.category}
      {...moodAttr}
      style={{ ['--bp-event-h']: String(theme.hue), ['--bp-event-h2']: String(theme.hue2) }}
    >
      <div className="bp-event-cover__fallback">
        {topTagText ? (
          <span
            className={`bp-event-cover__vibe-tag${vibeTagLabel ? ' bp-event-cover__vibe-tag--editorial' : ''}`}
          >
            {topTagText}
          </span>
        ) : null}
        {variant === 'feed' ? (
          <>
            <div className="bp-event-cover__feed-noise" aria-hidden />
            <div className="bp-event-cover__feed-brand" aria-hidden>
              BlockPass
            </div>
            {feedTitle ? (
              <div className="bp-event-cover__feed-title-wrap">
                <span className="bp-event-cover__feed-title">{feedTitle}</span>
              </div>
            ) : (
              <div className="bp-event-cover__feed-title-wrap">
                <span className="bp-event-cover__feed-title bp-event-cover__feed-title--faint">Event</span>
              </div>
            )}
          </>
        ) : (
          <div className="bp-event-cover__poster" aria-hidden>
            <div className="bp-event-cover__poster-lights" />
            <div className="bp-event-cover__poster-grain" />
            <div className="bp-event-cover__poster-angled" />
            <span className="bp-event-cover__poster-brand">BlockPass</span>
            <div className="bp-event-cover__poster-body">
              <span className="bp-event-cover__poster-title">{posterTitle}</span>
              <span className="bp-event-cover__poster-tagline">{theme.vibeLabel}</span>
            </div>
          </div>
        )}
      </div>
      {showImg ? (
        <img
          src={resolvedUrl}
          alt={alt || ''}
          className="bp-event-cover__img"
          loading="lazy"
          decoding="async"
          onError={() => setImgFailed(true)}
        />
      ) : null}
    </div>
  );
}
