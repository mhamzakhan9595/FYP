import React, { useState, useEffect, useCallback } from 'react';
import { eventsAPI } from '../services/api.js';
import blockchainService, { MARKETPLACE_MAX_CANCEL_BATCH } from '../services/blockchain.js';
import { Store, RefreshCw, AlertTriangle, CheckCircle2 } from 'lucide-react';

/**
 * Organizer/admin: batch return escrowed marketplace tickets after event cancellation.
 * Sellers: batch-cancel own listings (same wallet) via "Delist selected".
 */
export default function EventEscrowCleanupPanel({
  eventId,
  canManage,
  userWallet,
  onCleanupComplete,
}) {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [tokenIds, setTokenIds] = useState([]);
  const [chainEventInactive, setChainEventInactive] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  const [err, setErr] = useState('');
  const [progress, setProgress] = useState(null);
  const [lastResult, setLastResult] = useState(null);
  const [batchCancelSupported, setBatchCancelSupported] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setErr('');
    try {
      const [res, supported] = await Promise.all([
        eventsAPI.getEventMarketplaceEscrow(eventId),
        blockchainService.supportsMarketplaceBatchCancel(),
      ]);
      const ids = res?.tokenIds || [];
      setTokenIds(ids);
      setChainEventInactive(Boolean(res?.chainEventInactive));
      setSelected(new Set(ids));
      setBatchCancelSupported(supported);
    } catch (e) {
      setErr(e?.error || e?.message || 'Could not load escrow data');
      setTokenIds([]);
      setSelected(new Set());
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    load();
  }, [load]);

  const toggle = (id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedList = [...selected].sort((a, b) => a - b);

  const runOrganizerReturnAll = async () => {
    if (!chainEventInactive) {
      setErr('The on-chain event must be cancelled (inactive) before organizer cleanup can run.');
      return;
    }
    if (tokenIds.length === 0) return;
    await runOrganizerReturn(tokenIds);
  };

  const runOrganizerReturnSelected = async () => {
    if (selectedList.length === 0) {
      setErr('Select at least one ticket.');
      return;
    }
    await runOrganizerReturn(selectedList);
  };

  const runOrganizerReturn = async (ids) => {
    setBusy(true);
    setErr('');
    setLastResult(null);
    setProgress({ phase: 'organizer', current: 0, total: Math.ceil(ids.length / MARKETPLACE_MAX_CANCEL_BATCH) });
    try {
      const r = await blockchainService.cancelListingsForCancelledEventChunked(Number(eventId), ids, (cur, tot) => {
        setProgress({ phase: 'organizer', current: cur, total: tot });
      });
      if (!r.success) {
        setErr(r.error || 'Cleanup transaction failed');
        setLastResult({ ok: false, ...r });
        return;
      }
      setLastResult({ ok: true, hashes: r.transactionHashes, kind: 'organizer', batchCount: r.batchCount });
      await load();
      onCleanupComplete?.();
    } catch (e) {
      setErr(e?.shortMessage || e?.message || 'Failed');
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const runSellerDelistSelected = async () => {
    if (!userWallet) {
      setErr('Connect the seller wallet.');
      return;
    }
    if (selectedList.length === 0) {
      setErr('Select at least one listing.');
      return;
    }
    setBusy(true);
    setErr('');
    setLastResult(null);
    setProgress({ phase: 'seller', current: 0, total: Math.ceil(selectedList.length / MARKETPLACE_MAX_CANCEL_BATCH) });
    try {
      const r = await blockchainService.batchCancelListingsChunked(selectedList, (cur, tot) => {
        setProgress({ phase: 'seller', current: cur, total: tot });
      });
      if (!r.success) {
        setErr(r.error || 'Delist failed');
        setLastResult({ ok: false, ...r });
        return;
      }
      setLastResult({ ok: true, hashes: r.transactionHashes, kind: 'seller', batchCount: r.batchCount });
      await load();
      onCleanupComplete?.();
    } catch (e) {
      setErr(e?.shortMessage || e?.message || 'Failed');
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  if (!canManage && !userWallet) return null;

  return (
    <div
      className="card"
      style={{
        marginBottom: '1rem',
        padding: '0.9rem 1rem',
        borderColor: 'rgba(245, 158, 11, 0.35)',
        background: 'rgba(245, 158, 11, 0.05)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Store size={18} strokeWidth={1.8} aria-hidden />
          <strong>Marketplace escrow cleanup</strong>
        </div>
        <button type="button" className="btn btn-outline" onClick={load} disabled={loading || busy} style={{ fontSize: '0.8rem' }}>
          <RefreshCw size={14} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden />
          Refresh
        </button>
      </div>

      <p style={{ margin: '8px 0 10px', fontSize: '0.86rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
        After an event is <strong>cancelled on-chain</strong>, the organizer (or NFT admin) can batch-return escrowed tickets to
        their listing sellers. Sellers can also <strong>delist selected</strong> tickets they still control in one or more
        transactions (up to {MARKETPLACE_MAX_CANCEL_BATCH} per batch). Requires an updated marketplace contract with batch delist.
      </p>

      {!batchCancelSupported && (
        <p className="error-message" style={{ marginBottom: 10, fontSize: '0.85rem' }}>
          Connected marketplace does not expose <code>MAX_CANCEL_BATCH</code>. Deploy the latest <code>Marketplace.sol</code> from this
          repo and update addresses.
        </p>
      )}

      {loading ? (
        <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-muted)' }}>Loading indexed escrow listings…</p>
      ) : tokenIds.length === 0 ? (
        <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
          <CheckCircle2 size={14} strokeWidth={1.8} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 6 }} aria-hidden />
          No active marketplace listings found for indexed tickets of this event.
        </p>
      ) : (
        <>
          {!chainEventInactive && canManage && (
            <div
              style={{
                display: 'flex',
                gap: 8,
                alignItems: 'flex-start',
                marginBottom: 10,
                padding: '8px 10px',
                borderRadius: 8,
                background: 'rgba(239, 68, 68, 0.08)',
                border: '1px solid rgba(239, 68, 68, 0.25)',
                fontSize: '0.82rem',
              }}
            >
              <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden />
              <span>
                On-chain event is still marked <strong>active</strong>. Organizer scoped return only works after{' '}
                <strong>cancelEvent</strong>. Sellers can still delist their own listings below.
              </span>
            </div>
          )}

          <div style={{ maxHeight: 200, overflow: 'auto', border: '1px solid var(--border-light)', borderRadius: 8, padding: 8, marginBottom: 10 }}>
            {tokenIds.map((id) => (
              <label
                key={id}
                style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0', cursor: 'pointer', fontSize: '0.85rem' }}
              >
                <input type="checkbox" checked={selected.has(id)} onChange={() => toggle(id)} disabled={busy} />
                <span>Ticket #{id}</span>
              </label>
            ))}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
            <button type="button" className="btn btn-outline" onClick={() => setSelected(new Set(tokenIds))} disabled={busy}>
              Select all
            </button>
            <button type="button" className="btn btn-outline" onClick={() => setSelected(new Set())} disabled={busy}>
              Clear
            </button>
          </div>

          {canManage && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy || !batchCancelSupported || tokenIds.length === 0 || !chainEventInactive}
                onClick={runOrganizerReturnAll}
                title={!chainEventInactive ? 'Cancel the event on-chain first' : 'Return all escrowed tickets to listing sellers'}
              >
                Return all escrowed ({tokenIds.length})
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busy || !batchCancelSupported || selectedList.length === 0 || !chainEventInactive}
                onClick={runOrganizerReturnSelected}
              >
                Return selected ({selectedList.length})
              </button>
            </div>
          )}

          {userWallet && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <button
                type="button"
                className="btn btn-warning"
                disabled={busy || !batchCancelSupported || selectedList.length === 0}
                onClick={runSellerDelistSelected}
              >
                Delist selected (seller wallet)
              </button>
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Only succeeds for listings where your wallet is the on-chain seller.
              </span>
            </div>
          )}

          {progress && (
            <p style={{ margin: '10px 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              Batch {progress.current} / {progress.total} ({progress.phase === 'organizer' ? 'organizer cleanup' : 'seller delist'})…
            </p>
          )}
        </>
      )}

      {err && (
        <p className="error-message" style={{ marginTop: 10, marginBottom: 0 }}>
          {err}
        </p>
      )}

      {lastResult?.ok && (
        <p style={{ marginTop: 10, marginBottom: 0, fontSize: '0.85rem', color: '#16a34a' }}>
          Success: {lastResult.batchCount ?? lastResult.hashes?.length ?? 0} transaction(s).{' '}
          {lastResult.kind === 'organizer' ? 'NFTs returned to listing sellers.' : 'Your listings were removed.'}
        </p>
      )}
    </div>
  );
}
