import Event from '../models/Event.js';
import RefundRecord from '../models/RefundRecord.js';
import Ticket from '../models/Ticket.js';
import {
  createRefundRequest,
  approveRefundRecord,
  rejectRefundRecord,
  recordManualPayout,
  markPayoutFailed,
  summarizeEventRefunds,
  exportRefundReportCsv,
  batchApprove,
} from '../services/refundService.js';

function isOrganizerOrAdmin(req, ev) {
  const w = req.wallet?.toLowerCase();
  return req.role === 'admin' || ev.organizer === w;
}

async function getEventOr404(eventId) {
  const eid = parseInt(eventId, 10);
  const ev = await Event.findOne({ eventId: eid });
  return { eid, ev };
}

export const postRefundRequest = async (req, res) => {
  try {
    const tokenId = Number(req.body?.tokenId);
    const note = String(req.body?.note || '');
    if (!Number.isFinite(tokenId)) return res.status(400).json({ error: 'tokenId required' });
    const rec = await createRefundRequest(tokenId, req.wallet, note);
    res.status(201).json({ success: true, record: rec });
  } catch (e) {
    const code = e.status || 500;
    res.status(code).json({ error: e.message || 'Internal error' });
  }
};

export const getMyRefunds = async (req, res) => {
  try {
    const w = req.wallet?.toLowerCase();
    const records = await RefundRecord.find({ holderWallet: w }).sort({ updatedAt: -1 }).limit(200).lean();
    
    const allTickets = await Ticket.find({ owner: w })
      .select('tokenId eventId refundState ticketState isUsed')
      .lean();
      
    const eventIds = [...new Set(allTickets.map(t => t.eventId))];
    const organizerEvents = await Event.find({ 
      eventId: { $in: eventIds }, 
      organizer: w 
    }).select('eventId').lean();
    
    const organizerEventIds = new Set(organizerEvents.map(e => e.eventId));
    const tickets = allTickets.filter(t => !organizerEventIds.has(t.eventId));

    res.json({ success: true, records, tickets });
  } catch (e) {
    res.status(500).json({ error: e.message || 'Internal' });
  }
};

export const getEventRefundQueue = async (req, res) => {
  try {
    const { ev, eid } = await getEventOr404(req.params.eventId);
    if (!ev) return res.status(404).json({ error: 'Event not found' });
    if (!isOrganizerOrAdmin(req, ev)) return res.status(403).json({ error: 'Forbidden' });

    const status = req.query.status;
    const filter = { eventId: eid };
    if (status) filter.status = status;

    const [records, summary] = await Promise.all([
      RefundRecord.find(filter).sort({ createdAt: -1 }).limit(500).lean(),
      summarizeEventRefunds(eid),
    ]);

    const holders = await Ticket.find({ eventId: eid })
      .select('tokenId owner refundState ticketState isUsed')
      .lean();

    res.json({
      success: true,
      records,
      summary,
      affectedHolders: holders,
      refundPolicy: ev.refundPolicy || {},
    });
  } catch (e) {
    res.status(500).json({ error: e.message || 'Internal' });
  }
};

export const patchRefundPolicy = async (req, res) => {
  try {
    const { ev, eid } = await getEventOr404(req.params.eventId);
    if (!ev) return res.status(404).json({ error: 'Event not found' });
    if (!isOrganizerOrAdmin(req, ev)) return res.status(403).json({ error: 'Forbidden' });

    const b = req.body || {};
    if (!ev.refundPolicy) ev.refundPolicy = {};
    if (b.refundsOpen !== undefined) ev.refundPolicy.refundsOpen = Boolean(b.refundsOpen);
    if (b.includeUsedTickets !== undefined) ev.refundPolicy.includeUsedTickets = Boolean(b.includeUsedTickets);
    if (b.defaultPartialRefundBps !== undefined) {
      const n = Number(b.defaultPartialRefundBps);
      ev.refundPolicy.defaultPartialRefundBps = Math.min(10000, Math.max(0, n));
    }
    if (b.creditsNote !== undefined) ev.refundPolicy.creditsNote = String(b.creditsNote).slice(0, 2000);
    if (b.compensationMessage !== undefined) {
      ev.refundPolicy.compensationMessage = String(b.compensationMessage).slice(0, 2000);
    }
    if (b.replacementEventId !== undefined) {
      const r = b.replacementEventId;
      ev.refundPolicy.replacementEventId = r === null || r === '' ? null : Number(r);
    }
    await ev.save();
    res.json({ success: true, refundPolicy: ev.refundPolicy });
  } catch (e) {
    res.status(500).json({ error: e.message || 'Internal' });
  }
};

export const approveRefund = async (req, res) => {
  try {
    const { ev, eid } = await getEventOr404(req.params.eventId);
    if (!ev) return res.status(404).json({ error: 'Event not found' });
    if (!isOrganizerOrAdmin(req, ev)) return res.status(403).json({ error: 'Forbidden' });

    const rec = await approveRefundRecord(
      req.params.recordId,
      eid,
      req.wallet,
      req.body?.partialRefundBps,
      req.body?.organizerMessage
    );
    res.json({ success: true, record: rec });
  } catch (e) {
    const code = e.status || 500;
    res.status(code).json({ error: e.message || 'Internal' });
  }
};

export const rejectRefund = async (req, res) => {
  try {
    const { ev, eid } = await getEventOr404(req.params.eventId);
    if (!ev) return res.status(404).json({ error: 'Event not found' });
    if (!isOrganizerOrAdmin(req, ev)) return res.status(403).json({ error: 'Forbidden' });

    const rec = await rejectRefundRecord(req.params.recordId, eid, req.wallet, req.body?.reason);
    res.json({ success: true, record: rec });
  } catch (e) {
    const code = e.status || 500;
    res.status(code).json({ error: e.message || 'Internal' });
  }
};

export const recordPayout = async (req, res) => {
  try {
    const { ev, eid } = await getEventOr404(req.params.eventId);
    if (!ev) return res.status(404).json({ error: 'Event not found' });
    if (!isOrganizerOrAdmin(req, ev)) return res.status(403).json({ error: 'Forbidden' });

    const rec = await recordManualPayout(req.params.recordId, eid, req.wallet, {
      txHash: req.body?.txHash,
      notes: req.body?.notes,
    });
    res.json({ success: true, record: rec });
  } catch (e) {
    const code = e.status || 500;
    res.status(code).json({ error: e.message || 'Internal' });
  }
};

export const payoutFailed = async (req, res) => {
  try {
    const { ev, eid } = await getEventOr404(req.params.eventId);
    if (!ev) return res.status(404).json({ error: 'Event not found' });
    if (!isOrganizerOrAdmin(req, ev)) return res.status(403).json({ error: 'Forbidden' });

    const rec = await markPayoutFailed(req.params.recordId, eid, req.wallet, req.body?.reason);
    res.json({ success: true, record: rec });
  } catch (e) {
    const code = e.status || 500;
    res.status(code).json({ error: e.message || 'Internal' });
  }
};

export const postBatchApprove = async (req, res) => {
  try {
    const { ev, eid } = await getEventOr404(req.params.eventId);
    if (!ev) return res.status(404).json({ error: 'Event not found' });
    if (!isOrganizerOrAdmin(req, ev)) return res.status(403).json({ error: 'Forbidden' });

    const ids = req.body?.recordIds;
    if (!Array.isArray(ids) || !ids.length) return res.status(400).json({ error: 'recordIds[] required' });
    const result = await batchApprove(
      eid,
      ids.slice(0, 100),
      req.wallet,
      req.body?.partialRefundBps,
      req.body?.organizerMessage
    );
    res.json({ success: true, ...result });
  } catch (e) {
    res.status(500).json({ error: e.message || 'Internal' });
  }
};

export const getRefundExport = async (req, res) => {
  try {
    const { ev, eid } = await getEventOr404(req.params.eventId);
    if (!ev) return res.status(404).json({ error: 'Event not found' });
    if (!isOrganizerOrAdmin(req, ev)) return res.status(403).json({ error: 'Forbidden' });

    const csv = await exportRefundReportCsv(eid);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="refunds-event-${eid}.csv"`);
    res.send(csv);
  } catch (e) {
    res.status(500).json({ error: e.message || 'Internal' });
  }
};

/** Mark ticket as collectible-only after refund settlement (organizer/admin). */
export const markTicketCollectibleOnly = async (req, res) => {
  try {
    const { ev, eid } = await getEventOr404(req.params.eventId);
    if (!ev) return res.status(404).json({ error: 'Event not found' });
    if (!isOrganizerOrAdmin(req, ev)) return res.status(403).json({ error: 'Forbidden' });

    const tokenId = Number(req.params.tokenId);
    const ticket = await Ticket.findOne({ tokenId, eventId: eid });
    if (!ticket) return res.status(404).json({ error: 'Ticket not found' });
    if (!['refunded', 'partially_refunded'].includes(ticket.refundState)) {
      return res.status(400).json({ error: 'Only settled refunds can move to collectible-only' });
    }
    ticket.$isRefundUpdate = true;
    ticket.refundState = 'collectible_only';
    await ticket.save();
    res.json({ success: true, ticket: { tokenId: ticket.tokenId, refundState: ticket.refundState } });
  } catch (e) {
    res.status(500).json({ error: e.message || 'Internal' });
  }
};
