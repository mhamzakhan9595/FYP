// ─────────────────────────────────────────────────────────────────────────────
// controllers/admin.js — NEW FILE
// All routes require admin role (enforced in routes/admin.js via requireAdmin).
// Handles: user management, event management, platform analytics.
// ─────────────────────────────────────────────────────────────────────────────
import User    from '../models/User.js';
import Event   from '../models/Event.js';
import Ticket  from '../models/Ticket.js';
import Listing from '../models/Listing.js';
import blockchainService from '../services/blockchainService.js';
// ── getAllUsers ────────────────────────────────────────────────────────────────
export const getAllUsers = async (req, res) => {
  try {
    const { role, blocked, search } = req.query;
    const filter = {};

    if (role)    filter.role      = role;
    if (blocked) filter.isBlocked = blocked === 'true';
    if (search)  filter.wallet    = { $regex: search, $options: 'i' };

    const users = await User.find(filter).sort({ createdAt: -1 });

    res.json({
      success: true,
      users: users.map(u => ({
        wallet:        u.wallet,
        role:          u.role,
        isBlocked:     u.isBlocked,
        displayName:   u.displayName,
        roleChangedAt: u.roleChangedAt,
        roleChangedBy: u.roleChangedBy,
        createdAt:     u.createdAt,
      })),
      count: users.length,
    });
  } catch (error) {
    console.error('Get all users error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// ── updateUserRole — promote/demote ──────────────────────────────────────────
export const updateUserRole = async (req, res) => {
  try {
    const { wallet }        = req.params;
    const { role }          = req.body;
    const adminWallet       = req.wallet;

    if (!['user', 'organizer', 'admin'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role. Must be: user, organizer, or admin' });
    }

    // Prevent self-demotion (admin accidentally removing their own admin role)
    if (wallet.toLowerCase() === adminWallet.toLowerCase() && role !== 'admin') {
      return res.status(400).json({ error: 'You cannot change your own role' });
    }

    // const user = await User.findOneAndUpdate(
    //   { wallet: wallet.toLowerCase() },
    //   {
    //     role,
    //     roleChangedAt: new Date(),
    //     roleChangedBy: adminWallet,
    //   },
    //   { new: true }
    // );
if (role === 'organizer') {
  await blockchainService.grantOrganizerRole(wallet.toLowerCase());
}

const user = await User.findOneAndUpdate(
  { wallet: wallet.toLowerCase() },
  {
    role,
    roleChangedAt: new Date(),
    roleChangedBy: adminWallet,
  },
  { new: true }
);
    if (!user) return res.status(404).json({ error: 'User not found' });

    console.log(`✅ User ${wallet} role changed to ${role} by admin ${adminWallet}`);
    res.json({
      success: true,
      user: { wallet: user.wallet, role: user.role, roleChangedAt: user.roleChangedAt },
      message: `User role updated to ${role}`,
    });
  } catch (error) {
    console.error('Update user role error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// ── blockUser / unblockUser ───────────────────────────────────────────────────
export const blockUser = async (req, res) => {
  try {
    const { wallet }  = req.params;
    const { blocked } = req.body; // true = block, false = unblock
    const adminWallet = req.wallet;

    if (wallet.toLowerCase() === adminWallet.toLowerCase()) {
      return res.status(400).json({ error: 'You cannot block yourself' });
    }

    const user = await User.findOneAndUpdate(
      { wallet: wallet.toLowerCase() },
      { isBlocked: !!blocked },
      { new: true }
    );

    if (!user) return res.status(404).json({ error: 'User not found' });

    const action = blocked ? 'blocked' : 'unblocked';
    console.log(`✅ User ${wallet} ${action} by admin ${adminWallet}`);
    res.json({
      success: true,
      user:    { wallet: user.wallet, isBlocked: user.isBlocked },
      message: `User ${action} successfully`,
    });
  } catch (error) {
    console.error('Block user error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// ── getAnalytics ──────────────────────────────────────────────────────────────
export const getAnalytics = async (req, res) => {
  try {
    const [
      totalUsers,
      totalOrganizers,
      totalAdmins,
      blockedUsers,
      totalEvents,
      approvedEvents,
      pendingEvents,
      rejectedEvents,
      totalTickets,
      usedTickets,
      activeListings,
      totalListings,
    ] = await Promise.all([
      User.countDocuments({ role: 'user' }),
      User.countDocuments({ role: 'organizer' }),
      User.countDocuments({ role: 'admin' }),
      User.countDocuments({ isBlocked: true }),
      Event.countDocuments(),
      Event.countDocuments({ status: 'approved' }),
      Event.countDocuments({ status: 'pending' }),
      Event.countDocuments({ status: 'rejected' }),
      Ticket.countDocuments(),
      Ticket.countDocuments({ isUsed: true }),
      Listing.countDocuments({ active: true }),
      Listing.countDocuments(),
    ]);

    // Recent signups (last 7 days)
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const recentUsers  = await User.countDocuments({ createdAt: { $gte: sevenDaysAgo } });
    const recentEvents = await Event.countDocuments({ createdAt: { $gte: sevenDaysAgo } });

    res.json({
      success:   true,
      analytics: {
        users: {
          total:       totalUsers + totalOrganizers + totalAdmins,
          users:       totalUsers,
          organizers:  totalOrganizers,
          admins:      totalAdmins,
          blocked:     blockedUsers,
          recentWeek:  recentUsers,
        },
        events: {
          total:       totalEvents,
          approved:    approvedEvents,
          pending:     pendingEvents,
          rejected:    rejectedEvents,
          recentWeek:  recentEvents,
        },
        tickets: {
          total:       totalTickets,
          used:        usedTickets,
          active:      totalTickets - usedTickets,
        },
        marketplace: {
          activeListings,
          totalListings,
        },
      },
    });
  } catch (error) {
    console.error('Get analytics error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// ── getAllEventsAdmin — all events, all statuses ───────────────────────────────
export const getAllEventsAdmin = async (req, res) => {
  try {
    const { status, organizer } = req.query;
    const filter = {};
    if (status)    filter.status    = status;
    if (organizer) filter.organizer = organizer.toLowerCase();

    const events = await Event.find(filter).sort({ createdAt: -1 });
    res.json({ success: true, events, count: events.length });
  } catch (error) {
    console.error('Admin get events error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};








