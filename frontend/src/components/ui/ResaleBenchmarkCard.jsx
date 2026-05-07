import React from 'react';
import { motion } from 'framer-motion';
import { Share2, Copy, BarChart3 } from 'lucide-react';

/**
 * Reusable benchmark/discovery card for marketplace analytics UX.
 * Pure presentational component: no API/blockchain logic.
 */
const ResaleBenchmarkCard = ({
  benchmarkScope,
  onScopeChange,
  disableScopeSelect = false,
  benchmarkTotal,
  benchmarkAvgPrice,
  benchmarkHighPremiumRate,
  maxForBar,
  discoveryStats,
  onShareView,
  onCopySnapshot,
}) => {
  return (
    <div className="resale-discovery-panel card">
      <div className="resale-benchmark-header">
        <div className="resale-benchmark-title">
          <BarChart3 size={16} strokeWidth={1.8} aria-hidden="true" />
          <span>Resale Discovery Intelligence</span>
        </div>
        <div className="resale-benchmark-controls">
          <select
            className="filter-select"
            value={benchmarkScope}
            onChange={(e) => onScopeChange(e.target.value)}
            disabled={disableScopeSelect}
          >
            <option value="all">All Listings</option>
            <option value="official">Official Only</option>
            <option value="resale">Resale Only</option>
          </select>
        </div>
      </div>

      <div className="resale-benchmark-top">
        <div>
          <p className="resale-kpi-label">Listings in scope</p>
          <p className="resale-kpi-value">{benchmarkTotal}</p>
          <p className={`resale-kpi-change ${benchmarkHighPremiumRate > 30 ? 'down' : 'up'}`}>
            {benchmarkHighPremiumRate > 30 ? '▲' : '▼'} {benchmarkHighPremiumRate.toFixed(1)}% high-premium share
          </p>
        </div>
        <div className="resale-benchmark-bar-wrap">
          <div className="resale-benchmark-bar">
            <motion.div
              className="resale-benchmark-bar-fill"
              initial={{ width: 0 }}
              animate={{ width: `${Math.min(100, (benchmarkTotal / maxForBar) * 100)}%` }}
              transition={{ duration: 0.6, ease: 'easeOut' }}
            />
            <motion.div
              className="resale-benchmark-marker"
              initial={{ opacity: 0, scaleY: 0 }}
              animate={{ opacity: 1, scaleY: 1 }}
              transition={{ duration: 0.4, delay: 0.25 }}
              style={{ left: `${Math.min(100, (benchmarkAvgPrice / maxForBar) * 100)}%` }}
            />
          </div>
          <div className="resale-benchmark-meta">
            <span>Avg price benchmark</span>
            <strong>{benchmarkAvgPrice.toFixed(4)} ETH</strong>
          </div>
        </div>
      </div>

      <div className="resale-discovery-grid">
        <div className="resale-discovery-card"><p>Primary Listings</p><strong>{discoveryStats.official}</strong><span>Official organizer/admin inventory</span></div>
        <div className="resale-discovery-card"><p>Community Resale</p><strong>{discoveryStats.resale}</strong><span>Secondary peer-to-peer listings</span></div>
        <div className="resale-discovery-card"><p>Fair/At Base</p><strong>{discoveryStats.fairOrBelow}</strong><span>At fair premium threshold ({'<='}30%)</span></div>
        <div className="resale-discovery-card warning"><p>High Premium</p><strong>{discoveryStats.highPremium}</strong><span>Listings above +30% base price</span></div>
      </div>

      <div className="resale-benchmark-actions">
        <button type="button" className="btn btn-outline" onClick={onShareView}>
          <Share2 size={14} strokeWidth={1.8} aria-hidden="true" />
          Share view
        </button>
        <button type="button" className="btn btn-outline" onClick={onCopySnapshot}>
          <Copy size={14} strokeWidth={1.8} aria-hidden="true" />
          Copy snapshot
        </button>
      </div>
    </div>
  );
};

export default ResaleBenchmarkCard;
