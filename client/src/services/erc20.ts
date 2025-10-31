import { createPublicClient, http } from 'viem';
import { baseSepolia } from 'viem/chains';

const ERC20_ABI = [
  {
    name: 'balanceOf',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ name: 'balance', type: 'uint256' }],
  },
  {
    name: 'decimals',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint8' }],
  },
  {
    name: 'symbol',
    type: 'function',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'string' }],
  },
];

const publicClient = createPublicClient({
  chain: baseSepolia,
  transport: http('https://sepolia.base.org'),
});

export async function getErc20Balance(params: { tokenAddress: `0x${string}`; walletAddress: `0x${string}`; }): Promise<{ balance: string; formatted: string; decimals: number; symbol: string; }>
{
  const { tokenAddress, walletAddress } = params;
  const [rawBalance, decimals, symbol] = await Promise.all([
    publicClient.readContract({
      address: tokenAddress,
      abi: ERC20_ABI as any,
      functionName: 'balanceOf',
      args: [walletAddress],
    }) as Promise<bigint>,
    publicClient.readContract({
      address: tokenAddress,
      abi: ERC20_ABI as any,
      functionName: 'decimals',
      args: [],
    }) as Promise<number>,
    publicClient.readContract({
      address: tokenAddress,
      abi: ERC20_ABI as any,
      functionName: 'symbol',
      args: [],
    }) as Promise<string>,
  ]);

  const divisor = BigInt(10) ** BigInt(decimals);
  const integerPart = rawBalance / divisor;
  const fractionalPart = rawBalance % divisor;

  const fractionalStr = fractionalPart.toString().padStart(decimals, '0').slice(0, decimals);
  const formatted = decimals > 0
    ? `${integerPart.toString()}.${fractionalStr}`.replace(/\.0+$/, '')
    : integerPart.toString();

  return {
    balance: rawBalance.toString(),
    formatted,
    decimals,
    symbol,
  };
}


