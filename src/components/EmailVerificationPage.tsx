import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  LogOut,
  MailCheck,
  RefreshCw,
  Send,
  ShieldCheck,
} from 'lucide-react';
import {
  auth,
  getResendRateLimitStatus,
  mapFirebaseAuthError,
  recordResendAttempt,
  refreshFirebaseVerificationState,
  resendFirebaseVerificationEmail,
  signOutFirebaseUser,
  verifyFirebaseActionCode,
  type FirebaseSessionPayload,
  type ResendRateLimitStatus,
} from '../firebase';
import type {
  AuthUserProfile,
  PlanOrder,
  SupportTicket,
  TreasuryTx,
} from '../types/crypto';

interface EmailVerificationPageProps {
  pendingEmail: string;
  pendingToken?: string | null;
  vtoken?: string | null;
  oobCode?: string | null;
  actionMode?: string | null;
  onVerifiedSuccess: (session: FirebaseSessionPayload) => void;
  onOpenSignIn: (email?: string) => void;
  onBackToMarkets: () => void;
  onSignedOut: () => void;
}

const BRAND_LOGO_URL = '/assets/aistudio/Metallic_C_E_Logo_with_Golden_Swoosh__1__ddbe6545.png';

export function EmailVerificationPage({
  pendingEmail,
  pendingToken,
  vtoken,
  oobCode,
  actionMode,
  onVerifiedSuccess,
  onOpenSignIn,
  onBackToMarkets,
  onSignedOut,
}: EmailVerificationPageProps) {
  const effectiveEmail = (auth.currentUser?.email || pendingEmail || '').trim().toLowerCase();
  const activePendingToken =
    pendingToken ||
    (typeof window !== 'undefined' ? window.sessionStorage.getItem('ch_pending_verify_token') : null);
  const hasIncomingLink = Boolean(
    vtoken || (oobCode && (!actionMode || actionMode === 'verifyEmail'))
  );

  const [checkingStatus, setCheckingStatus] = useState(false);
  const [resending, setResending] = useState(false);
  const [verificationCode, setVerificationCode] = useState('');
  const [verifyingCode, setVerifyingCode] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    tone: 'info' | 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);

  const [linkState, setLinkState] = useState<
    'idle' | 'verifying' | 'verified' | 'expired' | 'invalid' | 'error'
  >(hasIncomingLink ? 'verifying' : 'idle');
  const [linkEmail, setLinkEmail] = useState<string>(effectiveEmail);
  const [linkMessage, setLinkMessage] = useState<string>('');

  const [rateLimit, setRateLimit] = useState<ResendRateLimitStatus>(() =>
    getResendRateLimitStatus(effectiveEmail)
  );

  // Tick cooldown timer every second
  useEffect(() => {
    setRateLimit(getResendRateLimitStatus(effectiveEmail));
    const timer = setInterval(() => {
      setRateLimit(getResendRateLimitStatus(effectiveEmail));
    }, 1000);
    return () => clearInterval(timer);
  }, [effectiveEmail]);

  // Handle incoming branded CryptoHub vtoken links automatically
  useEffect(() => {
    if (!vtoken) return;
    let cancelled = false;
    setLinkState('verifying');

    void fetch('/api/auth/verify-email-link', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vtoken }),
    })
      .then(async (res) => {
        const raw = await res.text();
        const data = (raw ? JSON.parse(raw) : {}) as {
          status?: 'verified' | 'expired' | 'invalid' | 'error';
          email?: string;
          message?: string;
          token?: string;
          user?: AuthUserProfile;
          orders?: PlanOrder[];
          transactions?: TreasuryTx[];
          supportTickets?: SupportTicket[];
        };
        if (cancelled) return;
        if (data.email) setLinkEmail(data.email);
        setLinkMessage(
          data.message ||
            (res.ok
              ? 'Your email address has been verified and confirmed.'
              : 'Unable to verify this email link.')
        );
        const resolvedStatus = data.status || (res.ok ? 'verified' : 'invalid');
        setLinkState(resolvedStatus);
        if (resolvedStatus === 'verified' && data.token && data.user) {
          onVerifiedSuccess({
            token: data.token,
            user: data.user,
            orders: data.orders || [],
            transactions: data.transactions || [],
            supportTickets: data.supportTickets || [],
          });
        }
      })
      .catch(() => {
        if (cancelled) return;
        setLinkState('error');
        setLinkMessage('Network error verifying your email link. Please try refreshing.');
      });

    return () => {
      cancelled = true;
    };
  }, [vtoken, onVerifiedSuccess]);

  // Handle incoming Firebase verification oobCode links automatically
  useEffect(() => {
    if (vtoken || !oobCode || (actionMode && actionMode !== 'verifyEmail')) return;
    let cancelled = false;
    setLinkState('verifying');

    void verifyFirebaseActionCode(oobCode).then((result) => {
      if (cancelled) return;
      if (result.email) setLinkEmail(result.email);
      setLinkMessage(result.message);
      setLinkState(result.status);
      if (result.status === 'verified' && result.session) {
        onVerifiedSuccess(result.session);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [vtoken, oobCode, actionMode, onVerifiedSuccess]);

  const handleCheckVerification = useCallback(
    async (silent = false) => {
      const tokenToCheck =
        activePendingToken ||
        (typeof window !== 'undefined' ? window.sessionStorage.getItem('ch_pending_verify_token') : null);
      if (tokenToCheck) {
        if (!silent) setCheckingStatus(true);
        if (!silent) setStatusMessage(null);
        try {
          const res = await fetch('/api/auth/verification-status', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ pendingToken: tokenToCheck }),
          });
          const raw = await res.text();
          const data = (raw ? JSON.parse(raw) : {}) as {
            hasUser?: boolean;
            emailVerified?: boolean;
            token?: string;
            user?: AuthUserProfile;
            orders?: PlanOrder[];
            transactions?: TreasuryTx[];
            supportTickets?: SupportTicket[];
            error?: string;
          };
          if (data.emailVerified && data.token && data.user) {
            setStatusMessage({
              tone: 'success',
              text: 'Email verified! Redirecting you to your CryptoHub Exchange Dashboard...',
            });
            onVerifiedSuccess({
              token: data.token,
              user: data.user,
              orders: data.orders || [],
              transactions: data.transactions || [],
              supportTickets: data.supportTickets || [],
            });
            return;
          }
          if (!silent) {
            setStatusMessage({
              tone: data.error ? 'error' : 'warning',
              text:
                data.error ||
                'Your email is still pending verification. Click the Verify Your Email button in the email from CryptoHub (check Spam/Promotions too), then press Check Status again.',
            });
          }
        } catch {
          if (!silent) {
            setStatusMessage({
              tone: 'error',
              text: 'Unable to check verification status. Please verify your connection.',
            });
          }
        } finally {
          if (!silent) setCheckingStatus(false);
        }
        return;
      }

      if (!auth.currentUser) {
        if (!silent) {
          setStatusMessage({
            tone: 'warning',
            text: 'No active unverified session in this browser. Please sign in after clicking the Verify Your Email button in your email.',
          });
        }
        return;
      }
      if (!silent) setCheckingStatus(true);
      if (!silent) setStatusMessage(null);
      try {
        const res = await refreshFirebaseVerificationState();
        if (res.emailVerified && res.session) {
          setStatusMessage({
            tone: 'success',
            text: 'Email verified! Redirecting you to your CryptoHub Exchange Dashboard...',
          });
          onVerifiedSuccess(res.session);
          return;
        }
        if (!silent) {
          setStatusMessage({
            tone: 'warning',
            text: 'Your email is still pending verification. Click the verification link in your inbox, then press Check Status again.',
          });
        }
      } catch (err) {
        if (!silent) {
          setStatusMessage({
            tone: 'error',
            text: mapFirebaseAuthError(err),
          });
        }
      } finally {
        if (!silent) setCheckingStatus(false);
      }
    },
    [activePendingToken, onVerifiedSuccess]
  );

  // Auto-refresh verification state when user returns to this tab after clicking the email button
  useEffect(() => {
    if (linkState === 'verifying' || linkState === 'verified') return;
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible' && (activePendingToken || auth.currentUser)) {
        void handleCheckVerification(true);
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [handleCheckVerification, linkState, activePendingToken]);

  const handleVerifyCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = verificationCode.replace(/\D/g, '').slice(0, 6);
    if (cleanCode.length !== 6) {
      setStatusMessage({
        tone: 'error',
        text: 'Please enter the 6-digit verification code sent to your email.',
      });
      return;
    }
    const tokenToUse =
      activePendingToken ||
      (typeof window !== 'undefined' ? window.sessionStorage.getItem('ch_pending_verify_token') : null);
    setStatusMessage(null);
    setVerifyingCode(true);
    try {
      const res = await fetch('/api/auth/verify-email-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: cleanCode,
          ...(tokenToUse ? { pendingToken: tokenToUse } : {}),
          ...(effectiveEmail ? { email: effectiveEmail } : {}),
        }),
      });
      const raw = await res.text();
      const data = (raw ? JSON.parse(raw) : {}) as {
        status?: string;
        token?: string;
        user?: AuthUserProfile;
        orders?: PlanOrder[];
        transactions?: TreasuryTx[];
        supportTickets?: SupportTicket[];
        error?: string;
      };
      if (!res.ok || !data.token || !data.user) {
        setStatusMessage({
          tone: 'error',
          text: data.error || `Verification failed (HTTP ${res.status}).`,
        });
        return;
      }
      setStatusMessage({
        tone: 'success',
        text: 'Email verified! Redirecting you to your CryptoHub Dashboard...',
      });
      onVerifiedSuccess({
        token: data.token,
        user: data.user,
        orders: data.orders || [],
        transactions: data.transactions || [],
        supportTickets: data.supportTickets || [],
      });
    } catch {
      setStatusMessage({
        tone: 'error',
        text: 'Network error verifying code. Please try again.',
      });
    } finally {
      setVerifyingCode(false);
    }
  };

  const handleResendEmail = async () => {
    setStatusMessage(null);
    setResending(true);
    try {
      const tokenForResend =
        activePendingToken ||
        (typeof window !== 'undefined' ? window.sessionStorage.getItem('ch_pending_verify_token') : null);
      if (tokenForResend || (effectiveEmail && !auth.currentUser)) {
        const res = await fetch('/api/auth/resend-verification-link', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...(tokenForResend ? { pendingToken: tokenForResend } : {}),
            ...(effectiveEmail ? { email: effectiveEmail } : {}),
            origin: typeof window !== 'undefined' ? window.location.origin : undefined,
          }),
        });
        const raw = await res.text();
        const data = (raw ? JSON.parse(raw) : {}) as {
          ok?: boolean;
          code?: string;
          pendingToken?: string;
          rateLimit?: ResendRateLimitStatus;
          error?: string;
        };
        if (res.status === 409 && data.code === 'ALREADY_VERIFIED') {
          await handleCheckVerification(false);
          return;
        }
        if (!res.ok) {
          setStatusMessage({
            tone: 'error',
            text: data.error || `Unable to resend email (HTTP ${res.status}).`,
          });
          if (data.rateLimit) setRateLimit(data.rateLimit);
          return;
        }
        if (data.pendingToken && typeof window !== 'undefined') {
          window.sessionStorage.setItem('ch_pending_verify_token', data.pendingToken);
        }
        const updatedRl = recordResendAttempt(effectiveEmail);
        setRateLimit(data.rateLimit || updatedRl);
        setStatusMessage({
          tone: 'success',
          text: `A fresh Verify Your Email link was sent from CryptoHub to ${
            effectiveEmail || 'your inbox'
          }. Please check your Inbox, Updates, or Spam folder.`,
        });
        return;
      }

      const updatedRl = await resendFirebaseVerificationEmail(effectiveEmail);
      setRateLimit(updatedRl);
      setStatusMessage({
        tone: 'success',
        text: `Verification link sent to ${effectiveEmail || 'your inbox'}. Please check your Inbox, Updates, or Spam folder.`,
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'ALREADY_VERIFIED') {
        await handleCheckVerification(false);
        return;
      }
      const msg =
        err instanceof Error && !('code' in err) ? err.message : mapFirebaseAuthError(err);
      setStatusMessage({ tone: 'error', text: msg });
      setRateLimit(getResendRateLimitStatus(effectiveEmail));
    } finally {
      setResending(false);
    }
  };

  const handleSignOutAndSwitch = async () => {
    await signOutFirebaseUser();
    onSignedOut();
  };

  const displayEmail = linkEmail || effectiveEmail;
  const canResendDirectly = Boolean(pendingToken || effectiveEmail || auth.currentUser);

  return (
    <section className="max-w-xl mx-auto py-8 sm:py-12 px-2">
      <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl overflow-hidden shadow-xl">
        {/* Institutional Exchange Brand Strip */}
        <div className="bg-[#0B0E11] px-6 py-4 border-b border-[#2B3139] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={BRAND_LOGO_URL}
              alt="CryptoHub Exchange"
              className="w-8 h-8 object-contain shrink-0"
            />
            <div className="min-w-0">
              <div className="font-display text-sm font-extrabold tracking-tight text-white truncate">
                <span className="text-[#F0B90B]">Crypto</span>Hub Exchange
              </div>
              <div className="text-[11px] text-[#848E9C] truncate">
                Security Verification · CryptoHub
              </div>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#F0B90B]/15 border border-[#F0B90B]/30 text-[10px] font-bold uppercase tracking-wider text-[#F0B90B] shrink-0">
            <ShieldCheck className="w-3 h-3" />
            Verified Access
          </span>
        </div>

        <div className="p-6 sm:p-8 space-y-6">
          {/* Header Badge & Heading */}
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div
                className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
                  linkState === 'verified'
                    ? 'bg-[#0ECB81]/15 text-[#0ECB81]'
                    : linkState === 'expired' || linkState === 'invalid' || linkState === 'error'
                    ? 'bg-rose-500/15 text-[#F6465D]'
                    : 'bg-[#F0B90B]/15 text-[#F0B90B]'
                }`}
              >
                {linkState === 'verified' ? (
                  <CheckCircle2 className="w-6 h-6" />
                ) : linkState === 'expired' || linkState === 'invalid' || linkState === 'error' ? (
                  <AlertTriangle className="w-6 h-6" />
                ) : (
                  <MailCheck className="w-6 h-6" />
                )}
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-[#F0B90B]">
                  CryptoHub Exchange · Email Verification
                </div>
                <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white mt-0.5">
                  {linkState === 'verifying'
                    ? 'Verifying Your CryptoHub Account...'
                    : linkState === 'verified'
                    ? 'Email Confirmed — Welcome to CryptoHub'
                    : linkState === 'expired'
                    ? 'Verification Link Expired'
                    : linkState === 'invalid' || linkState === 'error'
                    ? 'Invalid or Already-Used Link'
                    : 'Confirm Your Email Address'}
                </h1>
              </div>
            </div>
          </div>

          {/* Action Link State: Verifying */}
          {linkState === 'verifying' && (
            <div className="rounded-xl bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] p-5 flex items-center gap-3 text-sm text-slate-700 dark:text-slate-200">
              <RefreshCw className="w-5 h-5 text-[#F0B90B] animate-spin shrink-0" />
              <span>Validating your verification link and unlocking your CryptoHub account...</span>
            </div>
          )}

          {/* Action Link State: Verified */}
          {linkState === 'verified' && (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#0ECB81]/10 border border-[#0ECB81]/30 p-4 text-sm text-emerald-700 dark:text-[#0ECB81] space-y-1">
                <p className="font-semibold">
                  {displayEmail ? `${displayEmail} is now verified.` : 'Your email is now verified.'}
                </p>
                <p className="text-xs opacity-90">{linkMessage}</p>
              </div>
              <button
                type="button"
                onClick={() => onOpenSignIn(displayEmail)}
                className="w-full min-h-[46px] py-2.5 px-4 rounded-xl bg-[#F0B90B] hover:bg-[#FCD535] text-[#0B0E11] text-sm font-bold transition-colors cursor-pointer"
              >
                Sign In to Your Dashboard
              </button>
            </div>
          )}

          {/* Action Link State: Expired / Invalid / Error */}
          {(linkState === 'expired' || linkState === 'invalid' || linkState === 'error') && (
            <div className="space-y-4">
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-4 text-xs sm:text-sm text-rose-700 dark:text-[#F6465D] space-y-1.5">
                <p className="font-semibold">
                  {linkState === 'expired'
                    ? 'Verification Link Expired'
                    : 'Verification Link Could Not Be Applied'}
                </p>
                <p className="leading-relaxed opacity-90">{linkMessage}</p>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                {canResendDirectly ? (
                  <>
                    <button
                      type="button"
                      disabled={resending || rateLimit.cooldownRemaining > 0 || rateLimit.rateLimited}
                      onClick={handleResendEmail}
                      className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#F0B90B] hover:bg-[#FCD535] disabled:opacity-55 text-[#0B0E11] text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                      {resending
                        ? 'Sending New Link...'
                        : rateLimit.cooldownRemaining > 0
                        ? `Resend in ${rateLimit.cooldownRemaining}s`
                        : 'Send New Verification Link'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCheckVerification(false)}
                      disabled={checkingStatus}
                      className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 dark:border-[#2B3139] text-slate-800 dark:text-slate-200 text-xs font-semibold hover:border-[#F0B90B] inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <RefreshCw className={`w-4 h-4 ${checkingStatus ? 'animate-spin' : ''}`} />
                      Check Status
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenSignIn(displayEmail)}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#F0B90B] hover:bg-[#FCD535] text-[#0B0E11] text-xs font-bold cursor-pointer"
                  >
                    Sign In to Resend or Continue
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Standard Pending Verification View */}
          {linkState === 'idle' && (
            <>
              <div className="rounded-xl bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] p-4 sm:p-5 space-y-3">
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                  We sent a <strong className="text-slate-900 dark:text-white">CryptoHub Security Verification</strong> email with a 6-digit code and <strong className="text-amber-600 dark:text-[#F0B90B]">Verify Your Email</strong> button to:
                </p>
                <div className="px-3.5 py-2.5 rounded-lg bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] font-mono text-sm font-bold text-slate-900 dark:text-white break-all">
                  {displayEmail || 'your registered email address'}
                </div>
                <ul className="space-y-1.5 text-xs text-slate-600 dark:text-[#848E9C]">
                  <li>1. Open your inbox (check Spam/Updates/All Mail if needed).</li>
                  <li>2. Enter the <strong className="text-slate-900 dark:text-white">6-digit code</strong> below, OR click <strong className="text-slate-900 dark:text-white">Verify Your Email</strong> inside the email.</li>
                  <li>3. Your account unlocks and opens your CryptoHub Dashboard automatically.</li>
                </ul>
              </div>

              {/* Direct 6-Digit Code Verification Form */}
              <form onSubmit={handleVerifyCodeSubmit} className="space-y-2.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Enter 6-Digit Verification Code
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={verificationCode}
                    onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="e.g. 946795"
                    className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] font-mono text-base font-bold tracking-[0.35em] text-center sm:text-left text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                  />
                  <button
                    type="submit"
                    disabled={verifyingCode || verificationCode.replace(/\D/g, '').length !== 6}
                    className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#F0B90B] hover:bg-[#FCD535] disabled:opacity-55 text-[#0B0E11] text-sm font-bold transition-colors cursor-pointer shrink-0"
                  >
                    {verifyingCode ? 'Verifying...' : 'Verify Code'}
                  </button>
                </div>
              </form>

              <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 text-xs text-amber-800 dark:text-[#F0B90B] flex items-start gap-2.5">
                <Clock className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Dashboard access, deposits, withdrawals, KYC uploads, and plan subscriptions stay locked until your email verification is confirmed.
                </span>
              </div>

              {statusMessage && (
                <div
                  className={`rounded-xl px-4 py-3 text-xs font-medium border ${
                    statusMessage.tone === 'success'
                      ? 'bg-[#0ECB81]/10 border-[#0ECB81]/30 text-emerald-700 dark:text-[#0ECB81]'
                      : statusMessage.tone === 'warning'
                      ? 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-[#F0B90B]'
                      : statusMessage.tone === 'error'
                      ? 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-[#F6465D]'
                      : 'bg-slate-100 dark:bg-[#0B0E11] border-slate-200 dark:border-[#2B3139] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {statusMessage.text}
                </div>
              )}

              <div className="space-y-3">
                <button
                  type="button"
                  disabled={checkingStatus}
                  onClick={() => void handleCheckVerification(false)}
                  className="w-full min-h-[42px] py-2 px-4 rounded-xl border border-slate-200 dark:border-[#2B3139] hover:border-[#F0B90B] disabled:opacity-60 text-slate-800 dark:text-slate-200 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${checkingStatus ? 'animate-spin' : ''}`} />
                  {checkingStatus ? 'Checking Verification Status...' : "Already Clicked Email Link? Check Status"}
                </button>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={
                      !canResendDirectly ||
                      resending ||
                      rateLimit.cooldownRemaining > 0 ||
                      rateLimit.rateLimited
                    }
                    onClick={handleResendEmail}
                    className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-[#2B3139] hover:border-[#F0B90B] disabled:opacity-55 text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5 text-[#F0B90B]" />
                    {resending
                      ? 'Sending...'
                      : rateLimit.rateLimited
                      ? `Limit Reached (${Math.ceil(rateLimit.windowResetSeconds / 60)}m)`
                      : rateLimit.cooldownRemaining > 0
                      ? `Resend Email (${rateLimit.cooldownRemaining}s)`
                      : 'Resend Verification Email'}
                  </button>

                  {canResendDirectly ? (
                    <button
                      type="button"
                      onClick={handleSignOutAndSwitch}
                      className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-[#2B3139] hover:border-rose-500/50 text-xs font-semibold text-slate-600 dark:text-[#848E9C] hover:text-rose-500 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Use Different Email
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenSignIn(displayEmail)}
                      className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-[#2B3139] hover:border-[#F0B90B] text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      Sign In to Resend
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-[#848E9C] pt-1">
                  <span>
                    Rate limit: {rateLimit.attemptsInWindow}/{rateLimit.maxAttempts} emails sent (15m window)
                  </span>
                  {rateLimit.cooldownRemaining > 0 && (
                    <span className="font-mono">Cooldown: {rateLimit.cooldownRemaining}s</span>
                  )}
                </div>
              </div>
            </>
          )}

          {/* Footer Back Action */}
          <div className="pt-3 border-t border-slate-200 dark:border-[#2B3139] flex flex-wrap items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={onBackToMarkets}
              className="inline-flex items-center gap-1.5 text-slate-500 dark:text-[#848E9C] hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Public Markets
            </button>
            <button
              type="button"
              onClick={() => onOpenSignIn(displayEmail)}
              className="text-[11px] font-semibold text-amber-600 dark:text-[#F0B90B] hover:underline cursor-pointer"
            >
              Already verified? Sign In
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
