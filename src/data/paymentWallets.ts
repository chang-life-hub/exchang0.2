export interface OfficialPaymentWallet {
  id: 'trc20' | 'btc';
  paymentMethod: 'USDT TRC-20' | 'Bitcoin (BTC)';
  assetSymbol: 'USDT' | 'BTC';
  networkLabel: string;
  title: string;
  address: string;
}

export const OFFICIAL_PAYMENT_WALLETS: readonly OfficialPaymentWallet[] = [
  {
    id: 'trc20',
    paymentMethod: 'USDT TRC-20',
    assetSymbol: 'USDT',
    networkLabel: 'TRC-20 (Tron)',
    title: 'USDT (TRC-20)',
    address: 'TGzELzyHqNx3NJYHPw265dq8qAU4WMBJzK',
  },
  {
    id: 'btc',
    paymentMethod: 'Bitcoin (BTC)',
    assetSymbol: 'BTC',
    networkLabel: 'Bitcoin Network',
    title: 'Bitcoin (BTC)',
    address: 'bc1q9tcc7e9rm8klmlzn88mr3q5c5hrhc4l3nahphu',
  },
] as const;

export const OFFICIAL_TRC20_ADDRESS = 'TGzELzyHqNx3NJYHPw265dq8qAU4WMBJzK';
export const OFFICIAL_BTC_ADDRESS = 'bc1q9tcc7e9rm8klmlzn88mr3q5c5hrhc4l3nahphu';
