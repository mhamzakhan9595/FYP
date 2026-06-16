// App.jsx — UPDATED
// Changes: added /admin route (admin only), wrapped organizer/sell routes with RoleRoute,
//          imported AdminDashboard.
import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useParams } from 'react-router-dom';
import { motion }            from 'framer-motion';
import { AuthProvider }      from './contexts/AuthContext';
import { ToastProvider }     from './contexts/ToastContext.jsx';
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
import OrganizerApplication from './components/OrganizerApplication';
import RefundCenter from './components/RefundCenter.jsx';
import ValidatorDashboard from './components/ValidatorDashboard';
import ValidatorScanPanel from './components/ValidatorScanPanel';
import './App.css';
import './Validator.css';

function LegacyEventDetailRedirect() {
  const { eventId } = useParams();
  return <Navigate to={`/marketplace/event/${eventId}`} replace />;
}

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
        <ToastProvider>
        <div className="app bp-app-shell">
          <Routes>

            {/* ── Public ───────────────────────────────────────── */}
            <Route path="/connect" element={<WalletConnect />} />

            <Route path="/" element={<Navigate to="/marketplace/events" replace />} />

            {/* Legacy /events URLs → canonical marketplace discovery (bookmarks still work) */}
            <Route path="/events" element={<Navigate to="/marketplace/events" replace />} />
            <Route path="/events/upcoming" element={<Navigate to="/marketplace/events/upcoming" replace />} />
            <Route path="/events/past" element={<Navigate to="/marketplace/events/past" replace />} />
            <Route path="/events/:eventId" element={<LegacyEventDetailRedirect />} />

            {/* Ticket Economy Hub — nested marketplace (legacy flat routes below stay compatible) */}
            <Route path="/marketplace" element={
              <MainLayout isSidebarCollapsed={isSidebarCollapsed} toggleSidebar={toggleSidebar}>
                <MarketplaceLayout />
              </MainLayout>
            }>
              <Route index element={<MarketplaceHub />} />
              <Route path="browse" element={<Navigate to="/marketplace/browse/official" replace />} />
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
                  pageSubtitle={null}
                  mode="all"
                />
              } />
              <Route path="events/timeline" element={
                <AvailableEvents
                  eventDetailBasePath="/marketplace/event"
                  pageTitle="Discover events · Timeline"
                  pageSubtitle="Jump to upcoming or past listings (classic picker)."
                  mode="chooser"
                />
              } />
              <Route path="events/upcoming" element={
                <AvailableEvents
                  eventDetailBasePath="/marketplace/event"
                  pageTitle="Discover events · Upcoming / Ongoing"
                  pageSubtitle={null}
                  mode="upcoming"
                />
              } />
              <Route path="events/past" element={
                <AvailableEvents
                  eventDetailBasePath="/marketplace/event"
                  pageTitle="Discover events · Past Archive"
                  pageSubtitle={null}
                  mode="past"
                />
              } />
              <Route path="event/:eventId" element={<EventDetailPage />} />

              {/* Protected marketplace routes */}
              <Route element={<ProtectedRoute />}>
                <Route path="sell" element={<SellTickets mode="all" />} />
                <Route path="sell/timeline" element={<SellTickets mode="chooser" />} />
                <Route path="sell/upcoming" element={<SellTickets mode="upcoming" />} />
                <Route path="sell/past" element={<SellTickets mode="past" />} />
                <Route path="sell/event/:eventId" element={<SellTickets mode="event" />} />
                <Route path="my-listings" element={<BrowseListings myListingsOnly />} />
                <Route path="my-listings/event/:eventId" element={<BrowseListings myListingsOnly />} />
              </Route>

              <Route path="activity" element={<MarketplaceActivity />} />
              <Route path="analytics" element={<Navigate to="/analytics" replace />} />
            </Route>

            {/* ── Protected (any authenticated user) ───────────── */}
            <Route element={<ProtectedRoute />}>

              <Route path="/dashboard" element={
                <MainLayout isSidebarCollapsed={isSidebarCollapsed} toggleSidebar={toggleSidebar}>
                  <Dashboard />
                </MainLayout>
              } />

              <Route path="/tickets" element={
                <MainLayout isSidebarCollapsed={isSidebarCollapsed} toggleSidebar={toggleSidebar}>
                  <MyTickets mode="all" />
                </MainLayout>
              } />
              <Route path="/tickets/timeline" element={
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

              <Route path="/refunds" element={
                <MainLayout isSidebarCollapsed={isSidebarCollapsed} toggleSidebar={toggleSidebar}>
                  <RefundCenter />
                </MainLayout>
              } />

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
                    <MyEvents mode="all" />
                  </RoleRoute>
                </MainLayout>
              } />
              <Route path="/organizer/events/timeline" element={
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

              {/* ── Validator ────────────────────────────────────── */}
              <Route path="/validator" element={
                <MainLayout isSidebarCollapsed={isSidebarCollapsed} toggleSidebar={toggleSidebar}>
                  <ValidatorDashboard />
                </MainLayout>
              } />
              <Route path="/validator/event/:eventId" element={
                <MainLayout isSidebarCollapsed={isSidebarCollapsed} toggleSidebar={toggleSidebar}>
                  <ValidatorScanPanel />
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
        </ToastProvider>
      </AuthProvider>
    </Router>
  );
}

const MainLayout = ({ children, isSidebarCollapsed, toggleSidebar }) => (
  <>
    <ProfessionalSidebar isCollapsed={isSidebarCollapsed} onToggleCollapse={toggleSidebar} />
    <div className="app-content">
      <ProfessionalNavbar />
      <main className="main-content">
        <div className="container">{children}</div>
      </main>
      <ProfessionalFooter />
    </div>
  </>
);

export default App;



