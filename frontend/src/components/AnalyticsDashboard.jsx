import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { useAuth } from '../contexts/AuthContext';
import { analyticsAPI } from '../services/analytics.js';
import blockchainService from '../services/blockchain.js';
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
  Wallet,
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
  const [revenueData, setRevenueData] = useState(null);
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' or 'revenue'
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [withdrawing, setWithdrawing] = useState(false);
  const [withdrawStatus, setWithdrawStatus] = useState('');

  const loadAnalytics = useCallback(
    async (isRefresh = false) => {
      if (!user?.wallet || !userRole) return;
      try {
        if (isRefresh) setRefreshing(true);
        else setLoading(true);
        setError('');
        
        const [result, revResult] = await Promise.all([
          analyticsAPI.getRoleAwareAnalytics({
            role: userRole,
            wallet: user.wallet.toLowerCase(),
          }),
          (userRole === 'organizer' || userRole === 'admin')
            ? analyticsAPI.getOrganizerRevenueAnalytics(user.wallet.toLowerCase())
            : Promise.resolve(null)
        ]);

        setAnalytics(result);
        if (revResult) {
          setRevenueData(revResult);
        }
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

  const handleWithdraw = async () => {
    try {
      setWithdrawing(true);
      setWithdrawStatus('Initiating withdraw on-chain...');
      await blockchainService.withdrawMarketplaceProceeds();
      setWithdrawStatus('Withdrawal successful!');
      await loadAnalytics(true);
    } catch (err) {
      console.error('Withdraw failed:', err);
      setWithdrawStatus(err?.message || 'Withdrawal failed. Check wallet.');
    } finally {
      setWithdrawing(false);
      setTimeout(() => setWithdrawStatus(''), 4000);
    }
  };

  const sortedRevenueEvents = useMemo(() => {
    if (!revenueData?.events) return [];
    return [...revenueData.events]
      .sort((a, b) => Number(a.eventId) - Number(b.eventId))
      .map((ev, index) => ({
        ...ev,
        localEventId: index + 1,
      }));
  }, [revenueData]);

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
const canViewRevenueAnalytics =
  userRole === 'organizer' || userRole === 'admin';
  const getStatusBadge = (event) => {
    if (event.chainLifecycle === 'cancelled' || event.status === 'cancelled') {
      return <span className="status-badge status-cancelled">Cancelled</span>;
    }
    if (event.isActive) {
      return <span className="status-badge status-active">Active</span>;
    }
    return <span className="status-badge status-past">Past</span>;
  };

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

      {canViewRevenueAnalytics  && (
        <div className="analytics-tabs">
          <button
            className={`analytics-tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
            onClick={() => setActiveTab('overview')}
          >
            Overview
          </button>
          <button
            className={`analytics-tab-btn ${activeTab === 'revenue' ? 'active' : ''}`}
            onClick={() => setActiveTab('revenue')}
          >
            Revenue & Earnings
          </button>
        </div>
      )}

      {activeTab === 'overview' ? (
        <>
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
        </>
      ) : (
        <>
          <div className="analytics-stat-grid">
            <StatCard
              title="Lifetime Revenue"
              value={revenueData?.summary?.totalLifetimeRevenue || '0.0000'}
              icon={CircleDollarSign}
              tone="primary"
              helper="Primary sales + royalties - paid refunds"
              formatValue={(v) => `${Number(v).toFixed(4)} ETH`}
            />
            <StatCard
              title="Tickets Sold"
              value={revenueData?.summary?.totalTicketsSold || 0}
              icon={Ticket}
              tone="sky"
              helper="Primary ticket sales count"
            />
            <StatCard
              title="Royalty Earnings"
              value={revenueData?.summary?.totalRoyaltyEarnings || '0.0000'}
              icon={TrendingUp}
              tone="green"
              helper="Secondary market royalties collected"
              formatValue={(v) => `${Number(v).toFixed(4)} ETH`}
            />
            <StatCard
              title="Active Resale Listings"
              value={revenueData?.summary?.totalActiveListings || 0}
              icon={Store}
              tone="violet"
              helper="Tickets listed by holders"
            />
            <StatCard
              title="Withdrawable Balance"
              value={revenueData?.summary?.withdrawableBalance || '0.0000'}
              icon={Wallet}
              tone="indigo"
              helper={
                <div style={{ marginTop: '0.25rem' }}>
                  {parseFloat(revenueData?.summary?.withdrawableBalance || '0') > 0 ? (
                    <button
                      className="btn-withdraw-inline"
                      onClick={handleWithdraw}
                      disabled={withdrawing}
                    >
                      {withdrawing ? (
                        <>
                          <Loader2 size={12} className="spin" style={{ marginRight: '4px' }} />
                          Processing...
                        </>
                      ) : (
                        'Withdraw'
                      )}
                    </button>
                  ) : (
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>No funds to withdraw</span>
                  )}
                  {withdrawStatus && (
                    <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.72rem', color: 'var(--primary)' }}>
                      {withdrawStatus}
                    </p>
                  )}
                </div>
              }
              formatValue={(v) => `${Number(v).toFixed(4)} ETH`}
            />
            <StatCard
              title="Pending Liabilities"
              value={revenueData?.summary?.totalPendingRefunds || '0.0000'}
              icon={TriangleAlert}
              tone="amber"
              helper="Pending or approved unpaid refunds"
              formatValue={(v) => `${Number(v).toFixed(4)} ETH`}
            />
          </div>

          <div className="analytics-panel">
            <div className="analytics-panel-header">
              <h3>Per-Event Analytics Summary</h3>
            </div>
            
            <div className="analytics-table-wrapper">
              <table className="analytics-table">
                <thead>
                  <tr>
                    <th>Event</th>
                    <th>Status</th>
                    <th>Minted / Capacity</th>
                    <th>Remaining</th>
                    <th>Active Resale</th>
                    <th>Primary Sales</th>
                    <th>Royalty Income</th>
                    <th>Refund Impact</th>
                    <th>Net Earnings</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedRevenueEvents.length ? (
                    sortedRevenueEvents.map((ev) => (
                      <tr key={ev.eventId}>
                        <td>
                          <strong>Event #{ev.localEventId}</strong>
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{ev.name}</div>
                        </td>
                        <td>{getStatusBadge(ev)}</td>
                        <td>
                          {ev.ticketsMinted} / {ev.maxTickets || 'Unlimited'}
                        </td>
                        <td>{ev.remainingInventory}</td>
                        <td>{ev.activeResaleListings}</td>
                        <td>{Number(ev.primaryRevenue).toFixed(4)} ETH</td>
                        <td>{Number(ev.resaleRoyaltyRevenue).toFixed(4)} ETH</td>
                        <td>{Number(ev.refundImpact).toFixed(4)} ETH</td>
                        <td>
                          <strong style={{ color: parseFloat(ev.combinedEarnings) >= 0 ? '#10b981' : '#ef4444' }}>
                            {Number(ev.combinedEarnings).toFixed(4)} ETH
                          </strong>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={9} style={{ textAlign: 'center', padding: '2rem' }}>
                        No events found for this organizer account.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default AnalyticsDashboard;

