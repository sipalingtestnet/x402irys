import React, { useState, useEffect } from 'react';
import { WalletConnect } from './components/WalletConnect';
import { FileUpload } from './components/FileUpload';
import { Topup } from './components/Topup';
import { useWallet } from './contexts/WalletContext';
import { api, updateApiClient } from './services/api';
import { getErc20Balance } from './services/erc20';
import './App.css';

function App() {
  const { walletClient } = useWallet();
  const [uploadInfo, setUploadInfo] = useState<any>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [usdcBalance, setUsdcBalance] = useState<string | null>(null);
  const [usdcSymbol, setUsdcSymbol] = useState<string>('USDC');
  const [error, setError] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState<boolean>(false);
  const [activeView, setActiveView] = useState<'upload' | 'topup' | 'uploads'>('upload');
  const [uploadedFiles, setUploadedFiles] = useState<any[]>([]);
  const [loadingUploads, setLoadingUploads] = useState<boolean>(false);

  const loadUploadedFiles = async () => {
    try {
      setLoadingUploads(true);
      const wallet = walletClient?.account?.address;
      const res = await api.getUploadedFiles(wallet);
      if (res.success) {
        setUploadedFiles(res.files || []);
      } else {
        setUploadedFiles([]);
      }
    } catch (e) {
      setUploadedFiles([]);
    } finally {
      setLoadingUploads(false);
    }
  };

  useEffect(() => {
    updateApiClient(walletClient);
    loadUploadInfo();
    if (walletClient?.account) {
      loadBalance();
      loadUsdcBalance();
    }
  }, [walletClient]);

  const loadUploadInfo = async () => {
    try {
      const info = await api.getUploadInfo();
      setUploadInfo(info);
      setError(null);
    } catch (error: any) {
      console.error('Failed to load upload info:', error);
    }
  };

  const loadBalance = async () => {
    if (!walletClient?.account) return;
    try {
      const response = await api.getBalance(walletClient.account.address);
      if (response.success) {
        setBalance(response.balance);
      }
    } catch (error: any) {
      console.error('Failed to load balance:', error);
    }
  };

  const loadUsdcBalance = async () => {
    if (!walletClient?.account) return;
    const usdcAddress = import.meta.env.VITE_USDC_ADDRESS as `0x${string}` | undefined;
    if (!usdcAddress) {
      setUsdcBalance(null);
      return;
    }
    try {
      const res = await getErc20Balance({
        tokenAddress: usdcAddress,
        walletAddress: walletClient.account.address,
      });
      setUsdcBalance(res.formatted);
      setUsdcSymbol(res.symbol || 'USDC');
    } catch (err) {
      console.error('Failed to load USDC balance:', err);
      setUsdcBalance(null);
    }
  };

  const handleUploadSuccess = (result: any) => {
    console.log('Upload successful:', result);
    // Reload balance after upload
    if (walletClient?.account) {
      loadBalance();
    }
  };

  const handleTopupSuccess = () => {
    loadBalance();
  };

  return (
    <div className="app-shell">
      <header className="header">
        <div className="header-left">
          <div className="brand">Permanent Storage
          </div>
        </div>
        <div className="header-right">
          {walletClient?.account && usdcBalance !== null && (
            <div className="token-badge" title={`${usdcSymbol} on Base Sepolia`}>
              {usdcSymbol}: <strong>{usdcBalance}</strong>
            </div>
          )}
          {walletClient?.account && balance !== null && (
            <div className="token-badge app-balance" title="App balance">
              Balance: <strong>${balance.toFixed(6)}</strong>
            </div>
          )}
          <div className="header-actions">
            <button 
              className="help-button"
              onClick={() => setShowHelp(!showHelp)}
              aria-label="Help"
            >
              ?
            </button>
            <div className="wallet-button">
              <WalletConnect />
            </div>
          </div>
        </div>
      </header>

      {/* Help popup */}
      {showHelp && (
        <div className="help-popup">
          <div className="help-content">
            <button className="help-close" onClick={() => setShowHelp(false)}>×</button>
            
            <h3>How it works</h3>
            <ol>
              <li>Connect your wallet (top right)</li>
              <li>Select a file to upload</li>
              <li>Pay the fee to upload to Irys</li>
              <li>Get your file link on Irys</li>
            </ol>
            <p className="help-note">Files are permanently stored on Irys decentralized storage.</p>
            
            <div className="help-divider"></div>
            
            <h3>The tech</h3>
            <p className="help-tech">
              Powered by <strong>x402</strong> for payments and <strong>Irys</strong> for decentralized storage.
              Built on <strong>Base Sepolia</strong> testnet.
            </p>
          </div>
        </div>
      )}

      {error && <div className="toast">{error}</div>}

      <div className="app-body">
        <aside className="sidebar">
          <nav className="nav">
            <button
              className={`nav-item ${activeView === 'upload' ? 'active' : ''}`}
              onClick={() => setActiveView('upload')}
            >
              📤 Upload
            </button>
            <button
              className={`nav-item ${activeView === 'topup' ? 'active' : ''}`}
              onClick={() => setActiveView('topup')}
            >
              💰 Top Up
            </button>
            <button
              className={`nav-item ${activeView === 'uploads' ? 'active' : ''}`}
              onClick={() => { setActiveView('uploads'); loadUploadedFiles(); }}
            >
              📁 Uploaded Files
            </button>
          </nav>
        </aside>

        <main className="content">
          <div className="app">
            {activeView === 'topup' ? (
              <div className="topup-section">
                <Topup onTopupSuccess={handleTopupSuccess} />
              </div>
            ) : activeView === 'uploads' ? (
              <div className="upload-section">
                <h1 className="main-title">Uploaded Files</h1>
                <p className="subtitle">
                  List of files you have uploaded to Irys (your wallet only).
                </p>
                <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
                  <button className="reset-button" onClick={() => loadUploadedFiles()}>Refresh</button>
                </div>
                {loadingUploads ? (
                  <div className="price-loading">Loading uploads...</div>
                ) : uploadedFiles.length === 0 ? (
                  <div className="price-loading">No files found.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {uploadedFiles.map((f: any) => (
                      <div key={f.id} className="file-upload-box" style={{ textAlign: 'left', padding: 16 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <div style={{ fontWeight: 600 }}>{f.fileName}</div>
                          <a href={f.url} target="_blank" rel="noreferrer">Open</a>
                        </div>
                        <div className="price-row"><span className="price-label">Tx:</span><span className="price-value" style={{ wordBreak: 'break-all' }}>{f.id}</span></div>
                        <div className="price-row"><span className="price-label">Size:</span><span className="price-value">{(f.fileSize / 1024 / 1024).toFixed(4)} MB</span></div>
                        <div className="price-row"><span className="price-label">Type:</span><span className="price-value">{f.contentType}</span></div>
                        <div className="price-row"><span className="price-label">Uploaded By:</span><span className="price-value">{f.uploadedBy}</span></div>
                        <div className="price-row"><span className="price-label">Uploaded At:</span><span className="price-value">{new Date(f.uploadedAt).toLocaleString()}</span></div>
                        {f.pricing && (
                          <div className="price-row"><span className="price-label">Paid:</span><span className="price-value">${f.pricing.finalPriceUsd?.toFixed?.(6) ?? f.pricing.finalPriceUsd}</span></div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="upload-section">
                <h1 className="main-title">Permanent Storage</h1>
                <p className="subtitle">
                  Upload files to decentralized storage. Top up balance first, then upload files.
                </p>
                {walletClient?.account && balance !== null && balance < 0.05 && (
                  <div className="low-balance-notice" style={{ 
                    background: '#ffebee', 
                    borderColor: '#f44336', 
                    color: '#c62828',
                    fontWeight: 500,
                    padding: '16px',
                    borderRadius: '8px',
                    marginBottom: '24px'
                  }}>
                    <div style={{ marginBottom: '8px' }}>
                      ⚠️ <strong>Insufficient Balance!</strong>
                    </div>
                    <div style={{ marginBottom: '12px', fontSize: '14px' }}>
                      Your balance: <strong>${balance.toFixed(6)}</strong>
                      <br />
                      Minimum balance required: <strong>$0.05</strong>
                    </div>
                    <button 
                      className="topup-link"
                      onClick={() => setActiveView('topup')}
                      style={{
                        background: '#4CAF50',
                        color: 'white',
                        border: 'none',
                        padding: '10px 20px',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontSize: '14px',
                        fontWeight: 600,
                        textDecoration: 'none'
                      }}
                    >
                      Top Up Now
                    </button>
                  </div>
                )}
                <FileUpload 
                  onUploadSuccess={handleUploadSuccess} 
                  currentBalance={balance}
                  minBalance={0.05}
                  onInsufficientBalance={() => setActiveView('topup')}
                />
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

export default App;
