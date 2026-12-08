export interface Web3ConnectResult {
  address: string;
  chainId: string;
  chainName: string;
  providerName: string;
  nativeBalance: string;
  signature?: string;
  verified: boolean;
}

interface Eip1193Provider {
  isMetaMask?: boolean;
  isTrust?: boolean;
  isCoinbaseWallet?: boolean;
  isOkxWallet?: boolean;
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
}

const CHAIN_NAMES: Record<string, string> = {
  '0x1': 'Ethereum Mainnet',
  '0x38': 'BNB Smart Chain',
  '0x89': 'Polygon Mainnet',
  '0xa4b1': 'Arbitrum One',
  '0xa': 'Optimism',
  '0x2105': 'Base Mainnet',
  '0xaa36a7': 'Sepolia Testnet',
  '0xtron': 'TRON (TRC-20)',
};

export function getChainName(chainId: string): string {
  const lower = chainId.toLowerCase();
  return CHAIN_NAMES[lower] || `Chain (${chainId})`;
}

export function detectWalletProvider(): {
  provider: Eip1193Provider | null;
  providerName: string;
} {
  if (typeof window === 'undefined') {
    return { provider: null, providerName: 'Manual Web3 Binding' };
  }
  const win = window as unknown as {
    ethereum?: Eip1193Provider;
    tronWeb?: { defaultAddress?: { base58?: string } };
  };
  if (win.ethereum && typeof win.ethereum.request === 'function') {
    const p = win.ethereum;
    const providerName = p.isMetaMask
      ? 'MetaMask'
      : p.isTrust
      ? 'Trust Wallet'
      : p.isOkxWallet
      ? 'OKX Wallet'
      : p.isCoinbaseWallet
      ? 'Coinbase Wallet'
      : 'Browser Web3 Wallet';
    return { provider: p, providerName };
  }
  return { provider: null, providerName: 'External Web3 Address' };
}

export async function connectInjectedWeb3Wallet(): Promise<Web3ConnectResult> {
  const { provider, providerName } = detectWalletProvider();
  if (!provider) {
    throw new Error('NO_INJECTED_WALLET');
  }

  const accounts = (await provider.request({ method: 'eth_requestAccounts' })) as string[];
  const address = accounts?.[0];
  if (!address) {
    throw new Error('No wallet account was authorized.');
  }

  const chainId = String((await provider.request({ method: 'eth_chainId' })) || '0x1');
  const chainName = getChainName(chainId);

  let nativeBalance = '0.0000 ETH';
  try {
    const hexBal = String(
      (await provider.request({
        method: 'eth_getBalance',
        params: [address, 'latest'],
      })) || '0x0'
    );
    const wei = BigInt(hexBal);
    const ethVal = Number(wei) / 1e18;
    const unit = chainId.toLowerCase() === '0x38' ? 'BNB' : chainId.toLowerCase() === '0x89' ? 'POL' : 'ETH';
    nativeBalance = `${ethVal.toFixed(4)} ${unit}`;
  } catch {
    nativeBalance = '0.0000 ETH';
  }

  let signature: string | undefined;
  let verified = false;
  try {
    const message = `CryptoHub Custody Link Verification\nAddress: ${address}\nChain: ${chainName}\nTimestamp: ${new Date().toISOString()}`;
    const sig = await provider.request({
      method: 'personal_sign',
      params: [message, address],
    });
    if (typeof sig === 'string' && sig.length > 20) {
      signature = sig;
      verified = true;
    }
  } catch {
    // User can still bind address even if personal_sign is declined
    verified = false;
  }

  return {
    address,
    chainId,
    chainName,
    providerName,
    nativeBalance,
    signature,
    verified,
  };
}

export async function compressImageFileToDataUrl(
  file: File,
  maxWidth = 900,
  quality = 0.76
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported image format.'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas rendering unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}
