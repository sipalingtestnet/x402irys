import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { initIrys } from "./irys.js";
import { setupCorsMiddleware, setupLoggingMiddleware, setupPaymentMiddleware } from "./middleware.js";
import { setupHealthRoutes } from "./routes/health.js";
import { setupBalanceRoutes } from "./routes/balance.js";
import { setupTopupRoutes } from "./routes/topup.js";
import { setupUploadRoutes } from "./routes/upload.js";
import { setupFileRoutes } from "./routes/files.js";
import { port, network, payTo, irysNetwork } from "./config.js";

const app = new Hono();

// Setup middleware
setupCorsMiddleware(app);
setupLoggingMiddleware(app);
setupPaymentMiddleware(app);

// Setup routes
setupHealthRoutes(app);
setupBalanceRoutes(app);
setupTopupRoutes(app);
setupUploadRoutes(app);
setupFileRoutes(app);

// Initialize Irys on startup
initIrys().catch(console.error);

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

console.log(`\n💰 Payment endpoints configured:`);
console.log(`   - Upload: /api/pay/upload (dynamic pricing)`);
console.log(`💡 DYNAMIC Pricing: 5% markup from IRYS price`);
console.log(`   - Prices are calculated dynamically based on IRYS upload cost`);
console.log(`   - Final price = IRYS price × 5%`);

serve({
  fetch: app.fetch,
  port,
});
