import { Hono } from "hono";
import { cors } from "hono/cors";
import { paymentMiddleware, Network } from "x402-hono";
import { facilitatorUrl, payTo, network } from "./config.js";
import { loadTopupPackages } from "./storage.js";

// Create dynamic payment endpoints for topup packages
function createTopupEndpoints() {
  const packages = loadTopupPackages();
  const endpoints: Record<string, { price: string; network: Network }> = {};
  
  packages.packages.forEach((pkg: any) => {
    const priceFormatted = `$${pkg.price.toFixed(2)}`;
    const packageIdLower = pkg.id.toLowerCase();
    
    endpoints[`/api/pay/topup/${packageIdLower}`] = {
      price: priceFormatted,
      network,
    };
    
    console.log(`💳 Topup endpoint: /api/pay/topup/${packageIdLower} -> ${priceFormatted}`);
  });
  
  return endpoints;
}

export const topupEndpoints = createTopupEndpoints();

export const dynamicPaymentEndpoints: Record<string, { price: string; network: Network }> = {
  ...topupEndpoints,
};

console.log(`\n📦 Registered ${Object.keys(topupEndpoints).length} topup endpoints with x402 payment middleware`);

// Logging middleware to track all requests
export function setupLoggingMiddleware(app: Hono) {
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
}

// Setup payment middleware
export function setupPaymentMiddleware(app: Hono) {
  app.use(
    paymentMiddleware(
      payTo,
      dynamicPaymentEndpoints,
      {
        url: facilitatorUrl,
      },
    ),
  );
}

// Setup CORS middleware
export function setupCorsMiddleware(app: Hono) {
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
}

