// Native Bun.password (argon2id) Account Auth, Email/SMTP Password Reset, RFC 6238 TOTP 2FA,
// Env-Seeded Admin Bootstrap & Single-Use WS / Revocable 24h Account API Session Manager.

import { createHash, randomBytes, randomInt } from 'node:crypto';
import type { AccountRow, GameDatabase } from './types.js';
import {
  buildOtpAuthUri,
  consumeBackupCode,
  generateBackupCodes,
  generateTotpSecret,
  verifyTotpCode,
} from './totp.js';
import { isSmtpConfigured, sendPasswordResetEmail } from './mail.js';

const USERNAME_RE = /^[A-Za-z0-9 _-]+$/;
const EMAIL_RE = /^[^\s@<>(),;:"'[\]\\]+@[^\s@<>(),;:"'[\]\\]+\.[^\s@<>(),;:"'[\]\\]{2,}$/;
const WS_TOKEN_TTL_MS = 30_000; // Short-lived single-use 30s WS handshake token
const API_SESSION_TTL_MS = 24 * 60 * 60_000; // 24h revocable HTTP Bearer token for /api/account/* & /api/admin/*
const CHALLENGE_TTL_MS = 5 * 60_000; // 5-minute 2FA login challenge TTL
const PENDING_TOTP_TTL_MS = 15 * 60_000; // 15-minute 2FA setup window
const PASSWORD_RESET_TTL_MS = 30 * 60_000; // 30-minute password reset link/code TTL
const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60_000; // 30-day rotating HttpOnly refresh token TTL
const MAX_FAILED_LOGINS = 10;
const FAILED_LOGIN_LOCKOUT_MS = 60_000; // 1-minute per-username lockout after 10 consecutive bad passwords
const MAX_FAILED_LOGIN_RECORDS = 16_384;
const MAX_API_SESSIONS = 32_768;

export interface AuthSessionToken {
  token: string;
  accountId: number;
  username: string;
  ephemeral: boolean;
  spawnMode?: 'spread' | 'hotspot' | 'full_gameplay';
  expiresAt: number;
}

interface ApiBearerSession {
  token: string;
  accountId: number;
  expiresAt: number;
}

interface TwoFaChallenge {
  challengeToken: string;
  accountId: number;
  username: string;
  attempts: number;
  rememberMe: boolean;
  expiresAt: number;
}

export type RefreshTokenRotateResult =
  | {
      ok: true;
      status: number;
      newRefreshToken: string;
      token: string;
      apiToken: string;
      accountId: number;
      username: string;
      role: 'admin' | 'player';
      isAdmin: boolean;
      email: string | null;
      totpEnabled: boolean;
    }
  | {
      ok: false;
      status: number;
      error: string;
      reuseDetected?: boolean;
      unauthenticated?: boolean;
      reason?: string;
    };

interface PendingTotpSetup {
  secret: string;
  expiresAt: number;
}

export type AuthResult =
  | {
      ok: true;
      status: number;
      token: string;
      apiToken: string;
      username: string;
      accountId: number;
      email: string | null;
      totpEnabled: boolean;
      isAdmin: boolean;
      rememberMe?: boolean;
      usedBackupCode?: boolean;
      backupCodesRemaining?: number;
    }
  | {
      ok: false;
      status: number;
      requires2FA: true;
      challengeToken: string;
      username: string;
      message: string;
    }
  | { ok: false; status: number; error: string };

export interface SimpleApiResult {
  ok: boolean;
  status: number;
  error?: string;
  message?: string;
  [k: string]: unknown;
}

export function validateUsername(
  rawUsername: unknown
): { ok: true; username: string } | { ok: false; error: string } {
  if (typeof rawUsername !== 'string') {
    return { ok: false, error: 'Username is required.' };
  }
  const username = rawUsername.trim().replace(/\s+/g, ' ');
  if (username.length < 3 || username.length > 16) {
    return { ok: false, error: 'Username must be between 3 and 16 characters.' };
  }
  if (!USERNAME_RE.test(username)) {
    return {
      ok: false,
      error: 'Username may only contain letters, numbers, spaces, hyphens, and underscores.',
    };
  }
  return { ok: true, username };
}

export function validatePassword(
  rawPassword: unknown
): { ok: true; password: string } | { ok: false; error: string } {
  if (typeof rawPassword !== 'string' || rawPassword.length < 4) {
    return { ok: false, error: 'Password must be at least 4 characters.' };
  }
  if (rawPassword.length > 128) {
    return { ok: false, error: 'Password is too long (max 128 characters).' };
  }
  return { ok: true, password: rawPassword };
}

export function validateEmail(
  rawEmail: unknown
): { ok: true; email: string } | { ok: false; error: string } {
  if (typeof rawEmail !== 'string') {
    return { ok: false, error: 'A valid email address is required.' };
  }
  const email = rawEmail.trim().toLowerCase();
  if (email.length < 5 || email.length > 254 || !EMAIL_RE.test(email)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  return { ok: true, email };
}

export function validateCredentials(
  rawUsername: unknown,
  rawPassword: unknown
): { ok: true; username: string; password: string } | { ok: false; error: string } {
  if (typeof rawUsername !== 'string' || typeof rawPassword !== 'string') {
    return { ok: false, error: 'Username and password are required.' };
  }
  const u = validateUsername(rawUsername);
  if (!u.ok) return u;
  const p = validatePassword(rawPassword);
  if (!p.ok) return p;
  return { ok: true, username: u.username, password: p.password };
}

function sha256Hex(prefix: string, value: string): string {
  return createHash('sha256').update(`${prefix}:${value}`).digest('hex');
}

function parseBackupCodeHashes(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

interface FailedLoginRecord {
  failures: number;
  lockedUntil: number;
  lastAttemptAt: number;
}

export class AuthService {
  private readonly tokens = new Map<string, AuthSessionToken>();
  private readonly pendingTokenByAccountId = new Map<number, string>();
  private readonly apiSessions = new Map<string, ApiBearerSession>();
  private readonly twoFaChallenges = new Map<string, TwoFaChallenge>();
  private readonly pendingTotpByAccountId = new Map<number, PendingTotpSetup>();
  private readonly lastTotpStepByAccountId = new Map<number, number>();
  private readonly failedLoginsByUser = new Map<string, FailedLoginRecord>();
  private nextEphemeralAccountId = -1;
  private lastPruneAt = 0;

  constructor(
    private readonly db: GameDatabase,
    private readonly isAccountOnline: (accountId: number) => boolean,
    private readonly onForceDisconnectAccount?: (accountId: number, reason: string) => void
  ) {}

  /**
   * Startup Env-Seeded Admin Account Bootstrap (`ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_EMAIL`).
   * CRITICAL: If the account already exists, NEVER overwrites its password_hash or email on restart!
   * Only ensures `is_admin = 1` so password changes via Settings / Forgot Password persist permanently.
   */
  async ensureSeededAdmin(): Promise<void> {
    const rawUser = (process.env.ADMIN_USERNAME ?? '').trim();
    const rawPass = process.env.ADMIN_PASSWORD ?? '';
    const rawEmail = (process.env.ADMIN_EMAIL ?? '').trim();
    if (!rawUser || !rawPass) return;

    const uCheck = validateUsername(rawUser);
    if (!uCheck.ok) {
      console.warn(`[Open OldRune Auth] Skipping ADMIN_USERNAME seed: ${uCheck.error}`);
      return;
    }

    const existing = this.db.getAccountByUsername(uCheck.username);
    if (existing) {
      if (existing.is_admin !== 1 || existing.rights < 2) {
        this.db.setAccountAdmin(existing.id, true);
        console.log(
          `[Open OldRune Auth] Ensured admin privileges for existing account "${existing.username}" (id=${existing.id}).`
        );
      }
      return;
    }

    const pCheck = validatePassword(rawPass);
    if (!pCheck.ok) {
      console.warn(`[Open OldRune Auth] Skipping ADMIN_PASSWORD seed: ${pCheck.error}`);
      return;
    }

    let validEmail: string | null = null;
    if (rawEmail) {
      const eCheck = validateEmail(rawEmail);
      if (eCheck.ok && !this.db.getAccountByEmail(eCheck.email)) {
        validEmail = eCheck.email;
      } else {
        console.warn(`[Open OldRune Auth] ADMIN_EMAIL invalid or already in use; creating admin without email.`);
      }
    }

    const passwordHash = await Bun.password.hash(pCheck.password, {
      algorithm: 'argon2id',
      memoryCost: 19456,
      timeCost: 2,
    });

    const acc = this.db.createAccount(uCheck.username, uCheck.username, passwordHash, {
      skipTutorial: true,
      email: validEmail,
      isAdmin: true,
    });
    console.log(
      `[Open OldRune Auth] Seeded initial admin account "${acc.username}" (id=${acc.id}, Lumbridge spawn, email=${validEmail ?? 'unset'}).`
    );
  }

  private pruneExpired(): void {
    const now = Date.now();
    if (now - this.lastPruneAt < 5000) return;
    this.lastPruneAt = now;

    for (const [key, entry] of this.tokens) {
      if (entry.expiresAt <= now) {
        this.tokens.delete(key);
        if (!entry.ephemeral && this.pendingTokenByAccountId.get(entry.accountId) === key) {
          this.pendingTokenByAccountId.delete(entry.accountId);
        }
      }
    }

    if (this.apiSessions.size > 4096) {
      for (const [k, s] of this.apiSessions) {
        if (s.expiresAt <= now) this.apiSessions.delete(k);
      }
      if (this.apiSessions.size > MAX_API_SESSIONS) {
        const excess = this.apiSessions.size - MAX_API_SESSIONS;
        let dropped = 0;
        for (const k of this.apiSessions.keys()) {
          this.apiSessions.delete(k);
          if (++dropped >= excess) break;
        }
      }
    }

    if (this.twoFaChallenges.size > 0) {
      for (const [k, c] of this.twoFaChallenges) {
        if (c.expiresAt <= now) this.twoFaChallenges.delete(k);
      }
    }

    if (this.pendingTotpByAccountId.size > 0) {
      for (const [k, p] of this.pendingTotpByAccountId) {
        if (p.expiresAt <= now) this.pendingTotpByAccountId.delete(k);
      }
    }

    if (this.failedLoginsByUser.size > 4096) {
      for (const [u, rec] of this.failedLoginsByUser) {
        const expiredLock = rec.lockedUntil > 0 && rec.lockedUntil <= now;
        const staleProbe = rec.lockedUntil === 0 && now - rec.lastAttemptAt > FAILED_LOGIN_LOCKOUT_MS;
        if (expiredLock || staleProbe) {
          this.failedLoginsByUser.delete(u);
        }
      }
      if (this.failedLoginsByUser.size > MAX_FAILED_LOGIN_RECORDS) {
        const excess = this.failedLoginsByUser.size - MAX_FAILED_LOGIN_RECORDS;
        let removed = 0;
        for (const u of this.failedLoginsByUser.keys()) {
          this.failedLoginsByUser.delete(u);
          if (++removed >= excess) break;
        }
      }
    }
  }

  private issueTokenPair(
    accountId: number,
    username: string,
    ephemeral: boolean,
    spawnMode?: 'spread' | 'hotspot' | 'full_gameplay'
  ): { token: string; apiToken: string } {
    if (this.tokens.size > 16_000 || this.apiSessions.size > 16_000) this.pruneExpired();

    // Single active unconsumed WS handshake token per real account prevents parallel dual-login WS races!
    if (!ephemeral && accountId > 0) {
      const prevToken = this.pendingTokenByAccountId.get(accountId);
      if (prevToken) {
        this.tokens.delete(prevToken);
      }
    }

    const now = Date.now();
    const token = randomBytes(24).toString('hex');
    this.tokens.set(token, {
      token,
      accountId,
      username,
      ephemeral,
      spawnMode,
      expiresAt: now + WS_TOKEN_TTL_MS,
    });
    if (!ephemeral && accountId > 0) {
      this.pendingTokenByAccountId.set(accountId, token);
    }

    // Register BOTH `token` AND dedicated `apiToken` in revocable 24h HTTP Bearer sessions
    // so `/api/account/*` & `/api/admin/*` work cleanly after `/ws` consumes the single-use WS ticket!
    if (!ephemeral && accountId > 0) {
      const apiToken = randomBytes(24).toString('hex');
      const exp = now + API_SESSION_TTL_MS;
      this.apiSessions.set(token, { token, accountId, expiresAt: exp });
      this.apiSessions.set(apiToken, { token: apiToken, accountId, expiresAt: exp });
      return { token, apiToken };
    }

    return { token, apiToken: token };
  }

  /**
   * Immediately revokes all WS handshake tickets, HTTP Bearer sessions, 2FA challenges,
   * and pending 2FA setups for `accountId`. Optionally preserves one freshly rotated token pair.
   */
  revokeAccountSessions(accountId: number, keepTokens?: Set<string>): void {
    const pendingWs = this.pendingTokenByAccountId.get(accountId);
    if (pendingWs && !keepTokens?.has(pendingWs)) {
      this.tokens.delete(pendingWs);
      this.pendingTokenByAccountId.delete(accountId);
    }
    for (const [k, s] of this.apiSessions) {
      if (s.accountId === accountId && !keepTokens?.has(k)) {
        this.apiSessions.delete(k);
      }
    }
    for (const [k, c] of this.twoFaChallenges) {
      if (c.accountId === accountId) {
        this.twoFaChallenges.delete(k);
      }
    }
    this.pendingTotpByAccountId.delete(accountId);
    this.db.revokeAllRefreshTokensForAccount(accountId, Date.now());
  }

  revokeBearerToken(authHeader: string | null): number | null {
    if (!authHeader) return null;
    const match = authHeader.match(/^Bearer\s+([A-Za-z0-9_-]{16,128})$/i);
    if (!match) return null;
    const rawToken = match[1];
    const sess = this.apiSessions.get(rawToken);
    this.apiSessions.delete(rawToken);
    this.tokens.delete(rawToken);
    return sess?.accountId ?? null;
  }

  /**
   * Issues a brand-new 256-bit rotating refresh token (new family_id, 30-day TTL).
   */
  issueRefreshToken(accountId: number, userAgent?: string | null): string {
    const raw = randomBytes(32).toString('hex');
    const familyId = randomBytes(16).toString('hex');
    const tokenHash = sha256Hex('oldrune:rt', raw);
    const now = Date.now();
    this.db.createRefreshToken(accountId, familyId, tokenHash, now + REFRESH_TOKEN_TTL_MS, userAgent ?? null);
    return raw;
  }

  /**
   * OWASP RFC 6749/9700 Rotating Refresh Token exchange with Theft / Reuse Detection:
   * - If an already-rotated token is presented again, atomically revokes the ENTIRE family
   *   and all active API sessions for that account!
   */
  rotateRefreshToken(rawToken: string | null, userAgent?: string | null): RefreshTokenRotateResult {
    if (!rawToken || rawToken.length < 16 || rawToken.length > 128) {
      return { ok: false, status: 401, error: 'No active session.' };
    }
    const now = Date.now();
    const tokenHash = sha256Hex('oldrune:rt', rawToken);
    const row = this.db.getRefreshTokenByHash(tokenHash);
    if (!row) {
      return { ok: false, status: 401, error: 'Session expired. Please sign in again.' };
    }

    // THEFT / REUSE DETECTION: replaying an already-rotated token immediately burns the whole family!
    if (row.rotated_at !== null) {
      this.db.revokeRefreshTokenFamily(row.family_id, now);
      this.revokeAccountSessions(row.account_id);
      return {
        ok: false,
        status: 401,
        reuseDetected: true,
        error: 'Session revoked for security. Please sign in again.',
      };
    }

    if (row.revoked_at !== null || row.expires_at <= now) {
      return {
        ok: false,
        status: 200,
        unauthenticated: true,
        reason: row.revoked_at !== null ? 'session_revoked' : 'session_expired',
        error: 'Session expired. Please sign in again.',
      };
    }

    const account = this.db.getAccountById(row.account_id);
    if (!account) {
      this.db.revokeRefreshTokenFamily(row.family_id, now);
      return { ok: false, status: 401, error: 'Account not found.' };
    }
    const banErr = this.getActiveBanMessage(account, now);
    if (banErr) {
      this.db.revokeAllRefreshTokensForAccount(account.id, now);
      return {
        ok: false,
        status: 403,
        error: banErr,
      };
    }

    const newRaw = randomBytes(32).toString('hex');
    const newHash = sha256Hex('oldrune:rt', newRaw);
    const swapped = this.db.rotateRefreshTokenRow(
      row.id,
      account.id,
      row.family_id,
      newHash,
      now + REFRESH_TOKEN_TTL_MS,
      now,
      userAgent ?? null
    );
    if (!swapped) {
      // Concurrent replay race caught atomically inside SQLite transaction
      this.db.revokeRefreshTokenFamily(row.family_id, now);
      this.revokeAccountSessions(account.id);
      return {
        ok: false,
        status: 401,
        reuseDetected: true,
        error: 'Session revoked for security. Please sign in again.',
      };
    }

    this.db.updateLastLogin(account.id, now);
    const { token, apiToken } = this.issueTokenPair(account.id, account.username, false);
    const isAdmin = account.is_admin === 1;
    return {
      ok: true,
      status: 200,
      newRefreshToken: newRaw,
      token,
      apiToken,
      accountId: account.id,
      username: account.username,
      role: isAdmin ? 'admin' : 'player',
      isAdmin,
      email: account.email,
      totpEnabled: account.totp_enabled === 1,
    };
  }

  /**
   * Authenticates an active (unrotated, unrevoked, unexpired) refresh token WITHOUT rotating it
   * (used for /api/auth/logout-all when caller authenticates via cookie).
   */
  getAccountIdForActiveRefreshToken(rawToken: string | null): number | null {
    if (!rawToken || rawToken.length < 16 || rawToken.length > 128) return null;
    const row = this.db.getRefreshTokenByHash(sha256Hex('oldrune:rt', rawToken));
    if (!row) return null;
    if (row.revoked_at !== null || row.rotated_at !== null || row.expires_at <= Date.now()) {
      return null;
    }
    return row.account_id;
  }

  revokeRefreshToken(rawToken: string | null): number | null {
    if (!rawToken || rawToken.length < 16 || rawToken.length > 128) return null;
    const row = this.db.getRefreshTokenByHash(sha256Hex('oldrune:rt', rawToken));
    if (!row) return null;
    this.db.revokeRefreshTokenFamily(row.family_id, Date.now());
    return row.account_id;
  }

  revokeAllRefreshTokens(accountId: number): void {
    this.db.revokeAllRefreshTokensForAccount(accountId, Date.now());
  }

  private formatBanRemaining(ms: number): string {
    const totalMins = Math.max(1, Math.ceil(ms / 60_000));
    const days = Math.floor(totalMins / 1440);
    const hrs = Math.floor((totalMins % 1440) / 60);
    const mins = totalMins % 60;
    const parts: string[] = [];
    if (days > 0) parts.push(`${days}d`);
    if (hrs > 0) parts.push(`${hrs}h`);
    if (mins > 0 || parts.length === 0) parts.push(`${mins}m`);
    return parts.join(' ');
  }

  /**
   * Checks whether an account is currently banned. Automatically unbans expired temp-bans!
   */
  private getActiveBanMessage(account: AccountRow, now: number): string | null {
    if (account.banned !== 1) return null;
    const until = account.banned_until ?? 0;
    if (until > 0) {
      if (now >= until) {
        this.db.setAccountBan(account.id, false, null);
        account.banned = 0;
        account.ban_reason = null;
        account.banned_until = 0;
        return null;
      }
      const rem = this.formatBanRemaining(until - now);
      return account.ban_reason
        ? `This account is temporarily banned (${rem} remaining): ${account.ban_reason}`
        : `This account is temporarily banned (${rem} remaining).`;
    }
    return account.ban_reason
      ? `This account has been banned: ${account.ban_reason}`
      : 'This account has been banned.';
  }

  /**
   * Verifies `Authorization: Bearer <token>` and returns the fresh SQLite AccountRow
   * (strictly rejecting expired, revoked, ephemeral, or banned accounts!).
   */
  authenticateBearer(authHeader: string | null): AccountRow | null {
    if (!authHeader) return null;
    const match = authHeader.match(/^Bearer\s+([A-Za-z0-9_-]{16,128})$/i);
    if (!match) return null;
    const rawToken = match[1];
    const sess = this.apiSessions.get(rawToken);
    if (!sess) return null;
    if (sess.expiresAt <= Date.now()) {
      this.apiSessions.delete(rawToken);
      return null;
    }
    const account = this.db.getAccountById(sess.accountId);
    if (!account || this.getActiveBanMessage(account, Date.now()) !== null) {
      this.apiSessions.delete(rawToken);
      return null;
    }
    return account;
  }

  /**
   * POST /api/register — Username + Email + Password (+ optional skipTutorial).
   */
  async register(
    rawUsername: unknown,
    rawPassword: unknown,
    rawSkipTutorial?: unknown,
    rawEmail?: unknown,
    opts?: { requireEmail?: boolean }
  ): Promise<AuthResult> {
    const check = validateCredentials(rawUsername, rawPassword);
    if (!check.ok) {
      return { ok: false, status: 400, error: check.error };
    }

    let email: string | null = null;
    const requireEmail = opts?.requireEmail !== false;
    if (requireEmail || (rawEmail !== undefined && rawEmail !== null && rawEmail !== '')) {
      const eCheck = validateEmail(rawEmail);
      if (!eCheck.ok) {
        return { ok: false, status: 400, error: eCheck.error };
      }
      email = eCheck.email;
    }

    const skipTutorial = rawSkipTutorial === true;

    if (this.db.getAccountByUsername(check.username)) {
      return { ok: false, status: 409, error: 'That username is already taken.' };
    }
    if (email && this.db.getAccountByEmail(email)) {
      return { ok: false, status: 409, error: 'An account with that email address already exists.' };
    }

    const passwordHash = await Bun.password.hash(check.password, {
      algorithm: 'argon2id',
      memoryCost: 19456,
      timeCost: 2,
    });

    try {
      const account = this.db.createAccount(check.username, check.username, passwordHash, {
        skipTutorial,
        email,
        isAdmin: false,
      });
      const { token, apiToken } = this.issueTokenPair(account.id, account.username, false);
      return {
        ok: true,
        status: 201,
        token,
        apiToken,
        username: account.username,
        accountId: account.id,
        email: account.email,
        totpEnabled: false,
        isAdmin: account.is_admin === 1,
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('UNIQUE') || msg.includes('constraint')) {
        if (msg.toLowerCase().includes('email')) {
          return {
            ok: false,
            status: 409,
            error: 'An account with that email address already exists.',
          };
        }
        return { ok: false, status: 409, error: 'That username is already taken.' };
      }
      return { ok: false, status: 500, error: 'Failed to create account.' };
    }
  }

  private verifySecondFactor(
    account: AccountRow,
    rawCode: unknown
  ): { ok: true; usedBackupCode: boolean; backupCodesRemaining: number } | { ok: false; error: string } {
    if (typeof rawCode !== 'string' || !rawCode.trim()) {
      return { ok: false, error: 'Please enter your 6-digit authenticator code or backup code.' };
    }
    const secret = account.totp_secret;
    if (!secret) {
      return { ok: false, error: 'Two-factor authentication is not properly configured.' };
    }

    const backupHashes = parseBackupCodeHashes(account.totp_backup_codes);

    // 1. Try 6-digit RFC 6238 TOTP code first (with step replay guard)
    const matchedStep = verifyTotpCode(secret, rawCode, 1);
    if (matchedStep !== null) {
      const lastStep = this.lastTotpStepByAccountId.get(account.id);
      if (lastStep !== undefined && matchedStep <= lastStep) {
        return {
          ok: false,
          error: 'That authenticator code has already been used. Please wait for the next code.',
        };
      }
      this.lastTotpStepByAccountId.set(account.id, matchedStep);
      return { ok: true, usedBackupCode: false, backupCodesRemaining: backupHashes.length };
    }

    // 2. Try single-use 8-char backup recovery code (`XXXX-XXXX`)
    const backup = consumeBackupCode(backupHashes, rawCode);
    if (backup.matched) {
      this.db.updateAccountBackupCodes(account.id, JSON.stringify(backup.remainingHashes));
      return { ok: true, usedBackupCode: true, backupCodesRemaining: backup.remainingHashes.length };
    }

    return { ok: false, error: 'Invalid authenticator or backup code.' };
  }

  /**
   * POST /api/login — Supports Step 1 (username + password + optional totpCode)
   * AND Step 2 (challengeToken + totpCode) when 2FA is enabled.
   * Strictly rejects banned accounts with their ban reason!
   */
  async login(
    rawUsername: unknown,
    rawPassword: unknown,
    rawTotpCode?: unknown,
    rawChallengeToken?: unknown,
    rememberMe = true
  ): Promise<AuthResult> {
    const now = Date.now();

    // === Step 2: Complete a pending 2FA login challenge ===
    if (typeof rawChallengeToken === 'string' && rawChallengeToken.trim().length > 0) {
      const chKey = rawChallengeToken.trim();
      const ch = this.twoFaChallenges.get(chKey);
      if (!ch || ch.expiresAt <= now) {
        this.twoFaChallenges.delete(chKey);
        return {
          ok: false,
          status: 401,
          error: 'Two-factor challenge expired. Please log in again.',
        };
      }
      const account = this.db.getAccountById(ch.accountId);
      if (!account) {
        this.twoFaChallenges.delete(chKey);
        return { ok: false, status: 401, error: 'Account not found.' };
      }
      const chBanErr = this.getActiveBanMessage(account, now);
      if (chBanErr) {
        this.twoFaChallenges.delete(chKey);
        return {
          ok: false,
          status: 403,
          error: chBanErr,
        };
      }

      const userKey = account.username.toLowerCase();
      const lockRec = this.failedLoginsByUser.get(userKey);
      if (lockRec && lockRec.lockedUntil > now) {
        this.twoFaChallenges.delete(chKey);
        const waitSec = Math.max(1, Math.ceil((lockRec.lockedUntil - now) / 1000));
        return {
          ok: false,
          status: 429,
          error: `Too many failed login attempts. Try again in ${waitSec}s.`,
        };
      }

      ch.attempts++;
      const verify = this.verifySecondFactor(account, rawTotpCode);
      if (!verify.ok) {
        this.recordLoginFailure(userKey, now);
        const updatedLock = this.failedLoginsByUser.get(userKey);
        if (ch.attempts >= 5 || (updatedLock && updatedLock.lockedUntil > now)) {
          this.twoFaChallenges.delete(chKey);
          return {
            ok: false,
            status: 429,
            error: 'Too many invalid 2FA attempts. Please log in again later.',
          };
        }
        return { ok: false, status: 401, error: verify.error };
      }

      this.twoFaChallenges.delete(chKey);
      this.failedLoginsByUser.delete(account.username.toLowerCase());
      void this.isAccountOnline(account.id);
      this.db.updateLastLogin(account.id, now);
      const { token, apiToken } = this.issueTokenPair(account.id, account.username, false);
      return {
        ok: true,
        status: 200,
        token,
        apiToken,
        username: account.username,
        accountId: account.id,
        email: account.email,
        totpEnabled: true,
        isAdmin: account.is_admin === 1,
        rememberMe: ch.rememberMe,
        usedBackupCode: verify.usedBackupCode,
        backupCodesRemaining: verify.backupCodesRemaining,
      };
    }

    // === Step 1: Username + Password verification ===
    const check = validateCredentials(rawUsername, rawPassword);
    if (!check.ok) {
      return { ok: false, status: 400, error: check.error };
    }

    const userKey = check.username.toLowerCase();
    const lockRec = this.failedLoginsByUser.get(userKey);
    if (lockRec && lockRec.lockedUntil > now) {
      const waitSec = Math.max(1, Math.ceil((lockRec.lockedUntil - now) / 1000));
      return {
        ok: false,
        status: 429,
        error: `Too many failed login attempts. Try again in ${waitSec}s.`,
      };
    }

    const account = this.db.getAccountByUsername(check.username);
    if (!account) {
      this.recordLoginFailure(userKey, now);
      return { ok: false, status: 401, error: 'Invalid username or password.' };
    }

    const valid = await Bun.password.verify(check.password, account.password_hash);
    if (!valid) {
      this.recordLoginFailure(userKey, now);
      return { ok: false, status: 401, error: 'Invalid username or password.' };
    }

    const banCheckErr = this.getActiveBanMessage(account, now);
    if (banCheckErr) {
      return {
        ok: false,
        status: 403,
        error: banCheckErr,
      };
    }

    // Check 2FA requirement
    if (account.totp_enabled === 1 && account.totp_secret) {
      if (typeof rawTotpCode !== 'string' || !rawTotpCode.trim()) {
        // Issue 5-minute 2FA challenge token
        const challengeToken = randomBytes(24).toString('hex');
        this.twoFaChallenges.set(challengeToken, {
          challengeToken,
          accountId: account.id,
          username: account.username,
          attempts: 0,
          rememberMe,
          expiresAt: now + CHALLENGE_TTL_MS,
        });
        return {
          ok: false,
          status: 200,
          requires2FA: true,
          challengeToken,
          username: account.username,
          message: 'Two-factor authentication code required.',
        };
      }

      const verify = this.verifySecondFactor(account, rawTotpCode);
      if (!verify.ok) {
        this.recordLoginFailure(userKey, now);
        return { ok: false, status: 401, error: verify.error };
      }

      this.failedLoginsByUser.delete(userKey);
      void this.isAccountOnline(account.id);
      this.db.updateLastLogin(account.id, now);
      const { token, apiToken } = this.issueTokenPair(account.id, account.username, false);
      return {
        ok: true,
        status: 200,
        token,
        apiToken,
        username: account.username,
        accountId: account.id,
        email: account.email,
        totpEnabled: true,
        isAdmin: account.is_admin === 1,
        rememberMe,
        usedBackupCode: verify.usedBackupCode,
        backupCodesRemaining: verify.backupCodesRemaining,
      };
    }

    this.failedLoginsByUser.delete(userKey);
    void this.isAccountOnline(account.id);
    this.db.updateLastLogin(account.id, now);
    const { token, apiToken } = this.issueTokenPair(account.id, account.username, false);
    return {
      ok: true,
      status: 200,
      token,
      apiToken,
      username: account.username,
      accountId: account.id,
      email: account.email,
      totpEnabled: false,
      isAdmin: account.is_admin === 1,
      rememberMe,
    };
  }

  /**
   * POST /api/auth/forgot-password — Always returns generic anti-enumeration 200 response.
   */
  async forgotPassword(rawEmail: unknown): Promise<SimpleApiResult> {
    const genericMsg =
      'If an account with that email exists, password reset instructions have been sent.';

    const eCheck = validateEmail(rawEmail);
    if (!eCheck.ok) {
      return { ok: true, status: 200, message: genericMsg };
    }

    const account = this.db.getAccountByEmail(eCheck.email);
    const now = Date.now();
    if (!account || this.getActiveBanMessage(account, now) !== null || !account.email) {
      return { ok: true, status: 200, message: genericMsg };
    }
    this.db.invalidatePasswordResetsForAccount(account.id, now);

    const resetToken = randomBytes(32).toString('hex');
    const resetCode = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const tokenHash = sha256Hex('oldrune:reset:token', resetToken);
    const codeHash = sha256Hex('oldrune:reset:code', resetCode);

    this.db.createPasswordReset(account.id, tokenHash, codeHash, now + PASSWORD_RESET_TTL_MS);

    await sendPasswordResetEmail({
      to: account.email,
      username: account.username,
      resetToken,
      resetCode,
    });

    return { ok: true, status: 200, message: genericMsg };
  }

  /**
   * POST /api/auth/reset-password — Accepts `{ token, newPassword }` OR `{ email, code, newPassword }`.
   */
  async resetPassword(params: {
    token?: unknown;
    email?: unknown;
    code?: unknown;
    newPassword?: unknown;
  }): Promise<SimpleApiResult> {
    const pCheck = validatePassword(params.newPassword);
    if (!pCheck.ok) {
      return { ok: false, status: 400, error: pCheck.error };
    }

    const now = Date.now();
    let resetRow = null;

    if (typeof params.token === 'string' && params.token.trim().length >= 16) {
      const tokenHash = sha256Hex('oldrune:reset:token', params.token.trim());
      resetRow = this.db.findActivePasswordResetByTokenHash(tokenHash, now);
    } else if (typeof params.email === 'string' && typeof params.code === 'string') {
      const eCheck = validateEmail(params.email);
      const cleanCode = params.code.replace(/\s+/g, '').trim();
      if (eCheck.ok) {
        const acc = this.db.getAccountByEmail(eCheck.email);
        if (acc) {
          if (/^\d{6}$/.test(cleanCode)) {
            const codeHash = sha256Hex('oldrune:reset:code', cleanCode);
            resetRow = this.db.findActivePasswordResetByAccountAndCodeHash(acc.id, codeHash, now);
          }
          if (!resetRow) {
            this.db.recordFailedPasswordResetAttempt(acc.id, now, 5);
          }
        }
      }
    } else {
      return {
        ok: false,
        status: 400,
        error: 'Provide either a reset token or your email address with the 6-digit recovery code.',
      };
    }

    if (!resetRow) {
      return {
        ok: false,
        status: 400,
        error: 'That password reset link or recovery code is invalid or has expired.',
      };
    }

    const account = this.db.getAccountById(resetRow.account_id);
    if (!account) {
      return { ok: false, status: 400, error: 'Account not found.' };
    }
    const banCheckErr = this.getActiveBanMessage(account, now);
    if (banCheckErr) {
      return {
        ok: false,
        status: 403,
        error: banCheckErr,
      };
    }

    const nextHash = await Bun.password.hash(pCheck.password, {
      algorithm: 'argon2id',
      memoryCost: 19456,
      timeCost: 2,
    });

    this.db.markPasswordResetUsed(resetRow.id, now);
    this.db.invalidatePasswordResetsForAccount(account.id, now);
    this.db.updateAccountPassword(account.id, nextHash);
    this.failedLoginsByUser.delete(account.username.toLowerCase());
    this.revokeAccountSessions(account.id);
    this.onForceDisconnectAccount?.(account.id, 'Your password was reset. Please log in again.');

    return {
      ok: true,
      status: 200,
      message: 'Your password has been reset. You may now log in with your new password.',
    };
  }

  /**
   * GET /api/account/security
   */
  getAccountSecurity(account: AccountRow): SimpleApiResult {
    const backupHashes = parseBackupCodeHashes(account.totp_backup_codes);
    return {
      ok: true,
      status: 200,
      username: account.username,
      email: account.email,
      totpEnabled: account.totp_enabled === 1,
      backupCodesRemaining: account.totp_enabled === 1 ? backupHashes.length : 0,
      isAdmin: account.is_admin === 1,
      smtpConfigured: isSmtpConfigured(),
    };
  }

  /**
   * POST /api/account/email — Bind or update account email address.
   */
  async updateEmail(
    account: AccountRow,
    rawEmail: unknown,
    rawPassword?: unknown
  ): Promise<SimpleApiResult> {
    const eCheck = validateEmail(rawEmail);
    if (!eCheck.ok) {
      return { ok: false, status: 400, error: eCheck.error };
    }

    // Unconditionally require verified current password to prevent session-hijack email takeover
    if (typeof rawPassword !== 'string' || rawPassword.length === 0) {
      return { ok: false, status: 400, error: 'Current password is required to update your email address.' };
    }
    const okPass = await Bun.password.verify(rawPassword, account.password_hash);
    if (!okPass) {
      return { ok: false, status: 401, error: 'Current password is incorrect.' };
    }

    const existing = this.db.getAccountByEmail(eCheck.email);
    if (existing && existing.id !== account.id) {
      return { ok: false, status: 409, error: 'That email address is already in use by another account.' };
    }

    try {
      this.db.updateAccountEmail(account.id, eCheck.email);
      return {
        ok: true,
        status: 200,
        email: eCheck.email,
        message: 'Email address updated successfully.',
      };
    } catch {
      return { ok: false, status: 409, error: 'That email address is already in use.' };
    }
  }

  /**
   * POST /api/account/change-password — Verifies currentPassword, hashes newPassword, rotates tokens.
   */
  async changePassword(
    account: AccountRow,
    rawCurrentPassword: unknown,
    rawNewPassword: unknown
  ): Promise<SimpleApiResult> {
    if (typeof rawCurrentPassword !== 'string' || rawCurrentPassword.length === 0) {
      return { ok: false, status: 400, error: 'Current password is required.' };
    }
    const pCheck = validatePassword(rawNewPassword);
    if (!pCheck.ok) {
      return { ok: false, status: 400, error: pCheck.error };
    }

    const valid = await Bun.password.verify(rawCurrentPassword, account.password_hash);
    if (!valid) {
      return { ok: false, status: 401, error: 'Current password is incorrect.' };
    }

    const nextHash = await Bun.password.hash(pCheck.password, {
      algorithm: 'argon2id',
      memoryCost: 19456,
      timeCost: 2,
    });

    this.db.updateAccountPassword(account.id, nextHash);
    this.db.invalidatePasswordResetsForAccount(account.id, Date.now());
    const rotated = this.issueTokenPair(account.id, account.username, false);
    this.revokeAccountSessions(account.id, new Set([rotated.token, rotated.apiToken]));

    return {
      ok: true,
      status: 200,
      token: rotated.token,
      apiToken: rotated.apiToken,
      message: 'Password updated successfully.',
    };
  }

  /**
   * POST /api/account/2fa/setup — Generates a fresh pending 20-byte Base32 secret & otpauth:// URI.
   */
  setupTotp(account: AccountRow): SimpleApiResult {
    if (account.totp_enabled === 1) {
      return {
        ok: false,
        status: 400,
        error: 'Two-factor authentication is already enabled on this account.',
      };
    }
    const secret = generateTotpSecret();
    this.pendingTotpByAccountId.set(account.id, {
      secret,
      expiresAt: Date.now() + PENDING_TOTP_TTL_MS,
    });
    const otpauthUri = buildOtpAuthUri(account.username, secret, 'Open OldRune');
    return {
      ok: true,
      status: 200,
      secret,
      otpauthUri,
      issuer: 'Open OldRune',
      accountName: account.username,
    };
  }

  /**
   * POST /api/account/2fa/verify — Verifies 6-digit code against pending secret, enables 2FA & returns 8 backup codes ONCE.
   */
  verifyTotpSetup(account: AccountRow, rawCode: unknown): SimpleApiResult {
    if (account.totp_enabled === 1) {
      return {
        ok: false,
        status: 400,
        error: 'Two-factor authentication is already enabled.',
      };
    }
    const pending = this.pendingTotpByAccountId.get(account.id);
    if (!pending || pending.expiresAt <= Date.now()) {
      this.pendingTotpByAccountId.delete(account.id);
      return {
        ok: false,
        status: 400,
        error: 'Two-factor setup expired. Please start setup again.',
      };
    }
    if (typeof rawCode !== 'string' || !rawCode.trim()) {
      return { ok: false, status: 400, error: 'Please enter the 6-digit code from your authenticator app.' };
    }
    const matchedStep = verifyTotpCode(pending.secret, rawCode, 1);
    if (matchedStep === null) {
      return { ok: false, status: 400, error: 'Invalid 6-digit authenticator code. Please try again.' };
    }

    const { plain, hashes } = generateBackupCodes(8);
    this.db.updateAccountTotp(account.id, pending.secret, true, JSON.stringify(hashes));
    this.lastTotpStepByAccountId.set(account.id, matchedStep);
    this.pendingTotpByAccountId.delete(account.id);

    return {
      ok: true,
      status: 200,
      totpEnabled: true,
      backupCodes: plain,
      message: 'Two-factor authentication is now enabled. Save your backup codes securely.',
    };
  }

  /**
   * POST /api/account/2fa/disable — Requires valid password AND valid TOTP or backup code.
   */
  async disableTotp(
    account: AccountRow,
    rawPassword: unknown,
    rawCode: unknown
  ): Promise<SimpleApiResult> {
    if (account.totp_enabled !== 1) {
      return { ok: false, status: 400, error: 'Two-factor authentication is not enabled.' };
    }
    if (typeof rawPassword !== 'string' || rawPassword.length === 0) {
      return { ok: false, status: 400, error: 'Current password is required to disable 2FA.' };
    }
    const validPass = await Bun.password.verify(rawPassword, account.password_hash);
    if (!validPass) {
      return { ok: false, status: 401, error: 'Current password is incorrect.' };
    }
    const verify = this.verifySecondFactor(account, rawCode);
    if (!verify.ok) {
      return { ok: false, status: 401, error: verify.error };
    }

    this.db.updateAccountTotp(account.id, null, false, null);
    this.lastTotpStepByAccountId.delete(account.id);
    this.pendingTotpByAccountId.delete(account.id);
    this.revokeAllRefreshTokens(account.id);

    return {
      ok: true,
      status: 200,
      totpEnabled: false,
      message: 'Two-factor authentication has been disabled.',
    };
  }

  private recordLoginFailure(userKey: string, now: number): void {
    if (this.failedLoginsByUser.size > 4096) {
      this.pruneExpired();
    }
    let rec = this.failedLoginsByUser.get(userKey);
    if (!rec || (rec.lockedUntil > 0 && rec.lockedUntil <= now)) {
      rec = { failures: 0, lockedUntil: 0, lastAttemptAt: now };
      this.failedLoginsByUser.set(userKey, rec);
    }
    rec.lastAttemptAt = now;
    rec.failures++;
    if (rec.failures >= MAX_FAILED_LOGINS) {
      rec.lockedUntil = now + FAILED_LOGIN_LOCKOUT_MS;
      rec.failures = 0;
    }
  }

  /**
   * Ephemeral load-test login helper (ONLY exposed when OSRS_LOADTEST=1 on loopback!).
   */
  issueEphemeralSession(
    rawUsername: string,
    spawnMode: 'spread' | 'hotspot' | 'full_gameplay' = 'spread'
  ): AuthResult {
    const cleaned =
      rawUsername.trim().slice(0, 12) || `Tester${Math.abs(this.nextEphemeralAccountId)}`;
    const accountId = this.nextEphemeralAccountId--;
    const { token, apiToken } = this.issueTokenPair(accountId, cleaned, true, spawnMode);
    return {
      ok: true,
      status: 200,
      token,
      apiToken,
      username: cleaned,
      accountId,
      email: null,
      totpEnabled: false,
      isAdmin: false,
    };
  }

  /**
   * Issues a batch of ephemeral loadtest tokens in one HTTP request (ONLY when OSRS_LOADTEST=1!).
   */
  issueEphemeralBatch(
    count: number,
    prefix = 'LT',
    spawnMode: 'spread' | 'hotspot' | 'full_gameplay' = 'spread',
    persistedCount = 0
  ): { token: string; username: string; accountId: number }[] {
    const clamped = Math.max(1, Math.min(2000, Math.floor(count)));
    const persisted = Math.max(0, Math.min(clamped, Math.floor(persistedCount)));
    const out: { token: string; username: string; accountId: number }[] = new Array(clamped);
    for (let i = 0; i < clamped; i++) {
      if (i < persisted) {
        const suffix = `${Date.now().toString(36).slice(-4)}${i}`;
        const username = `${prefix}R${suffix}`.slice(0, 16);
        let acc = this.db.getAccountByUsername(username);
        if (!acc) {
          acc = this.db.createAccount(username, username, '$loadtest$no_login');
        }
        const { token } = this.issueTokenPair(acc.id, acc.username, false, spawnMode);
        out[i] = { token, username: acc.username, accountId: acc.id };
      } else {
        const accountId = this.nextEphemeralAccountId--;
        const username = `${prefix}${Math.abs(accountId)}`.slice(0, 12);
        const { token } = this.issueTokenPair(accountId, username, true, spawnMode);
        out[i] = { token, username, accountId };
      }
    }
    return out;
  }

  consumeToken(token: string): AuthSessionToken | null {
    const entry = this.tokens.get(token);
    if (!entry) return null;
    // Consume immediately (strictly single-use: replaying token on a 2nd WS ALWAYS fails!)
    this.tokens.delete(token);
    if (!entry.ephemeral && this.pendingTokenByAccountId.get(entry.accountId) === token) {
      this.pendingTokenByAccountId.delete(entry.accountId);
    }
    if (entry.expiresAt <= Date.now()) return null;
    // Reject banned accounts at WebSocket handshake boundary too!
    if (!entry.ephemeral && entry.accountId > 0) {
      const acc = this.db.getAccountById(entry.accountId);
      if (!acc || acc.banned === 1) return null;
    }
    return entry;
  }
}
