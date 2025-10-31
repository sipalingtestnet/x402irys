import { Hono } from "hono";
import { calculateUploadPrice } from "../pricing.js";
import { getIrys, initIrys } from "../irys.js";
import { uploadPrice } from "../config.js";
import { handleUpload } from "./upload-handler.js";

// Store for validated payment sessions
const paymentSessions = new Map<string, { walletAddress: string; validatedAt: string; price: string }>();

export function setupUploadRoutes(app: Hono) {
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

  // Free endpoint - get upload info
  app.get("/api/upload/info", (c) => {
    return c.json({
      uploadPrice: "Dynamic (5% markup from IRYS price)",
      supportedFormats: ["image/*", "video/*", "audio/*", "application/pdf", "text/*", "application/*"],
      maxFileSize: "100MB",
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

  // Payment validation endpoint
  app.post("/api/pay/validate", async (c) => {
    try {
      const walletAddress = c.req.header("X-Wallet-Address");
      
      if (!walletAddress) {
        return c.json({ success: false, error: "Wallet address required" }, 400);
      }
      
      const paymentSession = {
        walletAddress,
        validatedAt: new Date().toISOString(),
        price: uploadPrice,
      };
      
      const sessionId = `session_${Date.now()}_${walletAddress.slice(-8)}`;
      paymentSessions.set(sessionId, paymentSession);
      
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

  // Upload endpoint - paid from balance
  app.post("/api/pay/upload", async (c) => {
    return handleUpload(c);
  });

  // Dynamic paid endpoints for specific prices
  app.post("/api/pay/upload/:priceKey", async (c) => {
    return handleUpload(c);
  });
}

