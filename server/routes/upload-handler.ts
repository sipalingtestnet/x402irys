import { calculateUploadPrice } from "../pricing.js";
import { getIrys, initIrys } from "../irys.js";
import { processUpload } from "./upload-process.js";

// Shared upload handler
export async function handleUpload(c: any) {
  try {
    const walletAddress = c.req.header("X-Wallet-Address");
    const requestContentType = c.req.header("Content-Type");
    const expectedPrice = c.req.query("price");
    const paymentSessionId = c.req.header("X-Payment-Session");
    
    console.log("📥 Upload request received:", {
      walletAddress,
      requestContentType,
      expectedPrice: expectedPrice || "not specified (using base price)",
      paymentSessionId: paymentSessionId || "none",
      hasBody: !!c.req.body,
    });
    
    if (!walletAddress) {
      return c.json({ success: false, error: "Wallet address required" }, 400);
    }

    let irys = getIrys();
    if (!irys) {
      await initIrys();
      irys = getIrys();
    }

    if (!irys) {
      return c.json({ success: false, error: "Irys not initialized" }, 500);
    }

    let body: any;
    try {
      body = await c.req.json();
      console.log("📦 Request body keys:", Object.keys(body));
    } catch (parseError: any) {
      try {
        body = await c.req.parseBody();
        console.log("📦 Parsed as form data, keys:", Object.keys(body));
      } catch (formError: any) {
        console.error("❌ Failed to parse body:", parseError, formError);
        return c.json({ 
          success: false, 
          error: `Failed to parse request body: ${parseError.message}` 
        }, 400);
      }
    }
    
    let fileBuffer: Buffer;
    let fileName: string;
    let fileSize: number;
    let contentType: string;
    
    if (body.fileData && body.fileName) {
      fileName = body.fileName;
      fileSize = body.fileSize || 0;
      contentType = body.fileType || "application/octet-stream";
      
      try {
        const base64Data = body.fileData.replace(/^data:.*,/, '');
        fileBuffer = Buffer.from(base64Data, 'base64');
        
        if (body.fileSize && fileBuffer.length !== body.fileSize) {
          console.warn(`⚠️ File size mismatch: expected ${body.fileSize}, got ${fileBuffer.length}`);
        }
      } catch (decodeError: any) {
        console.error("❌ Failed to decode base64 file data:", decodeError);
        return c.json({ 
          success: false, 
          error: `Failed to decode file data: ${decodeError.message}` 
        }, 400);
      }
      
      console.log("✅ File received (base64):", {
        name: fileName,
        size: fileBuffer.length,
        type: contentType,
      });
    } else if (body.file && body.file instanceof File) {
      const file = body.file as File;
      fileName = file.name || "uploaded-file";
      fileSize = file.size;
      contentType = file.type || "application/octet-stream";
      
      const arrayBuffer = await file.arrayBuffer();
      fileBuffer = Buffer.from(arrayBuffer);
      
      console.log("✅ File received (FormData):", {
        name: fileName,
        size: fileBuffer.length,
        type: contentType,
      });
    } else {
      console.error("❌ No file in request body. Body keys:", Object.keys(body));
      return c.json({ 
        success: false, 
        error: "No file provided. Expected 'fileData' (base64) or 'file' (FormData)." 
      }, 400);
    }

    const priceCalc = await calculateUploadPrice(fileBuffer.length);
    return await processUpload(c, irys, fileBuffer, fileName, contentType, walletAddress, priceCalc);
  } catch (error: any) {
    console.error("❌ Upload error:", error);
    
    const isIrysBalanceError = error.message && (
      error.message.includes("balance") ||
      error.message.includes("402") ||
      error.message.includes("Not enough")
    );
    
    let errorMessage = error.message || "Upload failed";
    let errorDetails = "";
    
    if (isIrysBalanceError) {
      errorMessage = "Irys upload failed: Insufficient server wallet balance";
      errorDetails = "The server's Irys wallet (PRIVATE_KEY) does not have enough ETH to pay for upload fees. Your balance has been refunded. Please contact the administrator.";
    }
    
    return c.json({
      success: false,
      error: errorMessage,
      details: errorDetails || undefined,
    }, 500);
  }
}

