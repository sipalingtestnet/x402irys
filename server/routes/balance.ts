import { Hono } from "hono";
import { getBalance } from "../storage.js";

export function setupBalanceRoutes(app: Hono) {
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
}

