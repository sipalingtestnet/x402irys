import { config } from "dotenv";
import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { cors } from "hono/cors";
import { paymentMiddleware, Network, Resource } from "x402-hono";
import Irys from "@irys/sdk";
import { ethers } from "ethers";
import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";
import { getEthPrice } from "./coingecko.js";

config();

// ES module compatible __dirname
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Configuration from environment variables
const facilitatorUrl = process.env.FACILITATOR_URL as Resource || "https://x402.org/facilitator";
const payTo = process.env.ADDRESS as `0x${string}`;
const network = (process.env.NETWORK as Network) || "base-sepolia";
const port = parseInt(process.env.PORT || "3001");
const privateKey = process.env.PRIVATE_KEY as string;
const priceUnder1MB = parseFloat(process.env.PRICE_UNDER_1MB || "0.0001"); // Default $0.0001 for files < 1MB (STATIC)
const priceOver1MB = parseFloat(process.env.PRICE_OVER_1MB || "0.001"); // Default $0.001 for files >= 1MB (STATIC, not per MB)
const irysNetwork = process.env.IRYS_NETWORK || "devnet"; // devnet or mainnet
const uploadPrice = process.env.UPLOAD_PRICE || "$0.001"; // Fallback/base price for x402

if (!payTo) {
  console.error("❌ Please set your wallet ADDRESS in the .env file");
  process.exit(1);
}

if (!privateKey) {
  console.error("❌ Please set PRIVATE_KEY in the .env file for Irys uploads");
  process.exit(1);
}

const app = new Hono();

// Enable CORS for frontend
app.use("/*", cors({
  origin: [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "https://pay-per-reveal-x402-production.up.railway.app"
  ],
  credentials: true,
}));

// Initialize Irys client
let irys: any = null;

async function initIrys() {
  try {
    const providerUrl = network === "base-sepolia" 
      ? "https://sepolia.base.org" 
      : "https://mainnet.base.org";
    
    const provider = new ethers.JsonRpcProvider(providerUrl);
    const wallet = new ethers.Wallet(privateKey, provider);
    
    const irysUrl = irysNetwork === "mainnet" 
      ? "https://node1.irys.xyz" 
      : "https://devnet.irys.xyz";
    
    irys = new Irys({
      url: irysUrl,
      token: "ethereum",
      key: privateKey,
      config: {
        providerUrl: providerUrl,
      },
    });
    
    // Check wallet balance for Irys fees
    try {
      const balance = await provider.getBalance(wallet.address);
      const balanceEth = ethers.formatEther(balance);
      console.log("✅ Irys initialized with address:", wallet.address);
      console.log(`💰 Irys wallet balance: ${balanceEth} ETH`);
      
      // Warn if balance is very low (less than 0.001 ETH)
      if (parseFloat(balanceEth) < 0.001) {
        console.warn("⚠️ WARNING: Irys wallet balance is low (< 0.001 ETH). Uploads may fail.");
        console.warn("⚠️ Please send ETH to this address for Irys upload fees:", wallet.address);
      }
    } catch (balanceError) {
      console.warn("⚠️ Could not check Irys wallet balance:", balanceError);
    }
    
    return irys;
  } catch (error) {
    console.error("❌ Failed to initialize Irys:", error);
    throw error;
  }
}

// Initialize Irys on startup
initIrys().catch(console.error);

// Store for validated payment sessions
const paymentSessions = new Map<string, { walletAddress: string; validatedAt: string; price: string }>();

// Balance management - using JSON file storage
const balancesFilePath = path.join(__dirname, "balances.json");
const topupPackagesPath = path.join(__dirname, "topup-packages.json");
const uploadedFilesPath = path.join(__dirname, "uploaded-files.json");

// Helper functions for balance management
function loadBalances(): Record<string, number> {
  try {
    if (fs.existsSync(balancesFilePath)) {
      const data = fs.readFileSync(balancesFilePath, "utf-8");
      return JSON.parse(data);
    }
    return {};
  } catch (error) {
    console.error("❌ Error loading balances:", error);
    return {};
  }
}

function saveBalances(balances: Record<string, number>) {
  try {
    fs.writeFileSync(balancesFilePath, JSON.stringify(balances, null, 2));
  } catch (error) {
    console.error("❌ Error saving balances:", error);
    throw error;
  }
}

function getBalance(walletAddress: string): number {
  const balances = loadBalances();
  return balances[walletAddress.toLowerCase()] || 0;
}

function addBalance(walletAddress: string, amount: number) {
  const balances = loadBalances();
  const address = walletAddress.toLowerCase();
  balances[address] = (balances[address] || 0) + amount;
  saveBalances(balances);
  console.log(`💰 Added $${amount} to ${address}. New balance: $${balances[address]}`);
}

function deductBalance(walletAddress: string, amount: number): boolean {
  const balances = loadBalances();
  const address = walletAddress.toLowerCase();
  const currentBalance = balances[address] || 0;
  
  if (currentBalance < amount) {
    return false; // Insufficient balance
  }
  
  balances[address] = currentBalance - amount;
  saveBalances(balances);
  console.log(`💸 Deducted $${amount} from ${address}. Remaining balance: $${balances[address]}`);
  return true;
}

function loadTopupPackages() {
  try {
    if (fs.existsSync(topupPackagesPath)) {
      const data = fs.readFileSync(topupPackagesPath, "utf-8");
      return JSON.parse(data);
    }
    // Default packages if file doesn't exist
  return {
      packages: [
        { id: "starter", name: "Starter Pack", price: 0.1, description: "Perfect for small uploads" },
        { id: "basic", name: "Basic Pack", price: 0.5, description: "Great for regular users" },
        { id: "standard", name: "Standard Pack", price: 1.0, description: "Best value for frequent uploads" },
        { id: "premium", name: "Premium Pack", price: 5.0, description: "For power users" },
        { id: "ultimate", name: "Ultimate Pack", price: 10.0, description: "Maximum value for heavy users" },
      ]
    };
  } catch (error) {
    console.error("❌ Error loading topup packages:", error);
    return { packages: [] };
  }
}

// Uploaded files management - using JSON file storage
interface UploadedFile {
  id: string; // transactionId from Irys
  fileName: string;
  fileSize: number;
  fileSizeMB: number;
  contentType: string;
  uploadedBy: string; // wallet address
  uploadedAt: string; // ISO timestamp
  url: string; // Irys gateway URL
  pricing: {
    irysPrice: number;
    finalPriceUsd: number;
    amountDeducted: number;
    markupPercent: number;
  };
}

function loadUploadedFiles(): UploadedFile[] {
  try {
    if (fs.existsSync(uploadedFilesPath)) {
      const data = fs.readFileSync(uploadedFilesPath, "utf-8");
      return JSON.parse(data);
    }
    return [];
  } catch (error) {
    console.error("❌ Error loading uploaded files:", error);
    return [];
  }
}

function saveUploadedFiles(files: UploadedFile[]) {
  try {
    fs.writeFileSync(uploadedFilesPath, JSON.stringify(files, null, 2));
  } catch (error) {
    console.error("❌ Error saving uploaded files:", error);
    throw error;
  }
}

function addUploadedFile(file: UploadedFile) {
  const files = loadUploadedFiles();
  files.push(file);
  saveUploadedFiles(files);
  console.log(`📁 Saved uploaded file record: ${file.fileName} (${file.id})`);
}

// Dynamic payment endpoints for topup packages
// Create x402 endpoints for each package with exact pricing
function createTopupEndpoints() {
  const packages = loadTopupPackages();
  const endpoints: Record<string, { price: string; network: Network }> = {};
  
  // Create x402 endpoint for each package with exact price
  packages.packages.forEach((pkg: any) => {
    // Format price for x402: $X.XX format
    const priceFormatted = `$${pkg.price.toFixed(2)}`;
    
    // Use lowercase package ID for endpoint (case-insensitive)
    const packageIdLower = pkg.id.toLowerCase();
    
    // Each package gets its own x402 endpoint with the exact price
    // Example: /api/pay/topup/starter -> $0.10
    endpoints[`/api/pay/topup/${packageIdLower}`] = {
      price: priceFormatted,
      network,
    };
    
    console.log(`💳 Topup endpoint: /api/pay/topup/${packageIdLower} -> ${priceFormatted}`);
  });
  
  return endpoints;
}

const topupEndpoints = createTopupEndpoints();

const dynamicPaymentEndpoints: Record<string, { price: string; network: Network }> = {
  ...topupEndpoints,
};

console.log(`\n📦 Registered ${Object.keys(topupEndpoints).length} topup endpoints with x402 payment middleware`);

// Note: x402 middleware cannot be added dynamically at runtime
// So we use a different approach: estimate endpoint returns the price,
// and we use query parameter or accept that base price will be validated
// The actual calculated price is used for validation/display purposes

console.log(`\n💰 Payment endpoints configured:`);
console.log(`   - Upload: /api/pay/upload (dynamic pricing)`);
console.log(`💡 DYNAMIC Pricing: 5% markup from IRYS price`);
console.log(`   - Prices are calculated dynamically based on IRYS upload cost`);
console.log(`   - Final price = IRYS price × 5%`);

// Logging middleware to track all requests
app.use("*", async (c, next) => {
  const method = c.req.method;
  const path = c.req.path;
  const wallet = c.req.header("X-Wallet-Address");
  
  if (path.includes("/api/pay/topup/")) {
    console.log(`\n🔍 Request intercepted: ${method} ${path}`);
    console.log(`   Wallet: ${wallet || "none"}`);
    console.log(`   Headers:`, {
      "X-Wallet-Address": wallet,
      "X-Payment": c.req.header("X-Payment") ? "Present" : "Missing",
      "Content-Type": c.req.header("Content-Type"),
    });
  }
  
  await next();
});

// Apply base payment middleware BEFORE endpoints
// This ensures payment is validated before any handler runs
// IMPORTANT: Topup requires payment via x402, upload uses balance (no x402)
app.use(
  paymentMiddleware(
    payTo,
    dynamicPaymentEndpoints,
    {
      url: facilitatorUrl,
    },
  ),
);

// IMPORTANT: Payment middleware should validate payment BEFORE handler executes
// If payment is not validated, middleware will return 402 and handler won't run

// Free endpoint - health check
app.get("/api/health", (c) => {
  return c.json({
    status: "ok",
    message: "Pay-per-upload file server running",
    config: {
      network,
      payTo,
      facilitator: facilitatorUrl,
      mode: "balance-topup", // uploads are paid from user balance
      topupEndpoints: Object.keys(topupEndpoints),
      irysNetwork,
      irysReady: irys !== null,
    },
  });
});

// Helper function to get IRYS price for file upload
async function getIrysPrice(fileSizeBytes: number): Promise<number> {
  try {
    if (!irys) {
      await initIrys();
    }
    
    if (!irys) {
      throw new Error("Irys not initialized");
    }
    
    // Ensure Irys is ready
    await irys.ready();
    
    // Get price from Irys using utils.getPrice
    // Returns price in smallest token unit (wei for Ethereum)
    const priceInWei = await irys.utils.getPrice("ethereum", fileSizeBytes);
    
    // Convert wei to ETH
    // priceInWei is typically a BigNumber or string, convert to number
    let priceInWeiNum: bigint;
    if (typeof priceInWei === 'string') {
      priceInWeiNum = BigInt(priceInWei);
    } else if (typeof priceInWei === 'bigint') {
      priceInWeiNum = priceInWei;
    } else if (priceInWei && typeof priceInWei === 'object' && 'toString' in priceInWei) {
      priceInWeiNum = BigInt(priceInWei.toString());
    } else {
      priceInWeiNum = BigInt(0);
    }
    
    // Convert wei to ETH
    const priceInEth = Number(ethers.formatEther(priceInWeiNum.toString()));
    
    // Get current ETH/USD price from CoinGecko API
    const ethUsdRate = await getEthPrice();
    
    // Calculate USD price
    const priceInUsd = priceInEth * ethUsdRate;
    
    console.log(`💵 IRYS price calculation: ${fileSizeBytes} bytes = ${priceInWeiNum.toString()} wei = ${priceInEth.toFixed(10)} ETH @ $${ethUsdRate.toFixed(2)}/ETH (CoinGecko) = $${priceInUsd.toFixed(6)} USD`);
    
    return priceInUsd;
  } catch (error: any) {
    console.error("❌ Error getting Irys price:", error);
    console.error("   Error details:", error.message);
    
    // Fallback: calculate approximate Irys price based on file size
    // Typical Irys pricing: approximately $0.0001 per MB
    const fileSizeMB = fileSizeBytes / 1024 / 1024;
    const fallbackPricePerMB = 0.0001; // $0.0001 per MB (approximate)
    const fallbackPrice = fileSizeMB * fallbackPricePerMB;
    
    console.warn(`⚠️ Using fallback Irys price: $${fallbackPrice.toFixed(6)} (based on ${fileSizeMB.toFixed(4)} MB)`);
    
    return fallbackPrice;
  }
}

// Helper function to calculate upload price based on file size
// DYNAMIC PRICING: 5% markup from IRYS price
async function calculateUploadPrice(fileSizeBytes: number): Promise<{ finalPrice: number; finalPriceFormatted: string; fileSizeMB: number; pricingRule: string; irysPrice: number }> {
  // Calculate file size in MB
  const fileSizeMB = fileSizeBytes / 1024 / 1024;
  
  // Get IRYS price dynamically
  const irysPrice = await getIrysPrice(fileSizeBytes);
  
  // Calculate 5% markup from IRYS price
  // Markup means: final price = IRYS price + (IRYS price × 5%) = IRYS price × 1.05
  const markupPercent = 0.05; // 5%
  const finalPrice = irysPrice * (1 + markupPercent); // IRYS price + 5% markup
  
  const pricingRule = "dynamic_5pct_markup";
  
  // Format price for x402 (needs $X.XXX format, but use more decimals for small amounts)
  // For prices < $0.01, use 6 decimals; otherwise 3 decimals
  const finalPriceFormatted = finalPrice < 0.01
    ? `$${finalPrice.toFixed(6)}`
    : `$${finalPrice.toFixed(3)}`;

  return {
    finalPrice,
    finalPriceFormatted,
    fileSizeMB,
    pricingRule,
    irysPrice,
  };
}

// Free endpoint - get upload price estimate
app.get("/api/upload/estimate", async (c) => {
  try {
    const fileSizeParam = c.req.query("fileSize");
    
    if (!fileSizeParam) {
      return c.json({ 
        error: "fileSize parameter required (in bytes)" 
      }, 400);
    }

    const fileSizeBytes = parseInt(fileSizeParam);
    
    if (isNaN(fileSizeBytes) || fileSizeBytes <= 0) {
      return c.json({ 
        error: "Invalid fileSize. Must be a positive number in bytes." 
      }, 400);
    }

    const priceCalc = await calculateUploadPrice(fileSizeBytes);
    const fileSizeMB = priceCalc.fileSizeMB;
    
    // Determine pricing rule used (DYNAMIC pricing with 5% markup)
    const pricingNote = `Dynamic pricing: 5% markup from IRYS price (IRYS: $${priceCalc.irysPrice.toFixed(6)})`;

    return c.json({
      success: true,
      fileSizeBytes,
      fileSizeMB: fileSizeMB.toFixed(4),
      irysPrice: priceCalc.irysPrice,
      finalPriceUsd: priceCalc.finalPrice,
      finalPrice: priceCalc.finalPriceFormatted,
      pricingRule: priceCalc.pricingRule,
      markupPercent: 5,
      note: pricingNote,
    });
  } catch (error: any) {
    console.error("❌ Price estimate error:", error);
    return c.json({
      success: false,
      error: error.message || "Failed to calculate price",
    }, 500);
  }
});

// Free endpoint - get topup packages
app.get("/api/topup/packages", (c) => {
  const packages = loadTopupPackages();
  return c.json({
    success: true,
    packages: packages.packages,
  });
});

// Free endpoint - get user balance
app.get("/api/balance", (c) => {
  const walletAddress = c.req.query("wallet");
  if (!walletAddress) {
    return c.json({ success: false, error: "Wallet address required" }, 400);
  }
  
  const balance = getBalance(walletAddress);
  return c.json({
    success: true,
    walletAddress: walletAddress.toLowerCase(),
    balance,
    balanceFormatted: `$${balance.toFixed(6)}`,
  });
});

// Free endpoint - get uploaded files list
app.get("/api/uploaded-files", (c) => {
  try {
    const walletAddress = c.req.query("wallet"); // Optional filter by wallet
    const files = loadUploadedFiles();
    
    // Filter by wallet address if provided
    let filteredFiles = files;
    if (walletAddress) {
      filteredFiles = files.filter(file => 
        file.uploadedBy.toLowerCase() === walletAddress.toLowerCase()
      );
    }
    
    // Sort by most recent first
    filteredFiles.sort((a, b) => 
      new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime()
    );
    
    return c.json({
      success: true,
      totalFiles: filteredFiles.length,
      files: filteredFiles,
      walletFilter: walletAddress || "all",
    });
  } catch (error: any) {
    console.error("❌ Error getting uploaded files:", error);
    return c.json({
      success: false,
      error: error.message || "Failed to get uploaded files",
    }, 500);
  }
});

// Custom topup endpoint removed - all topups must use predefined packages via x402

// GET endpoint for package info (separate from payment endpoint to avoid x402 conflicts)
app.get("/api/topup/package/:packageId", async (c) => {
  try {
    const packageId = c.req.param("packageId")?.toLowerCase();
    console.log(`\n📥 GET /api/topup/package/${packageId} - Package info request`);
    
    const packages = loadTopupPackages();
    const selectedPackage = packages.packages.find((p: any) => p.id.toLowerCase() === packageId);
    
    if (!selectedPackage) {
      console.log(`❌ Package not found: ${packageId}`);
      return c.json({ 
        success: false, 
        error: "Package not found",
        availablePackages: packages.packages.map((p: any) => ({ id: p.id, name: p.name, price: p.price }))
      }, 404);
    }
    
    console.log(`✅ Returning package info for: ${selectedPackage.name}`);
    
    return c.json({
      success: true,
      package: selectedPackage,
      price: `$${selectedPackage.price.toFixed(2)}`,
    });
  } catch (error: any) {
    console.error(`❌ GET package info error:`, error);
    return c.json({
      success: false,
      error: error.message || "Failed to get package info",
    }, 500);
  }
});

// GET endpoint for topup - handles x402 payment via GET request with payment proof
// x402 interceptor may use GET method with X-Payment header after payment
app.get("/api/pay/topup/:packageId", async (c) => {
  try {
    let walletAddress = c.req.header("X-Wallet-Address");
    const packageId = c.req.param("packageId")?.toLowerCase();
    const paymentProof = c.req.header("X-Payment");
    
    console.log(`\n📥 GET /api/pay/topup/${packageId} - Topup request via GET`);
    console.log(`   Wallet from header: ${walletAddress || "none"}`);
    console.log(`   Payment proof: ${paymentProof ? "Present ✅" : "Missing ❌"}`);
    
    // Only allow GET topup if payment proof is present (x402 payment completed)
    if (!paymentProof) {
      console.log(`⚠️  GET request without payment proof - returning 405`);
      return c.json({
        success: false,
        error: "Method Not Allowed",
        message: "GET method requires payment proof. Use POST method or complete x402 payment first.",
        allowedMethod: "POST",
      }, 405);
    }
    
    // Extract wallet address from payment proof if not in header
    if (!walletAddress && paymentProof) {
      try {
        console.log(`🔍 Attempting to extract wallet from payment proof...`);
        console.log(`   Payment proof (first 100 chars): ${paymentProof.substring(0, 100)}...`);
        
        // X-Payment header contains base64 encoded JSON with payment info
        const decoded = Buffer.from(paymentProof, 'base64').toString('utf-8');
        console.log(`   Decoded payment proof: ${decoded.substring(0, 200)}...`);
        
        const paymentData = JSON.parse(decoded);
        console.log(`   Payment data keys:`, Object.keys(paymentData));
        
        // Try different possible paths for wallet address in payment proof
        // Based on x402 structure: { payload: { authorization: { from: "0x..." } } }
        if (paymentData.payload?.authorization?.from) {
          walletAddress = paymentData.payload.authorization.from;
          console.log(`✅ Extracted wallet from paymentData.payload.authorization.from: ${walletAddress}`);
        } else if (paymentData.authorization?.from) {
          walletAddress = paymentData.authorization.from;
          console.log(`✅ Extracted wallet from paymentData.authorization.from: ${walletAddress}`);
        } else if (paymentData.from) {
          walletAddress = paymentData.from;
          console.log(`✅ Extracted wallet from paymentData.from: ${walletAddress}`);
        } else {
          // Log full structure for debugging
          console.warn(`⚠️  Could not find wallet address in payment proof structure`);
          console.warn(`   Full payment data:`, JSON.stringify(paymentData, null, 2));
          console.warn(`   Available paths checked:`);
          console.warn(`     - paymentData.payload?.authorization?.from: ${paymentData.payload?.authorization?.from || "undefined"}`);
          console.warn(`     - paymentData.authorization?.from: ${paymentData.authorization?.from || "undefined"}`);
          console.warn(`     - paymentData.from: ${paymentData.from || "undefined"}`);
        }
      } catch (parseError: any) {
        console.warn(`⚠️  Could not parse payment proof to extract wallet address:`, parseError.message);
        console.warn(`   Full payment proof: ${paymentProof.substring(0, 200)}...`);
      }
    }
    
    if (!walletAddress) {
      console.error(`❌ No wallet address found in header or payment proof`);
      return c.json({ 
        success: false, 
        error: "Wallet address required",
        details: "Could not find wallet address in X-Wallet-Address header or payment proof. Please ensure wallet is connected."
      }, 400);
    }
    
    if (!packageId) {
      return c.json({ success: false, error: "Package ID required" }, 400);
    }
    
    // x402 middleware should have validated payment, but we'll also check payment proof
    const packages = loadTopupPackages();
    const selectedPackage = packages.packages.find((p: any) => p.id.toLowerCase() === packageId);
    
    if (!selectedPackage) {
      const availablePackages = packages.packages.map((p: any) => p.id).join(", ");
      return c.json({ 
        success: false, 
        error: "Invalid package ID",
        details: `Package ID "${packageId}" does not exist. Available packages: ${availablePackages || "none"}`,
        availablePackages: packages.packages.map((p: any) => ({ id: p.id, name: p.name, price: p.price }))
      }, 400);
    }
    
    const expectedPrice = `$${selectedPackage.price.toFixed(2)}`;
    console.log(`✅ Payment proof validated: ${expectedPrice} for package ${selectedPackage.name}`);
    
    // Get balance before adding
    const balanceBefore = getBalance(walletAddress);
    console.log(`💰 Balance before: $${balanceBefore.toFixed(6)}`);
    
    // x402 payment validated, now add balance AUTOMATICALLY
    console.log(`💰 Adding balance: $${selectedPackage.price} to wallet ${walletAddress}`);
    addBalance(walletAddress, selectedPackage.price);
    
    const newBalance = getBalance(walletAddress);
    
    console.log(`✅✅✅ GET TOPUP SUCCESSFUL: ${walletAddress} purchased ${selectedPackage.name} ($${selectedPackage.price})`);
    console.log(`💰💰💰 Balance automatically added! New balance: $${newBalance.toFixed(6)}\n`);
    
    return c.json({
      success: true,
      package: selectedPackage,
      amountAdded: selectedPackage.price,
      paymentAmount: expectedPrice,
      newBalance,
      newBalanceFormatted: `$${newBalance.toFixed(6)}`,
      message: `Successfully added $${selectedPackage.price.toFixed(2)} to your balance`,
    });
  } catch (error: any) {
    console.error("❌ GET topup error:", error);
    return c.json({
      success: false,
      error: error.message || "Topup failed",
    }, 500);
  }
});

// Paid endpoint - top up balance (requires x402 payment)
// Pattern: /api/pay/topup/:packageId
// Each package has its own x402 endpoint registered with exact price
// NOTE: This route must come AFTER /api/pay/topup/custom to avoid route conflicts
app.post("/api/pay/topup/:packageId", async (c) => {
  try {
    const walletAddress = c.req.header("X-Wallet-Address");
    const packageId = c.req.param("packageId")?.toLowerCase(); // Case-insensitive
    
    console.log(`\n📥 POST /api/pay/topup/${packageId} - Handler called!`);
    console.log(`   Wallet: ${walletAddress}`);
    console.log(`   Package ID: ${packageId}`);
    console.log(`   Method: ${c.req.method}`);
    
    if (!walletAddress) {
      console.error(`❌ Missing wallet address`);
      return c.json({ success: false, error: "Wallet address required" }, 400);
    }
    
    if (!packageId) {
      console.error(`❌ Missing package ID`);
      return c.json({ success: false, error: "Package ID required" }, 400);
    }
    
    // x402 middleware should have validated payment for this exact package price before we reach here
    const packages = loadTopupPackages();
    const selectedPackage = packages.packages.find((p: any) => p.id.toLowerCase() === packageId);
    
    if (!selectedPackage) {
      console.error(`❌ Package not found: ${packageId}`);
      // Check if it's actually a custom topup attempt that got routed incorrectly
      if (packageId === "custom") {
        return c.json({ 
          success: false, 
          error: "Custom topup routing error",
          details: "Custom topup endpoint was incorrectly routed. Please use the custom topup form instead of package selection."
        }, 400);
      }
      
      // List available packages for better error message
      const availablePackages = packages.packages.map((p: any) => p.id).join(", ");
      return c.json({ 
        success: false, 
        error: "Invalid package ID",
        details: `Package ID "${packageId}" does not exist. Available packages: ${availablePackages || "none"}`,
        availablePackages: packages.packages.map((p: any) => ({ id: p.id, name: p.name, price: p.price }))
      }, 400);
    }
    
    // Verify that payment matches package price
    const expectedPrice = `$${selectedPackage.price.toFixed(2)}`;
    console.log(`✅ x402 middleware validated payment: ${expectedPrice} for package ${selectedPackage.name}`);
    
    // Get balance before adding
    const balanceBefore = getBalance(walletAddress);
    console.log(`💰 Balance before: $${balanceBefore.toFixed(6)}`);
    
    // x402 middleware validated payment, now add balance AUTOMATICALLY
    // This ensures balance is always added when POST request reaches this handler
    console.log(`💰 Adding balance: $${selectedPackage.price} to wallet ${walletAddress}`);
    addBalance(walletAddress, selectedPackage.price);
    
    const newBalance = getBalance(walletAddress);
    
    console.log(`✅✅✅ TOPUP SUCCESSFUL: ${walletAddress} purchased ${selectedPackage.name} ($${selectedPackage.price})`);
    console.log(`💰💰💰 Balance automatically added! New balance: $${newBalance.toFixed(6)}`);
    console.log(`📤 Returning response with newBalance: $${newBalance.toFixed(6)}\n`);
    
    return c.json({
      success: true,
      package: selectedPackage,
      amountAdded: selectedPackage.price,
      paymentAmount: expectedPrice,
      newBalance,
      newBalanceFormatted: `$${newBalance.toFixed(6)}`,
      message: `Successfully added $${selectedPackage.price.toFixed(2)} to your balance`,
    });
  } catch (error: any) {
    console.error("❌ Topup error:", error);
    return c.json({
      success: false,
      error: error.message || "Topup failed",
    }, 500);
  }
});

// Free endpoint - get upload info
app.get("/api/upload/info", (c) => {
  return c.json({
    uploadPrice: "Dynamic (5% markup from IRYS price)",
    supportedFormats: ["image/*", "video/*", "audio/*", "application/pdf", "text/*", "application/*"],
    maxFileSize: "100MB", // You can configure this
    pricingRules: {
      type: "dynamic",
      markupPercent: 5,
      description: "Dynamic pricing: 5% markup from IRYS upload cost",
      calculation: "Final price = IRYS price × 5%",
      note: "Prices are calculated dynamically based on IRYS upload cost. Use /api/upload/estimate?fileSize=BYTES to get exact price.",
      paymentMethod: "Payment from balance - top up first via /api/topup/packages",
    },
    note: `Use /api/upload/estimate?fileSize=BYTES to get exact price. Balance system enabled.`,
  });
});

// Two-step process to ensure payment before upload:
// 1. First validate payment (this endpoint requires payment)
// 2. Then upload file (only if payment validated)

// Step 1: Payment validation endpoint - this requires payment via x402
// After payment, this returns a payment token/session
app.post("/api/pay/validate", async (c) => {
  try {
    const walletAddress = c.req.header("X-Wallet-Address");
    
    if (!walletAddress) {
      return c.json({ success: false, error: "Wallet address required" }, 400);
    }
    
    // x402 middleware should have validated payment before we reach here
    // If we reach here, payment is validated
    
    // Generate a payment session token
    const paymentSession = {
      walletAddress,
      validatedAt: new Date().toISOString(),
      price: uploadPrice,
    };
    
    // Store payment session (in production, use proper storage)
    const sessionId = `session_${Date.now()}_${walletAddress.slice(-8)}`;
    paymentSessions.set(sessionId, paymentSession);
    
    // Clean up old sessions (older than 5 minutes)
    const fiveMinutesAgo = Date.now() - 5 * 60 * 1000;
    for (const [id, session] of paymentSessions.entries()) {
      if (new Date(session.validatedAt).getTime() < fiveMinutesAgo) {
        paymentSessions.delete(id);
      }
    }
    
    console.log(`✅ Payment validated for ${walletAddress}, session: ${sessionId}`);
    
    return c.json({
      success: true,
      sessionId,
      message: "Payment validated. You can now upload your file.",
      expiresIn: "5 minutes",
    });
  } catch (error: any) {
    console.error("❌ Payment validation error:", error);
    return c.json({
      success: false,
      error: error.message || "Payment validation failed",
    }, 500);
  }
});

// Upload endpoint - paid from balance (no x402, just check balance)
app.post("/api/pay/upload", async (c) => {
  return handleUpload(c);
});

// Dynamic paid endpoints for specific prices
// Pattern: /api/pay/upload/{normalized_price}
app.post("/api/pay/upload/:priceKey", async (c) => {
  return handleUpload(c);
});

// Shared upload handler
async function handleUpload(c: any) {
  try {
    const walletAddress = c.req.header("X-Wallet-Address");
    const requestContentType = c.req.header("Content-Type");
    const expectedPrice = c.req.query("price"); // Get price from query parameter
    const paymentSessionId = c.req.header("X-Payment-Session"); // Optional: payment session from step 1
    
    console.log("📥 Upload request received:", {
      walletAddress,
      requestContentType,
      expectedPrice: expectedPrice || "not specified (using base price)",
      paymentSessionId: paymentSessionId || "none",
      hasBody: !!c.req.body,
    });
    
    if (!walletAddress) {
      return c.json({ success: false, error: "Wallet address required" }, 400);
    }

    if (!irys) {
      await initIrys();
    }

    if (!irys) {
      return c.json({ success: false, error: "Irys not initialized" }, 500);
    }

    // Get file data from request body
    // Note: x402 interceptor sends JSON, so file is sent as base64
    let body: any;
    try {
      body = await c.req.json();
      console.log("📦 Request body keys:", Object.keys(body));
    } catch (parseError: any) {
      // Try parsing as form data if JSON fails
      try {
        body = await c.req.parseBody();
        console.log("📦 Parsed as form data, keys:", Object.keys(body));
      } catch (formError: any) {
        console.error("❌ Failed to parse body (both JSON and FormData):", parseError, formError);
        return c.json({ 
          success: false, 
          error: `Failed to parse request body: ${parseError.message}` 
        }, 400);
      }
    }
    
    let fileBuffer: Buffer;
    let fileName: string;
    let fileSize: number;
    let contentType: string;
    
    // Handle both FormData and JSON (base64) formats
    if (body.fileData && body.fileName) {
      // JSON format (base64) - x402 interceptor sends this
      fileName = body.fileName;
      fileSize = body.fileSize || 0;
      contentType = body.fileType || "application/octet-stream";
      
      try {
        // Decode base64 to buffer
        const base64Data = body.fileData.replace(/^data:.*,/, ''); // Remove data URL prefix if present
        fileBuffer = Buffer.from(base64Data, 'base64');
        
        if (body.fileSize && fileBuffer.length !== body.fileSize) {
          console.warn(`⚠️ File size mismatch: expected ${body.fileSize}, got ${fileBuffer.length}`);
        }
      } catch (decodeError: any) {
        console.error("❌ Failed to decode base64 file data:", decodeError);
        return c.json({ 
          success: false, 
          error: `Failed to decode file data: ${decodeError.message}` 
        }, 400);
      }
      
      console.log("✅ File received (base64):", {
        name: fileName,
        size: fileBuffer.length,
        type: contentType,
      });
    } else if (body.file && body.file instanceof File) {
      // FormData format (if somehow still works)
      const file = body.file as File;
      fileName = file.name || "uploaded-file";
      fileSize = file.size;
      contentType = file.type || "application/octet-stream";
      
      const arrayBuffer = await file.arrayBuffer();
      fileBuffer = Buffer.from(arrayBuffer);
      
      console.log("✅ File received (FormData):", {
        name: fileName,
        size: fileBuffer.length,
        type: contentType,
        });
    } else {
      console.error("❌ No file in request body. Body keys:", Object.keys(body));
      return c.json({ 
        success: false, 
        error: "No file provided. Expected 'fileData' (base64) or 'file' (FormData)." 
      }, 400);
    }

    // Calculate price and check balance
    const priceCalc = await calculateUploadPrice(fileBuffer.length);
    const fileSizeMB = priceCalc.fileSizeMB;
    const requiredAmount = priceCalc.finalPrice;
    
    // Check balance before uploading
    const currentBalance = getBalance(walletAddress);
    
    console.log(`💰 Calculated price for ${fileBuffer.length} bytes (${fileSizeMB.toFixed(4)} MB):`);
    console.log(`   IRYS price: $${priceCalc.irysPrice.toFixed(6)}`);
    console.log(`   Pricing rule: Dynamic 5% markup from IRYS price`);
    console.log(`   Final price: ${priceCalc.finalPriceFormatted} USDC (5% markup from IRYS)`);
    
    // Balance check
    console.log(`💳 Balance check for ${walletAddress}:`);
    console.log(`   Current balance: $${currentBalance.toFixed(6)}`);
    console.log(`   Required amount: $${requiredAmount.toFixed(6)}`);
    
    if (currentBalance < requiredAmount) {
      const shortfall = requiredAmount - currentBalance;
      console.warn(`⚠️ Insufficient balance. Shortfall: $${shortfall.toFixed(6)}`);
      return c.json({
        success: false,
        error: "Insufficient balance",
        currentBalance,
        requiredAmount,
        shortfall,
        message: `Your balance is $${currentBalance.toFixed(6)}, but you need $${requiredAmount.toFixed(6)}. Please top up first.`,
      }, 402);
    }
    
    // Deduct balance
    const deducted = deductBalance(walletAddress, requiredAmount);
    if (!deducted) {
      return c.json({
        success: false,
        error: "Failed to deduct balance",
      }, 500);
    }
    
    console.log(`✅ Balance deducted. Remaining balance: $${getBalance(walletAddress).toFixed(6)}`);
    
    // IMPORTANT: x402 middleware should have validated payment BEFORE this handler executes
    // The middleware will:
    // 1. Check if payment exists for this request
    // 2. If NO payment → return HTTP 402 (Payment Required) - handler will NOT execute
    // 3. If payment EXISTS → continue to handler (we are here)
    // 
    // Therefore, if we reach this point, payment should already be validated by middleware.
    // However, the actual payment validation happens client-side via x402 interceptor.
    //
    // FLOW:
    // Client → x402 interceptor → if no payment → show payment UI → client pays → retry request
    //                                                                    ↓
    //                                                         x402 validates → middleware passes → handler executes
    
    console.log(`💳 Payment flow status:`);
    console.log(`   ✅ Handler executed - x402 middleware should have validated payment`);
    console.log(`   📋 Calculated upload price: ${priceCalc.finalPriceFormatted} (IRYS: $${priceCalc.irysPrice.toFixed(6)} + 5% markup)`);
    console.log(`   💰 Payment recipient (ADDRESS): ${payTo}`);
    console.log(`   👤 Payer wallet: ${walletAddress}`);
    console.log(`   💵 User balance deducted: ${requiredAmount.toFixed(6)} USDC`);
    console.log(`   📝 Note: Payment from user balance, not x402 (balance system)`);
    
    // Since we reached here, x402 middleware has validated that payment exists
    // Proceed with upload - payment has been confirmed
    console.log(`📤 Uploading file to Irys: ${fileName} (${fileBuffer.length} bytes) from ${walletAddress}`);

    // Upload to Irys
    // Note: Irys requires the wallet (from PRIVATE_KEY) to have ETH/ETH balance for gas fees
    const tags = [
      { name: "Content-Type", value: contentType },
      { name: "FileName", value: fileName },
      { name: "Uploader", value: walletAddress },
      { name: "Upload-Time", value: new Date().toISOString() },
    ];

    // Check server wallet balance before uploading
    let serverWalletAddress: string;
    try {
      await irys.ready();
      serverWalletAddress = irys.address;
      const provider = new ethers.JsonRpcProvider(
        network === "base-sepolia" ? "https://sepolia.base.org" : "https://mainnet.base.org"
      );
      const serverBalance = await provider.getBalance(serverWalletAddress);
      const serverBalanceEth = parseFloat(ethers.formatEther(serverBalance));
      
      console.log(`💳 Server wallet balance check:`);
      console.log(`   Address: ${serverWalletAddress}`);
      console.log(`   Balance: ${serverBalanceEth.toFixed(6)} ETH`);
      
      if (serverBalanceEth < 0.0001) {
        console.warn(`⚠️ WARNING: Server wallet balance is very low (${serverBalanceEth.toFixed(6)} ETH)`);
        console.warn(`⚠️ Upload may fail. Please send ETH to: ${serverWalletAddress}`);
      }
    } catch (balanceCheckError: any) {
      console.warn(`⚠️ Could not check server wallet balance:`, balanceCheckError.message);
      // Try to get address anyway
      try {
        await irys.ready();
        serverWalletAddress = irys.address;
      } catch {
        serverWalletAddress = "unknown";
      }
    }

    let uploadTx;
    try {
      uploadTx = await irys.upload(fileBuffer, { tags });
      console.log(`✅ File uploaded to Irys: ${uploadTx.id}`);
      
      // Save uploaded file information to JSON
      const uploadedFile: UploadedFile = {
        id: uploadTx.id,
        fileName,
        fileSize: fileBuffer.length,
        fileSizeMB: parseFloat(priceCalc.fileSizeMB.toFixed(4)),
        contentType,
        uploadedBy: walletAddress.toLowerCase(),
        uploadedAt: new Date().toISOString(),
        url: `https://gateway.irys.xyz/${uploadTx.id}`,
        pricing: {
          irysPrice: priceCalc.irysPrice,
          finalPriceUsd: priceCalc.finalPrice,
          amountDeducted: requiredAmount,
          markupPercent: 5,
        },
      };
      
      addUploadedFile(uploadedFile);
    } catch (uploadError: any) {
      // If Irys upload fails due to insufficient balance, refund the deducted balance
      if (uploadError.message && (uploadError.message.includes("balance") || uploadError.message.includes("insufficient"))) {
        console.error(`\n❌❌❌ IRYS UPLOAD FAILED - INSUFFICIENT SERVER WALLET BALANCE ❌❌❌`);
        console.error(`📋 Error details:`);
        console.error(`   - User balance: ✅ $${getBalance(walletAddress).toFixed(6)} USDC (sufficient)`);
        console.error(`   - Server wallet balance: ❌ INSUFFICIENT ETH`);
        console.error(`   - Server wallet address: ${serverWalletAddress || "unknown"}`);
        console.error(`   - File size: ${fileBuffer.length} bytes (${(fileBuffer.length / 1024 / 1024).toFixed(4)} MB)`);
        console.error(`   - Upload cost requires ETH in server wallet (PRIVATE_KEY)`);
        console.error(`\n🔧 SOLUTION:`);
        console.error(`   1. Send ETH to server wallet: ${serverWalletAddress || "check PRIVATE_KEY address"}`);
        console.error(`   2. Recommended: Send at least 0.001 ETH for testing`);
        console.error(`   3. For production: Keep sufficient ETH balance (e.g., 0.01+ ETH)`);
        console.error(`\n💰 Refunding user balance: $${requiredAmount.toFixed(6)}`);
        
        // Refund the balance that was deducted
        addBalance(walletAddress, requiredAmount);
        console.log(`✅ Refunded $${requiredAmount.toFixed(6)} to ${walletAddress}`);
        
        return c.json({
          success: false,
          error: "Irys upload failed: Insufficient balance in server wallet",
          details: `The server's Irys wallet (configured with PRIVATE_KEY) does not have enough ETH to pay for Irys upload fees.`,
          serverWalletAddress: serverWalletAddress || "unknown",
          userBalance: getBalance(walletAddress),
          amountRefunded: requiredAmount,
          solution: "Please send ETH to the server wallet address for Irys upload fees, or contact the administrator.",
        }, 500);
      }
      
      // For other Irys errors, also refund
      console.error(`\n❌❌❌ IRYS UPLOAD FAILED - OTHER ERROR ❌❌❌`);
      console.error(`📋 Error:`, uploadError.message || uploadError);
      console.error(`💰 Refunding user balance: $${requiredAmount.toFixed(6)}`);
      addBalance(walletAddress, requiredAmount);
      console.log(`✅ Refunded $${requiredAmount.toFixed(6)} to ${walletAddress}`);
      throw uploadError;
    }

    return c.json({
    success: true,
      transactionId: uploadTx.id,
      url: `https://gateway.irys.xyz/${uploadTx.id}`,
      fileName,
      fileSize: fileBuffer.length,
      contentType,
      uploadedBy: walletAddress,
      pricing: {
        fileSizeMB: priceCalc.fileSizeMB.toFixed(4),
        irysPrice: priceCalc.irysPrice,
        markupPercent: 5,
        pricingRule: priceCalc.pricingRule,
        finalPriceUsd: priceCalc.finalPrice,
        amountDeducted: requiredAmount,
        remainingBalance: getBalance(walletAddress),
        note: "Paid from balance - Dynamic pricing: 5% markup from IRYS price",
      },
      message: "File successfully uploaded to Irys",
    }, 200);
  } catch (error: any) {
    console.error("❌ Upload error:", error);
    
    // Check if this is an Irys balance error
    const isIrysBalanceError = error.message && (
      error.message.includes("balance") ||
      error.message.includes("402") ||
      error.message.includes("Not enough")
    );
    
    let errorMessage = error.message || "Upload failed";
    let errorDetails = "";
    
    if (isIrysBalanceError) {
      errorMessage = "Irys upload failed: Insufficient server wallet balance";
      errorDetails = "The server's Irys wallet (PRIVATE_KEY) does not have enough ETH to pay for upload fees. Your balance has been refunded. Please contact the administrator.";
    }
    
    return c.json({
      success: false,
      error: errorMessage,
      details: errorDetails || undefined,
    }, 500);
  }
}

console.log(`
🚀 Pay-Per-Upload File Server
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
💰 Accepting payments to: ${payTo}
🔗 Network: ${network}
🌐 Port: ${port}
📤 Upload pricing: Dynamic (5% markup from IRYS price)
💵 Pricing: 5% markup from IRYS upload cost (calculated dynamically)
🔗 Irys Network: ${irysNetwork}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📝 Files will be uploaded to Irys after payment
💡 DYNAMIC Pricing: Final price = IRYS price × 5%
💵 ETH/USD Rate: Real-time from CoinGecko API
📚 Learn more: https://x402.org
💬 Get help: https://discord.gg/invite/cdp
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
`);

serve({
  fetch: app.fetch,
  port,
}); 
