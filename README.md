# Permanent Storage - Decentralized File Upload

> 💾 **Upload files to permanent decentralized storage using x402 payments**

A web application for uploading files to Irys decentralized storage. Users top up their balance via x402 micropayments, then upload files which are permanently stored on Irys blockchain-based storage.

## What This Does

- **Top Up Balance**: Purchase top-up packages using x402 payments (USDC on Base Sepolia)
- **Upload Files**: Upload any file type to Irys decentralized storage
- **Dynamic Pricing**: Automatic pricing calculation based on Irys upload costs (5% markup)
- **View History**: See all your uploaded files with transaction details
- **Permanent Storage**: Files are stored permanently on Irys blockchain network

## Current Features

- ✅ **Balance System** - Top up your account balance, then use it for uploads
- ✅ **Top-Up Packages** - Predefined packages ($0.10, $0.50, $1.00, $5.00, $10.00)
- ✅ **x402 Payments** - Instant, no-fee micropayments for top-ups
- ✅ **Dynamic File Pricing** - Prices calculated dynamically based on Irys costs (5% markup)
- ✅ **Irys Integration** - Files uploaded to permanent decentralized storage
- ✅ **File History** - View all uploaded files with metadata
- ✅ **Balance Management** - Automatic balance deduction on upload
- ✅ **Real-time Pricing** - ETH/USD rates from CoinGecko API
- ✅ **Multiple File Types** - Support for images, videos, PDFs, and more

## What is x402?

x402 is a payments protocol for the internet built on HTTP. It enables:
- **1 line of code** to accept digital dollars
- **No fees**, 2 second settlement
- **$0.001 minimum** payments

Learn more at [x402.org](https://x402.org) or check out the [GitHub repository](https://github.com/coinbase/x402).

## Quick Start

### 1. Install Dependencies

```bash
npm run install:all
```

This installs dependencies for both server and client.

### 2. Configure the Server

Create `server/.env`:

```env
FACILITATOR_URL=https://x402.org/facilitator
NETWORK=base-sepolia
ADDRESS=0x_YOUR_WALLET_ADDRESS_HERE
PRIVATE_KEY=0x_YOUR_PRIVATE_KEY_FOR_IRYS
PORT=3001
IRYS_NETWORK=devnet
```

**Important**: 
- `ADDRESS` is your wallet address that will receive x402 payments (top-ups)
- `PRIVATE_KEY` is used to sign Irys uploads (keep this secure!)
- `IRYS_NETWORK` can be `devnet` (for testing) or `mainnet` (for production)

### 3. Run Both Server and Client

```bash
npm run dev
```

This starts:
- Server on http://localhost:3001
- Client on http://localhost:5173

## How It Works

### Upload Flow

1. **Connect Wallet**: Connect your browser wallet (e.g., Coinbase Wallet, MetaMask)
2. **Top Up Balance**: Purchase a top-up package using x402 payment
3. **Select File**: Choose a file to upload
4. **Check Balance**: System checks if you have sufficient balance
5. **Upload**: File is uploaded to Irys and balance is deducted
6. **Get Link**: Receive permanent Irys gateway URL for your file

### Pricing Model

- **Top-Up Packages**: Fixed prices ($0.10, $0.50, $1.00, $5.00, $10.00)
- **File Uploads**: Dynamic pricing = Irys upload cost × 1.05 (5% markup)
  - Prices calculated in real-time based on:
    - File size (in bytes)
    - Current ETH/USD exchange rate (CoinGecko API)
    - Irys network fees

## API Endpoints

### Free Endpoints

- `GET /api/health` - Server health check
- `GET /api/upload/info` - Get upload information and pricing rules
- `GET /api/upload/estimate?fileSize=BYTES` - Get price estimate for file upload
- `GET /api/topup/packages` - Get available top-up packages
- `GET /api/balance?wallet=ADDRESS` - Get user balance
- `GET /api/uploaded-files?wallet=ADDRESS` - Get list of uploaded files

### Paid Endpoints (x402)

- `POST /api/pay/topup/:packageId` - Purchase a top-up package
  - Package IDs: `starter`, `basic`, `standard`, `premium`, `ultimate`
  - Example: `/api/pay/topup/starter` ($0.10)

### Balance-Based Endpoints

- `POST /api/pay/upload` - Upload a file (deducts from balance)

## Testing

1. Get Base Sepolia ETH from [Coinbase Faucet](https://www.coinbase.com/faucets/base-ethereum-sepolia-faucet)
2. Get Base Sepolia USDC from [Circle Faucet](https://faucet.circle.com/)
3. Connect browser wallet to the app
4. Top up your balance using one of the packages
5. Upload a file and watch it get stored on Irys

## Configuration

### Top-Up Packages

Edit `server/topup-packages.json`:

```json
{
  "packages": [
    { "id": "starter", "name": "Starter Pack", "price": 0.1, "description": "Perfect for small uploads" },
    { "id": "basic", "name": "Basic Pack", "price": 0.5, "description": "Great for regular users" },
    { "id": "standard", "name": "Standard Pack", "price": 1.0, "description": "Best value for frequent uploads" },
    { "id": "premium", "name": "Premium Pack", "price": 5.0, "description": "For power users" },
    { "id": "ultimate", "name": "Ultimate Pack", "price": 10.0, "description": "Maximum value for heavy users" }
  ]
}
```

### Pricing Configuration

Edit `server/.env`:

```env
PRICE_UNDER_1MB=0.0001    # Fallback price for files < 1MB (not used with dynamic pricing)
PRICE_OVER_1MB=0.001      # Fallback price for files >= 1MB (not used with dynamic pricing)
```

**Note**: The app uses dynamic pricing (5% markup from Irys), so these fallback values are only used if Irys price calculation fails.

## Architecture

```
Client (React + Viem + x402-axios)
  ↓
  Connects wallet
  ↓
  Tops up balance (x402 payment)
  ↓
  Uploads file (balance deducted)
  ↓
Server (Hono + x402-hono)
  ↓
  Validates balance
  ↓
  Uploads to Irys
  ↓
Returns permanent file URL
```

## Data Storage

- **Balances**: Stored in `server/balances.json` (wallet address → balance mapping)
- **Uploaded Files**: Stored in `server/uploaded-files.json` (file metadata and URLs)
- **Top-Up Packages**: Stored in `server/topup-packages.json` (package configurations)

**Note**: For production, consider using a database instead of JSON files.

## File Access

Uploaded files are accessible via Irys gateway:
- URL format: `https://gateway.irys.xyz/{transactionId}`
- Files are permanently stored on Irys network
- No expiration or deletion

## Requirements

### Server Wallet Requirements

The server wallet (configured with `PRIVATE_KEY`) needs ETH for:
- Irys upload gas fees
- Transaction costs

**Recommended minimum balance**: 0.001 ETH for testing, 0.01+ ETH for production

### Client Wallet Requirements

User wallets need:
- Base Sepolia USDC for top-up payments
- USDC is used for x402 payments (top-ups)

## Use Cases

This application is perfect for:

- **Content Creators**: Store media files permanently
- **Developers**: Host static assets on decentralized storage
- **Archivists**: Preserve files on blockchain-based storage
- **NFT Projects**: Store metadata and media files
- **DApps**: Permanent storage for application assets

## Future Enhancements

- [ ] Database persistence (replace JSON files)
- [ ] Multiple payment tokens (beyond USDC)
- [ ] Batch upload support
- [ ] File versioning
- [ ] Custom top-up amounts
- [ ] Admin dashboard
- [ ] Analytics and usage statistics
- [ ] File access control/permissions
- [ ] Folder organization

## Troubleshooting

### "Insufficient balance" error

- Top up your balance first using one of the packages
- Check your balance using the balance display in the header

### "Irys upload failed: Insufficient server wallet balance"

- The server's wallet (PRIVATE_KEY) needs ETH for Irys upload fees
- Send ETH to the server wallet address (check server logs for the address)

### "Failed to initialize Irys"

- Check that `PRIVATE_KEY` is set correctly in `.env`
- Verify network connectivity to Irys endpoints
- Ensure `IRYS_NETWORK` is set to `devnet` for testing

## Get Help

Building something with x402? We're here to help!

- 📚 **Documentation**: [x402.org](https://x402.org)
- 💻 **Source Code**: [github.com/coinbase/x402](https://github.com/coinbase/x402)
- 💬 **Community**: [Join our Discord](https://discord.gg/invite/cdp)
- 🐛 **Issues**: [GitHub Issues](https://github.com/coinbase/x402/issues)

## License

This app is open source and available under the same license as the x402 protocol.

---

**Start storing files permanently on decentralized storage!** 💾✨
