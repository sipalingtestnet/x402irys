import { config } from "dotenv";
import { Network, Resource } from "x402-hono";
import * as path from "path";
import { fileURLToPath } from "url";

config();

// ES module compatible __dirname
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Configuration from environment variables
export const facilitatorUrl = process.env.FACILITATOR_URL as Resource || "https://x402.org/facilitator";
export const payTo = process.env.ADDRESS as `0x${string}`;
export const network = (process.env.NETWORK as Network) || "base-sepolia";
export const port = parseInt(process.env.PORT || "3001");
export const privateKey = process.env.PRIVATE_KEY as string;
export const priceUnder1MB = parseFloat(process.env.PRICE_UNDER_1MB || "0.0001");
export const priceOver1MB = parseFloat(process.env.PRICE_OVER_1MB || "0.001");
export const irysNetwork = process.env.IRYS_NETWORK || "devnet";
export const uploadPrice = process.env.UPLOAD_PRICE || "$0.001";

// File paths
export const balancesFilePath = path.join(__dirname, "balances.json");
export const topupPackagesPath = path.join(__dirname, "topup-packages.json");
export const uploadedFilesPath = path.join(__dirname, "uploaded-files.json");

// Validation
if (!payTo) {
  console.error("❌ Please set your wallet ADDRESS in the .env file");
  process.exit(1);
}

if (!privateKey) {
  console.error("❌ Please set PRIVATE_KEY in the .env file for Irys uploads");
  process.exit(1);
}

