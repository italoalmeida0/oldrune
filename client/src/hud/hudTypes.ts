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
