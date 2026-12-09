import { useEffect, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Lock, RefreshCw, ShieldCheck } from 'lucide-react';

interface AdminLoginPageProps {
  onSuccess: (token: string, email: string) => void;
  onBackToExchange: () => void;
}

interface AdminAuthStatusResponse {
  configured?: boolean;
  envConfigured?: boolean;
  emailHint?: string;
}

interface AdminAuthResponse {
  token?: string;
  email?: string;
  code?: string;
  error?: string;
}

async function readJsonSafe<T>(res: Response): Promise<T | null> {
  try {
    const raw = await res.text();
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function AdminLoginPage({ onSuccess, onBackToExchange }: AdminLoginPageProps) {
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [mode, setMode] = useState<'login' | 'setup'>('login');
  const [envConfigured, setEnvConfigured] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);

  const checkAdminStatus = async () => {
    setLoadingStatus(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/status', { cache: 'no-store' });
      const data = await readJsonSafe<AdminAuthStatusResponse>(res);
      if (!res.ok || !data) {
        setError(
          `Admin gateway returned HTTP ${res.status}. Verify API deployment on Vercel.`
        );
        setMode('login');
        return;
      }
      setEnvConfigured(Boolean(data.envConfigured));
      setMode(data.configured ? 'login' : 'setup');
      if (data.emailHint) {
        setEmail((prev) => prev || data.emailHint || '');
      }
    } catch {
      setError('Unable to reach /api/admin/status. Check your Vercel API deployment.');
      setMode('login');
    } finally {
      setLoadingStatus(false);
    }
  };

  useEffect(() => {
    void checkAdminStatus();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoNotice(null);

    if (mode === 'setup' && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = mode === 'login' ? '/api/admin/login' : '/api/admin/bootstrap';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await readJsonSafe<AdminAuthResponse>(res);

      if (mode === 'login' && (res.status === 400 || data?.code === 'NOT_INITIALIZED')) {
        setMode('setup');
        setConfirmPassword('');
        setInfoNotice(
          'This server instance started fresh and needs first-run admin setup. Confirm your operator password below to initialize & sign in.'
        );
        return;
      }

      if (mode === 'setup' && (res.status === 409 || data?.code === 'ALREADY_CONFIGURED')) {
        setMode('login');
        setInfoNotice(
          'Admin credentials are already configured on this server. Click Sign In to continue.'
        );
        return;
      }

      if (!res.ok || !data?.token) {
        setError(
          data?.error ||
            `Authentication failed (HTTP ${res.status}). Check your credentials and try again.`
        );
        return;
      }

      onSuccess(data.token, data.email || email.trim());
    } catch {
      setError('Network error while connecting to the admin authentication server.');
    } finally {
      setSubmitting(false);
    }
  };

  const isLoginMode = mode === 'login';

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#FAFAFA] text-[#1E2329] dark:bg-[#0B0E11] dark:text-[#EAECEF] px-4 py-8">
      <div className="max-w-md w-full mx-auto flex items-center justify-between">
        <button
          type="button"
          onClick={onBackToExchange}
          className="min-h-[40px] inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-[#848E9C] hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to CryptoHub
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void checkAdminStatus()}
            title="Re-check server status"
            className="min-h-[32px] px-2 inline-flex items-center gap-1 rounded text-[11px] font-mono text-slate-400 dark:text-[#848E9C] hover:text-slate-800 dark:hover:text-white transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${loadingStatus ? 'animate-spin' : ''}`} />
            /admin
          </button>
        </div>
      </div>

      <div className="max-w-md w-full mx-auto my-auto py-6 sm:py-8">
        <div className="bg-white dark:bg-[#181A20] border border-slate-200 dark:border-[#2B3139] rounded-2xl p-5 sm:p-8 space-y-6">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="inline-flex items-center gap-2.5">
                <img
                  src="/assets/aistudio/Metallic_C_E_Logo_with_Golden_Swoosh__1__ddbe6545.png"
                  alt="CryptoHub emblem"
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 object-contain shrink-0 drop-shadow-sm"
                />
                <span className="font-display text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                  <span className="text-[#F0B90B]">Crypto</span>Hub
                </span>
              </div>
              <ShieldCheck className="w-5 h-5 text-[#F0B90B]" />
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white pt-2">
              {isLoginMode ? 'Admin Console Sign In' : 'Initialize Admin Access'}
            </h1>
            <p className="text-xs text-slate-500 dark:text-[#848E9C] leading-relaxed">
              {isLoginMode
                ? 'Authorized exchange operators only. Sessions are cryptographically verified and logged.'
                : 'First-run setup: register the primary Admin Email and Password to lock the operations portal.'}
            </p>
          </div>

          {loadingStatus ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-[#848E9C]">
              Checking security gateway...
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="admin-email"
                  className="block text-xs font-medium text-slate-600 dark:text-[#848E9C] mb-1.5"
                >
                  Operator Email
                </label>
                <input
                  id="admin-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@domain.com"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-password"
                  className="block text-xs font-medium text-slate-600 dark:text-[#848E9C] mb-1.5"
                >
                  {isLoginMode ? 'Password' : 'Create Admin Password (min 8 chars)'}
                </label>
                <div className="relative">
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={isLoginMode ? 1 : 8}
                    autoComplete={isLoginMode ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter operator password"
                    className="w-full min-h-[44px] pl-3.5 pr-11 py-2.5 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {!isLoginMode && (
                <div>
                  <label
                    htmlFor="admin-password-confirm"
                    className="block text-xs font-medium text-slate-600 dark:text-[#848E9C] mb-1.5"
                  >
                    Confirm Admin Password
                  </label>
                  <input
                    id="admin-password-confirm"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-[#0B0E11] border border-slate-200 dark:border-[#2B3139] text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#F0B90B]"
                  />
                </div>
              )}

              {infoNotice && (
                <div className="rounded-lg bg-[#F0B90B]/10 border border-[#F0B90B]/30 px-3.5 py-2.5 text-xs font-medium text-amber-700 dark:text-[#F0B90B]">
                  {infoNotice}
                </div>
              )}

              {error && (
                <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-xs font-medium text-rose-600 dark:text-[#F6465D]">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[46px] py-2.5 rounded-lg bg-[#F0B90B] hover:bg-[#FCD535] disabled:opacity-60 text-[#0B0E11] text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                {submitting
                  ? 'Verifying...'
                  : isLoginMode
                  ? 'Sign In to Admin Console'
                  : 'Claim Admin Access & Enter'}
              </button>

              {!envConfigured && (
                <div className="pt-1 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setInfoNotice(null);
                      setMode((prev) => (prev === 'login' ? 'setup' : 'login'));
                    }}
                    className="text-xs font-medium text-slate-500 dark:text-[#848E9C] hover:text-[#F0B90B] transition-colors cursor-pointer"
                  >
                    {isLoginMode
                      ? 'First-time setup on a fresh node? Initialize Admin Access'
                      : 'Already initialized? Switch to Sign In'}
                  </button>
                </div>
              )}
            </form>
          )}
        </div>
      </div>

      <div className="max-w-md w-full mx-auto text-center text-[11px] text-slate-400 dark:text-[#848E9C]">
        CryptoHub Institutional Custody & Operations Gateway
      </div>
    </div>
  );
}
