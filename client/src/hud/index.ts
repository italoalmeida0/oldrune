// Barrel export for Open OldRune Classic HUD System

export { HudManager } from './HudManager.js';
export { AccountSecurityModal } from './AccountSecurityModal.js';
export type { AccountSecurityCallbacks, SecuritySubTab } from './AccountSecurityModal.js';
export { AdminPanelModal } from './AdminPanelModal.js';
export type { AdminPanelCallbacks, AdminPanelTab } from './AdminPanelModal.js';
export { generateQrMatrix, renderQrSvg } from './qrCode.js';
export {
  spriteAtlas,
  formatOsrsStack,
  getCombatLevelColor,
  formatGp,
  parseOsrsNumericInput,
  drawMapFacilityIcon,
} from './spriteAtlas.js';
export { LoginScreen } from './LoginScreen.js';
export { MakeoverModal } from './MakeoverModal.js';
export { MinimapHud } from './MinimapHud.js';
export { ControlPanel } from './ControlPanel.js';
export { ChatboxHud } from './ChatboxHud.js';
export { ContextMenu } from './ContextMenu.js';
export { ModalsHud } from './ModalsHud.js';
export { WorldMapModal } from './WorldMapModal.js';
export {
  UI_MODE_STORAGE_KEY,
  detectDefaultUiMode,
  isAutoDetectedMobile,
  getPersistedUiMode,
  getUiMode,
  isMobileMode,
  setUiMode,
  onUiModeChange,
  isTapToDropEnabled,
  setTapToDropEnabled,
  isSingleTapMenuEnabled,
  setSingleTapMenuEnabled,
  onMobileTogglesChange,
  attachTouchLongPress,
} from './uiMode.js';
export type { UiMode, MobileQuickToggles } from './uiMode.js';

export type {
  ActiveUseTarget,
  AuthResponse,
  ContextMenuOption,
  ContextTargetKind,
  GraphicsQuality,
  GroundMarkerDef,
  HoverTargetInfo,
  HudAudioSnapshot,
  HudCallbacks,
  HudChatEvent,
  HudPlayerState,
  HudSettings,
  MinimapEntitySnapshot,
  QuestBeaconTarget,
  ScreenMode,
  ShortestPathTile,
  SpectatorHudState,
  TelemetrySnapshot,
  UiScale,
  WelcomeAccountSummary,
} from './hudTypes.js';
export {
  DEFAULT_HUD_SETTINGS,
  EYE_OFF_SPECTATOR_SVG,
  GLOBE_SVG,
  GOLD_CROWN_SVG,
  createLangSwitcher,
} from './hudTypes.js';
