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
  horizonDays: number;
  paymentMethod: 'USDT TRC-20' | 'Bitcoin (BTC)' | 'USDT ERC-20' | 'Bank Wire' | 'Desk Balance';
  txReference: string;
  status: 'pending' | 'active' | 'rejected' | 'completed';
  createdAt: string;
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
