import { Moon, Sun, Wallet, X } from 'lucide-react';
import { MembershipPlan } from '../types/crypto';

interface WalletModalProps {
  open: boolean;
  onClose: () => void;
  walletConnected: boolean;
  onToggleWallet: () => void;
  usdtBalance: number;
  onDepositUsdt: (amount: number) => void;
  activePlan: MembershipPlan;
  isDark: boolean;
  onToggleTheme: () => void;
}

export function WalletModal({
  open,
  onClose,
  walletConnected,
  onToggleWallet,
  usdtBalance,
  onDepositUsdt,
  activePlan,
  isDark,
  onToggleTheme,
}: WalletModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wallet-modal-title"
    >
      <div className="w-full max-w-md bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-6 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Wallet className="w-5 h-5 text-[#F0B90B]" />
            <h2
              id="wallet-modal-title"
              className="font-display text-lg font-bold text-slate-900 dark:text-white"
            >
              Desk Account & Margin Wallet
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/8 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-[#848E9C]">Wallet Session</span>
            <span className="font-mono font-semibold text-slate-900 dark:text-white">
              {walletConnected ? '0x71C9...89A4' : 'Paper Desk Mode'}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-[#848E9C]">Active Plan</span>
            <span className="font-semibold text-amber-600 dark:text-[#F0B90B]">
              {activePlan.name} ({activePlan.maxLeverage}x cap)
            </span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-500 dark:text-slate-400">Available USDT</span>
            <span className="font-mono font-bold text-sm text-slate-900 dark:text-white tabular-nums">
              ${usdtBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Paper Margin Faucet (Instant Test Collateral)
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onDepositUsdt(10000)}
              className="py-2 rounded-lg bg-slate-100 dark:bg-white/8 hover:bg-slate-200 dark:hover:bg-white/14 text-xs font-mono font-semibold text-slate-900 dark:text-white cursor-pointer"
            >
              +$10,000 USDT
            </button>
            <button
              type="button"
              onClick={() => onDepositUsdt(50000)}
              className="py-2 rounded-lg bg-slate-100 dark:bg-white/8 hover:bg-slate-200 dark:hover:bg-white/14 text-xs font-mono font-semibold text-slate-900 dark:text-white cursor-pointer"
            >
              +$50,000 USDT
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-white/8">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Interface Theme
          </span>
          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/8 cursor-pointer"
          >
            {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            {isDark ? 'Switch to Light' : 'Switch to Dark'}
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            onToggleWallet();
            onClose();
          }}
          className={`w-full py-2.5 rounded-lg text-sm font-bold transition-colors cursor-pointer ${
            walletConnected
              ? 'bg-rose-600 hover:bg-rose-500 text-white'
              : 'bg-[#F0B90B] hover:bg-[#FCD535] text-[#0B0E11]'
          }`}
        >
          {walletConnected ? 'Disconnect Wallet' : 'Connect Simulated Wallet (0x71C9...89A4)'}
        </button>
      </div>
    </div>
  );
}
