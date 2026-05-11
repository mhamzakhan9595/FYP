import React, { useState, useMemo } from 'react';
import { getEventMonogram, getEventVisualTheme } from '../../utils/eventCoverArt.js';
import './EventCoverMedia.css';

function truncateTitle(name, max = 48) {
  if (!name || typeof name !== 'string') return '';
  const t = name.trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1)}…`;
}

/**
 * @param {object} props
 * @param {string|null|undefined} props.imageUrl
 * @param {string|number|null|undefined} props.eventId
 * @param {string|null|undefined} props.eventName
 * @param {string} [props.className]
 * @param {string} [props.alt]
 * @param {'default'|'feed'} [props.variant]
 * @param {string|null|undefined} [props.category]
 * @param {boolean} [props.showVibeTag]
 */
export default function EventCoverMedia({
  imageUrl,
  eventId,
  eventName,
  category,
  className = '',
  alt = '',
  variant = 'default',
  showVibeTag = false,
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const theme = useMemo(
    () => getEventVisualTheme({ eventId, name: eventName, category }),
    [eventId, eventName, category]
  );
  const mono = getEventMonogram(eventName);
  const showImg = Boolean(imageUrl && !imgFailed);
  const feedTitle = truncateTitle(eventName || '');

  return (
    <div
      className={`bp-event-cover ${variant === 'feed' ? 'bp-event-cover--feed' : ''} ${className}`.trim()}
      style={{ ['--bp-event-h']: String(theme.hue), ['--bp-event-h2']: String(theme.hue2) }}
    >
      <div className="bp-event-cover__fallback">
        {showVibeTag ? <span className="bp-event-cover__vibe-tag">{theme.vibeLabel}</span> : null}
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
              <span className="bp-event-cover__mono bp-event-cover__mono--small">{mono}</span>
            )}
          </>
        ) : (
          <span className="bp-event-cover__mono">{mono}</span>
        )}
      </div>
      {showImg ? (
        <img
          src={imageUrl}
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
