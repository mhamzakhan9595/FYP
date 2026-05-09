import React, { useEffect, useState } from 'react';
import { Wallet, CircleDollarSign } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import blockchainService from '../../services/blockchain.js';

const formatAddress = (address) => (address ? `${address.slice(0, 6)}...${address.slice(-4)}` : '');

/**
 * Centralized wallet badge for marketplace shell.
 * Keeps wallet/balance UI in one place across marketplace child routes.
 */
const MarketplaceWalletInfo = () => {
  const { user } = useAuth();
  const [balance, setBalance] = useState('');

  useEffect(() => {
    let cancelled = false;

    const loadBalance = async () => {
      if (!user?.wallet) {
        setBalance('');
        return;
      }
      try {
        const next = await blockchainService.getRealBalance();
        if (!cancelled) setBalance(next || '');
      } catch {
        if (!cancelled) setBalance('');
      }
    };

    loadBalance();
    return () => {
      cancelled = true;
    };
  }, [user?.wallet]);

  if (!user?.wallet) return null;

  return (
    <div className="mp-wallet">
      <span className="mp-wallet-pill">
        <span className="mp-wallet-icon">
          <Wallet size={14} strokeWidth={1.8} aria-hidden="true" />
        </span>
        <span className="mp-wallet-label">Wallet</span>
        <strong className="mp-wallet-value">{formatAddress(user.wallet)}</strong>
      </span>
      <span className="mp-wallet-pill mp-wallet-pill--balance">
        <span className="mp-wallet-icon">
          <CircleDollarSign size={14} strokeWidth={1.8} aria-hidden="true" />
        </span>
        <span className="mp-wallet-label">Balance</span>
        <strong className="mp-wallet-value">{balance || '—'} ETH</strong>
      </span>
    </div>
  );
};

export default React.memo(MarketplaceWalletInfo);

