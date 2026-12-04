import { useEffect, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';

interface AdminLoginPageProps {
  onSuccess: (token: string, email: string) => void;
  onBackToExchange: () => void;
}

export function AdminLoginPage({ onSuccess, onBackToExchange }: AdminLoginPageProps) {
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    fetch('/api/admin/status')
      .then((res) => res.json())
      .then((data: { configured?: boolean; emailHint?: string }) => {
        if (!mounted) return;
        setConfigured(Boolean(data.configured));
        if (data.emailHint) {
          setEmail(data.emailHint);
        }
      })
      .catch(() => {
        if (mounted) setConfigured(true);
      })
      .finally(() => {
        if (mounted) setLoadingStatus(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!configured && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = configured ? '/api/admin/login' : '/api/admin/bootstrap';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = (await res.json()) as { token?: string; email?: string; error?: string };
      if (!res.ok || !data.token) {
        setError(data.error || 'Authentication failed.');
        return;
      }
      onSuccess(data.token, data.email || email.trim());
    } catch {
      setError('Unable to reach authentication server.');
    } finally {
      setSubmitting(false);
    }
  };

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
        <span className="font-mono text-xs text-slate-400 dark:text-[#848E9C]">/admin</span>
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
              {configured ? 'Admin Console Sign In' : 'Initialize Admin Access'}
            </h1>
            <p className="text-xs text-slate-500 dark:text-[#848E9C] leading-relaxed">
              {configured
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
                  {configured ? 'Password' : 'Create Admin Password (min 8 chars)'}
                </label>
                <div className="relative">
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete={configured ? 'current-password' : 'new-password'}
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

              {!configured && (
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
                  : configured
                  ? 'Sign In to Admin Console'
                  : 'Claim Admin Access & Enter'}
              </button>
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
