import React, { useEffect } from 'react';
import { NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  LayoutGrid,
  Search,
  CalendarDays,
  Tag,
  ListOrdered,
  Activity,
  ChevronRight,
  Home,
} from 'lucide-react';
import './MarketplaceLayout.css';

const nav = [
  { to: '/marketplace', end: true, label: 'Hub', icon: LayoutGrid },
  { to: '/marketplace/browse', end: false, label: 'Buy Ticket', icon: Search },
  {
    to: '/marketplace/events',
    end: false,
    label: 'All Events',
    icon: CalendarDays,
    isActivePath: (p) => p === '/marketplace/events' || /^\/marketplace\/event\//.test(p),
  },
  { to: '/marketplace/sell', end: false, label: 'Sell Tickets', icon: Tag },
  { to: '/marketplace/my-listings', end: false, label: 'My listings', icon: ListOrdered },
  { to: '/marketplace/activity', end: false, label: 'Activity', icon: Activity },
];

/**
 * Shell for the Ticket Economy Hub. Child routes render in <Outlet />.
 * Redirects legacy ?tab=sell on /marketplace to /marketplace/sell.
 */
const MarketplaceLayout = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  useEffect(() => {
    if (location.pathname !== '/marketplace') return;
    const tab = searchParams.get('tab');
    if (tab === 'sell') {
      navigate('/marketplace/sell', { replace: true });
    }
  }, [location.pathname, searchParams, navigate]);

  const crumbs = [{ to: '/dashboard', label: 'Dashboard' }, { to: '/marketplace', label: 'Ticket Economy' }];
  const sub = nav.find((n) => {
    if (n.isActivePath) return n.isActivePath(location.pathname);
    if (n.end) return location.pathname === n.to;
    return location.pathname.startsWith(n.to);
  }) || null;

  return (
    <div className="mp-layout ticket-ui">
      <nav className="mp-breadcrumbs" aria-label="Breadcrumb">
        <Home size={14} strokeWidth={1.8} aria-hidden />
        {crumbs.map((c, i) => (
          <React.Fragment key={c.to}>
            {i > 0 && <span className="mp-breadcrumbs-sep"><ChevronRight size={14} strokeWidth={1.8} /></span>}
            <NavLink to={c.to}>{c.label}</NavLink>
          </React.Fragment>
        ))}
        {sub && location.pathname !== '/marketplace' && (
          <>
            <span className="mp-breadcrumbs-sep"><ChevronRight size={14} strokeWidth={1.8} /></span>
            <span style={{ color: '#e2e8f0' }}>
              {/^\/marketplace\/event\//.test(location.pathname) ? 'Event' : sub.label}
            </span>
          </>
        )}
      </nav>

      <div className="mp-subnav-wrap">
        <div className="mp-subnav" role="navigation" aria-label="Marketplace sections">
          {nav.map(({ to, end, label, icon: Icon, isActivePath }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                (isActivePath ? isActivePath(location.pathname) : isActive) ? 'active' : ''
              }
            >
              <span className="mp-nav-icon"><Icon size={15} strokeWidth={1.8} aria-hidden /></span>
              {label}
            </NavLink>
          ))}
        </div>
      </div>

      <Outlet />
    </div>
  );
};

export default MarketplaceLayout;
