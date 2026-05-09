import React from 'react';
import { motion } from 'framer-motion';

/**
 * Visual-only premium analytics panel.
 * Keep all numbers/strings coming from caller (no business logic here).
 */
const MarketplaceInsightsPanel = React.memo(function MarketplaceInsightsPanel({
  title,
  subtitle,
  badgeText,
  headerRight,
  primary,
  miniCards = [],
  footerLeft,
  footerRight,
}) {
  return (
    <motion.section
      className="resale-insights-panel"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: 'easeOut' }}
    >
      <div className="resale-insights-panel-inner">
        <div className="resale-insights-header">
          <div className="resale-insights-title">
            <h3>{title}</h3>
            {subtitle ? <span>{subtitle}</span> : null}
          </div>

          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            {badgeText ? (
              <div className="resale-insights-badge">
                <span className="resale-insights-badge-dot" />
                {badgeText}
              </div>
            ) : null}
            {headerRight ? <div>{headerRight}</div> : null}
          </div>
        </div>

        <div className="resale-insights-grid">
          <div className="resale-insights-main-metric">
            <div className="resale-insights-main-metric-header">
              <div>
                <div className="resale-insights-main-label">{primary?.label}</div>
                <div className="resale-insights-main-value">{primary?.value}</div>
                {primary?.sub ? <div className="resale-insights-main-sub">{primary.sub}</div> : null}
              </div>
              {primary?.pill ? <div className="resale-insights-main-pill">{primary.pill}</div> : null}
            </div>

            {(primary?.footLeft || primary?.footRight) && (
              <div className="resale-insights-main-foot">
                <span>{primary?.footLeft}</span>
                {primary?.footRight ? (
                  <span className="resale-insights-main-foot-chip">{primary.footRight}</span>
                ) : (
                  <span />
                )}
              </div>
            )}
          </div>

          <div className="resale-insights-secondary-grid">
            {miniCards.map((c, idx) => (
              <div key={idx} className="resale-insights-mini-card">
                <div className="resale-insights-mini-label">
                  {c.icon ? c.icon : null}
                  {c.label}
                  {c.pill ? <span className="resale-insights-mini-pill">{c.pill}</span> : null}
                </div>
                <div className="resale-insights-mini-value">{c.value}</div>
                {c.meta ? <div className="resale-insights-mini-meta">{c.meta}</div> : null}
              </div>
            ))}
          </div>
        </div>

        {(footerLeft || footerRight) && (
          <div className="resale-insights-footer">
            <span>{footerLeft}</span>
            {footerRight ? (
              <span className="resale-insights-footer-chip">{footerRight}</span>
            ) : (
              <span />
            )}
          </div>
        )}
      </div>
    </motion.section>
  );
});

export default MarketplaceInsightsPanel;

