import { describe, expect, it } from 'vitest';
import {
  BANK_SIZE,
  DEFAULT_APPEARANCE,
  INVENTORY_SIZE,
  LUMBRIDGE_SPAWN,
  QUESTS,
  BINARY_SECTOR_TICK_VERSION,
  createInitialSkills,
  decodeSectorTickBinary,
  getWildernessLevel,
  type BankTabState,
  type EquipmentMap,
  type ItemStack,
  type Plane,
} from '../shared/index.js';
import { GameWorld } from '../server/GameWorld.js';
import { createGameplaySystems } from '../server/systems/index.js';
import { hasPendingPlayerDeath } from '../server/systems/combat.js';
import type {
  AccountRow,
  GameDatabase,
  LoadedPlayerRecord,
  PersistedDeathOfficeRow,
  PersistedGravestoneRow,
  ServerPlayer,
} from '../server/types.js';
import { DEFAULT_PLAYER_SETTINGS } from '../server/types.js';

function createDeathTestMockDb(): GameDatabase & {
  records: Map<number, LoadedPlayerRecord>;
  gravestones: Map<number, PersistedGravestoneRow>;
  deathOffices: Map<number, PersistedDeathOfficeRow>;
} {
  const accounts = new Map<number, AccountRow>();
  const records = new Map<number, LoadedPlayerRecord>();
  const gravestones = new Map<number, PersistedGravestoneRow>();
  const deathOffices = new Map<number, PersistedDeathOfficeRow>();
  let nextAccId = 1;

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

  const stmt = {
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

  const db = {
    sqlite: {
      exec() {},
      prepare() {
        return stmt;
      },
      query() {
        return stmt;
      },
      transaction<T extends (...args: unknown[]) => unknown>(fn: T): T {
        return fn;
      },
    },
    accounts,
    records,
    gravestones,
    deathOffices,
    createAccount(
      username: string,
      displayName: string,
      passwordHash: string,
      opts?: { skipTutorial?: boolean; email?: string | null; isAdmin?: boolean }
    ): AccountRow {
      const id = nextAccId++;
      const now = Date.now();
      const row: AccountRow = {
        id,
        username,
        display_name: displayName,
        password_hash: passwordHash,
        created_at: now,
        last_login_at: now,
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
      const skills = createInitialSkills();
      records.set(id, {
        account: row,
        x: LUMBRIDGE_SPAWN.x,
        z: LUMBRIDGE_SPAWN.z,
        plane: LUMBRIDGE_SPAWN.plane,
        tutorialStep: opts?.skipTutorial ? 25 : 0,
        tutorialFlags: {},
        appearance: { ...DEFAULT_APPEARANCE },
        makeoverDone: Boolean(opts?.skipTutorial),
        currentHp: skills.hitpoints.level,
        currentPrayer: skills.prayer.level,
        runEnergy: 10_000,
        runEnabled: true,
        specialEnergy: 100,
        autoRetaliate: true,
        combatStyle: 'accurate',
        autocastSpell: null,
        quickPrayers: [],
        homeTpReadyAt: 0,
        skullTicksLeft: 0,
        skills,
        inventory: new Array<ItemStack | null>(INVENTORY_SIZE).fill(null),
        equipment: {} as EquipmentMap,
        bank: createEmptyBank(),
        quests: createEmptyQuests(),
        friends: [],
        ignores: [],
        unlockedTracks: [],
        geOffers: [],
        settings: { ...DEFAULT_PLAYER_SETTINGS },
        clueStepId: null,
        clueStepsDone: 0,
        flourBinCount: 0,
      });
      return row;
    },
    getAccountById(id: number): AccountRow | null {
      return accounts.get(id) ?? null;
    },
    getAccountByUsername(username: string): AccountRow | null {
      const lower = username.toLowerCase();
      for (const a of accounts.values()) {
        if (a.username.toLowerCase() === lower) return a;
      }
      return null;
    },
    loadPlayer(accountId: number): LoadedPlayerRecord | null {
      const r = records.get(accountId);
      if (!r) return null;
      return {
        ...r,
        inventory: r.inventory.map((s) => (s ? { ...s } : null)),
        equipment: { ...r.equipment },
        bank: { ...r.bank, items: r.bank.items.map((s) => ({ ...s })) },
        quests: { ...r.quests },
      };
    },
    savePlayer(player: ServerPlayer): void {
      const existing = records.get(player.accountId);
      if (!existing) return;
      existing.x = player.x;
      existing.z = player.z;
      existing.plane = player.plane;
      existing.currentHp = player.currentHp;
      existing.currentPrayer = player.currentPrayer;
      existing.inventory = player.inventory.map((s) => (s ? { ...s } : null));
      existing.equipment = { ...player.equipment };
      existing.bank = { ...player.bank, items: player.bank.items.map((s) => ({ ...s })) };
    },
    savePlayersBatch(players: ServerPlayer[]): void {
      for (const p of players) db.savePlayer(p);
    },
    loadGravestone(accountId: number): PersistedGravestoneRow | null {
      return gravestones.get(accountId) ?? null;
    },
    saveGravestone(row: PersistedGravestoneRow): void {
      gravestones.set(row.account_id, { ...row });
    },
    deleteGravestone(accountId: number): void {
      gravestones.delete(accountId);
    },
    loadDeathOffice(accountId: number): PersistedDeathOfficeRow | null {
      return deathOffices.get(accountId) ?? null;
    },
    saveDeathOffice(row: PersistedDeathOfficeRow): void {
      deathOffices.set(row.account_id, { ...row });
    },
    loadAllActiveGeOffers: () => [],
    loadGeOffersForAccount: () => [],
    loadAllGuidePrices: () => [],
    listGeMarketOffers: () => [],
    listRecentGeTrades: () => [],
    getTotalAccountCount: () => accounts.size,
    updateLastLogin() {},
    close() {},
  };

  return db as unknown as GameDatabase & {
    records: Map<number, LoadedPlayerRecord>;
    gravestones: Map<number, PersistedGravestoneRow>;
    deathOffices: Map<number, PersistedDeathOfficeRow>;
  };
}

function connectTestPlayer(world: GameWorld, db: ReturnType<typeof createDeathTestMockDb>, name: string) {
  const sent: Record<string, unknown>[] = [];
  const binaryFrames: Uint8Array[] = [];
  const fakeWs = {
    readyState: 1,
    send(raw: string | ArrayBuffer | Uint8Array) {
      if (typeof raw === 'string') {
        try {
          sent.push(JSON.parse(raw) as Record<string, unknown>);
        } catch {
          // ignore
        }
      } else if (raw instanceof Uint8Array) {
        binaryFrames.push(new Uint8Array(raw));
      } else if (raw instanceof ArrayBuffer) {
        binaryFrames.push(new Uint8Array(raw.slice(0)));
      }
    },
    close() {},
  };
  const acc = db.createAccount(name, name, 'hash_' + name, { skipTutorial: true });
  const p = world.joinPlayerFromSession(
    {
      token: 'tok_' + name,
      accountId: acc.id,
      username: acc.username,
      ephemeral: false,
      expiresAt: Date.now() + 60_000,
    },
    fakeWs as never
  );
  if (!p) throw new Error('Failed to join player ' + name);
  p.tutorialStep = 25;
  p.inventory.fill(null);
  p.equipment = {};
  p.bank.items = [];
  return { p, sent, binaryFrames, acc };
}

describe('Wave 21B — Authentic OSRS 2-Stage Death Timing (#W21-2 Defect #3)', () => {
  const db = createDeathTestMockDb();
  const world = new GameWorld(db, createGameplaySystems());

  it('keeps equipment intact & withholds gravestone during the 4-tick collapse, blocks all mutations while dead, and finalizes atomically at deathTick', () => {
    const { p, sent } = connectTestPlayer(world, db, 'death_timing_pvm');

    // Place hero outside Lumbridge Castle with full Rune gear + inventory loot
    p.plane = 0;
    p.x = 450;
    p.z = 824;
    p.equipment = {
      head: { itemId: 'rune_full_helm', qty: 1 },
      body: { itemId: 'rune_platebody', qty: 1 },
      legs: { itemId: 'rune_platelegs', qty: 1 },
      weapon: { itemId: 'rune_scimitar', qty: 1 },
      shield: { itemId: 'rune_kiteshield', qty: 1 },
      cape: { itemId: 'red_cape', qty: 1 },
    };
    world.giveItem(p, 'lobster', 3);
    world.giveItem(p, 'coins', 5000);
    sent.length = 0;

    // Tick T: lethal death starts!
    const deathStartTick = world.tick;
    world.handlePlayerDeath(p, null);

    // Stage 1 invariants at tick T:
    expect(p.dead).toBe(true);
    expect(p.animId).toBe('death');
    expect(p.currentHp).toBe(0);
    expect(p.deathTick).toBe(deathStartTick + 4);
    expect(hasPendingPlayerDeath(p.id)).toBe(true);

    // Equipment MUST stay 100% intact during the collapse animation (never stripped naked mid-stagger!)
    expect(p.equipment.head?.itemId).toBe('rune_full_helm');
    expect(p.equipment.body?.itemId).toBe('rune_platebody');
    expect(p.equipment.weapon?.itemId).toBe('rune_scimitar');
    expect(p.equipment.shield?.itemId).toBe('rune_kiteshield');
    expect(p.equipment.cape?.itemId).toBe('red_cape');

    // Gravestone MUST NOT spawn yet at tick T!
    expect(p.activeGravestone).toBeNull();
    expect(db.gravestones.size).toBe(0);

    // Ticks T+1, T+2, T+3: try EVERY anti-dupe / evasion action while dead -> ALL MUST BE BLOCKED!
    for (let offset = 1; offset <= 3; offset++) {
      const groundBefore = world.groundItems.size;
      world.enqueuePlayerMessage(p.id, { t: 'inv_use', slot: 0, action: 'Drop' });
      world.enqueuePlayerMessage(p.id, { t: 'equip_remove', equipSlot: 'weapon' });
      world.enqueuePlayerMessage(p.id, { t: 'inv_swap', fromSlot: 0, toSlot: 5 });
      world.enqueuePlayerMessage(p.id, { t: 'walk', x: 455, z: 824 });
      world.enqueuePlayerMessage(p.id, { t: 'toggle_prayer', prayerId: 'protect_item' });
      world.stepTick();

      expect(world.tick).toBe(deathStartTick + offset);
      expect(p.dead).toBe(true);
      expect(p.animId).toBe('death');
      expect(p.x).toBe(450);
      expect(p.z).toBe(824);
      expect(world.groundItems.size).toBe(groundBefore);
      expect(p.equipment.weapon?.itemId).toBe('rune_scimitar');
      expect(p.equipment.body?.itemId).toBe('rune_platebody');
      expect(p.activeGravestone).toBeNull();
      expect(db.gravestones.size).toBe(0);
    }

    // Tick T+4 (deathTick): body vanishes, teleports to Lumbridge, AND gravestone spawns atomically!
    world.stepTick();
    expect(world.tick).toBe(deathStartTick + 4);
    expect(p.dead).toBe(false);
    expect(p.animId).toBe('idle');
    expect(hasPendingPlayerDeath(p.id)).toBe(false);
    expect(p.x).toBe(LUMBRIDGE_SPAWN.x);
    expect(p.z).toBe(LUMBRIDGE_SPAWN.z);
    expect(p.currentHp).toBe(p.skills.hitpoints.level);

    // Equipment stripped on respawn; top 3 most valuable items kept in inventory
    expect(Object.keys(p.equipment).length).toBe(0);
    const keptCount = p.inventory.filter(Boolean).length;
    expect(keptCount).toBe(3);

    // 3D Gravestone spawned on the exact death tile (450, 824) and persisted to DB!
    expect(p.activeGravestone).not.toBeNull();
    expect(p.activeGravestone?.x).toBe(450);
    expect(p.activeGravestone?.z).toBe(824);
    expect(p.activeGravestone?.items.length).toBeGreaterThan(0);
    expect(db.gravestones.has(p.accountId)).toBe(true);
    expect(
      sent.some(
        (m) => m.t === 'gravestone_sync' && m.gravestone !== null
      )
    ).toBe(true);
  });

  it('finalizes gravestone & strips lost gear immediately if player disconnects mid-collapse (zero dupe/evasion)', () => {
    const { p, acc } = connectTestPlayer(world, db, 'death_disconnect_mid');

    p.plane = 0;
    p.x = 452;
    p.z = 824;
    p.equipment = {
      head: { itemId: 'rune_full_helm', qty: 1 },
      body: { itemId: 'rune_platebody', qty: 1 },
      legs: { itemId: 'rune_platelegs', qty: 1 },
      weapon: { itemId: 'rune_scimitar', qty: 1 },
      shield: { itemId: 'rune_kiteshield', qty: 1 },
    };
    world.giveItem(p, 'lobster', 2);

    world.handlePlayerDeath(p, null);
    world.stepTick(); // tick T+1 (mid-collapse, 3 ticks before deathTick)
    expect(p.dead).toBe(true);
    expect(p.activeGravestone).toBeNull();
    expect(db.gravestones.has(acc.id)).toBe(false);

    // Force disconnect mid-collapse (e.g., tab close / dual-login kick)!
    world.disconnectPlayer(p.id);

    // Pending death MUST be finalized atomically before saving!
    expect(hasPendingPlayerDeath(p.id)).toBe(false);
    expect(db.gravestones.has(acc.id)).toBe(true);
    const savedGs = db.gravestones.get(acc.id)!;
    expect(savedGs.x).toBe(452);
    expect(savedGs.z).toBe(824);

    // Saved player state MUST be alive at Lumbridge with only 3 kept items and empty equipment!
    const savedRec = db.records.get(acc.id)!;
    expect(savedRec.x).toBe(LUMBRIDGE_SPAWN.x);
    expect(savedRec.z).toBe(LUMBRIDGE_SPAWN.z);
    expect(savedRec.currentHp).toBeGreaterThan(0);
    expect(Object.keys(savedRec.equipment).length).toBe(0);
    expect(savedRec.inventory.filter(Boolean).length).toBe(3);
  });

  it('honors tick-0 Wilderness PvP skull + Protect Item snapshot and drops PK loot at deathTick (not tick 0)', () => {
    const { p: victim } = connectTestPlayer(world, db, 'death_wildy_victim');
    const { p: killer } = connectTestPlayer(world, db, 'death_wildy_killer');

    // Deep Wilderness tile (verify wildernessLevel > 0)
    const wildyX = 440;
    const wildyZ = 200;
    expect(getWildernessLevel(wildyX, wildyZ, 0 as Plane)).toBeGreaterThan(0);

    victim.plane = 0;
    victim.x = wildyX;
    victim.z = wildyZ;
    killer.plane = 0;
    killer.x = wildyX + 1;
    killer.z = wildyZ;

    // Victim is skulled AND has Protect Item active at tick 0
    victim.skullUntilTick = world.tick + 500;
    victim.activePrayers = ['protect_item'];
    victim.equipment = {
      weapon: { itemId: 'abyssal_whip', qty: 1 }, // highest value (kept by Protect Item!)
      body: { itemId: 'rune_platebody', qty: 1 },
      legs: { itemId: 'rune_platelegs', qty: 1 },
    };
    world.giveItem(victim, 'lobster', 2);

    const groundCountBefore = world.groundItems.size;
    world.handlePlayerDeath(victim, killer.id);

    // During ticks T..T+3: prayers turned off, equipment intact, ZERO PK loot dropped yet!
    expect(victim.dead).toBe(true);
    expect(victim.equipment.weapon?.itemId).toBe('abyssal_whip');
    expect(world.groundItems.size).toBe(groundCountBefore);

    for (let i = 0; i < 3; i++) {
      world.stepTick();
      expect(victim.dead).toBe(true);
      expect(world.groundItems.size).toBe(groundCountBefore);
    }

    // Tick T+4: PK loot drops on Wilderness death tile for killer, victim keeps ONLY 1 item (abyssal_whip)!
    world.stepTick();
    expect(victim.dead).toBe(false);
    expect(victim.x).toBe(LUMBRIDGE_SPAWN.x);
    expect(victim.z).toBe(LUMBRIDGE_SPAWN.z);
    expect(victim.activeGravestone).toBeNull();
    expect(world.countItem(victim, 'abyssal_whip')).toBe(1);
    expect(victim.inventory.filter(Boolean).length).toBe(1);

    const droppedForKiller = Array.from(world.groundItems.values()).filter(
      (g) => g.x === wildyX && g.z === wildyZ && g.ownerPlayerId === killer.id
    );
    const droppedIds = droppedForKiller.map((g) => g.itemId);
    expect(droppedIds).toContain('bones');
    expect(droppedIds).toContain('rune_platebody');
    expect(droppedIds).toContain('rune_platelegs');
    expect(droppedIds).toContain('lobster');
    expect(droppedIds).not.toContain('abyssal_whip');
  });

  it('keeps all equipment & inventory in safe areas (Tutorial Island) with zero gravestone', () => {
    const { p } = connectTestPlayer(world, db, 'death_safe_area');

    p.tutorialStep = 14;
    p.plane = 0;
    p.x = 735;
    p.z = 980;
    p.equipment = {
      weapon: { itemId: 'bronze_sword', qty: 1 },
      shield: { itemId: 'wooden_shield', qty: 1 },
    };
    world.giveItem(p, 'shrimps', 2);

    world.handlePlayerDeath(p, null);
    for (let i = 0; i < 4; i++) world.stepTick();

    expect(p.dead).toBe(false);
    expect(p.activeGravestone).toBeNull();
    expect(p.equipment.weapon?.itemId).toBe('bronze_sword');
    expect(p.equipment.shield?.itemId).toBe('wooden_shield');
    expect(world.countItem(p, 'shrimps')).toBe(2);
  });

  it('keeps killed temporary/quest NPCs broadcast in AOI with dead=true for all 4 collapse ticks before despawning (#W21-4 Defect #1)', () => {
    const { p, binaryFrames } = connectTestPlayer(world, db, 'temp_npc_death_aoi');
    p.plane = 0;
    p.x = 450;
    p.z = 824;
    world.teleportPlayer(p, 0, 450, 824);

    // Spawn a temporary quest-style NPC (archetype respawnTicks >= 20, temporary = true) right beside the player
    const tempNpc = world.spawnNpc('count_draynor', 0, 451, 824, { temporary: true });
    expect(tempNpc).not.toBeNull();
    const npcId = tempNpc!.id;
    expect(tempNpc!.temporary).toBe(true);
    expect(tempNpc!.archetype.respawnTicks).toBeGreaterThan(4);

    // Kill the temporary NPC (mirrors combat/npcAI kill flow: dead=true, anim='death', respawnAtTick = tick + 4)
    const killTick = world.tick;
    tempNpc!.dead = true;
    tempNpc!.hp = 0;
    world.playNpcAnim(tempNpc!, 'death', 3);
    world.systems.onNpcKilled(world, p, tempNpc!);
    expect(tempNpc!.respawnAtTick).toBe(killTick + 4);

    // Ticks killTick+1, killTick+2, killTick+3 (tick < respawnAtTick): MUST stay broadcast in S2C_SECTOR_TICK with dead=true!
    for (let step = 1; step <= 3; step++) {
      binaryFrames.length = 0;
      world.stepTick();
      expect(world.tick).toBe(killTick + step);
      expect(world.npcs.has(npcId)).toBe(true);
      const sectorFrames = binaryFrames
        .filter((buf) => buf.length >= 3 && buf[2] === BINARY_SECTOR_TICK_VERSION)
        .map((buf) => decodeSectorTickBinary(buf));
      expect(sectorFrames.length).toBeGreaterThan(0);
      const broadcastNpc = sectorFrames.flatMap((f) => f.npcs).find((n) => n.id === npcId);
      expect(broadcastNpc).toBeDefined();
      expect(broadcastNpc?.dead).toBe(true);
    }

    // Tick killTick+4 (tick >= respawnAtTick): temporary NPC cleanly despawns and leaves AOI!
    binaryFrames.length = 0;
    world.stepTick();
    expect(world.tick).toBe(killTick + 4);
    expect(world.npcs.has(npcId)).toBe(false);
    const afterFrames = binaryFrames
      .filter((buf) => buf.length >= 3 && buf[2] === BINARY_SECTOR_TICK_VERSION)
      .map((buf) => decodeSectorTickBinary(buf));
    const stillPresent = afterFrames.flatMap((f) => f.npcs).find((n) => n.id === npcId);
    expect(stillPresent).toBeUndefined();
  });
});
