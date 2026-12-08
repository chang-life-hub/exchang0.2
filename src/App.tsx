import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { BarChart3, CandlestickChart, Layers, LineChart, Send, Wallet, X } from 'lucide-react';
import {
  INITIAL_ADMIN_USERS,
  INITIAL_AUDIT_LOGS,
  INITIAL_DAILY_REVENUE,
  INITIAL_PLAN_ORDERS,
  INITIAL_TREASURY_TXS,
} from './data/adminData';
import {
  INITIAL_ASSETS,
  MEMBERSHIP_PLANS,
  STAKING_VAULTS,
  fetchLiveSpotMarkets,
} from './data/marketEngine';
import {
  ActiveStake,
  AdminAuditLog,
  AdminUser,
  AuthUserProfile,
  ConnectedWeb3Wallet,
  FuturesOrder,
  FuturesPosition,
  HoldingsMap,
  MarketAsset,
  MembershipPlan,
  NavTab,
  PlanOrder,
  PlatformControls,
  StakingVault,
  SupportTicket,
  TradeHistoryEntry,
  TreasuryTx,
} from './types/crypto';
import { MarketsOverview } from './components/MarketsOverview';
import { FuturesTerminal } from './components/FuturesTerminal';
import { AnalyticsCharts } from './components/AnalyticsCharts';
import { PlansAndYield } from './components/PlansAndYield';
import { PortfolioView } from './components/PortfolioView';
import { AdminPanel } from './components/AdminPanel';
import { AdminLoginPage } from './components/AdminLoginPage';
import { AuthModal } from './components/AuthModal';
import { EmailVerificationPage } from './components/EmailVerificationPage';
import { LegalDocKey, LegalModal } from './components/LegalModal';
import { OfferNoticeModal } from './components/OfferNoticeModal';
import { UserDashboard } from './components/UserDashboard';
import {
  auth,
  exchangeFirebaseIdTokenForSession,
  signOutFirebaseUser,
  type FirebaseSessionPayload,
} from './firebase';
import { connectInjectedWeb3Wallet, getChainName } from './utils/web3Wallet';

const BRAND_LOGO_URL = '/assets/aistudio/Metallic_C_E_Logo_with_Golden_Swoosh__1__ddbe6545.png';

export default function App() {
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );
  const [activeTab, setActiveTab] = useState<Exclude<NavTab, 'admin'>>('markets');
  const [assets, setAssets] = useState<MarketAsset[]>(INITIAL_ASSETS);
  const [plans, setPlans] = useState<MembershipPlan[]>(MEMBERSHIP_PLANS);
  const [vaults, setVaults] = useState<StakingVault[]>(STAKING_VAULTS);
  const [selectedSymbol, setSelectedSymbol] = useState<string>('BTC');
  const [watchlist, setWatchlist] = useState<string[]>(['BTC', 'ETH', 'SOL']);
  const [activePlanId, setActivePlanId] = useState<MembershipPlan['id']>('starter');
  const [connectedWallet, setConnectedWallet] = useState<ConnectedWeb3Wallet | null>(null);
  const [isDark, setIsDark] = useState<boolean>(true);
  const [offerModalOpen, setOfferModalOpen] = useState<boolean>(true);

  // Manual Web3 fallback modal state (used when no browser wallet extension is injected)
  const [manualWalletOpen, setManualWalletOpen] = useState<boolean>(false);
  const [manualWalletAddr, setManualWalletAddr] = useState<string>('');
  const [manualWalletChain, setManualWalletChain] = useState<string>('0x1');
  const [manualWalletProvider, setManualWalletProvider] = useState<string>('MetaMask / Mobile Wallet');
  const [manualWalletBusy, setManualWalletBusy] = useState<boolean>(false);
  const [manualWalletError, setManualWalletError] = useState<string | null>(null);

  // Public contact channels
  const [telegramUsername, setTelegramUsername] = useState<string>('@cryptohub_support');
  const [supportEmail, setSupportEmail] = useState<string>('support@cryptohub.exchange');

  // User Auth & Firebase Verification State
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const p = new URLSearchParams(window.location.search);
    return p.get('email') || window.sessionStorage.getItem('ch_pending_verify_email');
  });
  const [pendingVerificationToken, setPendingVerificationToken] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return window.sessionStorage.getItem('ch_pending_verify_token');
  });
  const [authPrefillEmail, setAuthPrefillEmail] = useState<string | undefined>(undefined);
  const [userToken, setUserToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUserProfile | null>(null);
  const [userOrders, setUserOrders] = useState<PlanOrder[]>([]);
  const [userTransactions, setUserTransactions] = useState<TreasuryTx[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);
  const [justRegistered, setJustRegistered] = useState<boolean>(false);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authModalMode, setAuthModalMode] = useState<'signup' | 'login' | 'account'>('signup');
  const [authContextMsg, setAuthContextMsg] = useState<string | null>(null);
  const [legalModalOpen, setLegalModalOpen] = useState<boolean>(false);
  const [legalDoc, setLegalDoc] = useState<LegalDocKey>('terms');

  // Admin Auth & Console State (in-memory only, never localStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminEmail, setAdminEmail] = useState<string>('');
  const [adminActionError, setAdminActionError] = useState<string | null>(null);
  const [adminUsers, setAdminUsers] = useState<AdminUser[]>(INITIAL_ADMIN_USERS);
  const [planOrders, setPlanOrders] = useState<PlanOrder[]>(INITIAL_PLAN_ORDERS);
  const [treasuryTxs, setTreasuryTxs] = useState<TreasuryTx[]>(INITIAL_TREASURY_TXS);
  const [web3Wallets, setWeb3Wallets] = useState<ConnectedWeb3Wallet[]>([]);
  const [adminSupportTickets, setAdminSupportTickets] = useState<SupportTicket[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>(INITIAL_AUDIT_LOGS);
  const [platformControls, setPlatformControls] = useState<PlatformControls>({
    spotMatching: true,
    futuresMatching: true,
    withdrawalsEnabled: true,
    maintenanceBanner: false,
  });

  const [holdings, setHoldings] = useState<HoldingsMap>({
    USDT: 24500,
    USDC: 5000,
    BTC: 0.145,
    ETH: 2.8,
    SOL: 42,
    LINK: 120,
  });

  const [positions, setPositions] = useState<FuturesPosition[]>([
    {
      id: 'pos-seed-1',
      symbol: 'BTC',
      side: 'long',
      sizeAsset: 0.25,
      entryPrice: 94850,
      leverage: 10,
      margin: 2371.25,
      liquidationPrice: 85839.25,
      openedAt: 'Today 11:20',
    },
    {
      id: 'pos-seed-2',
      symbol: 'ETH',
      side: 'long',
      sizeAsset: 3.5,
      entryPrice: 3610,
      leverage: 5,
      margin: 2527,
      liquidationPrice: 2906.05,
      openedAt: 'Today 13:45',
    },
  ]);

  const [openOrders, setOpenOrders] = useState<FuturesOrder[]>([
    {
      id: 'ord-seed-1',
      symbol: 'SOL',
      side: 'long',
      type: 'limit',
      limitPrice: 228.5,
      sizeAsset: 20,
      leverage: 5,
      margin: 914,
      status: 'open',
      createdAt: 'Today 14:12',
    },
  ]);

  const [activeStakes, setActiveStakes] = useState<ActiveStake[]>([
    {
      id: 'stake-seed-1',
      vaultId: 'vault-usdc',
      symbol: 'USDC',
      amount: 4000,
      apy: 9.4,
      lockTerm: '90 Days',
      startedAt: 'Nov 18',
    },
  ]);

  const [history, setHistory] = useState<TradeHistoryEntry[]>([
    {
      id: 'hist-1',
      symbol: 'BTC-PERP',
      action: 'Opened Long 10x',
      side: 'long',
      price: 94850,
      amountLabel: '0.2500 BTC',
      timestamp: 'Today 11:20',
    },
    {
      id: 'hist-2',
      symbol: 'ETH-PERP',
      action: 'Opened Long 5x',
      side: 'long',
      price: 3610,
      amountLabel: '3.5000 ETH',
      timestamp: 'Today 13:45',
    },
  ]);

  // Browser URL routing helper
  const navigateTo = useCallback(
    (targetPath: string, tab?: Exclude<NavTab, 'admin'>) => {
      if (typeof window !== 'undefined' && window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
      setPathname(targetPath);
      if (tab) {
        setActiveTab(tab);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  useEffect(() => {
    const onPopState = () => {
      setPathname(window.location.pathname);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const applyVerifiedFirebaseSession = useCallback(
    (session: FirebaseSessionPayload, redirectToDashboard = true) => {
      setUserToken(session.token);
      setCurrentUser(session.user);
      setUserOrders(session.orders);
      setUserTransactions(session.transactions);
      setSupportTickets(session.supportTickets);
      setActivePlanId(session.user.planId);
      setPendingVerificationEmail(null);
      setPendingVerificationToken(null);
      if (typeof window !== 'undefined') {
        window.sessionStorage.removeItem('ch_pending_verify_email');
        window.sessionStorage.removeItem('ch_pending_verify_token');
      }
      setJustRegistered(false);
      if (redirectToDashboard) {
        if (typeof window !== 'undefined') {
          window.history.replaceState({}, '', '/dashboard');
        }
        setPathname('/dashboard');
        setActiveTab('dashboard');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    []
  );

  // Sync Firebase Auth state & block unverified users from protected sessions
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUser(fbUser);
      if (!fbUser) {
        return;
      }
      if (!fbUser.emailVerified) {
        setUserToken(null);
        setCurrentUser(null);
        setPendingVerificationEmail((prev) => fbUser.email || prev);
        return;
      }
      // If user is already Firebase-verified and doesn't have an active API session yet, hydrate it cleanly
      if (!userToken) {
        void exchangeFirebaseIdTokenForSession(fbUser)
          .then((session) => {
            const onVerifyPage =
              typeof window !== 'undefined' &&
              (window.location.pathname === '/verify-email' ||
                new URLSearchParams(window.location.search).has('oobCode'));
            applyVerifiedFirebaseSession(session, onVerifyPage);
          })
          .catch(() => {});
      }
    });
    return () => unsub();
  }, [applyVerifiedFirebaseSession, userToken]);

  // Sync HTML class with dark mode toggle
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [isDark]);

  // Hydrate public plans, vaults, Telegram & support config from server
  const syncPublicConfig = useCallback(async () => {
    try {
      const res = await fetch('/api/public/config');
      if (!res.ok) return;
      const data = (await res.json()) as {
        plans?: MembershipPlan[];
        vaults?: StakingVault[];
        platformControls?: PlatformControls;
        telegramUsername?: string;
        supportEmail?: string;
      };
      if (data.plans) setPlans(data.plans);
      if (data.vaults) setVaults(data.vaults);
      if (data.platformControls) setPlatformControls(data.platformControls);
      if (data.telegramUsername) setTelegramUsername(data.telegramUsername);
      if (data.supportEmail) setSupportEmail(data.supportEmail);
    } catch {
      // Fall back gracefully to initial config
    }
  }, []);

  useEffect(() => {
    void syncPublicConfig();
  }, [syncPublicConfig, pathname]);

  // Hydrate authenticated Admin state whenever entering /admin with a valid token
  const fetchAdminState = useCallback(async (token: string) => {
    try {
      const res = await fetch('/api/admin/state', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (res.status === 401) {
        setAdminToken(null);
        setAdminEmail('');
        setAdminActionError(null);
        return;
      }
      if (!res.ok) {
        setAdminActionError(`Unable to sync admin state (HTTP ${res.status}).`);
        return;
      }
      const data = (await res.json()) as {
        users?: AdminUser[];
        planOrders?: PlanOrder[];
        treasuryTxs?: TreasuryTx[];
        web3Wallets?: ConnectedWeb3Wallet[];
        supportTickets?: SupportTicket[];
        telegramUsername?: string;
        auditLogs?: AdminAuditLog[];
        plans?: MembershipPlan[];
        vaults?: StakingVault[];
        platformControls?: PlatformControls;
      };
      setAdminActionError(null);
      if (data.users) setAdminUsers(data.users);
      if (data.planOrders) setPlanOrders(data.planOrders);
      if (data.treasuryTxs) setTreasuryTxs(data.treasuryTxs);
      if (data.web3Wallets) setWeb3Wallets(data.web3Wallets);
      if (data.supportTickets) setAdminSupportTickets(data.supportTickets);
      if (data.telegramUsername) setTelegramUsername(data.telegramUsername);
      if (data.auditLogs) setAuditLogs(data.auditLogs);
      if (data.plans) setPlans(data.plans);
      if (data.vaults) setVaults(data.vaults);
      if (data.platformControls) setPlatformControls(data.platformControls);
    } catch {
      setAdminActionError('Network error while refreshing admin console data.');
    }
  }, []);

  useEffect(() => {
    if (pathname.startsWith('/admin') && adminToken) {
      void fetchAdminState(adminToken);
    }
  }, [pathname, adminToken, fetchAdminState]);

  // Authentic live CoinMarketCap spot rates on mount + clean 30s refresh
  useEffect(() => {
    let active = true;
    const loadMarkets = () => {
      void fetchLiveSpotMarkets(INITIAL_ASSETS).then((res) => {
        if (active && res && res.assets.length > 0) {
          setAssets(res.assets);
        }
      });
    };
    loadMarkets();

    const interval = setInterval(loadMarkets, 30_000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  const activePlan = useMemo(
    () => plans.find((p) => p.id === activePlanId) ?? plans[0],
    [plans, activePlanId]
  );

  const nowStamp = () =>
    new Date().toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });

  const appendAuditLog = useCallback(
    (
      module: AdminAuditLog['module'],
      action: string,
      target: string,
      severity: AdminAuditLog['severity'] = 'info'
    ) => {
      setAuditLogs((prev) => [
        {
          id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          actor: adminEmail || 'Admin Operator',
          module,
          action,
          target,
          severity,
          timestamp: `Today ${nowStamp()}`,
        },
        ...prev,
      ]);
      if (adminToken) {
        void fetch('/api/admin/audit', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({ module, action, target, severity }),
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((d: { auditLogs?: AdminAuditLog[] } | null) => {
            if (d?.auditLogs) setAuditLogs(d.auditLogs);
          })
          .catch(() => {});
      }
    },
    [adminEmail, adminToken]
  );

  const handleToggleWatchlist = (symbol: string) => {
    setWatchlist((prev) =>
      prev.includes(symbol) ? prev.filter((s) => s !== symbol) : [...prev, symbol]
    );
  };

  const handleTradeAsset = (symbol: string) => {
    setSelectedSymbol(symbol);
    setActiveTab('futures');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePlaceOrder = (payload: {
    symbol: string;
    side: 'long' | 'short';
    type: 'market' | 'limit';
    limitPrice: number;
    sizeAsset: number;
    leverage: number;
    margin: number;
    takeProfit?: number;
    stopLoss?: number;
  }) => {
    if (!platformControls.futuresMatching) return;
    const avail = holdings['USDT'] ?? 0;
    if (payload.margin > avail || payload.margin <= 0) return;

    setHoldings((prev) => ({
      ...prev,
      USDT: Math.max(0, (prev['USDT'] ?? 0) - payload.margin),
    }));

    const maint = 0.005;
    const liq =
      payload.side === 'long'
        ? Math.max(0, payload.limitPrice * (1 - 1 / payload.leverage + maint))
        : payload.limitPrice * (1 + 1 / payload.leverage - maint);

    if (payload.type === 'market') {
      const newPos: FuturesPosition = {
        id: `pos-${Date.now()}`,
        symbol: payload.symbol,
        side: payload.side,
        sizeAsset: payload.sizeAsset,
        entryPrice: payload.limitPrice,
        leverage: payload.leverage,
        margin: payload.margin,
        liquidationPrice: liq,
        takeProfit: payload.takeProfit,
        stopLoss: payload.stopLoss,
        openedAt: nowStamp(),
      };
      setPositions((prev) => [newPos, ...prev]);
      setHistory((prev) => [
        {
          id: `hist-${Date.now()}`,
          symbol: `${payload.symbol}-PERP`,
          action: `Opened ${payload.side.toUpperCase()} ${payload.leverage}x`,
          side: payload.side,
          price: payload.limitPrice,
          amountLabel: `${payload.sizeAsset.toFixed(4)} ${payload.symbol}`,
          timestamp: nowStamp(),
        },
        ...prev,
      ]);
    } else {
      const newOrd: FuturesOrder = {
        id: `ord-${Date.now()}`,
        symbol: payload.symbol,
        side: payload.side,
        type: 'limit',
        limitPrice: payload.limitPrice,
        sizeAsset: payload.sizeAsset,
        leverage: payload.leverage,
        margin: payload.margin,
        status: 'open',
        createdAt: nowStamp(),
      };
      setOpenOrders((prev) => [newOrd, ...prev]);
    }
  };

  const handleClosePosition = (positionId: string, byAdmin = false) => {
    const pos = positions.find((p) => p.id === positionId);
    if (!pos) return;
    const mark = assets.find((a) => a.symbol === pos.symbol)?.price ?? pos.entryPrice;
    const pnl =
      pos.side === 'long'
        ? (mark - pos.entryPrice) * pos.sizeAsset
        : (pos.entryPrice - mark) * pos.sizeAsset;
    const returned = Math.max(0, pos.margin + pnl);

    setPositions((prev) => prev.filter((p) => p.id !== positionId));
    setHoldings((prev) => ({
      ...prev,
      USDT: (prev['USDT'] ?? 0) + returned,
    }));
    setHistory((prev) => [
      {
        id: `hist-${Date.now()}`,
        symbol: `${pos.symbol}-PERP`,
        action: `${byAdmin ? 'Risk Closed' : 'Closed'} ${pos.side.toUpperCase()} ${pos.leverage}x`,
        side: pos.side,
        price: mark,
        amountLabel: `${pos.sizeAsset.toFixed(4)} ${pos.symbol}`,
        realizedPnl: pnl,
        timestamp: nowStamp(),
      },
      ...prev,
    ]);
    if (byAdmin) {
      appendAuditLog(
        'Markets',
        `Force-settled ${pos.side.toUpperCase()} ${pos.leverage}x position at ${mark.toFixed(2)}`,
        `${pos.symbol}-PERP`,
        'warning'
      );
    }
  };

  const handleCancelOrder = (orderId: string) => {
    const ord = openOrders.find((o) => o.id === orderId);
    if (!ord) return;
    setOpenOrders((prev) => prev.filter((o) => o.id !== orderId));
    setHoldings((prev) => ({
      ...prev,
      USDT: (prev['USDT'] ?? 0) + ord.margin,
    }));
  };

  const handleFillOrderNow = (orderId: string) => {
    const ord = openOrders.find((o) => o.id === orderId);
    if (!ord) return;
    const mark = assets.find((a) => a.symbol === ord.symbol)?.price ?? ord.limitPrice;
    const maint = 0.005;
    const liq =
      ord.side === 'long'
        ? Math.max(0, mark * (1 - 1 / ord.leverage + maint))
        : mark * (1 + 1 / ord.leverage - maint);

    setOpenOrders((prev) => prev.filter((o) => o.id !== orderId));
    setPositions((prev) => [
      {
        id: `pos-${Date.now()}`,
        symbol: ord.symbol,
        side: ord.side,
        sizeAsset: (ord.margin * ord.leverage) / mark,
        entryPrice: mark,
        leverage: ord.leverage,
        margin: ord.margin,
        liquidationPrice: liq,
        openedAt: nowStamp(),
      },
      ...prev,
    ]);
    setHistory((prev) => [
      {
        id: `hist-${Date.now()}`,
        symbol: `${ord.symbol}-PERP`,
        action: `Filled ${ord.side.toUpperCase()} ${ord.leverage}x`,
        side: ord.side,
        price: mark,
        amountLabel: `${ord.sizeAsset.toFixed(4)} ${ord.symbol}`,
        timestamp: nowStamp(),
      },
      ...prev,
    ]);
  };

  const handleStakeVault = (payload: {
    vaultId: string;
    symbol: string;
    amount: number;
    apy: number;
    lockTerm: 'Flexible' | '30 Days' | '90 Days';
  }) => {
    const bal = holdings[payload.symbol] ?? 0;
    if (payload.amount > bal || payload.amount <= 0) return;
    setHoldings((prev) => ({
      ...prev,
      [payload.symbol]: Math.max(0, (prev[payload.symbol] ?? 0) - payload.amount),
    }));
    setActiveStakes((prev) => [
      {
        id: `stake-${Date.now()}`,
        vaultId: payload.vaultId,
        symbol: payload.symbol,
        amount: payload.amount,
        apy: payload.apy,
        lockTerm: payload.lockTerm,
        startedAt: 'Today',
      },
      ...prev,
    ]);
    setHistory((prev) => [
      {
        id: `hist-${Date.now()}`,
        symbol: payload.symbol,
        action: `Staked (${payload.lockTerm})`,
        side: 'stake',
        price:
          payload.symbol === 'USDC'
            ? 1
            : assets.find((a) => a.symbol === payload.symbol)?.price ?? 1,
        amountLabel: `${payload.amount} ${payload.symbol}`,
        timestamp: nowStamp(),
      },
      ...prev,
    ]);
  };

  const handleUnstake = (stakeId: string) => {
    const st = activeStakes.find((s) => s.id === stakeId);
    if (!st) return;
    setActiveStakes((prev) => prev.filter((s) => s.id !== stakeId));
    setHoldings((prev) => ({
      ...prev,
      [st.symbol]: (prev[st.symbol] ?? 0) + st.amount,
    }));
  };

  const handleExecuteSwap = (fromSym: string, toSym: string, amountFrom: number) => {
    if (!platformControls.spotMatching) return;
    const priceOf = (s: string) =>
      s === 'USDT' || s === 'USDC' ? 1 : assets.find((a) => a.symbol === s)?.price ?? 0;
    const pFrom = priceOf(fromSym);
    const pTo = priceOf(toSym);
    if (pTo <= 0 || amountFrom <= 0) return;
    const bal = holdings[fromSym] ?? 0;
    if (amountFrom > bal) return;

    const amountTo = ((amountFrom * pFrom) / pTo) * 0.9995;
    setHoldings((prev) => ({
      ...prev,
      [fromSym]: Math.max(0, (prev[fromSym] ?? 0) - amountFrom),
      [toSym]: (prev[toSym] ?? 0) + amountTo,
    }));
    setHistory((prev) => [
      {
        id: `hist-${Date.now()}`,
        symbol: `${fromSym}/${toSym}`,
        action: `Converted ${fromSym} → ${toSym}`,
        side: 'swap',
        price: pFrom,
        amountLabel: `${amountTo.toFixed(4)} ${toSym}`,
        timestamp: nowStamp(),
      },
      ...prev,
    ]);
  };

  const persistConnectedWalletToServer = useCallback(
    async (payload: {
      address: string;
      chainId: string;
      chainName: string;
      providerName: string;
      nativeBalance: string;
      signature?: string;
      verified: boolean;
    }) => {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (userToken) headers.Authorization = `Bearer ${userToken}`;
      const res = await fetch('/api/wallet/connect', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      const raw = await res.text();
      const data = raw
        ? (JSON.parse(raw) as {
            wallet?: ConnectedWeb3Wallet;
            user?: AuthUserProfile;
            error?: string;
          })
        : {};
      if (!res.ok || !data.wallet) {
        throw new Error(data.error || 'Failed to register Web3 wallet connection.');
      }
      setConnectedWallet(data.wallet);
      if (data.user) {
        setCurrentUser(data.user);
      }
    },
    [userToken]
  );

  const handleConnectWeb3 = useCallback(async () => {
    try {
      const res = await connectInjectedWeb3Wallet();
      await persistConnectedWalletToServer(res);
    } catch (err) {
      if (err instanceof Error && err.message === 'NO_INJECTED_WALLET') {
        setManualWalletError(null);
        setManualWalletOpen(true);
        return;
      }
      throw err;
    }
  }, [persistConnectedWalletToServer]);

  const handleManualWalletSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setManualWalletError(null);
    const trimmed = manualWalletAddr.trim();
    if (trimmed.length < 16) {
      setManualWalletError('Enter a valid Web3 wallet address (0x... or T...).');
      return;
    }
    setManualWalletBusy(true);
    try {
      await persistConnectedWalletToServer({
        address: trimmed,
        chainId: manualWalletChain,
        chainName: getChainName(manualWalletChain),
        providerName: manualWalletProvider.trim() || 'External Web3 Wallet',
        nativeBalance: 'Linked',
        verified: false,
      });
      setManualWalletOpen(false);
      setManualWalletAddr('');
    } catch (err) {
      setManualWalletError(err instanceof Error ? err.message : 'Unable to link wallet.');
    } finally {
      setManualWalletBusy(false);
    }
  };

  const handleDisconnectWeb3 = useCallback(async () => {
    const addr = connectedWallet?.address || currentUser?.web3WalletAddress || '';
    setConnectedWallet(null);
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (userToken) headers.Authorization = `Bearer ${userToken}`;
    await fetch('/api/wallet/disconnect', {
      method: 'POST',
      headers,
      body: JSON.stringify({ address: addr }),
    }).catch(() => {});
    if (currentUser) {
      setCurrentUser({ ...currentUser, web3WalletAddress: '', web3ChainName: '' });
    }
  }, [connectedWallet, currentUser, userToken]);

  const refreshUserAccount = useCallback(async (tokenOverride?: string) => {
    const token = tokenOverride ?? userToken;
    if (!token) return;
    try {
      const res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        user?: AuthUserProfile;
        orders?: PlanOrder[];
        transactions?: TreasuryTx[];
        supportTickets?: SupportTicket[];
      };
      if (data.user) {
        setCurrentUser(data.user);
        setActivePlanId(data.user.planId);
      }
      if (data.orders) setUserOrders(data.orders);
      if (data.transactions) setUserTransactions(data.transactions);
      if (data.supportTickets) setSupportTickets(data.supportTickets);
    } catch {
      // Ignore network errors on background sync
    }
  }, [userToken]);

  // Real User Plan Purchase (backed by /api/plans/purchase)
  const handlePurchasePlan = async (payload: {
    planId: MembershipPlan['id'];
    amountUsd: number;
    horizonDays: number;
    paymentMethod: PlanOrder['paymentMethod'];
    txReference: string;
  }): Promise<{ ok: boolean; message: string }> => {
    if (!userToken) {
      setAuthContextMsg('Please sign up or sign in to submit a plan subscription.');
      setAuthModalMode('signup');
      setAuthModalOpen(true);
      return { ok: false, message: 'Account sign-in required.' };
    }
    try {
      const res = await fetch('/api/plans/purchase', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        order?: PlanOrder;
        user?: AuthUserProfile;
        error?: string;
      };
      if (!res.ok || !data.order) {
        return { ok: false, message: data.error || 'Plan purchase failed.' };
      }
      setUserOrders((prev) => [data.order!, ...prev]);
      if (data.user) {
        setCurrentUser(data.user);
        setActivePlanId(data.user.planId);
      }
      void refreshUserAccount(userToken);
      return {
        ok: true,
        message:
          data.order.status === 'active'
            ? `${data.order.planName} ($${data.order.amountUsd.toLocaleString('en-US')}) activated immediately from your USDT balance.`
            : `Order ${data.order.id} submitted for ${data.order.planName} ($${data.order.amountUsd.toLocaleString('en-US')}). Pending Admin verification.`,
      };
    } catch {
      return { ok: false, message: 'Network error while submitting plan order.' };
    }
  };

  // Admin API-backed Operations Handlers
  const handleUpdateAssetConfig = (
    symbol: string,
    patch: Partial<Pick<MarketAsset, 'maxLeverage' | 'fundingRate' | 'marketStatus'>>
  ) => {
    setAssets((prev) =>
      prev.map((a) => (a.symbol === symbol ? { ...a, ...patch } : a))
    );
    const details = Object.entries(patch)
      .map(([k, v]) => `${k}=${v}`)
      .join(', ');
    appendAuditLog(
      'Markets',
      `Updated contract risk parameters (${details})`,
      `${symbol}-PERP`,
      patch.marketStatus === 'halted' ? 'critical' : 'info'
    );
  };

  const readAdminError = async (res: Response, fallback: string) => {
    if (res.status === 401) {
      setAdminToken(null);
      setAdminEmail('');
      setAdminActionError(null);
      return;
    }
    try {
      const raw = await res.text();
      const parsed = raw ? (JSON.parse(raw) as { error?: string }) : null;
      setAdminActionError(parsed?.error || `${fallback} (HTTP ${res.status}).`);
    } catch {
      setAdminActionError(`${fallback} (HTTP ${res.status}).`);
    }
  };

  const handleUpdatePlan = async (
    planId: MembershipPlan['id'],
    patch: Partial<MembershipPlan>
  ) => {
    if (!adminToken) return;
    try {
      const res = await fetch(`/api/admin/plans/${planId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        await readAdminError(res, 'Failed to update plan');
        return;
      }
      const data = (await res.json()) as {
        plans?: MembershipPlan[];
        auditLogs?: AdminAuditLog[];
      };
      setAdminActionError(null);
      if (data.plans) setPlans(data.plans);
      if (data.auditLogs) setAuditLogs(data.auditLogs);
    } catch {
      setAdminActionError('Network error while updating membership plan.');
    }
  };

  const handleUpdateVault = async (vaultId: string, patch: Partial<StakingVault>) => {
    if (!adminToken) return;
    try {
      const res = await fetch(`/api/admin/vaults/${vaultId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        await readAdminError(res, 'Failed to update staking vault');
        return;
      }
      const data = (await res.json()) as {
        vaults?: StakingVault[];
        auditLogs?: AdminAuditLog[];
      };
      setAdminActionError(null);
      if (data.vaults) setVaults(data.vaults);
      if (data.auditLogs) setAuditLogs(data.auditLogs);
    } catch {
      setAdminActionError('Network error while updating staking vault.');
    }
  };

  const handleUpdateUser = async (
    userId: string,
    patch: Partial<AdminUser>,
    logAction: string
  ) => {
    if (!adminToken) return;
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ ...patch, logAction }),
      });
      if (!res.ok) {
        await readAdminError(res, 'Failed to update user account');
        return;
      }
      const data = (await res.json()) as {
        user?: AdminUser;
        auditLogs?: AdminAuditLog[];
      };
      setAdminActionError(null);
      if (data.user) {
        setAdminUsers((prev) =>
          prev.map((u) => (u.id === userId ? data.user! : u))
        );
        if (currentUser && currentUser.id === userId) {
          setCurrentUser({
            id: data.user.id,
            uid: data.user.uid,
            name: data.user.name,
            email: data.user.email,
            phone: data.user.phone,
            country: data.user.country,
            planId: data.user.planId,
            kycStatus: data.user.kycStatus,
            profileAvatar: data.user.profileAvatar,
            kycDocType: data.user.kycDocType,
            kycDocNumber: data.user.kycDocNumber,
            kycSelfieImage: data.user.kycSelfieImage,
            kycIdFrontImage: data.user.kycIdFrontImage,
            kycIdBackImage: data.user.kycIdBackImage,
            savedWallets: data.user.savedWallets,
            hasWithdrawPin: data.user.hasWithdrawPin,
            twoFactorEnabled: data.user.twoFactorEnabled,
            web3WalletAddress: data.user.web3WalletAddress,
            web3ChainName: data.user.web3ChainName,
            accountStatus: data.user.accountStatus,
            usdtBalance: data.user.usdtBalance,
            joinedAt: data.user.joinedAt,
          });
        }
      }
      if (data.auditLogs) setAuditLogs(data.auditLogs);
    } catch {
      setAdminActionError('Network error while updating user account.');
    }
  };

  const handleDeleteUser = async (userId: string) => {
    if (!adminToken) return;
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) {
        await readAdminError(res, 'Failed to remove user account');
        return;
      }
      const data = (await res.json()) as { auditLogs?: AdminAuditLog[] };
      setAdminActionError(null);
      setAdminUsers((prev) => prev.filter((u) => u.id !== userId));
      if (currentUser && currentUser.id === userId) {
        setCurrentUser(null);
        setUserToken(null);
        setUserOrders([]);
      }
      if (data.auditLogs) setAuditLogs(data.auditLogs);
    } catch {
      setAdminActionError('Network error while removing user account.');
    }
  };

  const handleProcessPlanOrder = async (
    orderId: string,
    decision: 'active' | 'rejected'
  ) => {
    if (!adminToken) return;
    try {
      const res = await fetch(`/api/admin/plan-orders/${orderId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ decision }),
      });
      if (!res.ok) {
        await readAdminError(res, 'Failed to process plan order');
        return;
      }
      const data = (await res.json()) as {
        order?: PlanOrder;
        users?: AdminUser[];
        treasuryTxs?: TreasuryTx[];
        auditLogs?: AdminAuditLog[];
      };
      setAdminActionError(null);
      if (data.order) {
        setPlanOrders((prev) =>
          prev.map((o) => (o.id === orderId ? data.order! : o))
        );
        setUserOrders((prev) =>
          prev.map((o) => (o.id === orderId ? data.order! : o))
        );
      }
      if (data.users) setAdminUsers(data.users);
      if (data.treasuryTxs) setTreasuryTxs(data.treasuryTxs);
      if (data.auditLogs) setAuditLogs(data.auditLogs);
    } catch {
      setAdminActionError('Network error while processing plan order.');
    }
  };

  const handleProcessTreasuryTx = async (
    txId: string,
    decision: 'approved' | 'rejected'
  ) => {
    if (!adminToken) return;
    try {
      const res = await fetch(`/api/admin/treasury/${txId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ decision }),
      });
      if (!res.ok) {
        await readAdminError(res, 'Failed to process treasury transaction');
        return;
      }
      const data = (await res.json()) as {
        tx?: TreasuryTx;
        users?: AdminUser[];
        planOrders?: PlanOrder[];
        auditLogs?: AdminAuditLog[];
      };
      setAdminActionError(null);
      if (data.tx) {
        setTreasuryTxs((prev) =>
          prev.map((t) => (t.id === txId ? data.tx! : t))
        );
      }
      if (data.users) setAdminUsers(data.users);
      if (data.planOrders) setPlanOrders(data.planOrders);
      if (data.auditLogs) setAuditLogs(data.auditLogs);
    } catch {
      setAdminActionError('Network error while processing treasury transaction.');
    }
  };

  const handleTogglePlatformControl = async (key: keyof PlatformControls) => {
    if (!adminToken) return;
    try {
      const res = await fetch('/api/admin/controls', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ key }),
      });
      if (!res.ok) {
        await readAdminError(res, 'Failed to toggle platform control');
        return;
      }
      const data = (await res.json()) as {
        platformControls?: PlatformControls;
        auditLogs?: AdminAuditLog[];
      };
      setAdminActionError(null);
      if (data.platformControls) setPlatformControls(data.platformControls);
      if (data.auditLogs) setAuditLogs(data.auditLogs);
    } catch {
      setAdminActionError('Network error while toggling platform control.');
    }
  };

  const handleReplySupportTicket = async (
    ticketId: string,
    reply: string,
    status: SupportTicket['status']
  ) => {
    if (!adminToken) return;
    try {
      const res = await fetch(`/api/admin/support/tickets/${ticketId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ reply, status }),
      });
      if (!res.ok) {
        await readAdminError(res, 'Failed to reply to support ticket');
        return;
      }
      const data = (await res.json()) as {
        ticket?: SupportTicket;
        auditLogs?: AdminAuditLog[];
      };
      setAdminActionError(null);
      if (data.ticket) {
        setAdminSupportTickets((prev) =>
          prev.map((t) => (t.id === ticketId ? data.ticket! : t))
        );
        setSupportTickets((prev) =>
          prev.map((t) => (t.id === ticketId ? data.ticket! : t))
        );
      }
      if (data.auditLogs) setAuditLogs(data.auditLogs);
    } catch {
      setAdminActionError('Network error while replying to support ticket.');
    }
  };

  const handleUpdateTelegramUsername = async (username: string) => {
    if (!adminToken) return;
    try {
      const res = await fetch('/api/admin/config', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ telegramUsername: username }),
      });
      if (!res.ok) {
        await readAdminError(res, 'Failed to update Telegram support handle');
        return;
      }
      const data = (await res.json()) as {
        telegramUsername?: string;
        auditLogs?: AdminAuditLog[];
      };
      setAdminActionError(null);
      if (data.telegramUsername) setTelegramUsername(data.telegramUsername);
      if (data.auditLogs) setAuditLogs(data.auditLogs);
    } catch {
      setAdminActionError('Network error while updating Telegram handle.');
    }
  };

  // ==================== /admin ROUTE ====================
  if (pathname.startsWith('/admin')) {
    if (!adminToken) {
      return (
        <AdminLoginPage
          onSuccess={(token, email) => {
            setAdminActionError(null);
            setAdminToken(token);
            setAdminEmail(email);
          }}
          onBackToExchange={() => navigateTo('/', 'markets')}
        />
      );
    }

    return (
      <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-[#1E2329] dark:bg-[#0B0E11] dark:text-[#EAECEF]">
        <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4">
          <AdminPanel
            assets={assets}
            onUpdateAssetConfig={handleUpdateAssetConfig}
            plans={plans}
            onUpdatePlan={handleUpdatePlan}
            vaults={vaults}
            onUpdateVault={handleUpdateVault}
            positions={positions}
            onForceClosePosition={(id) => handleClosePosition(id, true)}
            users={adminUsers}
            onUpdateUser={handleUpdateUser}
            onDeleteUser={handleDeleteUser}
            planOrders={planOrders}
            onProcessPlanOrder={handleProcessPlanOrder}
            treasuryTxs={treasuryTxs}
            onProcessTreasuryTx={handleProcessTreasuryTx}
            web3Wallets={web3Wallets}
            supportTickets={adminSupportTickets}
            telegramUsername={telegramUsername}
            onReplySupportTicket={handleReplySupportTicket}
            onUpdateTelegramUsername={handleUpdateTelegramUsername}
            auditLogs={auditLogs}
            platformControls={platformControls}
            onTogglePlatformControl={handleTogglePlatformControl}
            revenueSeries={INITIAL_DAILY_REVENUE}
            deskUsdtBalance={holdings['USDT'] ?? 0}
            adminEmail={adminEmail}
            adminError={adminActionError}
            onClearAdminError={() => setAdminActionError(null)}
            onRefreshAdminState={() => {
              if (adminToken) void fetchAdminState(adminToken);
            }}
            onAdminLogout={() => {
              setAdminToken(null);
              setAdminEmail('');
              setAdminActionError(null);
            }}
            onBackToExchange={() => navigateTo('/', 'markets')}
          />
        </main>
      </div>
    );
  }

  // ==================== PUBLIC EXCHANGE (/) ====================
  const navItems: {
    id: Exclude<NavTab, 'admin'>;
    label: string;
    icon: typeof BarChart3;
  }[] = [
    { id: 'markets', label: 'Markets', icon: BarChart3 },
    { id: 'futures', label: 'Futures', icon: CandlestickChart },
    { id: 'charts', label: 'Charts', icon: LineChart },
    { id: 'plans', label: 'Plans', icon: Layers },
    { id: 'portfolio', label: 'Portfolio', icon: Wallet },
  ];

  const urlSearchParams =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const vtoken = urlSearchParams?.get('vtoken');
  const oobCode = urlSearchParams?.get('oobCode');
  const actionMode = urlSearchParams?.get('mode');
  const isVerifyEmailRoute =
    pathname === '/verify-email' ||
    Boolean(vtoken) ||
    (Boolean(oobCode) && actionMode === 'verifyEmail');
  const isUnverifiedFirebaseUser = Boolean(
    (firebaseUser && !firebaseUser.emailVerified) ||
      ((pendingVerificationEmail || pendingVerificationToken) && !currentUser)
  );
  const isDashboardActive =
    (activeTab === 'dashboard' || pathname === '/dashboard') &&
    Boolean(currentUser && userToken && currentUser.emailVerified !== false) &&
    !isVerifyEmailRoute;

  const handleSelectPublicTab = (tab: Exclude<NavTab, 'admin'>) => {
    if (pathname === '/verify-email' || pathname === '/dashboard') {
      navigateTo('/', tab);
      return;
    }
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const zone3Label = currentUser && currentUser.emailVerified !== false
    ? `${currentUser.name.split(' ')[0]} · Dashboard`
    : isUnverifiedFirebaseUser
    ? 'Verify Email · Pending'
    : connectedWallet
    ? `${connectedWallet.address.slice(0, 6)}...${connectedWallet.address.slice(-4)}`
    : 'Sign Up / Account';

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-[#1E2329] dark:bg-[#0B0E11] dark:text-[#EAECEF]">
      {/* Strict 3-Zone Top Bar Contract (single row on all screen sizes) */}
      <header className="relative md:sticky md:top-0 z-40 bg-white/95 dark:bg-[#181A20]/95 backdrop-blur-md border-b border-slate-200 dark:border-[#2B3139]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-14 md:h-16 flex items-center justify-between gap-4 md:gap-8">
          {/* Zone 1: Brand Emblem + Wordmark */}
          <button
            type="button"
            onClick={() => navigateTo('/', 'markets')}
            className="font-display text-xl font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 cursor-pointer min-h-[40px] flex items-center gap-2.5"
          >
            <img
              src={BRAND_LOGO_URL}
              alt="CryptoHub emblem"
              referrerPolicy="no-referrer"
              className="w-9 h-9 object-contain shrink-0 drop-shadow-sm"
            />
            <span>
              <span className="text-[#F0B90B]">Crypto</span>Hub
            </span>
          </button>

          {/* Zone 2: Concise single-line text nav links (5 links) */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {navItems.map((item) => {
              const active = !isVerifyEmailRoute && !isDashboardActive && activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectPublicTab(item.id)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 cursor-pointer ${
                    active
                      ? 'text-slate-900 dark:text-[#F0B90B] border-[#F0B90B] font-semibold'
                      : 'text-slate-600 dark:text-[#848E9C] border-transparent hover:text-slate-900 dark:hover:text-[#EAECEF]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => {
                if (currentUser && userToken && currentUser.emailVerified !== false) {
                  navigateTo('/dashboard', 'dashboard');
                  void refreshUserAccount(userToken);
                  return;
                }
                if (isUnverifiedFirebaseUser) {
                  navigateTo('/verify-email');
                  return;
                }
                setAuthContextMsg(null);
                setAuthPrefillEmail(undefined);
                setAuthModalMode('signup');
                setAuthModalOpen(true);
              }}
              className={`px-3.5 sm:px-4 min-h-[40px] rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer max-w-[190px] inline-flex items-center gap-2 ${
                isDashboardActive
                  ? 'bg-[#0ECB81] text-[#0B0E11]'
                  : 'bg-[#F0B90B] hover:bg-[#FCD535] text-[#0B0E11]'
              }`}
            >
              {currentUser?.profileAvatar && (
                <img
                  src={currentUser.profileAvatar}
                  alt={currentUser.name}
                  className="w-5 h-5 rounded-full object-cover border border-[#0B0E11]/30 shrink-0"
                />
              )}
              <span className="truncate">{zone3Label}</span>
            </button>
          </div>
        </div>
      </header>

      {platformControls.maintenanceBanner && (
        <div className="bg-[#F0B90B] text-[#0B0E11] px-4 py-2 text-center text-xs font-semibold">
          Scheduled Custody & Matching Engine Maintenance Window Active — Some outbound settlements may queue.
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-3.5 sm:px-6 lg:px-8 pt-3 sm:pt-4">
        {(activeTab === 'dashboard' || pathname === '/dashboard') &&
        !isDashboardActive &&
        !isVerifyEmailRoute &&
        !isUnverifiedFirebaseUser ? (
          <section className="max-w-lg mx-auto py-12 px-2">
            <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-6 sm:p-8 text-center space-y-4 shadow-xl">
              <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                Verified Account Required
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-[#848E9C] leading-relaxed">
                Sign in with an email-verified CryptoHub account or register a new account to access your dashboard, treasury ledger, and custody controls.
              </p>
              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthPrefillEmail(undefined);
                    setAuthContextMsg('Sign in with your verified email to open your dashboard.');
                    setAuthModalMode('login');
                    setAuthModalOpen(true);
                  }}
                  className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#F0B90B] hover:bg-[#FCD535] text-[#0B0E11] text-xs font-bold cursor-pointer"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthPrefillEmail(undefined);
                    setAuthContextMsg(null);
                    setAuthModalMode('signup');
                    setAuthModalOpen(true);
                  }}
                  className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-[#2B3139] hover:border-[#F0B90B] text-slate-800 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                >
                  Create Account
                </button>
              </div>
            </div>
          </section>
        ) : isVerifyEmailRoute ||
          ((activeTab === 'dashboard' || pathname === '/dashboard') && !isDashboardActive) ? (
          <EmailVerificationPage
            pendingEmail={firebaseUser?.email || pendingVerificationEmail || ''}
            pendingToken={pendingVerificationToken}
            vtoken={vtoken}
            oobCode={oobCode}
            actionMode={actionMode}
            onVerifiedSuccess={(session) => applyVerifiedFirebaseSession(session, true)}
            onOpenSignIn={(emailForLogin) => {
              setAuthPrefillEmail(emailForLogin);
              setAuthContextMsg(
                emailForLogin
                  ? 'Sign in with your verified email and password to access your dashboard.'
                  : 'Sign in with your email and password.'
              );
              setAuthModalMode('login');
              setAuthModalOpen(true);
            }}
            onBackToMarkets={() => navigateTo('/', 'markets')}
            onSignedOut={() => {
              setUserToken(null);
              setCurrentUser(null);
              setPendingVerificationEmail(null);
              setPendingVerificationToken(null);
              if (typeof window !== 'undefined') {
                window.sessionStorage.removeItem('ch_pending_verify_email');
                window.sessionStorage.removeItem('ch_pending_verify_token');
              }
              setAuthPrefillEmail(undefined);
              setAuthModalMode('signup');
              setAuthModalOpen(true);
              navigateTo('/', 'markets');
            }}
          />
        ) : (
          <>
            {!isDashboardActive && activeTab === 'markets' && (
              <MarketsOverview
                assets={assets}
                watchlist={watchlist}
                onToggleWatchlist={handleToggleWatchlist}
                onTradeAsset={handleTradeAsset}
                onGoToPlans={() => handleSelectPublicTab('plans')}
                onGoToCharts={() => handleSelectPublicTab('charts')}
              />
            )}

            {!isDashboardActive && activeTab === 'futures' && (
              <FuturesTerminal
                assets={assets}
                selectedSymbol={selectedSymbol}
                onSelectSymbol={setSelectedSymbol}
                availableUsdt={holdings['USDT'] ?? 0}
                activePlan={activePlan}
                positions={positions}
                openOrders={openOrders}
                history={history}
                onPlaceOrder={handlePlaceOrder}
                onClosePosition={(id) => handleClosePosition(id, false)}
                onCancelOrder={handleCancelOrder}
                onFillOrderNow={handleFillOrderNow}
                futuresMatchingEnabled={platformControls.futuresMatching}
              />
            )}

            {!isDashboardActive && activeTab === 'charts' && (
              <AnalyticsCharts assets={assets} onTradeAsset={handleTradeAsset} />
            )}

            {!isDashboardActive && activeTab === 'plans' && (
              <PlansAndYield
                activePlanId={activePlanId}
                onSelectPlan={setActivePlanId}
                assets={assets}
                holdings={holdings}
                plans={plans}
                vaults={vaults}
                currentUser={currentUser}
                userOrders={userOrders}
                onRequireSignupForPlan={(msg) => {
                  setAuthContextMsg(msg);
                  setAuthModalMode('signup');
                  setAuthModalOpen(true);
                }}
                onPurchasePlan={handlePurchasePlan}
                onStakeVault={handleStakeVault}
              />
            )}

            {!isDashboardActive && activeTab === 'portfolio' && (
              <PortfolioView
                assets={assets}
                holdings={holdings}
                positions={positions}
                activeStakes={activeStakes}
                history={history}
                onExecuteSwap={handleExecuteSwap}
                onUnstake={handleUnstake}
                onTradeAsset={handleTradeAsset}
              />
            )}

            {isDashboardActive && currentUser && userToken && (
              <UserDashboard
                user={currentUser}
                userToken={userToken}
                activePlan={activePlan}
                userOrders={userOrders}
                userTransactions={userTransactions}
                supportTickets={supportTickets}
                btcPrice={assets.find((a) => a.symbol === 'BTC')?.price ?? 96000}
                isDark={isDark}
                connectedWallet={connectedWallet}
                telegramUsername={telegramUsername}
                supportEmail={supportEmail}
                justRegistered={justRegistered}
                onDismissWelcome={() => setJustRegistered(false)}
                onToggleTheme={() => setIsDark((d) => !d)}
                onConnectWeb3={handleConnectWeb3}
                onDisconnectWeb3={handleDisconnectWeb3}
                onUserUpdated={(updated) => {
                  setCurrentUser(updated);
                  setActivePlanId(updated.planId);
                }}
                onRefreshAccount={() => refreshUserAccount(userToken)}
                onTransactionCreated={(tx, updatedUser) => {
                  setUserTransactions((prev) => [tx, ...prev]);
                  if (updatedUser) {
                    setCurrentUser(updatedUser);
                    setActivePlanId(updatedUser.planId);
                  }
                }}
                onTicketCreated={(ticket) => {
                  setSupportTickets((prev) => [ticket, ...prev]);
                }}
                onTicketUpdated={(ticket) => {
                  setSupportTickets((prev) => prev.map((t) => (t.id === ticket.id ? ticket : t)));
                }}
                onNavigateToPlans={() => handleSelectPublicTab('plans')}
                onNavigateToMarkets={() => handleSelectPublicTab('markets')}
                onNavigateToFutures={() => handleSelectPublicTab('futures')}
                onLogout={() => {
                  void signOutFirebaseUser();
                  setUserToken(null);
                  setCurrentUser(null);
                  setPendingVerificationEmail(null);
                  setPendingVerificationToken(null);
                  if (typeof window !== 'undefined') {
                    window.sessionStorage.removeItem('ch_pending_verify_email');
                    window.sessionStorage.removeItem('ch_pending_verify_token');
                  }
                  setUserOrders([]);
                  setUserTransactions([]);
                  setSupportTickets([]);
                  setJustRegistered(false);
                  navigateTo('/', 'markets');
                }}
              />
            )}
          </>
        )}
      </main>

      {/* Professional Institutional Exchange Footer */}
      <footer className="mt-10 border-t border-slate-200 dark:border-[#2B3139] bg-white dark:bg-[#181A20] pb-20 md:pb-0">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-10">
            {/* Brand & Custody Overview */}
            <div className="lg:col-span-4 space-y-4">
              <button
                type="button"
                onClick={() => navigateTo('/', 'markets')}
                className="inline-flex items-center gap-2.5 font-display text-xl font-extrabold tracking-tight text-slate-900 dark:text-white cursor-pointer"
              >
                <img
                  src={BRAND_LOGO_URL}
                  alt="CryptoHub emblem"
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 object-contain shrink-0 drop-shadow-sm"
                />
                <span>
                  <span className="text-[#F0B90B]">Crypto</span>Hub
                </span>
              </button>
              <p className="text-xs sm:text-[13px] text-slate-600 dark:text-[#848E9C] leading-relaxed max-w-sm">
                Global multi-asset cryptocurrency exchange, perpetual futures execution terminal, and structured daily allocation plans built for active and institutional portfolios.
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-slate-500 dark:text-[#848E9C]">
                <span className="font-mono text-slate-800 dark:text-slate-200">
                  {supportEmail}
                </span>
                <span aria-hidden="true">·</span>
                <a
                  href={`https://t.me/${telegramUsername.replace(/^@/, '') || 'cryptohub_support'}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-[#229ED9] hover:underline"
                >
                  <Send className="w-3.5 h-3.5" />
                  Telegram ({telegramUsername})
                </a>
              </div>
            </div>

            {/* Exchange Products */}
            <div className="lg:col-span-2 space-y-3">
              <h3 className="font-display text-xs font-bold tracking-wide text-slate-900 dark:text-white">
                Products
              </h3>
              <ul className="space-y-2 text-xs text-slate-600 dark:text-[#848E9C]">
                {navItems.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectPublicTab(item.id)}
                      className="hover:text-amber-600 dark:hover:text-[#F0B90B] transition-colors cursor-pointer py-0.5"
                    >
                      {item.label === 'Markets'
                        ? 'Spot Markets'
                        : item.label === 'Futures'
                        ? 'Perpetual Futures'
                        : item.label === 'Charts'
                        ? 'Market Analytics'
                        : item.label === 'Plans'
                        ? 'Allocation Plans'
                        : 'Portfolio & Swap'}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* Platform & Services */}
            <div className="lg:col-span-3 space-y-3">
              <h3 className="font-display text-xs font-bold tracking-wide text-slate-900 dark:text-white">
                Services & Desk
              </h3>
              <ul className="space-y-2 text-xs text-slate-600 dark:text-[#848E9C]">
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      if (currentUser && userToken) {
                        setActiveTab('dashboard');
                        void refreshUserAccount(userToken);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                        return;
                      }
                      setAuthContextMsg(null);
                      setAuthModalMode('signup');
                      setAuthModalOpen(true);
                    }}
                    className="hover:text-amber-600 dark:hover:text-[#F0B90B] transition-colors cursor-pointer py-0.5"
                  >
                    {currentUser ? 'Account Dashboard' : 'Register / Client Sign In'}
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setLegalDoc('fees');
                      setLegalModalOpen(true);
                    }}
                    className="hover:text-amber-600 dark:hover:text-[#F0B90B] transition-colors cursor-pointer py-0.5"
                  >
                    Trading Fee Schedule
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleSelectPublicTab('plans')}
                    className="hover:text-amber-600 dark:hover:text-[#F0B90B] transition-colors cursor-pointer py-0.5"
                  >
                    Staking & Yield Vaults
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => handleSelectPublicTab('futures')}
                    className="hover:text-amber-600 dark:hover:text-[#F0B90B] transition-colors cursor-pointer py-0.5"
                  >
                    Margin & PnL Calculator
                  </button>
                </li>
                <li>
                  <a
                    href={`https://t.me/${telegramUsername.replace(/^@/, '') || 'cryptohub_support'}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-[#229ED9] hover:underline font-semibold transition-colors py-0.5"
                  >
                    <Send className="w-3 h-3" />
                    Contact Us on Telegram ({telegramUsername})
                  </a>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => navigateTo('/admin')}
                    className="text-amber-600 dark:text-[#F0B90B] hover:underline font-semibold transition-colors cursor-pointer py-0.5"
                  >
                    Operations Admin Portal
                  </button>
                </li>
              </ul>
            </div>

            {/* Legal & Compliance */}
            <div className="lg:col-span-3 space-y-3">
              <h3 className="font-display text-xs font-bold tracking-wide text-slate-900 dark:text-white">
                Legal & Compliance
              </h3>
              <ul className="space-y-2 text-xs text-slate-600 dark:text-[#848E9C]">
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setLegalDoc('terms');
                      setLegalModalOpen(true);
                    }}
                    className="hover:text-amber-600 dark:hover:text-[#F0B90B] transition-colors cursor-pointer py-0.5"
                  >
                    Terms of Service
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setLegalDoc('privacy');
                      setLegalModalOpen(true);
                    }}
                    className="hover:text-amber-600 dark:hover:text-[#F0B90B] transition-colors cursor-pointer py-0.5"
                  >
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setLegalDoc('risk');
                      setLegalModalOpen(true);
                    }}
                    className="hover:text-amber-600 dark:hover:text-[#F0B90B] transition-colors cursor-pointer py-0.5"
                  >
                    Risk Disclosure
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setLegalDoc('aml');
                      setLegalModalOpen(true);
                    }}
                    className="hover:text-amber-600 dark:hover:text-[#F0B90B] transition-colors cursor-pointer py-0.5"
                  >
                    AML & KYC Standards
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      setLegalDoc('cookies');
                      setLegalModalOpen(true);
                    }}
                    className="hover:text-amber-600 dark:hover:text-[#F0B90B] transition-colors cursor-pointer py-0.5"
                  >
                    Cookie Preferences
                  </button>
                </li>
              </ul>
            </div>
          </div>

          {/* Risk Notice & Copyright Bar */}
          <div className="mt-8 pt-6 border-t border-slate-200 dark:border-[#2B3139] space-y-4">
            <p className="text-[11px] text-slate-500 dark:text-[#848E9C] leading-relaxed">
              Risk Warning: Digital asset prices are volatile and leveraged perpetual contracts carry a substantial risk of rapid capital loss. Evaluate your investment objectives, experience level, and risk tolerance before allocating capital or opening leveraged positions.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-[#848E9C]">
              <span>© 2026 CryptoHub Exchange. All rights reserved.</span>
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setLegalDoc('terms');
                    setLegalModalOpen(true);
                  }}
                  className="hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer py-1"
                >
                  Terms
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => {
                    setLegalDoc('privacy');
                    setLegalModalOpen(true);
                  }}
                  className="hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer py-1"
                >
                  Privacy
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => {
                    setLegalDoc('risk');
                    setLegalModalOpen(true);
                  }}
                  className="hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer py-1"
                >
                  Risk Disclosure
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => {
                    setLegalDoc('cookies');
                    setLegalModalOpen(true);
                  }}
                  className="hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer py-1"
                >
                  Cookies
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => navigateTo('/admin')}
                  className="text-amber-600 dark:text-[#F0B90B] hover:underline font-semibold cursor-pointer py-1"
                >
                  Admin
                </button>
              </div>
            </div>
          </div>
        </div>
      </footer>

      {/* Fixed Thumb-Zone Mobile Bottom Tab Bar (< md screens, <= 8% viewport height) */}
      <nav
        aria-label="Primary Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#181A20]/95 backdrop-blur-md border-t border-slate-200 dark:border-[#2B3139] pb-safe"
      >
        <div className="grid grid-cols-5 items-center h-14">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectPublicTab(item.id)}
                className={`flex flex-col items-center justify-center h-full min-h-[44px] transition-colors cursor-pointer ${
                  active
                    ? 'text-amber-600 dark:text-[#F0B90B]'
                    : 'text-slate-500 dark:text-[#848E9C] hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={active ? 2.25 : 1.75} />
                <span className={`text-[10px] mt-0.5 leading-none whitespace-nowrap ${active ? 'font-bold' : 'font-medium'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      <AuthModal
        open={authModalOpen}
        initialMode={authModalMode}
        prefillEmail={authPrefillEmail}
        onClose={() => setAuthModalOpen(false)}
        user={currentUser}
        userToken={userToken}
        userOrders={userOrders}
        onAuthSuccess={(token, user, orders, transactions, authMode, tickets) => {
          const cameFromPlan = Boolean(authContextMsg);
          setUserToken(token);
          setCurrentUser(user);
          setUserOrders(orders);
          setUserTransactions(transactions ?? []);
          setSupportTickets(tickets ?? []);
          setActivePlanId(user.planId);
          setPendingVerificationEmail(null);
          setPendingVerificationToken(null);
          if (typeof window !== 'undefined') {
            window.sessionStorage.removeItem('ch_pending_verify_email');
            window.sessionStorage.removeItem('ch_pending_verify_token');
          }
          setJustRegistered(authMode === 'signup');
          setAuthContextMsg(null);
          if (!cameFromPlan) {
            navigateTo('/dashboard', 'dashboard');
          }
        }}
        onVerificationPending={(pendingEmail, pendingToken) => {
          setUserToken(null);
          setCurrentUser(null);
          setPendingVerificationEmail(pendingEmail);
          setPendingVerificationToken(pendingToken || null);
          if (typeof window !== 'undefined') {
            if (pendingEmail) {
              window.sessionStorage.setItem('ch_pending_verify_email', pendingEmail);
            }
            if (pendingToken) {
              window.sessionStorage.setItem('ch_pending_verify_token', pendingToken);
            }
          }
          setAuthContextMsg(null);
          navigateTo('/verify-email');
        }}
        onUserUpdated={(user) => {
          setCurrentUser(user);
          setActivePlanId(user.planId);
        }}
        onLogout={() => {
          void signOutFirebaseUser();
          setUserToken(null);
          setCurrentUser(null);
          setPendingVerificationEmail(null);
          setPendingVerificationToken(null);
          if (typeof window !== 'undefined') {
            window.sessionStorage.removeItem('ch_pending_verify_email');
            window.sessionStorage.removeItem('ch_pending_verify_token');
          }
          setUserOrders([]);
          setUserTransactions([]);
          setSupportTickets([]);
          setJustRegistered(false);
          navigateTo('/', 'markets');
        }}
        connectedWallet={connectedWallet}
        onConnectWeb3={handleConnectWeb3}
        onDisconnectWeb3={handleDisconnectWeb3}
        btcPrice={assets.find((a) => a.symbol === 'BTC')?.price ?? 96000}
        activePlan={activePlan}
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
        pendingContextMessage={authContextMsg}
      />

      <OfferNoticeModal
        open={offerModalOpen && !pathname.startsWith('/admin') && !isVerifyEmailRoute}
        onClose={() => setOfferModalOpen(false)}
        onClaimOffer={() => {
          setOfferModalOpen(false);
          handleSelectPublicTab('plans');
        }}
      />

      {manualWalletOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#F0B90B]" />
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Connect Web3 Wallet
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setManualWalletOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-[#848E9C]">
              No browser wallet extension (MetaMask/Trust) was detected in this browser. Link your Web3 address directly to sync custody visibility with Operations.
            </p>
            <form onSubmit={handleManualWalletSubmit} className="space-y-3">
              <div>
                <label className="block text-xs text-slate-500 dark:text-[#848E9C] mb-1">
                  Wallet Provider / App
                </label>
                <input
                  type="text"
                  value={manualWalletProvider}
                  onChange={(e) => setManualWalletProvider(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-[#848E9C] mb-1">
                  Network / Chain
                </label>
                <select
                  value={manualWalletChain}
                  onChange={(e) => setManualWalletChain(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] text-xs text-slate-900 dark:text-white"
                >
                  <option value="0x1">Ethereum Mainnet (ERC-20)</option>
                  <option value="0x38">BNB Smart Chain (BEP-20)</option>
                  <option value="0x89">Polygon Mainnet</option>
                  <option value="0xa4b1">Arbitrum One</option>
                  <option value="0xtron">TRON Network (TRC-20)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-[#848E9C] mb-1">
                  Public Wallet Address
                </label>
                <input
                  type="text"
                  required
                  value={manualWalletAddr}
                  onChange={(e) => setManualWalletAddr(e.target.value)}
                  placeholder="0x... or T..."
                  className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-xs text-slate-900 dark:text-white"
                />
              </div>
              {manualWalletError && (
                <div className="text-xs text-rose-500">{manualWalletError}</div>
              )}
              <button
                type="submit"
                disabled={manualWalletBusy}
                className="w-full min-h-[42px] py-2 rounded-lg bg-[#F0B90B] hover:bg-[#FCD535] text-[#0B0E11] text-xs font-bold cursor-pointer"
              >
                {manualWalletBusy ? 'Linking Wallet...' : 'Link Web3 Wallet'}
              </button>
            </form>
          </div>
        </div>
      )}

      <LegalModal
        open={legalModalOpen}
        activeDoc={legalDoc}
        onSelectDoc={setLegalDoc}
        onClose={() => setLegalModalOpen(false)}
      />
    </div>
  );
}
