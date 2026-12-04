import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDownUp,
  ArrowLeft,
  Check,
  Download,
  FileText,
  Layers,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  Sliders,
  Trash2,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import { DailyRevenuePoint } from '../data/adminData';
import { formatCompactUsd, formatPrice } from '../data/marketEngine';
import {
  AdminAuditLog,
  AdminUser,
  FuturesPosition,
  MarketAsset,
  MembershipPlan,
  PlanOrder,
  PlatformControls,
  StakingVault,
  TreasuryTx,
} from '../types/crypto';
import { CoinIcon } from './CoinIcon';

type AdminSection = 'overview' | 'users' | 'treasury' | 'markets' | 'plans' | 'audit';

interface AdminPanelProps {
  assets: MarketAsset[];
  onUpdateAssetConfig: (
    symbol: string,
    patch: Partial<Pick<MarketAsset, 'maxLeverage' | 'fundingRate' | 'marketStatus'>>
  ) => void;
  plans: MembershipPlan[];
  onUpdatePlan: (planId: MembershipPlan['id'], patch: Partial<MembershipPlan>) => void;
  vaults: StakingVault[];
  onUpdateVault: (vaultId: string, patch: Partial<StakingVault>) => void;
  positions: FuturesPosition[];
  onForceClosePosition: (positionId: string) => void;
  users: AdminUser[];
  onUpdateUser: (userId: string, patch: Partial<AdminUser>, logAction: string) => void;
  onDeleteUser?: (userId: string) => void;
  planOrders: PlanOrder[];
  onProcessPlanOrder: (orderId: string, decision: 'active' | 'rejected') => void;
  treasuryTxs: TreasuryTx[];
  onProcessTreasuryTx: (txId: string, decision: 'approved' | 'rejected') => void;
  auditLogs: AdminAuditLog[];
  platformControls: PlatformControls;
  onTogglePlatformControl: (key: keyof PlatformControls) => void;
  revenueSeries: DailyRevenuePoint[];
  deskUsdtBalance: number;
  adminEmail?: string;
  adminError?: string | null;
  onClearAdminError?: () => void;
  onRefreshAdminState?: () => void;
  onAdminLogout?: () => void;
  onBackToExchange?: () => void;
}

export function AdminPanel({
  assets,
  onUpdateAssetConfig,
  plans,
  onUpdatePlan,
  vaults,
  onUpdateVault,
  positions,
  onForceClosePosition,
  users,
  onUpdateUser,
  onDeleteUser,
  planOrders,
  onProcessPlanOrder,
  treasuryTxs,
  onProcessTreasuryTx,
  auditLogs,
  platformControls,
  onTogglePlatformControl,
  revenueSeries,
  deskUsdtBalance,
  adminEmail,
  adminError,
  onClearAdminError,
  onRefreshAdminState,
  onAdminLogout,
  onBackToExchange,
}: AdminPanelProps) {
  const [section, setSection] = useState<AdminSection>('overview');
  const [notice, setNotice] = useState<string | null>(null);
  const [hoverDayIdx, setHoverDayIdx] = useState<number | null>(null);

  // Users & KYC state
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'verified' | 'pending' | 'frozen'>('all');
  const [selectedUserId, setSelectedUserId] = useState<string>(users[0]?.id ?? '');
  const [balanceDeltaInput, setBalanceDeltaInput] = useState<string>('1000');

  // Treasury state
  const [txStatusFilter, setTxStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [txTypeFilter, setTxTypeFilter] = useState<'all' | TreasuryTx['type']>('all');
  const [txSearch, setTxSearch] = useState('');

  // Plans & Vaults local draft edits
  const [planDrafts, setPlanDrafts] = useState<Record<string, MembershipPlan>>(() =>
    Object.fromEntries(plans.map((p) => [p.id, p]))
  );
  const [vaultDrafts, setVaultDrafts] = useState<Record<string, StakingVault>>(() =>
    Object.fromEntries(vaults.map((v) => [v.id, v]))
  );

  useEffect(() => {
    setPlanDrafts(Object.fromEntries(plans.map((p) => [p.id, p])));
  }, [plans]);

  useEffect(() => {
    setVaultDrafts(Object.fromEntries(vaults.map((v) => [v.id, v])));
  }, [vaults]);

  // Audit filter
  const [auditSeverity, setAuditSeverity] = useState<'all' | 'info' | 'warning' | 'critical'>('all');
  const [auditSearch, setAuditSearch] = useState('');

  const flashNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const pendingKycCount = useMemo(
    () => users.filter((u) => u.kycStatus === 'pending').length,
    [users]
  );
  const pendingTxCount = useMemo(
    () => treasuryTxs.filter((t) => t.status === 'pending').length,
    [treasuryTxs]
  );

  const kpis = useMemo(() => {
    const vol24h = assets.reduce((sum, a) => sum + a.volume24h, 0);
    const totalOi = assets.reduce((sum, a) => sum + a.openInterest, 0);
    const revenue14d = revenueSeries.reduce(
      (sum, d) => sum + d.spotFeeUsd + d.futuresFeeUsd,
      0
    );
    const userBalances =
      users.reduce((sum, u) => sum + u.usdtBalance, 0) +
      vaults.reduce((sum, v) => sum + v.tvlUsd, 0) +
      deskUsdtBalance;
    return {
      vol24h,
      totalOi,
      revenue14d,
      userBalances,
    };
  }, [assets, revenueSeries, users, vaults, deskUsdtBalance]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userFilter === 'verified' && u.kycStatus !== 'verified') return false;
      if (userFilter === 'pending' && u.kycStatus !== 'pending') return false;
      if (userFilter === 'frozen' && u.accountStatus !== 'frozen') return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.country.toLowerCase().includes(q)
      );
    });
  }, [users, userSearch, userFilter]);

  const selectedUser = useMemo(
    () => users.find((u) => u.id === selectedUserId) ?? users[0] ?? null,
    [users, selectedUserId]
  );

  const filteredTxs = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return treasuryTxs.filter((tx) => {
      if (txStatusFilter !== 'all' && tx.status !== txStatusFilter) return false;
      if (txTypeFilter !== 'all' && tx.type !== txTypeFilter) return false;
      if (!q) return true;
      return (
        tx.userName.toLowerCase().includes(q) ||
        tx.userUid.toLowerCase().includes(q) ||
        tx.asset.toLowerCase().includes(q) ||
        tx.destination.toLowerCase().includes(q)
      );
    });
  }, [treasuryTxs, txStatusFilter, txTypeFilter, txSearch]);

  const filteredLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter((l) => {
      if (auditSeverity !== 'all' && l.severity !== auditSeverity) return false;
      if (!q) return true;
      return (
        l.actor.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        l.target.toLowerCase().includes(q) ||
        l.module.toLowerCase().includes(q)
      );
    });
  }, [auditLogs, auditSeverity, auditSearch]);

  const handleExportCsv = () => {
    const headers = ['ID', 'Timestamp', 'Actor', 'Module', 'Severity', 'Target', 'Action'];
    const rows = auditLogs.map((l) =>
      [l.id, l.timestamp, l.actor, l.module, l.severity, l.target, `"${l.action.replace(/"/g, '""')}"`].join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'cryptohub-audit-log.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    flashNotice(`Exported ${auditLogs.length} audit log records to cryptohub-audit-log.csv`);
  };

  const pendingPlanOrdersCount = useMemo(
    () => planOrders.filter((o) => o.status === 'pending').length,
    [planOrders]
  );

  const navItems: {
    id: AdminSection;
    label: string;
    icon: typeof Activity;
    count?: number;
  }[] = [
    { id: 'overview', label: 'Overview & Revenue', icon: Activity },
    { id: 'users', label: 'Users & KYC', icon: Users, count: pendingKycCount || undefined },
    { id: 'treasury', label: 'Deposits & Withdrawals', icon: ArrowDownUp, count: pendingTxCount || undefined },
    { id: 'markets', label: 'Markets & Risk', icon: Sliders, count: positions.length || undefined },
    { id: 'plans', label: 'Plans & Vaults', icon: Layers, count: pendingPlanOrdersCount || undefined },
    { id: 'audit', label: 'Audit Logs', icon: FileText },
  ];

  const sectionTitle = navItems.find((n) => n.id === section)?.label ?? 'Overview & Revenue';
  const activeDayIdx = hoverDayIdx !== null ? hoverDayIdx : revenueSeries.length - 1;
  const activeDayPoint = revenueSeries[activeDayIdx] ?? revenueSeries[0];

  const maxDailyRev = useMemo(
    () => Math.max(...revenueSeries.map((d) => d.spotFeeUsd + d.futuresFeeUsd), 1),
    [revenueSeries]
  );

  return (
    <div className="pb-16 pt-4">
      {/* Contextual Top Admin Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-[#2B3139]">
        <div className="flex items-start gap-3">
          <img
            src="/assets/aistudio/Metallic_C_E_Logo_with_Golden_Swoosh__1__ddbe6545.png"
            alt="CryptoHub emblem"
            referrerPolicy="no-referrer"
            className="w-10 h-10 object-contain shrink-0 mt-0.5 drop-shadow-sm"
          />
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-[#848E9C]">
              <span>CryptoHub</span>
              <span aria-hidden="true">/</span>
              <span>Operations Console</span>
              <span aria-hidden="true">/</span>
              <span className="text-slate-900 dark:text-[#EAECEF] font-medium">{sectionTitle}</span>
              {adminEmail && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-amber-600 dark:text-[#F0B90B]">{adminEmail}</span>
                </>
              )}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white mt-1">
              Exchange Admin & Risk Console
            </h1>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-2.5 shrink-0">
          {onBackToExchange && (
            <button
              type="button"
              onClick={onBackToExchange}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2B3139] bg-white dark:bg-[#181A20] text-xs font-semibold text-slate-700 dark:text-[#EAECEF] hover:border-[#F0B90B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Exchange
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onTogglePlatformControl('maintenanceBanner');
              flashNotice(
                platformControls.maintenanceBanner
                  ? 'Maintenance notice banner cleared across exchange'
                  : 'Scheduled maintenance notice banner enabled across exchange'
              );
            }}
            className={`min-h-[40px] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              platformControls.maintenanceBanner
                ? 'bg-rose-600 text-white border-rose-600'
                : 'bg-white dark:bg-[#181A20] border-slate-200 dark:border-[#2B3139] text-slate-700 dark:text-[#EAECEF] hover:border-[#F0B90B]'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {platformControls.maintenanceBanner ? 'Maint. Active' : 'Maintenance'}
            </span>
          </button>

          {onRefreshAdminState && (
            <button
              type="button"
              onClick={() => {
                onRefreshAdminState();
                flashNotice('Synced latest exchange users, orders & treasury records');
              }}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-[#2B3139] bg-white dark:bg-[#181A20] text-xs font-semibold text-slate-700 dark:text-[#EAECEF] hover:border-[#F0B90B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 shrink-0" />
              Refresh
            </button>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[40px] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-[#F0B90B] hover:bg-[#FCD535] text-[#0B0E11] text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            Export CSV
          </button>

          {onAdminLogout && (
            <button
              type="button"
              onClick={onAdminLogout}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              Sign Out
            </button>
          )}
        </div>
      </div>

      {adminError && (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-2.5 text-xs sm:text-sm font-medium text-rose-600 dark:text-[#F6465D]">
          <span>{adminError}</span>
          {onClearAdminError && (
            <button
              type="button"
              onClick={onClearAdminError}
              aria-label="Dismiss error"
              className="p-1 hover:opacity-80 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {notice && (
        <div className="mt-4 rounded-xl bg-[#F0B90B]/10 border border-[#F0B90B]/30 px-4 py-2.5 text-xs sm:text-sm font-medium text-amber-700 dark:text-[#F0B90B]">
          {notice}
        </div>
      )}

      {/* Mobile Sidebar Strip */}
      <div className="lg:hidden flex items-center gap-1.5 overflow-x-auto no-scrollbar py-3 border-b border-slate-200 dark:border-[#2B3139]">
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

      {/* Main Sidebar + Content Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-6 items-start">
        {/* Left Sidebar (Desktop) */}
        <aside className="hidden lg:block lg:col-span-3 xl:col-span-2 bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-3 space-y-1 sticky top-20">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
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
                  <span
                    className={`font-mono tabular-nums text-[11px] ${
                      active ? 'text-[#0B0E11]' : 'text-[#F0B90B]'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}

          <div className="pt-3 mt-3 border-t border-slate-200 dark:border-[#2B3139] px-2 space-y-2 text-[11px]">
            <div className="text-slate-500 dark:text-[#848E9C] font-medium">Engine Switches</div>
            <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
              <span>Spot Engine</span>
              <span
                className={`font-mono font-semibold ${
                  platformControls.spotMatching ? 'text-[#0ECB81]' : 'text-[#F6465D]'
                }`}
              >
                {platformControls.spotMatching ? 'Active' : 'Paused'}
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
              <span>Perp Matching</span>
              <span
                className={`font-mono font-semibold ${
                  platformControls.futuresMatching ? 'text-[#0ECB81]' : 'text-[#F6465D]'
                }`}
              >
                {platformControls.futuresMatching ? 'Active' : 'Paused'}
              </span>
            </div>
            <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
              <span>Withdrawals</span>
              <span
                className={`font-mono font-semibold ${
                  platformControls.withdrawalsEnabled ? 'text-[#0ECB81]' : 'text-[#F6465D]'
                }`}
              >
                {platformControls.withdrawalsEnabled ? 'Open' : 'Locked'}
              </span>
            </div>
          </div>
        </aside>

        {/* Active Module Viewport */}
        <div className="lg:col-span-9 xl:col-span-10 space-y-6 min-w-0">
          {/* ==================== 1. OVERVIEW & REVENUE ==================== */}
          {section === 'overview' && (
            <div className="space-y-6">
              {/* 4-Column KPI Strip */}
              <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
                <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-xl p-3.5 sm:p-5 min-w-0">
                  <div className="text-[11px] sm:text-xs text-slate-500 dark:text-[#848E9C] truncate">24h Exchange Volume</div>
                  <div className="font-mono text-lg sm:text-2xl font-bold text-slate-900 dark:text-white mt-1 sm:mt-1.5 tabular-nums truncate">
                    {formatCompactUsd(kpis.vol24h)}
                  </div>
                  <div className="text-[11px] sm:text-xs text-[#0ECB81] font-mono mt-1 tabular-nums truncate">
                    OI {formatCompactUsd(kpis.totalOi)}
                  </div>
                </div>

                <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-xl p-3.5 sm:p-5 min-w-0">
                  <div className="text-[11px] sm:text-xs text-slate-500 dark:text-[#848E9C] truncate">14d Net Fee Revenue</div>
                  <div className="font-mono text-lg sm:text-2xl font-bold text-slate-900 dark:text-white mt-1 sm:mt-1.5 tabular-nums truncate">
                    {formatCompactUsd(kpis.revenue14d)}
                  </div>
                  <div className="text-[11px] sm:text-xs text-slate-500 dark:text-[#848E9C] font-mono mt-1 tabular-nums truncate">
                    Spot + Perpetuals Fees
                  </div>
                </div>

                <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-xl p-3.5 sm:p-5 min-w-0">
                  <div className="text-[11px] sm:text-xs text-slate-500 dark:text-[#848E9C] truncate">Pending Compliance</div>
                  <div className="font-mono text-lg sm:text-2xl font-bold text-amber-600 dark:text-[#F0B90B] mt-1 sm:mt-1.5 tabular-nums truncate">
                    {pendingKycCount + pendingTxCount}
                  </div>
                  <div className="text-[11px] sm:text-xs text-slate-500 dark:text-[#848E9C] mt-1 truncate">
                    {pendingKycCount} KYC · {pendingTxCount} Queue
                  </div>
                </div>

                <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-xl p-3.5 sm:p-5 min-w-0">
                  <div className="text-[11px] sm:text-xs text-slate-500 dark:text-[#848E9C] truncate">Custody & Vault TVL</div>
                  <div className="font-mono text-lg sm:text-2xl font-bold text-slate-900 dark:text-white mt-1 sm:mt-1.5 tabular-nums truncate">
                    {formatCompactUsd(kpis.userBalances)}
                  </div>
                  <div className="text-[11px] sm:text-xs text-slate-500 dark:text-[#848E9C] mt-1 truncate">
                    {users.length} institutional accounts
                  </div>
                </div>
              </div>

              {/* Revenue Chart + Global Exchange Controls */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 sm:gap-6">
                <section className="xl:col-span-8 bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-4 sm:p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                        14-Day Protocol Fee Revenue
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-[#848E9C]">
                        Daily taker/maker fees across Spot and Perpetual Futures desks
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums">
                      <span className="text-slate-500 dark:text-[#848E9C]">
                        {activeDayPoint.day}
                      </span>
                      <span className="text-[#0ECB81]">
                        Spot {formatCompactUsd(activeDayPoint.spotFeeUsd)}
                      </span>
                      <span className="text-amber-600 dark:text-[#F0B90B]">
                        Futures {formatCompactUsd(activeDayPoint.futuresFeeUsd)}
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        Vol ${activeDayPoint.volumeBillions.toFixed(2)}B
                      </span>
                    </div>
                  </div>

                  <svg
                    viewBox="0 0 700 220"
                    className="w-full h-auto block cursor-crosshair touch-pan-y select-none"
                    onMouseLeave={() => setHoverDayIdx(null)}
                    onTouchStart={(e) => {
                      const t = e.touches[0];
                      if (!t || revenueSeries.length === 0) return;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const svgX = ((t.clientX - rect.left) / rect.width) * 700;
                      const ratio = Math.max(0, Math.min(0.9999, (svgX - 54) / (688 - 54)));
                      setHoverDayIdx(Math.floor(ratio * revenueSeries.length));
                    }}
                    onTouchMove={(e) => {
                      const t = e.touches[0];
                      if (!t || revenueSeries.length === 0) return;
                      const rect = e.currentTarget.getBoundingClientRect();
                      const svgX = ((t.clientX - rect.left) / rect.width) * 700;
                      const ratio = Math.max(0, Math.min(0.9999, (svgX - 54) / (688 - 54)));
                      setHoverDayIdx(Math.floor(ratio * revenueSeries.length));
                    }}
                    onTouchEnd={() => setHoverDayIdx(null)}
                  >
                    {[0, 0.25, 0.5, 0.75, 1].map((frac, idx) => {
                      const y = 185 - frac * 160;
                      const val = maxDailyRev * frac;
                      return (
                        <g key={idx}>
                          <line
                            x1={48}
                            y1={y}
                            x2={688}
                            y2={y}
                            stroke="currentColor"
                            className="text-slate-200 dark:text-white/6"
                            strokeDasharray="3 3"
                          />
                          <text
                            x={42}
                            y={y + 4}
                            textAnchor="end"
                            className="fill-slate-400 text-[12px] sm:text-[10px] font-mono tabular-nums"
                          >
                            {formatCompactUsd(val)}
                          </text>
                        </g>
                      );
                    })}

                    {revenueSeries.map((pt, idx) => {
                      const slotW = (688 - 54) / revenueSeries.length;
                      const barW = Math.max(14, slotW * 0.56);
                      const x = 54 + idx * slotW + (slotW - barW) / 2;
                      const futuresH = (pt.futuresFeeUsd / maxDailyRev) * 160;
                      const spotH = (pt.spotFeeUsd / maxDailyRev) * 160;
                      const isActive = idx === activeDayIdx;

                      return (
                        <g
                          key={pt.day}
                          onMouseEnter={() => setHoverDayIdx(idx)}
                          className="cursor-pointer"
                        >
                          <rect
                            x={54 + idx * slotW}
                            y={15}
                            width={slotW}
                            height={180}
                            fill="transparent"
                          />
                          <rect
                            x={x}
                            y={185 - futuresH}
                            width={barW}
                            height={futuresH}
                            rx={3}
                            fill="#F0B90B"
                            fillOpacity={isActive ? 1 : 0.78}
                          />
                          <rect
                            x={x}
                            y={185 - futuresH - spotH}
                            width={barW}
                            height={spotH}
                            rx={3}
                            fill="#0ECB81"
                            fillOpacity={isActive ? 1 : 0.78}
                          />
                          {idx % 2 === 0 && (
                            <text
                              x={x + barW / 2}
                              y={205}
                              textAnchor="middle"
                              className="fill-slate-400 text-[12px] sm:text-[10px] font-mono"
                            >
                              {pt.day}
                            </text>
                          )}
                        </g>
                      );
                    })}
                  </svg>
                </section>

                {/* Exchange Controls */}
                <section className="xl:col-span-4 bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-4 sm:p-6 space-y-4">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                      Global Circuit Breakers
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-[#848E9C]">
                      Instant operational switches across matching engines and custody gateways
                    </p>
                  </div>

                  <div className="space-y-3">
                    {(
                      [
                        {
                          key: 'spotMatching',
                          title: 'Spot Matching Engine',
                          desc: 'Order routing and instant swap settlement',
                        },
                        {
                          key: 'futuresMatching',
                          title: 'Perpetual Futures Desk',
                          desc: 'New leveraged positions and limit fills',
                        },
                        {
                          key: 'withdrawalsEnabled',
                          title: 'On-Chain Withdrawals',
                          desc: 'Hot-wallet outbound settlement queue',
                        },
                        {
                          key: 'maintenanceBanner',
                          title: 'Scheduled Maintenance Notice',
                          desc: 'Display operational notice across app',
                        },
                      ] as const
                    ).map((ctrl) => {
                      const enabled = platformControls[ctrl.key];
                      return (
                        <div
                          key={ctrl.key}
                          className="flex items-center justify-between gap-3 py-2.5 border-b border-slate-200/70 dark:border-[#2B3139] last:border-0"
                        >
                          <div>
                            <div className="text-xs font-semibold text-slate-900 dark:text-white">
                              {ctrl.title}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-[#848E9C]">
                              {ctrl.desc}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              onTogglePlatformControl(ctrl.key);
                              flashNotice(`${ctrl.title} ${enabled ? 'disabled' : 'enabled'}`);
                            }}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors shrink-0 cursor-pointer ${
                              ctrl.key === 'maintenanceBanner'
                                ? enabled
                                  ? 'bg-rose-600 text-white'
                                  : 'bg-slate-100 dark:bg-[#0B0E11] text-slate-700 dark:text-[#848E9C] border border-slate-200 dark:border-[#2B3139]'
                                : enabled
                                ? 'bg-[#0ECB81] text-[#0B0E11]'
                                : 'bg-rose-600 text-white'
                            }`}
                          >
                            {ctrl.key === 'maintenanceBanner'
                              ? enabled
                                ? 'Shown'
                                : 'Hidden'
                              : enabled
                              ? 'Enabled'
                              : 'Halted'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>

              {/* Priority Approval Queue */}
              <section className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl overflow-hidden">
                <div className="px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-[#2B3139] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      Priority Treasury & KYC Sign-Off Queue
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-[#848E9C]">
                      Pending outbound settlements and compliance verifications awaiting review
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSection('treasury')}
                    className="min-h-[36px] text-xs font-semibold text-amber-600 dark:text-[#F0B90B] hover:underline cursor-pointer"
                  >
                    View All Treasury
                  </button>
                </div>

                {pendingTxCount === 0 && pendingKycCount === 0 ? (
                  <div className="py-10 text-center text-sm text-slate-500 dark:text-[#848E9C]">
                    All compliance and treasury queues are clear.
                  </div>
                ) : (
                  <>
                    {/* Mobile Cards */}
                    <div className="sm:hidden divide-y divide-slate-200/70 dark:divide-white/6">
                      {treasuryTxs
                        .filter((t) => t.status === 'pending')
                        .map((tx) => (
                          <div key={tx.id} className="p-4 space-y-3">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                                  {tx.type} · {tx.userName}
                                </div>
                                <div className="text-[11px] font-mono text-slate-500 dark:text-[#848E9C]">
                                  {tx.userUid}
                                </div>
                              </div>
                              <span
                                className={`text-[11px] font-semibold ${
                                  tx.riskFlag === 'Clear'
                                    ? 'text-[#0ECB81]'
                                    : tx.riskFlag === 'Manual Review'
                                    ? 'text-amber-600 dark:text-[#F0B90B]'
                                    : 'text-[#F6465D]'
                                }`}
                              >
                                {tx.riskFlag}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 font-mono text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                              <CoinIcon symbol={tx.asset} size={18} />
                              <span>
                                {tx.amount.toLocaleString('en-US')} {tx.asset} ({formatPrice(tx.usdValue)})
                              </span>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  onProcessTreasuryTx(tx.id, 'approved');
                                  flashNotice(`Approved ${tx.type} ${tx.id} (${tx.amount} ${tx.asset})`);
                                }}
                                className="min-h-[40px] px-3 rounded-lg bg-[#0ECB81] text-[#0B0E11] text-xs font-bold cursor-pointer"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onProcessTreasuryTx(tx.id, 'rejected');
                                  flashNotice(`Rejected ${tx.type} ${tx.id}`);
                                }}
                                className="min-h-[40px] px-3 rounded-lg bg-slate-100 dark:bg-white/10 hover:bg-[#F6465D] hover:text-white text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                              >
                                Reject
                              </button>
                            </div>
                          </div>
                        ))}

                      {users
                        .filter((u) => u.kycStatus === 'pending')
                        .map((u) => (
                          <div key={u.id} className="p-4 space-y-3">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="text-xs font-semibold text-amber-600 dark:text-[#F0B90B]">
                                  KYC Review · {u.name}
                                </div>
                                <div className="text-[11px] font-mono text-slate-500 dark:text-[#848E9C]">
                                  {u.uid} · {u.country}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-[#848E9C] break-all mt-0.5">
                                  {u.email}
                                </div>
                              </div>
                              <span className="text-[11px] font-medium text-slate-500 dark:text-[#848E9C] shrink-0">
                                {u.riskScore} Risk
                              </span>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdateUser(
                                    u.id,
                                    { kycStatus: 'verified' },
                                    `Approved KYC verification for ${u.uid}`
                                  );
                                  flashNotice(`KYC verified for ${u.name} (${u.uid})`);
                                }}
                                className="min-h-[40px] px-3 rounded-lg bg-[#0ECB81] text-[#0B0E11] text-xs font-bold cursor-pointer"
                              >
                                Verify KYC
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdateUser(
                                    u.id,
                                    { kycStatus: 'rejected' },
                                    `Rejected KYC verification for ${u.uid}`
                                  );
                                  flashNotice(`KYC rejected for ${u.name}`);
                                }}
                                className="min-h-[40px] px-3 rounded-lg bg-slate-100 dark:bg-white/10 hover:bg-[#F6465D] hover:text-white text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                              >
                                Reject
                              </button>
                            </div>
                          </div>
                        ))}
                    </div>

                    {/* Desktop Table */}
                    <div className="hidden sm:block overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-[#2B3139] text-slate-500 dark:text-[#848E9C] font-sans">
                            <th className="py-2.5 px-5">Queue</th>
                            <th className="py-2.5 px-3">Account</th>
                            <th className="py-2.5 px-3">Detail</th>
                            <th className="py-2.5 px-3">Risk</th>
                            <th className="py-2.5 px-5 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/70 dark:divide-white/6">
                          {treasuryTxs
                            .filter((t) => t.status === 'pending')
                            .map((tx) => (
                              <tr key={tx.id} className="hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                                <td className="py-3 px-5 font-sans font-semibold text-slate-900 dark:text-white">
                                  {tx.type}
                                </td>
                                <td className="py-3 px-3 font-sans">
                                  <div className="font-medium text-slate-900 dark:text-white">
                                    {tx.userName}
                                  </div>
                                  <div className="text-[11px] font-mono text-slate-500 dark:text-[#848E9C]">
                                    {tx.userUid}
                                  </div>
                                </td>
                                <td className="py-3 px-3">
                                  <div className="flex items-center gap-2 text-slate-900 dark:text-white font-semibold">
                                    <CoinIcon symbol={tx.asset} size={18} />
                                    <span>
                                      {tx.amount.toLocaleString('en-US')} {tx.asset} ({formatPrice(tx.usdValue)})
                                    </span>
                                  </div>
                                </td>
                                <td className="py-3 px-3 font-sans">
                                  <span
                                    className={
                                      tx.riskFlag === 'Clear'
                                        ? 'text-[#0ECB81]'
                                        : tx.riskFlag === 'Manual Review'
                                        ? 'text-amber-600 dark:text-[#F0B90B]'
                                        : 'text-[#F6465D] font-semibold'
                                    }
                                  >
                                    {tx.riskFlag}
                                  </span>
                                </td>
                                <td className="py-3 px-5 text-right space-x-2 font-sans">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onProcessTreasuryTx(tx.id, 'approved');
                                      flashNotice(`Approved ${tx.type} ${tx.id} (${tx.amount} ${tx.asset})`);
                                    }}
                                    className="px-2.5 py-1 rounded bg-[#0ECB81] text-[#0B0E11] font-bold cursor-pointer"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onProcessTreasuryTx(tx.id, 'rejected');
                                      flashNotice(`Rejected ${tx.type} ${tx.id}`);
                                    }}
                                    className="px-2.5 py-1 rounded bg-slate-100 dark:bg-white/10 hover:bg-[#F6465D] hover:text-white text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
                                  >
                                    Reject
                                  </button>
                                </td>
                              </tr>
                            ))}

                          {users
                            .filter((u) => u.kycStatus === 'pending')
                            .map((u) => (
                              <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                                <td className="py-3 px-5 font-sans font-semibold text-amber-600 dark:text-[#F0B90B]">
                                  KYC Review
                                </td>
                                <td className="py-3 px-3 font-sans">
                                  <div className="font-medium text-slate-900 dark:text-white">{u.name}</div>
                                  <div className="text-[11px] font-mono text-slate-500 dark:text-[#848E9C]">
                                    {u.uid} · {u.country}
                                  </div>
                                </td>
                                <td className="py-3 px-3 font-sans text-slate-600 dark:text-slate-300">
                                  {u.email}
                                </td>
                                <td className="py-3 px-3 font-sans text-slate-600 dark:text-slate-300">
                                  {u.riskScore} Risk
                                </td>
                                <td className="py-3 px-5 text-right space-x-2 font-sans">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onUpdateUser(
                                        u.id,
                                        { kycStatus: 'verified' },
                                        `Approved KYC verification for ${u.uid}`
                                      );
                                      flashNotice(`KYC verified for ${u.name} (${u.uid})`);
                                    }}
                                    className="px-2.5 py-1 rounded bg-[#0ECB81] text-[#0B0E11] font-bold cursor-pointer"
                                  >
                                    Verify KYC
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onUpdateUser(
                                        u.id,
                                        { kycStatus: 'rejected' },
                                        `Rejected KYC verification for ${u.uid}`
                                      );
                                      flashNotice(`KYC rejected for ${u.name}`);
                                    }}
                                    className="px-2.5 py-1 rounded bg-slate-100 dark:bg-white/10 hover:bg-[#F6465D] hover:text-white text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
                                  >
                                    Reject
                                  </button>
                                </td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </section>
            </div>
          )}

          {/* ==================== 2. USERS & KYC ==================== */}
          {section === 'users' && (
            <div className="space-y-6">
              <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-[#2B3139] flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                  <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#0B0E11] p-1 rounded-lg border border-slate-200 dark:border-[#2B3139] overflow-x-auto no-scrollbar max-w-full self-start">
                    {(
                      [
                        { id: 'all', label: 'All Accounts' },
                        { id: 'verified', label: 'Verified' },
                        { id: 'pending', label: `Pending KYC (${pendingKycCount})` },
                        { id: 'frozen', label: 'Frozen' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setUserFilter(f.id)}
                        className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          userFilter === f.id
                            ? 'bg-white dark:bg-[#2B3139] text-slate-900 dark:text-[#F0B90B] shadow-sm'
                            : 'text-slate-500 dark:text-[#848E9C]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Search UID, name, email..."
                      className="w-full min-h-[40px] pl-8 pr-3 py-2 rounded-lg bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                    />
                  </div>
                </div>

                {/* Mobile Tap-List */}
                <div className="sm:hidden divide-y divide-slate-200/70 dark:divide-white/6">
                  {filteredUsers.map((u) => {
                    const planName = plans.find((p) => p.id === u.planId)?.name ?? u.planId;
                    const isSelected = selectedUser?.id === u.id;
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => setSelectedUserId(u.id)}
                        className={`w-full text-left p-4 space-y-2 transition-colors cursor-pointer ${
                          isSelected ? 'bg-[#F0B90B]/10' : 'active:bg-slate-50 dark:active:bg-white/[0.03]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                              {u.name}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-[#848E9C] break-all">
                              <span className="font-mono">{u.uid}</span> · {u.email}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-mono text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                              {formatPrice(u.usdtBalance)}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500 dark:text-[#848E9C]">
                              {planName.replace(' Plan', '')}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center justify-between text-[11px]">
                          <div className="flex items-center gap-2 font-semibold">
                            <span
                              className={
                                u.kycStatus === 'verified'
                                  ? 'text-[#0ECB81]'
                                  : u.kycStatus === 'pending'
                                  ? 'text-amber-600 dark:text-[#F0B90B]'
                                  : 'text-[#F6465D]'
                              }
                            >
                              KYC: {u.kycStatus}
                            </span>
                            <span>·</span>
                            <span className={u.accountStatus === 'active' ? 'text-[#0ECB81]' : 'text-[#F6465D]'}>
                              {u.accountStatus === 'active' ? 'Active' : 'Frozen'}
                            </span>
                          </div>
                          <span className="font-semibold text-amber-600 dark:text-[#F0B90B]">
                            {isSelected ? 'Selected ↓' : 'Inspect'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden sm:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-[#2B3139] text-slate-500 dark:text-[#848E9C] font-sans">
                        <th className="py-2.5 px-5">Account / UID</th>
                        <th className="py-2.5 px-3">Plan Tier</th>
                        <th className="py-2.5 px-3">KYC</th>
                        <th className="py-2.5 px-3">State</th>
                        <th className="py-2.5 px-3 text-right">USDT Balance</th>
                        <th className="py-2.5 px-3 text-right">30d Volume</th>
                        <th className="py-2.5 px-5 text-right">Manage</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-white/6">
                      {filteredUsers.map((u) => {
                        const planName = plans.find((p) => p.id === u.planId)?.name ?? u.planId;
                        const isSelected = selectedUser?.id === u.id;
                        return (
                          <tr
                            key={u.id}
                            className={`transition-colors ${
                              isSelected
                                ? 'bg-[#F0B90B]/8'
                                : 'hover:bg-slate-50 dark:hover:bg-white/[0.02]'
                            }`}
                          >
                            <td className="py-3 px-5 font-sans">
                              <div className="font-semibold text-slate-900 dark:text-white">{u.name}</div>
                              <div className="text-[11px] text-slate-500 dark:text-[#848E9C]">
                                <span className="font-mono">{u.uid}</span> · {u.email} ·{' '}
                                <span className="font-mono">{u.phone}</span>
                              </div>
                            </td>
                            <td className="py-3 px-3 font-sans text-slate-700 dark:text-slate-300">
                              {planName}
                            </td>
                            <td className="py-3 px-3 font-sans font-semibold">
                              <span
                                className={
                                  u.kycStatus === 'verified'
                                    ? 'text-[#0ECB81]'
                                    : u.kycStatus === 'pending'
                                    ? 'text-amber-600 dark:text-[#F0B90B]'
                                    : 'text-[#F6465D]'
                                }
                              >
                                {u.kycStatus === 'verified'
                                  ? 'Verified'
                                  : u.kycStatus === 'pending'
                                  ? 'Pending'
                                  : 'Rejected'}
                              </span>
                            </td>
                            <td className="py-3 px-3 font-sans font-semibold">
                              <span
                                className={
                                  u.accountStatus === 'active' ? 'text-[#0ECB81]' : 'text-[#F6465D]'
                                }
                              >
                                {u.accountStatus === 'active' ? 'Active' : 'Frozen'}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-right text-slate-900 dark:text-white font-semibold">
                              {formatPrice(u.usdtBalance)}
                            </td>
                            <td className="py-3 px-3 text-right text-slate-600 dark:text-slate-300">
                              {formatCompactUsd(u.volume30d)}
                            </td>
                            <td className="py-3 px-5 text-right font-sans">
                              <button
                                type="button"
                                onClick={() => setSelectedUserId(u.id)}
                                className={`px-3 py-1 rounded-lg font-semibold cursor-pointer ${
                                  isSelected
                                    ? 'bg-[#F0B90B] text-[#0B0E11]'
                                    : 'bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] text-slate-700 dark:text-slate-200 hover:border-[#F0B90B]'
                                }`}
                              >
                                Inspect
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Selected User Action Panel */}
              {selectedUser && (
                <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-4 sm:p-6 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-[#2B3139]">
                    <div className="min-w-0">
                      <div className="text-xs font-mono text-slate-500 dark:text-[#848E9C] break-all">
                        {selectedUser.uid} · {selectedUser.email} · {selectedUser.phone} · Joined{' '}
                        {selectedUser.joinedAt}
                      </div>
                      <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                        {selectedUser.name} ({selectedUser.country})
                      </h3>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {selectedUser.kycStatus !== 'verified' && (
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateUser(
                              selectedUser.id,
                              { kycStatus: 'verified' },
                              `Approved KYC for ${selectedUser.uid}`
                            );
                            flashNotice(`Verified KYC for ${selectedUser.name}`);
                          }}
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0ECB81] text-[#0B0E11] text-xs font-bold cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Approve KYC
                        </button>
                      )}
                      {selectedUser.kycStatus === 'pending' && (
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateUser(
                              selectedUser.id,
                              { kycStatus: 'rejected' },
                              `Rejected KYC for ${selectedUser.uid}`
                            );
                            flashNotice(`Rejected KYC for ${selectedUser.name}`);
                          }}
                          className="min-h-[40px] px-3 py-2 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer"
                        >
                          Reject KYC
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const nextStatus =
                            selectedUser.accountStatus === 'active' ? 'frozen' : 'active';
                          onUpdateUser(
                            selectedUser.id,
                            { accountStatus: nextStatus },
                            `${nextStatus === 'frozen' ? 'Froze' : 'Unfroze'} account ${selectedUser.uid}`
                          );
                          flashNotice(
                            `${selectedUser.name} is now ${nextStatus === 'frozen' ? 'Frozen' : 'Active'}`
                          );
                        }}
                        className={`min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                          selectedUser.accountStatus === 'active'
                            ? 'bg-rose-600 text-white'
                            : 'bg-[#0ECB81] text-[#0B0E11]'
                        }`}
                      >
                        {selectedUser.accountStatus === 'active' ? (
                          <>
                            <Lock className="w-3.5 h-3.5" /> Freeze Account
                          </>
                        ) : (
                          <>
                            <Unlock className="w-3.5 h-3.5" /> Unfreeze Account
                          </>
                        )}
                      </button>
                      {onDeleteUser && (
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteUser(selectedUser.id);
                            flashNotice(`Removed account ${selectedUser.uid} (${selectedUser.name})`);
                          }}
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-500/40 text-rose-600 dark:text-[#F6465D] hover:bg-rose-600 hover:text-white text-xs font-bold cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">
                    <div className="space-y-2">
                      <label className="block text-xs font-medium text-slate-500 dark:text-[#848E9C]">
                        Assigned Allocation Plan Tier
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {plans.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              onUpdateUser(
                                selectedUser.id,
                                { planId: p.id },
                                `Changed plan tier to ${p.name} for ${selectedUser.uid}`
                              );
                              flashNotice(`Updated ${selectedUser.name} to ${p.name}`);
                            }}
                            className={`min-h-[40px] py-2 px-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                              selectedUser.planId === p.id
                                ? 'bg-[#F0B90B] text-[#0B0E11] border-[#F0B90B]'
                                : 'bg-slate-50 dark:bg-[#0B0E11] border-slate-200 dark:border-[#2B3139] text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {p.name.replace(' Plan', '')}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="block text-xs font-medium text-slate-500 dark:text-[#848E9C]">
                        Manual Desk Balance Adjustment (Current: {formatPrice(selectedUser.usdtBalance)})
                      </label>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <input
                          type="number"
                          value={balanceDeltaInput}
                          onChange={(e) => setBalanceDeltaInput(e.target.value)}
                          className="min-h-[42px] flex-1 min-w-0 px-3 py-2 rounded-lg bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-xs text-slate-900 dark:text-white"
                        />
                        <div className="grid grid-cols-2 sm:flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const amt = Math.max(0, Number(balanceDeltaInput) || 0);
                              if (amt <= 0) return;
                              onUpdateUser(
                                selectedUser.id,
                                { usdtBalance: selectedUser.usdtBalance + amt },
                                `Credited +$${amt.toLocaleString('en-US')} USDT to ${selectedUser.uid}`
                              );
                              flashNotice(`Credited +$${amt.toLocaleString('en-US')} to ${selectedUser.name}`);
                            }}
                            className="min-h-[40px] px-3 py-2 rounded-lg bg-[#0ECB81] text-[#0B0E11] text-xs font-bold whitespace-nowrap cursor-pointer"
                          >
                            + Credit USDT
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const amt = Math.max(0, Number(balanceDeltaInput) || 0);
                              if (amt <= 0) return;
                              onUpdateUser(
                                selectedUser.id,
                                { usdtBalance: Math.max(0, selectedUser.usdtBalance - amt) },
                                `Debited -$${amt.toLocaleString('en-US')} USDT from ${selectedUser.uid}`
                              );
                              flashNotice(`Debited -$${amt.toLocaleString('en-US')} from ${selectedUser.name}`);
                            }}
                            className="min-h-[40px] px-3 py-2 rounded-lg bg-slate-100 dark:bg-white/10 hover:bg-rose-600 hover:text-white text-slate-800 dark:text-slate-200 text-xs font-semibold whitespace-nowrap cursor-pointer"
                          >
                            - Debit
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ==================== 3. DEPOSITS & WITHDRAWALS ==================== */}
          {section === 'treasury' && (
            <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-[#2B3139] flex flex-wrap items-center justify-between gap-3 sm:gap-4">
                <div className="flex flex-wrap items-center gap-2 max-w-full">
                  <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#0B0E11] p-1 rounded-lg border border-slate-200 dark:border-[#2B3139] overflow-x-auto no-scrollbar max-w-full">
                    {(['all', 'pending', 'approved', 'rejected'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setTxStatusFilter(st)}
                        className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-md capitalize whitespace-nowrap shrink-0 cursor-pointer ${
                          txStatusFilter === st
                            ? 'bg-white dark:bg-[#2B3139] text-slate-900 dark:text-[#F0B90B] shadow-sm'
                            : 'text-slate-500 dark:text-[#848E9C]'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>

                  <select
                    value={txTypeFilter}
                    onChange={(e) => setTxTypeFilter(e.target.value as 'all' | TreasuryTx['type'])}
                    className="min-h-[40px] bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-white cursor-pointer"
                  >
                    <option value="all">All Types</option>
                    <option value="Deposit">Deposits</option>
                    <option value="Withdrawal">Withdrawals</option>
                    <option value="Plan Purchase">Plan Purchases</option>
                    <option value="Plan Payout">Plan Payouts</option>
                  </select>
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={txSearch}
                    onChange={(e) => setTxSearch(e.target.value)}
                    placeholder="Filter asset, user, address..."
                    className="w-full min-h-[40px] pl-8 pr-3 py-2 rounded-lg bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                  />
                </div>
              </div>

              {/* Mobile Cards */}
              <div className="sm:hidden divide-y divide-slate-200/70 dark:divide-white/6">
                {filteredTxs.map((tx) => (
                  <div key={tx.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-slate-900 dark:text-white">
                          {tx.type} · {tx.userName}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-[#848E9C]">
                          {tx.id} · {tx.userUid} · {tx.createdAt}
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-semibold capitalize shrink-0 ${
                          tx.status === 'approved'
                            ? 'text-[#0ECB81]'
                            : tx.status === 'pending'
                            ? 'text-amber-600 dark:text-[#F0B90B]'
                            : 'text-[#F6465D]'
                        }`}
                      >
                        {tx.status}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs font-mono">
                      <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
                        <CoinIcon symbol={tx.asset} size={18} />
                        <span>
                          {tx.amount.toLocaleString('en-US')} {tx.asset} ({formatPrice(tx.usdValue)})
                        </span>
                      </div>
                      <span
                        className={`font-sans text-[11px] ${
                          tx.riskFlag === 'Clear'
                            ? 'text-[#0ECB81]'
                            : tx.riskFlag === 'Manual Review'
                            ? 'text-amber-600 dark:text-[#F0B90B]'
                            : 'text-[#F6465D] font-semibold'
                        }`}
                      >
                        {tx.riskFlag}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-[#848E9C] break-all">
                      {tx.destination}
                    </div>
                    {tx.status === 'pending' && (
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            onProcessTreasuryTx(tx.id, 'approved');
                            flashNotice(`Settled ${tx.type} ${tx.id}`);
                          }}
                          className="min-h-[40px] inline-flex items-center justify-center gap-1 px-3 rounded-lg bg-[#0ECB81] text-[#0B0E11] text-xs font-bold cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" /> Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onProcessTreasuryTx(tx.id, 'rejected');
                            flashNotice(`Rejected ${tx.type} ${tx.id}`);
                          }}
                          className="min-h-[40px] inline-flex items-center justify-center gap-1 px-3 rounded-lg bg-slate-100 dark:bg-white/10 hover:bg-[#F6465D] hover:text-white text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" /> Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-[#2B3139] text-slate-500 dark:text-[#848E9C] font-sans">
                      <th className="py-2.5 px-5">Tx / Time</th>
                      <th className="py-2.5 px-3">Account</th>
                      <th className="py-2.5 px-3">Type</th>
                      <th className="py-2.5 px-3">Asset & Amount</th>
                      <th className="py-2.5 px-3">Destination</th>
                      <th className="py-2.5 px-3">Risk</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-white/6">
                    {filteredTxs.map((tx) => (
                      <tr key={tx.id} className="hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                        <td className="py-3 px-5">
                          <div className="font-semibold text-slate-900 dark:text-white">{tx.id}</div>
                          <div className="text-[11px] text-slate-500 dark:text-[#848E9C]">{tx.createdAt}</div>
                        </td>
                        <td className="py-3 px-3 font-sans">
                          <div className="font-medium text-slate-900 dark:text-white">{tx.userName}</div>
                          <div className="text-[11px] font-mono text-slate-500 dark:text-[#848E9C]">
                            {tx.userUid}
                          </div>
                        </td>
                        <td className="py-3 px-3 font-sans text-slate-700 dark:text-slate-300">
                          {tx.type}
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2">
                            <CoinIcon symbol={tx.asset} size={20} />
                            <div>
                              <div className="font-semibold text-slate-900 dark:text-white">
                                {tx.amount.toLocaleString('en-US')} {tx.asset}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-[#848E9C]">
                                {formatPrice(tx.usdValue)}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-slate-600 dark:text-slate-300 max-w-[180px] truncate">
                          {tx.destination}
                        </td>
                        <td className="py-3 px-3 font-sans">
                          <span
                            className={
                              tx.riskFlag === 'Clear'
                                ? 'text-[#0ECB81]'
                                : tx.riskFlag === 'Manual Review'
                                ? 'text-amber-600 dark:text-[#F0B90B]'
                                : 'text-[#F6465D] font-semibold'
                            }
                          >
                            {tx.riskFlag}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-sans font-semibold capitalize">
                          <span
                            className={
                              tx.status === 'approved'
                                ? 'text-[#0ECB81]'
                                : tx.status === 'pending'
                                ? 'text-amber-600 dark:text-[#F0B90B]'
                                : 'text-[#F6465D]'
                            }
                          >
                            {tx.status}
                          </span>
                        </td>
                        <td className="py-3 px-5 text-right font-sans">
                          {tx.status === 'pending' ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  onProcessTreasuryTx(tx.id, 'approved');
                                  flashNotice(`Settled ${tx.type} ${tx.id}`);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0ECB81] text-[#0B0E11] font-bold cursor-pointer"
                              >
                                <Check className="w-3 h-3" /> Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onProcessTreasuryTx(tx.id, 'rejected');
                                  flashNotice(`Rejected ${tx.type} ${tx.id}`);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 dark:bg-white/10 hover:bg-[#F6465D] hover:text-white text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
                              >
                                <X className="w-3 h-3" /> Reject
                              </button>
                            </div>
                          ) : (
                            <span className="text-slate-400">Finalized</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ==================== 4. MARKETS & RISK ==================== */}
          {section === 'markets' && (
            <div className="space-y-6">
              <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl overflow-hidden">
                <div className="px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-[#2B3139]">
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Perpetual Pair Risk Parameters & Status
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-[#848E9C]">
                    Changes here update live contract leverage ceilings, funding rates, and order acceptance across CryptoHub
                  </p>
                </div>

                {/* Mobile Contract Cards */}
                <div className="sm:hidden divide-y divide-slate-200/70 dark:divide-white/6">
                  {assets.map((asset) => {
                    const status = asset.marketStatus ?? 'active';
                    return (
                      <div key={asset.symbol} className="p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <CoinIcon symbol={asset.symbol} size={24} />
                            <div>
                              <div className="font-semibold text-sm text-slate-900 dark:text-white">
                                {asset.symbol}-PERP
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-[#848E9C]">
                                OI {formatCompactUsd(asset.openInterest)}
                              </div>
                            </div>
                          </div>
                          <div className="text-right font-mono text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                            {formatPrice(asset.price)}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="text-slate-500 dark:text-[#848E9C]">8h Funding</span>
                          <div className="inline-flex items-center gap-1.5 font-mono">
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateAssetConfig(asset.symbol, {
                                  fundingRate: Number((asset.fundingRate - 0.002).toFixed(4)),
                                })
                              }
                              className="min-w-[36px] min-h-[36px] rounded-lg bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] cursor-pointer"
                            >
                              -
                            </button>
                            <span className="w-16 text-center text-[#0ECB81] tabular-nums">
                              {asset.fundingRate >= 0 ? '+' : ''}
                              {asset.fundingRate.toFixed(4)}%
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateAssetConfig(asset.symbol, {
                                  fundingRate: Number((asset.fundingRate + 0.002).toFixed(4)),
                                })
                              }
                              className="min-w-[36px] min-h-[36px] rounded-lg bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <select
                            value={asset.maxLeverage}
                            onChange={(e) => {
                              const lev = Number(e.target.value);
                              onUpdateAssetConfig(asset.symbol, { maxLeverage: lev });
                              flashNotice(`Updated ${asset.symbol}-PERP max leverage to ${lev}x`);
                            }}
                            className="min-h-[40px] bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] rounded-lg px-2.5 py-1.5 text-xs font-mono font-semibold text-slate-900 dark:text-white cursor-pointer"
                          >
                            {[10, 20, 25, 30, 50, 75, 100].map((l) => (
                              <option key={l} value={l}>
                                Max {l}x
                              </option>
                            ))}
                          </select>
                          <select
                            value={status}
                            onChange={(e) => {
                              const next = e.target.value as 'active' | 'post_only' | 'halted';
                              onUpdateAssetConfig(asset.symbol, { marketStatus: next });
                              flashNotice(`${asset.symbol}-PERP set to ${next.replace('_', '-')}`);
                            }}
                            className={`min-h-[40px] rounded-lg px-2.5 py-1.5 text-xs font-semibold border cursor-pointer ${
                              status === 'active'
                                ? 'bg-[#0ECB81]/12 border-[#0ECB81]/30 text-[#0ECB81]'
                                : status === 'post_only'
                                ? 'bg-[#F0B90B]/12 border-[#F0B90B]/30 text-amber-600 dark:text-[#F0B90B]'
                                : 'bg-[#F6465D]/12 border-[#F6465D]/30 text-[#F6465D]'
                            }`}
                          >
                            <option value="active">Active</option>
                            <option value="post_only">Post-Only</option>
                            <option value="halted">Halted</option>
                          </select>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden sm:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-[#2B3139] text-slate-500 dark:text-[#848E9C] font-sans">
                        <th className="py-2.5 px-5">Contract</th>
                        <th className="py-2.5 px-3 text-right">Mark Price</th>
                        <th className="py-2.5 px-3 text-right">Open Interest</th>
                        <th className="py-2.5 px-3 text-right">8h Funding (%)</th>
                        <th className="py-2.5 px-3">Max Leverage</th>
                        <th className="py-2.5 px-5 text-right">Trading State</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-white/6">
                      {assets.map((asset) => {
                        const status = asset.marketStatus ?? 'active';
                        return (
                          <tr key={asset.symbol} className="hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                            <td className="py-3 px-5 font-sans">
                              <div className="flex items-center gap-2.5">
                                <CoinIcon symbol={asset.symbol} size={24} />
                                <div>
                                  <div className="font-semibold text-slate-900 dark:text-white">
                                    {asset.symbol}-PERP
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-[#848E9C]">
                                    {asset.category}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-3 text-right text-slate-900 dark:text-white font-semibold">
                              {formatPrice(asset.price)}
                            </td>
                            <td className="py-3 px-3 text-right text-slate-600 dark:text-slate-300">
                              {formatCompactUsd(asset.openInterest)}
                            </td>
                            <td className="py-3 px-3 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateAssetConfig(asset.symbol, {
                                      fundingRate: Number((asset.fundingRate - 0.002).toFixed(4)),
                                    })
                                  }
                                  className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] hover:border-[#F0B90B] cursor-pointer"
                                >
                                  -
                                </button>
                                <span className="w-16 text-center text-[#0ECB81]">
                                  {asset.fundingRate >= 0 ? '+' : ''}
                                  {asset.fundingRate.toFixed(4)}%
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onUpdateAssetConfig(asset.symbol, {
                                      fundingRate: Number((asset.fundingRate + 0.002).toFixed(4)),
                                    })
                                  }
                                  className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] hover:border-[#F0B90B] cursor-pointer"
                                >
                                  +
                                </button>
                              </div>
                            </td>
                            <td className="py-3 px-3">
                              <select
                                value={asset.maxLeverage}
                                onChange={(e) => {
                                  const lev = Number(e.target.value);
                                  onUpdateAssetConfig(asset.symbol, { maxLeverage: lev });
                                  flashNotice(`Updated ${asset.symbol}-PERP max leverage to ${lev}x`);
                                }}
                                className="bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] rounded-lg px-2.5 py-1 text-xs font-mono font-semibold text-slate-900 dark:text-white cursor-pointer"
                              >
                                {[10, 20, 25, 30, 50, 75, 100].map((l) => (
                                  <option key={l} value={l}>
                                    {l}x
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-3 px-5 text-right font-sans">
                              <select
                                value={status}
                                onChange={(e) => {
                                  const next = e.target.value as 'active' | 'post_only' | 'halted';
                                  onUpdateAssetConfig(asset.symbol, { marketStatus: next });
                                  flashNotice(`${asset.symbol}-PERP set to ${next.replace('_', '-')}`);
                                }}
                                className={`rounded-lg px-2.5 py-1 text-xs font-semibold border cursor-pointer ${
                                  status === 'active'
                                    ? 'bg-[#0ECB81]/12 border-[#0ECB81]/30 text-[#0ECB81]'
                                    : status === 'post_only'
                                    ? 'bg-[#F0B90B]/12 border-[#F0B90B]/30 text-amber-600 dark:text-[#F0B90B]'
                                    : 'bg-[#F6465D]/12 border-[#F6465D]/30 text-[#F6465D]'
                                }`}
                              >
                                <option value="active">Active</option>
                                <option value="post_only">Post-Only</option>
                                <option value="halted">Halted</option>
                              </select>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Active Perpetual Positions Risk Desk */}
              <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl overflow-hidden">
                <div className="px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-[#2B3139]">
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Live Margin Exposure & Liquidation Desk ({positions.length})
                  </h2>
                </div>
                {positions.length === 0 ? (
                  <div className="py-10 text-center text-sm text-slate-500 dark:text-[#848E9C]">
                    No active perpetual positions open on the desk.
                  </div>
                ) : (
                  <>
                    {/* Mobile Position Cards */}
                    <div className="sm:hidden divide-y divide-slate-200/70 dark:divide-white/6">
                      {positions.map((pos) => {
                        const mark =
                          assets.find((a) => a.symbol === pos.symbol)?.price ?? pos.entryPrice;
                        const pnl =
                          pos.side === 'long'
                            ? (mark - pos.entryPrice) * pos.sizeAsset
                            : (pos.entryPrice - mark) * pos.sizeAsset;
                        return (
                          <div key={pos.id} className="p-4 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 font-semibold text-xs text-slate-900 dark:text-white">
                                <CoinIcon symbol={pos.symbol} size={20} />
                                <span>
                                  {pos.symbol}-PERP ·{' '}
                                  <span
                                    className={
                                      pos.side === 'long' ? 'text-[#0ECB81]' : 'text-[#F6465D]'
                                    }
                                  >
                                    {pos.side.toUpperCase()} {pos.leverage}x
                                  </span>
                                </span>
                              </div>
                              <span
                                className={`font-mono text-xs font-bold tabular-nums ${
                                  pnl >= 0 ? 'text-[#0ECB81]' : 'text-[#F6465D]'
                                }`}
                              >
                                {pnl >= 0 ? '+' : '-'}${Math.abs(pnl).toFixed(2)}
                              </span>
                            </div>
                            <div className="grid grid-cols-3 gap-2 text-[11px] font-mono tabular-nums">
                              <div>
                                <div className="text-slate-500 dark:text-[#848E9C] font-sans">Size</div>
                                <div className="text-slate-900 dark:text-white">
                                  {pos.sizeAsset.toFixed(4)}
                                </div>
                              </div>
                              <div>
                                <div className="text-slate-500 dark:text-[#848E9C] font-sans">Entry / Mark</div>
                                <div className="text-slate-900 dark:text-white">
                                  {formatPrice(pos.entryPrice)}
                                </div>
                              </div>
                              <div>
                                <div className="text-slate-500 dark:text-[#848E9C] font-sans">Liq.</div>
                                <div className="text-amber-600 dark:text-[#F0B90B]">
                                  {formatPrice(pos.liquidationPrice)}
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                onForceClosePosition(pos.id);
                                flashNotice(`Risk Desk force-settled ${pos.symbol}-PERP position`);
                              }}
                              className="w-full min-h-[40px] rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                            >
                              Force Close Position
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    {/* Desktop Table */}
                    <div className="hidden sm:block overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-[#2B3139] text-slate-500 dark:text-[#848E9C] font-sans">
                            <th className="py-2.5 px-5">Contract</th>
                            <th className="py-2.5 px-3">Size</th>
                            <th className="py-2.5 px-3 text-right">Entry</th>
                            <th className="py-2.5 px-3 text-right">Mark</th>
                            <th className="py-2.5 px-3 text-right">Liq. Price</th>
                            <th className="py-2.5 px-3 text-right">Unrealized PnL</th>
                            <th className="py-2.5 px-5 text-right">Risk Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/70 dark:divide-white/6">
                          {positions.map((pos) => {
                            const mark =
                              assets.find((a) => a.symbol === pos.symbol)?.price ?? pos.entryPrice;
                            const pnl =
                              pos.side === 'long'
                                ? (mark - pos.entryPrice) * pos.sizeAsset
                                : (pos.entryPrice - mark) * pos.sizeAsset;
                            return (
                              <tr key={pos.id}>
                                <td className="py-3 px-5 font-semibold text-slate-900 dark:text-white">
                                  <div className="flex items-center gap-2">
                                    <CoinIcon symbol={pos.symbol} size={20} />
                                    <span>
                                      {pos.symbol}-PERP ·{' '}
                                      <span
                                        className={
                                          pos.side === 'long' ? 'text-[#0ECB81]' : 'text-[#F6465D]'
                                        }
                                      >
                                        {pos.side.toUpperCase()} {pos.leverage}x
                                      </span>
                                    </span>
                                  </div>
                                </td>
                                <td className="py-3 px-3 text-slate-700 dark:text-slate-300">
                                  {pos.sizeAsset.toFixed(4)} {pos.symbol}
                                </td>
                                <td className="py-3 px-3 text-right text-slate-700 dark:text-slate-300">
                                  {formatPrice(pos.entryPrice)}
                                </td>
                                <td className="py-3 px-3 text-right text-slate-900 dark:text-white">
                                  {formatPrice(mark)}
                                </td>
                                <td className="py-3 px-3 text-right text-amber-600 dark:text-[#F0B90B]">
                                  {formatPrice(pos.liquidationPrice)}
                                </td>
                                <td
                                  className={`py-3 px-3 text-right font-semibold ${
                                    pnl >= 0 ? 'text-[#0ECB81]' : 'text-[#F6465D]'
                                  }`}
                                >
                                  {pnl >= 0 ? '+' : '-'}${Math.abs(pnl).toFixed(2)}
                                </td>
                                <td className="py-3 px-5 text-right font-sans">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onForceClosePosition(pos.id);
                                      flashNotice(`Risk Desk force-settled ${pos.symbol}-PERP position`);
                                    }}
                                    className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
                                  >
                                    Force Close
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* ==================== 5. PLANS & VAULTS ==================== */}
          {section === 'plans' && (
            <div className="space-y-6">
              {/* Customer Plan Purchase Subscriptions */}
              <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl overflow-hidden">
                <div className="px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-[#2B3139] flex items-center justify-between">
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      Customer Plan Purchases & Subscriptions ({planOrders.length})
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-[#848E9C]">
                      Review incoming plan subscriptions with customer email, phone, payment method, and TX reference
                    </p>
                  </div>
                </div>
                {planOrders.length === 0 ? (
                  <div className="py-8 text-center text-sm text-slate-500 dark:text-[#848E9C]">
                    No plan subscriptions recorded yet.
                  </div>
                ) : (
                  <>
                    {/* Mobile Subscription Cards */}
                    <div className="sm:hidden divide-y divide-slate-200/70 dark:divide-white/6">
                      {planOrders.map((ord) => (
                        <div key={ord.id} className="p-4 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                                {ord.planName} · {formatPrice(ord.amountUsd)}
                              </div>
                              <div className="text-[11px] font-mono text-[#0ECB81]">
                                {ord.dailyTargetRate}% daily · {ord.horizonDays} days
                              </div>
                            </div>
                            <span
                              className={`text-[11px] font-semibold capitalize shrink-0 ${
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
                          <div className="text-[11px] text-slate-600 dark:text-slate-300 break-all">
                            <span className="font-semibold text-slate-900 dark:text-white">{ord.userName}</span> ({ord.userUid}) · {ord.userEmail} · <span className="font-mono">{ord.userPhone}</span>
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 dark:text-[#848E9C] break-all">
                            {ord.paymentMethod} · {ord.txReference}
                          </div>
                          {ord.status === 'pending' && (
                            <div className="grid grid-cols-2 gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onProcessPlanOrder(ord.id, 'active');
                                  flashNotice(`Activated ${ord.planName} for ${ord.userName}`);
                                }}
                                className="min-h-[40px] px-3 rounded-lg bg-[#0ECB81] text-[#0B0E11] text-xs font-bold cursor-pointer"
                              >
                                Activate
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onProcessPlanOrder(ord.id, 'rejected');
                                  flashNotice(`Rejected plan order ${ord.id}`);
                                }}
                                className="min-h-[40px] px-3 rounded-lg bg-slate-100 dark:bg-white/10 hover:bg-[#F6465D] hover:text-white text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                              >
                                Reject
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    {/* Desktop Table */}
                    <div className="hidden sm:block overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-[#2B3139] text-slate-500 dark:text-[#848E9C] font-sans">
                            <th className="py-2.5 px-5">Order / Time</th>
                            <th className="py-2.5 px-3">Customer Contact</th>
                            <th className="py-2.5 px-3">Plan & Horizon</th>
                            <th className="py-2.5 px-3 text-right">Allocation</th>
                            <th className="py-2.5 px-3">Payment / TX Ref</th>
                            <th className="py-2.5 px-3">Status</th>
                            <th className="py-2.5 px-5 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/70 dark:divide-white/6">
                          {planOrders.map((ord) => (
                            <tr key={ord.id} className="hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                              <td className="py-3 px-5">
                                <div className="font-semibold text-slate-900 dark:text-white">{ord.id}</div>
                                <div className="text-[11px] text-slate-500 dark:text-[#848E9C]">
                                  {ord.createdAt}
                                </div>
                              </td>
                              <td className="py-3 px-3 font-sans">
                                <div className="font-semibold text-slate-900 dark:text-white">
                                  {ord.userName} ({ord.userUid})
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-[#848E9C]">
                                  {ord.userEmail} · <span className="font-mono">{ord.userPhone}</span>
                                </div>
                              </td>
                              <td className="py-3 px-3 font-sans">
                                <div className="font-semibold text-slate-900 dark:text-white">
                                  {ord.planName}
                                </div>
                                <div className="text-[11px] font-mono text-[#0ECB81]">
                                  {ord.dailyTargetRate}% daily · {ord.horizonDays} days
                                </div>
                              </td>
                              <td className="py-3 px-3 text-right font-semibold text-slate-900 dark:text-white">
                                {formatPrice(ord.amountUsd)}
                              </td>
                              <td className="py-3 px-3 font-sans">
                                <div className="text-slate-800 dark:text-slate-200">{ord.paymentMethod}</div>
                                <div className="text-[11px] font-mono text-slate-500 dark:text-[#848E9C]">
                                  {ord.txReference}
                                </div>
                              </td>
                              <td className="py-3 px-3 font-sans font-semibold capitalize">
                                <span
                                  className={
                                    ord.status === 'active'
                                      ? 'text-[#0ECB81]'
                                      : ord.status === 'pending'
                                      ? 'text-amber-600 dark:text-[#F0B90B]'
                                      : 'text-[#F6465D]'
                                  }
                                >
                                  {ord.status}
                                </span>
                              </td>
                              <td className="py-3 px-5 text-right font-sans">
                                {ord.status === 'pending' ? (
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onProcessPlanOrder(ord.id, 'active');
                                        flashNotice(`Activated ${ord.planName} for ${ord.userName}`);
                                      }}
                                      className="px-2.5 py-1 rounded bg-[#0ECB81] text-[#0B0E11] font-bold cursor-pointer"
                                    >
                                      Activate
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onProcessPlanOrder(ord.id, 'rejected');
                                        flashNotice(`Rejected plan order ${ord.id}`);
                                      }}
                                      className="px-2.5 py-1 rounded bg-slate-100 dark:bg-white/10 hover:bg-[#F6465D] hover:text-white text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
                                    >
                                      Reject
                                    </button>
                                  </div>
                                ) : (
                                  <span className="text-slate-400">Processed</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>

              {/* Allocation Plans Live Editor */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6">
                {plans.map((plan) => {
                  const draft = planDrafts[plan.id] ?? plan;
                  return (
                    <div
                      key={plan.id}
                      className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-4 sm:p-5 space-y-4"
                    >
                      <div>
                        <div className="text-xs text-slate-500 dark:text-[#848E9C]">{plan.audience}</div>
                        <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                          {plan.name}
                        </h3>
                      </div>

                      <div className="space-y-3 text-xs">
                        <div>
                          <label className="block text-slate-500 dark:text-[#848E9C] mb-1">
                            Daily Target Rate (%)
                          </label>
                          <input
                            type="number"
                            step="0.5"
                            value={draft.dailyTargetRate}
                            onChange={(e) =>
                              setPlanDrafts((prev) => ({
                                ...prev,
                                [plan.id]: { ...draft, dailyTargetRate: Number(e.target.value) || 0 },
                              }))
                            }
                            className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono font-semibold text-slate-900 dark:text-white"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-slate-500 dark:text-[#848E9C] mb-1">
                              Min Allocation ($)
                            </label>
                            <input
                              type="number"
                              value={draft.minAllocation}
                              onChange={(e) =>
                                setPlanDrafts((prev) => ({
                                  ...prev,
                                  [plan.id]: { ...draft, minAllocation: Number(e.target.value) || 0 },
                                }))
                              }
                              className="w-full min-h-[40px] px-2.5 py-2 rounded-lg bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-slate-900 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-slate-500 dark:text-[#848E9C] mb-1">
                              Max Allocation ($)
                            </label>
                            <input
                              type="number"
                              value={draft.maxAllocation}
                              onChange={(e) =>
                                setPlanDrafts((prev) => ({
                                  ...prev,
                                  [plan.id]: { ...draft, maxAllocation: Number(e.target.value) || 0 },
                                }))
                              }
                              className="w-full min-h-[40px] px-2.5 py-2 rounded-lg bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-slate-900 dark:text-white"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="block text-slate-500 dark:text-[#848E9C] mb-1">
                              Maker bps
                            </label>
                            <input
                              type="number"
                              step="0.5"
                              value={draft.makerFeeBps}
                              onChange={(e) =>
                                setPlanDrafts((prev) => ({
                                  ...prev,
                                  [plan.id]: { ...draft, makerFeeBps: Number(e.target.value) },
                                }))
                              }
                              className="w-full min-h-[40px] px-2 py-2 rounded-lg bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-slate-900 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-slate-500 dark:text-[#848E9C] mb-1">
                              Taker bps
                            </label>
                            <input
                              type="number"
                              step="0.5"
                              value={draft.takerFeeBps}
                              onChange={(e) =>
                                setPlanDrafts((prev) => ({
                                  ...prev,
                                  [plan.id]: { ...draft, takerFeeBps: Number(e.target.value) },
                                }))
                              }
                              className="w-full min-h-[40px] px-2 py-2 rounded-lg bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-slate-900 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-slate-500 dark:text-[#848E9C] mb-1">
                              Max Lev
                            </label>
                            <input
                              type="number"
                              value={draft.maxLeverage}
                              onChange={(e) =>
                                setPlanDrafts((prev) => ({
                                  ...prev,
                                  [plan.id]: { ...draft, maxLeverage: Number(e.target.value) || 1 },
                                }))
                              }
                              className="w-full min-h-[40px] px-2 py-2 rounded-lg bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-slate-900 dark:text-white"
                            />
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          onUpdatePlan(plan.id, {
                            dailyTargetRate: draft.dailyTargetRate,
                            minAllocation: draft.minAllocation,
                            maxAllocation: Math.max(draft.minAllocation, draft.maxAllocation),
                            makerFeeBps: draft.makerFeeBps,
                            takerFeeBps: draft.takerFeeBps,
                            maxLeverage: draft.maxLeverage,
                          });
                          flashNotice(`Published updated parameters for ${plan.name}`);
                        }}
                        className="w-full min-h-[44px] py-2.5 rounded-lg bg-[#F0B90B] hover:bg-[#FCD535] text-[#0B0E11] text-xs font-bold transition-colors cursor-pointer"
                      >
                        Publish {plan.name}
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Staking Vaults APY Control */}
              <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl overflow-hidden">
                <div className="px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-[#2B3139]">
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Staking Vault Yield & Acceptance Controls
                  </h2>
                </div>

                {/* Mobile Vault Cards */}
                <div className="sm:hidden divide-y divide-slate-200/70 dark:divide-white/6">
                  {vaults.map((v) => {
                    const d = vaultDrafts[v.id] ?? v;
                    return (
                      <div key={v.id} className="p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <CoinIcon symbol={v.symbol} size={24} />
                            <div>
                              <div className="font-semibold text-sm text-slate-900 dark:text-white">
                                {v.name}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-[#848E9C]">
                                {v.symbol} · {v.payoutCadence}
                              </div>
                            </div>
                          </div>
                          <div className="text-right font-mono text-xs text-slate-700 dark:text-slate-300">
                            {formatCompactUsd(v.tvlUsd)}
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-xs">
                          <div>
                            <label className="block text-[11px] text-slate-500 dark:text-[#848E9C] mb-1">
                              Flex %
                            </label>
                            <input
                              type="number"
                              step="0.1"
                              value={d.flexibleApy}
                              onChange={(e) =>
                                setVaultDrafts((prev) => ({
                                  ...prev,
                                  [v.id]: { ...d, flexibleApy: Number(e.target.value) || 0 },
                                }))
                              }
                              className="w-full min-h-[38px] px-2 py-1.5 rounded-lg bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-slate-900 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-500 dark:text-[#848E9C] mb-1">
                              30d %
                            </label>
                            <input
                              type="number"
                              step="0.1"
                              value={d.days30Apy}
                              onChange={(e) =>
                                setVaultDrafts((prev) => ({
                                  ...prev,
                                  [v.id]: { ...d, days30Apy: Number(e.target.value) || 0 },
                                }))
                              }
                              className="w-full min-h-[38px] px-2 py-1.5 rounded-lg bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-slate-900 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-500 dark:text-[#848E9C] mb-1">
                              90d %
                            </label>
                            <input
                              type="number"
                              step="0.1"
                              value={d.days90Apy}
                              onChange={(e) =>
                                setVaultDrafts((prev) => ({
                                  ...prev,
                                  [v.id]: { ...d, days90Apy: Number(e.target.value) || 0 },
                                }))
                              }
                              className="w-full min-h-[38px] px-2 py-1.5 rounded-lg bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-slate-900 dark:text-white"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateVault(v.id, {
                                flexibleApy: d.flexibleApy,
                                days30Apy: d.days30Apy,
                                days90Apy: d.days90Apy,
                              });
                              flashNotice(`Updated ${v.symbol} vault APY schedule`);
                            }}
                            className="min-h-[40px] rounded-lg bg-[#F0B90B] text-[#0B0E11] text-xs font-bold cursor-pointer"
                          >
                            Save APY
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateVault(v.id, { paused: !v.paused });
                              flashNotice(
                                `${v.symbol} vault ${v.paused ? 'reopened' : 'paused'}`
                              );
                            }}
                            className={`min-h-[40px] rounded-lg text-xs font-semibold cursor-pointer ${
                              v.paused
                                ? 'bg-rose-600 text-white'
                                : 'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {v.paused ? 'Paused' : 'Open'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table */}
                <div className="hidden sm:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-[#2B3139] text-slate-500 dark:text-[#848E9C] font-sans">
                        <th className="py-2.5 px-5">Vault</th>
                        <th className="py-2.5 px-3">Flexible APY (%)</th>
                        <th className="py-2.5 px-3">30d APY (%)</th>
                        <th className="py-2.5 px-3">90d APY (%)</th>
                        <th className="py-2.5 px-3 text-right">TVL</th>
                        <th className="py-2.5 px-5 text-right">Save / State</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-white/6">
                      {vaults.map((v) => {
                        const d = vaultDrafts[v.id] ?? v;
                        return (
                          <tr key={v.id}>
                            <td className="py-3 px-5 font-sans">
                              <div className="flex items-center gap-2.5">
                                <CoinIcon symbol={v.symbol} size={24} />
                                <div>
                                  <div className="font-semibold text-slate-900 dark:text-white">
                                    {v.name}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-[#848E9C]">
                                    {v.symbol} · {v.payoutCadence}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-3">
                              <input
                                type="number"
                                step="0.1"
                                value={d.flexibleApy}
                                onChange={(e) =>
                                  setVaultDrafts((prev) => ({
                                    ...prev,
                                    [v.id]: { ...d, flexibleApy: Number(e.target.value) || 0 },
                                  }))
                                }
                                className="w-20 px-2 py-1 rounded bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] text-slate-900 dark:text-white"
                              />
                            </td>
                            <td className="py-3 px-3">
                              <input
                                type="number"
                                step="0.1"
                                value={d.days30Apy}
                                onChange={(e) =>
                                  setVaultDrafts((prev) => ({
                                    ...prev,
                                    [v.id]: { ...d, days30Apy: Number(e.target.value) || 0 },
                                  }))
                                }
                                className="w-20 px-2 py-1 rounded bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] text-slate-900 dark:text-white"
                              />
                            </td>
                            <td className="py-3 px-3">
                              <input
                                type="number"
                                step="0.1"
                                value={d.days90Apy}
                                onChange={(e) =>
                                  setVaultDrafts((prev) => ({
                                    ...prev,
                                    [v.id]: { ...d, days90Apy: Number(e.target.value) || 0 },
                                  }))
                                }
                                className="w-20 px-2 py-1 rounded bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] text-slate-900 dark:text-white"
                              />
                            </td>
                            <td className="py-3 px-3 text-right text-slate-700 dark:text-slate-300">
                              {formatCompactUsd(v.tvlUsd)}
                            </td>
                            <td className="py-3 px-5 text-right font-sans space-x-2">
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdateVault(v.id, {
                                    flexibleApy: d.flexibleApy,
                                    days30Apy: d.days30Apy,
                                    days90Apy: d.days90Apy,
                                  });
                                  flashNotice(`Updated ${v.symbol} vault APY schedule`);
                                }}
                                className="px-2.5 py-1 rounded bg-[#F0B90B] text-[#0B0E11] font-bold cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onUpdateVault(v.id, { paused: !v.paused });
                                  flashNotice(
                                    `${v.symbol} vault ${v.paused ? 'reopened' : 'paused'}`
                                  );
                                }}
                                className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                                  v.paused
                                    ? 'bg-rose-600 text-white'
                                    : 'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200'
                                }`}
                              >
                                {v.paused ? 'Paused' : 'Open'}
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ==================== 6. AUDIT LOGS ==================== */}
          {section === 'audit' && (
            <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-[#2B3139] flex flex-wrap items-center justify-between gap-3 sm:gap-4">
                <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#0B0E11] p-1 rounded-lg border border-slate-200 dark:border-[#2B3139] overflow-x-auto no-scrollbar max-w-full">
                  {(['all', 'info', 'warning', 'critical'] as const).map((sev) => (
                    <button
                      key={sev}
                      type="button"
                      onClick={() => setAuditSeverity(sev)}
                      className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-md capitalize whitespace-nowrap shrink-0 cursor-pointer ${
                        auditSeverity === sev
                          ? 'bg-white dark:bg-[#2B3139] text-slate-900 dark:text-[#F0B90B] shadow-sm'
                          : 'text-slate-500 dark:text-[#848E9C]'
                      }`}
                    >
                      {sev}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-72">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={auditSearch}
                    onChange={(e) => setAuditSearch(e.target.value)}
                    placeholder="Search actor, module, target..."
                    className="w-full min-h-[40px] pl-8 pr-3 py-2 rounded-lg bg-slate-100 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                  />
                </div>
              </div>

              {/* Mobile Audit Cards */}
              <div className="sm:hidden divide-y divide-slate-200/70 dark:divide-white/6">
                {filteredLogs.map((log) => (
                  <div key={log.id} className="p-4 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {log.actor} · {log.module}
                      </span>
                      <span
                        className={`font-semibold capitalize ${
                          log.severity === 'info'
                            ? 'text-[#0ECB81]'
                            : log.severity === 'warning'
                            ? 'text-amber-600 dark:text-[#F0B90B]'
                            : 'text-[#F6465D]'
                        }`}
                      >
                        {log.severity}
                      </span>
                    </div>
                    <div className="text-xs text-slate-700 dark:text-slate-200">{log.action}</div>
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-[#848E9C]">
                      <span className="truncate">{log.target}</span>
                      <span className="shrink-0">{log.timestamp}</span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-[#2B3139] text-slate-500 dark:text-[#848E9C] font-sans">
                      <th className="py-2.5 px-5">Timestamp</th>
                      <th className="py-2.5 px-3">Operator</th>
                      <th className="py-2.5 px-3">Module</th>
                      <th className="py-2.5 px-3">Severity</th>
                      <th className="py-2.5 px-3">Target</th>
                      <th className="py-2.5 px-5">Action Taken</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-white/6">
                    {filteredLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-3 px-5 text-slate-500 dark:text-[#848E9C] whitespace-nowrap">
                          {log.timestamp}
                        </td>
                        <td className="py-3 px-3 font-sans font-semibold text-slate-900 dark:text-white">
                          {log.actor}
                        </td>
                        <td className="py-3 px-3 font-sans text-slate-600 dark:text-slate-300">
                          {log.module}
                        </td>
                        <td className="py-3 px-3 font-sans font-semibold capitalize">
                          <span
                            className={
                              log.severity === 'info'
                                ? 'text-[#0ECB81]'
                                : log.severity === 'warning'
                                ? 'text-amber-600 dark:text-[#F0B90B]'
                                : 'text-[#F6465D]'
                            }
                          >
                            {log.severity}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-slate-700 dark:text-slate-300">{log.target}</td>
                        <td className="py-3 px-5 font-sans text-slate-700 dark:text-slate-200">
                          {log.action}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
