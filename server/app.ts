import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { getApp as getAdminApp, getApps as getAdminApps, initializeApp as initAdminApp } from 'firebase-admin/app';
import { getAuth as getFirebaseAdminAuth } from 'firebase-admin/auth';
import { OFFICIAL_BTC_ADDRESS, OFFICIAL_TRC20_ADDRESS } from '../src/data/paymentWallets.ts';
import type {
  AdminAuditLog,
  AdminUser,
  AuthUserProfile,
  ConnectedWeb3Wallet,
  MembershipPlan,
  PlanOrder,
  PlatformControls,
  SavedUserWallets,
  StakingVault,
  SupportTicket,
  TreasuryTx,
} from '../src/types/crypto.ts';
import {
  getSupportInboxAddress,
  isEmailConfigured,
  sendOtpEmail,
  sendSupportReplyToUser,
  sendSupportTicketToAdmin,
  sendVerificationLinkEmail,
  verifyEmailTransport,
} from './mailer.ts';
import { getLiveMarketSnapshot } from './markets.ts';
import {
  appendAuditLogEntry,
  appendSupportTicketMessage,
  createPlanOrder,
  createSupportTicket,
  createTreasuryTx,
  createUser,
  deleteOtpChallenge,
  deleteOtpChallengesByEmail,
  deleteUserById,
  findLatestOtpChallengeByEmail,
  findPlanOrderById,
  findSupportTicketById,
  findTreasuryTxById,
  findUserByEmail,
  findUserByFirebaseUid,
  findUserById,
  findUserByUid,
  generateUniqueUid,
  getAdminConsoleSnapshot,
  getClaimedAdmin,
  getOtpChallenge,
  getPublicConfig,
  getStorageInfo,
  getUserPassword,
  getUserWithdrawPin,
  incrementOtpAttempts,
  listPlanOrders,
  listSupportTickets,
  listTreasuryTxs,
  listUsers,
  removeConnectedWeb3Wallet,
  saveClaimedAdmin,
  saveConnectedWeb3Wallet,
  saveOtpChallenge,
  setUserPassword,
  setUserWithdrawPin,
  toggleControl,
  updatePlanConfig,
  updatePlanOrderStatus,
  updateTelegramUsername,
  updateTreasuryTxStatus,
  updateUserFields,
  updateVaultConfig,
  type StoredPasswordRecord,
} from './store.ts';

const RUNTIME_EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getFirebaseProjectId(): string {
  try {
    const configPath = new URL('../firebase-applet-config.json', import.meta.url);
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    return (parsed.projectId || '').trim();
  } catch {
    return (process.env.FIREBASE_PROJECT_ID || '').trim();
  }
}

function getFirebaseVerifierAuth() {
  const projectId = getFirebaseProjectId();
  const app = getAdminApps().length
    ? getAdminApp()
    : initAdminApp(projectId ? { projectId } : undefined);
  return getFirebaseAdminAuth(app);
}
const SESSION_SEED =
  process.env.VERCEL_PROJECT_ID ||
  process.env.ADMIN_PASSCODE ||
  process.env.ADMIN_PASSWORD ||
  process.env.exchang_ADMIN_PASSWORD ||
  process.env.MONGODB_URI ||
  process.env.SMTP_PASS ||
  process.env.VERCEL_PROJECT_PRODUCTION_URL;

const SESSION_SECRET =
  process.env.SESSION_SECRET ||
  process.env.exchang_SESSION_SECRET ||
  (SESSION_SEED
    ? crypto.createHash('sha256').update(`cryptohub-session:${SESSION_SEED}`).digest('hex')
    : RUNTIME_EPHEMERAL_SECRET);

function getConfiguredAdminEnv() {
  const email = (process.env.ADMIN_EMAIL || process.env.exchang_ADMIN_EMAIL || '')
    .trim()
    .toLowerCase();
  const passcode = (
    process.env.ADMIN_PASSCODE ||
    process.env.ADMIN_PASSWORD ||
    process.env.exchang_ADMIN_PASSWORD ||
    ''
  ).trim();
  return { email, passcode };
}

interface SessionPayload {
  role: 'admin' | 'user' | 'pending-verify';
  sub: string;
  email: string;
  exp: number;
  profile?: AuthUserProfile;
}

function nowStamp(): string {
  const now = new Date();
  const datePart = now.toISOString().slice(0, 10);
  const timePart = now.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return `${datePart} ${timePart}`;
}

async function addAudit(
  actor: string,
  module: AdminAuditLog['module'],
  action: string,
  target: string,
  severity: AdminAuditLog['severity'] = 'info'
): Promise<AdminAuditLog[]> {
  return appendAuditLogEntry({
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    actor,
    module,
    action,
    target,
    severity,
    timestamp: nowStamp(),
  });
}

function hashSecret(secret: string, salt?: string): StoredPasswordRecord {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, actualSalt, 64).toString('hex');
  return { salt: actualSalt, hash: derived };
}

function verifySecretHash(secret: string, record: StoredPasswordRecord): boolean {
  const derived = crypto.scryptSync(secret, record.salt, 64);
  const expected = Buffer.from(record.hash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function safeStringEqual(a: string, b: string): boolean {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function signSession(payload: Omit<SessionPayload, 'exp'>, ttlMs = 12 * 60 * 60 * 1000): string {
  const full: SessionPayload = { ...payload, exp: Date.now() + ttlMs };
  const body = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifySession(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  if (!safeStringEqual(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed || typeof parsed.exp !== 'number' || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function extractBearer(req: Request): string | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  return auth.slice(7).trim();
}

function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    void fn(req, res, next).catch(next);
  };
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const token = extractBearer(req);
  if (!token) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  const session = verifySession(token);
  if (!session || session.role !== 'admin') {
    res.status(401).json({ error: 'Invalid or expired admin session.' });
    return;
  }
  res.locals.session = session;
  next();
}

const requireUser = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  const token = extractBearer(req);
  if (!token) {
    res.status(401).json({ error: 'Account sign-in required.' });
    return;
  }
  const session = verifySession(token);
  if (!session || session.role !== 'user') {
    res.status(401).json({ error: 'Invalid or expired user session.' });
    return;
  }
  let user = await findUserById(session.sub);
  if (!user && session.profile && session.profile.id === session.sub) {
    user = {
      ...session.profile,
      volume30d: 0,
      riskScore: 'Low',
      lastActive: 'Just now',
    };
    await createUser(user);
  }
  if (!user) {
    res.status(401).json({ error: 'Account not found. Please sign in again.' });
    return;
  }
  if (user.emailVerified === false) {
    res.status(403).json({
      code: 'EMAIL_NOT_VERIFIED',
      error: 'Please verify your email address before accessing protected account features.',
    });
    return;
  }
  res.locals.session = session;
  res.locals.user = user;
  next();
});

function toAuthProfile(u: AdminUser): AuthUserProfile {
  return {
    id: u.id,
    uid: u.uid,
    name: u.name,
    email: u.email,
    phone: u.phone,
    country: u.country,
    planId: u.planId,
    kycStatus: u.kycStatus,
    accountStatus: u.accountStatus,
    usdtBalance: u.usdtBalance,
    joinedAt: u.joinedAt,
    kycDocType: u.kycDocType,
    kycDocNumber: u.kycDocNumber,
    profileAvatar: u.profileAvatar,
    kycSelfieImage: u.kycSelfieImage,
    kycIdFrontImage: u.kycIdFrontImage,
    kycIdBackImage: u.kycIdBackImage,
    savedWallets: u.savedWallets,
    hasWithdrawPin: Boolean(u.hasWithdrawPin),
    twoFactorEnabled: u.twoFactorEnabled !== false,
    firebaseUid: u.firebaseUid,
    emailVerified: u.emailVerified !== false,
    web3WalletAddress: u.web3WalletAddress,
    web3ChainName: u.web3ChainName,
  };
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return email;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${'*'.repeat(Math.max(2, local.length - visible.length))}@${domain}`;
}

function isSafeImageDataUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (value.length > 1_400_000) return false;
  return /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(value.trim());
}

async function issueAndDeliverOtp(params: {
  email: string;
  purpose: 'signup' | 'login';
  recipientName?: string;
}): Promise<
  | {
      ok: true;
      challengeId: string;
      maskedEmail: string;
      delivery: 'email' | 'preview';
      previewCode?: string;
      deliveryNote?: string;
    }
  | {
      ok: false;
      error: string;
    }
> {
  const code = String(crypto.randomInt(100000, 999999));
  const challengeId = `otp-${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
  const hashed = hashSecret(code);
  await saveOtpChallenge({
    id: challengeId,
    email: params.email,
    purpose: params.purpose,
    salt: hashed.salt,
    hash: hashed.hash,
    expiresAt: Date.now() + 10 * 60 * 1000,
    attempts: 0,
  });

  const emailConfigured = isEmailConfigured();
  if (emailConfigured) {
    const sentRes = await sendOtpEmail({
      to: params.email,
      code,
      purpose: params.purpose,
      recipientName: params.recipientName,
    });
    if (sentRes.sent) {
      return {
        ok: true,
        challengeId,
        maskedEmail: maskEmail(params.email),
        delivery: 'email',
      };
    }
    if (sentRes.sandboxRestricted) {
      return {
        ok: true,
        challengeId,
        maskedEmail: maskEmail(params.email),
        delivery: 'preview',
        previewCode: code,
        deliveryNote:
          'Resend testing sender only delivers emails to changyoirlife00@gmail.com until a verified domain (SMTP_FROM_EMAIL) or Gmail SMTP is set. Use this code to complete 2FA.',
      };
    }
    await deleteOtpChallenge(challengeId);
    return {
      ok: false,
      error: `Email 2FA could not be sent (${sentRes.reason || 'SMTP delivery error'}). Verify SMTP_USER and App Password.`,
    };
  }

  return {
    ok: true,
    challengeId,
    maskedEmail: maskEmail(params.email),
    delivery: 'preview',
    previewCode: code,
  };
}

async function verifyOtpSubmission(params: {
  challengeId: string;
  email: string;
  purpose: 'signup' | 'login';
  otpCode: string;
}): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const challenge = await getOtpChallenge(params.challengeId);
  if (!challenge) {
    return { ok: false, status: 400, error: '2FA verification session expired. Please request a new code.' };
  }
  if (challenge.email !== params.email || challenge.purpose !== params.purpose) {
    return { ok: false, status: 400, error: '2FA verification challenge does not match this account.' };
  }
  if (Date.now() > challenge.expiresAt) {
    await deleteOtpChallenge(challenge.id);
    return { ok: false, status: 400, error: '2FA verification code expired. Please request a new code.' };
  }
  if (challenge.attempts >= 5) {
    await deleteOtpChallenge(challenge.id);
    return { ok: false, status: 429, error: 'Too many invalid 2FA attempts. Request a fresh code.' };
  }

  const cleanCode = params.otpCode.trim();
  if (!/^\d{6}$/.test(cleanCode) || !verifySecretHash(cleanCode, { salt: challenge.salt, hash: challenge.hash })) {
    await incrementOtpAttempts(challenge.id);
    return { ok: false, status: 401, error: 'Invalid 6-digit 2FA verification code.' };
  }

  await deleteOtpChallenge(challenge.id);
  return { ok: true };
}

const VERIFY_LINK_COOLDOWN_MS = 60 * 1000;
const VERIFY_LINK_WINDOW_MS = 15 * 60 * 1000;
const VERIFY_LINK_MAX_PER_WINDOW = 5;
const verifyLinkRateMap = new Map<string, { lastSentAt: number; timestamps: number[] }>();

function getVerifyLinkRateLimit(email: string) {
  const key = email.trim().toLowerCase();
  const now = Date.now();
  const entry = verifyLinkRateMap.get(key);
  if (!entry) {
    return {
      cooldownRemaining: 0,
      attemptsInWindow: 0,
      maxAttempts: VERIFY_LINK_MAX_PER_WINDOW,
      rateLimited: false,
      windowResetSeconds: 0,
    };
  }
  const recent = entry.timestamps.filter((t) => now - t < VERIFY_LINK_WINDOW_MS);
  if (recent.length !== entry.timestamps.length) {
    entry.timestamps = recent;
  }
  const cooldownRemaining = entry.lastSentAt
    ? Math.max(0, Math.ceil((entry.lastSentAt + VERIFY_LINK_COOLDOWN_MS - now) / 1000))
    : 0;
  const rateLimited = recent.length >= VERIFY_LINK_MAX_PER_WINDOW;
  const oldest = recent[0] ?? now;
  const windowResetSeconds = rateLimited
    ? Math.max(1, Math.ceil((oldest + VERIFY_LINK_WINDOW_MS - now) / 1000))
    : 0;
  return {
    cooldownRemaining,
    attemptsInWindow: recent.length,
    maxAttempts: VERIFY_LINK_MAX_PER_WINDOW,
    rateLimited,
    windowResetSeconds,
  };
}

function recordVerifyLinkSend(email: string) {
  const key = email.trim().toLowerCase();
  const now = Date.now();
  const prev = verifyLinkRateMap.get(key);
  const recent = prev ? prev.timestamps.filter((t) => now - t < VERIFY_LINK_WINDOW_MS) : [];
  recent.push(now);
  verifyLinkRateMap.set(key, { lastSentAt: now, timestamps: recent });
  return getVerifyLinkRateLimit(key);
}

function getAppOrigin(req: Request, bodyOrigin?: unknown): string {
  const rawBodyOrigin = typeof bodyOrigin === 'string' ? bodyOrigin.trim().replace(/\/+$/, '') : '';
  if (/^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(rawBodyOrigin)) {
    return rawBodyOrigin;
  }
  const headerOrigin = String(req.headers.origin || '').trim().replace(/\/+$/, '');
  if (/^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(headerOrigin)) {
    return headerOrigin;
  }
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  const forwardedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim();
  if (forwardedHost) {
    const proto =
      forwardedProto ||
      (forwardedHost.startsWith('localhost') || forwardedHost.startsWith('127.0.0.1') ? 'http' : 'https');
    return `${proto}://${forwardedHost}`;
  }
  const envUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (envUrl.startsWith('http://') || envUrl.startsWith('https://')) return envUrl;
  return 'http://localhost:3000';
}

async function issueAndSendVerificationLink(params: {
  user: AdminUser;
  origin: string;
}): Promise<{ sent: boolean; reason?: string }> {
  const linkId = `vlink-${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
  const rawSecret = crypto.randomBytes(24).toString('base64url');
  const hashedLink = hashSecret(rawSecret);

  const code = String(crypto.randomInt(100000, 999999));
  const codeId = `vcode-${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
  const hashedCode = hashSecret(code);

  await Promise.all([
    saveOtpChallenge({
      id: linkId,
      email: params.user.email,
      purpose: 'verify-link',
      salt: hashedLink.salt,
      hash: hashedLink.hash,
      expiresAt: Date.now() + 24 * 60 * 60 * 1000,
      attempts: 0,
    }),
    saveOtpChallenge({
      id: codeId,
      email: params.user.email,
      purpose: 'verify-code',
      salt: hashedCode.salt,
      hash: hashedCode.hash,
      expiresAt: Date.now() + 30 * 60 * 1000,
      attempts: 0,
    }),
  ]);

  const vtoken = `${linkId}.${rawSecret}`;
  const verificationUrl = `${params.origin}/verify-email?vtoken=${encodeURIComponent(vtoken)}`;

  const sentRes = await sendVerificationLinkEmail({
    to: params.user.email,
    verificationUrl,
    code,
    recipientName: params.user.name,
  });
  if (!sentRes.sent) {
    await Promise.all([deleteOtpChallenge(linkId), deleteOtpChallenge(codeId)]);
    return { sent: false, reason: sentRes.reason };
  }
  recordVerifyLinkSend(params.user.email);
  return { sent: true };
}

export function createApiApp() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  // ==================== LIVE MARKETS (COINMARKETCAP PROXY) ====================
  app.get(
    '/api/markets/live',
    asyncHandler(async (_req, res) => {
      const snapshot = await getLiveMarketSnapshot();
      res.json(snapshot);
    })
  );

  // ==================== PUBLIC CONFIG ====================
  app.get(
    '/api/public/config',
    asyncHandler(async (_req, res) => {
      const [config, storage] = await Promise.all([getPublicConfig(), getStorageInfo()]);
      res.json({
        plans: config.plans,
        vaults: config.vaults,
        platformControls: config.platformControls,
        telegramUsername: config.telegramUsername,
        supportEmail: getSupportInboxAddress(),
        emailConfigured: isEmailConfigured(),
        storageMode: storage.mode,
      });
    })
  );

  app.get(
    '/api/health/db',
    asyncHandler(async (_req, res) => {
      const storage = await getStorageInfo(true);
      const ok = !storage.configured || (storage.mode === 'mongodb' && storage.pingOk);
      res.status(ok ? 200 : 503).json({
        ok,
        storageMode: storage.mode,
        mongoConfigured: storage.configured,
        pingOk: storage.pingOk,
        usersCount: storage.usersCount,
        ...(storage.error ? { reason: storage.error } : {}),
        message: storage.mode === 'mongodb'
          ? 'MongoDB Atlas connected and ready.'
          : storage.configured
          ? 'MONGODB_URI is set, but MongoDB Atlas connection failed. Verify credentials and Atlas Network Access (0.0.0.0/0).'
          : 'MONGODB_URI is not set yet; running on temporary in-memory fallback.',
      });
    })
  );

  app.get(
    '/api/health/email',
    asyncHandler(async (_req, res) => {
      const status = await verifyEmailTransport();
      res.status(status.configured && !status.verified ? 502 : 200).json(status);
    })
  );

  // ==================== FIREBASE AUTHENTICATION & EMAIL VERIFICATION ====================
  app.post(
    '/api/auth/firebase/register-profile',
    asyncHandler(async (req, res) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const idToken = String(body.idToken ?? '').trim();
      const name = String(body.name ?? '').trim();
      const phone = String(body.phone ?? '').trim();
      const country = String(body.country ?? '').trim();

      if (!idToken) {
        res.status(401).json({ error: 'Firebase authentication token is required.' });
        return;
      }

      let decoded;
      try {
        decoded = await getFirebaseVerifierAuth().verifyIdToken(idToken);
      } catch {
        res.status(401).json({ error: 'Invalid or expired Firebase authentication token.' });
        return;
      }

      const email = String(decoded.email || '').trim().toLowerCase();
      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'A valid verified email address is required.' });
        return;
      }
      if (name.length < 2) {
        res.status(400).json({ error: 'Please enter your full name.' });
        return;
      }
      if (phone.length < 7) {
        res.status(400).json({ error: 'Please enter a valid phone number with country code.' });
        return;
      }
      if (!country || country.toLowerCase() === 'other') {
        res.status(400).json({ error: 'Please select your country from the list.' });
        return;
      }

      const emailVerified = decoded.email_verified === true;
      let user =
        (await findUserByFirebaseUid(decoded.uid)) ?? (await findUserByEmail(email));

      if (!user) {
        const uid = await generateUniqueUid();
        user = {
          id: `usr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
          uid,
          firebaseUid: decoded.uid,
          emailVerified,
          name,
          email,
          phone,
          country,
          planId: 'starter',
          kycStatus: 'pending',
          accountStatus: 'active',
          usdtBalance: 0,
          volume30d: 0,
          riskScore: 'Low',
          joinedAt: new Date().toISOString().slice(0, 10),
          lastActive: emailVerified ? 'Just now' : 'Pending email verification',
          twoFactorEnabled: true,
          hasWithdrawPin: false,
        };
        await createUser(user);
        await addAudit(
          'Registration',
          'Users',
          `Registered via Firebase Auth (${email} · ${emailVerified ? 'Verified' : 'Awaiting verification'})`,
          `${user.uid} · ${user.name}`,
          'info'
        );
      } else {
        user =
          (await updateUserFields(user.id, {
            firebaseUid: decoded.uid,
            emailVerified: user.emailVerified === true || emailVerified,
            name,
            phone,
            country,
          })) ?? user;
      }

      res.status(201).json({
        ok: true,
        uid: user.uid,
        emailVerified: Boolean(user.emailVerified),
      });
    })
  );

  app.post(
    '/api/auth/firebase/session',
    asyncHandler(async (req, res) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const idToken = String(body.idToken ?? '').trim();
      if (!idToken) {
        res.status(401).json({ error: 'Firebase authentication token is required.' });
        return;
      }

      let decoded;
      try {
        decoded = await getFirebaseVerifierAuth().verifyIdToken(idToken);
      } catch {
        res.status(401).json({ error: 'Invalid or expired Firebase authentication token.' });
        return;
      }

      const email = String(decoded.email || '').trim().toLowerCase();
      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'Firebase account email is missing or invalid.' });
        return;
      }

      // Strict server-side enforcement: unverified users CANNOT receive a dashboard session
      if (decoded.email_verified !== true) {
        res.status(403).json({
          code: 'EMAIL_NOT_VERIFIED',
          error:
            'Your email address has not been verified yet. Please click the Firebase verification link sent to your inbox.',
        });
        return;
      }

      let user =
        (await findUserByFirebaseUid(decoded.uid)) ?? (await findUserByEmail(email));

      if (!user) {
        const uid = await generateUniqueUid();
        const fallbackName = String(decoded.name || email.split('@')[0] || 'CryptoHub Trader').trim();
        user = {
          id: `usr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
          uid,
          firebaseUid: decoded.uid,
          emailVerified: true,
          name: fallbackName,
          email,
          phone: 'Not provided',
          country: 'United Arab Emirates',
          planId: 'starter',
          kycStatus: 'pending',
          accountStatus: 'active',
          usdtBalance: 0,
          volume30d: 0,
          riskScore: 'Low',
          joinedAt: new Date().toISOString().slice(0, 10),
          lastActive: 'Just now',
          twoFactorEnabled: true,
          hasWithdrawPin: false,
        };
        await createUser(user);
        await addAudit(
          'Registration',
          'Users',
          `Verified Firebase user initialized (${email})`,
          `${user.uid} · ${user.name}`,
          'info'
        );
      } else {
        if (user.accountStatus === 'frozen') {
          res.status(403).json({
            error: 'Account is temporarily frozen by Compliance. Contact support.',
          });
          return;
        }
        const wasVerified = user.emailVerified === true;
        user =
          (await updateUserFields(user.id, {
            firebaseUid: decoded.uid,
            emailVerified: true,
            lastActive: 'Just now',
          })) ?? { ...user, firebaseUid: decoded.uid, emailVerified: true };
        if (!wasVerified) {
          await addAudit(
            user.name,
            'Users',
            `Email address verified via Firebase Auth (${email})`,
            `${user.uid} · Verified`,
            'info'
          );
        }
      }

      const pin = await getUserWithdrawPin(user.id);
      const enriched: AdminUser = {
        ...user,
        emailVerified: true,
        hasWithdrawPin: Boolean(pin || user.hasWithdrawPin),
      };
      const profile = toAuthProfile(enriched);
      const token = signSession({
        role: 'user',
        sub: enriched.id,
        email: enriched.email,
        profile,
      });

      const [orders, transactions, supportTickets] = await Promise.all([
        listPlanOrders(enriched.id),
        listTreasuryTxs(enriched.uid),
        listSupportTickets(enriched.id),
      ]);

      res.json({
        token,
        user: profile,
        orders,
        transactions,
        supportTickets,
      });
    })
  );

  // ==================== USER AUTH WITH 2FA ====================
  app.post(
    '/api/auth/signup/request-otp',
    asyncHandler(async (req, res) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const name = String(body.name ?? '').trim();
      const email = String(body.email ?? '').trim().toLowerCase();
      const phone = String(body.phone ?? '').trim();
      const password = String(body.password ?? '');

      if (name.length < 2) {
        res.status(400).json({ error: 'Please enter your full name.' });
        return;
      }
      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      if (phone.length < 7) {
        res.status(400).json({ error: 'Please enter a valid phone number with country code.' });
        return;
      }
      if (password.length < 8) {
        res.status(400).json({ error: 'Password must be at least 8 characters.' });
        return;
      }

      const existing = await findUserByEmail(email);
      if (existing) {
        res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
        return;
      }

      const challenge = await issueAndDeliverOtp({
        email,
        purpose: 'signup',
        recipientName: name,
      });
      if (!challenge.ok) {
        res.status(502).json({ error: challenge.error });
        return;
      }
      res.json({
        requires2fa: true,
        challengeId: challenge.challengeId,
        maskedEmail: challenge.maskedEmail,
        delivery: challenge.delivery,
        ...(challenge.previewCode ? { previewCode: challenge.previewCode } : {}),
        ...(challenge.deliveryNote ? { deliveryNote: challenge.deliveryNote } : {}),
      });
    })
  );

  app.post(
    '/api/auth/signup',
    asyncHandler(async (req, res) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const name = String(body.name ?? '').trim();
      const email = String(body.email ?? '').trim().toLowerCase();
      const phone = String(body.phone ?? '').trim();
      const country = String(body.country ?? '').trim();
      const password = String(body.password ?? '');
      const challengeId = String(body.challengeId ?? '').trim();
      const otpCode = String(body.otpCode ?? '').trim();

      if (name.length < 2) {
        res.status(400).json({ error: 'Please enter your full name.' });
        return;
      }
      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }
      if (phone.length < 7) {
        res.status(400).json({ error: 'Please enter a valid phone number with country code.' });
        return;
      }
      if (!country || country.toLowerCase() === 'other') {
        res.status(400).json({ error: 'Please select your country from the list.' });
        return;
      }
      if (password.length < 8) {
        res.status(400).json({ error: 'Password must be at least 8 characters.' });
        return;
      }

      const otpCheck = await verifyOtpSubmission({
        challengeId,
        email,
        purpose: 'signup',
        otpCode,
      });
      if (!otpCheck.ok) {
        res.status(otpCheck.status).json({ error: otpCheck.error });
        return;
      }

      const existing = await findUserByEmail(email);
      if (existing) {
        res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
        return;
      }

      const uid = await generateUniqueUid();
      const newUser: AdminUser = {
        id: `usr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        uid,
        name,
        email,
        phone,
        country,
        planId: 'starter',
        kycStatus: 'pending',
        accountStatus: 'active',
        usdtBalance: 0,
        volume30d: 0,
        riskScore: 'Low',
        joinedAt: new Date().toISOString().slice(0, 10),
        lastActive: 'Just now',
        twoFactorEnabled: true,
        hasWithdrawPin: false,
      };

      await createUser(newUser, hashSecret(password));
      await addAudit(
        'Registration',
        'Users',
        `New 2FA-verified trader registered (${email} · ${phone})`,
        `${newUser.uid} · ${newUser.name}`,
        'info'
      );

      const profile = toAuthProfile(newUser);
      const token = signSession({ role: 'user', sub: newUser.id, email: newUser.email, profile });
      res.status(201).json({
        token,
        user: profile,
        orders: [],
        transactions: [],
        supportTickets: [],
      });
    })
  );

  // ==================== BRANDED LINK VERIFICATION AUTH ====================
  app.post(
    '/api/auth/register',
    asyncHandler(async (req, res) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const name = String(body.name ?? '').trim();
      const email = String(body.email ?? '').trim().toLowerCase();
      const phone = String(body.phone ?? '').trim();
      const country = String(body.country ?? '').trim();
      const password = String(body.password ?? '');

      if (name.length < 2) {
        res.status(400).json({ error: 'Please enter your full legal name.' });
        return;
      }
      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'Please enter a valid email address (Gmail, Outlook, Yahoo, or work email).' });
        return;
      }
      if (phone.length < 7) {
        res.status(400).json({ error: 'Please enter a valid phone number with country code.' });
        return;
      }
      if (!country || country.toLowerCase() === 'other') {
        res.status(400).json({ error: 'Please select your country from the list.' });
        return;
      }
      if (password.length < 8) {
        res.status(400).json({ error: 'Password must be at least 8 characters.' });
        return;
      }

      const existing = await findUserByEmail(email);
      if (existing) {
        res.status(409).json({
          error:
            existing.emailVerified === false
              ? 'An account with this email is already awaiting verification. Please sign in to resend your verification link.'
              : 'An account with this email already exists. Please sign in.',
        });
        return;
      }

      const uid = await generateUniqueUid();
      const newUser: AdminUser = {
        id: `usr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        uid,
        emailVerified: false,
        name,
        email,
        phone,
        country,
        planId: 'starter',
        kycStatus: 'pending',
        accountStatus: 'active',
        usdtBalance: 0,
        volume30d: 0,
        riskScore: 'Low',
        joinedAt: new Date().toISOString().slice(0, 10),
        lastActive: 'Pending email verification',
        twoFactorEnabled: true,
        hasWithdrawPin: false,
      };

      await createUser(newUser, hashSecret(password));
      const origin = getAppOrigin(req, body.origin);
      const delivery = await issueAndSendVerificationLink({ user: newUser, origin });

      if (!delivery.sent) {
        await deleteUserById(newUser.id);
        res.status(502).json({
          error: `Unable to send verification email (${delivery.reason || 'SMTP delivery error'}). Please check email settings and try again.`,
        });
        return;
      }

      await addAudit(
        'Registration',
        'Users',
        `Registered & sent branded verification link (${email})`,
        `${newUser.uid} · ${newUser.name}`,
        'info'
      );

      const pendingToken = signSession(
        { role: 'pending-verify', sub: newUser.id, email: newUser.email },
        2 * 60 * 60 * 1000
      );
      const rateLimit = getVerifyLinkRateLimit(newUser.email);

      res.status(201).json({
        ok: true,
        email: newUser.email,
        maskedEmail: maskEmail(newUser.email),
        pendingToken,
        rateLimit,
      });
    })
  );

  app.post(
    '/api/auth/verify-email-link',
    asyncHandler(async (req, res) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const vtoken = String(body.vtoken ?? '').trim();
      const dotIdx = vtoken.indexOf('.');
      if (!vtoken || dotIdx <= 0 || dotIdx >= vtoken.length - 1) {
        res.status(400).json({
          status: 'invalid',
          message: 'This verification link is invalid or malformed. Please request a fresh verification link.',
        });
        return;
      }

      const linkId = vtoken.slice(0, dotIdx);
      const rawSecret = vtoken.slice(dotIdx + 1);
      const challenge = await getOtpChallenge(linkId);

      if (!challenge || challenge.purpose !== 'verify-link') {
        res.status(400).json({
          status: 'invalid',
          message:
            'This verification link is invalid or has already been used. If you already verified your email, sign in to access your dashboard.',
        });
        return;
      }

      if (Date.now() > challenge.expiresAt) {
        await deleteOtpChallenge(challenge.id);
        res.status(400).json({
          status: 'expired',
          email: challenge.email,
          message:
            'This verification link has expired (30-minute limit). Please request a new verification email.',
        });
        return;
      }

      if (!verifySecretHash(rawSecret, { salt: challenge.salt, hash: challenge.hash })) {
        await incrementOtpAttempts(challenge.id);
        res.status(400).json({
          status: 'invalid',
          email: challenge.email,
          message: 'This verification link is invalid or corrupted. Please request a new verification email.',
        });
        return;
      }

      const user = await findUserByEmail(challenge.email);
      if (!user) {
        await deleteOtpChallenge(challenge.id);
        res.status(404).json({
          status: 'invalid',
          message: 'No account found for this verification link. Please register again.',
        });
        return;
      }

      await deleteOtpChallengesByEmail(user.email, ['verify-link', 'verify-code']);

      if (user.accountStatus === 'frozen') {
        res.status(403).json({
          status: 'error',
          email: user.email,
          message: 'Account is temporarily frozen by Compliance. Contact support.',
        });
        return;
      }

      const updatedUser =
        (await updateUserFields(user.id, {
          emailVerified: true,
          lastActive: 'Just now',
        })) ?? { ...user, emailVerified: true };

      await addAudit(
        updatedUser.name,
        'Users',
        `Email address verified via CryptoHub link (${updatedUser.email})`,
        `${updatedUser.uid} · Verified`,
        'info'
      );

      const pin = await getUserWithdrawPin(updatedUser.id);
      const enriched: AdminUser = {
        ...updatedUser,
        emailVerified: true,
        hasWithdrawPin: Boolean(pin || updatedUser.hasWithdrawPin),
      };
      const profile = toAuthProfile(enriched);
      const token = signSession({
        role: 'user',
        sub: enriched.id,
        email: enriched.email,
        profile,
      });

      const [orders, transactions, supportTickets] = await Promise.all([
        listPlanOrders(enriched.id),
        listTreasuryTxs(enriched.uid),
        listSupportTickets(enriched.id),
      ]);

      res.json({
        status: 'verified',
        email: enriched.email,
        message: 'Your email address has been verified and confirmed.',
        token,
        user: profile,
        orders,
        transactions,
        supportTickets,
      });
    })
  );

  app.post(
    '/api/auth/verify-email-code',
    asyncHandler(async (req, res) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const pendingToken = String(body.pendingToken ?? '').trim();
      const rawEmail = String(body.email ?? '').trim().toLowerCase();
      const cleanCode = String(body.code ?? '').trim();

      let targetEmail = isValidEmail(rawEmail) ? rawEmail : '';
      if (pendingToken) {
        const pendingSession = verifySession(pendingToken);
        if (pendingSession && pendingSession.role === 'pending-verify') {
          targetEmail = pendingSession.email.toLowerCase();
        }
      }

      if (!targetEmail) {
        res.status(400).json({
          error: 'Email address is required to verify your code. Please sign in or register again.',
        });
        return;
      }
      if (!/^\d{6}$/.test(cleanCode)) {
        res.status(400).json({ error: 'Please enter the 6-digit verification code from your email.' });
        return;
      }

      const user = await findUserByEmail(targetEmail);
      if (!user) {
        res.status(404).json({ error: 'Account not found. Please register again.' });
        return;
      }
      if (user.accountStatus === 'frozen') {
        res.status(403).json({ error: 'Account is temporarily frozen by Compliance. Contact support.' });
        return;
      }

      const challenge = await findLatestOtpChallengeByEmail(user.email, 'verify-code');
      if (!challenge) {
        res.status(400).json({
          error: 'No active verification code found. Please click Resend Verification Email to get a new code.',
        });
        return;
      }
      if (Date.now() > challenge.expiresAt) {
        await deleteOtpChallenge(challenge.id);
        res.status(400).json({
          error: 'This verification code has expired (30-minute limit). Please request a new code.',
        });
        return;
      }
      if (challenge.attempts >= 5) {
        await deleteOtpChallenge(challenge.id);
        res.status(429).json({
          error: 'Too many invalid attempts. Please click Resend Verification Email to get a fresh code.',
        });
        return;
      }
      if (!verifySecretHash(cleanCode, { salt: challenge.salt, hash: challenge.hash })) {
        await incrementOtpAttempts(challenge.id);
        res.status(401).json({ error: 'Invalid 6-digit verification code. Please check your email and try again.' });
        return;
      }

      await deleteOtpChallengesByEmail(user.email, ['verify-link', 'verify-code']);

      const updatedUser =
        (await updateUserFields(user.id, {
          emailVerified: true,
          lastActive: 'Just now',
        })) ?? { ...user, emailVerified: true };

      await addAudit(
        updatedUser.name,
        'Users',
        `Email address verified via CryptoHub 6-digit code (${updatedUser.email})`,
        `${updatedUser.uid} · Verified`,
        'info'
      );

      const pin = await getUserWithdrawPin(updatedUser.id);
      const enriched: AdminUser = {
        ...updatedUser,
        emailVerified: true,
        hasWithdrawPin: Boolean(pin || updatedUser.hasWithdrawPin),
      };
      const profile = toAuthProfile(enriched);
      const token = signSession({
        role: 'user',
        sub: enriched.id,
        email: enriched.email,
        profile,
      });

      const [orders, transactions, supportTickets] = await Promise.all([
        listPlanOrders(enriched.id),
        listTreasuryTxs(enriched.uid),
        listSupportTickets(enriched.id),
      ]);

      res.json({
        status: 'verified',
        email: enriched.email,
        message: 'Your email address has been verified and confirmed.',
        token,
        user: profile,
        orders,
        transactions,
        supportTickets,
      });
    })
  );

  app.post(
    '/api/auth/resend-verification-link',
    asyncHandler(async (req, res) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const pendingToken = String(body.pendingToken ?? '').trim();
      const rawEmail = String(body.email ?? '').trim().toLowerCase();

      let user: AdminUser | null = null;
      if (pendingToken) {
        const pendingSession = verifySession(pendingToken);
        if (pendingSession && pendingSession.role === 'pending-verify') {
          user = await findUserById(pendingSession.sub);
        }
      }
      if (!user && isValidEmail(rawEmail)) {
        const candidate = await findUserByEmail(rawEmail);
        if (candidate && candidate.emailVerified === false) {
          user = candidate;
        } else if (candidate && candidate.emailVerified !== false) {
          res.status(409).json({
            code: 'ALREADY_VERIFIED',
            error: 'Your email is already verified. Please sign in to access your dashboard.',
          });
          return;
        }
      }

      if (!user) {
        res.status(401).json({
          error: 'No pending verification account found for this email. Please sign in or create an account first.',
        });
        return;
      }
      if (user.accountStatus === 'frozen') {
        res.status(403).json({ error: 'Account is temporarily frozen by Compliance. Contact support.' });
        return;
      }
      if (user.emailVerified !== false) {
        res.status(409).json({
          code: 'ALREADY_VERIFIED',
          error: 'Your email is already verified.',
        });
        return;
      }

      const rl = getVerifyLinkRateLimit(user.email);
      if (rl.rateLimited) {
        res.status(429).json({
          rateLimit: rl,
          error: `Verification resend limit reached (${rl.maxAttempts} emails per 15 minutes). Please wait ${Math.ceil(
            rl.windowResetSeconds / 60
          )} minute(s).`,
        });
        return;
      }
      if (rl.cooldownRemaining > 0) {
        res.status(429).json({
          rateLimit: rl,
          error: `Please wait ${rl.cooldownRemaining} seconds before requesting another verification email.`,
        });
        return;
      }

      const origin = getAppOrigin(req, body.origin);
      const delivery = await issueAndSendVerificationLink({ user, origin });
      if (!delivery.sent) {
        res.status(502).json({
          error: `Unable to send verification email (${delivery.reason || 'SMTP error'}).`,
        });
        return;
      }

      const freshPendingToken = signSession(
        { role: 'pending-verify', sub: user.id, email: user.email },
        2 * 60 * 60 * 1000
      );
      const updatedRl = getVerifyLinkRateLimit(user.email);
      res.json({
        ok: true,
        email: user.email,
        maskedEmail: maskEmail(user.email),
        pendingToken: freshPendingToken,
        rateLimit: updatedRl,
      });
    })
  );

  app.post(
    '/api/auth/verification-status',
    asyncHandler(async (req, res) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const pendingToken = String(body.pendingToken ?? '').trim();
      if (!pendingToken) {
        res.json({ hasUser: false, emailVerified: false });
        return;
      }

      const pendingSession = verifySession(pendingToken);
      if (!pendingSession || pendingSession.role !== 'pending-verify') {
        res.json({ hasUser: false, emailVerified: false });
        return;
      }

      const user = await findUserById(pendingSession.sub);
      if (!user) {
        res.json({ hasUser: false, emailVerified: false });
        return;
      }

      if (user.emailVerified === false) {
        res.json({
          hasUser: true,
          emailVerified: false,
          email: user.email,
          rateLimit: getVerifyLinkRateLimit(user.email),
        });
        return;
      }

      if (user.accountStatus === 'frozen') {
        res.status(403).json({ error: 'Account is temporarily frozen by Compliance.' });
        return;
      }

      const pin = await getUserWithdrawPin(user.id);
      const enriched: AdminUser = {
        ...user,
        emailVerified: true,
        hasWithdrawPin: Boolean(pin || user.hasWithdrawPin),
      };
      const profile = toAuthProfile(enriched);
      const token = signSession({
        role: 'user',
        sub: enriched.id,
        email: enriched.email,
        profile,
      });
      const [orders, transactions, supportTickets] = await Promise.all([
        listPlanOrders(enriched.id),
        listTreasuryTxs(enriched.uid),
        listSupportTickets(enriched.id),
      ]);

      res.json({
        hasUser: true,
        emailVerified: true,
        email: enriched.email,
        token,
        user: profile,
        orders,
        transactions,
        supportTickets,
      });
    })
  );

  app.post(
    '/api/auth/login',
    asyncHandler(async (req, res) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const email = String(body.email ?? '').trim().toLowerCase();
      const password = String(body.password ?? '');

      if (!isValidEmail(email) || !password) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      const user = await findUserByEmail(email);
      const cred = user ? await getUserPassword(user.id) : null;
      if (!user || !cred || !verifySecretHash(password, cred)) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }
      if (user.accountStatus === 'frozen') {
        res.status(403).json({ error: 'Account is temporarily frozen by Compliance. Contact support.' });
        return;
      }
      if (user.emailVerified === false) {
        const pendingToken = signSession(
          { role: 'pending-verify', sub: user.id, email: user.email },
          2 * 60 * 60 * 1000
        );
        res.status(403).json({
          code: 'EMAIL_NOT_VERIFIED',
          email: user.email,
          pendingToken,
          rateLimit: getVerifyLinkRateLimit(user.email),
          error:
            'Your email address has not been verified yet. Please click the Verify Your Email button sent to your inbox.',
        });
        return;
      }

      const updatedUser =
        (await updateUserFields(user.id, { lastActive: 'Just now' })) ?? user;
      const pin = await getUserWithdrawPin(updatedUser.id);
      const enriched: AdminUser = {
        ...updatedUser,
        emailVerified: true,
        hasWithdrawPin: Boolean(pin || updatedUser.hasWithdrawPin),
      };
      const profile = toAuthProfile(enriched);
      const token = signSession({
        role: 'user',
        sub: enriched.id,
        email: enriched.email,
        profile,
      });

      const [orders, transactions, supportTickets] = await Promise.all([
        listPlanOrders(enriched.id),
        listTreasuryTxs(enriched.uid),
        listSupportTickets(enriched.id),
      ]);

      res.json({
        token,
        user: profile,
        orders,
        transactions,
        supportTickets,
      });
    })
  );

  app.post(
    '/api/auth/login/verify-2fa',
    asyncHandler(async (req, res) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const email = String(body.email ?? '').trim().toLowerCase();
      const challengeId = String(body.challengeId ?? '').trim();
      const otpCode = String(body.otpCode ?? '').trim();

      if (!isValidEmail(email) || !challengeId) {
        res.status(400).json({ error: 'Invalid 2FA verification request.' });
        return;
      }

      const otpCheck = await verifyOtpSubmission({
        challengeId,
        email,
        purpose: 'login',
        otpCode,
      });
      if (!otpCheck.ok) {
        res.status(otpCheck.status).json({ error: otpCheck.error });
        return;
      }

      const user = await findUserByEmail(email);
      if (!user) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }
      if (user.accountStatus === 'frozen') {
        res.status(403).json({ error: 'Account is temporarily frozen by Compliance.' });
        return;
      }

      const updatedUser =
        (await updateUserFields(user.id, { lastActive: 'Just now', twoFactorEnabled: true })) ?? user;
      const profile = toAuthProfile(updatedUser);
      const token = signSession({
        role: 'user',
        sub: updatedUser.id,
        email: updatedUser.email,
        profile,
      });

      const [orders, transactions, supportTickets] = await Promise.all([
        listPlanOrders(updatedUser.id),
        listTreasuryTxs(updatedUser.uid),
        listSupportTickets(updatedUser.id),
      ]);

      res.json({
        token,
        user: profile,
        orders,
        transactions,
        supportTickets,
      });
    })
  );

  app.post(
    '/api/auth/resend-otp',
    asyncHandler(async (req, res) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const email = String(body.email ?? '').trim().toLowerCase();
      const purpose = body.purpose === 'login' ? 'login' : 'signup';
      const name = String(body.name ?? '').trim();

      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'Valid email is required.' });
        return;
      }

      const user = purpose === 'login' ? await findUserByEmail(email) : null;
      if (purpose === 'login' && !user) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }

      const challenge = await issueAndDeliverOtp({
        email,
        purpose,
        recipientName: user?.name || name || 'Trader',
      });
      if (!challenge.ok) {
        res.status(502).json({ error: challenge.error });
        return;
      }
      res.json({
        requires2fa: true,
        challengeId: challenge.challengeId,
        maskedEmail: challenge.maskedEmail,
        delivery: challenge.delivery,
        ...(challenge.previewCode ? { previewCode: challenge.previewCode } : {}),
        ...(challenge.deliveryNote ? { deliveryNote: challenge.deliveryNote } : {}),
      });
    })
  );

  app.get(
    '/api/auth/me',
    requireUser,
    asyncHandler(async (_req, res) => {
      const user = res.locals.user as AdminUser;
      const pin = await getUserWithdrawPin(user.id);
      const enriched: AdminUser = {
        ...user,
        hasWithdrawPin: Boolean(pin || user.hasWithdrawPin),
      };
      const [orders, transactions, supportTickets] = await Promise.all([
        listPlanOrders(user.id),
        listTreasuryTxs(user.uid),
        listSupportTickets(user.id),
      ]);
      res.json({
        user: toAuthProfile(enriched),
        orders,
        transactions,
        supportTickets,
      });
    })
  );

  // ==================== PLANS & CASHBACK OFFER ====================
  app.post(
    '/api/plans/purchase',
    requireUser,
    asyncHandler(async (req, res) => {
      let user = res.locals.user as AdminUser;
      if (user.accountStatus === 'frozen') {
        res.status(403).json({ error: 'Frozen accounts cannot submit new plan allocations.' });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const planId = String(body.planId ?? '') as MembershipPlan['id'];
      const amountUsd = Number(body.amountUsd);
      const horizonDays = Number(body.horizonDays);
      const paymentMethod = String(body.paymentMethod ?? 'USDT TRC-20') as PlanOrder['paymentMethod'];
      const txReference = String(body.txReference ?? '').trim();

      const config = await getPublicConfig();
      const plan = config.plans.find((p) => p.id === planId);
      if (!plan) {
        res.status(400).json({ error: 'Selected plan not found.' });
        return;
      }
      if (!Number.isFinite(amountUsd) || amountUsd < plan.minAllocation || amountUsd > plan.maxAllocation) {
        res.status(400).json({
          error: `Amount must be between $${plan.minAllocation.toLocaleString('en-US')} and $${plan.maxAllocation.toLocaleString('en-US')} for ${plan.name}.`,
        });
        return;
      }
      if (!plan.termHorizons.includes(horizonDays)) {
        res.status(400).json({ error: 'Invalid term horizon selected.' });
        return;
      }

      const allowedMethods: PlanOrder['paymentMethod'][] = [
        'USDT TRC-20',
        'Bitcoin (BTC)',
        'USDT ERC-20',
        'Desk Balance',
      ];
      if (!allowedMethods.includes(paymentMethod)) {
        res.status(400).json({ error: 'Only cryptocurrency channels or Desk Balance are accepted.' });
        return;
      }

      if (paymentMethod !== 'Desk Balance' && txReference.length < 4) {
        res.status(400).json({ error: 'Please provide your blockchain transaction hash.' });
        return;
      }

      if (paymentMethod === 'Desk Balance' && user.usdtBalance < amountUsd) {
        res.status(400).json({ error: 'Insufficient USDT account balance for instant settlement.' });
        return;
      }

      const cashbackBonusUsd = amountUsd >= 10000 ? Number((amountUsd * 0.2).toFixed(2)) : 0;

      const isInstant = paymentMethod === 'Desk Balance';
      if (isInstant) {
        const updated = await updateUserFields(user.id, {
          usdtBalance: Number((user.usdtBalance - amountUsd + cashbackBonusUsd).toFixed(2)),
          planId: plan.id,
        });
        if (updated) user = updated;
      }

      const orderId = `po-${Date.now().toString().slice(-5)}`;
      const createdAtIso = new Date().toISOString();
      const createdAt = nowStamp();
      const newOrder: PlanOrder = {
        id: orderId,
        userId: user.id,
        userUid: user.uid,
        userName: user.name,
        userEmail: user.email,
        userPhone: user.phone,
        planId: plan.id,
        planName: plan.name,
        dailyTargetRate: plan.dailyTargetRate,
        amountUsd,
        ...(cashbackBonusUsd > 0 ? { cashbackBonusUsd } : {}),
        horizonDays,
        paymentMethod,
        txReference: isInstant ? `DESK-BAL-${orderId.toUpperCase()}` : txReference,
        status: isInstant ? 'active' : 'pending',
        createdAt,
        createdAtIso,
      };
      await createPlanOrder(newOrder);

      if (!isInstant) {
        const txAsset = paymentMethod === 'Bitcoin (BTC)' ? 'BTC' : 'USDT';
        const walletRef =
          paymentMethod === 'Bitcoin (BTC)'
            ? OFFICIAL_BTC_ADDRESS
            : paymentMethod === 'USDT TRC-20'
            ? OFFICIAL_TRC20_ADDRESS
            : paymentMethod;

        await createTreasuryTx({
          id: `tx-${orderId}`,
          userUid: user.uid,
          userName: user.name,
          type: 'Plan Purchase',
          asset: txAsset,
          amount: amountUsd,
          usdValue: amountUsd,
          destination: `${plan.name} (${horizonDays}d) · ${walletRef} · TX: ${txReference}`,
          riskFlag: amountUsd >= 10000 ? 'Manual Review' : 'Clear',
          status: 'pending',
          createdAt,
          createdAtIso,
        });
      }

      await addAudit(
        user.name,
        'Plans',
        `${isInstant ? 'Activated' : 'Submitted purchase request for'} ${plan.name} ($${amountUsd.toLocaleString('en-US')}${
          cashbackBonusUsd > 0 ? ` + $${cashbackBonusUsd.toLocaleString('en-US')} 20% cashback` : ''
        }) via ${paymentMethod}`,
        `${user.uid} · ${orderId}`,
        isInstant ? 'info' : 'warning'
      );

      res.status(201).json({
        order: newOrder,
        user: toAuthProfile(user),
      });
    })
  );

  // ==================== DEPOSIT, SAVED WALLETS & WITHDRAWAL PIN ====================
  app.post(
    '/api/user/deposit',
    requireUser,
    asyncHandler(async (req, res) => {
      const user = res.locals.user as AdminUser;
      const body = (req.body || {}) as Record<string, unknown>;
      const asset = String(body.asset ?? 'USDT').toUpperCase();
      const amount = Number(body.amount);
      const rawUsdValue = Number(body.usdValue);
      const usdValue =
        Number.isFinite(rawUsdValue) && rawUsdValue > 0
          ? Number(rawUsdValue.toFixed(2))
          : amount;
      const txHash = String(body.txHash ?? '').trim();

      if (!Number.isFinite(amount) || amount <= 0) {
        res.status(400).json({ error: 'Enter a valid deposit amount.' });
        return;
      }
      if (txHash.length < 4) {
        res.status(400).json({ error: 'Provide the blockchain TX hash or transfer reference.' });
        return;
      }

      const officialWallet = asset === 'BTC' ? OFFICIAL_BTC_ADDRESS : OFFICIAL_TRC20_ADDRESS;
      const tx: TreasuryTx = {
        id: `tx-${Date.now().toString().slice(-5)}`,
        userUid: user.uid,
        userName: user.name,
        type: 'Deposit',
        asset,
        amount,
        usdValue,
        destination: `${officialWallet} · TX: ${txHash}`,
        riskFlag: usdValue >= 10000 ? 'Manual Review' : 'Clear',
        status: 'pending',
        createdAt: nowStamp(),
        createdAtIso: new Date().toISOString(),
      };
      await createTreasuryTx(tx);
      await addAudit(
        user.name,
        'Treasury',
        `Submitted ${amount} ${asset} deposit for manual approval (max 24h)`,
        `${tx.id} · ${user.uid}`,
        'info'
      );

      res.status(201).json({ tx });
    })
  );

  app.patch(
    '/api/user/wallets',
    requireUser,
    asyncHandler(async (req, res) => {
      const user = res.locals.user as AdminUser;
      const body = (req.body || {}) as Record<string, unknown>;
      const usdtTrc20 = String(body.usdtTrc20 ?? '').trim().slice(0, 128);
      const btcAddress = String(body.btcAddress ?? '').trim().slice(0, 128);
      const usdtErc20 = String(body.usdtErc20 ?? '').trim().slice(0, 128);

      const savedWallets: SavedUserWallets = {
        usdtTrc20,
        btcAddress,
        usdtErc20,
      };
      const updatedUser = (await updateUserFields(user.id, { savedWallets })) ?? user;
      await addAudit(
        updatedUser.name,
        'Users',
        'Updated saved personal deposit/withdrawal wallet settings',
        `${updatedUser.uid}`,
        'info'
      );
      res.json({ user: toAuthProfile(updatedUser) });
    })
  );

  app.post(
    '/api/user/withdraw-pin',
    requireUser,
    asyncHandler(async (req, res) => {
      const user = res.locals.user as AdminUser;
      const body = (req.body || {}) as Record<string, unknown>;
      const pin = String(body.pin ?? '').trim();
      const currentPassword = String(body.currentPassword ?? '');

      if (!/^\d{4,6}$/.test(pin)) {
        res.status(400).json({ error: 'Withdrawal PIN must be 4 to 6 numeric digits.' });
        return;
      }

      const existingPwd = await getUserPassword(user.id);
      if (existingPwd && !verifySecretHash(currentPassword, existingPwd)) {
        res.status(401).json({ error: 'Account password is incorrect.' });
        return;
      }

      await setUserWithdrawPin(user.id, hashSecret(pin));
      const updatedUser = (await updateUserFields(user.id, { hasWithdrawPin: true })) ?? user;
      await addAudit(
        updatedUser.name,
        'Users',
        'Configured / updated Withdrawal Security PIN',
        `${updatedUser.uid}`,
        'info'
      );
      res.json({ ok: true, user: toAuthProfile(updatedUser) });
    })
  );

  app.patch(
    '/api/user/profile',
    requireUser,
    asyncHandler(async (req, res) => {
      const user = res.locals.user as AdminUser;
      const body = (req.body || {}) as Record<string, unknown>;
      const name = body.name !== undefined ? String(body.name).trim() : user.name;
      const phone = body.phone !== undefined ? String(body.phone).trim() : user.phone;
      const country = body.country !== undefined ? String(body.country).trim() : user.country;
      const kycDocType =
        body.kycDocType !== undefined ? String(body.kycDocType).trim() : user.kycDocType;
      const kycDocNumber =
        body.kycDocNumber !== undefined ? String(body.kycDocNumber).trim() : user.kycDocNumber;

      if (name.length < 2) {
        res.status(400).json({ error: 'Full name must be at least 2 characters.' });
        return;
      }
      if (phone.length < 7) {
        res.status(400).json({ error: 'Enter a valid phone number.' });
        return;
      }
      if (country.toLowerCase() === 'other') {
        res.status(400).json({ error: 'Select a valid country.' });
        return;
      }

      const patch: Partial<AdminUser> = {
        name,
        phone,
        country: country || user.country,
      };
      if (kycDocType) patch.kycDocType = kycDocType;
      if (kycDocNumber) {
        patch.kycDocNumber = kycDocNumber;
      }

      if (body.profileAvatar !== undefined) {
        if (body.profileAvatar === '') {
          patch.profileAvatar = '';
        } else {
          if (!isSafeImageDataUrl(body.profileAvatar)) {
            res.status(400).json({ error: 'Profile picture format or size is invalid (max ~1MB JPEG/PNG).' });
            return;
          }
          patch.profileAvatar = body.profileAvatar;
        }
      }
      if (body.kycSelfieImage !== undefined && body.kycSelfieImage !== '') {
        if (!isSafeImageDataUrl(body.kycSelfieImage)) {
          res.status(400).json({ error: 'Live selfie photo format or size is invalid (max ~1MB JPEG/PNG).' });
          return;
        }
        patch.kycSelfieImage = body.kycSelfieImage;
      }
      if (body.kycIdFrontImage !== undefined && body.kycIdFrontImage !== '') {
        if (!isSafeImageDataUrl(body.kycIdFrontImage)) {
          res.status(400).json({ error: 'ID card front image format or size is invalid.' });
          return;
        }
        patch.kycIdFrontImage = body.kycIdFrontImage;
      }
      if (body.kycIdBackImage !== undefined && body.kycIdBackImage !== '') {
        if (!isSafeImageDataUrl(body.kycIdBackImage)) {
          res.status(400).json({ error: 'ID card back image format or size is invalid.' });
          return;
        }
        patch.kycIdBackImage = body.kycIdBackImage;
      }

      if (
        (kycDocNumber || patch.kycSelfieImage || patch.kycIdFrontImage || patch.kycIdBackImage) &&
        user.kycStatus === 'rejected'
      ) {
        patch.kycStatus = 'pending';
      }

      const updatedUser = (await updateUserFields(user.id, patch)) ?? user;
      await addAudit(
        updatedUser.name,
        'Users',
        'Updated profile & KYC documents (Selfie / ID Front & Back)',
        `${updatedUser.uid} · ${updatedUser.email}`,
        'info'
      );
      res.json({ user: toAuthProfile(updatedUser) });
    })
  );

  app.post(
    '/api/user/password',
    requireUser,
    asyncHandler(async (req, res) => {
      const user = res.locals.user as AdminUser;
      const body = (req.body || {}) as Record<string, unknown>;
      const currentPassword = String(body.currentPassword ?? '');
      const newPassword = String(body.newPassword ?? '');

      if (newPassword.length < 8) {
        res.status(400).json({ error: 'New password must be at least 8 characters.' });
        return;
      }

      const existing = await getUserPassword(user.id);
      if (existing && !verifySecretHash(currentPassword, existing)) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }

      await setUserPassword(user.id, hashSecret(newPassword));
      await addAudit(
        user.name,
        'Users',
        'Changed account password',
        `${user.uid} · ${user.email}`,
        'info'
      );
      res.json({ ok: true });
    })
  );

  app.post(
    '/api/user/withdraw',
    requireUser,
    asyncHandler(async (req, res) => {
      const user = res.locals.user as AdminUser;
      const config = await getPublicConfig();
      if (!config.platformControls.withdrawalsEnabled) {
        res.status(403).json({ error: 'Outbound withdrawals are temporarily paused by Security Desk.' });
        return;
      }
      if (user.accountStatus === 'frozen') {
        res.status(403).json({ error: 'Frozen accounts cannot submit withdrawal requests.' });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const asset = String(body.asset ?? 'USDT').toUpperCase();
      const amountUsd = Number(body.amountUsd);
      const amountAsset = Number(body.amountAsset);
      const destination = String(body.destination ?? '').trim();
      const withdrawPin = String(body.withdrawPin ?? '').trim();

      const pinRecord = await getUserWithdrawPin(user.id);
      if (!pinRecord) {
        res.status(400).json({
          error: 'Please set your 4-6 digit Withdrawal PIN in Profile & Security before requesting a withdrawal.',
        });
        return;
      }
      if (!/^\d{4,6}$/.test(withdrawPin) || !verifySecretHash(withdrawPin, pinRecord)) {
        res.status(401).json({ error: 'Incorrect Withdrawal PIN. Please verify and try again.' });
        return;
      }

      if (!Number.isFinite(amountUsd) || amountUsd < 10) {
        res.status(400).json({ error: 'Minimum withdrawal amount is $10.00 USD.' });
        return;
      }
      if (amountUsd > user.usdtBalance) {
        res.status(400).json({ error: 'Insufficient Account USDT balance for this withdrawal.' });
        return;
      }
      if (destination.length < 10) {
        res.status(400).json({ error: 'Enter a valid destination wallet address.' });
        return;
      }

      const updatedUser =
        (await updateUserFields(user.id, {
          usdtBalance: Number((user.usdtBalance - amountUsd).toFixed(2)),
        })) ?? user;

      const displayAmount =
        asset === 'BTC' && Number.isFinite(amountAsset) && amountAsset > 0
          ? Number(amountAsset.toFixed(6))
          : amountUsd;

      const tx: TreasuryTx = {
        id: `tx-${Date.now().toString().slice(-5)}`,
        userUid: user.uid,
        userName: user.name,
        type: 'Withdrawal',
        asset,
        amount: displayAmount,
        usdValue: Number(amountUsd.toFixed(2)),
        destination,
        riskFlag: amountUsd >= 10000 ? 'Manual Review' : 'Clear',
        status: 'pending',
        createdAt: nowStamp(),
        createdAtIso: new Date().toISOString(),
      };
      await createTreasuryTx(tx);
      await addAudit(
        user.name,
        'Treasury',
        `Requested $${amountUsd.toLocaleString('en-US')} ${asset} withdrawal (PIN verified, max 24h SLA)`,
        `${tx.id} · ${user.uid}`,
        amountUsd >= 10000 ? 'warning' : 'info'
      );

      res.status(201).json({ tx, user: toAuthProfile(updatedUser) });
    })
  );

  // ==================== WEB3 WALLET CONNECTION (ADMIN ACCESS MONITOR) ====================
  app.post(
    '/api/wallet/connect',
    asyncHandler(async (req, res) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const address = String(body.address ?? '').trim();
      const chainId = String(body.chainId ?? '0x1').trim();
      const chainName = String(body.chainName ?? 'Ethereum Mainnet').trim();
      const providerName = String(body.providerName ?? 'Web3 Wallet').trim();
      const nativeBalance = String(body.nativeBalance ?? '0.0000 ETH').trim();
      const signature = body.signature ? String(body.signature).trim() : undefined;
      const verified = Boolean(body.verified);

      if (address.length < 12 || address.length > 128) {
        res.status(400).json({ error: 'Invalid Web3 wallet address.' });
        return;
      }

      const bearer = extractBearer(req);
      const session = bearer ? verifySession(bearer) : null;
      const linkedUser = session && session.role === 'user' ? await findUserById(session.sub) : null;

      const walletRecord: ConnectedWeb3Wallet = {
        id: `w3-${Date.now()}`,
        address,
        chainId,
        chainName,
        providerName,
        nativeBalance,
        ...(signature ? { signature } : {}),
        verified,
        ...(linkedUser
          ? {
              userId: linkedUser.id,
              userUid: linkedUser.uid,
              userName: linkedUser.name,
              userEmail: linkedUser.email,
            }
          : {}),
        connectedAt: new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC',
      };

      await saveConnectedWeb3Wallet(walletRecord);

      let updatedUserProfile: AuthUserProfile | undefined;
      if (linkedUser) {
        const updatedUser =
          (await updateUserFields(linkedUser.id, {
            web3WalletAddress: address,
            web3ChainName: chainName,
          })) ?? linkedUser;
        updatedUserProfile = toAuthProfile(updatedUser);
      }

      await addAudit(
        linkedUser ? linkedUser.name : 'Web3 Gateway',
        'System',
        `Connected ${providerName} Web3 wallet (${chainName}, ${nativeBalance})`,
        linkedUser ? `${linkedUser.uid} · ${address}` : address,
        'info'
      );

      res.status(201).json({
        wallet: walletRecord,
        ...(updatedUserProfile ? { user: updatedUserProfile } : {}),
      });
    })
  );

  app.post(
    '/api/wallet/disconnect',
    asyncHandler(async (req, res) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const address = String(body.address ?? '').trim();
      if (address) {
        await removeConnectedWeb3Wallet(address);
      }
      const bearer = extractBearer(req);
      const session = bearer ? verifySession(bearer) : null;
      if (session && session.role === 'user') {
        await updateUserFields(session.sub, { web3WalletAddress: '', web3ChainName: '' });
      }
      res.json({ ok: true });
    })
  );

  // ==================== SUPPORT TICKETS (24H REPLY & EMAIL ROUTING) ====================
  app.get(
    '/api/support/tickets',
    requireUser,
    asyncHandler(async (_req, res) => {
      const user = res.locals.user as AdminUser;
      const tickets = await listSupportTickets(user.id);
      res.json({ tickets });
    })
  );

  app.post(
    '/api/support/tickets',
    requireUser,
    asyncHandler(async (req, res) => {
      const user = res.locals.user as AdminUser;
      const body = (req.body || {}) as Record<string, unknown>;
      const subject = String(body.subject ?? '').trim();
      const categoryRaw = String(body.category ?? 'General').trim();
      const message = String(body.message ?? '').trim();

      if (subject.length < 3) {
        res.status(400).json({ error: 'Please enter a short subject for your support request.' });
        return;
      }
      if (message.length < 5) {
        res.status(400).json({ error: 'Please write your support message.' });
        return;
      }

      const allowedCategories: SupportTicket['category'][] = [
        'Deposit / Withdrawal',
        'KYC Verification',
        'Plan & Cashback',
        'Account & 2FA',
        'General',
      ];
      const category = allowedCategories.includes(categoryRaw as SupportTicket['category'])
        ? (categoryRaw as SupportTicket['category'])
        : 'General';

      const ticketNumber = `TKT-${new Date().getUTCFullYear()}-${crypto.randomInt(1000, 9999)}`;
      const stamp = nowStamp();
      const ticket: SupportTicket = {
        id: `tkt-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        ticketNumber,
        userId: user.id,
        userUid: user.uid,
        userName: user.name,
        userEmail: user.email,
        subject,
        category,
        status: 'open',
        createdAt: stamp,
        updatedAt: stamp,
        messages: [
          {
            id: `msg-${Date.now()}`,
            senderRole: 'user',
            senderName: user.name,
            message,
            timestamp: stamp,
          },
        ],
      };

      await createSupportTicket(ticket);
      const emailResult = await sendSupportTicketToAdmin({ ticket, latestMessage: message });
      await addAudit(
        user.name,
        'System',
        `Opened support ticket ${ticketNumber}: ${subject}`,
        `${user.uid} · ${category}`,
        'info'
      );

      res.status(201).json({ ticket, emailedSupport: emailResult.sent });
    })
  );

  app.post(
    '/api/support/tickets/:id/reply',
    requireUser,
    asyncHandler(async (req, res) => {
      const user = res.locals.user as AdminUser;
      const id = String(req.params.id);
      const ticket = await findSupportTicketById(id);
      if (!ticket || ticket.userId !== user.id) {
        res.status(404).json({ error: 'Support ticket not found.' });
        return;
      }

      const message = String(((req.body || {}) as Record<string, unknown>).message ?? '').trim();
      if (message.length < 2) {
        res.status(400).json({ error: 'Enter a reply message.' });
        return;
      }

      const stamp = nowStamp();
      const updated = await appendSupportTicketMessage(
        id,
        {
          id: `msg-${Date.now()}`,
          senderRole: 'user',
          senderName: user.name,
          message,
          timestamp: stamp,
        },
        'open',
        stamp
      );
      if (updated) {
        void sendSupportTicketToAdmin({ ticket: updated, latestMessage: message });
      }
      res.json({ ticket: updated ?? ticket });
    })
  );

  // ==================== ADMIN AUTHENTICATION ====================
  app.get(
    '/api/admin/status',
    asyncHandler(async (_req, res) => {
      const [claimedAdmin, storage] = await Promise.all([getClaimedAdmin(), getStorageInfo()]);
      const { email: envEmail, passcode: envPasscode } = getConfiguredAdminEnv();
      const envConfigured = envPasscode.length > 0;
      const configured = envConfigured || claimedAdmin !== null;
      res.json({
        configured,
        envConfigured,
        storageMode: storage.mode,
        emailHint: envConfigured ? envEmail : claimedAdmin?.email ?? '',
      });
    })
  );

  app.post(
    '/api/admin/bootstrap',
    asyncHandler(async (req, res) => {
      const claimedAdmin = await getClaimedAdmin();
      const { passcode: envPasscode } = getConfiguredAdminEnv();
      if (envPasscode.length > 0 || claimedAdmin !== null) {
        res.status(409).json({
          code: 'ALREADY_CONFIGURED',
          error: 'Admin credentials are already configured. Please sign in.',
        });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const email = String(body.email ?? '').trim().toLowerCase();
      const password = String(body.password ?? '');

      if (!isValidEmail(email)) {
        res.status(400).json({ error: 'Enter a valid admin email address.' });
        return;
      }
      if (password.length < 8) {
        res.status(400).json({ error: 'Admin password must be at least 8 characters.' });
        return;
      }

      const hashed = hashSecret(password);
      await saveClaimedAdmin({ email, ...hashed });
      await addAudit(
        'System',
        'System',
        `Admin portal claimed and locked by ${email}`,
        'Admin Auth',
        'warning'
      );

      const token = signSession({ role: 'admin', sub: 'admin-root', email });
      res.status(201).json({ token, email });
    })
  );

  app.post(
    '/api/admin/login',
    asyncHandler(async (req, res) => {
      const claimedAdmin = await getClaimedAdmin();
      const body = (req.body || {}) as Record<string, unknown>;
      const email = String(body.email ?? '').trim().toLowerCase();
      const password = String(body.password ?? '');

      const { email: envEmail, passcode: envPasscode } = getConfiguredAdminEnv();

      let authorized = false;
      if (envPasscode.length > 0) {
        const emailOk = envEmail.length === 0 || safeStringEqual(email, envEmail);
        const passOk = safeStringEqual(password, envPasscode);
        authorized = emailOk && passOk;
      } else if (claimedAdmin !== null) {
        const emailOk = safeStringEqual(email, claimedAdmin.email);
        const passOk = verifySecretHash(password, claimedAdmin);
        authorized = emailOk && passOk;
      } else {
        res.status(400).json({
          code: 'NOT_INITIALIZED',
          error: 'Admin access has not been initialized on this server instance yet.',
        });
        return;
      }

      if (!authorized) {
        await addAudit(
          'Auth Gateway',
          'System',
          `Failed admin login attempt (${email || 'unknown'})`,
          '/admin',
          'critical'
        );
        res.status(401).json({ error: 'Invalid admin email or password.' });
        return;
      }

      await addAudit(email, 'System', 'Signed into Admin Operations Console', '/admin', 'info');
      const token = signSession({ role: 'admin', sub: 'admin-root', email });
      res.json({ token, email });
    })
  );

  // ==================== ADMIN MANAGEMENT ROUTES ====================
  app.get(
    '/api/admin/state',
    requireAdmin,
    asyncHandler(async (_req, res) => {
      const snapshot = await getAdminConsoleSnapshot();
      res.json(snapshot);
    })
  );

  app.patch(
    '/api/admin/config',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const tgInput = String(body.telegramUsername ?? '').trim();
      const telegramUsername = await updateTelegramUsername(tgInput);
      const session = res.locals.session as SessionPayload;
      const auditLogs = await addAudit(
        session.email,
        'System',
        `Updated official support Telegram username to ${telegramUsername}`,
        'Contact Settings',
        'info'
      );
      res.json({ telegramUsername, auditLogs });
    })
  );

  app.patch(
    '/api/admin/support/tickets/:id',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id);
      const ticket = await findSupportTicketById(id);
      if (!ticket) {
        res.status(404).json({ error: 'Ticket not found.' });
        return;
      }

      const body = (req.body || {}) as Record<string, unknown>;
      const reply = String(body.reply ?? '').trim();
      const nextStatusRaw = String(body.status ?? 'replied');
      const nextStatus: SupportTicket['status'] =
        nextStatusRaw === 'resolved'
          ? 'resolved'
          : nextStatusRaw === 'open'
          ? 'open'
          : 'replied';

      if (!reply && nextStatus === ticket.status) {
        res.status(400).json({ error: 'Enter a reply message or select a new ticket status.' });
        return;
      }

      const session = res.locals.session as SessionPayload;
      const stamp = nowStamp();
      const msgText = reply || `Ticket status updated to ${nextStatus.toUpperCase()} by Support Desk.`;

      const updated = await appendSupportTicketMessage(
        id,
        {
          id: `msg-${Date.now()}`,
          senderRole: 'admin',
          senderName: session.email,
          message: msgText,
          timestamp: stamp,
        },
        nextStatus,
        stamp
      );

      if (updated && reply) {
        void sendSupportReplyToUser({
          ticket: updated,
          replyText: reply,
          senderName: 'CryptoHub Support Desk',
        });
      }

      const auditLogs = await addAudit(
        session.email,
        'System',
        `Replied to support ticket ${ticket.ticketNumber} (${nextStatus})`,
        `${ticket.userUid} · ${ticket.subject}`,
        'info'
      );

      res.json({ ticket: updated ?? ticket, auditLogs });
    })
  );

  app.patch(
    '/api/admin/users/:id',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id);
      const user = await findUserById(id);
      if (!user) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }

      const body = (req.body || {}) as Partial<AdminUser> & { logAction?: string };
      const patch: Partial<AdminUser> = {};
      if (body.kycStatus && ['verified', 'pending', 'rejected'].includes(body.kycStatus)) {
        patch.kycStatus = body.kycStatus;
      }
      if (body.accountStatus && ['active', 'frozen'].includes(body.accountStatus)) {
        patch.accountStatus = body.accountStatus;
      }
      if (body.planId && ['starter', 'business', 'elite'].includes(body.planId)) {
        patch.planId = body.planId;
      }
      if (typeof body.usdtBalance === 'number' && Number.isFinite(body.usdtBalance) && body.usdtBalance >= 0) {
        patch.usdtBalance = Number(body.usdtBalance.toFixed(2));
      }
      if (body.riskScore && ['Low', 'Medium', 'Elevated'].includes(body.riskScore)) {
        patch.riskScore = body.riskScore;
      }

      const updatedUser = (await updateUserFields(id, patch)) ?? user;
      const session = res.locals.session as SessionPayload;
      const auditLogs = await addAudit(
        session.email,
        'Users',
        body.logAction || 'Updated account profile & permissions',
        `${updatedUser.uid} · ${updatedUser.name}`,
        updatedUser.accountStatus === 'frozen' || updatedUser.kycStatus === 'rejected'
          ? 'critical'
          : 'info'
      );

      res.json({ user: updatedUser, auditLogs });
    })
  );

  app.delete(
    '/api/admin/users/:id',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id);
      const removed = await deleteUserById(id);
      if (!removed) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      const session = res.locals.session as SessionPayload;
      const auditLogs = await addAudit(
        session.email,
        'Users',
        'Removed user account from directory',
        `${removed.uid} · ${removed.email}`,
        'critical'
      );
      res.json({ ok: true, auditLogs });
    })
  );

  app.patch(
    '/api/admin/plan-orders/:id',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id);
      const order = await findPlanOrderById(id);
      if (!order) {
        res.status(404).json({ error: 'Plan order not found.' });
        return;
      }

      const decision = String(((req.body || {}) as Record<string, unknown>).decision ?? '');
      if (decision !== 'active' && decision !== 'rejected') {
        res.status(400).json({ error: 'Invalid decision.' });
        return;
      }

      const prevOrderStatus = order.status;
      const updatedOrder = (await updatePlanOrderStatus(id, decision)) ?? order;
      if (decision === 'active') {
        const ordUser = await findUserById(order.userId);
        const cashback =
          prevOrderStatus !== 'active' && order.cashbackBonusUsd && order.cashbackBonusUsd > 0
            ? order.cashbackBonusUsd
            : 0;
        await updateUserFields(order.userId, {
          planId: order.planId,
          ...(ordUser && cashback > 0
            ? { usdtBalance: Number((ordUser.usdtBalance + cashback).toFixed(2)) }
            : {}),
        });
      }
      await updateTreasuryTxStatus(`tx-${order.id}`, decision === 'active' ? 'approved' : 'rejected');

      const session = res.locals.session as SessionPayload;
      const [auditLogs, users, treasuryTxs] = await Promise.all([
        addAudit(
          session.email,
          'Plans',
          `${decision === 'active' ? 'Activated' : 'Rejected'} ${order.planName} ($${order.amountUsd.toLocaleString('en-US')})`,
          `${order.id} · ${order.userUid}`,
          decision === 'rejected' ? 'warning' : 'info'
        ),
        listUsers(),
        listTreasuryTxs(),
      ]);

      res.json({ order: updatedOrder, users, treasuryTxs, auditLogs });
    })
  );

  app.patch(
    '/api/admin/treasury/:id',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id);
      const tx = await findTreasuryTxById(id);
      if (!tx) {
        res.status(404).json({ error: 'Transaction not found.' });
        return;
      }

      const decision = String(((req.body || {}) as Record<string, unknown>).decision ?? '');
      if (decision !== 'approved' && decision !== 'rejected') {
        res.status(400).json({ error: 'Invalid decision.' });
        return;
      }

      const prevStatus = tx.status;
      const updatedTx = (await updateTreasuryTxStatus(id, decision)) ?? tx;
      const user = await findUserByUid(tx.userUid);

      if (
        decision === 'approved' &&
        prevStatus !== 'approved' &&
        user &&
        tx.type === 'Deposit' &&
        (tx.asset === 'USDT' || tx.asset === 'USDC' || tx.asset === 'BTC')
      ) {
        await updateUserFields(user.id, {
          usdtBalance: Number((user.usdtBalance + tx.usdValue).toFixed(2)),
        });
      }
      if (decision === 'rejected' && prevStatus !== 'rejected' && user && tx.type === 'Withdrawal') {
        await updateUserFields(user.id, {
          usdtBalance: Number((user.usdtBalance + tx.usdValue).toFixed(2)),
        });
      }

      if (tx.id.startsWith('tx-po-')) {
        const poId = tx.id.slice(3);
        const po = await findPlanOrderById(poId);
        if (po) {
          const prevPoStatus = po.status;
          await updatePlanOrderStatus(poId, decision === 'approved' ? 'active' : 'rejected');
          if (decision === 'approved' && user) {
            const cashback =
              prevPoStatus !== 'active' && po.cashbackBonusUsd && po.cashbackBonusUsd > 0
                ? po.cashbackBonusUsd
                : 0;
            await updateUserFields(user.id, {
              planId: po.planId,
              ...(cashback > 0
                ? { usdtBalance: Number((user.usdtBalance + cashback).toFixed(2)) }
                : {}),
            });
          }
        }
      }

      const session = res.locals.session as SessionPayload;
      const [auditLogs, users, planOrders] = await Promise.all([
        addAudit(
          session.email,
          'Treasury',
          `${decision === 'approved' ? 'Approved' : 'Rejected'} ${tx.type} (${tx.amount} ${tx.asset})`,
          `${tx.id} · ${tx.userUid}`,
          decision === 'rejected' ? 'warning' : 'info'
        ),
        listUsers(),
        listPlanOrders(),
      ]);

      res.json({ tx: updatedTx, users, planOrders, auditLogs });
    })
  );

  app.patch(
    '/api/admin/plans/:id',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id) as MembershipPlan['id'];
      const body = (req.body || {}) as Partial<MembershipPlan>;
      const patch: Partial<MembershipPlan> = {};
      if (typeof body.dailyTargetRate === 'number' && Number.isFinite(body.dailyTargetRate)) {
        patch.dailyTargetRate = body.dailyTargetRate;
      }
      if (typeof body.minAllocation === 'number' && Number.isFinite(body.minAllocation)) {
        patch.minAllocation = body.minAllocation;
      }
      if (typeof body.maxAllocation === 'number' && Number.isFinite(body.maxAllocation)) {
        patch.maxAllocation = body.maxAllocation;
      }
      if (typeof body.makerFeeBps === 'number' && Number.isFinite(body.makerFeeBps)) {
        patch.makerFeeBps = body.makerFeeBps;
      }
      if (typeof body.takerFeeBps === 'number' && Number.isFinite(body.takerFeeBps)) {
        patch.takerFeeBps = body.takerFeeBps;
      }
      if (typeof body.maxLeverage === 'number' && Number.isFinite(body.maxLeverage) && body.maxLeverage >= 1) {
        patch.maxLeverage = body.maxLeverage;
      }

      const updated = await updatePlanConfig(id, patch);
      if (!updated) {
        res.status(404).json({ error: 'Plan not found.' });
        return;
      }
      if (updated.plan.maxAllocation < updated.plan.minAllocation) {
        await updatePlanConfig(id, { maxAllocation: updated.plan.minAllocation });
      }

      const session = res.locals.session as SessionPayload;
      const auditLogs = await addAudit(
        session.email,
        'Plans',
        `Updated ${updated.plan.name} (${updated.plan.dailyTargetRate}% daily)`,
        updated.plan.name,
        'warning'
      );
      res.json({ plan: updated.plan, plans: updated.plans, auditLogs });
    })
  );

  app.patch(
    '/api/admin/vaults/:id',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const id = String(req.params.id);
      const body = (req.body || {}) as Partial<StakingVault>;
      const patch: Partial<StakingVault> = {};
      if (typeof body.flexibleApy === 'number' && Number.isFinite(body.flexibleApy)) {
        patch.flexibleApy = body.flexibleApy;
      }
      if (typeof body.days30Apy === 'number' && Number.isFinite(body.days30Apy)) {
        patch.days30Apy = body.days30Apy;
      }
      if (typeof body.days90Apy === 'number' && Number.isFinite(body.days90Apy)) {
        patch.days90Apy = body.days90Apy;
      }
      if (typeof body.paused === 'boolean') {
        patch.paused = body.paused;
      }

      const updated = await updateVaultConfig(id, patch);
      if (!updated) {
        res.status(404).json({ error: 'Vault not found.' });
        return;
      }

      const session = res.locals.session as SessionPayload;
      const auditLogs = await addAudit(
        session.email,
        'Plans',
        body.paused !== undefined
          ? `${body.paused ? 'Paused' : 'Reopened'} ${updated.vault.symbol} vault`
          : `Updated ${updated.vault.symbol} vault APYs`,
        updated.vault.name,
        body.paused ? 'warning' : 'info'
      );
      res.json({ vault: updated.vault, vaults: updated.vaults, auditLogs });
    })
  );

  app.patch(
    '/api/admin/controls',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const key = String(((req.body || {}) as Record<string, unknown>).key ?? '') as keyof PlatformControls;
      const updated = await toggleControl(key);
      if (!updated) {
        res.status(400).json({ error: 'Unknown control key.' });
        return;
      }
      const session = res.locals.session as SessionPayload;
      const auditLogs = await addAudit(
        session.email,
        'System',
        `Toggled ${key} to ${updated[key] ? 'ON' : 'OFF'}`,
        'Global Exchange Engine',
        key === 'maintenanceBanner' || !updated[key] ? 'warning' : 'info'
      );
      res.json({ platformControls: updated, auditLogs });
    })
  );

  app.post(
    '/api/admin/audit',
    requireAdmin,
    asyncHandler(async (req, res) => {
      const body = (req.body || {}) as {
        module?: AdminAuditLog['module'];
        action?: string;
        target?: string;
        severity?: AdminAuditLog['severity'];
      };
      const session = res.locals.session as SessionPayload;
      const auditLogs = await addAudit(
        session.email,
        body.module || 'Markets',
        String(body.action ?? 'Admin action executed'),
        String(body.target ?? 'Exchange'),
        body.severity || 'info'
      );
      res.json({ auditLogs });
    })
  );

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[API Error]', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error. Please try again.' });
    }
  });

  return app;
}
