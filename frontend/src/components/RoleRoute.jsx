// components/RoleRoute.jsx — NEW FILE
// Wraps routes that require a specific role.
// Usage: <RoleRoute allowedRoles={['organizer','admin']}><EventManagement /></RoleRoute>
import React from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth }  from '../contexts/AuthContext';
import { Lock } from 'lucide-react';

const RoleRoute = ({ allowedRoles, children, redirectTo = '/dashboard' }) => {
  const { isAuthenticated, userRole, loading } = useAuth();
  const navigate = useNavigate();

  if (loading) {
    return (
      <div className="loading-container">
        <div className="loading-spinner-large">
          <div className="spinner"></div>
          <p>Loading...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/connect" replace />;
  }

  if (!allowedRoles.includes(userRole)) {
    return (
      <div style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center',
        justifyContent: 'center', height: '60vh', gap: '1rem',
        textAlign: 'center', padding: '2rem',
      }}>
        <div><Lock size={56} strokeWidth={1.8} aria-hidden="true" /></div>
        <h2 style={{ color: 'var(--text-primary, #fff)', margin: 0 }}>Access Denied</h2>
        <p style={{ color: 'var(--text-secondary, #aaa)', margin: 0 }}>
          This page requires the <strong>{allowedRoles.join(' or ')}</strong> role.
          Your current role is <strong>{userRole}</strong>.
        </p>
        <button
          onClick={() => navigate(redirectTo)}
          style={{
            padding: '0.75rem 1.5rem', background: 'var(--primary, #6366f1)',
            color: 'white', border: 'none', borderRadius: '8px',
            cursor: 'pointer', fontSize: '1rem',
          }}
        >
          Open Dashboard
        </button>
      </div>
    );
  }

  return children;
};

export default RoleRoute;