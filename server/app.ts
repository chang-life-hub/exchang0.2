import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import { OFFICIAL_BTC_ADDRESS, OFFICIAL_TRC20_ADDRESS } from '../src/data/paymentWallets.ts';
import type {
  AdminAuditLog,
  AdminUser,
  AuthUserProfile,
  MembershipPlan,
  PlanOrder,
  PlatformControls,
  StakingVault,
  TreasuryTx,
} from '../src/types/crypto.ts';
import {
  appendAuditLogEntry,
  countUsers,
  createPlanOrder,
  createTreasuryTx,
  createUser,
  deleteUserById,
  findPlanOrderById,
  findTreasuryTxById,
  findUserByEmail,
  findUserById,
  findUserByUid,
  getAdminConsoleSnapshot,
  getClaimedAdmin,
  getPublicConfig,
  getStorageInfo,
  getUserPassword,
  listPlanOrders,
  listTreasuryTxs,
  listUsers,
  saveClaimedAdmin,
  setUserPassword,
  toggleControl,
  updatePlanConfig,
  updatePlanOrderStatus,
  updateTreasuryTxStatus,
  updateUserFields,
  updateVaultConfig,
  type StoredPasswordRecord,
} from './store.ts';

const SESSION_SECRET =
  process.env.SESSION_SECRET ||
  process.env.exchang_SESSION_SECRET ||
  crypto
    .createHash('sha256')
    .update(
      process.env.VERCEL_PROJECT_ID ||
        process.env.ADMIN_PASSCODE ||
        process.env.exchang_ADMIN_PASSWORD ||
        'cryptohub-exchange-session-secret-v1'
    )
    .digest('hex');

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
  role: 'admin' | 'user';
  sub: string;
  email: string;
  exp: number;
  profile?: AuthUserProfile;
}

function nowStamp(): string {
  return `Today ${new Date().toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })}`;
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

function hashPassword(password: string, salt?: string): StoredPasswordRecord {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { salt: actualSalt, hash: derived };
}

function verifyPasswordHash(password: string, record: StoredPasswordRecord): boolean {
  const derived = crypto.scryptSync(password, record.salt, 64);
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
  };
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function createApiApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // ==================== PUBLIC CONFIG ====================
  app.get(
    '/api/public/config',
    asyncHandler(async (_req, res) => {
      const [config, storage] = await Promise.all([getPublicConfig(), getStorageInfo()]);
      res.json({
        plans: config.plans,
        vaults: config.vaults,
        platformControls: config.platformControls,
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

  // ==================== USER AUTH & PLAN PURCHASE ====================
  app.post(
    '/api/auth/signup',
    asyncHandler(async (req, res) => {
      const body = (req.body || {}) as Record<string, unknown>;
      const name = String(body.name ?? '').trim();
      const email = String(body.email ?? '').trim().toLowerCase();
      const phone = String(body.phone ?? '').trim();
      const country = String(body.country ?? '').trim() || 'United Arab Emirates';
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

      const existingCount = await countUsers();
      const nextNum = 10550 + existingCount;
      const newUser: AdminUser = {
        id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        uid: `UID-${nextNum}`,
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
      };

      await createUser(newUser, hashPassword(password));
      await addAudit(
        'Registration',
        'Users',
        `New trader registered (${email} · ${phone})`,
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
      if (!user || !cred || !verifyPasswordHash(password, cred)) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }
      if (user.accountStatus === 'frozen') {
        res.status(403).json({ error: 'Account is temporarily frozen by Compliance. Contact support.' });
        return;
      }

      const updatedUser = (await updateUserFields(user.id, { lastActive: 'Just now' })) ?? user;
      const profile = toAuthProfile(updatedUser);
      const token = signSession({
        role: 'user',
        sub: updatedUser.id,
        email: updatedUser.email,
        profile,
      });
      const [orders, transactions] = await Promise.all([
        listPlanOrders(updatedUser.id),
        listTreasuryTxs(updatedUser.uid),
      ]);
      res.json({
        token,
        user: profile,
        orders,
        transactions,
      });
    })
  );

  app.get(
    '/api/auth/me',
    requireUser,
    asyncHandler(async (_req, res) => {
      const user = res.locals.user as AdminUser;
      const [orders, transactions] = await Promise.all([
        listPlanOrders(user.id),
        listTreasuryTxs(user.uid),
      ]);
      res.json({
        user: toAuthProfile(user),
        orders,
        transactions,
      });
    })
  );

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
        'Bank Wire',
        'Desk Balance',
      ];
      if (!allowedMethods.includes(paymentMethod)) {
        res.status(400).json({ error: 'Invalid payment method.' });
        return;
      }

      if (paymentMethod !== 'Desk Balance' && txReference.length < 4) {
        res.status(400).json({ error: 'Please provide your payment transaction hash or wire reference.' });
        return;
      }

      if (paymentMethod === 'Desk Balance' && user.usdtBalance < amountUsd) {
        res.status(400).json({ error: 'Insufficient USDT account balance for instant settlement.' });
        return;
      }

      const isInstant = paymentMethod === 'Desk Balance';
      if (isInstant) {
        const updated = await updateUserFields(user.id, {
          usdtBalance: Number((user.usdtBalance - amountUsd).toFixed(2)),
          planId: plan.id,
        });
        if (updated) user = updated;
      }

      const orderId = `po-${Date.now().toString().slice(-5)}`;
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
        horizonDays,
        paymentMethod,
        txReference: isInstant ? `DESK-BAL-${orderId.toUpperCase()}` : txReference,
        status: isInstant ? 'active' : 'pending',
        createdAt: nowStamp(),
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
          createdAt: nowStamp(),
        });
      }

      await addAudit(
        user.name,
        'Plans',
        `${isInstant ? 'Activated' : 'Submitted purchase request for'} ${plan.name} ($${amountUsd.toLocaleString('en-US')}) via ${paymentMethod}`,
        `${user.uid} · ${orderId}`,
        isInstant ? 'info' : 'warning'
      );

      res.status(201).json({
        order: newOrder,
        user: toAuthProfile(user),
      });
    })
  );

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
      };
      await createTreasuryTx(tx);
      await addAudit(
        user.name,
        'Treasury',
        `Submitted ${amount} ${asset} deposit for verification`,
        `${tx.id} · ${user.uid}`,
        'info'
      );

      res.status(201).json({ tx });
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

      const patch: Partial<AdminUser> = {
        name,
        phone,
        country: country || user.country,
      };
      if (kycDocType) patch.kycDocType = kycDocType;
      if (kycDocNumber) {
        patch.kycDocNumber = kycDocNumber;
        if (user.kycStatus === 'rejected') {
          patch.kycStatus = 'pending';
        }
      }

      const updatedUser = (await updateUserFields(user.id, patch)) ?? user;
      await addAudit(
        updatedUser.name,
        'Users',
        'Updated profile & KYC details',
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
      if (existing && !verifyPasswordHash(currentPassword, existing)) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }

      await setUserPassword(user.id, hashPassword(newPassword));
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
      };
      await createTreasuryTx(tx);
      await addAudit(
        user.name,
        'Treasury',
        `Requested $${amountUsd.toLocaleString('en-US')} ${asset} withdrawal`,
        `${tx.id} · ${user.uid}`,
        amountUsd >= 10000 ? 'warning' : 'info'
      );

      res.status(201).json({ tx, user: toAuthProfile(updatedUser) });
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

      const hashed = hashPassword(password);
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
        const passOk = verifyPasswordHash(password, claimedAdmin);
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

      const updatedOrder = (await updatePlanOrderStatus(id, decision)) ?? order;
      if (decision === 'active') {
        await updateUserFields(order.userId, { planId: order.planId });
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
          await updatePlanOrderStatus(poId, decision === 'approved' ? 'active' : 'rejected');
          if (decision === 'approved' && user) {
            await updateUserFields(user.id, { planId: po.planId });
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
