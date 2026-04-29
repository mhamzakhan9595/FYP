import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate, useLocation } from 'react-router-dom';

const ProfessionalNavbar = () => {
  const { user, logout, backendStatus } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 10);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const navItems = [
  { id: 'dashboard', label: 'Dashboard', icon: '📊', path: '/dashboard' },
  { id: 'tickets', label: 'My Tickets', icon: '🎫', path: '/tickets' },
    { id: 'organizer-events', label: 'My Events', icon: '📅', path: '/organizer/events' },

  { id: 'events', label: 'Events', icon: '📅', path: '/events' },
//{ id: 'organizer-manage', label: 'Event Management', icon: '⚙️', path: '/organizer/manage' },
  { id: 'organizer', label: 'Organizer', icon: '🏢', path: '/organizer' },
 // { id: 'marketplace', label: 'Marketplace', icon: '🛒', path: '/marketplace' },

{ id: 'marketplace-browse', label: 'Browse Market', icon: '🛒', path: '/marketplace/browse' },
{ id: 'marketplace-sell', label: 'Sell Tickets', icon: '💰', path: '/marketplace/sell' },

];

  const getActiveTab = () => {
    return navItems.find(item => location.pathname === item.path)?.id || 'dashboard';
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
                  <span className="logo-emoji">🎫</span>
                  {backendStatus ? (
                    <div className="logo-pulse connected"></div>
                  ) : (
                    <div className="logo-pulse error"></div>
                  )}
                </div>
                <div className="logo-text">
                  <h1 className="logo-title">BlockPass</h1>
                  <p className="logo-subtitle">
                    {backendStatus ? 'NFT Ticketing Platform' : 'Backend Offline'}
                  </p>
                </div>
              </motion.div>
              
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

            {/* Desktop Navigation */}
            <div className="navbar-content">
              {/* Navigation Items */}
              <div className="nav-items">
                {navItems.map((item) => (
                  <motion.button
                    key={item.id}
                    className={`nav-item ${getActiveTab() === item.id ? 'active' : ''}`}
                    onClick={() => handleTabChange(item.path)}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                  >
                    <span className="nav-item-icon">{item.icon}</span>
                    <span className="nav-item-label">{item.label}</span>
                    {getActiveTab() === item.id && (
                      <motion.div 
                        className="nav-item-indicator"
                        layoutId="nav-indicator"
                        initial={false}
                        transition={{ type: "spring", stiffness: 500, damping: 30 }}
                      />
                    )}
                  </motion.button>
                ))}
              </div>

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
                      <svg className="wallet-icon" viewBox="0 0 24 24" fill="none">
                        <path d="M21 12C21 16.9706 16.9706 21 12 21C7.02944 21 3 16.9706 3 12C3 7.02944 7.02944 3 12 3C16.9706 3 21 7.02944 21 12Z" 
                              stroke="currentColor" strokeWidth="2"/>
                        <path d="M16 12C16 14.2091 14.2091 16 12 16C9.79086 16 8 14.2091 8 12C8 9.79086 9.79086 8 12 8C14.2091 8 16 9.79086 16 12Z" 
                              stroke="currentColor" strokeWidth="2"/>
                      </svg>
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
                {navItems.map((item) => (
                  <button
                    key={item.id}
                    className={`mobile-nav-item ${getActiveTab() === item.id ? 'active' : ''}`}
                    onClick={() => handleTabChange(item.path)}
                  >
                    <span className="mobile-nav-icon">{item.icon}</span>
                    <span className="mobile-nav-label">{item.label}</span>
                    {getActiveTab() === item.id && <div className="mobile-nav-indicator" />}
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
    </>
  );
};

export default ProfessionalNavbar;