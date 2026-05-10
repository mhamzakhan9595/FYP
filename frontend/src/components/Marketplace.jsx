import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext.jsx';
import { formatTxSnippet, readableError } from '../utils/feedback.js';
import { motion } from 'framer-motion';
import { marketplaceAPI, ticketsAPI } from '../services/api.js';
import blockchainService from '../services/blockchain.js';
import { enrichListingsWithMarketStatus } from '../utils/listingMarketStatus.js';
import { Search, Wallet, Store, Trash2 } from 'lucide-react';
import "../AvailableEvents.css";
import "../Common.css";
import "../Marketplace.css";
import "../TicketDesignSystem.css";
const Marketplace = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [listings, setListings] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('browse');
  const [realBalance, setRealBalance] = useState('');

  useEffect(() => {
    if (user?.wallet) {
      fetchMarketplaceData();
      checkBalance();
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

  const fetchMarketplaceData = async () => {
    try {
      setLoading(true);
      
      // Get listings from backend
      const listingsResponse = await marketplaceAPI.getListings(true);
      
      // VERIFY each listing on-chain
      const verifiedListings = [];
      for (const listing of listingsResponse.listings || []) {
        try {
          const onChainListing = await blockchainService.getListing(listing.tokenId);
          if (onChainListing && onChainListing.active) {
            verifiedListings.push({
              ...listing,
              verified: true
            });
          } else {
            console.warn(`Listing ${listing.tokenId} not active on-chain, removing`);
          }
        } catch (error) {
          console.error(`Error verifying listing ${listing.tokenId}:`, error);
        }
      }
      
      const enriched = await enrichListingsWithMarketStatus(verifiedListings, blockchainService, {
        concurrency: 6,
      });
      setListings(enriched);
      
      // Get user's tickets
      if (user?.wallet) {
        const ticketsResponse = await ticketsAPI.getOwnedTickets(user.wallet);
        const userTickets = ticketsResponse.tickets || [];
        setTickets(userTickets.filter(ticket => !ticket.isUsed));
      }
      
    } catch (error) {
      console.error('Error fetching marketplace data:', error);
      setError('Failed to load marketplace data');
    } finally {
      setLoading(false);
    }
  };

  const handleListTicket = async (tokenId, price) => {
    try {
      setLoading(true);
      
      // 🆕 ADDED: Check if already listed
      const isAlreadyListed = await blockchainService.isListed(tokenId);
      if (isAlreadyListed) {
        showToast('This ticket is already listed.', {
          variant: 'error',
          detail: 'Cancel the current listing before creating a new one.',
          duration: 5000,
        });
        setLoading(false);
        return;
      }
      
      // Check resale limits on-chain
      const currentResaleCount = await blockchainService.getResaleCount(tokenId);
      const maxResales = await blockchainService.getMaxResales(tokenId);
      
      if (currentResaleCount >= maxResales) {
        showToast(`This ticket has reached its resale limit (${maxResales}).`, { variant: 'error', duration: 5000 });
        setLoading(false);
        return;
      }
      
      // REAL BLOCKCHAIN LISTING
      const result = await blockchainService.listTicket(tokenId, price);

      if (result.success) {
        showToast('Ticket listed on the marketplace.', {
          variant: 'success',
          detail: result.transactionHash ? `Tx ${formatTxSnippet(result.transactionHash)}` : undefined,
          duration: 5000,
        });
        // Refresh data
        setTimeout(() => {
          fetchMarketplaceData();
          checkBalance();
        }, 3000);
      } else {
        showToast(readableError(result.error, 'Listing could not be completed.'), { variant: 'error', duration: 5500 });
      }
    } catch (error) {
      console.error('Error listing ticket:', error);
      showToast(readableError(error, 'Listing could not be completed.'), { variant: 'error', duration: 5500 });
    } finally {
      setLoading(false);
    }
  };

  const handleBuyTicket = async (listing) => {
    try {
      if (listing.marketStatus && !listing.marketStatus.canBuy) {
        showToast(
          listing.marketStatus.buyerHint ||
            'This listing cannot be purchased right now. The seller may need to refresh or cancel a stale listing.',
          { variant: 'error', duration: 5500 }
        );
        return;
      }
      // Prevent self-purchase
      if (user?.wallet.toLowerCase() === listing.seller.toLowerCase()) {
        showToast('You cannot buy your own listing.', { variant: 'error' });
        return;
      }

      setLoading(true);
      
      // Check resale limits
      const currentResaleCount = await blockchainService.getResaleCount(listing.tokenId);
      const maxResales = await blockchainService.getMaxResales(listing.tokenId);
      
      if (currentResaleCount >= maxResales) {
        showToast(`This ticket has reached its resale limit (${maxResales}).`, { variant: 'error', duration: 5000 });
        setLoading(false);
        return;
      }

      // REAL BLOCKCHAIN PURCHASE
      const result = await blockchainService.buyTicket(listing.tokenId, listing.price);

      if (result.success) {
        showToast('Purchase complete.', {
          variant: 'success',
          detail: result.transactionHash ? `Tx ${formatTxSnippet(result.transactionHash)}` : undefined,
          duration: 5000,
        });
        setTimeout(() => {
          fetchMarketplaceData();
          checkBalance();
        }, 3000);
      } else {
        showToast(readableError(result.error, 'Purchase could not be completed.'), { variant: 'error', duration: 5500 });
      }
    } catch (error) {
      console.error('Error buying ticket:', error);
      showToast(readableError(error, 'Purchase could not be completed.'), { variant: 'error', duration: 5500 });
    } finally {
      setLoading(false);
    }
  };

  // 🆕 ADDED: Missing function to cancel listings
  const handleCancelListing = async (tokenId) => {
    try {
      setLoading(true);
      
      const result = await blockchainService.cancelListing(tokenId);
      
      if (result.success) {
        showToast('Listing cancelled.', {
          variant: 'success',
          detail: result.transactionHash ? `Tx ${formatTxSnippet(result.transactionHash)}` : undefined,
          duration: 5000,
        });
        setTimeout(() => fetchMarketplaceData(), 3000);
      } else {
        showToast(readableError(result.error, 'Could not cancel the listing.'), { variant: 'error', duration: 5500 });
      }
    } catch (error) {
      console.error('Cancel error:', error);
      showToast(readableError(error, 'Could not cancel the listing.'), { variant: 'error', duration: 5500 });
    } finally {
      setLoading(false);
    }
  };

  const formatAddress = (address) => {
    if (!address) return '';
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  };

  return (
    <motion.div 
      className="marketplace ticket-ui"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
    >
      <div className="dashboard-header">
        <div>
          <h2>Ticket Marketplace</h2>
          <div className="marketplace-stats">
            <span className="badge primary">
              {listings.length} tickets available
            </span>
            {realBalance && (
              <span className="badge success">
                <Wallet size={14} strokeWidth={1.8} aria-hidden="true" />
                Balance: {realBalance} ETH
              </span>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="error-message">
          {error}
        </div>
      )}

      {/* Marketplace Tabs */}
      <div className="marketplace-tabs">
        <button 
          className={`tab-btn ${activeTab === 'browse' ? 'active' : ''}`} 
          onClick={() => setActiveTab('browse')}
        >
          <Search size={14} strokeWidth={1.8} aria-hidden="true" />
          Browse Listings
        </button>
        <button 
          className={`tab-btn ${activeTab === 'sell' ? 'active' : ''}`} 
          onClick={() => setActiveTab('sell')}
        >
          <Wallet size={14} strokeWidth={1.8} aria-hidden="true" />
          Sell Tickets
        </button>
      </div>

      {/* Browse Tab */}
      {activeTab === 'browse' && (
        <div className="listings-section">
          <h3>Available Tickets</h3>

          {listings.length === 0 ? (
            <div className="empty-state ticket-empty-state">
              <div className="empty-icon"><Store size={34} strokeWidth={1.8} aria-hidden="true" /></div>
              <p className="empty-title">No tickets available</p>
              <p className="empty-description">
                Check back later or list your own tickets
              </p>
            </div>
          ) : (
            <div className="listings-grid">
              {listings.map(listing => {
                const ms = listing.marketStatus;
                const canBuy = Boolean(ms?.canBuy);
                const isSeller = user?.wallet?.toLowerCase() === listing.seller?.toLowerCase();
                return (
                <div key={listing.tokenId} className={`card listing-card ticket-ui${ms && !canBuy ? ' listing-card--unavailable' : ''}`}>
                  <div className="listing-header">
                    <div className="listing-title">
                      <h4>Ticket #{listing.tokenId}</h4>
                      <span className="listing-price">
                        {listing.price} ETH
                      </span>
                    </div>

                    <div className="listing-details">
                      <div className="detail-item">
                        <div className="detail-label">Seller</div>
                        <div className="detail-value mono">
                          {formatAddress(listing.seller)}
                        </div>
                      </div>
                      <div className="detail-item">
                        <div className="detail-label">Status</div>
                        <div className={`detail-value ${canBuy ? 'success' : ''}`}>
                          {canBuy ? (
                            <>
                              <span className="status-dot connected" />
                              {ms?.label || 'Available'}
                            </>
                          ) : (
                            <span title={ms?.buyerHint || ''}>{ms?.label || 'Unavailable'}</span>
                          )}
                        </div>
                      </div>
                    </div>
                    {!isSeller && ms?.buyerHint && (
                      <p className="listing-buyer-hint" style={{ marginTop: 8 }}>{ms.buyerHint}</p>
                    )}
                    {isSeller && ms?.sellerHint && (
                      <p className="listing-seller-hint" style={{ marginTop: 8 }}>{ms.sellerHint}</p>
                    )}
                  </div>

                  <div className="listing-actions">
                    {isSeller ? (
                      <button
                        className="btn btn-warning"
                        onClick={() => handleCancelListing(listing.tokenId)}
                        disabled={loading}
                      >
                        <Trash2 size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />Cancel Listing
                      </button>
                    ) : (
                      <button
                        className="btn btn-primary"
                        onClick={() => handleBuyTicket(listing)}
                        disabled={loading || !canBuy}
                        title={!canBuy && ms?.buyerHint ? ms.buyerHint : undefined}
                      >
                        {loading ? (
                          <>
                            <span className="loading-spinner" />
                            Processing...
                          </>
                        ) : !canBuy ? (
                          'Purchase unavailable'
                        ) : (
                          `Buy for ${listing.price} ETH`
                        )}
                      </button>
                    )}
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Sell Tab */}
      {activeTab === 'sell' && (
        <div className="sell-section">
          <h3>Your Tickets Available for Sale</h3>

          {tickets.length === 0 ? (
            <div className="empty-state ticket-empty-state">
              <div className="empty-icon"><Store size={34} strokeWidth={1.8} aria-hidden="true" /></div>
              <p className="empty-title">No tickets available for sale</p>
              <p className="empty-description">
                Purchase tickets from events to list them here
              </p>
            </div>
          ) : (
            <div className="tickets-grid">
              {tickets.map(ticket => (
                <div key={ticket.tokenId} className="card ticket-card">
                  <div className="ticket-header">
                    <div className="ticket-title">
                      <h4>Ticket #{ticket.tokenId}</h4>
                      <div className="resale-count">
                        <span className="resale-label">Resales:</span>
                        <span className={`resale-badge ${
                          ticket.resaleCount >= ticket.maxResales ? 'error' : 'success'
                        }`}>
                          {ticket.resaleCount}/{ticket.maxResales}
                        </span>
                      </div>
                    </div>
                    
                    <div className="ticket-details">
                      <div className="detail-row">
                        <div className="detail-item">
                          <div className="detail-label">Event ID</div>
                          <div className="detail-value">#{ticket.eventId}</div>
                        </div>
                        <div className="detail-item">
                          <div className="detail-label">Status</div>
                          <div className={`detail-value ${
                            ticket.isUsed ? 'error' : 'success'
                          }`}>
                            <span className="status-dot" />
                            {ticket.isUsed ? 'Used' : 'Active'}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="price-input">
                    <label>Listing Price (ETH)</label>
                    <div className="input-with-symbol">
                      <span className="input-symbol">ETH</span>
                      <input
                        type="number"
                        placeholder="e.g 0.1"
                        id={`price-${ticket.tokenId}`}
                        min="0"
                        step="0.0001"
                      />
                    </div>
                  </div>

                  <button
                    className="btn btn-primary"
                    onClick={() => {
                      const price = document.getElementById(`price-${ticket.tokenId}`).value;
                      if (price && !isNaN(price) && Number(price) > 0) {
                        handleListTicket(ticket.tokenId, price);
                      } else {
                        showToast('Enter a valid price greater than zero.', { variant: 'error' });
                      }
                    }}
                    disabled={loading || ticket.resaleCount >= ticket.maxResales}
                  >
                    {ticket.resaleCount >= ticket.maxResales ? (
                      'Resale Limit Reached'
                    ) : loading ? (
                      <>
                        <span className="loading-spinner" />
                        Listing...
                      </>
                    ) : (
                      'List for Sale'
                    )}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
};

export default Marketplace;