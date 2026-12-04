import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { INITIAL_ADMIN_USERS, INITIAL_AUDIT_LOGS, INITIAL_PLAN_ORDERS, INITIAL_TREASURY_TXS } from './src/data/adminData.ts';
import { MEMBERSHIP_PLANS, STAKING_VAULTS } from './src/data/marketEngine.ts';
import { OFFICIAL_BTC_ADDRESS, OFFICIAL_TRC20_ADDRESS } from './src/data/paymentWallets.ts';
import type {
  AdminAuditLog,
  AdminUser,
  AuthUserProfile,
  MembershipPlan,
  PlanOrder,
  PlatformControls,
  StakingVault,
  TreasuryTx,
} from './src/types/crypto.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface StoredAdminCredential {
  email: string;
  salt: string;
  hash: string;
}

interface StoredPasswordRecord {
  salt: string;
  hash: string;
}

interface SessionPayload {
  role: 'admin' | 'user';
  sub: string;
  email: string;
  exp: number;
}

// In-memory operational store (survives client refreshes during server lifecycle)
let claimedAdmin: StoredAdminCredential | null = null;
const userPasswords = new Map<string, StoredPasswordRecord>();

const usersStore: AdminUser[] = INITIAL_ADMIN_USERS.map((u) => ({ ...u }));
const planOrdersStore: PlanOrder[] = INITIAL_PLAN_ORDERS.map((o) => ({ ...o }));
const treasuryStore: TreasuryTx[] = INITIAL_TREASURY_TXS.map((t) => ({ ...t }));
const auditStore: AdminAuditLog[] = INITIAL_AUDIT_LOGS.map((l) => ({ ...l }));
const plansStore: MembershipPlan[] = MEMBERSHIP_PLANS.map((p) => ({
  ...p,
  termHorizons: [...p.termHorizons],
  highlights: [...p.highlights],
}));
const vaultsStore: StakingVault[] = STAKING_VAULTS.map((v) => ({ ...v }));
const controlsStore: PlatformControls = {
  spotMatching: true,
  futuresMatching: true,
  withdrawalsEnabled: true,
  maintenanceBanner: false,
};

function nowStamp(): string {
  return `Today ${new Date().toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })}`;
}

function addAudit(
  actor: string,
  module: AdminAuditLog['module'],
  action: string,
  target: string,
  severity: AdminAuditLog['severity'] = 'info'
) {
  auditStore.unshift({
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

function requireUser(req: Request, res: Response, next: NextFunction) {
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
  const user = usersStore.find((u) => u.id === session.sub);
  if (!user) {
    res.status(401).json({ error: 'Account not found.' });
    return;
  }
  res.locals.session = session;
  res.locals.user = user;
  next();
}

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
  };
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // ==================== PUBLIC CONFIG ====================
  app.get('/api/public/config', (_req, res) => {
    res.json({
      plans: plansStore,
      vaults: vaultsStore,
      platformControls: controlsStore,
    });
  });

  // ==================== USER AUTH & PLAN PURCHASE ====================
  app.post('/api/auth/signup', (req, res) => {
    const body = req.body as Record<string, unknown>;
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
    if (usersStore.some((u) => u.email.toLowerCase() === email)) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
      return;
    }

    const nextNum = 10550 + usersStore.length;
    const newUser: AdminUser = {
      id: `usr-${Date.now()}`,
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

    usersStore.unshift(newUser);
    userPasswords.set(newUser.id, hashPassword(password));
    addAudit(
      'Registration',
      'Users',
      `New trader registered (${email} · ${phone})`,
      `${newUser.uid} · ${newUser.name}`,
      'info'
    );

    const token = signSession({ role: 'user', sub: newUser.id, email: newUser.email });
    res.status(201).json({
      token,
      user: toAuthProfile(newUser),
      orders: [],
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const email = String(body.email ?? '').trim().toLowerCase();
    const password = String(body.password ?? '');

    const user = usersStore.find((u) => u.email.toLowerCase() === email);
    const cred = user ? userPasswords.get(user.id) : undefined;
    if (!user || !cred || !verifyPasswordHash(password, cred)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    if (user.accountStatus === 'frozen') {
      res.status(403).json({ error: 'Account is temporarily frozen by Compliance. Contact support.' });
      return;
    }

    user.lastActive = 'Just now';
    const token = signSession({ role: 'user', sub: user.id, email: user.email });
    const orders = planOrdersStore.filter((o) => o.userId === user.id);
    res.json({
      token,
      user: toAuthProfile(user),
      orders,
    });
  });

  app.get('/api/auth/me', requireUser, (req, res) => {
    const user = res.locals.user as AdminUser;
    const orders = planOrdersStore.filter((o) => o.userId === user.id);
    res.json({
      user: toAuthProfile(user),
      orders,
    });
  });

  app.post('/api/plans/purchase', requireUser, (req, res) => {
    const user = res.locals.user as AdminUser;
    if (user.accountStatus === 'frozen') {
      res.status(403).json({ error: 'Frozen accounts cannot submit new plan allocations.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const planId = String(body.planId ?? '') as MembershipPlan['id'];
    const amountUsd = Number(body.amountUsd);
    const horizonDays = Number(body.horizonDays);
    const paymentMethod = String(body.paymentMethod ?? 'USDT TRC-20') as PlanOrder['paymentMethod'];
    const txReference = String(body.txReference ?? '').trim();

    const plan = plansStore.find((p) => p.id === planId);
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
      user.usdtBalance = Number((user.usdtBalance - amountUsd).toFixed(2));
      user.planId = plan.id;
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
    planOrdersStore.unshift(newOrder);

    if (!isInstant) {
      const txAsset = paymentMethod === 'Bitcoin (BTC)' ? 'BTC' : 'USDT';
      const walletRef =
        paymentMethod === 'Bitcoin (BTC)'
          ? OFFICIAL_BTC_ADDRESS
          : paymentMethod === 'USDT TRC-20'
          ? OFFICIAL_TRC20_ADDRESS
          : paymentMethod;

      treasuryStore.unshift({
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

    addAudit(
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
  });

  app.post('/api/user/deposit', requireUser, (req, res) => {
    const user = res.locals.user as AdminUser;
    const body = req.body as Record<string, unknown>;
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
    treasuryStore.unshift(tx);
    addAudit(user.name, 'Treasury', `Submitted ${amount} ${asset} deposit for verification`, `${tx.id} · ${user.uid}`, 'info');

    res.status(201).json({ tx });
  });

  // ==================== ADMIN AUTHENTICATION ====================
  app.get('/api/admin/status', (_req, res) => {
    const envPasscode = (process.env.ADMIN_PASSCODE ?? '').trim();
    const envEmail = (process.env.ADMIN_EMAIL ?? '').trim().toLowerCase();
    const configured = envPasscode.length > 0 || claimedAdmin !== null;
    res.json({
      configured,
      emailHint: envPasscode.length > 0 ? envEmail : claimedAdmin?.email ?? '',
    });
  });

  app.post('/api/admin/bootstrap', (req, res) => {
    const envPasscode = (process.env.ADMIN_PASSCODE ?? '').trim();
    if (envPasscode.length > 0 || claimedAdmin !== null) {
      res.status(409).json({ error: 'Admin credentials are already configured. Please sign in.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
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
    claimedAdmin = { email, ...hashed };

    addAudit('System', 'System', `Admin portal claimed and locked by ${email}`, 'Admin Auth', 'warning');
    const token = signSession({ role: 'admin', sub: 'admin-root', email });
    res.status(201).json({ token, email });
  });

  app.post('/api/admin/login', (req, res) => {
    const body = req.body as Record<string, unknown>;
    const email = String(body.email ?? '').trim().toLowerCase();
    const password = String(body.password ?? '');

    const envPasscode = (process.env.ADMIN_PASSCODE ?? '').trim();
    const envEmail = (process.env.ADMIN_EMAIL ?? '').trim().toLowerCase();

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
      res.status(400).json({ error: 'Admin access has not been initialized yet.' });
      return;
    }

    if (!authorized) {
      addAudit('Auth Gateway', 'System', `Failed admin login attempt (${email || 'unknown'})`, '/admin', 'critical');
      res.status(401).json({ error: 'Invalid admin email or password.' });
      return;
    }

    addAudit(email, 'System', 'Signed into Admin Operations Console', '/admin', 'info');
    const token = signSession({ role: 'admin', sub: 'admin-root', email });
    res.json({ token, email });
  });

  // ==================== ADMIN MANAGEMENT ROUTES ====================
  app.get('/api/admin/state', requireAdmin, (_req, res) => {
    res.json({
      users: usersStore,
      planOrders: planOrdersStore,
      treasuryTxs: treasuryStore,
      auditLogs: auditStore,
      plans: plansStore,
      vaults: vaultsStore,
      platformControls: controlsStore,
    });
  });

  app.patch('/api/admin/users/:id', requireAdmin, (req, res) => {
    const id = req.params.id;
    const user = usersStore.find((u) => u.id === id);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const body = req.body as Partial<AdminUser> & { logAction?: string };
    if (body.kycStatus && ['verified', 'pending', 'rejected'].includes(body.kycStatus)) {
      user.kycStatus = body.kycStatus;
    }
    if (body.accountStatus && ['active', 'frozen'].includes(body.accountStatus)) {
      user.accountStatus = body.accountStatus;
    }
    if (body.planId && ['starter', 'business', 'elite'].includes(body.planId)) {
      user.planId = body.planId;
    }
    if (typeof body.usdtBalance === 'number' && Number.isFinite(body.usdtBalance) && body.usdtBalance >= 0) {
      user.usdtBalance = Number(body.usdtBalance.toFixed(2));
    }
    if (body.riskScore && ['Low', 'Medium', 'Elevated'].includes(body.riskScore)) {
      user.riskScore = body.riskScore;
    }

    const session = res.locals.session as SessionPayload;
    addAudit(
      session.email,
      'Users',
      body.logAction || 'Updated account profile & permissions',
      `${user.uid} · ${user.name}`,
      user.accountStatus === 'frozen' || user.kycStatus === 'rejected' ? 'critical' : 'info'
    );

    res.json({ user, auditLogs: auditStore });
  });

  app.delete('/api/admin/users/:id', requireAdmin, (req, res) => {
    const id = req.params.id;
    const idx = usersStore.findIndex((u) => u.id === id);
    if (idx === -1) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const [removed] = usersStore.splice(idx, 1);
    userPasswords.delete(id);
    const session = res.locals.session as SessionPayload;
    addAudit(session.email, 'Users', 'Removed user account from directory', `${removed.uid} · ${removed.email}`, 'critical');
    res.json({ ok: true, auditLogs: auditStore });
  });

  app.patch('/api/admin/plan-orders/:id', requireAdmin, (req, res) => {
    const id = req.params.id;
    const order = planOrdersStore.find((o) => o.id === id);
    if (!order) {
      res.status(404).json({ error: 'Plan order not found.' });
      return;
    }

    const decision = String((req.body as Record<string, unknown>).decision ?? '');
    if (decision !== 'active' && decision !== 'rejected') {
      res.status(400).json({ error: 'Invalid decision.' });
      return;
    }

    order.status = decision;
    const user = usersStore.find((u) => u.id === order.userId);
    if (user && decision === 'active') {
      user.planId = order.planId;
    }

    // Sync matching treasury record if present
    const linkedTx = treasuryStore.find((t) => t.id === `tx-${order.id}`);
    if (linkedTx) {
      linkedTx.status = decision === 'active' ? 'approved' : 'rejected';
    }

    const session = res.locals.session as SessionPayload;
    addAudit(
      session.email,
      'Plans',
      `${decision === 'active' ? 'Activated' : 'Rejected'} ${order.planName} ($${order.amountUsd.toLocaleString('en-US')})`,
      `${order.id} · ${order.userUid}`,
      decision === 'rejected' ? 'warning' : 'info'
    );

    res.json({ order, users: usersStore, treasuryTxs: treasuryStore, auditLogs: auditStore });
  });

  app.patch('/api/admin/treasury/:id', requireAdmin, (req, res) => {
    const id = req.params.id;
    const tx = treasuryStore.find((t) => t.id === id);
    if (!tx) {
      res.status(404).json({ error: 'Transaction not found.' });
      return;
    }

    const decision = String((req.body as Record<string, unknown>).decision ?? '');
    if (decision !== 'approved' && decision !== 'rejected') {
      res.status(400).json({ error: 'Invalid decision.' });
      return;
    }

    tx.status = decision;
    const user = usersStore.find((u) => u.uid === tx.userUid);
    if (
      decision === 'approved' &&
      user &&
      tx.type === 'Deposit' &&
      (tx.asset === 'USDT' || tx.asset === 'USDC' || tx.asset === 'BTC')
    ) {
      user.usdtBalance = Number((user.usdtBalance + tx.usdValue).toFixed(2));
    }

    // If linked to a plan order, update plan order too
    if (tx.id.startsWith('tx-po-')) {
      const poId = tx.id.slice(3);
      const po = planOrdersStore.find((o) => o.id === poId);
      if (po) {
        po.status = decision === 'approved' ? 'active' : 'rejected';
        if (decision === 'approved' && user) {
          user.planId = po.planId;
        }
      }
    }

    const session = res.locals.session as SessionPayload;
    addAudit(
      session.email,
      'Treasury',
      `${decision === 'approved' ? 'Approved' : 'Rejected'} ${tx.type} (${tx.amount} ${tx.asset})`,
      `${tx.id} · ${tx.userUid}`,
      decision === 'rejected' ? 'warning' : 'info'
    );

    res.json({ tx, users: usersStore, planOrders: planOrdersStore, auditLogs: auditStore });
  });

  app.patch('/api/admin/plans/:id', requireAdmin, (req, res) => {
    const id = req.params.id as MembershipPlan['id'];
    const plan = plansStore.find((p) => p.id === id);
    if (!plan) {
      res.status(404).json({ error: 'Plan not found.' });
      return;
    }

    const body = req.body as Partial<MembershipPlan>;
    if (typeof body.dailyTargetRate === 'number' && Number.isFinite(body.dailyTargetRate)) {
      plan.dailyTargetRate = body.dailyTargetRate;
    }
    if (typeof body.minAllocation === 'number' && Number.isFinite(body.minAllocation)) {
      plan.minAllocation = body.minAllocation;
    }
    if (typeof body.maxAllocation === 'number' && Number.isFinite(body.maxAllocation)) {
      plan.maxAllocation = Math.max(plan.minAllocation, body.maxAllocation);
    }
    if (typeof body.makerFeeBps === 'number' && Number.isFinite(body.makerFeeBps)) {
      plan.makerFeeBps = body.makerFeeBps;
    }
    if (typeof body.takerFeeBps === 'number' && Number.isFinite(body.takerFeeBps)) {
      plan.takerFeeBps = body.takerFeeBps;
    }
    if (typeof body.maxLeverage === 'number' && Number.isFinite(body.maxLeverage) && body.maxLeverage >= 1) {
      plan.maxLeverage = body.maxLeverage;
    }

    const session = res.locals.session as SessionPayload;
    addAudit(session.email, 'Plans', `Updated ${plan.name} (${plan.dailyTargetRate}% daily)`, plan.name, 'warning');
    res.json({ plan, plans: plansStore, auditLogs: auditStore });
  });

  app.patch('/api/admin/vaults/:id', requireAdmin, (req, res) => {
    const id = req.params.id;
    const vault = vaultsStore.find((v) => v.id === id);
    if (!vault) {
      res.status(404).json({ error: 'Vault not found.' });
      return;
    }

    const body = req.body as Partial<StakingVault>;
    if (typeof body.flexibleApy === 'number' && Number.isFinite(body.flexibleApy)) {
      vault.flexibleApy = body.flexibleApy;
    }
    if (typeof body.days30Apy === 'number' && Number.isFinite(body.days30Apy)) {
      vault.days30Apy = body.days30Apy;
    }
    if (typeof body.days90Apy === 'number' && Number.isFinite(body.days90Apy)) {
      vault.days90Apy = body.days90Apy;
    }
    if (typeof body.paused === 'boolean') {
      vault.paused = body.paused;
    }

    const session = res.locals.session as SessionPayload;
    addAudit(
      session.email,
      'Plans',
      body.paused !== undefined ? `${body.paused ? 'Paused' : 'Reopened'} ${vault.symbol} vault` : `Updated ${vault.symbol} vault APYs`,
      vault.name,
      body.paused ? 'warning' : 'info'
    );
    res.json({ vault, vaults: vaultsStore, auditLogs: auditStore });
  });

  app.patch('/api/admin/controls', requireAdmin, (req, res) => {
    const key = String((req.body as Record<string, unknown>).key ?? '') as keyof PlatformControls;
    if (!(key in controlsStore)) {
      res.status(400).json({ error: 'Unknown control key.' });
      return;
    }
    controlsStore[key] = !controlsStore[key];
    const session = res.locals.session as SessionPayload;
    addAudit(
      session.email,
      'System',
      `Toggled ${key} to ${controlsStore[key] ? 'ON' : 'OFF'}`,
      'Global Exchange Engine',
      key === 'maintenanceBanner' || !controlsStore[key] ? 'warning' : 'info'
    );
    res.json({ platformControls: controlsStore, auditLogs: auditStore });
  });

  app.post('/api/admin/audit', requireAdmin, (req, res) => {
    const body = req.body as {
      module?: AdminAuditLog['module'];
      action?: string;
      target?: string;
      severity?: AdminAuditLog['severity'];
    };
    const session = res.locals.session as SessionPayload;
    addAudit(
      session.email,
      body.module || 'Markets',
      String(body.action ?? 'Admin action executed'),
      String(body.target ?? 'Exchange'),
      body.severity || 'info'
    );
    res.json({ auditLogs: auditStore });
  });

  // ==================== VITE / STATIC SPA FALLBACK ====================
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CryptoHub server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
