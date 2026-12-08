import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BadgeCheck,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FileCheck2,
  FileText,
  Globe,
  Headphones,
  KeyRound,
  Layers,
  Lock,
  LogOut,
  Mail,
  MessageSquare,
  Moon,
  Phone,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { COUNTRIES } from '../data/countries';
import { OFFICIAL_PAYMENT_WALLETS } from '../data/paymentWallets';
import {
  AuthUserProfile,
  ConnectedWeb3Wallet,
  MembershipPlan,
  PlanOrder,
  SupportTicket,
  TreasuryTx,
} from '../types/crypto';
import {
  downloadAccountStatementPdf,
  filterTransactionsByRange,
  StatementDateRange,
  StatementPeriodPreset,
  toDatetimeLocalValue,
} from '../utils/pdfStatements';
import { compressImageFileToDataUrl } from '../utils/web3Wallet';
import { mapFirebaseAuthError, syncFirebasePasswordChange } from '../firebase';
import { CoinIcon } from './CoinIcon';

type DashboardSection = 'overview' | 'wallet' | 'plans' | 'profile' | 'support';

interface UserDashboardProps {
  user: AuthUserProfile;
  userToken: string;
  activePlan: MembershipPlan;
  userOrders: PlanOrder[];
  userTransactions: TreasuryTx[];
  supportTickets: SupportTicket[];
  btcPrice: number;
  isDark: boolean;
  connectedWallet: ConnectedWeb3Wallet | null;
  telegramUsername: string;
  supportEmail: string;
  justRegistered?: boolean;
  onDismissWelcome?: () => void;
  onToggleTheme: () => void;
  onConnectWeb3: () => Promise<void>;
  onDisconnectWeb3: () => Promise<void>;
  onUserUpdated: (user: AuthUserProfile) => void;
  onRefreshAccount: () => Promise<void>;
  onTransactionCreated: (tx: TreasuryTx, updatedUser?: AuthUserProfile) => void;
  onTicketCreated: (ticket: SupportTicket) => void;
  onTicketUpdated: (ticket: SupportTicket) => void;
  onNavigateToPlans: () => void;
  onNavigateToMarkets: () => void;
  onNavigateToFutures: () => void;
  onLogout: () => void;
}

const KYC_DOC_TYPES = ['National ID Card', 'Passport', 'Driver License'];

export function UserDashboard({
  user,
  userToken,
  activePlan,
  userOrders,
  userTransactions,
  supportTickets,
  btcPrice,
  isDark,
  connectedWallet,
  telegramUsername,
  supportEmail,
  justRegistered = false,
  onDismissWelcome,
  onToggleTheme,
  onConnectWeb3,
  onDisconnectWeb3,
  onUserUpdated,
  onRefreshAccount,
  onTransactionCreated,
  onTicketCreated,
  onTicketUpdated,
  onNavigateToPlans,
  onNavigateToMarkets,
  onNavigateToFutures,
  onLogout,
}: UserDashboardProps) {
  const [section, setSection] = useState<DashboardSection>('overview');
  const [refreshing, setRefreshing] = useState(false);
  const [copiedUid, setCopiedUid] = useState(false);
  const [walletConnectBusy, setWalletConnectBusy] = useState(false);

  // Deposit state
  const [walletActionTab, setWalletActionTab] = useState<'deposit' | 'withdraw'>('deposit');
  const [depositAsset, setDepositAsset] = useState<'USDT' | 'BTC'>('USDT');
  const [depositAmount, setDepositAmount] = useState('1000');
  const [depositHash, setDepositHash] = useState('');
  const [depositSubmitting, setDepositSubmitting] = useState(false);
  const [depositNotice, setDepositNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedWallet, setCopiedWallet] = useState(false);

  // Saved personal wallet addresses state
  const [savedTrc20, setSavedTrc20] = useState(user.savedWallets?.usdtTrc20 || '');
  const [savedBtc, setSavedBtc] = useState(user.savedWallets?.btcAddress || '');
  const [savedErc20, setSavedErc20] = useState(user.savedWallets?.usdtErc20 || '');
  const [walletsSaving, setWalletsSaving] = useState(false);
  const [walletsNotice, setWalletsNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // Withdraw state
  const [withdrawAsset, setWithdrawAsset] = useState<'USDT' | 'BTC'>('USDT');
  const [withdrawAmountUsd, setWithdrawAmountUsd] = useState('100');
  const [withdrawAddress, setWithdrawAddress] = useState(user.savedWallets?.usdtTrc20 || '');
  const [withdrawPinInput, setWithdrawPinInput] = useState('');
  const [withdrawSubmitting, setWithdrawSubmitting] = useState(false);
  const [withdrawNotice, setWithdrawNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // Profile Picture & KYC state
  const [profileAvatar, setProfileAvatar] = useState(user.profileAvatar || '');
  const [avatarSaving, setAvatarSaving] = useState(false);
  const [profileName, setProfileName] = useState(user.name);
  const [profilePhone, setProfilePhone] = useState(user.phone);
  const [profileCountry, setProfileCountry] = useState(
    COUNTRIES.includes(user.country) ? user.country : COUNTRIES[0]
  );
  const [kycDocType, setKycDocType] = useState(user.kycDocType || 'National ID Card');
  const [kycDocNumber, setKycDocNumber] = useState(user.kycDocNumber || '');
  const [kycSelfieImage, setKycSelfieImage] = useState(user.kycSelfieImage || '');
  const [kycIdFrontImage, setKycIdFrontImage] = useState(user.kycIdFrontImage || '');
  const [kycIdBackImage, setKycIdBackImage] = useState(user.kycIdBackImage || '');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileNotice, setProfileNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // Statement Date & Time Period filter state
  const [periodPreset, setPeriodPreset] = useState<StatementPeriodPreset>('all');
  const [customStartLocal, setCustomStartLocal] = useState<string>('');
  const [customEndLocal, setCustomEndLocal] = useState<string>('');

  // Withdrawal PIN state
  const [pinAccountPassword, setPinAccountPassword] = useState('');
  const [newWithdrawPin, setNewWithdrawPin] = useState('');
  const [confirmWithdrawPin, setConfirmWithdrawPin] = useState('');
  const [pinSaving, setPinSaving] = useState(false);
  const [pinNotice, setPinNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // Support ticket state
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketCategory, setTicketCategory] =
    useState<SupportTicket['category']>('Deposit / Withdrawal');
  const [ticketMessage, setTicketMessage] = useState('');
  const [ticketSubmitting, setTicketSubmitting] = useState(false);
  const [ticketNotice, setTicketNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [selectedTicketId, setSelectedTicketId] = useState<string>(supportTickets[0]?.id ?? '');
  const [ticketReplyText, setTicketReplyText] = useState('');
  const [ticketReplying, setTicketReplying] = useState(false);

  useEffect(() => {
    setProfileAvatar(user.profileAvatar || '');
    setProfileName(user.name);
    setProfilePhone(user.phone);
    setProfileCountry(COUNTRIES.includes(user.country) ? user.country : COUNTRIES[0]);
    if (user.kycDocType) setKycDocType(user.kycDocType);
    if (user.kycDocNumber) setKycDocNumber(user.kycDocNumber);
    if (user.kycSelfieImage) setKycSelfieImage(user.kycSelfieImage);
    if (user.kycIdFrontImage) setKycIdFrontImage(user.kycIdFrontImage);
    if (user.kycIdBackImage) setKycIdBackImage(user.kycIdBackImage);
    setSavedTrc20(user.savedWallets?.usdtTrc20 || '');
    setSavedBtc(user.savedWallets?.btcAddress || '');
    setSavedErc20(user.savedWallets?.usdtErc20 || '');
  }, [user]);

  useEffect(() => {
    const autoAddr =
      withdrawAsset === 'BTC'
        ? user.savedWallets?.btcAddress || ''
        : user.savedWallets?.usdtTrc20 || '';
    if (autoAddr) {
      setWithdrawAddress(autoAddr);
    }
  }, [withdrawAsset, user.savedWallets]);

  useEffect(() => {
    if (!selectedTicketId && supportTickets[0]) {
      setSelectedTicketId(supportTickets[0].id);
    }
  }, [supportTickets, selectedTicketId]);

  const stopLiveCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const startLiveCamera = async () => {
    setCameraError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Live camera not available in this browser. Please upload a selfie photo below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      }, 60);
    } catch {
      setCameraError('Camera permission was blocked or unavailable. Use the selfie upload option below.');
    }
  };

  const captureLiveSelfie = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const targetW = Math.min(720, video.videoWidth);
    const scale = targetW / video.videoWidth;
    const targetH = Math.round(video.videoHeight * scale);
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(video, 0, 0, targetW, targetH);
      setKycSelfieImage(canvas.toDataURL('image/jpeg', 0.8));
    }
    stopLiveCamera();
  };

  const handleImagePick = async (
    file: File | undefined,
    setter: (dataUrl: string) => void
  ) => {
    if (!file) return;
    try {
      const compressed = await compressImageFileToDataUrl(file, 960, 0.78);
      setter(compressed);
    } catch (err) {
      setProfileNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to process selected image.',
      });
    }
  };

  const persistProfileAvatar = async (nextAvatar: string) => {
    setAvatarSaving(true);
    try {
      const res = await fetch('/api/user/profile', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify({ profileAvatar: nextAvatar }),
      });
      const raw = await res.text();
      const data = raw ? (JSON.parse(raw) as { user?: AuthUserProfile; error?: string }) : {};
      if (!res.ok || !data.user) {
        setProfileNotice({
          ok: false,
          text: data.error || 'Unable to update profile picture.',
        });
        return;
      }
      setProfileAvatar(data.user.profileAvatar || '');
      onUserUpdated(data.user);
      setProfileNotice({
        ok: true,
        text: nextAvatar ? 'Profile picture updated.' : 'Profile picture removed.',
      });
    } catch {
      setProfileNotice({ ok: false, text: 'Unable to reach server to save profile picture.' });
    } finally {
      setAvatarSaving(false);
    }
  };

  const handleAvatarFileSelected = async (file: File | undefined) => {
    if (!file) return;
    try {
      const compressed = await compressImageFileToDataUrl(file, 480, 0.82);
      setProfileAvatar(compressed);
      await persistProfileAvatar(compressed);
    } catch (err) {
      setProfileNotice({
        ok: false,
        text: err instanceof Error ? err.message : 'Unable to process profile image.',
      });
    }
  };

  const handleSelectPeriodPreset = (preset: Exclude<StatementPeriodPreset, 'custom'>) => {
    setPeriodPreset(preset);
    if (preset === 'all') {
      setCustomStartLocal('');
      setCustomEndLocal('');
      return;
    }
    const daysMap: Record<'1d' | '2d' | '3d' | '7d' | '30d', number> = {
      '1d': 1,
      '2d': 2,
      '3d': 3,
      '7d': 7,
      '30d': 30,
    };
    const endMs = Date.now();
    const startMs = endMs - daysMap[preset] * 24 * 60 * 60 * 1000;
    setCustomStartLocal(toDatetimeLocalValue(startMs));
    setCustomEndLocal(toDatetimeLocalValue(endMs));
  };

  const statementDateRange: StatementDateRange = useMemo(() => {
    if (periodPreset === 'all') {
      return { preset: 'all', startMs: null, endMs: null };
    }
    const parsedStart = customStartLocal ? Date.parse(customStartLocal) : NaN;
    const parsedEnd = customEndLocal ? Date.parse(customEndLocal) : NaN;
    return {
      preset: periodPreset,
      startMs: Number.isFinite(parsedStart) ? parsedStart : null,
      endMs: Number.isFinite(parsedEnd) ? parsedEnd : null,
    };
  }, [periodPreset, customStartLocal, customEndLocal]);

  const filteredLedgerTxs = useMemo(
    () => filterTransactionsByRange(userTransactions, statementDateRange),
    [userTransactions, statementDateRange]
  );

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
    const hasKycPhotos = Boolean(kycSelfieImage && kycIdFrontImage && kycIdBackImage);
    const kycSubmitted = Boolean(
      (user.kycDocNumber && user.kycDocNumber.trim().length > 0) ||
        (user.kycSelfieImage && user.kycIdFrontImage && user.kycIdBackImage)
    );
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
      hasKycPhotos,
      kycSubmitted,
      kycDone,
      fundingDone,
      completionPct,
      dailyWithdrawLimitUsd,
    };
  }, [user, userOrders, userTransactions, kycSelfieImage, kycIdFrontImage, kycIdBackImage]);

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
    OFFICIAL_PAYMENT_WALLETS.find((w) => w.assetSymbol === depositAsset) ??
    OFFICIAL_PAYMENT_WALLETS[0];

  const telegramClean = telegramUsername.replace(/^@/, '') || 'cryptohub_support';
  const telegramUrl = `https://t.me/${telegramClean}`;

  const selectedTicket = useMemo(
    () => supportTickets.find((t) => t.id === selectedTicketId) ?? supportTickets[0] ?? null,
    [supportTickets, selectedTicketId]
  );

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

  const handleSaveWallets = async (e: React.FormEvent) => {
    e.preventDefault();
    setWalletsNotice(null);
    setWalletsSaving(true);
    try {
      const res = await fetch('/api/user/wallets', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify({
          usdtTrc20: savedTrc20,
          btcAddress: savedBtc,
          usdtErc20: savedErc20,
        }),
      });
      const raw = await res.text();
      const data = raw ? (JSON.parse(raw) as { user?: AuthUserProfile; error?: string }) : {};
      if (!res.ok || !data.user) {
        setWalletsNotice({ ok: false, text: data.error || 'Could not save wallet settings.' });
        return;
      }
      onUserUpdated(data.user);
      setWalletsNotice({
        ok: true,
        text: 'Personal deposit/withdrawal wallet addresses saved. Withdrawals will auto-fill from these settings.',
      });
    } catch {
      setWalletsNotice({ ok: false, text: 'Unable to reach server.' });
    } finally {
      setWalletsSaving(false);
    }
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
        text: `${depositAsset} deposit (${data.tx.id}) submitted for manual verification. Balance credits within 24 hours maximum.`,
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
    if (!user.hasWithdrawPin) {
      setWithdrawNotice({
        ok: false,
        text: 'Please set your 4-6 digit Withdrawal Security PIN in Profile & Security first.',
      });
      return;
    }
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
          withdrawPin: withdrawPinInput,
        }),
      });
      const raw = await res.text();
      const data = raw
        ? (JSON.parse(raw) as { tx?: TreasuryTx; user?: AuthUserProfile; error?: string })
        : {};
      if (!res.ok || !data.tx) {
        setWithdrawNotice({
          ok: false,
          text: data.error || 'Failed to submit withdrawal request.',
        });
        return;
      }
      setWithdrawPinInput('');
      onTransactionCreated(data.tx, data.user);
      setWithdrawNotice({
        ok: true,
        text: `Withdrawal request (${data.tx.id}) verified via PIN & queued for dispatch (max 24 hours approval window).`,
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
          profileAvatar,
          kycDocType,
          kycDocNumber,
          kycSelfieImage,
          kycIdFrontImage,
          kycIdBackImage,
        }),
      });
      const raw = await res.text();
      const data = raw ? (JSON.parse(raw) as { user?: AuthUserProfile; error?: string }) : {};
      if (!res.ok || !data.user) {
        setProfileNotice({ ok: false, text: data.error || 'Unable to save profile.' });
        return;
      }
      onUserUpdated(data.user);
      setProfileNotice({
        ok: true,
        text: 'Profile picture, personal details, live selfie, and ID Front & Back documents saved.',
      });
    } catch {
      setProfileNotice({ ok: false, text: 'Unable to reach server. Please try again.' });
    } finally {
      setProfileSaving(false);
    }
  };

  const handleWithdrawPinSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinNotice(null);
    if (!/^\d{4,6}$/.test(newWithdrawPin)) {
      setPinNotice({ ok: false, text: 'Withdrawal PIN must be 4 to 6 numeric digits.' });
      return;
    }
    if (newWithdrawPin !== confirmWithdrawPin) {
      setPinNotice({ ok: false, text: 'PIN confirmation does not match.' });
      return;
    }
    setPinSaving(true);
    try {
      const res = await fetch('/api/user/withdraw-pin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify({
          pin: newWithdrawPin,
          currentPassword: pinAccountPassword,
        }),
      });
      const raw = await res.text();
      const data = raw ? (JSON.parse(raw) as { user?: AuthUserProfile; error?: string }) : {};
      if (!res.ok) {
        setPinNotice({ ok: false, text: data.error || 'Could not update Withdrawal PIN.' });
        return;
      }
      if (data.user) onUserUpdated(data.user);
      setPinAccountPassword('');
      setNewWithdrawPin('');
      setConfirmWithdrawPin('');
      setPinNotice({
        ok: true,
        text: 'Withdrawal Security PIN saved. It will be required on every withdrawal.',
      });
    } catch {
      setPinNotice({ ok: false, text: 'Unable to reach server.' });
    } finally {
      setPinSaving(false);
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
      await syncFirebasePasswordChange(currentPassword, newPassword);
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
    } catch (err) {
      const msg =
        err instanceof Error && 'code' in err
          ? mapFirebaseAuthError(err)
          : 'Unable to update password. Please verify your current password and try again.';
      setPasswordNotice({ ok: false, text: msg });
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleCreateSupportTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setTicketNotice(null);
    setTicketSubmitting(true);
    try {
      const res = await fetch('/api/support/tickets', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify({
          subject: ticketSubject,
          category: ticketCategory,
          message: ticketMessage,
        }),
      });
      const raw = await res.text();
      const data = raw
        ? (JSON.parse(raw) as { ticket?: SupportTicket; emailedSupport?: boolean; error?: string })
        : {};
      if (!res.ok || !data.ticket) {
        setTicketNotice({ ok: false, text: data.error || 'Unable to submit support ticket.' });
        return;
      }
      onTicketCreated(data.ticket);
      setSelectedTicketId(data.ticket.id);
      setTicketSubject('');
      setTicketMessage('');
      setTicketNotice({
        ok: true,
        text: `Support Ticket ${data.ticket.ticketNumber} created. Our team will respond within 24 hours maximum.`,
      });
    } catch {
      setTicketNotice({ ok: false, text: 'Unable to reach support server.' });
    } finally {
      setTicketSubmitting(false);
    }
  };

  const handleTicketReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !ticketReplyText.trim()) return;
    setTicketReplying(true);
    try {
      const res = await fetch(`/api/support/tickets/${selectedTicket.id}/reply`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${userToken}`,
        },
        body: JSON.stringify({ message: ticketReplyText.trim() }),
      });
      const raw = await res.text();
      const data = raw ? (JSON.parse(raw) as { ticket?: SupportTicket }) : {};
      if (res.ok && data.ticket) {
        onTicketUpdated(data.ticket);
        setTicketReplyText('');
      }
    } finally {
      setTicketReplying(false);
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
    { id: 'profile', label: 'Profile, KYC & PIN', icon: ShieldCheck },
    {
      id: 'support',
      label: 'Support & Tickets',
      icon: Headphones,
      count: supportTickets.filter((t) => t.status !== 'resolved').length || undefined,
    },
  ];

  return (
    <div className="space-y-6 pb-14 pt-2 sm:pt-4">
      {/* Post-Signup Welcome Banner */}
      {justRegistered && (
        <div className="rounded-2xl bg-gradient-to-r from-[#F0B90B]/15 via-[#F0B90B]/8 to-emerald-500/10 border border-[#F0B90B]/40 px-4 sm:px-6 py-4 flex items-start justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <BadgeCheck className="w-4 h-4 text-[#F0B90B] shrink-0" />
              <span>
                Welcome to CryptoHub, {user.name.split(' ')[0]} — Unique UID {user.uid} is active
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-[#848E9C]">
              Upload your live face selfie + ID card front &amp; back, configure your Withdrawal PIN, and save your wallet addresses in Deposit &amp; Withdraw.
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
            <div className="relative shrink-0 group">
              {profileAvatar || kycSelfieImage ? (
                <img
                  src={profileAvatar || kycSelfieImage}
                  alt={user.name}
                  className="w-16 h-16 sm:w-18 sm:h-18 rounded-2xl object-cover border-2 border-[#F0B90B]/50 shadow-sm"
                />
              ) : (
                <div className="w-16 h-16 sm:w-18 sm:h-18 rounded-2xl bg-gradient-to-br from-[#F0B90B] to-[#D9A200] text-[#0B0E11] font-display text-xl sm:text-2xl font-extrabold flex items-center justify-center shadow-sm">
                  {initials}
                </div>
              )}
              <label
                title={avatarSaving ? 'Uploading profile picture...' : 'Change Profile Picture'}
                className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-lg border-2 border-white dark:border-[#181A20] bg-[#F0B90B] hover:bg-[#FCD535] text-[#0B0E11] flex items-center justify-center shadow cursor-pointer transition-transform active:scale-95"
              >
                <Camera className={`w-3.5 h-3.5 ${avatarSaving ? 'animate-pulse' : ''}`} />
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    void handleAvatarFileSelected(e.target.files?.[0]);
                    e.currentTarget.value = '';
                  }}
                />
              </label>
              <span
                title={user.kycStatus === 'verified' ? 'KYC Verified' : 'KYC Pending'}
                className={`absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full border-2 border-white dark:border-[#181A20] flex items-center justify-center ${
                  user.kycStatus === 'verified'
                    ? 'bg-[#0ECB81] text-[#0B0E11]'
                    : 'bg-slate-800 text-[#F0B90B]'
                }`}
              >
                {user.kycStatus === 'verified' ? (
                  <ShieldCheck className="w-3 h-3" />
                ) : (
                  <Clock className="w-3 h-3" />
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
                <span className="text-[11px] font-semibold text-emerald-600 dark:text-[#0ECB81]">
                  · 2FA Active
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
              onClick={() => setSection('support')}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-[#2B3139] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#F0B90B] whitespace-nowrap cursor-pointer"
            >
              <Headphones className="w-3.5 h-3.5" />
              Support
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
              <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                      Account Readiness &amp; Compliance
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-[#848E9C]">
                      Upload your live face selfie + ID front/back, set your Withdrawal PIN, and fund via USDT or BTC.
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
                        1. 2FA Account Active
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
                        2. Live Selfie &amp; ID KYC
                      </div>
                      <div className="text-[11px] text-amber-600 dark:text-[#F0B90B] mt-0.5">
                        {user.kycStatus === 'verified'
                          ? 'Verified · Full limits unlocked'
                          : metrics.hasKycPhotos
                          ? 'Selfie + ID uploaded · Pending review'
                          : 'Capture Selfie & ID Front/Back →'}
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
                        3. Wallet, PIN &amp; Funding
                      </div>
                      <div className="text-[11px] text-amber-600 dark:text-[#F0B90B] mt-0.5">
                        {metrics.fundingDone
                          ? `${userOrders.length} plan · ${userTransactions.length} transfer`
                          : 'Deposit TRC-20 / BTC (Max 24h) →'}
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

              {/* 4-Column Financial KPI Strip */}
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
                  <div className="text-xs text-slate-500 dark:text-[#848E9C]">Withdrawal Security</div>
                  <div className="mt-1.5 font-mono text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                    {user.hasWithdrawPin ? 'PIN Active' : 'PIN Not Set'}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500 dark:text-[#848E9C]">
                    Limit ${metrics.dailyWithdrawLimitUsd.toLocaleString('en-US')}/day
                  </div>
                </div>
              </div>

              {/* Client Profile Snapshot & Security Posture */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      Trader Profile &amp; Tier Privileges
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
                      <dt className="text-slate-500 dark:text-[#848E9C]">Unique UID</dt>
                      <dd className="font-mono font-semibold text-slate-900 dark:text-white">{user.uid}</dd>
                    </div>
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <dt className="text-slate-500 dark:text-[#848E9C]">Full Legal Name</dt>
                      <dd className="font-semibold text-slate-900 dark:text-white text-right truncate">{user.name}</dd>
                    </div>
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <dt className="text-slate-500 dark:text-[#848E9C]">Country</dt>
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
                      <dt className="text-slate-500 dark:text-[#848E9C]">Deposit / Withdraw SLA</dt>
                      <dd className="font-mono text-amber-600 dark:text-[#F0B90B] text-right">
                        Up to 24h Max
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      Security &amp; Compliance Posture
                    </h2>
                    <button
                      type="button"
                      onClick={() => setSection('profile')}
                      className="text-xs font-semibold text-amber-600 dark:text-[#F0B90B] hover:underline cursor-pointer"
                    >
                      Security &amp; PIN
                    </button>
                  </div>

                  <dl className="divide-y divide-slate-200/70 dark:divide-[#2B3139] text-xs">
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <dt className="text-slate-500 dark:text-[#848E9C]">Email 2FA</dt>
                      <dd className="font-semibold text-emerald-600 dark:text-[#0ECB81]">Enabled</dd>
                    </div>
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <dt className="text-slate-500 dark:text-[#848E9C]">Withdrawal PIN</dt>
                      <dd
                        className={`font-semibold ${
                          user.hasWithdrawPin
                            ? 'text-emerald-600 dark:text-[#0ECB81]'
                            : 'text-amber-600 dark:text-[#F0B90B]'
                        }`}
                      >
                        {user.hasWithdrawPin ? 'Configured' : 'Setup Required'}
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
                      <dt className="text-slate-500 dark:text-[#848E9C]">Web3 Wallet</dt>
                      <dd className="font-mono text-slate-800 dark:text-slate-200 truncate max-w-[190px]">
                        {connectedWallet
                          ? `${connectedWallet.address.slice(0, 6)}...${connectedWallet.address.slice(-4)}`
                          : user.web3WalletAddress
                          ? `${user.web3WalletAddress.slice(0, 6)}...${user.web3WalletAddress.slice(-4)}`
                          : 'Not connected'}
                      </dd>
                    </div>
                    <div className="py-2.5 flex items-center justify-between gap-3">
                      <dt className="text-slate-500 dark:text-[#848E9C]">Statements</dt>
                      <dd>
                        <button
                          type="button"
                          onClick={() =>
                            downloadAccountStatementPdf({
                              kind: 'full',
                              user,
                              activePlan,
                              orders: userOrders,
                              transactions: userTransactions,
                              dateRange: statementDateRange,
                            })
                          }
                          className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-[#F0B90B] hover:underline cursor-pointer"
                        >
                          <Download className="w-3 h-3" />
                          Download Ledger PDF
                        </button>
                      </dd>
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
                      <p>
                        No active allocation plans yet. Allocate $10,000+ to unlock 20% cashback free ($2,000 bonus).
                      </p>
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
                              {ord.cashbackBonusUsd ? ` · +$${ord.cashbackBonusUsd} cashback` : ''}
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
                      <p>No deposits or withdrawals recorded yet. Strictly cryptocurrency deposits &amp; withdrawals (24h max manual review).</p>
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

          {/* WALLET (DEPOSIT, WITHDRAW, SAVED ADDRESSES & PDF STATEMENTS) */}
          {section === 'wallet' && (
            <div className="space-y-6">
              {/* Manual 24h SLA Notice */}
              <div className="rounded-xl bg-[#F0B90B]/10 border border-[#F0B90B]/35 px-4 py-3 flex items-start gap-3 text-xs">
                <Clock className="w-4 h-4 text-[#F0B90B] shrink-0 mt-0.5" />
                <div className="text-slate-700 dark:text-slate-200">
                  <span className="font-bold text-slate-900 dark:text-white">
                    24-Hour Maximum Verification SLA:
                  </span>{' '}
                  All cryptocurrency deposits and outbound withdrawals are manually audited by the CryptoHub Compliance Desk and processed within <strong>24 hours maximum</strong>. Wire / bank transfers are disabled.
                </div>
              </div>

              <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                      Custody Wallet &amp; Transfers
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
                      {(depositAsset === 'USDT' ? user.savedWallets?.usdtTrc20 : user.savedWallets?.btcAddress) && (
                        <div className="text-[11px] text-emerald-600 dark:text-[#0ECB81] font-mono pt-1">
                          Your Saved Origin Address:{' '}
                          {depositAsset === 'USDT'
                            ? user.savedWallets?.usdtTrc20
                            : user.savedWallets?.btcAddress}
                        </div>
                      )}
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
                    {!user.hasWithdrawPin && (
                      <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-600 dark:text-[#F6465D]">
                        <span>Set your 4–6 digit Withdrawal Security PIN before requesting any withdrawal.</span>
                        <button
                          type="button"
                          onClick={() => setSection('profile')}
                          className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
                        >
                          Set PIN Now
                        </button>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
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
                      <div>
                        <label className="block text-xs text-slate-500 dark:text-[#848E9C] mb-1.5">
                          Withdrawal PIN (4–6 digits)
                        </label>
                        <input
                          type="password"
                          inputMode="numeric"
                          pattern="\d{4,6}"
                          maxLength={6}
                          required
                          value={withdrawPinInput}
                          onChange={(e) => setWithdrawPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="••••"
                          className="w-full min-h-[44px] px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono tracking-widest text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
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
                      {withdrawSubmitting ? 'Verifying PIN & Submitting...' : 'Request Withdrawal (Max 24h SLA)'}
                    </button>
                  </form>
                )}
              </div>

              {/* Saved Personal Wallet Settings */}
              <form
                onSubmit={handleSaveWallets}
                className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-5 sm:p-6 space-y-4"
              >
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    Saved Personal Wallet Settings
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-[#848E9C] mt-0.5">
                    Save your personal payout &amp; origin wallet addresses once so you don&apos;t have to enter them repeatedly on every deposit or withdrawal.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-xs text-slate-500 dark:text-[#848E9C] mb-1.5">
                      Personal USDT (TRC-20) Address
                    </label>
                    <input
                      type="text"
                      value={savedTrc20}
                      onChange={(e) => setSavedTrc20(e.target.value)}
                      placeholder="T..."
                      className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 dark:text-[#848E9C] mb-1.5">
                      Personal Bitcoin (BTC) Address
                    </label>
                    <input
                      type="text"
                      value={savedBtc}
                      onChange={(e) => setSavedBtc(e.target.value)}
                      placeholder="bc1q..."
                      className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-500 dark:text-[#848E9C] mb-1.5">
                      Personal USDT (ERC-20 / EVM) Address
                    </label>
                    <input
                      type="text"
                      value={savedErc20}
                      onChange={(e) => setSavedErc20(e.target.value)}
                      placeholder="0x..."
                      className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                    />
                  </div>
                </div>

                {walletsNotice && (
                  <div
                    className={`rounded-lg px-3.5 py-2.5 text-xs font-medium border ${
                      walletsNotice.ok
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-[#0ECB81]'
                        : 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-[#F6465D]'
                    }`}
                  >
                    {walletsNotice.text}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={walletsSaving}
                  className="min-h-[42px] px-5 py-2 rounded-lg bg-slate-900 dark:bg-[#2B3139] hover:bg-[#F0B90B] hover:text-[#0B0E11] text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  {walletsSaving ? 'Saving Wallet Settings...' : 'Save Wallet Addresses'}
                </button>
              </form>

              {/* Transaction History & Customer Detail Ledger PDF Downloads */}
              <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 dark:border-[#2B3139] space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        Deposit, Withdrawal &amp; Statement Ledger ({filteredLedgerTxs.length}
                        {filteredLedgerTxs.length !== userTransactions.length
                          ? ` of ${userTransactions.length}`
                          : ''}
                        )
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-[#848E9C]">
                        Select any 1-day, 2-day, 3-day, or custom date-time period and download formal accounting ledger PDFs
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          downloadAccountStatementPdf({
                            kind: 'deposit',
                            user,
                            activePlan,
                            orders: userOrders,
                            transactions: userTransactions,
                            dateRange: statementDateRange,
                          })
                        }
                        className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2B3139] hover:border-[#F0B90B] text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-[#0ECB81]" />
                        Deposit PDF
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadAccountStatementPdf({
                            kind: 'withdrawal',
                            user,
                            activePlan,
                            orders: userOrders,
                            transactions: userTransactions,
                            dateRange: statementDateRange,
                          })
                        }
                        className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2B3139] hover:border-[#F0B90B] text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-[#F0B90B]" />
                        Withdrawal PDF
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadAccountStatementPdf({
                            kind: 'full',
                            user,
                            activePlan,
                            orders: userOrders,
                            transactions: userTransactions,
                            dateRange: statementDateRange,
                          })
                        }
                        className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F0B90B] hover:bg-[#FCD535] text-[#0B0E11] text-xs font-bold cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        Full Statement PDF
                      </button>
                    </div>
                  </div>

                  {/* Quick Day Period Buttons + Custom Date-Time Range Picker */}
                  <div className="rounded-xl bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                        <Calendar className="w-3.5 h-3.5 text-[#F0B90B]" />
                        Statement Date &amp; Time Period
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(
                          [
                            { id: '1d', label: '1 Day' },
                            { id: '2d', label: '2 Days' },
                            { id: '3d', label: '3 Days' },
                            { id: '7d', label: '7 Days' },
                            { id: '30d', label: '30 Days' },
                            { id: 'all', label: 'All Time' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleSelectPeriodPreset(opt.id)}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
                              periodPreset === opt.id
                                ? 'bg-[#F0B90B] text-[#0B0E11] border-[#F0B90B]'
                                : 'bg-white dark:bg-[#181A20] border-slate-200 dark:border-[#2B3139] text-slate-600 dark:text-[#848E9C] hover:border-[#F0B90B]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] text-slate-500 dark:text-[#848E9C] mb-1">
                          From Date &amp; Time
                        </label>
                        <input
                          type="datetime-local"
                          value={customStartLocal}
                          onChange={(e) => {
                            setCustomStartLocal(e.target.value);
                            setPeriodPreset('custom');
                          }}
                          className="w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-500 dark:text-[#848E9C] mb-1">
                          To Date &amp; Time
                        </label>
                        <input
                          type="datetime-local"
                          value={customEndLocal}
                          onChange={(e) => {
                            setCustomEndLocal(e.target.value);
                            setPeriodPreset('custom');
                          }}
                          className="w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] font-mono text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {filteredLedgerTxs.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500 dark:text-[#848E9C]">
                    No transactions match the selected period for {user.uid}. Adjust the date-time selector or download your Opening/Current Balance PDF above.
                  </div>
                ) : (
                  <>
                    <div className="sm:hidden divide-y divide-slate-200 dark:divide-[#2B3139]">
                      {filteredLedgerTxs.map((tx) => (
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
                          {filteredLedgerTxs.map((tx) => (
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
                    Current tier:{' '}
                    <span className="font-semibold text-amber-600 dark:text-[#F0B90B]">
                      {activePlan.name}
                    </span>{' '}
                    · {activePlan.dailyTargetRate}% daily target rate · $10,000+ gets 20% cashback free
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
                      <div
                        key={ord.id}
                        className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display text-base font-bold text-slate-900 dark:text-white">
                              {ord.planName}
                            </span>
                            <span className="font-mono text-xs text-slate-500 dark:text-[#848E9C]">
                              {ord.id} · {ord.horizonDays} days
                            </span>
                            {ord.cashbackBonusUsd && ord.cashbackBonusUsd > 0 && (
                              <span className="text-[11px] font-mono font-bold text-emerald-600 dark:text-[#0ECB81]">
                                +${ord.cashbackBonusUsd.toLocaleString('en-US')} Cashback (20%)
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-[#848E9C] font-mono break-all">
                            {ord.paymentMethod} · Ref: {ord.txReference} · {ord.createdAt}
                          </div>
                        </div>

                        <div className="grid grid-cols-3 sm:flex items-center gap-4 sm:gap-6 font-mono tabular-nums text-xs shrink-0">
                          <div>
                            <div className="font-sans text-[11px] text-slate-500 dark:text-[#848E9C]">
                              Principal
                            </div>
                            <div className="font-bold text-slate-900 dark:text-white mt-0.5">
                              ${ord.amountUsd.toLocaleString('en-US')}
                            </div>
                          </div>
                          <div>
                            <div className="font-sans text-[11px] text-slate-500 dark:text-[#848E9C]">
                              Est. Maturity
                            </div>
                            <div className="font-bold text-emerald-600 dark:text-[#0ECB81] mt-0.5">
                              ${projectedTotal.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-sans text-[11px] text-slate-500 dark:text-[#848E9C]">
                              Status
                            </div>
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

          {/* PROFILE, KYC LIVE SELFIE + ID UPLOAD & WITHDRAWAL PIN */}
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
                        : metrics.hasKycPhotos
                        ? 'Live Selfie & ID Front/Back Under Review'
                        : 'Upload Live Selfie & ID Card (Front + Back)'}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-[#848E9C] mt-0.5">
                      {user.kycStatus === 'verified'
                        ? `Your account enjoys $${metrics.dailyWithdrawLimitUsd.toLocaleString('en-US')} daily withdrawal limits.`
                        : 'Capture a live face selfie and upload both Front & Back images of your National ID, Passport, or License.'}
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
                  className="xl:col-span-7 bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-5 sm:p-6 space-y-5"
                >
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      Profile Picture, Details &amp; KYC Verification
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-[#848E9C] mt-0.5">
                      Set your public account profile photo alongside your KYC live selfie &amp; ID Front/Back documents.
                    </p>
                  </div>

                  {/* Dedicated Account Profile Picture Upload */}
                  <div className="rounded-xl bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      {profileAvatar ? (
                        <img
                          src={profileAvatar}
                          alt={user.name}
                          className="w-16 h-16 rounded-2xl object-cover border-2 border-[#F0B90B]/50 shrink-0"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#F0B90B] to-[#D9A200] text-[#0B0E11] font-display text-xl font-extrabold flex items-center justify-center shrink-0">
                          {initials}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          Account Profile Picture
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-[#848E9C]">
                          Displayed on your trader profile banner &amp; support desk (separate from KYC verification).
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <label className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F0B90B] hover:bg-[#FCD535] text-[#0B0E11] text-xs font-bold cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        {avatarSaving ? 'Saving...' : profileAvatar ? 'Change Photo' : 'Upload Photo'}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            void handleAvatarFileSelected(e.target.files?.[0]);
                            e.currentTarget.value = '';
                          }}
                        />
                      </label>
                      {profileAvatar && (
                        <button
                          type="button"
                          disabled={avatarSaving}
                          onClick={() => void persistProfileAvatar('')}
                          className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-500/40 text-rose-600 dark:text-[#F6465D] hover:bg-rose-600 hover:text-white text-xs font-semibold cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Remove
                        </button>
                      )}
                    </div>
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

                  {/* Live Face Selfie Section */}
                  <div className="rounded-xl bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-slate-900 dark:text-white">
                          1. Live Face Selfie Verification
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-[#848E9C]">
                          Take a live camera selfie or upload a clear front-facing photo
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {!cameraOpen ? (
                          <button
                            type="button"
                            onClick={startLiveCamera}
                            className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F0B90B] text-[#0B0E11] text-xs font-bold cursor-pointer"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            Open Live Camera
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={captureLiveSelfie}
                              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0ECB81] text-[#0B0E11] text-xs font-bold cursor-pointer"
                            >
                              Capture Selfie
                            </button>
                            <button
                              type="button"
                              onClick={stopLiveCamera}
                              className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#2B3139] text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </>
                        )}
                        <label className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2B3139] bg-white dark:bg-[#181A20] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-[#F0B90B] cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                          Upload Selfie
                          <input
                            type="file"
                            accept="image/*"
                            capture="user"
                            className="hidden"
                            onChange={(e) => void handleImagePick(e.target.files?.[0], setKycSelfieImage)}
                          />
                        </label>
                      </div>
                    </div>

                    {cameraError && (
                      <div className="text-[11px] text-amber-600 dark:text-[#F0B90B]">
                        {cameraError}
                      </div>
                    )}

                    {cameraOpen && (
                      <div className="overflow-hidden rounded-xl border border-[#F0B90B]/50 bg-black">
                        <video
                          ref={videoRef}
                          autoPlay
                          playsInline
                          muted
                          className="w-full max-h-64 object-cover"
                        />
                      </div>
                    )}

                    {kycSelfieImage && (
                      <div className="flex items-center gap-3 pt-1">
                        <img
                          src={kycSelfieImage}
                          alt="Live selfie preview"
                          className="w-20 h-20 rounded-xl object-cover border border-emerald-500/40"
                        />
                        <div className="text-xs space-y-1">
                          <div className="font-semibold text-emerald-600 dark:text-[#0ECB81]">
                            Live selfie captured
                          </div>
                          <button
                            type="button"
                            onClick={() => setKycSelfieImage('')}
                            className="text-[11px] text-rose-500 hover:underline cursor-pointer"
                          >
                            Remove selfie
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* ID Card Front & Back Upload */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="rounded-xl bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          2. ID Card Front Photo
                        </span>
                        <label className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] hover:border-[#F0B90B] text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                          {kycIdFrontImage ? 'Replace' : 'Upload Front'}
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => void handleImagePick(e.target.files?.[0], setKycIdFrontImage)}
                          />
                        </label>
                      </div>
                      {kycIdFrontImage ? (
                        <img
                          src={kycIdFrontImage}
                          alt="ID card front"
                          className="w-full h-28 object-cover rounded-lg border border-emerald-500/40"
                        />
                      ) : (
                        <div className="h-24 rounded-lg border border-dashed border-slate-300 dark:border-[#2B3139] flex items-center justify-center text-[11px] text-slate-400">
                          Front of ID / Passport required
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] p-4 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          3. ID Card Back Photo
                        </span>
                        <label className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] hover:border-[#F0B90B] text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                          {kycIdBackImage ? 'Replace' : 'Upload Back'}
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => void handleImagePick(e.target.files?.[0], setKycIdBackImage)}
                          />
                        </label>
                      </div>
                      {kycIdBackImage ? (
                        <img
                          src={kycIdBackImage}
                          alt="ID card back"
                          className="w-full h-28 object-cover rounded-lg border border-emerald-500/40"
                        />
                      ) : (
                        <div className="h-24 rounded-lg border border-dashed border-slate-300 dark:border-[#2B3139] flex items-center justify-center text-[11px] text-slate-400">
                          Back of ID Card required
                        </div>
                      )}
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
                    {profileSaving ? 'Uploading KYC & Saving...' : 'Save Profile & Submit KYC Photos'}
                  </button>
                </form>

                <div className="xl:col-span-5 space-y-5">
                  {/* Withdrawal Security PIN Setup */}
                  <form
                    onSubmit={handleWithdrawPinSave}
                    className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-5 sm:p-6 space-y-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Lock className="w-4 h-4 text-[#F0B90B]" />
                        <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                          Withdrawal Security PIN
                        </h2>
                      </div>
                      <span
                        className={`text-[11px] font-semibold ${
                          user.hasWithdrawPin
                            ? 'text-emerald-600 dark:text-[#0ECB81]'
                            : 'text-amber-600 dark:text-[#F0B90B]'
                        }`}
                      >
                        {user.hasWithdrawPin ? 'Active' : 'Not Set'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-[#848E9C]">
                      Required on every outbound withdrawal request for account protection.
                    </p>

                    <div>
                      <label className="block text-xs text-slate-500 dark:text-[#848E9C] mb-1">
                        Account Password
                      </label>
                      <input
                        type="password"
                        required
                        value={pinAccountPassword}
                        onChange={(e) => setPinAccountPassword(e.target.value)}
                        className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-xs text-slate-500 dark:text-[#848E9C] mb-1">
                          New PIN (4–6 digits)
                        </label>
                        <input
                          type="password"
                          inputMode="numeric"
                          pattern="\d{4,6}"
                          maxLength={6}
                          required
                          value={newWithdrawPin}
                          onChange={(e) =>
                            setNewWithdrawPin(e.target.value.replace(/\D/g, '').slice(0, 6))
                          }
                          placeholder="••••"
                          className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono tracking-widest text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-500 dark:text-[#848E9C] mb-1">
                          Confirm PIN
                        </label>
                        <input
                          type="password"
                          inputMode="numeric"
                          pattern="\d{4,6}"
                          maxLength={6}
                          required
                          value={confirmWithdrawPin}
                          onChange={(e) =>
                            setConfirmWithdrawPin(e.target.value.replace(/\D/g, '').slice(0, 6))
                          }
                          placeholder="••••"
                          className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono tracking-widest text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                        />
                      </div>
                    </div>

                    {pinNotice && (
                      <div
                        className={`rounded-lg px-3 py-2 text-xs font-medium border ${
                          pinNotice.ok
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-[#0ECB81]'
                            : 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-[#F6465D]'
                        }`}
                      >
                        {pinNotice.text}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={pinSaving}
                      className="w-full min-h-[42px] py-2 rounded-lg bg-[#F0B90B] hover:bg-[#FCD535] text-[#0B0E11] text-xs font-bold cursor-pointer"
                    >
                      {pinSaving
                        ? 'Saving Withdrawal PIN...'
                        : user.hasWithdrawPin
                        ? 'Update Withdrawal PIN'
                        : 'Activate Withdrawal PIN'}
                    </button>
                  </form>

                  {/* Password Change */}
                  <form
                    onSubmit={handlePasswordChange}
                    className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-5 sm:p-6 space-y-3.5"
                  >
                    <div className="flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-[#F0B90B]" />
                      <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        Change Password &amp; 2FA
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

                  {/* Web3 Wallet & Theme */}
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
                      <span className="text-slate-600 dark:text-[#848E9C]">Web3 Wallet Custody</span>
                      <button
                        type="button"
                        disabled={walletConnectBusy}
                        onClick={async () => {
                          setWalletConnectBusy(true);
                          try {
                            if (connectedWallet) {
                              await onDisconnectWeb3();
                            } else {
                              await onConnectWeb3();
                            }
                          } finally {
                            setWalletConnectBusy(false);
                          }
                        }}
                        className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#2B3139] text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-[#F0B90B] cursor-pointer"
                      >
                        <CheckCircle2
                          className={`w-3.5 h-3.5 ${connectedWallet ? 'text-[#0ECB81]' : 'text-slate-400'}`}
                        />
                        {walletConnectBusy
                          ? 'Connecting...'
                          : connectedWallet
                          ? `${connectedWallet.address.slice(0, 6)}...${connectedWallet.address.slice(-4)} · Disconnect`
                          : 'Connect Web3 Wallet'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SUPPORT DESK & TICKETS */}
          {section === 'support' && (
            <div className="space-y-6">
              {/* Support Channels Banner */}
              <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <Headphones className="w-4 h-4 text-[#F0B90B]" />
                    <span>24-Hour Priority Support &amp; Ticket Desk</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-[#848E9C]">
                    Every ticket gets a unique tracking number and is routed directly to{' '}
                    <span className="font-mono text-slate-800 dark:text-slate-200">{supportEmail}</span> with a 24-hour maximum response SLA.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <a
                    href={telegramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#229ED9] hover:bg-[#1B8CC2] text-white text-xs font-bold transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Telegram Contact (@{telegramClean})
                  </a>
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                {/* New Ticket Form */}
                <form
                  onSubmit={handleCreateSupportTicket}
                  className="xl:col-span-5 bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-5 space-y-4"
                >
                  <div className="flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-[#F0B90B]" />
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      Open Support Ticket
                    </h2>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-500 dark:text-[#848E9C] mb-1.5">
                      Category
                    </label>
                    <select
                      value={ticketCategory}
                      onChange={(e) =>
                        setTicketCategory(e.target.value as SupportTicket['category'])
                      }
                      className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] text-xs font-semibold text-slate-900 dark:text-white"
                    >
                      <option value="Deposit / Withdrawal">Deposit / Withdrawal</option>
                      <option value="KYC Verification">KYC Verification</option>
                      <option value="Plan & Cashback">Plan &amp; Cashback</option>
                      <option value="Account & 2FA">Account &amp; 2FA</option>
                      <option value="General">General Inquiry</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs text-slate-500 dark:text-[#848E9C] mb-1.5">
                      Subject
                    </label>
                    <input
                      type="text"
                      required
                      value={ticketSubject}
                      onChange={(e) => setTicketSubject(e.target.value)}
                      placeholder="Brief summary of your inquiry"
                      className="w-full min-h-[42px] px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-slate-500 dark:text-[#848E9C] mb-1.5">
                      Message (Sent to {supportEmail})
                    </label>
                    <textarea
                      required
                      rows={4}
                      value={ticketMessage}
                      onChange={(e) => setTicketMessage(e.target.value)}
                      placeholder="Describe your deposit TX hash, withdrawal request, or account question..."
                      className="w-full px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                    />
                  </div>

                  {ticketNotice && (
                    <div
                      className={`rounded-lg px-3.5 py-2.5 text-xs font-medium border ${
                        ticketNotice.ok
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-[#0ECB81]'
                          : 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-[#F6465D]'
                      }`}
                    >
                      {ticketNotice.text}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={ticketSubmitting}
                    className="w-full min-h-[44px] py-2.5 rounded-lg bg-[#F0B90B] hover:bg-[#FCD535] disabled:opacity-60 text-[#0B0E11] text-xs font-bold cursor-pointer"
                  >
                    {ticketSubmitting ? 'Generating Ticket...' : 'Submit Ticket (24h Reply SLA)'}
                  </button>
                </form>

                {/* Ticket List & Conversation */}
                <div className="xl:col-span-7 bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 dark:border-[#2B3139] flex items-center justify-between">
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                      My Support Tickets ({supportTickets.length})
                    </h3>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-[#848E9C]">
                      UID {user.uid}
                    </span>
                  </div>

                  {supportTickets.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500 dark:text-[#848E9C]">
                      No support tickets yet. Submit your inquiry on the left to receive a tracking ticket number.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200 dark:divide-[#2B3139]">
                      <div className="p-3 flex gap-2 overflow-x-auto no-scrollbar bg-slate-50/60 dark:bg-[#0B0E11]">
                        {supportTickets.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setSelectedTicketId(t.id)}
                            className={`px-3 py-2 rounded-lg text-left text-xs shrink-0 border transition-colors cursor-pointer ${
                              selectedTicket?.id === t.id
                                ? 'bg-[#F0B90B] text-[#0B0E11] border-[#F0B90B] font-bold'
                                : 'bg-white dark:bg-[#181A20] border-slate-200 dark:border-[#2B3139] text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            <div className="font-mono text-[11px]">{t.ticketNumber}</div>
                            <div className="truncate max-w-[150px]">{t.subject}</div>
                          </button>
                        ))}
                      </div>

                      {selectedTicket && (
                        <div className="p-5 space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-xs font-bold text-amber-600 dark:text-[#F0B90B]">
                                  {selectedTicket.ticketNumber}
                                </span>
                                <span className="text-xs text-slate-500 dark:text-[#848E9C]">
                                  · {selectedTicket.category}
                                </span>
                              </div>
                              <h4 className="font-display text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                                {selectedTicket.subject}
                              </h4>
                            </div>
                            <span
                              className={`text-xs font-bold uppercase ${
                                selectedTicket.status === 'resolved'
                                  ? 'text-[#0ECB81]'
                                  : selectedTicket.status === 'replied'
                                  ? 'text-sky-500'
                                  : 'text-[#F0B90B]'
                              }`}
                            >
                              {selectedTicket.status}
                            </span>
                          </div>

                          <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                            {selectedTicket.messages.map((m) => (
                              <div
                                key={m.id}
                                className={`rounded-xl p-3 text-xs space-y-1 border ${
                                  m.senderRole === 'admin'
                                    ? 'bg-[#F0B90B]/10 border-[#F0B90B]/30'
                                    : 'bg-slate-50 dark:bg-[#0B0E11] border-slate-200 dark:border-[#2B3139]'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2 text-[11px]">
                                  <span className="font-bold text-slate-900 dark:text-white">
                                    {m.senderRole === 'admin' ? 'CryptoHub Support Desk' : m.senderName}
                                  </span>
                                  <span className="font-mono text-slate-500 dark:text-[#848E9C]">
                                    {m.timestamp}
                                  </span>
                                </div>
                                <p className="text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                                  {m.message}
                                </p>
                              </div>
                            ))}
                          </div>

                          <form onSubmit={handleTicketReply} className="flex gap-2">
                            <input
                              type="text"
                              value={ticketReplyText}
                              onChange={(e) => setTicketReplyText(e.target.value)}
                              placeholder="Write a follow-up reply..."
                              className="flex-1 min-h-[42px] px-3.5 py-2 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                            />
                            <button
                              type="submit"
                              disabled={ticketReplying || !ticketReplyText.trim()}
                              className="min-h-[42px] px-4 rounded-lg bg-[#F0B90B] hover:bg-[#FCD535] disabled:opacity-60 text-[#0B0E11] text-xs font-bold cursor-pointer"
                            >
                              Send
                            </button>
                          </form>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
