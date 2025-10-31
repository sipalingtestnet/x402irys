import { Hono } from "hono";
import { loadUploadedFiles } from "../storage.js";

export function setupFileRoutes(app: Hono) {
  // Free endpoint - get uploaded files list
  app.get("/api/uploaded-files", (c) => {
    try {
      const walletAddress = c.req.query("wallet");
      const files = loadUploadedFiles();
      
      let filteredFiles = files;
      if (walletAddress) {
        filteredFiles = files.filter(file => 
          file.uploadedBy.toLowerCase() === walletAddress.toLowerCase()
        );
      }
      
      filteredFiles.sort((a, b) => 
        new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime()
      );
      
      return c.json({
        success: true,
        totalFiles: filteredFiles.length,
        files: filteredFiles,
        walletFilter: walletAddress || "all",
      });
    } catch (error: any) {
      console.error("❌ Error getting uploaded files:", error);
      return c.json({
        success: false,
        error: error.message || "Failed to get uploaded files",
      }, 500);
    }
  });
}

