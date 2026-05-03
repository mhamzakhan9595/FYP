import User from '../models/User.js';
import Event from '../models/Event.js';
import Ticket from '../models/Ticket.js';
import Listing from '../models/Listing.js';
import blockchainService from '../services/blockchainService.js';

const ETH = /^0x[a-f0-9]{40}$/i;

// ==================== GET ALL USERS (with pagination) ====================
export const getAllUsers = async (req, res) => {
    try {
        const page = Math.max(1, parseInt(req.query.page) || 1);
        const limit = Math.min(200, parseInt(req.query.limit) || 50);
        const filter = {};

        if (req.query.role) filter.role = req.query.role;
        if (req.query.blocked !== undefined) filter.isBlocked = req.query.blocked === 'true';
        if (req.query.search) {
            filter.wallet = { $regex: req.query.search.toLowerCase(), $options: 'i' };
        }

        const [users, total] = await Promise.all([
            User.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
            User.countDocuments(filter),
        ]);

        res.json({ 
            success: true, 
            users: users.map(u => ({
                wallet: u.wallet,
                role: u.role,
                isBlocked: u.isBlocked,
                displayName: u.displayName,
                roleChangedAt: u.roleChangedAt,
                roleChangedBy: u.roleChangedBy,
                createdAt: u.createdAt,
            })),
            total,
            page,
            limit,
            pages: Math.ceil(total / limit)
        });
    } catch (error) {
        console.error('Get all users error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// ==================== UPDATE USER ROLE (with on-chain sync) ====================
export const updateUserRole = async (req, res) => {
    try {
        const wallet = req.params.wallet?.toLowerCase();
        if (!ETH.test(wallet)) {
            return res.status(400).json({ error: 'Invalid wallet address format' });
        }

        const { role } = req.body;
        if (!['user', 'organizer', 'admin'].includes(role)) {
            return res.status(400).json({ error: 'Invalid role. Must be: user, organizer, or admin' });
        }

        // Prevent self-demotion
        if (wallet === req.wallet.toLowerCase() && role !== 'admin') {
            return res.status(400).json({ error: 'You cannot change your own role' });
        }

        const existing = await User.findOne({ wallet });
        if (!existing) {
            return res.status(404).json({ error: 'User not found' });
        }

        const wasOrg = existing.role === 'organizer' || existing.role === 'admin';
        const willBeOrg = role === 'organizer' || role === 'admin';

        // Sync on-chain role (FIX: CR-5, B-H05)
        if (!wasOrg && willBeOrg) {
            try {
                await blockchainService.grantOrganizerRole(wallet);
                console.log(`✅ On-chain ORGANIZER_ROLE granted to ${wallet}`);
            } catch (e) {
                console.error('grantOrganizerRole failed:', e.message);
                // Don't fail the whole request - just log and continue
            }
        } else if (wasOrg && !willBeOrg) {
            try {
                await blockchainService.revokeOrganizerRole(wallet);
                console.log(`✅ On-chain ORGANIZER_ROLE revoked from ${wallet}`);
            } catch (e) {
                console.error('revokeOrganizerRole failed:', e.message);
            }
        }

        const user = await User.findOneAndUpdate(
            { wallet },
            {
                role,
                roleChangedAt: new Date(),
                roleChangedBy: req.wallet,
            },
            { new: true }
        );

        console.log(`✅ User ${wallet} role changed from ${existing.role} to ${role} by admin ${req.wallet}`);

        res.json({
            success: true,
            user: {
                wallet: user.wallet,
                role: user.role,
                isBlocked: user.isBlocked,
                roleChangedAt: user.roleChangedAt,
                roleChangedBy: user.roleChangedBy,
            },
            message: `User role updated to ${role}`,
        });
    } catch (error) {
        console.error('Update user role error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// ==================== BLOCK / UNBLOCK USER ====================
export const blockUser = async (req, res) => {
    try {
        const wallet = req.params.wallet?.toLowerCase();
        if (!ETH.test(wallet)) {
            return res.status(400).json({ error: 'Invalid wallet address format' });
        }

        const { blocked } = req.body; // true = block, false = unblock

        if (wallet === req.wallet.toLowerCase()) {
            return res.status(400).json({ error: 'You cannot block yourself' });
        }

        const user = await User.findOneAndUpdate(
            { wallet },
            { isBlocked: !!blocked },
            { new: true }
        );

        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        const action = blocked ? 'blocked' : 'unblocked';
        console.log(`✅ User ${wallet} ${action} by admin ${req.wallet}`);

        res.json({
            success: true,
            user: { wallet: user.wallet, isBlocked: user.isBlocked },
            message: `User ${action} successfully`,
        });
    } catch (error) {
        console.error('Block user error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// ==================== GET PLATFORM ANALYTICS ====================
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
        const [recentUsers, recentEvents] = await Promise.all([
            User.countDocuments({ createdAt: { $gte: sevenDaysAgo } }),
            Event.countDocuments({ createdAt: { $gte: sevenDaysAgo } }),
        ]);

        res.json({
            success: true,
            analytics: {
                users: {
                    total: totalUsers + totalOrganizers + totalAdmins,
                    users: totalUsers,
                    organizers: totalOrganizers,
                    admins: totalAdmins,
                    blocked: blockedUsers,
                    recentWeek: recentUsers,
                },
                events: {
                    total: totalEvents,
                    approved: approvedEvents,
                    pending: pendingEvents,
                    rejected: rejectedEvents,
                    recentWeek: recentEvents,
                },
                tickets: {
                    total: totalTickets,
                    used: usedTickets,
                    active: totalTickets - usedTickets,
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

// ==================== GET ALL EVENTS (Admin) ====================
export const getAllEventsAdmin = async (req, res) => {
    try {
        const page = Math.max(1, parseInt(req.query.page) || 1);
        const limit = Math.min(200, parseInt(req.query.limit) || 50);
        const filter = {};

        if (req.query.status) filter.status = req.query.status;
        if (req.query.organizer) filter.organizer = req.query.organizer.toLowerCase();

        const [events, total] = await Promise.all([
            Event.find(filter)
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit),
            Event.countDocuments(filter),
        ]);

        res.json({
            success: true,
            events: events.map(event => ({
                eventId: event.eventId,
                name: event.name,
                description: event.description,
                organizer: event.organizer,
                date: event.date,
                venue: event.venue,
                maxTickets: event.maxTickets,
                ticketPrice: event.ticketPrice,
                maxResalePrice: event.maxResalePrice,
                royaltyBps: event.royaltyBps,
                maxResales: event.maxResales,
                isActive: event.isActive,
                status: event.status,
                rejectedReason: event.rejectedReason,
                approvedAt: event.approvedAt,
                approvedBy: event.approvedBy,
                createdAt: event.createdAt,
            })),
            total,
            page,
            limit,
            pages: Math.ceil(total / limit),
        });
    } catch (error) {
        console.error('Admin get all events error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
};