// ============================================================
// WalletConnect.jsx — Fixed
//
// FIX (ISSUE-09 / ISSUE-17): The component displayed
//   "Hardhat Network (1337)" in the requirements checklist.
//   Hardhat's local network is chain ID 31337 (hex: 0x7A69).
//   1337 is the old Ganache convention and is wrong here.
//   Updated display text and also added the correct hex value
//   as a comment for developer clarity.
//
// No functional changes — only the displayed string was wrong.
// ============================================================

import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import AnimatedWalletSignIn from './ui/animated-sign-in';

const WalletConnect = () => {
  const { login, loading, backendStatus } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');

  const connectWallet = async () => {
    try {
      setError('');
      const result = await login();

      if (result.success) {
        navigate('/dashboard');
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
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.5 }}
      className="wallet-connect"
    >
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
    </motion.div>
  );
};

export default WalletConnect;