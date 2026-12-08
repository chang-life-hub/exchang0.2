import { Gift, Sparkles, X } from 'lucide-react';

interface OfferNoticeModalProps {
  open: boolean;
  onClose: () => void;
  onClaimOffer: () => void;
}

export function OfferNoticeModal({ open, onClose, onClaimOffer }: OfferNoticeModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="promo-offer-title"
    >
      <div className="relative w-full max-w-md rounded-2xl bg-white dark:bg-[#181A20] border border-[#F0B90B]/50 shadow-2xl overflow-hidden">
        <div className="bg-gradient-to-r from-[#0B0E11] via-[#181A20] to-[#1E2329] px-5 py-4 border-b border-[#F0B90B]/30 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[#F0B90B] text-xs font-bold tracking-wide">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>LIMITED INSTITUTIONAL OFFER</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close offer notice"
            className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-[#F0B90B]/15 border border-[#F0B90B]/35 flex items-center justify-center shrink-0">
              <Gift className="w-6 h-6 text-[#F0B90B]" />
            </div>
            <div className="space-y-1">
              <h2
                id="promo-offer-title"
                className="font-display text-xl font-extrabold text-slate-900 dark:text-white leading-snug"
              >
                $2,000 Cashback Free · 20% Off
              </h2>
              <p className="text-xs font-semibold text-amber-600 dark:text-[#F0B90B]">
                On $10,000+ Minimum Investment Allocation
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-[#848E9C]">Minimum Qualification</span>
              <span className="font-mono font-bold text-slate-900 dark:text-white">$10,000.00 USD</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-[#848E9C]">Instant Cashback Bonus</span>
              <span className="font-mono font-bold text-emerald-600 dark:text-[#0ECB81]">+$2,000.00 FREE (20%)</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-[#848E9C]">Verification Window</span>
              <span className="font-mono text-slate-800 dark:text-slate-200">Up to 24h Max</span>
            </div>
          </div>

          <p className="text-xs text-slate-600 dark:text-[#848E9C] leading-relaxed">
            Subscribe to any $10,000+ plan allocation via USDT (TRC-20 / ERC-20) or Bitcoin (BTC) and unlock an automatic 20% cashback credit ($2,000 free on $10,000) upon verification.
          </p>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClaimOffer}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-lg bg-[#F0B90B] hover:bg-[#FCD535] text-[#0B0E11] text-xs font-bold transition-colors cursor-pointer"
            >
              Claim $2,000 Cashback Offer
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2.5 rounded-lg border border-slate-200 dark:border-[#2B3139] text-xs font-semibold text-slate-600 dark:text-[#848E9C] hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
