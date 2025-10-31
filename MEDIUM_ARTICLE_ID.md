# Implementasi X402 dengan Irys: Membangun Sistem Penyimpanan Permanen dengan Micropayments

## Pendahuluan

Dalam artikel ini, kita akan menjelajahi bagaimana **X402**, protokol pembayaran micropayment yang revolusioner, terintegrasi dengan **Irys**, platform penyimpanan data terdesentralisasi, untuk menciptakan sistem upload file dengan pembayaran instan tanpa biaya transaksi.

![Arsitektur X402 + Irys](https://via.placeholder.com/800x400?text=X402+%2B+Irys+Architecture)
*Diagram arsitektur sistem X402 + Irys*

## Apa Itu X402 dan Irys?

### X402: Protokol Pembayaran untuk Internet

**X402** adalah protokol pembayaran yang dibangun di atas HTTP, memungkinkan developer untuk menerima pembayaran digital hanya dengan **1 baris kode**. Fitur utama X402:

- ✅ **Tanpa biaya transaksi**
- ✅ **Settlement dalam 2 detik**
- ✅ **Minimum pembayaran $0.001**
- ✅ **Built on Base Sepolia** (testnet)

X402 menggunakan HTTP status code **402 Payment Required** untuk mengindikasikan bahwa sebuah resource memerlukan pembayaran.

### Irys: Penyimpanan Data Permanen di Blockchain

**Irys** (sebelumnya Arweave) adalah platform penyimpanan data permanen yang memanfaatkan teknologi blockchain. Setiap file yang di-upload ke Irys akan tersimpan **permanen** dan tidak dapat dihapus.

## Bagaimana X402 dan Irys Bekerja Bersama?

### Arsitektur Sistem

Sistem ini menggunakan **dual-payment model**:

1. **Top-Up dengan X402**: User melakukan top-up balance menggunakan X402 micropayments
2. **Upload dengan Balance**: File di-upload ke Irys menggunakan balance yang sudah di-top-up

```mermaid
graph LR
    A[User Wallet] -->|X402 Payment| B[Top-Up Endpoint]
    B -->|Add Balance| C[Balance System]
    C -->|Check Balance| D[Upload Endpoint]
    D -->|Upload File| E[Irys Storage]
    E -->|Return URL| F[Permanent File URL]
```

### Flow Lengkap

#### 1. Top-Up Flow (Menggunakan X402)

```typescript
// client/src/services/api.ts
topupBalance: async (packageId: string) => {
  const normalizedPackageId = packageId.toLowerCase();
  // x402 interceptor akan menangani pembayaran otomatis
  const response = await apiClient.post(
    `/api/pay/topup/${normalizedPackageId}`, 
    {},
    { headers: getHeaders() }
  );
  return response.data;
}
```

**Penjelasan Flow:**
1. User memilih package top-up (misalnya $0.10, $0.50, $1.00)
2. Client mengirim POST request ke `/api/pay/topup/:packageId`
3. x402 interceptor menangkap request
4. Jika belum ada pembayaran, x402 menampilkan UI pembayaran
5. User membayar menggunakan USDC
6. x402 otomatis retry request dengan payment proof
7. Server memvalidasi pembayaran dan menambahkan balance

**Code di GitHub:**
```bash
# File: client/src/services/api.ts (lines 82-103)
# File: client/src/components/Topup.tsx (lines 60-132)
# File: server/index.ts (lines 688-768)
```

#### 2. Upload Flow (Menggunakan Balance)

```typescript
// client/src/services/api.ts
uploadFile: async (file: File, expectedPrice?: string) => {
  // Konversi file ke base64 untuk JSON transmission
  const arrayBuffer = await file.arrayBuffer();
  const base64 = btoa(
    new Uint8Array(arrayBuffer).reduce(
      (data, byte) => data + String.fromCharCode(byte),
      ''
    )
  );
  
  const payload = {
    fileName: file.name,
    fileSize: file.size,
    fileType: file.type || 'application/octet-stream',
    fileData: base64,
    expectedPrice: priceToPay,
  };
  
  // Upload endpoint menggunakan balance (bukan x402 langsung)
  const response = await apiClient.post("/api/pay/upload", payload);
  return response.data;
}
```

**Penjelasan Flow:**
1. User memilih file untuk di-upload
2. Client menghitung estimasi harga berdasarkan ukuran file
3. Client mengecek balance user
4. Jika balance cukup, client mengirim file (base64) ke server
5. Server memotong balance
6. Server meng-upload file ke Irys
7. Server mengembalikan permanent URL

**Code di GitHub:**
```bash
# File: client/src/services/api.ts (lines 107-158)
# File: server/index.ts (lines 842-1171)
```

## Implementasi Detail

### Server-Side: Payment Middleware

Server menggunakan `x402-hono` middleware untuk memvalidasi pembayaran:

```typescript
// server/index.ts
import { paymentMiddleware, Network, Resource } from "x402-hono";

// Konfigurasi payment endpoints
const dynamicPaymentEndpoints: Record<string, { price: string; network: Network }> = {
  "/api/pay/topup/starter": { price: "$0.10", network: "base-sepolia" },
  "/api/pay/topup/basic": { price: "$0.50", network: "base-sepolia" },
  "/api/pay/topup/standard": { price: "$1.00", network: "base-sepolia" },
  "/api/pay/topup/premium": { price: "$5.00", network: "base-sepolia" },
  "/api/pay/topup/ultimate": { price: "$10.00", network: "base-sepolia" },
};

// Apply middleware
app.use(
  paymentMiddleware(
    payTo, // Address yang menerima pembayaran
    dynamicPaymentEndpoints,
    {
      url: facilitatorUrl, // https://x402.org/facilitator
    }
  )
);
```

**Code di GitHub:**
```bash
# File: server/index.ts (lines 5, 20-28, 298-309)
```

### Server-Side: Irys Integration

```typescript
// server/index.ts
import Irys from "@irys/sdk";
import { ethers } from "ethers";

// Initialize Irys
async function initIrys() {
  const provider = new ethers.JsonRpcProvider(
    network === "base-sepolia" 
      ? "https://sepolia.base.org" 
      : "https://mainnet.base.org"
  );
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
  
  return irys;
}

// Upload file ke Irys
async function uploadToIrys(fileBuffer: Buffer, fileName: string, contentType: string) {
  const tags = [
    { name: "Content-Type", value: contentType },
    { name: "FileName", value: fileName },
    { name: "Upload-Time", value: new Date().toISOString() },
  ];
  
  const uploadTx = await irys.upload(fileBuffer, { tags });
  
  return {
    transactionId: uploadTx.id,
    url: `https://gateway.irys.xyz/${uploadTx.id}`,
  };
}
```

**Code di GitHub:**
```bash
# File: server/index.ts (lines 54-100, 1024-1066)
```

### Client-Side: x402 Payment Interceptor

Client menggunakan `x402-axios` untuk intercept HTTP requests dan menangani pembayaran:

```typescript
// client/src/services/api.ts
import { withPaymentInterceptor } from "x402-axios";

// Base axios instance
const baseApiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

// Update API client dengan wallet untuk x402 interceptor
export function updateApiClient(walletClient: WalletClient | null) {
  if (walletClient && walletClient.account) {
    // Create axios instance dengan x402 payment interceptor
    apiClient = withPaymentInterceptor(baseApiClient, walletClient);
    currentWalletAddress = walletClient.account.address;
  } else {
    apiClient = baseApiClient;
    currentWalletAddress = null;
  }
}
```

**Code di GitHub:**
```bash
# File: client/src/services/api.ts (lines 1-33)
```

### Dynamic Pricing dengan Irys

Sistem menggunakan dynamic pricing yang menghitung harga berdasarkan biaya Irys:

```typescript
// server/index.ts
async function calculateUploadPrice(fileSizeBytes: number) {
  // Get Irys price secara dinamis
  const irysPrice = await getIrysPrice(fileSizeBytes);
  
  // Hitung 5% markup dari Irys price
  const markupPercent = 0.05; // 5%
  const finalPrice = irysPrice * (1 + markupPercent);
  
  // Get ETH/USD rate dari CoinGecko
  const ethUsdRate = await getEthPrice();
  
  return {
    finalPrice,
    finalPriceFormatted: `$${finalPrice.toFixed(6)}`,
    irysPrice,
    markupPercent,
  };
}
```

**Code di GitHub:**
```bash
# File: server/index.ts (lines 332-388, 390-419)
```

## Struktur Project

```
pay-per-reveal-x402-main/
├── client/                    # React frontend
│   ├── src/
│   │   ├── components/
│   │   │   ├── FileUpload.tsx     # Upload component
│   │   │   ├── Topup.tsx          # Top-up component
│   │   │   └── WalletConnect.tsx  # Wallet connection
│   │   ├── services/
│   │   │   ├── api.ts             # API client dengan x402
│   │   │   └── erc20.ts           # ERC20 token utilities
│   │   └── contexts/
│   │       └── WalletContext.tsx  # Wallet context
│   └── package.json
│
└── server/                    # Hono backend
    ├── index.ts               # Main server dengan x402 + Irys
    ├── coingecko.ts          # ETH price fetching
    ├── balances.json         # User balances storage
    └── uploaded-files.json   # File metadata storage
```

**Repository GitHub:**
```bash
https://github.com/your-username/pay-per-reveal-x402-main
```

## Keunggulan Integrasi Ini

### 1. User Experience yang Mulus
- User hanya perlu top-up sekali
- Upload berikutnya menggunakan balance (tidak perlu approval setiap kali)
- Harga yang transparan dan dinamis

### 2. Efisiensi Biaya
- X402: Tidak ada biaya transaksi
- Irys: Biaya storage yang kompetitif (~$0.0001 per MB)
- Dynamic pricing: Harga mengikuti kondisi pasar

### 3. Skalabilitas
- Sistem balance mengurangi jumlah transaksi blockchain
- Batch upload bisa dilakukan tanpa approval berulang
- Server-side Irys upload mengurangi beban client

### 4. Transparansi
- Semua file tersimpan permanen di Irys
- Transaction ID dapat di-trace
- Metadata lengkap tersimpan

## Cara Menggunakan

### 1. Setup Environment

```bash
# Install dependencies
npm run install:all

# Setup server .env
cd server
cat > .env << EOF
FACILITATOR_URL=https://x402.org/facilitator
NETWORK=base-sepolia
ADDRESS=0x_YOUR_WALLET_ADDRESS_HERE
PRIVATE_KEY=0x_YOUR_PRIVATE_KEY_FOR_IRYS
PORT=3001
IRYS_NETWORK=devnet
EOF
```

**Code di GitHub:**
```bash
# File: README.md (lines 46-63)
```

### 2. Run Application

```bash
npm run dev
```

Ini akan start:
- Server di `http://localhost:3001`
- Client di `http://localhost:5173`

### 3. Test Flow

1. Connect wallet (Coinbase Wallet, MetaMask, dll)
2. Top-up balance menggunakan salah satu package
3. Upload file dan dapatkan permanent URL

## Diagram Flow Lengkap

![Complete Flow Diagram](https://via.placeholder.com/1200x800?text=Complete+Flow+Diagram)

**Caption:** Flow lengkap dari top-up hingga upload file menggunakan X402 dan Irys.

## Kesimpulan

Integrasi X402 dengan Irys menciptakan solusi yang powerful untuk sistem pembayaran dan penyimpanan file:

- **X402** menyediakan micropayment yang instan dan tanpa biaya
- **Irys** menyediakan penyimpanan permanen yang terdesentralisasi
- Kombinasi keduanya menghasilkan user experience yang superior

### Sumber Daya

- 📚 **X402 Documentation**: [x402.org](https://x402.org)
- 💻 **Source Code**: [GitHub Repository](https://github.com/your-username/pay-per-reveal-x402-main)
- 💬 **Community**: [Discord](https://discord.gg/invite/cdp)
- 🌐 **Irys Documentation**: [docs.irys.xyz](https://docs.irys.xyz)

---

**Penulis**: [Nama Anda]  
**Tanggal**: [Tanggal]  
**Tags**: #X402 #Irys #Blockchain #Micropayments #Web3 #DecentralizedStorage

