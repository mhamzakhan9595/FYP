import React, { createContext, useState, useContext, useEffect, useCallback } from 'react';
import blockchainService from '../services/blockchain.js';
import apiClient from '../services/api.js';

const AuthContext = createContext({});

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const [backendStatus, setBackendStatus] = useState(false);

    // Check backend health
    useEffect(() => {
        const checkBackend = async () => {
            try {
                await apiClient.get('/health');
                setBackendStatus(true);
            } catch { setBackendStatus(false); }
        };
        checkBackend();
        initializeAuth();

        if (window.ethereum) {
            const onAccount = () => { logout(); };
            const onChain   = () => { logout(); };
            window.ethereum.on('accountsChanged', onAccount);
            window.ethereum.on('chainChanged',    onChain);
            return () => {
                window.ethereum.removeListener('accountsChanged', onAccount);
                window.ethereum.removeListener('chainChanged',    onChain);
            };
        }
    }, []);

    const initializeAuth = async () => {
        try {
            const token  = localStorage.getItem('token');
            const wallet = localStorage.getItem('wallet');
            if (!token || !wallet) { setLoading(false); return; }

            // Server-side role + superAdmin verification
            const me = await apiClient.get('/auth/me');
            setUser({
                wallet: me.wallet,
                token,
                role: me.role,
                isSuperAdmin: me.isSuperAdmin || false,
            });
        } catch {
            logout();
        } finally {
            setLoading(false);
        }
    };

    const login = async () => {
        try {
            setLoading(true);
            const r = await blockchainService.connect();
            if (!r?.account || !r?.role) throw new Error('Auth response missing fields');

            // After blockchain auth, verify with backend to get isSuperAdmin
            const me = await apiClient.get('/auth/me');

            const userData = {
                wallet: r.account,
                token: r.token,
                role: r.role,
                isSuperAdmin: me.isSuperAdmin || false,
            };
            setUser(userData);
            return { success: true, user: userData };
        } catch (e) {
            return { success: false, error: e.message };
        } finally {
            setLoading(false);
        }
    };

    /**
     * Clears all session data and redirects to /connect.
     * Always redirecting (not just on "explicit" logout) prevents the next
     * logged-in user from inheriting the previous user's active route.
     */
    const logout = () => {
        blockchainService.logout();
        // Wipe every auth artifact so the next user starts completely fresh
        localStorage.removeItem('token');
        localStorage.removeItem('wallet');
        localStorage.removeItem('role');
        setUser(null);
        // Hard redirect — clears React Router history so the next login
        // cannot navigate "back" to the previous user's protected page.
        window.location.href = '/connect';
    };

    return (
        <AuthContext.Provider value={{
            user,
            loading,
            backendStatus,
            login,
            logout,
            isAuthenticated: !!user,
            userRole: user?.role || null,
            isAdmin: user?.role === 'admin',
            isSuperAdmin: user?.isSuperAdmin || false,
            isOrganizer: ['organizer', 'admin'].includes(user?.role),
            isRegularUser: user?.role === 'user',
        }}>
            {children}
        </AuthContext.Provider>
    );
};

