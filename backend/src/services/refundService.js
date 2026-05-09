import Ticket from '../models/Ticket.js';
import Event from '../models/Event.js';
import Listing from '../models/Listing.js';
import RefundRecord from '../models/RefundRecord.js';
import blockchainService from './blockchainService.js';

export const MARKETPLACE_BLOCKED_REFUND_STATES = [
  'refund_pending',
  'refunded',
  'partially_refunded',
  'collectible_only',
];

const SKIP_ON_CANCEL_SYNC = new Set([
  'refund_pending',
  'refund_rejected',
  'refunded',
  'partially_refunded',
  'collectible_only',
]);

function defaultPolicy(doc) {
  const p = doc?.refundPolicy || {};
  return {
    refundsOpen: p.refundsOpen !== false,
    includeUsedTickets: Boolean(p.includeUsedTickets),
    defaultPartialRefundBps: Number.isFinite(p.defaultPartialRefundBps) ? p.defaultPartialRefundBps : 10000,
    creditsNote: p.creditsNote || '',
    replacementEventId: p.replacementEventId ?? null,
    compensationMessage: p.compensationMessage || '',
  };
}

/**
 * After on-chain EventCancelled: mark indexed tickets refundable / collectible without touching NFT rows otherwise.
 */
export async function syncTicketsForCancelledEvent(eventId) {
  const eid = Number(eventId);
  const ev = await Event.findOne({ eventId: eid }).lean();
  const policy = defaultPolicy(ev);

  const tickets = await Ticket.find({ eventId: eid });
  for (const t of tickets) {
    if (SKIP_ON_CANCEL_SYNC.has(t.refundState)) continue;

    t.$isRefundUpdate = true;
    if (t.isUsed) {
      t.ticketState = 'used';
      if (policy.includeUsedTickets) {
        t.refundState = 'refundable';
      } else {
        t.refundState = 'collectible_only';
      }
    } else {
      t.ticketState = 'cancelled';
      t.refundState = 'refundable';
    }
    await t.save();
  }
}

export async function assertEventCancelledOnChain(eventId) {
  const info = await blockchainService.getEventInfo(Number(eventId));
  if (!info?.organizer || info.organizer === '0x0000000000000000000000000000000000000000') {
    const err = new Error('Event not found on-chain');
    err.status = 404;
    throw err;
  }
  if (info.active) {
    const err = new Error('Event is still active on-chain');
    err.status = 400;
    throw err;
  }
}

export async function getEligibleTicketForRefund(tokenId, wallet) {
  const tid = Number(tokenId);
  const w = String(wallet).toLowerCase();
  const ticket = await Ticket.findOne({ tokenId: tid });
  if (!ticket || ticket.owner !== w) {
    const err = new Error('Ticket not found or not yours');
    err.status = 404;
    throw err;
  }
  const ev = await Event.findOne({ eventId: ticket.eventId });
  if (!ev) {
    const err = new Error('Event not found');
    err.status = 404;
    throw err;
  }
  if (ev.chainLifecycle !== 'cancelled') {
    const err = new Error('Refunds open only after the event is cancelled on-chain');
    err.status = 400;
    throw err;
  }
  const policy = defaultPolicy(ev);
  if (!policy.refundsOpen) {
    const err = new Error('Refund requests are closed for this event');
    err.status = 400;
    throw err;
  }
  if (ticket.refundState !== 'refundable' && ticket.refundState !== 'refund_rejected') {
    const err = new Error(`Ticket is not in a refundable state (${ticket.refundState})`);
    err.status = 400;
    throw err;
  }

  const open = await RefundRecord.findOne({
    tokenId: tid,
    status: { $in: ['pending', 'approved'] },
  }).lean();
  if (open) {
    const err = new Error('A refund request is already in progress for this ticket');
    err.status = 409;
    throw err;
  }

  return { ticket, event: ev, policy };
}

export async function createRefundRequest(tokenId, wallet, note = '') {
  const { ticket, event, policy } = await getEligibleTicketForRefund(tokenId, wallet);

  await assertEventCancelledOnChain(event.eventId);

  const amountEth = event.ticketPrice ? String(event.ticketPrice) : '';

  const rec = await RefundRecord.create({
    tokenId: ticket.tokenId,
    eventId: ticket.eventId,
    holderWallet: ticket.owner,
    status: 'pending',
    partialRefundBps: policy.defaultPartialRefundBps,
    amountEth,
    requesterNote: String(note || '').slice(0, 500),
  });

  ticket.$isRefundUpdate = true;
  ticket.refundState = 'refund_pending';
  ticket.refundLastRecordId = rec._id;
  await ticket.save();

  await Listing.updateMany(
    { tokenId: ticket.tokenId, active: true },
    { active: false, cancelledAt: new Date(), listingState: 'permanently_unavailable' }
  );

  return rec;
}

async function loadRecordForOps(recordId, eventId) {
  const rid = String(recordId);
  const eid = Number(eventId);
  const rec = await RefundRecord.findById(rid);
  if (!rec || rec.eventId !== eid) {
    const err = new Error('Refund record not found');
    err.status = 404;
    throw err;
  }
  return rec;
}

export async function approveRefundRecord(
  recordId,
  eventId,
  actorWallet,
  partialRefundBps,
  organizerMessage,
  batchId = ''
) {
  const rec = await loadRecordForOps(recordId, eventId);
  if (rec.status !== 'pending') {
    const err = new Error('Only pending requests can be approved');
    err.status = 400;
    throw err;
  }
  const bps = Math.min(10000, Math.max(0, Number(partialRefundBps ?? rec.partialRefundBps ?? 10000)));
  rec.status = 'approved';
  rec.partialRefundBps = bps;
  rec.decidedByWallet = String(actorWallet).toLowerCase();
  rec.decidedAt = new Date();
  if (organizerMessage) rec.organizerMessage = String(organizerMessage).slice(0, 2000);
  if (batchId) rec.batchId = String(batchId).slice(0, 80);
  await rec.save();

  const ticket = await Ticket.findOne({ tokenId: rec.tokenId });
  if (ticket) {
    ticket.$isRefundUpdate = true;
    ticket.refundState = 'refund_pending';
    ticket.refundLastRecordId = rec._id;
    await ticket.save();
  }
  return rec;
}

export async function rejectRefundRecord(recordId, eventId, actorWallet, reason) {
  const rec = await loadRecordForOps(recordId, eventId);
  if (rec.status !== 'pending' && rec.status !== 'approved') {
    const err = new Error('Only pending or approved requests can be rejected');
    err.status = 400;
    throw err;
  }
  rec.status = 'rejected';
  rec.rejectionReason = String(reason || '').slice(0, 2000);
  rec.decidedByWallet = String(actorWallet).toLowerCase();
  rec.decidedAt = new Date();
  await rec.save();

  const ticket = await Ticket.findOne({ tokenId: rec.tokenId });
  if (ticket) {
    ticket.$isRefundUpdate = true;
    ticket.refundState = 'refund_rejected';
    ticket.refundLastRecordId = rec._id;
    await ticket.save();
  }
  return rec;
}

export async function recordManualPayout(recordId, eventId, actorWallet, { txHash = '', notes = '' } = {}) {
  const rec = await loadRecordForOps(recordId, eventId);
  if (rec.status !== 'approved') {
    const err = new Error('Only approved requests can be marked paid (manual confirmation)');
    err.status = 400;
    throw err;
  }

  const ticket = await Ticket.findOne({ tokenId: rec.tokenId });
  if (!ticket) {
    const err = new Error('Ticket missing from index');
    err.status = 500;
    throw err;
  }
  if (ticket.owner !== rec.holderWallet) {
    const err = new Error(
      'Holder wallet changed since request; mark failed and ask holder to open a new request'
    );
    err.status = 409;
    throw err;
  }

  const partial = rec.partialRefundBps > 0 && rec.partialRefundBps < 10000;
  rec.status = partial ? 'partially_paid' : 'paid';
  rec.payoutTxHash = String(txHash || '').slice(0, 200);
  rec.payoutNotes = String(notes || '').slice(0, 2000);
  rec.payoutRecordedBy = String(actorWallet).toLowerCase();
  rec.payoutRecordedAt = new Date();
  await rec.save();

  ticket.$isRefundUpdate = true;
  ticket.refundState = partial ? 'partially_refunded' : 'refunded';
  ticket.refundLastRecordId = rec._id;
  await ticket.save();

  await Listing.updateMany(
    { tokenId: ticket.tokenId },
    { active: false, listingState: 'refunded', cancelledAt: new Date() }
  );

  return rec;
}

export async function markPayoutFailed(recordId, eventId, actorWallet, failureReason) {
  const rec = await loadRecordForOps(recordId, eventId);
  if (rec.status !== 'approved') {
    const err = new Error('Only approved requests can be marked failed');
    err.status = 400;
    throw err;
  }
  rec.status = 'failed';
  rec.failureReason = String(failureReason || '').slice(0, 2000);
  rec.decidedByWallet = String(actorWallet).toLowerCase();
  rec.decidedAt = new Date();
  await rec.save();

  const ticket = await Ticket.findOne({ tokenId: rec.tokenId });
  if (ticket) {
    ticket.$isRefundUpdate = true;
    ticket.refundState = 'refundable';
    ticket.refundLastRecordId = rec._id;
    await ticket.save();
  }
  return rec;
}

export async function summarizeEventRefunds(eventId) {
  const eid = Number(eventId);
  const [pending, approved, paid, rejected, failed, tickets] = await Promise.all([
    RefundRecord.countDocuments({ eventId: eid, status: 'pending' }),
    RefundRecord.countDocuments({ eventId: eid, status: 'approved' }),
    RefundRecord.countDocuments({ eventId: eid, status: { $in: ['paid', 'partially_paid'] } }),
    RefundRecord.countDocuments({ eventId: eid, status: 'rejected' }),
    RefundRecord.countDocuments({ eventId: eid, status: 'failed' }),
    Ticket.find({ eventId: eid }).select('tokenId owner refundState isUsed ticketState').lean(),
  ]);

  const refundableHolders = tickets.filter((t) => t.refundState === 'refundable').length;
  const collectibleOnly = tickets.filter((t) => t.refundState === 'collectible_only').length;
  const inFlight = tickets.filter((t) => t.refundState === 'refund_pending').length;

  return {
    eventId: eid,
    counts: { pending, approved, paid, rejected, failed, refundableHolders, collectibleOnly, inFlight, ticketsIndexed: tickets.length },
  };
}

export async function exportRefundReportCsv(eventId) {
  const eid = Number(eventId);
  const rows = await RefundRecord.find({ eventId: eid }).sort({ createdAt: -1 }).lean();
  const header = [
    'recordId',
    'tokenId',
    'holderWallet',
    'status',
    'partialRefundBps',
    'amountEth',
    'requesterNote',
    'organizerMessage',
    'requestedAt',
    'decidedAt',
    'payoutRecordedAt',
    'payoutTxHash',
    'rejectionReason',
    'failureReason',
  ];
  const lines = [header.join(',')];
  for (const r of rows) {
    const line = [
      String(r._id),
      r.tokenId,
      r.holderWallet,
      r.status,
      r.partialRefundBps,
      `"${String(r.amountEth || '').replace(/"/g, '""')}"`,
      `"${String(r.requesterNote || '').replace(/"/g, '""')}"`,
      `"${String(r.organizerMessage || '').replace(/"/g, '""')}"`,
      r.createdAt?.toISOString?.() || '',
      r.decidedAt?.toISOString?.() || '',
      r.payoutRecordedAt?.toISOString?.() || '',
      r.payoutTxHash || '',
      `"${String(r.rejectionReason || '').replace(/"/g, '""')}"`,
      `"${String(r.failureReason || '').replace(/"/g, '""')}"`,
    ];
    lines.push(line.join(','));
  }
  return lines.join('\n');
}

export async function batchApprove(eventId, recordIds, actorWallet, partialRefundBps, organizerMessage) {
  const batchId = `batch_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const out = { ok: [], errors: [] };
  for (const id of recordIds) {
    try {
      await approveRefundRecord(id, eventId, actorWallet, partialRefundBps, organizerMessage, batchId);
      out.ok.push(String(id));
    } catch (e) {
      out.errors.push({ id: String(id), error: e.message || 'error' });
    }
  }
  return { batchId, ...out };
}
