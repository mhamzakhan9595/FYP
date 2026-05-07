// components/ProfessionalSidebar.jsx — UPDATED
// Changes: menuItems now filtered by userRole. Admin gets Admin Panel link.
// Organizer gets Organizer + Sell Tickets. User gets browse-only items.
import React, { useState, useEffect } from 'react';
import { useAuth }         from '../contexts/AuthContext';
import { useNavigate, useLocation } from 'react-router-dom';
import { ticketsAPI }      from '../services/api.js';
import blockchainService   from '../services/blockchain.js';
import {
  Activity,
  BarChart3,
  CalendarDays,
  Ticket,
  ShoppingBag,
  FileText,
  Briefcase,
  ListChecks,
  Wallet,
  ShieldCheck,
  LogOut,
  ChevronRight,
  ChevronLeft,
} from 'lucide-react';
import "../AvailableEvents.css";
import "../Common.css";

const ProfessionalSidebar = ({ isCollapsed = false, onToggleCollapse }) => {
  const { user, logout, userRole } = useAuth(); // NEW: userRole
  const navigate  = useNavigate();
  const location  = useLocation();
  const [loading, setLoading] = useState(false);
  const [stats,   setStats]   = useState({ tickets: 0, balance: '0.00' });

  // ── Role-based menu items ──────────────────────────────────────────────────
  // Each item has a `roles` array. Items are shown only when userRole is in that array.
  const ALL_MENU_ITEMS = [
    { id: 'dashboard', icon: BarChart3, label: 'Dashboard', path: '/dashboard', roles: ['user', 'organizer', 'admin'] },
    { id: 'analytics', icon: Activity, label: 'Analytics', path: '/analytics', roles: ['organizer', 'admin'] },
    { id: 'events', icon: CalendarDays, label: 'Browse Events', path: '/events', roles: ['user', 'organizer', 'admin'] },
    { id: 'tickets', icon: Ticket, label: 'My Tickets', path: '/tickets', roles: ['user', 'organizer', 'admin'] },
    { id: 'marketplace', icon: ShoppingBag, label: 'Ticket Hub', path: '/marketplace', roles: ['user', 'organizer', 'admin'] },
    { id: 'apply-organizer', icon: FileText, label: 'Become Organizer', path: '/apply-organizer', roles: ['user'] },
    // Organizer+ only
    { id: 'organizer', icon: Briefcase, label: 'Organizer Hub', path: '/organizer', roles: ['organizer', 'admin'] },
    { id: 'organizer-events', icon: ListChecks, label: 'My Events', path: '/organizer/events', roles: ['organizer', 'admin'] },
    { id: 'marketplace-sell', icon: Wallet, label: 'Sell Tickets', path: '/marketplace/sell', roles: ['user', 'organizer', 'admin'] },
    { id: 'admin', icon: ShieldCheck, label: 'Admin Panel', path: '/admin', roles: ['admin'] },
  ];

  // Filter by current role
  const menuItems = ALL_MENU_ITEMS.filter(item =>
    !userRole || item.roles.includes(userRole)
  );

  useEffect(() => {
    if (user?.wallet) loadData();
  }, [user?.wallet]);

  const loadData = async () => {
    try {
      setLoading(true);
      const ticketsRes = await ticketsAPI.getOwnedTickets(user.wallet);
      const tickets    = ticketsRes.tickets || [];
      const balance    = await blockchainService.getRealBalance() || '0.00';
      setStats({ tickets: tickets.length, balance });
    } catch (error) {
      console.error('Error loading sidebar data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleNavigation = (path) => {
    navigate(path);
    if (isCollapsed && onToggleCollapse) onToggleCollapse();
  };

  const handleLogout = () => { logout(); navigate('/connect'); };
  const getActiveTab = () => {
    const exact = menuItems.find((item) => location.pathname === item.path);
    if (exact) return exact.id;
    if (menuItems.some((i) => i.id === 'marketplace') && location.pathname.startsWith('/marketplace'))
      return 'marketplace';
    return 'dashboard';
  };
  const formatAddress = (address) => address ? `${address.slice(0, 6)}...${address.slice(-4)}` : '';

  // Role badge colors
  const roleBadge = {
    admin:     { bg: '#f59e0b22', color: '#f59e0b', label: 'Admin' },
    organizer: { bg: '#10b98122', color: '#10b981', label: 'Organizer' },
    user:      { bg: '#6366f122', color: '#6366f1', label: 'User' },
  };
  const badge = roleBadge[userRole] || roleBadge.user;

  // ── Collapsed sidebar ──────────────────────────────────────────────────────
  if (isCollapsed) {
    return (
      <div style={{
        width: '80px', background: '#1e1b4b', color: 'white',
        height: '100vh', position: 'fixed', left: 0, top: 0,
        padding: '20px 0', display: 'flex', flexDirection: 'column', alignItems: 'center',
      }}>
        <div style={{ fontSize: '30px', marginBottom: '30px', cursor: 'pointer' }}
          onClick={() => navigate('/dashboard')}>
          <span className="icon-chip icon-chip--ticket icon-chip--on-dark icon-chip--lg">
            <Ticket size={18} strokeWidth={1.8} aria-hidden="true" />
          </span>
        </div>
        <div style={{ flex: 1, width: '100%' }}>
          {menuItems.map(item => (
            <button key={item.id} onClick={() => handleNavigation(item.path)} title={item.label}
              style={{
                width: '100%', padding: '15px 0',
                background: getActiveTab() === item.id ? '#6366f1' : 'transparent',
                border: 'none', color: 'white', cursor: 'pointer',
                display: 'flex', justifyContent: 'center',
              }}>
              <span className="icon-chip icon-chip--on-dark icon-chip--sm">
                <item.icon size={14} strokeWidth={1.8} aria-hidden="true" />
              </span>
            </button>
          ))}
        </div>
        <button onClick={onToggleCollapse}
          style={{ background: 'transparent', border: 'none', color: 'white', cursor: 'pointer', padding: '10px', fontSize: '20px' }}>
          <ChevronRight size={20} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>
    );
  }

  // ── Expanded sidebar ───────────────────────────────────────────────────────
  return (
    <div style={{
      width: '280px', background: '#1e1b4b', color: 'white',
      height: '100vh', position: 'fixed', left: 0, top: 0, display: 'flex', flexDirection: 'column',
    }}>
      {/* Header */}
      <div style={{ padding: '20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer' }}
            onClick={() => navigate('/dashboard')}>
            <div>
              <span className="icon-chip icon-chip--ticket icon-chip--on-dark icon-chip--lg">
                <Ticket size={18} strokeWidth={1.8} aria-hidden="true" />
              </span>
            </div>
            <div>
              <h3 style={{ margin: 0 }}>BlockPass</h3>
              <p style={{ margin: 0, fontSize: '12px', opacity: 0.8 }}>NFT Ticketing</p>
            </div>
          </div>
          <button onClick={onToggleCollapse}
            style={{ background: 'transparent', border: 'none', color: 'white', cursor: 'pointer', padding: '5px' }}>
            <ChevronLeft size={18} strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>

        {/* User Info + Role Badge */}
        {user && (
          <div style={{
            marginTop: '20px', padding: '15px',
            background: 'rgba(255,255,255,0.1)', borderRadius: '10px',
          }}>
            <div style={{ fontWeight: 'bold', fontSize: '14px' }}>{formatAddress(user.wallet)}</div>
            {/* NEW: Role badge */}
            <div style={{
              display: 'inline-block', marginTop: '6px',
              padding: '3px 10px', borderRadius: '999px',
              background: badge.bg, color: badge.color,
              fontSize: '11px', fontWeight: 700, letterSpacing: '0.05em',
            }}>
              {badge.label.toUpperCase()}
            </div>
          </div>
        )}
      </div>

      {/* Stats */}
      {!loading && user && (
        <div style={{ padding: '0 20px 20px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
          <div style={{ background: 'rgba(99,102,241,0.2)', padding: '15px', borderRadius: '10px', textAlign: 'center' }}>
            <div style={{ fontSize: '20px', fontWeight: 'bold' }}>{stats.tickets}</div>
            <div style={{ fontSize: '12px', opacity: 0.8 }}>Tickets</div>
          </div>
          <div style={{ background: 'rgba(16,185,129,0.2)', padding: '15px', borderRadius: '10px', textAlign: 'center' }}>
            <div style={{ fontSize: '14px', fontWeight: 'bold' }}>{stats.balance}</div>
            <div style={{ fontSize: '12px', opacity: 0.8 }}>ETH</div>
          </div>
        </div>
      )}

      {/* Navigation */}
      <div style={{ flex: 1, padding: '0 20px', overflowY: 'auto' }}>
        <div style={{ fontSize: '12px', opacity: 0.6, marginBottom: '10px', letterSpacing: '0.05em' }}>
          NAVIGATION
        </div>
        {menuItems.map(item => (
          <button key={item.id} onClick={() => handleNavigation(item.path)}
            style={{
              width: '100%', padding: '12px 15px',
              background: getActiveTab() === item.id ? '#6366f1' : 'transparent',
              border: 'none', color: 'white', cursor: 'pointer',
              textAlign: 'left', borderRadius: '10px', marginBottom: '4px',
              display: 'flex', alignItems: 'center', gap: '10px', fontSize: '14px',
              // NEW: Highlight admin panel differently
              outline: item.id === 'admin' && getActiveTab() !== 'admin'
                ? '1px solid rgba(245,158,11,0.3)' : 'none',
            }}>
            <span className={`icon-chip icon-chip--sm icon-chip--on-dark ${item.id === 'admin' ? 'icon-chip--admin' : item.id.includes('marketplace') ? 'icon-chip--market' : item.id === 'events' ? 'icon-chip--event' : item.id === 'tickets' ? 'icon-chip--ticket' : ''}`}>
              <item.icon size={14} strokeWidth={1.8} aria-hidden="true" />
            </span>
            {item.label}
            {/* NEW: Subtle 'Admin' label next to admin panel item */}
            {item.id === 'admin' && (
              <span style={{ marginLeft: 'auto', fontSize: '10px', color: '#f59e0b', fontWeight: 700 }}>
                ADMIN
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Footer */}
      <div style={{ padding: '20px', borderTop: '1px solid rgba(255,255,255,0.1)' }}>
        {user && (
          <button onClick={handleLogout}
            style={{
              width: '100%', padding: '12px',
              background: 'rgba(239,68,68,0.2)', border: 'none',
              color: '#ef4444', cursor: 'pointer', borderRadius: '10px',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              gap: '8px', fontSize: '14px',
            }}>
            <span className="icon-chip icon-chip--sm icon-chip--danger icon-chip--on-dark">
              <LogOut size={13} strokeWidth={1.8} aria-hidden="true" />
            </span>
            Logout
          </button>
        )}
      </div>
    </div>
  );
};

export default ProfessionalSidebar;
















// import React, { useState, useEffect } from 'react';
// import { useAuth } from '../contexts/AuthContext';
// import { useNavigate, useLocation } from 'react-router-dom';
// import { ticketsAPI, eventsAPI } from '../services/api.js';
// import blockchainService from '../services/blockchain.js';
// import "../AvailableEvents.css";
// import "../Common.css";
// const ProfessionalSidebar = ({ 
//   isCollapsed = false,
//   onToggleCollapse 
// }) => {
//   const { user, logout } = useAuth();
//   const navigate = useNavigate();
//   const location = useLocation();
//   const [loading, setLoading] = useState(false);
//   const [stats, setStats] = useState({
//     tickets: 0,
//     balance: '0.00'
//   });

//   // Menu items
//   const menuItems = [
//     { id: 'dashboard', icon: '📊', label: 'Dashboard', path: '/dashboard' },
//     { id: 'organizer', icon: '🏢', label: 'Organizer', path: '/organizer' },
//     { id: 'marketplace', icon: '🛒', label: 'Marketplace', path: '/marketplace' },
//     { id: 'events', icon: '📅', label: 'Events', path: '/events' },
//     { id: 'organizer-manage', icon: '⚙️', label: 'Event Management', path: '/organizer/manage' },
//     { id: 'tickets', icon: '🎫', label: 'My Tickets', path: '/tickets' },
//     { id: 'organizer-events', icon: '📅', label: 'My Events', path: '/organizer/events' },
    
//   ];

//   // Fetch user data
//   useEffect(() => {
//     if (user?.wallet) {
//       loadData();
//     }
//   }, [user?.wallet]);

//   const loadData = async () => {
//     try {
//       setLoading(true);
      
//       // Get tickets
//       const ticketsRes = await ticketsAPI.getOwnedTickets(user.wallet);
//       const tickets = ticketsRes.tickets || [];
      
//       // Get balance
//       const balance = await blockchainService.getRealBalance() || '0.00';
      
//       setStats({
//         tickets: tickets.length,
//         balance: balance
//       });
      
//     } catch (error) {
//       console.error('Error loading sidebar data:', error);
//     } finally {
//       setLoading(false);
//     }
//   };

//   const handleNavigation = (path) => {
//     navigate(path);
//     if (isCollapsed && onToggleCollapse) {
//       onToggleCollapse();
//     }
//   };

//   const handleLogout = () => {
//     logout();
//     navigate('/connect');
//   };

//   const getActiveTab = () => {
//     return menuItems.find(item => location.pathname === item.path)?.id || 'dashboard';
//   };

//   const formatAddress = (address) => {
//     if (!address) return '';
//     return `${address.slice(0, 6)}...${address.slice(-4)}`;
//   };

//   // If collapsed, show minimal version
//   if (isCollapsed) {
//     return (
//       <div style={{
//         width: '80px',
//         background: '#1e1b4b',
//         color: 'white',
//         height: '100vh',
//         position: 'fixed',
//         left: 0,
//         top: 0,
//         padding: '20px 0',
//         display: 'flex',
//         flexDirection: 'column',
//         alignItems: 'center'
//       }}>
//         {/* Logo */}
//         <div 
//           style={{ 
//             fontSize: '30px', 
//             marginBottom: '30px',
//             cursor: 'pointer' 
//           }}
//           onClick={() => navigate('/dashboard')}
//         >
//           🎫
//         </div>

//         {/* Menu */}
//         <div style={{ flex: 1, width: '100%' }}>
//           {menuItems.map(item => (
//             <button
//               key={item.id}
//               onClick={() => handleNavigation(item.path)}
//               style={{
//                 width: '100%',
//                 padding: '15px 0',
//                 background: getActiveTab() === item.id ? '#6366f1' : 'transparent',
//                 border: 'none',
//                 color: 'white',
//                 cursor: 'pointer',
//                 fontSize: '20px',
//                 display: 'flex',
//                 justifyContent: 'center'
//               }}
//               title={item.label}
//             >
//               {item.icon}
//             </button>
//           ))}
//         </div>

//         {/* Toggle Button */}
//         <button
//           onClick={onToggleCollapse}
//           style={{
//             background: 'transparent',
//             border: 'none',
//             color: 'white',
//             cursor: 'pointer',
//             padding: '10px',
//             fontSize: '20px'
//           }}
//         >
//           →
//         </button>
//       </div>
//     );
//   }

//   // Expanded version
//   return (
//     <div style={{
//       width: '280px',
//       background: '#1e1b4b',
//       color: 'white',
//       height: '100vh',
//       position: 'fixed',
//       left: 0,
//       top: 0,
//       display: 'flex',
//       flexDirection: 'column'
//     }}>
//       {/* Header */}
//       <div style={{ padding: '20px' }}>
//         <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
//           <div 
//             style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer' }}
//             onClick={() => navigate('/dashboard')}
//           >
//             <div style={{ fontSize: '30px' }}>🎫</div>
//             <div>
//               <h3 style={{ margin: 0 }}>BlockPass</h3>
//               <p style={{ margin: 0, fontSize: '12px', opacity: 0.8 }}>Ticketing</p>
//             </div>
//           </div>
//           <button
//             onClick={onToggleCollapse}
//             style={{
//               background: 'transparent',
//               border: 'none',
//               color: 'white',
//               cursor: 'pointer',
//               padding: '5px'
//             }}
//           >
//             ←
//           </button>
//         </div>

//         {/* User Info */}
//         {user && (
//           <div style={{ 
//             marginTop: '20px', 
//             padding: '15px', 
//             background: 'rgba(255,255,255,0.1)', 
//             borderRadius: '10px' 
//           }}>
//             <div style={{ fontWeight: 'bold', fontSize: '14px' }}>
//               {formatAddress(user.wallet)}
//             </div>
//             <div style={{ fontSize: '12px', opacity: 0.8, marginTop: '5px' }}>
//               Connected
//             </div>
//           </div>
//         )}
//       </div>

//       {/* Stats */}
//       {!loading && user && (
//         <div style={{ 
//           padding: '0 20px 20px',
//           display: 'grid',
//           gridTemplateColumns: '1fr 1fr',
//           gap: '10px'
//         }}>
//           <div style={{ 
//             background: 'rgba(99, 102, 241, 0.2)', 
//             padding: '15px', 
//             borderRadius: '10px',
//             textAlign: 'center'
//           }}>
//             <div style={{ fontSize: '20px', fontWeight: 'bold' }}>{stats.tickets}</div>
//             <div style={{ fontSize: '12px', opacity: 0.8 }}>Tickets</div>
//           </div>
         
//           </div>
        
//       )}

//       {/* Menu */}
//       <div style={{ flex: 1, padding: '0 20px' }}>
//         <div style={{ fontSize: '12px', opacity: 0.6, marginBottom: '10px' }}>NAVIGATION</div>
//         {menuItems.map(item => (
//           <button
//             key={item.id}
//             onClick={() => handleNavigation(item.path)}
//             style={{
//               width: '100%',
//               padding: '15px',
//               background: getActiveTab() === item.id ? '#6366f1' : 'transparent',
//               border: 'none',
//               color: 'white',
//               cursor: 'pointer',
//               textAlign: 'left',
//               borderRadius: '10px',
//               marginBottom: '5px',
//               display: 'flex',
//               alignItems: 'center',
//               gap: '10px',
//               fontSize: '14px'
//             }}
//           >
//             <span style={{ fontSize: '18px' }}>{item.icon}</span>
//             {item.label}
//           </button>
//         ))}
//       </div>

//       {/* Footer */}
//       <div style={{ padding: '20px', borderTop: '1px solid rgba(255,255,255,0.1)' }}>
//         {user && (
//           <>
//             <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '15px' }}>
//               <div style={{ fontSize: '20px' }}>💰</div>
//               <div>
//                 <div style={{ fontSize: '12px', opacity: 0.8 }}>Balance</div>
//                 <div style={{ fontWeight: 'bold' }}>{stats.balance} ETH</div>
//               </div>
//             </div>
            
//             <button
//               onClick={handleLogout}
//               style={{
//                 width: '100%',
//                 padding: '12px',
//                 background: 'rgba(239, 68, 68, 0.2)',
//                 border: 'none',
//                 color: '#ef4444',
//                 cursor: 'pointer',
//                 borderRadius: '10px',
//                 display: 'flex',
//                 alignItems: 'center',
//                 justifyContent: 'center',
//                 gap: '8px',
//                 fontSize: '14px'
//               }}
//             >
//               <span>🚪</span>
//               Logout
//             </button>
//           </>
//         )}
//       </div>
//     </div>
//   );
// };

// export default ProfessionalSidebar;