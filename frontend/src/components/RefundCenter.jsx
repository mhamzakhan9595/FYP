import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { refundsAPI, eventsAPI } from '../services/api.js';
import { motion } from 'framer-motion';
import { RefreshCw, Ticket, AlertCircle } from 'lucide-react';
import { MarketplacePageHero } from './ui/AppPageHeader';

const REFUND_LABEL = {
  none: '—',
  refundable: 'Eligible for refund',
  refund_pending: 'Refund pending review',
  refunded: 'Refunded (collectible proof)',
  refund_rejected: 'Refund not approved',
  partially_refunded: 'Partially refunded',
  collectible_only: 'Collectible / proof only',
};

export default function RefundCenter() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [records, setRecords] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [eventMap, setEventMap] = useState({});
  const [noteByToken, setNoteByToken] = useState({});

  const load = useCallback(async () => {
    setErr('');
    setLoading(true);
    try {
      const [myRes, evRes] = await Promise.all([refundsAPI.my(), eventsAPI.getEvents()]);
      setRecords(myRes.records || []);
      setTickets(myRes.tickets || []);
      const m = {};
      (evRes.events || []).forEach((e) => {
        m[String(e.eventId)] = e;
      });
      setEventMap(m);
    } catch (e) {
      setErr(e?.error || e?.message || 'Could not load refunds');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const requestRefund = async (tokenId) => {
    setErr('');
    try {
      await refundsAPI.request(tokenId, noteByToken[tokenId] || '');
      await load();
    } catch (e) {
      setErr(e?.error || e?.message || 'Request failed');
    }
  };

  const eligibleTickets = tickets.filter(
    (t) => t.refundState === 'refundable' || t.refundState === 'refund_rejected'
  );

  if (loading) {
    return (
      <div className="loading-container">
        <div className="loading-spinner-large">
          <div className="spinner" />
          <p>Loading refund center…</p>
        </div>
      </div>
    );
  }

  return (
    <motion.div className="my-tickets-page ticket-ui" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <MarketplacePageHero
        eyebrow="Post-cancellation"
        icon={Ticket}
        title="Refund center"
        subtitle="Request refunds for cancelled events. Payouts are sent manually by organizers — this dashboard tracks status only."
      />

      {err && (
        <div className="error-message" style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <AlertCircle size={18} aria-hidden />
          {err}
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, marginBottom: '1rem' }}>
        <button type="button" className="btn btn-outline" onClick={load}>
          <RefreshCw size={14} style={{ marginRight: 6 }} aria-hidden />
          Refresh
        </button>
        <Link to="/tickets" className="btn btn-secondary">
          My tickets
        </Link>
      </div>

      <div className="card" style={{ padding: '1rem', marginBottom: '1rem' }}>
        <h4 style={{ marginTop: 0 }}>Eligible tickets</h4>
        {!eligibleTickets.length && (
          <p className="ticket-subtle">No tickets are currently in a refundable state for your wallet.</p>
        )}
        {Object.values(eventMap).some(e => e.organizer?.toLowerCase() === user?.wallet?.toLowerCase()) && (
          <p className="ticket-subtle" style={{ marginTop: 4, fontStyle: 'italic' }}>
            * Some tickets are managed through the Organizer Hub and are not listed here.
          </p>
        )}
        <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {eligibleTickets.map((t) => {
            const ev = eventMap[String(t.eventId)];
            return (
              <li
                key={t.tokenId}
                style={{
                  borderBottom: '1px solid var(--border-light)',
                  padding: '0.75rem 0',
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 10,
                  alignItems: 'center',
                }}
              >
                <div style={{ flex: '1 1 200px' }}>
                  <strong>#{t.tokenId}</strong>{' '}
                  <span className="ticket-subtle">
                    {ev?.name || `Event ${t.eventId}`} · {REFUND_LABEL[t.refundState] || t.refundState}
                  </span>
                </div>
                <input
                  className="web3-form-input"
                  style={{ flex: '1 1 160px', minWidth: 120 }}
                  placeholder="Optional note to organizer"
                  value={noteByToken[t.tokenId] || ''}
                  onChange={(e) => setNoteByToken((prev) => ({ ...prev, [t.tokenId]: e.target.value }))}
                />
                <button type="button" className="btn btn-primary btn-sm" onClick={() => requestRefund(t.tokenId)}>
                  Request refund
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="card" style={{ padding: '1rem' }}>
        <h4 style={{ marginTop: 0 }}>Refund history</h4>
        {!records.length && <p className="ticket-subtle">No refund requests yet.</p>}
        <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {records.map((r) => (
            <li
              key={r._id}
              style={{
                borderBottom: '1px solid var(--border-light)',
                padding: '0.65rem 0',
                fontSize: '0.9rem',
              }}
            >
              <strong>Token #{r.tokenId}</strong> · {r.status}
              {r.partialRefundBps != null && r.partialRefundBps < 10000 && (
                <span className="ticket-subtle"> · {r.partialRefundBps / 100}% guidance</span>
              )}
              {r.payoutTxHash && (
                <div className="ticket-subtle" style={{ fontFamily: 'monospace', fontSize: '0.8rem' }}>
                  Tx: {r.payoutTxHash}
                </div>
              )}
              {r.rejectionReason && (
                <div className="badge danger" style={{ marginTop: 6 }}>
                  {r.rejectionReason}
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </motion.div>
  );
}
