import { useEffect, useState } from 'react';
import { Check, CheckCircle2, Copy, Eye, EyeOff, LogOut, Moon, Sun, UserPlus, Wallet, X } from 'lucide-react';
import { OFFICIAL_PAYMENT_WALLETS } from '../data/paymentWallets';
import { AuthUserProfile, MembershipPlan, PlanOrder } from '../types/crypto';
import { CoinIcon } from './CoinIcon';

interface AuthModalProps {
  open: boolean;
  initialMode?: 'signup' | 'login' | 'account';
  onClose: () => void;
  user: AuthUserProfile | null;
  userToken: string | null;
  userOrders: PlanOrder[];
  onAuthSuccess: (token: string, user: AuthUserProfile, orders: PlanOrder[]) => void;
  onUserUpdated: (user: AuthUserProfile) => void;
  onLogout: () => void;
  walletConnected: boolean;
  onToggleWallet: () => void;
  usdtBalance: number;
  btcPrice?: number;
  onDepositPaperUsdt: (amount: number) => void;
  activePlan: MembershipPlan;
  isDark: boolean;
  onToggleTheme: () => void;
  pendingContextMessage?: string | null;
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

export function AuthModal({
  open,
  initialMode = 'signup',
  onClose,
  user,
  userToken,
  userOrders,
  onAuthSuccess,
  onUserUpdated,
  onLogout,
  walletConnected,
  onToggleWallet,
  usdtBalance,
  btcPrice = 96000,
  onDepositPaperUsdt,
  activePlan,
  isDark,
  onToggleTheme,
  pendingContextMessage,
}: AuthModalProps) {
  const [mode, setMode] = useState<'signup' | 'login'>(
    initialMode === 'login' ? 'login' : 'signup'
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [country, setCountry] = useState('United Arab Emirates');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMode(initialMode === 'login' ? 'login' : 'signup');
      setError(null);
    }
  }, [open, initialMode]);

  // Real deposit request state (for signed-in users)
  const [depositAsset, setDepositAsset] = useState<'USDT' | 'BTC'>('USDT');
  const [depositAmount, setDepositAmount] = useState('1000');
  const [depositHash, setDepositHash] = useState('');
  const [depositNotice, setDepositNotice] = useState<string | null>(null);
  const [copiedWallet, setCopiedWallet] = useState(false);

  if (!open) return null;

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const endpoint = mode === 'signup' ? '/api/auth/signup' : '/api/auth/login';
      const payload =
        mode === 'signup'
          ? { name, email, phone, country, password }
          : { email, password };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        token?: string;
        user?: AuthUserProfile;
        orders?: PlanOrder[];
        error?: string;
      };
      if (!res.ok || !data.token || !data.user) {
        setError(data.error || 'Authentication failed.');
        return;
      }
      onAuthSuccess(data.token, data.user, data.orders || []);
      onClose();
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const activeDepositWallet =
    OFFICIAL_PAYMENT_WALLETS.find((w) => w.assetSymbol === depositAsset) ?? OFFICIAL_PAYMENT_WALLETS[0];

  const handleCopyDepositAddress = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(activeDepositWallet.address).catch(() => {});
    }
    setCopiedWallet(true);
    setTimeout(() => setCopiedWallet(false), 2000);
  };

  const handleDepositSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userToken) return;
    setDepositNotice(null);
    const numAmount = Number(depositAmount);
    const usdValue = depositAsset === 'BTC' ? numAmount * btcPrice : numAmount;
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
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setDepositNotice(data.error || 'Failed to submit deposit.');
        return;
      }
      setDepositHash('');
      setDepositNotice(
        `${depositAsset} deposit submitted for Admin verification. Account balance updates once approved.`
      );
      // Refresh profile
      const meRes = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      if (meRes.ok) {
        const meData = (await meRes.json()) as { user?: AuthUserProfile };
        if (meData.user) onUserUpdated(meData.user);
      }
    } catch {
      setDepositNotice('Unable to submit deposit.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-lg bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 pb-safe sm:pb-6 space-y-5 shadow-2xl max-h-[92vh] overflow-y-auto sm:my-auto">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            {user ? (
              <CheckCircle2 className="w-5 h-5 text-[#0ECB81] shrink-0" />
            ) : (
              <UserPlus className="w-5 h-5 text-[#F0B90B] shrink-0" />
            )}
            <h2
              id="auth-modal-title"
              className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate"
            >
              {user
                ? `${user.name} · Account & Wallet`
                : mode === 'signup'
                ? 'Create CryptoHub Account'
                : 'Sign In to CryptoHub'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/8 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {pendingContextMessage && !user && (
          <div className="rounded-xl bg-[#F0B90B]/10 border border-[#F0B90B]/30 px-3.5 py-2.5 text-xs font-medium text-amber-700 dark:text-[#F0B90B]">
            {pendingContextMessage}
          </div>
        )}

        {!user ? (
          <>
            {/* Sign Up / Sign In Switcher */}
            <div className="grid grid-cols-2 gap-1 bg-slate-100 dark:bg-[#0B0E11] p-1 rounded-lg border border-slate-200 dark:border-[#2B3139]">
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setError(null);
                }}
                className={`min-h-[40px] py-2 text-xs font-bold rounded-md transition-colors cursor-pointer ${
                  mode === 'signup'
                    ? 'bg-[#F0B90B] text-[#0B0E11]'
                    : 'text-slate-500 dark:text-[#848E9C]'
                }`}
              >
                Create Account
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`min-h-[40px] py-2 text-xs font-bold rounded-md transition-colors cursor-pointer ${
                  mode === 'login'
                    ? 'bg-[#F0B90B] text-[#0B0E11]'
                    : 'text-slate-500 dark:text-[#848E9C]'
                }`}
              >
                Sign In
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-3.5">
              {mode === 'signup' && (
                <div>
                  <label className="block text-xs font-medium text-slate-500 dark:text-[#848E9C] mb-1">
                    Full Legal Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Ali Raza"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-[#848E9C] mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                />
              </div>

              {mode === 'signup' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-500 dark:text-[#848E9C] mb-1">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+92 300 1234567"
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-500 dark:text-[#848E9C] mb-1">
                      Country / Region
                    </label>
                    <select
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2.5 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                    >
                      {COUNTRIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-[#848E9C] mb-1">
                  Password (min 8 characters)
                </label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create strong password"
                    className="w-full min-h-[44px] pl-3.5 pr-11 py-2.5 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label={showPass ? 'Hide password' : 'Show password'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs font-medium text-rose-600 dark:text-[#F6465D]">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[44px] py-2.5 rounded-lg bg-[#F0B90B] hover:bg-[#FCD535] disabled:opacity-60 text-[#0B0E11] text-sm font-bold transition-colors cursor-pointer"
              >
                {submitting
                  ? 'Processing...'
                  : mode === 'signup'
                  ? 'Register & Continue'
                  : 'Sign In'}
              </button>
            </form>
          </>
        ) : (
          <div className="space-y-4">
            {/* Signed-In Profile Summary */}
            <div className="bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] rounded-xl p-4 space-y-2.5 text-xs">
              <div className="flex flex-wrap justify-between gap-1.5">
                <span className="text-slate-500 dark:text-[#848E9C]">UID / Country</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white text-right">
                  {user.uid} · {user.country}
                </span>
              </div>
              <div className="flex flex-wrap justify-between gap-1.5">
                <span className="text-slate-500 dark:text-[#848E9C]">Email & Phone</span>
                <span className="font-mono text-slate-900 dark:text-white break-all text-right">
                  {user.email} · {user.phone}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-[#848E9C]">KYC Compliance</span>
                <span
                  className={`font-semibold capitalize ${
                    user.kycStatus === 'verified'
                      ? 'text-[#0ECB81]'
                      : user.kycStatus === 'pending'
                      ? 'text-amber-600 dark:text-[#F0B90B]'
                      : 'text-[#F6465D]'
                  }`}
                >
                  {user.kycStatus}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-[#848E9C]">Active Tier</span>
                <span className="font-semibold text-amber-600 dark:text-[#F0B90B]">
                  {activePlan.name}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 dark:text-[#848E9C]">Account USDT Balance</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                  ${user.usdtBalance.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            {/* Submit Deposit for Admin Approval */}
            <form onSubmit={handleDepositSubmit} className="space-y-3 pt-2 border-t border-slate-200 dark:border-[#2B3139]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Official Deposit Wallets (Admin Verified)
                </span>
                <div className="grid grid-cols-2 gap-1 bg-slate-100 dark:bg-[#0B0E11] p-0.5 rounded-lg border border-slate-200 dark:border-[#2B3139]">
                  <button
                    type="button"
                    onClick={() => {
                      setDepositAsset('USDT');
                      setDepositAmount('1000');
                    }}
                    className={`px-2.5 py-1 text-[11px] font-bold rounded-md cursor-pointer ${
                      depositAsset === 'USDT'
                        ? 'bg-[#F0B90B] text-[#0B0E11]'
                        : 'text-slate-500 dark:text-[#848E9C]'
                    }`}
                  >
                    TRC-20
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDepositAsset('BTC');
                      setDepositAmount('0.05');
                    }}
                    className={`px-2.5 py-1 text-[11px] font-bold rounded-md cursor-pointer ${
                      depositAsset === 'BTC'
                        ? 'bg-[#F0B90B] text-[#0B0E11]'
                        : 'text-slate-500 dark:text-[#848E9C]'
                    }`}
                  >
                    Bitcoin
                  </button>
                </div>
              </div>

              <div className="rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CoinIcon symbol={activeDepositWallet.assetSymbol} size={20} />
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      {activeDepositWallet.title}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyDepositAddress}
                    className="min-h-[30px] px-2.5 py-1 rounded-md bg-slate-200/80 dark:bg-[#2B3139] hover:bg-[#F0B90B] hover:text-[#0B0E11] text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedWallet ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-500" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        Copy Address
                      </>
                    )}
                  </button>
                </div>
                <div className="font-mono text-[11px] text-slate-700 dark:text-slate-300 break-all select-all">
                  {activeDepositWallet.address}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <input
                    type="number"
                    min={depositAsset === 'BTC' ? '0.0005' : '10'}
                    step="any"
                    value={depositAmount}
                    onChange={(e) => setDepositAmount(e.target.value)}
                    placeholder={`Amount (${depositAsset})`}
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-xs text-slate-900 dark:text-white"
                  />
                  {depositAsset === 'BTC' && (Number(depositAmount) || 0) > 0 && (
                    <div className="text-[10px] font-mono text-slate-500 dark:text-[#848E9C] mt-1">
                      ≈ ${((Number(depositAmount) || 0) * btcPrice).toLocaleString('en-US', { maximumFractionDigits: 2 })} USD
                    </div>
                  )}
                </div>
                <input
                  type="text"
                  required
                  value={depositHash}
                  onChange={(e) => setDepositHash(e.target.value)}
                  placeholder={`${depositAsset === 'BTC' ? 'Bitcoin TXID' : 'TRC-20 TX Hash'}`}
                  className="sm:col-span-2 min-h-[42px] px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-xs text-slate-900 dark:text-white"
                />
              </div>
              {depositNotice && (
                <div className="text-[11px] font-medium text-amber-700 dark:text-[#F0B90B]">
                  {depositNotice}
                </div>
              )}
              <button
                type="submit"
                className="w-full min-h-[44px] py-2.5 rounded-lg bg-[#F0B90B] hover:bg-[#FCD535] text-[#0B0E11] text-xs font-bold cursor-pointer"
              >
                Submit {activeDepositWallet.title} Deposit Proof
              </button>
            </form>

            {userOrders.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-[#2B3139]">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Your Plan Subscriptions ({userOrders.length})
                </div>
                <div className="max-h-28 overflow-y-auto space-y-1.5 text-xs font-mono">
                  {userOrders.map((o) => (
                    <div
                      key={o.id}
                      className="flex items-center justify-between gap-2 bg-slate-50 dark:bg-[#0B0E11] px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2B3139]"
                    >
                      <span className="font-sans font-medium text-slate-800 dark:text-slate-200 truncate">
                        {o.planName} · ${o.amountUsd.toLocaleString('en-US')}
                      </span>
                      <span
                        className={`capitalize font-sans font-semibold shrink-0 ${
                          o.status === 'active'
                            ? 'text-[#0ECB81]'
                            : o.status === 'pending'
                            ? 'text-amber-600 dark:text-[#F0B90B]'
                            : 'text-[#F6465D]'
                        }`}
                      >
                        {o.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Desk Wallet & Theme Controls */}
        <div className="pt-3 border-t border-slate-200 dark:border-[#2B3139] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-500 dark:text-[#848E9C]">
              Trading Desk Paper Margin: <span className="font-mono font-semibold text-slate-900 dark:text-white">${usdtBalance.toLocaleString('en-US', { maximumFractionDigits: 2 })}</span>
            </span>
            <button
              type="button"
              onClick={() => onDepositPaperUsdt(10000)}
              className="min-h-[36px] px-2 font-mono font-semibold text-amber-600 dark:text-[#F0B90B] hover:underline cursor-pointer"
            >
              +$10k Demo Margin
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={onToggleWallet}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2B3139] text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-[#F0B90B] cursor-pointer"
            >
              <Wallet className="w-3.5 h-3.5 text-[#F0B90B]" />
              {walletConnected ? 'Disconnect Web3 Wallet' : 'Connect Web3 Wallet'}
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleTheme}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2B3139] text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/8 cursor-pointer"
              >
                {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                {isDark ? 'Light' : 'Dark'}
              </button>

              {user && (
                <button
                  type="button"
                  onClick={() => {
                    onLogout();
                    onClose();
                  }}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
