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
import { Ticket, AlertTriangle, XCircle, CheckCircle2 } from 'lucide-react';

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

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.5 }}
      className="wallet-connect card"
      style={{ maxWidth: '500px', margin: '50px auto', padding: '2rem', textAlign: 'center' }}
    >
      {/* Header */}
      <div style={{ marginBottom: '2rem' }}>
        <div style={{ marginBottom: '1rem' }}><Ticket size={56} strokeWidth={1.8} aria-hidden="true" /></div>
        <h1 style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>BlockPass</h1>
        <p style={{ color: '#666', fontSize: '1rem' }}>NFT Event Ticketing Platform</p>
      </div>

      {/* Backend warning */}
      {!backendStatus && (
        <div style={{
          background: '#fff3cd', border: '1px solid #ffeaa7', borderRadius: '8px',
          padding: '1rem', marginBottom: '1.5rem', color: '#856404',
        }}>
          <strong><AlertTriangle size={16} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />Backend Server Unavailable</strong>
          <p style={{ marginTop: '0.5rem', fontSize: '0.9rem' }}>
            Please make sure the backend server is running on port 3001
          </p>
        </div>
      )}

      {/* Error */}
      {error && (
        <div style={{
          background: '#f8d7da', border: '1px solid #f5c6cb', borderRadius: '8px',
          padding: '1rem', marginBottom: '1.5rem', color: '#721c24',
        }}>
          <strong><XCircle size={16} strokeWidth={1.8} style={{ marginRight: 6 }} aria-hidden="true" />Connection Error</strong>
          <p style={{ marginTop: '0.5rem' }}>{error}</p>
        </div>
      )}

      {/* Connect button */}
      <div style={{ marginBottom: '2rem' }}>
        <button
          onClick={connectWallet}
          disabled={loading || !window.ethereum || !backendStatus}
          style={{
            width: '100%', padding: '1rem', fontSize: '1.1rem',
            background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
            color: 'white', border: 'none', borderRadius: '10px',
            cursor: loading ? 'not-allowed' : 'pointer',
            opacity: loading ? 0.7 : 1,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            gap: '0.5rem', fontWeight: '600',
          }}
        >
          {loading ? (
            <>
              <div style={{
                width: '20px', height: '20px',
                border: '3px solid rgba(255,255,255,0.3)', borderTopColor: 'white',
                borderRadius: '50%', animation: 'spin 1s linear infinite',
              }} />
              Connecting...
            </>
          ) : (
            <>
              {/* MetaMask fox icon */}
              <svg width="24" height="24" viewBox="0 0 212 189">
                <path fill="#E17726" d="M105.5 0L212 189H0L105.5 0z"/>
                <path fill="#E27625" d="M105.5 0L212 189H140.5L105.5 80z"/>
                <path fill="#D5BFB2" d="M105.5 80L70.5 189H140.5L105.5 80z"/>
                <path fill="#233447" d="M70.5 189H140.5L105.5 80L70.5 189z"/>
              </svg>
              Connect MetaMask
            </>
          )}
        </button>

        {!window.ethereum && (
          <div style={{ marginTop: '1rem', padding: '1rem', background: '#f8f9fa', borderRadius: '8px' }}>
            <p style={{ marginBottom: '0.5rem', fontWeight: '600' }}>MetaMask not detected</p>
            <a
              href="https://metamask.io/download/"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'inline-block', padding: '0.5rem 1rem',
                background: '#6c757d', color: 'white',
                textDecoration: 'none', borderRadius: '5px', fontSize: '0.9rem',
              }}
            >
              Install MetaMask
            </a>
          </div>
        )}
      </div>

      {/* Requirements checklist */}
      <div style={{
        background: '#f8f9fa', borderRadius: '8px', padding: '1rem',
        fontSize: '0.9rem', color: '#666', textAlign: 'left',
      }}>
        <p style={{ fontWeight: '600', marginBottom: '0.5rem' }}>Requirements:</p>
        <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          <li style={{ display: 'flex', alignItems: 'center', marginBottom: '0.25rem' }}>
            <span style={{ marginRight: '0.5rem' }}>{window.ethereum ? <CheckCircle2 size={14} strokeWidth={1.8} aria-hidden="true" /> : <XCircle size={14} strokeWidth={1.8} aria-hidden="true" />}</span>
            MetaMask installed
          </li>
          {/* FIX (ISSUE-09/17): Was "Hardhat Network (1337)".
              Hardhat local is chain ID 31337 (0x7A69). 1337 is wrong (Ganache). */}
          <li style={{ display: 'flex', alignItems: 'center', marginBottom: '0.25rem' }}>
            <span style={{ marginRight: '0.5rem' }}><CheckCircle2 size={14} strokeWidth={1.8} aria-hidden="true" /></span>
            Hardhat Network (31337 / 0x7A69)
          </li>
          <li style={{ display: 'flex', alignItems: 'center' }}>
            <span style={{ marginRight: '0.5rem' }}>{backendStatus ? <CheckCircle2 size={14} strokeWidth={1.8} aria-hidden="true" /> : <XCircle size={14} strokeWidth={1.8} aria-hidden="true" />}</span>
            Backend server running
          </li>
        </ul>
      </div>

      {/* Footer */}
      <div style={{
        marginTop: '2rem', paddingTop: '1rem', borderTop: '1px solid #eee',
        fontSize: '0.8rem', color: '#999',
      }}>
        <p>
          By connecting your wallet, you agree to our Terms of Service and Privacy Policy.
          BlockPass uses wallet authentication for secure, non-custodial access.
        </p>
      </div>

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
      `}</style>
    </motion.div>
  );
};

export default WalletConnect;