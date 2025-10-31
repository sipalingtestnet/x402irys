import { ethers } from "ethers";
import { getEthPrice } from "./coingecko.js";
import { getIrys, initIrys } from "./irys.js";

// Helper function to get IRYS price for file upload
export async function getIrysPrice(fileSizeBytes: number): Promise<number> {
  try {
    let irys = getIrys();
    if (!irys) {
      await initIrys();
      irys = getIrys();
    }
    
    if (!irys) {
      throw new Error("Irys not initialized");
    }
    
    await irys.ready();
    
    const priceInWei = await irys.utils.getPrice("ethereum", fileSizeBytes);
    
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
    
    const priceInEth = Number(ethers.formatEther(priceInWeiNum.toString()));
    const ethUsdRate = await getEthPrice();
    const priceInUsd = priceInEth * ethUsdRate;
    
    console.log(`💵 IRYS price calculation: ${fileSizeBytes} bytes = ${priceInWeiNum.toString()} wei = ${priceInEth.toFixed(10)} ETH @ $${ethUsdRate.toFixed(2)}/ETH (CoinGecko) = $${priceInUsd.toFixed(6)} USD`);
    
    return priceInUsd;
  } catch (error: any) {
    console.error("❌ Error getting Irys price:", error);
    console.error("   Error details:", error.message);
    
    const fileSizeMB = fileSizeBytes / 1024 / 1024;
    const fallbackPricePerMB = 0.0001;
    const fallbackPrice = fileSizeMB * fallbackPricePerMB;
    
    console.warn(`⚠️ Using fallback Irys price: $${fallbackPrice.toFixed(6)} (based on ${fileSizeMB.toFixed(4)} MB)`);
    
    return fallbackPrice;
  }
}

// Helper function to calculate upload price based on file size
export async function calculateUploadPrice(fileSizeBytes: number): Promise<{ 
  finalPrice: number; 
  finalPriceFormatted: string; 
  fileSizeMB: number; 
  pricingRule: string; 
  irysPrice: number 
}> {
  const fileSizeMB = fileSizeBytes / 1024 / 1024;
  const irysPrice = await getIrysPrice(fileSizeBytes);
  const markupPercent = 0.05;
  const finalPrice = irysPrice * (1 + markupPercent);
  const pricingRule = "dynamic_5pct_markup";
  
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

