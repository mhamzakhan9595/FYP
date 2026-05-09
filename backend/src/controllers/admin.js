import User from '../models/User.js';
import Event from '../models/Event.js';
import Ticket from '../models/Ticket.js';
import Listing from '../models/Listing.js';
import blockchainService from '../services/blockchainService.js';
import OrganizerApplication from '../models/OrganizerApplication.js'; // ← MUST HAVE THIS
import Joi from 'joi';
import xss from 'xss';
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
                organizerVerified: u.organizerVerified || false,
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
if (wasOrg && !willBeOrg) {
    try {
        const deleteResult = await OrganizerApplication.deleteMany({
            wallet: wallet,
            status: 'approved'
        });

        if (deleteResult.deletedCount > 0) {
            console.log(`🗑️ Reset ${deleteResult.deletedCount} organizer application(s) for ${wallet}`);
        }

        await OrganizerApplication.deleteMany({
            wallet: wallet,
            status: 'rejected'
        });

        console.log(`🔄 Application state reset for demoted user: ${wallet}`);
    } catch (e) {
        console.error('Failed to reset organizer applications:', e.message);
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
const applicationSchema = Joi.object({
    fullName: Joi.string().trim().min(2).max(100).required()
        .messages({
            'string.empty': 'Full Name is required',
            'string.min': 'Full Name must be at least 2 characters',
            'string.max': 'Full Name must be at most 100 characters',
        }),
    organization: Joi.string().trim().min(2).max(200).required()
        .messages({
            'string.empty': 'Organization is required',
            'string.min': 'Organization must be at least 2 characters',
            'string.max': 'Organization must be at most 200 characters',
        }),
    reason: Joi.string().trim().min(10).max(1000).required()
        .messages({
            'string.empty': 'Reason is required',
            'string.min': 'Reason must be at least 10 characters',
            'string.max': 'Reason must be at most 1000 characters',
        }),
    experience: Joi.string().trim().max(500).allow('').optional(),
    website: Joi.string().trim().max(200).uri().allow('').optional()
        .messages({
            'string.uri': 'Website must be a valid URL (https://...)',
        }),
});

// ==================== ORGANIZER APPLICATIONS ====================
export const submitApplication = async (req, res) => {
    try {
        // Step 1: Sanitize all inputs against XSS
        const sanitized = {};
        for (const [key, value] of Object.entries(req.body)) {
            sanitized[key] = typeof value === 'string' ? xss(value) : value;
        }

        // Step 2: Validate with Joi schema
        const { error, value } = applicationSchema.validate(sanitized, { 
            abortEarly: false,
            stripUnknown: true 
        });
        
        if (error) {
            const errors = error.details.map(d => d.message);
            return res.status(400).json({ 
                error: 'Validation failed', 
                details: errors 
            });
        }

        // Step 3: Check for existing pending application
        const existing = await OrganizerApplication.findOne({
            wallet: req.wallet,
            status: 'pending'
        });
        if (existing) {
            return res.status(400).json({ 
                error: 'You already have a pending application. Please wait for review.' 
            });
        }

        // Step 4: Check if already organizer/admin
        const user = await User.findOne({ wallet: req.wallet });
        if (user?.role === 'organizer' || user?.role === 'admin') {
            return res.status(400).json({ 
                error: 'You already have organizer privileges' 
            });
        }

        // Step 5: Rate limit check — max 3 applications per wallet
        const recentApps = await OrganizerApplication.countDocuments({
            wallet: req.wallet,
            createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) }
        });
        if (recentApps >= 3) {
            return res.status(429).json({ 
                error: 'Too many applications. Please wait 24 hours before applying again.' 
            });
        }

        // Step 6: Create application
        const application = await OrganizerApplication.create({
            wallet: req.wallet,
            fullName: value.fullName,
            organization: value.organization,
            reason: value.reason,
            experience: value.experience || '',
            website: value.website || '',
            status: 'pending'
        });

        console.log(`📝 Organizer application submitted by ${req.wallet}: ${value.fullName}`);

        res.status(201).json({
            success: true,
            application: {
                id: application._id,
                fullName: application.fullName,
                organization: application.organization,
                status: application.status,
                createdAt: application.createdAt
            },
            message: 'Application submitted successfully. Admin will review it.'
        });
    } catch (e) {
        console.error('Submit application error:', e);
        res.status(500).json({ error: 'Internal server error' });
    }
};

// Get my application status
export const getMyApplication = async (req, res) => {
  try {
    const application = await OrganizerApplication.findOne({
      wallet: req.wallet
    }).sort({ createdAt: -1 });

    if (!application) {
      return res.json({ success: true, application: null });
    }

    res.json({
      success: true,
      application: {
        id: application._id,
        fullName: application.fullName,
        organization: application.organization,
        reason: application.reason,
        status: application.status,
        reviewNotes: application.reviewNotes,
        createdAt: application.createdAt,
        reviewedAt: application.reviewedAt
      }
    });
  } catch (e) {
    console.error('Get application error:', e);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Admin: Get all applications
export const getApplications = async (req, res) => {
  try {
    const { status } = req.query;
    const filter = {};
    if (status && status !== 'all') filter.status = status;

    const applications = await OrganizerApplication.find(filter)
      .sort({ createdAt: -1 })
      .limit(200);

    res.json({
      success: true,
      applications: applications.map(app => ({
        id: app._id,
        wallet: app.wallet,
        fullName: app.fullName,
        organization: app.organization,
        reason: app.reason,
        experience: app.experience,
        website: app.website,
        status: app.status,
        reviewNotes: app.reviewNotes,
        reviewedBy: app.reviewedBy,
        createdAt: app.createdAt,
        reviewedAt: app.reviewedAt
      })),
      total: applications.length
    });
  } catch (e) {
    console.error('Get applications error:', e);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Admin: Approve application
export const approveApplication = async (req, res) => {
  try {
    const { id } = req.params;
    const { notes } = req.body;

    const application = await OrganizerApplication.findById(id);
    if (!application) {
      return res.status(404).json({ error: 'Application not found' });
    }

    if (application.status !== 'pending') {
      return res.status(400).json({ error: `Application is already ${application.status}` });
    }

    // Grant organizer role (DB + Blockchain)
    const user = await User.findOne({ wallet: application.wallet });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Grant on-chain role
    try {
      await blockchainService.grantOrganizerRole(application.wallet);
      console.log(`✅ On-chain ORGANIZER_ROLE granted to ${application.wallet}`);
    } catch (e) {
      console.error('grantOrganizerRole failed:', e.message);
    }

    // Update user role
    user.role = 'organizer';
    user.roleChangedAt = new Date();
    user.roleChangedBy = req.wallet;
    await user.save();

    // Update application
    application.status = 'approved';
    application.reviewedBy = req.wallet;
    application.reviewedAt = new Date();
    application.reviewNotes = String(notes || '').slice(0, 500);
    await application.save();

    console.log(`✅ Application approved for ${application.wallet}`);

    res.json({
      success: true,
      application: {
        id: application._id,
        wallet: application.wallet,
        status: application.status,
        reviewedAt: application.reviewedAt
      },
      message: 'Application approved. User is now an organizer.'
    });
  } catch (e) {
    console.error('Approve application error:', e);
    res.status(500).json({ error: 'Internal server error' });
  }
};

// Admin: Reject application
export const rejectApplication = async (req, res) => {
  try {
    const { id } = req.params;
    const { notes } = req.body;

    const application = await OrganizerApplication.findById(id);
    if (!application) {
      return res.status(404).json({ error: 'Application not found' });
    }

    if (application.status !== 'pending') {
      return res.status(400).json({ error: `Application is already ${application.status}` });
    }

    application.status = 'rejected';
    application.reviewedBy = req.wallet;
    application.reviewedAt = new Date();
    application.reviewNotes = String(notes || 'No reason provided').slice(0, 500);
    await application.save();

    console.log(`❌ Application rejected for ${application.wallet}`);

    res.json({
      success: true,
      application: {
        id: application._id,
        wallet: application.wallet,
        status: application.status,
        reviewedAt: application.reviewedAt,
        reviewNotes: application.reviewNotes
      },
      message: 'Application rejected.'
    });
  } catch (e) {
    console.error('Reject application error:', e);
    res.status(500).json({ error: 'Internal server error' });
  }
};