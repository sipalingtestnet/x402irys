import * as fs from "fs";
import { balancesFilePath, topupPackagesPath, uploadedFilesPath } from "./config.js";

// Balance management
export function loadBalances(): Record<string, number> {
  try {
    if (fs.existsSync(balancesFilePath)) {
      const data = fs.readFileSync(balancesFilePath, "utf-8");
      return JSON.parse(data);
    }
    return {};
  } catch (error) {
    console.error("❌ Error loading balances:", error);
    return {};
  }
}

export function saveBalances(balances: Record<string, number>) {
  try {
    fs.writeFileSync(balancesFilePath, JSON.stringify(balances, null, 2));
  } catch (error) {
    console.error("❌ Error saving balances:", error);
    throw error;
  }
}

export function getBalance(walletAddress: string): number {
  const balances = loadBalances();
  return balances[walletAddress.toLowerCase()] || 0;
}

export function addBalance(walletAddress: string, amount: number) {
  const balances = loadBalances();
  const address = walletAddress.toLowerCase();
  balances[address] = (balances[address] || 0) + amount;
  saveBalances(balances);
  console.log(`💰 Added $${amount} to ${address}. New balance: $${balances[address]}`);
}

export function deductBalance(walletAddress: string, amount: number): boolean {
  const balances = loadBalances();
  const address = walletAddress.toLowerCase();
  const currentBalance = balances[address] || 0;
  
  if (currentBalance < amount) {
    return false;
  }
  
  balances[address] = currentBalance - amount;
  saveBalances(balances);
  console.log(`💸 Deducted $${amount} from ${address}. Remaining balance: $${balances[address]}`);
  return true;
}

// Topup packages
export function loadTopupPackages() {
  try {
    if (fs.existsSync(topupPackagesPath)) {
      const data = fs.readFileSync(topupPackagesPath, "utf-8");
      return JSON.parse(data);
    }
    // Default packages if file doesn't exist
    return {
      packages: [
        { id: "starter", name: "Starter Pack", price: 0.1, description: "Perfect for small uploads" },
        { id: "basic", name: "Basic Pack", price: 0.5, description: "Great for regular users" },
        { id: "standard", name: "Standard Pack", price: 1.0, description: "Best value for frequent uploads" },
        { id: "premium", name: "Premium Pack", price: 5.0, description: "For power users" },
        { id: "ultimate", name: "Ultimate Pack", price: 10.0, description: "Maximum value for heavy users" },
      ]
    };
  } catch (error) {
    console.error("❌ Error loading topup packages:", error);
    return { packages: [] };
  }
}

// Uploaded files management
export interface UploadedFile {
  id: string;
  fileName: string;
  fileSize: number;
  fileSizeMB: number;
  contentType: string;
  uploadedBy: string;
  uploadedAt: string;
  url: string;
  pricing: {
    irysPrice: number;
    finalPriceUsd: number;
    amountDeducted: number;
    markupPercent: number;
  };
}

export function loadUploadedFiles(): UploadedFile[] {
  try {
    if (fs.existsSync(uploadedFilesPath)) {
      const data = fs.readFileSync(uploadedFilesPath, "utf-8");
      return JSON.parse(data);
    }
    return [];
  } catch (error) {
    console.error("❌ Error loading uploaded files:", error);
    return [];
  }
}

export function saveUploadedFiles(files: UploadedFile[]) {
  try {
    fs.writeFileSync(uploadedFilesPath, JSON.stringify(files, null, 2));
  } catch (error) {
    console.error("❌ Error saving uploaded files:", error);
    throw error;
  }
}

export function addUploadedFile(file: UploadedFile) {
  const files = loadUploadedFiles();
  files.push(file);
  saveUploadedFiles(files);
  console.log(`📁 Saved uploaded file record: ${file.fileName} (${file.id})`);
}

