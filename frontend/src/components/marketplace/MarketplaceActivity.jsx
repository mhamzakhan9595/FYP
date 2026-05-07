import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { marketplaceAPI, eventsAPI } from '../../services/api.js';
import { Activity, ArrowRight, RefreshCw } from 'lucide-react';
import '../../AvailableEvents.css';
import '../../Common.css';
import './MarketplaceHub.css';

const MarketplaceActivity = () => {
  const navigate = useNavigate();
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      setLoading(true);
      setError('');
      const [lr, er] = await Promise.all([
        marketplaceAPI.getListings(true),
        eventsAPI.getEvents(),
      ]);
      const eventMap = {};
      (er.events || []).forEach((e) => {
        eventMap[String(e.eventId)] = e;
      });
      const merged = (lr.listings || []).map((listing) => {
        const eid = listing.eventId != null ? String(listing.eventId) : null;
        const ev = eid ? eventMap[eid] : null;
        return {
          ...listing,
          eventName: listing.eventName || ev?.name || null,
          eventVenue: listing.eventVenue || ev?.venue || null,
        };
      });
      merged.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      setListings(merged.slice(0, 40));
    } catch (e) {
      console.error(e);
      setError('Could not load activity feed.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const rows = useMemo(() => listings, [listings]);

  const formatAddr = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : '—');

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="browse-listings-page ticket-ui"
    >
      <div className="page-header">
        <div>
          <h2>Recent activity</h2>
          <p className="page-subtitle">Latest listings from the API — confirm status on the resale screen before you buy</p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-outline" onClick={load} disabled={loading}>
            <RefreshCw size={14} strokeWidth={1.8} style={{ marginRight: 6 }} />
            Refresh
          </button>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/marketplace/browse')}>
            Open resale <ArrowRight size={16} strokeWidth={1.8} style={{ marginLeft: 4 }} />
          </button>
        </div>
      </div>

      {error && <div className="error-message">{error}</div>}

      <div className="card" style={{ padding: 0, overflow: 'hidden', borderRadius: 12 }}>
        {loading ? (
          <div className="mp-skeleton" style={{ margin: 16, minHeight: 200 }} />
        ) : rows.length === 0 ? (
          <div className="ticket-empty-state" style={{ padding: '2.5rem', textAlign: 'center', color: '#94a3b8' }}>
            <Activity size={36} strokeWidth={1.8} style={{ marginBottom: 8 }} />
            <p>No listing activity to show.</p>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8125rem' }}>
              <thead>
                <tr style={{ textAlign: 'left', background: 'rgba(15,23,42,0.6)', color: '#94a3b8' }}>
                  <th style={{ padding: '10px 12px' }}>Event</th>
                  <th style={{ padding: '10px 12px' }}>Venue</th>
                  <th style={{ padding: '10px 12px' }}>Price</th>
                  <th style={{ padding: '10px 12px' }}>Seller</th>
                  <th style={{ padding: '10px 12px' }}>Listed</th>
                  <th style={{ padding: '10px 12px' }}>Token</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((l) => (
                  <tr key={`${l.tokenId}-${l.createdAt}`} style={{ borderTop: '1px solid rgba(148,163,184,0.15)', color: '#e2e8f0' }}>
                    <td style={{ padding: '10px 12px', fontWeight: 600 }}>{l.eventName || '—'}</td>
                    <td style={{ padding: '10px 12px', color: '#94a3b8' }}>{l.eventVenue || '—'}</td>
                    <td style={{ padding: '10px 12px' }}>{parseFloat(l.price || 0).toFixed(4)} ETH</td>
                    <td style={{ padding: '10px 12px' }}>{formatAddr(l.seller)}</td>
                    <td style={{ padding: '10px 12px', color: '#94a3b8' }}>
                      {l.createdAt ? new Date(l.createdAt).toLocaleString() : '—'}
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <button type="button" className="btn btn-outline" style={{ padding: '2px 8px', fontSize: '0.75rem' }} onClick={() => navigate('/marketplace/browse')}>
                        #{l.tokenId}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </motion.div>
  );
};

export default MarketplaceActivity;
