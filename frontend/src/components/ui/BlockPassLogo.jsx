import React from 'react';
import './BlockPassLogo.css';

/**
 * Brand mark + wordmark for nav, auth, and chrome surfaces.
 */
export default function BlockPassLogo({
  connected = true,
  subtitle = 'NFT Ticketing',
  compact = false,
  onClick,
  className = '',
}) {
  const Tag = onClick ? 'button' : 'div';

  return (
    <Tag
      type={onClick ? 'button' : undefined}
      className={`bp-logo ${compact ? 'bp-logo--compact' : ''} ${className}`.trim()}
      onClick={onClick}
      aria-label={onClick ? 'BlockPass home' : undefined}
    >
      <div className="bp-logo__mark" aria-hidden="true">
        <svg className="bp-logo__svg" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="bp-logo-grad" x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
              <stop stopColor="#818cf8" />
              <stop offset="0.55" stopColor="#6366f1" />
              <stop offset="1" stopColor="#0ea5e9" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="36" height="36" rx="11" fill="url(#bp-logo-grad)" />
          <path
            d="M12 14.5h16a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H12V14.5z"
            fill="rgba(255,255,255,0.95)"
          />
          <circle cx="12" cy="20" r="2.25" fill="url(#bp-logo-grad)" />
          <path d="M17 17.5h8M17 20h6M17 22.5h8" stroke="#6366f1" strokeWidth="1.4" strokeLinecap="round" />
          <path
            d="M28 12.5l2 2-2 2M28 23.5l2 2-2 2"
            stroke="rgba(255,255,255,0.85)"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span
          className={`bp-logo__status ${connected ? 'bp-logo__status--on' : 'bp-logo__status--off'}`}
          title={connected ? 'Backend connected' : 'Backend offline'}
        />
      </div>
      {!compact && (
        <div className="bp-logo__text">
          <span className="bp-logo__name">
            Block<span className="bp-logo__name-accent">Pass</span>
          </span>
          {subtitle ? <span className="bp-logo__tagline">{subtitle}</span> : null}
        </div>
      )}
    </Tag>
  );
}
