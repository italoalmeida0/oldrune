// Compact Binary S2C_TICK Codec v2 (Uint16 512x512 coordinates, < 9.5KB / < 1.5ms for 250 players!)
// & Full Typed C2S / S2C WebSocket Protocol

import {
  ANIM_TO_INDEX,
  AnimId,
  BankTabState,
  ClimbChoicePrompt,
  CombatStyle,
  DEFAULT_APPEARANCE,
  DeathOfficeSummary,
  DialogueState,
  EquipmentMap,
  EquipmentSlot,
  GeOfferSide,
  GeOfferState,
  GravestoneSummary,
  GroundItemState,
  HintArrowState,
  HitsplatEvent,
  HitsplatType,
  HudTabId,
  ItemStack,
  MAX_SECTOR_GROUND,
  MAX_SECTOR_HITSPLATS,
  MAX_SECTOR_NPCS,
  MAX_SECTOR_OVERHEADS,
  MAX_SECTOR_PLAYERS,
  MAX_SECTOR_PROJECTILES,
  MakeXPrompt,
  NpcPublicState,
  ObjectDeltaEvent,
  ObjectDeltaStateCode,
  OverheadChat,
  Plane,
  PlayerAppearance,
  PlayerPublicState,
  ProjectileEvent,
  ProjectileKindCode,
  ShopViewState,
  TradeScreenState,
  TutorialStep,
  VISIBLE_EQUIP_SLOTS,
  XpDropEvent,
  animIdFromIndex,
} from './types.js';
import { PlayerSkills, SkillId } from './skills.js';
import { PrayerId } from './prayers.js';
import { SpellId } from './spells.js';
import { QuestId } from './quests.js';
import { getItemByNumericId } from './items.js';
import { getNpcArchetypeByIndex } from './npcs.js';

export const BINARY_TICK_MAGIC = 0x4f53; // 'OS'
export const BINARY_TICK_VERSION = 2; // v2: Legacy full per-viewer tick frame (preserved for compat)
export const BINARY_SECTOR_TICK_VERSION = 3; // v3: Shared zero-copy per-sector broadcast (Bun server.publish!)
export const BINARY_SELF_TICK_VERSION = 4; // v4: Tiny ~44B personal self tick frame
export const BINARY_PLAYER_META_VERSION = 5; // v5: Compact ~24B/player appearance+equip+name slab batch
export const COORD_NONE_U16 = 0xffff;

// === Compact Appearance Packing (26 bits -> 1 uint32) ===
export function packAppearance(a: PlayerAppearance): number {
  return (
    ((a.gender & 0x1) << 0) |
    ((a.hairStyle & 0x7) << 1) |
    ((a.beardStyle & 0x3) << 4) |
    ((a.torsoStyle & 0x3) << 6) |
    ((a.legsStyle & 0x3) << 8) |
    ((a.skinColor & 0x7) << 10) |
    ((a.hairColor & 0xf) << 13) |
    ((a.torsoColor & 0x7) << 17) |
    ((a.legsColor & 0x7) << 20) |
    ((a.feetColor & 0x7) << 23)
  ) >>> 0;
}

export function unpackAppearance(bits: number): PlayerAppearance {
  return {
    gender: ((bits >>> 0) & 0x1) as 0 | 1,
    hairStyle: (bits >>> 1) & 0x7,
    beardStyle: (bits >>> 4) & 0x3,
    torsoStyle: (bits >>> 6) & 0x3,
    legsStyle: (bits >>> 8) & 0x3,
    skinColor: (bits >>> 10) & 0x7,
    hairColor: (bits >>> 13) & 0xf,
    torsoColor: (bits >>> 17) & 0x7,
    legsColor: (bits >>> 20) & 0x7,
    feetColor: (bits >>> 23) & 0x7,
  };
}

// === Binary S2C_TICK Frame Structure ===
export interface SelfVitalsDelta {
  plane: Plane;
  hp: number;
  maxHp: number;
  prayer: number;
  maxPrayer: number;
  runEnergy: number; // 0..10000
  specEnergy: number; // 0..100
  runEnabled: boolean;
  specArmed: boolean;
  inCombat: boolean;
  stunned: boolean;
  wildernessLevel?: number; // 0 = safe, 1..56 = Wilderness depth
  skulled?: boolean;
  multiCombat?: boolean;
  isAdmin?: boolean;
  spectator?: boolean;
  flyY?: number;
  flySpeed?: number;
  frozen?: boolean;
}

export type TickFrameSource = 'full' | 'self' | 'sector';

export interface TickFrame {
  tick: number;
  /** Origin of split v3/v4 frames so CharacterRenderer/NpcRenderer/Minimap never double-reset tickStartMs! */
  source?: TickFrameSource;
  tickDurationMs: number;
  onlineCount: number;
  selfId: number;
  self: SelfVitalsDelta;
  players: PlayerPublicState[];
  npcs: NpcPublicState[];
  groundItems: GroundItemState[];
  objectDeltas: ObjectDeltaEvent[];
  hitsplats: HitsplatEvent[];
  projectiles: ProjectileEvent[];
  overheadChats: OverheadChat[];
  xpDrops: XpDropEvent[];
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

// Reusable scratch buffer to avoid GC churn across 250 player broadcasts per tick
let scratchBuf = new Uint8Array(65536);

function ensureScratchCapacity(needed: number): Uint8Array {
  if (needed > scratchBuf.byteLength) {
    let next = scratchBuf.byteLength * 2;
    while (next < needed) next *= 2;
    const grown = new Uint8Array(next);
    grown.set(scratchBuf);
    scratchBuf = grown;
  }
  return scratchBuf;
}

export function getBinaryFrameVersion(buf: ArrayBuffer | Uint8Array): number {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (bytes.byteLength < 3) return 0;
  if (((bytes[0] << 8) | bytes[1]) !== BINARY_TICK_MAGIC) return 0;
  return bytes[2];
}

export function isBinaryTickFrame(buf: ArrayBuffer | Uint8Array): boolean {
  const ver = getBinaryFrameVersion(buf);
  return (
    ver === BINARY_TICK_VERSION ||
    ver === BINARY_SECTOR_TICK_VERSION ||
    ver === BINARY_SELF_TICK_VERSION ||
    ver === BINARY_PLAYER_META_VERSION
  );
}

/**
 * Encodes a complete server tick frame into a compact binary Uint8Array (Uint16 512x512 coordinates!).
 * Uses compact Int8 signed step deltas for prev/mid relative to curr (x, z) when within ±2 tiles (or full Uint16 on teleports),
 * keeping 250 full-meta players well under 9.5 KB and < 1ms encode+decode!
 */
export function encodeTickBinary(frame: TickFrame): Uint8Array {
  const estimatedBytes =
    64 +
    frame.players.length * 80 +
    frame.npcs.length * 22 +
    frame.groundItems.length * 18 +
    frame.objectDeltas.length * 10 +
    frame.hitsplats.length * 8 +
    frame.projectiles.length * 12 +
    frame.overheadChats.length * 96 +
    frame.xpDrops.length * 6;

  const buf = ensureScratchCapacity(estimatedBytes);
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let off = 0;

  // Header (15 bytes)
  view.setUint16(off, BINARY_TICK_MAGIC, false); off += 2;
  view.setUint8(off, BINARY_TICK_VERSION); off += 1;
  view.setUint32(off, frame.tick >>> 0, true); off += 4;
  view.setUint16(off, Math.min(65535, Math.round(frame.tickDurationMs * 10)), true); off += 2;
  view.setUint16(off, Math.min(65535, frame.onlineCount), true); off += 2;
  view.setUint32(off, frame.selfId >>> 0, true); off += 4;

  // Self Vitals (14 bytes)
  view.setUint8(off, frame.self.plane & 0x3); off += 1;
  view.setUint16(off, frame.self.hp & 0xffff, true); off += 2;
  view.setUint16(off, frame.self.maxHp & 0xffff, true); off += 2;
  view.setUint16(off, frame.self.prayer & 0xffff, true); off += 2;
  view.setUint16(off, frame.self.maxPrayer & 0xffff, true); off += 2;
  view.setUint16(off, Math.max(0, Math.min(10000, frame.self.runEnergy)), true); off += 2;
  view.setUint8(off, Math.max(0, Math.min(100, frame.self.specEnergy))); off += 1;
  const selfFlags =
    (frame.self.runEnabled ? 1 : 0) |
    (frame.self.specArmed ? 2 : 0) |
    (frame.self.inCombat ? 4 : 0) |
    (frame.self.stunned ? 8 : 0) |
    (frame.self.skulled ? 16 : 0) |
    (frame.self.multiCombat ? 32 : 0) |
    (frame.self.isAdmin ? 64 : 0) |
    (frame.self.spectator ? 128 : 0);
  view.setUint8(off, selfFlags); off += 1;
  view.setUint8(off, Math.max(0, Math.min(255, frame.self.wildernessLevel ?? 0))); off += 1;
  if (frame.self.spectator) {
    const flyYCentis = Math.max(0, Math.min(4500, Math.round((frame.self.flyY ?? 0) * 100)));
    const flySpeedClamped = Math.max(1, Math.min(5, Math.round(frame.self.flySpeed ?? 2)));
    view.setUint16(off, flyYCentis, true); off += 2;
    view.setUint8(off, flySpeedClamped); off += 1;
  }

  // Players (Uint16 x, z + compact signed Int8 prev/mid deltas!)
  view.setUint16(off, frame.players.length, true); off += 2;
  for (let i = 0; i < frame.players.length; i++) {
    const p = frame.players[i];
    const includeMeta = p.name.length > 0;
    const includeVitals = p.inCombat || p.hp < p.maxHp;
    const dPrevX = p.prevX - p.x;
    const dPrevZ = p.prevZ - p.z;
    const moved = dPrevX !== 0 || dPrevZ !== 0;
    const smallPrevDelta = Math.abs(dPrevX) <= 127 && Math.abs(dPrevZ) <= 127;

    view.setUint32(off, p.id >>> 0, true); off += 4;
    view.setUint8(
      off,
      (p.plane & 0x3) |
        (moved ? 0x04 : 0) |
        (moved && !smallPrevDelta ? 0x08 : 0) |
        (p.isAdmin ? 0x10 : 0) |
        (p.skulled ? 0x20 : 0)
    ); off += 1;
    view.setUint16(off, p.x & 0xffff, true); off += 2;
    view.setUint16(off, p.z & 0xffff, true); off += 2;
    if (moved) {
      if (smallPrevDelta) {
        view.setInt8(off, dPrevX); off += 1;
        view.setInt8(off, dPrevZ); off += 1;
      } else {
        view.setUint16(off, p.prevX & 0xffff, true); off += 2;
        view.setUint16(off, p.prevZ & 0xffff, true); off += 2;
      }
    }
    view.setUint8(off, p.facing & 0xff); off += 1;
    const animPacked = ((ANIM_TO_INDEX[p.animId] ?? 0) & 0x3f) | ((p.animSeq & 0x3) << 6);
    view.setUint8(off, animPacked); off += 1;
    view.setUint8(off, p.combatLevel & 0xff); off += 1;

    const flags =
      (p.ran ? 1 : 0) |
      (p.inCombat ? 2 : 0) |
      (p.stunned ? 4 : 0) |
      (p.dead ? 8 : 0) |
      ((p.overheadPrayer & 0x3) << 4) |
      (includeMeta ? 0x40 : 0) |
      (includeVitals ? 0x80 : 0);
    view.setUint8(off, flags); off += 1;

    if (p.ran) {
      view.setInt8(off, Math.max(-127, Math.min(127, p.midX - p.x))); off += 1;
      view.setInt8(off, Math.max(-127, Math.min(127, p.midZ - p.z))); off += 1;
    }
    if (includeVitals) {
      view.setUint8(off, Math.min(255, Math.max(0, p.hp))); off += 1;
      view.setUint8(off, Math.min(255, Math.max(1, p.maxHp))); off += 1;
    }

    let equipMask = 0;
    for (let s = 0; s < VISIBLE_EQUIP_SLOTS.length; s++) {
      const slot = VISIBLE_EQUIP_SLOTS[s];
      if ((p.visibleEquip[slot] ?? 0) > 0) equipMask |= 1 << s;
    }
    view.setUint16(off, equipMask & 0xffff, true); off += 2;
    for (let s = 0; s < VISIBLE_EQUIP_SLOTS.length; s++) {
      if (equipMask & (1 << s)) {
        const slot = VISIBLE_EQUIP_SLOTS[s];
        view.setUint16(off, (p.visibleEquip[slot] ?? 0) & 0xffff, true);
        off += 2;
      }
    }

    if (includeMeta) {
      view.setUint32(off, packAppearance(p.appearance), true); off += 4;
      const nameBytes = textEncoder.encode(p.name);
      const nLen = Math.min(32, nameBytes.byteLength);
      view.setUint8(off, nLen); off += 1;
      buf.set(nameBytes.subarray(0, nLen), off); off += nLen;
    }
  }

  // NPCs (Uint16 x, z + compact Int8 prevX/prevZ delta -> 17 bytes each!)
  view.setUint16(off, frame.npcs.length, true); off += 2;
  for (let i = 0; i < frame.npcs.length; i++) {
    const n = frame.npcs[i];
    view.setUint16(off, n.id & 0xffff, true); off += 2;
    view.setUint8(off, n.typeIndex & 0xff); off += 1;
    view.setUint8(off, n.plane & 0x3); off += 1;
    view.setUint16(off, n.x & 0xffff, true); off += 2;
    view.setUint16(off, n.z & 0xffff, true); off += 2;
    view.setInt8(off, Math.max(-127, Math.min(127, n.prevX - n.x))); off += 1;
    view.setInt8(off, Math.max(-127, Math.min(127, n.prevZ - n.z))); off += 1;
    view.setUint8(off, n.facing & 0xff); off += 1;
    view.setUint8(off, ANIM_TO_INDEX[n.animId] ?? 0); off += 1;
    view.setUint16(off, Math.max(0, n.hp) & 0xffff, true); off += 2;
    view.setUint16(off, Math.max(1, n.maxHp) & 0xffff, true); off += 2;
    const nFlags = (n.inCombat ? 1 : 0) | (n.sheared ? 2 : 0) | (n.dead ? 4 : 0);
    view.setUint8(off, nFlags); off += 1;
  }

  // Ground Items (Uint16 x, z -> 16 bytes each)
  view.setUint16(off, frame.groundItems.length, true); off += 2;
  for (let i = 0; i < frame.groundItems.length; i++) {
    const g = frame.groundItems[i];
    view.setUint32(off, g.id >>> 0, true); off += 4;
    view.setUint16(off, g.itemNumericId & 0xffff, true); off += 2;
    view.setUint32(off, g.qty >>> 0, true); off += 4;
    view.setUint8(off, g.plane & 0x3); off += 1;
    view.setUint16(off, g.x & 0xffff, true); off += 2;
    view.setUint16(off, g.z & 0xffff, true); off += 2;
    view.setUint8(off, g.noted ? 1 : 0); off += 1;
  }

  // Object Deltas (Uint16 x, z -> 8 bytes each)
  view.setUint16(off, frame.objectDeltas.length, true); off += 2;
  for (let i = 0; i < frame.objectDeltas.length; i++) {
    const o = frame.objectDeltas[i];
    view.setUint16(off, o.objectId & 0xffff, true); off += 2;
    view.setUint8(off, o.state & 0xff); off += 1;
    view.setUint8(off, o.plane & 0x3); off += 1;
    view.setUint16(off, o.x & 0xffff, true); off += 2;
    view.setUint16(off, o.z & 0xffff, true); off += 2;
  }

  // Hitsplats (8 bytes each)
  view.setUint16(off, frame.hitsplats.length, true); off += 2;
  for (let i = 0; i < frame.hitsplats.length; i++) {
    const h = frame.hitsplats[i];
    view.setUint8(off, h.targetKind & 0x1); off += 1;
    view.setUint32(off, h.targetId >>> 0, true); off += 4;
    view.setUint16(off, h.damage & 0xffff, true); off += 2;
    view.setUint8(off, h.hitType & 0xff); off += 1;
  }

  // Projectiles (Uint16 src/dst coords -> 11 bytes each)
  view.setUint16(off, frame.projectiles.length, true); off += 2;
  for (let i = 0; i < frame.projectiles.length; i++) {
    const pr = frame.projectiles[i];
    view.setUint16(off, pr.srcX & 0xffff, true); off += 2;
    view.setUint16(off, pr.srcZ & 0xffff, true); off += 2;
    view.setUint16(off, pr.dstX & 0xffff, true); off += 2;
    view.setUint16(off, pr.dstZ & 0xffff, true); off += 2;
    view.setUint8(off, pr.plane & 0x3); off += 1;
    view.setUint8(off, pr.kind & 0xff); off += 1;
    view.setUint8(off, pr.ticks & 0xff); off += 1;
  }

  // Overhead Chats
  view.setUint16(off, frame.overheadChats.length, true); off += 2;
  for (let i = 0; i < frame.overheadChats.length; i++) {
    const c = frame.overheadChats[i];
    view.setUint8(off, c.entityKind & 0x1); off += 1;
    view.setUint32(off, c.entityId >>> 0, true); off += 4;
    view.setUint8(off, ((c.color & 0xf) | ((c.effect & 0xf) << 4)) & 0xff); off += 1;
    const tBytes = textEncoder.encode(c.text);
    const tLen = Math.min(120, tBytes.byteLength);
    view.setUint8(off, tLen); off += 1;
    buf.set(tBytes.subarray(0, tLen), off); off += tLen;
  }

  // XP Drops (5 bytes each)
  const xpCount = Math.min(255, frame.xpDrops.length);
  view.setUint8(off, xpCount); off += 1;
  for (let i = 0; i < xpCount; i++) {
    const xd = frame.xpDrops[i];
    view.setUint8(off, xd.skillIndex & 0xff); off += 1;
    view.setUint32(off, xd.xpTenths >>> 0, true); off += 4;
  }

  return buf.slice(0, off);
}

/**
 * Decodes a compact binary S2C_TICK v2 frame back into structured TickFrame data.
 */
export function decodeTickBinary(input: ArrayBuffer | Uint8Array): TickFrame {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let off = 0;

  const magic = view.getUint16(off, false); off += 2;
  if (magic !== BINARY_TICK_MAGIC) {
    throw new Error(`Invalid S2C_TICK magic: 0x${magic.toString(16)}`);
  }
  const version = view.getUint8(off); off += 1;
  if (version !== BINARY_TICK_VERSION) {
    throw new Error(`Unsupported S2C_TICK version: ${version}`);
  }

  const tick = view.getUint32(off, true); off += 4;
  const tickDurationMs = view.getUint16(off, true) / 10; off += 2;
  const onlineCount = view.getUint16(off, true); off += 2;
  const selfId = view.getUint32(off, true); off += 4;

  const selfPlane = view.getUint8(off) as Plane; off += 1;
  const selfHp = view.getUint16(off, true); off += 2;
  const selfMaxHp = view.getUint16(off, true); off += 2;
  const selfPrayer = view.getUint16(off, true); off += 2;
  const selfMaxPrayer = view.getUint16(off, true); off += 2;
  const selfRunEnergy = view.getUint16(off, true); off += 2;
  const selfSpecEnergy = view.getUint8(off); off += 1;
  const selfFlags = view.getUint8(off); off += 1;
  const wildernessLevel = view.getUint8(off); off += 1;
  const isSpectator = (selfFlags & 128) !== 0;
  let flyY: number | undefined;
  let flySpeed: number | undefined;
  if (isSpectator) {
    flyY = view.getUint16(off, true) / 100; off += 2;
    flySpeed = view.getUint8(off); off += 1;
  }

  const self: SelfVitalsDelta = {
    plane: selfPlane,
    hp: selfHp,
    maxHp: selfMaxHp,
    prayer: selfPrayer,
    maxPrayer: selfMaxPrayer,
    runEnergy: selfRunEnergy,
    specEnergy: selfSpecEnergy,
    runEnabled: (selfFlags & 1) !== 0,
    specArmed: (selfFlags & 2) !== 0,
    inCombat: (selfFlags & 4) !== 0,
    stunned: (selfFlags & 8) !== 0,
    skulled: (selfFlags & 16) !== 0,
    multiCombat: (selfFlags & 32) !== 0,
    isAdmin: (selfFlags & 64) !== 0,
    wildernessLevel,
    ...(isSpectator ? { spectator: true, flyY, flySpeed } : {}),
  };

  // Players
  const playerCount = view.getUint16(off, true); off += 2;
  const players: PlayerPublicState[] = new Array(playerCount);
  for (let i = 0; i < playerCount; i++) {
    const id = view.getUint32(off, true); off += 4;
    const planeFlags = view.getUint8(off); off += 1;
    const plane = (planeFlags & 0x3) as Plane;
    const moved = (planeFlags & 0x04) !== 0;
    const widePrev = (planeFlags & 0x08) !== 0;
    const isAdmin = (planeFlags & 0x10) !== 0;
    const skulled = (planeFlags & 0x20) !== 0;

    const x = view.getUint16(off, true); off += 2;
    const z = view.getUint16(off, true); off += 2;
    let prevX = x;
    let prevZ = z;
    if (moved) {
      if (widePrev) {
        prevX = view.getUint16(off, true); off += 2;
        prevZ = view.getUint16(off, true); off += 2;
      } else {
        prevX = x + view.getInt8(off); off += 1;
        prevZ = z + view.getInt8(off); off += 1;
      }
    }
    const facing = view.getUint8(off); off += 1;
    const animPacked = view.getUint8(off); off += 1;
    const animId = animIdFromIndex(animPacked & 0x3f);
    const animSeq = (animPacked >>> 6) & 0x3;
    const combatLevel = view.getUint8(off); off += 1;
    const flags = view.getUint8(off); off += 1;

    const ran = (flags & 1) !== 0;
    let midX = x;
    let midZ = z;
    if (ran) {
      midX = x + view.getInt8(off); off += 1;
      midZ = z + view.getInt8(off); off += 1;
    }
    let hp = 10;
    let maxHp = 10;
    if (flags & 0x80) {
      hp = view.getUint8(off); off += 1;
      maxHp = view.getUint8(off); off += 1;
    }

    const equipMask = view.getUint16(off, true); off += 2;
    const visibleEquip: PlayerPublicState['visibleEquip'] = {};
    for (let s = 0; s < VISIBLE_EQUIP_SLOTS.length; s++) {
      if (equipMask & (1 << s)) {
        visibleEquip[VISIBLE_EQUIP_SLOTS[s]] = view.getUint16(off, true);
        off += 2;
      }
    }

    let appearance: PlayerAppearance = DEFAULT_APPEARANCE;
    let name = '';
    if (flags & 0x40) {
      appearance = unpackAppearance(view.getUint32(off, true)); off += 4;
      const nLen = view.getUint8(off); off += 1;
      name = textDecoder.decode(bytes.subarray(off, off + nLen)); off += nLen;
    }

    players[i] = {
      id,
      name,
      plane,
      prevX,
      prevZ,
      midX,
      midZ,
      x,
      z,
      ran,
      facing,
      animId,
      animSeq,
      combatLevel,
      hp,
      maxHp,
      inCombat: (flags & 2) !== 0,
      stunned: (flags & 4) !== 0,
      dead: (flags & 8) !== 0,
      overheadPrayer: (flags >>> 4) & 0x3,
      appearance,
      visibleEquip,
      skulled,
      isAdmin,
    };
  }

  // NPCs
  const npcCount = view.getUint16(off, true); off += 2;
  const npcs: NpcPublicState[] = new Array(npcCount);
  for (let i = 0; i < npcCount; i++) {
    const id = view.getUint16(off, true); off += 2;
    const typeIndex = view.getUint8(off); off += 1;
    const plane = view.getUint8(off) as Plane; off += 1;
    const x = view.getUint16(off, true); off += 2;
    const z = view.getUint16(off, true); off += 2;
    const prevX = x + view.getInt8(off); off += 1;
    const prevZ = z + view.getInt8(off); off += 1;
    const facing = view.getUint8(off); off += 1;
    const animId = animIdFromIndex(view.getUint8(off)); off += 1;
    const hp = view.getUint16(off, true); off += 2;
    const maxHp = view.getUint16(off, true); off += 2;
    const nFlags = view.getUint8(off); off += 1;

    npcs[i] = {
      id,
      typeIndex,
      typeId: getNpcArchetypeByIndex(typeIndex)?.typeId ?? 'man',
      plane,
      prevX,
      prevZ,
      x,
      z,
      facing,
      animId,
      hp,
      maxHp,
      inCombat: (nFlags & 1) !== 0,
      sheared: (nFlags & 2) !== 0,
      dead: (nFlags & 4) !== 0,
    };
  }

  // Ground Items
  const groundCount = view.getUint16(off, true); off += 2;
  const groundItems: GroundItemState[] = new Array(groundCount);
  for (let i = 0; i < groundCount; i++) {
    const id = view.getUint32(off, true); off += 4;
    const itemNumericId = view.getUint16(off, true); off += 2;
    const qty = view.getUint32(off, true); off += 4;
    const plane = view.getUint8(off) as Plane; off += 1;
    const x = view.getUint16(off, true); off += 2;
    const z = view.getUint16(off, true); off += 2;
    const noted = view.getUint8(off) !== 0; off += 1;
    groundItems[i] = {
      id,
      itemNumericId,
      itemId: getItemByNumericId(itemNumericId)?.id ?? 'coins',
      qty,
      plane,
      x,
      z,
      noted,
    };
  }

  // Object Deltas
  const objCount = view.getUint16(off, true); off += 2;
  const objectDeltas: ObjectDeltaEvent[] = new Array(objCount);
  for (let i = 0; i < objCount; i++) {
    const objectId = view.getUint16(off, true); off += 2;
    const state = view.getUint8(off) as ObjectDeltaStateCode; off += 1;
    const plane = view.getUint8(off) as Plane; off += 1;
    const x = view.getUint16(off, true); off += 2;
    const z = view.getUint16(off, true); off += 2;
    objectDeltas[i] = { objectId, state, plane, x, z };
  }

  // Hitsplats
  const hitCount = view.getUint16(off, true); off += 2;
  const hitsplats: HitsplatEvent[] = new Array(hitCount);
  for (let i = 0; i < hitCount; i++) {
    const targetKind = view.getUint8(off) as 0 | 1; off += 1;
    const targetId = view.getUint32(off, true); off += 4;
    const damage = view.getUint16(off, true); off += 2;
    const hitType = view.getUint8(off) as HitsplatType; off += 1;
    hitsplats[i] = { targetKind, targetId, damage, hitType };
  }

  // Projectiles
  const projCount = view.getUint16(off, true); off += 2;
  const projectiles: ProjectileEvent[] = new Array(projCount);
  for (let i = 0; i < projCount; i++) {
    const srcX = view.getUint16(off, true); off += 2;
    const srcZ = view.getUint16(off, true); off += 2;
    const dstX = view.getUint16(off, true); off += 2;
    const dstZ = view.getUint16(off, true); off += 2;
    const plane = view.getUint8(off) as Plane; off += 1;
    const kind = view.getUint8(off) as ProjectileKindCode; off += 1;
    const ticks = view.getUint8(off); off += 1;
    projectiles[i] = { srcX, srcZ, dstX, dstZ, plane, kind, ticks };
  }

  // Overhead Chats
  const chatCount = view.getUint16(off, true); off += 2;
  const overheadChats: OverheadChat[] = new Array(chatCount);
  for (let i = 0; i < chatCount; i++) {
    const entityKind = view.getUint8(off) as 0 | 1; off += 1;
    const entityId = view.getUint32(off, true); off += 4;
    const ce = view.getUint8(off); off += 1;
    const tLen = view.getUint8(off); off += 1;
    const text = textDecoder.decode(bytes.subarray(off, off + tLen)); off += tLen;
    overheadChats[i] = { entityKind, entityId, color: ce & 0xf, effect: (ce >>> 4) & 0xf, text };
  }

  // XP Drops
  const xpCount = view.getUint8(off); off += 1;
  const xpDrops: XpDropEvent[] = new Array(xpCount);
  for (let i = 0; i < xpCount; i++) {
    const skillIndex = view.getUint8(off); off += 1;
    const xpTenths = view.getUint32(off, true); off += 4;
    xpDrops[i] = { skillIndex, xpTenths };
  }

  return {
    tick,
    tickDurationMs,
    onlineCount,
    selfId,
    self,
    players,
    npcs,
    groundItems,
    objectDeltas,
    hitsplats,
    projectiles,
    overheadChats,
    xpDrops,
  };
}

// ============================================================================
// BINARY PROTOCOL v3 / v4 / v5 — 10,000-PLAYER ZERO-COPY SECTOR + SELF + META!
// ============================================================================

export interface SectorPlayerCompact {
  id: number;
  plane: Plane;
  x: number;
  z: number;
  prevX: number;
  prevZ: number;
  midX: number;
  midZ: number;
  ran: boolean;
  facing: number;
  animId: AnimId;
  animSeq: number;
  combatLevel: number;
  hp: number;
  maxHp: number;
  inCombat: boolean;
  stunned: boolean;
  dead: boolean;
  overheadPrayer: number;
  metaVersion: number;
  skulled?: boolean;
  isAdmin?: boolean;
}

export interface SectorTickFrame {
  tick: number;
  sectorKey: number;
  players: SectorPlayerCompact[];
  npcs: NpcPublicState[];
  groundItems: GroundItemState[];
  objectDeltas: ObjectDeltaEvent[];
  hitsplats: HitsplatEvent[];
  projectiles: ProjectileEvent[];
  overheadChats: OverheadChat[];
}

export interface SelfTickFrame {
  tick: number;
  tickDurationMs: number;
  onlineCount: number;
  selfId: number;
  self: SelfVitalsDelta;
  x: number;
  z: number;
  prevX: number;
  prevZ: number;
  midX: number;
  midZ: number;
  ran: boolean;
  facing: number;
  animId: AnimId;
  animSeq: number;
  combatLevel: number;
  dead: boolean;
  overheadPrayer: number;
  metaVersion: number;
  xpDrops: XpDropEvent[];
  privateGroundItems: GroundItemState[];
  selfHitsplats: HitsplatEvent[];
  personalObjectDeltas?: ObjectDeltaEvent[];
}

export interface PlayerMetaEntry {
  id: number;
  metaVersion: number;
  name: string;
  appearance: PlayerAppearance;
  visibleEquip: Partial<Record<EquipmentSlot, number>>;
  isAdmin?: boolean;
}

// Dedicated reusable scratch buffers for v3/v4/v5 zero-GC encoding
let selfScratchBuf: Uint8Array<ArrayBuffer> = new Uint8Array(2048);
let metaScratchBuf: Uint8Array<ArrayBuffer> = new Uint8Array(8192);

function ensureBuf(cur: Uint8Array<ArrayBuffer>, needed: number): Uint8Array<ArrayBuffer> {
  if (needed <= cur.byteLength) return cur;
  let next = cur.byteLength * 2;
  while (next < needed) next *= 2;
  return new Uint8Array(next);
}

/**
 * v3 S2C_SECTOR_TICK: Encoded ONCE per occupied 16x16 sector per tick (~2.2 KB for 96 hotspot players!)
 * and broadcast via Bun native server.publish() with zero JS fan-out copies.
 */
export function encodeSectorTickBinary(frame: SectorTickFrame): Uint8Array {
  const pCount = Math.min(MAX_SECTOR_PLAYERS, frame.players.length);
  const nCount = Math.min(MAX_SECTOR_NPCS, frame.npcs.length);
  const gCount = Math.min(MAX_SECTOR_GROUND, frame.groundItems.length);
  const oCount = frame.objectDeltas.length;
  const hCount = Math.min(MAX_SECTOR_HITSPLATS, frame.hitsplats.length);
  const prCount = Math.min(MAX_SECTOR_PROJECTILES, frame.projectiles.length);
  const cCount = Math.min(MAX_SECTOR_OVERHEADS, frame.overheadChats.length);

  const estimatedBytes =
    32 +
    pCount * 24 +
    nCount * 17 +
    gCount * 16 +
    oCount * 8 +
    hCount * 8 +
    prCount * 11 +
    cCount * 128;

  const buf = ensureScratchCapacity(estimatedBytes);
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let off = 0;

  // Header (11 bytes)
  view.setUint16(off, BINARY_TICK_MAGIC, false); off += 2;
  view.setUint8(off, BINARY_SECTOR_TICK_VERSION); off += 1;
  view.setUint32(off, frame.tick >>> 0, true); off += 4;
  view.setUint32(off, frame.sectorKey >>> 0, true); off += 4;

  // Compact Players (~15-17B avg, NO name/appearance/equip spam!)
  view.setUint16(off, pCount, true); off += 2;
  for (let i = 0; i < pCount; i++) {
    const p = frame.players[i];
    const includeVitals = p.inCombat || p.hp < p.maxHp;
    const dPrevX = p.prevX - p.x;
    const dPrevZ = p.prevZ - p.z;
    const moved = dPrevX !== 0 || dPrevZ !== 0;
    const smallPrev = dPrevX >= -127 && dPrevX <= 127 && dPrevZ >= -127 && dPrevZ <= 127;

    view.setUint32(off, p.id >>> 0, true); off += 4;
    view.setUint8(
      off,
      (p.plane & 0x3) | (moved ? 0x04 : 0) | (moved && !smallPrev ? 0x08 : 0) | (p.isAdmin ? 0x10 : 0)
    ); off += 1;
    view.setUint16(off, p.x & 0xffff, true); off += 2;
    view.setUint16(off, p.z & 0xffff, true); off += 2;
    if (moved) {
      if (smallPrev) {
        view.setInt8(off, dPrevX); off += 1;
        view.setInt8(off, dPrevZ); off += 1;
      } else {
        view.setUint16(off, p.prevX & 0xffff, true); off += 2;
        view.setUint16(off, p.prevZ & 0xffff, true); off += 2;
      }
    }
    view.setUint8(off, p.facing & 0xff); off += 1;
    view.setUint8(off, ((ANIM_TO_INDEX[p.animId] ?? 0) & 0x3f) | ((p.animSeq & 0x3) << 6)); off += 1;
    view.setUint8(off, p.combatLevel & 0xff); off += 1;
    const flags =
      (p.ran ? 1 : 0) |
      (p.inCombat ? 2 : 0) |
      (p.stunned ? 4 : 0) |
      (p.dead ? 8 : 0) |
      ((p.overheadPrayer & 0x3) << 4) |
      (p.skulled ? 0x40 : 0) |
      (includeVitals ? 0x80 : 0);
    view.setUint8(off, flags); off += 1;
    view.setUint16(off, p.metaVersion & 0xffff, true); off += 2;

    if (p.ran) {
      view.setInt8(off, Math.max(-127, Math.min(127, p.midX - p.x))); off += 1;
      view.setInt8(off, Math.max(-127, Math.min(127, p.midZ - p.z))); off += 1;
    }
    if (includeVitals) {
      view.setUint8(off, Math.min(255, Math.max(0, p.hp))); off += 1;
      view.setUint8(off, Math.min(255, Math.max(1, p.maxHp))); off += 1;
    }
  }

  // NPCs (17 bytes each)
  view.setUint16(off, nCount, true); off += 2;
  for (let i = 0; i < nCount; i++) {
    const n = frame.npcs[i];
    view.setUint16(off, n.id & 0xffff, true); off += 2;
    view.setUint8(off, n.typeIndex & 0xff); off += 1;
    view.setUint8(off, n.plane & 0x3); off += 1;
    view.setUint16(off, n.x & 0xffff, true); off += 2;
    view.setUint16(off, n.z & 0xffff, true); off += 2;
    view.setInt8(off, Math.max(-127, Math.min(127, n.prevX - n.x))); off += 1;
    view.setInt8(off, Math.max(-127, Math.min(127, n.prevZ - n.z))); off += 1;
    view.setUint8(off, n.facing & 0xff); off += 1;
    view.setUint8(off, ANIM_TO_INDEX[n.animId] ?? 0); off += 1;
    view.setUint16(off, Math.max(0, n.hp) & 0xffff, true); off += 2;
    view.setUint16(off, Math.max(1, n.maxHp) & 0xffff, true); off += 2;
    view.setUint8(off, (n.inCombat ? 1 : 0) | (n.sheared ? 2 : 0) | (n.dead ? 4 : 0)); off += 1;
  }

  // Public Ground Items (16 bytes each)
  view.setUint16(off, gCount, true); off += 2;
  for (let i = 0; i < gCount; i++) {
    const g = frame.groundItems[i];
    view.setUint32(off, g.id >>> 0, true); off += 4;
    view.setUint16(off, g.itemNumericId & 0xffff, true); off += 2;
    view.setUint32(off, g.qty >>> 0, true); off += 4;
    view.setUint8(off, g.plane & 0x3); off += 1;
    view.setUint16(off, g.x & 0xffff, true); off += 2;
    view.setUint16(off, g.z & 0xffff, true); off += 2;
    view.setUint8(off, g.noted ? 1 : 0); off += 1;
  }

  // Object Deltas (8 bytes each)
  view.setUint16(off, oCount, true); off += 2;
  for (let i = 0; i < oCount; i++) {
    const o = frame.objectDeltas[i];
    view.setUint16(off, o.objectId & 0xffff, true); off += 2;
    view.setUint8(off, o.state & 0xff); off += 1;
    view.setUint8(off, o.plane & 0x3); off += 1;
    view.setUint16(off, o.x & 0xffff, true); off += 2;
    view.setUint16(off, o.z & 0xffff, true); off += 2;
  }

  // Hitsplats (8 bytes each)
  view.setUint16(off, hCount, true); off += 2;
  for (let i = 0; i < hCount; i++) {
    const h = frame.hitsplats[i];
    view.setUint8(off, h.targetKind & 0x1); off += 1;
    view.setUint32(off, h.targetId >>> 0, true); off += 4;
    view.setUint16(off, h.damage & 0xffff, true); off += 2;
    view.setUint8(off, h.hitType & 0xff); off += 1;
  }

  // Projectiles (11 bytes each)
  view.setUint16(off, prCount, true); off += 2;
  for (let i = 0; i < prCount; i++) {
    const pr = frame.projectiles[i];
    view.setUint16(off, pr.srcX & 0xffff, true); off += 2;
    view.setUint16(off, pr.srcZ & 0xffff, true); off += 2;
    view.setUint16(off, pr.dstX & 0xffff, true); off += 2;
    view.setUint16(off, pr.dstZ & 0xffff, true); off += 2;
    view.setUint8(off, pr.plane & 0x3); off += 1;
    view.setUint8(off, pr.kind & 0xff); off += 1;
    view.setUint8(off, pr.ticks & 0xff); off += 1;
  }

  // Overhead Chats
  view.setUint16(off, cCount, true); off += 2;
  for (let i = 0; i < cCount; i++) {
    const c = frame.overheadChats[i];
    view.setUint8(off, c.entityKind & 0x1); off += 1;
    view.setUint32(off, c.entityId >>> 0, true); off += 4;
    view.setUint8(off, ((c.color & 0xf) | ((c.effect & 0xf) << 4)) & 0xff); off += 1;
    const tBytes = textEncoder.encode(c.text);
    const tLen = Math.min(120, tBytes.byteLength);
    view.setUint8(off, tLen); off += 1;
    buf.set(tBytes.subarray(0, tLen), off); off += tLen;
  }

  return buf.slice(0, off);
}

export function decodeSectorTickBinary(input: ArrayBuffer | Uint8Array): SectorTickFrame {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let off = 0;

  const magic = view.getUint16(off, false); off += 2;
  if (magic !== BINARY_TICK_MAGIC) throw new Error(`Invalid S2C_SECTOR_TICK magic: 0x${magic.toString(16)}`);
  const ver = view.getUint8(off); off += 1;
  if (ver !== BINARY_SECTOR_TICK_VERSION) throw new Error(`Invalid S2C_SECTOR_TICK version: ${ver}`);

  const tick = view.getUint32(off, true); off += 4;
  const sectorKey = view.getUint32(off, true); off += 4;

  // Compact Players
  const playerCount = view.getUint16(off, true); off += 2;
  const players: SectorPlayerCompact[] = new Array(playerCount);
  for (let i = 0; i < playerCount; i++) {
    const id = view.getUint32(off, true); off += 4;
    const planeFlags = view.getUint8(off); off += 1;
    const plane = (planeFlags & 0x3) as Plane;
    const moved = (planeFlags & 0x04) !== 0;
    const widePrev = (planeFlags & 0x08) !== 0;
    const isAdmin = (planeFlags & 0x10) !== 0;

    const x = view.getUint16(off, true); off += 2;
    const z = view.getUint16(off, true); off += 2;
    let prevX = x;
    let prevZ = z;
    if (moved) {
      if (widePrev) {
        prevX = view.getUint16(off, true); off += 2;
        prevZ = view.getUint16(off, true); off += 2;
      } else {
        prevX = x + view.getInt8(off); off += 1;
        prevZ = z + view.getInt8(off); off += 1;
      }
    }
    const facing = view.getUint8(off); off += 1;
    const animPacked = view.getUint8(off); off += 1;
    const animId = animIdFromIndex(animPacked & 0x3f);
    const animSeq = (animPacked >>> 6) & 0x3;
    const combatLevel = view.getUint8(off); off += 1;
    const flags = view.getUint8(off); off += 1;
    const metaVersion = view.getUint16(off, true); off += 2;

    const ran = (flags & 1) !== 0;
    let midX = x;
    let midZ = z;
    if (ran) {
      midX = x + view.getInt8(off); off += 1;
      midZ = z + view.getInt8(off); off += 1;
    }
    let hp = 10;
    let maxHp = 10;
    if (flags & 0x80) {
      hp = view.getUint8(off); off += 1;
      maxHp = view.getUint8(off); off += 1;
    }

    players[i] = {
      id,
      plane,
      x,
      z,
      prevX,
      prevZ,
      midX,
      midZ,
      ran,
      facing,
      animId,
      animSeq,
      combatLevel,
      hp,
      maxHp,
      inCombat: (flags & 2) !== 0,
      stunned: (flags & 4) !== 0,
      dead: (flags & 8) !== 0,
      overheadPrayer: (flags >>> 4) & 0x3,
      skulled: (flags & 0x40) !== 0,
      isAdmin,
      metaVersion,
    };
  }

  // NPCs
  const npcCount = view.getUint16(off, true); off += 2;
  const npcs: NpcPublicState[] = new Array(npcCount);
  for (let i = 0; i < npcCount; i++) {
    const id = view.getUint16(off, true); off += 2;
    const typeIndex = view.getUint8(off); off += 1;
    const plane = view.getUint8(off) as Plane; off += 1;
    const x = view.getUint16(off, true); off += 2;
    const z = view.getUint16(off, true); off += 2;
    const prevX = x + view.getInt8(off); off += 1;
    const prevZ = z + view.getInt8(off); off += 1;
    const facing = view.getUint8(off); off += 1;
    const animId = animIdFromIndex(view.getUint8(off)); off += 1;
    const hp = view.getUint16(off, true); off += 2;
    const maxHp = view.getUint16(off, true); off += 2;
    const nFlags = view.getUint8(off); off += 1;
    npcs[i] = {
      id,
      typeIndex,
      typeId: getNpcArchetypeByIndex(typeIndex)?.typeId ?? 'man',
      plane,
      prevX,
      prevZ,
      x,
      z,
      facing,
      animId,
      hp,
      maxHp,
      inCombat: (nFlags & 1) !== 0,
      sheared: (nFlags & 2) !== 0,
      dead: (nFlags & 4) !== 0,
    };
  }

  // Public Ground Items
  const groundCount = view.getUint16(off, true); off += 2;
  const groundItems: GroundItemState[] = new Array(groundCount);
  for (let i = 0; i < groundCount; i++) {
    const id = view.getUint32(off, true); off += 4;
    const itemNumericId = view.getUint16(off, true); off += 2;
    const qty = view.getUint32(off, true); off += 4;
    const plane = view.getUint8(off) as Plane; off += 1;
    const x = view.getUint16(off, true); off += 2;
    const z = view.getUint16(off, true); off += 2;
    const noted = view.getUint8(off) !== 0; off += 1;
    groundItems[i] = {
      id,
      itemNumericId,
      itemId: getItemByNumericId(itemNumericId)?.id ?? 'coins',
      qty,
      plane,
      x,
      z,
      noted,
    };
  }

  // Object Deltas
  const objCount = view.getUint16(off, true); off += 2;
  const objectDeltas: ObjectDeltaEvent[] = new Array(objCount);
  for (let i = 0; i < objCount; i++) {
    const objectId = view.getUint16(off, true); off += 2;
    const state = view.getUint8(off) as ObjectDeltaStateCode; off += 1;
    const plane = view.getUint8(off) as Plane; off += 1;
    const x = view.getUint16(off, true); off += 2;
    const z = view.getUint16(off, true); off += 2;
    objectDeltas[i] = { objectId, state, plane, x, z };
  }

  // Hitsplats
  const hitCount = view.getUint16(off, true); off += 2;
  const hitsplats: HitsplatEvent[] = new Array(hitCount);
  for (let i = 0; i < hitCount; i++) {
    const targetKind = view.getUint8(off) as 0 | 1; off += 1;
    const targetId = view.getUint32(off, true); off += 4;
    const damage = view.getUint16(off, true); off += 2;
    const hitType = view.getUint8(off) as HitsplatType; off += 1;
    hitsplats[i] = { targetKind, targetId, damage, hitType };
  }

  // Projectiles
  const projCount = view.getUint16(off, true); off += 2;
  const projectiles: ProjectileEvent[] = new Array(projCount);
  for (let i = 0; i < projCount; i++) {
    const srcX = view.getUint16(off, true); off += 2;
    const srcZ = view.getUint16(off, true); off += 2;
    const dstX = view.getUint16(off, true); off += 2;
    const dstZ = view.getUint16(off, true); off += 2;
    const plane = view.getUint8(off) as Plane; off += 1;
    const kind = view.getUint8(off) as ProjectileKindCode; off += 1;
    const ticks = view.getUint8(off); off += 1;
    projectiles[i] = { srcX, srcZ, dstX, dstZ, plane, kind, ticks };
  }

  // Overhead Chats
  const chatCount = view.getUint16(off, true); off += 2;
  const overheadChats: OverheadChat[] = new Array(chatCount);
  for (let i = 0; i < chatCount; i++) {
    const entityKind = view.getUint8(off) as 0 | 1; off += 1;
    const entityId = view.getUint32(off, true); off += 4;
    const ce = view.getUint8(off); off += 1;
    const tLen = view.getUint8(off); off += 1;
    const text = textDecoder.decode(bytes.subarray(off, off + tLen)); off += tLen;
    overheadChats[i] = { entityKind, entityId, color: ce & 0xf, effect: (ce >>> 4) & 0xf, text };
  }

  return { tick, sectorKey, players, npcs, groundItems, objectDeltas, hitsplats, projectiles, overheadChats };
}

/**
 * v4 S2C_SELF_TICK: Tiny (~42-48B) personal self frame written into a reusable scratch buffer.
 * Pass copy=false (default true) if the caller (e.g. Bun ws.send) synchronously copies bytes out of the view!
 */
export function encodeSelfTickBinary(frame: SelfTickFrame, copy = true): Uint8Array {
  const xpCount = Math.min(255, frame.xpDrops.length);
  const pgCount = Math.min(255, frame.privateGroundItems.length);
  const shCount = Math.min(255, frame.selfHitsplats.length);
  const pdList = frame.personalObjectDeltas;
  const pdCount = pdList ? pdList.length : 0;

  const needed = 64 + xpCount * 5 + pgCount * 16 + shCount * 8 + pdCount * 8;
  selfScratchBuf = ensureBuf(selfScratchBuf, needed);
  const buf = selfScratchBuf;
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let off = 0;

  // Header (15B)
  view.setUint16(off, BINARY_TICK_MAGIC, false); off += 2;
  view.setUint8(off, BINARY_SELF_TICK_VERSION); off += 1;
  view.setUint32(off, frame.tick >>> 0, true); off += 4;
  view.setUint16(off, Math.min(65535, Math.round(frame.tickDurationMs * 10)), true); off += 2;
  view.setUint16(off, Math.min(65535, frame.onlineCount), true); off += 2;
  view.setUint32(off, frame.selfId >>> 0, true); off += 4;

  // Self Vitals (14B)
  view.setUint8(off, frame.self.plane & 0x3); off += 1;
  view.setUint16(off, frame.self.hp & 0xffff, true); off += 2;
  view.setUint16(off, frame.self.maxHp & 0xffff, true); off += 2;
  view.setUint16(off, frame.self.prayer & 0xffff, true); off += 2;
  view.setUint16(off, frame.self.maxPrayer & 0xffff, true); off += 2;
  view.setUint16(off, Math.max(0, Math.min(10000, frame.self.runEnergy)), true); off += 2;
  view.setUint8(off, Math.max(0, Math.min(100, frame.self.specEnergy))); off += 1;
  const selfFlags =
    (frame.self.runEnabled ? 1 : 0) |
    (frame.self.specArmed ? 2 : 0) |
    (frame.self.inCombat ? 4 : 0) |
    (frame.self.stunned ? 8 : 0) |
    (frame.self.skulled ? 16 : 0) |
    (frame.self.multiCombat ? 32 : 0) |
    (frame.self.isAdmin ? 64 : 0) |
    (frame.self.spectator ? 128 : 0);
  view.setUint8(off, selfFlags); off += 1;
  view.setUint8(off, Math.max(0, Math.min(255, frame.self.wildernessLevel ?? 0))); off += 1;
  if (frame.self.spectator) {
    const flyYCentis = Math.max(0, Math.min(4500, Math.round((frame.self.flyY ?? 0) * 100)));
    const flySpeedClamped = Math.max(1, Math.min(5, Math.round(frame.self.flySpeed ?? 2)));
    view.setUint16(off, flyYCentis, true); off += 2;
    view.setUint8(off, flySpeedClamped); off += 1;
  }

  // Self Motion & Meta (10-16B)
  const dPrevX = frame.prevX - frame.x;
  const dPrevZ = frame.prevZ - frame.z;
  const moved = dPrevX !== 0 || dPrevZ !== 0;
  const smallPrev = dPrevX >= -127 && dPrevX <= 127 && dPrevZ >= -127 && dPrevZ <= 127;
  const moveFlags =
    (moved ? 1 : 0) |
    (moved && !smallPrev ? 2 : 0) |
    (frame.ran ? 4 : 0) |
    (frame.dead ? 8 : 0) |
    ((frame.overheadPrayer & 0x3) << 4) |
    (pdCount > 0 ? 0x40 : 0);
  view.setUint8(off, moveFlags); off += 1;
  view.setUint16(off, frame.x & 0xffff, true); off += 2;
  view.setUint16(off, frame.z & 0xffff, true); off += 2;
  if (moved) {
    if (smallPrev) {
      view.setInt8(off, dPrevX); off += 1;
      view.setInt8(off, dPrevZ); off += 1;
    } else {
      view.setUint16(off, frame.prevX & 0xffff, true); off += 2;
      view.setUint16(off, frame.prevZ & 0xffff, true); off += 2;
    }
  }
  if (frame.ran) {
    view.setInt8(off, Math.max(-127, Math.min(127, frame.midX - frame.x))); off += 1;
    view.setInt8(off, Math.max(-127, Math.min(127, frame.midZ - frame.z))); off += 1;
  }
  view.setUint8(off, frame.facing & 0xff); off += 1;
  view.setUint8(off, ((ANIM_TO_INDEX[frame.animId] ?? 0) & 0x3f) | ((frame.animSeq & 0x3) << 6)); off += 1;
  view.setUint8(off, frame.combatLevel & 0xff); off += 1;
  view.setUint16(off, frame.metaVersion & 0xffff, true); off += 2;

  // XP Drops
  view.setUint8(off, xpCount); off += 1;
  for (let i = 0; i < xpCount; i++) {
    const xd = frame.xpDrops[i];
    view.setUint8(off, xd.skillIndex & 0xff); off += 1;
    view.setUint32(off, xd.xpTenths >>> 0, true); off += 4;
  }

  // Private Ground Items
  view.setUint8(off, pgCount); off += 1;
  for (let i = 0; i < pgCount; i++) {
    const g = frame.privateGroundItems[i];
    view.setUint32(off, g.id >>> 0, true); off += 4;
    view.setUint16(off, g.itemNumericId & 0xffff, true); off += 2;
    view.setUint32(off, g.qty >>> 0, true); off += 4;
    view.setUint8(off, g.plane & 0x3); off += 1;
    view.setUint16(off, g.x & 0xffff, true); off += 2;
    view.setUint16(off, g.z & 0xffff, true); off += 2;
    view.setUint8(off, g.noted ? 1 : 0); off += 1;
  }

  // Personal Hitsplats (guarantees local player always sees their own hitsplats in a 10k hotspot!)
  view.setUint8(off, shCount); off += 1;
  for (let i = 0; i < shCount; i++) {
    const h = frame.selfHitsplats[i];
    view.setUint8(off, h.targetKind & 0x1); off += 1;
    view.setUint32(off, h.targetId >>> 0, true); off += 4;
    view.setUint16(off, h.damage & 0xffff, true); off += 2;
    view.setUint8(off, h.hitType & 0xff); off += 1;
  }

  // Optional Personal World-State Object Deltas (on join / plane change)
  if (pdCount > 0 && pdList) {
    view.setUint16(off, pdCount, true); off += 2;
    for (let i = 0; i < pdCount; i++) {
      const o = pdList[i];
      view.setUint16(off, o.objectId & 0xffff, true); off += 2;
      view.setUint8(off, o.state & 0xff); off += 1;
      view.setUint8(off, o.plane & 0x3); off += 1;
      view.setUint16(off, o.x & 0xffff, true); off += 2;
      view.setUint16(off, o.z & 0xffff, true); off += 2;
    }
  }

  return copy ? buf.slice(0, off) : buf.subarray(0, off);
}

export function decodeSelfTickBinary(input: ArrayBuffer | Uint8Array): SelfTickFrame {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let off = 0;

  const magic = view.getUint16(off, false); off += 2;
  if (magic !== BINARY_TICK_MAGIC) throw new Error(`Invalid S2C_SELF_TICK magic: 0x${magic.toString(16)}`);
  const ver = view.getUint8(off); off += 1;
  if (ver !== BINARY_SELF_TICK_VERSION) throw new Error(`Invalid S2C_SELF_TICK version: ${ver}`);

  const tick = view.getUint32(off, true); off += 4;
  const tickDurationMs = view.getUint16(off, true) / 10; off += 2;
  const onlineCount = view.getUint16(off, true); off += 2;
  const selfId = view.getUint32(off, true); off += 4;

  const selfPlane = view.getUint8(off) as Plane; off += 1;
  const hp = view.getUint16(off, true); off += 2;
  const maxHp = view.getUint16(off, true); off += 2;
  const prayer = view.getUint16(off, true); off += 2;
  const maxPrayer = view.getUint16(off, true); off += 2;
  const runEnergy = view.getUint16(off, true); off += 2;
  const specEnergy = view.getUint8(off); off += 1;
  const selfFlags = view.getUint8(off); off += 1;
  const wildernessLevel = view.getUint8(off); off += 1;
  const isSpectator = (selfFlags & 128) !== 0;
  let flyY: number | undefined;
  let flySpeed: number | undefined;
  if (isSpectator) {
    flyY = view.getUint16(off, true) / 100; off += 2;
    flySpeed = view.getUint8(off); off += 1;
  }

  const self: SelfVitalsDelta = {
    plane: selfPlane,
    hp,
    maxHp,
    prayer,
    maxPrayer,
    runEnergy,
    specEnergy,
    runEnabled: (selfFlags & 1) !== 0,
    specArmed: (selfFlags & 2) !== 0,
    inCombat: (selfFlags & 4) !== 0,
    stunned: (selfFlags & 8) !== 0,
    skulled: (selfFlags & 16) !== 0,
    multiCombat: (selfFlags & 32) !== 0,
    isAdmin: (selfFlags & 64) !== 0,
    wildernessLevel,
    ...(isSpectator ? { spectator: true, flyY, flySpeed } : {}),
  };

  const moveFlags = view.getUint8(off); off += 1;
  const moved = (moveFlags & 1) !== 0;
  const widePrev = (moveFlags & 2) !== 0;
  const ran = (moveFlags & 4) !== 0;
  const dead = (moveFlags & 8) !== 0;
  const overheadPrayer = (moveFlags >>> 4) & 0x3;
  const hasPersonalDeltas = (moveFlags & 0x40) !== 0;

  const x = view.getUint16(off, true); off += 2;
  const z = view.getUint16(off, true); off += 2;
  let prevX = x;
  let prevZ = z;
  if (moved) {
    if (widePrev) {
      prevX = view.getUint16(off, true); off += 2;
      prevZ = view.getUint16(off, true); off += 2;
    } else {
      prevX = x + view.getInt8(off); off += 1;
      prevZ = z + view.getInt8(off); off += 1;
    }
  }
  let midX = x;
  let midZ = z;
  if (ran) {
    midX = x + view.getInt8(off); off += 1;
    midZ = z + view.getInt8(off); off += 1;
  }
  const facing = view.getUint8(off); off += 1;
  const animPacked = view.getUint8(off); off += 1;
  const animId = animIdFromIndex(animPacked & 0x3f);
  const animSeq = (animPacked >>> 6) & 0x3;
  const combatLevel = view.getUint8(off); off += 1;
  const metaVersion = view.getUint16(off, true); off += 2;

  const xpCount = view.getUint8(off); off += 1;
  const xpDrops: XpDropEvent[] = new Array(xpCount);
  for (let i = 0; i < xpCount; i++) {
    const skillIndex = view.getUint8(off); off += 1;
    const xpTenths = view.getUint32(off, true); off += 4;
    xpDrops[i] = { skillIndex, xpTenths };
  }

  const pgCount = view.getUint8(off); off += 1;
  const privateGroundItems: GroundItemState[] = new Array(pgCount);
  for (let i = 0; i < pgCount; i++) {
    const id = view.getUint32(off, true); off += 4;
    const itemNumericId = view.getUint16(off, true); off += 2;
    const qty = view.getUint32(off, true); off += 4;
    const plane = view.getUint8(off) as Plane; off += 1;
    const gx = view.getUint16(off, true); off += 2;
    const gz = view.getUint16(off, true); off += 2;
    const noted = view.getUint8(off) !== 0; off += 1;
    privateGroundItems[i] = {
      id,
      itemNumericId,
      itemId: getItemByNumericId(itemNumericId)?.id ?? 'coins',
      qty,
      plane,
      x: gx,
      z: gz,
      noted,
    };
  }

  const shCount = view.getUint8(off); off += 1;
  const selfHitsplats: HitsplatEvent[] = new Array(shCount);
  for (let i = 0; i < shCount; i++) {
    const targetKind = view.getUint8(off) as 0 | 1; off += 1;
    const targetId = view.getUint32(off, true); off += 4;
    const damage = view.getUint16(off, true); off += 2;
    const hitType = view.getUint8(off) as HitsplatType; off += 1;
    selfHitsplats[i] = { targetKind, targetId, damage, hitType };
  }

  let personalObjectDeltas: ObjectDeltaEvent[] | undefined;
  if (hasPersonalDeltas) {
    const pdCount = view.getUint16(off, true); off += 2;
    personalObjectDeltas = new Array(pdCount);
    for (let i = 0; i < pdCount; i++) {
      const objectId = view.getUint16(off, true); off += 2;
      const state = view.getUint8(off) as ObjectDeltaStateCode; off += 1;
      const plane = view.getUint8(off) as Plane; off += 1;
      const ox = view.getUint16(off, true); off += 2;
      const oz = view.getUint16(off, true); off += 2;
      personalObjectDeltas[i] = { objectId, state, plane, x: ox, z: oz };
    }
  }

  return {
    tick,
    tickDurationMs,
    onlineCount,
    selfId,
    self,
    x,
    z,
    prevX,
    prevZ,
    midX,
    midZ,
    ran,
    facing,
    animId,
    animSeq,
    combatLevel,
    dead,
    overheadPrayer,
    metaVersion,
    xpDrops,
    privateGroundItems,
    selfHitsplats,
    personalObjectDeltas,
  };
}

/**
 * v5 Single-Player Cached Meta Slab (~18-32B):
 * Server caches ONE Uint8Array per player (rebuilt ONLY on login/makeover/equip change — 240 KB total for 10k players!).
 */
export function encodeSinglePlayerMetaSlab(entry: PlayerMetaEntry): Uint8Array {
  const nameBytes = textEncoder.encode(entry.name);
  const nLen = Math.min(32, nameBytes.byteLength);
  let equipMask = 0;
  let equipCount = 0;
  for (let s = 0; s < VISIBLE_EQUIP_SLOTS.length; s++) {
    const slot = VISIBLE_EQUIP_SLOTS[s];
    if ((entry.visibleEquip[slot] ?? 0) > 0) {
      equipMask |= 1 << s;
      equipCount++;
    }
  }
  const totalBytes = 13 + equipCount * 2 + nLen;
  const slab = new Uint8Array(totalBytes);
  const view = new DataView(slab.buffer);
  let off = 0;
  view.setUint32(off, entry.id >>> 0, true); off += 4;
  view.setUint16(off, entry.metaVersion & 0xffff, true); off += 2;
  view.setUint32(off, packAppearance(entry.appearance), true); off += 4;
  view.setUint16(off, equipMask & 0xffff, true); off += 2;
  for (let s = 0; s < VISIBLE_EQUIP_SLOTS.length; s++) {
    if (equipMask & (1 << s)) {
      const slot = VISIBLE_EQUIP_SLOTS[s];
      view.setUint16(off, (entry.visibleEquip[slot] ?? 0) & 0xffff, true); off += 2;
    }
  }
  view.setUint8(off, (nLen & 0x7f) | (entry.isAdmin ? 0x80 : 0)); off += 1;
  slab.set(nameBytes.subarray(0, nLen), off);
  return slab;
}

/**
 * v5 S2C_PLAYER_META Batch Assembler (O(K) pure memcpy from pre-encoded player slabs — < 0.01 ms for 64 players!).
 */
export function encodePlayerMetaBatchFromSlabs(slabs: readonly Uint8Array[], copy = true): Uint8Array {
  const count = Math.min(65535, slabs.length);
  let payloadBytes = 0;
  for (let i = 0; i < count; i++) payloadBytes += slabs[i].byteLength;
  const needed = 5 + payloadBytes;
  metaScratchBuf = ensureBuf(metaScratchBuf, needed);
  const buf = metaScratchBuf;
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  view.setUint16(0, BINARY_TICK_MAGIC, false);
  view.setUint8(2, BINARY_PLAYER_META_VERSION);
  view.setUint16(3, count, true);
  let off = 5;
  for (let i = 0; i < count; i++) {
    const s = slabs[i];
    buf.set(s, off);
    off += s.byteLength;
  }
  return copy ? buf.slice(0, off) : buf.subarray(0, off);
}

export function encodePlayerMetaBinary(entries: readonly PlayerMetaEntry[]): Uint8Array {
  const slabs: Uint8Array[] = new Array(entries.length);
  for (let i = 0; i < entries.length; i++) {
    slabs[i] = encodeSinglePlayerMetaSlab(entries[i]);
  }
  return encodePlayerMetaBatchFromSlabs(slabs, true);
}

export function decodePlayerMetaBinary(input: ArrayBuffer | Uint8Array): PlayerMetaEntry[] {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let off = 0;

  const magic = view.getUint16(off, false); off += 2;
  if (magic !== BINARY_TICK_MAGIC) throw new Error(`Invalid S2C_PLAYER_META magic: 0x${magic.toString(16)}`);
  const ver = view.getUint8(off); off += 1;
  if (ver !== BINARY_PLAYER_META_VERSION) throw new Error(`Invalid S2C_PLAYER_META version: ${ver}`);

  const count = view.getUint16(off, true); off += 2;
  const entries: PlayerMetaEntry[] = new Array(count);
  for (let i = 0; i < count; i++) {
    const id = view.getUint32(off, true); off += 4;
    const metaVersion = view.getUint16(off, true); off += 2;
    const appearance = unpackAppearance(view.getUint32(off, true)); off += 4;
    const equipMask = view.getUint16(off, true); off += 2;
    const visibleEquip: Partial<Record<EquipmentSlot, number>> = {};
    for (let s = 0; s < VISIBLE_EQUIP_SLOTS.length; s++) {
      if (equipMask & (1 << s)) {
        visibleEquip[VISIBLE_EQUIP_SLOTS[s]] = view.getUint16(off, true);
        off += 2;
      }
    }
    const nLenPacked = view.getUint8(off); off += 1;
    const isAdmin = (nLenPacked & 0x80) !== 0;
    const nLen = nLenPacked & 0x7f;
    const name = textDecoder.decode(bytes.subarray(off, off + nLen)); off += nLen;
    entries[i] = { id, metaVersion, name, appearance, visibleEquip, isAdmin };
  }
  return entries;
}

// ============================================================================
// FULL TYPED JSON C2S & S2C PROTOCOL MESSAGES
// ============================================================================

export type C2SMessage =
  | { t: 'auth_register'; username: string; password: string; skipTutorial?: boolean }
  | { t: 'auth_login'; username: string; password: string }
  | { t: 'logout' }
  | { t: 'ping'; ts: number }

  | { t: 'makeover_accept'; appearance: PlayerAppearance }
  | { t: 'tutorial_tab_opened'; tab: HudTabId }
  | { t: 'tutorial_veteran_skip' }
  | { t: 'skip_tutorial' }

  | { t: 'walk'; x: number; z: number }
  | { t: 'toggle_run'; enabled?: boolean }
  | { t: 'interact_object'; objectId: number; action: string }
  | { t: 'interact_wall'; wallId: number; action: string }
  | { t: 'interact_npc'; npcId: number; action: string }
  | { t: 'interact_ground'; groundId: number; action: 'Take' | 'Examine' }
  | { t: 'interact_player'; playerId: number; action: 'Follow' | 'Trade' | 'Attack' | 'Examine' }
  | { t: 'climb_choice'; objectId: number; direction: 'up' | 'down' }

  | { t: 'inv_use'; slot: number; action: 'Eat' | 'Drink' | 'Bury' | 'Wear' | 'Wield' | 'Search' | 'Drop' | 'Examine' }
  | { t: 'inv_swap'; fromSlot: number; toSlot: number }
  | { t: 'equip_remove'; equipSlot: keyof EquipmentMap }
  | { t: 'item_on_item'; fromSlot: number; toSlot: number }
  | { t: 'item_on_object'; slot: number; objectId: number }
  | { t: 'item_on_npc'; slot: number; npcId: number }

  | { t: 'set_combat_style'; style: CombatStyle }
  | { t: 'toggle_special' }
  | { t: 'toggle_auto_retaliate'; enabled: boolean }
  | { t: 'toggle_prayer'; prayerId: PrayerId }
  | { t: 'toggle_quick_prayers' }
  | { t: 'set_quick_prayers'; prayers: PrayerId[] }
  | { t: 'cast_spell_npc'; spellId: SpellId; npcId: number }
  | { t: 'cast_spell_player'; spellId: SpellId; targetPlayerId: number }
  | { t: 'cast_spell_ground'; spellId: SpellId; groundId: number }
  | { t: 'cast_spell_item'; spellId: SpellId; slot: number }
  | { t: 'cast_teleport'; spellId: SpellId }
  | { t: 'set_autocast'; spellId: SpellId | null }

  | { t: 'makex_confirm'; recipeId: string; qty: number }
  | { t: 'smith_anvil'; recipeId: string; qty: number }
  | { t: 'tan_hide'; recipeId: string; qty: number }
  | { t: 'craft_jewellery'; recipeId: string; qty: number }

  | { t: 'dialogue_continue' }
  | { t: 'dialogue_option'; optionId: string }
  | { t: 'dialogue_input'; value: string }
  | { t: 'close_modal' }

  | { t: 'bank_deposit'; invSlot: number; qty: number | 'all'; tab?: number }
  | { t: 'bank_withdraw'; bankIndex: number; qty: number | 'all'; asNote?: boolean }
  | { t: 'bank_deposit_inventory' }
  | { t: 'bank_deposit_equipment' }
  | { t: 'bank_move'; fromIndex: number; toIndex: number; mode: 'swap' | 'insert'; targetTab?: number }
  | { t: 'bank_settings'; withdrawAsNote?: boolean; rearrangeMode?: 'swap' | 'insert'; defaultQty?: 1 | 5 | 10 | 'X' | 'all'; customX?: number; placeholders?: boolean }
  | { t: 'bank_toggle_placeholders'; enabled: boolean }
  | { t: 'unnote_banker'; invSlot: number; npcId?: number; objectId?: number }

  | { t: 'shop_buy'; shopId: string; itemId: string; qty: number }
  | { t: 'shop_sell'; shopId: string; invSlot: number; qty: number }
  | { t: 'shop_value'; shopId: string; itemId?: string; invSlot?: number }

  | { t: 'canoe_travel'; stationId: string; tier: 'log' | 'dugout' | 'stable' | 'waka'; destId: string }
  | { t: 'stronghold_answer'; doorId: number; optionIndex: number }
  | { t: 'makeover_salon'; mode: 'hair' | 'clothes' | 'makeover'; appearance: PlayerAppearance }
  | { t: 'items_kept_on_death_req' }
  | { t: 'gravestone_interact'; action: 'loot' | 'check' | 'examine' }
  | { t: 'gravestone_take'; index: number; autoEquip?: boolean }
  | { t: 'gravestone_take_all'; autoEquip?: boolean }
  | { t: 'death_office_open_req' }
  | { t: 'death_office_take'; index: number; autoEquip?: boolean }
  | { t: 'death_office_take_all'; autoEquip?: boolean }
  | { t: 'death_office_summon_gravestone' }
  | { t: 'death_coffer_deposit'; amountGp: number }

  | { t: 'trade_request'; targetPlayerId: number }
  | { t: 'trade_accept_request'; fromPlayerId: number }
  | { t: 'trade_offer'; invSlot: number; qty: number | 'all' }
  | { t: 'trade_remove'; offerIndex: number; qty: number | 'all' }
  | { t: 'trade_accept' }
  | { t: 'trade_decline' }

  | { t: 'ge_open' }
  | { t: 'ge_place_offer'; slot: number; side: GeOfferSide; itemId: string; qty: number; limitPrice: number }
  | { t: 'ge_abort_offer'; slot: number }
  | { t: 'ge_collect'; slot: number; toBank?: boolean; asNotes?: boolean }
  | { t: 'ge_collect_all'; toBank?: boolean }
  | { t: 'ge_search'; query: string }

  | { t: 'chat_public'; text: string }
  | { t: 'chat_pm'; toUsername: string; text: string }
  | { t: 'friend_add'; username: string }
  | { t: 'friend_remove'; username: string }
  | { t: 'ignore_add'; username: string }
  | { t: 'ignore_remove'; username: string }
  | { t: 'emote'; animId: AnimId; emoteId?: string }
  | { t: 'music_unlock'; trackId: string }
  | { t: 'meta_req'; ids: number[] }
  | { t: 'command'; text: string }
  | { t: 'toggle_spectator'; enabled?: boolean; x?: number; z?: number; plane?: Plane }
  | { t: 'spectator_move'; x: number; z: number; plane?: Plane; flyY?: number; facing?: number }
  | { t: 'spectator_speed'; speed: number };

export interface ChatMessageEvent {
  channel: 'game' | 'public' | 'private_in' | 'private_out' | 'trade' | 'alert' | 'milestone';
  from?: string;
  fromPlayerId?: number;
  isAdmin?: boolean;
  text: string;
  ts: number;
}

export interface FriendEntry {
  username: string;
  online: boolean;
  world?: string;
}

export interface FullPlayerSyncPayload {
  playerId: number;
  username: string;
  displayName: string;
  rights: number;
  isAdmin?: boolean;
  x: number;
  z: number;
  plane: Plane;
  tutorialStep: TutorialStep;
  hintArrow: HintArrowState;
  appearance: PlayerAppearance;
  needsMakeover: boolean;
  skills: PlayerSkills;
  combatLevel: number;
  totalLevel: number;
  currentHp: number;
  currentPrayer: number;
  runEnergy: number;
  runEnabled: boolean;
  specialEnergy: number;
  specArmed: boolean;
  autoRetaliate: boolean;
  combatStyle: CombatStyle;
  autocastSpell: SpellId | null;
  activePrayers: PrayerId[];
  quickPrayers: PrayerId[];
  inventory: (ItemStack | null)[];
  equipment: EquipmentMap;
  weightKg: number;
  quests: Record<QuestId, number>;
  questPoints: number;
  friends: FriendEntry[];
  ignores: string[];
  unlockedTracks: string[];
  homeTpReadyAt: number;
  lastLoginAt: number;
  onlineCount: number;
  skulled?: boolean;
  multiCombat?: boolean;
  spectator?: boolean;
  flyY?: number;
  flySpeed?: number;
  frozen?: boolean;
}

export interface ServerBonusEvent {
  id: string;
  kind: 'xp_boost' | 'drop_rate' | 'gold_boost';
  label: string;
  multiplier: number;
  skill?: SkillId | 'all';
  startedAt: number;
  endsAt: number;
  createdBy: string;
}

export type S2CMessage =
  | { t: 'auth_error'; message: string }
  | { t: 'auth_ok'; state: FullPlayerSyncPayload }
  | { t: 'pong'; ts: number; serverTs: number }
  | { t: 'state_sync'; state: Partial<FullPlayerSyncPayload> }
  | { t: 'inventory_sync'; inventory: (ItemStack | null)[]; weightKg: number }
  | { t: 'equipment_sync'; equipment: EquipmentMap; weightKg: number; combatStyle: CombatStyle }
  | { t: 'skills_sync'; skills: PlayerSkills; combatLevel: number; totalLevel: number }
  | { t: 'prayers_sync'; activePrayers: PrayerId[]; currentPrayer: number }
  | { t: 'quests_sync'; quests: Record<QuestId, number>; questPoints: number }
  | { t: 'tutorial_sync'; step: TutorialStep; hintArrow: HintArrowState; needsMakeover?: boolean }
  | { t: 'level_up'; skill: SkillId; newLevel: number; combatLevel: number }
  | { t: 'quest_complete'; questId: QuestId; title: string; questPointsAwarded: number; rewardLines: string[] }
  | { t: 'chat'; msg: ChatMessageEvent }
  | { t: 'public_chat_batch'; items: ChatMessageEvent[] }
  | { t: 'sfx'; sound: string; x?: number; z?: number }
  | { t: 'dialogue'; dialogue: DialogueState | null }
  | { t: 'climb_prompt'; prompt: ClimbChoicePrompt | null }
  | { t: 'makex_prompt'; prompt: MakeXPrompt | null }
  | { t: 'smithing_open'; barItemId: string; barCount: number; smithingLevel: number }
  | { t: 'tanning_open'; cowhideCount: number; coins: number }
  | { t: 'bank_open'; bank: BankTabState }
  | { t: 'bank_close' }
  | { t: 'shop_open'; shop: ShopViewState }
  | { t: 'shop_close' }
  | { t: 'trade_state'; trade: TradeScreenState | null }
  | { t: 'ge_state'; slots: GeOfferState[]; guidePrices: Record<string, number> }
  | { t: 'ge_search_results'; results: { itemId: string; name: string; guidePrice: number }[] }
  | { t: 'friends_sync'; friends: FriendEntry[]; ignores: string[] }
  | { t: 'clue_scroll_open'; title: string; hint: string; stepIndex: number; totalSteps: number; mapRegion?: string }
  | { t: 'canoe_open'; stationId: string; woodcuttingLevel: number }
  | { t: 'jewellery_open'; goldBars: number; silverBars: number; craftingLevel: number; availableGems: string[] }
  | {
      t: 'kept_on_death_open';
      skulled: boolean;
      protectItem: boolean;
      wildernessLevel: number;
      kept: ItemStack[];
      lost: ItemStack[];
      riskValueGp: number;
      gravestoneFeeGp?: number;
      isSafeArea?: boolean;
      goesToGravestone?: boolean;
    }
  | { t: 'gravestone_sync'; gravestone: GravestoneSummary | null; deathOfficeCount: number; cofferGp: number }
  | { t: 'gravestone_open'; gravestone: GravestoneSummary }
  | { t: 'death_office_open'; office: DeathOfficeSummary }
  | { t: 'stronghold_quiz_open'; doorId: number; floor: 1 | 2 | 3 | 4; question: string; options: string[] }
  | { t: 'makeover_salon_open'; mode: 'hair' | 'clothes' | 'makeover'; costGp: number; appearance: PlayerAppearance }
  | { t: 'modal_close' }
  | { t: 'spectator_state'; spectator: boolean; flyY: number; flySpeed: number; plane: Plane; x: number; z: number }
  | {
      t: 'admin_fx';
      kind: 'clear_chat' | 'title_banner' | 'events_sync' | 'frozen_state';
      title?: string;
      subtitle?: string;
      events?: ServerBonusEvent[];
      frozen?: boolean;
    }
  | { t: 'logout_ok' };
