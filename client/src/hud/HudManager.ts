// Unified Classic HUD Manager Facade for Open OldRune

import '../styles/osrs2007.css';

import {
  BankTabState,
  FullPlayerSyncPayload,
  getWildernessLevel,
  GravestoneSummary,
  GroundItemState,
  HintArrowState,
  HitsplatKind,
  HudTabId,
  NpcPublicState,
  Plane,
  PlayerAppearance,
  PlayerPublicState,
  S2CMessage,
  TickFrame,
  TUTORIAL_SPAWN,
  XpDropEvent,
} from '../../../shared/index.js';
import { getItem } from '../../../shared/items.js';
import { totalXp } from '../../../shared/skills.js';
import { getZoneAt, WorldMapData } from '../../../shared/worldMap.js';
import { audioEngine } from '../audio/index.js';
import { getLang, onLangChange, t, tDialogue, tSkill } from '../i18n/index.js';
import { renderUiIcon } from '../shared/customSvgIcons.js';
import { AccountSecurityModal } from './AccountSecurityModal.js';
import { AdminPanelModal, type ServerBonusEvent } from './AdminPanelModal.js';
import { ChatboxHud } from './ChatboxHud.js';
import { ContextMenu } from './ContextMenu.js';
import { ControlPanel } from './ControlPanel.js';
import { formatGravestoneTimer } from './F2pModalsExtra.js';
import { RuneLitePlugins } from './RuneLitePlugins.js';
import {
  ActiveUseTarget,
  AuthResponse,
  ContextMenuOption,
  DEFAULT_HUD_SETTINGS,
  escapeHtml,
  HoverTargetInfo,
  HudAudioSnapshot,
  HudCallbacks,
  HudChatEvent,
  HudSettings,
  ShortestPathTile,
  SpectatorHudState,
  TelemetrySnapshot,
  WelcomeAccountSummary,
} from './hudTypes.js';
import { LoginScreen } from './LoginScreen.js';
import { MakeoverModal } from './MakeoverModal.js';
import { MinimapHud } from './MinimapHud.js';
import { ModalsHud } from './ModalsHud.js';
import { spriteAtlas } from './spriteAtlas.js';
import { getUiMode, isMobileMode, onUiModeChange, setUiMode, type UiMode } from './uiMode.js';
import { WorldMapModal } from './WorldMapModal.js';
import { renderHudIcon } from '../shared/hudSvgIcons.js';

const SETTINGS_STORAGE_KEY = 'open_oldrune_hud_settings_v1';
const LEGACY_SETTINGS_STORAGE_KEY = 'gielinor2007_hud_settings_v1';

function loadPersistedSettings(): HudSettings {
  try {
    const raw =
      window.localStorage.getItem(SETTINGS_STORAGE_KEY) ||
      window.localStorage.getItem(LEGACY_SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_HUD_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<HudSettings>;
    return {
      ...DEFAULT_HUD_SETTINGS,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_HUD_SETTINGS };
  }
}

function savePersistedSettings(s: HudSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(s));
  } catch {
    // ignore storage quota errors
  }
}

async function defaultPostAuth(
  endpoint: '/api/login' | '/api/register',
  username: string,
  password: string,
  opts?: { skipTutorial?: boolean; email?: string; totpCode?: string; challengeToken?: string }
): Promise<AuthResponse> {
  let payload: Record<string, unknown>;
  if (endpoint === '/api/register') {
    payload = {
      username,
      password,
      ...(opts?.email ? { email: opts.email } : {}),
      ...(opts?.skipTutorial ? { skipTutorial: true } : {}),
    };
  } else if (opts?.challengeToken && opts?.totpCode) {
    payload = {
      challengeToken: opts.challengeToken,
      totpCode: opts.totpCode,
    };
  } else {
    payload = {
      username,
      password,
      ...(opts?.totpCode ? { totpCode: opts.totpCode } : {}),
    };
  }
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as AuthResponse;
  if (data.requires2FA && data.challengeToken) {
    return {
      ok: false,
      requires2FA: true,
      challengeToken: data.challengeToken,
      username: data.username ?? username,
      message: data.message,
    };
  }
  if (!res.ok || data.ok === false) {
    return { ok: false, error: data.error || data.message || `Request failed (${res.status})` };
  }
  return {
    ok: true,
    token: data.token,
    apiToken: data.apiToken,
    username: data.username ?? username,
    email: data.email,
    totpEnabled: data.totpEnabled,
    isAdmin: data.isAdmin,
    usedBackupCode: data.usedBackupCode,
    backupCodesRemaining: data.backupCodesRemaining,
  };
}

export class HudManager {
  readonly root: HTMLElement;
  readonly shell: HTMLDivElement;
  readonly fixedFrame: HTMLDivElement;

  readonly loginScreen: LoginScreen;
  readonly makeoverModal: MakeoverModal;
  readonly minimap: MinimapHud;
  readonly controlPanel: ControlPanel;
  readonly chatbox: ChatboxHud;
  readonly contextMenu: ContextMenu;
  readonly modals: ModalsHud;
  readonly worldMap: WorldMapModal;
  readonly accountSecurity: AccountSecurityModal;
  readonly adminPanel: AdminPanelModal;
  readonly plugins: RuneLitePlugins;

  private readonly modalStage: HTMLDivElement;
  private readonly minimapAnchor: HTMLDivElement;
  private readonly sidePanelAnchor: HTMLDivElement;
  private readonly chatboxAnchor: HTMLDivElement;
  private readonly worldPrepPill: HTMLDivElement;
  private readonly worldPrepTextEl: HTMLSpanElement;
  private worldPrepKey: 'worldPrep' | 'finishingWorld' | 'custom' | null = null;
  private readonly spectatorBannerEl: HTMLDivElement;
  private readonly frozenBannerEl: HTMLDivElement;
  private readonly serverTitleBannerEl: HTMLDivElement;
  private readonly bonusEventsEl: HTMLDivElement;
  private serverTitleHideTimer: ReturnType<typeof setTimeout> | null = null;
  private bonusEventsTickId: ReturnType<typeof setInterval> | null = null;
  private activeBonusEvents: ServerBonusEvent[] = [];
  private activeGravestone: GravestoneSummary | null = null;
  private gravestoneSyncAtMs = 0;
  private deathOfficeCount = 0;
  private isFrozen = false;

  private settings: HudSettings;
  private playerState: FullPlayerSyncPayload | null = null;
  private authToken: string | null = null;
  private selfIsAdmin = false;
  private inWorld = false;
  private debugTutorialRawModeOverride: boolean | null = null;
  private spectatorState: SpectatorHudState = {
    spectator: false,
    flyY: 0,
    flySpeed: 2,
    plane: 0,
  };
  private modalOpenOrigin: { x: number; z: number; plane: Plane } | null = null;
  private prevPos: { x: number; z: number; plane: Plane } | null = null;
  private wasInCombat = false;
  private cachedFriendNames = new Set<string>();
  private cachedIgnoreNames = new Set<string>();
  private lastSectorPlayers: readonly PlayerPublicState[] = [];
  private lastSectorNpcs: readonly NpcPublicState[] = [];
  private lastSectorGround: readonly GroundItemState[] = [];
  private poisonedUntilMs = 0;
  private resizeHandler: () => void;
  private unsubUiMode: () => void;
  private unsubLang: () => void;

  constructor(rootElement: HTMLElement, private readonly cb: HudCallbacks) {
    this.root = rootElement;
    this.root.classList.add('osrs-hud-root');
    this.root.innerHTML = '';

    // Initialize Desktop / Mobile UI mode immediately (applies body.osrs-mobile-mode + data-ui-mode)
    getUiMode();

    spriteAtlas.load();
    this.settings = loadPersistedSettings();

    // Main in-game HUD shell (hidden until "Click Here to Play" is pressed)
    this.shell = document.createElement('div');
    this.shell.className = 'osrs-hud-shell hidden';

    // Fixed frame wrapper (acts as 765x503 centered canvas in Fixed mode, transparent full-size in Resizable mode)
    this.fixedFrame = document.createElement('div');
    this.fixedFrame.className = 'osrs-fixed-frame';

    const fixedBezel = document.createElement('div');
    fixedBezel.className = 'osrs-fixed-viewport-bezel';
    this.fixedFrame.appendChild(fixedBezel);

    this.modalStage = document.createElement('div');
    this.modalStage.className = 'osrs-modal-stage';
    this.fixedFrame.appendChild(this.modalStage);

    this.minimapAnchor = document.createElement('div');
    this.minimapAnchor.className = 'osrs-minimap-anchor';
    this.fixedFrame.appendChild(this.minimapAnchor);

    this.sidePanelAnchor = document.createElement('div');
    this.sidePanelAnchor.className = 'osrs-sidepanel-anchor';
    this.fixedFrame.appendChild(this.sidePanelAnchor);

    this.chatboxAnchor = document.createElement('div');
    this.chatboxAnchor.className = 'osrs-chatbox-anchor';
    this.fixedFrame.appendChild(this.chatboxAnchor);

    // Floating Top-Center Admin Spectator HUD Pill (strictly visible when spectator === true)
    this.spectatorBannerEl = document.createElement('div');
    this.spectatorBannerEl.className = 'osrs-spectator-banner hidden';
    this.spectatorBannerEl.dataset.spectatorBanner = 'true';
    this.spectatorBannerEl.setAttribute('role', 'status');
    this.fixedFrame.appendChild(this.spectatorBannerEl);

    // Live Non-Intrusive Timed Server Bonus Events HUD Pill (2x XP / 2x Drops / 2x GP countdown!)
    this.bonusEventsEl = document.createElement('div');
    this.bonusEventsEl.className = 'osrs-bonus-events-bar hidden';
    this.bonusEventsEl.dataset.bonusEventsBar = 'true';
    this.fixedFrame.appendChild(this.bonusEventsEl);

    // Crisp Cyan [FROZEN] Victim HUD Pill (when frozen by an administrator!)
    this.frozenBannerEl = document.createElement('div');
    this.frozenBannerEl.className = 'osrs-frozen-banner hidden';
    this.frozenBannerEl.dataset.frozenBanner = 'true';
    this.frozenBannerEl.setAttribute('role', 'status');
    this.fixedFrame.appendChild(this.frozenBannerEl);

    // Gilded Spigot /title Server Broadcast Banner (auto-fades after 6s, click to dismiss)
    this.serverTitleBannerEl = document.createElement('div');
    this.serverTitleBannerEl.className = 'osrs-server-title-banner hidden';
    this.serverTitleBannerEl.dataset.serverTitleBanner = 'true';
    this.serverTitleBannerEl.addEventListener('click', () => this.hideServerTitleBanner());
    this.fixedFrame.appendChild(this.serverTitleBannerEl);

    this.shell.appendChild(this.fixedFrame);
    this.root.appendChild(this.shell);

    // Subtle non-blocking background world-preparation status pill (shown on login screen while worker builds)
    this.worldPrepPill = document.createElement('div');
    this.worldPrepPill.className = 'osrs-world-prep-pill hidden';
    this.worldPrepPill.setAttribute('role', 'status');
    this.worldPrepPill.setAttribute('aria-live', 'polite');
    const prepSpinner = document.createElement('span');
    prepSpinner.className = 'osrs-world-prep-gem';
    this.worldPrepTextEl = document.createElement('span');
    this.worldPrepTextEl.textContent = t('login.worldPrep');
    this.worldPrepPill.appendChild(prepSpinner);
    this.worldPrepPill.appendChild(this.worldPrepTextEl);
    this.root.appendChild(this.worldPrepPill);

    // 1. Top-Left Hover Tooltip & Right-Click "Choose Option" Context Menu
    this.contextMenu = new ContextMenu(this.fixedFrame, this.root);

    // 2. Minimap, Compass, 4 Curved Orbs, XP Drops & World Map Globe
    this.minimap = new MinimapHud(this.minimapAnchor, this.fixedFrame, {
      onWalkTile: (x, z) => {
        if (this.modals.isStationaryWorldModalOpen()) {
          this.modalOpenOrigin = null;
          this.modals.closeModal(true);
        }
        this.cb.onSend({ t: 'walk', x, z });
      },
      onCompassReset: () => this.cb.onCompassReset?.(),
      onSetCameraYaw: (yawRad) => this.cb.onSetCameraYaw?.(yawRad),
      onToggleQuickPrayers: () => this.cb.onSend({ t: 'toggle_quick_prayers' }),
      onOpenQuickPrayerSetup: () => this.controlPanel.openQuickPrayerSetup(),
      onToggleRun: () => this.cb.onSend({ t: 'toggle_run' }),
      onToggleSpec: () => this.cb.onSend({ t: 'toggle_special' }),
      onCurePoison: () => {
        const inv = this.playerState?.inventory ?? [];
        const slot = inv.findIndex((it) => it && !it.noted && it.itemId.toLowerCase().includes('antipoison'));
        if (slot >= 0) {
          this.poisonedUntilMs = 0;
          this.plugins.setPoisonedUntil(0);
          this.cb.onSend({ t: 'inv_use', slot, action: 'Drink' });
        } else {
          const lang = getLang();
          this.chatbox.pushMessage({
            channel: 'game',
            text:
              lang === 'pt-BR'
                ? 'Você não tem uma poção antiveneno na mochila para curar o veneno.'
                : lang === 'es'
                  ? 'No tienes una poción antiveneno en tu inventario para curar el veneno.'
                  : 'You have no antipoison potion in your inventory to cure your poison.',
            ts: Date.now(),
          });
        }
      },
      onOpenWorldMap: () => this.openWorldMap(),
      onOpenAdminPanel: () => this.openAdminPanel(),
      onOpenContextMenu: (x, y, opts) => this.contextMenu.open(x, y, opts),
      onHoverChange: (hover) => this.setHoverTarget(hover),
      onSfx: (s) => this.cb.onSfx?.(s),
    });

    // 3. Classic Parchment Chatbox, NPC Dialogue, Make-X, Stair Chooser, Prompts & Level-Up
    this.chatbox = new ChatboxHud(this.chatboxAnchor, {
      onSend: (msg) => this.cb.onSend(msg),
      onOpenReportAbuse: () => this.modals.openReportAbuse(),
      onOpenContextMenu: (x, y, opts) => this.contextMenu.open(x, y, opts),
      onSfx: (s) => this.cb.onSfx?.(s),
    });

    // 4. Full Classic MMO Modals (Bank, 2-Screen Trade, GE, Smithing, Shop, Tanning, Guides + F2P Extras!)
    this.modals = new ModalsHud(this.modalStage, {
      onSend: (msg) => this.cb.onSend(msg),
      onOpenContextMenu: (x, y, opts) => this.contextMenu.open(x, y, opts),
      onRequestChatPrompt: (req) => this.chatbox.openPrompt(req),
      onLocalChat: (text) =>
        this.chatbox.pushMessage({ channel: 'game', text, ts: Date.now() }),
      onExamineItem: (itemId, qty) => this.plugins.emitItemExamine(itemId, qty),
      onSfx: (s) => this.cb.onSfx?.(s),
    });

    // 7d. Built-In RuneLite Plugin Hub & Live In-Game Overlays (14 toggleable plugins — 1:1 Parity!)
    this.plugins = new RuneLitePlugins(this.fixedFrame, this.modalStage, {
      onSfx: (s) => this.cb.onSfx?.(s),
      onLocalChat: (text) =>
        this.chatbox.pushMessage({ channel: 'game', text, ts: Date.now() }),
      onGroundMarkersChange: (markers, opts) => {
        this.minimap.setGroundMarkers(opts.showMinimap ? markers : []);
        this.cb.onGroundMarkersChange?.(markers, opts);
      },
      onComputeShortestPath: (from, to, opts) =>
        this.cb.onComputeShortestPath?.(from, to, opts) ?? [],
      onSetShortestPath: (tiles, opts) => {
        this.minimap.setShortestPath(opts.showMinimap ? tiles : null, opts.color);
        this.worldMap.setShortestPath(opts.showWorldMap ? tiles : null, opts.color);
        this.cb.onSetShortestPath?.(tiles, opts);
      },
      onQuestHelperTargetChange: (target, opts) => {
        this.minimap.setQuestHelperArrow(opts.showArrows ? target : null);
        this.worldMap.setQuestHelperTarget(opts.showWorldMap ? target : null);
        this.cb.onQuestHelperTargetChange?.(opts.showArrows ? target : null);
      },
      onQuestDialogueHintsChange: (hints) => {
        this.chatbox.setQuestDialogueHints(hints);
      },
      onQuestHighlightItemsChange: (itemIds) => {
        this.controlPanel.setQuestHighlightItemIds(itemIds);
      },
    });

    // 5. All 14 Classic Stone Tabs Control Panel
    this.controlPanel = new ControlPanel(this.sidePanelAnchor, this.settings, {
      onSend: (msg) => this.cb.onSend(msg),
      onLogout: () => {
        this.cb.onSend({ t: 'logout' });
        this.cb.onLogout?.();
      },
      onOpenSkillGuide: (skillId) => this.modals.openSkillGuide(skillId),
      onOpenQuestJournal: (questId) => this.modals.openQuestJournal(questId),
      onOpenEquipmentStats: () =>
        this.modals.openEquipmentStats(this.playerState?.equipment ?? {}),
      onOpenPriceChecker: () => this.modals.openPriceChecker(),
      onOpenItemsKeptOnDeath: () =>
        this.modals.openItemsKeptOnDeath({
          skulled: !!this.playerState?.skulled,
          protectItem: !!this.playerState?.activePrayers.includes('protect_item'),
          wildernessLevel: getWildernessLevel(
            Math.round(this.playerState?.x ?? 0),
            Math.round(this.playerState?.z ?? 0),
            this.playerState?.plane ?? 0
          ),
        }),
      onOpenAccountSecurity: () => this.openAccountSecurity(),
      onOpenAdminPanel: () => this.openAdminPanel(),
      onOpenPluginsHub: () => this.openPluginsHub(),
      onOpenSkillCalculator: (skillId) => this.plugins.openSkillCalculator(skillId),
      onOpenQuestHelper: (questId) => this.plugins.openQuestHelper(questId),
      onExamineItem: (itemId, qty) => this.plugins.emitItemExamine(itemId, qty),
      onOpenContextMenu: (x, y, opts) => this.contextMenu.open(x, y, opts),
      onHoverChange: (hover) => this.setHoverTarget(hover),
      onRequestChatPrompt: (req) => this.chatbox.openPrompt(req),
      onGameMessage: (text) =>
        this.chatbox.pushMessage({ channel: 'game', text, ts: Date.now() }),
      onEscapeClose: () => {
        if (this.chatbox.hasActivePrompt()) {
          this.chatbox.closePrompt(true);
          return true;
        }
        if (this.plugins.isSkillCalcOpen()) {
          this.plugins.closeSkillCalculator();
          return true;
        }
        if (this.plugins.isHubOpen()) {
          this.plugins.closeHub();
          return true;
        }
        if (this.adminPanel.isOpen()) {
          this.adminPanel.close();
          return true;
        }
        if (this.accountSecurity.isOpen()) {
          this.accountSecurity.close();
          return true;
        }
        if (this.worldMap.isOpen()) {
          this.worldMap.close();
          return true;
        }
        if (this.modals.isOpen()) {
          this.modals.closeModal(true);
          return true;
        }
        return false;
      },
      onActiveUseChange: (active) => {
        this.cb.onActiveUseChange?.(active);
        if (active) {
          this.contextMenu.setHoverTarget({
            verb: active.kind === 'item' ? `Use ${active.itemName} ->` : `Cast ${active.spellName} ->`,
            targetKind: active.kind === 'item' ? 'item' : 'scenery',
          });
        } else {
          this.contextMenu.setHoverTarget(null);
        }
      },
      onSettingsChange: (next) => this.applySettings(next),
      onAudioVolumeChange: (bus, value) => {
        if (bus === 'music') this.settings.musicVolume = value;
        else if (bus === 'sfx') this.settings.sfxVolume = value;
        else this.settings.ambienceVolume = value;
        savePersistedSettings(this.settings);
        if (this.cb.onAudioVolumeChange) {
          this.cb.onAudioVolumeChange(bus, value);
        } else {
          audioEngine.setBusVolume(bus, value);
        }
      },
      onAudioMasterVolumeChange: (value) => {
        this.settings.masterVolume = value;
        savePersistedSettings(this.settings);
        if (this.cb.onAudioMasterVolumeChange) {
          this.cb.onAudioMasterVolumeChange(value);
        } else {
          audioEngine.setMasterVolume(value);
        }
      },
      onAudioMuteToggle: (muted) => {
        this.settings.muted = muted;
        this.loginScreen.setMuted(muted);
        savePersistedSettings(this.settings);
        if (this.cb.onAudioMuteToggle) {
          this.cb.onAudioMuteToggle(muted);
        } else {
          audioEngine.setMuted(muted);
        }
      },
      onAudioBusMuteToggle: (bus, muted) => {
        if (bus === 'music') this.settings.musicMuted = muted;
        else if (bus === 'sfx') this.settings.sfxMuted = muted;
        else this.settings.ambienceMuted = muted;
        savePersistedSettings(this.settings);
        if (this.cb.onAudioBusMuteToggle) {
          this.cb.onAudioBusMuteToggle(bus, muted);
        } else {
          audioEngine.setBusMuted(bus, muted);
        }
      },
      onMusicTrackSelect: (trackId) => this.cb.onMusicTrackSelect?.(trackId),
      onMusicAutoToggle: (auto) => this.cb.onMusicAutoToggle?.(auto),
      onStressBots: (count) => {
        if (this.cb.onStressBots) {
          this.cb.onStressBots(count);
        } else {
          this.cb.onSend({ t: 'command', text: `::bots ${count}` });
        }
      },
      onStartPm: (username) => this.chatbox.openPmPrompt(username),
      onInventoryModalInteract: (slot, item, qty) =>
        this.modals.handleInventoryItemClick(slot, item, qty),
      isModalAcceptingInventory: () => this.modals.getInventoryTargetMode(),
      isAnyModalOrOverlayOpen: () =>
        this.modals.isOpen() ||
        this.accountSecurity.isOpen() ||
        this.adminPanel.isOpen() ||
        this.plugins.isOpen() ||
        this.chatbox.hasActiveOverlay() ||
        this.makeoverModal.isOpen() ||
        this.worldMap.isOpen(),
      onSfx: (s) => this.cb.onSfx?.(s),
    });

    // 6. Tutorial Island Character Design & Salon Makeover Modal
    this.makeoverModal = new MakeoverModal(this.modalStage, {
      onAccept: (appearance) => {
        this.cb.onSend({ t: 'makeover_accept', appearance });
      },
      onSalonAccept: (mode, appearance) => {
        this.cb.onSend({ t: 'makeover_salon', mode, appearance });
      },
      onSkipTutorial: () => {
        this.cb.onSend({ t: 'skip_tutorial' });
      },
      onPreviewChange: (appearance, yawDeg) => {
        this.cb.onMakeoverPreviewChange?.(appearance, yawDeg);
      },
      onSfx: (s) => this.cb.onSfx?.(s),
    });

    // 7. Interactive 1024x1024 World Map Modal (with Shortest Path GPS right-click!)
    this.worldMap = new WorldMapModal(this.root, {
      onWalkTile: (x, z) => {
        if (this.modals.isStationaryWorldModalOpen()) {
          this.modalOpenOrigin = null;
          this.modals.closeModal(true);
        }
        this.minimap.setWalkFlag(x, z, this.playerState?.plane ?? 0);
        this.cb.onSend({ t: 'walk', x, z });
      },
      onOpenContextMenu: (x, y, opts) => this.contextMenu.open(x, y, opts),
      onSetShortestPath: (x, z, plane, label) => {
        this.plugins.setShortestPathTo(x, z, plane, label);
      },
      onClearShortestPath: () => {
        this.plugins.clearShortestPath();
      },
      onSfx: (s) => this.cb.onSfx?.(s),
    });

    // 7b. Account Security Modal (Email, Password & RFC 6238 TOTP 2FA)
    this.accountSecurity = new AccountSecurityModal(this.modalStage, {
      getAuthToken: () => this.authToken,
      onTokenRotated: (apiToken) => {
        this.authToken = apiToken;
      },
      onLocalChat: (text) =>
        this.chatbox.pushMessage({ channel: 'game', text, ts: Date.now() }),
      onSfx: (s) => this.cb.onSfx?.(s),
    });

    // 7c. Admin Panel Modal (visible strictly when server grants isAdmin === true)
    this.adminPanel = new AdminPanelModal(this.modalStage, {
      getAuthToken: () => this.authToken,
      getSelfUsername: () => this.playerState?.username ?? '',
      onStressBots: (count) => {
        if (this.cb.onStressBots) {
          this.cb.onStressBots(count);
        } else {
          this.cb.onSend({ t: 'command', text: `::bots ${count}` });
        }
      },
      onLocalChat: (text) =>
        this.chatbox.pushMessage({ channel: 'game', text, ts: Date.now() }),
      onSfx: (s) => this.cb.onSfx?.(s),
    });

    // 8. Classic Flaming-Pillar Login & Welcome Screen
    this.loginScreen = new LoginScreen(this.root, {
      onLogin: async (u, p, opts) => {
        const res = this.cb.onLogin
          ? await this.cb.onLogin(u, p, opts)
          : await defaultPostAuth('/api/login', u, p, opts);
        if (res.ok) {
          const tok = res.apiToken ?? res.token;
          if (tok) this.setAuthToken(tok);
          if (res.isAdmin !== undefined) this.setIsAdmin(res.isAdmin);
        }
        return res;
      },
      onRegister: async (u, p, skipTutorial, email) => {
        const res = this.cb.onRegister
          ? await this.cb.onRegister(u, p, skipTutorial, email)
          : await defaultPostAuth('/api/register', u, p, { skipTutorial, email });
        if (res.ok) {
          const tok = res.apiToken ?? res.token;
          if (tok) this.setAuthToken(tok);
          if (res.isAdmin !== undefined) this.setIsAdmin(res.isAdmin);
        }
        return res;
      },
      onEnterWorld: () => {
        this.enterWorld();
        this.cb.onEnterWorld?.();
      },
      onToggleMute: () => {
        const next = !this.settings.muted;
        this.settings.muted = next;
        this.loginScreen.setMuted(next);
        this.controlPanel.setAudioSnapshot({ muted: next });
        savePersistedSettings(this.settings);
        this.cb.onAudioMuteToggle?.(next);
      },
      onSfx: (s) => this.cb.onSfx?.(s),
    });

    this.loginScreen.setMuted(this.settings.muted);
    // Sync initial master + per-bus audio snapshot directly from AudioEngine
    const initAudio = audioEngine.getState();
    this.controlPanel.setAudioSnapshot({
      muted: initAudio.muted,
      masterVolume: initAudio.masterVolume,
      musicVolume: initAudio.musicVolume,
      sfxVolume: initAudio.sfxVolume,
      ambienceVolume: initAudio.ambienceVolume,
      musicMuted: initAudio.musicMuted,
      sfxMuted: initAudio.sfxMuted,
      ambienceMuted: initAudio.ambienceMuted,
      currentTrackId: initAudio.currentTrackId,
      autoMode: initAudio.autoMode,
      unlockedTracks: initAudio.unlockedTracks,
    });
    this.resizeHandler = () => this.applyLayoutMode();
    window.addEventListener('resize', this.resizeHandler);
    this.unsubUiMode = onUiModeChange((mode) => {
      if (mode === 'mobile') {
        this.controlPanel.setCollapsed(true);
        this.chatbox.setMobileExpanded(false);
      } else {
        this.controlPanel.setCollapsed(false);
        this.chatbox.setMobileExpanded(false);
      }
      this.applyLayoutMode();
      window.dispatchEvent(new Event('resize'));
    });
    this.unsubLang = onLangChange(() => {
      if (this.worldPrepKey === 'worldPrep') {
        this.worldPrepTextEl.textContent = t('login.worldPrep');
      } else if (this.worldPrepKey === 'finishingWorld') {
        this.worldPrepTextEl.textContent = t('login.finishingWorld');
      }
      if (this.spectatorState.spectator) {
        this.renderSpectatorBanner();
      }
      if (this.activeBonusEvents.length > 0 || this.activeGravestone || this.deathOfficeCount > 0) {
        this.renderBonusEventsBar();
      }
      if (this.isFrozen) {
        this.renderFrozenBanner();
      }
      if (this.lastServerTitleBanner && !this.serverTitleBannerEl.classList.contains('hidden')) {
        this.renderServerTitleBannerHtml(
          this.lastServerTitleBanner.title,
          this.lastServerTitleBanner.subtitle
        );
      }
    });
    if (isMobileMode()) {
      this.controlPanel.setCollapsed(true);
      this.chatbox.setMobileExpanded(false);
    }
    this.applySettings(this.settings, false);
    this.syncPluginUiVisibility(this.plugins.getEffectiveSettings());
    this.plugins.onChange((eff) => {
      this.syncPluginUiVisibility(eff);
    });
  }

  private syncPluginUiVisibility(eff: {
    skillCalculator: boolean;
    questHelper: boolean;
    questHelperShowArrows: boolean;
    questHelperShowWorldMap: boolean;
    shortestPath: boolean;
    groundMarkers: boolean;
  }): void {
    this.controlPanel.setPluginVisibility({
      skillCalculator: eff.skillCalculator,
      questHelper: eff.questHelper,
    });
    this.worldMap.setShortestPathEnabled(eff.shortestPath);
    if (!eff.shortestPath) {
      this.minimap.setShortestPath(null);
      this.worldMap.setShortestPath(null);
    }
    if (!eff.groundMarkers) {
      this.minimap.setGroundMarkers([]);
    }
    if (!eff.questHelper) {
      this.minimap.setQuestHelperTarget(null);
      this.worldMap.setQuestHelperTarget(null);
      this.chatbox.setQuestDialogueHints(null);
      this.controlPanel.setQuestHighlightItemIds(null);
    } else {
      if (!eff.questHelperShowArrows) this.minimap.setQuestHelperTarget(null);
      if (!eff.questHelperShowWorldMap) this.worldMap.setQuestHelperTarget(null);
    }
  }

  getUiMode(): UiMode {
    return getUiMode();
  }

  setUiMode(mode: UiMode, persist = true): UiMode {
    return setUiMode(mode, persist);
  }

  // =========================================================================
  // LAYOUT MODES: Classic Fixed Mode (765x503) & Resizable Classic Mode
  // =========================================================================
  getSettings(): HudSettings {
    return { ...this.settings };
  }

  applySettings(patch: Partial<HudSettings>, notify = true): void {
    const prevMode = this.settings.screenMode;
    this.settings = { ...this.settings, ...patch };
    savePersistedSettings(this.settings);

    document.documentElement.style.setProperty('--osrs-ui-scale', `${this.settings.uiScale}`);
    this.chatbox.setTranslucent(
      this.settings.translucentChatbox && this.settings.screenMode === 'resizable'
    );
    this.chatbox.setSplitPrivateChat(this.settings.splitPrivateChat);
    this.minimap.setShowPerformanceStats(this.settings.showPerformanceStats);
    this.controlPanel.setSettings(this.settings);
    this.applyLayoutMode();

    if (prevMode !== this.settings.screenMode) {
      window.dispatchEvent(new Event('resize'));
    }

    if (notify) {
      this.cb.onSettingsChange?.({ ...this.settings });
    }
  }

  private applyLayoutMode(): void {
    const viewport = document.getElementById('game-viewport');
    const canvas = document.getElementById('game-canvas');
    const mobile = isMobileMode();
    const isFixed = !mobile && this.settings.screenMode === 'fixed';

    this.shell.classList.toggle('mode-mobile', mobile);
    this.shell.classList.toggle('mode-fixed', isFixed);
    this.shell.classList.toggle('mode-resizable', !isFixed);
    viewport?.classList.toggle('osrs-fixed-mode', isFixed);

    if (isFixed) {
      const scaleX = window.innerWidth / 765;
      const scaleY = window.innerHeight / 503;
      const scale = Math.max(0.6, Math.min(scaleX, scaleY));
      this.fixedFrame.style.width = '765px';
      this.fixedFrame.style.height = '503px';
      this.fixedFrame.style.transform = `scale(${scale.toFixed(4)})`;

      if (canvas && this.inWorld) {
        const frameW = 765 * scale;
        const frameH = 503 * scale;
        const left = (window.innerWidth - frameW) / 2 + 4 * scale;
        const top = (window.innerHeight - frameH) / 2 + 4 * scale;
        canvas.style.inset = 'auto';
        canvas.style.left = `${Math.round(left)}px`;
        canvas.style.top = `${Math.round(top)}px`;
        canvas.style.width = `${Math.round(512 * scale)}px`;
        canvas.style.height = `${Math.round(334 * scale)}px`;
      }
    } else {
      this.fixedFrame.style.width = '100%';
      this.fixedFrame.style.height = '100%';
      this.fixedFrame.style.transform = 'none';

      if (canvas) {
        canvas.style.inset = '0';
        canvas.style.left = '0';
        canvas.style.top = '0';
        canvas.style.width = '100%';
        canvas.style.height = '100%';
      }
    }
  }

  // =========================================================================
  // WORLD MAP & LOGIN / WELCOME / MAKEOVER FLOW
  // =========================================================================
  setWorldMap(map: WorldMapData, prebakedMinimapRgba?: readonly Uint8ClampedArray[]): void {
    this.minimap.setWorldMap(map, prebakedMinimapRgba);
    this.worldMap.setWorldMap(map, prebakedMinimapRgba);
  }

  setWorldPrepStatus(message: string | null): void {
    if (!message) {
      this.worldPrepKey = null;
      this.worldPrepPill.classList.add('hidden');
      return;
    }
    if (message === t('login.worldPrep') || message === t('login.preparingWorld')) {
      this.worldPrepKey = 'worldPrep';
      this.worldPrepTextEl.textContent = t('login.worldPrep');
    } else if (message === t('login.finishingWorld')) {
      this.worldPrepKey = 'finishingWorld';
      this.worldPrepTextEl.textContent = t('login.finishingWorld');
    } else {
      this.worldPrepKey = 'custom';
      this.worldPrepTextEl.textContent = message;
    }
    this.worldPrepPill.classList.remove('hidden');
  }

  private lastServerTitleBanner: { title: string; subtitle: string } | null = null;

  private renderServerTitleBannerHtml(title: string, subtitle: string): void {
    const locTitle = tDialogue(title);
    const locSub = subtitle ? tDialogue(subtitle) : '';
    this.serverTitleBannerEl.innerHTML =
      `<div class="osrs-server-title-hdr">${renderHudIcon('crown', 16, 'osrs-hud-svg')}<span>${escapeHtml(locTitle)}</span></div>` +
      (locSub ? `<div class="osrs-server-title-sub">${escapeHtml(locSub)}</div>` : '');
  }

  showServerTitleBanner(title: string, subtitle = ''): void {
    if (this.serverTitleHideTimer) {
      clearTimeout(this.serverTitleHideTimer);
      this.serverTitleHideTimer = null;
    }
    this.lastServerTitleBanner = { title, subtitle };
    this.renderServerTitleBannerHtml(title, subtitle);
    this.serverTitleBannerEl.classList.remove('hidden', 'fading');
    this.serverTitleHideTimer = setTimeout(() => {
      this.serverTitleBannerEl.classList.add('fading');
      this.serverTitleHideTimer = setTimeout(() => {
        this.hideServerTitleBanner();
      }, 450);
    }, 5600);
  }

  hideServerTitleBanner(): void {
    if (this.serverTitleHideTimer) {
      clearTimeout(this.serverTitleHideTimer);
      this.serverTitleHideTimer = null;
    }
    this.lastServerTitleBanner = null;
    this.serverTitleBannerEl.classList.add('hidden');
    this.serverTitleBannerEl.classList.remove('fading');
  }

  setActiveBonusEvents(events: readonly ServerBonusEvent[]): void {
    const now = Date.now();
    this.activeBonusEvents = events.filter((ev) => ev && (ev.endsAt === 0 || ev.endsAt > now));
    this.adminPanel.setActiveEvents(this.activeBonusEvents);
    this.renderBonusEventsBar();
    this.syncStatusPillsTimer();
  }

  private setGravestoneSyncState(
    gravestone: GravestoneSummary | null,
    deathOfficeCount: number,
    cofferGp: number
  ): void {
    this.activeGravestone = gravestone;
    this.gravestoneSyncAtMs = Date.now();
    this.deathOfficeCount = Math.max(0, Math.floor(deathOfficeCount || 0));
    this.modals.syncGravestone(gravestone);
    this.minimap.setGravestone(gravestone);
    this.worldMap.setGravestone(gravestone);
    this.cb.onGravestoneSync?.(gravestone, this.deathOfficeCount, cofferGp);
    this.renderBonusEventsBar();
    this.syncStatusPillsTimer();
  }

  private syncStatusPillsTimer(): void {
    const needsTick = this.activeBonusEvents.length > 0 || this.activeGravestone !== null;
    if (needsTick && !this.bonusEventsTickId) {
      this.bonusEventsTickId = setInterval(() => this.renderBonusEventsBar(), 1000);
    } else if (!needsTick && this.bonusEventsTickId) {
      clearInterval(this.bonusEventsTickId);
      this.bonusEventsTickId = null;
    }
  }

  private renderBonusEventsBar(): void {
    const now = Date.now();
    const live = this.activeBonusEvents.filter((ev) => ev.endsAt === 0 || ev.endsAt > now);
    if (live.length !== this.activeBonusEvents.length) {
      this.activeBonusEvents = live;
      this.adminPanel.setActiveEvents(live);
    }
    const hasGrave = this.activeGravestone !== null;
    const hasOffice = this.deathOfficeCount > 0;
    if (!this.inWorld || (live.length === 0 && !hasGrave && !hasOffice)) {
      this.bonusEventsEl.classList.add('hidden');
      this.bonusEventsEl.innerHTML = '';
      this.syncStatusPillsTimer();
      return;
    }
    const lang = getLang();
    const pills: string[] = [];

    if (this.activeGravestone) {
      const g = this.activeGravestone;
      const elapsed = Math.floor((now - this.gravestoneSyncAtMs) / 1000);
      const remSec = Math.max(0, g.remainingSeconds - elapsed);
      const urgent = remSec <= 180;
      pills.push(
        `<button type="button" class="osrs-bonus-pill osrs-gravestone-pill${urgent ? ' urgent' : ''}" data-gravestone-pill="true" title="${escapeHtml(t('death.gravestonePillClick'))}">` +
          `${renderUiIcon('gravestone', 13)}` +
          `<span>${escapeHtml(formatGravestoneTimer(remSec))} · ${escapeHtml(g.regionName)}</span>` +
          `</button>`
      );
    }
    if (this.deathOfficeCount > 0) {
      pills.push(
        `<button type="button" class="osrs-bonus-pill osrs-gravestone-pill" data-death-office-pill="true" title="${escapeHtml(t('death.deathsDomain'))} — Lumbridge Graveyard">` +
          `${renderUiIcon('reaper', 13)}` +
          `<span>${escapeHtml(t('death.officeCountBadge', { count: this.deathOfficeCount }))}</span>` +
          `</button>`
      );
    }

    for (const ev of live) {
      const kindIcon =
        ev.kind === 'drop_rate'
          ? renderHudIcon('lootBag', 12, 'osrs-hud-svg')
          : ev.kind === 'gold_boost'
            ? renderHudIcon('priceCheck', 12, 'osrs-hud-svg')
            : renderHudIcon('questStar', 12, 'osrs-hud-svg');
      const kindLabel =
        ev.kind === 'xp_boost'
          ? ev.skill && ev.skill !== 'all'
            ? `${tSkill(ev.skill) || ev.skill} XP`
            : 'XP'
          : ev.kind === 'drop_rate'
            ? lang === 'pt-BR'
              ? 'Drops'
              : lang === 'es'
                ? 'Botín'
                : 'Drops'
            : lang === 'pt-BR'
              ? 'Ouro'
              : lang === 'es'
                ? 'Oro'
                : 'GP';
      let remStr = '';
      if (ev.endsAt > 0) {
        const sec = Math.max(0, Math.ceil((ev.endsAt - now) / 1000));
        const h = Math.floor(sec / 3600);
        const m = Math.floor((sec % 3600) / 60);
        const s = sec % 60;
        const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
        remStr = h > 0 ? ` · ${h}:${pad(m)}:${pad(s)}` : ` · ${pad(m)}:${pad(s)}`;
      }
      const cls = `osrs-bonus-pill kind-${ev.kind}`;
      pills.push(
        `<span class="${cls}" title="${escapeHtml(ev.label || `${ev.multiplier}x ${kindLabel}`)}">` +
          `${kindIcon}<span>${ev.multiplier}x ${escapeHtml(kindLabel)}${remStr}</span></span>`
      );
    }
    this.bonusEventsEl.classList.toggle('below-spectator', this.spectatorState.spectator);
    this.bonusEventsEl.innerHTML = pills.join('');
    this.bonusEventsEl.classList.remove('hidden');

    const graveBtn = this.bonusEventsEl.querySelector<HTMLButtonElement>('[data-gravestone-pill="true"]');
    if (graveBtn && this.activeGravestone) {
      const target = this.activeGravestone;
      graveBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.plugins.setShortestPathTo(target.x, target.z, target.plane, `${t('death.gravestoneTitle')} (${target.regionName})`);
      });
    }
    const officeBtn = this.bonusEventsEl.querySelector<HTMLButtonElement>('[data-death-office-pill="true"]');
    if (officeBtn) {
      officeBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.plugins.setShortestPathTo(467, 837, 0, t('death.deathsDomain'));
      });
    }
  }

  showLoginScreen(
    mode: 'landing' | 'login' | 'register' | 'forgot' | 'reset' = 'landing',
    message = ''
  ): void {
    this.inWorld = false;
    this.debugTutorialRawModeOverride = null;
    this.authToken = null;
    this.setIsAdmin(false);
    this.setSpectatorState({ spectator: false, flyY: 0, flySpeed: 2, plane: 0 });
    this.shell.classList.add('hidden');
    this.makeoverModal.hide();
    this.accountSecurity.close();
    this.adminPanel.close();
    this.plugins.setTutorialRawMode(false);
    this.controlPanel.setTutorialRawMode(false);
    this.worldMap.setTutorialRawMode(false);
    this.plugins.setInWorld(false);
    this.modals.closeModal(false);
    this.worldMap.close();
    this.contextMenu.close();
    this.chatbox.clearOverlays();
    this.hideServerTitleBanner();
    this.setActiveBonusEvents([]);
    this.setGravestoneSyncState(null, 0, 0);
    this.setFrozenState(false);
    this.loginScreen.showLogin(mode, message);
    this.applyLayoutMode();
  }

  setAuthToken(token: string | null): void {
    this.authToken = token;
  }

  setIsAdmin(isAdmin: boolean): void {
    this.selfIsAdmin = isAdmin;
    this.minimap.setIsAdmin(isAdmin);
    this.controlPanel.setIsAdmin(isAdmin);
    if (!isAdmin && this.adminPanel.isOpen()) {
      this.adminPanel.close();
    }
  }

  setFrozenState(frozen: boolean): void {
    const next = Boolean(frozen);
    if (this.isFrozen === next && next === !this.frozenBannerEl.classList.contains('hidden')) {
      return;
    }
    this.isFrozen = next;
    this.renderFrozenBanner();
  }

  private renderFrozenBanner(): void {
    if (!this.isFrozen) {
      this.frozenBannerEl.classList.add('hidden');
      this.frozenBannerEl.innerHTML = '';
      return;
    }
    const lang = getLang();
    const label =
      lang === 'pt-BR'
        ? 'CONGELADO — Movimento bloqueado por um administrador'
        : lang === 'es'
          ? 'CONGELADO — Movimiento bloqueado por un administrador'
          : 'FROZEN — Movement locked by an administrator';
    this.frozenBannerEl.innerHTML = `${renderHudIcon('lock', 13, 'osrs-hud-svg')}<span>${escapeHtml(label)}</span>`;
    this.frozenBannerEl.classList.remove('hidden');
  }

  getSpectatorState(): SpectatorHudState {
    return { ...this.spectatorState };
  }

  setSpectatorState(patch: Partial<SpectatorHudState>): void {
    const prev = this.spectatorState;
    const next: SpectatorHudState = {
      spectator: patch.spectator ?? prev.spectator,
      flyY: patch.flyY ?? prev.flyY,
      flySpeed: Math.max(1, Math.min(5, Math.round(patch.flySpeed ?? prev.flySpeed))),
      plane: patch.plane ?? prev.plane,
    };
    const changed =
      next.spectator !== prev.spectator ||
      next.flySpeed !== prev.flySpeed ||
      next.plane !== prev.plane ||
      Math.abs(next.flyY - prev.flyY) > 0.05;
    this.spectatorState = next;
    this.adminPanel.setSpectatorActive(next.spectator);
    if (next.spectator !== prev.spectator) {
      this.syncTutorialRawMode();
      this.renderBonusEventsBar();
    }
    if (!changed && next.spectator === !this.spectatorBannerEl.classList.contains('hidden')) {
      return;
    }
    this.renderSpectatorBanner();
  }

  private renderSpectatorBanner(): void {
    if (!this.spectatorState.spectator) {
      this.spectatorBannerEl.classList.add('hidden');
      this.spectatorBannerEl.innerHTML = '';
      return;
    }

    this.spectatorBannerEl.classList.remove('hidden');
    this.spectatorBannerEl.innerHTML = '';

    const topRow = document.createElement('div');
    topRow.className = 'osrs-spectator-top';

    const badge = document.createElement('div');
    badge.className = 'osrs-spectator-badge osrs-b12 osrs-shadow';
    badge.innerHTML = `${renderHudIcon('eyeOff', 13, 'osrs-hud-svg')}<span>${escapeHtml(t('spectator.badge'))}</span>`;

    const exitBtn = document.createElement('button');
    exitBtn.type = 'button';
    exitBtn.dataset.spectatorExit = 'true';
    exitBtn.className = 'osrs-stone-btn osrs-btn-with-icon red osrs-spectator-exit-btn';
    exitBtn.innerHTML = `${renderHudIcon('landDown', 12, 'osrs-hud-svg')}<span>${escapeHtml(t('spectator.exit'))}</span>`;
    exitBtn.title = t('spectator.controlsHint');
    exitBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.cb.onSend({ t: 'toggle_spectator', enabled: false });
    });

    topRow.append(badge, exitBtn);

    const ctrlRow = document.createElement('div');
    ctrlRow.className = 'osrs-spectator-controls';

    const speedGroup = document.createElement('div');
    speedGroup.className = 'osrs-spectator-pill-group';
    const speedLbl = document.createElement('span');
    speedLbl.className = 'osrs-p11 osrs-shadow osrs-spectator-lbl osrs-inline-icon-lbl';
    speedLbl.innerHTML = `${renderHudIcon('wings', 12, 'osrs-hud-svg')}<span>${escapeHtml(t('spectator.speed', { speed: this.spectatorState.flySpeed }))}</span>`;
    speedGroup.appendChild(speedLbl);
    for (const sp of [1, 2, 3, 4, 5]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.spectatorSpeed = String(sp);
      b.className = `osrs-stone-btn osrs-spectator-mini-btn${this.spectatorState.flySpeed === sp ? ' active' : ''}`;
      b.textContent = `${sp}x`;
      b.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.setSpectatorState({ flySpeed: sp });
        this.cb.onSend({ t: 'spectator_speed', speed: sp });
      });
      speedGroup.appendChild(b);
    }

    const planeGroup = document.createElement('div');
    planeGroup.className = 'osrs-spectator-pill-group';
    const planeLbl = document.createElement('span');
    planeLbl.className = 'osrs-p11 osrs-shadow osrs-spectator-lbl osrs-inline-icon-lbl';
    planeLbl.innerHTML = `${renderHudIcon('stairs', 12, 'osrs-hud-svg')}<span>${escapeHtml(t('spectator.plane', { plane: this.spectatorState.plane }))}</span>`;
    planeGroup.appendChild(planeLbl);
    for (const pl of [0, 1, 2] as Plane[]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.spectatorPlane = String(pl);
      b.className = `osrs-stone-btn osrs-spectator-mini-btn${this.spectatorState.plane === pl ? ' active' : ''}`;
      b.textContent = `P${pl}`;
      b.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.setSpectatorState({ plane: pl });
        this.cb.onSend({ t: 'command', text: `::plane ${pl}` });
      });
      planeGroup.appendChild(b);
    }

    ctrlRow.append(speedGroup, planeGroup);

    const hintRow = document.createElement('div');
    hintRow.className = 'osrs-spectator-hint osrs-p11 osrs-shadow';
    hintRow.textContent = t('spectator.controlsHint');

    this.spectatorBannerEl.append(topRow, ctrlRow, hintRow);
  }

  openAccountSecurity(): void {
    this.modals.closeModal(false);
    this.adminPanel.close();
    this.plugins.closeHub();
    this.accountSecurity.open('email');
  }

  openAdminPanel(): void {
    if (!this.selfIsAdmin) return;
    this.modals.closeModal(false);
    this.accountSecurity.close();
    this.plugins.closeHub();
    this.adminPanel.open('vault');
  }

  /**
   * Computes & propagates Pure Raw Tutorial Island Mode (tutorialStep < 25).
   * Admins in ::spectate or an explicit debug override can toggle raw mode cleanly.
   */
  private syncTutorialRawMode(): void {
    const raw =
      this.debugTutorialRawModeOverride !== null
        ? this.debugTutorialRawModeOverride
        : !this.spectatorState.spectator &&
          this.playerState !== null &&
          this.playerState.tutorialStep < 25;
    this.plugins.setTutorialRawMode(raw);
    this.controlPanel.setTutorialRawMode(raw);
    this.worldMap.setTutorialRawMode(raw);
    this.syncPluginUiVisibility(this.plugins.getEffectiveSettings());
  }

  setTutorialRawMode(active: boolean | null): void {
    this.debugTutorialRawModeOverride = active;
    this.syncTutorialRawMode();
  }

  openPluginsHub(): void {
    if (this.plugins.isTutorialRawMode()) return;
    this.modals.closeModal(false);
    this.accountSecurity.close();
    this.adminPanel.close();
    this.plugins.openHub();
  }

  openTileLabelPrompt(x: number, z: number, plane: Plane): void {
    if (this.plugins.isTutorialRawMode()) return;
    const existing = this.plugins.getGroundMarker(x, z, plane);
    this.chatbox.openPrompt({
      title: t('plugins.groundMarkers.labelPrompt'),
      resolveTitle: () => t('plugins.groundMarkers.labelPrompt'),
      subtitle: `(${x}, ${z}, F${plane})`,
      defaultValue: existing?.label ?? '',
      maxLength: 32,
      onSubmit: (val) => {
        this.plugins.setGroundMarkerLabel(x, z, plane, val);
      },
    });
  }

  setShortestPathTo(x: number, z: number, plane: Plane, label?: string): ShortestPathTile[] {
    return this.plugins.setShortestPathTo(x, z, plane, label);
  }

  syncShortestPathFromRenderer(tiles: readonly ShortestPathTile[]): void {
    this.plugins.syncShortestPathTiles(tiles);
    const cfg = this.plugins.getEffectiveSettings();
    const active = cfg.shortestPath && tiles.length > 0;
    this.minimap.setShortestPath(active && cfg.shortestPathShowMinimap ? tiles : null, cfg.shortestPathColor);
    this.worldMap.setShortestPath(active && cfg.shortestPathShowWorldMap ? tiles : null, cfg.shortestPathColor);
  }

  showWelcomeScreen(summary?: WelcomeAccountSummary): void {
    const s = summary ?? (this.playerState
      ? {
          username: this.playerState.username,
          displayName: this.playerState.displayName,
          combatLevel: this.playerState.combatLevel,
          totalLevel: this.playerState.totalLevel,
          questPoints: this.playerState.questPoints,
          tutorialStep: this.playerState.tutorialStep,
          onlineCount: this.playerState.onlineCount,
          lastLoginAt: this.playerState.lastLoginAt,
        }
      : {
          username: 'Adventurer',
          displayName: 'Adventurer',
          combatLevel: 3,
          totalLevel: 32,
          questPoints: 0,
          tutorialStep: 0,
          onlineCount: 1,
          lastLoginAt: 0,
        });
    this.inWorld = false;
    this.plugins.setInWorld(false);
    this.shell.classList.add('hidden');
    this.loginScreen.showWelcome(s);
  }

  enterWorld(): void {
    this.inWorld = true;
    this.syncTutorialRawMode();
    this.plugins.setInWorld(true);
    this.loginScreen.hide();
    this.shell.classList.remove('hidden');
    this.applyLayoutMode();
    this.renderBonusEventsBar();

    // Auto-open Tutorial Island Character Makeover on step 0 / needsMakeover!
    if (this.playerState && (this.playerState.needsMakeover || this.playerState.tutorialStep === 0)) {
      this.makeoverModal.open(this.playerState.appearance);
    }
  }

  setLoginError(msg: string): void {
    this.loginScreen.setError(msg);
  }

  setLoginWorldStatus(onlineCount: number, tickMs: number): void {
    this.loginScreen.setWorldStatus(onlineCount, tickMs);
  }

  openMakeover(appearance?: PlayerAppearance): void {
    this.makeoverModal.open(appearance ?? this.playerState?.appearance);
  }

  closeMakeover(): void {
    this.makeoverModal.hide();
  }

  getMakeoverPreviewCanvas(): HTMLCanvasElement {
    return this.makeoverModal.getPreviewCanvas();
  }

  setMakeoverExternal3dPreview(enabled: boolean): void {
    this.makeoverModal.setExternal3dPreview(enabled);
  }

  openWorldMap(): void {
    this.worldMap.open();
  }

  closeWorldMap(): void {
    this.worldMap.close();
  }

  // =========================================================================
  // FULL SYNC, S2C MESSAGE ROUTING & 600ms TICK UPDATES
  // =========================================================================
  private syncSocialCaches(
    friends: readonly { username: string }[] | undefined,
    ignores: readonly string[] | undefined
  ): void {
    this.cachedFriendNames.clear();
    if (friends) {
      for (let i = 0; i < friends.length; i++) {
        this.cachedFriendNames.add(friends[i].username.toLowerCase());
      }
    }
    this.cachedIgnoreNames.clear();
    if (ignores) {
      for (let i = 0; i < ignores.length; i++) {
        this.cachedIgnoreNames.add(ignores[i].toLowerCase());
      }
    }
    this.chatbox.setFriendNames(this.cachedFriendNames);
  }

  applyFullSync(state: FullPlayerSyncPayload): void {
    this.playerState = { ...state };
    if (state.isAdmin !== undefined) {
      this.setIsAdmin(Boolean(state.isAdmin));
    }
    const maybeFrozen = (state as unknown as { frozen?: boolean }).frozen;
    if (maybeFrozen !== undefined) {
      this.setFrozenState(Boolean(maybeFrozen));
    }
    if (state.spectator !== undefined || state.flyY !== undefined || state.flySpeed !== undefined) {
      this.setSpectatorState({
        spectator: Boolean(state.spectator),
        flyY: state.flyY ?? 0,
        flySpeed: state.flySpeed ?? 2,
        plane: state.plane,
      });
    }
    this.syncSocialCaches(state.friends, state.ignores);
    this.chatbox.setPlayerName(state.displayName || state.username);
    this.chatbox.setPlayerAppearance(state.appearance);
    this.chatbox.setTutorialHint(state.hintArrow);
    this.contextMenu.setPlayerCombatLevel(state.combatLevel);
    this.controlPanel.setState(this.playerState);
    this.modals.setQuestStages(state.quests);
    this.modals.setInventorySnapshot(state.inventory, state.weightKg);
    this.modals.setEquipment(state.equipment, state.weightKg);
    this.worldMap.setQuestStages(state.quests);
    this.minimap.setHintArrow(state.hintArrow);
    this.minimap.setTotalXp(totalXp(state.skills));
    this.minimap.setTelemetry({ onlineCount: state.onlineCount });
    this.minimap.setMultiCombat(!!state.multiCombat || !!getZoneAt(state.x, state.z).multiCombat);
    this.minimap.updateVitals({
      hp: state.currentHp,
      maxHp: state.skills.hitpoints.level,
      prayer: state.currentPrayer,
      maxPrayer: state.skills.prayer.level,
      runEnergy: state.runEnergy,
      specEnergy: state.specialEnergy,
      runEnabled: state.runEnabled,
      specArmed: state.specArmed,
      prayersActive: state.activePrayers.length > 0,
      poisoned: Date.now() < this.poisonedUntilMs,
      ...this.getEquippedSpecMeta(),
    });
    this.worldMap.setPlayerPosition(state.x, state.z);
    this.syncTutorialRawMode();
    this.plugins.syncFullState(state);
    this.updateWildernessIndicator(state.x, state.z, state.plane, state.skulled);
    this.checkStationaryModalDistance(state.x, state.z, state.plane);

    // Tutorial Island flashing tab + item/spell/prayer highlight
    this.controlPanel.setTutorialHighlights(state.hintArrow);
    this.setFlashingTab(state.hintArrow.type === 'tab' ? state.hintArrow.tab ?? null : null);

    if (this.inWorld) {
      if (state.needsMakeover || state.tutorialStep === 0) {
        if (!this.makeoverModal.isOpen()) this.makeoverModal.open(state.appearance);
      } else if (this.makeoverModal.isOpen()) {
        this.makeoverModal.hide();
      }
    }
  }

  /**
   * Direct S2CMessage router — handles every server UI/state packet automatically!
   */
  handleS2CMessage(msg: S2CMessage): void {
    // Silent background bank sync on login (updates Quest Helper Bank awareness without opening Bank UI!)
    const maybeBankSync = msg as S2CMessage | { t: 'bank_sync'; bank?: BankTabState };
    if (maybeBankSync.t === 'bank_sync') {
      if (maybeBankSync.bank) {
        this.plugins.syncBank(maybeBankSync.bank);
      }
      return;
    }

    switch (msg.t) {
      case 'auth_error':
        this.setLoginError(msg.message);
        break;
      case 'auth_ok':
        this.applyFullSync(msg.state);
        if (!this.inWorld) {
          this.showWelcomeScreen();
        }
        break;
      case 'state_sync':
        if (this.playerState) {
          this.applyFullSync({ ...this.playerState, ...msg.state });
        }
        break;
      case 'inventory_sync':
        if (this.playerState) {
          this.playerState = { ...this.playerState, inventory: msg.inventory, weightKg: msg.weightKg };
          this.controlPanel.setState(this.playerState);
          this.modals.setInventorySnapshot(msg.inventory, msg.weightKg);
          this.plugins.syncInventory(msg.inventory);
        }
        break;
      case 'equipment_sync':
        if (this.playerState) {
          this.playerState = {
            ...this.playerState,
            equipment: msg.equipment,
            weightKg: msg.weightKg,
            combatStyle: msg.combatStyle,
          };
          this.controlPanel.setState(this.playerState);
          this.modals.setEquipment(msg.equipment, msg.weightKg);
          this.plugins.syncInventory(this.playerState.inventory, msg.equipment);
          this.minimap.updateVitals({
            hp: this.playerState.currentHp,
            maxHp: this.playerState.skills.hitpoints.level,
            prayer: this.playerState.currentPrayer,
            maxPrayer: this.playerState.skills.prayer.level,
            runEnergy: this.playerState.runEnergy,
            specEnergy: this.playerState.specialEnergy,
            runEnabled: this.playerState.runEnabled,
            specArmed: this.playerState.specArmed,
            prayersActive: this.playerState.activePrayers.length > 0,
            poisoned: Date.now() < this.poisonedUntilMs,
            ...this.getEquippedSpecMeta(),
          });
        }
        break;
      case 'skills_sync':
        if (this.playerState) {
          this.playerState = {
            ...this.playerState,
            skills: msg.skills,
            combatLevel: msg.combatLevel,
            totalLevel: msg.totalLevel,
          };
          this.contextMenu.setPlayerCombatLevel(msg.combatLevel);
          this.minimap.setTotalXp(totalXp(msg.skills));
          this.controlPanel.setState(this.playerState);
          this.plugins.syncSkills(msg.skills, msg.combatLevel);
        }
        break;
      case 'prayers_sync':
        if (this.playerState) {
          this.playerState = {
            ...this.playerState,
            activePrayers: msg.activePrayers,
            currentPrayer: msg.currentPrayer,
          };
          this.controlPanel.setState(this.playerState);
          this.plugins.syncPrayers(msg.activePrayers, msg.currentPrayer);
          this.minimap.updateVitals({
            hp: this.playerState.currentHp,
            maxHp: this.playerState.skills.hitpoints.level,
            prayer: msg.currentPrayer,
            maxPrayer: this.playerState.skills.prayer.level,
            runEnergy: this.playerState.runEnergy,
            specEnergy: this.playerState.specialEnergy,
            runEnabled: this.playerState.runEnabled,
            specArmed: this.playerState.specArmed,
            prayersActive: msg.activePrayers.length > 0,
            poisoned: Date.now() < this.poisonedUntilMs,
            ...this.getEquippedSpecMeta(),
          });
        }
        break;
      case 'quests_sync':
        if (this.playerState) {
          this.playerState = { ...this.playerState, quests: msg.quests, questPoints: msg.questPoints };
          this.controlPanel.setState(this.playerState);
          this.modals.setQuestStages(msg.quests);
          this.worldMap.setQuestStages(msg.quests);
          this.plugins.syncQuests(msg.quests, msg.questPoints);
        }
        break;
      case 'tutorial_sync':
        if (this.playerState) {
          this.playerState = {
            ...this.playerState,
            tutorialStep: msg.step,
            hintArrow: msg.hintArrow,
            needsMakeover: msg.needsMakeover ?? (msg.step === 0),
          };
          this.controlPanel.setState(this.playerState);
        }
        this.syncTutorialRawMode();
        this.applyHintArrow(msg.hintArrow);
        if (msg.step > 0 && this.makeoverModal.isOpen()) {
          this.makeoverModal.hide();
        }
        break;
      case 'level_up':
        this.chatbox.showLevelUp({
          skill: msg.skill,
          newLevel: msg.newLevel,
          combatLevel: msg.combatLevel,
        });
        break;
      case 'quest_complete':
        this.modals.showQuestComplete({
          questId: msg.questId,
          title: msg.title,
          questPointsAwarded: msg.questPointsAwarded,
          rewardLines: msg.rewardLines,
        });
        break;
      case 'chat':
        this.chatbox.pushMessage(msg.msg);
        if (msg.msg.channel === 'game') {
          this.plugins.onServerChat(msg.msg.text);
        }
        break;
      case 'dialogue':
        this.chatbox.setDialogue(msg.dialogue);
        break;
      case 'climb_prompt':
        this.chatbox.setClimbPrompt(msg.prompt);
        break;
      case 'makex_prompt':
        this.chatbox.setMakeX(msg.prompt);
        break;
      case 'smithing_open':
        this.recordModalOrigin();
        this.modals.openSmithing({
          barItemId: msg.barItemId,
          barCount: msg.barCount,
          smithingLevel: msg.smithingLevel,
        });
        break;
      case 'tanning_open':
        this.recordModalOrigin();
        this.modals.openTanning({
          cowhideCount: msg.cowhideCount,
          coins: msg.coins,
        });
        break;
      case 'bank_open':
        this.recordModalOrigin();
        this.modals.openBank(msg.bank);
        this.plugins.syncBank(msg.bank);
        this.controlPanel.selectTab('inventory', false);
        break;
      case 'bank_close':
        this.modalOpenOrigin = null;
        this.modals.closeBank();
        break;
      case 'shop_open':
        this.recordModalOrigin();
        this.modals.openShop(msg.shop);
        this.controlPanel.selectTab('inventory', false);
        break;
      case 'shop_close':
        this.modalOpenOrigin = null;
        this.modals.closeShop();
        break;
      case 'trade_state':
        this.modals.setTrade(msg.trade);
        if (msg.trade?.stage === 1) this.controlPanel.selectTab('inventory', false);
        break;
      case 'ge_state':
        this.recordModalOrigin();
        this.modals.setGeState(msg.slots, msg.guidePrices);
        this.plugins.updateGePrices(msg.guidePrices);
        this.controlPanel.selectTab('inventory', false);
        break;
      case 'ge_search_results':
        this.modals.setGeSearchResults(msg.results);
        break;
      case 'friends_sync':
        if (this.playerState) {
          this.playerState = { ...this.playerState, friends: msg.friends, ignores: msg.ignores };
          this.syncSocialCaches(msg.friends, msg.ignores);
          this.controlPanel.setState(this.playerState);
        }
        break;
      case 'clue_scroll_open':
        this.modals.openClueScroll(msg);
        break;
      case 'canoe_open':
        this.recordModalOrigin();
        this.modals.openCanoe(msg);
        break;
      case 'jewellery_open':
        this.recordModalOrigin();
        this.modals.openJewellery(msg);
        break;
      case 'kept_on_death_open':
        this.modals.openItemsKeptOnDeath(msg);
        break;
      case 'gravestone_sync':
        this.setGravestoneSyncState(msg.gravestone, msg.deathOfficeCount, msg.cofferGp);
        break;
      case 'gravestone_open':
        this.recordModalOrigin();
        this.modals.openGravestone(msg.gravestone);
        break;
      case 'death_office_open':
        this.recordModalOrigin();
        this.modals.openDeathOffice(msg.office);
        break;
      case 'stronghold_quiz_open':
        this.modals.openStrongholdQuiz(msg);
        break;
      case 'makeover_salon_open':
        this.makeoverModal.openSalon(msg.mode, msg.costGp, msg.appearance);
        break;
      case 'modal_close':
        this.modalOpenOrigin = null;
        this.modals.closeModal(false);
        this.chatbox.clearOverlays();
        break;
      case 'spectator_state':
        this.setSpectatorState({
          spectator: Boolean(msg.spectator),
          flyY: msg.flyY,
          flySpeed: msg.flySpeed,
          plane: msg.plane,
        });
        if (this.playerState) {
          this.playerState.spectator = Boolean(msg.spectator);
          this.playerState.flyY = msg.flyY;
          this.playerState.flySpeed = msg.flySpeed;
          this.playerState.plane = msg.plane;
          this.playerState.x = msg.x;
          this.playerState.z = msg.z;
        }
        break;
      case 'logout_ok':
        this.showLoginScreen('landing', t('login.loggedOut'));
        break;
      default: {
        // Gracefully handle batched public chat frames & Wave 16D/16E Spigot admin_fx events
        const raw = msg as unknown as {
          t?: string;
          kind?: string;
          title?: string;
          subtitle?: string;
          message?: string;
          frozen?: boolean;
          events?: readonly ServerBonusEvent[];
          items?: readonly {
            from: string;
            fromPlayerId?: number;
            isAdmin?: boolean;
            text: string;
            ts?: number;
            channel?: HudChatEvent['channel'];
          }[];
        };
        if (raw.t === 'admin_fx') {
          if (raw.kind === 'title_banner' && raw.title) {
            this.showServerTitleBanner(raw.title, raw.subtitle ?? '');
          } else if (raw.kind === 'clear_chat') {
            this.chatbox.clearPublicChat(raw.message);
          } else if (raw.kind === 'events_sync' && Array.isArray(raw.events)) {
            this.setActiveBonusEvents(raw.events);
          } else if (raw.kind === 'frozen_state') {
            this.setFrozenState(Boolean(raw.frozen));
          }
          break;
        }
        if (raw.t === 'public_chat_batch' && Array.isArray(raw.items) && raw.items.length > 0) {
          const nowTs = Date.now();
          const filtered: HudChatEvent[] = [];
          for (let i = 0; i < raw.items.length; i++) {
            const it = raw.items[i];
            if (it.from && this.cachedIgnoreNames.has(it.from.toLowerCase())) continue;
            filtered.push({
              channel: it.channel ?? 'public',
              from: it.from,
              fromPlayerId: it.fromPlayerId,
              isAdmin: it.isAdmin,
              text: it.text,
              ts: it.ts ?? nowTs,
            });
          }
          if (filtered.length > 0) {
            this.chatbox.pushMessages(filtered);
          }
        }
        break;
      }
    }
  }

  /**
   * Call once per decoded binary TickFrame (or render loop with latest frame + cameraYawRad).
   */
  applyTickFrame(frame: TickFrame, cameraYawRad: number, fps?: number): void {
    // Preserve last sector crowd/NPC/ground caches on v4 'self'-only frames so entities NEVER blink!
    if (frame.source !== 'self') {
      this.lastSectorPlayers = frame.players;
      this.lastSectorNpcs = frame.npcs;
      this.lastSectorGround = frame.groundItems;
    }

    let selfPlayer = undefined;
    for (let i = 0; i < frame.players.length; i++) {
      if (frame.players[i].id === frame.selfId) {
        selfPlayer = frame.players[i];
        break;
      }
    }
    const sx = selfPlayer?.x ?? this.playerState?.x ?? TUTORIAL_SPAWN.x;
    const sz = selfPlayer?.z ?? this.playerState?.z ?? TUTORIAL_SPAWN.z;

    // Detect poison hitsplats on self to highlight the HP orb green (click-to-cure!)
    for (let i = 0; i < frame.hitsplats.length; i++) {
      const h = frame.hitsplats[i];
      if (h.targetKind === 0 && h.targetId === frame.selfId && h.hitType === HitsplatKind.POISON) {
        this.poisonedUntilMs = Date.now() + 25_000;
      }
    }
    if (frame.self.hp <= 0) this.poisonedUntilMs = 0;

    const isSkulled = frame.self.skulled ?? selfPlayer?.skulled ?? this.playerState?.skulled ?? false;
    const isMulti = frame.self.multiCombat ?? !!getZoneAt(Math.round(sx), Math.round(sz)).multiCombat;
    if (frame.source !== 'sector' && frame.self.isAdmin !== undefined && frame.self.isAdmin !== this.selfIsAdmin) {
      this.setIsAdmin(frame.self.isAdmin);
    }
    if (frame.source !== 'sector') {
      const tickSpec = Boolean(frame.self.spectator);
      if (
        tickSpec !== this.spectatorState.spectator ||
        (tickSpec &&
          (frame.self.plane !== this.spectatorState.plane ||
            (frame.self.flySpeed !== undefined && frame.self.flySpeed !== this.spectatorState.flySpeed)))
      ) {
        this.setSpectatorState({
          spectator: tickSpec,
          flyY: frame.self.flyY ?? this.spectatorState.flyY,
          flySpeed: frame.self.flySpeed ?? this.spectatorState.flySpeed,
          plane: frame.self.plane,
        });
      }
    }

    if (this.playerState) {
      this.playerState.x = sx;
      this.playerState.z = sz;
      this.playerState.plane = frame.self.plane;
      this.playerState.currentHp = frame.self.hp;
      this.playerState.currentPrayer = frame.self.prayer;
      this.playerState.runEnergy = frame.self.runEnergy;
      this.playerState.runEnabled = frame.self.runEnabled;
      this.playerState.specialEnergy = frame.self.specEnergy;
      this.playerState.specArmed = frame.self.specArmed;
      this.playerState.onlineCount = frame.onlineCount;
      this.playerState.skulled = isSkulled;
      this.playerState.multiCombat = isMulti;
    }

    this.minimap.updateVitals({
      hp: frame.self.hp,
      maxHp: frame.self.maxHp,
      prayer: frame.self.prayer,
      maxPrayer: frame.self.maxPrayer,
      runEnergy: frame.self.runEnergy,
      specEnergy: frame.self.specEnergy,
      runEnabled: frame.self.runEnabled,
      specArmed: frame.self.specArmed,
      prayersActive: (this.playerState?.activePrayers.length ?? 0) > 0,
      poisoned: Date.now() < this.poisonedUntilMs,
      ...this.getEquippedSpecMeta(),
    });

    this.minimap.updateEntities({
      selfId: frame.selfId,
      selfX: sx,
      selfZ: sz,
      plane: frame.self.plane,
      cameraYawRad,
      players: frame.source === 'self' ? this.lastSectorPlayers : frame.players,
      npcs: frame.source === 'self' ? this.lastSectorNpcs : frame.npcs,
      groundItems: frame.source === 'self' ? this.lastSectorGround : frame.groundItems,
      friendNames: this.cachedFriendNames,
      multiCombat: isMulti,
      skulled: isSkulled,
    });

    this.minimap.setTelemetry({
      onlineCount: frame.onlineCount,
      tickMs: frame.tickDurationMs,
      ...(fps !== undefined ? { fps } : {}),
    });

    if (!this.inWorld) {
      this.loginScreen.setWorldStatus(frame.onlineCount, frame.tickDurationMs);
    }
    this.worldMap.setPlayerPosition(sx, sz);
    this.updateWildernessIndicator(sx, sz, frame.self.plane, isSkulled);
    this.checkStationaryModalDistance(sx, sz, frame.self.plane, frame.self.inCombat);

    if (frame.xpDrops.length > 0) {
      this.minimap.pushXpDrops(frame.xpDrops);
    }

    this.plugins.onTickFrame(
      frame,
      frame.source === 'self' ? this.lastSectorPlayers : frame.players,
      frame.source === 'self' ? this.lastSectorNpcs : frame.npcs,
      frame.source === 'self' ? this.lastSectorGround : frame.groundItems
    );
  }

  /**
   * Call every render frame with smooth interpolated player position & cameraYawRad
   * so compass and minimap rotate smoothly at 60 FPS!
   */
  updateSmoothCamera(
    selfX: number,
    selfZ: number,
    plane: Plane,
    cameraYawRad: number,
    fps?: number
  ): void {
    this.minimap.updateSmoothCamera(selfX, selfZ, plane, cameraYawRad);
    this.updateWildernessIndicator(selfX, selfZ, plane);
    if (fps !== undefined) {
      this.minimap.setFps(fps);
    }
  }

  private recordModalOrigin(): void {
    if (!this.playerState) return;
    if (!this.modalOpenOrigin || !this.modals.isStationaryWorldModalOpen()) {
      this.modalOpenOrigin = {
        x: this.playerState.x,
        z: this.playerState.z,
        plane: this.playerState.plane,
      };
    }
  }

  private checkStationaryModalDistance(
    x: number,
    z: number,
    plane: Plane,
    inCombat = false
  ): void {
    const teleported =
      this.prevPos !== null &&
      (plane !== this.prevPos.plane ||
        Math.abs(x - this.prevPos.x) + Math.abs(z - this.prevPos.z) > 6);
    const enteredCombat = inCombat && !this.wasInCombat;
    this.prevPos = { x, z, plane };
    this.wasInCombat = inCombat;

    if (teleported) {
      this.chatbox.clearOverlays();
    }

    if (!this.modals.isStationaryWorldModalOpen()) {
      this.modalOpenOrigin = null;
      return;
    }
    if (!this.modalOpenOrigin) {
      this.modalOpenOrigin = { x, z, plane };
      return;
    }
    const dist = Math.max(
      Math.abs(x - this.modalOpenOrigin.x),
      Math.abs(z - this.modalOpenOrigin.z)
    );
    if (teleported || enteredCombat || plane !== this.modalOpenOrigin.plane || dist > 3) {
      this.modalOpenOrigin = null;
      this.modals.closeModal(true);
    }
  }

  private getEquippedSpecMeta(): {
    hasSpecWeapon: boolean;
    specName?: string;
    specCost?: number;
  } {
    const weaponId = this.playerState?.equipment?.weapon?.itemId;
    const specDef = weaponId ? getItem(weaponId)?.specialAttack : undefined;
    if (!specDef) return { hasSpecWeapon: false };
    return {
      hasSpecWeapon: true,
      specName: specDef.name,
      specCost: specDef.energyCost,
    };
  }

  private updateWildernessIndicator(x: number, z: number, plane: Plane, skulled?: boolean): void {
    this.minimap.setWildernessLevel(
      getWildernessLevel(Math.round(x), Math.round(z), plane),
      this.playerState?.combatLevel,
      skulled ?? this.playerState?.skulled
    );
  }

  // =========================================================================
  // CONVENIENCE FACADE HELPERS
  // =========================================================================
  applyHintArrow(hint: HintArrowState | null): void {
    this.minimap.setHintArrow(hint);
    this.chatbox.setTutorialHint(hint);
    this.controlPanel.setTutorialHighlights(hint);
    this.setFlashingTab(hint?.type === 'tab' ? hint.tab ?? null : null);
  }

  setFlashingTab(tabId: HudTabId | null): void {
    this.controlPanel.setFlashingTab(tabId);
  }

  selectTab(tabId: HudTabId): void {
    this.controlPanel.selectTab(tabId, false);
  }

  setHoverTarget(info: HoverTargetInfo | null): void {
    const active = this.controlPanel.getActiveUseTarget();
    if (active && info?.targetName) {
      this.contextMenu.setHoverTarget({
        verb: active.kind === 'item' ? `Use ${active.itemName} ->` : `Cast ${active.spellName} ->`,
        targetName: info.targetName,
        targetKind: info.targetKind,
        combatLevel: info.combatLevel,
        isAdmin: info.isAdmin,
      });
      return;
    }
    this.contextMenu.setHoverTarget(info);
  }

  openContextMenu(clientX: number, clientY: number, options: ContextMenuOption[]): void {
    this.contextMenu.open(clientX, clientY, options);
  }

  closeContextMenu(): void {
    this.contextMenu.close();
  }

  getActiveUseTarget(): ActiveUseTarget | null {
    return this.controlPanel.getActiveUseTarget();
  }

  clearActiveUse(): void {
    this.controlPanel.clearActiveUse();
  }

  pushChatMessage(msg: HudChatEvent): void {
    this.chatbox.pushMessage(msg);
  }

  pushChatMessages(msgs: readonly HudChatEvent[]): void {
    this.chatbox.pushMessages(msgs);
  }

  pushXpDrops(drops: readonly XpDropEvent[]): void {
    this.minimap.pushXpDrops(drops);
  }

  setWalkFlag(x: number, z: number, plane: Plane): void {
    this.minimap.setWalkFlag(x, z, plane);
  }

  clearWalkFlag(): void {
    this.minimap.clearWalkFlag();
  }

  setTelemetry(t: Partial<TelemetrySnapshot>): void {
    this.minimap.setTelemetry(t);
  }

  setAudioSnapshot(audio: Partial<HudAudioSnapshot>): void {
    if (audio.muted !== undefined) this.loginScreen.setMuted(audio.muted);
    this.controlPanel.setAudioSnapshot(audio);
  }

  isBlockingWorldInput(): boolean {
    return (
      this.loginScreen.isVisible() ||
      this.makeoverModal.isOpen() ||
      this.accountSecurity.isOpen() ||
      this.adminPanel.isOpen() ||
      this.plugins.isOpen() ||
      this.worldMap.isOpen() ||
      this.modals.isOpen()
    );
  }

  destroy(): void {
    this.hideServerTitleBanner();
    if (this.bonusEventsTickId) {
      clearInterval(this.bonusEventsTickId);
      this.bonusEventsTickId = null;
    }
    this.unsubUiMode();
    this.unsubLang();
    window.removeEventListener('resize', this.resizeHandler);
    this.loginScreen.destroy();
    this.makeoverModal.destroy();
    this.accountSecurity.destroy();
    this.adminPanel.destroy();
    this.plugins.destroy();
    this.minimap.destroy();
    this.controlPanel.destroy();
    this.chatbox.destroy();
    this.contextMenu.destroy();
    this.modals.destroy();
    this.worldMap.destroy();
    this.root.innerHTML = '';
  }
}
