// Native Bun 1.5.0 SQLite Persistence Layer (bun:sqlite WAL mode)
// Accounts w/ Email, RFC 6238 TOTP 2FA, Password Resets, Admin/Moderation flags, batched saves & GE order book.

import { Database } from 'bun:sqlite';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import {
  BANK_SIZE,
  BankTabState,
  CombatStyle,
  DEFAULT_APPEARANCE,
  EquipmentMap,
  EquipmentSlot,
  GE_SLOTS,
  GeOfferState,
  INVENTORY_SIZE,
  ItemStack,
  LUMBRIDGE_SPAWN,
  Plane,
  PlayerAppearance,
  TUTORIAL_SPAWN,
  TutorialStep,
} from '../shared/types.js';
import {
  PlayerSkills,
  SKILL_IDS,
  SkillId,
  XP_TABLE,
  createInitialSkills,
  levelForXp,
} from '../shared/skills.js';
import { ALL_ITEMS, ITEMS_BY_ID } from '../shared/items.js';
import { QUESTS, QuestId, TUTORIAL_GRADUATION_KIT } from '../shared/quests.js';
import type { PrayerId } from '../shared/prayers.js';
import type { SpellId } from '../shared/spells.js';
import {
  AccountRow,
  AdminAuditLogRow,
  DEFAULT_PLAYER_SETTINGS,
  DirtyFlag,
  GameDatabase,
  GeGuidePriceRow,
  GeMarketOfferAgg,
  GeOfferRow,
  GeRecentTradeRow,
  HighscoreAccountRaw,
  LoadedPlayerRecord,
  PasswordResetRow,
  PersistedDeathOfficeRow,
  PersistedGravestoneRow,
  PlayerSettings,
  RefreshTokenRow,
  ServerPlayer,
} from './types.js';

export function createEmptyBank(): BankTabState {
  return {
    items: [],
    tabCount: 1,
    activeTab: 0,
    withdrawAsNote: false,
    rearrangeMode: 'swap',
    defaultQty: 1,
    customX: 10,
    maxSlots: BANK_SIZE,
  };
}

export function createEmptyGeSlots(): GeOfferState[] {
  const slots: GeOfferState[] = [];
  for (let i = 0; i < GE_SLOTS; i++) {
    slots.push({
      slot: i,
      side: 'BUY',
      status: 'EMPTY',
      itemId: '',
      qtyTotal: 0,
      qtyFilled: 0,
      limitPrice: 0,
      coinsEscrowed: 0,
      collectItemId: null,
      collectItemQty: 0,
      collectCoins: 0,
    });
  }
  return slots;
}

export function createEmptyQuests(): Record<QuestId, number> {
  const q = {} as Record<QuestId, number>;
  for (const quest of QUESTS) {
    q[quest.id] = 0;
  }
  return q;
}

const MAX_INT32 = 2_147_483_647;

function clampSafeInt(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.floor(v) : fallback;
  return Math.max(min, Math.min(max, n));
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function createGameDatabase(dbPath?: string): GameDatabase {
  const defaultLocalDb = existsSync('./data/gielinor2007.sqlite')
    ? './data/gielinor2007.sqlite'
    : './data/open-oldrune.sqlite';
  const resolvedPath =
    (dbPath ?? '').trim() ||
    (process.env.DB_PATH ?? '').trim() ||
    (process.env.OSRS_DB_PATH ?? '').trim() ||
    defaultLocalDb;
  if (resolvedPath !== ':memory:') {
    mkdirSync(dirname(resolvedPath), { recursive: true });
  }

  const sqlite = new Database(resolvedPath, { create: true });

  // High-concurrency 10k-scale WAL settings
  sqlite.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    PRAGMA temp_store = MEMORY;
    PRAGMA cache_size = -65536;
    PRAGMA mmap_size = 268435456;
    PRAGMA wal_autocheckpoint = 4000;
  `);

  // Schema matching docs/OSRS_MECHANICS_WORLD_SPEC.md
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS accounts (
      id                INTEGER PRIMARY KEY AUTOINCREMENT,
      username          TEXT NOT NULL UNIQUE COLLATE NOCASE,
      display_name      TEXT NOT NULL,
      password_hash     TEXT NOT NULL,
      created_at        INTEGER NOT NULL,
      last_login_at     INTEGER NOT NULL,
      rights            INTEGER NOT NULL DEFAULT 0,
      email             TEXT DEFAULT NULL,
      totp_secret       TEXT DEFAULT NULL,
      totp_enabled      INTEGER NOT NULL DEFAULT 0,
      totp_backup_codes TEXT DEFAULT NULL,
      is_admin          INTEGER NOT NULL DEFAULT 0,
      banned            INTEGER NOT NULL DEFAULT 0,
      ban_reason        TEXT DEFAULT NULL,
      banned_until      INTEGER NOT NULL DEFAULT 0,
      muted_until       INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id      INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      token_hash      TEXT NOT NULL UNIQUE,
      code_hash       TEXT NOT NULL,
      expires_at      INTEGER NOT NULL,
      used_at         INTEGER DEFAULT NULL,
      created_at      INTEGER NOT NULL,
      failed_attempts INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_password_resets_account ON password_resets(account_id, used_at, expires_at);

    CREATE TABLE IF NOT EXISTS refresh_tokens (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id  INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      family_id   TEXT NOT NULL,
      token_hash  TEXT NOT NULL UNIQUE,
      expires_at  INTEGER NOT NULL,
      rotated_at  INTEGER DEFAULT NULL,
      revoked_at  INTEGER DEFAULT NULL,
      created_at  INTEGER NOT NULL,
      user_agent  TEXT DEFAULT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_refresh_tokens_account ON refresh_tokens(account_id, revoked_at, expires_at);
    CREATE INDEX IF NOT EXISTS idx_refresh_tokens_family ON refresh_tokens(family_id);

    CREATE TABLE IF NOT EXISTS player_state (
      account_id           INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
      plane                INTEGER NOT NULL DEFAULT ${TUTORIAL_SPAWN.plane},
      x                    INTEGER NOT NULL DEFAULT ${TUTORIAL_SPAWN.x},
      z                    INTEGER NOT NULL DEFAULT ${TUTORIAL_SPAWN.z},
      current_hp           INTEGER NOT NULL DEFAULT 10,
      current_prayer       INTEGER NOT NULL DEFAULT 1,
      run_energy           INTEGER NOT NULL DEFAULT 10000,
      run_enabled          INTEGER NOT NULL DEFAULT 0,
      special_energy       INTEGER NOT NULL DEFAULT 100,
      appearance_json      TEXT NOT NULL,
      tutorial_step        INTEGER NOT NULL DEFAULT 0,
      makeover_done        INTEGER NOT NULL DEFAULT 0,
      combat_style         TEXT NOT NULL DEFAULT 'accurate',
      auto_retaliate       INTEGER NOT NULL DEFAULT 1,
      autocast_spell       TEXT DEFAULT NULL,
      quick_prayers_json   TEXT NOT NULL DEFAULT '[]',
      settings_json        TEXT NOT NULL DEFAULT '{}',
      unlocked_tracks_json TEXT NOT NULL DEFAULT '["scape_main","newbie_melody"]',
      home_tp_ready_at     INTEGER NOT NULL DEFAULT 0,
      bank_settings_json   TEXT NOT NULL DEFAULT '{}',
      tutorial_flags_json  TEXT NOT NULL DEFAULT '{}',
      clue_step_id         TEXT DEFAULT NULL,
      clue_steps_done      INTEGER NOT NULL DEFAULT 0,
      flour_bin_count      INTEGER NOT NULL DEFAULT 0,
      skull_ticks_left     INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS player_skills (
      account_id  INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      skill_id    TEXT NOT NULL,
      xp_tenths   INTEGER NOT NULL DEFAULT 0,
      cur_level   INTEGER NOT NULL DEFAULT 1,
      PRIMARY KEY (account_id, skill_id)
    );

    CREATE TABLE IF NOT EXISTS player_inventory (
      account_id  INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      slot        INTEGER NOT NULL CHECK(slot >= 0 AND slot < 28),
      item_id     TEXT NOT NULL,
      qty         INTEGER NOT NULL CHECK(qty > 0),
      noted       INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (account_id, slot)
    );

    CREATE TABLE IF NOT EXISTS player_equipment (
      account_id  INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      equip_slot  TEXT NOT NULL,
      item_id     TEXT NOT NULL,
      qty         INTEGER NOT NULL CHECK(qty > 0),
      PRIMARY KEY (account_id, equip_slot)
    );

    CREATE TABLE IF NOT EXISTS player_bank (
      account_id  INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      slot        INTEGER NOT NULL CHECK(slot >= 0 AND slot < 400),
      item_id     TEXT NOT NULL,
      qty         INTEGER NOT NULL CHECK(qty > 0),
      tab         INTEGER NOT NULL DEFAULT 0,
      noted       INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (account_id, slot)
    );

    CREATE TABLE IF NOT EXISTS player_quests (
      account_id  INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      quest_id    TEXT NOT NULL,
      stage       INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (account_id, quest_id)
    );

    CREATE TABLE IF NOT EXISTS player_friends (
      account_id      INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      target_username TEXT NOT NULL COLLATE NOCASE,
      kind            TEXT NOT NULL CHECK(kind IN ('friend', 'ignore')),
      PRIMARY KEY (account_id, target_username, kind)
    );

    CREATE TABLE IF NOT EXISTS ge_offers (
      offer_id         INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id       INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      slot             INTEGER NOT NULL CHECK(slot >= 0 AND slot < 6),
      side             TEXT NOT NULL CHECK(side IN ('BUY', 'SELL')),
      item_id          TEXT NOT NULL,
      qty_total        INTEGER NOT NULL CHECK(qty_total > 0),
      qty_filled       INTEGER NOT NULL DEFAULT 0,
      limit_price      INTEGER NOT NULL CHECK(limit_price > 0),
      coins_escrowed   INTEGER NOT NULL DEFAULT 0,
      collect_item_id  TEXT DEFAULT NULL,
      collect_item_qty INTEGER NOT NULL DEFAULT 0,
      collect_coins    INTEGER NOT NULL DEFAULT 0,
      status           TEXT NOT NULL CHECK(status IN ('ACTIVE','COMPLETED','CANCELLED')),
      created_at       INTEGER NOT NULL,
      updated_at       INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_ge_book ON ge_offers(item_id, side, status, limit_price, created_at);
    CREATE INDEX IF NOT EXISTS idx_ge_account ON ge_offers(account_id, slot);

    CREATE TABLE IF NOT EXISTS ge_transactions (
      tx_id       INTEGER PRIMARY KEY AUTOINCREMENT,
      buy_offer   INTEGER NOT NULL REFERENCES ge_offers(offer_id),
      sell_offer  INTEGER NOT NULL REFERENCES ge_offers(offer_id),
      item_id     TEXT NOT NULL,
      qty         INTEGER NOT NULL,
      exec_price  INTEGER NOT NULL,
      executed_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ge_guide_prices (
      item_id      TEXT PRIMARY KEY,
      guide_price  INTEGER NOT NULL,
      volume_24h   INTEGER NOT NULL DEFAULT 0,
      updated_at   INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_audit_log (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at      INTEGER NOT NULL,
      admin_username  TEXT NOT NULL,
      action          TEXT NOT NULL,
      target          TEXT NOT NULL DEFAULT '',
      details         TEXT NOT NULL DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS idx_admin_audit_created ON admin_audit_log(created_at DESC);

    CREATE TABLE IF NOT EXISTS player_gravestones (
      account_id        INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
      gravestone_id     TEXT NOT NULL,
      plane             INTEGER NOT NULL,
      x                 INTEGER NOT NULL,
      z                 INTEGER NOT NULL,
      region_name       TEXT NOT NULL,
      remaining_seconds INTEGER NOT NULL,
      max_seconds       INTEGER NOT NULL,
      items_json        TEXT NOT NULL,
      created_at        INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS player_death_office (
      account_id INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
      items_json TEXT NOT NULL,
      coffer_gp  INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL
    );
  `);

  // Safe idempotent migrations for existing SQLite DBs (preserves real accounts like vitu & italo 100% intact!)
  const accountCols = sqlite
    .prepare<{ name: string }, []>(`PRAGMA table_info(accounts)`)
    .all()
    .map((c) => c.name);
  if (!accountCols.includes('email')) {
    sqlite.exec(`ALTER TABLE accounts ADD COLUMN email TEXT DEFAULT NULL`);
  }
  if (!accountCols.includes('totp_secret')) {
    sqlite.exec(`ALTER TABLE accounts ADD COLUMN totp_secret TEXT DEFAULT NULL`);
  }
  if (!accountCols.includes('totp_enabled')) {
    sqlite.exec(`ALTER TABLE accounts ADD COLUMN totp_enabled INTEGER NOT NULL DEFAULT 0`);
  }
  if (!accountCols.includes('totp_backup_codes')) {
    sqlite.exec(`ALTER TABLE accounts ADD COLUMN totp_backup_codes TEXT DEFAULT NULL`);
  }
  if (!accountCols.includes('is_admin')) {
    sqlite.exec(`ALTER TABLE accounts ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0`);
  }
  if (!accountCols.includes('banned')) {
    sqlite.exec(`ALTER TABLE accounts ADD COLUMN banned INTEGER NOT NULL DEFAULT 0`);
  }
  if (!accountCols.includes('ban_reason')) {
    sqlite.exec(`ALTER TABLE accounts ADD COLUMN ban_reason TEXT DEFAULT NULL`);
  }
  if (!accountCols.includes('banned_until')) {
    sqlite.exec(`ALTER TABLE accounts ADD COLUMN banned_until INTEGER NOT NULL DEFAULT 0`);
  }
  if (!accountCols.includes('muted_until')) {
    sqlite.exec(`ALTER TABLE accounts ADD COLUMN muted_until INTEGER NOT NULL DEFAULT 0`);
  }
  sqlite.exec(
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_accounts_email_lower ON accounts(LOWER(email)) WHERE email IS NOT NULL`
  );

  const resetCols = sqlite
    .prepare<{ name: string }, []>(`PRAGMA table_info(password_resets)`)
    .all()
    .map((c) => c.name);
  if (!resetCols.includes('failed_attempts')) {
    sqlite.exec(`ALTER TABLE password_resets ADD COLUMN failed_attempts INTEGER NOT NULL DEFAULT 0`);
  }

  const stateCols = sqlite
    .prepare<{ name: string }, []>(`PRAGMA table_info(player_state)`)
    .all()
    .map((c) => c.name);
  if (!stateCols.includes('clue_step_id')) {
    sqlite.exec(`ALTER TABLE player_state ADD COLUMN clue_step_id TEXT DEFAULT NULL`);
  }
  if (!stateCols.includes('clue_steps_done')) {
    sqlite.exec(`ALTER TABLE player_state ADD COLUMN clue_steps_done INTEGER NOT NULL DEFAULT 0`);
  }
  if (!stateCols.includes('flour_bin_count')) {
    sqlite.exec(`ALTER TABLE player_state ADD COLUMN flour_bin_count INTEGER NOT NULL DEFAULT 0`);
  }
  if (!stateCols.includes('skull_ticks_left')) {
    sqlite.exec(`ALTER TABLE player_state ADD COLUMN skull_ticks_left INTEGER NOT NULL DEFAULT 0`);
  }

  // Seed Grand Exchange baseline guide prices from shared/items.ts on first boot
  const seedGuideStmt = sqlite.prepare(
    `INSERT OR IGNORE INTO ge_guide_prices (item_id, guide_price, volume_24h, updated_at) VALUES (?, ?, 0, ?)`
  );
  const seedGuidesTx = sqlite.transaction(() => {
    const now = Date.now();
    for (const item of ALL_ITEMS) {
      if (item.tradeable && item.id !== 'coins') {
        seedGuideStmt.run(item.id, Math.max(1, item.value), now);
      }
    }
  });
  seedGuidesTx();

  // Prepared statements
  const ACCOUNT_SELECT_COLS = `id, username, display_name, password_hash, created_at, last_login_at, rights, email, totp_secret, totp_enabled, totp_backup_codes, is_admin, banned, ban_reason, banned_until, muted_until`;
  const stmtGetAccByName = sqlite.prepare<AccountRow, [string]>(
    `SELECT ${ACCOUNT_SELECT_COLS} FROM accounts WHERE username = ? COLLATE NOCASE`
  );
  const stmtGetAccByEmail = sqlite.prepare<AccountRow, [string]>(
    `SELECT ${ACCOUNT_SELECT_COLS} FROM accounts WHERE LOWER(email) = LOWER(?)`
  );
  const stmtGetAccById = sqlite.prepare<AccountRow, [number]>(
    `SELECT ${ACCOUNT_SELECT_COLS} FROM accounts WHERE id = ?`
  );
  const stmtCountAccounts = sqlite.prepare<{ cnt: number }, []>(
    `SELECT COUNT(*) AS cnt FROM accounts`
  );
  const stmtInsertAccount = sqlite.prepare(
    `INSERT INTO accounts (username, display_name, password_hash, created_at, last_login_at, rights, email, is_admin)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const stmtUpdateLogin = sqlite.prepare(`UPDATE accounts SET last_login_at = ? WHERE id = ?`);
  const stmtUpdatePassword = sqlite.prepare(`UPDATE accounts SET password_hash = ? WHERE id = ?`);
  const stmtUpdateEmail = sqlite.prepare(`UPDATE accounts SET email = ? WHERE id = ?`);
  const stmtUpdateTotp = sqlite.prepare(
    `UPDATE accounts SET totp_secret = ?, totp_enabled = ?, totp_backup_codes = ? WHERE id = ?`
  );
  const stmtUpdateBackupCodes = sqlite.prepare(
    `UPDATE accounts SET totp_backup_codes = ? WHERE id = ?`
  );
  const stmtSetAdmin = sqlite.prepare(
    `UPDATE accounts SET is_admin = ?, rights = ? WHERE id = ?`
  );
  const stmtSetBan = sqlite.prepare(
    `UPDATE accounts SET banned = ?, ban_reason = ?, banned_until = 0 WHERE id = ?`
  );
  const stmtSetTempBan = sqlite.prepare(
    `UPDATE accounts SET banned = 1, ban_reason = ?, banned_until = ? WHERE id = ?`
  );
  const stmtSetMutedUntil = sqlite.prepare(
    `UPDATE accounts SET muted_until = ? WHERE id = ?`
  );
  const stmtInsertPasswordReset = sqlite.prepare(
    `INSERT INTO password_resets (account_id, token_hash, code_hash, expires_at, used_at, created_at, failed_attempts)
     VALUES (?, ?, ?, ?, NULL, ?, 0)`
  );
  const stmtFindResetByToken = sqlite.prepare<PasswordResetRow, [string, number]>(
    `SELECT id, account_id, token_hash, code_hash, expires_at, used_at, created_at, failed_attempts
     FROM password_resets
     WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?
     LIMIT 1`
  );
  const stmtFindResetByAccountAndCode = sqlite.prepare<PasswordResetRow, [number, string, number]>(
    `SELECT id, account_id, token_hash, code_hash, expires_at, used_at, created_at, failed_attempts
     FROM password_resets
     WHERE account_id = ? AND code_hash = ? AND used_at IS NULL AND expires_at > ? AND failed_attempts < 5
     ORDER BY id DESC
     LIMIT 1`
  );
  const stmtMarkResetUsed = sqlite.prepare(
    `UPDATE password_resets SET used_at = ? WHERE id = ?`
  );
  const stmtInvalidateResetsForAccount = sqlite.prepare(
    `UPDATE password_resets SET used_at = ? WHERE account_id = ? AND used_at IS NULL`
  );
  const stmtIncrementResetFailures = sqlite.prepare(
    `UPDATE password_resets
     SET failed_attempts = failed_attempts + 1
     WHERE account_id = ? AND used_at IS NULL AND expires_at > ?`
  );
  const stmtMaxResetFailures = sqlite.prepare<{ max_fail: number | null }, [number, number]>(
    `SELECT MAX(failed_attempts) AS max_fail
     FROM password_resets
     WHERE account_id = ? AND used_at IS NULL AND expires_at > ?`
  );
  const stmtLockoutExhaustedResets = sqlite.prepare(
    `UPDATE password_resets
     SET used_at = ?
     WHERE account_id = ? AND used_at IS NULL AND failed_attempts >= ?`
  );
  const stmtInsertRefreshToken = sqlite.prepare(
    `INSERT INTO refresh_tokens (account_id, family_id, token_hash, expires_at, rotated_at, revoked_at, created_at, user_agent)
     VALUES (?, ?, ?, ?, NULL, NULL, ?, ?)`
  );
  const stmtGetRefreshTokenByHash = sqlite.prepare<RefreshTokenRow, [string]>(
    `SELECT id, account_id, family_id, token_hash, expires_at, rotated_at, revoked_at, created_at, user_agent
     FROM refresh_tokens
     WHERE token_hash = ?
     LIMIT 1`
  );
  const stmtMarkRefreshTokenRotated = sqlite.prepare(
    `UPDATE refresh_tokens
     SET rotated_at = ?
     WHERE id = ? AND rotated_at IS NULL AND revoked_at IS NULL`
  );
  const stmtRevokeRefreshFamily = sqlite.prepare(
    `UPDATE refresh_tokens
     SET revoked_at = COALESCE(revoked_at, ?)
     WHERE family_id = ?`
  );
  const stmtRevokeAllRefreshForAccount = sqlite.prepare(
    `UPDATE refresh_tokens
     SET revoked_at = COALESCE(revoked_at, ?)
     WHERE account_id = ?`
  );
  const stmtPruneExpiredRefresh = sqlite.prepare(
    `DELETE FROM refresh_tokens WHERE expires_at <= ? OR (revoked_at IS NOT NULL AND revoked_at < ?)`
  );
  const stmtSearchAccountsAll = sqlite.prepare<AccountRow, [number]>(
    `SELECT * FROM accounts ORDER BY is_admin DESC, id ASC LIMIT ?`
  );
  const stmtSearchAccountsLike = sqlite.prepare<AccountRow, [string, string, number]>(
    `SELECT * FROM accounts
     WHERE username LIKE ? COLLATE NOCASE OR display_name LIKE ? COLLATE NOCASE
     ORDER BY is_admin DESC, id ASC
     LIMIT ?`
  );
  const stmtUpdateBankMeta = sqlite.prepare(
    `UPDATE player_state SET bank_settings_json = ? WHERE account_id = ?`
  );
  const stmtUpdateOfflineHpPrayer = sqlite.prepare(
    `UPDATE player_state SET current_hp = ?, current_prayer = ? WHERE account_id = ?`
  );
  const stmtUpdateOfflineTutorial = sqlite.prepare(
    `UPDATE player_state SET tutorial_step = ?, makeover_done = ? WHERE account_id = ?`
  );
  const stmtUpdateOfflineTutorialAndPos = sqlite.prepare(
    `UPDATE player_state SET tutorial_step = ?, makeover_done = ?, plane = ?, x = ?, z = ? WHERE account_id = ?`
  );
  const stmtInsertAuditLog = sqlite.prepare(
    `INSERT INTO admin_audit_log (created_at, admin_username, action, target, details)
     VALUES (?, ?, ?, ?, ?)`
  );
  const stmtQueryAuditLogAll = sqlite.prepare<AdminAuditLogRow, [number]>(
    `SELECT id, created_at, admin_username, action, target, details
     FROM admin_audit_log
     ORDER BY created_at DESC, id DESC
     LIMIT ?`
  );
  const stmtQueryAuditLogFiltered = sqlite.prepare<AdminAuditLogRow, [string, string, string, string, number]>(
    `SELECT id, created_at, admin_username, action, target, details
     FROM admin_audit_log
     WHERE admin_username LIKE ? COLLATE NOCASE
        OR action LIKE ? COLLATE NOCASE
        OR target LIKE ? COLLATE NOCASE
        OR details LIKE ? COLLATE NOCASE
     ORDER BY created_at DESC, id DESC
     LIMIT ?`
  );
  const rotateRefreshTokenTx = sqlite.transaction(
    (
      oldId: number,
      accountId: number,
      familyId: string,
      newTokenHash: string,
      newExpiresAt: number,
      now: number,
      userAgent: string | null
    ): boolean => {
      const upd = stmtMarkRefreshTokenRotated.run(now, oldId);
      if (upd.changes !== 1) return false;
      stmtInsertRefreshToken.run(accountId, familyId, newTokenHash, newExpiresAt, now, userAgent);
      return true;
    }
  );
  const stmtSelectHighscoreAccounts = sqlite.prepare<
    { id: number; username: string; display_name: string; is_admin: number },
    []
  >(`SELECT id, username, display_name, is_admin FROM accounts WHERE banned = 0 ORDER BY id ASC`);
  const stmtSelectHighscoreSkills = sqlite.prepare<
    { account_id: number; skill_id: string; xp_tenths: number },
    []
  >(
    `SELECT ps.account_id, ps.skill_id, ps.xp_tenths
     FROM player_skills ps
     INNER JOIN accounts a ON a.id = ps.account_id
     WHERE a.banned = 0`
  );
  const stmtSelectGeOfferAgg = sqlite.prepare<
    {
      item_id: string;
      buy_cnt: number;
      sell_cnt: number;
      best_buy: number | null;
      best_sell: number | null;
    },
    []
  >(
    `SELECT
       item_id,
       SUM(CASE WHEN side = 'BUY' THEN 1 ELSE 0 END) AS buy_cnt,
       SUM(CASE WHEN side = 'SELL' THEN 1 ELSE 0 END) AS sell_cnt,
       MAX(CASE WHEN side = 'BUY' THEN limit_price ELSE NULL END) AS best_buy,
       MIN(CASE WHEN side = 'SELL' THEN limit_price ELSE NULL END) AS best_sell
     FROM ge_offers
     WHERE status = 'ACTIVE' AND qty_filled < qty_total
     GROUP BY item_id`
  );
  const stmtSelectGeGuideRows = sqlite.prepare<
    { item_id: string; guide_price: number; volume_24h: number },
    []
  >(`SELECT item_id, guide_price, volume_24h FROM ge_guide_prices`);
  const stmtSelectGeLastTrades = sqlite.prepare<{ item_id: string; exec_price: number }, []>(
    `SELECT t.item_id, t.exec_price
     FROM ge_transactions t
     INNER JOIN (
       SELECT item_id, MAX(tx_id) AS max_tx FROM ge_transactions GROUP BY item_id
     ) latest ON t.tx_id = latest.max_tx`
  );
  const stmtSelectGeRecentTrades = sqlite.prepare<
    { tx_id: number; item_id: string; qty: number; exec_price: number; executed_at: number },
    [number]
  >(
    `SELECT tx_id, item_id, qty, exec_price, executed_at
     FROM ge_transactions
     ORDER BY executed_at DESC, tx_id DESC
     LIMIT ?`
  );
  const stmtInsertState = sqlite.prepare(
    `INSERT INTO player_state (
      account_id, plane, x, z, current_hp, current_prayer, run_energy, run_enabled,
      special_energy, appearance_json, tutorial_step, makeover_done, combat_style,
      auto_retaliate, autocast_spell, quick_prayers_json, settings_json,
      unlocked_tracks_json, home_tp_ready_at, bank_settings_json, tutorial_flags_json
    ) VALUES (?, ?, ?, ?, 10, 1, 10000, 0, 100, ?, ?, ?, 'accurate', 1, NULL, '[]', ?, ?, 0, '{}', '{}')`
  );
  const stmtUpsertSkill = sqlite.prepare(
    `INSERT INTO player_skills (account_id, skill_id, xp_tenths, cur_level)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(account_id, skill_id) DO UPDATE SET xp_tenths = excluded.xp_tenths, cur_level = excluded.cur_level`
  );
  const stmtUpdateState = sqlite.prepare(
    `UPDATE player_state SET
      plane = ?, x = ?, z = ?, current_hp = ?, current_prayer = ?,
      run_energy = ?, run_enabled = ?, special_energy = ?,
      appearance_json = ?, tutorial_step = ?, makeover_done = ?,
      combat_style = ?, auto_retaliate = ?, autocast_spell = ?,
      quick_prayers_json = ?, settings_json = ?, unlocked_tracks_json = ?,
      home_tp_ready_at = ?, bank_settings_json = ?, tutorial_flags_json = ?,
      clue_step_id = ?, clue_steps_done = ?, flour_bin_count = ?, skull_ticks_left = ?
     WHERE account_id = ?`
  );
  const stmtDeleteInv = sqlite.prepare(`DELETE FROM player_inventory WHERE account_id = ?`);
  const stmtInsertInv = sqlite.prepare(
    `INSERT INTO player_inventory (account_id, slot, item_id, qty, noted) VALUES (?, ?, ?, ?, ?)`
  );
  const stmtDeleteEquip = sqlite.prepare(`DELETE FROM player_equipment WHERE account_id = ?`);
  const stmtInsertEquip = sqlite.prepare(
    `INSERT INTO player_equipment (account_id, equip_slot, item_id, qty) VALUES (?, ?, ?, ?)`
  );
  const stmtDeleteBank = sqlite.prepare(`DELETE FROM player_bank WHERE account_id = ?`);
  const stmtInsertBank = sqlite.prepare(
    `INSERT INTO player_bank (account_id, slot, item_id, qty, tab, noted) VALUES (?, ?, ?, ?, ?, ?)`
  );
  const stmtUpsertQuest = sqlite.prepare(
    `INSERT INTO player_quests (account_id, quest_id, stage)
     VALUES (?, ?, ?)
     ON CONFLICT(account_id, quest_id) DO UPDATE SET stage = excluded.stage`
  );
  const stmtDeleteFriends = sqlite.prepare(`DELETE FROM player_friends WHERE account_id = ?`);
  const stmtInsertFriend = sqlite.prepare(
    `INSERT OR IGNORE INTO player_friends (account_id, target_username, kind) VALUES (?, ?, ?)`
  );

  const stmtSelectState = sqlite.prepare<Record<string, unknown>, [number]>(
    `SELECT * FROM player_state WHERE account_id = ?`
  );
  const stmtSelectSkills = sqlite.prepare<{ skill_id: string; xp_tenths: number; cur_level: number }, [number]>(
    `SELECT skill_id, xp_tenths, cur_level FROM player_skills WHERE account_id = ?`
  );
  const stmtSelectInv = sqlite.prepare<{ slot: number; item_id: string; qty: number; noted: number }, [number]>(
    `SELECT slot, item_id, qty, noted FROM player_inventory WHERE account_id = ? ORDER BY slot ASC`
  );
  const stmtSelectEquip = sqlite.prepare<{ equip_slot: string; item_id: string; qty: number }, [number]>(
    `SELECT equip_slot, item_id, qty FROM player_equipment WHERE account_id = ?`
  );
  const stmtSelectBank = sqlite.prepare<{ slot: number; item_id: string; qty: number; tab: number; noted: number }, [number]>(
    `SELECT slot, item_id, qty, tab, noted FROM player_bank WHERE account_id = ? ORDER BY slot ASC`
  );
  const stmtSelectQuests = sqlite.prepare<{ quest_id: string; stage: number }, [number]>(
    `SELECT quest_id, stage FROM player_quests WHERE account_id = ?`
  );
  const stmtSelectFriends = sqlite.prepare<{ target_username: string; kind: string }, [number]>(
    `SELECT target_username, kind FROM player_friends WHERE account_id = ?`
  );
  const stmtSelectGeOffers = sqlite.prepare<GeOfferRow, [number]>(
    `SELECT * FROM ge_offers
     WHERE account_id = ?
       AND (status = 'ACTIVE' OR collect_item_qty > 0 OR collect_coins > 0)
     ORDER BY offer_id DESC`
  );
  const stmtSelectGuidePrice = sqlite.prepare<{ guide_price: number }, [string]>(
    `SELECT guide_price FROM ge_guide_prices WHERE item_id = ?`
  );
  const stmtUpsertGuidePrice = sqlite.prepare(
    `INSERT INTO ge_guide_prices (item_id, guide_price, volume_24h, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(item_id) DO UPDATE SET
       guide_price = excluded.guide_price,
       volume_24h = ge_guide_prices.volume_24h + excluded.volume_24h,
       updated_at = excluded.updated_at`
  );
  const stmtSelectAllGuidePrices = sqlite.prepare<{ item_id: string; guide_price: number }, []>(
    `SELECT item_id, guide_price FROM ge_guide_prices`
  );
  const stmtSelectGravestone = sqlite.prepare<PersistedGravestoneRow, [number]>(
    `SELECT account_id, gravestone_id, plane, x, z, region_name, remaining_seconds, max_seconds, items_json, created_at
     FROM player_gravestones
     WHERE account_id = ?`
  );
  const stmtUpsertGravestone = sqlite.prepare(
    `INSERT INTO player_gravestones (
       account_id, gravestone_id, plane, x, z, region_name,
       remaining_seconds, max_seconds, items_json, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(account_id) DO UPDATE SET
       gravestone_id = excluded.gravestone_id,
       plane = excluded.plane,
       x = excluded.x,
       z = excluded.z,
       region_name = excluded.region_name,
       remaining_seconds = excluded.remaining_seconds,
       max_seconds = excluded.max_seconds,
       items_json = excluded.items_json,
       created_at = excluded.created_at`
  );
  const stmtDeleteGravestone = sqlite.prepare(
    `DELETE FROM player_gravestones WHERE account_id = ?`
  );
  const stmtSelectDeathOffice = sqlite.prepare<PersistedDeathOfficeRow, [number]>(
    `SELECT account_id, items_json, coffer_gp, updated_at
     FROM player_death_office
     WHERE account_id = ?`
  );
  const stmtUpsertDeathOffice = sqlite.prepare(
    `INSERT INTO player_death_office (account_id, items_json, coffer_gp, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(account_id) DO UPDATE SET
       items_json = excluded.items_json,
       coffer_gp = excluded.coffer_gp,
       updated_at = excluded.updated_at`
  );

  // Create fresh Tutorial Island character (ZERO starter items, HP 10 / 1154 XP, all other skills 1 / 0 XP)
  // OR veteran Lumbridge character when skipTutorial === true (exact TUTORIAL_GRADUATION_KIT, zero exploits!)
  const createAccountTx = sqlite.transaction(
    (
      username: string,
      displayName: string,
      passwordHash: string,
      skipTutorial = false,
      email: string | null = null,
      isAdmin = false
    ): AccountRow => {
      const now = Date.now();
      const normalizedEmail = email ? email.trim().toLowerCase() : null;
      const rights = isAdmin ? 2 : 0;
      const isAdminInt = isAdmin ? 1 : 0;
      const res = stmtInsertAccount.run(
        username,
        displayName,
        passwordHash,
        now,
        now,
        rights,
        normalizedEmail,
        isAdminInt
      );
      const accountId = Number(res.lastInsertRowid);
      const spawn = skipTutorial ? LUMBRIDGE_SPAWN : TUTORIAL_SPAWN;

      stmtInsertState.run(
        accountId,
        spawn.plane,
        spawn.x,
        spawn.z,
        JSON.stringify(DEFAULT_APPEARANCE),
        skipTutorial ? 25 : 0,
        skipTutorial ? 1 : 0,
        JSON.stringify(DEFAULT_PLAYER_SETTINGS),
        skipTutorial ? '["scape_main","newbie_melody","harmony"]' : '["scape_main","newbie_melody"]'
      );

      for (const skillId of SKILL_IDS) {
        if (skillId === 'hitpoints') {
          stmtUpsertSkill.run(accountId, skillId, XP_TABLE[10] * 10, 10);
        } else {
          stmtUpsertSkill.run(accountId, skillId, 0, 1);
        }
      }

      if (skipTutorial) {
        let slot = 0;
        for (const kit of TUTORIAL_GRADUATION_KIT) {
          if (slot >= INVENTORY_SIZE) break;
          if (!ITEMS_BY_ID[kit.itemId] || kit.qty <= 0) continue;
          stmtInsertInv.run(accountId, slot++, kit.itemId, kit.qty, 0);
        }
      }

      return {
        id: accountId,
        username,
        display_name: displayName,
        password_hash: passwordHash,
        created_at: now,
        last_login_at: now,
        rights,
        email: normalizedEmail,
        totp_secret: null,
        totp_enabled: 0,
        totp_backup_codes: null,
        is_admin: isAdminInt,
        banned: 0,
        ban_reason: null,
        muted_until: 0,
      };
    }
  );

  function saveSinglePlayerInner(player: ServerPlayer, forceFull = false, currentTick = 0): void {
    if (player.ephemeral || player.isBot || player.accountId <= 0) return;

    // If only player.dirty = true was set by a subsystem without specific dirtyMask bits,
    // fall back to DirtyFlag.ALL so nothing is ever lost; movement-only ticks set DirtyFlag.STATE!
    const mask =
      forceFull || player.dirtyMask === 0 ? DirtyFlag.ALL : player.dirtyMask;

    if ((mask & (DirtyFlag.STATE | DirtyFlag.BANK)) !== 0) {
      const bankMeta = {
        tabCount: player.bank.tabCount,
        activeTab: player.bank.activeTab,
        withdrawAsNote: player.bank.withdrawAsNote,
        rearrangeMode: player.bank.rearrangeMode,
        defaultQty: player.bank.defaultQty,
        customX: player.bank.customX,
      };
      const skullTicksLeft =
        player.skullUntilTick > 0
          ? Math.max(0, Math.min(2000, Math.floor(player.skullUntilTick - currentTick)))
          : 0;

      stmtUpdateState.run(
        clampSafeInt(player.plane, 0, 2, 0),
        clampSafeInt(player.x, 0, 1023, LUMBRIDGE_SPAWN.x),
        clampSafeInt(player.z, 0, 1023, LUMBRIDGE_SPAWN.z),
        clampSafeInt(player.currentHp, 0, 255, 10),
        clampSafeInt(player.currentPrayer, 0, 255, 1),
        clampSafeInt(player.runEnergy, 0, 10_000, 10_000),
        player.runEnabled ? 1 : 0,
        clampSafeInt(player.specialEnergy, 0, 100, 100),
        JSON.stringify(player.appearance),
        clampSafeInt(player.tutorialStep, 0, 25, 0),
        player.makeoverDone ? 1 : 0,
        player.combatStyle || 'accurate',
        player.autoRetaliate ? 1 : 0,
        player.autocastSpell ?? null,
        JSON.stringify(player.quickPrayers),
        JSON.stringify(player.settings),
        JSON.stringify(player.unlockedTracks),
        clampSafeInt(player.homeTpReadyAt, 0, Number.MAX_SAFE_INTEGER, 0),
        JSON.stringify(bankMeta),
        JSON.stringify(player.tutorialFlags),
        player.clueStepId ?? null,
        clampSafeInt(player.clueStepsDone, 0, MAX_INT32, 0),
        clampSafeInt(player.flourBinCount, 0, 30, 0),
        skullTicksLeft,
        player.accountId
      );
    }

    if ((mask & DirtyFlag.SKILLS) !== 0) {
      for (const skillId of SKILL_IDS) {
        const st = player.skills[skillId];
        stmtUpsertSkill.run(
          player.accountId,
          skillId,
          clampSafeInt(st.xpTenths, 0, 2_000_000_000, 0),
          clampSafeInt(st.boostedLevel, 0, 255, 1)
        );
      }
    }

    if ((mask & DirtyFlag.INVENTORY) !== 0) {
      stmtDeleteInv.run(player.accountId);
      for (let slot = 0; slot < INVENTORY_SIZE; slot++) {
        const stack = player.inventory[slot];
        if (stack && Number.isFinite(stack.qty) && stack.qty >= 1) {
          const safeQty = clampSafeInt(stack.qty, 1, MAX_INT32, 1);
          stmtInsertInv.run(player.accountId, slot, stack.itemId, safeQty, stack.noted ? 1 : 0);
        }
      }
    }

    if ((mask & DirtyFlag.EQUIPMENT) !== 0) {
      stmtDeleteEquip.run(player.accountId);
      for (const [equipSlot, stack] of Object.entries(player.equipment)) {
        if (stack && Number.isFinite(stack.qty) && stack.qty >= 1) {
          const safeQty = clampSafeInt(stack.qty, 1, MAX_INT32, 1);
          stmtInsertEquip.run(player.accountId, equipSlot, stack.itemId, safeQty);
        }
      }
    }

    if ((mask & DirtyFlag.BANK) !== 0) {
      stmtDeleteBank.run(player.accountId);
      for (let slot = 0; slot < Math.min(BANK_SIZE, player.bank.items.length); slot++) {
        const item = player.bank.items[slot];
        if (item && Number.isFinite(item.qty) && item.qty >= 1) {
          const safeQty = clampSafeInt(item.qty, 1, MAX_INT32, 1);
          const safeTab = clampSafeInt(item.tab, 0, 8, 0);
          stmtInsertBank.run(
            player.accountId,
            slot,
            item.itemId,
            safeQty,
            safeTab,
            item.noted ? 1 : 0
          );
        }
      }
    }

    if ((mask & DirtyFlag.QUESTS) !== 0) {
      for (const quest of QUESTS) {
        const stage = player.quests[quest.id] ?? 0;
        stmtUpsertQuest.run(player.accountId, quest.id, stage);
      }
    }

    if ((mask & DirtyFlag.FRIENDS) !== 0) {
      stmtDeleteFriends.run(player.accountId);
      for (const f of player.friends) {
        stmtInsertFriend.run(player.accountId, f, 'friend');
      }
      for (const ig of player.ignores) {
        stmtInsertFriend.run(player.accountId, ig, 'ignore');
      }
    }

    player.dirty = false;
    player.dirtyMask = 0;
  }

  const savePlayerTx = sqlite.transaction((player: ServerPlayer, currentTick: number) => {
    saveSinglePlayerInner(player, true, currentTick);
  });

  const savePlayersBatchTx = sqlite.transaction(
    (players: readonly ServerPlayer[], currentTick: number) => {
      for (let i = 0; i < players.length; i++) {
        saveSinglePlayerInner(players[i], false, currentTick);
      }
    }
  );

  function loadGeOffersForAccount(accountId: number): GeOfferState[] {
    const slots = createEmptyGeSlots();
    if (accountId <= 0) return slots;
    const rows = stmtSelectGeOffers.all(accountId);
    const seen = new Set<number>();
    for (const r of rows) {
      if (r.slot < 0 || r.slot >= GE_SLOTS || seen.has(r.slot)) continue;
      seen.add(r.slot);
      slots[r.slot] = {
        slot: r.slot,
        offerId: r.offer_id,
        side: r.side,
        status: r.status,
        itemId: r.item_id,
        qtyTotal: r.qty_total,
        qtyFilled: r.qty_filled,
        limitPrice: r.limit_price,
        coinsEscrowed: r.coins_escrowed,
        collectItemId: r.collect_item_id,
        collectItemQty: r.collect_item_qty,
        collectCoins: r.collect_coins,
      };
    }
    return slots;
  }

  // In-memory O(1) write-through cache for Grand Exchange guide prices (eliminates 7,200+ SQLite SELECTs/tick under 10k ge_search!)
  const guidePriceCache = new Map<string, number>();
  for (const row of stmtSelectAllGuidePrices.all()) {
    guidePriceCache.set(row.item_id, row.guide_price);
  }

  return {
    sqlite,

    getAccountByUsername(username: string): AccountRow | null {
      return stmtGetAccByName.get(username) ?? null;
    },

    getAccountByEmail(email: string): AccountRow | null {
      return stmtGetAccByEmail.get(email.trim().toLowerCase()) ?? null;
    },

    getAccountById(id: number): AccountRow | null {
      return stmtGetAccById.get(id) ?? null;
    },

    getTotalAccountCount(): number {
      return stmtCountAccounts.get()?.cnt ?? 0;
    },

    createAccount(
      username: string,
      displayName: string,
      passwordHash: string,
      opts?: { skipTutorial?: boolean; email?: string | null; isAdmin?: boolean }
    ): AccountRow {
      return createAccountTx(
        username,
        displayName,
        passwordHash,
        opts?.skipTutorial === true,
        opts?.email ?? null,
        opts?.isAdmin === true
      );
    },

    updateLastLogin(accountId: number, ts: number): void {
      stmtUpdateLogin.run(ts, accountId);
    },

    updateAccountPassword(accountId: number, passwordHash: string): void {
      stmtUpdatePassword.run(passwordHash, accountId);
    },

    updateAccountEmail(accountId: number, email: string | null): void {
      const normalized = email ? email.trim().toLowerCase() : null;
      stmtUpdateEmail.run(normalized, accountId);
    },

    updateAccountTotp(
      accountId: number,
      secret: string | null,
      enabled: boolean,
      backupCodesJson: string | null
    ): void {
      stmtUpdateTotp.run(secret, enabled ? 1 : 0, backupCodesJson, accountId);
    },

    updateAccountBackupCodes(accountId: number, backupCodesJson: string | null): void {
      stmtUpdateBackupCodes.run(backupCodesJson, accountId);
    },

    setAccountAdmin(accountId: number, isAdmin: boolean): void {
      stmtSetAdmin.run(isAdmin ? 1 : 0, isAdmin ? 2 : 0, accountId);
    },

    setAccountBan(accountId: number, banned: boolean, reason: string | null = null): void {
      stmtSetBan.run(banned ? 1 : 0, banned ? (reason ?? 'Banned by an administrator.') : null, accountId);
    },

    setAccountTempBan(accountId: number, bannedUntil: number, reason: string | null = null): void {
      stmtSetTempBan.run(
        reason ?? 'Temporarily banned by an administrator.',
        Math.max(0, Math.floor(bannedUntil)),
        accountId
      );
    },

    setAccountMutedUntil(accountId: number, mutedUntil: number): void {
      stmtSetMutedUntil.run(Math.max(0, Math.floor(mutedUntil)), accountId);
    },

    createPasswordReset(
      accountId: number,
      tokenHash: string,
      codeHash: string,
      expiresAt: number
    ): number {
      const res = stmtInsertPasswordReset.run(
        accountId,
        tokenHash,
        codeHash,
        expiresAt,
        Date.now()
      );
      return Number(res.lastInsertRowid);
    },

    findActivePasswordResetByTokenHash(tokenHash: string, now: number): PasswordResetRow | null {
      return stmtFindResetByToken.get(tokenHash, now) ?? null;
    },

    findActivePasswordResetByAccountAndCodeHash(
      accountId: number,
      codeHash: string,
      now: number
    ): PasswordResetRow | null {
      return stmtFindResetByAccountAndCode.get(accountId, codeHash, now) ?? null;
    },

    markPasswordResetUsed(resetId: number, usedAt: number): void {
      stmtMarkResetUsed.run(usedAt, resetId);
    },

    invalidatePasswordResetsForAccount(accountId: number, usedAt: number): void {
      stmtInvalidateResetsForAccount.run(usedAt, accountId);
    },

    recordFailedPasswordResetAttempt(accountId: number, now: number, maxAttempts = 5): number {
      stmtIncrementResetFailures.run(accountId, now);
      const maxFail = stmtMaxResetFailures.get(accountId, now)?.max_fail ?? 0;
      if (maxFail >= maxAttempts) {
        stmtLockoutExhaustedResets.run(now, accountId, maxAttempts);
      }
      return maxFail;
    },

    createRefreshToken(
      accountId: number,
      familyId: string,
      tokenHash: string,
      expiresAt: number,
      userAgent: string | null = null
    ): number {
      const cleanUa = userAgent ? userAgent.slice(0, 240) : null;
      const res = stmtInsertRefreshToken.run(
        accountId,
        familyId,
        tokenHash,
        expiresAt,
        Date.now(),
        cleanUa
      );
      return Number(res.lastInsertRowid);
    },

    getRefreshTokenByHash(tokenHash: string): RefreshTokenRow | null {
      return stmtGetRefreshTokenByHash.get(tokenHash) ?? null;
    },

    rotateRefreshTokenRow(
      oldId: number,
      accountId: number,
      familyId: string,
      newTokenHash: string,
      newExpiresAt: number,
      now: number,
      userAgent: string | null = null
    ): boolean {
      const cleanUa = userAgent ? userAgent.slice(0, 240) : null;
      return rotateRefreshTokenTx(oldId, accountId, familyId, newTokenHash, newExpiresAt, now, cleanUa);
    },

    revokeRefreshTokenFamily(familyId: string, now: number): void {
      stmtRevokeRefreshFamily.run(now, familyId);
    },

    revokeAllRefreshTokensForAccount(accountId: number, now: number): void {
      stmtRevokeAllRefreshForAccount.run(now, accountId);
    },

    pruneExpiredRefreshTokens(now: number): void {
      // Keep revoked rows for 7 days so reuse detection still fires for stolen tokens within window
      stmtPruneExpiredRefresh.run(now, now - 7 * 24 * 60 * 60_000);
    },

    getHighscoreAccounts(): HighscoreAccountRaw[] {
      const accRows = stmtSelectHighscoreAccounts.all();
      const byId = new Map<number, HighscoreAccountRaw>();
      const out: HighscoreAccountRaw[] = [];
      for (const a of accRows) {
        const entry: HighscoreAccountRaw = {
          accountId: a.id,
          username: a.username,
          displayName: a.display_name,
          isAdmin: a.is_admin === 1,
          skillsXpTenths: {},
        };
        byId.set(a.id, entry);
        out.push(entry);
      }
      for (const s of stmtSelectHighscoreSkills.all()) {
        const entry = byId.get(s.account_id);
        if (entry) {
          entry.skillsXpTenths[s.skill_id as SkillId] = s.xp_tenths;
        }
      }
      return out;
    },

    getGeMarketSnapshot(recentLimit = 20): {
      offers: GeMarketOfferAgg[];
      guides: GeGuidePriceRow[];
      lastTrades: Map<string, number>;
      recentTrades: GeRecentTradeRow[];
      activeOffersCount: number;
    } {
      let activeOffersCount = 0;
      const offers: GeMarketOfferAgg[] = [];
      for (const r of stmtSelectGeOfferAgg.all()) {
        const buyCnt = Number(r.buy_cnt || 0);
        const sellCnt = Number(r.sell_cnt || 0);
        activeOffersCount += buyCnt + sellCnt;
        offers.push({
          itemId: r.item_id,
          activeBuyOffers: buyCnt,
          activeSellOffers: sellCnt,
          bestBuyPrice: r.best_buy !== null ? Number(r.best_buy) : null,
          bestSellPrice: r.best_sell !== null ? Number(r.best_sell) : null,
        });
      }
      const guides: GeGuidePriceRow[] = stmtSelectGeGuideRows.all().map((g) => ({
        itemId: g.item_id,
        guidePrice: Number(g.guide_price),
        volume24h: Number(g.volume_24h || 0),
      }));
      const lastTrades = new Map<string, number>();
      for (const lt of stmtSelectGeLastTrades.all()) {
        lastTrades.set(lt.item_id, Number(lt.exec_price));
      }
      const clampedLimit = Math.max(1, Math.min(50, Math.floor(recentLimit)));
      const recentTrades: GeRecentTradeRow[] = stmtSelectGeRecentTrades.all(clampedLimit).map((t) => ({
        txId: Number(t.tx_id),
        itemId: t.item_id,
        qty: Number(t.qty),
        execPrice: Number(t.exec_price),
        executedAt: Number(t.executed_at),
      }));
      return { offers, guides, lastTrades, recentTrades, activeOffersCount };
    },

    loadPlayer(accountId: number): LoadedPlayerRecord | null {
      const account = stmtGetAccById.get(accountId);
      if (!account) return null;

      const state = stmtSelectState.get(accountId);
      if (!state) return null;

      const skills: PlayerSkills = createInitialSkills();
      for (const row of stmtSelectSkills.all(accountId)) {
        const sid = row.skill_id as SkillId;
        if (skills[sid]) {
          const baseLvl = levelForXp(Math.floor(row.xp_tenths / 10));
          skills[sid] = {
            xpTenths: row.xp_tenths,
            level: baseLvl,
            boostedLevel: Math.max(0, row.cur_level),
          };
        }
      }

      const inventory: (ItemStack | null)[] = new Array(INVENTORY_SIZE).fill(null);
      for (const row of stmtSelectInv.all(accountId)) {
        if (row.slot >= 0 && row.slot < INVENTORY_SIZE && ITEMS_BY_ID[row.item_id] && row.qty > 0) {
          inventory[row.slot] = {
            itemId: row.item_id,
            qty: clampSafeInt(row.qty, 1, MAX_INT32, 1),
            noted: row.noted !== 0 ? true : undefined,
          };
        }
      }

      const equipment: EquipmentMap = {};
      for (const row of stmtSelectEquip.all(accountId)) {
        if (ITEMS_BY_ID[row.item_id] && row.qty > 0) {
          equipment[row.equip_slot as EquipmentSlot] = {
            itemId: row.item_id,
            qty: clampSafeInt(row.qty, 1, MAX_INT32, 1),
          };
        }
      }

      const bankMeta = safeJsonParse<Partial<BankTabState>>(
        state.bank_settings_json as string,
        {}
      );
      const bank: BankTabState = {
        ...createEmptyBank(),
        tabCount: clampSafeInt(bankMeta.tabCount, 1, 9, 1),
        activeTab: clampSafeInt(bankMeta.activeTab, 0, 8, 0),
        withdrawAsNote: Boolean(bankMeta.withdrawAsNote),
        rearrangeMode: bankMeta.rearrangeMode === 'insert' ? 'insert' : 'swap',
        defaultQty: bankMeta.defaultQty ?? 1,
        customX: clampSafeInt(bankMeta.customX, 1, MAX_INT32, 10),
        items: [],
      };
      for (const row of stmtSelectBank.all(accountId)) {
        if (ITEMS_BY_ID[row.item_id] && row.qty > 0) {
          bank.items.push({
            itemId: row.item_id,
            qty: clampSafeInt(row.qty, 1, MAX_INT32, 1),
            tab: clampSafeInt(row.tab, 0, 8, 0),
            noted: row.noted !== 0 ? true : undefined,
          });
        }
      }

      const quests = createEmptyQuests();
      for (const row of stmtSelectQuests.all(accountId)) {
        const qid = row.quest_id as QuestId;
        if (qid in quests) {
          quests[qid] = row.stage;
        }
      }

      const friends: string[] = [];
      const ignores: string[] = [];
      for (const row of stmtSelectFriends.all(accountId)) {
        if (row.kind === 'friend') friends.push(row.target_username);
        else ignores.push(row.target_username);
      }

      const appearance: PlayerAppearance = {
        ...DEFAULT_APPEARANCE,
        ...safeJsonParse<Partial<PlayerAppearance>>(state.appearance_json as string, {}),
      };
      const settings: PlayerSettings = {
        ...DEFAULT_PLAYER_SETTINGS,
        ...safeJsonParse<Partial<PlayerSettings>>(state.settings_json as string, {}),
      };

      const tutorialStep = Math.max(0, Math.min(25, Number(state.tutorial_step ?? 0))) as TutorialStep;
      const plane = Math.max(0, Math.min(2, Number(state.plane ?? 0))) as Plane;

      return {
        account,
        plane,
        x: Number(state.x ?? TUTORIAL_SPAWN.x),
        z: Number(state.z ?? TUTORIAL_SPAWN.z),
        tutorialStep,
        makeoverDone: Boolean(state.makeover_done),
        tutorialFlags: safeJsonParse<Record<string, boolean>>(
          state.tutorial_flags_json as string,
          {}
        ),
        clueStepId: typeof state.clue_step_id === 'string' ? state.clue_step_id : null,
        clueStepsDone: Math.max(0, Number(state.clue_steps_done ?? 0)),
        flourBinCount: Math.max(0, Math.min(30, Number(state.flour_bin_count ?? 0))),
        skullTicksLeft: Math.max(0, Math.min(2000, Number(state.skull_ticks_left ?? 0))),
        currentHp: Math.max(1, Number(state.current_hp ?? skills.hitpoints.level)),
        currentPrayer: Math.max(0, Number(state.current_prayer ?? skills.prayer.level)),
        runEnergy: Math.max(0, Math.min(10000, Number(state.run_energy ?? 10000))),
        runEnabled: Boolean(state.run_enabled),
        specialEnergy: Math.max(0, Math.min(100, Number(state.special_energy ?? 100))),
        combatStyle: (state.combat_style as CombatStyle) || 'accurate',
        autoRetaliate: state.auto_retaliate !== 0,
        autocastSpell: (state.autocast_spell as SpellId | null) ?? null,
        quickPrayers: safeJsonParse<PrayerId[]>(state.quick_prayers_json as string, []),
        homeTpReadyAt: Number(state.home_tp_ready_at ?? 0),
        appearance,
        settings,
        unlockedTracks: safeJsonParse<string[]>(
          state.unlocked_tracks_json as string,
          ['scape_main', 'newbie_melody']
        ),
        friends,
        ignores,
        skills,
        inventory,
        equipment,
        bank,
        quests,
        geOffers: loadGeOffersForAccount(accountId),
      };
    },

    savePlayer(player: ServerPlayer, currentTick = 0): void {
      savePlayerTx(player, currentTick);
    },

    savePlayersBatch(players: readonly ServerPlayer[], currentTick = 0): void {
      if (players.length === 0) return;
      savePlayersBatchTx(players, currentTick);
    },

    searchAccounts(query: string, limit = 50): AccountRow[] {
      const clampedLimit = Math.max(1, Math.min(200, Math.floor(limit || 50)));
      const q = (query ?? '').trim();
      if (!q) {
        return stmtSearchAccountsAll.all(clampedLimit);
      }
      const pat = `%${q}%`;
      return stmtSearchAccountsLike.all(pat, pat, clampedLimit);
    },

    replaceOfflineInventory(accountId: number, inventory: (ItemStack | null)[]): void {
      const tx = sqlite.transaction(() => {
        stmtDeleteInv.run(accountId);
        for (let slot = 0; slot < INVENTORY_SIZE; slot++) {
          const stack = inventory[slot];
          if (stack && Number.isFinite(stack.qty) && stack.qty >= 1) {
            const safeQty = clampSafeInt(stack.qty, 1, MAX_INT32, 1);
            stmtInsertInv.run(accountId, slot, stack.itemId, safeQty, stack.noted ? 1 : 0);
          }
        }
      });
      tx();
    },

    replaceOfflineBank(accountId: number, bank: BankTabState): void {
      const tx = sqlite.transaction(() => {
        stmtDeleteBank.run(accountId);
        for (let slot = 0; slot < Math.min(BANK_SIZE, bank.items.length); slot++) {
          const item = bank.items[slot];
          if (item && Number.isFinite(item.qty) && item.qty >= 1) {
            const safeQty = clampSafeInt(item.qty, 1, MAX_INT32, 1);
            const safeTab = clampSafeInt(item.tab, 0, 8, 0);
            stmtInsertBank.run(accountId, slot, item.itemId, safeQty, safeTab, item.noted ? 1 : 0);
          }
        }
        const bankMeta = {
          tabCount: bank.tabCount,
          activeTab: bank.activeTab,
          withdrawAsNote: bank.withdrawAsNote,
          rearrangeMode: bank.rearrangeMode,
          defaultQty: bank.defaultQty,
          customX: bank.customX,
        };
        stmtUpdateBankMeta.run(JSON.stringify(bankMeta), accountId);
      });
      tx();
    },

    replaceOfflineEquipment(accountId: number, equipment: EquipmentMap): void {
      const tx = sqlite.transaction(() => {
        stmtDeleteEquip.run(accountId);
        for (const [equipSlot, stack] of Object.entries(equipment)) {
          if (stack && Number.isFinite(stack.qty) && stack.qty >= 1) {
            const safeQty = clampSafeInt(stack.qty, 1, MAX_INT32, 1);
            stmtInsertEquip.run(accountId, equipSlot, stack.itemId, safeQty);
          }
        }
      });
      tx();
    },

    replaceOfflineSkills(accountId: number, skills: PlayerSkills, hp: number, prayer: number): void {
      const tx = sqlite.transaction(() => {
        for (const skillId of SKILL_IDS) {
          const st = skills[skillId];
          if (!st) continue;
          stmtUpsertSkill.run(
            accountId,
            skillId,
            clampSafeInt(st.xpTenths, 0, 2_000_000_000, 0),
            clampSafeInt(st.boostedLevel, 0, 255, 1)
          );
        }
        stmtUpdateOfflineHpPrayer.run(
          clampSafeInt(hp, 1, 255, 10),
          clampSafeInt(prayer, 0, 255, 1),
          accountId
        );
      });
      tx();
    },

    replaceOfflineQuests(accountId: number, quests: Record<QuestId, number>): void {
      const tx = sqlite.transaction(() => {
        for (const quest of QUESTS) {
          const stage = quests[quest.id] ?? 0;
          stmtUpsertQuest.run(accountId, quest.id, stage);
        }
      });
      tx();
    },

    updateOfflineTutorialAndPosition(
      accountId: number,
      tutorialStep: number,
      makeoverDone: boolean,
      pos?: { plane: Plane; x: number; z: number }
    ): void {
      const safeStep = clampSafeInt(tutorialStep, 0, 25, 25);
      const mk = makeoverDone ? 1 : 0;
      if (pos) {
        stmtUpdateOfflineTutorialAndPos.run(
          safeStep,
          mk,
          clampSafeInt(pos.plane, 0, 2, 0),
          clampSafeInt(pos.x, 0, 1023, LUMBRIDGE_SPAWN.x),
          clampSafeInt(pos.z, 0, 1023, LUMBRIDGE_SPAWN.z),
          accountId
        );
      } else {
        stmtUpdateOfflineTutorial.run(safeStep, mk, accountId);
      }
    },

    insertAdminAuditLog(
      adminUsername: string,
      action: string,
      target: string,
      details: string,
      createdAt = Date.now()
    ): number {
      const res = stmtInsertAuditLog.run(
        createdAt,
        adminUsername.slice(0, 32),
        action.slice(0, 48),
        target.slice(0, 32),
        details.slice(0, 400)
      );
      return Number(res.lastInsertRowid);
    },

    queryAdminAuditLog(filter = '', limit = 100): AdminAuditLogRow[] {
      const clampedLimit = Math.max(1, Math.min(300, Math.floor(limit || 100)));
      const q = (filter ?? '').trim();
      if (!q) {
        return stmtQueryAuditLogAll.all(clampedLimit);
      }
      const pat = `%${q}%`;
      return stmtQueryAuditLogFiltered.all(pat, pat, pat, pat, clampedLimit);
    },

    checkpointWal(): void {
      try {
        sqlite.exec('PRAGMA wal_checkpoint(TRUNCATE);');
      } catch {
        // ignore if in-memory DB
      }
    },

    loadGeOffersForAccount,

    getGuidePrice(itemId: string): number {
      const cached = guidePriceCache.get(itemId);
      if (cached !== undefined) return cached;
      return Math.max(1, ITEMS_BY_ID[itemId]?.value ?? 1);
    },

    updateGuidePrice(itemId: string, execPrice: number, qty: number): number {
      const oldPrice = this.getGuidePrice(itemId);
      const nextPrice = Math.max(1, Math.round(0.95 * oldPrice + 0.05 * execPrice));
      guidePriceCache.set(itemId, nextPrice);
      stmtUpsertGuidePrice.run(itemId, nextPrice, Math.max(1, qty), Date.now());
      return nextPrice;
    },

    getAllGuidePrices(): Record<string, number> {
      const out: Record<string, number> = {};
      for (const [itemId, price] of guidePriceCache) {
        out[itemId] = price;
      }
      return out;
    },

    loadGravestone(accountId: number): PersistedGravestoneRow | null {
      if (!Number.isFinite(accountId) || accountId <= 0) return null;
      const row = stmtSelectGravestone.get(Math.floor(accountId));
      if (!row) return null;
      return {
        account_id: row.account_id,
        gravestone_id: String(row.gravestone_id || ''),
        plane: clampSafeInt(row.plane, 0, 2, 0) as Plane,
        x: clampSafeInt(row.x, 0, 1023, LUMBRIDGE_SPAWN.x),
        z: clampSafeInt(row.z, 0, 1023, LUMBRIDGE_SPAWN.z),
        region_name: String(row.region_name || 'Gielinor'),
        remaining_seconds: clampSafeInt(row.remaining_seconds, 0, 86400, 0),
        max_seconds: clampSafeInt(row.max_seconds, 1, 86400, 900),
        items_json: typeof row.items_json === 'string' ? row.items_json : '[]',
        created_at: clampSafeInt(row.created_at, 0, Number.MAX_SAFE_INTEGER, 0),
      };
    },

    saveGravestone(row: PersistedGravestoneRow): void {
      if (!Number.isFinite(row.account_id) || row.account_id <= 0) return;
      stmtUpsertGravestone.run(
        Math.floor(row.account_id),
        String(row.gravestone_id || `gs_${Math.floor(row.account_id)}`).slice(0, 64),
        clampSafeInt(row.plane, 0, 2, 0),
        clampSafeInt(row.x, 0, 1023, LUMBRIDGE_SPAWN.x),
        clampSafeInt(row.z, 0, 1023, LUMBRIDGE_SPAWN.z),
        String(row.region_name || 'Gielinor').slice(0, 64),
        clampSafeInt(row.remaining_seconds, 0, 86400, 0),
        clampSafeInt(row.max_seconds, 1, 86400, 900),
        typeof row.items_json === 'string' ? row.items_json : '[]',
        clampSafeInt(row.created_at, 0, Number.MAX_SAFE_INTEGER, Date.now())
      );
    },

    deleteGravestone(accountId: number): void {
      if (!Number.isFinite(accountId) || accountId <= 0) return;
      stmtDeleteGravestone.run(Math.floor(accountId));
    },

    loadDeathOffice(accountId: number): PersistedDeathOfficeRow | null {
      if (!Number.isFinite(accountId) || accountId <= 0) return null;
      const row = stmtSelectDeathOffice.get(Math.floor(accountId));
      if (!row) return null;
      return {
        account_id: row.account_id,
        items_json: typeof row.items_json === 'string' ? row.items_json : '[]',
        coffer_gp: clampSafeInt(row.coffer_gp, 0, MAX_INT32, 0),
        updated_at: clampSafeInt(row.updated_at, 0, Number.MAX_SAFE_INTEGER, 0),
      };
    },

    saveDeathOffice(row: PersistedDeathOfficeRow): void {
      if (!Number.isFinite(row.account_id) || row.account_id <= 0) return;
      stmtUpsertDeathOffice.run(
        Math.floor(row.account_id),
        typeof row.items_json === 'string' ? row.items_json : '[]',
        clampSafeInt(row.coffer_gp, 0, MAX_INT32, 0),
        clampSafeInt(row.updated_at, 0, Number.MAX_SAFE_INTEGER, Date.now())
      );
    },

    close(): void {
      sqlite.close();
    },
  };
}
