// CoinGecko API untuk get harga ETH real-time
const COINGECKO_API_KEY = "CG-bmzy6MKCRQm7esGGHQpA8THB";
const COINGECKO_API_URL = "https://api.coingecko.com/api/v3";

let ethPriceCache: { price: number; timestamp: number } | null = null;
const CACHE_DURATION = 60000; // 1 menit

/**
 * Get harga ETH terkini dari CoinGecko
 */
export async function getEthPrice(): Promise<number> {
  // Check cache dulu
  if (
    ethPriceCache &&
    Date.now() - ethPriceCache.timestamp < CACHE_DURATION
  ) {
    return ethPriceCache.price;
  }

  try {
    const response = await fetch(
      `${COINGECKO_API_URL}/simple/price?ids=ethereum&vs_currencies=usd&x_cg_demo_api_key=${COINGECKO_API_KEY}`
    );

    if (!response.ok) {
      throw new Error(`CoinGecko API error: ${response.status}`);
    }

    const data = await response.json();
    const price = data.ethereum?.usd || 0;

    // Update cache
    ethPriceCache = {
      price,
      timestamp: Date.now(),
    };

    return price;
  } catch (error) {
    console.error("Error fetching ETH price:", error);
    // Return default price jika gagal (fallback)
    return 2000; // Default ~$2000
  }
}

/**
 * Convert ETH ke USD
 */
export function ethToUsd(ethAmount: number, ethPrice: number): number {
  return ethAmount * ethPrice;
}

/**
 * Format USD dengan comma separator
 */
export function formatUsd(amount: number): string {
  if (amount < 0.01) {
    return `< $0.01`;
  }
  if (amount < 1) {
    return `$${amount.toFixed(3)}`;
  }
  return `$${amount.toFixed(2)}`;
}

