import UserNotification from '../models/UserNotification.js';

export const listMyNotifications = async (req, res) => {
  try {
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 40));
    const items = await UserNotification.find({ wallet: req.wallet.toLowerCase() })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();
    const unread = await UserNotification.countDocuments({
      wallet: req.wallet.toLowerCase(),
      read: false,
    });
    res.json({ success: true, notifications: items, unreadCount: unread });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Internal' });
  }
};

export const markNotificationRead = async (req, res) => {
  try {
    const id = req.params.id;
    const n = await UserNotification.findOneAndUpdate(
      { _id: id, wallet: req.wallet.toLowerCase() },
      { read: true },
      { new: true }
    );
    if (!n) return res.status(404).json({ error: 'Not found' });
    res.json({ success: true, notification: n });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Internal' });
  }
};
