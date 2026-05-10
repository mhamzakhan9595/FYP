import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../contexts/AuthContext';
import { analyticsAPI } from '../services/analytics.js';
import {
  Activity,
  BarChart3,
  CalendarClock,
  ChartNoAxesCombined,
  CircleDollarSign,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Store,
  Ticket,
  TrendingUp,
  TriangleAlert,
  UserRound,
  Users,
} from 'lucide-react';
import '../Analytics.css';

const formatNumber = (value) => new Intl.NumberFormat('en-US').format(Number(value || 0));
const formatEth = (value) => Number(value || 0).toFixed(4);

const formatDate = (value) => {
  if (!value) return 'N/A';
  return new Date(value).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

const StatCard = ({ title, value, icon: Icon, tone = 'primary', helper, formatValue = formatNumber }) => (
  <motion.div
    className={`analytics-stat-card ${tone}`}
    initial={{ opacity: 0, y: 10 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.25 }}
  >
    <div className="analytics-stat-icon">
      <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
    </div>
    <div className="analytics-stat-content">
      <p className="analytics-stat-title">{title}</p>
      <p className="analytics-stat-value">{formatValue(value)}</p>
      {helper ? <p className="analytics-stat-helper">{helper}</p> : null}
    </div>
  </motion.div>
);

const HorizontalBars = ({ title, items }) => {
  const max = Math.max(1, ...items.map((item) => item.value || 0));

  return (
    <div className="analytics-panel">
      <div className="analytics-panel-header">
        <h3>{title}</h3>
      </div>
      <div className="analytics-bars">
        {items.map((item) => (
          <div className="analytics-bar-row" key={item.key}>
            <div className="analytics-bar-meta">
              <span>{item.key}</span>
              <strong>{formatNumber(item.value)}</strong>
            </div>
            <div className="analytics-bar-track">
              <div
                className="analytics-bar-fill"
                style={{
                  width: `${Math.max(6, (item.value / max) * 100)}%`,
                  background: item.color,
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const Donut = ({ title, items }) => {
  const total = items.reduce((sum, item) => sum + (item.value || 0), 0);
  const gradient = useMemo(() => {
    if (!total) return 'conic-gradient(#e5e7eb 0 100%)';
    let acc = 0;
    const segments = items.map((item) => {
      const start = (acc / total) * 100;
      acc += item.value || 0;
      const end = (acc / total) * 100;
      return `${item.color} ${start}% ${end}%`;
    });
    return `conic-gradient(${segments.join(', ')})`;
  }, [items, total]);

  return (
    <div className="analytics-panel">
      <div className="analytics-panel-header">
        <h3>{title}</h3>
      </div>
      <div className="analytics-donut-layout">
        <div className="analytics-donut" style={{ background: gradient }}>
          <div className="analytics-donut-core">
            <span>{formatNumber(total)}</span>
            <small>Total</small>
          </div>
        </div>
        <div className="analytics-donut-legend">
          {items.map((item) => (
            <div key={item.key} className="analytics-legend-item">
              <span className="analytics-legend-dot" style={{ background: item.color }} />
              <span>{item.key}</span>
              <strong>{formatNumber(item.value)}</strong>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const Skeleton = () => (
  <div className="analytics-skeleton">
    {Array.from({ length: 8 }).map((_, idx) => (
      <div key={`analytics-skeleton-${idx}`} className="analytics-skeleton-card" />
    ))}
  </div>
);

const AnalyticsDashboard = () => {
  const { user, userRole } = useAuth();
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadAnalytics = useCallback(
    async (isRefresh = false) => {
      if (!user?.wallet || !userRole) return;
      try {
        if (isRefresh) setRefreshing(true);
        else setLoading(true);
        setError('');
        const result = await analyticsAPI.getRoleAwareAnalytics({
          role: userRole,
          wallet: user.wallet.toLowerCase(),
        });
        setAnalytics(result);
      } catch (err) {
        console.error('Analytics load failed:', err);
        setError(err?.error || err?.message || 'Failed to load analytics data.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user?.wallet, userRole]
  );

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  if (loading) {
    return (
      <div className="analytics-page">
        <div className="analytics-header">
          <h2>Analytics</h2>
          <p>Loading insights and reports...</p>
        </div>
        <Skeleton />
      </div>
    );
  }

  if (error) {
    return (
      <div className="analytics-page">
        <div className="analytics-header">
          <h2>Analytics</h2>
          <p>Unable to load analytics right now.</p>
        </div>
        <div className="analytics-error">
          <div>
            <TriangleAlert size={18} strokeWidth={1.8} aria-hidden="true" />
            <span>{error}</span>
          </div>
          <button className="btn btn-primary" onClick={() => loadAnalytics()}>
            <RefreshCw size={16} strokeWidth={1.8} aria-hidden="true" />
            Retry
          </button>
        </div>
      </div>
    );
  }

  const stats = analytics?.stats || {};
  const eventStatusDistribution = analytics?.charts?.eventStatusDistribution || [];
  const marketHealth = analytics?.charts?.marketplaceHealth || [];
  const roleDistribution = analytics?.charts?.userRoleDistribution || [];
  const ticketDistribution = analytics?.charts?.ticketUsageDistribution || [];

  const isPlatformScope = analytics?.scope === 'platform';
  const isOrganizerScope = analytics?.scope === 'organizer';

  const platformStatCards = (
    <>
      <StatCard title="Total Users" value={stats.totalUsers} icon={Users} tone="primary" helper="Platform accounts" />
      <StatCard title="Organizers" value={stats.organizers} icon={UserRound} tone="indigo" helper="Role-enabled creators" />
      <StatCard title="Total Events" value={stats.totalEvents} icon={CalendarClock} tone="sky" helper="Tracked events" />
      <StatCard title="Approved Events" value={stats.approvedEvents} icon={ShieldCheck} tone="green" helper={`${stats.approvalRate || 0}% approval rate`} />
      <StatCard title="Pending Events" value={stats.pendingEvents} icon={Activity} tone="amber" helper="Awaiting review" />
      <StatCard title="Tickets Minted" value={stats.ticketsMinted} icon={Ticket} tone="violet" helper={`${stats.usageRate || 0}% used`} />
      <StatCard title="Active Listings" value={stats.activeListings} icon={Store} tone="fuchsia" helper="All marketplace listings" />
      <StatCard
        title="Estimated Revenue (ETH)"
        value={stats.estimatedRevenueEth}
        icon={CircleDollarSign}
        tone="slate"
        helper="Sum of active listing prices (platform)"
        formatValue={formatEth}
      />
    </>
  );

  const organizerStatCards = (
    <>
      <StatCard title="Your events" value={stats.totalEvents} icon={CalendarClock} tone="sky" helper="Created with your wallet" />
      <StatCard title="Approved" value={stats.approvedEvents} icon={ShieldCheck} tone="green" helper={`${stats.approvalRate || 0}% of your submissions`} />
      <StatCard title="Pending review" value={stats.pendingEvents} icon={Activity} tone="amber" helper="Awaiting platform approval" />
      <StatCard title="Rejected" value={stats.rejectedEvents} icon={TriangleAlert} tone="slate" helper="Needs changes or resubmit" />
      <StatCard title="Tickets in your wallet" value={stats.ticketsMinted} icon={Ticket} tone="violet" helper={`${stats.usageRate || 0}% used`} />
      <StatCard title="Your active listings" value={stats.activeListings} icon={Store} tone="fuchsia" helper="Tickets you are selling" />
      <StatCard
        title="Your listing prices (ETH)"
        value={stats.estimatedRevenueEth}
        icon={CircleDollarSign}
        tone="slate"
        helper="Sum of your listing ask prices"
        formatValue={formatEth}
      />
    </>
  );

  const userStatCards = (
    <>
      <StatCard title="Tickets in your wallet" value={stats.ticketsMinted} icon={Ticket} tone="violet" helper={`${stats.usageRate || 0}% used`} />
      <StatCard title="Events you hold tickets for" value={stats.totalEvents} icon={CalendarClock} tone="sky" helper="Distinct events" />
      <StatCard title="Your active listings" value={stats.activeListings} icon={Store} tone="fuchsia" helper="Tickets you are selling" />
      <StatCard
        title="Your listing prices (ETH)"
        value={stats.estimatedRevenueEth}
        icon={CircleDollarSign}
        tone="slate"
        helper="Sum of your listing ask prices"
        formatValue={formatEth}
      />
    </>
  );

  return (
    <div className="analytics-page">
      <div className="analytics-header">
        <div>
          <h2>Analytics</h2>
          <p>{analytics?.headline || 'Insights and reports'}</p>
        </div>
        <button className="btn btn-outline" onClick={() => loadAnalytics(true)} disabled={refreshing}>
          {refreshing ? (
            <Loader2 size={16} strokeWidth={1.8} className="spin" aria-hidden="true" />
          ) : (
            <RefreshCw size={16} strokeWidth={1.8} aria-hidden="true" />
          )}
          Refresh
        </button>
      </div>

      <div className="analytics-stat-grid">
        {isPlatformScope ? platformStatCards : isOrganizerScope ? organizerStatCards : userStatCards}
      </div>

      <div className="analytics-panels-grid">
        {eventStatusDistribution.length > 0 && (isPlatformScope || isOrganizerScope) && (
          <Donut title={isPlatformScope ? 'Event Status (platform)' : 'Your event submissions'} items={eventStatusDistribution} />
        )}
        {isPlatformScope && roleDistribution.length > 0 ? (
          <HorizontalBars title="User Role Distribution" items={roleDistribution} />
        ) : (
          <HorizontalBars title="Your ticket usage" items={ticketDistribution} />
        )}
        <HorizontalBars title={isPlatformScope ? 'Marketplace (platform)' : 'Your marketplace footprint'} items={marketHealth} />
      </div>

      {isPlatformScope ? (
        <div className="analytics-trend-row">
          <div className="analytics-trend-card">
            <div className="analytics-trend-icon">
              <TrendingUp size={16} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div>
              <p className="analytics-trend-label">Recent Users (7d)</p>
              <h4>{formatNumber(stats.recentUsers)}</h4>
            </div>
          </div>
          <div className="analytics-trend-card">
            <div className="analytics-trend-icon sky">
              <ChartNoAxesCombined size={16} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div>
              <p className="analytics-trend-label">Recent Events (7d)</p>
              <h4>{formatNumber(stats.recentEvents)}</h4>
            </div>
          </div>
          <div className="analytics-trend-card">
            <div className="analytics-trend-icon violet">
              <BarChart3 size={16} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div>
              <p className="analytics-trend-label">Blocked Users</p>
              <h4>{formatNumber(stats.blockedUsers)}</h4>
            </div>
          </div>
        </div>
      ) : (
        <div className="analytics-trend-row">
          <div className="analytics-trend-card">
            <div className="analytics-trend-icon sky">
              <ChartNoAxesCombined size={16} strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div>
              <p className="analytics-trend-label">Recent activity window</p>
              <h4>{formatNumber(stats.recentEvents)}</h4>
              <small style={{ color: 'var(--text-tertiary)' }}>Your events created in the last 7 days</small>
            </div>
          </div>
        </div>
      )}

      <div className="analytics-panel">
        <div className="analytics-panel-header">
          <h3>Recent Activity</h3>
        </div>
        {analytics?.recentActivity?.length ? (
          <div className="analytics-activity-list">
            {analytics.recentActivity.map((item) => (
              <div className="analytics-activity-item" key={item.id}>
                <div className={`analytics-activity-dot ${item.type}`} />
                <div>
                  <p>{item.label}</p>
                  <small>{item.description}</small>
                </div>
                <time>{formatDate(item.date)}</time>
              </div>
            ))}
          </div>
        ) : (
          <div className="analytics-empty">
            <BarChart3 size={18} strokeWidth={1.8} aria-hidden="true" />
            <span>No recent activity available for this role yet.</span>
          </div>
        )}
      </div>
    </div>
  );
};

export default AnalyticsDashboard;

