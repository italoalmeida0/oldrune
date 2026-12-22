import { describe, expect, it } from 'vitest';
import {
  ANIM_IDS,
  DEFAULT_APPEARANCE,
  ITEMS_BY_ID,
  MAX_QUEST_POINTS,
  PRAYERS,
  QUESTS,
  SHOPS,
  SKILL_IDS,
  SPELLS,
  buildWorldMap,
  decodePlayerMetaBinary,
  decodeSectorTickBinary,
  decodeSelfTickBinary,
  decodeTickBinary,
  encodePlayerMetaBinary,
  encodeSectorTickBinary,
  encodeSelfTickBinary,
  encodeTickBinary,
  getWaterSurfaceY,
  packAppearance,
  unpackAppearance,
  type PlayerMetaEntry,
  type SectorTickFrame,
  type SelfTickFrame,
  type TickFrame,
} from '../shared/index.js';
import {
  base32Decode,
  base32Encode,
  buildOtpAuthUri,
  consumeBackupCode,
  generateBackupCodes,
  generateTotpForStep,
  generateTotpSecret,
  verifyTotpCode,
} from '../server/totp.js';
import {
  calcBuyPrice,
  calcSellPrice,
  initShops,
} from '../server/systems/shops.js';
import type { ShopRuntimeState, WorldHost } from '../server/types.js';

describe('Binary Protocol v2/v3/v4/v5 & Zero-Byte isAdmin Round-Trip', () => {
  it('round-trips appearance bitpacking losslessly', () => {
    const sample = {
      ...DEFAULT_APPEARANCE,
      gender: 1 as const,
      hairStyle: 5,
      beardStyle: 2,
      hairColor: 4,
      torsoColor: 6,
      legsColor: 3,
      feetColor: 1,
      skinColor: 2,
    };
    expect(unpackAppearance(packAppearance(sample))).toEqual(sample);
  });

  it('round-trips v2 S2C_TICK preserving self/remote isAdmin & Home Teleport anim IDs', () => {
    const frame: TickFrame = {
      tick: 1234,
      tickDurationMs: 1.4,
      onlineCount: 42,
      selfId: 7,
      self: {
        plane: 0,
        hp: 99,
        maxHp: 99,
        prayer: 43,
        maxPrayer: 43,
        runEnergy: 9500,
        specEnergy: 100,
        runEnabled: true,
        specArmed: false,
        inCombat: false,
        stunned: false,
        skulled: false,
        multiCombat: false,
        wildernessLevel: 0,
        isAdmin: true,
      },
      players: [
        {
          id: 7,
          name: 'Founder',
          plane: 0,
          prevX: 450,
          prevZ: 825,
          midX: 450,
          midZ: 825,
          x: 450,
          z: 825,
          ran: false,
          facing: 2,
          animId: 'home_tp_draw',
          animSeq: 3,
          combatLevel: 126,
          hp: 99,
          maxHp: 99,
          inCombat: false,
          stunned: false,
          dead: false,
          overheadPrayer: 0,
          appearance: DEFAULT_APPEARANCE,
          visibleEquip: {
            head: ITEMS_BY_ID.rune_full_helm.numericId,
            cape: ITEMS_BY_ID.attack_cape.numericId,
            neck: ITEMS_BY_ID.amulet_of_fury.numericId,
            weapon: ITEMS_BY_ID.abyssal_whip.numericId,
            body: ITEMS_BY_ID.rune_platebody.numericId,
            shield: ITEMS_BY_ID.dragon_defender.numericId,
            legs: ITEMS_BY_ID.bandos_tassets.numericId,
            hands: ITEMS_BY_ID.black_dhide_vambs.numericId,
            feet: ITEMS_BY_ID.fancy_boots.numericId,
          },
          metaVersion: 1,
          skulled: false,
          isAdmin: true,
        },
        {
          id: 8,
          name: 'Adventurer',
          plane: 0,
          prevX: 451,
          prevZ: 825,
          midX: 451,
          midZ: 825,
          x: 452,
          z: 825,
          ran: false,
          facing: 6,
          animId: 'home_tp_rise',
          animSeq: 1,
          combatLevel: 3,
          hp: 10,
          maxHp: 10,
          inCombat: false,
          stunned: false,
          dead: false,
          overheadPrayer: 0,
          appearance: DEFAULT_APPEARANCE,
          visibleEquip: {},
          metaVersion: 1,
          skulled: true,
          isAdmin: false,
        },
      ],
      npcs: [],
      groundItems: [],
      objectDeltas: [],
      hitsplats: [],
      projectiles: [],
      overheadChats: [],
      xpDrops: [],
    };

    const decoded = decodeTickBinary(encodeTickBinary(frame));
    expect(decoded.tick).toBe(1234);
    expect(decoded.self.isAdmin).toBe(true);
    expect(decoded.players).toHaveLength(2);
    expect(decoded.players[0].isAdmin).toBe(true);
    expect(decoded.players[0].animId).toBe('home_tp_draw');
    expect(decoded.players[0].visibleEquip).toEqual({
      head: ITEMS_BY_ID.rune_full_helm.numericId,
      cape: ITEMS_BY_ID.attack_cape.numericId,
      neck: ITEMS_BY_ID.amulet_of_fury.numericId,
      weapon: ITEMS_BY_ID.abyssal_whip.numericId,
      body: ITEMS_BY_ID.rune_platebody.numericId,
      shield: ITEMS_BY_ID.dragon_defender.numericId,
      legs: ITEMS_BY_ID.bandos_tassets.numericId,
      hands: ITEMS_BY_ID.black_dhide_vambs.numericId,
      feet: ITEMS_BY_ID.fancy_boots.numericId,
    });
    expect(decoded.players[1].isAdmin).toBe(false);
    expect(decoded.players[1].skulled).toBe(true);
    expect(decoded.players[1].animId).toBe('home_tp_rise');
    expect(decoded.players[1].visibleEquip).toEqual({});
  });

  it('round-trips v3 S2C_SECTOR_TICK, v4 S2C_SELF_TICK, and v5 S2C_PLAYER_META with isAdmin', () => {
    const sector: SectorTickFrame = {
      tick: 500,
      sectorKey: 1,
      players: [
        {
          id: 10,
          plane: 1,
          prevX: 450,
          prevZ: 820,
          midX: 450,
          midZ: 820,
          x: 450,
          z: 821,
          ran: false,
          facing: 0,
          animId: 'home_tp_read',
          animSeq: 2,
          combatLevel: 85,
          hp: 70,
          maxHp: 75,
          inCombat: false,
          stunned: false,
          dead: false,
          overheadPrayer: 0,
          metaVersion: 4,
          skulled: false,
          isAdmin: true,
        },
        {
          id: 11,
          plane: 0,
          prevX: 451,
          prevZ: 820,
          midX: 451,
          midZ: 820,
          x: 451,
          z: 820,
          ran: false,
          facing: 4,
          animId: 'idle',
          animSeq: 0,
          combatLevel: 3,
          hp: 10,
          maxHp: 10,
          inCombat: false,
          stunned: false,
          dead: false,
          overheadPrayer: 0,
          metaVersion: 1,
          skulled: false,
          isAdmin: false,
        },
      ],
      npcs: [],
      groundItems: [],
      objectDeltas: [],
      hitsplats: [],
      projectiles: [],
      overheadChats: [],
    };
    const decSector = decodeSectorTickBinary(encodeSectorTickBinary(sector));
    expect(decSector.players[0].isAdmin).toBe(true);
    expect(decSector.players[0].animId).toBe('home_tp_read');
    expect(decSector.players[1].isAdmin).toBe(false);

    const selfTick: SelfTickFrame = {
      tick: 500,
      tickDurationMs: 0.4,
      onlineCount: 12,
      selfId: 10,
      self: {
        plane: 1,
        hp: 70,
        maxHp: 75,
        prayer: 40,
        maxPrayer: 40,
        runEnergy: 10000,
        specEnergy: 100,
        runEnabled: true,
        specArmed: false,
        inCombat: false,
        stunned: false,
        skulled: false,
        multiCombat: false,
        wildernessLevel: 0,
        isAdmin: true,
      },
      prevX: 450,
      prevZ: 820,
      midX: 450,
      midZ: 820,
      x: 450,
      z: 821,
      ran: false,
      facing: 0,
      animId: 'home_tp_read',
      animSeq: 2,
      combatLevel: 85,
      dead: false,
      overheadPrayer: 0,
      metaVersion: 4,
      privateGroundItems: [],
      selfHitsplats: [],
      xpDrops: [],
    };
    const decSelf = decodeSelfTickBinary(encodeSelfTickBinary(selfTick));
    expect(decSelf.self.isAdmin).toBe(true);
    expect(decSelf.animId).toBe('home_tp_read');

    const metaEntries: PlayerMetaEntry[] = [
      {
        id: 10,
        name: 'Founder',
        appearance: DEFAULT_APPEARANCE,
        visibleEquip: {
          head: ITEMS_BY_ID.shaman_mask.numericId,
          cape: ITEMS_BY_ID.magic_cape.numericId,
          neck: ITEMS_BY_ID.holy_symbol.numericId,
          weapon: ITEMS_BY_ID.staff_of_fire.numericId,
          body: ITEMS_BY_ID.mystic_robe_top.numericId,
          shield: ITEMS_BY_ID.chronicle.numericId,
          legs: ITEMS_BY_ID.mystic_robe_bottom.numericId,
          hands: ITEMS_BY_ID.mystic_gloves.numericId,
          feet: ITEMS_BY_ID.fighting_boots.numericId,
        },
        metaVersion: 4,
        isAdmin: true,
      },
      {
        id: 11,
        name: 'PlayerTwo',
        appearance: DEFAULT_APPEARANCE,
        visibleEquip: {},
        metaVersion: 1,
        isAdmin: false,
      },
    ];
    const decMeta = decodePlayerMetaBinary(encodePlayerMetaBinary(metaEntries));
    expect(decMeta[0].name).toBe('Founder');
    expect(decMeta[0].isAdmin).toBe(true);
    expect(decMeta[0].visibleEquip).toEqual({
      head: ITEMS_BY_ID.shaman_mask.numericId,
      cape: ITEMS_BY_ID.magic_cape.numericId,
      neck: ITEMS_BY_ID.holy_symbol.numericId,
      weapon: ITEMS_BY_ID.staff_of_fire.numericId,
      body: ITEMS_BY_ID.mystic_robe_top.numericId,
      shield: ITEMS_BY_ID.chronicle.numericId,
      legs: ITEMS_BY_ID.mystic_robe_bottom.numericId,
      hands: ITEMS_BY_ID.mystic_gloves.numericId,
      feet: ITEMS_BY_ID.fighting_boots.numericId,
    });
    expect(decMeta[1].name).toBe('PlayerTwo');
    expect(decMeta[1].isAdmin).toBe(false);
    expect(decMeta[1].visibleEquip).toEqual({});
  });
});

describe('RFC 6238 TOTP 2FA & Backup Recovery Codes', () => {
  it('encodes and decodes Base32 cleanly and matches RFC 6238 SHA-1 test vectors', () => {
    const raw = new Uint8Array([0x31, 0x32, 0x33, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x30]);
    const b32 = base32Encode(raw);
    expect(Array.from(base32Decode(b32))).toEqual(Array.from(raw));

    // RFC 6238 Appendix B SHA-1 secret "12345678901234567890" -> GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ
    const rfcSecret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
    // At t = 59s (step = 1), 8-digit vector is 94287082 -> 6-digit TOTP is 287082
    expect(generateTotpForStep(rfcSecret, 1)).toBe('287082');
    // At t = 1111111109s (step = 37037036), 8-digit vector is 07081804 -> 6-digit TOTP is 081804
    expect(generateTotpForStep(rfcSecret, 37037036)).toBe('081804');
  });

  it('verifies codes within ±1 step skew, rejects wrong codes, builds Open OldRune URI, and consumes backup codes once', () => {
    const secret = generateTotpSecret();
    const nowMs = 1_760_000_000_000;
    const step = Math.floor(nowMs / 30_000);
    const currentCode = generateTotpForStep(secret, step);
    const prevCode = generateTotpForStep(secret, step - 1);
    const farOldCode = generateTotpForStep(secret, step - 5);

    expect(verifyTotpCode(secret, currentCode, 1, nowMs)).toBe(step);
    expect(verifyTotpCode(secret, prevCode, 1, nowMs)).toBe(step - 1);
    expect(verifyTotpCode(secret, farOldCode, 1, nowMs)).toBeNull();
    expect(verifyTotpCode(secret, 'not-a-code', 1, nowMs)).toBeNull();

    const uri = buildOtpAuthUri('Founder', secret);
    expect(uri).toContain('otpauth://totp/Open%20OldRune:Founder');
    expect(uri).toContain('issuer=Open%20OldRune');
    expect(uri).toContain(`secret=${secret}`);

    const { plain, hashes } = generateBackupCodes(8);
    expect(plain).toHaveLength(8);
    expect(hashes).toHaveLength(8);

    const firstUse = consumeBackupCode(hashes, plain[0]);
    expect(firstUse.matched).toBe(true);
    expect(firstUse.remainingHashes).toHaveLength(7);

    const replay = consumeBackupCode(firstUse.remainingHashes, plain[0]);
    expect(replay.matched).toBe(false);
    expect(replay.remainingHashes).toHaveLength(7);
  });
});

describe('Authoritative Content Registries & WorldMap Integrity', () => {
  it('exposes complete items, quests, skills, shops, spells, prayers, and 47 Home Teleport anim IDs', () => {
    expect(Object.keys(ITEMS_BY_ID).length).toBe(854);
    expect(Object.keys(QUESTS).length).toBe(25);
    expect(MAX_QUEST_POINTS).toBe(52);
    expect(Object.keys(SHOPS).length).toBe(62);
    expect(SKILL_IDS.length).toBe(23);
    expect(Object.keys(SPELLS).length).toBe(32);
    expect(Object.keys(PRAYERS).length).toBe(21);
    expect(ANIM_IDS.length).toBe(47);
    expect(ANIM_IDS[44]).toBe('home_tp_draw');
    expect(ANIM_IDS[45]).toBe('home_tp_read');
    expect(ANIM_IDS[46]).toBe('home_tp_rise');
  });

  it('builds a valid 1024x1024x3 world with 253 flat buildings and valid water surface heights', () => {
    const map = buildWorldMap();
    expect(map.size).toBe(1024);
    expect(map.planes).toBe(3);
    expect(map.buildings.length).toBe(253);
    expect(map.objects.length).toBeGreaterThan(10_000);
    // Custom elevated water surfaces & default sea level are finite numbers
    expect(Number.isFinite(getWaterSurfaceY(map, 471, 810))).toBe(true);
  });
});

describe('Shop Economy Zero-Arbitrage Invariant (All 62 Shops x 854 Items)', () => {
  it('guarantees zero same-shop or cross-shop infinite gold loops across all 62 shops', () => {
    const shopsMap = new Map<string, ShopRuntimeState>();
    const fakeWorld = {
      tick: 1,
      shops: shopsMap,
      npcs: new Map(),
      players: new Map(),
    } as unknown as WorldHost;

    initShops(fakeWorld);
    expect(shopsMap.size).toBe(62);

    // 1. Collect the minimum purchase price of every item sold by ANY shop (base stock & overstock floor)
    const globalMinBuy = new Map<string, { price: number; shopId: string }>();
    for (const shopDef of Object.values(SHOPS)) {
      const runtime = shopsMap.get(shopDef.id)!;
      for (const entry of shopDef.stock) {
        const def = ITEMS_BY_ID[entry.itemId];
        if (!def) continue;
        const baseBuy = calcBuyPrice(shopDef, runtime, def, entry.qty);
        const overstockBuy = calcBuyPrice(shopDef, runtime, def, entry.qty * 3);
        const minBuy = Math.min(baseBuy, overstockBuy);
        const prev = globalMinBuy.get(entry.itemId);
        if (!prev || minBuy < prev.price) {
          globalMinBuy.set(entry.itemId, { price: minBuy, shopId: shopDef.id });
        }
      }
    }

    // 2. Verify NO shop (general store or specialty shop) will buy ANY stocked item for >= globalMinBuy
    const profitLoops: string[] = [];
    let checkedPairs = 0;
    for (const shopDef of Object.values(SHOPS)) {
      const runtime = shopsMap.get(shopDef.id)!;
      for (const [itemId, buyInfo] of globalMinBuy.entries()) {
        const def = ITEMS_BY_ID[itemId];
        if (!def || !def.tradeable || def.id === 'coins') continue;
        if (!shopDef.isGeneralStore && !runtime.baseStock.has(itemId)) continue;

        checkedPairs++;
        const sellPrice = calcSellPrice(shopDef, runtime, def);
        if (sellPrice >= buyInfo.price) {
          profitLoops.push(
            `${itemId}: buy@${buyInfo.shopId}=${buyInfo.price}gp -> sell@${shopDef.id}=${sellPrice}gp`
          );
        }
      }
    }

    expect(checkedPairs).toBeGreaterThan(500);
    expect(profitLoops).toEqual([]);
  });
});
