// ============================================================
// TicketCard.jsx — Fixed
//
// FIXES APPLIED:
//   ISSUE-05a — Replaced raw `axios` imports with `qrAPI` from
//               the central api.js service. Raw axios used a
//               relative URL (/api/qr/...) which only works if
//               a Vite proxy is configured. Using apiClient via
//               qrAPI uses the absolute VITE_BACKEND_URL and
//               attaches the Authorization header automatically.
//               The QR endpoints don't require auth per the
//               backend routes, but using the central client
//               keeps the implementation consistent and ensures
//               the base URL is always correct.
//
//   ISSUE-05b — Fixed `expiresIn` reading location.
//               The backend returns:
//                 { success, qrData: { tokenId, t, hmac }, expiresIn, note }
//               The old code read `response.data.qrData` then tried to
//               display `qrData.expiresIn` — but expiresIn is at the
//               response TOP LEVEL, not inside qrData.
//               Fix: store expiresIn in separate state and read it from
//               the top-level response.
// ============================================================

import React, { useState, useEffect } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { qrAPI } from '../services/api.js'; // FIX: was `import axios from 'axios'`
import { useToast } from '../contexts/ToastContext.jsx';
import { readableError } from '../utils/feedback.js';
import { MapPin, CalendarDays, XCircle, Ticket, RefreshCw } from 'lucide-react';
import '../TicketDesignSystem.css';

function resaleSlotsLabel(ticket) {
  const max = Number(ticket?.maxResales);
  const used = Number(ticket?.resaleCount ?? 0);
  if (!Number.isFinite(max)) return '—';
  return `${used}/${max}`;
}

function atResaleLimit(ticket) {
  const max = Number(ticket?.maxResales);
  if (!Number.isFinite(max)) return false;
  return Number(ticket?.resaleCount ?? 0) >= max;
}

const TicketCard = ({ ticket, eventInfo, onRefresh }) => {
  const { showToast } = useToast();
  const [qrData,     setQrData]     = useState(null);
  const [expiresIn,  setExpiresIn]  = useState(null); // FIX: separate state for top-level field
  const [loading,    setLoading]    = useState(false);
  const [error,      setError]      = useState('');

  const refundState = ticket.refundState || 'none';
  const ticketState = ticket.ticketState || 'active';
  const entryUtilityOff =
    ticket.isUsed ||
    ticketState === 'cancelled' ||
    ['refund_pending', 'refunded', 'partially_refunded', 'collectible_only', 'refund_rejected'].includes(
      refundState
    );

  useEffect(() => {
    if (ticket && !ticket.isUsed && !entryUtilityOff) {
      fetchQRCode();
    }
  }, [ticket?.tokenId, entryUtilityOff, ticket?.isUsed]);

  // FIX (ISSUE-05a+b): Use qrAPI (uses apiClient with absolute URL).
  // FIX (ISSUE-05b): Read `expiresIn` from top-level response, not from qrData.
  const fetchQRCode = async () => {
    try {
      setLoading(true);
      setError('');

      const response = await qrAPI.generateQR(ticket.tokenId);
      // response shape: { success, qrData: { tokenId, t, hmac }, expiresIn, note }
      // apiClient interceptor unwraps response.data, so `response` is the body directly.

      setQrData(response.qrData);
      setExpiresIn(response.expiresIn); // FIX: was qrData.expiresIn (undefined)

    } catch (err) {
      console.error('Error fetching QR code:', err);
      setError(err?.error || 'Failed to generate QR code');
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async () => {
    try {
      setLoading(true);

      if (!qrData || !qrData.tokenId || !qrData.t || !qrData.hmac) {
        showToast('QR code is not ready yet.', {
          variant: 'info',
          detail: 'Wait a moment or refresh the page, then try again.',
        });
        return;
      }

      // FIX (ISSUE-05a): Use qrAPI instead of raw axios.post
      const response = await qrAPI.verifyQR({
        tokenId: qrData.tokenId,
        t:       qrData.t,
        hmac:    qrData.hmac,
      });

      if (response.success) {
        showToast('Ticket verified.', { variant: 'success' });
        onRefresh();
      }
    } catch (err) {
      console.error('Verification error:', err);
      showToast(readableError(err, 'Verification failed.'), { variant: 'error', duration: 5500 });
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateString) =>
    new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric', month: 'long', day: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });

  const refundBadge =
    refundState !== 'none'
      ? refundState.replace(/_/g, ' ').toUpperCase()
      : null;

  const headerStatus = (() => {
    if (ticket.isUsed) return 'USED';
    if (!entryUtilityOff) return 'ACTIVE';
    if (ticketState === 'cancelled') return 'CANCELLED';
    if (['collectible_only', 'refunded', 'partially_refunded'].includes(refundState)) return 'COLLECTIBLE';
    if (refundState !== 'none') return 'REFUND';
    return 'INACTIVE';
  })();

  return (
    <div className={`card ticket-shell ticket-ui ${ticket.isUsed ? 'ticket-used' : 'ticket-active'}`}>
      {/* Status Badge */}
      <div className={`ticket-status-badge ${ticket.isUsed ? 'used' : 'active'}`}>
        {headerStatus}
      </div>
      {refundBadge && refundState !== 'none' && (
        <div className="status-badge listed" style={{ marginTop: 8, display: 'inline-block' }}>
          Refund: {refundBadge}
        </div>
      )}

      {/* Header */}
      <div className="ticket-header">
        <div className="ticket-title-row">
          <h3 className="ticket-primary-title">
            Ticket #{ticket.tokenId}
          </h3>
          <div className="status-badge listed">
            Event #{ticket.eventId}
          </div>
        </div>

        <div className="ticket-meta-grid">
          {eventInfo && (
            <div>
              <div className="ticket-subtle">Event</div>
              <div className="detail-value ticket-event-name" title={eventInfo.name}>
                {eventInfo.name}
              </div>
              {eventInfo.venue && (
                <div className="detail-value ticket-venue-line" title={eventInfo.venue}>
                  <span className="ticket-venue-icon"><MapPin size={12} strokeWidth={1.8} aria-hidden="true" /></span>
                  {eventInfo.venue}
                </div>
              )}
              {eventInfo.date && (
                <div className="ticket-subtle">
                  <CalendarDays size={12} strokeWidth={1.8} style={{ marginRight: 4 }} aria-hidden="true" />{formatDate(eventInfo.date)}
                </div>
              )}
            </div>
          )}
          <div>
            <div className="ticket-subtle">
              Resales used / cap
            </div>
            <div className="detail-value">
              <span className={atResaleLimit(ticket) ? 'resale-count error' : 'resale-count success'}>
                {resaleSlotsLabel(ticket)}
              </span>
              {atResaleLimit(ticket) && (
                <span className="resale-warning">
                  (Max reached)
                </span>
              )}
            </div>
          </div>
          <div>
            <div className="ticket-subtle">
              Created
            </div>
            <div className="detail-value">
              {formatDate(ticket.createdAt)}
            </div>
          </div>
        </div>
      </div>

      {/* QR Code Section */}
      {ticket.isUsed ? (
        <div className="ticket-qr-panel used-notice">
          <div className="empty-icon"><XCircle size={32} strokeWidth={1.8} aria-hidden="true" /></div>
          <p className="empty-title">
            Ticket Already Used
          </p>
          {ticket.usedAt && (
            <p className="empty-description">
              Used on: {formatDate(ticket.usedAt)}
            </p>
          )}
        </div>
      ) : entryUtilityOff ? (
        <div className="ticket-qr-panel used-notice">
          <div className="empty-icon"><XCircle size={32} strokeWidth={1.8} aria-hidden="true" /></div>
          <p className="empty-title">Entry not available</p>
          <p className="empty-description">
            This event was cancelled or this ticket is in a refund / proof-only state. Your NFT ownership is unchanged.
          </p>
        </div>
      ) : (
        <div className="qr-section ticket-qr-panel">
          {loading ? (
            <div style={{ textAlign: 'center', width: '100%' }}>
              <div className="ticket-skeleton" style={{ width: '140px', height: '140px', margin: '0 auto 1rem' }} />
              <p className="ticket-subtle">
                Generating QR Code...
              </p>
            </div>
          ) : qrData ? (
            <div>
              <div style={{ padding: '1rem', background: 'white', borderRadius: '0.8rem' }}>
                <QRCodeSVG
                  value={JSON.stringify(qrData)}
                  size={180} level="M" includeMargin
                  bgColor="#FFFFFF" fgColor="#1f2937"
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', marginTop: '1rem' }}>
                <div className="status-dot connected" />
                <p className="ticket-subtle">
                  Expires in: {expiresIn ?? 60}s
                </p>
              </div>
            </div>
          ) : (
            <div>
              <div className="empty-icon"><Ticket size={32} strokeWidth={1.8} aria-hidden="true" /></div>
              <p className="empty-title">
                QR Code not available
              </p>
              {error && (
                <p className="badge danger">
                  {error}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Action Buttons */}
      {!ticket.isUsed && !entryUtilityOff && (
        <div className="ticket-actions">
          <button
            className="btn btn-primary"
            onClick={handleVerify}
            disabled={loading || !qrData}
            style={{ width: '100%', padding: '0.75rem 1.5rem' }}
          >
            {loading ? (
              <>
                <span className="loading-spinner" />
                Verifying...
              </>
            ) : (
              'Verify Ticket'
            )}
          </button>

          <button
            className="btn btn-secondary"
            onClick={fetchQRCode}
            disabled={loading}
            style={{ width: '100%', padding: '0.75rem 1.5rem' }}
          >
            <span style={{ marginRight: '0.5rem' }}><RefreshCw size={14} strokeWidth={1.8} aria-hidden="true" /></span>
            Refresh QR Code
          </button>
        </div>
      )}
    </div>
  );
};

export default TicketCard;