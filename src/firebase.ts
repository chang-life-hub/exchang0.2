import { getApp, getApps, initializeApp, type FirebaseError } from 'firebase/app';
import {
  applyActionCode,
  checkActionCode,
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getAuth,
  reauthenticateWithCredential,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  updateProfile,
  type ActionCodeSettings,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../firebase-applet-config.json';
import type {
  AuthUserProfile,
  PlanOrder,
  SupportTicket,
  TreasuryTx,
} from './types/crypto';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
auth.useDeviceLanguage();

export const RESEND_COOLDOWN_SECONDS = 60;
const RESEND_WINDOW_MS = 15 * 60 * 1000;
const MAX_RESENDS_PER_WINDOW = 5;
const RATE_LIMIT_STORAGE_PREFIX = 'cryptohub_fb_verify_rl_';

export interface FirebaseSessionPayload {
  token: string;
  user: AuthUserProfile;
  orders: PlanOrder[];
  transactions: TreasuryTx[];
  supportTickets: SupportTicket[];
}

export interface ResendRateLimitStatus {
  cooldownRemaining: number;
  attemptsInWindow: number;
  maxAttempts: number;
  rateLimited: boolean;
  windowResetSeconds: number;
}

interface StoredRateLimit {
  lastSentAt: number;
  timestamps: number[];
}

function readRateLimit(email: string): StoredRateLimit {
  const key = `${RATE_LIMIT_STORAGE_PREFIX}${email.trim().toLowerCase()}`;
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) {
      return { lastSentAt: 0, timestamps: [] };
    }
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return { lastSentAt: 0, timestamps: [] };
    const parsed = JSON.parse(raw) as Partial<StoredRateLimit>;
    const now = Date.now();
    const timestamps = Array.isArray(parsed.timestamps)
      ? parsed.timestamps.filter((t) => typeof t === 'number' && now - t < RESEND_WINDOW_MS)
      : [];
    return {
      lastSentAt: typeof parsed.lastSentAt === 'number' ? parsed.lastSentAt : 0,
      timestamps,
    };
  } catch {
    return { lastSentAt: 0, timestamps: [] };
  }
}

function writeRateLimit(email: string, state: StoredRateLimit): void {
  const key = `${RATE_LIMIT_STORAGE_PREFIX}${email.trim().toLowerCase()}`;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(key, JSON.stringify(state));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function getResendRateLimitStatus(email: string): ResendRateLimitStatus {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) {
    return {
      cooldownRemaining: 0,
      attemptsInWindow: 0,
      maxAttempts: MAX_RESENDS_PER_WINDOW,
      rateLimited: false,
      windowResetSeconds: 0,
    };
  }
  const now = Date.now();
  const state = readRateLimit(cleanEmail);
  const elapsedSec = Math.floor((now - state.lastSentAt) / 1000);
  const cooldownRemaining = state.lastSentAt > 0 ? Math.max(0, RESEND_COOLDOWN_SECONDS - elapsedSec) : 0;
  const attemptsInWindow = state.timestamps.length;
  const rateLimited = attemptsInWindow >= MAX_RESENDS_PER_WINDOW;
  const oldest = state.timestamps[0] ?? now;
  const windowResetSeconds = rateLimited
    ? Math.max(1, Math.ceil((oldest + RESEND_WINDOW_MS - now) / 1000))
    : 0;

  return {
    cooldownRemaining,
    attemptsInWindow,
    maxAttempts: MAX_RESENDS_PER_WINDOW,
    rateLimited,
    windowResetSeconds,
  };
}

export function recordResendAttempt(email: string): ResendRateLimitStatus {
  const cleanEmail = email.trim().toLowerCase();
  const now = Date.now();
  const prev = readRateLimit(cleanEmail);
  const next: StoredRateLimit = {
    lastSentAt: now,
    timestamps: [...prev.timestamps, now],
  };
  writeRateLimit(cleanEmail, next);
  return getResendRateLimitStatus(cleanEmail);
}

export function getVerificationActionCodeSettings(email?: string): ActionCodeSettings {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : `https://${firebaseConfig.authDomain}`;
  const url = new URL('/verify-email', origin);
  if (email) {
    url.searchParams.set('email', email.trim().toLowerCase());
  }
  return {
    url: url.toString(),
    handleCodeInApp: true,
  };
}

async function sendVerificationWithActionFallback(user: User, email?: string): Promise<void> {
  const actionCodeSettings = getVerificationActionCodeSettings(email || user.email || undefined);
  try {
    await sendEmailVerification(user, actionCodeSettings);
  } catch (err) {
    const code = (err as FirebaseError)?.code || '';
    if (code === 'auth/unauthorized-continue-uri' || code === 'auth/invalid-continue-uri') {
      await sendEmailVerification(user);
      return;
    }
    throw err;
  }
}

export function mapFirebaseAuthError(err: unknown): string {
  const fbErr = err as Partial<FirebaseError> | undefined;
  const code = fbErr?.code || '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Please sign in to continue or resend your verification email.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address (Gmail, Outlook, Yahoo, or work email).';
    case 'auth/weak-password':
      return 'Password is too weak. Use at least 8 characters with letters and numbers.';
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Invalid email or password. Please check your credentials and try again.';
    case 'auth/user-not-found':
      return 'No account found for this email address. Please create an account first.';
    case 'auth/user-disabled':
      return 'This account has been disabled by security administration.';
    case 'auth/too-many-requests':
      return 'Too many attempts detected. For security, please wait a couple of minutes before trying again.';
    case 'auth/expired-action-code':
      return 'This verification link has expired. Please request a fresh verification email.';
    case 'auth/invalid-action-code':
      return 'This verification link is invalid or has already been used.';
    case 'auth/operation-not-allowed':
      return 'Email/Password authentication is not yet enabled in Firebase Console (Authentication -> Sign-in method -> Email/Password).';
    case 'auth/network-request-failed':
      return 'Network error communicating with Firebase Authentication. Please check your connection.';
    default:
      return fbErr?.message || 'Authentication failed. Please try again.';
  }
}

async function parseJsonSafe<T>(res: Response): Promise<T> {
  const raw = await res.text();
  try {
    return (raw ? JSON.parse(raw) : {}) as T;
  } catch {
    return {} as T;
  }
}

export async function registerWithFirebaseEmailVerification(params: {
  name: string;
  email: string;
  phone: string;
  country: string;
  password: string;
}): Promise<{ user: User; email: string }> {
  const cleanEmail = params.email.trim().toLowerCase();
  const cred = await createUserWithEmailAndPassword(auth, cleanEmail, params.password);

  try {
    await updateProfile(cred.user, { displayName: params.name.trim() });
  } catch {
    // Non-fatal profile display name update failure
  }

  await sendVerificationWithActionFallback(cred.user, cleanEmail);
  recordResendAttempt(cleanEmail);

  const idToken = await cred.user.getIdToken();
  const res = await fetch('/api/auth/firebase/register-profile', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      idToken,
      name: params.name.trim(),
      phone: params.phone.trim(),
      country: params.country.trim(),
    }),
  });
  const data = await parseJsonSafe<{ error?: string }>(res);
  if (!res.ok) {
    throw new Error(data.error || `Failed to save account profile (HTTP ${res.status}).`);
  }

  return { user: cred.user, email: cleanEmail };
}

export async function exchangeFirebaseIdTokenForSession(
  user: User
): Promise<FirebaseSessionPayload> {
  const idToken = await user.getIdToken(true);
  const res = await fetch('/api/auth/firebase/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken }),
  });
  const data = await parseJsonSafe<Partial<FirebaseSessionPayload> & { error?: string; code?: string }>(
    res
  );
  if (!res.ok || !data.token || !data.user) {
    const err = new Error(data.error || `Unable to establish verified session (HTTP ${res.status}).`);
    (err as Error & { code?: string }).code = data.code;
    throw err;
  }
  return {
    token: data.token,
    user: data.user,
    orders: data.orders || [],
    transactions: data.transactions || [],
    supportTickets: data.supportTickets || [],
  };
}

export async function signInWithFirebaseAndCheckVerification(params: {
  email: string;
  password: string;
}): Promise<
  | { verified: true; session: FirebaseSessionPayload }
  | { verified: false; user: User; email: string }
> {
  const cleanEmail = params.email.trim().toLowerCase();
  const cred = await signInWithEmailAndPassword(auth, cleanEmail, params.password);
  await cred.user.reload();
  const refreshedUser = auth.currentUser ?? cred.user;

  if (!refreshedUser.emailVerified) {
    return {
      verified: false,
      user: refreshedUser,
      email: refreshedUser.email || cleanEmail,
    };
  }

  const session = await exchangeFirebaseIdTokenForSession(refreshedUser);
  return { verified: true, session };
}

export async function refreshFirebaseVerificationState(): Promise<{
  hasUser: boolean;
  emailVerified: boolean;
  email: string | null;
  session?: FirebaseSessionPayload;
}> {
  const current = auth.currentUser;
  if (!current) {
    return { hasUser: false, emailVerified: false, email: null };
  }
  await current.reload();
  const fresh = auth.currentUser ?? current;
  if (!fresh.emailVerified) {
    return {
      hasUser: true,
      emailVerified: false,
      email: fresh.email,
    };
  }
  const session = await exchangeFirebaseIdTokenForSession(fresh);
  return {
    hasUser: true,
    emailVerified: true,
    email: fresh.email,
    session,
  };
}

export async function resendFirebaseVerificationEmail(emailHint?: string): Promise<ResendRateLimitStatus> {
  const current = auth.currentUser;
  if (!current) {
    throw new Error('Please sign in with your email and password first so we can resend your verification link.');
  }
  const targetEmail = (current.email || emailHint || '').trim().toLowerCase();
  const rl = getResendRateLimitStatus(targetEmail);

  if (rl.rateLimited) {
    throw new Error(
      `Verification resend limit reached (${rl.maxAttempts} emails per 15 minutes). Please wait ${Math.ceil(
        rl.windowResetSeconds / 60
      )} minute(s) before requesting another link.`
    );
  }
  if (rl.cooldownRemaining > 0) {
    throw new Error(`Please wait ${rl.cooldownRemaining} seconds before requesting another verification email.`);
  }

  await current.reload();
  if (current.emailVerified) {
    throw new Error('ALREADY_VERIFIED');
  }

  await sendVerificationWithActionFallback(current, targetEmail);
  return recordResendAttempt(targetEmail);
}

export async function verifyFirebaseActionCode(oobCode: string): Promise<{
  status: 'verified' | 'expired' | 'invalid' | 'error';
  email?: string;
  message: string;
  session?: FirebaseSessionPayload;
}> {
  let targetEmail: string | undefined;
  try {
    const info = await checkActionCode(auth, oobCode);
    targetEmail = info.data.email || undefined;
    await applyActionCode(auth, oobCode);

    if (auth.currentUser) {
      await auth.currentUser.reload();
      if (auth.currentUser.emailVerified) {
        const session = await exchangeFirebaseIdTokenForSession(auth.currentUser);
        return {
          status: 'verified',
          email: auth.currentUser.email || targetEmail,
          message: 'Your email address has been verified and confirmed.',
          session,
        };
      }
    }

    return {
      status: 'verified',
      email: targetEmail,
      message: 'Your email address is now verified. Sign in to access your CryptoHub dashboard.',
    };
  } catch (err) {
    const code = (err as FirebaseError)?.code || '';
    // If currentUser is already verified (e.g. link clicked twice in same session), resolve cleanly
    if (auth.currentUser) {
      try {
        await auth.currentUser.reload();
        if (auth.currentUser.emailVerified) {
          const session = await exchangeFirebaseIdTokenForSession(auth.currentUser);
          return {
            status: 'verified',
            email: auth.currentUser.email || targetEmail,
            message: 'Your email is already verified! Signing you in to your dashboard.',
            session,
          };
        }
      } catch {
        // Proceed to standard error classification
      }
    }

    if (code === 'auth/expired-action-code') {
      return {
        status: 'expired',
        email: targetEmail,
        message: 'This verification link has expired. Verification links are valid for a limited time — please request a new verification email.',
      };
    }
    if (code === 'auth/invalid-action-code') {
      return {
        status: 'invalid',
        email: targetEmail,
        message: 'This verification link is invalid or has already been used. If you already verified your email, sign in to continue, or request a fresh link.',
      };
    }
    return {
      status: 'error',
      email: targetEmail,
      message: mapFirebaseAuthError(err),
    };
  }
}

export async function signOutFirebaseUser(): Promise<void> {
  try {
    await signOut(auth);
  } catch {
    // Ignore sign-out errors
  }
}

export async function syncFirebasePasswordChange(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) return;
  const credential = EmailAuthProvider.credential(user.email, currentPassword);
  await reauthenticateWithCredential(user, credential);
  await updatePassword(user, newPassword);
}
