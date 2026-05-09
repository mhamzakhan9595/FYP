import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  BarChart3,
  Ticket,
  CalendarDays,
  CalendarRange,
  Briefcase,
  ShoppingBag,
  QrCode,
  LogOut,
} from 'lucide-react';
import ThemeToggle from './ui/ThemeToggle';
import NotificationBell from './NotificationBell.jsx';
import SupportReportModal from './SupportReportModal.jsx';

const ProfessionalNavbar = () => {
  const { user, logout, backendStatus, userRole } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 10);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: BarChart3, path: '/dashboard', roles: ['user', 'organizer', 'admin'] },
    { id: 'browse-events', label: 'Browse events', icon: CalendarRange, path: '/marketplace/events', roles: ['user', 'organizer', 'admin'] },
    { id: 'organizer', label: 'Organizer Hub', icon: Briefcase, path: '/organizer', roles: ['organizer', 'admin'] },
    { id: 'organizer-events', label: 'My Events', icon: CalendarDays, path: '/organizer/events', roles: ['organizer', 'admin'] },
    { id: 'tickets', label: 'My Tickets', icon: Ticket, path: '/tickets', roles: ['user', 'organizer', 'admin'] },
    { id: 'marketplace', label: 'Marketplace', icon: ShoppingBag, path: '/marketplace', roles: ['user', 'organizer', 'admin'] },
  ];

  const visibleNavItems = navItems.filter((item) => !userRole || item.roles.includes(userRole));

  const getActiveTab = () => {
    const p = location.pathname;
    const exact = visibleNavItems.find((item) => p === item.path);
    if (exact) return exact.id;
    if (visibleNavItems.some((i) => i.id === 'browse-events') && (p.startsWith('/marketplace/events') || /^\/marketplace\/event\//.test(p))) {
      return 'browse-events';
    }
    if (visibleNavItems.some((i) => i.id === 'marketplace') && p.startsWith('/marketplace')) return 'marketplace';
    if (visibleNavItems.some((i) => i.id === 'tickets') && p.startsWith('/tickets')) return 'tickets';
    if (visibleNavItems.some((i) => i.id === 'organizer-events') && p.startsWith('/organizer/events')) return 'organizer-events';
    if (
      visibleNavItems.some((i) => i.id === 'organizer') &&
      p.startsWith('/organizer') &&
      !p.startsWith('/organizer/events')
    ) {
      return 'organizer';
    }
    if (p.startsWith('/analytics')) return 'dashboard';
    if (p.startsWith('/apply-organizer')) return 'dashboard';
    if (p.startsWith('/admin')) return 'dashboard';
    return 'dashboard';
  };

  const handleTabChange = (path) => {
    navigate(path);
    setMobileMenuOpen(false);
  };

  const handleLogout = () => {
    logout();
    navigate('/connect');
  };

  const formatAddress = (address) => {
    if (!address) return '';
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  };

  return (
    <>
      <nav className={`navbar ${scrolled ? 'navbar-scrolled' : ''}`}>
        <div className="container">
          <div className="navbar-inner">
            {/* Logo */}
            <div className="navbar-brand">
              <motion.div 
                className="logo"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.3 }}
                onClick={() => navigate('/dashboard')}
                style={{ cursor: 'pointer' }}
              >
                <div className="logo-icon">
                  <span className="icon-chip icon-chip--ticket icon-chip--on-dark">
                    <Ticket size={14} strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  {backendStatus ? (
                    <div className="logo-pulse connected"></div>
                  ) : (
                    <div className="logo-pulse error"></div>
                  )}
                </div>
                <div className="logo-text">
                  <span className="logo-title">BlockPass</span>
                  <p className="logo-subtitle">
                    {backendStatus ? 'NFT Ticketing Platform' : 'Backend Offline'}
                  </p>
                </div>
              </motion.div>
              
              <div className="navbar-brand-actions">
                <ThemeToggle className="navbar-theme-toggle" />
                {/* Mobile Menu Toggle */}
                <button 
                  className="mobile-menu-toggle"
                  onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                  aria-label="Toggle menu"
                >
                  <div className={`hamburger ${mobileMenuOpen ? 'open' : ''}`}>
                    <span></span>
                    <span></span>
                    <span></span>
                  </div>
                </button>
              </div>
            </div>

            {/* Desktop Navigation */}
            <div className="navbar-content">
              {/* Navigation Items */}
              <div className="nav-items">
                {visibleNavItems.map((item) => (
                  <motion.button
                    key={item.id}
                    className={`nav-item ${getActiveTab() === item.id ? 'active' : ''}`}
                    onClick={() => handleTabChange(item.path)}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                  >
                    <span className={`nav-item-icon icon-chip icon-chip--sm ${item.id.includes('marketplace') ? 'icon-chip--market' : item.id === 'browse-events' || item.id === 'organizer-events' ? 'icon-chip--event' : item.id === 'tickets' ? 'icon-chip--ticket' : item.id === 'organizer' ? 'icon-chip--admin' : ''}`}>
                      <item.icon size={12} strokeWidth={1.8} aria-hidden="true" />
                    </span>
                    <span className="nav-item-label">{item.label}</span>
                  </motion.button>
                ))}
              </div>

              <ThemeToggle className="navbar-theme-toggle navbar-theme-toggle--desktop" />

              {user && (
                <div className="navbar-inline-tools-desktop" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <NotificationBell />
                  <button type="button" className="bp-nav-text-btn" onClick={() => setSupportOpen(true)}>
                    Support
                  </button>
                </div>
              )}

              {/* Wallet Section */}
              {user && (
                <motion.div 
                  className="wallet-section"
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.1 }}
                >
                  <div className="wallet-info">
                    <div className="connection-status">
                      <div className={`status-dot ${backendStatus ? 'connected' : 'error'}`}></div>
                      <span className="status-text">
                        {backendStatus ? 'Connected' : 'Backend Offline'}
                      </span>
                    </div>
                    <div className="wallet-address">
                      <span className="icon-chip icon-chip--sm icon-chip--admin">
                        <QrCode className="wallet-icon" size={12} strokeWidth={1.8} aria-hidden="true" />
                      </span>
                      <span className="address-text">
                        {formatAddress(user.wallet)}
                      </span>
                    </div>
                  </div>
                  <motion.button
                    className="disconnect-btn"
                    onClick={handleLogout}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                  >
                    <span className="icon-chip icon-chip--sm icon-chip--danger">
                      <LogOut size={12} strokeWidth={1.8} aria-hidden="true" />
                    </span>
                  </motion.button>
                </motion.div>
              )}
            </div>
          </div>
        </div>
      </nav>

      {/* Mobile Menu */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div 
            className="mobile-menu"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.3 }}
          >
            <div className="container">
              <div className="mobile-menu-content">
                {user && (
                  <div className="mobile-menu-tools" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0 12px', borderBottom: '1px solid var(--border-subtle, rgba(148,163,184,0.25))' }}>
                    <NotificationBell />
                    <button type="button" className="bp-nav-text-btn" onClick={() => { setSupportOpen(true); setMobileMenuOpen(false); }}>
                      Support
                    </button>
                  </div>
                )}
                {visibleNavItems.map((item) => (
                  <button
                    key={item.id}
                    className={`mobile-nav-item ${getActiveTab() === item.id ? 'active' : ''}`}
                    onClick={() => handleTabChange(item.path)}
                  >
                    <span className={`mobile-nav-icon icon-chip icon-chip--sm ${item.id.includes('marketplace') ? 'icon-chip--market' : item.id === 'browse-events' || item.id === 'organizer-events' ? 'icon-chip--event' : item.id === 'tickets' ? 'icon-chip--ticket' : item.id === 'organizer' ? 'icon-chip--admin' : ''}`}>
                      <item.icon size={12} strokeWidth={1.8} aria-hidden="true" />
                    </span>
                    <span className="mobile-nav-label">{item.label}</span>
                  </button>
                ))}
                
                {user && (
                  <div className="mobile-wallet-section">
                    <div className="mobile-wallet-info">
                      <div className="connection-status">
                        <div className={`status-dot ${backendStatus ? 'connected' : 'error'}`}></div>
                        <span>{backendStatus ? 'Connected' : 'Offline'}: {formatAddress(user.wallet)}</span>
                      </div>
                      <button 
                        className="mobile-disconnect-btn"
                        onClick={handleLogout}
                      >
                        Logout
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <SupportReportModal open={supportOpen} onClose={() => setSupportOpen(false)} />
    </>
  );
};

export default ProfessionalNavbar;