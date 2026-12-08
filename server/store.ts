import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { MongoClient, type Db } from 'mongodb';
import {
  INITIAL_ADMIN_USERS,
  INITIAL_AUDIT_LOGS,
  INITIAL_PLAN_ORDERS,
  INITIAL_TREASURY_TXS,
} from '../src/data/adminData.ts';
import { MEMBERSHIP_PLANS, STAKING_VAULTS } from '../src/data/marketEngine.ts';
import type {
  AdminAuditLog,
  AdminUser,
  ConnectedWeb3Wallet,
  MembershipPlan,
  PlanOrder,
  PlatformControls,
  StakingVault,
  SupportTicket,
  SupportTicketMessage,
  TreasuryTx,
} from '../src/types/crypto.ts';

export interface StoredAdminCredential {
  email: string;
  salt: string;
  hash: string;
}

export interface StoredPasswordRecord {
  salt: string;
  hash: string;
}

export interface OtpChallengeRecord {
  id: string;
  email: string;
  purpose: 'signup' | 'login' | 'verify-link' | 'verify-code';
  salt: string;
  hash: string;
  expiresAt: number;
  attempts: number;
}

export interface ExchangeConfigSnapshot {
  plans: MembershipPlan[];
  vaults: StakingVault[];
  platformControls: PlatformControls;
  telegramUsername: string;
}

interface PersistedFallbackState {
  claimedAdmin: StoredAdminCredential | null;
  userPasswords: Record<string, StoredPasswordRecord>;
  userPins: Record<string, StoredPasswordRecord>;
  otpChallenges: Record<string, OtpChallengeRecord>;
  usersStore: AdminUser[];
  planOrdersStore: PlanOrder[];
  treasuryStore: TreasuryTx[];
  auditStore: AdminAuditLog[];
  web3WalletsStore: ConnectedWeb3Wallet[];
  supportTicketsStore: SupportTicket[];
  plansStore: MembershipPlan[];
  vaultsStore: StakingVault[];
  controlsStore: PlatformControls;
  telegramUsername: string;
}

type AdminDoc = { _id: 'primary-admin' } & StoredAdminCredential;
type UserCredDoc = { _id: string; userId: string } & StoredPasswordRecord;
type OtpDoc = OtpChallengeRecord & { _id: string };
type ConfigDoc = {
  _id: 'exchange-config';
  plans: MembershipPlan[];
  vaults: StakingVault[];
  platformControls: PlatformControls;
  telegramUsername?: string;
};
type SeqDoc<T> = T & { _seq?: number };

const STATE_FILE_PATH = path.join(
  process.env.TMPDIR || '/tmp',
  'cryptohub-runtime-state.json'
);

const DEFAULT_CONTROLS: PlatformControls = {
  spotMatching: true,
  futuresMatching: true,
  withdrawalsEnabled: true,
  maintenanceBanner: false,
};

function defaultTelegramUsername(): string {
  const raw = (process.env.TELEGRAM_USERNAME || '@CryptoHubSupport').trim();
  if (!raw) return '@CryptoHubSupport';
  return raw.startsWith('@') ? raw : `@${raw}`;
}

function defaultUsers(): AdminUser[] {
  return INITIAL_ADMIN_USERS.map((u) => ({ ...u }));
}
function defaultOrders(): PlanOrder[] {
  return INITIAL_PLAN_ORDERS.map((o) => ({ ...o }));
}
function defaultTxs(): TreasuryTx[] {
  return INITIAL_TREASURY_TXS.map((t) => ({ ...t }));
}
function defaultAudits(): AdminAuditLog[] {
  return INITIAL_AUDIT_LOGS.map((l) => ({ ...l }));
}
function defaultPlans(): MembershipPlan[] {
  return MEMBERSHIP_PLANS.map((p) => ({
    ...p,
    termHorizons: [...p.termHorizons],
    highlights: [...p.highlights],
  }));
}
function defaultVaults(): StakingVault[] {
  return STAKING_VAULTS.map((v) => ({ ...v }));
}

// ==================== IN-MEMORY + /tmp FALLBACK ====================
let fallbackLoaded = false;
let claimedAdminFallback: StoredAdminCredential | null = null;
const userPasswordsFallback = new Map<string, StoredPasswordRecord>();
const userPinsFallback = new Map<string, StoredPasswordRecord>();
const otpChallengesFallback = new Map<string, OtpChallengeRecord>();
let usersFallback: AdminUser[] = defaultUsers();
let ordersFallback: PlanOrder[] = defaultOrders();
let txsFallback: TreasuryTx[] = defaultTxs();
let auditsFallback: AdminAuditLog[] = defaultAudits();
let web3WalletsFallback: ConnectedWeb3Wallet[] = [];
let supportTicketsFallback: SupportTicket[] = [];
let plansFallback: MembershipPlan[] = defaultPlans();
let vaultsFallback: StakingVault[] = defaultVaults();
let controlsFallback: PlatformControls = { ...DEFAULT_CONTROLS };
let telegramUsernameFallback: string = defaultTelegramUsername();

function loadFallbackState(force = false) {
  if (fallbackLoaded && !force) return;
  fallbackLoaded = true;
  try {
    if (!fs.existsSync(STATE_FILE_PATH)) return;
    const raw = fs.readFileSync(STATE_FILE_PATH, 'utf8');
    if (!raw) return;
    const parsed = JSON.parse(raw) as Partial<PersistedFallbackState>;
    if (parsed.claimedAdmin !== undefined) claimedAdminFallback = parsed.claimedAdmin;
    if (parsed.userPasswords && typeof parsed.userPasswords === 'object') {
      userPasswordsFallback.clear();
      for (const [k, v] of Object.entries(parsed.userPasswords)) {
        if (v && typeof v.salt === 'string' && typeof v.hash === 'string') {
          userPasswordsFallback.set(k, v);
        }
      }
    }
    if (parsed.userPins && typeof parsed.userPins === 'object') {
      userPinsFallback.clear();
      for (const [k, v] of Object.entries(parsed.userPins)) {
        if (v && typeof v.salt === 'string' && typeof v.hash === 'string') {
          userPinsFallback.set(k, v);
        }
      }
    }
    if (parsed.otpChallenges && typeof parsed.otpChallenges === 'object') {
      otpChallengesFallback.clear();
      for (const [k, v] of Object.entries(parsed.otpChallenges)) {
        if (v && typeof v.id === 'string' && v.expiresAt > Date.now()) {
          otpChallengesFallback.set(k, v);
        }
      }
    }
    if (Array.isArray(parsed.usersStore)) usersFallback = parsed.usersStore;
    if (Array.isArray(parsed.planOrdersStore)) ordersFallback = parsed.planOrdersStore;
    if (Array.isArray(parsed.treasuryStore)) txsFallback = parsed.treasuryStore;
    if (Array.isArray(parsed.auditStore)) auditsFallback = parsed.auditStore;
    if (Array.isArray(parsed.web3WalletsStore)) web3WalletsFallback = parsed.web3WalletsStore;
    if (Array.isArray(parsed.supportTicketsStore)) supportTicketsFallback = parsed.supportTicketsStore;
    if (Array.isArray(parsed.plansStore)) plansFallback = parsed.plansStore;
    if (Array.isArray(parsed.vaultsStore)) vaultsFallback = parsed.vaultsStore;
    if (parsed.controlsStore) controlsFallback = parsed.controlsStore;
    if (typeof parsed.telegramUsername === 'string' && parsed.telegramUsername.trim()) {
      telegramUsernameFallback = parsed.telegramUsername.trim();
    }
  } catch {
    // Keep defaults if snapshot unreadable
  }
}

function saveFallbackState() {
  try {
    const snapshot: PersistedFallbackState = {
      claimedAdmin: claimedAdminFallback,
      userPasswords: Object.fromEntries(userPasswordsFallback.entries()),
      userPins: Object.fromEntries(userPinsFallback.entries()),
      otpChallenges: Object.fromEntries(otpChallengesFallback.entries()),
      usersStore: usersFallback,
      planOrdersStore: ordersFallback,
      treasuryStore: txsFallback,
      auditStore: auditsFallback,
      web3WalletsStore: web3WalletsFallback,
      supportTicketsStore: supportTicketsFallback,
      plansStore: plansFallback,
      vaultsStore: vaultsFallback,
      controlsStore: controlsFallback,
      telegramUsername: telegramUsernameFallback,
    };
    fs.writeFileSync(STATE_FILE_PATH, JSON.stringify(snapshot), 'utf8');
  } catch {
    // Ignore read-only filesystem edge cases
  }
}

// ==================== MONGODB CONNECTION POOL (SERVERLESS SAFE) ====================
declare global {
  var __cryptohubMongoState:
    | {
        uri: string;
        client: MongoClient;
        dbPromise: Promise<Db>;
        seeded: boolean;
      }
    | undefined;
}

function getMongoUri(): string {
  let raw = (process.env.MONGODB_URI ?? '').trim();
  if (
    (raw.startsWith('"') && raw.endsWith('"')) ||
    (raw.startsWith("'") && raw.endsWith("'"))
  ) {
    raw = raw.slice(1, -1).trim();
  }
  const bracketedMatch = raw.match(/^(mongodb(?:\+srv)?:\/\/[^:/?#]+):<([^>]+)>(@.+)$/i);
  if (bracketedMatch) {
    const [, prefix, innerPwd, suffix] = bracketedMatch;
    if (innerPwd.toLowerCase() === 'db_password' || innerPwd.toLowerCase() === 'password') {
      return '';
    }
    raw = `${prefix}:${encodeURIComponent(innerPwd)}${suffix}`;
  }
  return raw;
}

function getMongoDbName(): string {
  return (process.env.MONGODB_DB_NAME ?? 'cryptohub').trim() || 'cryptohub';
}

export function isMongoConfigured(): boolean {
  const uri = getMongoUri();
  return uri.startsWith('mongodb://') || uri.startsWith('mongodb+srv://');
}

let lastMongoError: string | null = null;
let mongoFailureCooldown: { uri: string; retryAt: number } | null = null;

function sanitizeMongoError(err: unknown): string {
  const msg = String((err as Error)?.message || err || 'Unknown MongoDB error');
  return msg
    .replace(/mongodb(\+srv)?:\/\/[^@\s]+@/gi, 'mongodb$1://***:***@')
    .slice(0, 220);
}

async function getDb(forceRetry = false): Promise<Db | null> {
  if (!isMongoConfigured()) {
    lastMongoError = null;
    mongoFailureCooldown = null;
    return null;
  }
  const uri = getMongoUri();
  const dbName = getMongoDbName();

  if (
    !forceRetry &&
    mongoFailureCooldown &&
    mongoFailureCooldown.uri === uri &&
    Date.now() < mongoFailureCooldown.retryAt
  ) {
    return null;
  }

  if (globalThis.__cryptohubMongoState && globalThis.__cryptohubMongoState.uri === uri) {
    try {
      const db = await globalThis.__cryptohubMongoState.dbPromise;
      if (!globalThis.__cryptohubMongoState.seeded) {
        await ensureMongoSeeded(db);
        globalThis.__cryptohubMongoState.seeded = true;
      }
      lastMongoError = null;
      mongoFailureCooldown = null;
      return db;
    } catch (err) {
      lastMongoError = sanitizeMongoError(err);
      globalThis.__cryptohubMongoState = undefined;
    }
  }

  const baseOpts = {
    maxPoolSize: 5,
    minPoolSize: 0,
    serverSelectionTimeoutMS: 6000,
    connectTimeoutMS: 6000,
  };

  const connectWithOpts = async (extraOpts?: { authSource?: string }): Promise<Db> => {
    const client = new MongoClient(uri, { ...baseOpts, ...extraOpts });
    try {
      const dbPromise = client.connect().then((connected) => connected.db(dbName));
      globalThis.__cryptohubMongoState = { uri, client, dbPromise, seeded: false };
      const db = await dbPromise;
      await ensureMongoSeeded(db);
      if (globalThis.__cryptohubMongoState) {
        globalThis.__cryptohubMongoState.seeded = true;
      }
      return db;
    } catch (err) {
      try {
        await client.close();
      } catch {
        // ignore
      }
      globalThis.__cryptohubMongoState = undefined;
      throw err;
    }
  };

  try {
    const db = await connectWithOpts();
    lastMongoError = null;
    mongoFailureCooldown = null;
    return db;
  } catch (err) {
    const msg = sanitizeMongoError(err);
    const hasExplicitAuthSource = /[?&]authSource=/i.test(uri);
    const isAuthFailure = /auth|authentication failed/i.test(msg);

    if (isAuthFailure && !hasExplicitAuthSource) {
      try {
        const db = await connectWithOpts({ authSource: 'admin' });
        lastMongoError = null;
        mongoFailureCooldown = null;
        return db;
      } catch (retryErr) {
        lastMongoError = sanitizeMongoError(retryErr);
      }
    } else {
      lastMongoError = msg;
    }

    mongoFailureCooldown = { uri, retryAt: Date.now() + 30_000 };
    return null;
  }
}

async function ensureMongoSeeded(db: Db): Promise<void> {
  const configCol = db.collection<ConfigDoc>('config_docs');
  const existingConfig = await configCol.findOne({ _id: 'exchange-config' });

  if (!existingConfig) {
    await configCol.updateOne(
      { _id: 'exchange-config' },
      {
        $setOnInsert: {
          plans: defaultPlans(),
          vaults: defaultVaults(),
          platformControls: { ...DEFAULT_CONTROLS },
          telegramUsername: defaultTelegramUsername(),
        },
      },
      { upsert: true }
    );
  }

  const usersCol = db.collection<SeqDoc<AdminUser>>('users');
  const ordersCol = db.collection<SeqDoc<PlanOrder>>('plan_orders');
  const txsCol = db.collection<SeqDoc<TreasuryTx>>('treasury_txs');
  const auditsCol = db.collection<SeqDoc<AdminAuditLog>>('audit_logs');
  const credsCol = db.collection<UserCredDoc>('user_credentials');
  const pinsCol = db.collection<UserCredDoc>('user_pins');
  const otpCol = db.collection<OtpDoc>('otp_challenges');
  const walletsCol = db.collection<SeqDoc<ConnectedWeb3Wallet>>('web3_wallets');
  const ticketsCol = db.collection<SeqDoc<SupportTicket>>('support_tickets');

  await Promise.all([
    usersCol.createIndex({ id: 1 }, { unique: true }),
    usersCol.createIndex({ email: 1 }, { unique: true }),
    usersCol.createIndex({ uid: 1 }, { unique: true }),
    credsCol.createIndex({ userId: 1 }, { unique: true }),
    pinsCol.createIndex({ userId: 1 }, { unique: true }),
    otpCol.createIndex({ id: 1 }, { unique: true }),
    ordersCol.createIndex({ id: 1 }, { unique: true }),
    ordersCol.createIndex({ userId: 1 }),
    txsCol.createIndex({ id: 1 }, { unique: true }),
    txsCol.createIndex({ userUid: 1 }),
    auditsCol.createIndex({ id: 1 }, { unique: true }),
    walletsCol.createIndex({ address: 1 }, { unique: true }),
    ticketsCol.createIndex({ id: 1 }, { unique: true }),
    ticketsCol.createIndex({ ticketNumber: 1 }, { unique: true }),
    ticketsCol.createIndex({ userId: 1 }),
  ]).catch(() => {
    // Index creation may race safely across lambdas
  });

  if (!existingConfig) {
    const baseTs = Date.now();
    const seedUsers = defaultUsers();
    if (seedUsers.length > 0) {
      await usersCol
        .insertMany(
          seedUsers.map((u, idx) => ({ ...u, _seq: baseTs - idx })),
          { ordered: false }
        )
        .catch(() => {});
    }
    const seedOrders = defaultOrders();
    if (seedOrders.length > 0) {
      await ordersCol
        .insertMany(
          seedOrders.map((o, idx) => ({ ...o, _seq: baseTs - idx })),
          { ordered: false }
        )
        .catch(() => {});
    }
    const seedTxs = defaultTxs();
    if (seedTxs.length > 0) {
      await txsCol
        .insertMany(
          seedTxs.map((t, idx) => ({ ...t, _seq: baseTs - idx })),
          { ordered: false }
        )
        .catch(() => {});
    }
    const seedAudits = defaultAudits();
    if (seedAudits.length > 0) {
      await auditsCol
        .insertMany(
          seedAudits.map((a, idx) => ({ ...a, _seq: baseTs - idx })),
          { ordered: false }
        )
        .catch(() => {});
    }
  }
}

function stripInternal<T>(doc: SeqDoc<T> & { _id?: unknown }): T {
  const copy = { ...doc } as Record<string, unknown>;
  delete copy._id;
  delete copy._seq;
  return copy as T;
}

export async function getStorageInfo(forceRetry = false): Promise<{
  mode: 'mongodb' | 'memory';
  configured: boolean;
  pingOk: boolean;
  usersCount: number;
  error?: string;
}> {
  const configured = isMongoConfigured();
  const db = await getDb(forceRetry);
  if (db) {
    try {
      await db.command({ ping: 1 });
      const usersCount = await db.collection('users').countDocuments();
      return { mode: 'mongodb', configured, pingOk: true, usersCount };
    } catch (err) {
      return {
        mode: 'memory',
        configured,
        pingOk: false,
        usersCount: 0,
        error: sanitizeMongoError(err),
      };
    }
  }
  loadFallbackState();
  return {
    mode: 'memory',
    configured,
    pingOk: false,
    usersCount: usersFallback.length,
    ...(lastMongoError ? { error: lastMongoError } : {}),
  };
}

export async function getPublicConfig(): Promise<ExchangeConfigSnapshot> {
  const envTelegram = (process.env.TELEGRAM_USERNAME || '').trim();
  const db = await getDb();
  if (db) {
    const doc = await db.collection<ConfigDoc>('config_docs').findOne({ _id: 'exchange-config' });
    if (doc) {
      const tg = envTelegram
        ? envTelegram.startsWith('@')
          ? envTelegram
          : `@${envTelegram}`
        : doc.telegramUsername || defaultTelegramUsername();
      return {
        plans: doc.plans,
        vaults: doc.vaults,
        platformControls: doc.platformControls,
        telegramUsername: tg,
      };
    }
  }
  loadFallbackState();
  return {
    plans: plansFallback,
    vaults: vaultsFallback,
    platformControls: controlsFallback,
    telegramUsername: envTelegram
      ? envTelegram.startsWith('@')
        ? envTelegram
        : `@${envTelegram}`
      : telegramUsernameFallback,
  };
}

export async function updateTelegramUsername(username: string): Promise<string> {
  const clean = username.trim().replace(/^https?:\/\/t\.me\//i, '').replace(/^@+/, '');
  const formatted = clean ? `@${clean}` : '@CryptoHubSupport';
  const db = await getDb();
  if (db) {
    await db
      .collection<ConfigDoc>('config_docs')
      .updateOne({ _id: 'exchange-config' }, { $set: { telegramUsername: formatted } });
    return formatted;
  }
  loadFallbackState();
  telegramUsernameFallback = formatted;
  saveFallbackState();
  return formatted;
}

export async function updatePlanConfig(
  planId: MembershipPlan['id'],
  patch: Partial<MembershipPlan>
): Promise<{ plan: MembershipPlan; plans: MembershipPlan[] } | null> {
  const db = await getDb();
  if (db) {
    const doc = await db.collection<ConfigDoc>('config_docs').findOne({ _id: 'exchange-config' });
    if (!doc) return null;
    const plan = doc.plans.find((p) => p.id === planId);
    if (!plan) return null;
    Object.assign(plan, patch);
    await db
      .collection<ConfigDoc>('config_docs')
      .updateOne({ _id: 'exchange-config' }, { $set: { plans: doc.plans } });
    return { plan, plans: doc.plans };
  }

  loadFallbackState();
  const plan = plansFallback.find((p) => p.id === planId);
  if (!plan) return null;
  Object.assign(plan, patch);
  saveFallbackState();
  return { plan, plans: plansFallback };
}

export async function updateVaultConfig(
  vaultId: string,
  patch: Partial<StakingVault>
): Promise<{ vault: StakingVault; vaults: StakingVault[] } | null> {
  const db = await getDb();
  if (db) {
    const doc = await db.collection<ConfigDoc>('config_docs').findOne({ _id: 'exchange-config' });
    if (!doc) return null;
    const vault = doc.vaults.find((v) => v.id === vaultId);
    if (!vault) return null;
    Object.assign(vault, patch);
    await db
      .collection<ConfigDoc>('config_docs')
      .updateOne({ _id: 'exchange-config' }, { $set: { vaults: doc.vaults } });
    return { vault, vaults: doc.vaults };
  }

  loadFallbackState();
  const vault = vaultsFallback.find((v) => v.id === vaultId);
  if (!vault) return null;
  Object.assign(vault, patch);
  saveFallbackState();
  return { vault, vaults: vaultsFallback };
}

export async function toggleControl(
  key: keyof PlatformControls
): Promise<PlatformControls | null> {
  const db = await getDb();
  if (db) {
    const doc = await db.collection<ConfigDoc>('config_docs').findOne({ _id: 'exchange-config' });
    if (!doc || !(key in doc.platformControls)) return null;
    const updated: PlatformControls = {
      ...doc.platformControls,
      [key]: !doc.platformControls[key],
    };
    await db
      .collection<ConfigDoc>('config_docs')
      .updateOne({ _id: 'exchange-config' }, { $set: { platformControls: updated } });
    return updated;
  }

  loadFallbackState();
  if (!(key in controlsFallback)) return null;
  controlsFallback[key] = !controlsFallback[key];
  saveFallbackState();
  return { ...controlsFallback };
}

export async function listUsers(): Promise<AdminUser[]> {
  const db = await getDb();
  if (db) {
    const rows = await db
      .collection<SeqDoc<AdminUser>>('users')
      .find({})
      .sort({ _seq: -1 })
      .toArray();
    return rows.map((r) => stripInternal<AdminUser>(r));
  }
  loadFallbackState();
  return usersFallback;
}

export async function countUsers(): Promise<number> {
  const db = await getDb();
  if (db) {
    return db.collection('users').countDocuments();
  }
  loadFallbackState();
  return usersFallback.length;
}

export async function generateUniqueUid(): Promise<string> {
  for (let i = 0; i < 12; i++) {
    const num = crypto.randomInt(100000, 999999);
    const candidate = `UID-${num}`;
    const exists = await findUserByUid(candidate);
    if (!exists) return candidate;
  }
  return `UID-${Date.now().toString().slice(-6)}${crypto.randomInt(10, 99)}`;
}

export async function findUserByEmail(email: string): Promise<AdminUser | null> {
  const cleanEmail = email.trim().toLowerCase();
  const db = await getDb();
  if (db) {
    const row = await db
      .collection<SeqDoc<AdminUser>>('users')
      .findOne({ email: cleanEmail });
    return row ? stripInternal<AdminUser>(row) : null;
  }
  loadFallbackState();
  return usersFallback.find((u) => u.email.toLowerCase() === cleanEmail) ?? null;
}

export async function findUserById(id: string): Promise<AdminUser | null> {
  const db = await getDb();
  if (db) {
    const row = await db.collection<SeqDoc<AdminUser>>('users').findOne({ id });
    return row ? stripInternal<AdminUser>(row) : null;
  }
  loadFallbackState();
  return usersFallback.find((u) => u.id === id) ?? null;
}

export async function findUserByUid(uid: string): Promise<AdminUser | null> {
  const db = await getDb();
  if (db) {
    const row = await db.collection<SeqDoc<AdminUser>>('users').findOne({ uid });
    return row ? stripInternal<AdminUser>(row) : null;
  }
  loadFallbackState();
  return usersFallback.find((u) => u.uid === uid) ?? null;
}

export async function findUserByFirebaseUid(firebaseUid: string): Promise<AdminUser | null> {
  const clean = firebaseUid.trim();
  if (!clean) return null;
  const db = await getDb();
  if (db) {
    const row = await db.collection<SeqDoc<AdminUser>>('users').findOne({ firebaseUid: clean });
    return row ? stripInternal<AdminUser>(row) : null;
  }
  loadFallbackState();
  return usersFallback.find((u) => u.firebaseUid === clean) ?? null;
}

export async function createUser(
  user: AdminUser,
  cred?: StoredPasswordRecord
): Promise<void> {
  const db = await getDb();
  if (db) {
    await db
      .collection<SeqDoc<AdminUser>>('users')
      .insertOne({ ...user, _seq: Date.now() });
    if (cred) {
      await db.collection<UserCredDoc>('user_credentials').updateOne(
        { _id: user.id },
        { $set: { userId: user.id, salt: cred.salt, hash: cred.hash } },
        { upsert: true }
      );
    }
    return;
  }

  loadFallbackState();
  usersFallback.unshift(user);
  if (cred) userPasswordsFallback.set(user.id, cred);
  saveFallbackState();
}

export async function updateUserFields(
  userId: string,
  patch: Partial<AdminUser>
): Promise<AdminUser | null> {
  const safePatch: Partial<AdminUser> = {};
  if (patch.name !== undefined) safePatch.name = patch.name;
  if (patch.phone !== undefined) safePatch.phone = patch.phone;
  if (patch.country !== undefined) safePatch.country = patch.country;
  if (patch.planId !== undefined) safePatch.planId = patch.planId;
  if (patch.kycStatus !== undefined) safePatch.kycStatus = patch.kycStatus;
  if (patch.accountStatus !== undefined) safePatch.accountStatus = patch.accountStatus;
  if (patch.usdtBalance !== undefined) safePatch.usdtBalance = patch.usdtBalance;
  if (patch.riskScore !== undefined) safePatch.riskScore = patch.riskScore;
  if (patch.lastActive !== undefined) safePatch.lastActive = patch.lastActive;
  if (patch.kycDocType !== undefined) safePatch.kycDocType = patch.kycDocType;
  if (patch.kycDocNumber !== undefined) safePatch.kycDocNumber = patch.kycDocNumber;
  if (patch.profileAvatar !== undefined) safePatch.profileAvatar = patch.profileAvatar;
  if (patch.kycSelfieImage !== undefined) safePatch.kycSelfieImage = patch.kycSelfieImage;
  if (patch.kycIdFrontImage !== undefined) safePatch.kycIdFrontImage = patch.kycIdFrontImage;
  if (patch.kycIdBackImage !== undefined) safePatch.kycIdBackImage = patch.kycIdBackImage;
  if (patch.savedWallets !== undefined) safePatch.savedWallets = patch.savedWallets;
  if (patch.hasWithdrawPin !== undefined) safePatch.hasWithdrawPin = patch.hasWithdrawPin;
  if (patch.twoFactorEnabled !== undefined) safePatch.twoFactorEnabled = patch.twoFactorEnabled;
  if (patch.firebaseUid !== undefined) safePatch.firebaseUid = patch.firebaseUid;
  if (patch.emailVerified !== undefined) safePatch.emailVerified = patch.emailVerified;
  if (patch.web3WalletAddress !== undefined) safePatch.web3WalletAddress = patch.web3WalletAddress;
  if (patch.web3ChainName !== undefined) safePatch.web3ChainName = patch.web3ChainName;

  const db = await getDb();
  if (db) {
    const result = await db
      .collection<SeqDoc<AdminUser>>('users')
      .findOneAndUpdate(
        { id: userId },
        { $set: safePatch },
        { returnDocument: 'after' }
      );
    return result ? stripInternal<AdminUser>(result) : null;
  }

  loadFallbackState();
  const user = usersFallback.find((u) => u.id === userId);
  if (!user) return null;
  Object.assign(user, safePatch);
  saveFallbackState();
  return user;
}

export async function deleteUserById(userId: string): Promise<AdminUser | null> {
  const db = await getDb();
  if (db) {
    const existing = await db.collection<SeqDoc<AdminUser>>('users').findOne({ id: userId });
    if (!existing) return null;
    await db.collection('users').deleteOne({ id: userId });
    await db.collection('user_credentials').deleteOne({ userId });
    await db.collection('user_pins').deleteOne({ userId });
    return stripInternal<AdminUser>(existing);
  }

  loadFallbackState();
  const idx = usersFallback.findIndex((u) => u.id === userId);
  if (idx === -1) return null;
  const [removed] = usersFallback.splice(idx, 1);
  userPasswordsFallback.delete(userId);
  userPinsFallback.delete(userId);
  saveFallbackState();
  return removed;
}

export async function getUserPassword(userId: string): Promise<StoredPasswordRecord | null> {
  const db = await getDb();
  if (db) {
    const doc = await db.collection<UserCredDoc>('user_credentials').findOne({ userId });
    return doc ? { salt: doc.salt, hash: doc.hash } : null;
  }
  loadFallbackState();
  return userPasswordsFallback.get(userId) ?? null;
}

export async function setUserPassword(userId: string, cred: StoredPasswordRecord): Promise<void> {
  const db = await getDb();
  if (db) {
    await db.collection<UserCredDoc>('user_credentials').updateOne(
      { _id: userId },
      { $set: { userId, salt: cred.salt, hash: cred.hash } },
      { upsert: true }
    );
    return;
  }
  loadFallbackState();
  userPasswordsFallback.set(userId, cred);
  saveFallbackState();
}

// ==================== WITHDRAWAL PIN ====================
export async function getUserWithdrawPin(userId: string): Promise<StoredPasswordRecord | null> {
  const db = await getDb();
  if (db) {
    const doc = await db.collection<UserCredDoc>('user_pins').findOne({ userId });
    return doc ? { salt: doc.salt, hash: doc.hash } : null;
  }
  loadFallbackState();
  return userPinsFallback.get(userId) ?? null;
}

export async function setUserWithdrawPin(userId: string, pinCred: StoredPasswordRecord): Promise<void> {
  const db = await getDb();
  if (db) {
    await db.collection<UserCredDoc>('user_pins').updateOne(
      { _id: userId },
      { $set: { userId, salt: pinCred.salt, hash: pinCred.hash } },
      { upsert: true }
    );
    await updateUserFields(userId, { hasWithdrawPin: true });
    return;
  }
  loadFallbackState();
  userPinsFallback.set(userId, pinCred);
  const u = usersFallback.find((row) => row.id === userId);
  if (u) u.hasWithdrawPin = true;
  saveFallbackState();
}

// ==================== 2FA OTP CHALLENGES ====================
export async function saveOtpChallenge(record: OtpChallengeRecord): Promise<void> {
  const db = await getDb();
  if (db) {
    await db.collection<OtpDoc>('otp_challenges').updateOne(
      { _id: record.id },
      { $set: { ...record, _id: record.id } },
      { upsert: true }
    );
    return;
  }
  loadFallbackState();
  otpChallengesFallback.set(record.id, record);
  saveFallbackState();
}

export async function getOtpChallenge(id: string): Promise<OtpChallengeRecord | null> {
  const db = await getDb();
  if (db) {
    const doc = await db.collection<OtpDoc>('otp_challenges').findOne({ id });
    if (!doc) return null;
    return {
      id: doc.id,
      email: doc.email,
      purpose: doc.purpose,
      salt: doc.salt,
      hash: doc.hash,
      expiresAt: doc.expiresAt,
      attempts: doc.attempts,
    };
  }
  loadFallbackState();
  return otpChallengesFallback.get(id) ?? null;
}

export async function incrementOtpAttempts(id: string): Promise<void> {
  const db = await getDb();
  if (db) {
    await db.collection<OtpDoc>('otp_challenges').updateOne({ id }, { $inc: { attempts: 1 } });
    return;
  }
  loadFallbackState();
  const rec = otpChallengesFallback.get(id);
  if (rec) {
    rec.attempts += 1;
    saveFallbackState();
  }
}

export async function deleteOtpChallenge(id: string): Promise<void> {
  const db = await getDb();
  if (db) {
    await db.collection('otp_challenges').deleteOne({ id });
    return;
  }
  loadFallbackState();
  otpChallengesFallback.delete(id);
  saveFallbackState();
}

export async function findLatestOtpChallengeByEmail(
  email: string,
  purpose: OtpChallengeRecord['purpose']
): Promise<OtpChallengeRecord | null> {
  const cleanEmail = email.trim().toLowerCase();
  const db = await getDb();
  if (db) {
    const rows = await db
      .collection<OtpDoc>('otp_challenges')
      .find({ email: cleanEmail, purpose })
      .sort({ expiresAt: -1 })
      .limit(1)
      .toArray();
    const doc = rows[0];
    if (!doc) return null;
    return {
      id: doc.id,
      email: doc.email,
      purpose: doc.purpose,
      salt: doc.salt,
      hash: doc.hash,
      expiresAt: doc.expiresAt,
      attempts: doc.attempts,
    };
  }
  loadFallbackState();
  let latest: OtpChallengeRecord | null = null;
  for (const rec of otpChallengesFallback.values()) {
    if (rec.email.toLowerCase() === cleanEmail && rec.purpose === purpose) {
      if (!latest || rec.expiresAt >= latest.expiresAt) {
        latest = rec;
      }
    }
  }
  return latest;
}

export async function deleteOtpChallengesByEmail(
  email: string,
  purposes: OtpChallengeRecord['purpose'][]
): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  const db = await getDb();
  if (db) {
    await db
      .collection('otp_challenges')
      .deleteMany({ email: cleanEmail, purpose: { $in: purposes } });
    return;
  }
  loadFallbackState();
  let changed = false;
  for (const [id, rec] of otpChallengesFallback.entries()) {
    if (rec.email.toLowerCase() === cleanEmail && purposes.includes(rec.purpose)) {
      otpChallengesFallback.delete(id);
      changed = true;
    }
  }
  if (changed) saveFallbackState();
}

// ==================== WEB3 CONNECTED WALLETS ====================
export async function saveConnectedWeb3Wallet(wallet: ConnectedWeb3Wallet): Promise<void> {
  const normalizedAddr = wallet.address.trim();
  const db = await getDb();
  if (db) {
    await db
      .collection<SeqDoc<ConnectedWeb3Wallet>>('web3_wallets')
      .updateOne(
        { address: normalizedAddr },
        { $set: { ...wallet, address: normalizedAddr, _seq: Date.now() } },
        { upsert: true }
      );
    return;
  }
  loadFallbackState();
  const idx = web3WalletsFallback.findIndex(
    (w) => w.address.toLowerCase() === normalizedAddr.toLowerCase()
  );
  if (idx >= 0) {
    web3WalletsFallback[idx] = { ...wallet, address: normalizedAddr };
  } else {
    web3WalletsFallback.unshift({ ...wallet, address: normalizedAddr });
  }
  saveFallbackState();
}

export async function listConnectedWeb3Wallets(): Promise<ConnectedWeb3Wallet[]> {
  const db = await getDb();
  if (db) {
    const rows = await db
      .collection<SeqDoc<ConnectedWeb3Wallet>>('web3_wallets')
      .find({})
      .sort({ _seq: -1 })
      .toArray();
    return rows.map((r) => stripInternal<ConnectedWeb3Wallet>(r));
  }
  loadFallbackState();
  return web3WalletsFallback;
}

export async function removeConnectedWeb3Wallet(address: string): Promise<void> {
  const clean = address.trim();
  const db = await getDb();
  if (db) {
    await db.collection('web3_wallets').deleteOne({ address: clean });
    return;
  }
  loadFallbackState();
  web3WalletsFallback = web3WalletsFallback.filter(
    (w) => w.address.toLowerCase() !== clean.toLowerCase()
  );
  saveFallbackState();
}

// ==================== SUPPORT TICKETS ====================
export async function createSupportTicket(ticket: SupportTicket): Promise<void> {
  const db = await getDb();
  if (db) {
    await db
      .collection<SeqDoc<SupportTicket>>('support_tickets')
      .insertOne({ ...ticket, _seq: Date.now() });
    return;
  }
  loadFallbackState();
  supportTicketsFallback.unshift(ticket);
  saveFallbackState();
}

export async function listSupportTickets(userId?: string): Promise<SupportTicket[]> {
  const db = await getDb();
  if (db) {
    const filter = userId ? { userId } : {};
    const rows = await db
      .collection<SeqDoc<SupportTicket>>('support_tickets')
      .find(filter)
      .sort({ _seq: -1 })
      .toArray();
    return rows.map((r) => stripInternal<SupportTicket>(r));
  }
  loadFallbackState();
  return userId
    ? supportTicketsFallback.filter((t) => t.userId === userId)
    : supportTicketsFallback;
}

export async function findSupportTicketById(id: string): Promise<SupportTicket | null> {
  const db = await getDb();
  if (db) {
    const row = await db.collection<SeqDoc<SupportTicket>>('support_tickets').findOne({ id });
    return row ? stripInternal<SupportTicket>(row) : null;
  }
  loadFallbackState();
  return supportTicketsFallback.find((t) => t.id === id) ?? null;
}

export async function appendSupportTicketMessage(
  ticketId: string,
  msg: SupportTicketMessage,
  nextStatus: SupportTicket['status'],
  updatedAt: string
): Promise<SupportTicket | null> {
  const db = await getDb();
  if (db) {
    const updated = await db
      .collection<SeqDoc<SupportTicket>>('support_tickets')
      .findOneAndUpdate(
        { id: ticketId },
        {
          $push: { messages: msg },
          $set: { status: nextStatus, updatedAt, _seq: Date.now() },
        },
        { returnDocument: 'after' }
      );
    return updated ? stripInternal<SupportTicket>(updated) : null;
  }
  loadFallbackState();
  const ticket = supportTicketsFallback.find((t) => t.id === ticketId);
  if (!ticket) return null;
  ticket.messages.push(msg);
  ticket.status = nextStatus;
  ticket.updatedAt = updatedAt;
  saveFallbackState();
  return ticket;
}

// ==================== ORDERS, TREASURY, AUDITS, ADMIN ====================
export async function listPlanOrders(userId?: string): Promise<PlanOrder[]> {
  const db = await getDb();
  if (db) {
    const filter = userId ? { userId } : {};
    const rows = await db
      .collection<SeqDoc<PlanOrder>>('plan_orders')
      .find(filter)
      .sort({ _seq: -1 })
      .toArray();
    return rows.map((r) => stripInternal<PlanOrder>(r));
  }
  loadFallbackState();
  return userId ? ordersFallback.filter((o) => o.userId === userId) : ordersFallback;
}

export async function createPlanOrder(order: PlanOrder): Promise<void> {
  const db = await getDb();
  if (db) {
    await db
      .collection<SeqDoc<PlanOrder>>('plan_orders')
      .insertOne({ ...order, _seq: Date.now() });
    return;
  }
  loadFallbackState();
  ordersFallback.unshift(order);
  saveFallbackState();
}

export async function findPlanOrderById(id: string): Promise<PlanOrder | null> {
  const db = await getDb();
  if (db) {
    const row = await db.collection<SeqDoc<PlanOrder>>('plan_orders').findOne({ id });
    return row ? stripInternal<PlanOrder>(row) : null;
  }
  loadFallbackState();
  return ordersFallback.find((o) => o.id === id) ?? null;
}

export async function updatePlanOrderStatus(
  id: string,
  status: PlanOrder['status']
): Promise<PlanOrder | null> {
  const db = await getDb();
  if (db) {
    const updated = await db
      .collection<SeqDoc<PlanOrder>>('plan_orders')
      .findOneAndUpdate({ id }, { $set: { status } }, { returnDocument: 'after' });
    return updated ? stripInternal<PlanOrder>(updated) : null;
  }
  loadFallbackState();
  const order = ordersFallback.find((o) => o.id === id);
  if (!order) return null;
  order.status = status;
  saveFallbackState();
  return order;
}

export async function listTreasuryTxs(userUid?: string): Promise<TreasuryTx[]> {
  const db = await getDb();
  if (db) {
    const filter = userUid ? { userUid } : {};
    const rows = await db
      .collection<SeqDoc<TreasuryTx>>('treasury_txs')
      .find(filter)
      .sort({ _seq: -1 })
      .toArray();
    return rows.map((r) => stripInternal<TreasuryTx>(r));
  }
  loadFallbackState();
  return userUid ? txsFallback.filter((t) => t.userUid === userUid) : txsFallback;
}

export async function createTreasuryTx(tx: TreasuryTx): Promise<void> {
  const db = await getDb();
  if (db) {
    await db
      .collection<SeqDoc<TreasuryTx>>('treasury_txs')
      .insertOne({ ...tx, _seq: Date.now() });
    return;
  }
  loadFallbackState();
  txsFallback.unshift(tx);
  saveFallbackState();
}

export async function findTreasuryTxById(id: string): Promise<TreasuryTx | null> {
  const db = await getDb();
  if (db) {
    const row = await db.collection<SeqDoc<TreasuryTx>>('treasury_txs').findOne({ id });
    return row ? stripInternal<TreasuryTx>(row) : null;
  }
  loadFallbackState();
  return txsFallback.find((t) => t.id === id) ?? null;
}

export async function updateTreasuryTxStatus(
  id: string,
  status: TreasuryTx['status']
): Promise<TreasuryTx | null> {
  const db = await getDb();
  if (db) {
    const updated = await db
      .collection<SeqDoc<TreasuryTx>>('treasury_txs')
      .findOneAndUpdate({ id }, { $set: { status } }, { returnDocument: 'after' });
    return updated ? stripInternal<TreasuryTx>(updated) : null;
  }
  loadFallbackState();
  const tx = txsFallback.find((t) => t.id === id);
  if (!tx) return null;
  tx.status = status;
  saveFallbackState();
  return tx;
}

export async function listAuditLogs(): Promise<AdminAuditLog[]> {
  const db = await getDb();
  if (db) {
    const rows = await db
      .collection<SeqDoc<AdminAuditLog>>('audit_logs')
      .find({})
      .sort({ _seq: -1 })
      .limit(200)
      .toArray();
    return rows.map((r) => stripInternal<AdminAuditLog>(r));
  }
  loadFallbackState();
  return auditsFallback;
}

export async function appendAuditLogEntry(entry: AdminAuditLog): Promise<AdminAuditLog[]> {
  const db = await getDb();
  if (db) {
    await db
      .collection<SeqDoc<AdminAuditLog>>('audit_logs')
      .insertOne({ ...entry, _seq: Date.now() });
    return listAuditLogs();
  }
  loadFallbackState();
  auditsFallback.unshift(entry);
  if (auditsFallback.length > 200) {
    auditsFallback = auditsFallback.slice(0, 200);
  }
  saveFallbackState();
  return auditsFallback;
}

export async function getClaimedAdmin(): Promise<StoredAdminCredential | null> {
  const db = await getDb();
  if (db) {
    const doc = await db
      .collection<AdminDoc>('admin_credentials')
      .findOne({ _id: 'primary-admin' });
    return doc ? { email: doc.email, salt: doc.salt, hash: doc.hash } : null;
  }
  loadFallbackState(claimedAdminFallback === null);
  return claimedAdminFallback;
}

export async function saveClaimedAdmin(cred: StoredAdminCredential): Promise<void> {
  const db = await getDb();
  if (db) {
    await db.collection<AdminDoc>('admin_credentials').updateOne(
      { _id: 'primary-admin' },
      { $set: { email: cred.email, salt: cred.salt, hash: cred.hash } },
      { upsert: true }
    );
    return;
  }
  loadFallbackState();
  claimedAdminFallback = cred;
  saveFallbackState();
}

export async function getAdminConsoleSnapshot() {
  const [users, planOrders, treasuryTxs, auditLogs, config, web3Wallets, supportTickets] =
    await Promise.all([
      listUsers(),
      listPlanOrders(),
      listTreasuryTxs(),
      listAuditLogs(),
      getPublicConfig(),
      listConnectedWeb3Wallets(),
      listSupportTickets(),
    ]);
  return {
    users,
    planOrders,
    treasuryTxs,
    auditLogs,
    web3Wallets,
    supportTickets,
    plans: config.plans,
    vaults: config.vaults,
    platformControls: config.platformControls,
    telegramUsername: config.telegramUsername,
  };
}
