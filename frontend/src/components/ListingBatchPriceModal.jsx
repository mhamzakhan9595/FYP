import React, { useState, useEffect, useCallback } from 'react';
import { X } from 'lucide-react';
import { sanitizeDecimalInput, isValidEthLikePrice } from '../utils/formValidation.js';
import { MARKETPLACE_MIN_LISTINGS_FOR_PRICE_BATCH } from '../services/blockchain.js';

/**
 * Batch edit listing prices (ETH strings). Parent sends on-chain txs.
 */
export default function ListingBatchPriceModal({
  open,
  onClose,
  rows,
  title = 'Update listing prices',
  busy,
  /** Runs gas simulation then parent opens the same confirm flow as bulk listing. Requires more than 3 listings (min 4). */
  onPrepareBatch,
  onApplySequential,
  maxBatch,
  /** When false, in-place batch txs are unavailable; one-by-one still uses smart update (cancel+relist on legacy). */
  batchUpdatesAvailable = true,
}) {
  const [batchPrepareBusy, setBatchPrepareBusy] = useState(false);
  const [prices, setPrices] = useState({});
  const [errors, setErrors] = useState({});
  const [uniformPrice, setUniformPrice] = useState('');

  const resetFromRows = useCallback(() => {
    const init = {};
    (rows || []).forEach((r) => {
      init[r.tokenId] = String(r.currentPrice ?? '');
    });
    setPrices(init);
    setErrors({});
    setUniformPrice('');
  }, [rows]);

  useEffect(() => {
    if (open) resetFromRows();
  }, [open, resetFromRows]);

  if (!open) return null;

  const rowCount = (rows || []).length;
  const meetsBatchMinimum = rowCount >= MARKETPLACE_MIN_LISTINGS_FOR_PRICE_BATCH;
  const batchActionBusy = busy || batchPrepareBusy;

  const handleChange = (tokenId, raw) => {
    const v = sanitizeDecimalInput(raw, 6);
    setPrices((p) => ({ ...p, [tokenId]: v }));
    setErrors((e) => {
      const next = { ...e };
      delete next[tokenId];
      return next;
    });
  };

  const validateAll = () => {
    const e = {};
    let ok = true;
    for (const r of rows || []) {
      const v = prices[r.tokenId];
      if (!v || !isValidEthLikePrice(v)) {
        e[r.tokenId] = 'Enter a valid ETH price';
        ok = false;
      }
    }
    setErrors(e);
    return ok;
  };

  const buildPairs = () =>
    (rows || []).map((r) => ({ tokenId: r.tokenId, price: prices[r.tokenId] }));

  const applyUniform = () => {
    const u = sanitizeDecimalInput(uniformPrice, 6);
    if (!u || !isValidEthLikePrice(u)) return;
    const next = {};
    (rows || []).forEach((r) => {
      next[r.tokenId] = u;
    });
    setPrices(next);
    setErrors({});
  };

  return (
    <div
      className="bp-modal-overlay"
      role="presentation"
      onClick={(e) => e.target === e.currentTarget && !batchActionBusy && onClose()}
    >
      <div className="bp-modal" role="dialog" aria-modal="true" style={{ maxWidth: 520 }}>
        <div className="bp-modal__head">
          <h3 style={{ margin: 0 }}>{title}</h3>
          <button type="button" className="bp-modal__close" onClick={onClose} disabled={batchActionBusy} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <div className="bp-modal__body">
          <p style={{ margin: '0 0 12px', fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            {batchUpdatesAvailable ? (
              <>
                In-place updates use one on-chain transaction per batch (up to {maxBatch ?? 80} listings).{' '}
                <strong>Changing the listing price does not use a resale slot</strong> — only completed purchases increment the
                on-chain resale counter. Each ticket still has an organizer-defined <strong>listing price ceiling</strong>{' '}
                (max resale price); asks above that value will be rejected by the contract.
              </>
            ) : (
              <>
                This marketplace does not expose batch in-place price edits. Use <strong>One-by-one</strong> — each row uses
                a safe update path (in-place when available, otherwise cancel + relist). Price edits do not consume resale
                slots; the resale cap limits how many times a ticket can <em>sell</em>, not how often you may revise the ask.
              </>
            )}
          </p>
          <p style={{ margin: '0 0 12px', fontSize: '0.82rem', color: 'var(--text-tertiary)', lineHeight: 1.5 }}>
            <strong>Batch gas preview</strong> requires at least {MARKETPLACE_MIN_LISTINGS_FOR_PRICE_BATCH} listings (more than
            3); for smaller selections use <strong>One-by-one</strong>.
          </p>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12, alignItems: 'flex-end' }}>
            <div style={{ flex: '1 1 140px' }}>
              <label style={{ fontSize: '0.75rem', display: 'block', marginBottom: 4 }}>Set all to</label>
              <input
                type="text"
                className="web3-form-input"
                value={uniformPrice}
                onChange={(e) => setUniformPrice(sanitizeDecimalInput(e.target.value, 6))}
                placeholder="e.g. 0.12"
                disabled={batchActionBusy}
              />
            </div>
            <button type="button" className="btn btn-outline btn-sm" onClick={applyUniform} disabled={batchActionBusy}>
              Apply to rows
            </button>
          </div>

          <div style={{ maxHeight: 280, overflow: 'auto', border: '1px solid var(--border-light)', borderRadius: 8 }}>
            <table style={{ width: '100%', fontSize: '0.82rem', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--surface-secondary)' }}>
                  <th style={{ textAlign: 'left', padding: 8 }}>Ticket</th>
                  <th style={{ textAlign: 'left', padding: 8 }}>Current (ETH)</th>
                  <th style={{ textAlign: 'left', padding: 8 }}>New (ETH)</th>
                </tr>
              </thead>
              <tbody>
                {(rows || []).map((r) => (
                  <tr key={r.tokenId}>
                    <td style={{ padding: 8 }}>#{r.tokenId}</td>
                    <td style={{ padding: 8 }}>{r.currentPrice}</td>
                    <td style={{ padding: 6 }}>
                      <input
                        type="text"
                        className="web3-form-input"
                        style={{ margin: 0, width: '100%', maxWidth: 140 }}
                        value={prices[r.tokenId] ?? ''}
                        onChange={(e) => handleChange(r.tokenId, e.target.value)}
                        disabled={batchActionBusy}
                        aria-invalid={Boolean(errors[r.tokenId])}
                      />
                      {errors[r.tokenId] && (
                        <div style={{ color: 'var(--danger-dark)', fontSize: 11, marginTop: 2 }}>{errors[r.tokenId]}</div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'flex-end', marginTop: 16 }}>
            <button type="button" className="btn btn-outline" onClick={onClose} disabled={batchActionBusy}>
              Cancel
            </button>
            {onApplySequential && (
              <button
                type="button"
                className="btn btn-secondary"
                disabled={batchActionBusy}
                onClick={() => {
                  if (!validateAll()) return;
                  onApplySequential(buildPairs());
                }}
              >
                {batchActionBusy ? 'Working…' : 'One-by-one (partial OK)'}
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary"
              disabled={batchActionBusy || !batchUpdatesAvailable || !meetsBatchMinimum || !onPrepareBatch}
              title={
                !batchUpdatesAvailable
                  ? 'Batch in-place updates require the latest Marketplace contract'
                  : !meetsBatchMinimum
                    ? `Select at least ${MARKETPLACE_MIN_LISTINGS_FOR_PRICE_BATCH} listings for batch (gas preview), or use one-by-one`
                    : undefined
              }
              onClick={async () => {
                if (!validateAll() || !onPrepareBatch) return;
                setBatchPrepareBusy(true);
                try {
                  await onPrepareBatch(buildPairs());
                } finally {
                  setBatchPrepareBusy(false);
                }
              }}
            >
              {batchPrepareBusy ? 'Estimating fee…' : busy ? 'Signing…' : 'Review & update in batches'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
