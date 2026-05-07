// App.jsx — UPDATED
// Changes: added /admin route (admin only), wrapped organizer/sell routes with RoleRoute,
//          imported AdminDashboard.
import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { motion }            from 'framer-motion';
import { AuthProvider }      from './contexts/AuthContext';
import ProtectedRoute        from './components/ProtectedRoute';
import RoleRoute             from './components/RoleRoute';          // NEW
import ProfessionalSidebar   from './components/ProfessionalSidebar';
import ProfessionalNavbar    from './components/ProfessionalNavbar';
import ProfessionalFooter    from './components/ProfessionalFooter';
import WalletConnect         from './components/WalletConnect';
import Dashboard             from './components/Dashboard';
import MyTickets             from './components/MyTickets';
import AvailableEvents       from './components/AvailableEvents';
import MyEvents              from './components/MyEvents';
import EventManagement       from './components/EventManagement';
import BrowseListings        from './components/BrowseListings';
import SellTickets           from './components/SellTickets';
import MarketplaceLayout    from './components/marketplace/MarketplaceLayout';
import MarketplaceHub        from './components/marketplace/MarketplaceHub';
import MarketplaceActivity  from './components/marketplace/MarketplaceActivity';
import EventDetailPage      from './components/EventDetailPage';
import AdminDashboard        from './components/AdminDashboard';     // NEW
import AnalyticsDashboard    from './components/AnalyticsDashboard';
import './App.css';
import OrganizerApplication from './components/OrganizerApplication';
import { navigateToPrevious } from './utils/navigation.js';
function App() {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  useEffect(() => {
    const checkScreenSize = () => {
      if (window.innerWidth <= 768) setIsSidebarCollapsed(true);
    };
    checkScreenSize();
    window.addEventListener('resize', checkScreenSize);
    return () => window.removeEventListener('resize', checkScreenSize);
  }, []);

  const toggleSidebar = () => setIsSidebarCollapsed(prev => !prev);

  return (
    <Router>
      <AuthProvider>
        <div className="app">
          <Routes>

            {/* ── Public ───────────────────────────────────────── */}
            <Route path="/connect" element={
              <div className="auth-page">
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5 }}
                  className="auth-container"
                >
                  <WalletConnect />
                </motion.div>
              </div>
            } />

            <Route path="/" element={<Navigate to="/connect" replace />} />

            {/* ── Protected (any authenticated user) ───────────── */}
            <Route element={<ProtectedRoute />}>

              <Route path="/dashboard" element={
                <MainLayout isSidebarCollapsed={isSidebarCollapsed} toggleSidebar={toggleSidebar}>
                  <Dashboard />
                </MainLayout>
              } />

              <Route path="/tickets" element={
                <MainLayout isSidebarCollapsed={isSidebarCollapsed} toggleSidebar={toggleSidebar}>
                  <MyTickets mode="chooser" />
                </MainLayout>
              } />

              <Route path="/tickets/upcoming" element={
                <MainLayout isSidebarCollapsed={isSidebarCollapsed} toggleSidebar={toggleSidebar}>
                  <MyTickets mode="upcoming" />
                </MainLayout>
              } />

              <Route path="/tickets/past" element={
                <MainLayout isSidebarCollapsed={isSidebarCollapsed} toggleSidebar={toggleSidebar}>
                  <MyTickets mode="past" />
                </MainLayout>
              } />
              <Route path="/tickets/event/:eventId" element={
                <MainLayout isSidebarCollapsed={isSidebarCollapsed} toggleSidebar={toggleSidebar}>
                  <MyTickets mode="event" />
                </MainLayout>
              } />

              <Route path="/events" element={
                <MainLayout isSidebarCollapsed={isSidebarCollapsed} toggleSidebar={toggleSidebar}>
                  <AvailableEvents mode="chooser" />
                </MainLayout>
              } />
              <Route path="/events/upcoming" element={
                <MainLayout isSidebarCollapsed={isSidebarCollapsed} toggleSidebar={toggleSidebar}>
                  <AvailableEvents mode="upcoming" pageTitle="Upcoming / Ongoing Events" />
                </MainLayout>
              } />
              <Route path="/events/past" element={
                <MainLayout isSidebarCollapsed={isSidebarCollapsed} toggleSidebar={toggleSidebar}>
                  <AvailableEvents mode="past" pageTitle="Past Events Archive" />
                </MainLayout>
              } />

              <Route path="/events/:eventId" element={
                <MainLayout isSidebarCollapsed={isSidebarCollapsed} toggleSidebar={toggleSidebar}>
                  <EventDetailPage />
                </MainLayout>
              } />

              {/* Ticket Economy Hub — nested marketplace (legacy flat routes below stay compatible) */}
              <Route path="/marketplace" element={
                <MainLayout isSidebarCollapsed={isSidebarCollapsed} toggleSidebar={toggleSidebar}>
                  <MarketplaceLayout />
                </MainLayout>
              }>
                <Route index element={<MarketplaceHub />} />
                <Route path="browse" element={<BrowseListings showSegmentChooser />} />
                <Route path="browse/official" element={<BrowseListings forcedListingType="official" />} />
                <Route path="browse/official/event/:eventId" element={<BrowseListings forcedListingType="official" />} />
                <Route path="browse/resale" element={<BrowseListings forcedListingType="resale" />} />
                <Route path="browse/resale/event/:eventId" element={<BrowseListings forcedListingType="resale" />} />
                <Route path="browse/memories" element={<BrowseListings pastMemoriesMode />} />
                <Route path="browse/memories/event/:eventId" element={<BrowseListings pastMemoriesMode />} />
                <Route path="listings" element={<Navigate to="/marketplace/browse" replace />} />
                <Route path="events" element={
                  <AvailableEvents
                    eventDetailBasePath="/marketplace/event"
                    pageTitle="Discover events"
                    pageSubtitle="Browse drops, venues, and resale in one connected flow."
                    mode="chooser"
                  />
                } />
                <Route path="events/upcoming" element={
                  <AvailableEvents
                    eventDetailBasePath="/marketplace/event"
                    pageTitle="Discover events · Upcoming / Ongoing"
                    pageSubtitle="Browse drops, venues, and resale in one connected flow."
                    mode="upcoming"
                  />
                } />
                <Route path="events/past" element={
                  <AvailableEvents
                    eventDetailBasePath="/marketplace/event"
                    pageTitle="Discover events · Past Archive"
                    pageSubtitle="Browse drops, venues, and resale in one connected flow."
                    mode="past"
                  />
                } />
                <Route path="event/:eventId" element={<EventDetailPage />} />
                <Route path="sell" element={<SellTickets mode="chooser" />} />
                <Route path="sell/upcoming" element={<SellTickets mode="upcoming" />} />
                <Route path="sell/past" element={<SellTickets mode="past" />} />
                <Route path="sell/event/:eventId" element={<SellTickets mode="event" />} />
                <Route path="my-listings" element={<BrowseListings myListingsOnly />} />
                <Route path="my-listings/event/:eventId" element={<BrowseListings myListingsOnly />} />
                <Route path="activity" element={<MarketplaceActivity />} />
                <Route path="analytics" element={<Navigate to="/analytics" replace />} />
              </Route>

<Route path="/apply-organizer" element={
  <MainLayout isSidebarCollapsed={isSidebarCollapsed} toggleSidebar={toggleSidebar}>
    <OrganizerApplication />
  </MainLayout>
} />
              {/* ── Organizer+ only ─────────────────────────────── */}
              <Route path="/organizer" element={
                <MainLayout isSidebarCollapsed={isSidebarCollapsed} toggleSidebar={toggleSidebar}>
                  <RoleRoute allowedRoles={['organizer', 'admin']}>
                    <EventManagement />
                  </RoleRoute>
                </MainLayout>
              } />

              <Route path="/organizer/events" element={
                <MainLayout isSidebarCollapsed={isSidebarCollapsed} toggleSidebar={toggleSidebar}>
                  <RoleRoute allowedRoles={['organizer', 'admin']}>
                    <MyEvents mode="chooser" />
                  </RoleRoute>
                </MainLayout>
              } />

              <Route path="/organizer/events/upcoming" element={
                <MainLayout isSidebarCollapsed={isSidebarCollapsed} toggleSidebar={toggleSidebar}>
                  <RoleRoute allowedRoles={['organizer', 'admin']}>
                    <MyEvents mode="upcoming" />
                  </RoleRoute>
                </MainLayout>
              } />

              <Route path="/organizer/events/past" element={
                <MainLayout isSidebarCollapsed={isSidebarCollapsed} toggleSidebar={toggleSidebar}>
                  <RoleRoute allowedRoles={['organizer', 'admin']}>
                    <MyEvents mode="past" />
                  </RoleRoute>
                </MainLayout>
              } />

              <Route path="/organizer/manage" element={
                <MainLayout isSidebarCollapsed={isSidebarCollapsed} toggleSidebar={toggleSidebar}>
                  <RoleRoute allowedRoles={['organizer', 'admin']}>
                    <EventManagement />
                  </RoleRoute>
                </MainLayout>
              } />

              {/* Back-compat alias → nested /marketplace/sell */}
              <Route path="/sell-ticket" element={<Navigate to="/marketplace/sell" replace />} />

              <Route path="/analytics" element={
                <MainLayout isSidebarCollapsed={isSidebarCollapsed} toggleSidebar={toggleSidebar}>
                  <RoleRoute allowedRoles={['organizer', 'admin']}>
                    <AnalyticsDashboard />
                  </RoleRoute>
                </MainLayout>
              } />

              {/* ── Admin only ───────────────────────────────────── */}
              <Route path="/admin" element={
                <MainLayout isSidebarCollapsed={isSidebarCollapsed} toggleSidebar={toggleSidebar}>
                  <RoleRoute allowedRoles={['admin']}>
                    <AdminDashboard />
                  </RoleRoute>
                </MainLayout>
              } />

            </Route>

            {/* ── 404 ─────────────────────────────────────────── */}
            <Route path="*" element={
              <div className="not-found" style={{ textAlign: 'center', padding: '4rem' }}>
                <h1>404 — Page Not Found</h1>
                <p>Return to <a href="/connect">Home</a></p>
              </div>
            } />

          </Routes>
        </div>
      </AuthProvider>
    </Router>
  );
}

const MainLayout = ({ children, isSidebarCollapsed, toggleSidebar }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const isMarketplaceRoute = location.pathname.startsWith('/marketplace');
  const fallbackPath = location.pathname.startsWith('/marketplace') ? '/marketplace' : '/dashboard';

  return (
    <>
      <ProfessionalSidebar isCollapsed={isSidebarCollapsed} onToggleCollapse={toggleSidebar} />
      <div className="app-content">
        <ProfessionalNavbar />
        <main className="main-content">
          <div className="container">
            {!isMarketplaceRoute && (
              <div style={{ marginBottom: 12 }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => navigateToPrevious(navigate, fallbackPath)}
                >
                  Back
                </button>
              </div>
            )}
            {children}
          </div>
        </main>
        <ProfessionalFooter />
      </div>
    </>
  );
};

export default App;















// // ============================================================
// // BlockPass App.jsx — Fixed Router
// //
// // FIX (ISSUE-04): Removed duplicate /organizer and /marketplace
// // route declarations. The original file had inline-added routes
// // followed by the original routes for the same paths. React
// // Router uses the FIRST match, so OrganizerDashboard and the
// // old Marketplace component were unreachable (dead code).
// //
// // Canonical route map after fix:
// //   /connect              → WalletConnect        (public)
// //   /dashboard            → Dashboard            (protected)
// //   /tickets              → MyTickets            (protected)
// //   /events               → AvailableEvents      (protected)
// //   /organizer            → EventManagement      (protected)
// //   /organizer/events     → MyEvents             (protected)
// //   /organizer/manage     → EventManagement      (protected, alias)
// //   /marketplace          → BrowseListings       (protected, alias)
// //   /marketplace/browse   → BrowseListings       (protected)
// //   /marketplace/sell     → SellTickets          (protected)
// //
// // OrganizerDashboard is now only used as a sub-section inside
// // EventManagement (it was a legacy component — all its
// // functionality lives in EventManagement now).
// // ============================================================

// import React, { useState, useEffect } from 'react';
// import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
// import { motion } from 'framer-motion';
// import { AuthProvider } from './contexts/AuthContext';
// import ProtectedRoute from './components/ProtectedRoute';
// import ProfessionalSidebar from './components/ProfessionalSidebar';
// import ProfessionalNavbar from './components/ProfessionalNavbar';
// import ProfessionalFooter from './components/ProfessionalFooter';
// import WalletConnect from './components/WalletConnect';
// import Dashboard from './components/Dashboard';
// import MyTickets from './components/MyTickets';
// import AvailableEvents from './components/AvailableEvents';
// import MyEvents from './components/MyEvents';
// import EventManagement from './components/EventManagement';
// import BrowseListings from './components/BrowseListings';
// import SellTickets from './components/SellTickets';
// import './App.css';

// function App() {
//   const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

//   useEffect(() => {
//     const checkScreenSize = () => {
//       if (window.innerWidth <= 768) setIsSidebarCollapsed(true);
//     };
//     checkScreenSize();
//     window.addEventListener('resize', checkScreenSize);
//     return () => window.removeEventListener('resize', checkScreenSize);
//   }, []);

//   const toggleSidebar = () => setIsSidebarCollapsed(prev => !prev);

//   return (
//     <Router>
//       <AuthProvider>
//         <div className="app">
//           <Routes>

//             {/* ── Public ─────────────────────────────────────── */}
//             <Route
//               path="/connect"
//               element={
//                 <div className="auth-page">
//                   <motion.div
//                     initial={{ opacity: 0, y: 20 }}
//                     animate={{ opacity: 1, y: 0 }}
//                     transition={{ duration: 0.5 }}
//                     className="auth-container"
//                   >
//                     <WalletConnect />
//                   </motion.div>
//                 </div>
//               }
//             />

//             {/* Root redirect */}
//             <Route path="/" element={<Navigate to="/connect" replace />} />

//             {/* ── Protected ───────────────────────────────────── */}
//             <Route element={<ProtectedRoute />}>

//               <Route path="/dashboard" element={
//                 <MainLayout isSidebarCollapsed={isSidebarCollapsed} toggleSidebar={toggleSidebar}>
//                   <Dashboard />
//                 </MainLayout>
//               } />

//               <Route path="/tickets" element={
//                 <MainLayout isSidebarCollapsed={isSidebarCollapsed} toggleSidebar={toggleSidebar}>
//                   <MyTickets />
//                 </MainLayout>
//               } />

//               <Route path="/events" element={
//                 <MainLayout isSidebarCollapsed={isSidebarCollapsed} toggleSidebar={toggleSidebar}>
//                   <AvailableEvents />
//                 </MainLayout>
//               } />

//               {/*
//                 /organizer — primary event management hub.
//                 FIX: Was declared TWICE (EventManagement then OrganizerDashboard).
//                      React Router matched EventManagement first so OrganizerDashboard
//                      was never rendered. Removed the duplicate. EventManagement is
//                      the correct component — it covers create, mint, and analytics.
//               */}
//               <Route path="/organizer" element={
//                 <MainLayout isSidebarCollapsed={isSidebarCollapsed} toggleSidebar={toggleSidebar}>
//                   <EventManagement />
//                 </MainLayout>
//               } />

//               {/* /organizer/events — organizer's own event list */}
//               <Route path="/organizer/events" element={
//                 <MainLayout isSidebarCollapsed={isSidebarCollapsed} toggleSidebar={toggleSidebar}>
//                   <MyEvents />
//                 </MainLayout>
//               } />

//               {/* /organizer/manage — alias for EventManagement (used by sidebar) */}
//               <Route path="/organizer/manage" element={
//                 <MainLayout isSidebarCollapsed={isSidebarCollapsed} toggleSidebar={toggleSidebar}>
//                   <EventManagement />
//                 </MainLayout>
//               } />

//               {/*
//                 /marketplace and /marketplace/browse both show BrowseListings.
//                 FIX: /marketplace was declared TWICE (BrowseListings then Marketplace).
//                      Removed the old Marketplace component route — BrowseListings is
//                      the correct component.
//               */}
//               <Route path="/marketplace" element={
//                 <MainLayout isSidebarCollapsed={isSidebarCollapsed} toggleSidebar={toggleSidebar}>
//                   <BrowseListings />
//                 </MainLayout>
//               } />

//               <Route path="/marketplace/browse" element={
//                 <MainLayout isSidebarCollapsed={isSidebarCollapsed} toggleSidebar={toggleSidebar}>
//                   <BrowseListings />
//                 </MainLayout>
//               } />

//               <Route path="/marketplace/sell" element={
//                 <MainLayout isSidebarCollapsed={isSidebarCollapsed} toggleSidebar={toggleSidebar}>
//                   <SellTickets />
//                 </MainLayout>
//               } />

//             </Route>

//             {/* ── 404 ─────────────────────────────────────────── */}
//             <Route path="*" element={
//               <div className="not-found" style={{ textAlign: 'center', padding: '4rem' }}>
//                 <h1>404 — Page Not Found</h1>
//                 <p>Return to <a href="/connect">Home</a></p>
//               </div>
//             } />

//           </Routes>
//         </div>
//       </AuthProvider>
//     </Router>
//   );
// }

// // ── MainLayout ────────────────────────────────────────────────
// // Wraps authenticated pages with sidebar, navbar, and footer.
// const MainLayout = ({ children, isSidebarCollapsed, toggleSidebar }) => (
//   <>
//     <ProfessionalSidebar
//       isCollapsed={isSidebarCollapsed}
//       onToggleCollapse={toggleSidebar}
//     />
//     <div className="app-content">
//       <ProfessionalNavbar />
//       <main className="main-content">
//         <div className="container">
//           {children}
//         </div>
//       </main>
//       <ProfessionalFooter />
//     </div>
//   </>
// );

// export default App;