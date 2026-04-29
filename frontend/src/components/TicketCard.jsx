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

const TicketCard = ({ ticket, onRefresh }) => {
  const [qrData,     setQrData]     = useState(null);
  const [expiresIn,  setExpiresIn]  = useState(null); // FIX: separate state for top-level field
  const [loading,    setLoading]    = useState(false);
  const [error,      setError]      = useState('');

  useEffect(() => {
    if (ticket && !ticket.isUsed) {
      fetchQRCode();
    }
  }, [ticket?.tokenId]);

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
        alert('QR code data is not ready. Please wait or refresh.');
        return;
      }

      // FIX (ISSUE-05a): Use qrAPI instead of raw axios.post
      const response = await qrAPI.verifyQR({
        tokenId: qrData.tokenId,
        t:       qrData.t,
        hmac:    qrData.hmac,
      });

      if (response.success) {
        alert('✅ Ticket verified successfully!');
        onRefresh();
      }
    } catch (err) {
      console.error('Verification error:', err);
      const msg = err?.error || err?.message || 'Verification failed. Please try again.';
      alert(`Verification failed: ${msg}`);
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateString) =>
    new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric', month: 'long', day: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });

  return (
    <div
      className="card"
      style={{
        display: 'flex', flexDirection: 'column', height: '100%',
        border: ticket.isUsed ? '1px solid #fca5a5' : '1px solid var(--border)',
        position: 'relative', overflow: 'hidden',
      }}
    >
      {/* Status Badge */}
      <div style={{
        position: 'absolute', top: '1rem', right: '1rem',
        background: ticket.isUsed ? '#fee2e2' : '#d1fae5',
        color: ticket.isUsed ? '#dc2626' : '#065f46',
        padding: '0.25rem 0.75rem', borderRadius: '9999px',
        fontSize: '0.75rem', fontWeight: '700', zIndex: 1,
      }}>
        {ticket.isUsed ? 'USED' : 'ACTIVE'}
      </div>

      {/* Header */}
      <div className="ticket-header" style={{ marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
          <h3 style={{ fontSize: '1.5rem', fontWeight: '800', color: 'var(--text-primary)' }}>
            Ticket #{ticket.tokenId}
          </h3>
          <div style={{
            background: 'linear-gradient(135deg, var(--primary), var(--secondary))',
            color: 'white', padding: '0.25rem 0.75rem',
            borderRadius: 'var(--radius-md)', fontSize: '0.875rem', fontWeight: '700',
          }}>
            Event #{ticket.eventId}
          </div>
        </div>

        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          padding: '0.75rem', background: '#f8fafc',
          borderRadius: 'var(--radius-md)', marginBottom: '1rem',
        }}>
          <div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
              Resale Count
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{
                fontSize: '1.125rem', fontWeight: '800',
                color: ticket.resaleCount >= ticket.maxResales ? '#dc2626' : 'var(--text-primary)',
              }}>
                {ticket.resaleCount}/{ticket.maxResales}
              </span>
              {ticket.resaleCount >= ticket.maxResales && (
                <span style={{ fontSize: '0.75rem', color: '#dc2626', fontWeight: '600' }}>
                  (Max reached)
                </span>
              )}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
              Created
            </div>
            <div style={{ fontSize: '0.875rem', fontWeight: '600', color: 'var(--text-primary)' }}>
              {formatDate(ticket.createdAt)}
            </div>
          </div>
        </div>
      </div>

      {/* QR Code Section */}
      {ticket.isUsed ? (
        <div style={{
          textAlign: 'center', padding: '2rem 1rem', background: '#f8fafc',
          borderRadius: 'var(--radius-lg)', marginBottom: '1.5rem', flex: 1,
          display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center',
        }}>
          <div style={{
            width: '80px', height: '80px', background: '#fee2e2', borderRadius: '50%',
            display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1rem',
          }}>
            <span style={{ fontSize: '2rem', color: '#dc2626' }}>✗</span>
          </div>
          <p style={{ fontSize: '1rem', fontWeight: '600', color: '#dc2626', marginBottom: '0.5rem' }}>
            Ticket Already Used
          </p>
          {ticket.usedAt && (
            <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
              Used on: {formatDate(ticket.usedAt)}
            </p>
          )}
        </div>
      ) : (
        <div className="qr-section" style={{
          textAlign: 'center', padding: '1.5rem', background: '#f8fafc',
          borderRadius: 'var(--radius-lg)', marginBottom: '1.5rem', flex: 1,
          display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center',
        }}>
          {loading ? (
            <div style={{ textAlign: 'center' }}>
              <div style={{
                width: '120px', height: '120px', background: '#f3f4f6',
                borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center',
                justifyContent: 'center', margin: '0 auto 1rem',
              }}>
                <div className="loading-spinner" style={{
                  width: '2rem', height: '2rem', border: '3px solid var(--border)',
                  borderTopColor: 'var(--primary)', borderRadius: '50%',
                  animation: 'spin 1s linear infinite',
                }} />
              </div>
              <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', fontWeight: '500' }}>
                Generating QR Code...
              </p>
            </div>
          ) : qrData ? (
            <div>
              <div style={{
                padding: '1rem', background: 'white', borderRadius: 'var(--radius-md)',
                display: 'inline-block', boxShadow: 'var(--shadow-sm)',
              }}>
                <QRCodeSVG
                  value={JSON.stringify(qrData)}
                  size={180} level="M" includeMargin
                  bgColor="#FFFFFF" fgColor="#1f2937"
                />
              </div>
              <div style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                gap: '0.5rem', marginTop: '1rem',
              }}>
                <div style={{
                  width: '8px', height: '8px', borderRadius: '50%',
                  background: '#10b981', animation: 'pulse 2s infinite',
                }} />
                {/* FIX (ISSUE-05b): use expiresIn state (top-level) not qrData.expiresIn */}
                <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: '500' }}>
                  Expires in: {expiresIn ?? 60}s
                </p>
              </div>
            </div>
          ) : (
            <div>
              <div style={{
                width: '120px', height: '120px', background: '#f3f4f6',
                borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center',
                justifyContent: 'center', margin: '0 auto 1rem',
              }}>
                <span style={{ fontSize: '2rem', color: '#9ca3af' }}>🎫</span>
              </div>
              <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>
                QR Code not available
              </p>
              {error && (
                <p style={{
                  fontSize: '0.75rem', color: '#dc2626', background: '#fee2e2',
                  padding: '0.25rem 0.5rem', borderRadius: 'var(--radius-sm)',
                }}>
                  {error}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Action Buttons */}
      {!ticket.isUsed && (
        <div className="ticket-actions" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <button
            className="btn btn-primary"
            onClick={handleVerify}
            disabled={loading || !qrData}
            style={{ width: '100%', padding: '0.75rem 1.5rem' }}
          >
            {loading ? (
              <>
                <span className="loading-spinner" style={{
                  display: 'inline-block', width: '1rem', height: '1rem',
                  border: '2px solid rgba(255,255,255,0.3)', borderTopColor: 'white',
                  borderRadius: '50%', animation: 'spin 1s linear infinite', marginRight: '0.5rem',
                }} />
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
            <span style={{ marginRight: '0.5rem' }}>🔄</span>
            Refresh QR Code
          </button>
        </div>
      )}

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:.5} }
      `}</style>
    </div>
  );
};

export default TicketCard;