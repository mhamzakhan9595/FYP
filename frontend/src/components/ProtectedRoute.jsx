import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

const ProtectedRoute = () => {
  const { isAuthenticated, loading, backendStatus } = useAuth();
  const location = useLocation();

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

  if (!backendStatus) {
    return (
      <div className="backend-error">
        <h2>Backend Unavailable</h2>
        <p>Please make sure the backend server is running on port 3001</p>
        <button onClick={() => window.location.reload()}>
          Retry
        </button>
      </div>
    );
  }

  if (!isAuthenticated) {
    const fromPath = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/connect?from=${fromPath}`} replace />;
  }

  return <Outlet />;
};

export default ProtectedRoute;