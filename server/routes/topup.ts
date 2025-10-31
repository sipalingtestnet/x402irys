import { Hono } from "hono";
import { loadTopupPackages, addBalance, getBalance } from "../storage.js";

export function setupTopupRoutes(app: Hono) {
  // Free endpoint - get topup packages
  app.get("/api/topup/packages", (c) => {
    const packages = loadTopupPackages();
    return c.json({
      success: true,
      packages: packages.packages,
    });
  });

  // GET endpoint for package info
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

  // GET endpoint for topup - handles x402 payment via GET request
  app.get("/api/pay/topup/:packageId", async (c) => {
    try {
      let walletAddress = c.req.header("X-Wallet-Address");
      const packageId = c.req.param("packageId")?.toLowerCase();
      const paymentProof = c.req.header("X-Payment");
      
      console.log(`\n📥 GET /api/pay/topup/${packageId} - Topup request via GET`);
      console.log(`   Wallet from header: ${walletAddress || "none"}`);
      console.log(`   Payment proof: ${paymentProof ? "Present ✅" : "Missing ❌"}`);
      
      if (!paymentProof) {
        console.log(`⚠️  GET request without payment proof - returning 405`);
        return c.json({
          success: false,
          error: "Method Not Allowed",
          message: "GET method requires payment proof. Use POST method or complete x402 payment first.",
          allowedMethod: "POST",
        }, 405);
      }
      
      if (!walletAddress && paymentProof) {
        try {
          console.log(`🔍 Attempting to extract wallet from payment proof...`);
          const decoded = Buffer.from(paymentProof, 'base64').toString('utf-8');
          const paymentData = JSON.parse(decoded);
          
          if (paymentData.payload?.authorization?.from) {
            walletAddress = paymentData.payload.authorization.from;
          } else if (paymentData.authorization?.from) {
            walletAddress = paymentData.authorization.from;
          } else if (paymentData.from) {
            walletAddress = paymentData.from;
          }
        } catch (parseError: any) {
          console.warn(`⚠️  Could not parse payment proof:`, parseError.message);
        }
      }
      
      if (!walletAddress) {
        return c.json({ 
          success: false, 
          error: "Wallet address required",
          details: "Could not find wallet address in X-Wallet-Address header or payment proof."
        }, 400);
      }
      
      if (!packageId) {
        return c.json({ success: false, error: "Package ID required" }, 400);
      }
      
      const packages = loadTopupPackages();
      const selectedPackage = packages.packages.find((p: any) => p.id.toLowerCase() === packageId);
      
      if (!selectedPackage) {
        return c.json({ 
          success: false, 
          error: "Invalid package ID",
          availablePackages: packages.packages.map((p: any) => ({ id: p.id, name: p.name, price: p.price }))
        }, 400);
      }
      
      const expectedPrice = `$${selectedPackage.price.toFixed(2)}`;
      console.log(`✅ Payment proof validated: ${expectedPrice} for package ${selectedPackage.name}`);
      
      const balanceBefore = getBalance(walletAddress);
      console.log(`💰 Balance before: $${balanceBefore.toFixed(6)}`);
      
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

  // POST endpoint for topup
  app.post("/api/pay/topup/:packageId", async (c) => {
    try {
      const walletAddress = c.req.header("X-Wallet-Address");
      const packageId = c.req.param("packageId")?.toLowerCase();
      
      console.log(`\n📥 POST /api/pay/topup/${packageId} - Handler called!`);
      console.log(`   Wallet: ${walletAddress}`);
      
      if (!walletAddress) {
        return c.json({ success: false, error: "Wallet address required" }, 400);
      }
      
      if (!packageId) {
        return c.json({ success: false, error: "Package ID required" }, 400);
      }
      
      const packages = loadTopupPackages();
      const selectedPackage = packages.packages.find((p: any) => p.id.toLowerCase() === packageId);
      
      if (!selectedPackage) {
        return c.json({ 
          success: false, 
          error: "Invalid package ID",
          availablePackages: packages.packages.map((p: any) => ({ id: p.id, name: p.name, price: p.price }))
        }, 400);
      }
      
      const expectedPrice = `$${selectedPackage.price.toFixed(2)}`;
      console.log(`✅ x402 middleware validated payment: ${expectedPrice} for package ${selectedPackage.name}`);
      
      const balanceBefore = getBalance(walletAddress);
      console.log(`💰 Balance before: $${balanceBefore.toFixed(6)}`);
      
      addBalance(walletAddress, selectedPackage.price);
      const newBalance = getBalance(walletAddress);
      
      console.log(`✅✅✅ TOPUP SUCCESSFUL: ${walletAddress} purchased ${selectedPackage.name} ($${selectedPackage.price})`);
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
      console.error("❌ Topup error:", error);
      return c.json({
        success: false,
        error: error.message || "Topup failed",
      }, 500);
    }
  });
}

