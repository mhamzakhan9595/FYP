import { adminAPI, eventsAPI, marketplaceAPI, ticketsAPI } from './api.js';
import blockchainService from './blockchain.js';

const toSafeNumber = (value) => {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
};

const sumListingEth = (listings = []) => {
  const total = listings.reduce((sum, listing) => sum + toSafeNumber(listing?.price), 0);
  return Number(total.toFixed(4));
};

const getEventStatusBreakdown = (events = []) => {
  const summary = { approved: 0, pending: 0, rejected: 0, total: events.length };
  events.forEach((event) => {
    if (event.status === 'approved') summary.approved += 1;
    else if (event.status === 'pending') summary.pending += 1;
    else if (event.status === 'rejected') summary.rejected += 1;
  });
  return summary;
};

const buildRecentActivity = ({ ownedTickets, scopedEvents }) => {
  const recentTickets = [...ownedTickets]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 4)
    .map((ticket) => ({
      id: `ticket-${ticket.tokenId}`,
      type: 'ticket',
      label: `Ticket #${ticket.tokenId}`,
      description: ticket.isUsed ? 'Ticket used' : 'Ticket active',
      date: ticket.createdAt,
    }));

  const recentEvents = [...(scopedEvents || [])]
    .sort((a, b) => new Date(b.createdAt || b.date) - new Date(a.createdAt || a.date))
    .slice(0, 4)
    .map((event) => ({
      id: `event-${event.eventId}`,
      type: 'event',
      label: event.name || `Event #${event.eventId}`,
      description: event.status ? `Status: ${event.status}` : 'Event',
      date: event.createdAt || event.date,
    }));

  return [...recentTickets, ...recentEvents]
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .slice(0, 6);
};

const buildAdminAnalytics = (analytics) => {
  const users = analytics?.users || {};
  const events = analytics?.events || {};
  const tickets = analytics?.tickets || {};
  const marketplace = analytics?.marketplace || {};

  const eventTotal = toSafeNumber(events.total);
  const approvedEvents = toSafeNumber(events.approved);
  const pendingEvents = toSafeNumber(events.pending);
  const rejectedEvents = toSafeNumber(events.rejected);
  const approvalRate = eventTotal > 0 ? Math.round((approvedEvents / eventTotal) * 100) : 0;

  return {
    scope: 'platform',
    headline: 'Platform overview (admin)',
    stats: {
      totalUsers: toSafeNumber(users.total),
      organizers: toSafeNumber(users.organizers),
      totalEvents: eventTotal,
      approvedEvents,
      pendingEvents,
      rejectedEvents,
      ticketsMinted: toSafeNumber(tickets.total),
      activeListings: toSafeNumber(marketplace.activeListings),
      usedTickets: toSafeNumber(tickets.used),
      blockedUsers: toSafeNumber(users.blocked),
      estimatedRevenueEth: 0,
      approvalRate,
      usageRate: toSafeNumber(tickets.total) > 0
        ? Math.round((toSafeNumber(tickets.used) / toSafeNumber(tickets.total)) * 100)
        : 0,
      recentUsers: toSafeNumber(users.recentWeek),
      recentEvents: toSafeNumber(events.recentWeek),
    },
    charts: {
      userRoleDistribution: [
        { key: 'Users', value: toSafeNumber(users.users), color: '#4f46e5' },
        { key: 'Organizers', value: toSafeNumber(users.organizers), color: '#0ea5e9' },
        { key: 'Admins', value: toSafeNumber(users.admins), color: '#f59e0b' },
      ],
      eventStatusDistribution: [
        { key: 'Approved', value: approvedEvents, color: '#10b981' },
        { key: 'Pending', value: pendingEvents, color: '#f59e0b' },
        { key: 'Rejected', value: rejectedEvents, color: '#ef4444' },
      ],
      marketplaceHealth: [
        { key: 'Active Listings', value: toSafeNumber(marketplace.activeListings), color: '#8b5cf6' },
        { key: 'Total Listings', value: toSafeNumber(marketplace.totalListings), color: '#6366f1' },
      ],
    },
    recentActivity: [],
  };
};

const buildScopedAnalytics = ({ role, wallet, approvedEvents, organizerEvents, ownedTickets, activeListings }) => {
  const w = String(wallet || '').toLowerCase();
  const myActiveListings = (activeListings || []).filter(
    (l) => l.active !== false && String(l.seller || '').toLowerCase() === w
  );

  const heldEventIds = new Set((ownedTickets || []).map((t) => String(t.eventId)));
  const userHeldEvents = (approvedEvents || []).filter((e) => heldEventIds.has(String(e.eventId)));

  const scopedEvents =
    role === 'organizer' || role === 'admin' ? organizerEvents || [] : userHeldEvents;

  const eventStatus = getEventStatusBreakdown(scopedEvents);
  const ticketsHeld = ownedTickets.length;
  const usedTickets = ownedTickets.filter((ticket) => ticket.isUsed).length;
  const activeTickets = ticketsHeld - usedTickets;
  const myListingsCount = myActiveListings.length;

  const upcomingMine = scopedEvents.filter((event) => event?.date && new Date(event.date) > new Date()).length;

  const stats = {
    totalUsers: 0,
    organizers: 0,
    totalEvents: eventStatus.total,
    approvedEvents: eventStatus.approved,
    pendingEvents: eventStatus.pending,
    rejectedEvents: eventStatus.rejected,
    ticketsMinted: ticketsHeld,
    activeListings: myListingsCount,
    usedTickets,
    blockedUsers: 0,
    estimatedRevenueEth: sumListingEth(myActiveListings),
    approvalRate: eventStatus.total > 0 ? Math.round((eventStatus.approved / eventStatus.total) * 100) : 0,
    usageRate: ticketsHeld > 0 ? Math.round((usedTickets / ticketsHeld) * 100) : 0,
    recentUsers: 0,
    recentEvents: scopedEvents.filter((event) => {
      if (!event.createdAt) return false;
      return Date.now() - new Date(event.createdAt).getTime() <= 7 * 24 * 60 * 60 * 1000;
    }).length,
  };

  const isOrganizerScope = role === 'organizer' || role === 'admin';

  return {
    scope: isOrganizerScope ? 'organizer' : 'user',
    headline: isOrganizerScope
      ? 'Your events, tickets you hold, and your marketplace listings'
      : 'Tickets you hold and listings you have posted',
    ownerWallet: wallet,
    stats,
    charts: {
      eventStatusDistribution:
        eventStatus.total > 0
          ? [
              { key: 'Approved', value: eventStatus.approved, color: '#10b981' },
              { key: 'Pending', value: eventStatus.pending, color: '#f59e0b' },
              { key: 'Rejected', value: eventStatus.rejected, color: '#ef4444' },
            ]
          : [],
      ticketUsageDistribution: [
        { key: 'Active', value: activeTickets, color: '#2563eb' },
        { key: 'Used', value: usedTickets, color: '#64748b' },
      ],
      marketplaceHealth: [
        { key: 'Your active listings', value: myListingsCount, color: '#8b5cf6' },
        { key: isOrganizerScope ? 'Upcoming / live (your events)' : 'Upcoming (your tickets)', value: upcomingMine, color: '#0ea5e9' },
      ],
    },
    recentActivity: buildRecentActivity({ ownedTickets, scopedEvents }),
  };
};

export const analyticsAPI = {
  getRoleAwareAnalytics: async ({ role, wallet }) => {
    if (role === 'admin') {
      try {
        const [response, listingsResponse] = await Promise.all([
          adminAPI.getAnalytics(),
          marketplaceAPI.getListings(true),
        ]);
        const adminAnalytics = buildAdminAnalytics(response.analytics);
        adminAnalytics.stats.estimatedRevenueEth = sumListingEth(listingsResponse?.listings || []);
        return adminAnalytics;
      } catch (error) {
        console.warn('Falling back to scoped analytics for admin:', error);
      }
    }

    const [ownedTicketsResponse, approvedEventsResponse, activeListingsResponse, organizerEventsResponse] = await Promise.all([
      ticketsAPI.getOwnedTickets(wallet),
      eventsAPI.getEvents(),
      marketplaceAPI.getListings(true),
      role === 'organizer' || role === 'admin'
        ? eventsAPI.getEvents({ organizer: wallet })
        : Promise.resolve({ events: [] }),
    ]);

    return buildScopedAnalytics({
      role,
      wallet,
      approvedEvents: approvedEventsResponse.events || [],
      organizerEvents: organizerEventsResponse.events || [],
      ownedTickets: ownedTicketsResponse.tickets || [],
      activeListings: activeListingsResponse.listings || [],
    });
  },

  getOrganizerRevenueAnalytics: async (wallet) => {
    try {
      const [apiData, withdrawableBalance] = await Promise.all([
        eventsAPI.getOrganizerAnalytics(),
        blockchainService.getMarketplacePendingWithdrawalEth(wallet),
      ]);
      return {
        ...apiData,
        summary: {
          ...apiData.summary,
          withdrawableBalance
        }
      };
    } catch (error) {
      console.error('getOrganizerRevenueAnalytics error:', error);
      throw error;
    }
  }
};

