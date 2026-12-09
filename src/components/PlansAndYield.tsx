import { useEffect, useId, useMemo, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { MEMBERSHIP_PLANS, STAKING_VAULTS, formatCompactUsd, formatPrice } from '../data/marketEngine';
import { OFFICIAL_PAYMENT_WALLETS } from '../data/paymentWallets';
import {
  AuthUserProfile,
  HoldingsMap,
  MarketAsset,
  MembershipPlan,
  PlanOrder,
  StakingVault,
} from '../types/crypto';
import { CoinIcon } from './CoinIcon';
import { ResilientImage } from './ResilientImage';

interface PlansAndYieldProps {
  activePlanId: MembershipPlan['id'];
  onSelectPlan: (planId: MembershipPlan['id']) => void;
  assets: MarketAsset[];
  holdings: HoldingsMap;
  plans?: MembershipPlan[];
  vaults?: StakingVault[];
  currentUser?: AuthUserProfile | null;
  userOrders?: PlanOrder[];
  onRequireSignupForPlan?: (message: string) => void;
  onPurchasePlan?: (payload: {
    planId: MembershipPlan['id'];
    amountUsd: number;
    horizonDays: number;
    paymentMethod: PlanOrder['paymentMethod'];
    txReference: string;
  }) => Promise<{ ok: boolean; message: string }>;
  onStakeVault: (payload: {
    vaultId: string;
    symbol: string;
    amount: number;
    apy: number;
    lockTerm: 'Flexible' | '30 Days' | '90 Days';
  }) => void;
  onDeployPlanAllocation?: (payload: {
    plan: MembershipPlan;
    amountUsd: number;
    horizonDays: number;
  }) => void;
}

function formatRangeUsd(min: number, max: number): string {
  const fmt = (n: number) =>
    `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return `${fmt(min)} – ${fmt(max)}`;
}

export function PlansAndYield({
  activePlanId,
  onSelectPlan,
  assets,
  holdings,
  plans = MEMBERSHIP_PLANS,
  vaults = STAKING_VAULTS,
  currentUser = null,
  userOrders = [],
  onRequireSignupForPlan,
  onPurchasePlan,
  onStakeVault,
  onDeployPlanAllocation,
}: PlansAndYieldProps) {
  const activePlan = plans.find((p) => p.id === activePlanId) ?? plans[0];

  const [allocationInput, setAllocationInput] = useState<string>(
    String(Math.round((activePlan.minAllocation + activePlan.maxAllocation) / 2))
  );
  const [selectedHorizon, setSelectedHorizon] = useState<number>(activePlan.termHorizons[1]);
  const [paymentMethod, setPaymentMethod] = useState<PlanOrder['paymentMethod']>('USDT TRC-20');
  const [txReference, setTxReference] = useState<string>('');
  const [purchasing, setPurchasing] = useState<boolean>(false);
  const [deployMessage, setDeployMessage] = useState<string | null>(null);
  const [copiedWalletId, setCopiedWalletId] = useState<string | null>(null);

  const [lockTerm, setLockTerm] = useState<'Flexible' | '30 Days' | '90 Days'>('90 Days');
  const [stakeAmounts, setStakeAmounts] = useState<Record<string, string>>({
    'vault-usdc': '2500',
    'vault-eth': '0.5',
    'vault-sol': '15',
    'vault-btc': '0.05',
  });
  const [stakeMessage, setStakeMessage] = useState<string | null>(null);
  const chartGradId = useId();

  const btcPrice = assets.find((a) => a.symbol === 'BTC')?.price ?? 96000;

  const handleCopyWallet = (id: string, address: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(address).catch(() => {});
    }
    setCopiedWalletId(id);
    setTimeout(() => {
      setCopiedWalletId((prev) => (prev === id ? null : prev));
    }, 2200);
  };

  useEffect(() => {
    const mid =
      activePlan.id === 'starter' ? 500 : activePlan.id === 'business' ? 5000 : 25000;
    setAllocationInput(String(mid));
    setSelectedHorizon(activePlan.termHorizons[1] ?? activePlan.termHorizons[0]);
  }, [activePlan.id]);

  const parsedAllocation = Number(allocationInput) || 0;
  const clampedAllocation = Math.max(
    activePlan.minAllocation,
    Math.min(activePlan.maxAllocation, parsedAllocation)
  );
  const outOfRange =
    parsedAllocation < activePlan.minAllocation || parsedAllocation > activePlan.maxAllocation;

  const projectionSeries = useMemo(() => {
    const dailyReturn = clampedAllocation * (activePlan.dailyTargetRate / 100);
    const pts: { day: number; value: number }[] = [];
    for (let d = 0; d <= selectedHorizon; d++) {
      pts.push({
        day: d,
        value: clampedAllocation + dailyReturn * d,
      });
    }
    return {
      pts,
      dailyReturn,
      totalTargetReturn: dailyReturn * selectedHorizon,
      maturityValue: clampedAllocation + dailyReturn * selectedHorizon,
    };
  }, [clampedAllocation, activePlan.dailyTargetRate, selectedHorizon]);

  const handleDeployAllocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireSignupForPlan?.(
        `Create your CryptoHub account (Email & Phone) to purchase the ${activePlan.name}.`
      );
      return;
    }

    if (outOfRange) {
      setDeployMessage(
        `Enter an amount between ${formatRangeUsd(
          activePlan.minAllocation,
          activePlan.maxAllocation
        )} for the ${activePlan.name}.`
      );
      return;
    }

    if (onPurchasePlan) {
      if (paymentMethod !== 'Desk Balance' && txReference.trim().length < 4) {
        setDeployMessage('Enter your blockchain payment TX hash to submit this purchase.');
        return;
      }
      setPurchasing(true);
      const res = await onPurchasePlan({
        planId: activePlan.id,
        amountUsd: parsedAllocation,
        horizonDays: selectedHorizon,
        paymentMethod,
        txReference: txReference.trim(),
      });
      setPurchasing(false);
      setDeployMessage(res.message);
      if (res.ok) {
        setTxReference('');
      }
      setTimeout(() => setDeployMessage(null), 5000);
      return;
    }

    onDeployPlanAllocation?.({
      plan: activePlan,
      amountUsd: parsedAllocation,
      horizonDays: selectedHorizon,
    });
    setDeployMessage(
      `Allocated ${formatPrice(parsedAllocation)} into ${activePlan.name} (${selectedHorizon}-day horizon at ${activePlan.dailyTargetRate}% daily target rate).`
    );
    setTimeout(() => setDeployMessage(null), 4500);
  };

  const tierBoost =
    activePlanId === 'business' ? 1.2 : activePlanId === 'elite' ? 1.8 : 0;

  const getVaultApy = (vault: (typeof STAKING_VAULTS)[number]) => {
    const base =
      lockTerm === 'Flexible'
        ? vault.flexibleApy
        : lockTerm === '30 Days'
        ? vault.days30Apy
        : vault.days90Apy;
    return base + (lockTerm === 'Flexible' ? 0 : tierBoost);
  };

  const handleStake = (vault: (typeof STAKING_VAULTS)[number]) => {
    const amount = Number(stakeAmounts[vault.id]) || 0;
    const balance = holdings[vault.symbol] ?? 0;
    if (amount < vault.minStake) {
      setStakeMessage(`Minimum stake for ${vault.symbol} is ${vault.minStake} ${vault.symbol}.`);
      return;
    }
    if (amount > balance) {
      setStakeMessage(`Insufficient ${vault.symbol} balance. Swap in Portfolio or deposit USDT.`);
      return;
    }
    const apy = getVaultApy(vault);
    onStakeVault({
      vaultId: vault.id,
      symbol: vault.symbol,
      amount,
      apy,
      lockTerm,
    });
    setStakeMessage(
      `Staked ${amount} ${vault.symbol} into ${vault.name} at ${apy.toFixed(1)}% APY (${lockTerm}).`
    );
    setTimeout(() => setStakeMessage(null), 4000);
  };

  return (
    <div className="space-y-10 sm:space-y-14 pb-12 sm:pb-16 pt-2 sm:pt-4">
      {/* Institutional Wealth & Investing Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-7 items-stretch">
        <div className="lg:col-span-7 bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-5 sm:p-8 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-500 dark:text-[#848E9C]">
              <span>Managed Digital Wealth</span>
              <span aria-hidden="true">·</span>
              <span>Structured Yield Horizons</span>
              <span aria-hidden="true">·</span>
              <span>20% Bonus at $10,000+</span>
            </div>
            <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight leading-[1.15] text-slate-900 dark:text-white text-balance">
              Institutional portfolio allocation designed for steady capital growth.
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-[#848E9C] leading-relaxed max-w-2xl">
              Select a structured allocation tier aligned with your capital window and term horizon.
              Investments of $10,000+ qualify for an automatic 20% cashback bonus ($2,000+ free).
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 sm:gap-5 pt-6 mt-6 border-t border-slate-200 dark:border-[#2B3139] text-xs">
            <div>
              <div className="text-slate-500 dark:text-[#848E9C]">Available USDT</div>
              <div className="mt-1 font-mono font-bold text-sm sm:text-base text-slate-900 dark:text-white tabular-nums">
                {formatPrice(holdings['USDT'] ?? 0)}
              </div>
            </div>
            <div>
              <div className="text-slate-500 dark:text-[#848E9C]">Target Rates</div>
              <div className="mt-1 font-mono font-bold text-sm sm:text-base text-emerald-600 dark:text-[#0ECB81] tabular-nums">
                Up to 3.5% / day
              </div>
            </div>
            <div>
              <div className="text-slate-500 dark:text-[#848E9C]">Custody Standard</div>
              <div className="mt-1 font-mono font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                Multi-Sig HSM
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 relative rounded-2xl overflow-hidden border border-slate-200 dark:border-[#2B3139] bg-slate-900 min-h-[250px] flex flex-col justify-end">
          <ResilientImage
            src="/src/assets/images/private_client_wealth_lounge_1796775429753.jpg"
            alt="CryptoHub private client wealth advisory lounge"
            className="absolute inset-0 w-full h-full object-cover"
            fallbackTitle="Private Client Wealth Desk"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />
          <div className="relative p-6 space-y-1.5">
            <div className="text-xs font-medium text-slate-300">
              Private Client Desk · Dedicated Allocation Support
            </div>
            <h2 className="font-display text-lg font-bold text-white">
              Transparent capital deployment from $100 to institutional tiers
            </h2>
          </div>
        </div>
      </section>

      {/* Portfolio Allocation Plans */}
      <section className="space-y-6 sm:space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 sm:gap-4">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Select Your Investment Tier
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Compare allocation ranges, term horizons, and fee tiers before locking capital.
            </p>
          </div>
        </div>

        {/* 3 Allocation Plan Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6 items-stretch">
          {plans.map((plan) => {
            const isSelected = plan.id === activePlanId;
            return (
              <div
                key={plan.id}
                className={`rounded-2xl p-5 sm:p-7 flex flex-col justify-between border transition-colors ${
                  isSelected
                    ? 'bg-white dark:bg-[#1E2329] border-[#F0B90B]'
                    : 'bg-white dark:bg-[#181A20] border-slate-200 dark:border-[#2B3139]'
                }`}
              >
                <div className="space-y-5">
                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {plan.audience}
                    </div>
                    <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white mt-1">
                      {plan.name}
                    </h2>
                  </div>

                  <div className="flex items-baseline gap-2 font-mono tabular-nums">
                    <span className="text-4xl font-bold text-slate-900 dark:text-white">
                      {plan.dailyTargetRate}%
                    </span>
                    <span className="text-xs font-sans text-slate-500 dark:text-slate-400">
                      daily target rate
                    </span>
                  </div>

                  <div className="space-y-3 py-4 border-y border-slate-200 dark:border-[#2B3139] text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">Allocation Range</span>
                      <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                        {formatRangeUsd(plan.minAllocation, plan.maxAllocation)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">Term Horizons</span>
                      <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                        {plan.termHorizons.join(' / ')} days
                      </span>
                    </div>
                  </div>

                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {plan.summary}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectPlan(plan.id)}
                  className={`mt-6 sm:mt-7 w-full min-h-[44px] rounded-lg text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    isSelected
                      ? 'bg-[#0ECB81] text-[#0B0E11]'
                      : 'bg-[#F0B90B] hover:bg-[#FCD535] text-[#0B0E11]'
                  }`}
                >
                  {isSelected ? 'Selected Plan' : `Select ${plan.name}`}
                </button>
              </div>
            );
          })}
        </div>

        {/* Interactive Allocation Projection & Deployment Simulator */}
        <form
          onSubmit={handleDeployAllocation}
          className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-4 sm:p-6 lg:p-7 grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-center"
        >
          <div className="lg:col-span-5 space-y-5">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Active Plan Simulator · {activePlan.dailyTargetRate}% Daily Target Rate
              </div>
              <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                {activePlan.name} Allocation Builder
              </h3>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                <span>Capital Allocation (USDT)</span>
                <span className="font-mono tabular-nums">
                  {formatRangeUsd(activePlan.minAllocation, activePlan.maxAllocation)}
                </span>
              </div>
              <input
                type="number"
                step="any"
                value={allocationInput}
                onChange={(e) => setAllocationInput(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
              />
              <input
                type="range"
                min={activePlan.minAllocation}
                max={activePlan.maxAllocation}
                step={activePlan.id === 'starter' ? 10 : activePlan.id === 'business' ? 100 : 500}
                value={clampedAllocation}
                onChange={(e) => setAllocationInput(e.target.value)}
                className="w-full mt-2 accent-[#F0B90B] cursor-pointer"
              />
              {parsedAllocation >= 10000 && (
                <div className="mt-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-3 py-1.5 text-xs font-semibold text-emerald-600 dark:text-[#0ECB81]">
                  20% Offer Unlocked: +${(parsedAllocation * 0.2).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Cashback Bonus Included
                </div>
              )}
            </div>

            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">Term Horizon</div>
              <div className="grid grid-cols-3 gap-2 bg-slate-100 dark:bg-[#0B0E11] p-1 rounded-lg border border-slate-200 dark:border-[#2B3139]">
                {activePlan.termHorizons.map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => setSelectedHorizon(days)}
                    className={`py-1.5 text-xs font-mono font-semibold rounded-md transition-colors cursor-pointer ${
                      selectedHorizon === days
                        ? 'bg-white dark:bg-[#2B3139] text-slate-900 dark:text-[#F0B90B] shadow-sm'
                        : 'text-slate-500 dark:text-[#848E9C]'
                    }`}
                  >
                    {days} days
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">Crypto Payment Channel</div>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PlanOrder['paymentMethod'])}
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] text-xs font-semibold text-slate-900 dark:text-white cursor-pointer"
                >
                  <option value="USDT TRC-20">USDT (TRC-20)</option>
                  <option value="Bitcoin (BTC)">Bitcoin (BTC)</option>
                  <option value="USDT ERC-20">USDT (ERC-20)</option>
                  <option value="Desk Balance">Account USDT Balance</option>
                </select>
              </div>
              {paymentMethod !== 'Desk Balance' ? (
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                    Blockchain TX Hash
                  </div>
                  <input
                    type="text"
                    value={txReference}
                    onChange={(e) => setTxReference(e.target.value)}
                    placeholder={
                      paymentMethod === 'Bitcoin (BTC)'
                        ? 'e.g. BTC txid...'
                        : 'e.g. TRC20 / ERC20 tx hash...'
                    }
                    className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                  />
                </div>
              ) : (
                <div className="flex flex-col justify-end text-xs font-mono text-slate-500 dark:text-slate-400 pb-2">
                  Account USDT:{' '}
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {formatPrice(currentUser?.usdtBalance ?? 0)}
                  </span>
                </div>
              )}
            </div>

            {/* Official Crypto Payment & Deposit Addresses (TRC-20 & Bitcoin) */}
            <div className="rounded-xl bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  Official Plan Payment Wallets
                </span>
                <span className="text-[11px] text-amber-600 dark:text-[#F0B90B] font-medium">
                  Manual verification: Up to 24 hours max
                </span>
              </div>

              <div className="space-y-2">
                {OFFICIAL_PAYMENT_WALLETS.map((wallet) => {
                  const isSelected = paymentMethod === wallet.paymentMethod;
                  const btcEquivalent =
                    wallet.assetSymbol === 'BTC' && btcPrice > 0
                      ? (clampedAllocation / btcPrice).toFixed(6)
                      : null;

                  return (
                    <div
                      key={wallet.id}
                      onClick={() => setPaymentMethod(wallet.paymentMethod)}
                      className={`rounded-lg border p-2.5 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-white dark:bg-[#181A20] border-[#F0B90B]'
                          : 'bg-white/60 dark:bg-[#181A20]/60 border-slate-200 dark:border-[#2B3139] hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <CoinIcon symbol={wallet.assetSymbol} size={20} />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {wallet.title}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-[#848E9C]">
                              {wallet.networkLabel}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {btcEquivalent && (
                            <span className="text-[11px] font-mono font-semibold text-amber-600 dark:text-[#F0B90B] tabular-nums">
                              ≈ {btcEquivalent} BTC
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setPaymentMethod(wallet.paymentMethod);
                              handleCopyWallet(wallet.id, wallet.address);
                            }}
                            className="min-h-[32px] px-2.5 py-1 rounded-md bg-slate-100 dark:bg-[#2B3139] hover:bg-[#F0B90B] hover:text-[#0B0E11] text-[11px] font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            {copiedWalletId === wallet.id ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-500" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                Copy
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                      <div className="font-mono text-[11px] text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-[#0B0E11] rounded px-2.5 py-1.5 break-all select-all">
                        {wallet.address}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {deployMessage && (
              <div className="rounded-lg bg-[#F0B90B]/10 border border-[#F0B90B]/30 px-3.5 py-2.5 text-xs font-medium text-amber-700 dark:text-[#F0B90B]">
                {deployMessage}
              </div>
            )}

            <button
              type="submit"
              disabled={purchasing}
              className="w-full min-h-[46px] rounded-lg bg-[#F0B90B] hover:bg-[#FCD535] disabled:opacity-60 text-[#0B0E11] text-sm font-bold transition-colors cursor-pointer"
            >
              {purchasing
                ? 'Submitting Plan Order...'
                : currentUser
                ? `Purchase ${activePlan.name} (${selectedHorizon} days)`
                : `Sign Up to Purchase ${activePlan.name}`}
            </button>

            {currentUser && userOrders.length > 0 && (
              <div className="pt-2 border-t border-slate-200 dark:border-[#2B3139] space-y-1.5 text-xs">
                <div className="font-semibold text-slate-700 dark:text-slate-300">
                  Recent Plan Orders ({userOrders.length})
                </div>
                {userOrders.slice(0, 3).map((ord) => (
                  <div key={ord.id} className="flex items-center justify-between gap-2 font-mono">
                    <span className="font-sans text-slate-600 dark:text-slate-400 truncate">
                      {ord.planName} · {formatPrice(ord.amountUsd)} ({ord.horizonDays}d)
                    </span>
                    <span
                      className={`font-sans font-semibold capitalize shrink-0 ${
                        ord.status === 'active'
                          ? 'text-[#0ECB81]'
                          : ord.status === 'pending'
                          ? 'text-amber-600 dark:text-[#F0B90B]'
                          : 'text-[#F6465D]'
                      }`}
                    >
                      {ord.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] rounded-xl p-4 font-mono tabular-nums">
              <div>
                <div className="text-[11px] font-sans text-slate-500 dark:text-slate-400">
                  Daily Target Output
                </div>
                <div className="mt-1 text-base sm:text-lg font-bold text-emerald-600 dark:text-emerald-400">
                  +{formatPrice(projectionSeries.dailyReturn)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-sans text-slate-500 dark:text-slate-400">
                  Target Gain ({selectedHorizon}d)
                </div>
                <div className="mt-1 text-base sm:text-lg font-bold text-emerald-600 dark:text-emerald-400">
                  +{formatPrice(projectionSeries.totalTargetReturn)}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-sans text-slate-500 dark:text-slate-400">
                  Projected Value
                </div>
                <div className="mt-1 text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  {formatPrice(projectionSeries.maturityValue)}
                </div>
              </div>
            </div>

            {/* Linear Target Growth Graph */}
            <svg viewBox="0 0 600 180" className="w-full h-auto block">
              <defs>
                <linearGradient id={chartGradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#F0B90B" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#F0B90B" stopOpacity="0" />
                </linearGradient>
              </defs>
              {(() => {
                const vals = projectionSeries.pts.map((p) => p.value);
                const min = Math.min(...vals) * 0.96;
                const max = Math.max(...vals) * 1.03 || 1;
                const w = 600;
                const h = 152;
                const coords = projectionSeries.pts.map((p, i) => {
                  const x = (i / Math.max(1, projectionSeries.pts.length - 1)) * (w - 20) + 10;
                  const y = h - ((p.value - min) / (max - min)) * (h - 20) - 8;
                  return `${x.toFixed(1)},${y.toFixed(1)}`;
                });
                const area = `M 10,${h} L ${coords.join(' L ')} L ${w - 10},${h} Z`;
                const line = `M ${coords.join(' L ')}`;
                return (
                  <>
                    <path d={area} fill={`url(#${chartGradId})`} />
                    <path d={line} fill="none" stroke="#F0B90B" strokeWidth={2.25} />
                    <text
                      x={10}
                      y={172}
                      className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono tabular-nums"
                    >
                      Day 0 · {formatPrice(clampedAllocation)}
                    </text>
                    <text
                      x={w - 10}
                      y={172}
                      textAnchor="end"
                      className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono tabular-nums"
                    >
                      Day {selectedHorizon} · {formatPrice(projectionSeries.maturityValue)}
                    </text>
                  </>
                );
              })()}
            </svg>
          </div>
        </form>

        {/* Quantitative Tier Comparison Matrix */}
        <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-[#2B3139]">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              Plan Specification Matrix
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#2B3139] text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-6">Specification</th>
                  {plans.map((p) => (
                    <th key={p.id} className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                      {p.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-white/6 text-xs sm:text-sm">
                <tr>
                  <td className="py-3 px-6 text-slate-600 dark:text-slate-400">Daily Target Rate</td>
                  {plans.map((p) => (
                    <td
                      key={p.id}
                      className="py-3 px-4 font-mono tabular-nums font-semibold text-emerald-600 dark:text-emerald-400"
                    >
                      {p.dailyTargetRate}%
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 px-6 text-slate-600 dark:text-slate-400">Allocation Range</td>
                  {plans.map((p) => (
                    <td key={p.id} className="py-3 px-4 font-mono tabular-nums text-slate-900 dark:text-white">
                      {formatRangeUsd(p.minAllocation, p.maxAllocation)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 px-6 text-slate-600 dark:text-slate-400">Term Horizons</td>
                  {plans.map((p) => (
                    <td key={p.id} className="py-3 px-4 font-mono tabular-nums text-slate-900 dark:text-white">
                      {p.termHorizons.join(' / ')} days
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 px-6 text-slate-600 dark:text-slate-400">Perpetual Maker / Taker</td>
                  {plans.map((p) => (
                    <td key={p.id} className="py-3 px-4 font-mono tabular-nums text-slate-900 dark:text-white">
                      {p.makerFeeBps.toFixed(1)} / {p.takerFeeBps.toFixed(1)} bps
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 px-6 text-slate-600 dark:text-slate-400">Futures Leverage Limit</td>
                  {plans.map((p) => (
                    <td key={p.id} className="py-3 px-4 font-mono tabular-nums text-slate-900 dark:text-white">
                      {p.maxLeverage}x
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-3 px-6 text-slate-600 dark:text-slate-400">Custody Architecture</td>
                  {plans.map((p) => (
                    <td key={p.id} className="py-3 px-4 text-slate-700 dark:text-slate-300">
                      {p.custodyTier}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Staking & Yield Vaults */}
      <section className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Validator & Liquidity Staking Vaults
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Allocate spot holdings into validator or treasury vaults. Active {activePlan.name} boost:{' '}
              <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                +{tierBoost.toFixed(1)}% APY
              </span>{' '}
              on fixed terms.
            </p>
          </div>

          <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#181A20] p-1 rounded-lg border border-slate-200 dark:border-[#2B3139] self-start">
            {(['Flexible', '30 Days', '90 Days'] as const).map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => setLockTerm(term)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  lockTerm === term
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {term}
              </button>
            ))}
          </div>
        </div>

        {stakeMessage && (
          <div className="rounded-xl bg-[#F0B90B]/10 border border-[#F0B90B]/30 px-4 py-3 text-sm text-amber-700 dark:text-[#F0B90B] font-medium">
            {stakeMessage}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {vaults.map((vault) => {
            const apy = getVaultApy(vault);
            const balance = holdings[vault.symbol] ?? 0;
            const amount = Math.max(0, Number(stakeAmounts[vault.id]) || 0);
            const unitPrice =
              vault.symbol === 'USDC'
                ? 1
                : assets.find((a) => a.symbol === vault.symbol)?.price ?? 1;
            const estAnnualUsd = amount * unitPrice * (apy / 100);

            return (
              <div
                key={vault.id}
                className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-4 sm:p-6 space-y-4 sm:space-y-5"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <CoinIcon symbol={vault.symbol} size={34} />
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {vault.symbol} Vault · {vault.payoutCadence}
                      </div>
                      <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                        {vault.name}
                      </h3>
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums shrink-0">
                    <div className="text-xl sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                      {apy.toFixed(1)}%
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Net APY</div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 sm:gap-3 text-xs font-mono tabular-nums py-3 border-y border-slate-200 dark:border-[#2B3139]">
                  <div>
                    <div className="text-slate-500 dark:text-slate-400 font-sans">Vault TVL</div>
                    <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                      {formatCompactUsd(vault.tvlUsd)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400 font-sans">Available</div>
                    <div className="font-semibold text-slate-900 dark:text-white mt-0.5 truncate">
                      {balance.toLocaleString('en-US', { maximumFractionDigits: 4 })} {vault.symbol}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500 dark:text-slate-400 font-sans">Est. Annual</div>
                    <div className="font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5 truncate">
                      +{formatPrice(estAnnualUsd)}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3">
                  <input
                    type="number"
                    step="any"
                    value={stakeAmounts[vault.id] ?? ''}
                    onChange={(e) =>
                      setStakeAmounts((prev) => ({ ...prev, [vault.id]: e.target.value }))
                    }
                    aria-label={`Amount of ${vault.symbol} to stake`}
                    className="flex-1 px-3 min-h-[42px] rounded-lg bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                  />
                  <button
                    type="button"
                    disabled={vault.paused}
                    onClick={() => handleStake(vault)}
                    className={`px-4 min-h-[42px] rounded-lg text-sm font-bold transition-colors whitespace-nowrap shrink-0 ${
                      vault.paused
                        ? 'bg-slate-200 dark:bg-[#2B3139] text-slate-500 dark:text-[#848E9C] cursor-not-allowed'
                        : 'bg-[#F0B90B] hover:bg-[#FCD535] text-[#0B0E11] cursor-pointer'
                    }`}
                  >
                    {vault.paused ? 'Paused' : `Stake ${vault.symbol}`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Institutional Execution & Advisory Showcase */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-white/8 bg-slate-900 min-h-[260px] flex flex-col justify-end">
          <ResilientImage
            src="/src/assets/images/institutional_desk_architecture_1796343261416.jpg"
            alt="Institutional quantitative execution desk overlooking financial district"
            className="absolute inset-0 w-full h-full object-cover"
            fallbackTitle="Institutional Trading Desk"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />
          <div className="relative p-6 space-y-1.5">
            <div className="text-xs font-medium text-slate-300">
              01. Quantitative Strategy Desk · Active Rebalancing
            </div>
            <h3 className="font-display text-lg font-bold text-white">
              Market-neutral liquidity provisioning across major pairs
            </h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Plan capital is routed across vetted perpetual funding spreads and spot liquidity pools with continuous risk caps.
            </p>
          </div>
        </div>

        <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-white/8 bg-slate-900 min-h-[260px] flex flex-col justify-end">
          <ResilientImage
            src="/src/assets/images/quantitative_portfolio_terminal_1796775429867.jpg"
            alt="Portfolio manager reviewing structured yield curves"
            className="absolute inset-0 w-full h-full object-cover"
            fallbackTitle="Transparent Yield Reporting"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />
          <div className="relative p-6 space-y-1.5">
            <div className="text-xs font-medium text-slate-300">
              02. Verifiable Reporting · Direct Treasury Payouts
            </div>
            <h3 className="font-display text-lg font-bold text-white">
              Real-time plan tracking inside your Account Dashboard
            </h3>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Monitor every verified blockchain deposit, active plan maturity countdown, and withdrawal settlement with full audit records.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
