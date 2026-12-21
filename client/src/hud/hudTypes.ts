// Shared HUD types, callback contracts, settings, hover/context menu descriptors

import type {
  C2SMessage,
  ChatMessageEvent,
  FullPlayerSyncPayload,
  GroundItemState,
  NpcPublicState,
  Plane,
  PlayerAppearance,
  PlayerPublicState,
} from '../../../shared/index.js';
import type { SpellId } from '../../../shared/spells.js';
import type { AudioEngineState } from '../audio/AudioEngine.js';
import { getLang, onLangChange, setLang, SUPPORTED_LANGS, t } from '../i18n/index.js';

export interface SpectatorHudState {
  spectator: boolean;
  flyY: number;
  flySpeed: number;
  plane: Plane;
}

export type ScreenMode = 'resizable' | 'fixed';
export type UiScale = 1 | 1.25 | 1.5;
export type GraphicsQuality = 'hdos_ultra' | 'hdos_high' | 'classic_2007';

export interface HudSettings {
  screenMode: ScreenMode;
  uiScale: UiScale;
  graphicsQuality: GraphicsQuality;
  hideRoofs: boolean;
  classicBlackSkybox: boolean;
  translucentChatbox: boolean;
  showPerformanceStats: boolean;
  shiftClickDrop: boolean;
  escClosesInterface: boolean;
  splitPrivateChat: boolean;
  acceptAid: boolean;
  brightness: number; // 1 .. 4
  cameraSpeed: number; // 0.5 .. 2.0
  musicVolume: number; // 0 .. 1
  sfxVolume: number; // 0 .. 1
  ambienceVolume: number; // 0 .. 1
  muted: boolean;
}

export const DEFAULT_HUD_SETTINGS: HudSettings = {
  screenMode: 'resizable',
  uiScale: 1,
  graphicsQuality: 'hdos_ultra',
  hideRoofs: false,
  classicBlackSkybox: false,
  translucentChatbox: false,
  showPerformanceStats: false,
  shiftClickDrop: true,
  escClosesInterface: true,
  splitPrivateChat: true,
  acceptAid: true,
  brightness: 3,
  cameraSpeed: 1.0,
  musicVolume: 0.65,
  sfxVolume: 0.75,
  ambienceVolume: 0.55,
  muted: false,
};

export type ContextTargetKind = 'scenery' | 'npc' | 'item' | 'player' | 'ground' | 'none';

export interface ContextMenuOption {
  verb: string;
  targetName?: string;
  targetKind?: ContextTargetKind;
  combatLevel?: number;
  isAdmin?: boolean;
  onSelect: () => void;
}

export interface HoverTargetInfo {
  verb: string;
  targetName?: string;
  targetKind?: ContextTargetKind;
  combatLevel?: number;
  isAdmin?: boolean;
  moreOptionsCount?: number;
}

export type ActiveUseTarget =
  | { kind: 'item'; invSlot: number; itemId: string; itemName: string }
  | { kind: 'spell'; spellId: SpellId; spellName: string };

export interface AuthResponse {
  ok: boolean;
  error?: string;
  message?: string;
  token?: string;
  apiToken?: string;
  username?: string;
  email?: string | null;
  totpEnabled?: boolean;
  isAdmin?: boolean;
  requires2FA?: boolean;
  challengeToken?: string;
  usedBackupCode?: boolean;
  backupCodesRemaining?: number;
}

export interface TelemetrySnapshot {
  onlineCount: number;
  fps: number;
  tickMs: number;
  pingMs?: number;
}

export interface MinimapEntitySnapshot {
  selfId?: number;
  targetPlayerId?: number;
  selfX: number;
  selfZ: number;
  plane: Plane;
  cameraYawRad: number;
  players: readonly PlayerPublicState[];
  npcs: readonly NpcPublicState[];
  groundItems: readonly GroundItemState[];
  friendNames?: ReadonlySet<string>;
  wildernessLevel?: number;
  multiCombat?: boolean;
  skulled?: boolean;
}

export interface ChatboxPromptRequest {
  title: string;
  subtitle?: string;
  defaultValue?: string;
  numeric?: boolean;
  maxLength?: number;
  onSubmit: (value: string) => void;
  onCancel?: () => void;
}

export interface ClueScrollViewState {
  title?: string;
  kind: 'riddle' | 'anagram' | 'charlie' | 'hot_cold' | 'emote' | 'map';
  text: string;
  hintLocation?: string;
  mapLandmark?: 'champions_guild' | 'varrock_east_mine' | 'wizards_tower' | 'falador_stones' | 'lumbridge_swamp' | 'draynor_wheat';
}

export interface CanoeStationState {
  stationId: 'lumbridge' | 'champions_guild' | 'barbarian_village' | 'edgeville';
  stationName: string;
  woodcuttingLevel: number;
  hasAxe: boolean;
  shapedTier?: 'log' | 'dugout' | 'stable' | 'waka';
}

export interface JewelleryModalState {
  craftingLevel: number;
  hasGoldBar: boolean;
  hasSilverBar: boolean;
  gems: {
    sapphire: number;
    emerald: number;
    ruby: number;
    diamond: number;
  };
  moulds: {
    ring: boolean;
    necklace: boolean;
    bracelet: boolean;
    amulet: boolean;
    tiara: boolean;
    holySymbol: boolean;
  };
}

export interface SailingOverlayState {
  fromName: string;
  toName: string;
  route: 'karamja' | 'port_sarim' | 'crandor' | 'corsair_cove';
  durationMs?: number;
}

export type MakeoverSalonMode = 'tutorial' | 'hairdresser' | 'thessalia' | 'makeover_mage';

export interface GroundMarkerDef {
  x: number;
  z: number;
  plane: Plane;
  color: string;
  label?: string;
}

export interface ShortestPathTile {
  x: number;
  z: number;
  plane: Plane;
}

export interface QuestBeaconTarget {
  x: number;
  z: number;
  plane: Plane;
  label: string;
}

export interface HudCallbacks {
  onSend: (msg: C2SMessage) => void;
  onLogin?: (
    username: string,
    password: string,
    opts?: { totpCode?: string; challengeToken?: string }
  ) => Promise<AuthResponse>;
  onRegister?: (
    username: string,
    password: string,
    skipTutorial?: boolean,
    email?: string
  ) => Promise<AuthResponse>;
  onEnterWorld?: () => void;
  onLogout?: () => void;
  onCompassReset?: () => void;
  onSetCameraYaw?: (yawRad: number) => void;
  onSettingsChange?: (settings: HudSettings) => void;
  onAudioVolumeChange?: (bus: 'music' | 'sfx' | 'ambience', value: number) => void;
  onAudioMuteToggle?: (muted: boolean) => void;
  onMusicTrackSelect?: (trackId: string) => void;
  onMusicAutoToggle?: (auto: boolean) => void;
  onStressBots?: (count: number) => void;
  onActiveUseChange?: (active: ActiveUseTarget | null) => void;
  onMakeoverPreviewChange?: (appearance: PlayerAppearance, yawDeg: number) => void;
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
  onQuestHelperTargetChange?: (target: QuestBeaconTarget | null) => void;
  onSfx?: (sound: string) => void;
}

export interface WelcomeAccountSummary {
  username: string;
  displayName: string;
  combatLevel: number;
  totalLevel: number;
  questPoints: number;
  tutorialStep: number;
  onlineCount: number;
  lastLoginAt: number;
}

export type HudAudioSnapshot = Pick<
  AudioEngineState,
  'muted' | 'musicVolume' | 'sfxVolume' | 'ambienceVolume' | 'currentTrackId' | 'autoMode' | 'unlockedTracks'
>;

export type HudPlayerState = FullPlayerSyncPayload;
export type HudChatEvent = ChatMessageEvent;

/**
 * Strict HTML entity escaper for defense-in-depth against XSS whenever building HTML fragments.
 * Escapes all five HTML-significant characters: & < > " '
 */
export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Crisp inline vector Golden J-Mod Crown icon for Administrator badges in Chatbox,
 * Context Menus, Hover Tooltips, and Admin Panel headers (zero external image requests).
 */
export const GOLD_CROWN_SVG =
  '<svg class="osrs-gold-crown" viewBox="0 0 14 11" width="13" height="10" aria-label="Admin" role="img">' +
  '<path d="M1 9.5L0.5 2.5L4 5.5L7 1L10 5.5L13.5 2.5L13 9.5Z" fill="#FFD43B" stroke="#181004" stroke-width="1.15" stroke-linejoin="round"/>' +
  '<rect x="1.6" y="7.9" width="10.8" height="1.6" fill="#C98A0C"/>' +
  '<circle cx="7" cy="6.1" r="1.0" fill="#E52828"/>' +
  '<circle cx="3.8" cy="6.7" r="0.75" fill="#2CA0FF"/>' +
  '<circle cx="10.2" cy="6.7" r="0.75" fill="#2CA0FF"/>' +
  '</svg>';

export const GLOBE_SVG =
  '<svg class="osrs-globe-svg" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">' +
  '<circle cx="8" cy="8" r="6.2" fill="none" stroke="#FFD848" stroke-width="1.25"/>' +
  '<ellipse cx="8" cy="8" rx="3.1" ry="6.2" fill="none" stroke="#FFD848" stroke-width="1.05"/>' +
  '<line x1="2" y1="8" x2="14" y2="8" stroke="#FFD848" stroke-width="1.05"/>' +
  '<path d="M3.2 4.8h9.6M3.2 11.2h9.6" stroke="#FFD848" stroke-width="0.9"/>' +
  '</svg>';

export const EYE_OFF_SPECTATOR_SVG =
  '<svg class="osrs-spectator-svg" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">' +
  '<path d="M1.6 8C3.3 4.8 5.5 3.5 8 3.5s4.7 1.3 6.4 4.5c-1.7 3.2-3.9 4.5-6.4 4.5S3.3 11.2 1.6 8z" fill="none" stroke="#66EEFF" stroke-width="1.35"/>' +
  '<circle cx="8" cy="8" r="1.8" fill="#66EEFF"/>' +
  '<line x1="2.4" y1="2.4" x2="13.6" y2="13.6" stroke="#FFD848" stroke-width="1.6" stroke-linecap="round"/>' +
  '</svg>';

export const LOCK_SVG =
  '<svg class="osrs-lock-svg" viewBox="0 0 14 14" width="12" height="12" aria-hidden="true">' +
  '<path d="M4.2 6.2V4.4a2.8 2.8 0 0 1 5.6 0v1.8" fill="none" stroke="#E6D8B5" stroke-width="1.4" stroke-linecap="round"/>' +
  '<rect x="2.8" y="6.2" width="8.4" height="6.2" rx="1" fill="#C8962E" stroke="#181209" stroke-width="1.1"/>' +
  '<circle cx="7" cy="9.2" r="1" fill="#181209"/>' +
  '</svg>';

/**
 * Reusable compact EN | PT | ES language switcher pill bar (custom SVG globe, ZERO emojis).
 * Returns `{ el, destroy }` so persistent mounts (like LoginScreen) can cleanly unsubscribe.
 */
export function createLangSwitcher(opts?: {
  compact?: boolean;
  onSfx?: (sound: string) => void;
}): { el: HTMLDivElement; destroy: () => void } {
  const wrap = document.createElement('div');
  wrap.className = `osrs-lang-switcher${opts?.compact ? ' compact' : ''}`;
  wrap.dataset.langSwitcher = 'true';
  wrap.setAttribute('role', 'group');
  wrap.setAttribute('aria-label', t('lang.switchAria'));

  const globeWrap = document.createElement('span');
  globeWrap.className = 'osrs-lang-globe';
  globeWrap.innerHTML = GLOBE_SVG;
  wrap.appendChild(globeWrap);

  const btns = new Map<string, HTMLButtonElement>();
  for (const meta of SUPPORTED_LANGS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.langBtn = meta.code;
    btn.className = `osrs-stone-btn osrs-lang-btn${getLang() === meta.code ? ' active' : ''}`;
    btn.textContent = meta.shortLabel;
    btn.title = meta.nativeName;
    btn.setAttribute('aria-pressed', String(getLang() === meta.code));
    btn.addEventListener('click', () => {
      opts?.onSfx?.('ui_click');
      setLang(meta.code);
    });
    btns.set(meta.code, btn);
    wrap.appendChild(btn);
  }

  const sync = () => {
    const cur = getLang();
    wrap.setAttribute('aria-label', t('lang.switchAria'));
    for (const [code, btn] of btns) {
      const on = code === cur;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', String(on));
    }
  };

  const unsub = onLangChange(sync);
  return { el: wrap, destroy: unsub };
}
