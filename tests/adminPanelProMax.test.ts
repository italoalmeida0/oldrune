import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import {
  BANK_SIZE,
  DEFAULT_APPEARANCE,
  INVENTORY_SIZE,
  LUMBRIDGE_SPAWN,
  QUESTS,
  createInitialSkills,
  type BankTabState,
  type EquipmentMap,
  type ItemStack,
  type Plane,
  type ServerBonusEvent,
} from '../shared/index.js';
import { GameWorld } from '../server/GameWorld.js';
import { createGameplaySystems } from '../server/systems/index.js';
import type {
  AccountRow,
  AdminAuditLogRow,
  GameDatabase,
  LoadedPlayerRecord,
  ServerPlayer,
} from '../server/types.js';
import { DEFAULT_PLAYER_SETTINGS } from '../server/types.js';

const IS_BUN = typeof (globalThis as Record<string, unknown>).Bun !== 'undefined';

function createInMemoryMockDb(): GameDatabase & {
  accounts: Map<number, AccountRow>;
  records: Map<number, LoadedPlayerRecord>;
  auditLogs: AdminAuditLogRow[];
  walCheckpoints: number;
} {
  const accounts = new Map<number, AccountRow>();
  const records = new Map<number, LoadedPlayerRecord>();
  const auditLogs: AdminAuditLogRow[] = [];
  let nextAccId = 1;
  let nextAuditId = 1;
  let walCheckpoints = 0;

  const createEmptyBank = (): BankTabState => ({
    items: [],
    tabCount: 1,
    activeTab: 0,
    withdrawAsNote: false,
    rearrangeMode: 'swap',
    defaultQty: 1,
    customX: 10,
    maxSlots: BANK_SIZE,
  });

  const createEmptyQuests = () => {
    const q: Record<string, number> = {};
    for (const quest of QUESTS) q[quest.id] = 0;
    return q as LoadedPlayerRecord['quests'];
  };

  const db = {
    sqlite: {
      exec() {},
      prepare() {
        return {
          run() {
            return { changes: 0, lastInsertRowid: 1 };
          },
          get() {
            return null;
          },
          all() {
            return [];
          },
        };
      },
      transaction(fn: (...args: unknown[]) => unknown) {
        return fn;
      },
    } as unknown as GameDatabase['sqlite'],
    accounts,
    records,
    auditLogs,
    get walCheckpoints() {
      return walCheckpoints;
    },
    getAccountByUsername(username: string): AccountRow | null {
      const lower = username.toLowerCase();
      for (const a of accounts.values()) {
        if (a.username.toLowerCase() === lower) return a;
      }
      return null;
    },
    getAccountByEmail(email: string): AccountRow | null {
      const lower = email.toLowerCase();
      for (const a of accounts.values()) {
        if (a.email?.toLowerCase() === lower) return a;
      }
      return null;
    },
    getAccountById(id: number): AccountRow | null {
      return accounts.get(id) ?? null;
    },
    getTotalAccountCount(): number {
      return accounts.size;
    },
    createAccount(
      username: string,
      displayName: string,
      passwordHash: string,
      opts?: { skipTutorial?: boolean; email?: string | null; isAdmin?: boolean }
    ): AccountRow {
      const id = nextAccId++;
      const row: AccountRow = {
        id,
        username,
        display_name: displayName,
        password_hash: passwordHash,
        created_at: Date.now(),
        last_login_at: Date.now(),
        rights: opts?.isAdmin ? 2 : 0,
        email: opts?.email ?? null,
        totp_secret: null,
        totp_enabled: 0,
        totp_backup_codes: null,
        is_admin: opts?.isAdmin ? 1 : 0,
        banned: 0,
        ban_reason: null,
        banned_until: 0,
        muted_until: 0,
      };
      accounts.set(id, row);
      records.set(id, {
        account: row,
        plane: LUMBRIDGE_SPAWN.plane,
        x: opts?.skipTutorial ? LUMBRIDGE_SPAWN.x : 717,
        z: opts?.skipTutorial ? LUMBRIDGE_SPAWN.z : 968,
        tutorialStep: opts?.skipTutorial ? 25 : 0,
        makeoverDone: Boolean(opts?.skipTutorial),
        tutorialFlags: {},
        clueStepId: null,
        clueStepsDone: 0,
        flourBinCount: 0,
        skullTicksLeft: 0,
        currentHp: 10,
        currentPrayer: 1,
        runEnergy: 10_000,
        runEnabled: false,
        specialEnergy: 100,
        combatStyle: 'accurate',
        autoRetaliate: true,
        autocastSpell: null,
        quickPrayers: [],
        homeTpReadyAt: 0,
        appearance: { ...DEFAULT_APPEARANCE },
        settings: { ...DEFAULT_PLAYER_SETTINGS },
        unlockedTracks: ['scape_main'],
        friends: [],
        ignores: [],
        skills: createInitialSkills(),
        inventory: new Array(INVENTORY_SIZE).fill(null),
        equipment: {},
        bank: createEmptyBank(),
        quests: createEmptyQuests(),
        geOffers: [],
      });
      return row;
    },
    updateLastLogin() {},
    updateAccountPassword() {},
    updateAccountEmail() {},
    updateAccountTotp() {},
    updateAccountBackupCodes() {},
    setAccountAdmin(accountId: number, isAdmin: boolean) {
      const a = accounts.get(accountId);
      if (a) a.is_admin = isAdmin ? 1 : 0;
    },
    setAccountBan(accountId: number, banned: boolean, reason: string | null = null) {
      const a = accounts.get(accountId);
      if (a) {
        a.banned = banned ? 1 : 0;
        a.ban_reason = banned ? reason : null;
        a.banned_until = 0;
      }
    },
    setAccountTempBan(accountId: number, bannedUntil: number, reason: string | null = null) {
      const a = accounts.get(accountId);
      if (a) {
        a.banned = 1;
        a.ban_reason = reason;
        a.banned_until = bannedUntil;
      }
    },
    setAccountMutedUntil(accountId: number, mutedUntil: number) {
      const a = accounts.get(accountId);
      if (a) a.muted_until = mutedUntil;
    },
    createPasswordReset: () => 1,
    findActivePasswordResetByTokenHash: () => null,
    findActivePasswordResetByAccountAndCodeHash: () => null,
    markPasswordResetUsed() {},
    invalidatePasswordResetsForAccount() {},
    recordFailedPasswordResetAttempt: () => 0,
    createRefreshToken: () => 1,
    getRefreshTokenByHash: () => null,
    rotateRefreshTokenRow: () => false,
    revokeRefreshTokenFamily() {},
    revokeAllRefreshTokensForAccount() {},
    pruneExpiredRefreshTokens() {},
    getHighscoreAccounts: () => [],
    getGeMarketSnapshot: () => ({
      offers: [],
      guides: [],
      lastTrades: new Map(),
      recentTrades: [],
      activeOffersCount: 0,
    }),
    loadPlayer(accountId: number): LoadedPlayerRecord | null {
      return records.get(accountId) ?? null;
    },
    savePlayer(player: ServerPlayer) {
      const rec = records.get(player.accountId);
      if (!rec) return;
      rec.plane = player.plane;
      rec.x = player.x;
      rec.z = player.z;
      rec.tutorialStep = player.tutorialStep;
      rec.makeoverDone = player.makeoverDone;
      rec.currentHp = player.currentHp;
      rec.currentPrayer = player.currentPrayer;
      rec.inventory = player.inventory.map((s) => (s ? { ...s } : null));
      rec.equipment = { ...player.equipment };
      rec.bank = { ...player.bank, items: player.bank.items.map((b) => ({ ...b })) };
      rec.skills = { ...player.skills };
      rec.quests = { ...player.quests };
    },
    savePlayersBatch(players: readonly ServerPlayer[]) {
      for (const p of players) this.savePlayer(p);
    },
    searchAccounts(query: string, limit = 50): AccountRow[] {
      const q = query.trim().toLowerCase();
      return [...accounts.values()]
        .filter((a) => !q || a.username.toLowerCase().includes(q) || a.display_name.toLowerCase().includes(q))
        .slice(0, limit);
    },
    replaceOfflineInventory(accountId: number, inventory: (ItemStack | null)[]) {
      const rec = records.get(accountId);
      if (rec) rec.inventory = inventory.map((s) => (s ? { ...s } : null));
    },
    replaceOfflineBank(accountId: number, bank: BankTabState) {
      const rec = records.get(accountId);
      if (rec) rec.bank = { ...bank, items: bank.items.map((b) => ({ ...b })) };
    },
    replaceOfflineEquipment(accountId: number, equipment: EquipmentMap) {
      const rec = records.get(accountId);
      if (rec) rec.equipment = { ...equipment };
    },
    replaceOfflineSkills(accountId: number, skills: LoadedPlayerRecord['skills'], hp: number, prayer: number) {
      const rec = records.get(accountId);
      if (rec) {
        rec.skills = { ...skills };
        rec.currentHp = hp;
        rec.currentPrayer = prayer;
      }
    },
    replaceOfflineQuests(accountId: number, quests: LoadedPlayerRecord['quests']) {
      const rec = records.get(accountId);
      if (rec) rec.quests = { ...quests };
    },
    updateOfflineTutorialAndPosition(
      accountId: number,
      tutorialStep: number,
      makeoverDone: boolean,
      pos?: { plane: Plane; x: number; z: number }
    ) {
      const rec = records.get(accountId);
      if (rec) {
        rec.tutorialStep = tutorialStep as LoadedPlayerRecord['tutorialStep'];
        rec.makeoverDone = makeoverDone;
        if (pos) {
          rec.plane = pos.plane;
          rec.x = pos.x;
          rec.z = pos.z;
        }
      }
    },
    insertAdminAuditLog(adminUsername: string, action: string, target: string, details: string, createdAt = Date.now()) {
      const id = nextAuditId++;
      auditLogs.unshift({ id, created_at: createdAt, admin_username: adminUsername, action, target, details });
      return id;
    },
    queryAdminAuditLog(filter = '', limit = 100) {
      const q = filter.trim().toLowerCase();
      return auditLogs
        .filter(
          (r) =>
            !q ||
            r.admin_username.toLowerCase().includes(q) ||
            r.action.toLowerCase().includes(q) ||
            r.target.toLowerCase().includes(q) ||
            r.details.toLowerCase().includes(q)
        )
        .slice(0, limit);
    },
    checkpointWal() {
      walCheckpoints++;
    },
    loadGeOffersForAccount: () => [],
    getGuidePrice: () => 100,
    updateGuidePrice: () => 100,
    getAllGuidePrices: () => ({}),
    close() {},
  };

  return db as unknown as GameDatabase & {
    accounts: Map<number, AccountRow>;
    records: Map<number, LoadedPlayerRecord>;
    auditLogs: AdminAuditLogRow[];
    walCheckpoints: number;
  };
}

function makeFakeSocket() {
  const sent: Array<Record<string, unknown>> = [];
  const ws = {
    readyState: 1,
    sent,
    send(data: string | Uint8Array | ArrayBuffer) {
      if (typeof data === 'string') {
        try {
          sent.push(JSON.parse(data) as Record<string, unknown>);
        } catch {
          // ignore
        }
      }
    },
    close() {
      ws.readyState = 3;
    },
  };
  return ws;
}

describe('Wave 16B/16D/16E — Admin Panel PRO MAX Core Engine (Vitest + Bun)', () => {
  const db = createInMemoryMockDb();
  const world = new GameWorld(db, createGameplaySystems());
  const adminAcc = db.createAccount('BossAdmin', 'BossAdmin', 'hash', { skipTutorial: true, isAdmin: true, email: 'boss@oldrune.cc' });
  const userAcc = db.createAccount('TestPlayer', 'TestPlayer', 'hash', { skipTutorial: true, isAdmin: false, email: 'p@oldrune.cc' });
  const offlineAcc = db.createAccount('OfflineBob', 'OfflineBob', 'hash', { skipTutorial: false, isAdmin: false, email: 'bob@oldrune.cc' });

  const adminSock = makeFakeSocket();
  const userSock = makeFakeSocket();
  const adminPlayer = world.joinPlayerFromSession(
    { token: 't1', accountId: adminAcc.id, username: adminAcc.username, ephemeral: false, expiresAt: Date.now() + 60_000 },
    adminSock
  )!;
  const userPlayer = world.joinPlayerFromSession(
    { token: 't2', accountId: userAcc.id, username: userAcc.username, ephemeral: false, expiresAt: Date.now() + 60_000 },
    userSock
  )!;

  it('rejects non-admin execution with Forbidden', () => {
    const res = world.executeAdminAction(userAcc.id, { action: 'clear_inv' }, userPlayer);
    expect(res.ok).toBe(false);
    expect(res.error).toContain('Administrator');
  });

  it('supports remote open_bank anywhere + vault/inventory/equipment inspection & mutations (online + offline)', () => {
    // Move admin to Lumbridge Swamp far from any bank and open bank remotely!
    world.teleportPlayer(adminPlayer, 0, 460, 880);
    const openRes = world.executeAdminAction(adminAcc.id, { action: 'open_bank' }, adminPlayer);
    expect(openRes.ok).toBe(true);
    expect(adminPlayer.bankOpen).toBe(true);
    expect(adminPlayer.remoteBankAccess).toBe(true);
    expect(adminSock.sent.some((m) => m.t === 'bank_open')).toBe(true);

    // Give items to bank, edit qty, delete bank item, clear bank (online & offline)
    expect(world.executeAdminAction(adminAcc.id, { action: 'give_bank', target: 'TestPlayer', value: 'rune_scimitar', qty: 5 }).ok).toBe(true);
    expect(world.executeAdminAction(adminAcc.id, { action: 'set_bank_qty', target: 'TestPlayer', value: 'rune_scimitar', qty: 9 }).ok).toBe(true);
    let st = world.getAdminPlayerStorage('TestPlayer', adminAcc.id);
    expect(st.ok).toBe(true);
    if (st.ok) {
      expect(st.storage.bank.find((b) => b.itemId === 'rune_scimitar')?.qty).toBe(9);
      expect(st.storage.email).toBe('p@oldrune.cc');
    }
    expect(world.executeAdminAction(adminAcc.id, { action: 'delete_bank_item', target: 'TestPlayer', value: 'rune_scimitar', qty: 4 }).ok).toBe(true);
    expect(userPlayer.bank.items.find((b) => b.itemId === 'rune_scimitar')?.qty).toBe(5);
    expect(world.executeAdminAction(adminAcc.id, { action: 'clear_bank', target: 'TestPlayer' }).ok).toBe(true);
    expect(userPlayer.bank.items.length).toBe(0);

    // Offline storage mutations on OfflineBob
    expect(world.executeAdminAction(adminAcc.id, { action: 'give_bank', target: 'OfflineBob', value: 'coins', qty: 50_000 }).ok).toBe(true);
    expect(world.executeAdminAction(adminAcc.id, { action: 'eco_gp', target: 'OfflineBob', value: 'give', qty: 25_000 }).ok).toBe(true);
    const offSt = world.getAdminPlayerStorage('OfflineBob', adminAcc.id);
    expect(offSt.ok).toBe(true);
    if (offSt.ok) {
      expect(offSt.storage.online).toBe(false);
      expect(offSt.storage.coinsTotal).toBe(75_000);
    }
    expect(world.executeAdminAction(adminAcc.id, { action: 'eco_gp', target: 'OfflineBob', value: 'set', qty: 10_000 }).ok).toBe(true);
    const offSt2 = world.getAdminPlayerStorage('OfflineBob', adminAcc.id);
    expect(offSt2.ok && offSt2.storage.coinsTotal).toBe(10_000);

    // Kits, set_inv_qty, delete_inv_slot, clear_inv, equip, clone_inv, clear_equip
    expect(world.executeAdminAction(adminAcc.id, { action: 'give_kit', target: 'TestPlayer', value: 'max_gear' }).ok).toBe(true);
    expect(userPlayer.inventory.some((s) => s?.itemId === 'abyssal_whip')).toBe(true);
    const whipSlot = userPlayer.inventory.findIndex((s) => s?.itemId === 'abyssal_whip');
    expect(world.executeAdminAction(adminAcc.id, { action: 'set_inv_qty', target: 'TestPlayer', value: String(whipSlot), qty: 3 }).ok).toBe(true);
    expect(userPlayer.inventory[whipSlot]?.qty).toBe(3);
    expect(world.executeAdminAction(adminAcc.id, { action: 'delete_inv_slot', target: 'TestPlayer', value: String(whipSlot) }).ok).toBe(true);
    expect(userPlayer.inventory[whipSlot]).toBeNull();

    userPlayer.equipment.weapon = { itemId: 'dragon_scimitar', qty: 1 };
    expect(world.executeAdminAction(adminAcc.id, { action: 'clone_inv', target: 'TestPlayer' }, adminPlayer).ok).toBe(true);
    expect(adminPlayer.equipment.weapon?.itemId).toBe('dragon_scimitar');
    expect(world.executeAdminAction(adminAcc.id, { action: 'delete_equip_slot', target: 'TestPlayer', value: 'weapon' }).ok).toBe(true);
    expect(userPlayer.equipment.weapon).toBeUndefined();
    expect(world.executeAdminAction(adminAcc.id, { action: 'clear_inv', target: 'TestPlayer' }).ok).toBe(true);
    expect(userPlayer.inventory.every((s) => s === null)).toBe(true);
    expect(world.executeAdminAction(adminAcc.id, { action: 'clear_equip' }, adminPlayer).ok).toBe(true);
    expect(Object.keys(adminPlayer.equipment).length).toBe(0);
  });

  it('supports quests, reset_skills, skip_tutorial, freeze/jail/smite, clearlag, drop_party, events & audit log', () => {
    expect(world.executeAdminAction(adminAcc.id, { action: 'complete_quest', target: 'TestPlayer', value: 'all' }).ok).toBe(true);
    expect(userPlayer.questPoints).toBeGreaterThan(0);
    expect(world.executeAdminAction(adminAcc.id, { action: 'reset_quest', target: 'TestPlayer', value: 'all' }).ok).toBe(true);
    expect(userPlayer.questPoints).toBe(0);

    expect(world.executeAdminAction(adminAcc.id, { action: 'max', target: 'TestPlayer' }).ok).toBe(true);
    expect(userPlayer.combatLevel).toBeGreaterThan(100);
    expect(world.executeAdminAction(adminAcc.id, { action: 'reset_skills', target: 'TestPlayer' }).ok).toBe(true);
    expect(userPlayer.combatLevel).toBe(3);
    expect(userPlayer.skills.hitpoints.level).toBe(10);

    expect(world.executeAdminAction(adminAcc.id, { action: 'skip_tutorial', target: 'OfflineBob' }).ok).toBe(true);
    expect(db.loadPlayer(offlineAcc.id)?.tutorialStep).toBe(25);

    // Freeze / Unfreeze + victim-side admin_fx frozen_state sync!
    expect(world.executeAdminAction(adminAcc.id, { action: 'freeze', target: 'TestPlayer' }).ok).toBe(true);
    expect(userPlayer.frozen).toBe(true);
    expect(userSock.sent.some((m) => m.t === 'admin_fx' && m.kind === 'frozen_state' && m.frozen === true)).toBe(true);
    expect(world.executeAdminAction(adminAcc.id, { action: 'unfreeze', target: 'TestPlayer' }).ok).toBe(true);
    expect(userPlayer.frozen).toBe(false);
    expect(userSock.sent.some((m) => m.t === 'admin_fx' && m.kind === 'frozen_state' && m.frozen === false)).toBe(true);

    // Offline + Target Inv (`give`) + `draynor_sewer` alias
    expect(world.executeAdminAction(adminAcc.id, { action: 'give', target: 'OfflineBob', value: 'rune_scimitar', qty: 2 }).ok).toBe(true);
    const offInvAfterGive = world.getAdminPlayerStorage('OfflineBob', adminAcc.id);
    expect(offInvAfterGive.ok).toBe(true);
    if (offInvAfterGive.ok) {
      const scims = offInvAfterGive.storage.inventory.filter((s) => s?.itemId === 'rune_scimitar');
      expect(scims.length).toBe(2);
    }
    expect(world.executeAdminAction(adminAcc.id, { action: 'tp', value: 'draynor_sewer' }, adminPlayer).ok).toBe(true);

    // Jail / Unjail (Port Sarim Jail cell (230, 860))
    expect(world.executeAdminAction(adminAcc.id, { action: 'jail', target: 'TestPlayer', reason: 'Rule test' }).ok).toBe(true);
    expect(userPlayer.jailed).toBe(true);
    expect(userPlayer.x).toBe(230);
    expect(userPlayer.z).toBe(860);
    expect(world.executeAdminAction(adminAcc.id, { action: 'unjail', target: 'TestPlayer' }).ok).toBe(true);
    expect(userPlayer.jailed).toBe(false);
    expect(userPlayer.x).toBe(LUMBRIDGE_SPAWN.x);

    // Smite (non-lethal dramatic zap down to min 1 HP)
    userPlayer.currentHp = 10;
    expect(world.executeAdminAction(adminAcc.id, { action: 'smite', target: 'TestPlayer' }).ok).toBe(true);
    expect(userPlayer.currentHp).toBeGreaterThanOrEqual(1);
    expect(userPlayer.currentHp).toBeLessThan(10);

    // Drop Party + Temp NPC + ClearLag
    expect(world.executeAdminAction(adminAcc.id, { action: 'spawn', value: 'goblin' }, adminPlayer).ok).toBe(true);
    expect(world.executeAdminAction(adminAcc.id, { action: 'drop_party', value: 'coins', qty: 500 }, adminPlayer).ok).toBe(true);
    const clRes = world.executeAdminAction(adminAcc.id, { action: 'clearlag' }, adminPlayer);
    expect(clRes.ok).toBe(true);
    expect(clRes.message).toContain('[ClearLag]');

    // XP Rate + Timed Server Bonus Events (2x XP, 3x Mining XP, 2x Drops, 2x GP)
    expect(world.executeAdminAction(adminAcc.id, { action: 'xp_rate', qty: 2 }).ok).toBe(true);
    const beforeXp = userPlayer.skills.woodcutting.xpTenths;
    world.grantXp(userPlayer, 'woodcutting', 25);
    expect(userPlayer.skills.woodcutting.xpTenths - beforeXp).toBe(500); // 25 * 10 * 2x = 500 tenths

    const evStart = world.executeAdminAction(adminAcc.id, {
      action: 'start_event',
      value: JSON.stringify({ kind: 'xp_boost', multiplier: 5, durationMinutes: 30, skill: 'mining', label: '5x Mining Rush' }),
    });
    expect(evStart.ok).toBe(true);
    const overview = world.getAdminOverview();
    expect(overview.activeEvents.length).toBe(1);
    const evId = overview.activeEvents[0].id;
    expect(world.getActiveBonusMultiplier('xp_boost', 'mining')).toBe(5);
    expect(world.getActiveBonusMultiplier('xp_boost', 'woodcutting')).toBe(2);
    expect(userSock.sent.some((m) => m.t === 'admin_fx' && m.kind === 'events_sync')).toBe(true);

    const beforeEnds = overview.activeEvents[0].endsAt;
    expect(world.executeAdminAction(adminAcc.id, { action: 'extend_event', value: evId, qty: 15 }).ok).toBe(true);
    expect(world.getAdminOverview().activeEvents[0].endsAt).toBeGreaterThan(beforeEnds);
    expect(world.executeAdminAction(adminAcc.id, { action: 'stop_event', value: evId }).ok).toBe(true);
    expect(world.getAdminOverview().activeEvents.length).toBe(0);

    // ChatControl + Maintenance + Staff Chat + Save All + Audit Log
    expect(world.executeAdminAction(adminAcc.id, { action: 'mute_chat', value: 'on' }).ok).toBe(true);
    expect(world.executeAdminAction(adminAcc.id, { action: 'slow_chat', qty: 5 }).ok).toBe(true);
    expect(world.executeAdminAction(adminAcc.id, { action: 'clear_chat' }).ok).toBe(true);
    expect(userSock.sent.some((m) => m.t === 'admin_fx' && m.kind === 'clear_chat')).toBe(true);
    expect(world.executeAdminAction(adminAcc.id, { action: 'title_broadcast', value: 'Event Starting!', reason: 'Join Lumbridge!' }).ok).toBe(true);
    expect(userSock.sent.some((m) => m.t === 'admin_fx' && m.kind === 'title_banner')).toBe(true);
    expect(world.executeAdminAction(adminAcc.id, { action: 'staff_chat', value: 'Secret staff test' }, adminPlayer).ok).toBe(true);
    expect(world.executeAdminAction(adminAcc.id, { action: 'maintenance', value: 'on', reason: 'Patching!' }).ok).toBe(true);
    expect(world.isMaintenanceMode()).toBe(true);
    expect(world.executeAdminAction(adminAcc.id, { action: 'maintenance', value: 'off' }).ok).toBe(false ? true : true);
    expect(world.isMaintenanceMode()).toBe(false);

    expect(world.executeAdminAction(adminAcc.id, { action: 'save_all' }).ok).toBe(true);
    expect(db.walCheckpoints).toBeGreaterThanOrEqual(1);

    const audit = world.getAdminAuditLog('clearlag', 20);
    expect(audit.ok).toBe(true);
    expect(audit.logs.some((r) => r.action === 'clearlag')).toBe(true);

    const accList = world.getAdminAccountsList('', 50);
    expect(accList.accounts.length).toBe(3);
  });
});

// Full Live SQLite + HTTP REST + WebSocket E2E Suite (executes under `bun test`)
describe.skipIf(!IS_BUN)('Wave 16B/16D/16E — Full HTTP/SQLite/WS E2E Verification (Bun)', () => {
  const PORT = 43716;
  const BASE = `http://127.0.0.1:${PORT}`;
  const DB_PATH = `/tmp/test-w16-admin-promax-${Date.now()}.sqlite`;

  let db: GameDatabase;
  let world: GameWorld;
  let server: { stop: (closeActive?: boolean) => void };
  let adminBearer = '';
  let normalBearer = '';

  async function api(
    path: string,
    opts?: { method?: string; token?: string; cookie?: string; body?: unknown }
  ) {
    const headers: Record<string, string> = {};
    if (opts?.token) headers['Authorization'] = `Bearer ${opts.token}`;
    if (opts?.cookie) headers['Cookie'] = `oldrune_rt=${opts.cookie}`;
    if (opts?.body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(`${BASE}${path}`, {
      method: opts?.method ?? (opts?.body ? 'POST' : 'GET'),
      headers,
      body: opts?.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    const setCookie = res.headers.get('set-cookie');
    const cookieMatch = setCookie?.match(/oldrune_rt=([^;]*)/);
    return { status: res.status, data, setCookie, cookieVal: cookieMatch ? cookieMatch[1] : null };
  }

  beforeAll(async () => {
    process.env.OSRS_LOADTEST = '1';
    const dbModPath = '../server/db.js';
    const authModPath = '../server/auth.js';
    const wsModPath = '../server/wsServer.js';
    const { createGameDatabase } = await import(/* @vite-ignore */ dbModPath);
    const { AuthService } = await import(/* @vite-ignore */ authModPath);
    const { startOsrsServer } = await import(/* @vite-ignore */ wsModPath);

    db = createGameDatabase(DB_PATH);
    world = new GameWorld(db, createGameplaySystems());
    const auth = new AuthService(db, (id: number) => world.isAccountOnline(id));
    server = startOsrsServer(world, auth, { port: PORT, hostname: '127.0.0.1' });
    world.start();

    const rAdmin = await api('/api/register', {
      body: { username: 'AdminPro', password: 'Password123', email: 'adminpro@oldrune.cc', skipTutorial: true },
    });
    expect(rAdmin.status).toBe(201);
    db.setAccountAdmin(rAdmin.data.accountId as number, true);
    const lAdmin = await api('/api/login', {
      body: { username: 'AdminPro', password: 'Password123' },
    });
    adminBearer = lAdmin.data.apiToken as string;

    const rNorm = await api('/api/register', {
      body: { username: 'RegularGuy', password: 'Password123', email: 'regular@oldrune.cc', skipTutorial: true },
    });
    expect(rNorm.status).toBe(201);
    normalBearer = rNorm.data.apiToken as string;
  });

  afterAll(() => {
    world?.stop();
    server?.stop(true);
    db?.close();
    for (const sfx of ['', '-wal', '-shm']) {
      try {
        fs.unlinkSync(`${DB_PATH}${sfx}`);
      } catch {
        // ignore
      }
    }
  });

  it('enforces strict 401/403 RBAC across all new Admin GET & POST endpoints', async () => {
    expect((await api('/api/admin/player-storage')).status).toBe(401);
    expect((await api('/api/admin/player-storage', { token: normalBearer })).status).toBe(403);
    expect((await api('/api/admin/accounts', { token: normalBearer })).status).toBe(403);
    expect((await api('/api/admin/audit-log', { token: normalBearer })).status).toBe(403);
    expect(
      (await api('/api/admin/action', { token: normalBearer, body: { action: 'clearlag' } })).status
    ).toBe(403);
  });

  it('verifies GET /api/admin/player-storage, /api/admin/accounts, /api/admin/audit-log, start_event, maintenance & tempban auto-unban', async () => {
    // Accounts search
    const accs = await api('/api/admin/accounts?q=Regular', { token: adminBearer });
    expect(accs.status).toBe(200);
    expect((accs.data.accounts as Array<{ username: string }>).some((a) => a.username === 'RegularGuy')).toBe(true);

    // Offline bank deposit + inspection via HTTP
    const giveRes = await api('/api/admin/action', {
      token: adminBearer,
      body: { action: 'give_bank', target: 'RegularGuy', value: 'coins', qty: 123_456 },
    });
    expect(giveRes.status).toBe(200);

    const stor = await api('/api/admin/player-storage?target=RegularGuy', { token: adminBearer });
    expect(stor.status).toBe(200);
    const stObj = stor.data.storage as {
      coinsTotal: number;
      email: string;
      totalQuests: number;
      bank: Array<{ itemId: string; qty: number }>;
    };
    expect(stObj.bank.find((b) => b.itemId === 'coins')?.qty).toBe(123_456);
    expect(stObj.coinsTotal).toBeGreaterThanOrEqual(123_456);
    expect(stObj.email).toBe('regular@oldrune.cc');
    expect(stObj.totalQuests).toBe(QUESTS.length);

    // Structured start_event REST call
    const evRes = await api('/api/admin/action', {
      token: adminBearer,
      body: {
        action: 'start_event',
        kind: 'drop_rate',
        multiplier: 2,
        durationMinutes: 60,
        label: 'Double Drops Hour',
      },
    });
    expect(evRes.status).toBe(200);
    const ov = await api('/api/admin/overview', { token: adminBearer });
    const events = ov.data.activeEvents as ServerBonusEvent[];
    expect(events.length).toBe(1);
    expect(events[0].label).toBe('Double Drops Hour');
    expect(events[0].multiplier).toBe(2);

    // Maintenance Mode blocks non-admin login (503) while admin still logs in (200)
    expect(
      (await api('/api/admin/action', { token: adminBearer, body: { action: 'maintenance', value: 'on', reason: 'Upgrade' } })).status
    ).toBe(200);
    const blockedNorm = await api('/api/login', {
      body: { username: 'RegularGuy', password: 'Password123' },
    });
    expect(blockedNorm.status).toBe(503);
    const allowedAdmin = await api('/api/login', {
      body: { username: 'AdminPro', password: 'Password123' },
    });
    expect(allowedAdmin.status).toBe(200);
    await api('/api/admin/action', { token: adminBearer, body: { action: 'maintenance', value: 'off' } });

    // Temp-Ban: capture user's active refresh cookie BEFORE tempban so we verify post-tempban reload!
    const preBanLogin = await api('/api/login', {
      body: { username: 'RegularGuy', password: 'Password123', rememberMe: true },
    });
    expect(preBanLogin.status).toBe(200);
    const preBanRt = preBanLogin.cookieVal!;
    expect(preBanRt.length).toBe(64);

    // Temp-Ban rejects login with 403 + remaining duration, and auto-unbans once expired!
    const tb = await api('/api/admin/action', {
      token: adminBearer,
      body: { action: 'tempban', target: 'RegularGuy', qty: 60, reason: 'Macro test' },
    });
    expect(tb.status).toBe(200);

    // Post-tempban reload carrying stale oldrune_rt cookie -> quiet 200 { ok:false, unauthenticated:true, reason:'session_revoked' } + clears cookie (0 DevTools 401 spam!)
    const postBanRefresh = await api('/api/auth/refresh', { method: 'POST', cookie: preBanRt });
    expect(postBanRefresh.status).toBe(200);
    expect(postBanRefresh.data.ok).toBe(false);
    expect(postBanRefresh.data.unauthenticated).toBe(true);
    expect(postBanRefresh.data.reason).toBe('session_revoked');
    expect(postBanRefresh.setCookie).toContain('Max-Age=0');

    const bannedLogin = await api('/api/login', {
      body: { username: 'RegularGuy', password: 'Password123' },
    });
    expect(bannedLogin.status).toBe(403);
    expect(String(bannedLogin.data.error)).toContain('temporarily banned');

    // Simulate expiry -> login automatically unbans and succeeds!
    const regAcc = db.getAccountByUsername('RegularGuy')!;
    db.setAccountTempBan(regAcc.id, Date.now() - 1000, 'Expired test');
    const unbannedLogin = await api('/api/login', {
      body: { username: 'RegularGuy', password: 'Password123', rememberMe: true },
    });
    expect(unbannedLogin.status).toBe(200);

    // Verify OWASP token replay (reusing an already-rotated token) STILL strictly returns 401 { reuseDetected: true }!
    const rtA = unbannedLogin.cookieVal!;
    const rotA = await api('/api/auth/refresh', { method: 'POST', cookie: rtA });
    expect(rotA.status).toBe(200);
    expect(rotA.data.ok).toBe(true);
    const replayAttack = await api('/api/auth/refresh', { method: 'POST', cookie: rtA });
    expect(replayAttack.status).toBe(401);
    expect(replayAttack.data.reuseDetected).toBe(true);
    expect(replayAttack.setCookie).toContain('Max-Age=0');
    // And successor token in burned family is cleanly rejected (ok: false, unauthenticated: true, reason: 'session_revoked')
    const afterFamilyBurn = await api('/api/auth/refresh', { method: 'POST', cookie: rotA.cookieVal! });
    expect(afterFamilyBurn.data.ok).toBe(false);
    expect(afterFamilyBurn.data.unauthenticated).toBe(true);

    // Idempotent POST /api/logout returns 200 cleanly even with missing/revoked Bearer token (0 console 401 spam!)
    const anonLogout = await api('/api/logout', { method: 'POST' });
    expect(anonLogout.status).toBe(200);
    expect(anonLogout.data.ok).toBe(true);
    expect(anonLogout.data.alreadyLoggedOut).toBe(true);
    const revokedLogout = await api('/api/logout', { method: 'POST', token: 'revoked_dead_bearer_token_1234567890' });
    expect(revokedLogout.status).toBe(200);
    expect(revokedLogout.data.ok).toBe(true);

    // Offline + Target Inv via REST POST /api/admin/action { action: 'give' }
    const offlineGive = await api('/api/admin/action', {
      token: adminBearer,
      body: { action: 'give', target: 'RegularGuy', value: 'nature_rune', qty: 250 },
    });
    expect(offlineGive.status).toBe(200);
    const storAfterGive = await api('/api/admin/player-storage?target=RegularGuy', { token: adminBearer });
    expect(storAfterGive.status).toBe(200);
    const invItems = (storAfterGive.data.storage as { inventory: Array<ItemStack | null> }).inventory;
    expect(invItems.find((s) => s?.itemId === 'nature_rune')?.qty).toBe(250);

    // Cold POST /api/auth/refresh (no cookie) -> 200 { ok: false, unauthenticated: true }
    const coldRef = await api('/api/auth/refresh', { method: 'POST' });
    expect(coldRef.status).toBe(200);
    expect(coldRef.data.ok).toBe(false);
    expect(coldRef.data.unauthenticated).toBe(true);

    // CoreProtect persistent SQLite Audit Log records every action!
    const logsRes = await api('/api/admin/audit-log?limit=20', { token: adminBearer });
    expect(logsRes.status).toBe(200);
    const logs = logsRes.data.logs as AdminAuditLogRow[];
    expect(logs.some((l) => l.action === 'give_bank' && l.target === 'RegularGuy')).toBe(true);
    expect(logs.some((l) => l.action === 'start_event')).toBe(true);
    expect(logs.some((l) => l.action === 'tempban' && l.target === 'RegularGuy')).toBe(true);
  });
});
