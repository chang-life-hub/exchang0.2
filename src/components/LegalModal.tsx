import { useEffect } from 'react';
import { Shield, X } from 'lucide-react';

export type LegalDocKey = 'terms' | 'privacy' | 'risk' | 'aml' | 'fees' | 'cookies';

interface LegalModalProps {
  open: boolean;
  activeDoc: LegalDocKey;
  onSelectDoc: (doc: LegalDocKey) => void;
  onClose: () => void;
}

const LEGAL_DOCS: Record<
  LegalDocKey,
  {
    title: string;
    subtitle: string;
    updated: string;
    sections: { heading: string; body: string }[];
  }
> = {
  terms: {
    title: 'Terms of Service',
    subtitle: 'User Agreement governing CryptoHub spot markets, perpetual futures, and allocation plans.',
    updated: 'Updated December 2026',
    sections: [
      {
        heading: '1. Eligibility & Account Registration',
        body: 'By creating an account or accessing CryptoHub, you confirm that you are at least 18 years old and legally permitted to transact in digital assets within your jurisdiction. Account holders are responsible for safeguarding login credentials and verifying contact details.',
      },
      {
        heading: '2. Spot Execution, Perpetual Contracts & Margin',
        body: 'Spot orders settle against available account balances at live market quotes. Perpetual futures contracts carry leverage multipliers and maintenance margin requirements; positions approaching liquidation thresholds may be settled automatically to protect desk solvency.',
      },
      {
        heading: '3. Allocation Plans & Vault Subscriptions',
        body: 'Starter, Business, and Elite Class allocation plans require qualifying capital commitments within published tier ranges. Daily target rates and term horizons (7 to 90 days) are subject to verification, custody clearance, and platform risk parameters.',
      },
      {
        heading: '4. Platform Governance & Circuit Breakers',
        body: 'CryptoHub reserves the right to pause matching engines, adjust maximum contract leverage, enforce post-only states, or hold outbound transfers during extraordinary market volatility or compliance review.',
      },
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    subtitle: 'How CryptoHub collects, encrypts, and safeguards personal account and transaction data.',
    updated: 'Updated December 2026',
    sections: [
      {
        heading: '1. Information We Collect',
        body: 'When you register for a CryptoHub account or submit a plan allocation, we collect your legal name, email address, phone number, country of residence, and verification transaction references required for account security and compliance.',
      },
      {
        heading: '2. Credential & Session Security',
        body: 'Passwords are salted and hashed with scrypt before storage, and active sessions are verified via signed cryptographic tokens. CryptoHub never sells personal contact information to third-party brokers or advertisers.',
      },
      {
        heading: '3. Regulatory Retention & Access Rights',
        body: 'KYC and treasury audit records are retained strictly in accordance with international anti-money-laundering directives. Verified users may request account review or closure through the support and compliance desk.',
      },
    ],
  },
  risk: {
    title: 'Risk Disclosure',
    subtitle: 'Important notice regarding digital asset volatility, leverage exposure, and market liquidity.',
    updated: 'Updated December 2026',
    sections: [
      {
        heading: '1. Market Price Volatility',
        body: 'Cryptocurrency prices experience rapid intraday swings driven by global liquidity, macro events, and derivatives funding dynamics. Historical performance and live charts do not guarantee future returns.',
      },
      {
        heading: '2. Leveraged Futures Liquidation Risk',
        body: 'Trading perpetual contracts with leverage amplifies both gains and losses. Even modest adverse price movement can exhaust initial margin and trigger forced liquidation of open contracts.',
      },
      {
        heading: '3. Capital Allocation Discipline',
        body: 'Never allocate capital that you cannot afford to place at risk. Review margin requirements, liquidation estimates, and plan horizon commitments carefully before confirming any transaction.',
      },
    ],
  },
  aml: {
    title: 'AML & KYC Policy',
    subtitle: 'Anti-Money Laundering, Counter-Terrorist Financing, and customer verification standards.',
    updated: 'Updated December 2026',
    sections: [
      {
        heading: '1. Identity & Contact Verification',
        body: 'CryptoHub enforces tiered KYC screening across registered accounts. Accounts awaiting verification may experience outbound withdrawal limits or pending plan activation review until cleared by Compliance.',
      },
      {
        heading: '2. Transaction & On-Chain Monitoring',
        body: 'All deposit proofs, wire references, and withdrawal destinations pass risk scoring and sanctions checks. Flagged transfers are routed to manual review in the Operations Desk prior to settlement.',
      },
      {
        heading: '3. Prohibited Jurisdictions & Activity',
        body: 'Accounts linked to sanctioned entities, mixer obfuscation, or fraudulent chargebacks are subject to immediate account freeze and regulatory reporting.',
      },
    ],
  },
  fees: {
    title: 'Fee Schedule',
    subtitle: 'Transparent maker/taker fee tiers, perpetual funding cadence, and plan tier discounts.',
    updated: 'Updated December 2026',
    sections: [
      {
        heading: '1. Spot & Instant Swap Fees',
        body: 'Standard spot market conversions apply a 0.05% (5 bps) execution spread. Verified allocation plan members benefit from reduced maker/taker schedules automatically synced to their account tier.',
      },
      {
        heading: '2. Perpetual Futures & Funding',
        body: 'Base maker fees start at 2.0 bps and taker fees at 5.0 bps on Starter tier, scaling down to 0.0 bps maker on Elite Class accounts. Perpetual funding payments exchange every 8 hours between longs and shorts.',
      },
      {
        heading: '3. Deposits & Settlement',
        body: 'CryptoHub charges zero platform deposit fees for approved USDT and on-chain settlements. Standard network miner/gas fees apply only to outbound blockchain withdrawals.',
      },
    ],
  },
  cookies: {
    title: 'Cookie Policy',
    subtitle: 'Essential technical storage used for session routing, theme preference, and terminal state.',
    updated: 'Updated December 2026',
    sections: [
      {
        heading: '1. Essential Operational Storage',
        body: 'CryptoHub relies strictly on essential HTTP headers and in-memory application state to maintain routing, dark/light visual themes, and active security tokens without intrusive cross-site ad trackers.',
      },
      {
        heading: '2. Security & Integrity',
        body: 'Technical telemetry is limited to safeguarding API authentication, preventing automated abuse, and maintaining accurate real-time order-book rendering across desktop and mobile viewports.',
      },
    ],
  },
};

const DOC_TABS: { id: LegalDocKey; label: string }[] = [
  { id: 'terms', label: 'Terms of Service' },
  { id: 'privacy', label: 'Privacy Policy' },
  { id: 'risk', label: 'Risk Disclosure' },
  { id: 'aml', label: 'AML & KYC' },
  { id: 'fees', label: 'Fee Schedule' },
  { id: 'cookies', label: 'Cookie Policy' },
];

export function LegalModal({ open, activeDoc, onSelectDoc, onClose }: LegalModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const doc = LEGAL_DOCS[activeDoc];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 pb-safe sm:pb-6 space-y-4 shadow-2xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Shield className="w-5 h-5 text-[#F0B90B] shrink-0" />
            <div className="min-w-0">
              <h2
                id="legal-modal-title"
                className="font-display text-lg font-bold text-slate-900 dark:text-white truncate"
              >
                {doc.title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#848E9C]">{doc.updated}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close legal document"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/8 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 border-b border-slate-200 dark:border-[#2B3139] shrink-0">
          {DOC_TABS.map((tab) => {
            const active = activeDoc === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectDoc(tab.id)}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#F0B90B] text-[#0B0E11]'
                    : 'text-slate-600 dark:text-[#848E9C] hover:bg-slate-100 dark:hover:bg-[#0B0E11]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Scrollable Legal Content */}
        <div className="overflow-y-auto pr-1 space-y-4 text-sm leading-relaxed">
          <p className="text-xs sm:text-sm text-slate-600 dark:text-[#848E9C]">{doc.subtitle}</p>
          <div className="space-y-4">
            {doc.sections.map((sec) => (
              <div
                key={sec.heading}
                className="bg-slate-50 dark:bg-[#0B0E11] border border-slate-200/80 dark:border-[#2B3139] rounded-xl p-4 space-y-1.5"
              >
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  {sec.heading}
                </h3>
                <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {sec.body}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Footer CTA */}
        <div className="pt-3 border-t border-slate-200 dark:border-[#2B3139] flex items-center justify-between gap-3 shrink-0">
          <span className="text-[11px] text-slate-500 dark:text-[#848E9C]">
            CryptoHub Compliance & Governance Desk
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-5 rounded-lg bg-[#F0B90B] hover:bg-[#FCD535] text-[#0B0E11] text-xs font-bold cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
