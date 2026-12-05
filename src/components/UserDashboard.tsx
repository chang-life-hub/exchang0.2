import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BadgeCheck,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileCheck2,
  Globe,
  KeyRound,
  Layers,
  Lock,
  LogOut,
  Mail,
  Moon,
  Phone,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sun,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { OFFICIAL_PAYMENT_WALLETS } from '../data/paymentWallets';
import {
  AuthUserProfile,
  MembershipPlan,
  PlanOrder,
  TreasuryTx,
} from '../types/crypto';
import { CoinIcon } from './CoinIcon';

type DashboardSection = 'overview' | 'wallet' | 'plans' | 'profile';

interface UserDashboardProps {
  user: AuthUserProfile;
  userToken: string;
  activePlan: MembershipPlan;
  userOrders: PlanOrder[];
  userTransactions: TreasuryTx[];
  btcPrice: number;
  isDark: boolean;
  walletConnected: boolean;
  justRegistered?: boolean;
  onDismissWelcome?: () => void;
  onToggleTheme: () => void;
  onToggleWallet: () => void;
  onUserUpdated: (user: AuthUserProfile) => void;
  onRefreshAccount: () => Promise<void>;
  onTransactionCreated: (tx: TreasuryTx, updatedUser?: AuthUserProfile) => void;
  onNavigateToPlans: () => void;
  onNavigateToMarkets: () => void;
  onNavigateToFutures: () => void;
  onLogout: () => void;
}

const COUNTRIES = [
  'United Arab Emirates',
  'Pakistan',
  'United Kingdom',
  'United States',
  'Singapore',
  'Switzerland',
  'Saudi Arabia',
  'Germany',
  'Canada',
  'Other',
];

const KYC_DOC_TYPES = ['Passport', 'National ID Card', 'Driver License'];

export function UserDashboard({
  user,
  userToken,
  activePlan,
  userOrders,
  userTransactions,
  btcPrice,
  isDark,
  walletConnected,
  justRegistered = false,
  onDismissWelcome,
  onToggleTheme,
  onToggleWallet,
  onUserUpdated,
  onRefreshAccount,
  onTransactionCreated,
  onNavigateToPlans,
  onNavigateToMarkets,
  onNavigateToFutures,
  onLogout,
}: UserDashboardProps) {
  const [section, setSection] = useState<DashboardSection>('overview');
  const [refreshing, setRefreshing] = useState(false);
  const [copiedUid, setCopiedUid] = useState(false);

  // Deposit state
  const [walletActionTab, setWalletActionTab] = useState<'deposit' | 'withdraw'>('deposit');
  const [depositAsset, setDepositAsset] = useState<'USDT' | 'BTC'>('USDT');
  const [depositAmount, setDepositAmount] = useState('1000');
  const [depositHash, setDepositHash] = useState('');
  const [depositSubmitting, setDepositSubmitting] = useState(false);
  const [depositNotice, setDepositNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedWallet, setCopiedWallet] = useState(false);

  // Withdraw state
  const [withdrawAsset, setWithdrawAsset] = useState<'USDT' | 'BTC'>('USDT');
  const [withdrawAmountUsd, setWithdrawAmountUsd] = useState('100');
  const [withdrawAddress, setWithdrawAddress] = useState('');
  const [withdrawSubmitting, setWithdrawSubmitting] = useState(false);
  const [withdrawNotice, setWithdrawNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // Profile & KYC state
  const [profileName, setProfileName] = useState(user.name);
  const [profilePhone, setProfilePhone] = useState(user.phone);
  const [profileCountry, setProfileCountry] = useState(user.country);
  const [kycDocType, setKycDocType] = useState(user.kycDocType || 'National ID Card');
  const [kycDocNumber, setKycDocNumber] = useState(user.kycDocNumber || '');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileNotice, setProfileNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setProfileName(user.name);
    setProfilePhone(user.phone);
    setProfileCountry(user.country);
    if (user.kycDocType) setKycDocType(user.kycDocType);
    if (user.kycDocNumber) setKycDocNumber(user.kycDocNumber);
  }, [user]);

  const metrics = useMemo(() => {
    const activeOrders = userOrders.filter((o) => o.status === 'active');
    const pendingOrders = userOrders.filter((o) => o.status === 'pending');
    const activeCapitalUsd = activeOrders.reduce((sum, o) => sum + o.amountUsd, 0);
    const totalEquityUsd = user.usdtBalance + activeCapitalUsd;
    const dailyTargetUsd = activeOrders.reduce(
      (sum, o) => sum + (o.amountUsd * o.dailyTargetRate) / 100,
      0
    );
    const pendingTxCount = userTransactions.filter((t) => t.status === 'pending').length;
    const kycSubmitted = Boolean(user.kycDocNumber && user.kycDocNumber.trim().length > 0);
    const kycDone = user.kycStatus === 'verified' || kycSubmitted;
    const fundingDone =
      user.usdtBalance > 0 || userOrders.length > 0 || userTransactions.length > 0;
    const completedSteps = 1 + (kycDone ? 1 : 0) + (fundingDone ? 1 : 0);
    const completionPct = Math.round((completedSteps / 3) * 100);
    const dailyWithdrawLimitUsd = user.kycStatus === 'verified' ? 250000 : 25000;

    return {
      activeCount: activeOrders.length,
      pendingCount: pendingOrders.length,
      activeCapitalUsd,
      totalEquityUsd,
      dailyTargetUsd,
      pendingTxCount,
      kycSubmitted,
      kycDone,
      fundingDone,
      completionPct,
      dailyWithdrawLimitUsd,
    };
  }, [user, userOrders, userTransactions]);

  const initials = useMemo(() => {
    const parts = user.name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'CH';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }, [user.name]);

  const maskedDocNumber = useMemo(() => {
    const raw = (user.kycDocNumber || '').trim();
    if (!raw) return 'Not submitted';
    if (raw.length <= 4) return '••••';
    return `${'•'.repeat(Math.max(4, raw.length - 4))}${raw.slice(-4)}`;
  }, [user.kycDocNumber]);

  const activeDepositWallet =
    OFFICIAL_PAYMENT_WALLETS.find((w) => w.assetSymbol === depositAsset) ?? OFFICIAL_PAYMENT_WALLETS[0];

  const handleCopyUid = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(user.uid).catch(() => {});
    }
    setCopiedUid(true);
    setTimeout(() => setCopiedUid(false), 1800);
  };

  const handleCopyAddress = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(activeDepositWallet.address).catch(() => {});
    }
    setCopiedWallet(true);
    setTimeout(() => setCopiedWallet(false), 2000);
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await onRefreshAccount();
    setRefreshing(false);
  };

  const handleDepositSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDepositNotice(null);
    const numAmount = Number(depositAmount);
    const usdValue = depositAsset === 'BTC' ? numAmount * btcPrice : numAmount;
    setDepositSubmitting(true);
    try {
      const res = await fetch('/api/user/deposit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify({
          asset: depositAsset,
          amount: numAmount,
          usdValue,
          txHash: depositHash,
        }),
      });
      const raw = await res.text();
      const data = raw ? (JSON.parse(raw) as { tx?: TreasuryTx; error?: string }) : {};
      if (!res.ok || !data.tx) {
        setDepositNotice({ ok: false, text: data.error || 'Failed to submit deposit.' });
        return;
      }
      setDepositHash('');
      onTransactionCreated(data.tx);
      setDepositNotice({
        ok: true,
        text: `${depositAsset} deposit (${data.tx.id}) submitted for verification. Balance credits upon Admin approval.`,
      });
    } catch {
      setDepositNotice({ ok: false, text: 'Unable to reach server. Please try again.' });
    } finally {
      setDepositSubmitting(false);
    }
  };

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWithdrawNotice(null);
    const amountUsd = Number(withdrawAmountUsd);
    const amountAsset = withdrawAsset === 'BTC' && btcPrice > 0 ? amountUsd / btcPrice : amountUsd;
    setWithdrawSubmitting(true);
    try {
      const res = await fetch('/api/user/withdraw', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify({
          asset: withdrawAsset,
          amountUsd,
          amountAsset,
          destination: withdrawAddress,
        }),
      });
      const raw = await res.text();
      const data = raw
        ? (JSON.parse(raw) as { tx?: TreasuryTx; user?: AuthUserProfile; error?: string })
        : {};
      if (!res.ok || !data.tx) {
        setWithdrawNotice({ ok: false, text: data.error || 'Failed to submit withdrawal request.' });
        return;
      }
      setWithdrawAddress('');
      onTransactionCreated(data.tx, data.user);
      setWithdrawNotice({
        ok: true,
        text: `Withdrawal request (${data.tx.id}) queued for security desk dispatch.`,
      });
    } catch {
      setWithdrawNotice({ ok: false, text: 'Unable to reach server. Please try again.' });
    } finally {
      setWithdrawSubmitting(false);
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileNotice(null);
    setProfileSaving(true);
    try {
      const res = await fetch('/api/user/profile', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify({
          name: profileName,
          phone: profilePhone,
          country: profileCountry,
          kycDocType,
          kycDocNumber,
        }),
      });
      const raw = await res.text();
      const data = raw ? (JSON.parse(raw) as { user?: AuthUserProfile; error?: string }) : {};
      if (!res.ok || !data.user) {
        setProfileNotice({ ok: false, text: data.error || 'Unable to save profile.' });
        return;
      }
      onUserUpdated(data.user);
      setProfileNotice({ ok: true, text: 'Profile and verification details saved.' });
    } catch {
      setProfileNotice({ ok: false, text: 'Unable to reach server. Please try again.' });
    } finally {
      setProfileSaving(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordNotice(null);
    if (newPassword !== confirmNewPassword) {
      setPasswordNotice({ ok: false, text: 'New passwords do not match.' });
      return;
    }
    setPasswordSaving(true);
    try {
      const res = await fetch('/api/user/password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      });
      const raw = await res.text();
      const data = raw ? (JSON.parse(raw) as { ok?: boolean; error?: string }) : {};
      if (!res.ok) {
        setPasswordNotice({ ok: false, text: data.error || 'Password update failed.' });
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPasswordNotice({ ok: true, text: 'Account password updated successfully.' });
    } catch {
      setPasswordNotice({ ok: false, text: 'Unable to reach server. Please try again.' });
    } finally {
      setPasswordSaving(false);
    }
  };

  const navItems: { id: DashboardSection; label: string; icon: typeof User; count?: number }[] = [
    { id: 'overview', label: 'Account Overview', icon: User },
    {
      id: 'wallet',
      label: 'Deposit & Withdraw',
      icon: Wallet,
      count: metrics.pendingTxCount || undefined,
    },
    {
      id: 'plans',
      label: 'My Plans & Yield',
      icon: Layers,
      count: userOrders.length || undefined,
    },
    { id: 'profile', label: 'Profile & Security', icon: ShieldCheck },
  ];

  return (
    <div className="space-y-6 pb-14 pt-2 sm:pt-4">
      {/* Post-Signup Welcome Banner */}
      {justRegistered && (
        <div className="rounded-2xl bg-gradient-to-r from-[#F0B90B]/15 via-[#F0B90B]/8 to-emerald-500/10 border border-[#F0B90B]/40 px-4 sm:px-6 py-4 flex items-start justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <BadgeCheck className="w-4 h-4 text-[#F0B90B] shrink-0" />
              <span>Welcome to CryptoHub, {user.name.split(' ')[0]} — Your account {user.uid} is active</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-[#848E9C]">
              Complete identity verification in Profile & Security and fund your custody wallet via TRC-20 or Bitcoin to unlock full withdrawal limits and allocation plans.
            </p>
          </div>
          {onDismissWelcome && (
            <button
              type="button"
              onClick={onDismissWelcome}
              aria-label="Dismiss welcome message"
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Account Profile Header Banner */}
      <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-4 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start sm:items-center gap-4 min-w-0">
            <div className="relative shrink-0">
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br from-[#F0B90B] to-[#D9A200] text-[#0B0E11] font-display text-xl sm:text-2xl font-extrabold flex items-center justify-center shadow-sm">
                {initials}
              </div>
              <span
                title={user.kycStatus === 'verified' ? 'KYC Verified' : 'KYC Pending'}
                className={`absolute -bottom-1 -right-1 w-6 h-6 rounded-lg border-2 border-white dark:border-[#181A20] flex items-center justify-center ${
                  user.kycStatus === 'verified'
                    ? 'bg-[#0ECB81] text-[#0B0E11]'
                    : 'bg-[#F0B90B] text-[#0B0E11]'
                }`}
              >
                {user.kycStatus === 'verified' ? (
                  <ShieldCheck className="w-3.5 h-3.5" />
                ) : (
                  <Clock className="w-3.5 h-3.5" />
                )}
              </span>
            </div>

            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white truncate">
                  {user.name}
                </h1>
                <span
                  className={`inline-flex items-center gap-1 text-xs font-semibold ${
                    user.kycStatus === 'verified'
                      ? 'text-emerald-600 dark:text-[#0ECB81]'
                      : user.kycStatus === 'pending'
                      ? 'text-amber-600 dark:text-[#F0B90B]'
                      : 'text-rose-600 dark:text-[#F6465D]'
                  }`}
                >
                  {user.kycStatus === 'verified' ? (
                    <ShieldCheck className="w-3.5 h-3.5" />
                  ) : user.kycStatus === 'pending' ? (
                    <Clock className="w-3.5 h-3.5" />
                  ) : (
                    <ShieldAlert className="w-3.5 h-3.5" />
                  )}
                  {user.kycStatus === 'verified'
                    ? 'Verified Trader'
                    : metrics.kycSubmitted
                    ? 'KYC Under Review'
                    : 'Verification Needed'}
                </span>
                <span className="text-xs font-semibold text-amber-600 dark:text-[#F0B90B]">
                  · {activePlan.name}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-[#848E9C]">
                <button
                  type="button"
                  onClick={handleCopyUid}
                  className="inline-flex items-center gap-1 font-mono font-semibold text-slate-800 dark:text-slate-200 hover:text-[#F0B90B] cursor-pointer"
                >
                  {user.uid}
                  {copiedUid ? (
                    <Check className="w-3 h-3 text-emerald-500" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                </button>
                <span className="inline-flex items-center gap-1 font-mono break-all">
                  <Mail className="w-3 h-3 shrink-0 opacity-75" />
                  {user.email}
                </span>
                <span className="inline-flex items-center gap-1 font-mono">
                  <Phone className="w-3 h-3 shrink-0 opacity-75" />
                  {user.phone}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Globe className="w-3 h-3 shrink-0 opacity-75" />
                  {user.country}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-[#2B3139] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#F0B90B] whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Sync
            </button>
            <button
              type="button"
              onClick={() => {
                setSection('wallet');
                setWalletActionTab('deposit');
              }}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F0B90B] hover:bg-[#FCD535] text-[#0B0E11] text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              <ArrowDownLeft className="w-3.5 h-3.5" />
              Deposit
            </button>
            <button
              type="button"
              onClick={() => setSection('profile')}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-[#2B3139] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#F0B90B] whitespace-nowrap cursor-pointer"
            >
              <FileCheck2 className="w-3.5 h-3.5" />
              Edit KYC
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Tab Strip (< lg) */}
      <div className="lg:hidden flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {navItems.map((item) => {
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#F0B90B] text-[#0B0E11]'
                  : 'bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] text-slate-600 dark:text-[#848E9C]'
              }`}
            >
              <span>{item.label}</span>
              {item.count !== undefined && (
                <span className="font-mono tabular-nums opacity-80">({item.count})</span>
              )}
            </button>
          );
        })}
      </div>

      {/* Main Sidebar + Viewport Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block lg:col-span-3 bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-3 space-y-1 sticky top-20">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#F0B90B] text-[#0B0E11]'
                    : 'text-slate-600 dark:text-[#848E9C] hover:bg-slate-100 dark:hover:bg-[#2B3139]/60 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.count !== undefined && (
                  <span className={`font-mono tabular-nums ${active ? 'text-[#0B0E11]' : 'text-[#F0B90B]'}`}>
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}

          <div className="pt-3 mt-3 border-t border-slate-200 dark:border-[#2B3139] space-y-1.5 px-1">
            <button
              type="button"
              onClick={onNavigateToPlans}
              className="w-full text-left px-2.5 py-2 rounded-lg text-xs text-slate-600 dark:text-[#848E9C] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#2B3139]/50 cursor-pointer"
            >
              Browse Allocation Plans
            </button>
            <button
              type="button"
              onClick={onNavigateToMarkets}
              className="w-full text-left px-2.5 py-2 rounded-lg text-xs text-slate-600 dark:text-[#848E9C] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#2B3139]/50 cursor-pointer"
            >
              Spot Markets
            </button>
            <button
              type="button"
              onClick={onNavigateToFutures}
              className="w-full text-left px-2.5 py-2 rounded-lg text-xs text-slate-600 dark:text-[#848E9C] hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#2B3139]/50 cursor-pointer"
            >
              Perpetual Futures
            </button>
          </div>
        </aside>

        {/* Active Section Viewport */}
        <div className="lg:col-span-9 space-y-6 min-w-0">
          {/* OVERVIEW */}
          {section === 'overview' && (
            <>
              {/* Account Setup & Verification Checklist */}
              <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                      Account Readiness & Verification
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-[#848E9C]">
                      Complete identity verification and custody funding to unlock full trading capacity.
                    </p>
                  </div>
                  <span className="font-mono text-xs font-bold text-amber-600 dark:text-[#F0B90B] tabular-nums">
                    {metrics.completionPct}% Complete
                  </span>
                </div>

                <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-[#0B0E11] overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      metrics.completionPct === 100 ? 'bg-[#0ECB81]' : 'bg-[#F0B90B]'
                    }`}
                    style={{ width: `${metrics.completionPct}%` }}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3.5 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        1. Account Created
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-[#848E9C] mt-0.5 truncate">
                        {user.uid} · Joined {user.joinedAt}
                      </div>
                    </div>
                    <CheckCircle2 className="w-4 h-4 text-[#0ECB81] shrink-0 mt-0.5" />
                  </div>

                  <button
                    type="button"
                    onClick={() => setSection('profile')}
                    className={`text-left rounded-xl border p-3.5 flex items-start justify-between gap-2 transition-colors cursor-pointer ${
                      user.kycStatus === 'verified'
                        ? 'border-emerald-500/25 bg-emerald-500/5'
                        : 'border-slate-200 dark:border-[#2B3139] hover:border-[#F0B90B] bg-slate-50/70 dark:bg-[#0B0E11]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        2. Identity Verification (KYC)
                      </div>
                      <div className="text-[11px] text-amber-600 dark:text-[#F0B90B] mt-0.5">
                        {user.kycStatus === 'verified'
                          ? 'Verified · Full limits unlocked'
                          : metrics.kycSubmitted
                          ? 'ID submitted · Review pending'
                          : 'Submit Passport or National ID →'}
                      </div>
                    </div>
                    {user.kycStatus === 'verified' ? (
                      <CheckCircle2 className="w-4 h-4 text-[#0ECB81] shrink-0 mt-0.5" />
                    ) : (
                      <FileCheck2 className="w-4 h-4 text-[#F0B90B] shrink-0 mt-0.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSection('wallet');
                      setWalletActionTab('deposit');
                    }}
                    className={`text-left rounded-xl border p-3.5 flex items-start justify-between gap-2 transition-colors cursor-pointer ${
                      metrics.fundingDone
                        ? 'border-emerald-500/25 bg-emerald-500/5'
                        : 'border-slate-200 dark:border-[#2B3139] hover:border-[#F0B90B] bg-slate-50/70 dark:bg-[#0B0E11]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        3. Fund Wallet & Plan
                      </div>
                      <div className="text-[11px] text-amber-600 dark:text-[#F0B90B] mt-0.5">
                        {metrics.fundingDone
                          ? `${userOrders.length} plan · ${userTransactions.length} transfer`
                          : 'Deposit TRC-20 / BTC →'}
                      </div>
                    </div>
                    {metrics.fundingDone ? (
                      <CheckCircle2 className="w-4 h-4 text-[#0ECB81] shrink-0 mt-0.5" />
                    ) : (
                      <Wallet className="w-4 h-4 text-[#F0B90B] shrink-0 mt-0.5" />
                    )}
                  </button>
                </div>
              </div>

              {/* 4-Column Financial & Tier KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-xl p-4 sm:p-5">
                  <div className="text-xs text-slate-500 dark:text-[#848E9C]">Total Equity (USD)</div>
                  <div className="mt-1.5 font-mono text-lg sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums truncate">
                    ${metrics.totalEquityUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500 dark:text-[#848E9C] truncate">
                    Spot ${user.usdtBalance.toLocaleString('en-US', { maximumFractionDigits: 0 })} · Plan ${metrics.activeCapitalUsd.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                  </div>
                </div>

                <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-xl p-4 sm:p-5">
                  <div className="text-xs text-slate-500 dark:text-[#848E9C]">Available Balance</div>
                  <div className="mt-1.5 font-mono text-lg sm:text-2xl font-bold text-slate-900 dark:text-white tabular-nums truncate">
                    ${user.usdtBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <div className="mt-1 text-[11px] text-amber-600 dark:text-[#F0B90B]">
                    USDT Custody Wallet
                  </div>
                </div>

                <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-xl p-4 sm:p-5">
                  <div className="text-xs text-slate-500 dark:text-[#848E9C]">Daily Target Return</div>
                  <div className="mt-1.5 font-mono text-lg sm:text-2xl font-bold text-emerald-600 dark:text-[#0ECB81] tabular-nums truncate">
                    +${metrics.dailyTargetUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500 dark:text-[#848E9C]">
                    {activePlan.dailyTargetRate}% tier benchmark
                  </div>
                </div>

                <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-xl p-4 sm:p-5">
                  <div className="text-xs text-slate-500 dark:text-[#848E9C]">24h Withdraw Limit</div>
                  <div className="mt-1.5 font-mono text-lg sm:text-xl font-bold text-slate-900 dark:text-white tabular-nums truncate">
                    ${metrics.dailyWithdrawLimitUsd.toLocaleString('en-US')}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500 dark:text-[#848E9C]">
                    Up to {activePlan.maxLeverage}x leverage
                  </div>
                </div>
              </div>

              {/* Client Profile Snapshot & Security Posture */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      Trader Profile & Tier Privileges
                    </h2>
                    <button
                      type="button"
                      onClick={() => setSection('profile')}
                      className="text-xs font-semibold text-amber-600 dark:text-[#F0B90B] hover:underline cursor-pointer"
                    >
                      Edit Details
                    </button>
                  </div>

                  <dl className="divide-y divide-slate-200/70 dark:divide-[#2B3139] text-xs">
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <dt className="text-slate-500 dark:text-[#848E9C]">Account UID</dt>
                      <dd className="font-mono font-semibold text-slate-900 dark:text-white">{user.uid}</dd>
                    </div>
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <dt className="text-slate-500 dark:text-[#848E9C]">Full Legal Name</dt>
                      <dd className="font-semibold text-slate-900 dark:text-white text-right truncate">{user.name}</dd>
                    </div>
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <dt className="text-slate-500 dark:text-[#848E9C]">Jurisdiction</dt>
                      <dd className="text-slate-800 dark:text-slate-200 text-right">{user.country}</dd>
                    </div>
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <dt className="text-slate-500 dark:text-[#848E9C]">Membership Tier</dt>
                      <dd className="font-semibold text-amber-600 dark:text-[#F0B90B] text-right">
                        {activePlan.name}
                      </dd>
                    </div>
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <dt className="text-slate-500 dark:text-[#848E9C]">Maker / Taker Fee</dt>
                      <dd className="font-mono text-slate-800 dark:text-slate-200">
                        {activePlan.makerFeeBps} / {activePlan.takerFeeBps} bps
                      </dd>
                    </div>
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <dt className="text-slate-500 dark:text-[#848E9C]">Custody Level</dt>
                      <dd className="text-slate-800 dark:text-slate-200 text-right truncate max-w-[200px]">
                        {activePlan.custodyTier}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      Security & Compliance Posture
                    </h2>
                    <button
                      type="button"
                      onClick={() => setSection('profile')}
                      className="text-xs font-semibold text-amber-600 dark:text-[#F0B90B] hover:underline cursor-pointer"
                    >
                      Security Settings
                    </button>
                  </div>

                  <dl className="divide-y divide-slate-200/70 dark:divide-[#2B3139] text-xs">
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <dt className="text-slate-500 dark:text-[#848E9C]">Account Status</dt>
                      <dd
                        className={`font-semibold capitalize ${
                          user.accountStatus === 'active'
                            ? 'text-emerald-600 dark:text-[#0ECB81]'
                            : 'text-rose-600 dark:text-[#F6465D]'
                        }`}
                      >
                        {user.accountStatus}
                      </dd>
                    </div>
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <dt className="text-slate-500 dark:text-[#848E9C]">KYC Compliance</dt>
                      <dd
                        className={`font-semibold capitalize ${
                          user.kycStatus === 'verified'
                            ? 'text-emerald-600 dark:text-[#0ECB81]'
                            : user.kycStatus === 'pending'
                            ? 'text-amber-600 dark:text-[#F0B90B]'
                            : 'text-rose-600 dark:text-[#F6465D]'
                        }`}
                      >
                        {user.kycStatus}
                      </dd>
                    </div>
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <dt className="text-slate-500 dark:text-[#848E9C]">Identity Document</dt>
                      <dd className="font-mono text-slate-800 dark:text-slate-200 text-right">
                        {user.kycDocType ? `${user.kycDocType} (${maskedDocNumber})` : 'Not uploaded'}
                      </dd>
                    </div>
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <dt className="text-slate-500 dark:text-[#848E9C]">Password Encryption</dt>
                      <dd className="inline-flex items-center gap-1 text-emerald-600 dark:text-[#0ECB81] font-semibold">
                        <Lock className="w-3 h-3" />
                        Protected
                      </dd>
                    </div>
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <dt className="text-slate-500 dark:text-[#848E9C]">Deposit Channels</dt>
                      <dd className="font-mono text-slate-800 dark:text-slate-200">
                        USDT TRC-20 · BTC
                      </dd>
                    </div>
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <dt className="text-slate-500 dark:text-[#848E9C]">Member Since</dt>
                      <dd className="font-mono text-slate-800 dark:text-slate-200">{user.joinedAt}</dd>
                    </div>
                  </dl>
                </div>
              </div>

              {/* Active Plans Summary & Recent Wallet Activity */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      Plan Allocations ({userOrders.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => setSection('plans')}
                      className="text-xs font-semibold text-amber-600 dark:text-[#F0B90B] hover:underline cursor-pointer"
                    >
                      View All
                    </button>
                  </div>

                  {userOrders.length === 0 ? (
                    <div className="py-4 space-y-3 text-xs text-slate-500 dark:text-[#848E9C]">
                      <p>No active allocation plans yet. Fund your wallet via TRC-20 or Bitcoin and activate a Starter, Business, or Elite Class plan.</p>
                      <button
                        type="button"
                        onClick={onNavigateToPlans}
                        className="min-h-[40px] px-4 py-2 rounded-lg bg-[#F0B90B] hover:bg-[#FCD535] text-[#0B0E11] text-xs font-bold cursor-pointer"
                      >
                        Explore Allocation Plans
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200 dark:divide-[#2B3139]">
                      {userOrders.slice(0, 4).map((ord) => (
                        <div key={ord.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 dark:text-white truncate">
                              {ord.planName} · {ord.horizonDays} days
                            </div>
                            <div className="text-[11px] font-mono text-slate-500 dark:text-[#848E9C] mt-0.5 truncate">
                              {ord.paymentMethod} · {ord.dailyTargetRate}% daily
                            </div>
                          </div>
                          <div className="text-right font-mono tabular-nums shrink-0">
                            <div className="font-bold text-slate-900 dark:text-white">
                              ${ord.amountUsd.toLocaleString('en-US')}
                            </div>
                            <div
                              className={`text-[11px] font-sans font-semibold capitalize ${
                                ord.status === 'active'
                                  ? 'text-emerald-600 dark:text-[#0ECB81]'
                                  : ord.status === 'pending'
                                  ? 'text-amber-600 dark:text-[#F0B90B]'
                                  : 'text-rose-600 dark:text-[#F6465D]'
                              }`}
                            >
                              {ord.status}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Recent Wallet Activity */}
                <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      Recent Transfers ({userTransactions.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => setSection('wallet')}
                      className="text-xs font-semibold text-amber-600 dark:text-[#F0B90B] hover:underline cursor-pointer"
                    >
                      Deposit / Withdraw
                    </button>
                  </div>

                  {userTransactions.length === 0 ? (
                    <div className="py-4 space-y-3 text-xs text-slate-500 dark:text-[#848E9C]">
                      <p>No deposits or withdrawals recorded yet. Use our official TRC-20 or Bitcoin deposit addresses to fund your account.</p>
                      <button
                        type="button"
                        onClick={() => {
                          setSection('wallet');
                          setWalletActionTab('deposit');
                        }}
                        className="min-h-[40px] px-4 py-2 rounded-lg border border-slate-200 dark:border-[#2B3139] hover:border-[#F0B90B] text-slate-800 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                      >
                        Go to Deposit Wallet
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200 dark:divide-[#2B3139]">
                      {userTransactions.slice(0, 4).map((tx) => (
                        <div key={tx.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <CoinIcon symbol={tx.asset === 'BTC' ? 'BTC' : 'USDT'} size={24} />
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 dark:text-white truncate">
                                {tx.type} · {tx.asset}
                              </div>
                              <div className="text-[11px] font-mono text-slate-500 dark:text-[#848E9C] truncate">
                                {tx.createdAt}
                              </div>
                            </div>
                          </div>
                          <div className="text-right font-mono tabular-nums shrink-0">
                            <div className="font-bold text-slate-900 dark:text-white">
                              ${tx.usdValue.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                            </div>
                            <div
                              className={`text-[11px] font-sans font-semibold capitalize ${
                                tx.status === 'approved'
                                  ? 'text-emerald-600 dark:text-[#0ECB81]'
                                  : tx.status === 'pending'
                                  ? 'text-amber-600 dark:text-[#F0B90B]'
                                  : 'text-rose-600 dark:text-[#F6465D]'
                              }`}
                            >
                              {tx.status}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {/* WALLET (DEPOSIT, WITHDRAW & LEDGER) */}
          {section === 'wallet' && (
            <div className="space-y-6">
              <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                      Custody Wallet & Transfers
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-[#848E9C] mt-0.5">
                      Available Balance:{' '}
                      <span className="font-mono font-bold text-slate-900 dark:text-white">
                        ${user.usdtBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })} USDT
                      </span>
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-1 bg-slate-100 dark:bg-[#0B0E11] p-1 rounded-lg border border-slate-200 dark:border-[#2B3139]">
                    <button
                      type="button"
                      onClick={() => setWalletActionTab('deposit')}
                      className={`min-h-[38px] px-4 py-1.5 text-xs font-bold rounded-md inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                        walletActionTab === 'deposit'
                          ? 'bg-[#F0B90B] text-[#0B0E11]'
                          : 'text-slate-600 dark:text-[#848E9C]'
                      }`}
                    >
                      <ArrowDownLeft className="w-3.5 h-3.5" />
                      Deposit
                    </button>
                    <button
                      type="button"
                      onClick={() => setWalletActionTab('withdraw')}
                      className={`min-h-[38px] px-4 py-1.5 text-xs font-bold rounded-md inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                        walletActionTab === 'withdraw'
                          ? 'bg-[#F0B90B] text-[#0B0E11]'
                          : 'text-slate-600 dark:text-[#848E9C]'
                      }`}
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      Withdraw
                    </button>
                  </div>
                </div>

                {walletActionTab === 'deposit' ? (
                  <form onSubmit={handleDepositSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {OFFICIAL_PAYMENT_WALLETS.map((w) => {
                        const selected = depositAsset === w.assetSymbol;
                        return (
                          <button
                            key={w.id}
                            type="button"
                            onClick={() => {
                              setDepositAsset(w.assetSymbol);
                              setDepositAmount(w.assetSymbol === 'BTC' ? '0.05' : '1000');
                            }}
                            className={`text-left rounded-xl border p-3.5 transition-colors cursor-pointer ${
                              selected
                                ? 'bg-slate-50 dark:bg-[#0B0E11] border-[#F0B90B]'
                                : 'border-slate-200 dark:border-[#2B3139] hover:border-slate-300 dark:hover:border-slate-600'
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <CoinIcon symbol={w.assetSymbol} size={24} />
                              <div>
                                <div className="text-xs font-bold text-slate-900 dark:text-white">
                                  {w.title}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-[#848E9C]">
                                  {w.networkLabel}
                                </div>
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <div className="rounded-xl bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-600 dark:text-[#848E9C]">
                          Official {activeDepositWallet.title} Deposit Address
                        </span>
                        <button
                          type="button"
                          onClick={handleCopyAddress}
                          className="min-h-[34px] px-3 py-1 rounded-md bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] hover:border-[#F0B90B] text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {copiedWallet ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              Copy Address
                            </>
                          )}
                        </button>
                      </div>
                      <div className="font-mono text-xs sm:text-sm text-slate-900 dark:text-white break-all select-all">
                        {activeDepositWallet.address}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs text-slate-500 dark:text-[#848E9C] mb-1.5">
                          Amount ({depositAsset})
                        </label>
                        <input
                          type="number"
                          min={depositAsset === 'BTC' ? '0.0005' : '10'}
                          step="any"
                          required
                          value={depositAmount}
                          onChange={(e) => setDepositAmount(e.target.value)}
                          className="w-full min-h-[44px] px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                        />
                        {depositAsset === 'BTC' && (Number(depositAmount) || 0) > 0 && (
                          <div className="text-[11px] font-mono text-slate-500 dark:text-[#848E9C] mt-1">
                            ≈ ${((Number(depositAmount) || 0) * btcPrice).toLocaleString('en-US', { maximumFractionDigits: 2 })} USD
                          </div>
                        )}
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-xs text-slate-500 dark:text-[#848E9C] mb-1.5">
                          {depositAsset === 'BTC' ? 'Bitcoin Transaction ID (TXID)' : 'TRC-20 Transaction Hash'}
                        </label>
                        <input
                          type="text"
                          required
                          value={depositHash}
                          onChange={(e) => setDepositHash(e.target.value)}
                          placeholder="Paste blockchain TX hash after transfer"
                          className="w-full min-h-[44px] px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                        />
                      </div>
                    </div>

                    {depositNotice && (
                      <div
                        className={`rounded-lg px-3.5 py-2.5 text-xs font-medium border ${
                          depositNotice.ok
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-[#0ECB81]'
                            : 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-[#F6465D]'
                        }`}
                      >
                        {depositNotice.text}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={depositSubmitting}
                      className="min-h-[44px] px-6 py-2.5 rounded-lg bg-[#F0B90B] hover:bg-[#FCD535] disabled:opacity-60 text-[#0B0E11] text-sm font-bold cursor-pointer"
                    >
                      {depositSubmitting ? 'Submitting Proof...' : `Submit ${activeDepositWallet.title} Deposit`}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleWithdrawSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs text-slate-500 dark:text-[#848E9C] mb-1.5">
                          Network / Asset
                        </label>
                        <select
                          value={withdrawAsset}
                          onChange={(e) => setWithdrawAsset(e.target.value as 'USDT' | 'BTC')}
                          className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] text-sm font-semibold text-slate-900 dark:text-white"
                        >
                          <option value="USDT">USDT (TRC-20)</option>
                          <option value="BTC">Bitcoin (BTC)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs text-slate-500 dark:text-[#848E9C] mb-1.5">
                          Amount (USD)
                        </label>
                        <input
                          type="number"
                          min="10"
                          step="any"
                          required
                          value={withdrawAmountUsd}
                          onChange={(e) => setWithdrawAmountUsd(e.target.value)}
                          className="w-full min-h-[44px] px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                        />
                        {withdrawAsset === 'BTC' && btcPrice > 0 && (
                          <div className="text-[11px] font-mono text-slate-500 dark:text-[#848E9C] mt-1">
                            ≈ {((Number(withdrawAmountUsd) || 0) / btcPrice).toFixed(6)} BTC
                          </div>
                        )}
                      </div>
                      <div>
                        <label className="block text-xs text-slate-500 dark:text-[#848E9C] mb-1.5">
                          Destination Wallet
                        </label>
                        <input
                          type="text"
                          required
                          value={withdrawAddress}
                          onChange={(e) => setWithdrawAddress(e.target.value)}
                          placeholder={withdrawAsset === 'BTC' ? 'bc1q... address' : 'T... TRC-20 address'}
                          className="w-full min-h-[44px] px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                        />
                      </div>
                    </div>

                    {withdrawNotice && (
                      <div
                        className={`rounded-lg px-3.5 py-2.5 text-xs font-medium border ${
                          withdrawNotice.ok
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-[#0ECB81]'
                            : 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-[#F6465D]'
                        }`}
                      >
                        {withdrawNotice.text}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={withdrawSubmitting}
                      className="min-h-[44px] px-6 py-2.5 rounded-lg bg-[#F0B90B] hover:bg-[#FCD535] disabled:opacity-60 text-[#0B0E11] text-sm font-bold cursor-pointer"
                    >
                      {withdrawSubmitting ? 'Submitting Request...' : 'Request Withdrawal'}
                    </button>
                  </form>
                )}
              </div>

              {/* Transaction History Table */}
              <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 dark:border-[#2B3139]">
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Deposit, Withdrawal & Plan Ledger ({userTransactions.length})
                  </h3>
                </div>

                {userTransactions.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500 dark:text-[#848E9C]">
                    No transactions recorded for {user.uid} yet.
                  </div>
                ) : (
                  <>
                    <div className="sm:hidden divide-y divide-slate-200 dark:divide-[#2B3139]">
                      {userTransactions.map((tx) => (
                        <div key={`m-${tx.id}`} className="p-4 space-y-1.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-900 dark:text-white">
                              {tx.type} · {tx.asset}
                            </span>
                            <span
                              className={`font-semibold capitalize ${
                                tx.status === 'approved'
                                  ? 'text-emerald-600 dark:text-[#0ECB81]'
                                  : tx.status === 'pending'
                                  ? 'text-amber-600 dark:text-[#F0B90B]'
                                  : 'text-rose-600 dark:text-[#F6465D]'
                              }`}
                            >
                              {tx.status}
                            </span>
                          </div>
                          <div className="flex justify-between font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            <span>
                              {tx.amount} {tx.asset} (${tx.usdValue.toLocaleString('en-US')})
                            </span>
                            <span className="text-slate-500 dark:text-[#848E9C]">{tx.createdAt}</span>
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 dark:text-[#848E9C] break-all">
                            {tx.destination}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="hidden sm:block overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-[#2B3139] text-slate-500 dark:text-[#848E9C] font-sans">
                            <th className="py-3 px-5">Type</th>
                            <th className="py-3 px-4">Asset</th>
                            <th className="py-3 px-4 text-right">Amount</th>
                            <th className="py-3 px-4 text-right">USD Value</th>
                            <th className="py-3 px-4">Reference / Destination</th>
                            <th className="py-3 px-5 text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/70 dark:divide-[#2B3139]">
                          {userTransactions.map((tx) => (
                            <tr key={tx.id}>
                              <td className="py-3 px-5 font-sans font-semibold text-slate-900 dark:text-white">
                                {tx.type}
                                <div className="text-[11px] font-mono font-normal text-slate-500 dark:text-[#848E9C]">
                                  {tx.createdAt}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-slate-800 dark:text-slate-200">{tx.asset}</td>
                              <td className="py-3 px-4 text-right text-slate-800 dark:text-slate-200">
                                {tx.amount}
                              </td>
                              <td className="py-3 px-4 text-right font-semibold text-slate-900 dark:text-white">
                                ${tx.usdValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </td>
                              <td className="py-3 px-4 text-slate-500 dark:text-[#848E9C] max-w-[260px] truncate">
                                {tx.destination}
                              </td>
                              <td
                                className={`py-3 px-5 text-right font-sans font-semibold capitalize ${
                                  tx.status === 'approved'
                                    ? 'text-emerald-600 dark:text-[#0ECB81]'
                                    : tx.status === 'pending'
                                    ? 'text-amber-600 dark:text-[#F0B90B]'
                                    : 'text-rose-600 dark:text-[#F6465D]'
                                }`}
                              >
                                {tx.status}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* PLANS & YIELD */}
          {section === 'plans' && (
            <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl overflow-hidden">
              <div className="px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-[#2B3139] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    My Allocation Plans ({userOrders.length})
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-[#848E9C] mt-0.5">
                    Current tier: <span className="font-semibold text-amber-600 dark:text-[#F0B90B]">{activePlan.name}</span> · {activePlan.dailyTargetRate}% daily target rate
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onNavigateToPlans}
                  className="min-h-[40px] px-4 py-2 rounded-lg bg-[#F0B90B] hover:bg-[#FCD535] text-[#0B0E11] text-xs font-bold cursor-pointer"
                >
                  New Plan Allocation
                </button>
              </div>

              {userOrders.length === 0 ? (
                <div className="p-8 text-center space-y-3">
                  <p className="text-sm text-slate-600 dark:text-[#848E9C]">
                    You have not subscribed to an allocation plan yet.
                  </p>
                  <button
                    type="button"
                    onClick={onNavigateToPlans}
                    className="min-h-[42px] px-5 py-2 rounded-lg bg-[#F0B90B] hover:bg-[#FCD535] text-[#0B0E11] text-xs font-bold cursor-pointer"
                  >
                    Select Starter, Business, or Elite Plan
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-[#2B3139]">
                  {userOrders.map((ord) => {
                    const dailyGain = (ord.amountUsd * ord.dailyTargetRate) / 100;
                    const projectedTotal = ord.amountUsd + dailyGain * ord.horizonDays;
                    return (
                      <div key={ord.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display text-base font-bold text-slate-900 dark:text-white">
                              {ord.planName}
                            </span>
                            <span className="font-mono text-xs text-slate-500 dark:text-[#848E9C]">
                              {ord.id} · {ord.horizonDays} days
                            </span>
                          </div>
                          <div className="text-xs text-slate-500 dark:text-[#848E9C] font-mono break-all">
                            {ord.paymentMethod} · Ref: {ord.txReference} · {ord.createdAt}
                          </div>
                        </div>

                        <div className="grid grid-cols-3 sm:flex items-center gap-4 sm:gap-6 font-mono tabular-nums text-xs shrink-0">
                          <div>
                            <div className="font-sans text-[11px] text-slate-500 dark:text-[#848E9C]">Principal</div>
                            <div className="font-bold text-slate-900 dark:text-white mt-0.5">
                              ${ord.amountUsd.toLocaleString('en-US')}
                            </div>
                          </div>
                          <div>
                            <div className="font-sans text-[11px] text-slate-500 dark:text-[#848E9C]">Est. Maturity</div>
                            <div className="font-bold text-emerald-600 dark:text-[#0ECB81] mt-0.5">
                              ${projectedTotal.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-sans text-[11px] text-slate-500 dark:text-[#848E9C]">Status</div>
                            <div
                              className={`font-sans font-bold capitalize mt-0.5 ${
                                ord.status === 'active'
                                  ? 'text-emerald-600 dark:text-[#0ECB81]'
                                  : ord.status === 'pending'
                                  ? 'text-amber-600 dark:text-[#F0B90B]'
                                  : 'text-rose-600 dark:text-[#F6465D]'
                              }`}
                            >
                              {ord.status}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* PROFILE, KYC & SECURITY */}
          {section === 'profile' && (
            <div className="space-y-5">
              <div
                className={`rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  user.kycStatus === 'verified'
                    ? 'bg-emerald-500/8 border-emerald-500/30'
                    : user.kycStatus === 'rejected'
                    ? 'bg-rose-500/8 border-rose-500/30'
                    : 'bg-[#F0B90B]/10 border-[#F0B90B]/30'
                }`}
              >
                <div className="flex items-start gap-3">
                  {user.kycStatus === 'verified' ? (
                    <ShieldCheck className="w-5 h-5 text-[#0ECB81] shrink-0 mt-0.5" />
                  ) : user.kycStatus === 'rejected' ? (
                    <ShieldAlert className="w-5 h-5 text-[#F6465D] shrink-0 mt-0.5" />
                  ) : (
                    <Clock className="w-5 h-5 text-[#F0B90B] shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">
                      {user.kycStatus === 'verified'
                        ? 'Identity Verification Complete (Tier 2)'
                        : user.kycStatus === 'rejected'
                        ? 'KYC Document Needs Re-Submission'
                        : metrics.kycSubmitted
                        ? 'KYC Verification Under Compliance Review'
                        : 'Complete KYC Identity Verification'}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-[#848E9C] mt-0.5">
                      {user.kycStatus === 'verified'
                        ? `Your account enjoys $${metrics.dailyWithdrawLimitUsd.toLocaleString('en-US')} daily withdrawal limits and institutional custody protection.`
                        : 'Add your Passport, National ID, or Driver License number below so Compliance can verify your trader profile.'}
                    </p>
                  </div>
                </div>
                <div className="font-mono text-xs font-bold text-slate-900 dark:text-white shrink-0">
                  Limit: ${metrics.dailyWithdrawLimitUsd.toLocaleString('en-US')}/day
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                <form
                  onSubmit={handleProfileSave}
                  className="xl:col-span-7 bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-5 sm:p-6 space-y-4"
                >
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      Personal Profile & KYC Verification
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-[#848E9C] mt-0.5">
                      Keep your legal contact information and identity verification up to date.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs text-slate-500 dark:text-[#848E9C] mb-1.5">
                        Full Legal Name
                      </label>
                      <input
                        type="text"
                        required
                        value={profileName}
                        onChange={(e) => setProfileName(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-500 dark:text-[#848E9C] mb-1.5">
                        Registered Email
                      </label>
                      <input
                        type="email"
                        disabled
                        value={user.email}
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-lg bg-slate-100 dark:bg-[#0B0E11]/60 border border-slate-200 dark:border-[#2B3139] text-sm font-mono text-slate-500 dark:text-[#848E9C]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-500 dark:text-[#848E9C] mb-1.5">
                        Phone Number
                      </label>
                      <input
                        type="tel"
                        required
                        value={profilePhone}
                        onChange={(e) => setProfilePhone(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-500 dark:text-[#848E9C] mb-1.5">
                        Country / Jurisdiction
                      </label>
                      <select
                        value={profileCountry}
                        onChange={(e) => setProfileCountry(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                      >
                        {COUNTRIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-500 dark:text-[#848E9C] mb-1.5">
                        Identity Document Type
                      </label>
                      <select
                        value={kycDocType}
                        onChange={(e) => setKycDocType(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                      >
                        {KYC_DOC_TYPES.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-500 dark:text-[#848E9C] mb-1.5">
                        Document Number (KYC)
                      </label>
                      <input
                        type="text"
                        value={kycDocNumber}
                        onChange={(e) => setKycDocNumber(e.target.value)}
                        placeholder="ID / Passport number"
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                      />
                    </div>
                  </div>

                  {profileNotice && (
                    <div
                      className={`rounded-lg px-3.5 py-2.5 text-xs font-medium border ${
                        profileNotice.ok
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-[#0ECB81]'
                          : 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-[#F6465D]'
                      }`}
                    >
                      {profileNotice.text}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={profileSaving}
                    className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#F0B90B] hover:bg-[#FCD535] disabled:opacity-60 text-[#0B0E11] text-xs font-bold cursor-pointer"
                  >
                    {profileSaving ? 'Saving Profile...' : 'Save Profile & KYC Details'}
                  </button>
                </form>

                <div className="xl:col-span-5 space-y-5">
                  <form
                    onSubmit={handlePasswordChange}
                    className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-5 sm:p-6 space-y-3.5"
                  >
                    <div className="flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-[#F0B90B]" />
                      <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        Security & Password
                      </h2>
                    </div>

                    <div>
                      <label className="block text-xs text-slate-500 dark:text-[#848E9C] mb-1">
                        Current Password
                      </label>
                      <input
                        type="password"
                        required
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-500 dark:text-[#848E9C] mb-1">
                        New Password (min 8 chars)
                      </label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-500 dark:text-[#848E9C] mb-1">
                        Confirm New Password
                      </label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                      />
                    </div>

                    {passwordNotice && (
                      <div
                        className={`rounded-lg px-3 py-2 text-xs font-medium border ${
                          passwordNotice.ok
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-[#0ECB81]'
                            : 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-[#F6465D]'
                        }`}
                      >
                        {passwordNotice.text}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={passwordSaving}
                      className="w-full min-h-[42px] py-2 rounded-lg border border-slate-200 dark:border-[#2B3139] hover:border-[#F0B90B] text-xs font-bold text-slate-900 dark:text-white cursor-pointer"
                    >
                      {passwordSaving ? 'Updating Password...' : 'Update Password'}
                    </button>
                  </form>

                  {/* Preferences */}
                  <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-600 dark:text-[#848E9C]">Interface Theme</span>
                      <button
                        type="button"
                        onClick={onToggleTheme}
                        className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2B3139] text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-[#F0B90B] cursor-pointer"
                      >
                        {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                        {isDark ? 'Light Mode' : 'Dark Mode'}
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-600 dark:text-[#848E9C]">Web3 Custody Link</span>
                      <button
                        type="button"
                        onClick={onToggleWallet}
                        className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2B3139] text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-[#F0B90B] cursor-pointer"
                      >
                        <CheckCircle2 className={`w-3.5 h-3.5 ${walletConnected ? 'text-[#0ECB81]' : 'text-slate-400'}`} />
                        {walletConnected ? '0x71C9...89A4 Connected' : 'Connect Web3 Wallet'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
