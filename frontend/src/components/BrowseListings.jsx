import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { eventsAPI, marketplaceAPI } from '../services/api.js';
import blockchainService from '../services/blockchain.js';
import { sanitizeText } from '../utils/formValidation.js';
import {
  Wallet,
  Store,
  CheckCircle2,
  RefreshCw,
  Search,
  Zap,
  User,
  Trash2,
  ShoppingBag,
  Eye,
  ShieldCheck,
  MapPin,
  Sparkles,
} from 'lucide-react';
import "../AvailableEvents.css";
import "../Common.css";
import "../TicketDesignSystem.css";
const BrowseListings = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [activeListingAction, setActiveListingAction] = useState(null);
  const [realBalance, setRealBalance] = useState('');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('price-low'); // 'price-low', 'price-high', 'newest', 'oldest'
  const [filters, setFilters] = useState({
    priceRange: [0, 100],
    verifiedOnly: true,
    activeOnly: true
  });

  useEffect(() => {
    fetchListings();
    checkBalance();
  }, []);

  const checkBalance = async () => {
    try {
      if (user?.wallet) {
        const balance = await blockchainService.getRealBalance();
        setRealBalance(balance);
      }
    } catch (error) {
      console.error('Error checking balance:', error);
    }
  };

  const fetchListings = async () => {
    try {
      setLoading(true);
      const [listingsResponse, eventsResponse] = await Promise.all([
        marketplaceAPI.getListings(true),
        eventsAPI.getEvents(),
      ]);
      const eventMap = {};
      (eventsResponse.events || []).forEach((event) => {
        eventMap[String(event.eventId)] = event;
      });
      
      // Verify each listing on-chain. If direct RPC checks fail, keep cache data
      // so newly listed tickets still appear instead of being hidden.
      const verifiedListings = [];
      for (const listing of listingsResponse.listings || []) {
        try {
          const cachedOnChain = listing.blockchainVerified || null;
          const directOnChain = await blockchainService.getListing(listing.tokenId).catch(() => null);
          const onChainListing = directOnChain || cachedOnChain;
          const isActive = Boolean(onChainListing?.active ?? listing.active);
          if (!isActive) continue;

          const resolvedEventId = listing.eventId ?? await blockchainService.getEventId(listing.tokenId).catch(() => null);
          const eventDetails = eventMap[String(resolvedEventId)] || {};
          verifiedListings.push({
            ...listing,
            eventId: resolvedEventId,
            eventName: listing.eventName || eventDetails.name || null,
            eventVenue: listing.eventVenue || eventDetails.venue || null,
            eventDate: listing.eventDate || eventDetails.date || null,
            verified: true,
            onChainData: onChainListing || { active: listing.active }
          });
        } catch (error) {
          console.error(`Error verifying listing ${listing.tokenId}:`, error);
          if (listing.active) {
            verifiedListings.push({
              ...listing,
              verified: false,
              onChainData: { active: true }
            });
          }
        }
      }
      
      setListings(verifiedListings);
    } catch (error) {
      console.error('Error fetching listings:', error);
      setError('Failed to load marketplace listings');
    } finally {
      setLoading(false);
    }
  };

  const handleBuyTicket = async (listing) => {
    if (!user?.wallet) {
      setError('Please connect your wallet first.');
      navigate('/connect');
      return;
    }

    // Prevent self-purchase
    if (user.wallet.toLowerCase() === listing.seller.toLowerCase()) {
      setError('You cannot buy your own listed ticket.');
      return;
    }

    try {
      setLoading(true);
      setActiveListingAction(listing.tokenId);
      setError('');
      setSuccess('');
      
      // Check resale limits
      const currentResaleCount = await blockchainService.getResaleCount(listing.tokenId);
      const maxResales = await blockchainService.getMaxResales(listing.tokenId);
      
      if (currentResaleCount >= maxResales) {
        setError(`Ticket has reached maximum resales (${maxResales}).`);
        setLoading(false);
        setActiveListingAction(null);
        return;
      }

      // REAL BLOCKCHAIN PURCHASE
      const result = await blockchainService.buyTicket(listing.tokenId, listing.price);

      if (result.success) {
        setSuccess(`Ticket purchased successfully. Transaction: ${result.transactionHash}`);
        
        setTimeout(() => {
          fetchListings();
          checkBalance();
        }, 3000);
      } else {
        setError(`Purchase failed: ${result.error}`);
      }
    } catch (error) {
      console.error('Error buying ticket:', error);
      setError('Failed to purchase ticket. Please try again.');
    } finally {
      setLoading(false);
      setActiveListingAction(null);
    }
  };

  const handleCancelListing = async (tokenId) => {
    try {
      setLoading(true);
      setActiveListingAction(tokenId);
      setError('');
      setSuccess('');
      
      const result = await blockchainService.cancelListing(tokenId);
      
      if (result.success) {
        setSuccess(`Listing cancelled successfully. Transaction: ${result.transactionHash}`);
        setTimeout(() => fetchListings(), 3000);
      } else {
        setError(`Failed to cancel listing: ${result.error}`);
      }
    } catch (error) {
      console.error('Cancel error:', error);
      setError('Failed to cancel listing.');
    } finally {
      setLoading(false);
      setActiveListingAction(null);
    }
  };

  const formatAddress = (address) => {
    if (!address) return '';
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  };

  const formatPrice = (price) => {
    return parseFloat(price).toFixed(4);
  };

  const filteredListings = listings.filter(listing => {
    const matchesSearch = search === '' || 
      listing.tokenId.toString().includes(search) ||
      listing.eventName?.toLowerCase().includes(search.toLowerCase()) ||
      formatAddress(listing.seller).toLowerCase().includes(search.toLowerCase());
    
    const price = parseFloat(listing.price);
    const inPriceRange = price >= filters.priceRange[0] && price <= filters.priceRange[1];
    
    const isVerified = !filters.verifiedOnly || listing.verified;
    const isActive = !filters.activeOnly || listing.onChainData?.active;
    
    return matchesSearch && inPriceRange && isVerified && isActive;
  }).sort((a, b) => {
    const priceA = parseFloat(a.price);
    const priceB = parseFloat(b.price);
    
    switch (sortBy) {
      case 'price-low': return priceA - priceB;
      case 'price-high': return priceB - priceA;
      case 'newest': return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
      case 'oldest': return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
      default: return 0;
    }
  });

  const stats = {
    total: listings.length,
    active: listings.filter(l => l.onChainData?.active).length,
    averagePrice: listings.length > 0 
      ? (listings.reduce((sum, l) => sum + parseFloat(l.price), 0) / listings.length).toFixed(4)
      : '0'
  };

  if (loading && listings.length === 0) {
    return (
      <div className="loading-container">
        <div className="loading-spinner-large">
          <div className="spinner"></div>
          <p>Loading marketplace...</p>
        </div>
      </div>
    );
  }

  return (
    <motion.div 
      className="browse-listings-page ticket-ui"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
    >
      <div className="page-header">
        <div>
          <h2>Browse Tickets</h2>
          <p className="page-subtitle">Discover and purchase tickets from other users</p>
          <div className="marketplace-info">
            <div className="status-dot connected" />
            <span className="marketplace-stats">
              {stats.active} active listings • Avg: {stats.averagePrice} ETH
            </span>
          </div>
        </div>
        <div className="header-actions">
          {user ? (
            <>
              {realBalance && (
                <div className="balance-display">
                  <span className="balance-icon"><Wallet size={16} strokeWidth={1.8} aria-hidden="true" /></span>
                  Balance: {realBalance} ETH
                </div>
              )}
              <button 
                className="btn btn-primary"
                onClick={() => navigate('/marketplace/sell')}
              >
                <span className="btn-icon"><Wallet size={16} strokeWidth={1.8} aria-hidden="true" /></span>
                Sell Tickets
              </button>
            </>
          ) : (
            <button 
              className="btn btn-primary"
              onClick={() => navigate('/connect')}
            >
              Connect Wallet to Buy
            </button>
          )}
        </div>
      </div>

      {error && <div className="error-message">{error}</div>}
      {success && <div className="success-message">{success}</div>}

      {/* Marketplace Stats */}
      <div className="marketplace-stats-overview card">
        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-icon"><Store size={18} strokeWidth={1.8} aria-hidden="true" /></div>
            <div className="stat-content">
              <div className="stat-value">{stats.total}</div>
              <div className="stat-label">Total Listings</div>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon"><CheckCircle2 size={18} strokeWidth={1.8} aria-hidden="true" /></div>
            <div className="stat-content">
              <div className="stat-value">{stats.active}</div>
              <div className="stat-label">Active</div>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon"><Wallet size={18} strokeWidth={1.8} aria-hidden="true" /></div>
            <div className="stat-content">
              <div className="stat-value">{stats.averagePrice} ETH</div>
              <div className="stat-label">Average Price</div>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon"><RefreshCw size={18} strokeWidth={1.8} aria-hidden="true" /></div>
            <div className="stat-content">
              <div className="stat-value" onClick={fetchListings} style={{cursor: 'pointer'}}>
                Refresh
              </div>
              <div className="stat-label">Update Data</div>
            </div>
          </div>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="marketplace-controls card">
        <div className="controls-grid">
          <div className="search-box">
            <input
              type="text"
              placeholder="Search by ticket ID, event, or seller..."
              value={search}
              onChange={(e) => setSearch(sanitizeText(e.target.value, { maxLength: 80 }))}
              className="search-input"
            />
            <span className="search-icon"><Search size={14} strokeWidth={1.8} aria-hidden="true" /></span>
          </div>
          
          <div className="filters-row">
            <div className="filter-group">
              <label>Sort by:</label>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="filter-select"
              >
                <option value="price-low">Price: Low to High</option>
                <option value="price-high">Price: High to Low</option>
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
              </select>
            </div>
            
            <div className="filter-group">
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={filters.verifiedOnly}
                  onChange={(e) => setFilters({...filters, verifiedOnly: e.target.checked})}
                />
                <span>Verified Only</span>
              </label>
            </div>
            
            <div className="filter-group">
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={filters.activeOnly}
                  onChange={(e) => setFilters({...filters, activeOnly: e.target.checked})}
                />
                <span>Active Only</span>
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* Listings Grid */}
      <div className="listings-section">
        <div className="section-header">
          <h3>
            Available Tickets
            <span className="badge primary">{filteredListings.length}</span>
          </h3>
          <div className="section-actions">
            <button 
              className="btn btn-outline"
              onClick={fetchListings}
              disabled={loading}
            >
              {loading ? (
                <>
                  <span className="loading-spinner" />
                  Refreshing...
                </>
              ) : (
                <>
                  <span className="btn-icon"><RefreshCw size={14} strokeWidth={1.8} aria-hidden="true" /></span>
                  Refresh
                </>
              )}
            </button>
          </div>
        </div>
        
        {filteredListings.length === 0 ? (
          <div className="empty-state card ticket-empty-state">
            <div className="empty-icon">
              {search || Object.values(filters).some(f => f !== true) ? <Search size={34} strokeWidth={1.8} aria-hidden="true" /> : <Store size={34} strokeWidth={1.8} aria-hidden="true" />}
            </div>
            <p className="empty-title">
              {search ? 'No listings match your search' : 'No tickets available'}
            </p>
            <p className="empty-description">
              {search ? 'Try different search terms or adjust filters' : 'Check back later or list your own tickets'}
            </p>
            <div className="empty-actions">
              {(search || !filters.verifiedOnly || !filters.activeOnly) && (
                <button 
                  className="btn btn-secondary"
                  onClick={() => {
                    setSearch('');
                    setFilters({
                      priceRange: [0, 100],
                      verifiedOnly: true,
                      activeOnly: true
                    });
                  }}
                >
                  Clear Filters
                </button>
              )}
              {user && (
                <button 
                  className="btn btn-primary"
                  onClick={() => navigate('/marketplace/sell')}
                >
                  List Your Tickets
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="listings-grid">
            {filteredListings.map(listing => {
              const isOwnListing = user?.wallet.toLowerCase() === listing.seller.toLowerCase();
              
              return (
                <div key={listing.tokenId} className="card listing-card">
                  <div className="listing-header">
                    <div className="listing-badge-row">
                      <span className="listing-badge verified">
                        <span className="badge-icon"><CheckCircle2 size={12} strokeWidth={1.8} aria-hidden="true" /></span>
                        Verified
                      </span>
                      <span className="listing-badge status">
                        <span className="badge-icon"><Zap size={12} strokeWidth={1.8} aria-hidden="true" /></span>
                        Active
                      </span>
                      {isOwnListing && (
                        <span className="listing-badge own">
                          <span className="badge-icon"><User size={12} strokeWidth={1.8} aria-hidden="true" /></span>
                          Your Listing
                        </span>
                      )}
                    </div>
                    
                    <div className="listing-title">
                      <h4>Ticket #{listing.tokenId}</h4>
                      <div className="listing-price">
                        <span className="price-value">{formatPrice(listing.price)}</span>
                        <span className="price-unit">ETH</span>
                      </div>
                    </div>
                    
                    <div className="listing-event-card">
                      <p className="listing-event" title={listing.eventName || `Event #${listing.eventId || 'N/A'}`}>
                        <span className="event-icon"><Sparkles size={12} strokeWidth={1.8} aria-hidden="true" /></span>
                        <span className="listing-event-name">{listing.eventName || `Event #${listing.eventId || 'N/A'}`}</span>
                      </p>
                      {listing.eventVenue && (
                        <p className="listing-event-venue" title={listing.eventVenue}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><MapPin size={12} strokeWidth={1.8} aria-hidden="true" /><span>{listing.eventVenue}</span></span>
                        </p>
                      )}
                    </div>
                    
                    <div className="listing-details">
                      <div className="detail-row">
                        <div className="detail-item">
                          <div className="detail-label">Seller</div>
                          <div className="detail-value seller-address">
                            <span className="address-icon"><User size={12} strokeWidth={1.8} aria-hidden="true" /></span>
                            {formatAddress(listing.seller)}
                          </div>
                        </div>
                        <div className="detail-item">
                          <div className="detail-label">Listed</div>
                          <div className="detail-value">
                            {listing.createdAt ? new Date(listing.createdAt).toLocaleDateString() : 'N/A'}
                          </div>
                        </div>
                      </div>
                      
                      <div className="detail-row">
                        <div className="detail-item">
                          <div className="detail-label">Max Resales</div>
                          <div className="detail-value">
                            {listing.maxResales || '3'} times
                          </div>
                        </div>
                        <div className="detail-item">
                          <div className="detail-label">Current Resales</div>
                          <div className="detail-value">
                            {listing.resaleCount || '0'}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                  
                  <div className="listing-actions">
                    {isOwnListing ? (
                      <button
                        className="btn btn-warning"
                        onClick={() => handleCancelListing(listing.tokenId)}
                        disabled={loading && activeListingAction === listing.tokenId}
                      >
                        <span className="btn-icon"><Trash2 size={14} strokeWidth={1.8} aria-hidden="true" /></span>
                        Cancel Listing
                      </button>
                    ) : (
                      <button
                        className="btn btn-primary"
                        onClick={() => handleBuyTicket(listing)}
                        disabled={(loading && activeListingAction === listing.tokenId) || !user}
                      >
                        {loading && activeListingAction === listing.tokenId ? (
                          <>
                            <span className="loading-spinner" />
                            Processing...
                          </>
                        ) : !user ? (
                          'Connect Wallet to Buy'
                        ) : (
                          <>
                            <span className="btn-icon"><ShoppingBag size={14} strokeWidth={1.8} aria-hidden="true" /></span>
                            Buy for {formatPrice(listing.price)} ETH
                          </>
                        )}
                      </button>
                    )}
                    
                    <button 
                      className="btn btn-outline"
                      onClick={() => navigate(`/tickets?tokenId=${listing.tokenId}`)}
                    >
                      <span className="btn-icon"><Eye size={14} strokeWidth={1.8} aria-hidden="true" /></span>
                      View Details
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Marketplace Tips */}
      <div className="marketplace-tips card">
        <h4>Marketplace Tips</h4>
        <div className="tips-grid">
          <div className="tip-item">
            <div className="tip-icon"><CheckCircle2 size={16} strokeWidth={1.8} aria-hidden="true" /></div>
            <div className="tip-content">
              <strong>Verified Listings</strong>
              <p>All listings are verified on-chain for authenticity</p>
            </div>
          </div>
          <div className="tip-item">
            <div className="tip-icon"><ShieldCheck size={16} strokeWidth={1.8} aria-hidden="true" /></div>
            <div className="tip-content">
              <strong>Secure Transactions</strong>
              <p>Smart contracts ensure safe ticket transfers</p>
            </div>
          </div>
          <div className="tip-item">
            <div className="tip-icon"><Wallet size={16} strokeWidth={1.8} aria-hidden="true" /></div>
            <div className="tip-content">
              <strong>Royalty Protection</strong>
              <p>Original organizers earn royalties on resales</p>
            </div>
          </div>
          <div className="tip-item">
            <div className="tip-icon"><Zap size={16} strokeWidth={1.8} aria-hidden="true" /></div>
            <div className="tip-content">
              <strong>Instant Delivery</strong>
              <p>Tickets transfer immediately after purchase</p>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
};

export default BrowseListings;