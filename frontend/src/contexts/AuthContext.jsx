// contexts/AuthContext.jsx — UPDATED
// Changes: exposes userRole, reads role from localStorage after login.
import React, { createContext, useState, useContext, useEffect, useMemo } from 'react';
import blockchainService from '../services/blockchain.js';
import { checkHealth }   from '../services/api.js';

const AuthContext = createContext({});
export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
  const [user,          setUser]          = useState(null);
  const [loading,       setLoading]       = useState(true);
  const [backendStatus, setBackendStatus] = useState(false);

  useEffect(() => {
    initializeAuth();
    checkBackendHealth();
  }, []);

  const checkBackendHealth = async () => {
    try {
      await checkHealth();
      setBackendStatus(true);
    } catch {
      setBackendStatus(false);
    }
  };
  const initializeAuth = async () => {
  try {
    const token = localStorage.getItem('token');
    const wallet = localStorage.getItem('wallet');

    if (!token || !wallet) {
      return;
    }

    let payload;
    try {
      payload = JSON.parse(atob(token.split('.')[1]));
    } catch {
      throw new Error('Invalid token');
    }

    setUser({
      wallet,
      token,
      role: payload.role,
    });
  } catch (error) {
    console.error('Auth initialization error:', error);
    logout();
  } finally {
    setLoading(false);
  }
};
// const initializeAuth = async () => {
//   try {
//     const token = localStorage.getItem('token');
//     const wallet = localStorage.getItem('wallet');

//     if (token && wallet) {
//       const payload = JSON.parse(atob(token.split('.')[1]));

//       setUser({
//         wallet,
//         token,
//         role: payload.role,
//       });
//     }
//   } catch (error) {
//     console.error('Auth initialization error:', error);
//     logout();
//   } finally {
//     setLoading(false);
//   }
// };
  // const initializeAuth = async () => {
  //   try {
  //     const token  = localStorage.getItem('token');
  //     const wallet = localStorage.getItem('wallet');
  //     const role   = localStorage.getItem('role') || 'user'; // NEW

  //     if (token && wallet) {
  //       setUser({ wallet, token, role }); // NEW: include role
  //     }
  //   } catch (error) {
  //     console.error('Auth initialization error:', error);
  //     logout();
  //   } finally {
  //     setLoading(false);
  //   }
  // };

  // const login = async () => {
  //   try {
  //     setLoading(true);
  //     const authResult = await blockchainService.connect();

  //     if (authResult && authResult.account) {
  //       const userData = {
  //         wallet:    authResult.account,
  //         token:     authResult.token,
  //         role:      authResult.role || 'user', // NEW — backend returns role
  //         expiresIn: authResult.expiresIn,
  //       };

  //       // NEW: persist role
  //       localStorage.setItem('role', userData.role);

  //       setUser(userData);
  //       return { success: true, user: userData };
  //     }
  //     throw new Error('Authentication failed');
  //   } catch (error) {
  //     console.error('Login error:', error);
  //     return { success: false, error: error.message };
  //   } finally {
  //     setLoading(false);
  //   }
  // };
const login = async () => {
  try {
    setLoading(true);

    const authResult = await blockchainService.connect();

    if (!authResult || !authResult.account) {
      throw new Error('Authentication failed');
    }

    if (!authResult.role) {
      throw new Error('Authentication response missing role');
    }

    const userData = {
      wallet: authResult.account,
      token: authResult.token,
      role: authResult.role,
      expiresIn: authResult.expiresIn,
    };

   // localStorage.setItem('role', userData.role);

    setUser(userData);

    return {
      success: true,
      user: userData,
    };
  } catch (error) {
    console.error('Login error:', error);

    return {
      success: false,
      error: error.message,
    };
  } finally {
    setLoading(false);
  }
};


  const logout = () => {
    blockchainService.logout();
    //localStorage.removeItem('role'); // NEW
    setUser(null);
  };

  // NEW: convenience role checks
  const userRole      = user?.role || null;
  const isAdmin       = userRole === 'admin';
  const isOrganizer   = userRole === 'organizer' || userRole === 'admin';
  const isRegularUser = userRole === 'user';

  const value = {
    user,
    loading,
    backendStatus,
    login,
    logout,
    isAuthenticated: !!user,
    // NEW exports:
    userRole,
    isAdmin,
    isOrganizer,
    isRegularUser,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};












// import React, { createContext, useState, useContext, useEffect } from 'react';
// import blockchainService from '../services/blockchain.js';
// import { checkHealth } from '../services/api.js';

// const AuthContext = createContext({});

// export const useAuth = () => useContext(AuthContext);

// export const AuthProvider = ({ children }) => {
//   const [user, setUser] = useState(null);
//   const [loading, setLoading] = useState(true);
//   const [backendStatus, setBackendStatus] = useState(false);

//   useEffect(() => {
//     initializeAuth();
//     checkBackendHealth();
//   }, []);

//   const checkBackendHealth = async () => {
//     try {
//       await checkHealth();
//       setBackendStatus(true);
//     } catch (error) {
//       console.error('Backend is not responding:', error);
//       setBackendStatus(false);
//     }
//   };

//   const initializeAuth = async () => {
//     try {
//       const token = localStorage.getItem('token');
//       const wallet = localStorage.getItem('wallet');
      
//       if (token && wallet) {
//         // Verify token is still valid
//         setUser({ wallet, token });
//       }
//     } catch (error) {
//       console.error('Auth initialization error:', error);
//       logout();
//     } finally {
//       setLoading(false);
//     }
//   };

//   const login = async () => {
//     try {
//       setLoading(true);
      
//       // Connect wallet and authenticate with backend
//       const authResult = await blockchainService.connect();
      
//       if (authResult && authResult.account) {
//         const userData = {
//           wallet: authResult.account,
//           token: authResult.token,
//           expiresIn: authResult.expiresIn
//         };
        
//         setUser(userData);
//         return { success: true, user: userData };
//       }
      
//       throw new Error('Authentication failed');
//     } catch (error) {
//       console.error('Login error:', error);
//       return { success: false, error: error.message };
//     } finally {
//       setLoading(false);
//     }
//   };

//   const logout = () => {
//     blockchainService.logout();
//     setUser(null);
//   };

//   const value = {
//     user,
//     loading,
//     backendStatus,
//     login,
//     logout,
//     isAuthenticated: !!user
//   };

//   return (
//     <AuthContext.Provider value={value}>
//       {children}
//     </AuthContext.Provider>
//   );
// };