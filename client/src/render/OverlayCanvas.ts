// High-DPI Crisp 2007 OSRS In-World Canvas2D Overlay (PixiJS 3D Projection)
// Renders:
// - Classic 30x5 px green/red Overhead HP Bars (cap 32, selfId prioritized)
// - Authentic 24x24 px Starburst Hitsplats (Blue 0 Miss, Crimson Damage, Green Poison, Purple Heal, Gold-Edged Max; stored<=96, drawn<=48)
// - Crisp 24x24 px Overhead Protection Prayer Icons (Melee, Missiles, Magic; cap 32)
// - Iconic 2007 Overhead Public Chat (12 colors x 6 effects, stored<=48 LRU preserving selfId, drawn<=18 w/ 2-row vertical de-overlap!)
// - Animated 4-Frame Yellow X (walk) & Red X (action) Click Crosshairs (cap 16)!

import {
  GravestoneSummary,
  HitsplatEvent,
  HitsplatKind,
  OverheadChat,
  Plane,
  WorldMapData,
  getTileHeight,
} from '../../../shared/index.js';
import { getLang, tDialogue } from '../i18n/index.js';
import type { SceneManager, ScreenProjectionOut } from './SceneManager.js';
import type { TrackedPlayerVisual } from './CharacterRenderer.js';
import type { TrackedNpcVisual } from './NpcRenderer.js';
import type { TrackedGroundItemVisual } from './GroundItemRenderer.js';
import type { GroundMarkerDef, HintArrowWorldTarget, QuestBeaconTarget } from './VfxRenderer.js';

interface ActiveHitsplat {
  targetKind: 0 | 1;
  targetId: number;
  damage: number;
  hitType: number;
  createdMs: number;
  expiresMs: number;
}

interface ActiveOverheadChat {
  entityKind: 0 | 1;
  entityId: number;
  color: number;
  effect: number;
  text: string;
  createdMs: number;
  expiresMs: number;
}

interface ActiveClickCrosshair {
  x: number;
  y: number;
  kind: 'yellow' | 'red';
  createdMs: number;
  durationMs: number;
}

const CHAT_SOLID_COLORS = [
  '#FFFF00', // 0: yellow (default)
  '#FF0000', // 1: red
  '#00FF00', // 2: green
  '#00FFFF', // 3: cyan
  '#FF00FF', // 4: purple
  '#FFFFFF', // 5: white
] as const;

type RgbTriplet = readonly [number, number, number];

const GLOW1_STOPS: readonly RgbTriplet[] = [
  [255, 0, 0],     // #ff0000 red
  [255, 128, 0],   // #ff8000 orange
  [255, 255, 0],   // #ffff00 yellow
  [0, 255, 0],     // #00ff00 green
  [0, 255, 255],   // #00ffff cyan
];

const GLOW2_STOPS: readonly RgbTriplet[] = [
  [255, 0, 0],     // #ff0000 red
  [255, 0, 255],   // #ff00ff magenta
  [0, 0, 255],     // #0000ff blue
  [128, 0, 0],     // #800000 maroon
];

const GLOW3_STOPS: readonly RgbTriplet[] = [
  [255, 255, 255], // #ffffff white
  [0, 255, 0],     // #00ff00 green
  [255, 255, 255], // #ffffff white
  [0, 255, 255],   // #00ffff cyan
];

function sampleColorCycle(stops: readonly RgbTriplet[], phase: number): string {
  const n = stops.length;
  const wrapped = ((phase % n) + n) % n;
  const i0 = Math.floor(wrapped);
  const i1 = (i0 + 1) % n;
  const t = wrapped - i0;
  const a = stops[i0];
  const b = stops[i1];
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  return `rgb(${r},${g},${bl})`;
}

export function resolveOverheadChatColor(colorCode: number, ageSec: number): string {
  if (colorCode >= 0 && colorCode < CHAT_SOLID_COLORS.length) {
    return CHAT_SOLID_COLORS[colorCode];
  }
  const flashOdd = Math.floor(ageSec / 0.3) % 2 === 1;
  switch (colorCode) {
    case 6: // flash1: red <-> yellow
      return flashOdd ? '#FFFF00' : '#FF0000';
    case 7: // flash2: blue <-> cyan
      return flashOdd ? '#00FFFF' : '#0000FF';
    case 8: // flash3: dark green <-> light green
      return flashOdd ? '#80FF80' : '#00B000';
    case 9: // glow1: red -> orange -> yellow -> green -> cyan
      return sampleColorCycle(GLOW1_STOPS, ageSec * 1.35);
    case 10: // glow2: red -> magenta -> blue -> maroon
      return sampleColorCycle(GLOW2_STOPS, ageSec * 1.25);
    case 11: // glow3: white -> green -> white -> cyan
      return sampleColorCycle(GLOW3_STOPS, ageSec * 1.25);
    default:
      return '#FFFF00';
  }
}

const HITSPLAT_LIFETIME_MS = 1250;
const CHAT_LIFETIME_MS = 3600;
const HP_BAR_LINGER_MS = 5000;

const MAX_STORED_CHATS = 48;
const MAX_DRAWN_CHATS_PER_FRAME = 18;
const MAX_DRAWN_HP_BARS = 32;
const MAX_DRAWN_PRAYER_ICONS = 32;
const MAX_DRAWN_SKULLS = 32;
const MAX_DRAWN_ADMIN_BADGES = 16;
const MAX_STORED_HITSPLATS = 96;
const MAX_DRAWN_HITSPLATS = 48;
const MAX_CLICK_CROSSHAIRS = 16;
const MAX_DRAWN_GROUND_ITEM_LABELS = 28;
const MAX_GROUND_LABELS_PER_TILE = 5;
const CHAT_MAX_STACK_ROWS = 2;
const CHAT_ROW_STEP_PX = 15;

interface GroundLabelEntry {
  item: TrackedGroundItemVisual;
  totalGp: number;
  label: string;
  color: string;
  tileKey: number;
}

function formatCompactGp(n: number): string {
  if (n >= 10_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2).replace(/\.00$/, '')}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(Math.round(n));
}

function resolveGroundItemTierColor(totalGp: number): string {
  if (totalGp >= 1_000_000) return '#FFD700'; // 1M+ Gold
  if (totalGp >= 100_000) return '#D070FF'; // 100K+ Violet
  if (totalGp >= 10_000) return '#44E5FF'; // 10K+ Cyan
  if (totalGp >= 1_000) return '#66FF66'; // 1K+ Green
  return '#FFFFFF'; // <1K Crisp White
}

interface ScreenBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export class OverlayCanvas {
  public readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private width = 1;
  private height = 1;
  private dpr = 1;
  private selfId = 0;

  private readonly hitsplats: ActiveHitsplat[] = [];
  private readonly chats = new Map<number, ActiveOverheadChat>();
  private readonly crosshairs: ActiveClickCrosshair[] = [];

  // Reused per-frame scratch buffers (zero GC churn even under 10k-player worst-case storms!)
  private readonly splatStackCounts = new Map<number, number>();
  private readonly projOut: ScreenProjectionOut = { x: 0, y: 0, visible: false };
  private readonly placedChatBoxes: ScreenBox[] = Array.from({ length: MAX_DRAWN_CHATS_PER_FRAME }, () => ({
    x1: 0,
    y1: 0,
    x2: 0,
    y2: 0,
  }));
  private readonly orderedChatsBuf: ActiveOverheadChat[] = [];

  private lastDrawnChats = 0;
  private lastDrawnHpBars = 0;
  private lastDrawnHitsplats = 0;
  private touchHoldRing: { x: number; y: number; progress: number } | null = null;
  private groundItemsOverlayEnabled = true;
  private readonly groundLabelsBuf: GroundLabelEntry[] = [];
  private readonly groundTileStacks = new Map<number, number>();
  private readonly groundTileAnchors = new Map<number, { x: number; y: number } | null>();
  private worldMap: WorldMapData | null = null;
  private activePlane: Plane = 0;
  private groundMarkers: readonly GroundMarkerDef[] = [];
  private questHelperTarget: QuestBeaconTarget | null = null;
  private hintArrowTarget: HintArrowWorldTarget | null = null;
  private gravestoneState: GravestoneSummary | null = null;
  private gravestoneSyncedAtMs = 0;

  constructor(parent: HTMLElement) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'osrs-world-overlay';
    this.canvas.style.position = 'absolute';
    this.canvas.style.inset = '0';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.pointerEvents = 'none';
    this.canvas.style.zIndex = '5';
    parent.appendChild(this.canvas);

    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to initialize 2D context for OverlayCanvas');
    }
    this.ctx = ctx;
    this.resize(parent.clientWidth || window.innerWidth, parent.clientHeight || window.innerHeight);
  }

  public resize(cssWidth: number, cssHeight: number): void {
    if (!Number.isFinite(cssWidth) || !Number.isFinite(cssHeight)) return;
    this.width = Math.max(1, Math.round(cssWidth));
    this.height = Math.max(1, Math.round(cssHeight));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
  }

  public setSelfId(id: number): void {
    this.selfId = id;
  }

  public setTouchHoldIndicator(x: number, y: number, progress: number): void {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(progress)) return;
    const p = Math.max(0, Math.min(1, progress));
    if (!this.touchHoldRing) {
      this.touchHoldRing = { x, y, progress: p };
    } else {
      this.touchHoldRing.x = x;
      this.touchHoldRing.y = y;
      this.touchHoldRing.progress = p;
    }
  }

  public clearTouchHoldIndicator(): void {
    this.touchHoldRing = null;
  }

  public getOverlayMetrics(): {
    storedChats: number;
    storedHitsplats: number;
    lastDrawnChats: number;
    lastDrawnHpBars: number;
    lastDrawnHitsplats: number;
  } {
    return {
      storedChats: this.chats.size,
      storedHitsplats: this.hitsplats.length,
      lastDrawnChats: this.lastDrawnChats,
      lastDrawnHpBars: this.lastDrawnHpBars,
      lastDrawnHitsplats: this.lastDrawnHitsplats,
    };
  }

  public pushHitsplats(events: readonly HitsplatEvent[]): void {
    const now = performance.now();
    for (let i = 0; i < events.length; i++) {
      const h = events[i];
      this.hitsplats.push({
        targetKind: h.targetKind,
        targetId: h.targetId,
        damage: h.damage,
        hitType: h.hitType,
        createdMs: now,
        expiresMs: now + HITSPLAT_LIFETIME_MS,
      });
    }
    // Cap stored hitsplats at MAX_STORED_HITSPLATS (96), always preserving local player selfId hitsplats!
    if (this.hitsplats.length > MAX_STORED_HITSPLATS) {
      let toDrop = this.hitsplats.length - MAX_STORED_HITSPLATS;
      let writeIdx = 0;
      for (let i = 0; i < this.hitsplats.length; i++) {
        const h = this.hitsplats[i];
        const isSelf = this.selfId !== 0 && h.targetKind === 0 && h.targetId === this.selfId;
        if (toDrop > 0 && !isSelf) {
          toDrop--;
          continue;
        }
        this.hitsplats[writeIdx++] = h;
      }
      this.hitsplats.length = writeIdx;
      if (this.hitsplats.length > MAX_STORED_HITSPLATS) {
        this.hitsplats.splice(0, this.hitsplats.length - MAX_STORED_HITSPLATS);
      }
    }
  }

  public pushOverheadChats(events: readonly OverheadChat[]): void {
    const now = performance.now();
    for (let i = 0; i < events.length; i++) {
      const c = events[i];
      const key = c.entityId * 2 + c.entityKind;
      // Refresh LRU insertion order so newest speakers stay at the tail of Map iteration order!
      if (this.chats.has(key)) {
        this.chats.delete(key);
      }
      const displayText = c.entityKind === 1 ? tDialogue(c.text) : c.text;
      this.chats.set(key, {
        entityKind: c.entityKind,
        entityId: c.entityId,
        color: c.color,
        effect: c.effect,
        text: displayText.length > 80 ? displayText.slice(0, 80) : displayText,
        createdMs: now,
        expiresMs: now + CHAT_LIFETIME_MS,
      });
    }
    // LRU eviction above MAX_STORED_CHATS (48), always preserving local player selfId!
    while (this.chats.size > MAX_STORED_CHATS) {
      let evicted = false;
      for (const [k, chat] of this.chats) {
        if (this.selfId !== 0 && chat.entityKind === 0 && chat.entityId === this.selfId) {
          continue;
        }
        this.chats.delete(k);
        evicted = true;
        break;
      }
      if (!evicted) break;
    }
  }

  public triggerClickCrosshair(localX: number, localY: number, kind: 'yellow' | 'red'): void {
    if (!Number.isFinite(localX) || !Number.isFinite(localY)) return;
    this.crosshairs.push({
      x: localX,
      y: localY,
      kind,
      createdMs: performance.now(),
      durationMs: 360,
    });
    if (this.crosshairs.length > MAX_CLICK_CROSSHAIRS) {
      this.crosshairs.splice(0, this.crosshairs.length - MAX_CLICK_CROSSHAIRS);
    }
  }

  private project(
    sceneManager: SceneManager,
    wx: number,
    wy: number,
    wz: number
  ): ScreenProjectionOut {
    sceneManager.projectWorldToScreen(wx, wy, wz, this.projOut);
    if (!this.projOut.visible) {
      return this.projOut;
    }
    const viewW = sceneManager.view.width || this.width;
    const viewH = sceneManager.view.height || this.height;
    const sx = viewW === this.width ? this.projOut.x : (this.projOut.x / viewW) * this.width;
    const sy = viewH === this.height ? this.projOut.y : (this.projOut.y / viewH) * this.height;
    if (!Number.isFinite(sx) || !Number.isFinite(sy)) {
      this.projOut.visible = false;
      return this.projOut;
    }
    this.projOut.x = Math.round(sx);
    this.projOut.y = Math.round(sy);
    this.projOut.visible = sx >= -120 && sx <= this.width + 120 && sy >= -60 && sy <= this.height + 60;
    return this.projOut;
  }

  private getNpcHeadHeight(n: TrackedNpcVisual): number {
    const mId = n.resolvedModelId || n.archetype.modelId;
    const scale = n.archetype.scale ?? 1.0;
    if (mId === 'tztok_jad') return 3.35 * scale;
    if (mId === 'general_graardor') return 3.18 * scale;
    if (mId === 'king_black_dragon') return 2.85 * scale;
    if (mId === 'elvarg_dragon' || mId === 'red_dragon') return 2.65 * scale;
    if (mId === 'blue_dragon') return 2.55 * scale;
    if (mId === 'greater_demon') return 3.65 * scale;
    if (mId === 'lesser_demon') return 3.35 * scale;
    if (mId === 'ogress' || mId === 'cyclops') return 2.65 * scale;
    if (mId === 'moss_giant' || mId === 'hill_giant' || mId === 'ice_giant') return 2.85 * scale;
    if (mId === 'abyssal_demon' || mId === 'gargoyle') return 2.55 * scale;
    if (mId === 'giant_mole') return 1.95 * scale;
    if (mId === 'barrows_brother') return 2.25 * scale;
    if (mId === 'death_reaper') return 2.2 * scale;
    if (mId === 'unicorn') return 2.15 * scale;
    if (mId === 'bear') return 1.65 * scale;
    if (mId === 'catablepon') return 1.62 * scale;
    if (mId === 'hellhound') return 1.55 * scale;
    if (mId === 'goblin_lvl5') return 1.72 * scale;
    if (mId === 'goblin') return 1.52 * scale;
    if (mId === 'dwarf') return Math.max(0.95, 1.48 * scale);
    if (mId === 'cow') return 1.44 * scale;
    if (mId === 'giant_frog') return 1.35 * scale;
    if (mId === 'wolf') return Math.max(0.85, 1.22 * scale);
    if (mId === 'imp') return 1.12 * scale;
    if (mId === 'sheep_woolly' || mId === 'sheep_sheared') return 1.08 * scale;
    if (mId === 'flesh_crawler') return 0.95 * scale;
    if (mId === 'scorpion') return 0.94 * scale;
    if (mId === 'chicken') return 0.78 * scale;
    if (mId === 'giant_spider') return Math.max(0.55, 0.78 * scale);
    if (mId === 'seagull') return 0.72 * scale;
    if (mId === 'giant_rat' || mId === 'rat') return Math.max(0.55, 0.72 * scale);
    if (mId === 'duck') return 0.64 * scale;
    if (mId === 'frog') return 0.62 * scale;
    return (n.archetype.size === 2 ? 2.15 : 1.92) * scale;
  }

  private getNpcTorsoHeight(n: TrackedNpcVisual): number {
    return Math.max(0.35, this.getNpcHeadHeight(n) * 0.56);
  }

  public setGroundItemsOverlayEnabled(enabled: boolean): void {
    this.groundItemsOverlayEnabled = enabled;
  }

  public setWorldMap(worldMap: WorldMapData): void {
    this.worldMap = worldMap;
  }

  public setActivePlane(plane: Plane): void {
    this.activePlane = plane;
  }

  public setGroundMarkers(markers: readonly GroundMarkerDef[]): void {
    this.groundMarkers = markers;
  }

  public setQuestHelperTarget(target: QuestBeaconTarget | null): void {
    this.questHelperTarget = target;
  }

  public setHintArrowTarget(target: HintArrowWorldTarget | null): void {
    this.hintArrowTarget = target;
  }

  public setGravestone(gravestone: GravestoneSummary | null, syncedAtMs = performance.now()): void {
    this.gravestoneState = gravestone;
    this.gravestoneSyncedAtMs = syncedAtMs;
  }

  public render(
    sceneManager: SceneManager,
    players: Iterable<TrackedPlayerVisual>,
    npcs: Iterable<TrackedNpcVisual>,
    getPlayer: (id: number) => TrackedPlayerVisual | undefined,
    getNpc: (id: number) => TrackedNpcVisual | undefined,
    groundItems?: Iterable<TrackedGroundItemVisual>
  ): void {
    // Auto-sync canvas size & DPR on live Mobile orientation flips, Desktop<->Mobile switch, or monitor DPR change!
    const clientW = Math.round(this.canvas.clientWidth);
    const clientH = Math.round(this.canvas.clientHeight);
    const curDpr = Math.min(window.devicePixelRatio || 1, 2);
    if (clientW > 0 && clientH > 0 && (clientW !== this.width || clientH !== this.height || curDpr !== this.dpr)) {
      this.resize(clientW, clientH);
    }

    const now = performance.now();
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    let hpBarsDrawn = 0;
    let prayersDrawn = 0;
    let skullsDrawn = 0;
    let adminBadgesDrawn = 0;

    // 1. Players: Overhead HP Bars, Protection Prayer Icons, Wilderness PK Skulls & Golden Admin Crowns (selfId first!)
    const renderPlayerOverhead = (p: TrackedPlayerVisual): void => {
      if (p.tier === 0) return;
      const wantsHp =
        !p.state.dead &&
        (p.state.inCombat || p.state.hp < p.state.maxHp || now - p.lastCombatMs < HP_BAR_LINGER_MS);
      const wantsPrayer = p.state.overheadPrayer > 0 && !p.state.dead;
      const wantsSkull = Boolean(p.state.skulled) && !p.state.dead;
      const adminName = p.state.name ? p.state.name.trim() : '';
      const wantsAdmin = Boolean(p.state.isAdmin) && adminName.length > 0 && !p.state.dead;
      const showHp = wantsHp && hpBarsDrawn < MAX_DRAWN_HP_BARS;
      const showPrayer = wantsPrayer && prayersDrawn < MAX_DRAWN_PRAYER_ICONS;
      const showSkull = wantsSkull && skullsDrawn < MAX_DRAWN_SKULLS;
      const showAdmin = wantsAdmin && adminBadgesDrawn < MAX_DRAWN_ADMIN_BADGES;
      if (!showHp && !showPrayer && !showSkull && !showAdmin) return;

      const head = this.project(sceneManager, p.worldX, p.worldY + 1.92, p.worldZ);
      if (!head.visible) return;

      let topY = head.y - 6;
      if (showHp) {
        this.drawHpBar(ctx, head.x, topY, p.state.hp, p.state.maxHp);
        hpBarsDrawn++;
        topY -= 8;
      }
      if (showPrayer) {
        this.drawPrayerIcon(ctx, head.x, topY - 12, p.state.overheadPrayer);
        prayersDrawn++;
        topY -= 24;
      }
      if (showSkull) {
        this.drawPkSkullIcon(ctx, head.x, topY - 10);
        skullsDrawn++;
        topY -= 18;
      }
      if (showAdmin) {
        this.drawAdminNameplate(ctx, head.x, topY - 6, adminName);
        adminBadgesDrawn++;
      }
    };

    const selfVisual = this.selfId !== 0 ? getPlayer(this.selfId) : undefined;
    if (selfVisual) {
      renderPlayerOverhead(selfVisual);
    }
    for (const p of players) {
      if (
        hpBarsDrawn >= MAX_DRAWN_HP_BARS &&
        prayersDrawn >= MAX_DRAWN_PRAYER_ICONS &&
        skullsDrawn >= MAX_DRAWN_SKULLS &&
        adminBadgesDrawn >= MAX_DRAWN_ADMIN_BADGES
      ) {
        break;
      }
      if (p.state.id === this.selfId) continue;
      renderPlayerOverhead(p);
    }

    // 2. NPCs: Overhead HP Bars (shares MAX_DRAWN_HP_BARS = 32 cap)
    if (hpBarsDrawn < MAX_DRAWN_HP_BARS) {
      for (const n of npcs) {
        if (hpBarsDrawn >= MAX_DRAWN_HP_BARS) break;
        if (!n.container || !n.container.visible) continue;
        const showHp =
          !n.state.dead &&
          n.archetype.combatLevel > 0 &&
          (n.state.inCombat || n.state.hp < n.state.maxHp || now - n.lastCombatMs < HP_BAR_LINGER_MS);
        if (!showHp) continue;

        const head = this.project(sceneManager, n.worldX, n.worldY + this.getNpcHeadHeight(n), n.worldZ);
        if (!head.visible) continue;
        this.drawHpBar(ctx, head.x, head.y - 6, n.state.hp, n.state.maxHp);
        hpBarsDrawn++;
      }
    }
    this.lastDrawnHpBars = hpBarsDrawn;

    // 3. Hitsplats (stack up to 2 cleanly on torso center; cap MAX_DRAWN_HITSPLATS = 48, always prioritizing selfId!)
    let activeSplatWrite = 0;
    for (let i = 0; i < this.hitsplats.length; i++) {
      const h = this.hitsplats[i];
      if (h.expiresMs > now) {
        this.hitsplats[activeSplatWrite++] = h;
      }
    }
    this.hitsplats.length = activeSplatWrite;

    this.splatStackCounts.clear();
    let splatsDrawn = 0;

    const tryDrawHitsplat = (h: ActiveHitsplat): void => {
      if (splatsDrawn >= MAX_DRAWN_HITSPLATS) return;
      const key = h.targetId * 2 + h.targetKind;
      const stackIdx = this.splatStackCounts.get(key) ?? 0;
      if (stackIdx >= 2) return;

      let wx: number;
      let wy: number;
      let wz: number;
      if (h.targetKind === 0) {
        const p = getPlayer(h.targetId);
        if (!p || p.tier === 0) return;
        wx = p.worldX;
        wy = p.worldY + 1.08;
        wz = p.worldZ;
      } else {
        const n = getNpc(h.targetId);
        if (!n || !n.container || !n.container.visible) return;
        wx = n.worldX;
        wy = n.worldY + this.getNpcTorsoHeight(n);
        wz = n.worldZ;
      }

      const pos = this.project(sceneManager, wx, wy, wz);
      if (!pos.visible) return;
      this.splatStackCounts.set(key, stackIdx + 1);
      const offsetY = stackIdx === 0 ? 0 : -24;
      this.drawHitsplat(ctx, pos.x, pos.y + offsetY, h.damage, h.hitType);
      splatsDrawn++;
    };

    // Pass 3a: Local player's own hitsplats always render first
    if (this.selfId !== 0) {
      for (let i = this.hitsplats.length - 1; i >= 0 && splatsDrawn < MAX_DRAWN_HITSPLATS; i--) {
        const h = this.hitsplats[i];
        if (h.targetKind === 0 && h.targetId === this.selfId) {
          tryDrawHitsplat(h);
        }
      }
    }
    // Pass 3b: Remaining newest hitsplats up to cap
    for (let i = this.hitsplats.length - 1; i >= 0 && splatsDrawn < MAX_DRAWN_HITSPLATS; i--) {
      const h = this.hitsplats[i];
      if (this.selfId !== 0 && h.targetKind === 0 && h.targetId === this.selfId) continue;
      tryDrawHitsplat(h);
    }
    this.lastDrawnHitsplats = splatsDrawn;

    // 4. Overhead Public Chat (max 18 drawn/frame, self first + newest first, screen-space vertical de-overlap max 2 rows!)
    this.orderedChatsBuf.length = 0;
    let selfChat: ActiveOverheadChat | null = null;
    for (const [key, chat] of this.chats) {
      if (chat.expiresMs <= now) {
        this.chats.delete(key);
        continue;
      }
      if (this.selfId !== 0 && chat.entityKind === 0 && chat.entityId === this.selfId) {
        selfChat = chat;
      } else {
        this.orderedChatsBuf.push(chat);
      }
    }

    let placedChatCount = 0;
    if (selfChat || this.orderedChatsBuf.length > 0) {
      ctx.font = 'bold 12px Verdana, Tahoma, sans-serif';
      ctx.textBaseline = 'middle';
    }

    const tryDrawOverheadChat = (chat: ActiveOverheadChat, forceDraw: boolean): void => {
      if (placedChatCount >= MAX_DRAWN_CHATS_PER_FRAME) return;
      let wx: number;
      let wy: number;
      let wz: number;
      let isAdminSpeaker = false;
      if (chat.entityKind === 0) {
        const p = getPlayer(chat.entityId);
        if (!p || p.tier === 0) return;
        isAdminSpeaker = Boolean(p.state.isAdmin);
        wx = p.worldX;
        wy = p.worldY + (isAdminSpeaker ? 2.34 : 2.18);
        wz = p.worldZ;
      } else {
        const n = getNpc(chat.entityId);
        if (!n || !n.container || !n.container.visible) return;
        wx = n.worldX;
        wy = n.worldY + this.getNpcHeadHeight(n) + 0.25;
        wz = n.worldZ;
      }
      const pos = this.project(sceneManager, wx, wy, wz);
      if (!pos.visible) return;

      const crownPad = isAdminSpeaker ? 16 : 0;
      const measuredW = ctx.measureText(chat.text).width;
      const boxW = (chat.effect === 4 ? 180 : Math.min(260, measuredW + 8)) + crownPad;
      const halfW = boxW * 0.5;
      const baseY = pos.y - 10;

      // Screen-space vertical de-overlap: up to 2 stacked rows (row 0 = baseY, row 1 = baseY - 15px)
      let chosenY = baseY;
      let fits = false;
      for (let row = 0; row < CHAT_MAX_STACK_ROWS; row++) {
        const candY = baseY - row * CHAT_ROW_STEP_PX;
        const x1 = pos.x - halfW;
        const x2 = pos.x + halfW;
        const y1 = candY - 7;
        const y2 = candY + 7;
        let collides = false;
        for (let b = 0; b < placedChatCount; b++) {
          const box = this.placedChatBoxes[b];
          if (x1 < box.x2 && x2 > box.x1 && y1 < box.y2 && y2 > box.y1) {
            collides = true;
            break;
          }
        }
        if (!collides) {
          chosenY = candY;
          fits = true;
          break;
        }
      }

      if (!fits && !forceDraw) return;

      const slot = this.placedChatBoxes[placedChatCount++];
      slot.x1 = pos.x - halfW;
      slot.x2 = pos.x + halfW;
      slot.y1 = chosenY - 7;
      slot.y2 = chosenY + 7;

      if (isAdminSpeaker) {
        const textCenterX = pos.x + crownPad * 0.5;
        const contentW = chat.effect === 4 ? 180 : measuredW;
        this.drawAdminCrownIcon(ctx, textCenterX - contentW * 0.5 - 9, chosenY, 0.92);
        this.drawOverheadChat(ctx, textCenterX, chosenY, chat, now, measuredW);
      } else {
        this.drawOverheadChat(ctx, pos.x, chosenY, chat, now, measuredW);
      }
    };

    if (selfChat) {
      tryDrawOverheadChat(selfChat, true);
    }
    for (let i = this.orderedChatsBuf.length - 1; i >= 0 && placedChatCount < MAX_DRAWN_CHATS_PER_FRAME; i--) {
      tryDrawOverheadChat(this.orderedChatsBuf[i], false);
    }
    this.lastDrawnChats = placedChatCount;

    // 5. RuneLite Ground Items Value Overlay (value-tiered floating tags w/ same-tile stacking!)
    if (this.groundItemsOverlayEnabled && groundItems) {
      this.drawGroundItemsOverlay(ctx, sceneManager, groundItems);
    }

    // 5b. Wave 15 RuneLite Ground Marker Custom Labels & Quest Helper Directional Pointer Pill
    if (this.groundMarkers.length > 0) {
      this.drawGroundMarkerLabels(ctx, sceneManager);
    }
    if (this.questHelperTarget) {
      this.drawQuestHelperIndicator(ctx, sceneManager, this.questHelperTarget);
    }
    // 5c. Wave 18 Always-Visible Off-Screen Hint Arrow Badge & Floating Gravestone (MM:SS) Tag!
    if (this.gravestoneState) {
      this.drawGravestoneTag(ctx, sceneManager, this.gravestoneState, now);
    }
    if (this.hintArrowTarget) {
      this.drawOffscreenHintArrowBadge(ctx, sceneManager, this.hintArrowTarget);
    }

    // 6. Animated Yellow X & Red X Click Crosshairs
    for (let i = this.crosshairs.length - 1; i >= 0; i--) {
      const ch = this.crosshairs[i];
      const elapsed = now - ch.createdMs;
      if (elapsed >= ch.durationMs) {
        this.crosshairs.splice(i, 1);
        continue;
      }
      this.drawClickCrosshair(ctx, ch.x, ch.y, ch.kind, elapsed / ch.durationMs);
    }

    // 7. Crisp Mobile Touch Long-Press Expanding Ring Feedback (#638)
    if (this.touchHoldRing) {
      this.drawTouchHoldRing(ctx, this.touchHoldRing.x, this.touchHoldRing.y, this.touchHoldRing.progress);
    }
  }

  private drawGroundItemsOverlay(
    ctx: CanvasRenderingContext2D,
    sceneManager: SceneManager,
    groundItems: Iterable<TrackedGroundItemVisual>
  ): void {
    this.groundLabelsBuf.length = 0;
    for (const g of groundItems) {
      if (!g.mesh.visible) continue;
      const def = g.itemDef;
      const isCoins = def?.id === 'coins';
      const unitVal = isCoins ? 1 : Math.max(0, def?.value ?? 0);
      const totalGp = unitVal * g.state.qty;
      const baseName = def ? (g.state.noted ? `${def.name} (noted)` : def.name) : `Item #${g.state.itemId}`;
      let label: string;
      if (isCoins) {
        label = `Coins (${formatCompactGp(g.state.qty)})`;
      } else {
        const qtyStr = g.state.qty > 1 ? ` (${formatCompactGp(g.state.qty)})` : '';
        const gpStr = totalGp >= 50 ? ` (${formatCompactGp(totalGp)} gp)` : '';
        label = `${baseName}${qtyStr}${gpStr}`;
      }
      this.groundLabelsBuf.push({
        item: g,
        totalGp,
        label,
        color: resolveGroundItemTierColor(totalGp),
        tileKey: (g.state.z << 12) | g.state.x,
      });
    }
    if (this.groundLabelsBuf.length === 0) return;

    // Sort highest GP value first so rare/valuable loot ALWAYS displays on top of busy piles!
    this.groundLabelsBuf.sort((a, b) => b.totalGp - a.totalGp);
    this.groundTileStacks.clear();
    this.groundTileAnchors.clear();

    ctx.save();
    ctx.font = 'bold 11px Verdana, Tahoma, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    let drawn = 0;
    for (let i = 0; i < this.groundLabelsBuf.length && drawn < MAX_DRAWN_GROUND_ITEM_LABELS; i++) {
      const entry = this.groundLabelsBuf[i];
      const stackIdx = this.groundTileStacks.get(entry.tileKey) ?? 0;
      if (stackIdx >= MAX_GROUND_LABELS_PER_TILE) continue;

      const g = entry.item;
      let anchor = this.groundTileAnchors.get(entry.tileKey);
      if (anchor === undefined) {
        // Project exact shared tile center once per tileKey -> 0px horizontal wobble & exact -17px/row vertical stack!
        const pos = this.project(sceneManager, g.state.x + 0.5, g.worldY + 0.34, g.state.z + 0.5);
        if (
          !pos.visible ||
          pos.x < -80 ||
          pos.x > this.width + 80 ||
          pos.y < -30 ||
          pos.y > this.height + 30
        ) {
          this.groundTileAnchors.set(entry.tileKey, null);
          continue;
        }
        anchor = { x: Math.round(pos.x), y: Math.round(pos.y) };
        this.groundTileAnchors.set(entry.tileKey, anchor);
      } else if (anchor === null) {
        continue;
      }

      this.groundTileStacks.set(entry.tileKey, stackIdx + 1);
      const sx = anchor.x;
      const sy = anchor.y - 8 - stackIdx * 17;
      const textW = ctx.measureText(entry.label).width;
      const pillW = Math.round(textW + 8);
      const pillH = 14;

      ctx.fillStyle = 'rgba(10, 9, 7, 0.56)';
      ctx.fillRect(sx - Math.round(pillW * 0.5), sy - Math.round(pillH * 0.5), pillW, pillH);

      ctx.fillStyle = '#000000';
      ctx.fillText(entry.label, sx + 1, sy + 1);
      ctx.fillStyle = entry.color;
      ctx.fillText(entry.label, sx, sy);
      drawn++;
    }
    ctx.restore();
  }

  private drawGroundMarkerLabels(ctx: CanvasRenderingContext2D, sceneManager: SceneManager): void {
    const fx = sceneManager.focusTarget.x;
    const fz = sceneManager.focusTarget.z;
    const maxDistSq = 56 * 56;
    ctx.save();
    ctx.font = 'bold 11px Verdana, Tahoma, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    let drawn = 0;
    for (let i = 0; i < this.groundMarkers.length && drawn < 24; i++) {
      const m = this.groundMarkers[i];
      if (!m.label || m.plane !== this.activePlane) continue;
      const text = m.label.trim();
      if (!text) continue;
      const wx = m.x + 0.5;
      const wz = m.z + 0.5;
      const dx = wx - fx;
      const dz = wz - fz;
      if (dx * dx + dz * dz > maxDistSq) continue;
      const wy = this.worldMap ? getTileHeight(this.worldMap, m.plane, wx, wz) : 0;
      const pos = this.project(sceneManager, wx, wy + 0.42, wz);
      if (!pos.visible || pos.x < -80 || pos.x > this.width + 80 || pos.y < -30 || pos.y > this.height + 30) {
        continue;
      }

      const sx = Math.round(pos.x);
      const sy = Math.round(pos.y - 10);
      const tw = ctx.measureText(text).width;
      const pw = Math.round(tw + 12);
      const ph = 15;
      const accent = m.color || '#FFD54F';

      ctx.fillStyle = 'rgba(12, 10, 8, 0.72)';
      ctx.fillRect(sx - Math.round(pw * 0.5), sy - Math.round(ph * 0.5), pw, ph);
      ctx.fillStyle = accent;
      ctx.fillRect(sx - Math.round(pw * 0.5), sy - Math.round(ph * 0.5), 2.5, ph);

      ctx.fillStyle = '#000000';
      ctx.fillText(text, sx + 1.5, sy + 1);
      ctx.fillStyle = accent;
      ctx.fillText(text, sx + 0.5, sy);
      drawn++;
    }
    ctx.restore();
  }

  private drawQuestHelperIndicator(
    ctx: CanvasRenderingContext2D,
    sceneManager: SceneManager,
    target: QuestBeaconTarget
  ): void {
    const fx = sceneManager.focusTarget.x;
    const fz = sceneManager.focusTarget.z;
    const wx = target.x + 0.5;
    const wz = target.z + 0.5;
    const dx = wx - fx;
    const dz = wz - fz;
    const dist = Math.round(Math.hypot(dx, dz));
    const samePlane = target.plane === this.activePlane;
    const wy = this.worldMap ? getTileHeight(this.worldMap, target.plane, wx, wz) : 0;
    const pos = this.project(sceneManager, wx, wy + 1.55, wz);

    const safeMinX = 64;
    const safeMaxX = Math.max(safeMinX + 40, this.width - 64);
    const safeMinY = 66;
    const safeMaxY = Math.max(safeMinY + 40, this.height - 155);
    const onScreen =
      samePlane &&
      pos.visible &&
      pos.x >= safeMinX &&
      pos.x <= safeMaxX &&
      pos.y >= safeMinY &&
      pos.y <= safeMaxY;

    const isCyan = target.color === 'cyan';
    const borderStroke = isCyan ? '#00E5FF' : '#FFD54F';
    const textFill = isCyan ? '#8CF4FF' : '#FFE47A';
    const cleanLabel = (target.label ?? '').trim();

    ctx.save();
    ctx.font = 'bold 11px Verdana, Tahoma, sans-serif';
    ctx.textBaseline = 'middle';

    if (onScreen && dist <= 38) {
      if (!cleanLabel) {
        ctx.restore();
        return;
      }
      // Crisp floating cyan/gold objective tag cleanly above the 3D pulsing beacon
      const tag = cleanLabel;
      const sx = Math.round(pos.x);
      const sy = Math.round(pos.y - 16);
      const tw = ctx.measureText(tag).width;
      const pw = Math.round(tw + 14);
      const ph = 18;
      ctx.fillStyle = 'rgba(14, 15, 18, 0.84)';
      ctx.fillRect(sx - Math.round(pw * 0.5), sy - Math.round(ph * 0.5), pw, ph);
      ctx.strokeStyle = borderStroke;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(sx - Math.round(pw * 0.5) + 0.5, sy - Math.round(ph * 0.5) + 0.5, pw - 1, ph - 1);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#000000';
      ctx.fillText(tag, sx + 1, sy + 1);
      ctx.fillStyle = textFill;
      ctx.fillText(tag, sx, sy);
      ctx.restore();
      return;
    }

    // Off-screen or distant objective -> edge-of-viewport directional pointer pill!
    const yaw = sceneManager.getYaw();
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    let dirX = dx * cosY - dz * sinY;
    let dirY = dx * sinY + dz * cosY;
    const dirLen = Math.hypot(dirX, dirY);
    if (dirLen < 1e-4) {
      dirX = 0;
      dirY = -1;
    } else {
      dirX /= dirLen;
      dirY /= dirLen;
    }

    const cx = this.width * 0.5;
    const cy = this.height * 0.46;
    const isNarrow = this.width <= 520;
    const padX = isNarrow ? 76 : 118;
    const padTop = isNarrow ? 112 : 76;
    const padBot = isNarrow ? 148 : 178;
    const halfW = Math.max(40, cx - padX);
    const halfH = Math.max(40, Math.min(cy - padTop, this.height - padBot - cy));
    const scaleX = Math.abs(dirX) > 1e-4 ? halfW / Math.abs(dirX) : 1e6;
    const scaleY = Math.abs(dirY) > 1e-4 ? halfH / Math.abs(dirY) : 1e6;
    const tEdge = Math.min(scaleX, scaleY);
    let px = Math.round(Math.max(padX, Math.min(this.width - padX, cx + dirX * tEdge)));
    const py = Math.round(Math.max(padTop, Math.min(this.height - padBot, cy + dirY * tEdge)));

    const planeSuffix = samePlane ? '' : ` · F${target.plane}`;
    const shortLabel = cleanLabel.length > 26 ? `${cleanLabel.slice(0, 24)}..` : cleanLabel;
    const lang = getLang();
    const questPrefix = lang === 'pt-BR' ? 'Missão:' : lang === 'es' ? 'Misión:' : 'Quest:';
    const pillText = shortLabel
      ? `${questPrefix} ${shortLabel} (${dist}m${planeSuffix})`
      : `${questPrefix} ${dist}m${planeSuffix}`;
    const tw = ctx.measureText(pillText).width;
    const pw = Math.round(tw + 24);
    const ph = 20;
    if (isNarrow) {
      const minX = 46 + Math.ceil(pw * 0.5);
      const maxX = Math.max(minX, this.width - 46 - Math.ceil(pw * 0.5));
      px = Math.round(Math.max(minX, Math.min(maxX, px)));
    }

    // Dark carved-stone pill with cyan/gold border
    ctx.fillStyle = 'rgba(14, 14, 16, 0.86)';
    ctx.fillRect(px - Math.round(pw * 0.5), py - Math.round(ph * 0.5), pw, ph);
    ctx.strokeStyle = borderStroke;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(px - Math.round(pw * 0.5) + 0.5, py - Math.round(ph * 0.5) + 0.5, pw - 1, ph - 1);

    // Directional arrowhead right on the edge pointing toward the objective!
    const arrowDistX = Math.round(pw * 0.5) + 10;
    const arrowDistY = Math.round(ph * 0.5) + 10;
    const ax = px + dirX * Math.min(arrowDistX, Math.abs(dirX) > 0.2 ? arrowDistX : arrowDistY);
    const ay = py + dirY * Math.min(arrowDistY, Math.abs(dirY) > 0.2 ? arrowDistY : arrowDistX);
    const angle = Math.atan2(dirY, dirX);
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.lineTo(-5, -5.5);
    ctx.lineTo(-2.5, 0);
    ctx.lineTo(-5, 5.5);
    ctx.closePath();
    ctx.fillStyle = borderStroke;
    ctx.fill();
    ctx.strokeStyle = '#141210';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#000000';
    ctx.fillText(pillText, px + 1, py + 1);
    ctx.fillStyle = textFill;
    ctx.fillText(pillText, px, py);
    ctx.restore();
  }

  private drawOffscreenHintArrowBadge(
    ctx: CanvasRenderingContext2D,
    sceneManager: SceneManager,
    target: HintArrowWorldTarget
  ): void {
    const fx = sceneManager.focusTarget.x;
    const fz = sceneManager.focusTarget.z;
    const dx = target.x - fx;
    const dz = target.z - fz;
    const dist = Math.max(1, Math.round(Math.hypot(dx, dz)));
    const samePlane = target.plane === this.activePlane;
    const pos = this.project(sceneManager, target.x, target.y + 1.85, target.z);

    // Only draw the clamped viewport-edge badge when the Hint Arrow is outside the visible viewport (or on another plane)!
    const marginX = Math.min(34, Math.round(this.width * 0.08));
    const marginTop = Math.min(36, Math.round(this.height * 0.09));
    const marginBot = Math.min(48, Math.round(this.height * 0.14));
    const onScreen =
      samePlane &&
      pos.visible &&
      pos.x >= marginX &&
      pos.x <= this.width - marginX &&
      pos.y >= marginTop &&
      pos.y <= this.height - marginBot;
    if (onScreen) return;

    const yaw = sceneManager.getYaw();
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    let dirX = dx * cosY - dz * sinY;
    let dirY = dx * sinY + dz * cosY;
    const dirLen = Math.hypot(dirX, dirY);
    if (dirLen < 1e-4) {
      dirX = 0;
      dirY = -1;
    } else {
      dirX /= dirLen;
      dirY /= dirLen;
    }

    const cx = this.width * 0.5;
    const cy = this.height * 0.47;
    const isFixedSmall = this.width <= 540;
    const padX = isFixedSmall ? 58 : 88;
    const padTop = isFixedSmall ? 56 : 74;
    const padBot = isFixedSmall ? 64 : 152;
    const halfW = Math.max(32, cx - padX);
    const halfH = Math.max(32, Math.min(cy - padTop, this.height - padBot - cy));
    const scaleX = Math.abs(dirX) > 1e-4 ? halfW / Math.abs(dirX) : 1e6;
    const scaleY = Math.abs(dirY) > 1e-4 ? halfH / Math.abs(dirY) : 1e6;
    const tEdge = Math.min(scaleX, scaleY);
    let px = Math.round(Math.max(padX, Math.min(this.width - padX, cx + dirX * tEdge)));
    let py = Math.round(Math.max(padTop, Math.min(this.height - padBot, cy + dirY * tEdge)));

    const lang = getLang();
    const unit =
      lang === 'pt-BR'
        ? dist === 1
          ? 'casa'
          : 'casas'
        : lang === 'es'
          ? dist === 1
            ? 'casilla'
            : 'casillas'
          : dist === 1
            ? 'tile'
            : 'tiles';
    const planeSuffix = samePlane ? '' : ` · F${target.plane}`;
    const badgeText = `${dist} ${unit}${planeSuffix}`;

    ctx.save();
    ctx.font = 'bold 11px Verdana, Tahoma, sans-serif';
    ctx.textBaseline = 'middle';
    const tw = ctx.measureText(badgeText).width;
    const pw = Math.round(tw + 26);
    const ph = 20;
    const halfPillW = Math.ceil(pw * 0.5) + 14;
    const halfPillH = Math.ceil(ph * 0.5) + 14;
    const minClampedX = Math.max(24, halfPillW);
    const maxClampedX = Math.max(minClampedX, this.width - Math.max(24, halfPillW));
    const minClampedY = Math.max(24, halfPillH);
    const maxClampedY = Math.max(minClampedY, this.height - Math.max(24, halfPillH));
    px = Math.round(Math.max(minClampedX, Math.min(maxClampedX, px)));
    py = Math.round(Math.max(minClampedY, Math.min(maxClampedY, py)));

    // Desktop HUD-safe playfield clamp (#W18-4): keep badge + arrowhead clear of Chatbox, Side Panel & Minimap at all yaws!
    if (this.width > 780 && this.height > 540) {
      const chatMaxX = 525;
      const chatMinY = this.height - 205;
      const panelMinX = this.width - 260;
      const panelMinY = this.height - 345;
      const mapMinX = this.width - 220;
      const mapMaxY = 200;

      if (px - halfPillW < chatMaxX && py + halfPillH > chatMinY) {
        py = Math.min(py, chatMinY - halfPillH);
      }
      if (px + halfPillW > panelMinX && py + halfPillH > panelMinY) {
        const pushLeftX = panelMinX - halfPillW;
        const pushUpY = panelMinY - halfPillH;
        if (Math.abs(px - pushLeftX) <= Math.abs(py - pushUpY)) {
          px = pushLeftX;
        } else {
          py = pushUpY;
        }
      }
      if (px + halfPillW > mapMinX && py - halfPillH < mapMaxY) {
        const pushLeftX = mapMinX - halfPillW;
        const pushDownY = mapMaxY + halfPillH;
        if (Math.abs(px - pushLeftX) <= Math.abs(py - pushDownY)) {
          px = pushLeftX;
        } else {
          py = pushDownY;
        }
      }
      px = Math.round(Math.max(minClampedX, Math.min(maxClampedX, px)));
      py = Math.round(Math.max(minClampedY, Math.min(maxClampedY, py)));
    }

    // Carved dark-bronze OSRS pill with vibrant golden Hint Arrow border
    ctx.fillStyle = 'rgba(24, 18, 6, 0.9)';
    ctx.fillRect(px - Math.round(pw * 0.5), py - Math.round(ph * 0.5), pw, ph);
    ctx.strokeStyle = '#FFE600';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(px - Math.round(pw * 0.5) + 0.5, py - Math.round(ph * 0.5) + 0.5, pw - 1, ph - 1);

    // Golden directional pointer chevron outside the pill pointing straight at the off-screen target!
    const arrowDistX = Math.round(pw * 0.5) + 11;
    const arrowDistY = Math.round(ph * 0.5) + 11;
    const ax = px + dirX * Math.min(arrowDistX, Math.abs(dirX) > 0.2 ? arrowDistX : arrowDistY);
    const ay = py + dirY * Math.min(arrowDistY, Math.abs(dirY) > 0.2 ? arrowDistY : arrowDistX);
    const angle = Math.atan2(dirY, dirX);
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-5.5, -6);
    ctx.lineTo(-2.5, 0);
    ctx.lineTo(-5.5, 6);
    ctx.closePath();
    ctx.fillStyle = '#FFE600';
    ctx.fill();
    ctx.strokeStyle = '#181206';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#000000';
    ctx.fillText(badgeText, px + 1, py + 1);
    ctx.fillStyle = '#FFF066';
    ctx.fillText(badgeText, px, py);
    ctx.restore();
  }

  private drawGravestoneTag(
    ctx: CanvasRenderingContext2D,
    sceneManager: SceneManager,
    gravestone: GravestoneSummary,
    nowMs: number
  ): void {
    if (gravestone.plane > this.activePlane) return;
    const fx = sceneManager.focusTarget.x;
    const fz = sceneManager.focusTarget.z;
    const wx = gravestone.x + 0.5;
    const wz = gravestone.z + 0.5;
    const dx = wx - fx;
    const dz = wz - fz;
    if (dx * dx + dz * dz > 68 * 68) return;

    const wy = this.worldMap ? getTileHeight(this.worldMap, gravestone.plane, wx, wz) : 0;
    const pos = this.project(sceneManager, wx, wy + 1.12, wz);
    if (!pos.visible || pos.x < -80 || pos.x > this.width + 80 || pos.y < -30 || pos.y > this.height + 30) {
      return;
    }

    const elapsedSec = Math.max(0, (nowMs - this.gravestoneSyncedAtMs) / 1000);
    const remSec = Math.max(0, Math.floor(gravestone.remainingSeconds - elapsedSec));
    const mins = Math.floor(remSec / 60);
    const secs = remSec % 60;
    const mmss = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    const lang = getLang();
    const baseLabel = lang === 'pt-BR' ? 'Lápide' : lang === 'es' ? 'Lápida' : 'Gravestone';
    const tag = `${baseLabel} (${mmss})`;
    const isUrgent = remSec <= 120;

    ctx.save();
    ctx.font = 'bold 11px Verdana, Tahoma, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const sx = Math.round(pos.x);
    const sy = Math.round(pos.y - 12);
    const tw = ctx.measureText(tag).width;
    const pw = Math.round(tw + 14);
    const ph = 18;

    ctx.fillStyle = 'rgba(10, 14, 18, 0.86)';
    ctx.fillRect(sx - Math.round(pw * 0.5), sy - Math.round(ph * 0.5), pw, ph);
    ctx.strokeStyle = isUrgent ? '#FF6B6B' : '#4CE8FF';
    ctx.lineWidth = 1.3;
    ctx.strokeRect(sx - Math.round(pw * 0.5) + 0.5, sy - Math.round(ph * 0.5) + 0.5, pw - 1, ph - 1);

    ctx.fillStyle = '#000000';
    ctx.fillText(tag, sx + 1, sy + 1);
    ctx.fillStyle = isUrgent ? '#FF9494' : '#FFE88A';
    ctx.fillText(tag, sx, sy);
    ctx.restore();
  }

  private drawHpBar(ctx: CanvasRenderingContext2D, cx: number, y: number, hp: number, maxHp: number): void {
    const w = 30;
    const h = 5;
    const x = Math.round(cx - w * 0.5);
    const ratio = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
    const greenW = Math.round(w * ratio);

    ctx.fillStyle = '#000000';
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = '#FF0000';
    ctx.fillRect(x, y, w, h);
    if (greenW > 0) {
      ctx.fillStyle = '#00FF00';
      ctx.fillRect(x, y, greenW, h);
    }
  }

  private drawHitsplat(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    damage: number,
    hitType: number
  ): void {
    let fill = '#B81D1D';
    let border = '#4A0808';
    let label = String(damage);

    if (hitType === HitsplatKind.MISS || (damage === 0 && hitType === HitsplatKind.DAMAGE)) {
      fill = '#1D56B8';
      border = '#0B2454';
      label = '0';
    } else if (hitType === HitsplatKind.POISON) {
      fill = '#2A8A2A';
      border = '#0F3B0F';
    } else if (hitType === HitsplatKind.HEAL) {
      fill = '#8A2B8A';
      border = '#3B0F3B';
      label = `+${damage}`;
    } else if (hitType === HitsplatKind.MAX) {
      fill = '#CC1A14';
      border = '#FFE630';
    }

    // Classic 8-point OSRS starburst polygon (24x24px)
    const spikes = 8;
    const outerR = 12;
    const innerR = 8.2;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / spikes - Math.PI * 0.5;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = hitType === HitsplatKind.MAX ? 1.8 : 1.2;
    ctx.strokeStyle = border;
    ctx.stroke();

    ctx.font = 'bold 11px Verdana, Tahoma, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#000000';
    ctx.fillText(label, cx + 1, cy + 1);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(label, cx, cy);
  }

  private drawPrayerIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, prayerCode: number): void {
    // Classic 24x24 white-gold overhead protection badge
    ctx.save();
    ctx.translate(cx, cy);

    // Shield emblem background
    ctx.beginPath();
    ctx.moveTo(-10, -10);
    ctx.lineTo(10, -10);
    ctx.lineTo(10, 2);
    ctx.lineTo(0, 11);
    ctx.lineTo(-10, 2);
    ctx.closePath();
    ctx.fillStyle = '#EFE9D2';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#2B241A';
    ctx.stroke();

    if (prayerCode === 1) {
      // Protect from Melee: crossed silver swords
      ctx.strokeStyle = '#526070';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-6, 5);
      ctx.lineTo(6, -6);
      ctx.moveTo(6, 5);
      ctx.lineTo(-6, -6);
      ctx.stroke();
      ctx.strokeStyle = '#C99624';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-5, 1);
      ctx.lineTo(-1, 5);
      ctx.moveTo(5, 1);
      ctx.lineTo(1, 5);
      ctx.stroke();
    } else if (prayerCode === 2) {
      // Protect from Missiles: green/gold arrow
      ctx.strokeStyle = '#1E7A2E';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-6, 5);
      ctx.lineTo(5, -5);
      ctx.stroke();
      ctx.fillStyle = '#1E7A2E';
      ctx.beginPath();
      ctx.moveTo(7, -7);
      ctx.lineTo(1, -6);
      ctx.lineTo(6, -1);
      ctx.closePath();
      ctx.fill();
    } else {
      // Protect from Magic: classic pointed blue wizard hat
      ctx.fillStyle = '#2452B8';
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(6, 3);
      ctx.lineTo(-6, 3);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(-8, 2, 16, 3);
    }

    ctx.restore();
  }

  private drawPkSkullIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
    // Classic authentic 2007 OSRS overhead white Wilderness PK Skull icon
    ctx.save();
    ctx.translate(Math.round(cx), Math.round(cy));

    ctx.fillStyle = '#F2EFE6';
    ctx.strokeStyle = '#181410';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, -2, 7.5, Math.PI * 0.85, Math.PI * 2.15, false);
    ctx.lineTo(5, 6);
    ctx.lineTo(2.5, 6);
    ctx.lineTo(2.5, 8.5);
    ctx.lineTo(-2.5, 8.5);
    ctx.lineTo(-2.5, 6);
    ctx.lineTo(-5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Hollow dark eye sockets & nasal cavity
    ctx.fillStyle = '#181410';
    ctx.beginPath();
    ctx.arc(-2.8, -1.2, 2.0, 0, Math.PI * 2);
    ctx.arc(2.8, -1.2, 2.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, 1.2);
    ctx.lineTo(-1.3, 3.6);
    ctx.lineTo(1.3, 3.6);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  private drawAdminCrownIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number, scale = 1): void {
    // Classic authentic OSRS Golden J-Mod Crown badge (crisp 3-peak gold crown w/ center jewel)
    ctx.save();
    ctx.translate(Math.round(cx), Math.round(cy));
    if (scale !== 1) ctx.scale(scale, scale);

    const grad = ctx.createLinearGradient(0, -6, 0, 5);
    grad.addColorStop(0, '#FFF28A');
    grad.addColorStop(0.45, '#FFD028');
    grad.addColorStop(1, '#C47D0E');

    ctx.fillStyle = grad;
    ctx.strokeStyle = '#1C1304';
    ctx.lineWidth = 1.4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-6.5, 4.2);
    ctx.lineTo(-7.2, -3.5);
    ctx.lineTo(-3.2, -0.2);
    ctx.lineTo(0, -5.8);
    ctx.lineTo(3.2, -0.2);
    ctx.lineTo(7.2, -3.5);
    ctx.lineTo(6.5, 4.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Rim highlight + tiny crimson center jewel
    ctx.fillStyle = '#B81C1C';
    ctx.beginPath();
    ctx.arc(0, 1.4, 1.35, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawAdminNameplate(ctx: CanvasRenderingContext2D, cx: number, cy: number, name: string): void {
    ctx.save();
    ctx.font = 'bold 11px Verdana, Tahoma, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';

    const label = name.length > 20 ? name.slice(0, 20) : name;
    const textW = ctx.measureText(label).width;
    const crownW = 15;
    const totalW = crownW + 3 + textW;
    const startX = Math.round(cx - totalW * 0.5);
    const y = Math.round(cy);

    // Subtle dark pill backdrop for clean readability over bright grass/sand/snow
    const pillPadX = 5;
    ctx.fillStyle = 'rgba(18, 13, 6, 0.56)';
    ctx.strokeStyle = 'rgba(255, 212, 64, 0.52)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(startX - pillPadX, y - 8, totalW + pillPadX * 2, 16, 4);
    ctx.fill();
    ctx.stroke();

    this.drawAdminCrownIcon(ctx, startX + 7, y, 0.85);
    this.drawOutlinedChatGlyph(ctx, label, startX + crownW + 3, y, '#FFE46B');
    ctx.restore();
  }

  private drawOutlinedChatGlyph(
    ctx: CanvasRenderingContext2D,
    str: string,
    x: number,
    y: number,
    fillColor: string
  ): void {
    const px = Math.round(x);
    const py = Math.round(y);
    // Crisp 1px OSRS black outline + drop shadow so every color (incl. flash2 blue & glow2 maroon) reads clearly!
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2.2;
    ctx.lineJoin = 'round';
    ctx.strokeText(str, px, py);
    ctx.fillStyle = '#000000';
    ctx.fillText(str, px + 1, py + 1);
    ctx.fillStyle = fillColor;
    ctx.fillText(str, px, py);
  }

  private drawOverheadChat(
    ctx: CanvasRenderingContext2D,
    cx: number,
    y: number,
    chat: ActiveOverheadChat,
    now: number,
    premeasuredW?: number
  ): void {
    const ageMs = Math.max(0, now - chat.createdMs);
    const ageSec = ageMs / 1000;
    const durationMs = Math.max(1, chat.expiresMs - chat.createdMs);
    const progress = Math.max(0, Math.min(1, ageMs / durationMs));

    ctx.font = 'bold 12px Verdana, Tahoma, sans-serif';
    ctx.textBaseline = 'middle';

    const color = resolveOverheadChatColor(chat.color, ageSec);
    const text = chat.text;
    const totalW = premeasuredW ?? ctx.measureText(text).width;

    // Effects 1 (wave), 2 (wave2), 3 (shake): crisp 60 FPS per-character dancing animations!
    if (chat.effect === 1 || chat.effect === 2 || chat.effect === 3) {
      ctx.textAlign = 'left';
      let cursorX = cx - totalW * 0.5;
      const shakeAmp = chat.effect === 3 ? 5.5 * Math.max(0, 1 - progress * 0.92) : 0;

      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        const chW = ctx.measureText(ch).width;
        let dx = 0;
        let dy = 0;
        if (chat.effect === 1) {
          // wave: smooth vertical per-char sine wave
          dy = Math.sin(ageSec * 8.0 + i * 0.6) * 5.0;
        } else if (chat.effect === 2) {
          // wave2: diagonal 2D per-char circular wave
          dx = Math.sin(ageSec * 7.0 + i * 0.55) * 3.0;
          dy = Math.cos(ageSec * 7.0 + i * 0.55) * 4.5;
        } else {
          // shake: intense decaying per-char tremor
          dx = Math.cos(ageSec * 24.0 + i * 1.5) * shakeAmp * 0.65;
          dy = Math.sin(ageSec * 28.0 + i * 1.9) * shakeAmp;
        }
        this.drawOutlinedChatGlyph(ctx, ch, cursorX + dx, y + dy, color);
        cursorX += chW;
      }
      return;
    }

    // Effect 4 (scroll): authentic OSRS horizontal marquee sliding right-to-left inside ~180px clipped window
    if (chat.effect === 4) {
      const clipW = 180;
      const halfW = clipW * 0.5;
      ctx.save();
      ctx.beginPath();
      ctx.rect(Math.round(cx - halfW), Math.round(y - 12), clipW, 24);
      ctx.clip();
      ctx.textAlign = 'left';
      const startX = cx + halfW;
      const endX = cx - halfW - totalW;
      const px = startX + (endX - startX) * progress;
      this.drawOutlinedChatGlyph(ctx, text, px, y, color);
      ctx.restore();
      return;
    }

    // Effect 5 (slide): slides up cleanly from bottom, holds steady in middle, slides down out at end
    if (chat.effect === 5) {
      const slotH = 18;
      let dy = 0;
      if (progress < 0.16) {
        dy = (1 - progress / 0.16) * slotH;
      } else if (progress > 0.84) {
        dy = ((progress - 0.84) / 0.16) * slotH;
      }
      ctx.save();
      ctx.beginPath();
      ctx.rect(Math.round(cx - totalW * 0.5 - 6), Math.round(y - slotH * 0.5), Math.ceil(totalW + 12), slotH);
      ctx.clip();
      ctx.textAlign = 'center';
      this.drawOutlinedChatGlyph(ctx, text, cx, y + dy, color);
      ctx.restore();
      return;
    }

    // Effect 0: classic static centered OSRS overhead text
    ctx.textAlign = 'center';
    this.drawOutlinedChatGlyph(ctx, text, cx, y, color);
  }

  private drawClickCrosshair(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    kind: 'yellow' | 'red',
    progress: number
  ): void {
    // Authentic 4-frame crisp OSRS expanding/rotating X click cursor
    const frame = Math.min(3, Math.floor(progress * 4));
    const size = 4 + frame * 2.2;
    const alpha = 1 - progress * 0.65;
    const col = kind === 'red' ? `rgba(255, 32, 32, ${alpha})` : `rgba(255, 255, 0, ${alpha})`;

    ctx.save();
    ctx.translate(Math.round(cx), Math.round(cy));
    ctx.rotate(frame * 0.14);

    // 1px black outline behind X for pixel crispness
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = `rgba(0, 0, 0, ${alpha})`;
    ctx.beginPath();
    ctx.moveTo(-size, -size);
    ctx.lineTo(size, size);
    ctx.moveTo(size, -size);
    ctx.lineTo(-size, size);
    ctx.stroke();

    ctx.lineWidth = 1.8;
    ctx.strokeStyle = col;
    ctx.beginPath();
    ctx.moveTo(-size, -size);
    ctx.lineTo(size, size);
    ctx.moveTo(size, -size);
    ctx.lineTo(-size, size);
    ctx.stroke();

    ctx.restore();
  }

  private drawTouchHoldRing(ctx: CanvasRenderingContext2D, cx: number, cy: number, progress: number): void {
    const baseR = 13 + progress * 15;
    const alpha = 0.35 + progress * 0.55;
    const x = Math.round(cx);
    const y = Math.round(cy);

    ctx.save();
    // Subtle dark outer halo for contrast over bright grass/sand/snow
    ctx.beginPath();
    ctx.arc(x, y, baseR, 0, Math.PI * 2);
    ctx.lineWidth = 4.2;
    ctx.strokeStyle = `rgba(0, 0, 0, ${alpha * 0.55})`;
    ctx.stroke();

    // Soft translucent base ring
    ctx.beginPath();
    ctx.arc(x, y, baseR, 0, Math.PI * 2);
    ctx.lineWidth = 2.0;
    ctx.strokeStyle = `rgba(255, 224, 130, ${alpha * 0.42})`;
    ctx.stroke();

    // Crisp golden-amber radial fill arc completing clockwise as long-press triggers context menu
    const startAngle = -Math.PI * 0.5;
    ctx.beginPath();
    ctx.arc(x, y, baseR, startAngle, startAngle + Math.PI * 2 * progress);
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.strokeStyle = `rgba(255, 210, 64, ${Math.min(1, alpha + 0.15)})`;
    ctx.stroke();
    ctx.restore();
  }

  public dispose(): void {
    this.hitsplats.length = 0;
    this.chats.clear();
    this.crosshairs.length = 0;
    this.splatStackCounts.clear();
    this.groundTileStacks.clear();
    this.groundTileAnchors.clear();
    this.groundLabelsBuf.length = 0;
    this.groundMarkers = [];
    this.questHelperTarget = null;
    this.hintArrowTarget = null;
    this.gravestoneState = null;
    this.orderedChatsBuf.length = 0;
    this.touchHoldRing = null;
    this.canvas.remove();
  }
}
