import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Radio, LayoutGrid, Search, Sparkles } from 'lucide-react';
import './MarketplaceDiscoveryContinuity.css';

/**
 * End-of-page discovery continuation — reduces “dead” endings on marketplace surfaces.
 */
export default function MarketplaceDiscoveryContinuity({
  title = 'Keep exploring',
  subtitle = 'Follow live listings, jump back to discovery, or open the full marketplace hub.',
}) {
  const navigate = useNavigate();

  return (
    <section className="mp-discovery-continuity" aria-labelledby="mp-discovery-continuity-title">
      <div className="mp-discovery-continuity__inner">
        <div>
          <h3 id="mp-discovery-continuity-title" className="mp-discovery-continuity__title">
            {title}
          </h3>
          <p className="mp-discovery-continuity__sub">{subtitle}</p>
        </div>
        <div className="mp-discovery-continuity__actions">
          <button type="button" className="btn btn-primary btn-compact" onClick={() => navigate('/marketplace/activity')}>
            <Radio size={14} strokeWidth={1.8} aria-hidden />
            Live feed
          </button>
          <button type="button" className="btn btn-outline btn-compact" onClick={() => navigate('/marketplace/events')}>
            <Search size={14} strokeWidth={1.8} aria-hidden />
            Events
          </button>
          <button type="button" className="btn btn-outline btn-compact" onClick={() => navigate('/marketplace/browse/official')}>
            <Sparkles size={14} strokeWidth={1.8} aria-hidden />
            Browse tickets
          </button>
          <button type="button" className="btn btn-outline btn-compact" onClick={() => navigate('/marketplace')}>
            <LayoutGrid size={14} strokeWidth={1.8} aria-hidden />
            Overview
          </button>
        </div>
      </div>
    </section>
  );
}
