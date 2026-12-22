// Open OldRune — Built-In RuneLite Plugin Hub & Live In-Game Overlays (14 Plugins — 1:1 Parity!)
// Section 1 — Core Plugins (8): XP Tracker, Timers & Buffs, Skill Calculator, Shortest Path,
//   Ground Markers, Examine, Boss Timer, Quest Helper.
// Section 2 — Visual & Utility (6): Tile Indicators, Ground Items, Opponent Info,
//   Loot Tracker, Entity Hider, Distant Horizons & Low-HP Alert.
// 100% custom handcrafted SVG icons (ZERO Unicode emojis!), persisted in localStorage,
// strict ON/OFF toggle isolation, live zero-reload EN | PT-BR | ES localization!

import {
  BankTabState,
  EquipmentMap,
  FullPlayerSyncPayload,
  GroundItemState,
  HitsplatKind,
  ItemStack,
  NpcPublicState,
  Plane,
  PlayerPublicState,
  TickFrame,
  XpDropEvent,
} from '../../../shared/index.js';
import { getItem } from '../../../shared/items.js';
import { getNpcArchetype } from '../../../shared/npcs.js';
import { QUESTS, QuestId } from '../../../shared/quests.js';
import {
  getLocalizedGuidanceHint,
  getLocalizedItemSourceHowToGet,
  getLocalizedQuestStepTip,
  getLocalizedQuestStepTitle,
  getLocalizedSubStepHint,
  getQuestHelperStep,
  getQuestItemSource,
  QUEST_HELPER_DEFS,
  resolveActiveQuestGuidance,
  type QuestHelperItemReq,
  type ResolvedQuestGuidance,
} from '../../../shared/questHelperData.js';
import {
  SKILL_CALCULATOR_METHODS,
  type SkillCalcMethod,
} from '../../../shared/skillCalculatorData.js';
import {
  levelForXp,
  SKILL_IDS,
  SKILL_META,
  SkillId,
  skillIdFromIndex,
  xpForLevel,
} from '../../../shared/skills.js';
import {
  formatNumber,
  getLang,
  onLangChange,
  t,
  tDialogue,
  tExamine,
  tQuest,
  tSkill,
} from '../i18n/index.js';
import {
  captureScrollState,
  captureUiPreservation,
  escapeHtml,
  restoreScrollState,
  restoreUiPreservation,
  type GroundMarkerDef,
  type QuestBeaconTarget,
  type ScrollSnapshot,
  type ShortestPathTile,
} from './hudTypes.js';
import { formatGp, getCombatLevelColor, spriteAtlas } from './spriteAtlas.js';
import { isMobileMode } from './uiMode.js';
import { renderHudIcon } from '../shared/hudSvgIcons.js';
import { renderSkillIcon, renderUiIcon } from '../shared/customSvgIcons.js';

export const RUNELITE_PLUGINS_STORAGE_KEY = 'oldrune_plugins_v1';
export const GROUND_MARKERS_STORAGE_KEY = 'oldrune_ground_markers_v1';
export const XP_SESSION_STORAGE_KEY = 'oldrune_xp_session_v1';

export const GROUND_MARKER_COLORS = [
  '#FFD54F',
  '#00E5FF',
  '#FF5252',
  '#66FF66',
  '#D070FF',
  '#FFFFFF',
] as const;

export const SHORTEST_PATH_COLORS = [
  '#00E5FF',
  '#FFD54F',
  '#66FF66',
  '#FF5252',
  '#D070FF',
] as const;

export interface RuneLitePluginSettings {
  // === CORE PLUGINS (8) ===
  // 1. XP Tracker
  xpTracker: boolean;
  xpMoveRecentToTop: boolean;
  xpHideMaxed: boolean;
  xpSaveSessions: boolean;
  // 2. Timers & Buffs (consolidates all timers — zero duplicate!)
  boostsTimers: boolean;
  // 3. Skill Calculator
  skillCalculator: boolean;
  // 4. Shortest Path
  shortestPath: boolean;
  shortestPathShow3d: boolean;
  shortestPathShowMinimap: boolean;
  shortestPathShowWorldMap: boolean;
  shortestPathAutoClear: boolean;
  shortestPathAvoidWilderness: boolean;
  shortestPathColor: string;
  // 5. Ground Markers
  groundMarkers: boolean;
  alwaysShowMarkTile: boolean;
  groundMarkersShowMinimap: boolean;
  groundMarkersBorderWidth: number; // 1..4
  groundMarkersFillOpacity: number; // 0..50 (%)
  markerColor: string;
  // 6. Examine
  examine: boolean;
  examineShowGe: boolean;
  examineShowAlch: boolean;
  examineShowNpcStats: boolean;
  // 7. Boss Timer
  bossTimer: boolean;
  bossTimerAlert: boolean;
  // 8. Quest Helper
  questHelper: boolean;
  questHelperAutoStart: boolean;
  questHelperShowOverlay: boolean;
  questHelperHighlightDialog: boolean;
  questHelperShowArrows: boolean;
  questHelperShowWorldMap: boolean;
  questHelperHighlightItems: boolean;

  // === VISUAL & UTILITY (6) ===
  tileIndicators: boolean;
  trueTile: boolean;
  destinationTile: boolean;
  hoverTile: boolean;
  groundItemsOverlay: boolean;
  opponentInfo: boolean;
  lootTracker: boolean;
  entityHider: boolean;
  hideOtherPlayers: boolean;
  hideNpcs: boolean;
  distantHorizons: boolean;
  distantHorizonsDistance: number; // 240..960 (default 640)
  lowHpNotifier: boolean;
}

export const DEFAULT_RUNELITE_PLUGINS: RuneLitePluginSettings = {
  xpTracker: true,
  xpMoveRecentToTop: true,
  xpHideMaxed: false,
  xpSaveSessions: true,
  boostsTimers: true,
  skillCalculator: true,
  shortestPath: true,
  shortestPathShow3d: true,
  shortestPathShowMinimap: true,
  shortestPathShowWorldMap: true,
  shortestPathAutoClear: true,
  shortestPathAvoidWilderness: true,
  shortestPathColor: '#00E5FF',
  groundMarkers: true,
  alwaysShowMarkTile: false,
  groundMarkersShowMinimap: true,
  groundMarkersBorderWidth: 2,
  groundMarkersFillOpacity: 16,
  markerColor: '#FFD54F',
  examine: true,
  examineShowGe: true,
  examineShowAlch: true,
  examineShowNpcStats: true,
  bossTimer: true,
  bossTimerAlert: true,
  questHelper: true,
  questHelperAutoStart: true,
  questHelperShowOverlay: true,
  questHelperHighlightDialog: true,
  questHelperShowArrows: true,
  questHelperShowWorldMap: true,
  questHelperHighlightItems: true,
  tileIndicators: true,
  trueTile: true,
  destinationTile: true,
  hoverTile: true,
  groundItemsOverlay: true,
  opponentInfo: true,
  lootTracker: true,
  entityHider: false,
  hideOtherPlayers: false,
  hideNpcs: false,
  distantHorizons: true,
  distantHorizonsDistance: 640,
  lowHpNotifier: true,
};

export interface ActiveCombatTarget {
  kind: 'npc' | 'player';
  id: number;
  name: string;
  combatLevel: number;
  hp: number;
  maxHp: number;
  dead?: boolean;
  lastUpdatedMs: number;
}

interface SkillSessionStats {
  skill: SkillId;
  sessionXp: number;
  firstGainMs: number;
  lastGainMs: number;
  lastDropXp: number;
  currentXp: number;
  currentLevel: number;
}

interface LootItemEntry {
  itemId: string;
  name: string;
  qty: number;
  totalGp: number;
}

interface RecentKillMarker {
  npcName: string;
  x: number;
  z: number;
  plane: number;
  ts: number;
}

interface ActiveBossTimer {
  key: string;
  npcId: number;
  typeId: string;
  name: string;
  x: number;
  z: number;
  plane: number;
  respawnAtMs: number;
  kc: number;
  lastTtkSec: number | null;
}

export interface ShortestPathDestination {
  id: string;
  label: string;
  x: number;
  z: number;
  plane: Plane;
}

export const SHORTEST_PATH_DESTINATIONS: readonly ShortestPathDestination[] = [
  { id: 'lumbridge', label: 'Lumbridge Castle', x: 454, z: 826, plane: 0 },
  { id: 'varrock', label: 'Varrock Square', x: 452, z: 626, plane: 0 },
  { id: 'grand_exchange', label: 'Grand Exchange', x: 400, z: 576, plane: 0 },
  { id: 'falador', label: 'Falador Square', x: 256, z: 660, plane: 0 },
  { id: 'draynor', label: 'Draynor Village', x: 356, z: 800, plane: 0 },
  { id: 'al_kharid', label: 'Al Kharid Palace', x: 528, z: 840, plane: 0 },
  { id: 'edgeville', label: 'Edgeville Bank', x: 332, z: 564, plane: 0 },
  { id: 'barbarian_village', label: 'Barbarian Village', x: 330, z: 622, plane: 0 },
  { id: 'port_sarim', label: 'Port Sarim Docks', x: 280, z: 822, plane: 0 },
  { id: 'rimmington', label: 'Rimmington', x: 214, z: 828, plane: 0 },
  { id: 'wizards_tower', label: "Wizards' Tower", x: 320, z: 878, plane: 0 },
  { id: 'taverley', label: 'Taverley', x: 138, z: 604, plane: 0 },
  { id: 'burthorpe', label: 'Burthorpe', x: 140, z: 486, plane: 0 },
  { id: 'champions_guild', label: "Champions' Guild", x: 432, z: 696, plane: 0 },
  { id: 'varrock_east_bank', label: 'Varrock East Bank', x: 492, z: 616, plane: 0 },
  { id: 'duel_arena', label: 'Duel Arena', x: 586, z: 794, plane: 0 },
  { id: 'air_altar', label: 'Air Altar', x: 256, z: 752, plane: 0 },
  { id: 'mind_altar', label: 'Mind Altar', x: 266, z: 534, plane: 0 },
  { id: 'water_altar', label: 'Water Altar', x: 416, z: 916, plane: 0 },
  { id: 'earth_altar', label: 'Earth Altar', x: 540, z: 590, plane: 0 },
  { id: 'fire_altar', label: 'Fire Altar', x: 556, z: 762, plane: 0 },
  { id: 'body_altar', label: 'Body Altar', x: 300, z: 590, plane: 0 },
];

// All 22 F2P/Endgame Bosses tracked by Boss Timer
const BOSS_TYPE_IDS = new Set<string>([
  'elvarg_dragon',
  'elvarg',
  'obor',
  'bryophyta',
  'king_black_dragon',
  'giant_mole',
  'tztok_jad',
  'general_graardor',
  'chaos_fanatic',
  'dharok',
  'ahrim',
  'karil',
  'verac',
  'torag',
  'guthan',
  'lesser_demon',
  'lesser_demon_boss',
  'greater_demon',
  'red_dragon',
  'blue_dragon',
  'black_demon',
  'tree_spirit',
  'abyssal_demon',
  'gargoyle',
  'chaos_golem',
]);

export interface RuneLitePluginsCallbacks {
  onSfx?: (sound: string) => void;
  onLocalChat?: (text: string) => void;
  onGroundMarkersChange?: (
    markers: readonly GroundMarkerDef[],
    opts: { showMinimap: boolean; borderWidth: number; fillOpacity: number }
  ) => void;
  onComputeShortestPath?: (
    from: ShortestPathTile,
    to: ShortestPathTile,
    opts?: { avoidWilderness?: boolean }
  ) => ShortestPathTile[];
  onSetShortestPath?: (
    tiles: readonly ShortestPathTile[] | null,
    opts: { show3d: boolean; showMinimap: boolean; showWorldMap: boolean; autoClear: boolean; color: string }
  ) => void;
  onQuestHelperTargetChange?: (
    target: QuestBeaconTarget | null,
    opts: { showArrows: boolean; showWorldMap: boolean }
  ) => void;
  onQuestDialogueHintsChange?: (hints: readonly string[] | null) => void;
  onQuestHighlightItemsChange?: (itemIds: ReadonlySet<string> | null) => void;
}

// Handcrafted Pure-SVG Helpers (ZERO Unicode emojis!)
const SVG_TILES =
  '<svg class="rl-svg-icon" viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">' +
  '<polygon points="8,1.5 14.5,5.5 8,9.5 1.5,5.5" fill="none" stroke="#4CE8FF" stroke-width="1.4" stroke-linejoin="round"/>' +
  '<polygon points="8,6.5 14.5,10.5 8,14.5 1.5,10.5" fill="rgba(255,216,72,0.22)" stroke="#FFD848" stroke-width="1.3" stroke-linejoin="round"/></svg>';

const SVG_LOOT_TAG =
  '<svg class="rl-svg-icon" viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">' +
  '<path d="M2 3h6.5l5.5 5.5-5.5 5.5L3 8.5V3z" fill="#D4A438" stroke="#161108" stroke-width="1.1" stroke-linejoin="round"/>' +
  '<circle cx="5.4" cy="5.8" r="1.1" fill="#181209"/></svg>';

const SVG_XP_CHART =
  '<svg class="rl-svg-icon" viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">' +
  '<rect x="2" y="9" width="3" height="5" fill="#44D868" stroke="#141008" stroke-width="0.9"/>' +
  '<rect x="6.5" y="6" width="3" height="8" fill="#FFD848" stroke="#141008" stroke-width="0.9"/>' +
  '<rect x="11" y="2.5" width="3" height="11.5" fill="#FF7838" stroke="#141008" stroke-width="0.9"/></svg>';

const SVG_SWORDS =
  '<svg class="rl-svg-icon" viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">' +
  '<path d="M3 13l8.5-8.5M13 13L4.5 4.5" stroke="#E4ECF4" stroke-width="1.8" stroke-linecap="round"/>' +
  '<path d="M2.5 10.5l3 3M13.5 10.5l-3 3" stroke="#D8A430" stroke-width="1.8" stroke-linecap="round"/></svg>';

const SVG_HORIZON =
  '<svg class="rl-svg-icon" viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">' +
  '<path d="M1.5 12.5L6 5.5l3.2 4.4L11.5 7l3 5.5H1.5z" fill="#5CA864" stroke="#141008" stroke-width="1" stroke-linejoin="round"/>' +
  '<circle cx="11.5" cy="4" r="1.6" fill="#FFD848"/></svg>';

const SVG_CHECK_BANK =
  '<svg class="rl-svg-icon" viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">' +
  '<rect x="1.5" y="3" width="9" height="6.8" rx="1" fill="#D89828" stroke="#181006" stroke-width="0.9"/>' +
  '<line x1="1.5" y1="5.8" x2="10.5" y2="5.8" stroke="#181006" stroke-width="0.9"/></svg>';

const SVG_PRAYER =
  '<svg class="rl-svg-icon" viewBox="0 0 14 14" width="12" height="12" aria-hidden="true">' +
  '<polygon points="7,1 12.5,7 7,13 1.5,7" fill="#64ECFF" stroke="#0E1A22" stroke-width="1"/></svg>';

const SVG_POISON =
  '<svg class="rl-svg-icon" viewBox="0 0 14 14" width="12" height="12" aria-hidden="true">' +
  '<path d="M7 1.5C9.8 5 11 7.2 11 9a4 4 0 0 1-8 0c0-1.8 1.2-4 4-7.5z" fill="#32D844" stroke="#0C2410" stroke-width="1"/></svg>';

const SVG_FIRE =
  '<svg class="rl-svg-icon" viewBox="0 0 14 14" width="12" height="12" aria-hidden="true">' +
  '<path d="M7 1.5c2.2 2.4 4 4.4 4 7a4 4 0 0 1-8 0c0-1.6.9-3.1 2-4.4.1 1 .8 1.6 1.2 1.6.6-1.5.8-2.8.8-4.2z" fill="#FF8C2A" stroke="#241008" stroke-width="0.9"/></svg>';

const SVG_STAMINA =
  '<svg class="rl-svg-icon" viewBox="0 0 14 14" width="12" height="12" aria-hidden="true">' +
  '<path d="M8.5 1.5L3 8h4l-1.5 4.5L11 6H7l1.5-4.5z" fill="#FFE052" stroke="#1E1608" stroke-width="0.9" stroke-linejoin="round"/></svg>';

const SVG_FREEZE =
  '<svg class="rl-svg-icon" viewBox="0 0 14 14" width="12" height="12" aria-hidden="true">' +
  '<path d="M7 1.5v11M1.5 7h11M3.2 3.2l7.6 7.6M10.8 3.2l-7.6 7.6" stroke="#7AE8FF" stroke-width="1.3" stroke-linecap="round"/></svg>';

const SVG_HOME_TP =
  '<svg class="rl-svg-icon" viewBox="0 0 14 14" width="12" height="12" aria-hidden="true">' +
  '<circle cx="7" cy="7" r="5.4" fill="none" stroke="#B884FF" stroke-width="1.4"/>' +
  '<polygon points="7,3 10.5,7 7,11 3.5,7" fill="#E8D0FF"/></svg>';

const SVG_BOOST =
  '<svg class="rl-svg-icon" viewBox="0 0 14 14" width="12" height="12" aria-hidden="true">' +
  '<path d="M7 2l4.5 5H8.6v5H5.4V7H2.5L7 2z" fill="#4CFF7A" stroke="#0D2212" stroke-width="0.9" stroke-linejoin="round"/></svg>';

const SVG_DRAIN =
  '<svg class="rl-svg-icon" viewBox="0 0 14 14" width="12" height="12" aria-hidden="true">' +
  '<path d="M7 12l4.5-5H8.6V2H5.4v5H2.5L7 12z" fill="#FF5C5C" stroke="#240D0D" stroke-width="0.9" stroke-linejoin="round"/></svg>';

function clampDrawDistance(v: unknown): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return DEFAULT_RUNELITE_PLUGINS.distantHorizonsDistance;
  return Math.max(240, Math.min(960, Math.round(n / 40) * 40));
}

function clampInt(v: unknown, min: number, max: number, fb: number): number {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return fb;
  return Math.max(min, Math.min(max, n));
}

function loadPersistedPlugins(): RuneLitePluginSettings {
  try {
    const raw = window.localStorage.getItem(RUNELITE_PLUGINS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_RUNELITE_PLUGINS };
    const p = JSON.parse(raw) as Partial<RuneLitePluginSettings>;
    return {
      xpTracker: p.xpTracker ?? DEFAULT_RUNELITE_PLUGINS.xpTracker,
      xpMoveRecentToTop: p.xpMoveRecentToTop ?? DEFAULT_RUNELITE_PLUGINS.xpMoveRecentToTop,
      xpHideMaxed: p.xpHideMaxed ?? DEFAULT_RUNELITE_PLUGINS.xpHideMaxed,
      xpSaveSessions: p.xpSaveSessions ?? DEFAULT_RUNELITE_PLUGINS.xpSaveSessions,
      boostsTimers: p.boostsTimers ?? DEFAULT_RUNELITE_PLUGINS.boostsTimers,
      skillCalculator: p.skillCalculator ?? DEFAULT_RUNELITE_PLUGINS.skillCalculator,
      shortestPath: p.shortestPath ?? DEFAULT_RUNELITE_PLUGINS.shortestPath,
      shortestPathShow3d: p.shortestPathShow3d ?? DEFAULT_RUNELITE_PLUGINS.shortestPathShow3d,
      shortestPathShowMinimap:
        p.shortestPathShowMinimap ?? DEFAULT_RUNELITE_PLUGINS.shortestPathShowMinimap,
      shortestPathShowWorldMap:
        p.shortestPathShowWorldMap ?? DEFAULT_RUNELITE_PLUGINS.shortestPathShowWorldMap,
      shortestPathAutoClear:
        p.shortestPathAutoClear ?? DEFAULT_RUNELITE_PLUGINS.shortestPathAutoClear,
      shortestPathAvoidWilderness:
        p.shortestPathAvoidWilderness ?? DEFAULT_RUNELITE_PLUGINS.shortestPathAvoidWilderness,
      shortestPathColor:
        typeof p.shortestPathColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(p.shortestPathColor)
          ? p.shortestPathColor
          : DEFAULT_RUNELITE_PLUGINS.shortestPathColor,
      groundMarkers: p.groundMarkers ?? DEFAULT_RUNELITE_PLUGINS.groundMarkers,
      alwaysShowMarkTile: p.alwaysShowMarkTile ?? DEFAULT_RUNELITE_PLUGINS.alwaysShowMarkTile,
      groundMarkersShowMinimap:
        p.groundMarkersShowMinimap ?? DEFAULT_RUNELITE_PLUGINS.groundMarkersShowMinimap,
      groundMarkersBorderWidth: clampInt(
        p.groundMarkersBorderWidth,
        1,
        4,
        DEFAULT_RUNELITE_PLUGINS.groundMarkersBorderWidth
      ),
      groundMarkersFillOpacity: clampInt(
        p.groundMarkersFillOpacity,
        0,
        50,
        DEFAULT_RUNELITE_PLUGINS.groundMarkersFillOpacity
      ),
      markerColor:
        typeof p.markerColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(p.markerColor)
          ? p.markerColor
          : DEFAULT_RUNELITE_PLUGINS.markerColor,
      examine: p.examine ?? DEFAULT_RUNELITE_PLUGINS.examine,
      examineShowGe: p.examineShowGe ?? DEFAULT_RUNELITE_PLUGINS.examineShowGe,
      examineShowAlch: p.examineShowAlch ?? DEFAULT_RUNELITE_PLUGINS.examineShowAlch,
      examineShowNpcStats: p.examineShowNpcStats ?? DEFAULT_RUNELITE_PLUGINS.examineShowNpcStats,
      bossTimer: p.bossTimer ?? DEFAULT_RUNELITE_PLUGINS.bossTimer,
      bossTimerAlert: p.bossTimerAlert ?? DEFAULT_RUNELITE_PLUGINS.bossTimerAlert,
      questHelper: p.questHelper ?? DEFAULT_RUNELITE_PLUGINS.questHelper,
      questHelperAutoStart:
        p.questHelperAutoStart ?? DEFAULT_RUNELITE_PLUGINS.questHelperAutoStart,
      questHelperShowOverlay:
        p.questHelperShowOverlay ?? DEFAULT_RUNELITE_PLUGINS.questHelperShowOverlay,
      questHelperHighlightDialog:
        p.questHelperHighlightDialog ?? DEFAULT_RUNELITE_PLUGINS.questHelperHighlightDialog,
      questHelperShowArrows:
        p.questHelperShowArrows ?? DEFAULT_RUNELITE_PLUGINS.questHelperShowArrows,
      questHelperShowWorldMap:
        p.questHelperShowWorldMap ?? DEFAULT_RUNELITE_PLUGINS.questHelperShowWorldMap,
      questHelperHighlightItems:
        p.questHelperHighlightItems ?? DEFAULT_RUNELITE_PLUGINS.questHelperHighlightItems,
      tileIndicators: p.tileIndicators ?? DEFAULT_RUNELITE_PLUGINS.tileIndicators,
      trueTile: p.trueTile ?? DEFAULT_RUNELITE_PLUGINS.trueTile,
      destinationTile: p.destinationTile ?? DEFAULT_RUNELITE_PLUGINS.destinationTile,
      hoverTile: p.hoverTile ?? DEFAULT_RUNELITE_PLUGINS.hoverTile,
      groundItemsOverlay: p.groundItemsOverlay ?? DEFAULT_RUNELITE_PLUGINS.groundItemsOverlay,
      opponentInfo: p.opponentInfo ?? DEFAULT_RUNELITE_PLUGINS.opponentInfo,
      lootTracker: p.lootTracker ?? DEFAULT_RUNELITE_PLUGINS.lootTracker,
      entityHider: p.entityHider ?? DEFAULT_RUNELITE_PLUGINS.entityHider,
      hideOtherPlayers: p.hideOtherPlayers ?? DEFAULT_RUNELITE_PLUGINS.hideOtherPlayers,
      hideNpcs: p.hideNpcs ?? DEFAULT_RUNELITE_PLUGINS.hideNpcs,
      distantHorizons: p.distantHorizons ?? DEFAULT_RUNELITE_PLUGINS.distantHorizons,
      distantHorizonsDistance:
        !(p as Record<string, unknown>).dhHorizonV2 &&
        (p.distantHorizonsDistance === undefined || Number(p.distantHorizonsDistance) <= 320)
          ? DEFAULT_RUNELITE_PLUGINS.distantHorizonsDistance
          : clampDrawDistance(p.distantHorizonsDistance),
      lowHpNotifier: p.lowHpNotifier ?? DEFAULT_RUNELITE_PLUGINS.lowHpNotifier,
    };
  } catch {
    return { ...DEFAULT_RUNELITE_PLUGINS };
  }
}

function savePersistedPlugins(cfg: RuneLitePluginSettings): void {
  try {
    window.localStorage.setItem(
      RUNELITE_PLUGINS_STORAGE_KEY,
      JSON.stringify({ ...cfg, dhHorizonV2: true })
    );
  } catch {
    // ignore quota errors
  }
}

function sanitizeGroundMarkers(raw: unknown): GroundMarkerDef[] {
  if (!Array.isArray(raw)) return [];
  const out: GroundMarkerDef[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Partial<GroundMarkerDef>;
    const x = Math.floor(Number(obj.x));
    const z = Math.floor(Number(obj.z));
    const p = Number(obj.plane);
    const plane: Plane = p === 1 ? 1 : p === 2 ? 2 : 0;
    if (!Number.isFinite(x) || !Number.isFinite(z) || x < 0 || z < 0 || x > 2048 || z > 2048) {
      continue;
    }
    const key = `${x},${z},${plane}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const color =
      typeof obj.color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(obj.color)
        ? obj.color
        : '#FFD54F';
    const label =
      typeof obj.label === 'string' && obj.label.trim().length > 0
        ? obj.label.trim().slice(0, 32)
        : undefined;
    out.push({ x, z, plane, color, ...(label ? { label } : {}) });
    if (out.length >= 256) break;
  }
  return out;
}

function loadPersistedGroundMarkers(): GroundMarkerDef[] {
  try {
    const raw = window.localStorage.getItem(GROUND_MARKERS_STORAGE_KEY);
    if (!raw) return [];
    return sanitizeGroundMarkers(JSON.parse(raw));
  } catch {
    return [];
  }
}

function savePersistedGroundMarkers(markers: readonly GroundMarkerDef[]): void {
  try {
    window.localStorage.setItem(GROUND_MARKERS_STORAGE_KEY, JSON.stringify(markers));
  } catch {
    // ignore quota errors
  }
}

function formatCompactNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}K`;
  return Math.round(n).toLocaleString('en-US');
}

function formatDurationShort(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '<1m';
  const s = Math.ceil(seconds);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const remS = s % 60;
  if (m < 60) return remS > 0 ? `${m}m ${remS}s` : `${m}m`;
  const h = Math.floor(m / 60);
  const remM = m % 60;
  if (h >= 100) return `${h}h`;
  return `${h}h ${remM}m`;
}

function formatCountdownMmSs(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

function isBossArchetype(typeId: string): boolean {
  if (BOSS_TYPE_IDS.has(typeId)) return true;
  const arch = getNpcArchetype(typeId) as ({ isBoss?: boolean } | undefined);
  return Boolean(arch?.isBoss);
}

function rlOnOff(on: boolean): string {
  const lang = getLang();
  if (lang === 'pt-BR') return on ? 'Lig.' : 'Desl.';
  if (lang === 'es') return on ? 'Sí' : 'No';
  return on ? 'ON' : 'OFF';
}

const SKILL_CALC_CAT_I18N: Readonly<Record<string, readonly [string, string]>> = {
  Adamant: ['Adamant', 'Adamantita'],
  Alchemy: ['Alquimia', 'Alquimia'],
  Allotment: ['Lote', 'Parcela'],
  Altar: ['Altar', 'Altar'],
  Arrows: ['Flechas', 'Flechas'],
  Bait: ['Isca', 'Cebo'],
  Bake: ['Assar', 'Hornear'],
  Bind: ['Vínculo', 'Atadura'],
  Bird: ['Ave', 'Ave'],
  Bonus: ['Bônus', 'Bonif.'],
  Boss: ['Chefe', 'Jefe'],
  Bow: ['Arco', 'Arco'],
  Box: ['Caixa', 'Caja'],
  Bronze: ['Bronze', 'Bronce'],
  Bury: ['Enterrar', 'Enterrar'],
  Cage: ['Armadilha', 'Jaula'],
  Canoe: ['Canoa', 'Canoa'],
  Combat: ['Combate', 'Combate'],
  Cooked: ['Cozido', 'Cocido'],
  Curse: ['Maldição', 'Maldición'],
  "D'hide": ['Couro Drag.', 'Cuero Drag.'],
  Enchant: ['Encantar', 'Encantar'],
  Essence: ['Essência', 'Esencia'],
  Fish: ['Peixe', 'Pez'],
  Gem: ['Gema', 'Gema'],
  Gems: ['Gemas', 'Gemas'],
  Harpoon: ['Arpão', 'Arpón'],
  Herb: ['Erva', 'Hierba'],
  High: ['Alto', 'Alto'],
  Iron: ['Ferro', 'Hierro'],
  Jewellery: ['Joias', 'Joyería'],
  Lap: ['Volta', 'Vuelta'],
  Leather: ['Couro', 'Cuero'],
  Logs: ['Troncos', 'Troncos'],
  Low: ['Baixo', 'Bajo'],
  Lure: ['Isca Mosca', 'Señuelo'],
  Mahogany: ['Mogno', 'Caoba'],
  Meat: ['Carne', 'Carne'],
  Mid: ['Médio', 'Medio'],
  Mithril: ['Mithril', 'Mithril'],
  Net: ['Rede', 'Red'],
  Oak: ['Carvalho', 'Roble'],
  Ore: ['Minério', 'Mineral'],
  Pickpocket: ['Furtar', 'Hurtar'],
  Plank: ['Tábua', 'Tablón'],
  Potion: ['Poção', 'Poción'],
  Runes: ['Runas', 'Runas'],
  Runite: ['Runita', 'Runita'],
  Smelt: ['Fundir', 'Fundir'],
  Special: ['Especial', 'Especial'],
  Spin: ['Fiando', 'Hilar'],
  Stall: ['Barraca', 'Puesto'],
  Steel: ['Aço', 'Acero'],
  String: ['Encordoar', 'Encordar'],
  Task: ['Tarefa', 'Tarea'],
  Teleport: ['Teleporte', 'Teletransp.'],
  Tree: ['Árvore', 'Árbol'],
  Unstrung: ['Sem Corda', 'Sin Cuerda'],
  Utility: ['Utilidade', 'Utilidad'],
};

function localizeSkillCalcCategory(cat: string): string {
  const lang = getLang();
  if (lang === 'en') return cat;
  const entry = SKILL_CALC_CAT_I18N[cat];
  if (!entry) return cat;
  return lang === 'pt-BR' ? entry[0] : entry[1];
}

// Concise, layout-safe EN | PT-BR | ES copy for all Wave 15 / 15B plugins (NPC & Item names stay 100% English!)
function w15Copy() {
  const lang = getLang();
  if (lang === 'pt-BR') {
    return {
      coreSection: 'Plugins Principais (8)',
      utilSection: 'Visual e Utilidades (6)',
      timersTitle: 'Timers e Buffs',
      timersDesc: 'Oração, bônus/drenos, veneno, antifogo, estamina, combate e TP Casa.',
      xpPause: 'Pausar',
      xpResume: 'Retomar',
      xpActionsLeft: 'ações',
      xpMoveRecent: 'Recentes no topo',
      xpHideMaxed: 'Ocultar Nv 99',
      xpSaveSession: 'Salvar sessão',
      skillCalcTitle: 'Calculadora de Habilidades',
      skillCalcDesc: 'Calcule ações exatas para qualquer nível alvo (1–99) com filtros e bônus.',
      openCalc: 'Abrir Calculadora',
      currentXp: 'XP Atual',
      targetLvl: 'Alvo Nv',
      targetXp: 'Alvo XP',
      xpRemaining: 'XP Restante',
      onlyUnlocked: 'Só liberados',
      bonusMult: 'Bônus',
      allCats: 'Todos',
      pinned: 'Fixado',
      filterMethods: 'Filtrar métodos...',
      colLv: 'Nv',
      colMethod: 'Método',
      colXp: 'XP',
      colActions: 'Ações',
      noMethods: 'Nenhum método encontrado.',
      shortestPathTitle: 'Menor Caminho (GPS)',
      shortestPathDesc: 'Rota A* no chão 3D, Minimapa e Mapa Mundi com recálculo automático.',
      destPlaceholder: 'Destino rápido...',
      activeQuestOpt: 'Passo da Missão Ativa',
      go: 'Ir',
      clearPath: 'Limpar',
      pathPrefix: 'Rota',
      tilesUnit: 'casas',
      unreachable: 'Destino inalcançável a partir daqui.',
      spShow3d: 'Chão 3D',
      spShowMini: 'Minimapa',
      spShowMap: 'Mapa Mundi',
      spAutoClear: 'Auto-limpar',
      spAvoidWildy: 'Evitar Wilderness',
      groundMarkersTitle: 'Marcadores de Tile',
      groundMarkersDesc: 'Shift+Botão Direito para marcar, colorir, rotular e compartilhar tiles.',
      alwaysShowMark: 'Sempre mostrar Marcar',
      gmMinimap: 'Mostrar no Minimapa',
      gmBorder: 'Borda',
      gmFill: 'Fundo',
      exportJson: 'Exportar',
      importJson: 'Importar',
      clearMarkers: 'Limpar',
      markersImported: 'Marcadores importados:',
      markersExported: 'JSON dos marcadores copiado!',
      examineTitle: 'Examinar',
      examineDesc: 'Exibe preço GE, High/Low Alch e atributos + drops de monstros.',
      exShowGe: 'Preço GE',
      exShowAlch: 'High Alch',
      exShowNpc: 'Stats NPC',
      priceOf: 'Preço de',
      each: 'un.',
      tradeable: 'Negociável',
      untradeable: 'Não negociável',
      stackable: 'Empilhável',
      statsLabel: 'Atributos',
      dropsLabel: 'Drops',
      lvlShort: 'Nv',
      maxHit: 'Dano Máx.',
      bossTimerTitle: 'Timer de Chefes',
      bossTimerDesc: 'Contagem de respawn ao vivo, KC da sessão e tempo de abate para 22 chefes.',
      bossAlertToggle: 'Alerta de respawn',
      bossRespawned: 'renasceu!',
      questHelperTitle: 'Guia de Missões',
      questHelperDesc: 'Checklist Inv/Banco, requisitos, destaque de diálogo, seta e beacon 3D.',
      openHelper: 'Abrir Guia',
      guidePath: 'Guiar Rota',
      clearBeacon: 'Limpar',
      questComplete: 'Missão concluída!',
      stageLabel: 'Etapa',
      targetPrefix: 'Alvo',
      grpInProg: 'Em andamento',
      grpNotStarted: 'Não iniciadas',
      grpCompleted: 'Concluídas',
      inBank: 'Banco',
      reqsLabel: 'Requisitos',
      qhAutoStart: 'Iniciar auto',
      qhOverlay: 'Painel na tela',
      qhDialog: 'Destacar diálogo',
      qhArrows: 'Setas 3D/Mini',
      qhWorldMap: 'Pin Mapa Mundi',
      qhInvItems: 'Destacar mochila',
      tipActivePrayers: 'oração(ões) ativa(s)',
      tipPoisoned: 'Envenenado',
      tipAntipoison: 'Imunidade a veneno',
      tipAntifire: 'Proteção antifogo',
      tipStamina: 'Poção de estamina',
      tipFreeze: 'Congelado / Telebloqueio',
      tipCombat: 'Timer de combate / X-log',
      tipHomeTp: 'Ritual de Teleporte Casa',
      killsWord: 'abate',
      killsPlural: 'abates',
      awaitingDrops: 'aguardando drops',
      totalWord: 'Total',
      pasteMarkersJson: 'Cole o JSON dos Marcadores de Tile:',
    };
  }
  if (lang === 'es') {
    return {
      coreSection: 'Plugins Principales (8)',
      utilSection: 'Visual y Utilidad (6)',
      timersTitle: 'Temporizadores y Buffs',
      timersDesc: 'Oración, bonos/drenajes, veneno, antifuego, estamina, combate y TP Casa.',
      xpPause: 'Pausar',
      xpResume: 'Reanudar',
      xpActionsLeft: 'acciones',
      xpMoveRecent: 'Recientes arriba',
      xpHideMaxed: 'Ocultar Niv 99',
      xpSaveSession: 'Guardar sesión',
      skillCalcTitle: 'Calculadora de Habilidades',
      skillCalcDesc: 'Calcula acciones exactas para cualquier nivel meta (1–99) con filtros.',
      openCalc: 'Abrir Calculadora',
      currentXp: 'XP Actual',
      targetLvl: 'Meta Niv',
      targetXp: 'Meta XP',
      xpRemaining: 'XP Restante',
      onlyUnlocked: 'Solo desbloq.',
      bonusMult: 'Bono',
      allCats: 'Todos',
      pinned: 'Fijado',
      filterMethods: 'Filtrar métodos...',
      colLv: 'Niv',
      colMethod: 'Método',
      colXp: 'XP',
      colActions: 'Acciones',
      noMethods: 'No se encontraron métodos.',
      shortestPathTitle: 'Ruta Más Corta (GPS)',
      shortestPathDesc: 'Ruta A* en suelo 3D, Minimapa y Mapa Mundi con recálculo automático.',
      destPlaceholder: 'Destino rápido...',
      activeQuestOpt: 'Paso de Misión Activa',
      go: 'Ir',
      clearPath: 'Limpiar',
      pathPrefix: 'Ruta',
      tilesUnit: 'casillas',
      unreachable: 'Destino inalcanzable desde aquí.',
      spShow3d: 'Suelo 3D',
      spShowMini: 'Minimapa',
      spShowMap: 'Mapa Mundi',
      spAutoClear: 'Auto-limpiar',
      spAvoidWildy: 'Evitar Wilderness',
      groundMarkersTitle: 'Marcadores de Suelo',
      groundMarkersDesc: 'Shift+Clic Derecho para marcar, colorear, etiquetar y compartir casillas.',
      alwaysShowMark: 'Siempre mostrar Marcar',
      gmMinimap: 'Mostrar en Minimapa',
      gmBorder: 'Borde',
      gmFill: 'Relleno',
      exportJson: 'Exportar',
      importJson: 'Importar',
      clearMarkers: 'Limpiar',
      markersImported: 'Marcadores importados:',
      markersExported: '¡JSON de marcadores copiado!',
      examineTitle: 'Examinar',
      examineDesc: 'Muestra precio GE, High/Low Alch y estadísticas + drops de monstruos.',
      exShowGe: 'Precio GE',
      exShowAlch: 'High Alch',
      exShowNpc: 'Stats NPC',
      priceOf: 'Precio de',
      each: 'c/u',
      tradeable: 'Intercambiable',
      untradeable: 'No intercambiable',
      stackable: 'Apilable',
      statsLabel: 'Estadísticas',
      dropsLabel: 'Drops',
      lvlShort: 'Niv',
      maxHit: 'Golpe Máx.',
      bossTimerTitle: 'Temporizador de Jefes',
      bossTimerDesc: 'Cuenta atrás de reaparición en vivo, KC y tiempo de muerte para 22 jefes.',
      bossAlertToggle: 'Alerta reaparición',
      bossRespawned: 'ha reaparecido!',
      questHelperTitle: 'Asistente de Misiones',
      questHelperDesc: 'Lista Inv/Banco, requisitos, diálogo resaltado, flecha y baliza 3D.',
      openHelper: 'Abrir Guía',
      guidePath: 'Guiar Ruta',
      clearBeacon: 'Limpiar',
      questComplete: '¡Misión completada!',
      stageLabel: 'Paso',
      targetPrefix: 'Objetivo',
      grpInProg: 'En progreso',
      grpNotStarted: 'Sin iniciar',
      grpCompleted: 'Completadas',
      inBank: 'Banco',
      reqsLabel: 'Requisitos',
      qhAutoStart: 'Inicio auto',
      qhOverlay: 'Panel pantalla',
      qhDialog: 'Resaltar diálogo',
      qhArrows: 'Flechas 3D/Mini',
      qhWorldMap: 'Pin Mapa Mundi',
      qhInvItems: 'Resaltar mochila',
      tipActivePrayers: 'oración(es) activa(s)',
      tipPoisoned: 'Envenenado',
      tipAntipoison: 'Inmunidad a veneno',
      tipAntifire: 'Protección antifuego',
      tipStamina: 'Poción de estamina',
      tipFreeze: 'Congelado / Telebloqueo',
      tipCombat: 'Temporizador de combate / X-log',
      tipHomeTp: 'Ritual de Teletransporte a Casa',
      killsWord: 'baja',
      killsPlural: 'bajas',
      awaitingDrops: 'esperando botín',
      totalWord: 'Total',
      pasteMarkersJson: 'Pega el JSON de Marcadores de Suelo:',
    };
  }
  return {
    coreSection: 'Core Plugins (8)',
    utilSection: 'Visual & Utility (6)',
    timersTitle: 'Timers & Buffs',
    timersDesc: 'Prayer, stat boosts/drains, poison, antifire, stamina, combat & Home TP.',
    xpPause: 'Pause',
    xpResume: 'Resume',
    xpActionsLeft: 'actions',
    xpMoveRecent: 'Move recent to top',
    xpHideMaxed: 'Hide maxed (99)',
    xpSaveSession: 'Save between sessions',
    skillCalcTitle: 'Skill Calculator',
    skillCalcDesc: 'Exact actions needed to reach any target level (1–99) with filters & bonus.',
    openCalc: 'Open Calculator',
    currentXp: 'Current XP',
    targetLvl: 'Target Lv',
    targetXp: 'Target XP',
    xpRemaining: 'XP Remaining',
    onlyUnlocked: 'Only unlocked',
    bonusMult: 'Bonus',
    allCats: 'All',
    pinned: 'Pinned',
    filterMethods: 'Filter methods...',
    colLv: 'Lv',
    colMethod: 'Method',
    colXp: 'XP',
    colActions: 'Actions',
    noMethods: 'No training methods match.',
    shortestPathTitle: 'Shortest Path',
    shortestPathDesc: 'A* GPS trail on 3D tiles, Minimap & World Map with auto-recalculation.',
    destPlaceholder: 'Quick destination...',
    activeQuestOpt: 'Active Quest Step',
    go: 'Go',
    clearPath: 'Clear',
    pathPrefix: 'Path',
    tilesUnit: 'tiles',
    unreachable: 'Destination is unreachable from here.',
    spShow3d: 'Draw on Tiles',
    spShowMini: 'Draw on Minimap',
    spShowMap: 'Draw on World Map',
    spAutoClear: 'Auto-clear arrival',
    spAvoidWildy: 'Avoid Wilderness',
    groundMarkersTitle: 'Ground Markers',
    groundMarkersDesc: 'Shift+Right-Click tiles to mark, color, label & share JSON tile packs.',
    alwaysShowMark: 'Always show Mark Tile',
    gmMinimap: 'Draw on Minimap',
    gmBorder: 'Border',
    gmFill: 'Fill',
    exportJson: 'Export',
    importJson: 'Import',
    clearMarkers: 'Clear',
    markersImported: 'Ground markers imported:',
    markersExported: 'Ground markers JSON copied!',
    examineTitle: 'Examine',
    examineDesc: 'Shows live GE Guide Price, High/Low Alch, and monster stats + drops.',
    exShowGe: 'Show GE Price',
    exShowAlch: 'Show High Alch',
    exShowNpc: 'Show NPC Stats',
    priceOf: 'Price of',
    each: 'ea',
    tradeable: 'Tradeable',
    untradeable: 'Untradeable',
    stackable: 'Stackable',
    statsLabel: 'Stats',
    dropsLabel: 'Drops',
    lvlShort: 'Lvl',
    maxHit: 'Max Hit',
    bossTimerTitle: 'Boss Timer',
    bossTimerDesc: 'Exact server respawn countdowns, session KC & TTK for all 22 bosses.',
    bossAlertToggle: 'Respawn chat alert',
    bossRespawned: 'has respawned!',
    questHelperTitle: 'Quest Helper',
    questHelperDesc: 'Inv/Bank checklist, reqs, dialogue highlight, minimap arrow & 3D beacon.',
    openHelper: 'Open Helper',
    guidePath: 'Guide Path',
    clearBeacon: 'Clear',
    questComplete: 'Quest complete!',
    stageLabel: 'Stage',
    targetPrefix: 'Target',
    grpInProg: 'In Progress',
    grpNotStarted: 'Not Started',
    grpCompleted: 'Completed',
    inBank: 'Bank',
    reqsLabel: 'Requirements',
    qhAutoStart: 'Auto start helper',
    qhOverlay: 'Screen overlay',
    qhDialog: 'Highlight dialog',
    qhArrows: 'Minimap & 3D arrows',
    qhWorldMap: 'World map pin',
    qhInvItems: 'Highlight inv items',
    tipActivePrayers: 'active prayer(s)',
    tipPoisoned: 'Poisoned',
    tipAntipoison: 'Antipoison immunity',
    tipAntifire: 'Antifire protection',
    tipStamina: 'Stamina potion',
    tipFreeze: 'Frozen / Teleblock',
    tipCombat: 'In-combat / X-log timer',
    tipHomeTp: 'Home Teleport ritual',
    killsWord: 'kill',
    killsPlural: 'kills',
    awaitingDrops: 'awaiting drops',
    totalWord: 'Total',
    pasteMarkersJson: 'Paste Ground Markers JSON:',
  };
}

export class RuneLitePlugins {
  readonly wrenchOrbEl: HTMLButtonElement;
  readonly hubModalEl: HTMLDivElement;
  readonly skillCalcModalEl: HTMLDivElement;
  readonly topLeftStackEl: HTMLDivElement;
  readonly vignetteEl: HTMLDivElement;

  private readonly pathPillEl: HTMLDivElement;
  private readonly opponentBoxEl: HTMLDivElement;
  private readonly timersRowEl: HTMLDivElement;
  private readonly questHelperEl: HTMLDivElement;
  private readonly xpCardEl: HTMLDivElement;
  private readonly lootCardEl: HTMLDivElement;

  private settings: RuneLitePluginSettings;
  private readonly listeners = new Set<(cfg: RuneLitePluginSettings) => void>();

  private inWorld = false;
  private hubOpen = false;
  private hubSearch = '';
  private xpCollapsed: boolean;
  private lootCollapsed: boolean;
  private tutorialRawMode = false;

  // 1. XP Tracker Pause/Resume + Session persistence
  private xpPaused = false;
  private xpPauseStartedAtMs = 0;
  private xpTotalPausedMs = 0;

  // 2. Timers & Buffs extra potion/status countdowns
  private antipoisonUntilMs = 0;
  private antifireUntilMs = 0;
  private staminaUntilMs = 0;
  private freezeUntilMs = 0;
  private statRestoreNextMs = 0;

  // 3. Skill Calculator state
  private skillCalcOpen = false;
  private calcSkill: SkillId = 'mining';
  private calcCurrentXpOverride: number | null = null;
  private calcTargetLevel = 50;
  private calcTargetXp = xpForLevel(50);
  private calcCategory = 'All';
  private calcOnlyUnlocked = false;
  private calcBonusMult: 1 | 1.025 = 1;
  private calcPinnedMethodId: string | null = null;
  private calcSearch = '';

  // 4. Shortest Path GPS state + off-path recalculation
  private activePathLabel = '';
  private activePathDest: ShortestPathTile | null = null;
  private activePathTiles: ShortestPathTile[] = [];
  private lastRecalcAtMs = 0;
  private pathFromQuestHelper = false;

  // 5. Ground Markers state (persisted in oldrune_ground_markers_v1)
  private groundMarkers: GroundMarkerDef[] = [];

  // 6. Examine live GE prices cache
  private gePrices: Record<string, number> = {};

  // 7. Boss Respawn Timers + Session KC + TTK
  private readonly activeBossTimers = new Map<string, ActiveBossTimer>();
  private readonly bossSessionKc = new Map<string, number>();
  private readonly bossEngageStartMs = new Map<number, number>();

  // 8. Quest Helper PRO MAX state (with Bank item cache, accordion sections & Auto-Path!)
  private questHelperOpen = false;
  private questHelperCollapsed = false;
  private questHelperQuestId: QuestId = 'cooks_assistant';
  private lastRenderedQhQuestId: QuestId | '' = '';
  private forceQuestHelperRender = false;
  private questHelperGuideActive = false;
  private questHelperAutoPath = false;
  private lastAutoPathKey = '';
  private qhSecReqsOpen = true;
  private qhSecItemsOpen = true;
  private qhSecStepsOpen = true;
  private readonly qhExpandedItemIds = new Set<string>();
  private questAutoStartedOnce = false;
  private selfQuests: Partial<Record<QuestId, number>> = {};
  private selfQuestPoints = 0;
  private selfInventory: (ItemStack | null)[] = [];
  private selfEquipment: EquipmentMap = {};
  private readonly bankItemCounts = new Map<string, number>();

  private playerCombatLevel = 3;
  private selfSkills: FullPlayerSyncPayload['skills'] | null = null;
  private activePrayers: readonly string[] = [];
  private currentHp = 10;
  private maxHp = 10;
  private currentPrayer = 1;
  private maxPrayer = 1;
  private poisonedUntilMs = 0;
  private combatTimerUntilMs = 0;
  private homeTpStartedAtMs = 0;
  private homeTpActive = false;

  // Opponent tracking
  private activeTarget: ActiveCombatTarget | null = null;
  private lastKnownNpcAlive = new Map<
    number,
    {
      typeId: string;
      name: string;
      x: number;
      z: number;
      plane: number;
      hp: number;
      maxHp: number;
      damagedAtMs: number;
    }
  >();
  private lastSelfX = 454;
  private lastSelfZ = 826;
  private lastSelfPlane: Plane = 0;
  private hasSelfPos = false;

  // XP session tracking
  private readonly sessionSkills = new Map<SkillId, SkillSessionStats>();

  // Loot session tracking
  private readonly knownGroundIds = new Set<number>();
  private groundSeeded = false;
  private readonly recentKills: RecentKillMarker[] = [];
  private totalKills = 0;
  private readonly lootTotals = new Map<string, LootItemEntry>();
  private totalLootGp = 0;

  // Render throttle
  private lastRenderedTimerSec = -1;
  private lastPathHtml = '';
  private lastOpponentHtml = '';
  private lastTimersHtml = '';
  private lastQuestHelperHtml = '';
  private lastXpHtml = '';
  private lastLootHtml = '';
  private lastVignetteMode: 'none' | 'hp' | 'prayer' = 'none';
  private hubScrollMemory: ScrollSnapshot | null = null;
  private lastCalcSkillRendered: SkillId | '' = '';
  private readonly calcScrollMemory = new Map<SkillId, ScrollSnapshot>();

  private readonly keyHandler: (e: KeyboardEvent) => void;
  private readonly timerTickId: ReturnType<typeof setInterval>;
  private readonly unsubLang: () => void;

  constructor(
    private readonly hudShell: HTMLElement,
    private readonly modalStage: HTMLElement,
    private readonly cb: RuneLitePluginsCallbacks = {}
  ) {
    this.settings = loadPersistedPlugins();
    this.groundMarkers = loadPersistedGroundMarkers();
    if (this.settings.xpSaveSessions) {
      this.loadPersistedXpSession();
    }
    const mob = isMobileMode();
    this.xpCollapsed = mob;
    this.lootCollapsed = mob;

    // 1. Subtle screen-edge Low-HP / Low-Prayer alert vignette
    this.vignetteEl = document.createElement('div');
    this.vignetteEl.className = 'rl-vignette-alert hidden';
    this.hudShell.appendChild(this.vignetteEl);

    // 2. Subtle Wrench Orb beside Minimap (opens Plugin Hub)
    this.wrenchOrbEl = document.createElement('button');
    this.wrenchOrbEl.type = 'button';
    this.wrenchOrbEl.className = 'rl-plugins-orb osrs-stone-btn hidden';
    this.wrenchOrbEl.dataset.pluginsOrb = 'true';
    this.wrenchOrbEl.title = t('plugins.title');
    this.wrenchOrbEl.innerHTML = `${renderHudIcon('plugins', 13, 'rl-svg-icon')}<span>${escapeHtml(t('settings.plugins'))}</span>`;
    this.wrenchOrbEl.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.toggleHub();
    });
    this.hudShell.appendChild(this.wrenchOrbEl);

    // 3. Unified Top-Left Non-Overlapping Overlay Stack
    this.topLeftStackEl = document.createElement('div');
    this.topLeftStackEl.className = 'rl-topleft-stack';

    this.pathPillEl = document.createElement('div');
    this.pathPillEl.className = 'rl-path-pill hidden';
    this.pathPillEl.dataset.shortestPathPill = 'true';

    this.opponentBoxEl = document.createElement('div');
    this.opponentBoxEl.className = 'rl-opponent-box hidden';

    this.timersRowEl = document.createElement('div');
    this.timersRowEl.className = 'rl-timers-row hidden';

    this.questHelperEl = document.createElement('div');
    this.questHelperEl.className = 'rl-questhelper-card rl-quest-card hidden';
    this.questHelperEl.dataset.questHelperWidget = 'true';

    this.xpCardEl = document.createElement('div');
    this.xpCardEl.className = 'rl-tracker-card hidden';

    this.lootCardEl = document.createElement('div');
    this.lootCardEl.className = 'rl-tracker-card hidden';

    this.topLeftStackEl.append(
      this.pathPillEl,
      this.opponentBoxEl,
      this.timersRowEl,
      this.questHelperEl,
      this.xpCardEl,
      this.lootCardEl
    );
    this.hudShell.appendChild(this.topLeftStackEl);

    // 4. Plugin Hub Carved-Stone Modal (14 Built-In Plugins)
    this.hubModalEl = document.createElement('div');
    this.hubModalEl.className = 'osrs-modal-window osrs-modal-surface rl-hub-modal';
    this.hubModalEl.style.display = 'none';
    this.modalStage.appendChild(this.hubModalEl);

    // 5. Skill Calculator Carved-Stone Modal (All 23 Skills)
    this.skillCalcModalEl = document.createElement('div');
    this.skillCalcModalEl.className = 'osrs-modal-window osrs-modal-surface rl-skillcalc-modal';
    this.skillCalcModalEl.dataset.skillCalcModal = 'true';
    this.skillCalcModalEl.style.display = 'none';
    this.modalStage.appendChild(this.skillCalcModalEl);

    this.keyHandler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (this.skillCalcOpen) {
          e.preventDefault();
          this.closeSkillCalculator();
        } else if (this.hubOpen) {
          e.preventDefault();
          this.closeHub();
        }
      }
    };
    window.addEventListener('keydown', this.keyHandler);

    // 1-second lightweight countdown refresh for Timers, Boss Respawns, XP/hr & Opponent auto-fade
    this.timerTickId = setInterval(() => {
      if (!this.inWorld) return;
      this.refreshDynamicWidgets();
    }, 1000);

    this.unsubLang = onLangChange(() => {
      this.wrenchOrbEl.title = t('plugins.title');
      this.wrenchOrbEl.innerHTML = `${renderHudIcon('plugins', 13, 'rl-svg-icon')}<span>${escapeHtml(t('settings.plugins'))}</span>`;
      this.lastPathHtml = '';
      this.lastTimersHtml = '';
      this.lastQuestHelperHtml = '';
      this.lastXpHtml = '';
      this.lastLootHtml = '';
      this.refreshDynamicWidgets(true);
      if (this.hubOpen) this.renderHub();
      if (this.skillCalcOpen) this.renderSkillCalculator();
    });
  }

  // =========================================================================
  // SETTINGS PERSISTENCE & STRICT ON/OFF TOGGLE ISOLATION
  // =========================================================================
  getSettings(): RuneLitePluginSettings {
    return { ...this.settings };
  }

  /**
   * Runtime effective settings sent to the 3D renderer and HUD overlays.
   * When tutorialRawMode === true (tutorialStep < 25), all 13 gameplay/overlay
   * plugins are suspended while keeping Distant Horizons ON and NEVER mutating
   * the user's persisted localStorage preferences.
   */
  getEffectiveSettings(): RuneLitePluginSettings {
    if (!this.tutorialRawMode) return { ...this.settings };
    return {
      ...this.settings,
      xpTracker: false,
      boostsTimers: false,
      skillCalculator: false,
      shortestPath: false,
      shortestPathShow3d: false,
      shortestPathShowMinimap: false,
      shortestPathShowWorldMap: false,
      groundMarkers: false,
      alwaysShowMarkTile: false,
      groundMarkersShowMinimap: false,
      examine: false,
      examineShowGe: false,
      examineShowAlch: false,
      examineShowNpcStats: false,
      bossTimer: false,
      bossTimerAlert: false,
      questHelper: false,
      questHelperShowOverlay: false,
      questHelperHighlightDialog: false,
      questHelperShowArrows: false,
      questHelperShowWorldMap: false,
      questHelperHighlightItems: false,
      tileIndicators: false,
      trueTile: false,
      destinationTile: false,
      hoverTile: false,
      groundItemsOverlay: false,
      opponentInfo: false,
      lootTracker: false,
      entityHider: false,
      hideOtherPlayers: false,
      hideNpcs: false,
      lowHpNotifier: false,
    };
  }

  isTutorialRawMode(): boolean {
    return this.tutorialRawMode;
  }

  setTutorialRawMode(active: boolean): void {
    const next = Boolean(active);
    const changed = next !== this.tutorialRawMode;
    this.tutorialRawMode = next;
    this.wrenchOrbEl.classList.toggle('hidden', !this.inWorld || this.tutorialRawMode);
    if (!changed) return;

    if (next) {
      this.closeHub();
      this.closeSkillCalculator();
      this.activeTarget = null;
      this.combatTimerUntilMs = 0;
    }

    this.emitGroundMarkers();
    this.emitShortestPathVisuals();
    this.syncQuestHelperSideEffects();

    this.lastPathHtml = '';
    this.lastOpponentHtml = '';
    this.lastTimersHtml = '';
    this.lastQuestHelperHtml = '';
    this.lastXpHtml = '';
    this.lastLootHtml = '';
    this.refreshDynamicWidgets(true);

    const eff = this.getEffectiveSettings();
    for (const fn of this.listeners) {
      try {
        fn(eff);
      } catch {
        // isolate subscriber errors
      }
    }
  }

  onChange(listener: (cfg: RuneLitePluginSettings) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  updateSettings(patch: Partial<RuneLitePluginSettings>, rerenderHub = true): void {
    const prev = this.settings;
    const next: RuneLitePluginSettings = {
      ...prev,
      ...patch,
      distantHorizonsDistance: clampDrawDistance(
        patch.distantHorizonsDistance ?? prev.distantHorizonsDistance
      ),
      groundMarkersBorderWidth: clampInt(
        patch.groundMarkersBorderWidth ?? prev.groundMarkersBorderWidth,
        1,
        4,
        2
      ),
      groundMarkersFillOpacity: clampInt(
        patch.groundMarkersFillOpacity ?? prev.groundMarkersFillOpacity,
        0,
        50,
        16
      ),
    };
    this.settings = next;
    savePersistedPlugins(next);

    // Strict immediate toggle propagation (turning ANY plugin OFF removes 100% of its UI/3D/map layers!)
    if (
      next.groundMarkers !== prev.groundMarkers ||
      next.groundMarkersShowMinimap !== prev.groundMarkersShowMinimap ||
      next.groundMarkersBorderWidth !== prev.groundMarkersBorderWidth ||
      next.groundMarkersFillOpacity !== prev.groundMarkersFillOpacity
    ) {
      this.emitGroundMarkers();
    }

    if (!next.shortestPath && (prev.shortestPath || this.activePathTiles.length > 0 || this.activePathLabel)) {
      this.clearShortestPath();
    } else if (
      next.shortestPath !== prev.shortestPath ||
      next.shortestPathShow3d !== prev.shortestPathShow3d ||
      next.shortestPathShowMinimap !== prev.shortestPathShowMinimap ||
      next.shortestPathShowWorldMap !== prev.shortestPathShowWorldMap ||
      next.shortestPathAutoClear !== prev.shortestPathAutoClear ||
      next.shortestPathColor !== prev.shortestPathColor
    ) {
      this.emitShortestPathVisuals();
    }

    if (!next.skillCalculator && this.skillCalcOpen) {
      this.closeSkillCalculator();
    }

    if (!next.questHelper && (prev.questHelper || this.questHelperOpen || this.questHelperGuideActive)) {
      this.closeQuestHelper();
    } else if (!next.questHelper) {
      this.syncQuestHelperSideEffects();
    } else if (
      next.questHelperShowArrows !== prev.questHelperShowArrows ||
      next.questHelperShowWorldMap !== prev.questHelperShowWorldMap ||
      next.questHelperHighlightDialog !== prev.questHelperHighlightDialog ||
      next.questHelperHighlightItems !== prev.questHelperHighlightItems ||
      next.questHelperShowOverlay !== prev.questHelperShowOverlay
    ) {
      this.syncQuestHelperSideEffects();
    }

    if (!next.xpSaveSessions && prev.xpSaveSessions) {
      try {
        window.localStorage.removeItem(XP_SESSION_STORAGE_KEY);
      } catch {
        // ignore
      }
    }

    this.lastPathHtml = '';
    this.lastTimersHtml = '';
    this.lastQuestHelperHtml = '';
    this.lastXpHtml = '';
    this.lastLootHtml = '';
    this.refreshDynamicWidgets(true);
    if (this.hubOpen && rerenderHub) this.renderHub();
    const eff = this.getEffectiveSettings();
    for (const fn of this.listeners) {
      try {
        fn(eff);
      } catch {
        // isolate subscriber errors
      }
    }
  }

  resetDefaults(): void {
    this.updateSettings({ ...DEFAULT_RUNELITE_PLUGINS });
  }

  setInWorld(inWorld: boolean): void {
    this.inWorld = inWorld;
    this.wrenchOrbEl.classList.toggle('hidden', !inWorld || this.tutorialRawMode);
    if (!inWorld) {
      this.closeHub();
      this.closeSkillCalculator();
      this.clearShortestPath();
      this.closeQuestHelper();
      this.questAutoStartedOnce = false;
      this.bankItemCounts.clear();
      this.groundSeeded = false;
      this.knownGroundIds.clear();
      this.lastKnownNpcAlive.clear();
      this.recentKills.length = 0;
      this.activeBossTimers.clear();
      this.bossEngageStartMs.clear();
      this.activeTarget = null;
      this.hasSelfPos = false;
      this.homeTpActive = false;
      this.vignetteEl.classList.add('hidden');
      this.lastVignetteMode = 'none';
    } else {
      this.emitGroundMarkers();
    }
    this.refreshDynamicWidgets(true);
  }

  // =========================================================================
  // PLUGIN HUB & SKILL CALCULATOR MODAL LIFECYCLE
  // =========================================================================
  isOpen(): boolean {
    return this.hubOpen || this.skillCalcOpen;
  }

  isHubOpen(): boolean {
    return this.hubOpen;
  }

  isSkillCalcOpen(): boolean {
    return this.skillCalcOpen;
  }

  openHub(): void {
    if (this.tutorialRawMode) return;
    this.closeSkillCalculator();
    this.hubOpen = true;
    if (!this.hubModalEl.isConnected) {
      this.modalStage.appendChild(this.hubModalEl);
    }
    this.hubModalEl.style.display = 'flex';
    this.wrenchOrbEl.classList.add('active');
    this.renderHub();
  }

  closeHub(): void {
    if (!this.hubOpen) return;
    const snap = captureScrollState(this.hubModalEl);
    if (snap.entries.size > 0) this.hubScrollMemory = snap;
    this.hubOpen = false;
    this.hubModalEl.style.display = 'none';
    this.hubModalEl.innerHTML = '';
    this.wrenchOrbEl.classList.remove('active');
  }

  toggleHub(): void {
    if (this.tutorialRawMode) {
      this.closeHub();
      return;
    }
    if (this.hubOpen) this.closeHub();
    else this.openHub();
  }

  openSkillCalculator(skill?: SkillId): void {
    if (this.tutorialRawMode) return;
    this.closeHub();
    if (!this.settings.skillCalculator) {
      this.updateSettings({ skillCalculator: true }, false);
    }
    if (skill && SKILL_IDS.includes(skill)) {
      this.calcSkill = skill;
      this.calcCategory = 'All';
      this.calcPinnedMethodId = null;
    }
    this.calcCurrentXpOverride = null;
    const curXp = Math.floor((this.selfSkills?.[this.calcSkill]?.xpTenths ?? 0) / 10);
    const curLvl = levelForXp(curXp);
    this.calcTargetLevel = Math.min(
      99,
      Math.max(curLvl + 1, this.calcTargetLevel > curLvl ? this.calcTargetLevel : curLvl + 1)
    );
    this.calcTargetXp = xpForLevel(this.calcTargetLevel);
    this.skillCalcOpen = true;
    if (!this.skillCalcModalEl.isConnected) {
      this.modalStage.appendChild(this.skillCalcModalEl);
    }
    this.skillCalcModalEl.style.display = 'flex';
    this.renderSkillCalculator();
  }

  closeSkillCalculator(): void {
    if (!this.skillCalcOpen) return;
    const snap = captureScrollState(this.skillCalcModalEl);
    if (snap.entries.size > 0) {
      this.calcScrollMemory.set(this.calcSkill, snap);
    }
    this.lastCalcSkillRendered = '';
    this.skillCalcOpen = false;
    this.skillCalcModalEl.style.display = 'none';
    this.skillCalcModalEl.innerHTML = '';
  }

  // =========================================================================
  // GROUND MARKERS PLUGIN (Shift+Right-Click Mark/Unmark/Label/Color + JSON)
  // =========================================================================
  getGroundMarkers(): readonly GroundMarkerDef[] {
    return !this.tutorialRawMode && this.settings.groundMarkers ? this.groundMarkers : [];
  }

  hasGroundMarker(x: number, z: number, plane: Plane): boolean {
    return this.groundMarkers.some((m) => m.x === x && m.z === z && m.plane === plane);
  }

  getGroundMarker(x: number, z: number, plane: Plane): GroundMarkerDef | undefined {
    return this.groundMarkers.find((m) => m.x === x && m.z === z && m.plane === plane);
  }

  shouldShowGroundMarkerOptions(shiftKey: boolean): boolean {
    return (
      !this.tutorialRawMode &&
      this.settings.groundMarkers &&
      (shiftKey || this.settings.alwaysShowMarkTile)
    );
  }

  toggleGroundMarker(
    x: number,
    z: number,
    plane: Plane,
    color?: string,
    label?: string
  ): boolean {
    if (this.tutorialRawMode) return false;
    const tx = Math.floor(x);
    const tz = Math.floor(z);
    const idx = this.groundMarkers.findIndex((m) => m.x === tx && m.z === tz && m.plane === plane);
    if (idx >= 0) {
      this.groundMarkers.splice(idx, 1);
      savePersistedGroundMarkers(this.groundMarkers);
      this.emitGroundMarkers();
      if (this.hubOpen) this.renderHub();
      return false;
    }
    const cleanColor =
      typeof color === 'string' && /^#[0-9A-Fa-f]{6}$/.test(color)
        ? color
        : this.settings.markerColor;
    const cleanLabel =
      typeof label === 'string' && label.trim().length > 0
        ? label.trim().slice(0, 32)
        : undefined;
    this.groundMarkers.push({
      x: tx,
      z: tz,
      plane,
      color: cleanColor,
      ...(cleanLabel ? { label: cleanLabel } : {}),
    });
    savePersistedGroundMarkers(this.groundMarkers);
    this.emitGroundMarkers();
    if (this.hubOpen) this.renderHub();
    return true;
  }

  setGroundMarkerLabel(x: number, z: number, plane: Plane, label: string): void {
    if (this.tutorialRawMode) return;
    const tx = Math.floor(x);
    const tz = Math.floor(z);
    const existing = this.groundMarkers.find((m) => m.x === tx && m.z === tz && m.plane === plane);
    const clean = label.trim().slice(0, 32);
    if (existing) {
      if (clean) existing.label = clean;
      else delete existing.label;
    } else {
      this.groundMarkers.push({
        x: tx,
        z: tz,
        plane,
        color: this.settings.markerColor,
        ...(clean ? { label: clean } : {}),
      });
    }
    savePersistedGroundMarkers(this.groundMarkers);
    this.emitGroundMarkers();
    if (this.hubOpen) this.renderHub();
  }

  cycleGroundMarkerColor(x: number, z: number, plane: Plane): string {
    if (this.tutorialRawMode) return this.settings.markerColor;
    const tx = Math.floor(x);
    const tz = Math.floor(z);
    const existing = this.groundMarkers.find((m) => m.x === tx && m.z === tz && m.plane === plane);
    if (!existing) {
      this.toggleGroundMarker(tx, tz, plane);
      return this.settings.markerColor;
    }
    const curIdx = GROUND_MARKER_COLORS.findIndex(
      (hex) => hex.toLowerCase() === existing.color.toLowerCase()
    );
    const nextColor = GROUND_MARKER_COLORS[(curIdx + 1) % GROUND_MARKER_COLORS.length];
    existing.color = nextColor;
    savePersistedGroundMarkers(this.groundMarkers);
    this.emitGroundMarkers();
    if (this.hubOpen) this.renderHub();
    return nextColor;
  }

  clearGroundMarkers(): void {
    this.groundMarkers = [];
    savePersistedGroundMarkers(this.groundMarkers);
    this.emitGroundMarkers();
    if (this.hubOpen) this.renderHub();
  }

  exportGroundMarkersJson(): string {
    return JSON.stringify(this.groundMarkers);
  }

  importGroundMarkersJson(raw: string): { ok: boolean; count: number; error?: string } {
    try {
      const parsed = JSON.parse(raw);
      const clean = sanitizeGroundMarkers(parsed);
      this.groundMarkers = clean;
      savePersistedGroundMarkers(this.groundMarkers);
      this.emitGroundMarkers();
      if (this.hubOpen) this.renderHub();
      return { ok: true, count: clean.length };
    } catch {
      return { ok: false, count: 0, error: 'Invalid JSON' };
    }
  }

  private emitGroundMarkers(): void {
    const on = !this.tutorialRawMode && this.settings.groundMarkers;
    const active = on ? [...this.groundMarkers] : [];
    this.cb.onGroundMarkersChange?.(active, {
      showMinimap: on && this.settings.groundMarkersShowMinimap,
      borderWidth: this.settings.groundMarkersBorderWidth,
      fillOpacity: this.settings.groundMarkersFillOpacity,
    });
  }

  // =========================================================================
  // SHORTEST PATH PLUGIN (3-Layer GPS + Avoid Wilderness + Off-Path Recalc)
  // =========================================================================
  private emitShortestPathVisuals(): void {
    const active =
      !this.tutorialRawMode && this.settings.shortestPath && this.activePathTiles.length > 0;
    this.cb.onSetShortestPath?.(active ? this.activePathTiles : null, {
      show3d: active && this.settings.shortestPathShow3d,
      showMinimap: active && this.settings.shortestPathShowMinimap,
      showWorldMap: active && this.settings.shortestPathShowWorldMap,
      autoClear: this.settings.shortestPathAutoClear,
      color: this.settings.shortestPathColor,
    });
  }

  setShortestPathTo(x: number, z: number, plane: Plane, label?: string): ShortestPathTile[] {
    if (this.tutorialRawMode) return [];
    if (!this.settings.shortestPath) {
      this.updateSettings({ shortestPath: true }, false);
    }
    const tx = Math.floor(x);
    const tz = Math.floor(z);
    const from: ShortestPathTile = {
      x: Math.floor(this.lastSelfX),
      z: Math.floor(this.lastSelfZ),
      plane: this.lastSelfPlane,
    };
    const to: ShortestPathTile = { x: tx, z: tz, plane };
    const tiles =
      this.cb.onComputeShortestPath?.(from, to, {
        avoidWilderness: this.settings.shortestPathAvoidWilderness,
      }) ?? [];
    if (tiles.length === 0 && (from.x !== to.x || from.z !== to.z)) {
      const c = w15Copy();
      this.cb.onLocalChat?.(`${c.shortestPathTitle}: ${c.unreachable}`);
      return [];
    }
    this.activePathLabel = label || `(${tx}, ${tz})`;
    this.activePathDest = to;
    this.activePathTiles = tiles;
    this.pathFromQuestHelper = false;
    this.lastRecalcAtMs = Date.now();
    this.emitShortestPathVisuals();
    this.lastPathHtml = '';
    this.refreshDynamicWidgets(true);
    return tiles;
  }

  syncShortestPathTiles(tiles: readonly ShortestPathTile[]): void {
    if (!this.activePathLabel && tiles.length === 0) return;
    if (tiles.length === 0) {
      if (this.activePathTiles.length > 0 || this.activePathLabel) {
        this.activePathTiles = [];
        this.activePathDest = null;
        this.activePathLabel = '';
        this.pathFromQuestHelper = false;
        this.lastPathHtml = '';
        this.refreshDynamicWidgets(true);
      }
      return;
    }
    const prevLen = this.activePathTiles.length;
    this.activePathTiles = [...tiles];

    // Official ShortestPath Recalculate Distance: if player wanders > 4 tiles off-path, recompute!
    const now = Date.now();
    if (this.activePathDest && now - this.lastRecalcAtMs > 1800) {
      let minDist = Infinity;
      for (let i = 0; i < Math.min(24, tiles.length); i++) {
        const pt = tiles[i];
        if (pt.plane !== this.lastSelfPlane) continue;
        const d = Math.max(Math.abs(pt.x - this.lastSelfX), Math.abs(pt.z - this.lastSelfZ));
        if (d < minDist) minDist = d;
      }
      if (minDist > 4 && minDist < Infinity) {
        this.lastRecalcAtMs = now;
        const recomputed =
          this.cb.onComputeShortestPath?.(
            {
              x: Math.floor(this.lastSelfX),
              z: Math.floor(this.lastSelfZ),
              plane: this.lastSelfPlane,
            },
            this.activePathDest,
            { avoidWilderness: this.settings.shortestPathAvoidWilderness }
          ) ?? [];
        if (recomputed.length > 0) {
          this.activePathTiles = recomputed;
          this.emitShortestPathVisuals();
        }
      }
    }

    if (this.activePathTiles.length !== prevLen) {
      this.refreshDynamicWidgets(true);
    }
  }

  clearShortestPath(): void {
    this.activePathTiles = [];
    this.activePathDest = null;
    this.activePathLabel = '';
    this.pathFromQuestHelper = false;
    this.emitShortestPathVisuals();
    this.lastPathHtml = '';
    this.refreshDynamicWidgets(true);
  }

  // =========================================================================
  // EXAMINE PLUGIN (1:1 RuneLite Format: GE Price, HA, LA, Tradeable + NPC Drops)
  // =========================================================================
  updateGePrices(prices: Readonly<Record<string, number>>): void {
    this.gePrices = { ...this.gePrices, ...prices };
  }

  formatExamineText(rawExamine: string): string {
    return tExamine(rawExamine);
  }

  emitItemExamine(itemId: string, qty = 1): string | null {
    if (this.tutorialRawMode || !this.settings.examine) return null;
    if (!this.settings.examineShowGe && !this.settings.examineShowAlch) return null;
    const def = getItem(itemId);
    if (!def) return null;
    const count = Math.max(1, Math.floor(qty));
    const geEach = itemId === 'coins' ? 1 : (this.gePrices[itemId] ?? Math.max(1, def.value ?? 1));
    const haEach = itemId === 'coins' ? 1 : Math.floor((def.value ?? 0) * 0.6);
    const laEach = itemId === 'coins' ? 1 : Math.floor((def.value ?? 0) * 0.4);
    const qtyStr = formatGp(count);

    // Emit canonical English template strings so ChatboxHud translates via tSystem(...)
    // and live-retranslates instantaneously whenever the player switches EN <-> PT-BR <-> ES!
    const parts: string[] = [];
    if (this.settings.examineShowGe) {
      parts.push(
        count > 1
          ? `GE ${formatGp(geEach * count)} gp (${formatGp(geEach)} ea)`
          : `GE ${formatGp(geEach)} gp`
      );
    }
    if (this.settings.examineShowAlch) {
      parts.push(
        count > 1
          ? `HA ${formatGp(haEach * count)} gp (${formatGp(haEach)} ea)`
          : `HA ${formatGp(haEach)} gp, LA ${formatGp(laEach)} gp`
      );
    }
    const tags: string[] = [];
    if (!def.tradeable) tags.push('Untradeable');
    if (def.stackable) tags.push('Stackable');
    const tagSuffix = tags.length > 0 ? ` [${tags.join(' · ')}]` : '';

    const prefix = count > 1 ? `Price of ${qtyStr} x ${def.name}` : `Price of ${def.name}`;
    const line =
      this.settings.examineShowGe && this.settings.examineShowAlch && tags.length === 0
        ? count > 1
          ? `Price of ${qtyStr} x ${def.name}: GE ${formatGp(geEach * count)} gp (${formatGp(geEach)} ea), HA ${formatGp(haEach * count)} gp (${formatGp(haEach)} ea)`
          : `Price of ${def.name}: GE ${formatGp(geEach)} gp, HA ${formatGp(haEach)} gp`
        : `${prefix}: ${parts.join(', ')}${tagSuffix}`;
    this.cb.onLocalChat?.(line);
    return line;
  }

  emitNpcExamine(typeId: string): string | null {
    if (this.tutorialRawMode || !this.settings.examine || !this.settings.examineShowNpcStats) return null;
    const arch = getNpcArchetype(typeId);
    if (!arch || arch.combatLevel <= 0) return null;

    // Collect up to 3 notable drops (Item names 100% original English!)
    const dropNames: string[] = [];
    const seenDrop = new Set<string>();
    for (const d of arch.guaranteedDrops ?? []) {
      const it = getItem(d.itemId);
      if (it && !seenDrop.has(it.id)) {
        seenDrop.add(it.id);
        dropNames.push(it.name);
      }
      if (dropNames.length >= 2) break;
    }
    for (const d of arch.rareDrops ?? []) {
      const it = getItem(d.itemId);
      if (it && !seenDrop.has(it.id)) {
        seenDrop.add(it.id);
        dropNames.push(it.name);
      }
      if (dropNames.length >= 4) break;
    }
    // Canonical English template rendered through ChatboxHud tSystem(...) for live EN/PT-BR/ES switching!
    const dropsStr = dropNames.length > 0 ? ` · Drops: ${dropNames.join(', ')}` : '';
    const line = `${arch.name} — Stats: Lvl ${arch.combatLevel} · ${arch.maxHp} HP · Max Hit ${arch.maxHit}${dropsStr}`;
    this.cb.onLocalChat?.(line);
    return line;
  }

  // =========================================================================
  // QUEST HELPER PLUGIN (All 25 Quests, Inv+Bank Checklist, Dialog/Item Highlights)
  // =========================================================================
  openQuestHelper(questId?: QuestId): void {
    if (this.tutorialRawMode) return;
    if (!this.settings.questHelper) {
      this.updateSettings({ questHelper: true }, false);
    }
    if (questId && QUEST_HELPER_DEFS[questId]) {
      this.questHelperQuestId = questId;
    } else if (!this.questHelperOpen) {
      const inProg = QUESTS.find((q) => {
        const stg = this.selfQuests[q.id] ?? 0;
        return stg > 0 && stg < q.completeStage;
      });
      this.questHelperQuestId = inProg?.id ?? 'cooks_assistant';
    }
    this.questHelperOpen = true;
    this.questHelperCollapsed = false;
    this.questHelperGuideActive = true;
    this.syncQuestHelperSideEffects();
    this.lastQuestHelperHtml = '';
    this.refreshDynamicWidgets(true);
  }

  closeQuestHelper(): void {
    this.questHelperOpen = false;
    this.questHelperGuideActive = false;
    this.cb.onQuestHelperTargetChange?.(null, { showArrows: false, showWorldMap: false });
    this.cb.onQuestDialogueHintsChange?.(null);
    this.cb.onQuestHighlightItemsChange?.(null);
    if (this.pathFromQuestHelper) {
      this.clearShortestPath();
    }
    this.lastQuestHelperHtml = '';
    this.lastRenderedQhQuestId = '';
    this.forceQuestHelperRender = false;
    this.hideWidget(this.questHelperEl);
    this.refreshDynamicWidgets(true);
  }

  private countPlayerItem(itemId: string): number {
    let total = 0;
    for (let i = 0; i < this.selfInventory.length; i++) {
      const st = this.selfInventory[i];
      if (st && st.itemId === itemId) total += st.qty;
    }
    for (const st of Object.values(this.selfEquipment)) {
      if (st && st.itemId === itemId) total += st.qty;
    }
    return total;
  }

  private countBankItem(itemId: string): number {
    return this.bankItemCounts.get(itemId) ?? 0;
  }

  private buildOwnedItemCounts(): Map<string, number> {
    const owned = new Map<string, number>();
    for (let i = 0; i < this.selfInventory.length; i++) {
      const st = this.selfInventory[i];
      if (st && st.qty > 0) owned.set(st.itemId, (owned.get(st.itemId) ?? 0) + st.qty);
    }
    for (const st of Object.values(this.selfEquipment)) {
      if (st && st.qty > 0) owned.set(st.itemId, (owned.get(st.itemId) ?? 0) + st.qty);
    }
    return owned;
  }

  private getActiveQuestGuidance(): ResolvedQuestGuidance | null {
    const qId = this.questHelperQuestId;
    if (!QUEST_HELPER_DEFS[qId]) return null;
    const stage = this.selfQuests[qId] ?? 0;
    return resolveActiveQuestGuidance(qId, stage, this.buildOwnedItemCounts(), this.bankItemCounts);
  }

  private formatCompassDir(dx: number, dz: number, lang: 'en' | 'pt-BR' | 'es'): string {
    const angle = Math.atan2(dx, -dz);
    const octant = (Math.round(angle / (Math.PI / 4)) + 8) % 8;
    if (lang === 'pt-BR') {
      return ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'][octant] ?? 'N';
    }
    if (lang === 'es') {
      return ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'][octant] ?? 'N';
    }
    return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][octant] ?? 'N';
  }

  private formatQuestDistance(dx: number, dz: number, lang: 'en' | 'pt-BR' | 'es'): string {
    const dist = Math.round(Math.hypot(dx, dz));
    if (dist <= 0) return t('plugins.questHelper.here');
    const dir = this.formatCompassDir(dx, dz, lang);
    if (dist === 1) return t('plugins.questHelper.tileDirSingular', { dir });
    return t('plugins.questHelper.tilesDir', { dist, dir });
  }

  private syncQuestHelperSideEffects(): void {
    const enabled = !this.tutorialRawMode && this.settings.questHelper && this.questHelperOpen;
    if (!enabled) {
      this.cb.onQuestHelperTargetChange?.(null, { showArrows: false, showWorldMap: false });
      this.cb.onQuestDialogueHintsChange?.(null);
      this.cb.onQuestHighlightItemsChange?.(null);
      this.lastAutoPathKey = '';
      return;
    }
    const qId = this.questHelperQuestId;
    const def = QUEST_HELPER_DEFS[qId];
    const qMeta = QUESTS.find((q) => q.id === qId);
    const guidance = this.getActiveQuestGuidance();
    const isComplete = !def || !guidance || guidance.isComplete;

    // 1. 3D Beacon + Minimap Arrow + World Map Pin (tracks exact active sub-step!)
    if (this.questHelperGuideActive && !isComplete && guidance) {
      const qName = tQuest(qId)?.name ?? qMeta?.name ?? qId;
      this.cb.onQuestHelperTargetChange?.(
        {
          x: guidance.x,
          z: guidance.z,
          plane: guidance.plane,
          label: guidance.targetName || qName,
          color: guidance.neededItemInBank ? 'gold' : guidance.activeSubStep ? 'cyan' : 'gold',
        },
        {
          showArrows: this.settings.questHelperShowArrows,
          showWorldMap: this.settings.questHelperShowWorldMap,
        }
      );
      if (this.questHelperAutoPath) {
        const pathKey = `${qId}:${guidance.stage}:${guidance.x}:${guidance.z}:${guidance.plane}`;
        if (pathKey !== this.lastAutoPathKey) {
          this.lastAutoPathKey = pathKey;
          this.setShortestPathTo(
            guidance.x,
            guidance.z,
            guidance.plane,
            guidance.targetName || qName
          );
          this.pathFromQuestHelper = true;
        }
      }
    } else {
      this.cb.onQuestHelperTargetChange?.(null, { showArrows: false, showWorldMap: false });
      this.lastAutoPathKey = '';
    }

    // 2. Dialogue Choice Highlight (Zoinkwiz Quest Helper blue/gold option highlight!)
    if (
      this.settings.questHelperHighlightDialog &&
      !isComplete &&
      guidance &&
      guidance.dialogueHint.length > 0
    ) {
      this.cb.onQuestDialogueHintsChange?.(guidance.dialogueHint);
    } else {
      this.cb.onQuestDialogueHintsChange?.(null);
    }

    // 3. Inventory Item Glow Highlight (exact active sub-step items!)
    if (this.settings.questHelperHighlightItems && !isComplete && guidance) {
      const ids = new Set<string>(guidance.highlightItems);
      if (ids.size === 0 && def) {
        for (const r of def.allRequiredItems) ids.add(r.itemId);
      }
      this.cb.onQuestHighlightItemsChange?.(ids.size > 0 ? ids : null);
    } else {
      this.cb.onQuestHighlightItemsChange?.(null);
    }
  }

  // =========================================================================
  // LIVE GAMEPLAY FEEDS (Full Sync, Skills, Bank, Inventory, Quests, Chat, Tick)
  // =========================================================================
  syncFullState(state: FullPlayerSyncPayload): void {
    this.playerCombatLevel = state.combatLevel;
    this.selfSkills = state.skills;
    this.activePrayers = state.activePrayers;
    this.currentHp = state.currentHp;
    this.maxHp = state.skills.hitpoints.level;
    this.currentPrayer = state.currentPrayer;
    this.maxPrayer = state.skills.prayer.level;
    this.selfQuests = { ...state.quests };
    this.selfQuestPoints = state.questPoints;
    this.selfInventory = [...state.inventory];
    this.selfEquipment = { ...state.equipment };
    if (this.hasSelfPos) {
      const planeChanged = state.plane !== this.lastSelfPlane;
      const teleported = Math.hypot(state.x - this.lastSelfX, state.z - this.lastSelfZ) > 20;
      if (planeChanged || teleported) {
        this.combatTimerUntilMs = 0;
        this.activeTarget = null;
        this.lastKnownNpcAlive.clear();
      }
    }
    this.lastSelfX = state.x;
    this.lastSelfZ = state.z;
    this.lastSelfPlane = state.plane;
    this.hasSelfPos = true;

    for (const entry of this.sessionSkills.values()) {
      const sk = state.skills[entry.skill];
      if (sk) {
        entry.currentXp = sk.xpTenths / 10;
        entry.currentLevel = levelForXp(entry.currentXp);
      }
    }

    // Auto-start Quest Helper if enabled and player has an active in-progress quest (after Tutorial Island)
    if (
      !this.tutorialRawMode &&
      this.settings.questHelper &&
      this.settings.questHelperAutoStart &&
      !this.questAutoStartedOnce &&
      state.tutorialStep >= 25
    ) {
      const inProg = QUESTS.find((q) => {
        const stg = state.quests[q.id] ?? 0;
        return stg > 0 && stg < q.completeStage;
      });
      if (inProg) {
        this.questAutoStartedOnce = true;
        this.questHelperQuestId = inProg.id;
        this.questHelperOpen = true;
        this.questHelperGuideActive = true;
      }
    }

    if (this.questHelperOpen) {
      this.syncQuestHelperSideEffects();
    }
    if (this.skillCalcOpen) {
      this.renderSkillCalculator();
    }
    this.refreshDynamicWidgets(true);
  }

  syncSkills(skills: FullPlayerSyncPayload['skills'], combatLevel: number): void {
    this.selfSkills = skills;
    this.playerCombatLevel = combatLevel;
    this.maxHp = skills.hitpoints.level;
    this.maxPrayer = skills.prayer.level;
    for (const entry of this.sessionSkills.values()) {
      const sk = skills[entry.skill];
      if (sk) {
        entry.currentXp = sk.xpTenths / 10;
        entry.currentLevel = levelForXp(entry.currentXp);
      }
    }
    if (this.skillCalcOpen) {
      this.renderSkillCalculator();
    }
    this.refreshDynamicWidgets(true);
  }

  syncInventory(inventory: readonly (ItemStack | null)[], equipment?: EquipmentMap): void {
    this.selfInventory = [...inventory];
    if (equipment) this.selfEquipment = { ...equipment };
    if (this.questHelperOpen) {
      this.syncQuestHelperSideEffects();
      this.lastQuestHelperHtml = '';
      this.refreshDynamicWidgets(true);
    }
  }

  syncBank(bank: BankTabState): void {
    this.bankItemCounts.clear();
    for (let i = 0; i < bank.items.length; i++) {
      const it = bank.items[i];
      if (!it || it.qty <= 0) continue;
      this.bankItemCounts.set(it.itemId, (this.bankItemCounts.get(it.itemId) ?? 0) + it.qty);
    }
    if (this.questHelperOpen) {
      this.syncQuestHelperSideEffects();
      this.lastQuestHelperHtml = '';
      this.refreshDynamicWidgets(true);
    }
  }

  syncQuests(quests: Partial<Record<QuestId, number>>, questPoints?: number): void {
    const prev = this.selfQuests;
    this.selfQuests = { ...quests };
    if (questPoints !== undefined) this.selfQuestPoints = questPoints;

    // Auto-start Quest Helper if player just started a new quest!
    if (!this.tutorialRawMode && this.settings.questHelper && this.settings.questHelperAutoStart) {
      for (const q of QUESTS) {
        const was = prev[q.id] ?? 0;
        const nowStg = quests[q.id] ?? 0;
        if (was === 0 && nowStg > 0 && nowStg < q.completeStage) {
          this.questHelperQuestId = q.id;
          this.questHelperOpen = true;
          this.questHelperGuideActive = true;
          break;
        }
      }
    }

    if (this.questHelperOpen) {
      this.syncQuestHelperSideEffects();
      this.lastQuestHelperHtml = '';
      this.refreshDynamicWidgets(true);
    }
  }

  syncPrayers(activePrayers: readonly string[], currentPrayer: number): void {
    this.activePrayers = activePrayers;
    this.currentPrayer = currentPrayer;
    this.refreshDynamicWidgets(true);
  }

  /**
   * Watches incoming server game notices to trigger authentic Timers & Buffs countdowns
   * (Antipoison, Antifire, Stamina, Freeze / Teleblock)!
   */
  onServerChat(text: string): void {
    if (!text) return;
    const now = Date.now();
    const low = text.toLowerCase();
    if (low.includes('antipoison') && (low.includes('drink') || low.includes('immune') || low.includes('cured'))) {
      this.poisonedUntilMs = 0;
      this.antipoisonUntilMs = now + 90_000;
    } else if (low.includes('antifire') || low.includes('dragonfire')) {
      if (low.includes('drink') || low.includes('protect')) {
        this.antifireUntilMs = now + 360_000;
      }
    } else if (low.includes('stamina')) {
      this.staminaUntilMs = now + 120_000;
    } else if (low.includes('have been frozen') || low.includes('teleblock')) {
      this.freezeUntilMs = now + 15_000;
    }
  }

  setActiveTarget(target: {
    kind: 'npc' | 'player';
    id: number;
    name: string;
    combatLevel: number;
    hp?: number;
    maxHp?: number;
  }): void {
    if (this.tutorialRawMode) return;
    this.activeTarget = {
      kind: target.kind,
      id: target.id,
      name: target.name,
      combatLevel: target.combatLevel,
      hp: target.hp ?? target.maxHp ?? 0,
      maxHp: target.maxHp ?? 0,
      dead: false,
      lastUpdatedMs: Date.now(),
    };
    this.refreshDynamicWidgets(true);
  }

  setPoisonedUntil(untilMs: number): void {
    this.poisonedUntilMs = untilMs;
    this.refreshDynamicWidgets(true);
  }

  private recordBossRespawn(
    npcId: number,
    typeId: string,
    name: string,
    x: number,
    z: number,
    plane: number,
    now: number
  ): void {
    if (!isBossArchetype(typeId)) return;
    const arch = getNpcArchetype(typeId);
    const respawnSec = Math.max(10, Math.round((arch?.respawnTicks ?? 50) * 0.6));
    const nextKc = (this.bossSessionKc.get(typeId) ?? 0) + 1;
    this.bossSessionKc.set(typeId, nextKc);
    const startedMs = this.bossEngageStartMs.get(npcId);
    this.bossEngageStartMs.delete(npcId);
    const lastTtkSec = startedMs ? Math.max(1, Math.round((now - startedMs) / 1000)) : null;

    const key = `${typeId}:${npcId}`;
    this.activeBossTimers.set(key, {
      key,
      npcId,
      typeId,
      name: arch?.name ?? name,
      x,
      z,
      plane,
      respawnAtMs: now + respawnSec * 1000,
      kc: nextKc,
      lastTtkSec,
    });
  }

  onTickFrame(
    frame: TickFrame,
    sectorPlayers: readonly PlayerPublicState[],
    sectorNpcs: readonly NpcPublicState[],
    sectorGround: readonly GroundItemState[]
  ): void {
    const now = Date.now();
    this.currentHp = frame.self.hp;
    this.maxHp = frame.self.maxHp;
    this.currentPrayer = frame.self.prayer;
    this.maxPrayer = frame.self.maxPrayer;

    // Track 60s stat-restore tick while any stat is boosted/drained
    if (this.selfSkills) {
      let anyDelta = false;
      for (const sid of SKILL_IDS) {
        if (sid === 'hitpoints' || sid === 'prayer') continue;
        const sk = this.selfSkills[sid];
        if (sk && sk.boostedLevel !== sk.level) {
          anyDelta = true;
          break;
        }
      }
      if (anyDelta) {
        if (this.statRestoreNextMs <= now) this.statRestoreNextMs = now + 60_000;
      } else {
        this.statRestoreNextMs = 0;
      }
    }

    // 1. Self state (Home Teleport ritual + combat/poison timer)
    let selfPlayer: PlayerPublicState | undefined;
    for (let i = 0; i < frame.players.length; i++) {
      if (frame.players[i].id === frame.selfId) {
        selfPlayer = frame.players[i];
        break;
      }
    }
    if (!selfPlayer) {
      for (let i = 0; i < sectorPlayers.length; i++) {
        if (sectorPlayers[i].id === frame.selfId) {
          selfPlayer = sectorPlayers[i];
          break;
        }
      }
    }
    const selfX = selfPlayer?.x ?? this.lastSelfX;
    const selfZ = selfPlayer?.z ?? this.lastSelfZ;
    const selfPlane: Plane = frame.source !== 'sector' ? frame.self.plane : this.lastSelfPlane;

    // Immediately clear Combat Timer, Opponent Info & stale NPC cache when player changes plane or teleports >20 tiles
    let movedFarOrPlane = false;
    if (this.hasSelfPos) {
      const planeChanged = frame.source !== 'sector' && selfPlane !== this.lastSelfPlane;
      const teleported =
        selfPlayer !== undefined && Math.hypot(selfX - this.lastSelfX, selfZ - this.lastSelfZ) > 20;
      if (planeChanged || teleported) {
        movedFarOrPlane = true;
        this.combatTimerUntilMs = 0;
        this.activeTarget = null;
        this.lastKnownNpcAlive.clear();
      }
    }
    if (selfPlayer) {
      this.lastSelfX = selfX;
      this.lastSelfZ = selfZ;
      this.hasSelfPos = true;
    }
    if (frame.source !== 'sector') {
      this.lastSelfPlane = selfPlane;
    }

    if (this.tutorialRawMode) {
      this.refreshDynamicWidgets(true);
      return;
    }

    const anim = selfPlayer?.animId ?? 'idle';
    const isHomeTpAnim =
      anim === 'home_tp_draw' || anim === 'home_tp_read' || anim === 'home_tp_rise';
    if (isHomeTpAnim) {
      if (!this.homeTpActive) {
        this.homeTpActive = true;
        this.homeTpStartedAtMs = now;
      }
    } else if (this.homeTpActive) {
      this.homeTpActive = false;
    }

    if (!movedFarOrPlane && frame.source !== 'sector' && frame.self.inCombat) {
      this.combatTimerUntilMs = now + 10_000;
    }

    if (!movedFarOrPlane) {
      for (let i = 0; i < frame.hitsplats.length; i++) {
        const h = frame.hitsplats[i];
        if (h.targetKind === 0 && h.targetId === frame.selfId) {
          this.combatTimerUntilMs = now + 10_000;
          if (h.hitType === HitsplatKind.POISON) {
            this.poisonedUntilMs = now + 25_000;
          }
        }
      }
    }
    if (frame.self.hp <= 0) {
      this.poisonedUntilMs = 0;
      this.combatTimerUntilMs = 0;
    }

    // 2. XP Tracker ingestion
    if (frame.xpDrops.length > 0 && !this.xpPaused) {
      this.pushXpDrops(frame.xpDrops, now);
    }

    // 3. Opponent Info Box + Loot Tracker + Boss Timer live sync
    const hitNpcIdsThisTick = new Set<number>();
    for (let i = 0; i < frame.hitsplats.length; i++) {
      const h = frame.hitsplats[i];
      if (h.targetKind === 1) hitNpcIdsThisTick.add(h.targetId);
    }

    const npcById = new Map<number, NpcPublicState>();
    for (let i = 0; i < sectorNpcs.length; i++) {
      const n = sectorNpcs[i];
      npcById.set(n.id, n);
      const arch = getNpcArchetype(n.typeId);
      const npcName = arch?.name ?? n.typeId;

      // Track TTK start time when boss first takes damage
      if (!n.dead && isBossArchetype(n.typeId) && (n.hp < n.maxHp || hitNpcIdsThisTick.has(n.id))) {
        if (!this.bossEngageStartMs.has(n.id)) {
          this.bossEngageStartMs.set(n.id, now);
        }
      }

      // Clear active boss timer immediately when the boss respawns alive
      if (!n.dead && this.activeBossTimers.size > 0) {
        for (const [key, bt] of Array.from(this.activeBossTimers.entries())) {
          if (
            bt.npcId === n.id ||
            (bt.typeId === n.typeId &&
              bt.plane === n.plane &&
              Math.hypot(bt.x - n.x, bt.z - n.z) <= 8)
          ) {
            this.activeBossTimers.delete(key);
            if (this.settings.bossTimer && this.settings.bossTimerAlert) {
              this.cb.onLocalChat?.(t('plugins.bossTimer.respawned', { name: bt.name }));
            }
          }
        }
      }

      const prevAlive = this.lastKnownNpcAlive.get(n.id);
      if (!n.dead) {
        const isDamagedNow =
          n.hp < n.maxHp ||
          hitNpcIdsThisTick.has(n.id) ||
          (this.activeTarget?.kind === 'npc' && this.activeTarget.id === n.id);
        this.lastKnownNpcAlive.set(n.id, {
          typeId: n.typeId,
          name: npcName,
          x: n.x,
          z: n.z,
          plane: n.plane,
          hp: n.hp,
          maxHp: n.maxHp,
          damagedAtMs: isDamagedNow ? now : (prevAlive?.damagedAtMs ?? 0),
        });
      } else if (prevAlive) {
        this.lastKnownNpcAlive.delete(n.id);
        this.recordBossRespawn(n.id, n.typeId, npcName, n.x, n.z, n.plane, now);
        const wasOurTarget =
          this.activeTarget?.kind === 'npc' && this.activeTarget.id === n.id;
        const dist = Math.hypot(n.x - selfX, n.z - selfZ);
        if (wasOurTarget || (frame.self.inCombat && n.plane === selfPlane && dist <= 7)) {
          this.totalKills++;
          this.recentKills.push({
            npcName,
            x: n.x,
            z: n.z,
            plane: n.plane,
            ts: now,
          });
          if (this.recentKills.length > 16) this.recentKills.shift();
        }
      }
    }

    // ALSO detect kill/cleanup when a damaged target NPC disappears from sector snapshot
    if (frame.source !== 'self' && !movedFarOrPlane) {
      for (const [npcId, prev] of Array.from(this.lastKnownNpcAlive.entries())) {
        if (npcById.has(npcId)) continue;
        this.lastKnownNpcAlive.delete(npcId);
        const wasOurTarget =
          this.activeTarget?.kind === 'npc' && this.activeTarget.id === npcId;
        const hitThisTick = hitNpcIdsThisTick.has(npcId);
        const recentlyDamaged = prev.damagedAtMs > 0 && now - prev.damagedAtMs <= 8000;
        const dist = Math.hypot(prev.x - selfX, prev.z - selfZ);
        const nearCombat = prev.plane === selfPlane && dist <= 12;
        if (
          nearCombat &&
          (hitThisTick ||
            (wasOurTarget && (recentlyDamaged || prev.hp < prev.maxHp)) ||
            (recentlyDamaged && (frame.self.inCombat || now < this.combatTimerUntilMs)))
        ) {
          this.recordBossRespawn(npcId, prev.typeId, prev.name, prev.x, prev.z, prev.plane, now);
          this.totalKills++;
          this.recentKills.push({
            npcName: prev.name,
            x: prev.x,
            z: prev.z,
            plane: prev.plane,
            ts: now,
          });
          if (this.recentKills.length > 16) this.recentKills.shift();
          if (wasOurTarget && this.activeTarget) {
            this.activeTarget.hp = 0;
            this.activeTarget.dead = true;
            this.activeTarget.lastUpdatedMs = now;
          }
        } else if (wasOurTarget && dist > 16) {
          this.activeTarget = null;
        }
      }
    }

    while (this.recentKills.length > 0 && now - this.recentKills[0].ts > 4000) {
      this.recentKills.shift();
    }

    // Auto-detect combat opponent from hitsplats on nearby NPCs
    if (frame.hitsplats.length > 0) {
      for (let i = 0; i < frame.hitsplats.length; i++) {
        const h = frame.hitsplats[i];
        if (h.targetKind === 1) {
          const hitNpc = npcById.get(h.targetId);
          if (hitNpc && hitNpc.plane === selfPlane) {
            const dist = Math.hypot(hitNpc.x - selfX, hitNpc.z - selfZ);
            if (
              (this.activeTarget?.kind === 'npc' && this.activeTarget.id === hitNpc.id) ||
              (dist <= 9 && (frame.self.inCombat || now < this.combatTimerUntilMs))
            ) {
              const arch = getNpcArchetype(hitNpc.typeId);
              this.activeTarget = {
                kind: 'npc',
                id: hitNpc.id,
                name: arch?.name ?? hitNpc.typeId,
                combatLevel: arch?.combatLevel ?? 0,
                hp: hitNpc.hp,
                maxHp: hitNpc.maxHp,
                dead: hitNpc.dead,
                lastUpdatedMs: now,
              };
            }
          }
        }
      }
    }

    if (this.activeTarget) {
      if (this.activeTarget.kind === 'npc') {
        const live = npcById.get(this.activeTarget.id);
        if (live) {
          if (live.plane !== selfPlane || Math.hypot(live.x - selfX, live.z - selfZ) > 24) {
            this.activeTarget = null;
          } else {
            const arch = getNpcArchetype(live.typeId);
            this.activeTarget.name = arch?.name ?? live.typeId;
            this.activeTarget.combatLevel = arch?.combatLevel ?? this.activeTarget.combatLevel;
            this.activeTarget.hp = live.hp;
            this.activeTarget.maxHp = live.maxHp;
            this.activeTarget.dead = live.dead;
            if (!live.dead && (frame.self.inCombat || live.hp < live.maxHp)) {
              this.activeTarget.lastUpdatedMs = now;
            }
          }
        }
      } else {
        for (let i = 0; i < sectorPlayers.length; i++) {
          const p = sectorPlayers[i];
          if (p.id === this.activeTarget.id) {
            this.activeTarget.name = p.name;
            this.activeTarget.combatLevel = p.combatLevel;
            this.activeTarget.hp = p.hp;
            this.activeTarget.maxHp = p.maxHp;
            this.activeTarget.dead = p.dead;
            if (!p.dead && frame.self.inCombat) {
              this.activeTarget.lastUpdatedMs = now;
            }
            break;
          }
        }
      }
    }

    // 4. Loot Tracker: watch newly spawned ground items near recent kills
    if (frame.source !== 'self') {
      if (!this.groundSeeded) {
        for (let i = 0; i < sectorGround.length; i++) {
          this.knownGroundIds.add(sectorGround[i].id);
        }
        this.groundSeeded = true;
      } else {
        const currentIds = new Set<number>();
        for (let i = 0; i < sectorGround.length; i++) {
          const g = sectorGround[i];
          currentIds.add(g.id);
          if (!this.knownGroundIds.has(g.id)) {
            this.knownGroundIds.add(g.id);
            if (this.recentKills.length > 0) {
              const nearKill = this.recentKills.find(
                (k) =>
                  k.plane === g.plane &&
                  Math.abs(k.x - g.x) <= 2 &&
                  Math.abs(k.z - g.z) <= 2
              );
              if (nearKill) {
                this.recordLootDrop(g.itemId, g.qty);
              }
            }
          }
        }
        if (this.knownGroundIds.size > currentIds.size + 128) {
          this.knownGroundIds.clear();
          for (const id of currentIds) this.knownGroundIds.add(id);
        }
      }
    }

    this.refreshDynamicWidgets(true);
  }

  private pushXpDrops(drops: readonly XpDropEvent[], now: number): void {
    for (let i = 0; i < drops.length; i++) {
      const d = drops[i];
      const gained = d.xpTenths / 10;
      if (gained <= 0) continue;
      const skill = skillIdFromIndex(d.skillIndex);
      const existing = this.sessionSkills.get(skill);
      const baseXp = (this.selfSkills?.[skill]?.xpTenths ?? 0) / 10;
      if (existing) {
        existing.sessionXp += gained;
        existing.lastGainMs = now;
        existing.lastDropXp = gained;
        existing.currentXp = Math.max(existing.currentXp + gained, baseXp);
        existing.currentLevel = levelForXp(existing.currentXp);
      } else {
        const curXp = baseXp + gained;
        this.sessionSkills.set(skill, {
          skill,
          sessionXp: gained,
          firstGainMs: now,
          lastGainMs: now,
          lastDropXp: gained,
          currentXp: curXp,
          currentLevel: levelForXp(curXp),
        });
      }
    }
    if (this.settings.xpSaveSessions) {
      this.savePersistedXpSession();
    }
  }

  private loadPersistedXpSession(): void {
    try {
      const raw = window.localStorage.getItem(XP_SESSION_STORAGE_KEY);
      if (!raw) return;
      const arr = JSON.parse(raw) as SkillSessionStats[];
      if (!Array.isArray(arr)) return;
      for (const s of arr) {
        if (s && SKILL_IDS.includes(s.skill) && Number.isFinite(s.sessionXp) && s.sessionXp > 0) {
          this.sessionSkills.set(s.skill, {
            skill: s.skill,
            sessionXp: s.sessionXp,
            firstGainMs: Number.isFinite(s.firstGainMs) ? s.firstGainMs : Date.now(),
            lastGainMs: Number.isFinite(s.lastGainMs) ? s.lastGainMs : Date.now(),
            lastDropXp: Number.isFinite(s.lastDropXp) && s.lastDropXp > 0 ? s.lastDropXp : 10,
            currentXp: Number.isFinite(s.currentXp) ? s.currentXp : 0,
            currentLevel: levelForXp(Number.isFinite(s.currentXp) ? s.currentXp : 0),
          });
        }
      }
    } catch {
      // ignore corrupted storage
    }
  }

  private savePersistedXpSession(): void {
    try {
      const arr = Array.from(this.sessionSkills.values());
      window.localStorage.setItem(XP_SESSION_STORAGE_KEY, JSON.stringify(arr));
    } catch {
      // ignore quota
    }
  }

  toggleXpPause(): void {
    const now = Date.now();
    if (!this.xpPaused) {
      this.xpPaused = true;
      this.xpPauseStartedAtMs = now;
    } else {
      this.xpPaused = false;
      if (this.xpPauseStartedAtMs > 0) {
        this.xpTotalPausedMs += Math.max(0, now - this.xpPauseStartedAtMs);
      }
      this.xpPauseStartedAtMs = 0;
    }
    this.lastXpHtml = '';
    this.refreshDynamicWidgets(true);
  }

  resetSingleSkillXp(skill: SkillId): void {
    this.sessionSkills.delete(skill);
    if (this.settings.xpSaveSessions) this.savePersistedXpSession();
    this.lastXpHtml = '';
    this.refreshDynamicWidgets(true);
  }

  recordLootDrop(itemId: string, qty: number): void {
    if (qty <= 0) return;
    const def = getItem(itemId);
    const name = def?.name ?? itemId;
    const unitValue = def?.value ?? 0;
    const addGp = unitValue * qty;
    this.totalLootGp += addGp;
    const existing = this.lootTotals.get(itemId);
    if (existing) {
      existing.qty += qty;
      existing.totalGp += addGp;
    } else {
      this.lootTotals.set(itemId, { itemId, name, qty, totalGp: addGp });
    }
  }

  resetXpTracker(): void {
    this.sessionSkills.clear();
    this.xpPaused = false;
    this.xpPauseStartedAtMs = 0;
    this.xpTotalPausedMs = 0;
    try {
      window.localStorage.removeItem(XP_SESSION_STORAGE_KEY);
    } catch {
      // ignore
    }
    this.lastXpHtml = '';
    this.refreshDynamicWidgets(true);
  }

  resetLootTracker(): void {
    this.totalKills = 0;
    this.totalLootGp = 0;
    this.lootTotals.clear();
    this.lastLootHtml = '';
    this.refreshDynamicWidgets(true);
  }

  // =========================================================================
  // WIDGET RENDERING (ZERO 60-FPS THRASHING — DIFF-CHECKED HTML + GUARANTEED HIDE)
  // =========================================================================
  private hideWidget(el: HTMLElement): void {
    el.classList.add('hidden');
    el.style.display = 'none';
    if (el.innerHTML !== '') {
      el.innerHTML = '';
    }
  }

  private showWidget(el: HTMLElement): void {
    el.style.display = '';
    el.classList.remove('hidden');
  }

  private refreshDynamicWidgets(force = false): void {
    const now = Date.now();
    const sec = Math.floor(now / 1000);
    if (!force && sec === this.lastRenderedTimerSec) return;
    this.lastRenderedTimerSec = sec;

    if (!this.inWorld || this.tutorialRawMode) {
      this.hideWidget(this.pathPillEl);
      this.hideWidget(this.opponentBoxEl);
      this.hideWidget(this.timersRowEl);
      this.hideWidget(this.questHelperEl);
      this.hideWidget(this.xpCardEl);
      this.hideWidget(this.lootCardEl);
      this.lastPathHtml = '';
      this.lastOpponentHtml = '';
      this.lastTimersHtml = '';
      this.lastQuestHelperHtml = '';
      this.lastXpHtml = '';
      this.lastLootHtml = '';
      this.updateVignette('none');
      return;
    }

    this.renderShortestPathPill();
    this.renderOpponentBox(now);
    this.renderTimersRow(now);
    this.renderQuestHelperCard();
    this.renderXpTrackerCard(now);
    this.renderLootTrackerCard();
    this.renderLowVitalVignette();
  }

  private renderShortestPathPill(): void {
    if (!this.settings.shortestPath || this.activePathTiles.length === 0) {
      this.lastPathHtml = '';
      this.hideWidget(this.pathPillEl);
      return;
    }
    const c = w15Copy();
    const labelText = `${c.pathPrefix}: ${this.activePathLabel}`;
    const nTiles = this.activePathTiles.length;
    const unit =
      nTiles === 1
        ? c.tilesUnit === 'casas'
          ? 'casa'
          : c.tilesUnit === 'casillas'
            ? 'casilla'
            : 'tile'
        : c.tilesUnit;
    const distText = `· ${nTiles} ${unit}`;
    const fullText = `${labelText} ${distText}`;
    const html =
      `<span class="rl-path-pill-main" title="${escapeHtml(fullText)}">` +
      `${renderHudIcon('pathRoute', 13, 'rl-svg-icon')}<span class="rl-path-pill-text">${escapeHtml(labelText)}</span>` +
      `<span class="rl-path-pill-dist">${escapeHtml(distText)}</span></span>` +
      `<button type="button" class="rl-path-pill-close" data-rl-action="clear-path" title="${escapeHtml(c.clearPath)}" aria-label="${escapeHtml(c.clearPath)}">${renderHudIcon('close', 10, 'rl-svg-icon')}</button>`;
    if (html !== this.lastPathHtml) {
      this.lastPathHtml = html;
      this.pathPillEl.style.borderColor = this.settings.shortestPathColor;
      this.pathPillEl.innerHTML = html;
      this.pathPillEl.querySelector('[data-rl-action="clear-path"]')?.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.clearShortestPath();
      });
    }
    this.showWidget(this.pathPillEl);
  }

  private renderOpponentBox(now: number): void {
    const tgt = this.activeTarget;
    const expired =
      !tgt ||
      (tgt.dead && now - tgt.lastUpdatedMs > 4000) ||
      (!tgt.dead && now - tgt.lastUpdatedMs > 8500);
    if (!this.settings.opponentInfo || expired || !tgt || tgt.maxHp <= 0) {
      if (expired) this.activeTarget = null;
      this.lastOpponentHtml = '';
      this.hideWidget(this.opponentBoxEl);
      return;
    }

    const hp = Math.max(0, Math.min(tgt.maxHp, tgt.hp));
    const pct = Math.max(0, Math.min(100, Math.round((hp / Math.max(1, tgt.maxHp)) * 100)));
    const lvlCol =
      tgt.combatLevel > 0 ? getCombatLevelColor(tgt.combatLevel, this.playerCombatLevel) : '#FFFF00';
    const c = w15Copy();
    const html =
      `<div class="rl-opponent-hdr">` +
      `<span class="rl-opponent-name">${escapeHtml(tgt.name)}</span>` +
      (tgt.combatLevel > 0
        ? `<span class="rl-opponent-lvl" style="color:${lvlCol}">${escapeHtml(c.lvlShort)} ${tgt.combatLevel}</span>`
        : '') +
      `</div>` +
      `<div class="rl-opponent-bar-wrap">` +
      `<div class="rl-opponent-bar-fill" style="width:${pct}%"></div>` +
      `<span class="rl-opponent-hp-text">${hp} / ${tgt.maxHp}</span>` +
      `</div>`;

    if (html !== this.lastOpponentHtml) {
      this.lastOpponentHtml = html;
      this.opponentBoxEl.innerHTML = html;
    }
    this.showWidget(this.opponentBoxEl);
  }

  private renderTimersRow(now: number): void {
    const showBuffs = this.settings.boostsTimers;
    const showBosses = this.settings.bossTimer;
    if (!showBuffs && !showBosses) {
      this.lastTimersHtml = '';
      this.hideWidget(this.timersRowEl);
      return;
    }

    const c = w15Copy();
    const pills: string[] = [];

    // Boss Respawn Timer chips (all 22 bosses: MM:SS + KC + TTK tooltip + golden <=5s pulse!)
    if (showBosses && this.activeBossTimers.size > 0) {
      for (const [key, bt] of Array.from(this.activeBossTimers.entries())) {
        const remSec = (bt.respawnAtMs - now) / 1000;
        if (remSec <= 0) {
          this.activeBossTimers.delete(key);
          if (this.settings.bossTimerAlert) {
            this.cb.onLocalChat?.(t('plugins.bossTimer.respawned', { name: bt.name }));
          }
          continue;
        }
        const urgent = remSec <= 5 ? ' urgent' : '';
        const ttkTip = bt.lastTtkSec ? ` · TTK ${bt.lastTtkSec}s` : '';
        pills.push(
          `<div class="rl-timer-pill boss${urgent}" data-boss-timer="${escapeHtml(bt.typeId)}" title="${escapeHtml(bt.name)} · KC ${bt.kc}${ttkTip}">` +
            `${renderHudIcon('skull', 12, 'rl-svg-icon')}<span>${escapeHtml(bt.name)} · ${formatCountdownMmSs(remSec)} (KC ${bt.kc})</span></div>`
        );
      }
    }

    if (showBuffs) {
      if (this.activePrayers.length > 0) {
        pills.push(
          `<div class="rl-timer-pill prayer" title="${this.activePrayers.length} ${escapeHtml(c.tipActivePrayers)}">` +
            `${SVG_PRAYER}<span>${this.activePrayers.length} · ${this.currentPrayer}/${this.maxPrayer}</span></div>`
        );
      }

      if (this.poisonedUntilMs > now) {
        const rem = Math.ceil((this.poisonedUntilMs - now) / 1000);
        pills.push(
          `<div class="rl-timer-pill poison" title="${escapeHtml(c.tipPoisoned)}">${SVG_POISON}<span>${rem}s</span></div>`
        );
      } else if (this.antipoisonUntilMs > now) {
        const rem = (this.antipoisonUntilMs - now) / 1000;
        pills.push(
          `<div class="rl-timer-pill poison" title="${escapeHtml(c.tipAntipoison)}">${SVG_POISON}<span>${formatCountdownMmSs(rem)}</span></div>`
        );
      }

      if (this.antifireUntilMs > now) {
        const rem = (this.antifireUntilMs - now) / 1000;
        pills.push(
          `<div class="rl-timer-pill antifire" title="${escapeHtml(c.tipAntifire)}">${SVG_FIRE}<span>${formatCountdownMmSs(rem)}</span></div>`
        );
      }

      if (this.staminaUntilMs > now) {
        const rem = (this.staminaUntilMs - now) / 1000;
        pills.push(
          `<div class="rl-timer-pill stamina" title="${escapeHtml(c.tipStamina)}">${SVG_STAMINA}<span>${formatCountdownMmSs(rem)}</span></div>`
        );
      }

      if (this.freezeUntilMs > now) {
        const rem = Math.ceil((this.freezeUntilMs - now) / 1000);
        pills.push(
          `<div class="rl-timer-pill freeze" title="${escapeHtml(c.tipFreeze)}">${SVG_FREEZE}<span>${rem}s</span></div>`
        );
      }

      if (this.combatTimerUntilMs > now) {
        const rem = Math.ceil((this.combatTimerUntilMs - now) / 1000);
        pills.push(
          `<div class="rl-timer-pill combat" title="${escapeHtml(c.tipCombat)}">${SVG_SWORDS}<span>${rem}s</span></div>`
        );
      }

      if (this.homeTpActive) {
        const elapsedSec = (now - this.homeTpStartedAtMs) / 1000;
        const rem = Math.max(0, Math.ceil(9.6 - elapsedSec));
        pills.push(
          `<div class="rl-timer-pill hometp" title="${escapeHtml(c.tipHomeTp)}">${SVG_HOME_TP}<span>${rem}s</span></div>`
        );
      }

      if (this.selfSkills) {
        let shownBoosts = 0;
        const restoreRem =
          this.statRestoreNextMs > now ? Math.ceil((this.statRestoreNextMs - now) / 1000) : 0;
        for (let i = 0; i < SKILL_IDS.length && shownBoosts < 4; i++) {
          const sid = SKILL_IDS[i];
          if (sid === 'hitpoints' || sid === 'prayer') continue;
          const sk = this.selfSkills[sid];
          if (!sk) continue;
          const delta = sk.boostedLevel - sk.level;
          if (delta !== 0) {
            shownBoosts++;
            const abbr = (tSkill(sid) || SKILL_META[sid].name).slice(0, 3);
            const sign = delta > 0 ? `+${delta}` : `${delta}`;
            const tickStr = shownBoosts === 1 && restoreRem > 0 ? ` · ${restoreRem}s` : '';
            pills.push(
              `<div class="rl-timer-pill ${delta > 0 ? 'boost' : 'drain'}" title="${escapeHtml(tSkill(sid) || SKILL_META[sid].name)} ${sign}">` +
                `${delta > 0 ? SVG_BOOST : SVG_DRAIN}<span>${escapeHtml(abbr)} ${sign}${tickStr}</span></div>`
            );
          }
        }
      }
    }

    if (pills.length === 0) {
      this.lastTimersHtml = '';
      this.hideWidget(this.timersRowEl);
      return;
    }

    const html = pills.join('');
    if (html !== this.lastTimersHtml) {
      this.lastTimersHtml = html;
      this.timersRowEl.innerHTML = html;
    }
    this.showWidget(this.timersRowEl);
  }

  private renderQuestHelperCard(): void {
    if (!this.settings.questHelper || !this.settings.questHelperShowOverlay || !this.questHelperOpen) {
      this.lastQuestHelperHtml = '';
      this.hideWidget(this.questHelperEl);
      return;
    }

    const c = w15Copy();
    const lang = getLang();
    const qId = this.questHelperQuestId;
    const def = QUEST_HELPER_DEFS[qId];
    const qMeta = QUESTS.find((q) => q.id === qId);
    const stage = this.selfQuests[qId] ?? 0;
    const maxStage = qMeta?.completeStage ?? 1;
    const isComplete = stage >= maxStage;
    const pct = Math.min(100, Math.round((Math.min(stage, maxStage) / Math.max(1, maxStage)) * 100));
    const guidance = !isComplete ? this.getActiveQuestGuidance() : null;
    const step = guidance?.step ?? (!isComplete && def ? getQuestHelperStep(qId, stage) : null);
    const locQ = tQuest(qId);
    const qName = locQ?.name ?? qMeta?.name ?? qId;

    // Status-grouped <optgroup> Quest selector (In Progress / Not Started / Completed)
    const inProgOpts: string[] = [];
    const notStartedOpts: string[] = [];
    const doneOpts: string[] = [];
    for (const q of QUESTS) {
      const stg = this.selfQuests[q.id] ?? 0;
      const done = stg >= q.completeStage;
      const nm = tQuest(q.id)?.name ?? q.name;
      const optHtml = `<option value="${escapeHtml(q.id)}"${q.id === qId ? ' selected' : ''}>${escapeHtml(nm)}</option>`;
      if (done) doneOpts.push(optHtml);
      else if (stg > 0) inProgOpts.push(optHtml);
      else notStartedOpts.push(optHtml);
    }
    const groupedSelectHtml =
      (inProgOpts.length > 0 ? `<optgroup label="${escapeHtml(c.grpInProg)}">${inProgOpts.join('')}</optgroup>` : '') +
      (notStartedOpts.length > 0 ? `<optgroup label="${escapeHtml(c.grpNotStarted)}">${notStartedOpts.join('')}</optgroup>` : '') +
      (doneOpts.length > 0 ? `<optgroup label="${escapeHtml(c.grpCompleted)}">${doneOpts.join('')}</optgroup>` : '');

    let bodyHtml = '';
    if (!this.questHelperCollapsed) {
      // 1. Collapsible Requirements Section (live green check / red X vs player Skills & QP)
      const reqRows: string[] = [];
      if (def?.requiredQp && def.requiredQp > 0) {
        const ok = this.selfQuestPoints >= def.requiredQp;
        reqRows.push(
          `<div class="rl-qh-req-row ${ok ? 'ok' : 'miss'}">` +
            `<span class="osrs-inline-icon-lbl">${ok ? renderHudIcon('check', 10, 'rl-svg-icon') : renderHudIcon('cross', 10, 'rl-svg-icon')}<span>${escapeHtml(t('plugins.questHelper.qpReq', { cur: this.selfQuestPoints, req: def.requiredQp }))}</span></span>` +
            `</div>`
        );
      }
      if (def?.requiredSkills) {
        for (const [sid, reqLvl] of Object.entries(def.requiredSkills) as [SkillId, number][]) {
          const cur = this.selfSkills?.[sid]?.level ?? 1;
          const ok = cur >= reqLvl;
          const skName = tSkill(sid) || SKILL_META[sid].name;
          reqRows.push(
            `<div class="rl-qh-req-row ${ok ? 'ok' : 'miss'}">` +
              `<span class="osrs-inline-icon-lbl">${ok ? renderHudIcon('check', 10, 'rl-svg-icon') : renderHudIcon('cross', 10, 'rl-svg-icon')}<span>${escapeHtml(skName)}</span></span>` +
              `<span>${cur}/${reqLvl}</span>` +
              `</div>`
          );
        }
      }
      const reqsSectionHtml =
        reqRows.length > 0
          ? `<div class="rl-qh-section">` +
            `<button type="button" class="rl-qh-sec-toggle" data-rl-qh-sec="reqs">` +
            `<span>${escapeHtml(t('plugins.questHelper.requirements'))} (${reqRows.length})</span>` +
            `${renderHudIcon(this.qhSecReqsOpen ? 'collapse' : 'expand', 9, 'rl-svg-icon')}` +
            `</button>` +
            (this.qhSecReqsOpen ? `<div>${reqRows.join('')}</div>` : '') +
            `</div>`
          : '';

      // 2. Active Sub-Step Highlight Box + Live Tile Distance & Compass Direction + Tip
      const activeStepText = isComplete
        ? t('plugins.questHelper.questComplete')
        : guidance
          ? getLocalizedGuidanceHint(guidance, lang)
          : step
            ? getLocalizedQuestStepTitle(step, lang)
            : locQ?.stageJournal[stage]?.[0] ||
              (qMeta?.stageJournal[stage]?.[0] ? tDialogue(qMeta.stageJournal[stage][0]) : '') ||
              qMeta?.startLocation ||
              '';

      let distBadgeHtml = '';
      if (!isComplete && guidance && this.hasSelfPos) {
        const dx = guidance.x - this.lastSelfX;
        const dz = guidance.z - this.lastSelfZ;
        const planeTag = guidance.plane !== this.lastSelfPlane ? ` · F${guidance.plane}` : '';
        distBadgeHtml = `<div class="rl-qh-substep-dist">${escapeHtml(this.formatQuestDistance(dx, dz, lang))}${escapeHtml(planeTag)}</div>`;
      }

      const bankNoticeHtml =
        !isComplete && guidance?.neededItemInBank && guidance.missingBankItemName
          ? `<div style="margin-top:3px;color:#FFD848;font-size:10px;font-weight:700">${SVG_CHECK_BANK} [${escapeHtml(t('plugins.questHelper.inBank'))}] ${escapeHtml(guidance.missingBankItemName)}</div>`
          : '';

      const tipText = !isComplete && step ? getLocalizedQuestStepTip(step, lang) : '';
      const tipHtml = tipText
        ? `<div style="margin-top:3px;color:#C9B992;font-size:9.5px;font-style:italic">${escapeHtml(tipText)}</div>`
        : '';

      const objBoxClass =
        !isComplete && guidance?.neededItemInBank
          ? 'rl-qh-substep-box bank-withdraw'
          : !isComplete && guidance?.activeSubStep
            ? 'rl-qh-substep-box'
            : 'rl-qh-objective';

      const objectiveBoxHtml =
        `<div class="${objBoxClass}">` +
        `<div style="font-weight:700">${escapeHtml(activeStepText)}</div>` +
        (!isComplete && guidance?.targetName
          ? `<div class="rl-qh-target">${escapeHtml(c.targetPrefix)}: ${escapeHtml(guidance.targetName)}</div>`
          : '') +
        distBadgeHtml +
        bankNoticeHtml +
        tipHtml +
        `</div>`;

      // 3. Collapsible Items Needed Section (Inv + Equip + Bank live tracking + expandable "Where to get"!)
      // Always preserve all stage items (especially during Bank withdrawal!) and append any extra active sub-step tools.
      const baseReqItems: readonly QuestHelperItemReq[] =
        step?.requiredItems && step.requiredItems.length > 0
          ? step.requiredItems
          : def?.allRequiredItems ?? [];
      const reqItems: QuestHelperItemReq[] = [...baseReqItems];
      if (!guidance?.neededItemInBank && guidance?.activeSubStep?.requiredItems) {
        const seen = new Set(reqItems.map((r) => r.itemId));
        for (const subReq of guidance.activeSubStep.requiredItems) {
          if (!seen.has(subReq.itemId)) {
            seen.add(subReq.itemId);
            reqItems.push(subReq);
          }
        }
      }

      const itemsSectionHtml =
        reqItems.length > 0
          ? `<div class="rl-qh-section">` +
            `<button type="button" class="rl-qh-sec-toggle" data-rl-qh-sec="items">` +
            `<span>${escapeHtml(t('plugins.questHelper.itemsNeeded'))} (${reqItems.length})</span>` +
            `${renderHudIcon(this.qhSecItemsOpen ? 'collapse' : 'expand', 9, 'rl-svg-icon')}` +
            `</button>` +
            (this.qhSecItemsOpen
              ? `<div class="rl-qh-checklist">` +
                reqItems
                  .map((req) => {
                    const haveInv = this.countPlayerItem(req.itemId);
                    const haveBank = this.countBankItem(req.itemId);
                    const okInv = haveInv >= req.qty;
                    const okBank = !okInv && haveInv + haveBank >= req.qty;
                    const cls = okInv ? 'have' : okBank ? 'bank' : 'miss';
                    const icon = okInv
                      ? renderHudIcon('check', 11, 'rl-svg-icon')
                      : okBank
                        ? SVG_CHECK_BANK
                        : renderHudIcon('cross', 11, 'rl-svg-icon');
                    const badgeCls = okInv ? 'carried' : okBank ? 'bank' : 'missing';
                    const badgeTxt = okInv
                      ? `${Math.min(haveInv, req.qty)}/${req.qty}`
                      : okBank
                        ? t('plugins.questHelper.inBank')
                        : `${haveInv}/${req.qty}`;
                    const spriteUrl = spriteAtlas.getItemIconUrl(req.itemId);
                    const src = getQuestItemSource(qId, req.itemId);
                    const srcText = src ? getLocalizedItemSourceHowToGet(src, lang) : '';
                    const isExpanded = this.qhExpandedItemIds.has(req.itemId);
                    const hasSrc = Boolean(srcText);
                    return (
                      `<div>` +
                      `<div class="rl-qh-item ${cls}" ${hasSrc ? `data-rl-qh-item="${escapeHtml(req.itemId)}" style="cursor:pointer"` : ''} title="${escapeHtml(srcText || req.name)}">` +
                      `<span class="rl-qh-item-lbl">` +
                      `<img class="rl-qh-item-sprite osrs-crisp" src="${spriteUrl}" width="20" height="18" alt="" />` +
                      `${icon}<span class="rl-qh-item-name">${escapeHtml(req.name)}</span>` +
                      `</span>` +
                      `<span class="rl-qh-badge ${badgeCls}">${escapeHtml(badgeTxt)}</span>` +
                      `</div>` +
                      (hasSrc && isExpanded
                        ? `<div class="rl-qh-item-src">` +
                          `<span>${escapeHtml(t('plugins.questHelper.whereToGet'))}: ${escapeHtml(srcText)}</span>` +
                          (src?.x !== undefined && src?.z !== undefined
                            ? ` <button type="button" class="osrs-stone-btn" style="padding:0 4px;font-size:9px;margin-left:3px" data-rl-qh-src-path="${escapeHtml(req.itemId)}">${escapeHtml(t('plugins.questHelper.plotPath'))}</button>`
                            : '') +
                          `</div>`
                        : '') +
                      `</div>`
                    );
                  })
                  .join('') +
                `</div>`
              : '') +
            `</div>`
          : '';

      // 4. Collapsible Full Step-by-Step Accordion Checklist (with live Sub-Steps inside active stage!)
      const stepsSectionHtml =
        def && def.steps.length > 0
          ? `<div class="rl-qh-section">` +
            `<button type="button" class="rl-qh-sec-toggle" data-rl-qh-sec="steps">` +
            `<span>${escapeHtml(t('plugins.questHelper.walkthrough'))} (${def.steps.length})</span>` +
            `${renderHudIcon(this.qhSecStepsOpen ? 'collapse' : 'expand', 9, 'rl-svg-icon')}` +
            `</button>` +
            (this.qhSecStepsOpen
              ? `<div class="rl-qh-steps">` +
                def.steps
                  .map((s) => {
                    const doneStep = isComplete || s.stage < stage;
                    const activeStep = !isComplete && step && s.stage === step.stage;
                    const sTitle = getLocalizedQuestStepTitle(s, lang);
                    const cls = doneStep ? 'done' : activeStep ? 'active' : 'upcoming';
                    let subStepsHtml = '';
                    if (activeStep && guidance && guidance.subStepStatuses.length > 0) {
                      subStepsHtml = guidance.subStepStatuses
                        .map((st) => {
                          const subCls = st.completed
                            ? 'done'
                            : st.active
                              ? 'active'
                              : 'upcoming';
                          const subIcon = st.completed
                            ? renderHudIcon('check', 9, 'rl-svg-icon')
                            : st.inBankOnly
                              ? SVG_CHECK_BANK
                              : st.active
                                ? renderHudIcon('chevronRight', 9, 'rl-svg-icon')
                                : '<span class="rl-qh-dot"></span>';
                          const subText = getLocalizedSubStepHint(st.subStep, lang);
                          const colorStyle = st.active
                            ? 'color:#66EEFF;font-weight:700'
                            : st.inBankOnly
                              ? 'color:#FFD848'
                              : '';
                          return (
                            `<div class="rl-qh-step ${subCls}" style="padding-left:14px;font-size:9.5px;${colorStyle}">` +
                            `${subIcon}<span>${escapeHtml(subText)}</span>` +
                            `</div>`
                          );
                        })
                        .join('');
                    }
                    return (
                      `<div class="rl-qh-step ${cls}">` +
                      `${doneStep ? renderHudIcon('check', 10, 'rl-svg-icon') : activeStep ? renderHudIcon('chevronRight', 10, 'rl-svg-icon') : '<span class="rl-qh-dot"></span>'}` +
                      `<span>${escapeHtml(sTitle)}</span>` +
                      `</div>` +
                      subStepsHtml
                    );
                  })
                  .join('') +
                `</div>`
              : '') +
            `</div>`
          : '';

      const scrollBodyHtml =
        `<div class="rl-qh-body">` +
        `<select class="osrs-input rl-qh-select" data-rl-action="qh-select">${groupedSelectHtml}</select>` +
        `<div class="rl-qh-progress"><span>${escapeHtml(c.stageLabel)} ${Math.min(stage, maxStage)}/${maxStage}</span><span>${pct}%</span></div>` +
        `<div class="rl-mini-bar"><div class="rl-mini-fill" style="width:${pct}%"></div></div>` +
        objectiveBoxHtml +
        reqsSectionHtml +
        itemsSectionHtml +
        stepsSectionHtml +
        `</div>`;

      const footerActionsHtml =
        !isComplete && guidance
          ? `<div class="rl-qh-actions">` +
            `<button type="button" class="osrs-stone-btn osrs-btn-with-icon green" data-rl-action="qh-guide" title="${escapeHtml(t('plugins.questHelper.plotPath'))}">${renderHudIcon('pathRoute', 11, 'rl-svg-icon')}<span>${escapeHtml(t('plugins.questHelper.plotPath'))}</span></button>` +
            `<button type="button" class="osrs-stone-btn${this.questHelperAutoPath ? ' active' : ''}" data-rl-action="qh-autopath" title="${escapeHtml(t('plugins.questHelper.autoPath'))}">${escapeHtml(t('plugins.questHelper.autoPath'))}</button>` +
            `<button type="button" class="osrs-stone-btn osrs-btn-with-icon" data-rl-action="qh-clear" title="${escapeHtml(c.clearBeacon)}">${renderHudIcon('close', 10, 'rl-svg-icon')}</button>` +
            `</div>`
          : '';

      bodyHtml = scrollBodyHtml + footerActionsHtml;
    }

    const qhLang = getLang();
    const qhToggleTip = this.questHelperCollapsed
      ? qhLang === 'pt-BR'
        ? 'Expandir'
        : qhLang === 'es'
          ? 'Expandir'
          : 'Expand'
      : qhLang === 'pt-BR'
        ? 'Recolher'
        : qhLang === 'es'
          ? 'Contraer'
          : 'Collapse';

    const html =
      `<div class="rl-card-hdr">` +
      `<button type="button" class="rl-card-toggle" data-rl-action="qh-collapse" title="${escapeHtml(c.questHelperTitle)}">` +
      `${renderHudIcon('questStar', 13, 'rl-svg-icon')}<span class="rl-tracker-title">${escapeHtml(c.questHelperTitle)}</span>` +
      `</button>` +
      `<div class="rl-card-hdr-btns">` +
      `<button type="button" class="rl-card-reset" data-rl-action="qh-collapse-btn" title="${escapeHtml(qhToggleTip)}" aria-label="${escapeHtml(qhToggleTip)}">${renderHudIcon(this.questHelperCollapsed ? 'expand' : 'collapse', 10, 'rl-svg-icon')}</button>` +
      `<button type="button" class="rl-card-reset" data-rl-action="qh-close" title="${escapeHtml(t('settings.close'))}" aria-label="${escapeHtml(t('settings.close'))}">${renderHudIcon('close', 10, 'rl-svg-icon')}</button>` +
      `</div>` +
      `</div>` +
      (bodyHtml ? bodyHtml : '');

    if (html !== this.lastQuestHelperHtml) {
      const activeEl = document.activeElement;
      const selectFocused =
        activeEl instanceof HTMLSelectElement && this.questHelperEl.contains(activeEl);
      const questChanged = this.lastRenderedQhQuestId !== qId;
      if (selectFocused && !this.forceQuestHelperRender && !questChanged) {
        const distEl = this.questHelperEl.querySelector<HTMLElement>('.rl-qh-substep-dist');
        if (distEl && !isComplete && guidance && this.hasSelfPos) {
          const dx = guidance.x - this.lastSelfX;
          const dz = guidance.z - this.lastSelfZ;
          const planeTag = guidance.plane !== this.lastSelfPlane ? ` · F${guidance.plane}` : '';
          distEl.textContent = `${this.formatQuestDistance(dx, dz, lang)}${planeTag}`;
        }
        return;
      }
      this.forceQuestHelperRender = false;
      this.lastRenderedQhQuestId = qId;
      const qhSnap = captureUiPreservation(this.questHelperEl);
      this.lastQuestHelperHtml = html;
      this.questHelperEl.innerHTML = html;
      restoreUiPreservation(this.questHelperEl, qhSnap);

      const toggleQhCollapse = () => {
        this.cb.onSfx?.('ui_click');
        this.questHelperCollapsed = !this.questHelperCollapsed;
        this.lastQuestHelperHtml = '';
        this.refreshDynamicWidgets(true);
      };
      this.questHelperEl.querySelector('[data-rl-action="qh-collapse"]')?.addEventListener('click', toggleQhCollapse);
      this.questHelperEl.querySelector('[data-rl-action="qh-collapse-btn"]')?.addEventListener('click', toggleQhCollapse);
      this.questHelperEl.querySelector('[data-rl-action="qh-close"]')?.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.closeQuestHelper();
      });
      const sel = this.questHelperEl.querySelector<HTMLSelectElement>('[data-rl-action="qh-select"]');
      sel?.addEventListener('change', () => {
        this.cb.onSfx?.('ui_click');
        const nextId = sel.value as QuestId;
        sel.blur();
        if (QUEST_HELPER_DEFS[nextId]) {
          this.questHelperQuestId = nextId;
          this.qhExpandedItemIds.clear();
          this.questHelperGuideActive = true;
          this.forceQuestHelperRender = true;
          this.syncQuestHelperSideEffects();
          this.lastQuestHelperHtml = '';
          this.refreshDynamicWidgets(true);
        }
      });
      this.questHelperEl.querySelectorAll<HTMLElement>('[data-rl-qh-sec]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.cb.onSfx?.('ui_click');
          const sec = btn.dataset.rlQhSec;
          if (sec === 'reqs') this.qhSecReqsOpen = !this.qhSecReqsOpen;
          else if (sec === 'items') this.qhSecItemsOpen = !this.qhSecItemsOpen;
          else if (sec === 'steps') this.qhSecStepsOpen = !this.qhSecStepsOpen;
          this.lastQuestHelperHtml = '';
          this.refreshDynamicWidgets(true);
        });
      });
      this.questHelperEl.querySelectorAll<HTMLElement>('[data-rl-qh-item]').forEach((row) => {
        row.addEventListener('click', () => {
          const itemId = row.dataset.rlQhItem;
          if (!itemId) return;
          this.cb.onSfx?.('ui_click');
          if (this.qhExpandedItemIds.has(itemId)) this.qhExpandedItemIds.delete(itemId);
          else this.qhExpandedItemIds.add(itemId);
          this.lastQuestHelperHtml = '';
          this.refreshDynamicWidgets(true);
        });
      });
      this.questHelperEl.querySelectorAll<HTMLElement>('[data-rl-qh-src-path]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const itemId = btn.dataset.rlQhSrcPath;
          if (!itemId) return;
          const src = getQuestItemSource(qId, itemId);
          if (!src || src.x === undefined || src.z === undefined) return;
          this.cb.onSfx?.('ui_click');
          this.setShortestPathTo(src.x, src.z, src.plane ?? 0, src.name);
          this.pathFromQuestHelper = true;
        });
      });
      this.questHelperEl.querySelector('[data-rl-action="qh-guide"]')?.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        if (!guidance || guidance.isComplete) return;
        this.questHelperGuideActive = true;
        this.syncQuestHelperSideEffects();
        this.setShortestPathTo(
          guidance.x,
          guidance.z,
          guidance.plane,
          guidance.targetName || qName
        );
        this.pathFromQuestHelper = true;
      });
      this.questHelperEl.querySelector('[data-rl-action="qh-autopath"]')?.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.questHelperAutoPath = !this.questHelperAutoPath;
        this.lastAutoPathKey = '';
        if (this.questHelperAutoPath && guidance && !guidance.isComplete) {
          this.questHelperGuideActive = true;
        }
        this.syncQuestHelperSideEffects();
        this.lastQuestHelperHtml = '';
        this.refreshDynamicWidgets(true);
      });
      this.questHelperEl.querySelector('[data-rl-action="qh-clear"]')?.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.questHelperGuideActive = false;
        this.questHelperAutoPath = false;
        this.lastAutoPathKey = '';
        this.syncQuestHelperSideEffects();
        this.clearShortestPath();
      });
    }
    this.showWidget(this.questHelperEl);
  }

  private renderXpTrackerCard(now: number): void {
    if (!this.settings.xpTracker || this.sessionSkills.size === 0) {
      this.lastXpHtml = '';
      this.hideWidget(this.xpCardEl);
      return;
    }

    const c = w15Copy();
    let list = Array.from(this.sessionSkills.values());
    if (this.settings.xpHideMaxed) {
      list = list.filter((s) => s.currentLevel < 99);
    }
    if (list.length === 0) {
      this.lastXpHtml = '';
      this.hideWidget(this.xpCardEl);
      return;
    }
    if (this.settings.xpMoveRecentToTop) {
      list.sort((a, b) => b.lastGainMs - a.lastGainMs);
    } else {
      list.sort((a, b) => a.firstGainMs - b.firstGainMs);
    }
    const sorted = list.slice(0, 3);

    const totalSessionXp = list.reduce((sum, s) => sum + s.sessionXp, 0);
    const activePauseDelta = this.xpPaused && this.xpPauseStartedAtMs > 0 ? now - this.xpPauseStartedAtMs : 0;

    let bodyHtml = '';
    if (!this.xpCollapsed) {
      bodyHtml = sorted
        .map((st) => {
          const meta = SKILL_META[st.skill];
          const curLvl = Math.min(99, st.currentLevel);
          const curLvlXp = xpForLevel(curLvl);
          const nextLvlXp = curLvl < 99 ? xpForLevel(curLvl + 1) : curLvlXp;
          const xpLeft = curLvl < 99 ? Math.max(0, Math.ceil(nextLvlXp - st.currentXp)) : 0;
          const span = Math.max(1, nextLvlXp - curLvlXp);
          const pct =
            curLvl >= 99
              ? 100
              : Math.max(0, Math.min(100, Math.round(((st.currentXp - curLvlXp) / span) * 100)));
          const elapsedSec = Math.max(
            10,
            (now - st.firstGainMs - this.xpTotalPausedMs - activePauseDelta) / 1000
          );
          const xpHr = Math.round((st.sessionXp / elapsedSec) * 3600);
          const ttl =
            curLvl >= 99 ? 'MAX' : xpHr > 0 ? formatDurationShort((xpLeft / xpHr) * 3600) : '--';
          const actionsRem =
            curLvl < 99 && st.lastDropXp > 0 ? Math.ceil(xpLeft / st.lastDropXp) : 0;
          const iconUrl = spriteAtlas.getUiIconUrl(`skill_${st.skill}`);
          const skName = tSkill(st.skill) || meta.name;
          return (
            `<div class="rl-xp-row">` +
            `<div class="rl-xp-top">` +
            `<img class="osrs-crisp" src="${iconUrl}" width="14" height="14" alt="" />` +
            `<span class="rl-xp-name">${escapeHtml(skName)}</span>` +
            `<span class="rl-xp-lvl">${escapeHtml(t('skillguide.level'))} ${curLvl}</span>` +
            `<button type="button" class="rl-xp-row-reset" data-rl-reset-skill="${escapeHtml(st.skill)}" title="${escapeHtml(t('plugins.reset'))}" aria-label="${escapeHtml(t('plugins.reset'))}">${renderHudIcon('close', 9, 'rl-svg-icon')}</button>` +
            `</div>` +
            `<div class="rl-xp-meta">` +
            `<span>+${formatCompactNumber(st.sessionXp)}</span>` +
            `<span class="rl-gold">${escapeHtml(t('hud.xpPerHr', { xp: formatCompactNumber(xpHr) }))}</span>` +
            `<span>TTL ${ttl}</span>` +
            `</div>` +
            `<div class="rl-mini-bar"><div class="rl-mini-fill" style="width:${pct}%"></div></div>` +
            (curLvl < 99
              ? `<div class="rl-xp-rem">${formatCompactNumber(xpLeft)} XP (${pct}%)${actionsRem > 0 ? ` · ${formatCompactNumber(actionsRem)} ${escapeHtml(c.xpActionsLeft)}` : ''}</div>`
              : `<div class="rl-xp-rem">Max (99)</div>`) +
            `</div>`
          );
        })
        .join('');
    }

    const html =
      `<div class="rl-card-hdr">` +
      `<button type="button" class="rl-card-toggle" data-rl-action="toggle-xp" title="${escapeHtml(t('plugins.xpTracker.title'))}">` +
      `${SVG_XP_CHART}<span class="rl-tracker-title">${escapeHtml(t('plugins.xpTracker.title'))}</span>` +
      `</button>` +
      `<div class="rl-card-hdr-btns">` +
      `<span class="rl-chip-val">+${formatCompactNumber(totalSessionXp)}</span>` +
      `<button type="button" class="rl-card-reset${this.xpPaused ? ' active' : ''}" data-rl-action="pause-xp" title="${escapeHtml(this.xpPaused ? c.xpResume : c.xpPause)}" aria-label="${escapeHtml(this.xpPaused ? c.xpResume : c.xpPause)}">${this.xpPaused ? renderHudIcon('play', 10, 'rl-svg-icon') : renderHudIcon('pause', 10, 'rl-svg-icon')}</button>` +
      `<button type="button" class="rl-card-reset" data-rl-action="reset-xp" title="${escapeHtml(t('plugins.reset'))}" aria-label="${escapeHtml(t('plugins.reset'))}">${renderHudIcon('reset', 10, 'rl-svg-icon')}</button>` +
      `</div>` +
      `</div>` +
      (bodyHtml ? `<div class="rl-card-body">${bodyHtml}</div>` : '');

    if (html !== this.lastXpHtml) {
      const xpSnap = captureScrollState(this.xpCardEl);
      this.lastXpHtml = html;
      this.xpCardEl.innerHTML = html;
      restoreScrollState(this.xpCardEl, xpSnap);
      this.xpCardEl.querySelector('[data-rl-action="toggle-xp"]')?.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.xpCollapsed = !this.xpCollapsed;
        this.refreshDynamicWidgets(true);
      });
      this.xpCardEl.querySelector('[data-rl-action="pause-xp"]')?.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.toggleXpPause();
      });
      this.xpCardEl.querySelector('[data-rl-action="reset-xp"]')?.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.resetXpTracker();
      });
      this.xpCardEl.querySelectorAll<HTMLButtonElement>('[data-rl-reset-skill]').forEach((btn) => {
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          this.cb.onSfx?.('ui_click');
          const sid = btn.dataset.rlResetSkill as SkillId | undefined;
          if (sid) this.resetSingleSkillXp(sid);
        });
      });
    }
    this.showWidget(this.xpCardEl);
  }

  private renderLootTrackerCard(): void {
    if (!this.settings.lootTracker || (this.totalKills === 0 && this.lootTotals.size === 0)) {
      this.lastLootHtml = '';
      this.hideWidget(this.lootCardEl);
      return;
    }

    const items = Array.from(this.lootTotals.values())
      .sort((a, b) => b.totalGp - a.totalGp || b.qty - a.qty)
      .slice(0, 6);

    const c = w15Copy();
    const killsLbl = this.totalKills === 1 ? c.killsWord : c.killsPlural;
    let bodyHtml = '';
    if (!this.lootCollapsed) {
      if (items.length === 0) {
        bodyHtml = `<div class="rl-xp-rem">${this.totalKills} ${escapeHtml(killsLbl)} — ${escapeHtml(c.awaitingDrops)}</div>`;
      } else {
        bodyHtml =
          `<div class="rl-loot-grid">` +
          items
            .map((it) => {
              const iconUrl = spriteAtlas.getItemIconUrl(it.itemId, { qty: it.qty });
              return (
                `<div class="rl-loot-item" title="${escapeHtml(it.name)} x${it.qty.toLocaleString('en-US')} (${formatGp(it.totalGp)} gp)">` +
                `<img class="osrs-crisp" src="${iconUrl}" width="24" height="21" alt="" />` +
                `<span class="rl-loot-qty">${formatCompactNumber(it.qty)}</span>` +
                `</div>`
              );
            })
            .join('') +
          `</div>` +
          `<div class="rl-xp-rem">${this.totalKills} ${escapeHtml(killsLbl)} · ${escapeHtml(c.totalWord)}: <strong style="color:#FFD848">${formatCompactNumber(this.totalLootGp)} gp</strong></div>`;
      }
    }

    const html =
      `<div class="rl-card-hdr">` +
      `<button type="button" class="rl-card-toggle" data-rl-action="toggle-loot" title="${escapeHtml(t('plugins.lootTracker.title'))}">` +
      `${renderHudIcon('lootBag', 13, 'rl-svg-icon')}<span class="rl-tracker-title">${escapeHtml(t('plugins.lootTracker.title'))}</span>` +
      `</button>` +
      `<div class="rl-card-hdr-btns">` +
      `<span class="rl-chip-val">${formatCompactNumber(this.totalLootGp)} gp</span>` +
      `<button type="button" class="rl-card-reset" data-rl-action="reset-loot" title="${escapeHtml(t('plugins.reset'))}" aria-label="${escapeHtml(t('plugins.reset'))}">${renderHudIcon('reset', 10, 'rl-svg-icon')}</button>` +
      `</div>` +
      `</div>` +
      (bodyHtml ? `<div class="rl-card-body">${bodyHtml}</div>` : '');

    if (html !== this.lastLootHtml) {
      const lootSnap = captureScrollState(this.lootCardEl);
      this.lastLootHtml = html;
      this.lootCardEl.innerHTML = html;
      restoreScrollState(this.lootCardEl, lootSnap);
      this.lootCardEl.querySelector('[data-rl-action="toggle-loot"]')?.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.lootCollapsed = !this.lootCollapsed;
        this.refreshDynamicWidgets(true);
      });
      this.lootCardEl.querySelector('[data-rl-action="reset-loot"]')?.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.resetLootTracker();
      });
    }
    this.showWidget(this.lootCardEl);
  }

  private renderLowVitalVignette(): void {
    if (!this.settings.lowHpNotifier || !this.inWorld) {
      this.updateVignette('none');
      return;
    }
    const hpRatio = this.maxHp > 0 ? this.currentHp / this.maxHp : 1;
    const prRatio = this.maxPrayer > 0 ? this.currentPrayer / this.maxPrayer : 1;
    if (this.currentHp > 0 && hpRatio < 0.25) {
      this.updateVignette('hp');
    } else if (this.activePrayers.length > 0 && this.currentPrayer > 0 && prRatio < 0.2) {
      this.updateVignette('prayer');
    } else {
      this.updateVignette('none');
    }
  }

  private updateVignette(mode: 'none' | 'hp' | 'prayer'): void {
    if (mode === this.lastVignetteMode) return;
    this.lastVignetteMode = mode;
    this.vignetteEl.classList.toggle('hidden', mode === 'none');
    this.vignetteEl.classList.toggle('mode-hp', mode === 'hp');
    this.vignetteEl.classList.toggle('mode-prayer', mode === 'prayer');
  }

  // =========================================================================
  // SKILL CALCULATOR MODAL RENDERER (ALL 23 SKILLS — FULL RUNELITE PARITY!)
  // =========================================================================
  private renderSkillCalcMethodIcon(m: SkillCalcMethod): string {
    if (m.iconItemId) {
      return (
        `<span class="rl-sc-icon-slot">` +
        `<img class="rl-sc-item-icon osrs-crisp" src="${spriteAtlas.getItemIconUrl(m.iconItemId)}" width="24" height="22" alt="" />` +
        `</span>`
      );
    }
    if (m.iconKind === 'spell') {
      if (m.iconKey) {
        return (
          `<span class="rl-sc-icon-slot">` +
          `<img class="rl-sc-item-icon osrs-crisp" src="${spriteAtlas.getUiIconUrl(`spell_${m.iconKey}`)}" width="22" height="22" alt="" />` +
          `</span>`
        );
      }
      return `<span class="rl-sc-icon-slot">${renderUiIcon('spellCombat', 20, 'rl-svg-icon')}</span>`;
    }
    if (m.iconKind === 'npc') {
      return `<span class="rl-sc-icon-slot">${renderHudIcon('npcMonster', 20, 'rl-svg-icon')}</span>`;
    }
    return `<span class="rl-sc-icon-slot">${renderSkillIcon(m.iconKey || this.calcSkill, 20, 'rl-svg-icon')}</span>`;
  }

  private renderSkillCalculator(): void {
    if (!this.skillCalcOpen) return;
    const c = w15Copy();
    const sameSkill = this.lastCalcSkillRendered === this.calcSkill;
    const prevUiSnap =
      sameSkill && this.skillCalcModalEl.childElementCount > 0
        ? captureUiPreservation(this.skillCalcModalEl)
        : null;
    if (this.lastCalcSkillRendered && this.skillCalcModalEl.childElementCount > 0) {
      const prevScroll = prevUiSnap ? prevUiSnap.scroll : captureScrollState(this.skillCalcModalEl);
      if (prevScroll.entries.size > 0) {
        this.calcScrollMemory.set(this.lastCalcSkillRendered, prevScroll);
      }
    }
    this.lastCalcSkillRendered = this.calcSkill;
    this.skillCalcModalEl.innerHTML = '';

    const bar = document.createElement('div');
    bar.className = 'osrs-modal-titlebar';
    const titleSpan = document.createElement('span');
    titleSpan.className = 'rl-hub-title';
    titleSpan.innerHTML = `${renderHudIcon('calc', 14, 'rl-svg-icon')}<span>${escapeHtml(c.skillCalcTitle)} — ${escapeHtml(tSkill(this.calcSkill) || SKILL_META[this.calcSkill].name)}</span>`;
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'osrs-close-x';
    closeBtn.setAttribute('aria-label', t('settings.close'));
    closeBtn.innerHTML = renderHudIcon('close', 11, 'rl-svg-icon');
    closeBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.closeSkillCalculator();
    });
    bar.append(titleSpan, closeBtn);
    this.skillCalcModalEl.appendChild(bar);

    const body = document.createElement('div');
    body.className = 'rl-sc-body';

    // 23-skill crisp vector icon picker grid
    const skillGrid = document.createElement('div');
    skillGrid.className = 'rl-sc-skill-grid';
    for (const sid of SKILL_IDS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.calcSkill = sid;
      btn.className = `rl-sc-skill-btn${this.calcSkill === sid ? ' active' : ''}`;
      btn.title = tSkill(sid) || SKILL_META[sid].name;
      btn.setAttribute('aria-label', btn.title);
      btn.innerHTML = renderSkillIcon(sid, 20, 'rl-svg-icon');
      btn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.calcSkill = sid;
        this.calcCurrentXpOverride = null;
        this.calcCategory = 'All';
        this.calcPinnedMethodId = null;
        const cx = Math.floor((this.selfSkills?.[sid]?.xpTenths ?? 0) / 10);
        const cl = levelForXp(cx);
        this.calcTargetLevel = Math.min(99, cl + 1);
        this.calcTargetXp = xpForLevel(this.calcTargetLevel);
        this.renderSkillCalculator();
      });
      skillGrid.appendChild(btn);
    }
    body.appendChild(skillGrid);

    const liveCurXp = Math.floor((this.selfSkills?.[this.calcSkill]?.xpTenths ?? 0) / 10);
    const getCurXp = () => this.calcCurrentXpOverride ?? liveCurXp;

    // Target + Current XP controls + quick presets
    const targetBar = document.createElement('div');
    targetBar.className = 'rl-sc-target-bar';

    const curXpField = document.createElement('label');
    curXpField.className = 'rl-sc-field xp';
    curXpField.innerHTML = `<span>${escapeHtml(c.currentXp)}:</span>`;
    const curXpInput = document.createElement('input');
    curXpInput.type = 'number';
    curXpInput.min = '0';
    curXpInput.max = '200000000';
    curXpInput.className = 'osrs-input';
    curXpInput.dataset.calcCurrentXp = 'true';
    curXpInput.value = `${getCurXp()}`;
    curXpField.appendChild(curXpInput);

    const lvlField = document.createElement('label');
    lvlField.className = 'rl-sc-field';
    lvlField.innerHTML = `<span>${escapeHtml(c.targetLvl)}:</span>`;
    const lvlInput = document.createElement('input');
    lvlInput.type = 'number';
    lvlInput.min = '1';
    lvlInput.max = '99';
    lvlInput.className = 'osrs-input';
    lvlInput.dataset.calcTargetLevel = 'true';
    lvlInput.value = `${this.calcTargetLevel}`;
    lvlField.appendChild(lvlInput);

    const xpField = document.createElement('label');
    xpField.className = 'rl-sc-field xp';
    xpField.innerHTML = `<span>${escapeHtml(c.targetXp)}:</span>`;
    const xpInput = document.createElement('input');
    xpInput.type = 'number';
    xpInput.min = '0';
    xpInput.max = '200000000';
    xpInput.className = 'osrs-input';
    xpInput.dataset.calcTargetXp = 'true';
    xpInput.value = `${Math.floor(this.calcTargetXp)}`;
    xpField.appendChild(xpInput);

    const presets = document.createElement('div');
    presets.className = 'rl-sc-presets';
    const presetDefs: { label: string; lvl: () => number }[] = [
      { label: '+1', lvl: () => Math.min(99, levelForXp(getCurXp()) + 1) },
      { label: '+5', lvl: () => Math.min(99, levelForXp(getCurXp()) + 5) },
      { label: '50', lvl: () => 50 },
      { label: '70', lvl: () => 70 },
      { label: '99', lvl: () => 99 },
    ];
    for (const pr of presetDefs) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'osrs-stone-btn';
      b.textContent = pr.label;
      b.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        const nextL = pr.lvl();
        this.calcTargetLevel = nextL;
        this.calcTargetXp = xpForLevel(nextL);
        lvlInput.value = `${nextL}`;
        xpInput.value = `${Math.floor(this.calcTargetXp)}`;
        renderRows();
      });
      presets.appendChild(b);
    }

    targetBar.append(curXpField, lvlField, xpField, presets);
    body.appendChild(targetBar);

    // Filter toolbar: Category Chips + Bonus Multiplier (1.0x / 1.025x) + Only Unlocked
    const methods: readonly SkillCalcMethod[] = SKILL_CALCULATOR_METHODS[this.calcSkill] ?? [];
    const cats: string[] = ['All'];
    for (const m of methods) {
      if (m.category && !cats.includes(m.category)) cats.push(m.category);
    }

    const filterBar = document.createElement('div');
    filterBar.className = 'rl-sc-filter-bar';
    if (cats.length > 1) {
      const catRow = document.createElement('div');
      catRow.className = 'rl-sc-cats';
      for (const cat of cats) {
        const cbBtn = document.createElement('button');
        cbBtn.type = 'button';
        cbBtn.className = `osrs-stone-btn rl-sub-btn${this.calcCategory === cat ? ' active' : ''}`;
        cbBtn.textContent = cat === 'All' ? c.allCats : localizeSkillCalcCategory(cat);
        cbBtn.addEventListener('click', () => {
          this.cb.onSfx?.('ui_click');
          this.calcCategory = cat;
          this.renderSkillCalculator();
        });
        catRow.appendChild(cbBtn);
      }
      filterBar.appendChild(catRow);
    }

    const optRow = document.createElement('div');
    optRow.className = 'rl-sc-opt-row';
    const multBtn = document.createElement('button');
    multBtn.type = 'button';
    multBtn.className = `osrs-stone-btn rl-sub-btn${this.calcBonusMult > 1 ? ' active' : ''}`;
    multBtn.textContent = `${c.bonusMult}: ${this.calcBonusMult}×`;
    multBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.calcBonusMult = this.calcBonusMult === 1 ? 1.025 : 1;
      multBtn.classList.toggle('active', this.calcBonusMult > 1);
      multBtn.textContent = `${c.bonusMult}: ${this.calcBonusMult}×`;
      renderRows();
    });

    const unlBtn = document.createElement('button');
    unlBtn.type = 'button';
    unlBtn.className = `osrs-stone-btn rl-sub-btn${this.calcOnlyUnlocked ? ' active' : ''}`;
    unlBtn.textContent = c.onlyUnlocked;
    unlBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.calcOnlyUnlocked = !this.calcOnlyUnlocked;
      unlBtn.classList.toggle('active', this.calcOnlyUnlocked);
      renderRows();
    });

    const searchInput = document.createElement('input');
    searchInput.type = 'text';
    searchInput.className = 'osrs-input';
    searchInput.style.flex = '1';
    searchInput.style.minWidth = '100px';
    searchInput.placeholder = c.filterMethods;
    searchInput.value = this.calcSearch;
    optRow.append(multBtn, unlBtn, searchInput);
    filterBar.appendChild(optRow);
    body.appendChild(filterBar);

    // Summary row (XP Remaining + Pinned Action)
    const summaryRow = document.createElement('div');
    summaryRow.className = 'rl-sc-summary';
    const remSpan = document.createElement('span');
    remSpan.className = 'rl-sc-rem';
    remSpan.dataset.calcXpRemaining = 'true';
    const pinSpan = document.createElement('span');
    pinSpan.className = 'rl-sc-pin-summary';
    summaryRow.append(remSpan, pinSpan);
    body.appendChild(summaryRow);

    // Method table
    const tableWrap = document.createElement('div');
    tableWrap.className = 'rl-sc-table-wrap osrs-scroll';
    body.appendChild(tableWrap);

    const renderRows = (resetScroll = false) => {
      const prevTableTop = resetScroll ? 0 : tableWrap.scrollTop;
      const curXp = getCurXp();
      const curLvl = levelForXp(curXp);
      const xpRem = Math.max(0, Math.ceil(this.calcTargetXp - curXp));
      remSpan.textContent = `${t('skillguide.level')} ${curLvl} → ${this.calcTargetLevel} · ${c.xpRemaining}: ${formatNumber(xpRem)} XP`;

      const pinned = this.calcPinnedMethodId
        ? methods.find((m) => m.id === this.calcPinnedMethodId)
        : undefined;
      if (pinned) {
        const effXp = pinned.xp * this.calcBonusMult;
        const pAct = xpRem > 0 ? Math.ceil(xpRem / Math.max(0.1, effXp)) : 0;
        pinSpan.innerHTML =
          `${renderHudIcon('pin', 11, 'rl-svg-icon')}${this.renderSkillCalcMethodIcon(pinned)}` +
          `<span>${escapeHtml(c.pinned)}: ${escapeHtml(pinned.name)} (${formatNumber(pAct)})</span>`;
      } else {
        pinSpan.innerHTML = '';
      }

      const q = this.calcSearch.trim().toLowerCase();
      const filtered = [...methods]
        .sort((a, b) => a.level - b.level || a.xp - b.xp)
        .filter((m) => {
          if (this.calcCategory !== 'All' && m.category !== this.calcCategory) return false;
          if (this.calcOnlyUnlocked && curLvl < m.level) return false;
          if (q && !m.name.toLowerCase().includes(q) && !(m.category?.toLowerCase().includes(q) ?? false)) {
            return false;
          }
          return true;
        });

      let html =
        `<div class="rl-sc-row hdr">` +
        `<span></span>` +
        `<span>${escapeHtml(c.colLv)}</span>` +
        `<span>${escapeHtml(c.colMethod)}</span>` +
        `<span class="rl-sc-xp">${escapeHtml(c.colXp)}</span>` +
        `<span class="rl-sc-actions">${escapeHtml(c.colActions)}</span>` +
        `</div>`;

      if (filtered.length === 0) {
        html += `<div style="padding:14px;text-align:center;color:#C9B992;font-size:11px">${escapeHtml(c.noMethods)}</div>`;
      } else {
        for (const m of filtered) {
          const unlocked = curLvl >= m.level;
          const effXp = m.xp * this.calcBonusMult;
          const actions = xpRem > 0 ? Math.ceil(xpRem / Math.max(0.1, effXp)) : 0;
          const xpText = Number.isInteger(effXp) ? formatNumber(effXp) : effXp.toFixed(1);
          const isPinned = this.calcPinnedMethodId === m.id;
          html +=
            `<div class="rl-sc-row${unlocked ? '' : ' locked'}${isPinned ? ' pinned' : ''}" data-calc-method-id="${escapeHtml(m.id)}">` +
            `${this.renderSkillCalcMethodIcon(m)}` +
            `<span class="${unlocked ? 'rl-sc-lvl-ok' : 'rl-sc-lvl-lock'}">${m.level}</span>` +
            `<span class="rl-sc-name" title="${escapeHtml(m.name)}">${isPinned ? renderHudIcon('pin', 10, 'rl-svg-icon') + ' ' : ''}${escapeHtml(m.name)}</span>` +
            `<span class="rl-sc-xp">${escapeHtml(xpText)}</span>` +
            `<span class="rl-sc-actions">${formatNumber(actions)}</span>` +
            `</div>`;
        }
      }
      tableWrap.innerHTML = html;
      if (prevTableTop > 0) {
        tableWrap.scrollTop = Math.min(
          prevTableTop,
          Math.max(0, tableWrap.scrollHeight - tableWrap.clientHeight)
        );
      }
      tableWrap.querySelectorAll<HTMLDivElement>('[data-calc-method-id]').forEach((row) => {
        row.addEventListener('click', () => {
          this.cb.onSfx?.('ui_click');
          const mid = row.dataset.calcMethodId ?? null;
          this.calcPinnedMethodId = this.calcPinnedMethodId === mid ? null : mid;
          renderRows();
        });
      });
    };

    curXpInput.addEventListener('input', () => {
      const cx = Math.max(0, Math.min(200_000_000, Math.floor(Number(curXpInput.value) || 0)));
      this.calcCurrentXpOverride = cx;
      renderRows();
    });

    lvlInput.addEventListener('input', () => {
      const lv = Math.max(1, Math.min(99, Math.floor(Number(lvlInput.value) || 1)));
      this.calcTargetLevel = lv;
      this.calcTargetXp = xpForLevel(lv);
      xpInput.value = `${Math.floor(this.calcTargetXp)}`;
      renderRows();
    });

    xpInput.addEventListener('input', () => {
      const tx = Math.max(0, Math.min(200_000_000, Math.floor(Number(xpInput.value) || 0)));
      this.calcTargetXp = tx;
      this.calcTargetLevel = levelForXp(tx);
      lvlInput.value = `${this.calcTargetLevel}`;
      renderRows();
    });

    searchInput.addEventListener('input', () => {
      this.calcSearch = searchInput.value;
      renderRows(true);
    });

    renderRows();
    this.skillCalcModalEl.appendChild(body);
    if (prevUiSnap) {
      restoreUiPreservation(this.skillCalcModalEl, prevUiSnap);
    } else {
      const remembered = this.calcScrollMemory.get(this.calcSkill);
      if (remembered) {
        restoreScrollState(this.skillCalcModalEl, remembered);
      }
    }
  }

  // =========================================================================
  // PLUGIN HUB MODAL RENDERER (CORE PLUGINS (8) + VISUAL & UTILITY (6))
  // =========================================================================
  private renderHub(): void {
    if (!this.hubOpen) return;
    const c = w15Copy();
    const hadContent = this.hubModalEl.childElementCount > 0;
    const prevUiSnap = hadContent ? captureUiPreservation(this.hubModalEl) : null;
    if (prevUiSnap && prevUiSnap.scroll.entries.size > 0) {
      this.hubScrollMemory = prevUiSnap.scroll;
    }
    this.hubModalEl.innerHTML = '';

    const bar = document.createElement('div');
    bar.className = 'osrs-modal-titlebar';
    const titleSpan = document.createElement('span');
    titleSpan.className = 'rl-hub-title';
    titleSpan.innerHTML = `${renderHudIcon('plugins', 14, 'rl-svg-icon')}<span>${escapeHtml(t('plugins.title'))} — ${escapeHtml(t('plugins.subtitle'))} (14)</span>`;

    const hdrRight = document.createElement('div');
    hdrRight.style.display = 'flex';
    hdrRight.style.alignItems = 'center';
    hdrRight.style.gap = '6px';

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'osrs-stone-btn osrs-btn-with-icon';
    resetBtn.style.fontSize = '10px';
    resetBtn.style.padding = '2px 7px';
    resetBtn.innerHTML = `${renderHudIcon('reset', 11, 'rl-svg-icon')}<span>${escapeHtml(t('plugins.reset'))}</span>`;
    resetBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.resetDefaults();
    });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'osrs-close-x';
    closeBtn.setAttribute('aria-label', t('settings.close'));
    closeBtn.innerHTML = renderHudIcon('close', 11, 'rl-svg-icon');
    closeBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.closeHub();
    });

    hdrRight.append(resetBtn, closeBtn);
    bar.append(titleSpan, hdrRight);
    this.hubModalEl.appendChild(bar);

    const searchWrap = document.createElement('div');
    searchWrap.className = 'rl-hub-search-row';
    const searchIcon = document.createElement('span');
    searchIcon.className = 'osrs-inline-icon-lbl';
    searchIcon.innerHTML = renderHudIcon('search', 13, 'rl-svg-icon');
    const searchInput = document.createElement('input');
    searchInput.className = 'osrs-input';
    searchInput.type = 'text';
    searchInput.placeholder = t('plugins.searchPlaceholder');
    searchInput.value = this.hubSearch;
    searchInput.style.flex = '1';
    searchInput.addEventListener('input', () => {
      this.hubSearch = searchInput.value;
      renderCards(true);
    });
    searchWrap.append(searchIcon, searchInput);
    this.hubModalEl.appendChild(searchWrap);

    const listEl = document.createElement('div');
    listEl.className = 'rl-hub-list osrs-scroll';
    this.hubModalEl.appendChild(listEl);

    const mkSwitch = (on: boolean, onToggle: () => void, testId: string): HTMLButtonElement => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.pluginToggle = testId;
      btn.className = `rl-switch${on ? ' on' : ''}`;
      btn.setAttribute('aria-pressed', String(on));
      btn.textContent = rlOnOff(on);
      btn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        onToggle();
      });
      return btn;
    };

    const mkSubToggle = (label: string, on: boolean, onToggle: () => void, testId: string) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.pluginSub = testId;
      btn.className = `osrs-stone-btn rl-sub-btn${on ? ' active' : ''}`;
      btn.textContent = `${label}: ${rlOnOff(on)}`;
      btn.title = label;
      btn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        onToggle();
      });
      return btn;
    };

    interface PluginCardDef {
      id: string;
      group: 'core' | 'util';
      name: string;
      desc: string;
      icon: string;
      enabled: () => boolean;
      toggle: () => void;
      buildExtras?: (container: HTMLDivElement) => void;
    }

    const pluginDefs: PluginCardDef[] = [
      // === SECTION 1: CORE PLUGINS (8) ===
      {
        id: 'xp_tracker',
        group: 'core',
        name: t('plugins.xpTracker.title'),
        desc: t('plugins.xpTracker.desc'),
        icon: SVG_XP_CHART,
        enabled: () => this.settings.xpTracker,
        toggle: () => this.updateSettings({ xpTracker: !this.settings.xpTracker }),
        buildExtras: (el) => {
          el.append(
            mkSubToggle(c.xpMoveRecent, this.settings.xpMoveRecentToTop, () =>
              this.updateSettings({ xpMoveRecentToTop: !this.settings.xpMoveRecentToTop }), 'xpMoveRecentToTop'
            ),
            mkSubToggle(c.xpHideMaxed, this.settings.xpHideMaxed, () =>
              this.updateSettings({ xpHideMaxed: !this.settings.xpHideMaxed }), 'xpHideMaxed'
            ),
            mkSubToggle(c.xpSaveSession, this.settings.xpSaveSessions, () =>
              this.updateSettings({ xpSaveSessions: !this.settings.xpSaveSessions }), 'xpSaveSessions'
            )
          );
          const rst = document.createElement('button');
          rst.type = 'button';
          rst.className = 'osrs-stone-btn osrs-btn-with-icon rl-sub-btn';
          rst.innerHTML = `${renderHudIcon('reset', 11, 'rl-svg-icon')}<span>${escapeHtml(t('plugins.reset'))} XP</span>`;
          rst.addEventListener('click', () => {
            this.cb.onSfx?.('ui_click');
            this.resetXpTracker();
          });
          el.appendChild(rst);
        },
      },
      {
        id: 'boosts_timers',
        group: 'core',
        name: c.timersTitle,
        desc: c.timersDesc,
        icon: renderHudIcon('clock', 15, 'rl-svg-icon'),
        enabled: () => this.settings.boostsTimers,
        toggle: () => this.updateSettings({ boostsTimers: !this.settings.boostsTimers }),
      },
      {
        id: 'skill_calculator',
        group: 'core',
        name: c.skillCalcTitle,
        desc: c.skillCalcDesc,
        icon: renderHudIcon('calc', 15, 'rl-svg-icon'),
        enabled: () => this.settings.skillCalculator,
        toggle: () => this.updateSettings({ skillCalculator: !this.settings.skillCalculator }),
        buildExtras: (el) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'osrs-stone-btn osrs-btn-with-icon green rl-sub-btn';
          btn.dataset.hubOpenSkillCalc = 'true';
          btn.innerHTML = `${renderHudIcon('calc', 12, 'rl-svg-icon')}<span>${escapeHtml(c.openCalc)}</span>`;
          btn.addEventListener('click', () => {
            this.cb.onSfx?.('ui_click');
            this.openSkillCalculator();
          });
          el.appendChild(btn);
        },
      },
      {
        id: 'shortest_path',
        group: 'core',
        name: c.shortestPathTitle,
        desc: c.shortestPathDesc,
        icon: renderHudIcon('pathRoute', 15, 'rl-svg-icon'),
        enabled: () => this.settings.shortestPath,
        toggle: () => this.updateSettings({ shortestPath: !this.settings.shortestPath }),
        buildExtras: (el) => {
          const row = document.createElement('div');
          row.className = 'rl-path-picker-row';
          const sel = document.createElement('select');
          sel.className = 'osrs-input';
          sel.dataset.hubPathSelect = 'true';
          const ph = document.createElement('option');
          ph.value = '';
          ph.textContent = c.destPlaceholder;
          sel.appendChild(ph);

          // Active quest step shortcut
          const activeStep = getQuestHelperStep(
            this.questHelperQuestId,
            this.selfQuests[this.questHelperQuestId] ?? 0
          );
          if (activeStep) {
            const qOpt = document.createElement('option');
            qOpt.value = '__active_quest__';
            qOpt.textContent = `${c.activeQuestOpt}: ${activeStep.targetName || this.questHelperQuestId}`;
            sel.appendChild(qOpt);
          }

          for (const d of SHORTEST_PATH_DESTINATIONS) {
            const opt = document.createElement('option');
            opt.value = d.id;
            opt.textContent = d.label;
            sel.appendChild(opt);
          }
          const goBtn = document.createElement('button');
          goBtn.type = 'button';
          goBtn.className = 'osrs-stone-btn osrs-btn-with-icon green rl-sub-btn';
          goBtn.innerHTML = `${renderHudIcon('pathRoute', 11, 'rl-svg-icon')}<span>${escapeHtml(c.go)}</span>`;
          goBtn.addEventListener('click', () => {
            if (sel.value === '__active_quest__' && activeStep) {
              this.cb.onSfx?.('ui_click');
              this.setShortestPathTo(
                activeStep.x,
                activeStep.z,
                activeStep.plane,
                activeStep.targetName || c.activeQuestOpt
              );
              this.closeHub();
              return;
            }
            const pick = SHORTEST_PATH_DESTINATIONS.find((d) => d.id === sel.value);
            if (!pick) return;
            this.cb.onSfx?.('ui_click');
            this.setShortestPathTo(pick.x, pick.z, pick.plane, pick.label);
            this.closeHub();
          });
          const clrBtn = document.createElement('button');
          clrBtn.type = 'button';
          clrBtn.className = 'osrs-stone-btn osrs-btn-with-icon rl-sub-btn';
          clrBtn.innerHTML = `${renderHudIcon('close', 10, 'rl-svg-icon')}<span>${escapeHtml(c.clearPath)}</span>`;
          clrBtn.addEventListener('click', () => {
            this.cb.onSfx?.('ui_click');
            this.clearShortestPath();
          });
          row.append(sel, goBtn, clrBtn);
          el.appendChild(row);

          const swatches = document.createElement('div');
          swatches.className = 'rl-color-swatches';
          for (const hex of SHORTEST_PATH_COLORS) {
            const sw = document.createElement('button');
            sw.type = 'button';
            sw.className = `rl-color-swatch${this.settings.shortestPathColor.toLowerCase() === hex.toLowerCase() ? ' active' : ''}`;
            sw.style.background = hex;
            sw.title = hex;
            sw.addEventListener('click', () => {
              this.cb.onSfx?.('ui_click');
              this.updateSettings({ shortestPathColor: hex });
            });
            swatches.appendChild(sw);
          }
          el.appendChild(swatches);

          el.append(
            mkSubToggle(c.spShow3d, this.settings.shortestPathShow3d, () =>
              this.updateSettings({ shortestPathShow3d: !this.settings.shortestPathShow3d }), 'shortestPathShow3d'
            ),
            mkSubToggle(c.spShowMini, this.settings.shortestPathShowMinimap, () =>
              this.updateSettings({ shortestPathShowMinimap: !this.settings.shortestPathShowMinimap }), 'shortestPathShowMinimap'
            ),
            mkSubToggle(c.spShowMap, this.settings.shortestPathShowWorldMap, () =>
              this.updateSettings({ shortestPathShowWorldMap: !this.settings.shortestPathShowWorldMap }), 'shortestPathShowWorldMap'
            ),
            mkSubToggle(c.spAutoClear, this.settings.shortestPathAutoClear, () =>
              this.updateSettings({ shortestPathAutoClear: !this.settings.shortestPathAutoClear }), 'shortestPathAutoClear'
            ),
            mkSubToggle(c.spAvoidWildy, this.settings.shortestPathAvoidWilderness, () =>
              this.updateSettings({ shortestPathAvoidWilderness: !this.settings.shortestPathAvoidWilderness }), 'shortestPathAvoidWilderness'
            )
          );
        },
      },
      {
        id: 'ground_markers',
        group: 'core',
        name: c.groundMarkersTitle,
        desc: c.groundMarkersDesc,
        icon: renderHudIcon('pinMarker', 15, 'rl-svg-icon'),
        enabled: () => this.settings.groundMarkers,
        toggle: () => this.updateSettings({ groundMarkers: !this.settings.groundMarkers }),
        buildExtras: (el) => {
          const swatches = document.createElement('div');
          swatches.className = 'rl-color-swatches';
          for (const hex of GROUND_MARKER_COLORS) {
            const sw = document.createElement('button');
            sw.type = 'button';
            sw.className = `rl-color-swatch${this.settings.markerColor.toLowerCase() === hex.toLowerCase() ? ' active' : ''}`;
            sw.style.background = hex;
            sw.title = hex;
            sw.addEventListener('click', () => {
              this.cb.onSfx?.('ui_click');
              this.updateSettings({ markerColor: hex });
            });
            swatches.appendChild(sw);
          }
          el.appendChild(swatches);
          el.append(
            mkSubToggle(c.gmMinimap, this.settings.groundMarkersShowMinimap, () =>
              this.updateSettings({ groundMarkersShowMinimap: !this.settings.groundMarkersShowMinimap }), 'groundMarkersShowMinimap'
            ),
            mkSubToggle(c.alwaysShowMark, this.settings.alwaysShowMarkTile, () =>
              this.updateSettings({ alwaysShowMarkTile: !this.settings.alwaysShowMarkTile }), 'alwaysShowMarkTile'
            )
          );

          const borderRow = document.createElement('label');
          borderRow.className = 'rl-distance-row';
          const bLbl = document.createElement('span');
          bLbl.textContent = `${c.gmBorder}: ${this.settings.groundMarkersBorderWidth}px · ${c.gmFill}: ${this.settings.groundMarkersFillOpacity}%`;
          const bRange = document.createElement('input');
          bRange.type = 'range';
          bRange.min = '1';
          bRange.max = '4';
          bRange.step = '1';
          bRange.value = `${this.settings.groundMarkersBorderWidth}`;
          bRange.addEventListener('input', () => {
            const bw = clampInt(bRange.value, 1, 4, 2);
            bLbl.textContent = `${c.gmBorder}: ${bw}px · ${c.gmFill}: ${this.settings.groundMarkersFillOpacity}%`;
            this.updateSettings({ groundMarkersBorderWidth: bw }, false);
          });
          const fRange = document.createElement('input');
          fRange.type = 'range';
          fRange.min = '0';
          fRange.max = '50';
          fRange.step = '5';
          fRange.value = `${this.settings.groundMarkersFillOpacity}`;
          fRange.addEventListener('input', () => {
            const fo = clampInt(fRange.value, 0, 50, 16);
            bLbl.textContent = `${c.gmBorder}: ${this.settings.groundMarkersBorderWidth}px · ${c.gmFill}: ${fo}%`;
            this.updateSettings({ groundMarkersFillOpacity: fo }, false);
          });
          borderRow.append(bLbl, bRange, fRange);
          el.appendChild(borderRow);

          const expBtn = document.createElement('button');
          expBtn.type = 'button';
          expBtn.className = 'osrs-stone-btn osrs-btn-with-icon rl-sub-btn';
          expBtn.innerHTML = `${renderHudIcon('exportIcon', 11, 'rl-svg-icon')}<span>${escapeHtml(c.exportJson)} (${this.groundMarkers.length})</span>`;
          expBtn.addEventListener('click', () => {
            this.cb.onSfx?.('ui_click');
            const json = this.exportGroundMarkersJson();
            if (navigator.clipboard?.writeText) {
              void navigator.clipboard.writeText(json).catch(() => {});
            }
            this.cb.onLocalChat?.(`${c.markersExported} (${this.groundMarkers.length})`);
          });
          const impBtn = document.createElement('button');
          impBtn.type = 'button';
          impBtn.className = 'osrs-stone-btn osrs-btn-with-icon rl-sub-btn';
          impBtn.innerHTML = `${renderHudIcon('importIcon', 11, 'rl-svg-icon')}<span>${escapeHtml(c.importJson)}</span>`;
          impBtn.addEventListener('click', () => {
            this.cb.onSfx?.('ui_click');
            const raw = window.prompt(c.pasteMarkersJson, this.exportGroundMarkersJson());
            if (!raw) return;
            const res = this.importGroundMarkersJson(raw);
            if (res.ok) {
              this.cb.onLocalChat?.(`${c.markersImported} ${res.count}`);
            }
          });
          const clrBtn = document.createElement('button');
          clrBtn.type = 'button';
          clrBtn.className = 'osrs-stone-btn osrs-btn-with-icon rl-sub-btn';
          clrBtn.innerHTML = `${renderHudIcon('trash', 11, 'rl-svg-icon')}<span>${escapeHtml(c.clearMarkers)}</span>`;
          clrBtn.addEventListener('click', () => {
            this.cb.onSfx?.('ui_click');
            this.clearGroundMarkers();
          });
          el.append(expBtn, impBtn, clrBtn);
        },
      },
      {
        id: 'examine',
        group: 'core',
        name: c.examineTitle,
        desc: c.examineDesc,
        icon: renderHudIcon('search', 15, 'rl-svg-icon'),
        enabled: () => this.settings.examine,
        toggle: () => this.updateSettings({ examine: !this.settings.examine }),
        buildExtras: (el) => {
          if (!this.settings.examine) return;
          el.append(
            mkSubToggle(c.exShowGe, this.settings.examineShowGe, () =>
              this.updateSettings({ examineShowGe: !this.settings.examineShowGe }), 'examineShowGe'
            ),
            mkSubToggle(c.exShowAlch, this.settings.examineShowAlch, () =>
              this.updateSettings({ examineShowAlch: !this.settings.examineShowAlch }), 'examineShowAlch'
            ),
            mkSubToggle(c.exShowNpc, this.settings.examineShowNpcStats, () =>
              this.updateSettings({ examineShowNpcStats: !this.settings.examineShowNpcStats }), 'examineShowNpcStats'
            )
          );
        },
      },
      {
        id: 'boss_timer',
        group: 'core',
        name: c.bossTimerTitle,
        desc: c.bossTimerDesc,
        icon: renderHudIcon('skull', 15, 'rl-svg-icon'),
        enabled: () => this.settings.bossTimer,
        toggle: () => this.updateSettings({ bossTimer: !this.settings.bossTimer }),
        buildExtras: (el) => {
          if (!this.settings.bossTimer) return;
          el.appendChild(
            mkSubToggle(c.bossAlertToggle, this.settings.bossTimerAlert, () =>
              this.updateSettings({ bossTimerAlert: !this.settings.bossTimerAlert }), 'bossTimerAlert'
            )
          );
        },
      },
      {
        id: 'quest_helper',
        group: 'core',
        name: c.questHelperTitle,
        desc: c.questHelperDesc,
        icon: renderHudIcon('questStar', 15, 'rl-svg-icon'),
        enabled: () => this.settings.questHelper,
        toggle: () => this.updateSettings({ questHelper: !this.settings.questHelper }),
        buildExtras: (el) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'osrs-stone-btn osrs-btn-with-icon green rl-sub-btn';
          btn.dataset.hubOpenQuestHelper = 'true';
          btn.innerHTML = `${renderHudIcon('questStar', 12, 'rl-svg-icon')}<span>${escapeHtml(c.openHelper)}</span>`;
          btn.addEventListener('click', () => {
            this.cb.onSfx?.('ui_click');
            this.openQuestHelper();
            this.closeHub();
          });
          el.appendChild(btn);
          if (!this.settings.questHelper) return;
          el.append(
            mkSubToggle(c.qhAutoStart, this.settings.questHelperAutoStart, () =>
              this.updateSettings({ questHelperAutoStart: !this.settings.questHelperAutoStart }), 'questHelperAutoStart'
            ),
            mkSubToggle(c.qhOverlay, this.settings.questHelperShowOverlay, () =>
              this.updateSettings({ questHelperShowOverlay: !this.settings.questHelperShowOverlay }), 'questHelperShowOverlay'
            ),
            mkSubToggle(c.qhDialog, this.settings.questHelperHighlightDialog, () =>
              this.updateSettings({ questHelperHighlightDialog: !this.settings.questHelperHighlightDialog }), 'questHelperHighlightDialog'
            ),
            mkSubToggle(c.qhArrows, this.settings.questHelperShowArrows, () =>
              this.updateSettings({ questHelperShowArrows: !this.settings.questHelperShowArrows }), 'questHelperShowArrows'
            ),
            mkSubToggle(c.qhWorldMap, this.settings.questHelperShowWorldMap, () =>
              this.updateSettings({ questHelperShowWorldMap: !this.settings.questHelperShowWorldMap }), 'questHelperShowWorldMap'
            ),
            mkSubToggle(c.qhInvItems, this.settings.questHelperHighlightItems, () =>
              this.updateSettings({ questHelperHighlightItems: !this.settings.questHelperHighlightItems }), 'questHelperHighlightItems'
            )
          );
        },
      },
      // === SECTION 2: VISUAL & UTILITY (6) ===
      {
        id: 'tile_indicators',
        group: 'util',
        name: t('plugins.tileIndicators.title'),
        desc: t('plugins.tileIndicators.desc'),
        icon: SVG_TILES,
        enabled: () => this.settings.tileIndicators,
        toggle: () => this.updateSettings({ tileIndicators: !this.settings.tileIndicators }),
        buildExtras: (el) => {
          if (!this.settings.tileIndicators) return;
          el.append(
            mkSubToggle(t('plugins.tileIndicators.trueTile'), this.settings.trueTile, () =>
              this.updateSettings({ trueTile: !this.settings.trueTile }), 'trueTile'
            ),
            mkSubToggle(t('plugins.tileIndicators.destTile'), this.settings.destinationTile, () =>
              this.updateSettings({ destinationTile: !this.settings.destinationTile }), 'destinationTile'
            ),
            mkSubToggle(t('plugins.tileIndicators.hoverTile'), this.settings.hoverTile, () =>
              this.updateSettings({ hoverTile: !this.settings.hoverTile }), 'hoverTile'
            )
          );
        },
      },
      {
        id: 'ground_items',
        group: 'util',
        name: t('plugins.groundItems.title'),
        desc: t('plugins.groundItems.desc'),
        icon: SVG_LOOT_TAG,
        enabled: () => this.settings.groundItemsOverlay,
        toggle: () =>
          this.updateSettings({ groundItemsOverlay: !this.settings.groundItemsOverlay }),
      },
      {
        id: 'opponent_info',
        group: 'util',
        name: t('plugins.opponentInfo.title'),
        desc: t('plugins.opponentInfo.desc'),
        icon: SVG_SWORDS,
        enabled: () => this.settings.opponentInfo,
        toggle: () => this.updateSettings({ opponentInfo: !this.settings.opponentInfo }),
      },
      {
        id: 'loot_tracker',
        group: 'util',
        name: t('plugins.lootTracker.title'),
        desc: t('plugins.lootTracker.desc'),
        icon: renderHudIcon('lootBag', 15, 'rl-svg-icon'),
        enabled: () => this.settings.lootTracker,
        toggle: () => this.updateSettings({ lootTracker: !this.settings.lootTracker }),
        buildExtras: (el) => {
          const rst = document.createElement('button');
          rst.type = 'button';
          rst.className = 'osrs-stone-btn osrs-btn-with-icon rl-sub-btn';
          rst.innerHTML = `${renderHudIcon('reset', 11, 'rl-svg-icon')}<span>${escapeHtml(t('plugins.reset'))} (${this.totalKills})</span>`;
          rst.addEventListener('click', () => {
            this.cb.onSfx?.('ui_click');
            this.resetLootTracker();
            this.renderHub();
          });
          el.appendChild(rst);
        },
      },
      {
        id: 'entity_hider',
        group: 'util',
        name: t('plugins.entityHider.title'),
        desc: t('plugins.entityHider.desc'),
        icon: renderHudIcon('eyeOff', 15, 'rl-svg-icon'),
        enabled: () => this.settings.entityHider,
        toggle: () => {
          const nextOn = !this.settings.entityHider;
          this.updateSettings({
            entityHider: nextOn,
            ...(nextOn && !this.settings.hideOtherPlayers && !this.settings.hideNpcs
              ? { hideOtherPlayers: true }
              : {}),
          });
        },
        buildExtras: (el) => {
          if (!this.settings.entityHider) return;
          el.append(
            mkSubToggle(t('plugins.entityHider.hidePlayers'), this.settings.hideOtherPlayers, () =>
              this.updateSettings({ hideOtherPlayers: !this.settings.hideOtherPlayers }), 'hideOtherPlayers'
            ),
            mkSubToggle(t('plugins.entityHider.hideNpcs'), this.settings.hideNpcs, () =>
              this.updateSettings({ hideNpcs: !this.settings.hideNpcs }), 'hideNpcs'
            )
          );
        },
      },
      {
        id: 'distant_horizons',
        group: 'util',
        name: t('plugins.distantHorizons.title'),
        desc: t('plugins.distantHorizons.desc'),
        icon: SVG_HORIZON,
        enabled: () => this.settings.distantHorizons || this.settings.lowHpNotifier,
        toggle: () => {
          const bothOff = !(this.settings.distantHorizons || this.settings.lowHpNotifier);
          this.updateSettings({
            distantHorizons: bothOff,
            lowHpNotifier: bothOff,
          });
        },
        buildExtras: (el) => {
          el.append(
            mkSubToggle(t('plugins.distantHorizons.title'), this.settings.distantHorizons, () =>
              this.updateSettings({ distantHorizons: !this.settings.distantHorizons }), 'distantHorizons'
            ),
            mkSubToggle(t('plugins.distantHorizons.lowHp'), this.settings.lowHpNotifier, () =>
              this.updateSettings({ lowHpNotifier: !this.settings.lowHpNotifier }), 'lowHpNotifier'
            )
          );
          if (this.settings.distantHorizons) {
            const sliderWrap = document.createElement('label');
            sliderWrap.className = 'rl-distance-row';
            const lbl = document.createElement('span');
            lbl.textContent = `${t('plugins.distantHorizons.distance')}: ${this.settings.distantHorizonsDistance}m`;
            const range = document.createElement('input');
            range.type = 'range';
            range.min = '240';
            range.max = '960';
            range.step = '40';
            range.value = `${this.settings.distantHorizonsDistance}`;
            range.dataset.pluginRange = 'distantHorizonsDistance';
            range.addEventListener('input', () => {
              const dist = clampDrawDistance(range.value);
              lbl.textContent = `${t('plugins.distantHorizons.distance')}: ${dist}m`;
              this.updateSettings({ distantHorizonsDistance: dist }, false);
            });
            sliderWrap.append(lbl, range);
            el.appendChild(sliderWrap);
          }
        },
      },
    ];

    const renderCards = (resetScroll = false) => {
      const prevListTop = resetScroll ? 0 : listEl.scrollTop;
      listEl.innerHTML = '';
      const q = this.hubSearch.trim().toLowerCase();
      const renderGroup = (groupKey: 'core' | 'util', headerText: string) => {
        const items = pluginDefs.filter(
          (p) =>
            p.group === groupKey &&
            (!q || p.name.toLowerCase().includes(q) || p.desc.toLowerCase().includes(q))
        );
        if (items.length === 0) return;

        const secHdr = document.createElement('div');
        secHdr.className = 'rl-hub-section-hdr';
        secHdr.textContent = headerText;
        listEl.appendChild(secHdr);

        for (const p of items) {
          const card = document.createElement('div');
          card.className = `rl-plugin-card${p.enabled() ? ' active' : ''}`;
          card.dataset.pluginCard = p.id;

          const top = document.createElement('div');
          top.className = 'rl-plugin-card-top';

          const left = document.createElement('div');
          left.className = 'rl-plugin-card-info';
          left.innerHTML =
            `<div class="rl-plugin-name">${p.icon}<span>${escapeHtml(p.name)}</span></div>` +
            `<div class="rl-plugin-desc">${escapeHtml(p.desc)}</div>`;

          top.append(left, mkSwitch(p.enabled(), p.toggle, p.id));
          card.appendChild(top);

          if (p.buildExtras) {
            const extras = document.createElement('div');
            extras.className = 'rl-plugin-extras';
            p.buildExtras(extras);
            if (extras.childElementCount > 0) {
              card.appendChild(extras);
            }
          }
          listEl.appendChild(card);
        }
      };

      renderGroup('core', `${t('plugins.sectionCore')} (8)`);
      renderGroup('util', `${t('plugins.sectionUtility')} (6)`);
      if (prevListTop > 0) {
        listEl.scrollTop = Math.min(
          prevListTop,
          Math.max(0, listEl.scrollHeight - listEl.clientHeight)
        );
      }
    };

    renderCards();
    if (prevUiSnap) {
      restoreUiPreservation(this.hubModalEl, prevUiSnap);
    } else if (this.hubScrollMemory) {
      restoreScrollState(this.hubModalEl, this.hubScrollMemory);
    }
  }

  destroy(): void {
    this.unsubLang();
    clearInterval(this.timerTickId);
    window.removeEventListener('keydown', this.keyHandler);
    this.wrenchOrbEl.remove();
    this.hubModalEl.remove();
    this.skillCalcModalEl.remove();
    this.topLeftStackEl.remove();
    this.vignetteEl.remove();
    this.listeners.clear();
  }
}
