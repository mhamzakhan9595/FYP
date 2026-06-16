// ============================================================
// WalletConnect.jsx
//
// FIX: Session persistence — each user is redirected to their
// own role-appropriate default page after login, never to the
// page a previous user was viewing.
// ============================================================

import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import AnimatedWalletSignIn from './ui/animated-sign-in';

/** Role → default landing page mapping */
const DEFAULT_ROUTE_FOR_ROLE = {
  admin:     '/admin',
  organizer: '/organizer',
  validator: '/validator',
  user:      '/dashboard',
};

const WalletConnect = () => {
  const { login, loading, backendStatus } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');

  const connectWallet = async () => {
    try {
      setError('');
      const result = await login();

      if (result.success) {
        // Always send the user to their own role-specific home page.
        // Do NOT restore the previous user's "from" path — that is
        // exactly how cross-user session bleed happens.
        const role = result.user?.role || 'user';
        const destination = DEFAULT_ROUTE_FOR_ROLE[role] || '/dashboard';
        navigate(destination, { replace: true });
      } else {
        setError(result.error || 'Authentication failed');
      }
    } catch (err) {
      console.error('Wallet connection error:', err);
      setError(err.message || 'Failed to connect wallet. Please try again.');
    }
  };

  const networkLabel =
    import.meta.env.DEV === true
      ? 'Local dev: use the network your environment expects (switch in MetaMask if asked)'
      : 'Use the network your wallet prompts for';

  return (
    <AnimatedWalletSignIn
      title="BlockPass Wallet Login"
      subtitle="Connect your wallet to continue to your dashboard"
      connectLabel="Connect MetaMask Wallet"
      connectingLabel="Connecting wallet..."
      onConnect={connectWallet}
      loading={loading}
      hasWallet={Boolean(window.ethereum)}
      backendStatus={backendStatus}
      error={error}
      walletName="MetaMask"
      networkLabel={networkLabel}
    />
  );
};

export default WalletConnect;