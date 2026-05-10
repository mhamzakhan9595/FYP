import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  LayoutGrid,
  Search,
  CalendarDays,
  Tag,
  ListOrdered,
  Radio,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import './MarketplaceLayout.css';
import MarketplaceWalletInfo from './MarketplaceWalletInfo';
import MarketplaceChromeBar from './MarketplaceChromeBar';
import { defaultChromeForPath } from '../../utils/marketplaceChromeDefaults.js';

const nav = [
  { to: '/marketplace', end: true, label: 'Overview', icon: LayoutGrid },
  { to: '/marketplace/browse', end: false, label: 'Browse tickets', icon: Search },
  {
    to: '/marketplace/events',
    end: false,
    label: 'Events',
    icon: CalendarDays,
    isActivePath: (p) =>
      p.startsWith('/marketplace/events') || /^\/marketplace\/event\//.test(p),
  },
  { to: '/marketplace/sell', end: false, label: 'Sell Tickets', icon: Tag },
  { to: '/marketplace/my-listings', end: false, label: 'My listings', icon: ListOrdered },
  { to: '/marketplace/activity', end: false, label: 'Marketplace Feed', icon: Radio },
];

/**
 * Shell for the Ticket Economy Hub. Child routes render in <Outlet />.
 * Redirects legacy ?tab=sell on /marketplace to /marketplace/sell.
 */
const MarketplaceLayout = () => {
  const { backendStatus } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [chrome, setChrome] = useState(() => defaultChromeForPath(location.pathname));

  useEffect(() => {
    if (location.pathname !== '/marketplace') return;
    const tab = searchParams.get('tab');
    if (tab === 'sell') {
      navigate('/marketplace/sell', { replace: true });
    }
  }, [location.pathname, searchParams, navigate]);

  useEffect(() => {
    setChrome(defaultChromeForPath(location.pathname));
  }, [location.pathname]);

  const mergeChrome = useCallback((patch) => {
    setChrome((prev) => ({ ...prev, ...patch }));
  }, []);

  const outletContext = useMemo(() => ({ mergeChrome }), [mergeChrome]);

  return (
    <div className="mp-layout ticket-ui">
      <div className="mp-subnav-wrap">
        <div className="mp-subnav-row">
          <div className="mp-subnav" role="navigation" aria-label="Marketplace">
            {nav.map(({ to, end, label, icon: Icon, isActivePath }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  (isActivePath ? isActivePath(location.pathname) : isActive) ? 'active' : ''
                }
              >
                <span className="mp-nav-icon">
                  <Icon size={15} strokeWidth={1.8} aria-hidden />
                </span>
                {label}
              </NavLink>
            ))}
          </div>
          <MarketplaceWalletInfo />
        </div>

        <div className="mp-subnav-footer">
          <div
            className={`connection-status mp-api-status${backendStatus ? ' mp-api-status--ok' : ' mp-api-status--offline'}`}
            role="status"
            aria-live="polite"
          >
            <div className={`status-dot ${backendStatus ? 'connected' : 'error'}`} />
            <span className="status-text">
              {backendStatus ? 'Connected' : 'Backend Offline'}
            </span>
          </div>
        </div>

        <MarketplaceChromeBar chrome={chrome} />
      </div>

      <Outlet context={outletContext} />
    </div>
  );
};

export default MarketplaceLayout;
