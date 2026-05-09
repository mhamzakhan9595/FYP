import React, { useState } from 'react';
import { X } from 'lucide-react';
import { supportAPI } from '../services/api.js';

export default function SupportReportModal({ open, onClose, defaultTargetType = 'general', defaultTargetId = '' }) {
  const [targetType, setTargetType] = useState(defaultTargetType);
  const [targetId, setTargetId] = useState(defaultTargetId);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState(false);

  if (!open) return null;

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      await supportAPI.submitReport({ targetType, targetId, message });
      setOk(true);
      setMessage('');
      setTimeout(() => {
        setOk(false);
        onClose();
      }, 1200);
    } catch (ex) {
      setErr(ex?.error || ex?.message || 'Could not submit');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bp-modal-overlay" role="presentation" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="bp-modal" role="dialog" aria-modal="true" aria-labelledby="support-modal-title">
        <div className="bp-modal__head">
          <h3 id="support-modal-title">Report an issue</h3>
          <button type="button" className="bp-modal__close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <form onSubmit={submit} className="bp-modal__body">
          {ok && <p className="success-inline">Thanks — your report was received.</p>}
          {err && <p className="error-message" style={{ marginBottom: 8 }}>{err}</p>}
          <label className="bp-modal__label">
            Type
            <select
              className="web3-form-input"
              value={targetType}
              onChange={(e) => setTargetType(e.target.value)}
            >
              <option value="general">General</option>
              <option value="listing">Listing</option>
              <option value="event">Event</option>
              <option value="user">User / wallet</option>
            </select>
          </label>
          <label className="bp-modal__label">
            Reference id (optional)
            <input
              className="web3-form-input"
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              placeholder="token id, event id, or address"
            />
          </label>
          <label className="bp-modal__label">
            Details
            <textarea
              className="web3-form-input"
              required
              minLength={5}
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="What happened?"
            />
          </label>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Sending…' : 'Submit'}
          </button>
        </form>
      </div>
    </div>
  );
}
