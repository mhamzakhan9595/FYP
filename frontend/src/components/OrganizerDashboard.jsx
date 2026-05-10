// ============================================================
// OrganizerDashboard.jsx — Fixed
//
// FIXES APPLIED:
//   ISSUE-02 — handleCreateEvent() now calls blockchainService
//              .createEvent() on-chain after the backend saves
//              the event. Same two-step fix as EventManagement.jsx.
//              Without this, mintTickets() always reverts because
//              the new contract requires the event to be registered
//              on-chain before any minting can happen.
//
// Note: This component is kept for backwards compatibility but is
// not accessible via any route in the fixed App.jsx — EventManagement
// is the primary organizer interface. If you want to keep this
// component accessible, add a /organizer/legacy route in App.jsx.
// ============================================================

import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { motion } from 'framer-motion';
import { eventsAPI } from '../services/api.js';
import blockchainService from '../services/blockchain.js';
import { isFutureDateTime } from '../utils/formValidation.js';
import { percentInputToBps } from '../utils/royaltyDisplay.js';
import '../AvailableEvents.css';
import '../Common.css';

const OrganizerDashboard = () => {
  const { user } = useAuth();

  const [showCreateForm,  setShowCreateForm]  = useState(false);
  const [loading,         setLoading]         = useState(false);
  const [message,         setMessage]         = useState('');
  const [myEvents,        setMyEvents]        = useState([]);
  const [showMyEvents,    setShowMyEvents]    = useState(false);
  const [mintEventId,     setMintEventId]     = useState('');
  const [ticketCount,     setTicketCount]     = useState('10');
  const [realBalance,     setRealBalance]     = useState('');

  // FIX (ISSUE-16): removed `category` field
  const [eventForm, setEventForm] = useState({
    name: '', description: '', date: '', venue: '',
    maxTickets: '', ticketPrice: '', maxResalePrice: '',
    royaltyPercent: '5', maxResales: '3',
  });

  useEffect(() => {
    if (user?.wallet) checkBalance();
  }, [user?.wallet]);

  const checkBalance = async () => {
    try {
      const balance = await blockchainService.getRealBalance();
      setRealBalance(balance);
    } catch (err) {
      console.error('Balance error:', err);
    }
  };

  // ── Create Event ──────────────────────────────────────────
  // FIX (ISSUE-02): Two-step — backend then on-chain.
  const handleCreateEvent = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);
      setMessage('');

      // Step 1: Backend
      setMessage('📝 Registering event in backend...');
      const royaltyBps = percentInputToBps(eventForm.royaltyPercent);
      if (!Number.isFinite(royaltyBps)) {
        throw new Error('Enter a valid resale royalty between 0 and 100%.');
      }
      const response = await eventsAPI.createEvent({
        name:           eventForm.name,
        description:    eventForm.description,
        date:           eventForm.date,
        venue:          eventForm.venue,
        maxTickets:     parseInt(eventForm.maxTickets),
        ticketPrice:    eventForm.ticketPrice,
        maxResalePrice: eventForm.maxResalePrice || '0',
        royaltyBps,
        maxResales:     parseInt(eventForm.maxResales),
      });

      if (!response.success) {
        throw new Error(response.error || 'Backend event creation failed');
      }

      const { eventId } = response.event;
      setMessage(`✅ Backend saved (eventId: ${eventId}). Registering on blockchain...`);

      // Step 2: On-chain
      const endTime =
        Math.floor(new Date(eventForm.date).getTime() / 1000) + 24 * 60 * 60;

      const maxTicketsParsed = parseInt(eventForm.maxTickets, 10);
      const maxResalesParsed = parseInt(eventForm.maxResales, 10);
      const onChainResult = await blockchainService.createEvent(
        eventId,
        Number.isFinite(maxTicketsParsed) ? maxTicketsParsed : 0,
        Number.isFinite(maxResalesParsed) && maxResalesParsed > 0 ? maxResalesParsed : 3,
        endTime
      );

      if (!onChainResult.success) {
        throw new Error(
          `On-chain createEvent failed: ${onChainResult.error}` +
          `\nEvent saved to backend (ID: ${eventId}) but NOT on-chain. ` +
          `Minting will fail until on-chain registration is complete.`
        );
      }

      setMessage(`🎉 Event created! Backend ID: ${eventId} · Tx: ${onChainResult.transactionHash.slice(0, 18)}...`);

      setEventForm({
        name: '', description: '', date: '', venue: '',
        maxTickets: '', ticketPrice: '', maxResalePrice: '',
        royaltyPercent: '5', maxResales: '3',
      });
      setShowCreateForm(false);

    } catch (err) {
      console.error('handleCreateEvent error:', err);
      setMessage(`❌ ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const fetchMyEvents = async () => {
    try {
      const response = await eventsAPI.getEvents({ organizer: user.wallet });
      setMyEvents(response.events || []);
      setShowMyEvents(true);
    } catch (err) {
      console.error('fetchMyEvents error:', err);
      setMessage('❌ Failed to load your events');
    }
  };

  const handleMintTickets = async () => {
    if (!mintEventId || !ticketCount) {
      setMessage('❌ Please enter event ID and ticket count');
      return;
    }
    try {
      setLoading(true);
      setMessage('Checking event schedule...');

      let evPayload;
      try {
        evPayload = await eventsAPI.getEventById(Number(mintEventId));
      } catch {
        setMessage('❌ Event not found or you do not have access.');
        return;
      }
      const ev = evPayload?.event;
      if (!ev) {
        setMessage('❌ Event not found.');
        return;
      }
      if (user?.wallet?.toLowerCase() !== String(ev.organizer || '').toLowerCase()) {
        setMessage('❌ You can only mint tickets for your own events.');
        return;
      }
      if (!isFutureDateTime(ev.date)) {
        setMessage('❌ Cannot mint: this event\'s scheduled time has passed.');
        return;
      }

      setMessage('Minting tickets on blockchain...');

      const result = await blockchainService.mintTickets(
        parseInt(mintEventId),
        parseInt(ticketCount),
        3,   // default max resales
        '0'  // default max resale price
      );

      if (result.success) {
        setMessage(`🎉 Successfully minted ${ticketCount} tickets! Tx: ${result.transactionHash}`);
        setMintEventId('');
        setTicketCount('10');
        checkBalance();
      } else {
        setMessage(`❌ Minting failed: ${result.error}`);
      }
    } catch (err) {
      console.error('handleMintTickets error:', err);
      setMessage('❌ Failed to mint tickets. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (e) => {
    setEventForm(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const formatDate = (dateString) =>
    new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric', month: 'long', day: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });

  return (
    <motion.div
      className="organizer-dashboard"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
    >
      <div className="dashboard-header">
        <h2>Organizer Dashboard</h2>
        {realBalance && (
          <div className="balance-display">
            <span className="balance-icon">💰</span>
            Balance: {realBalance} ETH
          </div>
        )}
      </div>

      {message && (
        <div className={`message ${message.includes('🎉') ? 'success' : message.includes('📝') || message.includes('✅') ? 'info' : 'error'}`}>
          {message}
        </div>
      )}

      {/* Event Management Card */}
      <div className="card">
        <div className="section-header">
          <h3>Event Management</h3>
          <button className="btn btn-primary" onClick={() => setShowCreateForm(!showCreateForm)}>
            {showCreateForm ? 'Cancel' : 'Create New Event'}
          </button>
        </div>

        {showCreateForm && (
          <form onSubmit={handleCreateEvent} className="event-form">
            <h4>Create New Event</h4>
            <p className="form-description" style={{ fontSize: '0.875rem', color: 'var(--text-tertiary)', marginBottom: '1rem' }}>
              This will register the event in the backend database AND on the blockchain.
              Both steps are required before minting tickets.
            </p>

            <div className="form-grid">
              <div className="form-group">
                <label>Event Name *</label>
                <input type="text" name="name" value={eventForm.name}
                  onChange={handleInputChange} required placeholder="Enter event name" />
              </div>
              <div className="form-group full-width">
                <label>Description *</label>
                <textarea name="description" value={eventForm.description}
                  onChange={handleInputChange} required rows="3" placeholder="Describe your event" />
              </div>
              <div className="form-group">
                <label>Date *</label>
                <input type="datetime-local" name="date" value={eventForm.date}
                  onChange={handleInputChange} required />
              </div>
              <div className="form-group">
                <label>Venue *</label>
                <input type="text" name="venue" value={eventForm.venue}
                  onChange={handleInputChange} required placeholder="Event location" />
              </div>
              <div className="form-group">
                <label>Max Tickets *</label>
                <input type="number" name="maxTickets" value={eventForm.maxTickets}
                  onChange={handleInputChange} required min="1" placeholder="100" />
              </div>
              <div className="form-group">
                <label>Ticket Price (ETH) *</label>
                <input type="text" name="ticketPrice" value={eventForm.ticketPrice}
                  onChange={handleInputChange} required placeholder="0.1" />
              </div>
              <div className="form-group">
                <label>Max Resale Price (ETH)</label>
                <input type="text" name="maxResalePrice" value={eventForm.maxResalePrice}
                  onChange={handleInputChange} placeholder="0 for no limit" />
                <small className="helper-text">0 = No price limit</small>
              </div>
              <div className="form-group">
                <label>Max Resales</label>
                <input type="number" name="maxResales" value={eventForm.maxResales}
                  onChange={handleInputChange} min="0" max="10" />
              </div>
              <div className="form-group">
                <label>Resale royalty (%)</label>
                <input type="number" name="royaltyPercent" value={eventForm.royaltyPercent}
                  onChange={handleInputChange} min="0" max="100" step="0.01" />
                <small className="helper-text">Converted to basis points for on-chain royalties (5 = 5%).</small>
              </div>
            </div>

            <button type="submit" className="btn btn-primary full-width" disabled={loading}>
              {loading ? 'Creating Event...' : 'Create Event (Backend + On-chain)'}
            </button>
          </form>
        )}
      </div>

      {/* Ticket Minting Card */}
      <div className="card">
        <h3>Ticket Minting</h3>
        <p className="section-description">
          Mint NFT tickets for your events on the blockchain.
          The event must have been created (both in backend and on-chain) first.
        </p>

        <div className="quick-actions-card">
          <h4>Quick Actions</h4>
          <div className="actions-row">
            <button className="btn btn-secondary" onClick={fetchMyEvents}>
              View My Events
            </button>

            <div className="mint-controls">
              <input type="number" placeholder="Event ID" value={mintEventId}
                onChange={e => setMintEventId(e.target.value)} className="mint-input" />
              <input type="number" placeholder="Count" value={ticketCount}
                onChange={e => setTicketCount(e.target.value)} className="mint-input" />
              <button className="btn btn-secondary" onClick={handleMintTickets} disabled={loading}>
                {loading ? 'Minting...' : 'Mint Tickets'}
              </button>
            </div>
          </div>

          {showMyEvents && myEvents.length > 0 && (
            <div className="events-list">
              <h5>Your Events:</h5>
              {myEvents.map(event => (
                <div key={event.eventId} className="event-item">
                  <div className="event-header">
                    <strong>{event.name}</strong>
                    <span className="event-id">ID: {event.eventId}</span>
                  </div>
                  <div className="event-details">
                    <div className="event-info">
                      <span>{event.venue}</span>
                      <span>{formatDate(event.date)}</span>
                    </div>
                    <div className="event-stats">
                      <span>Max Tickets: {event.maxTickets}</span>
                      <span>Price: {event.ticketPrice} ETH</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Revenue Analytics Card */}
      <div className="card">
        <h3>Revenue Analytics</h3>
        <div className="analytics-grid">
          <div className="analytics-card primary">
            <div className="analytics-value">{myEvents.length}</div>
            <div className="analytics-label">Total Events</div>
          </div>
          <div className="analytics-card success">
            <div className="analytics-value">
              {myEvents.reduce((s, e) => s + parseInt(e.maxTickets || 0), 0)}
            </div>
            <div className="analytics-label">Total Tickets</div>
          </div>
          <div className="analytics-card warning">
            <div className="analytics-value">{realBalance || '0.00'}</div>
            <div className="analytics-label">Current Balance (ETH)</div>
          </div>
          <div className="analytics-card info">
            <div className="analytics-value">
              {myEvents.reduce((s, e) => s + parseFloat(e.ticketPrice || 0) * parseInt(e.maxTickets || 0), 0).toFixed(2)}
            </div>
            <div className="analytics-label">Potential Revenue (ETH)</div>
          </div>
        </div>
      </div>
    </motion.div>
  );
};

export default OrganizerDashboard;