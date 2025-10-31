import React, { useState, useRef } from 'react';
import { useWallet } from '../contexts/WalletContext';
import { api } from '../services/api';

interface FileUploadProps {
  onUploadSuccess?: (result: any) => void;
  currentBalance?: number | null;
  minBalance?: number;
  onInsufficientBalance?: () => void;
}

export function FileUpload({ 
  onUploadSuccess, 
  currentBalance = null, 
  minBalance = 0.05,
  onInsufficientBalance 
}: FileUploadProps) {
  const { walletClient } = useWallet();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [priceEstimate, setPriceEstimate] = useState<any>(null);
  const [loadingPrice, setLoadingPrice] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Check if balance is sufficient
  const isBalanceSufficient = currentBalance !== null && currentBalance >= minBalance;
  const canUpload = isBalanceSufficient && walletClient?.account && !uploading;

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedFile(file);
      setError(null);
      setUploadResult(null);
      setPriceEstimate(null);
      
      // Fetch price estimate
      setLoadingPrice(true);
      try {
        const estimate = await api.getUploadEstimate(file.size);
        if (estimate.success) {
          setPriceEstimate(estimate);
        }
      } catch (err: any) {
        console.error('Failed to get price estimate:', err);
        // Continue without price estimate
      } finally {
        setLoadingPrice(false);
      }
    }
  };

  const handleUpload = async () => {
    if (!selectedFile) {
      setError('Please select a file first');
      return;
    }

    if (!walletClient || !walletClient.account) {
      setError('Please connect your wallet first');
      return;
    }

    // Check balance before upload
    if (!isBalanceSufficient) {
      setError(`Insufficient balance. Minimum balance: $${minBalance}. Please top up first.`);
      if (onInsufficientBalance) {
        setTimeout(() => onInsufficientBalance(), 2000);
      }
      return;
    }

    setUploading(true);
    setError(null);

    try {
      // Pass expected price if we have it
      const expectedPrice = priceEstimate?.finalPrice;
      const result = await api.uploadFile(selectedFile, expectedPrice);
      setUploadResult(result);
      if (onUploadSuccess) {
        onUploadSuccess(result);
      }
    } catch (err: any) {
      console.error('Upload error:', err);
      
      // If it's a 402 Payment Required error, that's expected - x402 will handle it
      if (err.response?.status === 402) {
        setError(null); // Clear error, x402 interceptor will handle payment
        // Don't show error for 402, let x402 handle the payment flow
        return;
      }
      
      // Handle network errors
      if (!err.response) {
        // Network error (no response from server)
        const errorMessage = err.message || 'Network error';
        if (errorMessage.includes('Network') || errorMessage.includes('network') || errorMessage.includes('ECONNREFUSED') || errorMessage.includes('ERR_NETWORK')) {
          setError('Cannot connect to server. Please check if the server is running and try again.');
        } else {
          setError(`Connection error: ${errorMessage}. Please check your internet connection and server status.`);
        }
        return;
      }
      
      // For other HTTP errors, show detailed error message
      const errorDetail = err.response?.data?.error || err.message || 'Upload failed';
      if (err.response?.status === 400) {
        setError(`Upload failed: ${errorDetail}. Please check the file and try again.`);
      } else if (err.response?.status === 500) {
        setError(`Server error: ${errorDetail}. Please try again later.`);
      } else {
        setError(`Error ${err.response?.status}: ${errorDetail}`);
      }
    } finally {
      setUploading(false);
    }
  };

  const handleReset = () => {
    setSelectedFile(null);
    setUploadResult(null);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div className="file-upload-container">
      <div className="file-upload-box">
        <input
          ref={fileInputRef}
          type="file"
          id="file-input"
          onChange={handleFileSelect}
          className="file-input"
          disabled={uploading || !isBalanceSufficient}
        />
        <label 
          htmlFor="file-input" 
          className="file-input-label"
          style={{ 
            opacity: !isBalanceSufficient ? 0.5 : 1,
            cursor: !isBalanceSufficient ? 'not-allowed' : 'pointer'
          }}
        >
          {selectedFile ? selectedFile.name : 'Choose File'}
        </label>
        
        {!isBalanceSufficient && walletClient?.account && (
          <div style={{ 
            marginTop: '12px', 
            padding: '12px', 
            background: '#fff3cd', 
            border: '1px solid #ffc107', 
            borderRadius: '4px',
            fontSize: '13px',
            color: '#856404'
          }}>
            ⚠️ Insufficient balance to upload. Please top up at least $0.05 first.
          </div>
        )}

        {selectedFile && (
          <div className="file-info">
            <p className="file-name">{selectedFile.name}</p>
            <p className="file-size">
              {(selectedFile.size / 1024 / 1024).toFixed(2)} MB
            </p>
            
            {loadingPrice && (
              <p className="price-loading">Calculating price...</p>
            )}
            
            {priceEstimate && (
              <div className="price-breakdown">
                <div className="price-row">
                  <span className="price-label">File Size:</span>
                  <span className="price-value">{priceEstimate.fileSizeMB} MB</span>
                </div>
                {priceEstimate.pricingRule === "dynamic_5pct_markup" ? (
                  <>
                    <div className="price-row">
                      <span className="price-label">IRYS Price:</span>
                      <span className="price-value">${priceEstimate.irysPrice?.toFixed(6) || 'N/A'}</span>
                    </div>
                    <div className="price-row">
                      <span className="price-label">Markup:</span>
                      <span className="price-value">{priceEstimate.markupPercent || 5}%</span>
                    </div>
                    <div className="price-row" style={{ fontSize: '0.85em', opacity: 0.7 }}>
                      <span className="price-label">Pricing:</span>
                      <span className="price-value">Dynamic (IRYS price + {priceEstimate.markupPercent || 5}%)</span>
                    </div>
                  </>
                ) : priceEstimate.pricingRule === "under_1mb" ? (
                  <>
                    <div className="price-row">
                      <span className="price-label">Pricing Rule:</span>
                      <span className="price-value">File &lt; 1 MB</span>
                    </div>
                    <div className="price-row">
                      <span className="price-label">STATIC Price:</span>
                      <span className="price-value">${priceEstimate.priceUnder1MB}</span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="price-row">
                      <span className="price-label">Pricing Rule:</span>
                      <span className="price-value">File &gt;= 1 MB</span>
                    </div>
                    <div className="price-row">
                      <span className="price-label">STATIC Price:</span>
                      <span className="price-value">${priceEstimate.priceOver1MB}</span>
                    </div>
                    <div className="price-row" style={{ fontSize: '0.85em', opacity: 0.7 }}>
                      <span className="price-label">Note:</span>
                      <span className="price-value">Fixed price (not per MB)</span>
                    </div>
                  </>
                )}
                <div className="price-row price-total">
                  <span className="price-label">Total Price:</span>
                  <span className="price-value">{priceEstimate.finalPrice}</span>
                </div>
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="error-message">
            <strong>⚠️ Error:</strong> {error}
            {error.includes('Network') || error.includes('connect') ? (
              <div style={{ marginTop: '8px', fontSize: '0.9em', opacity: 0.8 }}>
                💡 Make sure the server is running at http://localhost:3001
              </div>
            ) : null}
          </div>
        )}

        {uploadResult && (
          <div className="upload-success">
            <p className="success-title">✅ Upload Successful!</p>
            <p className="transaction-id">
              Transaction ID: <a 
                href={`https://gateway.irys.xyz/${uploadResult.transactionId}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                {uploadResult.transactionId}
              </a>
            </p>
            <p className="file-url">
              <a 
                href={uploadResult.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                View File
              </a>
            </p>
          </div>
        )}

        <div className="upload-actions">
          <button
            onClick={handleUpload}
            disabled={!selectedFile || uploading || !walletClient?.account || !isBalanceSufficient}
            className="upload-button"
          >
            {uploading 
              ? 'Uploading...' 
              : priceEstimate 
                ? `Upload & Pay ${priceEstimate.finalPrice}`
                : 'Upload & Pay'
            }
          </button>
          
          {selectedFile && !uploading && (
            <button
              onClick={handleReset}
              className="reset-button"
            >
              Reset
            </button>
          )}
        </div>

        {!walletClient?.account && (
          <p className="wallet-notice">
            Connect your wallet to upload files
          </p>
        )}
      </div>
    </div>
  );
}

