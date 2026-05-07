import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { eventsAPI, ticketsAPI } from '../services/api.js';
import blockchainService from '../services/blockchain.js';
import { sanitizeDecimalInput, isValidEthLikePrice } from '../utils/formValidation.js';
import { navigateToPrevious } from '../utils/navigation.js';
import {
  Wallet,
  ShoppingBag,
  XCircle,
  X,
  CheckCircle2,
  Ticket,
  RefreshCw,
  List,
  TrendingUp,
  Trash2,
  ArrowLeft,
  Clock3,
  BarChart3,
  CalendarDays,
} from 'lucide-react';
import "../AvailableEvents.css";
import "../Common.css";
import "../TicketDesignSystem.css";
import "../ResaleDiscovery.css";
import ExpandingEventCards from './ui/ExpandingEventCards';
import ResalePathCard from './ui/ResalePathCard';

const SellTickets = ({
  mode = 'chooser', // chooser | upcoming | past | event
} = {}) => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { eventId: routeEventId } = useParams();
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selling, setSelling] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [realBalance, setRealBalance] = useState('');
  const [filter, setFilter] = useState('available'); // 'available', 'listed', 'all'
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [priceInputs, setPriceInputs] = useState({});
  const [priceErrors, setPriceErrors] = useState({});
  const [activeTokenAction, setActiveTokenAction] = useState(null);
  const [eventNameMap, setEventNameMap] = useState({});
  const [eventDetailsMap, setEventDetailsMap] = useState({});
  const [selectedEventKey, setSelectedEventKey] = useState('');
  const isEventMode = mode === 'event' && Boolean(routeEventId);
  const isChooserMode = mode === 'chooser';

  useEffect(() => {
    if (user?.wallet) {
      fetchTickets();
      checkBalance();
    } else {
      navigate('/connect');
    }
  }, [user?.wallet]);

  const checkBalance = async () => {
    try {
      const balance = await blockchainService.getRealBalance();
      setRealBalance(balance);
    } catch (error) {
      console.error('Error checking balance:', error);
    }
  };

  const fetchTickets = async () => {
    try {
      setLoading(true);
      const [ticketsResponse, eventsResponse] = await Promise.all([
        ticketsAPI.getOwnedTickets(user.wallet),
        eventsAPI.getEvents(),
      ]);
      const userTickets = ticketsResponse.tickets || [];
      const eventMap = {};
      const eventDetails = {};
      (eventsResponse.events || []).forEach((event) => {
        eventMap[String(event.eventId)] = event.name;
        eventDetails[String(event.eventId)] = event;
      });
      setEventNameMap(eventMap);
      setEventDetailsMap(eventDetails);
      
      // Check which tickets are already listed
      const ticketsWithListingStatus = await Promise.all(
        userTickets.map(async (ticket) => {
          try {
            const isListed = await blockchainService.isListed(ticket.tokenId);
            const listing = isListed ? await blockchainService.getListing(ticket.tokenId) : null;
            const maxResalePrice = await blockchainService.getEffectiveMaxResalePrice(ticket.tokenId);
            
            return {
              ...ticket,
              isListed,
              currentListing: listing,
              maxResalePrice
            };
          } catch (error) {
            console.error(`Error checking listing for ticket ${ticket.tokenId}:`, error);
            return {
              ...ticket,
              isListed: false,
              currentListing: null,
              maxResalePrice: '0'
            };
          }
        })
      );
      
      setTickets(ticketsWithListingStatus);
      
      // Initialize price inputs
      const initialPrices = {};
      ticketsWithListingStatus.forEach(ticket => {
        if (ticket.currentListing?.price) {
          initialPrices[ticket.tokenId] = ticket.currentListing.price;
        } else {
          initialPrices[ticket.tokenId] = '';
        }
      });
      setPriceInputs(initialPrices);
      
    } catch (error) {
      console.error('Error fetching tickets:', error);
      setError('Failed to load your tickets. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleListTicket = async (ticket, price) => {
    try {
      setSelling(true);
      setActiveTokenAction(ticket.tokenId);
      setError('');
      setSuccess('');
      
      // Check if already listed
      if (ticket.isListed) {
        setError('Ticket already listed. Cancel the existing listing first.');
        setSelling(false);
        setActiveTokenAction(null);
        return;
      }
      
      // Check resale limits on-chain
      const currentResaleCount = await blockchainService.getResaleCount(ticket.tokenId);
      const maxResales = await blockchainService.getMaxResales(ticket.tokenId);
      
      if (currentResaleCount >= maxResales) {
        setError(`Cannot list ticket. Maximum resales reached (${maxResales}).`);
        setSelling(false);
        setActiveTokenAction(null);
        return;
      }
      
      // Check price validity
      const isValidPrice = await blockchainService.isPriceValid(ticket.tokenId, price);
      if (!isValidPrice) {
        setError('Invalid price. It exceeds maximum allowed resale price.');
        setSelling(false);
        setActiveTokenAction(null);
        return;
      }
      
      // REAL BLOCKCHAIN LISTING
      const result = await blockchainService.listTicket(ticket.tokenId, price);

      if (result.success) {
        setSuccess(`🎉 Ticket listed on blockchain!\nTransaction: ${result.transactionHash}`);
        
        // Refresh data
        setTimeout(() => {
          fetchTickets();
          checkBalance();
        }, 3000);
      } else {
        setError(`❌ Listing failed: ${result.error}`);
      }
    } catch (error) {
      console.error('Error listing ticket:', error);
      setError('Failed to list ticket. Please try again.');
    } finally {
      setSelling(false);
      setActiveTokenAction(null);
    }
  };

  const handleCancelListing = async (ticket) => {
    try {
      setSelling(true);
      setActiveTokenAction(ticket.tokenId);
      setError('');
      
      const result = await blockchainService.cancelListing(ticket.tokenId);
      
      if (result.success) {
        setSuccess(`✅ Listing cancelled!\nTransaction: ${result.transactionHash}`);
        setTimeout(() => fetchTickets(), 3000);
      } else {
        setError(`❌ Failed to cancel: ${result.error}`);
      }
    } catch (error) {
      console.error('Cancel error:', error);
      setError('Failed to cancel listing');
    } finally {
      setSelling(false);
      setActiveTokenAction(null);
    }
  };

  const handleUpdatePrice = async (ticket, newPrice) => {
    try {
      setSelling(true);
      setActiveTokenAction(ticket.tokenId);
      setError('');
      
      // First cancel existing listing
      await blockchainService.cancelListing(ticket.tokenId);
      
      // Then create new listing with updated price
      const result = await blockchainService.listTicket(ticket.tokenId, newPrice);

      if (result.success) {
        setSuccess(`✅ Price updated!\nTransaction: ${result.transactionHash}`);
        setTimeout(() => fetchTickets(), 3000);
      } else {
        setError(`❌ Update failed: ${result.error}`);
      }
    } catch (error) {
      console.error('Update price error:', error);
      setError('Failed to update price');
    } finally {
      setSelling(false);
      setActiveTokenAction(null);
    }
  };

  const formatAddress = (address) => {
    if (!address) return '';
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const handlePriceChange = (tokenId, value) => {
    const sanitized = sanitizeDecimalInput(value, 6);
    const errorText = sanitized && !isValidEthLikePrice(sanitized)
      ? 'Enter a valid positive ETH amount (max 6 decimals).'
      : '';
    setPriceErrors((prev) => ({ ...prev, [tokenId]: errorText }));
    setPriceInputs({
      ...priceInputs,
      [tokenId]: sanitized
    });
  };

  const getSuggestedPrice = (ticket) => {
    // Simple price suggestion based on resale count
    const basePrice = 0.1; // Base price in ETH
    const resaleMultiplier = Math.max(1 - (ticket.resaleCount / ticket.maxResales), 0.5);
    return (basePrice * resaleMultiplier).toFixed(4);
  };

  const getMaxResalePriceDisplay = (ticket) => {
    if (!ticket?.maxResalePrice || ticket.maxResalePrice === '0') return 'No price cap';
    return `${ticket.maxResalePrice} ETH max`;
  };

  const now = new Date();

  /** Tickets in the current page scope (chooser / upcoming / past / single event), ignoring list filter tabs. */
  const ticketMatchesDiscoveryScope = (ticket) => {
    if (isEventMode) return String(ticket.eventId) === String(routeEventId);
    if (mode === 'upcoming') {
      const ev = eventDetailsMap[String(ticket.eventId)];
      if (!ev?.date) return true;
      return new Date(ev.date) > now;
    }
    if (mode === 'past') {
      const ev = eventDetailsMap[String(ticket.eventId)];
      if (!ev?.date) return false;
      return new Date(ev.date) <= now;
    }
    return true;
  };

  const scopedTickets = tickets.filter(ticketMatchesDiscoveryScope);

  const filteredTickets = tickets.filter(ticket => {
    if (filter === 'available') return !ticket.isUsed && !ticket.isListed;
    if (filter === 'listed') return ticket.isListed;
    if (filter === 'used') return ticket.isUsed;
    return true; // 'all'
  });

  const timelineTickets = filteredTickets.filter((ticket) => {
    if (isEventMode) {
      return String(ticket.eventId) === String(routeEventId);
    }
    if (mode === 'upcoming') {
      const ev = eventDetailsMap[String(ticket.eventId)];
      if (!ev?.date) return true;
      return new Date(ev.date) > now;
    }
    if (mode === 'past') {
      const ev = eventDetailsMap[String(ticket.eventId)];
      if (!ev?.date) return false;
      return new Date(ev.date) <= now;
    }
    return true;
  });

  const groupedTickets = timelineTickets.reduce((acc, ticket) => {
    const name = eventNameMap[String(ticket.eventId)] || ticket.eventName || `Event #${ticket.eventId}`;
    const key = `${ticket.eventId ?? 'unknown'}::${name}`;
    const details = eventDetailsMap[String(ticket.eventId)] || {};
    if (!acc[key]) {
      acc[key] = {
        eventId: ticket.eventId,
        eventName: name,
        eventVenue: details.venue || null,
        eventDate: details.date || null,
        items: [],
      };
    }
    acc[key].items.push(ticket);
    return acc;
  }, {});
  const groupedEntries = Object.entries(groupedTickets);
  const selectedGroup = groupedEntries.find(([key]) => key === selectedEventKey)?.[1] || null;

  useEffect(() => {
    if (!groupedEntries.length) {
      setSelectedEventKey('');
      return;
    }
    if (selectedEventKey && !groupedTickets[selectedEventKey]) {
      setSelectedEventKey('');
    }
  }, [selectedEventKey, groupedEntries.length, filter]);

  const stats = {
    total: tickets.length,
    available: tickets.filter(t => !t.isUsed && !t.isListed).length,
    listed: tickets.filter(t => t.isListed).length,
    used: tickets.filter(t => t.isUsed).length
  };

  const discoveryStats = {
    available: scopedTickets.filter((t) => !t.isUsed && !t.isListed).length,
    listed: scopedTickets.filter((t) => t.isListed).length,
    used: scopedTickets.filter((t) => t.isUsed).length,
    total: scopedTickets.length,
  };

  const timelineStats = {
    upcoming: tickets.filter((ticket) => {
      const ev = eventDetailsMap[String(ticket.eventId)];
      if (!ev?.date) return true;
      return new Date(ev.date) > now;
    }).length,
    past: tickets.filter((ticket) => {
      const ev = eventDetailsMap[String(ticket.eventId)];
      if (!ev?.date) return false;
      return new Date(ev.date) <= now;
    }).length,
  };

  const discoveryPanelCopy =
    isChooserMode
      ? {
          titleNote: 'All owned tickets',
          description: 'Selling inventory insights grouped by event timeline.',
          thirdLabel: 'Upcoming / Ongoing',
          thirdHint: 'Tickets tied to upcoming events',
          thirdValue: timelineStats.upcoming,
        }
      : isEventMode
        ? {
            titleNote: `Event #${routeEventId}`,
            description: 'Counts for this event only.',
            thirdLabel: 'Used',
            thirdHint: 'Tickets already redeemed or scanned',
            thirdValue: discoveryStats.used,
          }
        : mode === 'upcoming'
          ? {
              titleNote: 'Ongoing & upcoming events only',
              description: 'Inventory for events that have not started yet.',
              thirdLabel: 'Used',
              thirdHint: 'Among tickets for upcoming events',
              thirdValue: discoveryStats.used,
            }
          : {
              titleNote: 'Past events only',
              description: 'Inventory for events that have already occurred.',
              thirdLabel: 'Used',
              thirdHint: 'Among tickets for past events',
              thirdValue: discoveryStats.used,
            };

  if (loading && tickets.length === 0) {
    return (
      <div className="loading-container">
        <div className="loading-spinner-large">
          <div className="spinner"></div>
          <p>Loading your tickets...</p>
        </div>
      </div>
    );
  }

  return (
    <motion.div 
      className="sell-tickets-page ticket-ui"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
    >
      <div className="page-header">
        <div>
          <h2>Sell Tickets</h2>
          <div style={{ marginTop: 10, display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <div className="balance-display">
              <div className="status-dot connected" />
              Wallet: {formatAddress(user?.wallet)}
            </div>
            {realBalance && (
              <div className="balance-display">
                <span className="balance-icon"><Wallet size={16} strokeWidth={1.8} aria-hidden="true" /></span>
                Balance: {realBalance} ETH
              </div>
            )}
          </div>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => navigateToPrevious(navigate, '/marketplace')}
          >
            Back <ArrowLeft size={16} strokeWidth={1.8} style={{ marginLeft: 6 }} />
          </button>
        </div>
      </div>

      {error && (
        <div className="error-message">
          <div className="error-content">
            <span className="error-icon"><XCircle size={16} strokeWidth={1.8} aria-hidden="true" /></span>
            {error}
          </div>
          <button 
            className="error-close"
            onClick={() => setError('')}
          >
            <X size={14} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>
      )}

      {success && (
        <div className="success-message">
          <div className="success-content">
            <span className="success-icon"><CheckCircle2 size={16} strokeWidth={1.8} aria-hidden="true" /></span>
            {success}
          </div>
          <button 
            className="success-close"
            onClick={() => setSuccess('')}
          >
            <X size={14} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="resale-discovery-panel card" style={{ marginBottom: 14 }}>
        <div className="resale-discovery-head">
          <div>
            <h3>Resale Discovery Intelligence</h3>
            <p>{discoveryPanelCopy.description}</p>
            <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--text-secondary, #64748b)', fontWeight: 500 }}>
              Scope: {discoveryPanelCopy.titleNote}
            </p>
          </div>
        </div>
        <div className="resale-discovery-grid">
          <div className="resale-discovery-card">
            <p>Available to Sell</p>
            <strong>{isChooserMode ? stats.available : discoveryStats.available}</strong>
            <span>
              {isChooserMode
                ? 'Owned tickets ready for listing'
                : 'Ready for listing in this view'}
            </span>
          </div>
          <div className="resale-discovery-card">
            <p>Currently Listed</p>
            <strong>{isChooserMode ? stats.listed : discoveryStats.listed}</strong>
            <span>
              {isChooserMode
                ? 'Tickets already on market'
                : 'Listed in this view'}
            </span>
          </div>
          <div className="resale-discovery-card">
            <p>{discoveryPanelCopy.thirdLabel}</p>
            <strong>{discoveryPanelCopy.thirdValue}</strong>
            <span>{discoveryPanelCopy.thirdHint}</span>
          </div>
        </div>
        <div className="resale-benchmark-actions">
          <button type="button" className="btn btn-outline" onClick={fetchTickets}>
            <RefreshCw size={14} strokeWidth={1.8} aria-hidden="true" />Refresh
          </button>
        </div>
      </div>

      {isChooserMode ? (
        <div className="resale-discovery-panel card" style={{ marginTop: 14 }}>
          <div className="resale-discovery-head">
            <div>
              <h3>Choose Event Timeline</h3>
              <p>Pick ongoing/upcoming events or past events before opening event-specific tickets.</p>
            </div>
          </div>
          <div className="resale-destination-grid">
            <ResalePathCard
              variant="official"
              title="Ongoing / Upcoming Events"
              subtitle="Active Selling"
              description="Open event cards, then sell tickets for a selected active event."
              ctaLabel="Open ongoing"
              onClick={() => navigate('/marketplace/sell/upcoming')}
            />
            <ResalePathCard
              variant="resale"
              title="Past Events"
              subtitle="Archive Selling"
              description="Open past event cards, then manage tickets for a specific completed event."
              ctaLabel="Open past events"
              onClick={() => navigate('/marketplace/sell/past')}
            />
          </div>
        </div>
      ) : (
      <>
          <div className="filter-tabs card">
            <div className="tabs">
              <button 
                className={`tab-btn ${filter === 'available' ? 'active' : ''}`}
                onClick={() => setFilter('available')}
              >
                <span className="tab-icon"><Ticket size={14} strokeWidth={1.8} aria-hidden="true" /></span>
                Available ({discoveryStats.available})
              </button>
              <button 
                className={`tab-btn ${filter === 'listed' ? 'active' : ''}`}
                onClick={() => setFilter('listed')}
              >
                <span className="tab-icon"><Wallet size={14} strokeWidth={1.8} aria-hidden="true" /></span>
                Listed ({discoveryStats.listed})
              </button>
              <button 
                className={`tab-btn ${filter === 'used' ? 'active' : ''}`}
                onClick={() => setFilter('used')}
              >
                <span className="tab-icon"><CheckCircle2 size={14} strokeWidth={1.8} aria-hidden="true" /></span>
                Used ({discoveryStats.used})
              </button>
              <button 
                className={`tab-btn ${filter === 'all' ? 'active' : ''}`}
                onClick={() => setFilter('all')}
              >
                <span className="tab-icon"><List size={14} strokeWidth={1.8} aria-hidden="true" /></span>
                All ({discoveryStats.total})
              </button>
              {isEventMode && (
                <button className="tab-btn" onClick={() => navigate('/marketplace/sell')}>
                  Sell Home
                </button>
              )}
            </div>
          </div>

      <div className="sell-tickets-section">
        <div className="section-header">
          <h3>
            {isEventMode
              ? `Sell Tickets · ${eventNameMap[String(routeEventId)] || `Event #${routeEventId}`}`
              : filter === 'available'
                ? 'Tickets Available for Sale'
                : filter === 'listed'
                  ? 'Your Active Listings'
                  : filter === 'used'
                    ? 'Used Tickets'
                    : 'All Your Tickets'}
            <span className="badge">{timelineTickets.length}</span>
          </h3>
          <div className="section-actions">
            <button 
              className="btn btn-outline"
              onClick={fetchTickets}
              disabled={selling}
            >
              {selling ? (
                <>
                  <span className="loading-spinner" />
                  Updating...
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
        
        {timelineTickets.length === 0 ? (
          <div className="empty-state card ticket-empty-state">
            <div className="empty-icon">
              {filter === 'available' ? <Ticket size={34} strokeWidth={1.8} aria-hidden="true" /> : 
               filter === 'listed' ? <Wallet size={34} strokeWidth={1.8} aria-hidden="true" /> : 
               filter === 'used' ? <CheckCircle2 size={34} strokeWidth={1.8} aria-hidden="true" /> : <List size={34} strokeWidth={1.8} aria-hidden="true" />}
            </div>
            <p className="empty-title">
              {filter === 'available' ? 'No tickets available for sale' :
               filter === 'listed' ? 'No active listings' :
               filter === 'used' ? 'No used tickets' : 'No tickets found'}
            </p>
            <p className="empty-description">
              {filter === 'available' ? 'Purchase tickets from events to list them here' :
               filter === 'listed' ? 'List some tickets to see them here' :
               filter === 'used' ? 'Your used tickets will appear here' : 'Your tickets will appear here'}
            </p>
            {filter === 'available' && discoveryStats.total > 0 && (
              <button 
                className="btn btn-secondary"
                onClick={() => setFilter('all')}
              >
                View All Tickets
              </button>
            )}
          </div>
        ) : (
          <div>
            {!isEventMode && (
              <div style={{ marginBottom: '1rem' }}>
                <ExpandingEventCards
                  items={groupedEntries.map(([key, group]) => ({
                    id: key,
                    eventId: group.eventId,
                    eventName: group.eventName,
                    eventVenue: group.eventVenue || 'Venue unavailable',
                    eventDateLabel: group.eventDate ? new Date(group.eventDate).toLocaleString() : 'Date TBC',
                    ticketsCount: group.items.length,
                  }))}
                  defaultButtonLabel="Sell Tickets"
                  onSelect={(item) => navigate(`/marketplace/sell/event/${item.eventId}`)}
                />
              </div>
            )}

            {isEventMode || selectedGroup ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '0 0 12px' }}>
                  <h4 style={{ margin: 0, color: '#1f2937' }}>
                    {isEventMode
                      ? (eventNameMap[String(routeEventId)] || `Event #${routeEventId}`)
                      : selectedGroup.eventName}
                  </h4>
                  <span className="badge">{isEventMode ? timelineTickets.length : selectedGroup.items.length} tickets</span>
                </div>
                <div className="sell-tickets-grid">
                  {(isEventMode ? timelineTickets : selectedGroup.items).map(ticket => (
              <div key={ticket.tokenId} className="card sell-ticket-card">
                <div className="ticket-header">
                  <div className="ticket-title-row">
                    <h4>Ticket #{ticket.tokenId}</h4>
                    <div className="ticket-status">
                      {ticket.isListed ? (
                        <span className="status-badge listed">
                          <span className="badge-icon"><Wallet size={12} strokeWidth={1.8} aria-hidden="true" /></span>
                          Listed
                        </span>
                      ) : ticket.isUsed ? (
                        <span className="status-badge used">
                          <span className="badge-icon"><CheckCircle2 size={12} strokeWidth={1.8} aria-hidden="true" /></span>
                          Used
                        </span>
                      ) : (
                        <span className="status-badge available">
                          <span className="badge-icon"><Ticket size={12} strokeWidth={1.8} aria-hidden="true" /></span>
                          Available
                        </span>
                      )}
                    </div>
                  </div>
                  
                  <div className="ticket-meta">
                    <div className="meta-item">
                      <span className="meta-label">Event Name</span>
                      <span
                        className="meta-value ticket-event-name"
                        title={eventNameMap[String(ticket.eventId)] || ticket.eventName || `Event #${ticket.eventId}`}
                      >
                        {eventNameMap[String(ticket.eventId)] || ticket.eventName || `Event #${ticket.eventId}`}
                      </span>
                    </div>
                    <div className="meta-item">
                      <span className="meta-label">Event ID</span>
                      <span className="meta-value">#{ticket.eventId}</span>
                    </div>
                    <div className="meta-item">
                      <span className="meta-label">Created</span>
                      <span className="meta-value">{formatDate(ticket.createdAt)}</span>
                    </div>
                    {ticket.isUsed && ticket.usedAt && (
                      <div className="meta-item">
                        <span className="meta-label">Used</span>
                        <span className="meta-value">{formatDate(ticket.usedAt)}</span>
                      </div>
                    )}
                  </div>
                  
                  <div className="ticket-stats">
                    <div className="stat-item">
                      <span className="stat-label">Resales</span>
                      <div className="stat-value">
                        <span className={`resale-count ${
                          ticket.resaleCount >= ticket.maxResales ? 'error' : 'success'
                        }`}>
                          {ticket.resaleCount}/{ticket.maxResales}
                        </span>
                        {ticket.resaleCount >= ticket.maxResales && (
                          <span className="resale-warning">(Max reached)</span>
                        )}
                      </div>
                    </div>
                    {ticket.isListed && ticket.currentListing && (
                      <div className="stat-item">
                        <span className="stat-label">Listed Price</span>
                        <div className="stat-value price">
                          {ticket.currentListing.price} ETH
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                
                {!ticket.isUsed && (
                  <div className="selling-interface">
                    {ticket.isListed ? (
                      <div className="listed-controls">
                        <div className="current-listing">
                          <div className="listing-info">
                            <span className="info-label">Current Price:</span>
                            <span className="info-value">{ticket.currentListing.price} ETH</span>
                          </div>
                          <div className="listing-info">
                            <span className="info-label">Max Allowed:</span>
                            <span className="info-value">
                              {ticket.currentListing.maxPrice === '0' ? 'No limit' : `${ticket.currentListing.maxPrice} ETH`}
                            </span>
                          </div>
                        </div>
                        
                        <div className="listing-actions">
                          <div className="price-update">
                            <label>Update Price (ETH)</label>
                            <div className="input-with-symbol">
                              <input
                                type="number"
                                placeholder="e.g. 0.0850"
                                value={priceInputs[ticket.tokenId] || ''}
                                onChange={(e) => handlePriceChange(ticket.tokenId, e.target.value)}
                                aria-invalid={Boolean(priceErrors[ticket.tokenId])}
                                aria-label={`Update listing price for ticket ${ticket.tokenId}`}
                                min="0"
                                step="0.0001"
                                disabled={selling && activeTokenAction === ticket.tokenId}
                              />
                              <span className="input-symbol">ETH</span>
                            </div>
                            {priceErrors[ticket.tokenId] && (
                              <div style={{ color: '#ef4444', fontSize: '12px', marginTop: '6px' }}>
                                {priceErrors[ticket.tokenId]}
                              </div>
                            )}
                          </div>
                          
                          <div className="action-buttons">
                            <button
                              className="btn btn-primary"
                              onClick={() => {
                                const newPrice = priceInputs[ticket.tokenId];
                                if (newPrice && isValidEthLikePrice(newPrice)) {
                                  handleUpdatePrice(ticket, newPrice);
                                } else {
                                  setError('Please enter a valid price before updating.');
                                }
                              }}
                              disabled={selling || !priceInputs[ticket.tokenId] || Boolean(priceErrors[ticket.tokenId])}
                            >
                              {selling && activeTokenAction === ticket.tokenId ? (
                                <>
                                  <span className="loading-spinner" />
                                  Updating...
                                </>
                              ) : (
                                <>
                                  <span className="btn-icon"><TrendingUp size={14} strokeWidth={1.8} aria-hidden="true" /></span>
                                  Update Price
                                </>
                              )}
                            </button>
                            
                            <button
                              className="btn btn-warning"
                              onClick={() => handleCancelListing(ticket)}
                              disabled={selling && activeTokenAction === ticket.tokenId}
                            >
                              <span className="btn-icon"><Trash2 size={14} strokeWidth={1.8} aria-hidden="true" /></span>
                              Cancel Listing
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="list-controls">
                        <div className="price-suggestion">
                          <div className="suggestion-copy">
                            <span className="suggestion-label">Recommended Market Price</span>
                            <span className="suggestion-value">{getSuggestedPrice(ticket)} ETH</span>
                          </div>
                          <button 
                            className="btn btn-sm btn-outline suggestion-use-btn"
                            onClick={() => handlePriceChange(ticket.tokenId, getSuggestedPrice(ticket))}
                          >
                            Apply
                          </button>
                        </div>
                        <p className="price-cap-note">
                          Max resale price: <strong>{getMaxResalePriceDisplay(ticket)}</strong>
                        </p>
                        
                        <div className="price-input">
                          <label>Listing Price (ETH)</label>
                          <div className="input-with-symbol">
                            <input
                              type="number"
                              placeholder={ticket.resaleCount >= ticket.maxResales ? '' : 'Set listing price (ETH)'}
                              className={ticket.resaleCount >= ticket.maxResales ? 'limit-reached-input' : ''}
                              value={priceInputs[ticket.tokenId] || ''}
                              onChange={(e) => handlePriceChange(ticket.tokenId, e.target.value)}
                              aria-invalid={Boolean(priceErrors[ticket.tokenId])}
                              aria-label={`Listing price for ticket ${ticket.tokenId}`}
                              min="0"
                              step="0.0001"
                              disabled={selling || ticket.resaleCount >= ticket.maxResales}
                            />
                            <span className="input-symbol">ETH</span>
                          </div>
                          {priceErrors[ticket.tokenId] && (
                            <div style={{ color: '#ef4444', fontSize: '12px', marginTop: '6px' }}>
                              {priceErrors[ticket.tokenId]}
                            </div>
                          )}
                        </div>
                        
                        <button
                          className="btn btn-primary"
                          onClick={() => {
                            const price = priceInputs[ticket.tokenId];
                            if (price && isValidEthLikePrice(price)) {
                              handleListTicket(ticket, price);
                            } else {
                              setError('Please enter a valid listing price before submitting.');
                            }
                          }}
                          disabled={selling || ticket.resaleCount >= ticket.maxResales || !priceInputs[ticket.tokenId] || Boolean(priceErrors[ticket.tokenId])}
                        >
                          {ticket.resaleCount >= ticket.maxResales ? (
                            'Resale Limit Reached'
                          ) : selling && activeTokenAction === ticket.tokenId ? (
                            <>
                              <span className="loading-spinner" />
                              Listing...
                            </>
                          ) : (
                            <>
                              <span className="btn-icon"><Wallet size={14} strokeWidth={1.8} aria-hidden="true" /></span>
                              List for Sale
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                )}
                
                {ticket.isUsed && (
                  <div className="used-notice">
                    <div className="notice-content">
                      <span className="notice-icon"><CheckCircle2 size={16} strokeWidth={1.8} aria-hidden="true" /></span>
                      <div className="notice-text">
                        <strong>Ticket Already Used</strong>
                        <p>This ticket cannot be listed as it has already been used for entry.</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
                </div>
              </>
            ) : (
              <div className="card" style={{ padding: '1.1rem', borderRadius: 12, color: '#475569' }}>
                Select an event card above to view tickets for that event.
              </div>
            )}
          </div>
        )}
      </div>
      </>
      )}

      {/* Selling Tips */}
      <div className="selling-tips card">
        <h4>Selling Tips</h4>
        <div className="tips-grid">
          <div className="tip-item">
            <div className="tip-icon"><Wallet size={16} strokeWidth={1.8} aria-hidden="true" /></div>
            <div className="tip-content">
              <strong>Price Competitively</strong>
              <p>Check similar tickets to set competitive prices</p>
            </div>
          </div>
          <div className="tip-item">
            <div className="tip-icon"><Clock3 size={16} strokeWidth={1.8} aria-hidden="true" /></div>
            <div className="tip-content">
              <strong>Timing Matters</strong>
              <p>List closer to event date for better prices</p>
            </div>
          </div>
          <div className="tip-item">
            <div className="tip-icon"><RefreshCw size={16} strokeWidth={1.8} aria-hidden="true" /></div>
            <div className="tip-content">
              <strong>Resale Limits</strong>
              <p>Each ticket has a maximum resale limit</p>
            </div>
          </div>
          <div className="tip-item">
            <div className="tip-icon"><TrendingUp size={16} strokeWidth={1.8} aria-hidden="true" /></div>
            <div className="tip-content">
              <strong>Price Updates</strong>
              <p>Adjust prices based on demand and time</p>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="quick-actions card">
        <h4>Quick Actions</h4>
        <div className="actions-grid">
          <button 
            className="btn btn-secondary"
            onClick={() => navigate('/marketplace/browse')}
          >
            <span className="action-icon"><ShoppingBag size={16} strokeWidth={1.8} aria-hidden="true" /></span>
            Browse Tickets
          </button>
          <button 
            className="btn btn-secondary"
            onClick={() => navigate('/dashboard')}
          >
            <span className="action-icon"><BarChart3 size={16} strokeWidth={1.8} aria-hidden="true" /></span>
            Dashboard
          </button>
          <button 
            className="btn btn-secondary"
            onClick={() => navigate('/events')}
          >
            <span className="action-icon"><CalendarDays size={16} strokeWidth={1.8} aria-hidden="true" /></span>
            Buy More Tickets
          </button>
          <button 
            className="btn btn-secondary"
            onClick={() => navigate('/tickets')}
          >
            <span className="action-icon"><Ticket size={16} strokeWidth={1.8} aria-hidden="true" /></span>
            View All Tickets
          </button>
        </div>
      </div>
    </motion.div>
  );
};

export default SellTickets;