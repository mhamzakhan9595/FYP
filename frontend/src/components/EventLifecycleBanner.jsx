import React from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, XCircle, Clock3, Ban } from 'lucide-react';

/**
 * @param {object} props
 * @param {object} [props.lifecycle] from API enrichEventPayload
 * @param {string} [props.status] DB event status pending|approved|rejected
 * @param {string|number} [props.eventId] for refund center deep links
 */
export default function EventLifecycleBanner({ lifecycle, status, eventId }) {
  if (status === 'pending') {
    return (
      <div className="bp-lifecycle-banner bp-lifecycle-banner--pending" role="status">
        <Clock3 size={18} strokeWidth={1.8} aria-hidden />
        <div>
          <strong>Pending approval</strong>
          <p className="bp-lifecycle-banner__sub">This event is not public until an administrator approves it.</p>
        </div>
      </div>
    );
  }
  if (status === 'rejected') {
    return (
      <div className="bp-lifecycle-banner bp-lifecycle-banner--danger" role="status">
        <Ban size={18} strokeWidth={1.8} aria-hidden />
        <div>
          <strong>Rejected</strong>
          <p className="bp-lifecycle-banner__sub">This event is not published.</p>
        </div>
      </div>
    );
  }
  if (!lifecycle?.key) return null;

  const { key, label } = lifecycle;

  if (key === 'not_on_chain') {
    return (
      <div className="bp-lifecycle-banner bp-lifecycle-banner--warn" role="status">
        <AlertTriangle size={18} strokeWidth={1.8} aria-hidden />
        <div>
          <strong>Not on-chain</strong>
          <p className="bp-lifecycle-banner__sub">{label}. Register this event on-chain before minting or selling.</p>
        </div>
      </div>
    );
  }
  if (key === 'cancelled') {
    return (
      <div className="bp-lifecycle-banner bp-lifecycle-banner--danger" role="status">
        <XCircle size={18} strokeWidth={1.8} aria-hidden />
        <div>
          <strong>Cancelled</strong>
          <p className="bp-lifecycle-banner__sub">
            {label}. Entry utility is off; your NFT remains as proof of ownership. Escrow listings should be returned.
            {' '}
            <Link to="/refunds" style={{ color: 'inherit', textDecoration: 'underline' }}>
              Open refund center
            </Link>
            {eventId != null && (
              <>
                {' '}
                ·{' '}
                <Link to={`/tickets/event/${eventId}`} style={{ color: 'inherit', textDecoration: 'underline' }}>
                  Tickets for this event
                </Link>
              </>
            )}
            . Refunds are processed manually by the organizer (no automatic on-chain payout).
          </p>
        </div>
      </div>
    );
  }
  if (key === 'ended') {
    return (
      <div className="bp-lifecycle-banner bp-lifecycle-banner--neutral" role="status">
        <Clock3 size={18} strokeWidth={1.8} aria-hidden />
        <div>
          <strong>Ended on-chain</strong>
          <p className="bp-lifecycle-banner__sub">{label}. Transfers and new listings may be blocked by the contract.</p>
        </div>
      </div>
    );
  }
  if (key === 'sold_out') {
    return (
      <div className="bp-lifecycle-banner bp-lifecycle-banner--info" role="status">
        <CheckCircle2 size={18} strokeWidth={1.8} aria-hidden />
        <div>
          <strong>Sold out</strong>
          <p className="bp-lifecycle-banner__sub">{label}. No further primary mints within the on-chain cap.</p>
        </div>
      </div>
    );
  }
  if (key === 'active') {
    return (
      <div className="bp-lifecycle-banner bp-lifecycle-banner--ok" role="status">
        <CheckCircle2 size={18} strokeWidth={1.8} aria-hidden />
        <div>
          <strong>Active on-chain</strong>
          <p className="bp-lifecycle-banner__sub">Tickets can be transferred and listed subject to resale rules.</p>
        </div>
      </div>
    );
  }
  return null;
}
