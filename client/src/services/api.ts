import axios from "axios";
import type { AxiosInstance } from "axios";
import type { WalletClient } from "viem";
import { withPaymentInterceptor } from "x402-axios";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:3001";

// Base axios instance without payment interceptor
const baseApiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

// This will be dynamically set based on wallet connection
let apiClient: AxiosInstance = baseApiClient;
let currentWalletAddress: string | null = null;

// Update the API client with a wallet
export function updateApiClient(walletClient: WalletClient | null) {
  if (walletClient && walletClient.account) {
    // Create axios instance with x402 payment interceptor
    apiClient = withPaymentInterceptor(baseApiClient, walletClient as any);
    currentWalletAddress = walletClient.account.address;
    console.log("💳 API client updated with wallet:", walletClient.account.address);
  } else {
    // No wallet connected - reset to base client
    apiClient = baseApiClient;
    currentWalletAddress = null;
    console.log("⚠️ API client reset - no wallet connected");
  }
}

// Helper to add wallet address header
function getHeaders() {
  const headers: Record<string, string> = {};
  if (currentWalletAddress) {
    headers["X-Wallet-Address"] = currentWalletAddress;
  }
  return headers;
}

// API endpoints
export const api = {
  // Free endpoints
  getHealth: async () => {
    const response = await apiClient.get("/api/health");
    return response.data;
  },

  getUploadInfo: async () => {
    const response = await apiClient.get("/api/upload/info");
    return response.data;
  },

  getUploadEstimate: async (fileSizeBytes: number) => {
    const response = await apiClient.get(`/api/upload/estimate?fileSize=${fileSizeBytes}`);
    return response.data;
  },

  // Balance and topup endpoints
  getTopupPackages: async () => {
    const response = await apiClient.get("/api/topup/packages");
    return response.data;
  },

  getBalance: async (walletAddress: string) => {
    const response = await apiClient.get(`/api/balance?wallet=${walletAddress}`);
    return response.data;
  },

  // Uploaded files
  getUploadedFiles: async (walletAddress?: string) => {
    const url = walletAddress
      ? `/api/uploaded-files?wallet=${walletAddress}`
      : `/api/uploaded-files`;
    const response = await apiClient.get(url);
    return response.data;
  },

  topupBalance: async (packageId: string) => {
    // This endpoint requires payment via x402
    // Ensure packageId is lowercase for consistency
    const normalizedPackageId = packageId.toLowerCase();
    console.log(`💳 Client: Initiating topup POST request for package: ${normalizedPackageId}`);
    console.log(`💳 Client: URL: /api/pay/topup/${normalizedPackageId}`);
    console.log(`💳 Client: Method: POST`);
    console.log(`💳 Client: Wallet: ${currentWalletAddress}`);
    
    try {
      const response = await apiClient.post(`/api/pay/topup/${normalizedPackageId}`, {}, {
        headers: getHeaders(),
      });
      console.log(`✅ Client: POST request successful!`, response.data);
      return response.data;
    } catch (error: any) {
      console.error(`❌ Client: POST request failed:`, error);
      console.error(`   Status: ${error.response?.status}`);
      console.error(`   Response:`, error.response?.data);
      throw error;
    }
  },

  // Paid endpoint - upload file to Irys
  // Note: x402 interceptor converts FormData to JSON, so we send file as base64
  uploadFile: async (file: File, expectedPrice?: string) => {
    console.log(`💰 Starting upload process for file: ${file.name}...`);
    
    // First, get price estimate if not provided
    let priceToPay = expectedPrice;
    if (!priceToPay) {
      try {
        const estimate = await apiClient.get(`/api/upload/estimate?fileSize=${file.size}`);
        if (estimate.data && estimate.data.success) {
          priceToPay = estimate.data.finalPrice;
        }
      } catch (err) {
        console.warn("Could not get price estimate, using default");
      }
    }
    
    // CRITICAL: Upload endpoint requires payment via x402
    // x402 interceptor will handle payment flow:
    // 1. First request → 402 Payment Required
    // 2. x402 shows payment UI
    // 3. User pays
    // 4. x402 retries request with payment proof
    // 5. Middleware validates payment
    // 6. Handler executes ONLY if payment validated
    
    console.log(`💳 Upload requires payment (${priceToPay || 'base price'}) - x402 will handle`);
    
    // Convert file to base64 for JSON transmission (x402 interceptor needs JSON)
    const arrayBuffer = await file.arrayBuffer();
    const base64 = btoa(
      new Uint8Array(arrayBuffer).reduce(
        (data, byte) => data + String.fromCharCode(byte),
        ''
      )
    );
    
    const payload = {
      fileName: file.name,
      fileSize: file.size,
      fileType: file.type || 'application/octet-stream',
      fileData: base64,
      expectedPrice: priceToPay,
    };
    
    // Upload endpoint requires payment - x402 interceptor will handle payment flow
    const response = await apiClient.post("/api/pay/upload", payload, {
      headers: getHeaders(),
    });
    
    console.log("✅ File uploaded:", response.data);
    return response.data;
  },
};

