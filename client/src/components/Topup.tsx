import React, { useState, useEffect } from 'react';
import { useWallet } from '../contexts/WalletContext';
import { api } from '../services/api';
import './Topup.css';

interface Package {
  id: string;
  name: string;
  price: number;
  description: string;
}

interface TopupProps {
  onTopupSuccess?: () => void;
}

export function Topup({ onTopupSuccess }: TopupProps) {
  const { walletClient } = useWallet();
  const [packages, setPackages] = useState<Package[]>([]);
  const [balance, setBalance] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingBalance, setLoadingBalance] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    loadPackages();
    if (walletClient?.account) {
      loadBalance();
    }
  }, [walletClient]);

  const loadPackages = async () => {
    try {
      const response = await api.getTopupPackages();
      if (response.success) {
        setPackages(response.packages);
      }
    } catch (err) {
      console.error('Failed to load topup packages:', err);
    }
  };

  const loadBalance = async () => {
    if (!walletClient?.account) return;
    
    setLoadingBalance(true);
    try {
      const response = await api.getBalance(walletClient.account.address);
      if (response.success) {
        setBalance(response.balance);
      }
    } catch (err) {
      console.error('Failed to load balance:', err);
    } finally {
      setLoadingBalance(false);
    }
  };

  const handleTopup = async (packageId: string, packageName: string, price: number) => {
    if (!walletClient?.account) {
      setError('Please connect your wallet first');
      return;
    }

    setLoading(true);
    setError(null);
    setSuccess(null);

    try {
      const result = await api.topupBalance(packageId);
      
      // Check if response is from GET endpoint (info only, not actual topup)
      if (result.isInfoRequest || (result.success === false && result.message?.includes("GET request"))) {
        setError(`❌ Payment processed but balance not added. This appears to be an info request, not a topup. Please try again or contact support.`);
        setLoading(false);
        return;
      }
      
      if (result.success && result.newBalance !== undefined) {
        setSuccess(`✅ Top up successful! New balance: $${result.newBalance.toFixed(6)}`);
        setBalance(result.newBalance);
        if (onTopupSuccess) {
          onTopupSuccess();
        }
        // Reload balance after a short delay to ensure sync
        setTimeout(() => {
          loadBalance();
        }, 1000);
        setLoading(false);
      } else {
        setError(`❌ Top up failed: ${result.message || 'Unknown error'}`);
        setLoading(false);
      }
    } catch (err: any) {
      console.error('Topup error:', err);
      
      // 402 Payment Required is expected - x402 interceptor will handle payment
      // After payment, x402 will automatically retry the request
      if (err.response?.status === 402) {
        // Clear any previous errors
        setError(null);
        setSuccess(null);
        // Show loading message while x402 handles payment
        console.log('💳 Payment required - x402 will handle payment UI');
        // Keep loading state - x402 interceptor will retry after payment
        // When retry succeeds, we'll catch it in the try block above
        // If retry fails with non-402 error, we'll catch it below
        return;
      }
      
      // For other errors (network, server errors after payment, etc), show error message
      const serverError = err.response?.data;
      let errorMessage = 'Topup failed';
      
      if (serverError) {
        const mainError = serverError.error || 'Unknown error';
        const details = serverError.details || '';
        
        if (details) {
          errorMessage = `${mainError}\n\n${details}`;
        } else {
          errorMessage = mainError;
        }
      } else if (err.message) {
        errorMessage = err.message;
      }
      
      setError(`❌ ${errorMessage}`);
      setLoading(false);
    }
  };

  // Custom top up removed: all top ups must use x402 predefined packages

  if (!walletClient?.account) {
    return (
      <div className="topup-container">
        <div className="topup-notice">
          <p>Please connect your wallet to top up balance</p>
        </div>
      </div>
    );
  }

  return (
    <div className="topup-container">
      <div className="topup-header">
        <h2>Top Up Balance</h2>
        <div className="balance-card">
          <div className="balance-info">
            <span className="balance-label">Current Balance</span>
            {loadingBalance ? (
              <span className="balance-loading">Loading...</span>
            ) : (
              <span className="balance-amount">
                ${balance !== null ? balance.toFixed(6) : '0.000000'}
              </span>
            )}
          </div>
          <button 
            className="balance-refresh" 
            onClick={loadBalance}
            disabled={loadingBalance}
            title="Refresh balance"
          >
            ↻
          </button>
        </div>
      </div>

      {error && (
        <div className="topup-error">
          ⚠️ {error}
        </div>
      )}

      {success && (
        <div className="topup-success">
          {success}
        </div>
      )}

      {/* Custom Top Up Section removed - use predefined packages via x402 */}

      {/* Package Selection Section */}
      <div className="topup-packages">
        <h3 className="section-title">Predefined Packages</h3>
        <p className="section-description">
          Choose a package to add balance to your account. Balance will be deducted when you upload files.
        </p>
        
        <div className="packages-grid">
          {packages.map((pkg) => (
            <div key={pkg.id} className="package-card">
              <div className="package-header">
                <h3 className="package-name">{pkg.name}</h3>
                <div className="package-price">${pkg.price.toFixed(2)}</div>
              </div>
              <p className="package-description">{pkg.description}</p>
              <button
                className="package-button"
                onClick={() => handleTopup(pkg.id, pkg.name, pkg.price)}
                disabled={loading}
                title={loading ? 'Processing payment...' : `Top up $${pkg.price.toFixed(2)}`}
              >
                {loading ? '💳 Processing Payment...' : `Top Up $${pkg.price.toFixed(2)}`}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

