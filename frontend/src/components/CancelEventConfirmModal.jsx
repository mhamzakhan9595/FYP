import React from 'react';
import { X, AlertTriangle } from 'lucide-react';

/**
 * Irreversible on-chain cancel — copy matches contract + ops impact.
 */
export default function CancelEventConfirmModal({
  open,
  onClose,
  eventName,
  eventId,
  onConfirm,
  busy,
  error,
  success,
  chainHint,
}) {
  if (!open) return null;

  return (
    <div className="bp-modal-overlay" role="presentation" onClick={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <div className="bp-modal" role="dialog" aria-modal="true" aria-labelledby="cancel-event-title" style={{ maxWidth: 480 }}>
        <div className="bp-modal__head">
          <h3 id="cancel-event-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertTriangle size={20} style={{ color: '#f59e0b' }} aria-hidden />
            Cancel event on-chain?
          </h3>
          <button type="button" className="bp-modal__close" onClick={onClose} disabled={busy} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="bp-modal__body">
          <p style={{ margin: '0 0 12px', fontWeight: 600 }}>
            {eventName ? `“${eventName}”` : 'This event'} (ID {eventId})
          </p>
          <p style={{ margin: '0 0 10px', fontSize: '0.92rem', lineHeight: 1.5, color: 'var(--text-secondary)' }}>
            This action is <strong>irreversible</strong> on the blockchain. After you confirm in your wallet:
          </p>
          <ul style={{ margin: '0 0 14px', paddingLeft: '1.2rem', fontSize: '0.9rem', lineHeight: 1.55, color: 'var(--text-secondary)' }}>
            <li>The event becomes <strong>inactive</strong> on-chain.</li>
            <li>Existing tickets become <strong>unusable</strong> for transfers and new marketplace listings.</li>
            <li>
              Active marketplace listings are <strong>returned from escrow</strong> via organizer/admin batch cleanup (or optional
              relayer) after cancellation; sellers can also batch-delist with an updated marketplace contract.
            </li>
            <li><strong>Refunds are not automatic</strong> — BlockPass does not process refunds from this action.</li>
          </ul>
          {chainHint && (
            <p style={{ margin: '0 0 12px', fontSize: '0.82rem', opacity: 0.85 }}>{chainHint}</p>
          )}
          {error && (
            <p className="error-message" style={{ marginBottom: 12 }}>
              {error}
            </p>
          )}
          {success && (
            <p style={{ marginBottom: 12, color: '#22c55e', fontSize: '0.92rem' }}>
              {success}
            </p>
          )}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>
              Back
            </button>
            <button type="button" className="btn btn-primary" style={{ background: '#b91c1c', borderColor: '#991b1b' }} onClick={onConfirm} disabled={busy}>
              {busy ? 'Waiting for wallet…' : 'Cancel event on-chain'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
