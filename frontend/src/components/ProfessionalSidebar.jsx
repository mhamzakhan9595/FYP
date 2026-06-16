import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate, useLocation } from 'react-router-dom';
import { ticketsAPI } from '../services/api.js';
import blockchainService from '../services/blockchain.js';
import {
  Activity,
  BarChart3,
  CalendarDays,
  Ticket,
  ShoppingBag,
  FileText,
  Briefcase,
  Wallet,
  ShieldCheck,
  Banknote,
  LogOut,
  ChevronRight,
  ChevronLeft,
  ScanLine,
} from 'lucide-react';
import { validatorAPI } from '../services/api.js';
import '../AvailableEvents.css';
import '../Common.css';
import './ProfessionalSidebar.css';

const ProfessionalSidebar = ({ isCollapsed = false, onToggleCollapse }) => {
  const { user, logout, userRole } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState({ tickets: 0, balance: '0.00' });
  const [isValidator, setIsValidator] = useState(false);

  const ALL_MENU_ITEMS = [
    { id: 'dashboard', icon: BarChart3, label: 'Home', path: '/dashboard', roles: ['user', 'organizer', 'admin'] },

    { id: 'analytics', icon: Activity, label: 'Analytics', path: '/analytics', roles: ['organizer', 'admin']},
    { id: 'events', icon: CalendarDays, label: 'Browse events', path: '/marketplace/events', roles: ['user', 'organizer', 'admin'] },
    { id: 'tickets', icon: Ticket, label: 'My Tickets', path: '/tickets', roles: ['user', 'organizer', 'admin'] },
    { id: 'refunds', icon: Banknote, label: 'Refunds', path: '/refunds', roles: ['user', 'organizer', 'admin'] },
    { id: 'marketplace', icon: ShoppingBag, label: 'Marketplace', path: '/marketplace', roles: ['user', 'organizer', 'admin'] },
    { id: 'apply-organizer', icon: FileText, label: 'Become Organizer', path: '/apply-organizer', roles: ['user'] },
    { id: 'organizer', icon: Briefcase, label: 'Organizer Hub', path: '/organizer', roles: ['organizer', 'admin'] },
    { id: 'marketplace-sell', icon: Wallet, label: 'Sell Tickets', path: '/marketplace/sell', roles: ['user', 'organizer', 'admin'] },
    { id: 'admin', icon: ShieldCheck, label: 'Admin Panel', path: '/admin', roles: ['admin'] },
    // Validator item is conditionally shown via isValidator state (on-chain check)
    { id: 'validator', icon: ScanLine, label: 'Validator Panel', path: '/validator', roles: ['user', 'organizer', 'admin'], validatorOnly: true },
  ];

  const menuItems = ALL_MENU_ITEMS.filter((item) => {
    if (!user) {
      return item.id === 'events' || item.id === 'marketplace';
    }
    // Validator item only visible when the user is confirmed as an on-chain validator
    if (item.validatorOnly) return isValidator;
    return !userRole || item.roles.includes(userRole);
  });

  useEffect(() => {
    if (user?.wallet) {
      loadData();
      checkValidatorStatus();
    }
  }, [user?.wallet]);

  const loadData = async () => {
    try {
      setLoading(true);
      const ticketsRes = await ticketsAPI.getOwnedTickets(user.wallet);
      const tickets = ticketsRes.tickets || [];
      const balance = await blockchainService.getRealBalance() || '0.00';
      setStats({ tickets: tickets.length, balance });
    } catch (error) {
      console.error('Error loading sidebar data:', error);
    } finally {
      setLoading(false);
    }
  };

  const checkValidatorStatus = async () => {
    try {
      const res = await validatorAPI.getEvents();
      setIsValidator((res.events || []).length > 0);
    } catch {
      setIsValidator(false);
    }
  };

  const handleNavigation = (path) => {
    navigate(path);
    if (isCollapsed && onToggleCollapse) onToggleCollapse();
  };

  const handleLogout = () => {
    logout(true);
  };

  const getActiveTab = () => {
    const p = location.pathname;
    const byExact = menuItems.find((item) => item.path === p);
    if (byExact) return byExact.id;
    if (
      menuItems.some((i) => i.id === 'events') &&
      (p.startsWith('/marketplace/events') || /^\/marketplace\/event\//.test(p))
    ) {
      return 'events';
    }
    if (menuItems.some((i) => i.id === 'marketplace-sell') && p.startsWith('/marketplace/sell')) return 'marketplace-sell';
    if (menuItems.some((i) => i.id === 'marketplace') && p.startsWith('/marketplace')) return 'marketplace';
    if (menuItems.some((i) => i.id === 'tickets') && p.startsWith('/tickets')) return 'tickets';
    if (menuItems.some((i) => i.id === 'refunds') && p.startsWith('/refunds')) return 'refunds';
    if (menuItems.some((i) => i.id === 'organizer') && p.startsWith('/organizer')) return 'organizer';
    if (menuItems.some((i) => i.id === 'analytics') && p.startsWith('/analytics')) return 'analytics';
    if (menuItems.some((i) => i.id === 'apply-organizer') && p.startsWith('/apply-organizer')) return 'apply-organizer';
    if (menuItems.some((i) => i.id === 'admin') && p.startsWith('/admin')) return 'admin';
    if (menuItems.some((i) => i.id === 'validator') && p.startsWith('/validator')) return 'validator';
    return 'dashboard';
  };

  const activeId = getActiveTab();
  const formatAddress = (address) => (address ? `${address.slice(0, 6)}...${address.slice(-4)}` : '');

  const roleBadge = {
    admin: {
      bg: 'color-mix(in srgb, var(--warning-dark) 16%, transparent)',
      color: 'var(--warning-dark)',
      label: 'Admin',
    },
    organizer: {
      bg: 'color-mix(in srgb, var(--success-dark) 16%, transparent)',
      color: 'var(--success-dark)',
      label: 'Organizer',
    },
    user: {
      bg: 'color-mix(in srgb, var(--primary) 16%, transparent)',
      color: 'var(--primary-dark)',
      label: 'User',
    },
  };
  const badge = roleBadge[userRole] || roleBadge.user;

  const navIconClass = (item) =>
    `icon-chip icon-chip--sm ${item.id === 'admin' ? 'icon-chip--admin' : item.id.includes('marketplace') ? 'icon-chip--market' : item.id === 'events' ? 'icon-chip--event' : item.id === 'tickets' ? 'icon-chip--ticket' : ''}`;

  if (isCollapsed) {
    return (
      <aside className="professional-sidebar collapsed" aria-label="Main navigation">
        <div className="professional-sidebar__logo-only" onClick={() => navigate('/dashboard')} role="presentation">
          <span className="icon-chip icon-chip--ticket icon-chip--lg">
            <Ticket size={18} strokeWidth={1.8} aria-hidden="true" />
          </span>
        </div>
        <div className="professional-sidebar__rail">
          {menuItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`professional-sidebar__rail-btn ${activeId === item.id ? 'professional-sidebar__rail-btn--active' : ''}`}
              onClick={() => handleNavigation(item.path)}
              title={item.label}
            >
              <span className={navIconClass(item)}>
                <item.icon size={14} strokeWidth={1.8} aria-hidden="true" />
              </span>
            </button>
          ))}
        </div>
        <button type="button" className="professional-sidebar__expand" onClick={onToggleCollapse} aria-label="Expand sidebar">
          <ChevronRight size={20} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </aside>
    );
  }

  return (
    <aside className="professional-sidebar" aria-label="Main navigation">
      <div className="professional-sidebar__header">
        <div className="professional-sidebar__header-row">
          <div className="professional-sidebar__brand" onClick={() => navigate('/dashboard')} role="presentation">
            <span className="icon-chip icon-chip--ticket icon-chip--lg">
              <Ticket size={18} strokeWidth={1.8} aria-hidden="true" />
            </span>
            <div>
              <h3 className="professional-sidebar__brand-title">BlockPass</h3>
              <p className="professional-sidebar__brand-sub">Marketplace</p>
              
            </div>
          </div>
          <button type="button" className="professional-sidebar__icon-btn" onClick={onToggleCollapse} aria-label="Collapse sidebar">
            <ChevronLeft size={18} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>

        {user && (
          <div className="professional-sidebar__user-card">
            <div className="professional-sidebar__wallet-line">{formatAddress(user.wallet)}</div>
            <div
              className="professional-sidebar__role-badge"
              style={{ background: badge.bg, color: badge.color }}
            >
              {badge.label.toUpperCase()}
            </div>
          </div>
        )}
      </div>

      {!loading && user && (
        <div className="professional-sidebar__stats">
          <div className="professional-sidebar__stat professional-sidebar__stat--tickets">
            <div className="professional-sidebar__stat-val">{stats.tickets}</div>
            <div className="professional-sidebar__stat-label">Tickets</div>
          </div>
          <div className="professional-sidebar__stat professional-sidebar__stat--balance">
            <div className="professional-sidebar__stat-val professional-sidebar__stat-val--sm">{stats.balance}</div>
            <div className="professional-sidebar__stat-label">ETH</div>
          </div>

        </div>
      )}

      <nav className="professional-sidebar__nav-wrap">
        <div className="professional-sidebar__nav-label">NAVIGATION</div>
        {menuItems.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`professional-sidebar__nav-btn ${activeId === item.id ? 'professional-sidebar__nav-btn--active' : ''} ${item.id === 'admin' && activeId !== 'admin' ? 'professional-sidebar__nav-btn--admin-hint' : ''} ${item.id === 'validator' && activeId !== 'validator' ? 'professional-sidebar__nav-btn--validator-hint' : ''}`}
            onClick={() => handleNavigation(item.path)}
          >
            <span className={navIconClass(item)}>
              <item.icon size={14} strokeWidth={1.8} aria-hidden="true" />
            </span>
            {item.label}
            {item.id === 'admin' && <span className="professional-sidebar__nav-admin-tag">ADMIN</span>}
            {item.id === 'validator' && <span className="professional-sidebar__nav-validator-tag">SCAN</span>}
          </button>
        ))}
      </nav>

      <div className="professional-sidebar__footer">
        {user && (
          <button type="button" className="professional-sidebar__logout" onClick={handleLogout}>
            <span className="icon-chip icon-chip--sm icon-chip--danger">
              <LogOut size={13} strokeWidth={1.8} aria-hidden="true" />
            </span>
            Logout
          </button>
        )}
      </div>
    </aside>
  );
};

export default ProfessionalSidebar;
