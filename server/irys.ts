import Irys from "@irys/sdk";
import { ethers } from "ethers";
import { network, privateKey, irysNetwork } from "./config.js";

// Initialize Irys client
let irys: any = null;

export async function initIrys() {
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

export function getIrys() {
  return irys;
}

export function setIrys(instance: any) {
  irys = instance;
}

