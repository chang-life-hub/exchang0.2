export type AssetCategory = 'Layer 1' | 'Layer 2' | 'DeFi' | 'Payments';

export type Timeframe = '15m' | '1H' | '4H' | '1D' | '1W';

export type NavTab = 'markets' | 'futures' | 'charts' | 'plans' | 'portfolio' | 'dashboard' | 'admin';

export interface MarketAsset {
  id: string;
  symbol: string;
  name: string;
  category: AssetCategory;
  price: number;
  change24h: number;
  high24h: number;
  low24h: number;
  volume24h: number;
  marketCap: number;
  openInterest: number;
  fundingRate: number; // percentage e.g. 0.0102 means 0.0102%
  maxLeverage: number;
  marketStatus?: 'active' | 'post_only' | 'halted';
  sparkline: number[];
  color: string;
}

export interface CandlePoint {
  time: number;
  label: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface OrderBookLevel {
  price: number;
  size: number;
  total: number;
}

export interface RecentTrade {
  id: string;
  price: number;
  size: number;
  side: 'buy' | 'sell';
  time: string;
}

export interface FuturesPosition {
  id: string;
  symbol: string;
  side: 'long' | 'short';
  sizeAsset: number;
  entryPrice: number;
  leverage: number;
  margin: number;
  liquidationPrice: number;
  takeProfit?: number;
  stopLoss?: number;
  openedAt: string;
}

export interface FuturesOrder {
  id: string;
  symbol: string;
  side: 'long' | 'short';
  type: 'limit' | 'market';
  limitPrice: number;
  sizeAsset: number;
  leverage: number;
  margin: number;
  status: 'open' | 'filled' | 'cancelled';
  createdAt: string;
}

export interface TradeHistoryEntry {
  id: string;
  symbol: string;
  action: string;
  side: 'long' | 'short' | 'swap' | 'stake';
  price: number;
  amountLabel: string;
  realizedPnl?: number;
  timestamp: string;
}

export interface MembershipPlan {
  id: 'starter' | 'business' | 'elite';
  name: string;
  audience: string;
  dailyTargetRate: number;
  minAllocation: number;
  maxAllocation: number;
  termHorizons: number[];
  makerFeeBps: number;
  takerFeeBps: number;
  maxLeverage: number;
  apiRateLimit: string;
  subAccounts: string;
  custodyTier: string;
  summary: string;
  highlights: string[];
}

export interface StakingVault {
  id: string;
  symbol: string;
  name: string;
  flexibleApy: number;
  days30Apy: number;
  days90Apy: number;
  tvlUsd: number;
  minStake: number;
  payoutCadence: string;
  paused?: boolean;
}

export interface ActiveStake {
  id: string;
  vaultId: string;
  symbol: string;
  amount: number;
  apy: number;
  lockTerm: 'Flexible' | '30 Days' | '90 Days';
  startedAt: string;
}

export type HoldingsMap = Record<string, number>;

export interface SavedUserWallets {
  usdtTrc20?: string;
  btcAddress?: string;
  usdtErc20?: string;
}

export interface ConnectedWeb3Wallet {
  id: string;
  address: string;
  chainId: string;
  chainName: string;
  providerName: string;
  nativeBalance: string;
  signature?: string;
  verified: boolean;
  userId?: string;
  userUid?: string;
  userName?: string;
  userEmail?: string;
  connectedAt: string;
}

export interface SupportTicketMessage {
  id: string;
  senderRole: 'user' | 'admin';
  senderName: string;
  message: string;
  timestamp: string;
}

export interface SupportTicket {
  id: string;
  ticketNumber: string;
  userId: string;
  userUid: string;
  userName: string;
  userEmail: string;
  subject: string;
  category: 'Deposit / Withdrawal' | 'KYC Verification' | 'Plan & Cashback' | 'Account & 2FA' | 'General';
  status: 'open' | 'replied' | 'resolved';
  createdAt: string;
  updatedAt: string;
  messages: SupportTicketMessage[];
}

export interface AdminUser {
  id: string;
  uid: string;
  name: string;
  email: string;
  phone: string;
  country: string;
  planId: MembershipPlan['id'];
  kycStatus: 'verified' | 'pending' | 'rejected';
  accountStatus: 'active' | 'frozen';
  usdtBalance: number;
  volume30d: number;
  riskScore: 'Low' | 'Medium' | 'Elevated';
  joinedAt: string;
  lastActive: string;
  kycDocType?: string;
  kycDocNumber?: string;
  profileAvatar?: string;
  kycSelfieImage?: string;
  kycIdFrontImage?: string;
  kycIdBackImage?: string;
  savedWallets?: SavedUserWallets;
  hasWithdrawPin?: boolean;
  twoFactorEnabled?: boolean;
  firebaseUid?: string;
  emailVerified?: boolean;
  web3WalletAddress?: string;
  web3ChainName?: string;
}

export interface PlanOrder {
  id: string;
  userId: string;
  userUid: string;
  userName: string;
  userEmail: string;
  userPhone: string;
  planId: MembershipPlan['id'];
  planName: string;
  dailyTargetRate: number;
  amountUsd: number;
  cashbackBonusUsd?: number;
  horizonDays: number;
  paymentMethod: 'USDT TRC-20' | 'Bitcoin (BTC)' | 'USDT ERC-20' | 'Desk Balance';
  txReference: string;
  status: 'pending' | 'active' | 'rejected' | 'completed';
  createdAt: string;
  createdAtIso?: string;
}

export interface AuthUserProfile {
  id: string;
  uid: string;
  name: string;
  email: string;
  phone: string;
  country: string;
  planId: MembershipPlan['id'];
  kycStatus: 'verified' | 'pending' | 'rejected';
  accountStatus: 'active' | 'frozen';
  usdtBalance: number;
  joinedAt: string;
  kycDocType?: string;
  kycDocNumber?: string;
  profileAvatar?: string;
  kycSelfieImage?: string;
  kycIdFrontImage?: string;
  kycIdBackImage?: string;
  savedWallets?: SavedUserWallets;
  hasWithdrawPin?: boolean;
  twoFactorEnabled?: boolean;
  firebaseUid?: string;
  emailVerified?: boolean;
  web3WalletAddress?: string;
  web3ChainName?: string;
}

export interface TreasuryTx {
  id: string;
  userUid: string;
  userName: string;
  type: 'Deposit' | 'Withdrawal' | 'Plan Payout' | 'Plan Purchase';
  asset: string;
  amount: number;
  usdValue: number;
  destination: string;
  riskFlag: 'Clear' | 'Manual Review' | 'High Velocity';
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  createdAtIso?: string;
}

export interface AdminAuditLog {
  id: string;
  actor: string;
  module: 'Users' | 'Treasury' | 'Markets' | 'Plans' | 'System';
  action: string;
  target: string;
  severity: 'info' | 'warning' | 'critical';
  timestamp: string;
}

export interface PlatformControls {
  spotMatching: boolean;
  futuresMatching: boolean;
  withdrawalsEnabled: boolean;
  maintenanceBanner: boolean;
}
