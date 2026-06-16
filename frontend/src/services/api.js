// services/api.js — UPDATED
// Added: adminAPI for users, events, analytics management.
import axios      from 'axios';
import { CONFIG } from '../config.js';

const API_BASE = CONFIG.backendUrl;

const apiClient = axios.create({
  baseURL: API_BASE,
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' },
});

// Attach token on every request
apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
  },
  (error) => Promise.reject(error)
);

// Handle 401/403 globally
apiClient.interceptors.response.use(
  (response) => response.data,
  (error) => {
    console.error('API Error:', error.response?.data || error.message);
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('wallet');
      localStorage.removeItem('role');
      window.location.href = '/';
    }
    return Promise.reject(error.response?.data || { error: 'Network error' });
  }
);

// ── Auth ──────────────────────────────────────────────────────────────────────
export const authAPI = {
  getChallenge:    (walletAddress)          => apiClient.post(CONFIG.api.auth.challenge, { walletAddress }),
  verifySignature: (walletAddress, signature) => apiClient.post(CONFIG.api.auth.verify, { walletAddress, signature }),
};

// ── Events ────────────────────────────────────────────────────────────────────
export const eventsAPI = {
  createEvent:  (eventData)  => apiClient.post(CONFIG.api.events.create, eventData),
  getEvents:    (params = {}) => apiClient.get(CONFIG.api.events.list, { params }),
  getEventById: (eventId)    => apiClient.get(CONFIG.api.events.get.replace(':id', eventId)),
  updateOnChainTxHash: (eventId, txHash) =>
    apiClient.patch(`/events/${eventId}/onchain-tx`, { txHash }),
  getEventOps: (eventId) => apiClient.get(`/events/${eventId}/ops`),
  getEventMessages: (eventId) => apiClient.get(`/events/${eventId}/messages`),
  postEventMessage: (eventId, body) =>
    apiClient.post(`/events/${eventId}/messages`, { body }),
  /** Active marketplace listings (escrow) for indexed tickets of this event */
  getEventMarketplaceEscrow: (eventId) => apiClient.get(`/events/${eventId}/marketplace-escrow`),
  getOrganizerAnalytics: () => apiClient.get('/events/organizer/analytics'),
  addValidator: (eventId, address) => apiClient.post(`/events/${eventId}/validators`, { address }),
  removeValidator: (eventId, address) => apiClient.delete(`/events/${eventId}/validators/${address}`),
};

export const notificationsAPI = {
  list: (params = {}) => apiClient.get('/notifications', { params }),
  markRead: (id) => apiClient.patch(`/notifications/${id}/read`),
};

export const supportAPI = {
  submitReport: (payload) => apiClient.post('/support/reports', payload),
};

/** Operational refunds (backend-tracked; manual payout confirmation). */
export const refundsAPI = {
  request: (tokenId, note = '') => apiClient.post('/refunds/request', { tokenId, note }),
  my: () => apiClient.get('/refunds/my'),
  getQueue: (eventId, params = {}) => apiClient.get(`/refunds/events/${eventId}/queue`, { params }),
  patchPolicy: (eventId, body) => apiClient.patch(`/refunds/events/${eventId}/policy`, body),
  approve: (eventId, recordId, body = {}) =>
    apiClient.patch(`/refunds/events/${eventId}/records/${recordId}/approve`, body),
  reject: (eventId, recordId, body = {}) =>
    apiClient.patch(`/refunds/events/${eventId}/records/${recordId}/reject`, body),
  recordPayout: (eventId, recordId, body = {}) =>
    apiClient.patch(`/refunds/events/${eventId}/records/${recordId}/payout`, body),
  payoutFailed: (eventId, recordId, body = {}) =>
    apiClient.patch(`/refunds/events/${eventId}/records/${recordId}/payout-failed`, body),
  batchApprove: (eventId, body) => apiClient.post(`/refunds/events/${eventId}/batch-approve`, body),
  markCollectibleOnly: (eventId, tokenId) =>
    apiClient.patch(`/refunds/events/${eventId}/tickets/${tokenId}/collectible-only`),
};

// ── Tickets ───────────────────────────────────────────────────────────────────
export const ticketsAPI = {
  getOwnedTickets:     (wallet)   => apiClient.get(CONFIG.api.tickets.owned.replace(':wallet', wallet)),
  getTicketDetails:    (tokenId)  => apiClient.get(CONFIG.api.tickets.details.replace(':tokenId', tokenId)),
  verifyTicketOnChain: (tokenId)  => apiClient.get(CONFIG.api.tickets.verify.replace(':tokenId', tokenId)),
};

// ── Marketplace ───────────────────────────────────────────────────────────────
/** Listings payloads can grow large; server must stay fast — see marketplace controller avoid N× RPC per default. */
const MARKETPLACE_LISTINGS_TIMEOUT_MS = 45000;

export const marketplaceAPI = {
  getListings: (active = true) =>
    apiClient.get(CONFIG.api.marketplace.listings, {
      params: { active },
      timeout: MARKETPLACE_LISTINGS_TIMEOUT_MS,
    }),
  getListingDetails: (tokenId) =>
    apiClient.get(CONFIG.api.marketplace.listing.replace(':tokenId', tokenId), {
      timeout: MARKETPLACE_LISTINGS_TIMEOUT_MS,
    }),
};

// ── QR ────────────────────────────────────────────────────────────────────────
export const qrAPI = {
  generateQR: (tokenId) => apiClient.get(CONFIG.api.qr.generate.replace(':tokenId', tokenId)),
  verifyQR:   (qrData)  => apiClient.post(CONFIG.api.qr.verify, qrData),
};

// ── Validator ─────────────────────────────────────────────────────────────────
export const validatorAPI = {
  /** Returns events where the current user is an on-chain validator. */
  getEvents: () => apiClient.get('/validator/events'),
  /** Returns tickets for a validator-accessible event. */
  getTickets: (eventId, params = {}) =>
    apiClient.get(`/validator/events/${eventId}/tickets`, { params }),
  /** Returns quick stats (total/used/remaining) for a validator event. */
  getStats: (eventId) => apiClient.get(`/validator/events/${eventId}/stats`),
};

// ── Admin ─────────────────────────────────────────────────────────────────────
// NOTE: baseURL is already http://localhost:3001/api (from VITE_BACKEND_URL).
// Paths here must NOT start with /api/ — that would produce /api/api/...
// Use relative paths: '/admin/users' not '/api/admin/users'.
export const adminAPI = {
  // Users
  getUsers:        (params = {})            => apiClient.get('/admin/users', { params }),
  updateUserRole:  (wallet, role)           => apiClient.patch(`/admin/users/${wallet}/role`, { role }),
  blockUser:       (wallet, blocked = true) => apiClient.patch(`/admin/users/${wallet}/block`, { blocked }),
  unblockUser:     (wallet)                 => apiClient.patch(`/admin/users/${wallet}/block`, { blocked: false }),

  // Events
  getAllEvents:     (params = {})           => apiClient.get('/admin/events', { params }),
  getPendingEvents: ()                      => apiClient.get('/admin/events/pending'),
  approveEvent:    (eventId)               => apiClient.patch(`/events/${eventId}/approve`),
  rejectEvent:     (eventId, reason)       => apiClient.patch(`/events/${eventId}/reject`, { reason }),

  // Analytics
  getAnalytics:    ()                       => apiClient.get('/admin/analytics'),
  // Organizer Applications
  submitApplication: (data) => apiClient.post('/admin/apply-organizer', data),
  getMyApplication: () => apiClient.get('/admin/my-application'),
  getApplications: (params = {}) => apiClient.get('/admin/applications', { params }),
  approveApplication: (id, notes) => apiClient.patch(`/admin/applications/${id}/approve`, { notes }),
  rejectApplication: (id, notes) => apiClient.patch(`/admin/applications/${id}/reject`, { notes }),

  // Support Reports
  getSupportReports: (params = {}) => apiClient.get('/admin/support-reports', { params }),
  updateSupportReportStatus: (id, status) => apiClient.patch(`/admin/support-reports/${id}/status`, { status }),
};

// ── Uploads ───────────────────────────────────────────────────────────────────
export const uploadsAPI = {
  uploadEventCover: async (file) => {
    const formData = new FormData();
    formData.append('cover', file);
    const token = localStorage.getItem('token');
    try {
      const response = await axios.post(`${API_BASE}/uploads/event-cover`, formData, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        timeout: 30000,
      });
      return response.data;
    } catch (error) {
      throw error.response?.data || { error: error.message || 'Upload failed' };
    }
  },
};

// ── Health ────────────────────────────────────────────────────────────────────
// '/health' → baseURL + '/health' = http://localhost:3001/api/health ✓
export const checkHealth = () => apiClient.get('/health');

export default apiClient;





// // services/api.js — UPDATED
// // Added: adminAPI for users, events, analytics management.
// import axios      from 'axios';
// import { CONFIG } from '../config.js';

// const API_BASE = CONFIG.backendUrl;

// const apiClient = axios.create({
//   baseURL: API_BASE,
//   timeout: 10000,
//   headers: { 'Content-Type': 'application/json' },
// });

// // Attach token on every request
// apiClient.interceptors.request.use(
//   (config) => {
//     const token = localStorage.getItem('token');
//     if (token) config.headers.Authorization = `Bearer ${token}`;
//     return config;
//   },
//   (error) => Promise.reject(error)
// );

// // Handle 401/403 globally
// apiClient.interceptors.response.use(
//   (response) => response.data,
//   (error) => {
//     console.error('API Error:', error.response?.data || error.message);
//     if (error.response?.status === 401) {
//       localStorage.removeItem('token');
//       localStorage.removeItem('wallet');
//       localStorage.removeItem('role');
//       window.location.href = '/';
//     }
//     return Promise.reject(error.response?.data || { error: 'Network error' });
//   }
// );

// // ── Auth ──────────────────────────────────────────────────────────────────────
// export const authAPI = {
//   getChallenge:    (walletAddress)          => apiClient.post(CONFIG.api.auth.challenge, { walletAddress }),
//   verifySignature: (walletAddress, signature) => apiClient.post(CONFIG.api.auth.verify, { walletAddress, signature }),
// };

// // ── Events ────────────────────────────────────────────────────────────────────
// export const eventsAPI = {
//   createEvent:  (eventData)  => apiClient.post(CONFIG.api.events.create, eventData),
//   getEvents:    (params = {}) => apiClient.get(CONFIG.api.events.list, { params }),
//   getEventById: (eventId)    => apiClient.get(CONFIG.api.events.get.replace(':id', eventId)),
// };

// // ── Tickets ───────────────────────────────────────────────────────────────────
// export const ticketsAPI = {
//   getOwnedTickets:     (wallet)   => apiClient.get(CONFIG.api.tickets.owned.replace(':wallet', wallet)),
//   getTicketDetails:    (tokenId)  => apiClient.get(CONFIG.api.tickets.details.replace(':tokenId', tokenId)),
//   verifyTicketOnChain: (tokenId)  => apiClient.get(CONFIG.api.tickets.verify.replace(':tokenId', tokenId)),
// };

// // ── Marketplace ───────────────────────────────────────────────────────────────
// export const marketplaceAPI = {
//   getListings:      (active = true) => apiClient.get(CONFIG.api.marketplace.listings, { params: { active } }),
//   getListingDetails: (tokenId)      => apiClient.get(CONFIG.api.marketplace.listing.replace(':tokenId', tokenId)),
// };

// // ── QR ────────────────────────────────────────────────────────────────────────
// export const qrAPI = {
//   generateQR: (tokenId) => apiClient.get(CONFIG.api.qr.generate.replace(':tokenId', tokenId)),
//   verifyQR:   (qrData)  => apiClient.post(CONFIG.api.qr.verify, qrData),
// };

// // ── Admin ─────────────────────────────────────────────────────────────────────
// // NEW: All admin endpoints. These require admin JWT (backend enforces it).
// export const adminAPI = {
//   // Users
//   getUsers:       (params = {})              => apiClient.get('/api/admin/users', { params }),
//   updateUserRole: (wallet, role)             => apiClient.patch(`/api/admin/users/${wallet}/role`, { role }),
//   blockUser:      (wallet, blocked = true)   => apiClient.patch(`/api/admin/users/${wallet}/block`, { blocked }),
//   unblockUser:    (wallet)                   => apiClient.patch(`/api/admin/users/${wallet}/block`, { blocked: false }),

//   // Events
//   getAllEvents:    (params = {})             => apiClient.get('/api/admin/events', { params }),
//   getPendingEvents: ()                       => apiClient.get('/api/admin/events/pending'),
//   approveEvent:   (eventId)                 => apiClient.patch(`/api/events/${eventId}/approve`),
//   rejectEvent:    (eventId, reason)         => apiClient.patch(`/api/events/${eventId}/reject`, { reason }),

//   // Analytics
//   getAnalytics:   ()                         => apiClient.get('/api/admin/analytics'),
// };

// // ── Health ────────────────────────────────────────────────────────────────────
// export const checkHealth = () => apiClient.get('/api/health');

// export default apiClient;








// import axios from 'axios';
// import { CONFIG } from '../config.js';

// const API_BASE = CONFIG.backendUrl;

// // Create axios instance
// const apiClient = axios.create({
//   baseURL: API_BASE,
//   timeout: 10000,
//   headers: {
//     'Content-Type': 'application/json',
//   },
// });

// // Request interceptor to add auth token
// apiClient.interceptors.request.use(
//   (config) => {
//     const token = localStorage.getItem('token');
//     if (token) {
//       config.headers.Authorization = `Bearer ${token}`;
//     }
//     return config;
//   },
//   (error) => Promise.reject(error)
// );

// // Response interceptor for error handling
// apiClient.interceptors.response.use(
//   (response) => response.data,
//   (error) => {
//     console.error('API Error:', error.response?.data || error.message);
    
//     // Handle specific error cases
//     if (error.response?.status === 401) {
//       // Token expired, clear local storage
//       localStorage.removeItem('token');
//       localStorage.removeItem('wallet');
//       window.location.href = '/';
//     }
    
//     return Promise.reject(error.response?.data || { error: 'Network error' });
//   }
// );

// // Authentication API
// export const authAPI = {
//   getChallenge: (walletAddress) => 
//     apiClient.post(CONFIG.api.auth.challenge, { walletAddress }),
  
//   verifySignature: (walletAddress, signature) =>
//     apiClient.post(CONFIG.api.auth.verify, { walletAddress, signature }),
// };

// // Events API
// export const eventsAPI = {
//   createEvent: (eventData) =>
//     apiClient.post(CONFIG.api.events.create, eventData),
  
//   getEvents: (params = {}) =>
//     apiClient.get(CONFIG.api.events.list, { params }),
  
//   getEventById: (eventId) =>
//     apiClient.get(CONFIG.api.events.get.replace(':id', eventId)),
// };

// // Tickets API
// export const ticketsAPI = {
//   getOwnedTickets: (walletAddress) =>
//     apiClient.get(CONFIG.api.tickets.owned.replace(':wallet', walletAddress)),
  
//   getTicketDetails: (tokenId) =>
//     apiClient.get(CONFIG.api.tickets.details.replace(':tokenId', tokenId)),
  
//   verifyTicketOnChain: (tokenId) =>
//     apiClient.get(CONFIG.api.tickets.verify.replace(':tokenId', tokenId)),
// };

// // Marketplace API
// export const marketplaceAPI = {
//   getListings: (active = true) =>
//     apiClient.get(CONFIG.api.marketplace.listings, { params: { active } }),
  
//   getListingDetails: (tokenId) =>
//     apiClient.get(CONFIG.api.marketplace.listing.replace(':tokenId', tokenId)),
// };

// // QR API
// export const qrAPI = {
//   generateQR: (tokenId) =>
//     apiClient.get(CONFIG.api.qr.generate.replace(':tokenId', tokenId)),
  
//   verifyQR: (qrData) =>
//     apiClient.post(CONFIG.api.qr.verify, qrData),
// };

// // Health check
// export const checkHealth = () => 
//   apiClient.get('/health');

// export default apiClient;