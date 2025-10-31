import { Hono } from "hono";
import { network, payTo, facilitatorUrl, irysNetwork } from "../config.js";
import { topupEndpoints } from "../middleware.js";
import { getIrys } from "../irys.js";

export function setupHealthRoutes(app: Hono) {
  // Free endpoint - health check
  app.get("/api/health", (c) => {
    return c.json({
      status: "ok",
      message: "Pay-per-upload file server running",
      config: {
        network,
        payTo,
        facilitator: facilitatorUrl,
        mode: "balance-topup",
        topupEndpoints: Object.keys(topupEndpoints),
        irysNetwork,
        irysReady: getIrys() !== null,
      },
    });
  });
}

