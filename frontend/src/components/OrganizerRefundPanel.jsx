import React, { useState, useEffect, useCallback } from 'react';
import { refundsAPI } from '../services/api.js';
import { CONFIG } from '../config.js';
import { Wallet, Download, RefreshCw, CheckCircle2, XCircle, Banknote } from 'lucide-react';

function downloadBlob(filename, text) {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function OrganizerRefundPanel({ eventId, onUpdate }) {
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [data, setData] = useState(null);
  const [policyBusy, setPolicyBusy] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  const [payoutForm, setPayoutForm] = useState({}); // recordId -> { tx, notes }

  const load = useCallback(async () => {
    setErr('');
    setLoading(true);
    try {
      const res = await refundsAPI.getQueue(eventId);
      setData(res);
      if (onUpdate) onUpdate();
    } catch (e) {
  const msg = e?.error || e?.message || '';

  if (msg !== 'Too many refund requests') {
    setErr(msg || 'Failed to load refund queue');
  }

    } finally {
      setLoading(false);
    }
  }, [eventId, onUpdate]);

  useEffect(() => {
    load();
  }, [load]);

  const policy = data?.refundPolicy || {};

  const savePolicy = async (partial) => {
    setPolicyBusy(true);
    setErr('');
    try {
      await refundsAPI.patchPolicy(eventId, partial);
      await load();
    } catch (e) {
      setErr(e?.error || e?.message || 'Policy update failed');
    } finally {
      setPolicyBusy(false);
    }
  };

  const exportCsv = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${CONFIG.backendUrl}/refunds/events/${eventId}/export.csv`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Export failed');
      const text = await res.text();
      downloadBlob(`refunds-event-${eventId}.csv`, text);
    } catch (e) {
      setErr(e.message || 'Export failed');
    }
  };

  const toggleSel = (id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const batchApprove = async () => {
    const ids = [...selected];
    if (!ids.length) return;
    setErr('');
    try {
      await refundsAPI.batchApprove(eventId, { recordIds: ids, partialRefundBps: policy.defaultPartialRefundBps });
      setSelected(new Set());
      await load();
    } catch (e) {
      setErr(e?.error || e?.message || 'Batch approve failed');
    }
  };

  if (loading && !data) {
    return (
      <div className="card" style={{ padding: '1rem', marginBottom: '1rem' }}>
        <p className="ticket-subtle">Loading refund tools…</p>
      </div>
    );
  }

  const records = data?.records || [];
  const summary = data?.summary;

  return (
    <div className="card" style={{ marginBottom: '1rem', padding: '1rem' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <h4 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Wallet size={18} strokeWidth={1.8} aria-hidden />
          Refund operations
        </h4>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-outline btn-sm" onClick={load} disabled={loading}>
            <RefreshCw size={14} style={{ marginRight: 6 }} aria-hidden />
            Refresh
          </button>
          <button type="button" className="btn btn-outline btn-sm" onClick={exportCsv}>
            <Download size={14} style={{ marginRight: 6 }} aria-hidden />
            Export CSV
          </button>
        </div>
      </div>

      {summary?.counts && (
        <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', margin: '0.75rem 0' }}>
          Queue: {summary.counts.pending} pending · {summary.counts.approved} approved (Pending payout confirmation) ·{' '}
          {summary.counts.paid} paid · {summary.counts.rejected} rejected · {summary.counts.failed} failed ·{' '}
          {summary.counts.refundableHolders} Eligible ticket holders
        </p>
      )}

      <div
        style={{
          display: 'grid',
          gap: 10,
          marginBottom: '1rem',
          gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
        }}
      >
        <label style={{ fontSize: '0.85rem' }}>
          Refunds open
          <select
            className="web3-form-input"
            style={{ width: '100%', marginTop: 4 }}
            value={policy.refundsOpen !== false ? 'yes' : 'no'}
            disabled={policyBusy}
            onChange={(e) => savePolicy({ refundsOpen: e.target.value === 'yes' })}
          >
            <option value="yes">Yes — holders can request</option>
            <option value="no">No — freeze new requests</option>
          </select>
        </label>
        <label style={{ fontSize: '0.85rem' }}>
          Default refund percentage
          <div style={{ position: 'relative', marginTop: 4 }}>
            <input
              className="web3-form-input"
              type="number"
              min={0}
              max={100}
              placeholder="e.g. 100"
              style={{ width: '100%', paddingRight: '2rem' }}
              defaultValue={policy.defaultPartialRefundBps != null ? policy.defaultPartialRefundBps / 100 : 100}
              disabled={policyBusy}
              onBlur={(e) => {
                const val = Number(e.target.value);
                savePolicy({ defaultPartialRefundBps: Math.round(Math.max(0, Math.min(100, val)) * 100) });
              }}
            />
            <span style={{ position: 'absolute', right: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }}>%</span>
          </div>
        </label>
      </div>

      <div className="card" style={{ padding: '1rem', marginBottom: '1rem', border: '1px solid var(--border-light)', background: 'rgba(255,255,255,0.02)' }}>
        <h5 style={{ margin: '0 0 0.5rem', fontSize: '0.9rem' }}>Goodwill / Compensation</h5>
        <label style={{ fontSize: '0.85rem', display: 'block' }}>
          Include used tickets (goodwill)
          <select
            className="web3-form-input"
            style={{ width: '100%', maxWidth: 280, marginTop: 4, display: 'block' }}
            value={policy.includeUsedTickets ? 'yes' : 'no'}
            disabled={policyBusy}
            onChange={(e) => savePolicy({ includeUsedTickets: e.target.value === 'yes' })}
          >
            <option value="no">No</option>
            <option value="yes">Yes</option>
          </select>
        </label>
      </div>

      <label style={{ fontSize: '0.85rem', display: 'block', marginBottom: 8 }}>
        Compensation / credits message (shown to team & exports)
        <textarea
          className="web3-form-input"
          rows={2}
          style={{ width: '100%', marginTop: 4 }}
          defaultValue={policy.compensationMessage || ''}
          disabled={policyBusy}
          onBlur={(e) => savePolicy({ compensationMessage: e.target.value })}
        />
      </label>

      <label style={{ fontSize: '0.85rem', display: 'block', marginBottom: 12 }}>
        Replacement event ID (optional)
        <input
          className="web3-form-input"
          type="number"
          style={{ width: '100%', maxWidth: 280, marginTop: 4 }}
          defaultValue={policy.replacementEventId ?? ''}
          disabled={policyBusy}
          onBlur={(e) =>
            savePolicy({
              replacementEventId: e.target.value === '' ? null : Number(e.target.value),
            })
          }
        />
      </label>

      {/* {err && <p className="error-message" style={{ marginBottom: 8 }}>{err}</p>} */}
{err && err !== 'Too many refund requests' && (
  <p className="error-message" style={{ marginBottom: 8 }}>
    {err}
  </p>
)}
      <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
        <button type="button" className="btn btn-secondary btn-sm" onClick={batchApprove} disabled={!selected.size}>
          <CheckCircle2 size={14} style={{ marginRight: 6 }} aria-hidden />
          Approve selected ({selected.size})
        </button>
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', fontSize: '0.82rem', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ textAlign: 'left', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
              <th style={{ padding: 6 }} />
              <th style={{ padding: 6 }}>Token</th>
              <th style={{ padding: 6 }}>Holder</th>
              <th style={{ padding: 6 }}>Status</th>
              <th style={{ padding: 6 }}>Refund %</th>
              <th style={{ padding: 6 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {records.map((r) => (
              <tr key={r._id} style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                <td style={{ padding: 6 }}>
                  {(r.status === 'pending' || r.status === 'approved') && (
                    <input
                      type="checkbox"
                      checked={selected.has(r._id)}
                      onChange={() => toggleSel(r._id)}
                      aria-label={`Select refund ${r._id}`}
                    />
                  )}
                </td>
                <td style={{ padding: 6 }}>{r.tokenId}</td>
                <td style={{ padding: 6, fontFamily: 'monospace', fontSize: '0.75rem' }}>
                  {r.holderWallet?.slice(0, 10)}…
                </td>
                <td style={{ padding: 6 }}>
                  {r.status === 'pending' && <span className="badge warning">pending</span>}
                  {r.status === 'approved' && <span className="badge info">approved</span>}
                  {r.status === 'paid' && <span className="badge success">paid</span>}
                  {r.status === 'rejected' && <span className="badge danger">rejected</span>}
                  {r.status === 'failed' && <span className="badge danger">failed</span>}
                </td>
                <td style={{ padding: 6 }}>{r.partialRefundBps != null ? `${r.partialRefundBps / 100}%` : '100%'}</td>
                <td style={{ padding: 6 }}>
                  {r.status === 'pending' && (
                    <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={async () => {
                          try {
                            await refundsAPI.approve(eventId, r._id, {
                              partialRefundBps: policy.defaultPartialRefundBps,
                            });
                            await load();
                          } catch (e) {
                            setErr(e?.error || e?.message);
                          }
                        }}
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={async () => {
                          const reason = window.prompt('Rejection reason?') || 'Rejected';
                          try {
                            await refundsAPI.reject(eventId, r._id, { reason });
                            await load();
                          } catch (e) {
                            setErr(e?.error || e?.message);
                          }
                        }}
                      >
                        <XCircle size={12} style={{ marginRight: 4 }} aria-hidden />
                        Reject
                      </button>
                    </span>
                  )}
                  {r.status === 'approved' && (
                    <span style={{ display: 'flex', flexDirection: 'column', gap: 6, maxWidth: 280 }}>
                      <input
                        className="web3-form-input"
                        placeholder="Payout tx hash (optional)"
                        value={payoutForm[r._id]?.tx || ''}
                        onChange={(e) =>
                          setPayoutForm((prev) => ({
                            ...prev,
                            [r._id]: { ...prev[r._id], tx: e.target.value },
                          }))
                        }
                      />
                      <input
                        className="web3-form-input"
                        placeholder="Notes"
                        value={payoutForm[r._id]?.notes || ''}
                        onChange={(e) =>
                          setPayoutForm((prev) => ({
                            ...prev,
                            [r._id]: { ...prev[r._id], notes: e.target.value },
                          }))
                        }
                      />
                      <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={async () => {
                            try {
                              await refundsAPI.recordPayout(eventId, r._id, {
                                txHash: payoutForm[r._id]?.tx,
                                notes: payoutForm[r._id]?.notes,
                              });
                              await load();
                            } catch (e) {
                              setErr(e?.error || e?.message);
                            }
                          }}
                        >
                          <Banknote size={12} style={{ marginRight: 4 }} aria-hidden />
                          Log payout
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={async () => {
                            const reason = window.prompt('Failure reason?') || 'Payout failed';
                            try {
                              await refundsAPI.payoutFailed(eventId, r._id, { reason });
                              await load();
                            } catch (e) {
                              setErr(e?.error || e?.message);
                            }
                          }}
                        >
                          Mark failed
                        </button>
                      </span>
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!records.length && (
          <p className="ticket-subtle" style={{ padding: '0.75rem 0' }}>
            No refund rows yet. Holders submit requests from the Refund center.
          </p>
        )}
      </div>
    </div>
  );
}
