import { ethers } from "ethers";
import { getBalance, deductBalance, addBalance, addUploadedFile, type UploadedFile } from "../storage.js";
import { network } from "../config.js";

export async function processUpload(
  c: any,
  irys: any,
  fileBuffer: Buffer,
  fileName: string,
  contentType: string,
  walletAddress: string,
  priceCalc: any
) {
  const fileSizeMB = priceCalc.fileSizeMB;
  const requiredAmount = priceCalc.finalPrice;
  
  const currentBalance = getBalance(walletAddress);
  
  console.log(`💰 Calculated price for ${fileBuffer.length} bytes (${fileSizeMB.toFixed(4)} MB):`);
  console.log(`   IRYS price: $${priceCalc.irysPrice.toFixed(6)}`);
  console.log(`   Final price: ${priceCalc.finalPriceFormatted} USDC (5% markup from IRYS)`);
  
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
  
  const deducted = deductBalance(walletAddress, requiredAmount);
  if (!deducted) {
    return c.json({
      success: false,
      error: "Failed to deduct balance",
    }, 500);
  }
  
  console.log(`✅ Balance deducted. Remaining balance: $${getBalance(walletAddress).toFixed(6)}`);
  
  console.log(`📤 Uploading file to Irys: ${fileName} (${fileBuffer.length} bytes) from ${walletAddress}`);

  const tags = [
    { name: "Content-Type", value: contentType },
    { name: "FileName", value: fileName },
    { name: "Uploader", value: walletAddress },
    { name: "Upload-Time", value: new Date().toISOString() },
  ];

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
    if (uploadError.message && (uploadError.message.includes("balance") || uploadError.message.includes("insufficient"))) {
      console.error(`\n❌❌❌ IRYS UPLOAD FAILED - INSUFFICIENT SERVER WALLET BALANCE ❌❌❌`);
      console.error(`💰 Refunding user balance: $${requiredAmount.toFixed(6)}`);
      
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
}

