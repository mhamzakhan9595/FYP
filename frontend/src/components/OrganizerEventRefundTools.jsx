import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { eventsAPI } from '../services/api.js';
import OrganizerRefundPanel from './OrganizerRefundPanel.jsx';
import { Banknote } from 'lucide-react';

/** Matches marketplace event detail: tooling for cancelled / inactive on-chain events. */
export function isRefundToolingEligible(ev) {
  if (!ev || ev.status !== 'approved') return false;
  if (ev.lifecycle?.key === 'cancelled') return true;
  if (ev.chain && ev.chain.active === false) return true;
  if (ev.onChainEventExists && ev.onChainEventActive === false) return true;
  return false;
}

export default function OrganizerEventRefundTools({ myEvents, onReloadMyEvents }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [broadcasts, setBroadcasts] = useState([]);
  const [organizerOps, setOrganizerOps] = useState(null);
  const [broadcastDraft, setBroadcastDraft] = useState('');
  const [broadcastBusy, setBroadcastBusy] = useState(false);

  const eligible = useMemo(
    () =>
      myEvents
        .filter(isRefundToolingEligible)
        .sort((a, b) => Number(a.eventId) - Number(b.eventId)),
    [myEvents]
  );

  const searchStr = location.search;
  const urlEventId = useMemo(() => new URLSearchParams(searchStr).get('eventId'), [searchStr]);

  const selectedId = useMemo(() => {
    if (!eligible.length) return '';
    if (urlEventId && eligible.some((e) => String(e.eventId) === String(urlEventId))) {
      return String(urlEventId);
    }
    return String(eligible[0].eventId);
  }, [eligible, urlEventId]);

  useEffect(() => {
    if (!eligible.length) return;
    const params = new URLSearchParams(location.search);
    if (params.get('tab') !== 'refunds') return;
    const id = params.get('eventId');
    if (id && eligible.some((e) => String(e.eventId) === String(id))) return;
    const first = String(eligible[0].eventId);
    params.set('tab', 'refunds');
    params.set('eventId', first);
    navigate(`/organizer?${params.toString()}`, { replace: true });
  }, [eligible, location.search, navigate]);

  const selectedEvent = useMemo(
    () => eligible.find((e) => String(e.eventId) === String(selectedId)) || null,
    [eligible, selectedId]
  );

  const reloadEventContext = useCallback(async () => {
    if (onReloadMyEvents) await onReloadMyEvents();
  }, [onReloadMyEvents]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!selectedId) {
        setBroadcasts([]);
        return;
      }
      try {
        const res = await eventsAPI.getEventMessages(selectedId);
        if (!cancelled) setBroadcasts(res?.broadcasts || []);
      } catch {
        if (!cancelled) setBroadcasts([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!selectedId) {
        setOrganizerOps(null);
        return;
      }
      try {
        const opsRes = await eventsAPI.getEventOps(selectedId);
        if (!cancelled) setOrganizerOps(opsRes?.ops || null);
      } catch {
        if (!cancelled) setOrganizerOps(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  const onSelectEvent = (id) => {
    const params = new URLSearchParams(location.search);
    params.set('tab', 'refunds');
    params.set('eventId', String(id));
    navigate(`/organizer?${params.toString()}`, { replace: true });
  };

  if (!eligible.length) {
    return (
      <div className="card web3-form-card" style={{ marginTop: '0.5rem' }}>
        <h3 className="web3-form-card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Banknote size={20} strokeWidth={1.8} aria-hidden />
          Refunds &amp; ticket holders
        </h3>
        <p className="web3-form-card-lead" style={{ marginBottom: 0 }}>
          No cancelled or inactive on-chain events yet. After you cancel an approved event on-chain (from{' '}
          <strong>My Events</strong> or the event page), it appears here so you can run the refund queue, log payouts,
          and message holders.
        </p>
      </div>
    );
  }

  return (
    <div className="organizer-refund-workspace" style={{ marginTop: '0.5rem' }}>
      <div className="card web3-form-card" style={{ marginBottom: '1rem' }}>
        <h3 className="web3-form-card-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Banknote size={20} strokeWidth={1.8} aria-hidden />
          Refunds &amp; ticket holders
        </h3>
        <p className="web3-form-card-lead">
          Choose a cancelled or inactive on-chain event. Refund operations match the tools previously on the public
          event page.
        </p>
        <label className="web3-form-label" htmlFor="organizer-refund-event-select">
          Event
        </label>
        <select
          id="organizer-refund-event-select"
          className="web3-form-input"
          style={{ maxWidth: 480 }}
          value={selectedId}
          onChange={(e) => onSelectEvent(e.target.value)}
        >
          {eligible.map((ev) => (
            <option key={ev.eventId} value={String(ev.eventId)}>
              [Event #{ev.localEventId}] {ev.name || 'Untitled'}
            </option>
          ))}
        </select>
      </div>

      {selectedId && (
        <>
          <OrganizerRefundPanel
            eventId={selectedId}
            onUpdate={reloadEventContext}
          />

          {organizerOps && (
            <div className="card" style={{ marginBottom: '1rem', padding: '1rem' }}>
              <h4 style={{ margin: '0 0 1rem', fontSize: '1rem' }}>Operational snapshot</h4>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
                <div style={{ padding: '0.75rem', background: 'var(--surface-secondary)', border: '1px solid var(--border-light)', borderRadius: '0.5rem' }}>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: 4 }}>Tickets indexed</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 600 }}>{organizerOps.ticketsIndexed}</div>
                </div>
                <div style={{ padding: '0.75rem', background: 'var(--surface-secondary)', border: '1px solid var(--border-light)', borderRadius: '0.5rem' }}>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: 4 }}>Checked-in attendees</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 600 }}>{organizerOps.checkIns}</div>
                </div>
                <div style={{ padding: '0.75rem', background: 'var(--surface-secondary)', border: '1px solid var(--border-light)', borderRadius: '0.5rem' }}>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: 4 }}>Active listings</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 600 }}>{organizerOps.activeListings}</div>
                </div>
                <div style={{ padding: '0.75rem', background: 'var(--surface-secondary)', border: '1px solid var(--border-light)', borderRadius: '0.5rem' }}>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: 4 }}>Unique holders</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 600 }}>{organizerOps.uniqueHolders}</div>
                </div>
              </div>
            </div>
          )}

          {selectedEvent?.status === 'approved' && (
            <div className="card" style={{ marginBottom: '1rem', padding: '0.85rem 1rem' }}>
              <h4 style={{ margin: '0 0 0.5rem', fontSize: '1rem' }}>Message ticket holders</h4>
              <p style={{ margin: '0 0 8px', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                Sends an in-app notification to wallets that hold indexed tickets for this event (capped on the server).
              </p>
              {broadcasts.length > 0 && (
                <div style={{ marginBottom: 10 }}>
                  <h5 style={{ margin: '0 0 0.35rem', fontSize: '0.9rem' }}>Previous updates</h5>
                  <ul style={{ margin: 0, paddingLeft: '1.1rem', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                    {broadcasts.map((b) => (
                      <li key={b._id} style={{ marginBottom: 6 }}>
                        <span style={{ fontSize: '0.8rem', opacity: 0.85 }}>
                          {b.createdAt ? new Date(b.createdAt).toLocaleString() : ''}
                        </span>
                        <div>{b.body}</div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <textarea
                  className="web3-form-input"
                  rows={3}
                  maxLength={2000}
                  placeholder="e.g. Door time changed, bring ID…"
                  value={broadcastDraft}
                  onChange={(e) => setBroadcastDraft(e.target.value)}
                  disabled={broadcastBusy}
                />
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ alignSelf: 'flex-start' }}
                  disabled={broadcastBusy || broadcastDraft.trim().length < 3}
                  onClick={async () => {
                    try {
                      setBroadcastBusy(true);
                      await eventsAPI.postEventMessage(selectedId, broadcastDraft.trim());
                      setBroadcastDraft('');
                      const res = await eventsAPI.getEventMessages(selectedId);
                      setBroadcasts(res?.broadcasts || []);
                    } catch (err) {
                      console.error(err);
                    } finally {
                      setBroadcastBusy(false);
                    }
                  }}
                >
                  {broadcastBusy ? 'Sending…' : 'Send update'}
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
