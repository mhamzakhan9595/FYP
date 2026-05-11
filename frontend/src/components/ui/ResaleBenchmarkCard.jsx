import React from 'react';
import { motion } from 'framer-motion';
import { Share2, Copy, BarChart3, ShieldCheck, Users, Sparkles, TrendingUp } from 'lucide-react';
import MarketplaceInsightsPanel from './MarketplaceInsightsPanel';

/**
 * Reusable benchmark/discovery card for marketplace analytics UX.
 * Pure presentational component: no API/blockchain logic.
 */
const ResaleBenchmarkCard = ({
  benchmarkScope,
  onScopeChange,
  disableScopeSelect = false,
  /** When false, scope is driven elsewhere (e.g. main inventory filter); header shows actions only. */
  showScopeSelect = true,
  benchmarkTotal,
  benchmarkAvgPrice,
  benchmarkHighPremiumRate,
  maxForBar,
  discoveryStats,
  onShareView,
  onCopySnapshot,
}) => {
  const premiumDirectionClass = benchmarkHighPremiumRate > 30 ? 'down' : 'up';
  const premiumDirectionGlyph = benchmarkHighPremiumRate > 30 ? '▲' : '▼';

  return (
    <MarketplaceInsightsPanel
      title="Resale Discovery Intelligence"
      subtitle="Live marketplace pricing and distribution intelligence."
      badgeText="Pricing intelligence"
      headerRight={
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {showScopeSelect ? (
            <select
              className="filter-select"
              value={benchmarkScope}
              onChange={(e) => onScopeChange(e.target.value)}
              disabled={disableScopeSelect}
              aria-label="Benchmark scope"
              style={{
                background: 'var(--bp-form-input-bg)',
                color: 'var(--bp-form-input-fg)',
                borderColor: 'var(--bp-form-input-border)',
              }}
            >
              <option value="all">All Listings</option>
              <option value="official">Official Only</option>
              <option value="resale">Resale Only</option>
            </select>
          ) : null}
          <button type="button" className="btn btn-outline" onClick={onShareView}>
            <Share2 size={14} strokeWidth={1.8} aria-hidden="true" />
            Share view
          </button>
          <button type="button" className="btn btn-outline" onClick={onCopySnapshot}>
            <Copy size={14} strokeWidth={1.8} aria-hidden="true" />
            Copy snapshot
          </button>
        </div>
      }
      primary={{
        label: 'Listings in scope',
        value: String(benchmarkTotal),
        sub: (
          <div style={{ marginTop: 10 }}>
            <div className={`resale-kpi-change ${premiumDirectionClass}`} style={{ margin: 0 }}>
              {premiumDirectionGlyph} {benchmarkHighPremiumRate.toFixed(1)}% high-premium share
            </div>
            <div className="resale-benchmark-bar-wrap" style={{ marginTop: 10, minWidth: 0 }}>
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
        ),
        pill: (
          <>
            <BarChart3 size={14} strokeWidth={1.8} style={{ marginRight: 4 }} aria-hidden="true" />
            Market distribution
          </>
        ),
        footLeft: (
          <>
            Official:&nbsp;<strong>{discoveryStats.official}</strong>
          </>
        ),
        footRight: (
          <>
            Resale:&nbsp;<strong>{discoveryStats.resale}</strong>
          </>
        ),
      }}
      miniCards={[
        {
          icon: <ShieldCheck size={13} strokeWidth={1.8} aria-hidden="true" />,
          label: 'Primary Listings',
          value: discoveryStats.official,
          meta: 'Official organizer/admin inventory',
        },
        {
          icon: <Users size={13} strokeWidth={1.8} aria-hidden="true" />,
          label: 'Community Resale',
          value: discoveryStats.resale,
          meta: 'Secondary peer-to-peer listings',
        },
        {
          icon: <Sparkles size={13} strokeWidth={1.8} aria-hidden="true" />,
          label: 'Fair/At Base',
          value: discoveryStats.fairOrBelow,
          meta: 'At fair premium threshold (<=30%)',
        },
        {
          icon: <TrendingUp size={13} strokeWidth={1.8} aria-hidden="true" />,
          label: 'High Premium',
          value: discoveryStats.highPremium,
          meta: 'Listings above +30% base price',
        },
      ]}
      footerLeft={
        <>
          Avg benchmark:&nbsp;<strong>{benchmarkAvgPrice.toFixed(4)} ETH</strong>
        </>
      }
      footerRight={
        <>
          <span className="resale-insights-footer-chip-dot" />
          Share/copy actions preserve existing snapshot behavior.
        </>
      }
    />
  );
};

export default ResaleBenchmarkCard;
