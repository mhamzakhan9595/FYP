import SupportReport from '../models/SupportReport.js';

export const submitSupportReport = async (req, res) => {
  try {
    const { targetType = 'general', targetId = '', message = '' } = req.body;
    const allowed = ['listing', 'event', 'user', 'general'];
    if (!allowed.includes(targetType)) {
      return res.status(400).json({ error: 'Invalid targetType' });
    }
    const msg = String(message).trim();
    if (msg.length < 5) return res.status(400).json({ error: 'Message too short' });

    const doc = await SupportReport.create({
      reporterWallet: req.wallet.toLowerCase(),
      targetType,
      targetId: String(targetId).slice(0, 200),
      message: msg.slice(0, 4000),
    });
    res.status(201).json({ success: true, id: doc._id });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Internal' });
  }
};

export const listSupportReportsAdmin = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, parseInt(req.query.limit, 10) || 30);
    const filter = {};
    if (req.query.status) filter.status = req.query.status;

    const [items, total] = await Promise.all([
      SupportReport.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      SupportReport.countDocuments(filter),
    ]);
    res.json({ success: true, reports: items, page, limit, total });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Internal' });
  }
};

export const updateSupportReportStatusAdmin = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const allowed = ['open', 'reviewed', 'closed'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ error: 'Invalid status value' });
    }

    const report = await SupportReport.findByIdAndUpdate(
      id,
      { status },
      { new: true }
    );

    if (!report) {
      return res.status(404).json({ error: 'Support report not found' });
    }

    res.json({ success: true, report });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Internal' });
  }
};
