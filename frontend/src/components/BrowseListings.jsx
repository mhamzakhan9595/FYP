import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { eventsAPI, marketplaceAPI, ticketsAPI } from '../services/api.js';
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
const BrowseListings = ({ lockedEventId: lockedEventProp, myListingsOnly } = {}) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const lockedEventId = lockedEventProp ?? searchParams.get('eventId') ?? null;
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [activeListingAction, setActiveListingAction] = useState(null);
  const [realBalance, setRealBalance] = useState('');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('price-low'); // 'price-low', 'price-high', 'newest', 'oldest'
  const [filters, setFilters] = useState({
    // Do not silently hide higher priced resale listings.
    priceRange: [0, Number.POSITIVE_INFINITY],
    // On My Listings we should show all of your on-chain listed tickets by default,
    // even if one item is temporarily not marked verified in UI enrichment.
    verifiedOnly: myListingsOnly ? false : true,
    // For \"My listings\" we want to show everything the user has listed,
    // even if an on-chain check temporarily marks it inactive.
    activeOnly: myListingsOnly ? false : true
  });
  const [lockedEventTitle, setLockedEventTitle] = useState('');
  const [selectedEventKey, setSelectedEventKey] = useState('');

  useEffect(() => {
    fetchListings();
    checkBalance();
  }, []);

  useEffect(() => {
    if (!myListingsOnly) return;
    if (!user?.wallet) navigate('/connect');
  }, [myListingsOnly, user?.wallet, navigate]);

  useEffect(() => {
    if (!lockedEventId) {
      setLockedEventTitle('');
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await eventsAPI.getEventById(lockedEventId);
        const ev = res?.event ?? res;
        if (!cancelled && ev?.name) setLockedEventTitle(ev.name);
      } catch {
        if (!cancelled) setLockedEventTitle('');
      }
    })();
    return () => { cancelled = true; };
  }, [lockedEventId]);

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

      // When viewing \"My listings\", mirror the Sell page logic:
      // derive listings from owned tickets + on-chain checks so counts stay identical.
      if (myListingsOnly && user?.wallet) {
        const [ticketsResponse, eventsResponse] = await Promise.all([
          ticketsAPI.getOwnedTickets(user.wallet),
          eventsAPI.getEvents(),
        ]);

        const userTickets = ticketsResponse.tickets || [];
        const eventMap = {};
        (eventsResponse.events || []).forEach((event) => {
          eventMap[String(event.eventId)] = event;
        });

        const myOnChainListings = [];
        for (const ticket of userTickets) {
          try {
            const isListed = await blockchainService.isListed(ticket.tokenId);
            if (!isListed) continue;
            const onChainListing = await blockchainService.getListing(ticket.tokenId);
            const resolvedEventId =
              ticket.eventId ?? (await blockchainService.getEventId(ticket.tokenId).catch(() => null));
            const eventDetails = eventMap[String(resolvedEventId)] || {};

            myOnChainListings.push({
              tokenId: ticket.tokenId,
              seller: user.wallet,
              price: onChainListing.price,
              active: onChainListing.active,
              eventId: resolvedEventId,
              eventName: eventDetails.name || null,
              eventVenue: eventDetails.venue || null,
              eventDate: eventDetails.date || null,
              eventOrganizer: eventDetails.organizer || null,
              verified: true,
              onChainData: onChainListing,
              createdAt: onChainListing.createdAt || ticket.createdAt,
            });
          } catch (error) {
            console.error(`Error loading my listing for token ${ticket.tokenId}:`, error);
          }
        }

        setListings(myOnChainListings);
        return;
      }

      // Default marketplace view: API listings + on-chain verification.
      const [listingsResponse, eventsResponse] = await Promise.all([
        marketplaceAPI.getListings(true),
        eventsAPI.getEvents(),
      ]);
      const eventMap = {};
      (eventsResponse.events || []).forEach((event) => {
        eventMap[String(event.eventId)] = event;
      });

      const verifiedListings = [];
      for (const listing of listingsResponse.listings || []) {
        try {
          const cachedOnChain = listing.blockchainVerified || null;
          const directOnChain = await blockchainService.getListing(listing.tokenId).catch(() => null);
          const onChainListing = directOnChain || cachedOnChain;
          const isActive = Boolean(onChainListing?.active ?? listing.active);
          if (!isActive) continue;

          const resolvedEventId =
            listing.eventId ?? (await blockchainService.getEventId(listing.tokenId).catch(() => null));
          const eventDetails = eventMap[String(resolvedEventId)] || {};
          verifiedListings.push({
            ...listing,
            eventId: resolvedEventId,
            eventName: listing.eventName || eventDetails.name || null,
            eventVenue: listing.eventVenue || eventDetails.venue || null,
            eventDate: listing.eventDate || eventDetails.date || null,
            eventOrganizer: eventDetails.organizer || listing.organizer || null,
            verified: true,
            onChainData: onChainListing || { active: listing.active },
          });
        } catch (error) {
          console.error(`Error verifying listing ${listing.tokenId}:`, error);
          if (listing.active) {
            verifiedListings.push({
              ...listing,
              verified: false,
              onChainData: { active: true },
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

    const matchEvent =
      !lockedEventId ||
      String(listing.eventId ?? '') === String(lockedEventId);
    const matchMine =
      !myListingsOnly ||
      Boolean(
        user?.wallet &&
        listing.seller &&
        listing.seller.toLowerCase() === user.wallet.toLowerCase()
      );
    
    return matchesSearch && inPriceRange && isVerified && isActive && matchEvent && matchMine;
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

  const groupedListings = filteredListings.reduce((acc, listing) => {
    const key = `${listing.eventId ?? 'unknown'}::${listing.eventName ?? 'Unknown Event'}`;
    if (!acc[key]) {
      acc[key] = {
        eventId: listing.eventId,
        eventName: listing.eventName || `Event #${listing.eventId || 'N/A'}`,
        eventVenue: listing.eventVenue || null,
        eventDate: listing.eventDate || null,
        items: [],
      };
    }
    acc[key].items.push(listing);
    return acc;
  }, {});

  const groupedEntries = Object.entries(groupedListings);
  const selectedGroup = groupedEntries.find(([key]) => key === selectedEventKey)?.[1] || null;

  useEffect(() => {
    if (!groupedEntries.length) {
      setSelectedEventKey('');
      return;
    }
    if (selectedEventKey && !groupedListings[selectedEventKey]) {
      setSelectedEventKey('');
    }
  }, [groupedEntries.length, selectedEventKey]);

  const stats = {
    total: listings.length,
    active: listings.filter(l => l.onChainData?.active).length,
    averagePrice: listings.length > 0 
      ? (listings.reduce((sum, l) => sum + parseFloat(l.price), 0) / listings.length).toFixed(4)
      : '0'
  };

  const myResaleInsights = myListingsOnly
    ? (() => {
        const totalValue = listings.reduce((sum, l) => sum + parseFloat(l.price || 0), 0);
        const highest = listings.reduce((max, l) => Math.max(max, parseFloat(l.price || 0)), 0);
        const sevenDaysAgo = Date.now() - (7 * 24 * 60 * 60 * 1000);
        const recentListings = listings.filter(
          (l) => l.createdAt && new Date(l.createdAt).getTime() >= sevenDaysAgo
        ).length;
        const topEventEntry = Object.entries(groupedListings).sort(
          (a, b) => (b[1].items?.length || 0) - (a[1].items?.length || 0)
        )[0];
        return {
          totalValue: totalValue.toFixed(4),
          highest: highest.toFixed(4),
          recentListings,
          eventsCount: groupedEntries.length,
          topEventName: topEventEntry?.[1]?.eventName || 'N/A',
          topEventCount: topEventEntry?.[1]?.items?.length || 0,
        };
      })()
    : null;

  const renderListingCard = (listing) => {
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
            <h4 title={listing.eventName || `Event #${listing.eventId || 'N/A'}`}>
              {listing.eventName || `Event #${listing.eventId || 'N/A'}`}
            </h4>
            <div className="listing-price">
              <span className="price-value">{formatPrice(listing.price)}</span>
              <span className="price-unit">ETH</span>
            </div>
          </div>

          <p className="listing-event-venue" style={{ margin: '0 0 6px', fontSize: '0.8rem', color: '#94a3b8' }}>
            Ticket #{listing.tokenId}
            {listing.ticketType ? ` · ${listing.ticketType}` : ''}
          </p>

          <div className="listing-event-card">
            <p className="listing-event" title={listing.eventName || `Event #${listing.eventId || 'N/A'}`}>
              <span className="event-icon"><Sparkles size={12} strokeWidth={1.8} aria-hidden="true" /></span>
              <span className="listing-event-name">
                {listing.eventDate
                  ? new Date(listing.eventDate).toLocaleString()
                  : 'Date TBC'}
              </span>
            </p>
            {listing.eventVenue && (
              <p className="listing-event-venue" title={listing.eventVenue}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><MapPin size={12} strokeWidth={1.8} aria-hidden="true" /><span>{listing.eventVenue}</span></span>
              </p>
            )}
            {listing.eventOrganizer && (
              <p className="listing-event-venue" title={String(listing.eventOrganizer)}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><User size={12} strokeWidth={1.8} aria-hidden="true" /><span>Organizer {formatAddress(listing.eventOrganizer)}</span></span>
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
          <h2>
            {myListingsOnly
              ? 'Your listings'
              : lockedEventId
                ? `Resale tickets${lockedEventTitle ? `: ${lockedEventTitle}` : ''}`
                : 'Browse tickets'}
          </h2>
          <p className="page-subtitle">
            {myListingsOnly
              ? 'Tickets you currently have listed on-chain'
              : lockedEventId
                ? 'Listings scoped to this event — prices and availability are verified before purchase'
                : 'Discover and purchase tickets from other users'}
          </p>
          {lockedEventId && (
            <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button type="button" className="btn btn-outline" onClick={() => navigate('/marketplace/browse')}>
                Clear event filter
              </button>
              <button type="button" className="btn btn-outline" onClick={() => navigate(`/marketplace/event/${lockedEventId}`)}>
                Event details
              </button>
            </div>
          )}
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

      {myListingsOnly && myResaleInsights && (
        <div className="marketplace-stats-overview card" style={{ marginTop: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 8, flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0, fontSize: '1rem', color: '#0f172a' }}>My Resale Insights</h3>
            <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
              Personal marketplace performance
            </span>
          </div>
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-icon"><Wallet size={18} strokeWidth={1.8} aria-hidden="true" /></div>
              <div className="stat-content">
                <div className="stat-value">{myResaleInsights.totalValue} ETH</div>
                <div className="stat-label">Total Listed Value</div>
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-icon"><Zap size={18} strokeWidth={1.8} aria-hidden="true" /></div>
              <div className="stat-content">
                <div className="stat-value">{myResaleInsights.highest} ETH</div>
                <div className="stat-label">Highest Listing Price</div>
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-icon"><Store size={18} strokeWidth={1.8} aria-hidden="true" /></div>
              <div className="stat-content">
                <div className="stat-value">{myResaleInsights.eventsCount}</div>
                <div className="stat-label">Events With Listings</div>
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-icon"><RefreshCw size={18} strokeWidth={1.8} aria-hidden="true" /></div>
              <div className="stat-content">
                <div className="stat-value">{myResaleInsights.recentListings}</div>
                <div className="stat-label">New Listings (7d)</div>
              </div>
            </div>
          </div>
          <div style={{ marginTop: 10, fontSize: '0.85rem', color: '#475569' }}>
            Top event by activity: <strong>{myResaleInsights.topEventName}</strong> ({myResaleInsights.topEventCount} listing{myResaleInsights.topEventCount === 1 ? '' : 's'})
          </div>
        </div>
      )}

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
            {myListingsOnly || !lockedEventId ? 'Events with Listings' : 'Available Tickets'}
            <span className="badge primary">{myListingsOnly || !lockedEventId ? groupedEntries.length : filteredListings.length}</span>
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
        {(myListingsOnly || !lockedEventId) && groupedEntries.length > 0 && (
          <p style={{ margin: '0 0 14px', color: '#64748b', fontSize: '0.85rem' }}>
            Select an event to view the related listed tickets.
          </p>
        )}
        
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
                      priceRange: [0, Number.POSITIVE_INFINITY],
                      verifiedOnly: myListingsOnly ? false : true,
                      activeOnly: myListingsOnly ? false : true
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
        ) : myListingsOnly || !lockedEventId ? (
          <div>
            <div className="listings-grid" style={{ marginBottom: '1rem' }}>
              {groupedEntries.map(([key, group]) => (
                <button
                  key={key}
                  type="button"
                  className={`card event-card ${selectedEventKey === key ? 'selected-event-card' : ''}`}
                  onClick={() => setSelectedEventKey(key)}
                  style={{
                    textAlign: 'left',
                    padding: '1rem',
                    border: selectedEventKey === key
                      ? '2px solid rgba(99,102,241,0.9)'
                      : '1px solid rgba(148,163,184,0.24)',
                    cursor: 'pointer',
                  }}
                >
                  <div className="event-header" style={{ marginBottom: '0.75rem' }}>
                    <h4 title={group.eventName}>{group.eventName}</h4>
                    <div className="event-status">
                      <span className="status-badge upcoming">Listed</span>
                      <span className="organizer-badge">{group.items.length} tickets</span>
                    </div>
                  </div>
                  <div className="event-details">
                    <div className="detail-item">
                      <div className="detail-label">Date & Time</div>
                      <div className="detail-value">
                        {group.eventDate ? new Date(group.eventDate).toLocaleString() : 'Date TBC'}
                      </div>
                    </div>
                    <div className="detail-item">
                      <div className="detail-label">Venue</div>
                      <div className="detail-value" title={group.eventVenue || ''}>
                        {group.eventVenue || 'Venue unavailable'}
                      </div>
                    </div>
                    <div className="detail-item">
                      <div className="detail-label">Event ID</div>
                      <div className="detail-value">#{group.eventId ?? 'N/A'}</div>
                    </div>
                  </div>
                  <div className="event-actions">
                    <span className="btn btn-primary" style={{ pointerEvents: 'none' }}>
                      {selectedEventKey === key ? 'Selected' : 'Select Event'}
                    </span>
                  </div>
                </button>
              ))}
            </div>

            {selectedGroup && (
              <div style={{ marginBottom: '1.2rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                  <h4 style={{ margin: 0, color: '#1f2937' }}>{selectedGroup.eventName}</h4>
                  <span className="badge primary">{selectedGroup.items.length} listed</span>
                </div>
                <p style={{ margin: '0 0 12px', color: '#6b7280', fontSize: '0.85rem' }}>
                  {selectedGroup.eventDate ? new Date(selectedGroup.eventDate).toLocaleString() : 'Date TBC'}
                  {selectedGroup.eventVenue ? ` · ${selectedGroup.eventVenue}` : ''}
                  {selectedGroup.eventId ? ` · Event #${selectedGroup.eventId}` : ''}
                </p>
                <div className="listings-grid">
                  {selectedGroup.items.map((listing) => renderListingCard(listing))}
                </div>
              </div>
            )}
            {!selectedGroup && groupedEntries.length > 0 && (
              <div className="card" style={{ padding: '1.1rem', borderRadius: 12, color: '#475569' }}>
                Select an event card above to view tickets for that event.
              </div>
            )}
          </div>
        ) : (
          <div className="listings-grid">
            {filteredListings.map((listing) => renderListingCard(listing))}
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