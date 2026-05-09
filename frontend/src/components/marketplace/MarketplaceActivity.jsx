import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { marketplaceAPI, eventsAPI } from '../../services/api.js';
import { useMarketplaceChrome } from '../../hooks/useMarketplaceChrome.js';
import { Activity, ArrowRight, RefreshCw } from 'lucide-react';
import '../../AvailableEvents.css';
import '../../Common.css';
import './MarketplaceHub.css';

const MarketplaceActivity = () => {
  const navigate = useNavigate();
  const { mergeChrome } = useMarketplaceChrome();
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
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
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const rows = useMemo(() => listings, [listings]);

  const formatAddr = (a) => (a ? `${a.slice(0, 6)}…${a.slice(-4)}` : '—');

  const headerActions = useMemo(
    () => (
      <>
        <button type="button" className="btn btn-outline" onClick={load} disabled={loading}>
          <RefreshCw size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden />
          Refresh
        </button>
        <button type="button" className="btn btn-primary" onClick={() => navigate('/marketplace/browse')}>
          Open resale <ArrowRight size={16} strokeWidth={1.8} style={{ marginLeft: 4 }} aria-hidden />
        </button>
      </>
    ),
    [load, loading, navigate]
  );

  useEffect(() => {
    mergeChrome({
      title: 'Recent activity',
      subtitle: 'Latest listings — open Browse tickets to confirm price and availability before you buy',
      backFallback: '/marketplace',
      showBack: false,
      actions: headerActions,
    });
  }, [mergeChrome, headerActions]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="browse-listings-page ticket-ui"
    >
      {error && <div className="error-message">{error}</div>}

      <div className="card mp-activity-card">
        {loading ? (
          <div className="mp-skeleton" style={{ margin: 16, minHeight: 200 }} />
        ) : rows.length === 0 ? (
          <div className="ticket-empty-state" style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--primary-600)' }}>
            <Activity size={36} strokeWidth={1.8} style={{ marginBottom: 8 }} />
            <p>No listing activity to show.</p>
          </div>
        ) : (
          <div className="mp-activity-table-wrap">
            <table className="mp-activity-table">
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Venue</th>
                  <th>Price</th>
                  <th>Seller</th>
                  <th>Listed</th>
                  <th>Ref.</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((l) => (
                  <tr  key={`${l.tokenId}-${l.createdAt}`}>
                    <td style={{ color: 'var(--text-primary)' }}>{l.eventName || '—'}</td>
                    <td style={{ color: 'var(--text-primary)' }}>{l.eventVenue || '—'}</td>
                    <td style={{ color: 'var(--text-primary)' }}>{parseFloat(l.price || 0).toFixed(4)} ETH</td>
                    <td style={{ color: 'var(--text-primary)' }}>{formatAddr(l.seller)}</td>
                    <td style={{ color: 'var(--text-primary)' }}>
                      {l.createdAt ? new Date(l.createdAt).toLocaleString() : '—'}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-outline"
                        style={{ padding: '2px 8px', fontSize: '0.75rem' }}
                        onClick={() =>
                          navigate(`/marketplace/browse?tokenId=${encodeURIComponent(String(l.tokenId))}`)
                        }
                      >
                        Open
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
