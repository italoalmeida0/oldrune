// Authentic 2007 OSRS 14-Stone-Tab Control Panel (249x335)
// Exact Tab Order: Top 7 (Combat, Skills, Quests, Inventory, Equipment, Prayer, Magic)
//                  Bottom 7 (Clan, Friends, Account, Logout, Settings, Emotes, Music)

import {
  C2SMessage,
  CombatStyle,
  EquipmentMap,
  EquipmentSlot,
  F2P_EMOTES,
  FriendEntry,
  FullPlayerSyncPayload,
  HintArrowState,
  HUD_TABS,
  HudTabId,
  INVENTORY_SIZE,
  ItemStack,
  WeaponStyle,
} from '../../../shared/index.js';
import { getItem } from '../../../shared/items.js';
import { PRAYERS, PrayerId } from '../../../shared/prayers.js';
import { MAX_QUEST_POINTS, QUESTS, QuestId, TUTORIAL_STEPS } from '../../../shared/quests.js';
import {
  levelForXp,
  PlayerSkills,
  SKILL_IDS,
  SKILL_META,
  SkillId,
  totalLevel,
  totalXp,
  xpForLevel,
  xpToNextLevel,
} from '../../../shared/skills.js';
import {
  hasRequiredRunes,
  SpellDef,
  SPELLS,
  STAFF_INFINITE_RUNE,
} from '../../../shared/spells.js';
import { getZoneAt } from '../../../shared/worldMap.js';
import { MUSIC_TRACK_LIST } from '../audio/musicTracks.js';
import {
  localizeMusicHint,
  localizePrayerDesc,
  localizeSpellDesc,
} from '../../../shared/i18n.js';
import {
  formatNumber,
  getLang,
  onLangChange,
  t,
  tQuest,
  tSkill,
  tTutorial,
} from '../i18n/index.js';
import {
  captureScrollState,
  captureUiPreservation,
  createLangSwitcher,
  escapeHtml,
  restoreScrollState,
  restoreUiPreservation,
  type ScrollSnapshot,
} from './hudTypes.js';
import { renderEmoteIcon, renderHudIcon, type HudIconName } from '../shared/hudSvgIcons.js';
import type {
  ActiveUseTarget,
  ChatboxPromptRequest,
  ContextMenuOption,
  GraphicsQuality,
  HoverTargetInfo,
  HudAudioSnapshot,
  HudSettings,
  ScreenMode,
  UiScale,
} from './hudTypes.js';
import { formatOsrsStack, spriteAtlas } from './spriteAtlas.js';
import {
  attachTouchLongPress,
  getUiMode,
  isAutoDetectedMobile,
  isMobileMode,
  isSingleTapMenuEnabled,
  isTapToDropEnabled,
  onMobileTogglesChange,
  onUiModeChange,
  setSingleTapMenuEnabled,
  setTapToDropEnabled,
  setUiMode,
  type UiMode,
} from './uiMode.js';

const TOP_TABS: readonly HudTabId[] = HUD_TABS.slice(0, 7);
const BOTTOM_TABS: readonly HudTabId[] = HUD_TABS.slice(7, 14);

const TAB_FKEYS: Partial<Record<HudTabId, string>> = {
  combat: 'F1',
  skills: 'F2',
  quests: 'F3',
  inventory: 'F4 / Esc',
  equipment: 'F5',
  prayer: 'F6',
  magic: 'F7',
  clan: 'F8',
  friends: 'F9',
  settings: 'F10',
  emotes: 'F11',
  music: 'F12',
};

function cpL(en: string, pt: string, es: string): string {
  const lang = getLang();
  return lang === 'pt-BR' ? pt : lang === 'es' ? es : en;
}

function cpOnOff(on: boolean): string {
  const lang = getLang();
  if (lang === 'pt-BR') return on ? 'Lig.' : 'Desl.';
  if (lang === 'es') return on ? 'Sí' : 'No';
  return on ? 'ON' : 'OFF';
}

function getLocalizedTabLabel(id: HudTabId): string {
  const base =
    id === 'clan'
      ? getLang() === 'en'
        ? 'Chat-Channel'
        : 'Canal de Chat'
      : t(`tab.${id}`);
  const fk = TAB_FKEYS[id];
  return fk ? `${base} (${fk})` : base;
}

const FKEY_TO_TAB: Record<string, HudTabId> = {
  F1: 'combat',
  F2: 'skills',
  F3: 'quests',
  F4: 'inventory',
  F5: 'equipment',
  F6: 'prayer',
  F7: 'magic',
  F8: 'clan',
  F9: 'friends',
  F10: 'settings',
  F11: 'emotes',
  F12: 'music',
};

interface AttackStyleOption {
  style: CombatStyle;
  name: string;
  attackType: string;
  xpLabel: string;
  bonusDesc: string;
}

function getWeaponCategoryLabel(weaponStyle: WeaponStyle | undefined): string {
  switch (weaponStyle) {
    case 'shortbow':
    case 'longbow':
      return cpL('Bow', 'Arco', 'Arco');
    case 'staff':
      return cpL('Staff', 'Cajado', 'Bastón');
    case 'scimitar':
      return cpL('Slash Sword', 'Espada Cortante', 'Espada Cortante');
    case 'longsword':
      return cpL('Longsword', 'Espada Longa', 'Espada Larga');
    case 'two_handed':
      return cpL('2h Sword', 'Espada 2 Mãos', 'Espada 2 Manos');
    case 'dagger':
    case 'sword':
      return cpL('Stab Sword', 'Espada Perfurante', 'Espada Punzante');
    case 'mace':
      return cpL('Spiked / Mace', 'Maça', 'Maza');
    case 'axe':
      return cpL('Axe', 'Machado', 'Hacha');
    case 'battleaxe':
      return cpL('Battleaxe', 'Machado de Batalha', 'Hacha de Batalla');
    case 'pickaxe':
      return cpL('Pickaxe', 'Picareta', 'Pico');
    default:
      return cpL('Unarmed', 'Desarmado', 'Desarmado');
  }
}

function localizeAttackType(raw: string): string {
  switch (raw) {
    case 'Stab':
      return cpL('Stab', 'Perfurar', 'Estocada');
    case 'Slash':
      return cpL('Slash', 'Cortar', 'Corte');
    case 'Crush':
      return cpL('Crush', 'Esmagar', 'Aplastar');
    case 'Ranged':
      return cpL('Ranged', 'Distância', 'A distancia');
    case 'Ranged (-1t)':
      return cpL('Ranged (-1t)', 'Distância (-1t)', 'Distancia (-1t)');
    case 'Ranged (+2r)':
      return cpL('Ranged (+2r)', 'Distância (+2a)', 'Distancia (+2a)');
    default:
      return raw;
  }
}

function localizeXpLabel(raw: string): string {
  switch (raw) {
    case 'Attack XP':
      return cpL('Attack XP', 'XP de Ataque', 'XP de Ataque');
    case 'Strength XP':
      return cpL('Strength XP', 'XP de Força', 'XP de Fuerza');
    case 'Defence XP':
      return cpL('Defence XP', 'XP de Defesa', 'XP de Defensa');
    case 'Shared XP':
      return cpL('Shared XP', 'XP Compartilhado', 'XP Compartido');
    case 'Ranged XP':
      return cpL('Ranged XP', 'XP de Distância', 'XP de Distancia');
    case 'Rng + Def':
      return cpL('Rng + Def', 'Dist. + Def.', 'Dist. + Def.');
    default:
      return raw;
  }
}

function localizeBonusDesc(raw: string): string {
  if (getLang() === 'en') return raw;
  if (raw.includes('Attack level')) return cpL(raw, '+3 nível invisível de Ataque', '+3 nivel invisible de Ataque');
  if (raw.includes('Strength level')) return cpL(raw, '+3 nível invisível de Força', '+3 nivel invisible de Fuerza');
  if (raw.includes('Defence level')) return cpL(raw, '+3 nível invisível de Defesa', '+3 nivel invisible de Defensa');
  if (raw.includes('Ranged level')) return cpL(raw, '+3 nível invisível de Distância', '+3 nivel invisible de Distancia');
  if (raw.includes('faster attack speed')) return cpL(raw, 'Velocidade de ataque 1 tick mais rápida', 'Velocidad de ataque 1 tick más rápida');
  if (raw.includes('+2 tile range')) return cpL(raw, '+2 quadrados de alcance, +3 Defesa', '+2 casillas de alcance, +3 Defensa');
  if (raw.includes('+1')) return cpL(raw, '+1 Ataque, Força e Defesa', '+1 Ataque, Fuerza y Defensa');
  return raw;
}

const EQUIP_SLOT_I18N: Readonly<Record<EquipmentSlot, readonly [string, string]>> = {
  head: ['Cabeça', 'Cabeza'],
  cape: ['Capa', 'Capa'],
  neck: ['Pescoço', 'Cuello'],
  ammo: ['Munição', 'Munición'],
  weapon: ['Arma', 'Arma'],
  body: ['Corpo', 'Cuerpo'],
  shield: ['Escudo', 'Escudo'],
  legs: ['Pernas', 'Piernas'],
  hands: ['Mãos', 'Manos'],
  feet: ['Pés', 'Pies'],
  ring: ['Anel', 'Anillo'],
};

const EMOTE_LABEL_I18N: Readonly<Record<string, readonly [string, string]>> = {
  yes: ['Sim', 'Sí'],
  no: ['Não', 'No'],
  bow: ['Rever.', 'Rever.'],
  angry: ['Raiva', 'Enojo'],
  think: ['Pensar', 'Pensar'],
  wave: ['Acenar', 'Saludar'],
  shrug: ['Ombros', 'Hombros'],
  cheer: ['Torcer', 'Animar'],
  beckon: ['Chamar', 'Llamar'],
  laugh: ['Rir', 'Reír'],
  jump_for_joy: ['Pular', 'Saltar'],
  yawn: ['Bocejo', 'Bostezo'],
  dance: ['Dançar', 'Bailar'],
  jig: ['Sapatear', 'Zapateo'],
  spin: ['Girar', 'Girar'],
  headbang: ['Balançar', 'Sacudir'],
  cry: ['Chorar', 'Llorar'],
  blow_kiss: ['Beijo', 'Beso'],
  panic: ['Pânico', 'Pánico'],
  raspberry: ['Língua', 'Burla'],
  clap: ['Palmas', 'Aplaudir'],
  salute: ['Saudar', 'Saludo'],
  flap: ['Bater Asa', 'Aleteo'],
  slap_head: ['Tapa', 'Palma'],
  idea: ['Ideia', 'Idea'],
  stomp: ['Pisar', 'Pisotón'],
  flex: ['Força', 'Músculo'],
};

function localizeEmoteName(id: string, fallback: string): string {
  const lang = getLang();
  if (lang === 'en') return fallback;
  const hit = EMOTE_LABEL_I18N[id];
  if (!hit) return fallback;
  return lang === 'pt-BR' ? hit[0] : hit[1];
}

const MUSIC_ZONE_PRETTY: Readonly<Record<string, string>> = {
  login: 'Login',
  tutorial_island: 'Tutorial Island',
  lumbridge: 'Lumbridge',
  lumbridge_road: 'Lumbridge Rd',
  lumbridge_mill: 'Lumbridge Mill',
  lumbridge_woods: 'Lumbridge Woods',
  lumbridge_river: 'Lumbridge',
  lumbridge_swamp: 'Lumbridge Swamp',
  al_kharid: 'Al Kharid',
  draynor_manor: 'Draynor Manor',
  varrock: 'Varrock',
  grand_exchange: 'Grand Exchange',
  barbarian_village: 'Barbarian Vlg',
  river_lum: 'River Lum',
  combat: 'Combat',
  falador: 'Falador',
  camelot: 'Camelot',
  morytania: 'Morytania',
  wilderness: 'Wilderness',
};

function prettifyMusicZone(raw: string): string {
  const first = raw.split(/[,/]/)[0].trim();
  const key = first.toLowerCase();
  if (MUSIC_ZONE_PRETTY[key]) return MUSIC_ZONE_PRETTY[key];
  if (first.includes('_')) {
    return first
      .split('_')
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  }
  return first;
}

function getWeaponStyleOptions(weaponStyle: WeaponStyle | undefined): AttackStyleOption[] {
  switch (weaponStyle) {
    case 'shortbow':
    case 'longbow':
      return [
        { style: 'accurate', name: 'Accurate', attackType: 'Ranged', xpLabel: 'Ranged XP', bonusDesc: '+3 invisible Ranged level' },
        { style: 'rapid', name: 'Rapid', attackType: 'Ranged (-1t)', xpLabel: 'Ranged XP', bonusDesc: '1 tick faster attack speed' },
        { style: 'longrange', name: 'Longrange', attackType: 'Ranged (+2r)', xpLabel: 'Rng + Def', bonusDesc: '+2 tile range, +3 Defence' },
      ];
    case 'staff':
      return [
        { style: 'accurate', name: 'Bash', attackType: 'Crush', xpLabel: 'Attack XP', bonusDesc: '+3 invisible Attack level' },
        { style: 'aggressive', name: 'Pound', attackType: 'Crush', xpLabel: 'Strength XP', bonusDesc: '+3 invisible Strength level' },
        { style: 'defensive', name: 'Focus', attackType: 'Crush', xpLabel: 'Defence XP', bonusDesc: '+3 invisible Defence level' },
        { style: 'autocast', name: 'Spell', attackType: 'Autocast', xpLabel: 'Magic XP', bonusDesc: 'Auto-casts selected combat spell' },
      ];
    case 'two_handed':
      return [
        { style: 'accurate', name: 'Chop', attackType: 'Slash', xpLabel: 'Attack XP', bonusDesc: '+3 invisible Attack level' },
        { style: 'aggressive', name: 'Slash', attackType: 'Slash', xpLabel: 'Strength XP', bonusDesc: '+3 invisible Strength level' },
        { style: 'controlled', name: 'Smash', attackType: 'Crush', xpLabel: 'Shared XP', bonusDesc: 'Crush style (+1 Atk/Str/Def)' },
        { style: 'defensive', name: 'Block', attackType: 'Slash', xpLabel: 'Defence XP', bonusDesc: '+3 invisible Defence level' },
      ];
    case 'scimitar':
    case 'longsword':
      return [
        { style: 'accurate', name: 'Chop', attackType: 'Slash', xpLabel: 'Attack XP', bonusDesc: '+3 invisible Attack level' },
        { style: 'aggressive', name: 'Slash', attackType: 'Slash', xpLabel: 'Strength XP', bonusDesc: '+3 invisible Strength level' },
        { style: 'controlled', name: 'Lunge', attackType: 'Stab', xpLabel: 'Shared XP', bonusDesc: '+1 Attack, Strength & Defence' },
        { style: 'defensive', name: 'Block', attackType: 'Slash', xpLabel: 'Defence XP', bonusDesc: '+3 invisible Defence level' },
      ];
    case 'dagger':
    case 'sword':
      return [
        { style: 'accurate', name: 'Stab', attackType: 'Stab', xpLabel: 'Attack XP', bonusDesc: '+3 invisible Attack level' },
        { style: 'aggressive', name: 'Lunge', attackType: 'Stab', xpLabel: 'Strength XP', bonusDesc: '+3 invisible Strength level' },
        { style: 'controlled', name: 'Slash', attackType: 'Slash', xpLabel: 'Shared XP', bonusDesc: '+1 Attack, Strength & Defence' },
        { style: 'defensive', name: 'Block', attackType: 'Stab', xpLabel: 'Defence XP', bonusDesc: '+3 invisible Defence level' },
      ];
    case 'mace':
      return [
        { style: 'accurate', name: 'Pound', attackType: 'Crush', xpLabel: 'Attack XP', bonusDesc: '+3 invisible Attack level' },
        { style: 'aggressive', name: 'Pummel', attackType: 'Crush', xpLabel: 'Strength XP', bonusDesc: '+3 invisible Strength level' },
        { style: 'controlled', name: 'Spike', attackType: 'Stab', xpLabel: 'Shared XP', bonusDesc: '+1 Attack, Strength & Defence' },
        { style: 'defensive', name: 'Block', attackType: 'Crush', xpLabel: 'Defence XP', bonusDesc: '+3 invisible Defence level' },
      ];
    case 'pickaxe':
      return [
        { style: 'accurate', name: 'Spike', attackType: 'Stab', xpLabel: 'Attack XP', bonusDesc: '+3 invisible Attack level' },
        { style: 'aggressive', name: 'Impale', attackType: 'Stab', xpLabel: 'Strength XP', bonusDesc: '+3 invisible Strength level' },
        { style: 'controlled', name: 'Smash', attackType: 'Crush', xpLabel: 'Shared XP', bonusDesc: '+1 Attack, Strength & Defence' },
        { style: 'defensive', name: 'Block', attackType: 'Stab', xpLabel: 'Defence XP', bonusDesc: '+3 invisible Defence level' },
      ];
    case 'axe':
    case 'battleaxe':
      return [
        { style: 'accurate', name: 'Chop', attackType: 'Slash', xpLabel: 'Attack XP', bonusDesc: '+3 invisible Attack level' },
        { style: 'aggressive', name: 'Hack', attackType: 'Slash', xpLabel: 'Strength XP', bonusDesc: '+3 invisible Strength level' },
        { style: 'controlled', name: 'Smash', attackType: 'Crush', xpLabel: 'Shared XP', bonusDesc: 'Crush style (+1 Atk/Str/Def)' },
        { style: 'defensive', name: 'Block', attackType: 'Slash', xpLabel: 'Defence XP', bonusDesc: '+3 invisible Defence level' },
      ];
    default:
      return [
        { style: 'accurate', name: 'Punch', attackType: 'Crush', xpLabel: 'Attack XP', bonusDesc: '+3 invisible Attack level' },
        { style: 'aggressive', name: 'Kick', attackType: 'Crush', xpLabel: 'Strength XP', bonusDesc: '+3 invisible Strength level' },
        { style: 'defensive', name: 'Block', attackType: 'Crush', xpLabel: 'Defence XP', bonusDesc: '+3 invisible Defence level' },
      ];
  }
}

function getCombatStyleIcon(style: CombatStyle, weaponStyle?: WeaponStyle): HudIconName {
  if (style === 'autocast' || style === 'defensive_autocast') return 'magicCast';
  if (style === 'rapid') return 'bowRapid';
  if (style === 'longrange') return 'bowLongrange';
  if (style === 'aggressive') return 'swordAggressive';
  if (style === 'controlled') return 'swordControlled';
  if (style === 'defensive') return 'swordDefensive';
  if (weaponStyle === 'shortbow' || weaponStyle === 'longbow') return 'bowRapid';
  return 'swordAccurate';
}

export interface ControlPanelCallbacks {
  onSend: (msg: C2SMessage) => void;
  onLogout: () => void;
  onOpenSkillGuide: (skillId: SkillId) => void;
  onOpenQuestJournal: (questId: QuestId) => void;
  onOpenEquipmentStats: () => void;
  onOpenPriceChecker?: () => void;
  onOpenItemsKeptOnDeath?: () => void;
  onOpenAccountSecurity?: () => void;
  onOpenAdminPanel?: () => void;
  onOpenPluginsHub?: () => void;
  onOpenSkillCalculator?: (skillId?: SkillId) => void;
  onOpenQuestHelper?: (questId: QuestId) => void;
  onExamineItem?: (itemId: string, qty?: number) => void;
  onOpenContextMenu: (clientX: number, clientY: number, options: ContextMenuOption[]) => void;
  onHoverChange?: (hover: HoverTargetInfo | null) => void;
  onRequestChatPrompt?: (req: ChatboxPromptRequest) => void;
  onGameMessage?: (text: string) => void;
  onEscapeClose?: () => boolean;
  onActiveUseChange: (active: ActiveUseTarget | null) => void;
  onSettingsChange: (settings: HudSettings) => void;
  onAudioVolumeChange: (bus: 'music' | 'sfx' | 'ambience', value: number) => void;
  onAudioMasterVolumeChange?: (value: number) => void;
  onAudioMuteToggle: (muted: boolean) => void;
  onAudioBusMuteToggle?: (bus: 'music' | 'sfx' | 'ambience', muted: boolean) => void;
  onMusicTrackSelect: (trackId: string) => void;
  onMusicAutoToggle: (auto: boolean) => void;
  onStressBots: (count: number) => void;
  onStartPm: (username: string) => void;
  onInventoryModalInteract: (slot: number, item: ItemStack, qty?: number | 'all' | 'value') => boolean;
  isModalAcceptingInventory: () => 'bank' | 'trade' | 'shop' | 'ge' | null;
  isAnyModalOrOverlayOpen?: () => boolean;
  onSfx?: (sound: string) => void;
}

export class ControlPanel {
  readonly root: HTMLDivElement;
  private readonly topRow: HTMLDivElement;
  private readonly panelFrame: HTMLDivElement;
  private readonly panelWell: HTMLDivElement;
  private readonly bottomRow: HTMLDivElement;
  private readonly mobileQuickRail: HTMLDivElement;
  private readonly mobileDropBtn: HTMLButtonElement;
  private readonly mobileOneTapBtn: HTMLButtonElement;
  private readonly tooltipEl: HTMLDivElement;

  private tabBtns = new Map<HudTabId, HTMLButtonElement>();
  private tabImgs = new Map<HudTabId, HTMLImageElement>();

  private activeTab: HudTabId = 'inventory';
  private collapsed = false;
  private flashingTab: HudTabId | null = null;
  private lastAutoReportedTutTabKey = '';
  private tutorialHighlightItems: ReadonlySet<string> | null = null;
  private tutorialHighlightSpell: string | null = null;
  private tutorialHighlightPrayer: string | null = null;
  private lastTutorialHighlightSig = '';
  private isDraggingAudioSlider = false;

  private state: FullPlayerSyncPayload | null = null;
  private settings: HudSettings;
  private audioState: HudAudioSnapshot = {
    muted: false,
    masterVolume: 0.85,
    musicVolume: 0.65,
    sfxVolume: 0.75,
    ambienceVolume: 0.55,
    musicMuted: false,
    sfxMuted: false,
    ambienceMuted: false,
    currentTrackId: 'newbie_melody',
    autoMode: true,
    unlockedTracks: ['scape_main', 'newbie_melody', 'harmony'],
  };

  private activeUse: ActiveUseTarget | null = null;
  private dragFromSlot: number | null = null;
  private hoveredSpell: SpellDef | null = null;
  private quickPrayerEditMode = false;
  private localQuickPrayers = new Set<PrayerId>();
  private friendsSubTab: 'friends' | 'ignores' = 'friends';
  private questFilter: 'all' | 'todo' | 'done' = 'all';
  private spellFilter: 'all' | 'combat' | 'teleport' | 'utility' = 'all';
  private spellCastableOnly = false;
  private settingsSubTab: 'display' | 'audio' | 'controls' = 'display';
  private musicFilter: 'all' | 'unlocked' | 'locked' = 'all';
  private musicLoop = false;
  private lastRenderedTabKey = '';
  private readonly tabScrollMemory = new Map<string, ScrollSnapshot>();
  private questHighlightItemIds: ReadonlySet<string> | null = null;
  private tutorialRawMode = false;
  private skillCalcPluginEnabled = true;
  private questHelperPluginEnabled = true;
  private autocastPickerOpen = false;
  private activeBotDemoCount = 0;
  private isAdminFlag = false;
  private shiftHeld = false;

  private keyHandler: (e: KeyboardEvent) => void;
  private keyUpHandler: (e: KeyboardEvent) => void;
  private blurHandler: () => void;
  private unsubUiMode: () => void;
  private unsubMobileToggles: () => void;
  private unsubLang: () => void;
  private settingsLangCleanup: (() => void) | null = null;

  constructor(
    anchor: HTMLElement,
    initialSettings: HudSettings,
    private readonly cb: ControlPanelCallbacks
  ) {
    this.settings = { ...initialSettings };

    this.root = document.createElement('div');
    this.root.className = 'osrs-control-panel';

    this.topRow = document.createElement('div');
    this.topRow.className = 'osrs-tab-row top-tabs';
    for (const id of TOP_TABS) {
      this.topRow.appendChild(this.createTabButton(id));
    }

    this.panelFrame = document.createElement('div');
    this.panelFrame.className = 'osrs-panel-frame osrs-stone-surface';

    this.panelWell = document.createElement('div');
    this.panelWell.className = 'osrs-panel-well';
    this.panelFrame.appendChild(this.panelWell);

    this.bottomRow = document.createElement('div');
    this.bottomRow.className = 'osrs-tab-row bottom-tabs';
    for (const id of BOTTOM_TABS) {
      this.bottomRow.appendChild(this.createTabButton(id));
    }

    // Authentic OSRS Mobile Left-Rail Quick Function Buttons (hidden on Desktop!)
    this.mobileQuickRail = document.createElement('div');
    this.mobileQuickRail.className = 'osrs-mobile-quick-rail';

    this.mobileDropBtn = document.createElement('button');
    this.mobileDropBtn.type = 'button';
    this.mobileDropBtn.dataset.mobileQuickBtn = 'tap_to_drop';
    this.mobileDropBtn.className = 'osrs-stone-tab osrs-mobile-fn-btn fn-drop';
    const tapDropLabel = t('settings.tapDrop');
    this.mobileDropBtn.title =
      tapDropLabel !== 'settings.tapDrop'
        ? tapDropLabel
        : cpL('Tap-to-Drop', 'Toque para Soltar', 'Tocar para Soltar');
    this.mobileDropBtn.innerHTML = `<span class="fn-glyph">${renderHudIcon('landDown', 13, 'osrs-hud-svg')}</span><span class="fn-lbl">${escapeHtml(cpL('Drop', 'Soltar', 'Soltar'))}</span>`;
    this.mobileDropBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      const next = !isTapToDropEnabled();
      setTapToDropEnabled(next);
      this.cb.onGameMessage?.(
        next
          ? cpL(
              'Tap-to-Drop enabled: tap inventory items to drop them.',
              'Tocar para Soltar ativado: toque nos itens da mochila para soltar.',
              'Tocar para Soltar activado: toca los objetos del inventario para soltar.'
            )
          : cpL('Tap-to-Drop disabled.', 'Tocar para Soltar desativado.', 'Tocar para Soltar desactivado.')
      );
    });

    this.mobileOneTapBtn = document.createElement('button');
    this.mobileOneTapBtn.type = 'button';
    this.mobileOneTapBtn.dataset.mobileQuickBtn = 'single_tap_menu';
    this.mobileOneTapBtn.className = 'osrs-stone-tab osrs-mobile-fn-btn fn-menu';
    const oneTapLabel = t('settings.oneTap');
    this.mobileOneTapBtn.title =
      oneTapLabel !== 'settings.oneTap'
        ? oneTapLabel
        : cpL('1-Tap Context Menu', 'Menu de 1 Toque', 'Menú de 1 Toque');
    this.mobileOneTapBtn.innerHTML = `<span class="fn-glyph">${renderHudIcon('controls', 13, 'osrs-hud-svg')}</span><span class="fn-lbl">1-Tap</span>`;
    this.mobileOneTapBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      const next = !isSingleTapMenuEnabled();
      setSingleTapMenuEnabled(next);
      this.cb.onGameMessage?.(
        next
          ? cpL('1-Tap Context Menu enabled.', 'Menu 1-Toque ativado.', 'Menú 1-Toque activado.')
          : cpL(
              '1-Tap Context Menu disabled (long-press for options).',
              'Menu 1-Toque desativado (segure para opções).',
              'Menú 1-Toque desactivado (mantén pulsado para opciones).'
            )
      );
    });

    this.mobileQuickRail.append(this.mobileDropBtn, this.mobileOneTapBtn);

    this.root.appendChild(this.topRow);
    this.root.appendChild(this.panelFrame);
    this.root.appendChild(this.bottomRow);
    this.root.appendChild(this.mobileQuickRail);
    anchor.appendChild(this.root);

    this.tooltipEl = document.createElement('div');
    this.tooltipEl.className = 'osrs-skill-tooltip';
    this.tooltipEl.style.display = 'none';
    document.body.appendChild(this.tooltipEl);

    this.keyHandler = (e: KeyboardEvent) => {
      if (e.key === 'Shift') {
        this.shiftHeld = true;
      }
      const target = e.target as HTMLElement | null;
      const typing =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target?.isContentEditable;
      if (typing) return;

      const mapped = FKEY_TO_TAB[e.key];
      if (mapped) {
        e.preventDefault();
        this.selectTab(mapped, false);
        return;
      }
      if (e.key === 'Escape') {
        if (this.activeUse) {
          e.preventDefault();
          this.clearActiveUse();
          return;
        }
        if (this.cb.onEscapeClose?.()) {
          e.preventDefault();
          return;
        }
        if (this.settings.escClosesInterface && this.activeTab !== 'inventory') {
          e.preventDefault();
          this.selectTab('inventory', false);
        }
      }
    };
    this.keyUpHandler = (e: KeyboardEvent) => {
      if (e.key === 'Shift') this.shiftHeld = false;
    };
    this.blurHandler = () => {
      this.shiftHeld = false;
    };
    window.addEventListener('keydown', this.keyHandler);
    window.addEventListener('keyup', this.keyUpHandler);
    window.addEventListener('blur', this.blurHandler);

    this.unsubUiMode = onUiModeChange(() => {
      this.syncMobileQuickButtons();
      if (this.activeTab === 'settings') this.renderActivePanel();
    });
    this.unsubMobileToggles = onMobileTogglesChange(() => {
      this.syncMobileQuickButtons();
      if (this.activeTab === 'settings' || this.activeTab === 'inventory') {
        this.renderActivePanel();
      }
    });
    this.unsubLang = onLangChange(() => {
      this.refreshTabTooltips();
      this.syncMobileQuickButtons();
      this.renderActivePanel();
    });

    spriteAtlas.onReady(() => {
      this.refreshTabIcons();
      this.renderActivePanel();
    });

    this.syncMobileQuickButtons();
    this.refreshTabIcons();
    this.updateTabStates();
    this.renderActivePanel();
  }

  private syncMobileQuickButtons(): void {
    this.mobileDropBtn.classList.toggle('active', isTapToDropEnabled());
    this.mobileOneTapBtn.classList.toggle('active', isSingleTapMenuEnabled());
    const tapDropLabel = t('settings.tapDrop');
    this.mobileDropBtn.title =
      tapDropLabel !== 'settings.tapDrop'
        ? tapDropLabel
        : cpL('Tap-to-Drop', 'Toque para Soltar', 'Tocar para Soltar');
    const oneTapLabel = t('settings.oneTap');
    this.mobileOneTapBtn.title =
      oneTapLabel !== 'settings.oneTap'
        ? oneTapLabel
        : cpL('1-Tap Context Menu', 'Menu de 1 Toque', 'Menú de 1 Toque');
    const dropLbl = this.mobileDropBtn.querySelector('.fn-lbl');
    if (dropLbl) dropLbl.textContent = t('hud.tapToDrop');
  }

  private refreshTabTooltips(): void {
    for (const [id, btn] of this.tabBtns) {
      btn.title = getLocalizedTabLabel(id);
    }
  }

  setCollapsed(collapsed: boolean): void {
    this.collapsed = collapsed;
    this.panelFrame.classList.toggle('collapsed', this.collapsed);
    this.updateTabStates();
  }

  isCollapsed(): boolean {
    return this.collapsed;
  }

  private createTabButton(id: HudTabId): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'osrs-stone-tab';
    btn.dataset.tab = id;
    btn.title = getLocalizedTabLabel(id);

    const img = document.createElement('img');
    img.className = 'osrs-crisp';
    img.alt = id;
    btn.appendChild(img);

    btn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.selectTab(id, true);
    });

    this.tabBtns.set(id, btn);
    this.tabImgs.set(id, img);
    return btn;
  }

  private refreshTabIcons(): void {
    for (const [id, img] of this.tabImgs) {
      img.src = spriteAtlas.getUiIconUrl(`tab_${id}`);
    }
  }

  selectTab(tabId: HudTabId, allowToggleCollapse = false): void {
    if (
      allowToggleCollapse &&
      (this.settings.screenMode === 'resizable' || isMobileMode()) &&
      this.activeTab === tabId
    ) {
      this.collapsed = !this.collapsed;
      this.panelFrame.classList.toggle('collapsed', this.collapsed);
    } else {
      this.activeTab = tabId;
      this.collapsed = false;
      this.panelFrame.classList.remove('collapsed');
    }

    if (this.flashingTab === tabId || (this.state && this.state.tutorialStep < 25)) {
      this.cb.onSend({ t: 'tutorial_tab_opened', tab: tabId });
      if (this.flashingTab === tabId) {
        this.flashingTab = null;
      }
    }

    this.hideTooltip();
    this.updateTabStates();
    this.renderActivePanel();
  }

  setFlashingTab(tabId: HudTabId | null): void {
    // Never flash a tab that is ALREADY open and visible! Auto-acknowledge it cleanly so
    // Tutorial Island never gets stuck flashing an already-active tab (e.g. Inventory).
    if (tabId !== null && tabId === this.activeTab && !this.collapsed) {
      this.flashingTab = null;
      const key = `${this.state?.tutorialStep ?? -1}:${tabId}`;
      if (this.lastAutoReportedTutTabKey !== key) {
        this.lastAutoReportedTutTabKey = key;
        this.cb.onSend({ t: 'tutorial_tab_opened', tab: tabId });
      }
      this.updateTabStates();
      return;
    }
    if (tabId === null) {
      this.lastAutoReportedTutTabKey = '';
    }
    this.flashingTab = tabId;
    this.updateTabStates();
  }

  setTutorialHighlights(hint: HintArrowState | null): void {
    const items =
      hint?.highlightItems && hint.highlightItems.length > 0 ? hint.highlightItems : null;
    const spell = hint?.highlightSpell ?? null;
    const prayer = hint?.highlightPrayer ?? null;
    const sig = `${items ? items.join(',') : ''}|${spell ?? ''}|${prayer ?? ''}`;
    if (sig === this.lastTutorialHighlightSig) return;
    this.lastTutorialHighlightSig = sig;
    this.tutorialHighlightItems = items ? new Set(items) : null;
    this.tutorialHighlightSpell = spell;
    this.tutorialHighlightPrayer = prayer;
    if (
      this.activeTab === 'inventory' ||
      this.activeTab === 'magic' ||
      this.activeTab === 'prayer'
    ) {
      this.renderActivePanel();
    }
  }

  openQuickPrayerSetup(): void {
    this.quickPrayerEditMode = true;
    this.selectTab('prayer', false);
  }

  getActiveUseTarget(): ActiveUseTarget | null {
    return this.activeUse;
  }

  clearActiveUse(): void {
    if (!this.activeUse) return;
    this.activeUse = null;
    this.cb.onActiveUseChange(null);
    if (this.activeTab === 'inventory' || this.activeTab === 'magic') {
      this.renderActivePanel();
    }
  }

  setState(state: FullPlayerSyncPayload): void {
    this.state = state;
    if (this.localQuickPrayers.size === 0 && state.quickPrayers.length > 0) {
      for (const p of state.quickPrayers) this.localQuickPrayers.add(p);
    }
    this.renderActivePanel();
  }

  setSettings(settings: HudSettings): void {
    this.settings = { ...settings };
    if (this.settings.screenMode === 'fixed' && this.collapsed) {
      this.collapsed = false;
      this.panelFrame.classList.remove('collapsed');
    }
    if (this.activeTab === 'settings') {
      this.renderActivePanel();
    }
  }

  setAudioSnapshot(audio: Partial<HudAudioSnapshot>): void {
    this.audioState = { ...this.audioState, ...audio };
    if (this.activeTab === 'settings') {
      // Never rebuild DOM mid-drag (preserves slider pointer capture & zero scroll jump!)
      if (
        this.isDraggingAudioSlider ||
        (document.activeElement instanceof HTMLInputElement &&
          document.activeElement.classList.contains('osrs-audio-slider'))
      ) {
        return;
      }
      this.renderActivePanel();
    } else if (this.activeTab === 'music') {
      this.renderActivePanel();
    }
  }

  private updateTabStates(): void {
    for (const [id, btn] of this.tabBtns) {
      const isActiveOpen = id === this.activeTab && !this.collapsed;
      btn.classList.toggle('active', isActiveOpen);
      btn.classList.toggle('flashing', id === this.flashingTab && !isActiveOpen);
    }
  }

  private showTooltip(clientX: number, clientY: number, html: string): void {
    this.tooltipEl.innerHTML = html;
    this.tooltipEl.style.display = 'block';
    const rect = this.tooltipEl.getBoundingClientRect();
    const x = Math.min(window.innerWidth - rect.width - 8, Math.max(8, clientX - rect.width - 10));
    const y = Math.min(window.innerHeight - rect.height - 8, Math.max(8, clientY - 12));
    this.tooltipEl.style.left = `${x}px`;
    this.tooltipEl.style.top = `${y}px`;
  }

  private hideTooltip(): void {
    this.tooltipEl.style.display = 'none';
  }

  private renderActivePanel(): void {
    this.hideTooltip();
    const tabKey = `${this.activeTab}:${this.settingsSubTab}:${this.friendsSubTab}`;
    const sameTab = this.lastRenderedTabKey === tabKey;
    const prevUiSnap = sameTab ? captureUiPreservation(this.panelWell) : null;
    if (this.lastRenderedTabKey) {
      const prevScroll = prevUiSnap ? prevUiSnap.scroll : captureScrollState(this.panelWell);
      if (prevScroll.entries.size > 0) {
        this.tabScrollMemory.set(this.lastRenderedTabKey, prevScroll);
      }
    }
    this.lastRenderedTabKey = tabKey;

    if (this.settingsLangCleanup) {
      this.settingsLangCleanup();
      this.settingsLangCleanup = null;
    }
    this.panelWell.innerHTML = '';

    switch (this.activeTab) {
      case 'combat':
        this.renderCombatTab();
        break;
      case 'skills':
        this.renderSkillsTab();
        break;
      case 'quests':
        this.renderQuestsTab();
        break;
      case 'inventory':
        this.renderInventoryTab();
        break;
      case 'equipment':
        this.renderEquipmentTab();
        break;
      case 'prayer':
        this.renderPrayerTab();
        break;
      case 'magic':
        this.renderMagicTab();
        break;
      case 'clan':
        this.renderClanTab();
        break;
      case 'friends':
        this.renderFriendsTab();
        break;
      case 'account':
        this.renderAccountTab();
        break;
      case 'logout':
        this.renderLogoutTab();
        break;
      case 'settings':
        this.renderSettingsTab();
        break;
      case 'emotes':
        this.renderEmotesTab();
        break;
      case 'music':
        this.renderMusicTab();
        break;
    }

    if (prevUiSnap) {
      restoreUiPreservation(this.panelWell, prevUiSnap);
    } else {
      const remembered = this.tabScrollMemory.get(tabKey);
      if (remembered) {
        restoreScrollState(this.panelWell, remembered);
      }
    }
  }

  // =========================================================================
  // 1. COMBAT OPTIONS (Authentic OSRS Styles, Staff Autocast Picker, Spec Gate)
  // =========================================================================
  private renderCombatTab(): void {
    const s = this.state;
    const weaponStack = s?.equipment.weapon;
    const weaponDef = weaponStack ? getItem(weaponStack.itemId) : undefined;
    const weaponStyle = weaponDef?.weaponStyle;

    const lang = getLang();
    const head = document.createElement('div');
    head.className = 'osrs-combat-header';
    head.textContent =
      weaponDef?.name ??
      (lang === 'pt-BR' ? 'Desarmado' : lang === 'es' ? 'Desarmado' : 'Unarmed');
    this.panelWell.appendChild(head);

    const sub = document.createElement('div');
    sub.className = 'osrs-combat-sub';
    sub.textContent = t('hud.combatLevel', { lvl: s?.combatLevel ?? 3 });
    this.panelWell.appendChild(sub);

    // Inline Staff Autocast Spell Picker overlay when active
    if (weaponStyle === 'staff' && this.autocastPickerOpen) {
      const magicLvl = s?.skills.magic.boostedLevel ?? 1;
      const pickWrap = document.createElement('div');
      pickWrap.className = 'osrs-autocast-picker';
      const pickTitle =
        lang === 'pt-BR'
          ? 'Escolher Feitiço Automático'
          : lang === 'es'
            ? 'Elegir Hechizo Automático'
            : 'Choose Autocast Spell';
      pickWrap.innerHTML = `<div class="osrs-p11 osrs-shadow" style="color:#FF981F;text-align:center;font-weight:700;margin-bottom:4px">${escapeHtml(pickTitle)}</div>`;
      const spGrid = document.createElement('div');
      spGrid.className = 'osrs-autocast-grid';
      for (const sp of SPELLS) {
        if (!sp.autocastable) continue;
        const ok = magicLvl >= sp.level;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `osrs-spell-btn${!ok ? ' uncastable' : ''}${s?.autocastSpell === sp.id ? ' autocast' : ''}`;
        btn.title = `${sp.name} (Lvl ${sp.level})`;
        const img = document.createElement('img');
        img.className = 'osrs-crisp';
        img.src = spriteAtlas.getUiIconUrl(`spell_${sp.id}`);
        btn.appendChild(img);
        btn.addEventListener('click', () => {
          this.cb.onSfx?.('ui_click');
          this.autocastPickerOpen = false;
          this.cb.onSend({ t: 'set_autocast', spellId: sp.id });
          this.cb.onSend({ t: 'set_combat_style', style: 'autocast' });
          this.renderActivePanel();
        });
        spGrid.appendChild(btn);
      }
      pickWrap.appendChild(spGrid);
      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'osrs-stone-btn';
      cancelBtn.style.width = '100%';
      cancelBtn.style.marginTop = '6px';
      cancelBtn.textContent = t('login.cancel');
      cancelBtn.addEventListener('click', () => {
        this.autocastPickerOpen = false;
        this.renderActivePanel();
      });
      pickWrap.appendChild(cancelBtn);
      this.panelWell.appendChild(pickWrap);
      return;
    }

    const grid = document.createElement('div');
    grid.className = 'osrs-style-grid';
    const styles = getWeaponStyleOptions(weaponStyle);
    const activeStyle = s?.combatStyle ?? 'accurate';

    for (const opt of styles) {
      const card = document.createElement('div');
      card.className = `osrs-style-card${activeStyle === opt.style ? ' active' : ''}`;
      const localizedStyleLabel =
        opt.style === 'accurate' ||
        opt.style === 'aggressive' ||
        opt.style === 'defensive' ||
        opt.style === 'controlled' ||
        opt.style === 'rapid' ||
        opt.style === 'longrange'
          ? t(`combat.${opt.style}`)
          : opt.name;
      const locAttackType = localizeAttackType(opt.attackType);
      const locXpLabel = localizeXpLabel(opt.xpLabel);
      const locBonusDesc = localizeBonusDesc(opt.bonusDesc);
      const spellNote =
        opt.style === 'autocast' && s?.autocastSpell
          ? SPELLS.find((sp) => sp.id === s.autocastSpell)?.name ?? t('spellbook.autoCast')
          : opt.style === 'autocast'
            ? t('spellbook.autoCast')
            : locAttackType;
      const styleIcon = getCombatStyleIcon(opt.style, weaponStyle);
      card.innerHTML = `
        <div class="style-hdr">${renderHudIcon(styleIcon, 14, 'osrs-hud-svg')}<span class="style-name" title="${escapeHtml(localizedStyleLabel)}">${escapeHtml(localizedStyleLabel)}</span></div>
        <div class="style-meta">${escapeHtml(spellNote)}</div>
        <div class="style-meta" style="color:#FFFF90">${escapeHtml(locXpLabel)}</div>
      `;
      card.addEventListener('mousemove', (e) => {
        this.showTooltip(
          e.clientX,
          e.clientY,
          `<strong>${escapeHtml(localizedStyleLabel)}</strong> (${escapeHtml(locAttackType)})<br/>${escapeHtml(locXpLabel)}<br/><span style="color:#4a3518">${escapeHtml(locBonusDesc)}</span>`
        );
      });
      card.addEventListener('mouseleave', () => this.hideTooltip());
      card.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        if (weaponStyle === 'staff' && opt.style === 'autocast') {
          this.autocastPickerOpen = true;
          this.renderActivePanel();
          return;
        }
        this.cb.onSend({ t: 'set_combat_style', style: opt.style });
      });
      grid.appendChild(card);
    }
    this.panelWell.appendChild(grid);

    // Defensive Autocast button for Staves
    if (weaponStyle === 'staff') {
      const defCastBtn = document.createElement('button');
      defCastBtn.type = 'button';
      const isDefCast = activeStyle === 'defensive_autocast';
      defCastBtn.className = `osrs-stone-btn osrs-btn-with-icon${isDefCast ? ' active' : ''}`;
      defCastBtn.style.width = '100%';
      defCastBtn.style.marginBottom = '4px';
      defCastBtn.style.fontSize = '10px';
      const defCastLbl = s?.autocastSpell
        ? `${lang === 'pt-BR' ? 'Autocast Def.' : lang === 'es' ? 'Autocast Def.' : 'Def. Autocast'}: ${SPELLS.find((sp) => sp.id === s.autocastSpell)?.name ?? 'Spell'}`
        : lang === 'pt-BR'
          ? 'Escolher Feitiço (Magia + Def)'
          : lang === 'es'
            ? 'Elegir Hechizo (Magia + Def)'
            : 'Choose Spell (Magic + Def)';
      defCastBtn.innerHTML = `${renderHudIcon('magicCast', 13, 'osrs-hud-svg')}<span>${escapeHtml(defCastLbl)}</span>`;
      defCastBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        if (!s?.autocastSpell) {
          this.autocastPickerOpen = true;
          this.renderActivePanel();
        } else {
          this.cb.onSend({ t: 'set_combat_style', style: 'defensive_autocast' });
        }
      });
      this.panelWell.appendChild(defCastBtn);
    }

    // Auto-Retaliate Toggle
    const autoBtn = document.createElement('button');
    autoBtn.type = 'button';
    const autoOn = s?.autoRetaliate ?? true;
    autoBtn.className = `osrs-stone-btn osrs-btn-with-icon${autoOn ? ' active' : ''}`;
    autoBtn.style.width = '100%';
    autoBtn.style.height = '28px';
    autoBtn.style.marginBottom = '6px';
    autoBtn.innerHTML = `${renderHudIcon('autoRetaliate', 14, 'osrs-hud-svg')}<span>${escapeHtml(t('combat.autoRetaliate'))}: ${escapeHtml(cpOnOff(autoOn))}</span>`;
    autoBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.cb.onSend({ t: 'toggle_auto_retaliate', enabled: !autoOn });
    });
    this.panelWell.appendChild(autoBtn);

    // Special Attack Bar (ONLY shown when equipped weapon has a special attack, per authentic OSRS!)
    const specDef = weaponDef?.specialAttack;
    if (specDef) {
      const specPct = Math.max(0, Math.min(100, Math.round(s?.specialEnergy ?? 100)));
      const specArmed = s?.specArmed ?? false;
      const canSpec = specPct >= specDef.energyCost;
      const specBar = document.createElement('div');
      specBar.className = `osrs-spec-bar${specArmed ? ' armed' : ''}${canSpec ? ' can-spec' : ' low-spec'}`;
      specBar.title = `${specDef.name} — ${specDef.energyCost}% Special Attack Energy`;

      const effects: string[] = [];
      if (specDef.clawFourHit) {
        effects.push('4-hit rapid cascade strike');
      } else if (specDef.hits === 2) {
        effects.push(specDef.id === 'descent_of_darkness' ? 'Twin boosted shadow arrows' : 'Double strike (2 hits)');
      }
      if (specDef.instantHit) effects.push('Instant extra attack');
      if (specDef.accuracyMult > 1) {
        effects.push(
          specDef.accuracyMult >= 2
            ? `${specDef.accuracyMult}× Accuracy`
            : `+${Math.round((specDef.accuracyMult - 1) * 100)}% Accuracy`
        );
      }
      if (specDef.damageMult > 1) {
        const pct = Math.round((specDef.damageMult - 1) * 1000) / 10;
        effects.push(`+${pct}% Max Hit`);
      }
      if (specDef.boostStrPct) {
        const pct = specDef.boostStrPct <= 1 ? Math.round(specDef.boostStrPct * 100) : Math.round(specDef.boostStrPct);
        effects.push(`+${pct}% Strength Boost`);
      }
      if (specDef.healsPct) {
        const hpPct = specDef.healsPct <= 1 ? Math.round(specDef.healsPct * 100) : Math.round(specDef.healsPct);
        effects.push(`Heals ${hpPct}% dmg HP & ${Math.round(hpPct / 2)}% Prayer`);
      }
      if (specDef.drainsDef) {
        effects.push('Drains target Defence by damage dealt');
      }
      if (specDef.freezesTicks) {
        effects.push(`Freezes target (${Math.round(specDef.freezesTicks * 0.6)}s)`);
      }
      if (specDef.drainRunPct) {
        const pct = specDef.drainRunPct <= 1 ? Math.round(specDef.drainRunPct * 100) : Math.round(specDef.drainRunPct);
        effects.push(`Drains ${pct}% Run Energy`);
      }
      if (specDef.disablesProtectionPvp) {
        effects.push('Disables Protection Prayers');
      }
      const effectSummary = effects.length > 0 ? effects.join(' · ') : 'Enhanced special strike';
      const statusHtml = specArmed
        ? `<span style="color:#008080;font-weight:700">ARMED — Next attack uses special!</span>`
        : canSpec
          ? `<span style="color:#006600;font-weight:700">Ready — Click to arm (${specDef.energyCost}% energy)</span>`
          : `<span style="color:#990000;font-weight:700">Need ${specDef.energyCost}% energy (currently ${specPct}%)</span>`;

      specBar.innerHTML = `
        <div class="osrs-spec-fill" style="width:${specPct}%"></div>
        <div class="osrs-spec-label">${renderHudIcon('specialAttack', 13, 'osrs-hud-svg')}<span>${escapeHtml(specDef.name)}: ${specPct}% (${specDef.energyCost}%)</span></div>
      `;
      specBar.addEventListener('mouseenter', () => {
        this.cb.onHoverChange?.({
          verb: specArmed ? 'Cancel' : 'Use',
          targetName: `${specDef.name} (${specDef.energyCost}%)`,
          targetKind: 'none',
        });
      });
      specBar.addEventListener('mousemove', (e) => {
        this.showTooltip(
          e.clientX,
          e.clientY,
          `<strong>${escapeHtml(specDef.name)}</strong> (${specDef.energyCost}% Energy)<br/>` +
            `${escapeHtml(effectSummary)}<br/>${statusHtml}`
        );
      });
      specBar.addEventListener('mouseleave', () => {
        this.hideTooltip();
        this.cb.onHoverChange?.(null);
      });
      specBar.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.cb.onSend({ t: 'toggle_special' });
      });
      this.panelWell.appendChild(specBar);
    }

    const catFooter = document.createElement('div');
    catFooter.className = 'osrs-p11 osrs-shadow';
    catFooter.style.marginTop = 'auto';
    catFooter.style.textAlign = 'center';
    catFooter.style.color = '#C9B992';
    catFooter.textContent = `${cpL('Category', 'Categoria', 'Categoría')}: ${getWeaponCategoryLabel(weaponStyle)}`;
    this.panelWell.appendChild(catFooter);
  }

  // =========================================================================
  // 2. SKILLS (3-Col x 8-Row Authentic 23-Skill Grid + Total Level + Skill Guide)
  // =========================================================================
  private renderSkillsTab(): void {
    const skills: PlayerSkills | undefined = this.state?.skills;
    const grid = document.createElement('div');
    grid.className = 'osrs-skills-grid';

    const f2pSkillIds = new Set<SkillId>([
      'attack',
      'defence',
      'strength',
      'hitpoints',
      'ranged',
      'prayer',
      'magic',
      'cooking',
      'woodcutting',
      'fishing',
      'firemaking',
      'crafting',
      'smithing',
      'mining',
      'runecrafting',
    ]);
    for (const id of SKILL_IDS) {
      const meta = SKILL_META[id];
      const st = skills?.[id] ?? { xpTenths: id === 'hitpoints' ? 11540 : 0, level: id === 'hitpoints' ? 10 : 1, boostedLevel: id === 'hitpoints' ? 10 : 1 };

      const cell = document.createElement('div');
      cell.className = `osrs-skill-cell${meta.playable ? '' : ' non-playable'}`;

      const icon = document.createElement('img');
      icon.className = 'osrs-crisp';
      icon.src = spriteAtlas.getUiIconUrl(`skill_${id}`);

      const topColor =
        st.boostedLevel > st.level ? '#00FF00' : st.boostedLevel < st.level ? '#FF3838' : '#FFFF00';
      const nums = document.createElement('div');
      nums.className = 'osrs-skill-nums';
      nums.innerHTML = `
        <span class="lvl-top" style="color:${topColor}">${st.boostedLevel}</span>
        <span class="lvl-slash">/</span>
        <span class="lvl-bot">${st.level}</span>
      `;

      cell.appendChild(icon);
      cell.appendChild(nums);

      cell.addEventListener('mousemove', (e) => {
        const xp = Math.floor(st.xpTenths / 10);
        const curLvl = levelForXp(xp);
        const nextXp = curLvl >= 99 ? xp : xpForLevel(curLvl + 1);
        const rem = xpToNextLevel(xp);
        const skName = tSkill(id) || meta.name;
        const tag = meta.playable
          ? f2pSkillIds.has(id)
            ? t('wiki.skills.playable')
            : cpL('Bonus', 'Bônus', 'Bono')
          : t('wiki.skills.comingSoon');
        this.showTooltip(
          e.clientX,
          e.clientY,
          `<strong>${escapeHtml(skName)}: ${st.boostedLevel}/${st.level}</strong> <span style="color:#666">(${escapeHtml(tag)})</span><br/>` +
            `XP: ${formatNumber(xp)}<br/>` +
            (curLvl < 99
              ? `${escapeHtml(t('skillguide.level'))} ${curLvl + 1}: ${formatNumber(nextXp)} (−${formatNumber(rem)})`
              : escapeHtml(cpL('Level 99!', 'Nível 99!', '¡Nivel 99!'))) +
            `<br/><em style="color:#444">${escapeHtml(t('skillguide.title', { skill: skName }))}</em>`
        );
      });
      cell.addEventListener('mouseleave', () => {
        this.hideTooltip();
        this.cb.onHoverChange?.(null);
      });
      cell.addEventListener('mouseenter', () => {
        this.cb.onHoverChange?.({
          verb: 'View',
          targetName: t('skillguide.title', { skill: tSkill(id) || meta.name }),
          targetKind: 'none',
        });
      });
      cell.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.hideTooltip();
        this.cb.onOpenSkillGuide(id);
      });
      cell.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        this.hideTooltip();
        const opts: ContextMenuOption[] = [
          {
            verb: 'View',
            targetName: t('skillguide.title', { skill: tSkill(id) || meta.name }),
            onSelect: () => this.cb.onOpenSkillGuide(id),
          },
        ];
        if (!this.tutorialRawMode && this.skillCalcPluginEnabled && this.cb.onOpenSkillCalculator) {
          opts.push({
            verb: 'Calculate',
            targetName: tSkill(id) || meta.name,
            onSelect: () => this.cb.onOpenSkillCalculator?.(id),
          });
        }
        this.cb.onOpenContextMenu(e.clientX, e.clientY, opts);
      });

      grid.appendChild(cell);
    }

    const tot = document.createElement('div');
    tot.className = 'osrs-total-cell';
    const totLvl = skills ? totalLevel(skills) : 32;
    const totXp = skills ? totalXp(skills) : 1154;
    tot.innerHTML = `<span style="color:#FF981F;font-size:9px">${escapeHtml(t('hud.totalLevel', { lvl: totLvl }))}</span>`;
    tot.addEventListener('mousemove', (e) => {
      this.showTooltip(
        e.clientX,
        e.clientY,
        `<strong>${escapeHtml(t('hud.totalLevel', { lvl: totLvl }))}</strong><br/>XP: ${formatNumber(totXp)}`
      );
    });
    tot.addEventListener('mouseleave', () => this.hideTooltip());
    grid.appendChild(tot);

    this.panelWell.appendChild(grid);

    if (!this.tutorialRawMode && this.skillCalcPluginEnabled && this.cb.onOpenSkillCalculator) {
      const calcBtn = document.createElement('button');
      calcBtn.type = 'button';
      calcBtn.className = 'osrs-stone-btn osrs-btn-with-icon osrs-skills-calc-btn';
      calcBtn.dataset.openSkillCalc = 'true';
      const calcLbl =
        getLang() === 'pt-BR'
          ? 'Calculadora de Perícias'
          : getLang() === 'es'
            ? 'Calculadora de Habilidades'
            : 'Skill Calculator';
      calcBtn.innerHTML = `${renderHudIcon('calc', 13, 'osrs-hud-svg')}<span>${escapeHtml(calcLbl)}</span>`;
      calcBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.cb.onOpenSkillCalculator?.();
      });
      this.panelWell.appendChild(calcBtn);
    }
  }

  // =========================================================================
  // 3. QUESTS (All 25 Quests / 52 QP Dynamic + Filter + Tutorial Progress)
  // =========================================================================
  private renderQuestsTab(): void {
    const s = this.state;
    const qp = s?.questPoints ?? 0;

    const header = document.createElement('div');
    header.className = 'osrs-quest-header';
    header.innerHTML = `<span>${escapeHtml(t('tab.quests'))}</span><span style="color:#FFFF00">${escapeHtml(
      t('hud.questPoints', { qp, max: MAX_QUEST_POINTS })
    )}</span>`;
    this.panelWell.appendChild(header);

    const filterRow = document.createElement('div');
    filterRow.className = 'osrs-mini-filter-row';
    const fTitle = document.createElement('span');
    fTitle.className = 'osrs-p11 osrs-shadow';
    fTitle.style.color = '#FF981F';
    fTitle.style.fontWeight = '700';
    fTitle.textContent = `${t('tab.quests')} (${QUESTS.length})`;
    filterRow.appendChild(fTitle);

    const fBtns = document.createElement('div');
    fBtns.style.display = 'flex';
    fBtns.style.gap = '2px';
    const lang = getLang();
    for (const [id, lbl] of [
      ['all', t('wiki.filter.all')],
      ['todo', lang === 'pt-BR' ? 'Fazer' : lang === 'es' ? 'Pend.' : 'Todo'],
      ['done', lang === 'pt-BR' ? 'Feitas' : lang === 'es' ? 'Hechas' : 'Done'],
    ] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `osrs-stone-btn${this.questFilter === id ? ' active' : ''}`;
      b.style.padding = '1px 4px';
      b.style.fontSize = '9px';
      b.textContent = lbl;
      b.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.questFilter = id;
        this.renderActivePanel();
      });
      fBtns.appendChild(b);
    }
    filterRow.appendChild(fBtns);
    this.panelWell.appendChild(filterRow);

    const list = document.createElement('div');
    list.className = 'osrs-quest-list osrs-scroll';
    list.style.minHeight = '0';

    const bonusQuestIds = new Set<QuestId>(['druidic_ritual', 'lost_city', 'warriors_guild_defenders']);
    for (const q of QUESTS) {
      const stage = s?.quests?.[q.id] ?? 0;
      const done = stage >= q.completeStage;
      if (this.questFilter === 'todo' && done) continue;
      if (this.questFilter === 'done' && !done) continue;
      const cls = done ? 'complete' : stage > 0 ? 'in-progress' : 'not-started';
      const isBonus = bonusQuestIds.has(q.id);
      const locQ = tQuest(q.id);
      const qName = locQ?.name ?? q.name;
      const row = document.createElement('div');
      row.className = `osrs-quest-row ${cls}`;
      row.dataset.questId = q.id;
      const nameSpan = document.createElement('span');
      nameSpan.className = 'osrs-quest-row-name';
      nameSpan.innerHTML = isBonus
        ? `${escapeHtml(qName)} ${renderHudIcon('questStar', 11, 'osrs-hud-svg')}`
        : escapeHtml(qName);
      row.appendChild(nameSpan);
      if (!this.tutorialRawMode && this.questHelperPluginEnabled && this.cb.onOpenQuestHelper) {
        const helpBtn = document.createElement('button');
        helpBtn.type = 'button';
        helpBtn.className = 'osrs-quest-helper-mini-btn';
        helpBtn.dataset.questHelperBtn = q.id;
        helpBtn.textContent = lang === 'pt-BR' ? 'Guia' : lang === 'es' ? 'Guía' : 'Helper';
        helpBtn.title = `${qName} — ${cpL('Quest Helper', 'Guia de Missões', 'Asistente de Misiones')}`;
        helpBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          this.cb.onSfx?.('ui_click');
          this.cb.onOpenQuestHelper?.(q.id);
        });
        row.appendChild(helpBtn);
      }
      row.title = `${qName} (${q.rewards.questPoints} ${t('wiki.quests.colQp')})`;
      row.addEventListener('mouseenter', () =>
        this.cb.onHoverChange?.({ verb: 'Read', targetName: qName, targetKind: 'none' })
      );
      row.addEventListener('mouseleave', () => this.cb.onHoverChange?.(null));
      row.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.cb.onOpenQuestJournal(q.id);
      });
      row.addEventListener('contextmenu', (ev) => {
        if (this.tutorialRawMode || !this.questHelperPluginEnabled || !this.cb.onOpenQuestHelper) return;
        ev.preventDefault();
        this.cb.onOpenContextMenu(ev.clientX, ev.clientY, [
          {
            verb: 'Read',
            targetName: qName,
            onSelect: () => this.cb.onOpenQuestJournal(q.id),
          },
          {
            verb: 'Helper',
            targetName: qName,
            onSelect: () => this.cb.onOpenQuestHelper?.(q.id),
          },
        ]);
      });
      list.appendChild(row);
    }
    this.panelWell.appendChild(list);

    // Tutorial Island Progress Card (auto-hidden once graduated at step 25 so all quests breathe!)
    const step = s?.tutorialStep ?? 0;
    if (step < 25) {
      const stepMeta = TUTORIAL_STEPS[step] ?? TUTORIAL_STEPS[25];
      const locTut = tTutorial(step);
      const pct = Math.min(100, Math.round((step / 25) * 100));
      const card = document.createElement('div');
      card.className = 'osrs-tutorial-card';
      card.innerHTML = `
        <div style="display:flex;justify-content:space-between;color:#FF981F;font-weight:700">
          <span>Tutorial Island</span>
          <span>${stepMeta.stage}/9</span>
        </div>
        <div class="osrs-progress-bar"><div class="osrs-progress-fill" style="width:${pct}%"></div></div>
        <div style="font-size:10px;color:#DDD2B5">${escapeHtml(locTut?.title ?? stepMeta.title)}</div>
      `;
      const skipBtn = document.createElement('button');
      skipBtn.type = 'button';
      skipBtn.className = 'osrs-stone-btn';
      skipBtn.dataset.skipTutorialBtn = 'quests';
      skipBtn.style.width = '100%';
      skipBtn.style.marginTop = '4px';
      skipBtn.textContent = `${t('settings.skipTutorialNow')} (Lumbridge)`;
      skipBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        skipBtn.disabled = true;
        this.cb.onSend({ t: 'skip_tutorial' });
      });
      card.appendChild(skipBtn);
      this.panelWell.appendChild(card);
    }
  }

  setTutorialRawMode(active: boolean): void {
    const next = Boolean(active);
    if (this.tutorialRawMode === next) return;
    this.tutorialRawMode = next;
    if (this.activeTab === 'skills' || this.activeTab === 'quests' || this.activeTab === 'settings') {
      this.renderActivePanel();
    }
  }

  setPluginVisibility(opts: { skillCalculator: boolean; questHelper: boolean }): void {
    const nextCalc = Boolean(opts.skillCalculator);
    const nextQh = Boolean(opts.questHelper);
    const changed = nextCalc !== this.skillCalcPluginEnabled || nextQh !== this.questHelperPluginEnabled;
    this.skillCalcPluginEnabled = nextCalc;
    this.questHelperPluginEnabled = nextQh;
    if (changed && (this.activeTab === 'skills' || this.activeTab === 'quests')) {
      this.renderActivePanel();
    }
  }

  // =========================================================================
  // 4. INVENTORY (4x7 = 28 slots, drag-reorder, Use <Item> ->, Bank Notes!)
  // =========================================================================
  setQuestHighlightItemIds(ids: ReadonlySet<string> | null): void {
    this.questHighlightItemIds = ids && ids.size > 0 ? ids : null;
    if (this.activeTab === 'inventory') {
      this.renderActivePanel();
    }
  }

  private renderInventoryTab(): void {
    const inv = this.state?.inventory ?? new Array<ItemStack | null>(INVENTORY_SIZE).fill(null);
    const grid = document.createElement('div');
    grid.className = 'osrs-inv-grid';

    for (let slot = 0; slot < INVENTORY_SIZE; slot++) {
      const stack = inv[slot] ?? null;
      const cell = document.createElement('div');
      cell.className = 'osrs-inv-slot';
      cell.dataset.slot = `${slot}`;

      if (
        this.activeUse?.kind === 'item' &&
        this.activeUse.invSlot === slot &&
        stack
      ) {
        cell.classList.add('selected-use');
      }

      // Drag-and-drop reorder
      cell.draggable = !!stack;
      cell.addEventListener('dragstart', (e) => {
        if (!stack) return;
        this.dragFromSlot = slot;
        e.dataTransfer?.setData('text/plain', `${slot}`);
      });
      cell.addEventListener('dragover', (e) => {
        if (this.dragFromSlot !== null) {
          e.preventDefault();
          cell.classList.add('drag-over');
        }
      });
      cell.addEventListener('dragleave', () => {
        cell.classList.remove('drag-over');
      });
      cell.addEventListener('drop', (e) => {
        e.preventDefault();
        cell.classList.remove('drag-over');
        const from = this.dragFromSlot;
        this.dragFromSlot = null;
        if (from !== null && from !== slot) {
          this.cb.onSfx?.('ui_click');
          this.cb.onSend({ t: 'inv_swap', fromSlot: from, toSlot: slot });
        }
      });
      cell.addEventListener('dragend', () => {
        this.dragFromSlot = null;
      });

      if (stack) {
        const def = getItem(stack.itemId);
        const itemName = def?.name ?? stack.itemId;
        if (this.questHighlightItemIds?.has(stack.itemId)) {
          cell.classList.add('rl-quest-item-hl');
          cell.dataset.questItemHl = stack.itemId;
        }
        if (this.tutorialHighlightItems?.has(stack.itemId)) {
          cell.classList.add('osrs-tut-item-flash');
          cell.dataset.tutHighlightItem = stack.itemId;
        }
        cell.title = stack.noted ? `${itemName} (Bank Note)` : itemName;

        const img = document.createElement('img');
        img.className = 'osrs-item-icon osrs-crisp';
        img.src = spriteAtlas.getItemIconUrl(stack.itemId, {
          qty: stack.qty,
          noted: !!stack.noted,
        });
        cell.appendChild(img);

        const qtyBadge = formatOsrsStack(stack.qty, !!(def?.stackable || stack.noted));
        if (qtyBadge) {
          const span = document.createElement('span');
          span.className = 'osrs-stack-qty';
          span.style.color = qtyBadge.color;
          span.textContent = qtyBadge.text;
          cell.appendChild(span);
        }

        cell.addEventListener('mouseenter', (e) => {
          const modalKind = this.cb.isModalAcceptingInventory();
          let verb = this.getDisplayInventoryVerb(stack);
          if (this.activeUse?.kind === 'spell') {
            verb = `Cast ${this.activeUse.spellName} ->`;
          } else if (this.activeUse?.kind === 'item') {
            verb = `Use ${this.activeUse.itemName} ->`;
          } else if (modalKind === 'shop') {
            verb = 'Value';
          } else if (modalKind === 'bank') {
            verb = 'Deposit';
          } else if (modalKind === 'trade') {
            verb = 'Offer';
          } else if (modalKind === 'ge') {
            verb = 'Offer on GE';
          } else if ((this.shiftHeld || e.shiftKey) && this.settings.shiftClickDrop) {
            verb = 'Drop';
          }
          this.cb.onHoverChange?.({
            verb,
            targetName: stack.noted ? `${itemName} (Note)` : itemName,
            targetKind: 'item',
            moreOptionsCount: 2,
          });
        });
        cell.addEventListener('mouseleave', () => this.cb.onHoverChange?.(null));

        const lp = attachTouchLongPress(cell, (lx, ly) => {
          this.cb.onSfx?.('ui_click');
          this.openInventoryContextMenu(lx, ly, slot, stack);
        });

        cell.addEventListener('click', (e) => {
          e.stopPropagation();
          if (lp.wasJustLongPressed()) return;
          const modalOrOverlay =
            !!this.cb.isModalAcceptingInventory() || !!this.cb.isAnyModalOrOverlayOpen?.();
          if (
            isSingleTapMenuEnabled() &&
            !isTapToDropEnabled() &&
            !this.activeUse &&
            !modalOrOverlay
          ) {
            this.cb.onSfx?.('ui_click');
            this.openInventoryContextMenu(e.clientX, e.clientY, slot, stack);
            return;
          }
          this.handleInventoryLeftClick(slot, stack, e.shiftKey || this.shiftHeld);
        });

        cell.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.openInventoryContextMenu(e.clientX, e.clientY, slot, stack);
        });
      }

      grid.appendChild(cell);
    }

    this.panelWell.appendChild(grid);
  }

  private getDisplayInventoryVerb(stack: ItemStack): string {
    if (stack.noted) return 'Use';
    if (stack.itemId.includes('clue_scroll')) return 'Read';
    if (stack.itemId.includes('reward_casket') || stack.itemId === 'birds_nest') return 'Open';
    if (stack.itemId === 'spade') return 'Dig';
    return this.getDefaultInventoryAction(stack);
  }

  private getDefaultInventoryAction(stack: ItemStack): 'Eat' | 'Drink' | 'Bury' | 'Wear' | 'Wield' | 'Search' | 'Use' {
    if (stack.noted) return 'Use';
    const def = getItem(stack.itemId);
    if (!def) return 'Use';
    if (def.healAmount || def.edibleBoost) return 'Eat';
    if (def.potionEffect) return 'Drink';
    if (def.buryXp) return 'Bury';
    if (def.equipSlot) {
      return def.equipSlot === 'weapon' || def.equipSlot === 'shield' ? 'Wield' : 'Wear';
    }
    if (
      stack.itemId === 'birds_nest' ||
      stack.itemId.includes('clue_scroll') ||
      stack.itemId.includes('reward_casket') ||
      stack.itemId === 'spade'
    ) {
      return 'Search';
    }
    return 'Use';
  }

  private handleInventoryLeftClick(slot: number, stack: ItemStack, isShift = false): void {
    this.cb.onSfx?.('ui_click');

    // If a Spell targeting an item (Alchemy / Superheat / Enchant / Bones to Bananas) is armed
    if (this.activeUse?.kind === 'spell') {
      const spellId = this.activeUse.spellId;
      this.clearActiveUse();
      this.cb.onSend({ t: 'cast_spell_item', spellId, slot });
      return;
    }

    // If an Inventory item is currently selected in "Use <Item> ->" mode
    if (this.activeUse?.kind === 'item') {
      const fromSlot = this.activeUse.invSlot;
      this.clearActiveUse();
      if (fromSlot !== slot) {
        this.cb.onSend({ t: 'item_on_item', fromSlot, toSlot: slot });
      }
      return;
    }

    // If Bank / Trade / Shop / GE modal is open, delegate directly!
    // In Shop mode, left-click ALWAYS requests Value (prevents accidental instant-sell!).
    const modalKind = this.cb.isModalAcceptingInventory();
    if (modalKind === 'shop') {
      this.cb.onInventoryModalInteract(slot, stack, 'value');
      return;
    }
    if (this.cb.onInventoryModalInteract(slot, stack)) {
      return;
    }

    // Authentic OSRS Shift-Click to Drop OR Mobile Tap-to-Drop!
    // CRITICAL SAFETY: NEVER drop an item while ANY Bank/Shop/Trade/GE/Make-X/Dialogue modal is open!
    const modalBlockingDrop = !!modalKind || !!this.cb.isAnyModalOrOverlayOpen?.();
    if (!modalBlockingDrop && ((isShift && this.settings.shiftClickDrop) || isTapToDropEnabled())) {
      this.cb.onSend({ t: 'inv_use', slot, action: 'Drop' });
      return;
    }

    const def = getItem(stack.itemId);
    const primary = this.getDefaultInventoryAction(stack);
    if (primary === 'Use') {
      this.activeUse = {
        kind: 'item',
        invSlot: slot,
        itemId: stack.itemId,
        itemName: def?.name ?? stack.itemId,
      };
      this.cb.onActiveUseChange(this.activeUse);
      this.renderActivePanel();
    } else {
      this.cb.onSend({ t: 'inv_use', slot, action: primary });
    }
  }

  private openInventoryContextMenu(clientX: number, clientY: number, slot: number, stack: ItemStack): void {
    const def = getItem(stack.itemId);
    const name = stack.noted ? `${def?.name ?? stack.itemId} (Note)` : def?.name ?? stack.itemId;
    const modalKind = this.cb.isModalAcceptingInventory();
    const opts: ContextMenuOption[] = [];

    if (modalKind === 'bank') {
      for (const q of [1, 5, 10, 'all'] as const) {
        opts.push({
          verb: q === 'all' ? 'Deposit-All' : `Deposit-${q}`,
          targetName: name,
          targetKind: 'item',
          onSelect: () => this.cb.onInventoryModalInteract(slot, stack, q),
        });
      }
      opts.push({
        verb: 'Deposit-X',
        targetName: name,
        targetKind: 'item',
        onSelect: () => {
          this.cb.onRequestChatPrompt?.({
            title: `Deposit how many ${name}?`,
            numeric: true,
            defaultValue: '10',
            onSubmit: (v) => {
              const n = Math.max(1, Number(v) || 1);
              this.cb.onInventoryModalInteract(slot, stack, n);
            },
          });
        },
      });
    } else if (modalKind === 'trade') {
      for (const q of [1, 5, 10, 'all'] as const) {
        opts.push({
          verb: q === 'all' ? 'Offer-All' : `Offer-${q}`,
          targetName: name,
          targetKind: 'item',
          onSelect: () => this.cb.onInventoryModalInteract(slot, stack, q),
        });
      }
      opts.push({
        verb: 'Offer-X',
        targetName: name,
        targetKind: 'item',
        onSelect: () => {
          this.cb.onRequestChatPrompt?.({
            title: `Offer how many ${name}?`,
            numeric: true,
            defaultValue: '10',
            onSubmit: (v) => {
              const n = Math.max(1, Number(v) || 1);
              this.cb.onInventoryModalInteract(slot, stack, n);
            },
          });
        },
      });
    } else if (modalKind === 'shop') {
      opts.push({
        verb: 'Value',
        targetName: name,
        targetKind: 'item',
        onSelect: () => this.cb.onInventoryModalInteract(slot, stack, 'value'),
      });
      for (const q of [1, 5, 10, 50] as const) {
        opts.push({
          verb: `Sell ${q}`,
          targetName: name,
          targetKind: 'item',
          onSelect: () => this.cb.onInventoryModalInteract(slot, stack, q),
        });
      }
    } else if (modalKind === 'ge') {
      opts.push({
        verb: 'Offer on GE',
        targetName: name,
        targetKind: 'item',
        onSelect: () => this.cb.onInventoryModalInteract(slot, stack),
      });
    } else {
      const primary = this.getDefaultInventoryAction(stack);
      if (primary !== 'Use') {
        const displayVerb = this.getDisplayInventoryVerb(stack);
        opts.push({
          verb: displayVerb,
          targetName: name,
          targetKind: 'item',
          onSelect: () => this.cb.onSend({ t: 'inv_use', slot, action: primary }),
        });
      }
      opts.push({
        verb: 'Use',
        targetName: name,
        targetKind: 'item',
        onSelect: () => {
          this.activeUse = { kind: 'item', invSlot: slot, itemId: stack.itemId, itemName: name };
          this.cb.onActiveUseChange(this.activeUse);
          this.renderActivePanel();
        },
      });
      opts.push({
        verb: 'Drop',
        targetName: name,
        targetKind: 'item',
        onSelect: () => this.cb.onSend({ t: 'inv_use', slot, action: 'Drop' }),
      });
    }

    opts.push({
      verb: 'Examine',
      targetName: name,
      targetKind: 'item',
      onSelect: () => {
        this.cb.onSend({ t: 'inv_use', slot, action: 'Examine' });
        this.cb.onExamineItem?.(stack.itemId, stack.qty);
      },
    });

    this.cb.onOpenContextMenu(clientX, clientY, opts);
  }

  // =========================================================================
  // 5. WORN EQUIPMENT (11-Slot Classic Paperdoll Silhouettes + 3 Classic Buttons)
  // =========================================================================
  private renderEquipmentTab(): void {
    const equip: EquipmentMap = this.state?.equipment ?? {};
    const paperdollWrap = document.createElement('div');
    paperdollWrap.className = 'osrs-equip-paperdoll-wrap';

    const grid = document.createElement('div');
    grid.className = 'osrs-equip-paperdoll';

    // Exact 3x5 OSRS paperdoll grid placement
    const layout: (EquipmentSlot | null)[] = [
      null, 'head', null,
      'cape', 'neck', 'ammo',
      'weapon', 'body', 'shield',
      null, 'legs', null,
      'hands', 'feet', 'ring',
    ];

    for (const slot of layout) {
      if (!slot) {
        const spacer = document.createElement('div');
        grid.appendChild(spacer);
        continue;
      }
      const box = document.createElement('div');
      box.className = `osrs-equip-slot slot-${slot}`;
      const stack = equip[slot];

      if (stack) {
        const def = getItem(stack.itemId);
        const itemName = def?.name ?? stack.itemId;
        box.title = `${itemName} (${cpL('Click to remove', 'Clique para remover', 'Clic para quitar')})`;
        const img = document.createElement('img');
        img.className = 'osrs-item-icon osrs-crisp';
        img.src = spriteAtlas.getItemIconUrl(stack.itemId, { qty: stack.qty });
        box.appendChild(img);

        const qtyBadge = formatOsrsStack(stack.qty, slot === 'ammo');
        if (qtyBadge) {
          const span = document.createElement('span');
          span.className = 'osrs-stack-qty';
          span.style.color = qtyBadge.color;
          span.textContent = qtyBadge.text;
          box.appendChild(span);
        }

        const openEquipCtx = (cx: number, cy: number) => {
          this.cb.onOpenContextMenu(cx, cy, [
            {
              verb: 'Remove',
              targetName: itemName,
              targetKind: 'item',
              onSelect: () => this.cb.onSend({ t: 'equip_remove', equipSlot: slot }),
            },
            {
              verb: 'Examine',
              targetName: itemName,
              targetKind: 'item',
              onSelect: () => {
                this.cb.onGameMessage?.(def?.examine ?? `A worn ${itemName}.`);
                this.cb.onExamineItem?.(stack.itemId, stack.qty);
              },
            },
          ]);
        };
        const equipLp = attachTouchLongPress(box, (lx, ly) => {
          this.cb.onSfx?.('ui_click');
          openEquipCtx(lx, ly);
        });
        box.addEventListener('mouseenter', () =>
          this.cb.onHoverChange?.({ verb: 'Remove', targetName: itemName, targetKind: 'item', moreOptionsCount: 1 })
        );
        box.addEventListener('mouseleave', () => this.cb.onHoverChange?.(null));
        box.addEventListener('click', (e) => {
          if (equipLp.wasJustLongPressed()) return;
          this.cb.onSfx?.('ui_click');
          if (isSingleTapMenuEnabled() && !this.cb.isAnyModalOrOverlayOpen?.()) {
            openEquipCtx(e.clientX, e.clientY);
            return;
          }
          this.cb.onSend({ t: 'equip_remove', equipSlot: slot });
        });
        box.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          openEquipCtx(e.clientX, e.clientY);
        });
      } else {
        const slotName =
          getLang() === 'en'
            ? slot
            : getLang() === 'pt-BR'
              ? EQUIP_SLOT_I18N[slot][0]
              : EQUIP_SLOT_I18N[slot][1];
        box.title = cpL(`Empty ${slot} slot`, `Slot de ${slotName} vazio`, `Ranura de ${slotName} vacía`);
        const sil = document.createElement('img');
        sil.className = 'osrs-equip-silhouette osrs-crisp';
        sil.src = spriteAtlas.getUiIconUrl(`equip_slot_${slot}`);
        sil.alt = slot;
        box.appendChild(sil);
      }

      grid.appendChild(box);
    }

    paperdollWrap.appendChild(grid);
    this.panelWell.appendChild(paperdollWrap);

    const weightRow = document.createElement('div');
    weightRow.className = 'osrs-p11 osrs-shadow';
    weightRow.style.textAlign = 'center';
    weightRow.style.color = '#E6D8B5';
    weightRow.style.marginTop = '2px';
    weightRow.textContent = t('hud.weight', { kg: (this.state?.weightKg ?? 0).toFixed(1) });
    this.panelWell.appendChild(weightRow);

    // Authentic 3 Classic OSRS Equipment Footer Buttons: Equip Stats | Price Checker | Items Kept on Death
    const footer = document.createElement('div');
    footer.className = 'osrs-equip-footer-3';

    const mkEquipBtn = (iconName: HudIconName, title: string, onClick: () => void) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'osrs-stone-btn osrs-equip-icon-btn';
      btn.title = title;
      btn.setAttribute('aria-label', title);
      btn.innerHTML = renderHudIcon(iconName, 22, 'osrs-hud-svg');
      btn.addEventListener('mouseenter', () =>
        this.cb.onHoverChange?.({ verb: 'View', targetName: title, targetKind: 'none' })
      );
      btn.addEventListener('mouseleave', () => this.cb.onHoverChange?.(null));
      btn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        onClick();
      });
      return btn;
    };

    const eqLang = getLang();
    footer.appendChild(
      mkEquipBtn(
        'equipStats',
        eqLang === 'pt-BR' ? 'Atributos do Equipamento' : eqLang === 'es' ? 'Estadísticas de Equipo' : 'Equipment Stats',
        () => this.cb.onOpenEquipmentStats()
      )
    );
    footer.appendChild(
      mkEquipBtn(
        'priceCheck',
        eqLang === 'pt-BR' ? 'Verificador de Preços' : eqLang === 'es' ? 'Verificador de Precios' : 'Guide Prices',
        () => this.cb.onOpenPriceChecker?.()
      )
    );
    footer.appendChild(
      mkEquipBtn(
        'deathKeep',
        eqLang === 'pt-BR' ? 'Itens Mantidos ao Morrer' : eqLang === 'es' ? 'Objetos al Morir' : 'Items Kept on Death',
        () => {
          this.cb.onSend({ t: 'items_kept_on_death_req' });
          this.cb.onOpenItemsKeptOnDeath?.();
        }
      )
    );
    this.panelWell.appendChild(footer);
  }

  // =========================================================================
  // 6. PRAYER BOOK (All 21 F2P Prayers + Real Quick-Prayer Sync + Mutual Excl)
  // =========================================================================
  private renderPrayerTab(): void {
    const prayerLvl = this.state?.skills.prayer.level ?? 1;
    const curPrayer = this.state?.currentPrayer ?? prayerLvl;
    const activeSet = new Set<PrayerId>(this.state?.activePrayers ?? []);

    if (this.quickPrayerEditMode) {
      const banner = document.createElement('div');
      banner.className = 'osrs-p11 osrs-shadow';
      banner.style.color = '#66E8FF';
      banner.style.textAlign = 'center';
      banner.style.marginBottom = '3px';
      banner.textContent = cpL(
        'Select Quick-Prayers then click Done',
        'Selecione Orações Rápidas e clique em Salvar',
        'Selecciona Oraciones Rápidas y pulsa Guardar'
      );
      this.panelWell.appendChild(banner);
    }

    const grid = document.createElement('div');
    grid.className = 'osrs-prayer-grid';

    for (const p of PRAYERS) {
      const unlocked = prayerLvl >= p.level;
      const isActive = activeSet.has(p.id);
      const isQuick = this.localQuickPrayers.has(p.id);

      const btn = document.createElement('button');
      btn.type = 'button';
      const isTutFlash = this.tutorialHighlightPrayer === p.id;
      btn.className =
        'osrs-prayer-btn' +
        (isActive && !this.quickPrayerEditMode ? ' active' : '') +
        (!unlocked ? ' locked' : '') +
        (this.quickPrayerEditMode && isQuick ? ' quick-checked' : '') +
        (isTutFlash ? ' osrs-tut-item-flash' : '');
      if (isTutFlash) btn.dataset.tutHighlightPrayer = p.id;

      const img = document.createElement('img');
      img.className = 'osrs-crisp';
      img.src = spriteAtlas.getUiIconUrl(`prayer_${p.id}`);
      btn.appendChild(img);

      const drainPerMin = Math.round((p.drainEffect * 100) / 60);
      btn.addEventListener('mousemove', (e) => {
        const lvlLbl = cpL('Lvl', 'Nv', 'Niv');
        const drainLbl = cpL('Base drain', 'Dreno base', 'Drenaje base');
        const prayerDesc = localizePrayerDesc(p.description, getLang());
        this.showTooltip(
          e.clientX,
          e.clientY,
          `<strong>${escapeHtml(p.name)}</strong> (${lvlLbl} ${p.level})<br/>${escapeHtml(prayerDesc)}<br/><span style="color:#4a3518">${drainLbl}: ~${drainPerMin} pts/min</span>`
        );
      });
      btn.addEventListener('mouseenter', () => {
        this.cb.onHoverChange?.({
          verb: this.quickPrayerEditMode
            ? isQuick
              ? 'Deselect'
              : 'Select'
            : isActive
              ? 'Deactivate'
              : 'Activate',
          targetName: p.name,
          targetKind: 'none',
        });
      });
      btn.addEventListener('mouseleave', () => {
        this.hideTooltip();
        this.cb.onHoverChange?.(null);
      });

      btn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        if (this.quickPrayerEditMode) {
          if (this.localQuickPrayers.has(p.id)) {
            this.localQuickPrayers.delete(p.id);
          } else if (unlocked) {
            // Auto-uncheck mutually exclusive prayers using p.excludesGroups!
            for (const other of PRAYERS) {
              if (
                other.id !== p.id &&
                this.localQuickPrayers.has(other.id) &&
                (p.excludesGroups.includes(other.group) || other.excludesGroups.includes(p.group))
              ) {
                this.localQuickPrayers.delete(other.id);
              }
            }
            this.localQuickPrayers.add(p.id);
          }
          this.renderActivePanel();
        } else {
          this.cb.onSend({ t: 'toggle_prayer', prayerId: p.id });
        }
      });

      btn.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        if (this.quickPrayerEditMode) return;
        this.cb.onOpenContextMenu(e.clientX, e.clientY, [
          {
            verb: isActive ? 'Deactivate' : 'Activate',
            targetName: p.name,
            onSelect: () => this.cb.onSend({ t: 'toggle_prayer', prayerId: p.id }),
          },
        ]);
      });

      grid.appendChild(btn);
    }

    this.panelWell.appendChild(grid);

    const footer = document.createElement('div');
    footer.className = 'osrs-prayer-footer';

    const pts = document.createElement('span');
    pts.innerHTML = `<strong style="color:#FFFF00">${escapeHtml(
      t('prayer.points', { cur: curPrayer, max: prayerLvl })
    )}</strong>`;

    const quickBtn = document.createElement('button');
    quickBtn.type = 'button';
    quickBtn.className = `osrs-stone-btn${this.quickPrayerEditMode ? ' green' : ''}`;
    quickBtn.textContent = this.quickPrayerEditMode ? t('settings.save') : t('prayer.quickPrayers');
    quickBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      if (this.quickPrayerEditMode) {
        // Persist Quick-Prayers to server!
        this.cb.onSend({ t: 'set_quick_prayers', prayers: Array.from(this.localQuickPrayers) });
        this.quickPrayerEditMode = false;
      } else {
        this.quickPrayerEditMode = true;
      }
      this.renderActivePanel();
    });

    footer.appendChild(pts);
    footer.appendChild(quickBtn);
    this.panelWell.appendChild(footer);
  }

  // =========================================================================
  // 7. MAGIC SPELLBOOK (All 32 F2P Spells + Filters + Live Rune Check + Autocast)
  // =========================================================================
  private renderMagicTab(): void {
    const s = this.state;
    const magicLvl = s?.skills.magic.boostedLevel ?? 1;
    const inv = s?.inventory ?? [];
    const weaponId = s?.equipment.weapon?.itemId;
    const weaponDef = weaponId ? getItem(weaponId) : undefined;
    const hasStaff = weaponDef?.weaponStyle === 'staff';
    const freeRune = weaponId ? STAFF_INFINITE_RUNE[weaponId] : undefined;

    const countRune = (runeId: string): number => {
      if (runeId === freeRune) return 999999;
      let n = 0;
      for (const slot of inv) {
        if (slot && !slot.noted && slot.itemId === runeId) n += slot.qty;
      }
      return n;
    };

    const gridWrap = document.createElement('div');
    gridWrap.className = 'osrs-magic-scroll osrs-scroll';

    const grid = document.createElement('div');
    grid.className = 'osrs-magic-grid';

    const infoBox = document.createElement('div');
    infoBox.className = 'osrs-spell-infobox';

    const renderSpellInfo = (spell: SpellDef | null) => {
      if (!spell) {
        infoBox.innerHTML = `
          <div style="text-align:center;color:#FF981F;font-weight:700">${escapeHtml(t('spellbook.standard'))} (${SPELLS.length})</div>
          <div style="text-align:center;color:#C9B992;margin-top:3px">${escapeHtml(t('spellbook.autoCast'))}</div>
        `;
        return;
      }
      const lvlOk = magicLvl >= spell.level;
      let runesHtml = '';
      if (spell.runes.length === 0) {
        runesHtml = `<div style="text-align:center;color:#00FF00;margin-top:3px">${escapeHtml(t('wiki.spells.freeRitual'))}</div>`;
      } else {
        runesHtml = '<div class="osrs-spell-runes-row">';
        for (const r of spell.runes) {
          const have = countRune(r.itemId);
          const ok = have >= r.qty;
          const label = have >= 999999 ? '∞' : have > 999 ? `999+/${r.qty}` : `${have}/${r.qty}`;
          runesHtml += `
            <div class="osrs-spell-rune-chip">
              <img class="osrs-crisp" src="${spriteAtlas.getItemIconUrl(r.itemId)}" alt="${r.itemId}" />
              <span style="color:${ok ? '#00FF00' : '#FF3030'}">${label}</span>
            </div>
          `;
        }
        runesHtml += '</div>';
      }
      const descText =
        spell.id === 'home_teleport'
          ? t('spellbook.homeTpDesc')
          : localizeSpellDesc(spell.description, getLang());

      infoBox.innerHTML = `
        <div style="display:flex;justify-content:space-between">
          <strong style="color:#FFFF00">${escapeHtml(spell.name)}</strong>
          <span style="color:${lvlOk ? '#00FF00' : '#FF3030'}">${escapeHtml(t('spellbook.lvlReq', { lvl: spell.level }))}</span>
        </div>
        <div style="color:#DDD2B5;font-size:9px">${escapeHtml(descText)}</div>
        ${runesHtml}
      `;
    };

    for (const sp of SPELLS) {
      const isCombatKind =
        sp.kind === 'combat' || sp.kind === 'curse' || sp.kind === 'bind' || sp.kind === 'teleblock';
      const isTeleportKind = sp.kind === 'teleport';
      const isUtilityKind = !isCombatKind && !isTeleportKind;
      if (this.spellFilter === 'combat' && !isCombatKind) continue;
      if (this.spellFilter === 'teleport' && !isTeleportKind) continue;
      if (this.spellFilter === 'utility' && !isUtilityKind) continue;

      const canCast = magicLvl >= sp.level && hasRequiredRunes(inv, weaponId, sp);
      if (this.spellCastableOnly && !canCast) continue;

      const isSelected = this.activeUse?.kind === 'spell' && this.activeUse.spellId === sp.id;
      const isAutocast = s?.autocastSpell === sp.id;

      const btn = document.createElement('button');
      btn.type = 'button';
      const isTutSpellFlash = this.tutorialHighlightSpell === sp.id;
      btn.className =
        'osrs-spell-btn' +
        (!canCast ? ' uncastable' : '') +
        (isSelected ? ' selected' : '') +
        (isAutocast ? ' autocast' : '') +
        (isTutSpellFlash ? ' osrs-tut-item-flash' : '');
      if (isTutSpellFlash) btn.dataset.tutHighlightSpell = sp.id;

      const img = document.createElement('img');
      img.className = 'osrs-crisp';
      img.src = spriteAtlas.getUiIconUrl(`spell_${sp.id}`);
      btn.appendChild(img);

      btn.addEventListener('mouseenter', () => {
        this.hoveredSpell = sp;
        renderSpellInfo(sp);
        this.cb.onHoverChange?.({
          verb: 'Cast',
          targetName: sp.name,
          targetKind: 'scenery',
          moreOptionsCount: sp.autocastable && hasStaff ? 1 : 0,
        });
      });
      btn.addEventListener('mouseleave', () => this.cb.onHoverChange?.(null));

      btn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        if (sp.kind === 'teleport') {
          this.cb.onSend({ t: 'cast_teleport', spellId: sp.id });
        } else if (sp.kind === 'bones_to_bananas') {
          const boneSlot = inv.findIndex((it) => it && !it.noted && (it.itemId === 'bones' || it.itemId === 'big_bones'));
          this.cb.onSend({ t: 'cast_spell_item', spellId: sp.id, slot: Math.max(0, boneSlot) });
        } else if (sp.kind === 'alchemy' || sp.kind === 'superheat' || sp.kind === 'enchant') {
          this.activeUse = { kind: 'spell', spellId: sp.id, spellName: sp.name };
          this.cb.onActiveUseChange(this.activeUse);
          this.selectTab('inventory', false);
        } else {
          if (isSelected) {
            this.clearActiveUse();
          } else {
            this.activeUse = { kind: 'spell', spellId: sp.id, spellName: sp.name };
            this.cb.onActiveUseChange(this.activeUse);
            this.renderActivePanel();
          }
        }
      });

      btn.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        const opts: ContextMenuOption[] = [
          {
            verb: 'Cast',
            targetName: sp.name,
            targetKind: 'scenery',
            onSelect: () => btn.click(),
          },
        ];
        if (sp.autocastable && hasStaff) {
          opts.push({
            verb: isAutocast ? 'Clear Autocast' : 'Autocast',
            targetName: sp.name,
            targetKind: 'scenery',
            onSelect: () =>
              this.cb.onSend({ t: 'set_autocast', spellId: isAutocast ? null : sp.id }),
          });
        }
        this.cb.onOpenContextMenu(e.clientX, e.clientY, opts);
      });

      grid.appendChild(btn);
    }

    gridWrap.appendChild(grid);
    this.panelWell.appendChild(gridWrap);

    renderSpellInfo(this.hoveredSpell);
    this.panelWell.appendChild(infoBox);

    // Authentic Spellbook Filters bar
    const filterBar = document.createElement('div');
    filterBar.className = 'osrs-spell-filter-bar';
    for (const [id, lbl] of [
      ['all', cpL('All', 'Todos', 'Todos')],
      ['combat', cpL('Cmb', 'Comb', 'Comb')],
      ['teleport', 'Tele'],
      ['utility', 'Util'],
    ] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `osrs-stone-btn${this.spellFilter === id ? ' active' : ''}`;
      b.style.padding = '1px 4px';
      b.style.fontSize = '9px';
      b.textContent = lbl;
      b.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.spellFilter = id;
        this.renderActivePanel();
      });
      filterBar.appendChild(b);
    }
    const castBtn = document.createElement('button');
    castBtn.type = 'button';
    castBtn.className = `osrs-stone-btn${this.spellCastableOnly ? ' green' : ''}`;
    castBtn.style.padding = '1px 4px';
    castBtn.style.fontSize = '9px';
    castBtn.title = cpL(
      'Show only spells you have level & runes for',
      'Mostrar apenas feitiços com nível e runas disponíveis',
      'Mostrar solo hechizos con nivel y runas disponibles'
    );
    castBtn.textContent = cpL('Ready', 'Prontas', 'Listos');
    castBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.spellCastableOnly = !this.spellCastableOnly;
      this.renderActivePanel();
    });
    filterBar.appendChild(castBtn);
    this.panelWell.appendChild(filterBar);
  }

  // =========================================================================
  // 8. CLAN / CHAT-CHANNEL
  // =========================================================================
  private renderClanTab(): void {
    const s = this.state;
    const head = document.createElement('div');
    head.className = 'osrs-quest-header';
    head.innerHTML = `<span>${escapeHtml(cpL('Gielinor Chat', 'Chat de Gielinor', 'Chat de Gielinor'))}</span><span style="color:#00FF00">${(s?.onlineCount ?? 1).toLocaleString('en-US')} ${escapeHtml(cpL('online', 'online', 'en línea'))}</span>`;
    this.panelWell.appendChild(head);

    const body = document.createElement('div');
    body.className = 'osrs-p11 osrs-shadow';
    body.style.color = '#E6D8B5';
    body.style.marginTop = '8px';
    body.style.lineHeight = '15px';
    const worldHdr = cpL('World 1 — Standard', 'Mundo 1 — Padrão', 'Mundo 1 — Estándar');
    const sharedDesc = cpL(
      'All adventurers in Open OldRune share live regional public chat, Grand Exchange trading, and 2-screen player trades!',
      'Todos os aventureiros em Open OldRune compartilham chat público regional, comércio no Grand Exchange e trocas em 2 telas!',
      '¡Todos los aventureros en Open OldRune comparten chat público regional, comercio en Grand Exchange e intercambios de 2 pantallas!'
    );
    const fxHdr = cpL('Classic Overhead Effects:', 'Efeitos Clássicos de Texto:', 'Efectos Clásicos de Texto:');
    const fxPrefix = cpL('Prefix chat with', 'Use antes da mensagem:', 'Anteponer al mensaje:');
    const fxOr = cpL('or', 'ou', 'o');
    body.innerHTML = `
      <div style="color:#FFFF00;font-weight:700;margin-bottom:4px">${escapeHtml(worldHdr)}</div>
      <div>${escapeHtml(sharedDesc)}</div>
      <div style="margin-top:8px;color:#FF981F">${escapeHtml(fxHdr)}</div>
      <div style="color:#C9B992">${escapeHtml(fxPrefix)} <strong>red:</strong>, <strong>green:</strong>, <strong>cyan:</strong>, <strong>purple:</strong>, <strong>wave:</strong>, <strong>flash1:</strong>, ${escapeHtml(fxOr)} <strong>glow1:</strong>!</div>
    `;
    this.panelWell.appendChild(body);
  }

  // =========================================================================
  // 9. FRIENDS & IGNORE LIST (Live Online/Offline Green/Red + Add/Remove)
  // =========================================================================
  private renderFriendsTab(): void {
    const s = this.state;
    const friends: FriendEntry[] = s?.friends ?? [];
    const ignores: string[] = s?.ignores ?? [];

    const tabs = document.createElement('div');
    tabs.className = 'osrs-friends-subtabs';

    const fBtn = document.createElement('button');
    fBtn.type = 'button';
    fBtn.className = `osrs-stone-btn${this.friendsSubTab === 'friends' ? ' active' : ''}`;
    fBtn.textContent = `${t('tab.friends')} (${friends.length})`;
    fBtn.title = `${t('tab.friends')} (${friends.length}/200)`;
    fBtn.addEventListener('click', () => {
      this.friendsSubTab = 'friends';
      this.renderActivePanel();
    });

    const iBtn = document.createElement('button');
    iBtn.type = 'button';
    iBtn.className = `osrs-stone-btn${this.friendsSubTab === 'ignores' ? ' active' : ''}`;
    iBtn.textContent = `${t('friends.ignore')} (${ignores.length})`;
    iBtn.title = `${t('friends.ignore')} (${ignores.length}/100)`;
    iBtn.addEventListener('click', () => {
      this.friendsSubTab = 'ignores';
      this.renderActivePanel();
    });

    tabs.appendChild(fBtn);
    tabs.appendChild(iBtn);
    this.panelWell.appendChild(tabs);

    const list = document.createElement('div');
    list.className = 'osrs-scroll';
    list.style.flex = '1';

    if (this.friendsSubTab === 'friends') {
      if (friends.length === 0) {
        list.innerHTML = `<div class="osrs-p11 osrs-shadow" style="color:#C9B992;text-align:center;margin-top:20px">${escapeHtml(t('friends.empty'))}</div>`;
      } else {
        for (const f of friends) {
          const row = document.createElement('div');
          row.className = 'osrs-list-row';
          const userSpan = document.createElement('span');
          userSpan.style.color = '#FFFFFF';
          userSpan.style.fontWeight = '700';
          userSpan.textContent = f.username;
          const statusSpan = document.createElement('span');
          statusSpan.style.color = f.online ? '#00FF00' : '#FF3030';
          statusSpan.textContent = f.online ? (f.world || 'World 1') : 'Offline';
          row.append(userSpan, statusSpan);
          row.title = f.online ? 'Click to send Private Message; Right-click to remove' : 'Right-click to remove';
          row.addEventListener('click', () => {
            if (f.online) this.cb.onStartPm(f.username);
          });
          row.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            const opts: ContextMenuOption[] = [];
            if (f.online) {
              opts.push({
                verb: 'Message',
                targetName: f.username,
                targetKind: 'player',
                onSelect: () => this.cb.onStartPm(f.username),
              });
            }
            opts.push({
              verb: 'Delete',
              targetName: f.username,
              targetKind: 'player',
              onSelect: () => this.cb.onSend({ t: 'friend_remove', username: f.username }),
            });
            this.cb.onOpenContextMenu(e.clientX, e.clientY, opts);
          });
          list.appendChild(row);
        }
      }
    } else {
      if (ignores.length === 0) {
        list.innerHTML = `<div class="osrs-p11 osrs-shadow" style="color:#C9B992;text-align:center;margin-top:20px">${escapeHtml(t('friends.empty'))}</div>`;
      } else {
        for (const name of ignores) {
          const row = document.createElement('div');
          row.className = 'osrs-list-row';
          const nameSpan = document.createElement('span');
          nameSpan.style.color = '#FF8888';
          nameSpan.textContent = name;
          const xSpan = document.createElement('span');
          xSpan.style.color = '#C9B992';
          xSpan.style.display = 'inline-flex';
          xSpan.style.alignItems = 'center';
          xSpan.innerHTML = renderHudIcon('close', 11, 'osrs-hud-svg');
          row.append(nameSpan, xSpan);
          row.addEventListener('click', () => this.cb.onSend({ t: 'ignore_remove', username: name }));
          list.appendChild(row);
        }
      }
    }
    this.panelWell.appendChild(list);

    // Inline Add Friend / Add Ignore input bar
    const addRow = document.createElement('form');
    addRow.style.display = 'flex';
    addRow.style.gap = '3px';
    addRow.style.marginTop = '4px';

    const input = document.createElement('input');
    input.className = 'osrs-input';
    input.style.flex = '1';
    input.style.minWidth = '0';
    input.style.fontSize = '11px';
    input.maxLength = 16;
    input.placeholder =
      this.friendsSubTab === 'friends' ? t('friends.addFriendPh') : t('friends.addIgnorePh');

    const addBtn = document.createElement('button');
    addBtn.type = 'submit';
    addBtn.className = 'osrs-stone-btn green';
    addBtn.textContent = cpL('Add', 'Adicionar', 'Añadir');

    addRow.addEventListener('submit', (e) => {
      e.preventDefault();
      const val = input.value.trim();
      if (!val) return;
      input.value = '';
      this.cb.onSfx?.('ui_click');
      if (this.friendsSubTab === 'friends') {
        this.cb.onSend({ t: 'friend_add', username: val });
      } else {
        this.cb.onSend({ t: 'ignore_add', username: val });
      }
    });

    addRow.appendChild(input);
    addRow.appendChild(addBtn);
    this.panelWell.appendChild(addRow);
  }

  setIsAdmin(isAdmin: boolean): void {
    if (this.isAdminFlag === isAdmin) return;
    this.isAdminFlag = isAdmin;
    if (this.activeTab === 'account' || this.activeTab === 'settings') {
      this.renderActivePanel();
    }
  }

  private isSelfAdmin(): boolean {
    return Boolean(this.state?.isAdmin) || this.isAdminFlag;
  }

  // =========================================================================
  // 10. ACCOUNT SUMMARY
  // =========================================================================
  private renderAccountTab(): void {
    const s = this.state;
    const isAdmin = this.isSelfAdmin();
    const zone = s ? getZoneAt(s.x, s.z).name : 'Tutorial Island';
    const totXp = s ? totalXp(s.skills) : 1154;

    const head = document.createElement('div');
    head.className = 'osrs-quest-header';
    head.innerHTML = isAdmin
      ? `<span>${escapeHtml(t('tab.account'))}</span><span class="osrs-inline-icon-lbl" style="color:#FFD848">${renderHudIcon('crown', 12, 'osrs-hud-svg')}<span>Admin</span></span>`
      : `<span>${escapeHtml(t('tab.account'))}</span>`;
    this.panelWell.appendChild(head);

    const rows: [string, string, string][] = [
      [t('login.username'), s?.displayName ?? 'Adventurer', isAdmin ? '#FFD848' : '#FFFFFF'],
      [t('site.hs.combatLevel'), `${s?.combatLevel ?? 3}`, '#FF981F'],
      [t('site.hs.colTotalLevel'), `${s?.totalLevel ?? 32}`, '#FFFF00'],
      [t('site.hs.colTotalXp'), formatNumber(totXp), '#E6D8B5'],
      [t('wiki.quests.questPoints'), `${s?.questPoints ?? 0} / ${MAX_QUEST_POINTS}`, '#66CCFF'],
      ['Tutorial', (s?.tutorialStep ?? 0) >= 25 ? '25/25' : `${s?.tutorialStep ?? 0}/25`, '#00FF00'],
      [cpL('Zone', 'Zona', 'Zona'), `${zone} (F${s?.plane ?? 0})`, '#E6D8B5'],
    ];

    const list = document.createElement('div');
    list.style.marginTop = '6px';
    list.style.display = 'flex';
    list.style.flexDirection = 'column';
    list.style.gap = '4px';

    for (const [k, v, col] of rows) {
      const r = document.createElement('div');
      r.className = 'osrs-p11 osrs-shadow';
      r.style.display = 'flex';
      r.style.justifyContent = 'space-between';
      r.style.borderBottom = '1px solid #2b241c';
      r.style.paddingBottom = '2px';
      const kSpan = document.createElement('span');
      kSpan.style.color = '#C9B992';
      kSpan.textContent = `${k}:`;
      const vStrong = document.createElement('strong');
      vStrong.style.color = col;
      vStrong.textContent = v;
      r.append(kSpan, vStrong);
      list.appendChild(r);
    }
    this.panelWell.appendChild(list);

    const actions = document.createElement('div');
    actions.style.display = 'flex';
    actions.style.flexDirection = 'column';
    actions.style.gap = '5px';
    actions.style.marginTop = '10px';

    if (this.cb.onOpenAccountSecurity) {
      const secBtn = document.createElement('button');
      secBtn.type = 'button';
      secBtn.className = 'osrs-stone-btn osrs-btn-with-icon green';
      secBtn.style.width = '100%';
      secBtn.innerHTML = `${renderHudIcon('shield', 13, 'osrs-hud-svg')}<span>${escapeHtml(t('settings.account'))}</span>`;
      secBtn.title = cpL(
        'Manage your recovery email, password, and 2FA authenticator',
        'Gerencie seu e-mail de recuperação, senha e autenticador 2FA',
        'Gestiona tu correo de recuperación, contraseña y autenticador 2FA'
      );
      secBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.cb.onOpenAccountSecurity?.();
      });
      actions.appendChild(secBtn);
    }

    if (isAdmin && this.cb.onOpenAdminPanel) {
      const adminBtn = document.createElement('button');
      adminBtn.type = 'button';
      adminBtn.className = 'osrs-stone-btn osrs-btn-with-icon osrs-admin-panel-btn';
      adminBtn.style.width = '100%';
      adminBtn.innerHTML = `${renderHudIcon('crown', 13, 'osrs-hud-svg')}<span>${escapeHtml(t('admin.title'))}</span>`;
      adminBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.cb.onOpenAdminPanel?.();
      });
      actions.appendChild(adminBtn);
    }

    if (actions.childElementCount > 0) {
      this.panelWell.appendChild(actions);
    }
  }

  // =========================================================================
  // 11. LOGOUT
  // =========================================================================
  private renderLogoutTab(): void {
    const wrap = document.createElement('div');
    wrap.style.display = 'flex';
    wrap.style.flexDirection = 'column';
    wrap.style.alignItems = 'center';
    wrap.style.justifyContent = 'center';
    wrap.style.height = '100%';
    wrap.style.gap = '12px';
    wrap.style.textAlign = 'center';

    const loLang = getLang();
    const worldTitle =
      loLang === 'pt-BR'
        ? 'Mundo 1 — Padrão'
        : loLang === 'es'
          ? 'Mundo 1 — Estándar'
          : 'World 1 — Standard';
    const logoutHint =
      loLang === 'pt-BR'
        ? 'Ao terminar de jogar Open OldRune, sempre use o botão abaixo para salvar e sair com segurança.'
        : loLang === 'es'
          ? 'Cuando termines de jugar Open OldRune, usa siempre el botón de abajo para guardar y salir con seguridad.'
          : 'When you have finished playing Open OldRune, always use the button below to save and logout safely.';
    wrap.innerHTML = `
      <div class="osrs-b12 osrs-shadow" style="color:#FF981F">${escapeHtml(worldTitle)}</div>
      <div class="osrs-p11 osrs-shadow" style="color:#E6D8B5;line-height:15px">
        ${escapeHtml(logoutHint)}
      </div>
    `;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'osrs-stone-btn osrs-btn-with-icon red';
    btn.style.width = '164px';
    btn.style.height = '34px';
    btn.style.fontSize = '12px';
    btn.innerHTML = `${renderHudIcon('logout', 14, 'osrs-hud-svg')}<span>${escapeHtml(t('settings.logout'))}</span>`;
    btn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.cb.onLogout();
    });
    wrap.appendChild(btn);
    this.panelWell.appendChild(wrap);
  }

  // =========================================================================
  // 12. SETTINGS (Authentic 3 OSRS Sub-Tabs: Display | Audio | Controls)
  // =========================================================================
  private renderSettingsTab(): void {
    const emitSettings = (patch: Partial<HudSettings>) => {
      this.settings = { ...this.settings, ...patch };
      this.cb.onSettingsChange({ ...this.settings });
      this.renderActivePanel();
    };

    // Authentic 3-Sub-Tab Bar (Display | Audio | Controls)
    const subBar = document.createElement('div');
    subBar.className = 'osrs-settings-subtabs';
    for (const [id, lbl, ico] of [
      ['display', t('settings.graphics'), 'display' as HudIconName],
      ['audio', t('settings.audio'), 'audio' as HudIconName],
      ['controls', t('settings.controls'), 'controls' as HudIconName],
    ] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `osrs-stone-btn osrs-btn-with-icon${this.settingsSubTab === id ? ' active' : ''}`;
      b.style.fontSize = '9.5px';
      b.innerHTML = `${renderHudIcon(ico, 11, 'osrs-hud-svg')}<span class="osrs-btn-lbl">${escapeHtml(lbl)}</span>`;
      b.title = lbl;
      b.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.settingsSubTab = id;
        this.renderActivePanel();
      });
      subBar.appendChild(b);
    }
    this.panelWell.appendChild(subBar);

    const scroll = document.createElement('div');
    scroll.className = 'osrs-scroll';
    scroll.style.flex = '1';
    scroll.style.minHeight = '0';
    scroll.style.paddingRight = '3px';

    const mkToggle = (
      label: string,
      on: boolean,
      onClick: () => void,
      title?: string,
      icon?: HudIconName
    ) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `osrs-stone-btn osrs-btn-with-icon${on ? ' active' : ''}`;
      b.style.fontSize = '10px';
      const txt = `${label}: ${cpOnOff(on)}`;
      b.innerHTML = icon
        ? `${renderHudIcon(icon, 12, 'osrs-hud-svg')}<span class="osrs-btn-lbl">${escapeHtml(txt)}</span>`
        : `<span class="osrs-btn-lbl">${escapeHtml(txt)}</span>`;
      b.title = title ?? label;
      b.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        onClick();
      });
      return b;
    };

    if (this.settingsSubTab === 'display') {
      // Live Language Switcher (EN | PT | ES — zero reload!)
      const langGrp = document.createElement('div');
      langGrp.className = 'osrs-settings-group';
      langGrp.innerHTML = `<div class="osrs-settings-title osrs-inline-icon-lbl">${renderHudIcon('globeLang', 12, 'osrs-hud-svg')}<span>${escapeHtml(t('settings.language'))}</span></div>`;
      const langSw = createLangSwitcher({ compact: true, onSfx: this.cb.onSfx });
      this.settingsLangCleanup = langSw.destroy;
      langGrp.appendChild(langSw.el);
      scroll.appendChild(langGrp);

      // Live Interface Mode Toggle: Desktop | Mobile (switches mid-game w/ zero reload!)
      const uiModeGrp = document.createElement('div');
      uiModeGrp.className = 'osrs-settings-group';
      uiModeGrp.innerHTML = `<div class="osrs-settings-title osrs-inline-icon-lbl">${renderHudIcon('display', 12, 'osrs-hud-svg')}<span>${escapeHtml(t('settings.uiMode'))}</span></div>`;

      const uiModeRow = document.createElement('div');
      uiModeRow.className = 'osrs-settings-mode-row';
      const activeUiMode = getUiMode();
      const autoUiMode: UiMode = isAutoDetectedMobile() ? 'mobile' : 'desktop';
      const lang = getLang();
      for (const m of [
        { id: 'desktop' as UiMode, label: t('login.desktopMode'), icon: 'desktop' as HudIconName },
        { id: 'mobile' as UiMode, label: t('login.mobileMode'), icon: 'mobile' as HudIconName },
      ]) {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.settingsUiMode = m.id;
        b.className = `osrs-stone-btn osrs-btn-with-icon${activeUiMode === m.id ? ' active' : ''}`;
        if (m.id === 'desktop' && autoUiMode === 'desktop' && lang !== 'en') {
          b.innerHTML = `${renderHudIcon(m.icon, 11, 'osrs-hud-svg')}<span class="osrs-btn-lbl">${escapeHtml(t('settings.desktopAuto'))}</span>`;
        } else {
          b.innerHTML = `${renderHudIcon(m.icon, 11, 'osrs-hud-svg')}<span class="osrs-btn-lbl">${escapeHtml(m.label)}</span>${autoUiMode === m.id ? '<span class="osrs-auto-badge">Auto</span>' : ''}`;
        }
        b.title =
          m.id === 'mobile'
            ? cpL(
                'Switch to Mobile layout & touch controls',
                'Alternar para layout Mobile e controles de toque',
                'Cambiar al diseño Móvil y controles táctiles'
              )
            : cpL(
                'Switch to classic Desktop layout',
                'Alternar para o layout clássico de Desktop',
                'Cambiar al diseño clásico de Escritorio'
              );
        b.addEventListener('click', () => {
          this.cb.onSfx?.('ui_click');
          setUiMode(m.id, true);
        });
        uiModeRow.appendChild(b);
      }
      uiModeGrp.appendChild(uiModeRow);
      scroll.appendChild(uiModeGrp);

      // In-Game Skip Tutorial Island button (shown strictly while tutorialStep < 25!)
      if (this.state && this.state.tutorialStep < 25) {
        const tutGrp = document.createElement('div');
        tutGrp.className = 'osrs-settings-group';
        tutGrp.innerHTML = `<div class="osrs-settings-title">Tutorial Island (${this.state.tutorialStep}/25)</div>`;
        const skipTutBtn = document.createElement('button');
        skipTutBtn.type = 'button';
        skipTutBtn.dataset.skipTutorialBtn = 'settings';
        skipTutBtn.className = 'osrs-stone-btn green';
        skipTutBtn.style.width = '100%';
        skipTutBtn.textContent = `${t('settings.skipTutorialNow')} (Lumbridge)`;
        skipTutBtn.title = cpL(
          'Skip Tutorial Island and receive the standard starter adventurer kit in Lumbridge',
          'Pule a Tutorial Island e receba o kit inicial padrão em Lumbridge',
          'Omite Tutorial Island y recibe el equipo inicial estándar en Lumbridge'
        );
        skipTutBtn.addEventListener('click', () => {
          this.cb.onSfx?.('ui_click');
          skipTutBtn.disabled = true;
          this.cb.onSend({ t: 'skip_tutorial' });
        });
        tutGrp.appendChild(skipTutBtn);
        scroll.appendChild(tutGrp);
      }

      const disp = document.createElement('div');
      disp.className = 'osrs-settings-group';
      disp.innerHTML = `<div class="osrs-settings-title">${escapeHtml(t('settings.graphics'))}</div>`;

      const gfxRow = document.createElement('div');
      gfxRow.className = 'osrs-settings-gfx-row';

      const gfxPresets: { id: GraphicsQuality; label: string; title: string }[] = [
        {
          id: 'hdos_ultra',
          label: t('settings.qualityHdos'),
          title: cpL(
            '1024px PCF Shadows, PBR Textures, Distant Horizons LOD',
            'Sombras PCF 1024px, Texturas PBR, Distant Horizons LOD',
            'Sombras PCF 1024px, Texturas PBR, Distant Horizons LOD'
          ),
        },
        {
          id: 'hdos_high',
          label: t('settings.hdosHigh'),
          title: cpL(
            '1024px Shadows, PBR Textures & Reflective Water',
            'Sombras 1024px, Texturas PBR e Água Reflexiva',
            'Sombras 1024px, Texturas PBR y Agua Reflectante'
          ),
        },
        {
          id: 'classic_2007',
          label: t('settings.classic2007'),
          title: cpL(
            'Low-spec 2007 matte shading (shadows off)',
            'Sombreamento fosco 2007 leve (sombras desligadas)',
            'Sombreado mate 2007 ligero (sin sombras)'
          ),
        },
      ];
      for (const g of gfxPresets) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `osrs-stone-btn${this.settings.graphicsQuality === g.id ? ' active' : ''}`;
        b.textContent = g.label;
        b.title = g.title;
        b.addEventListener('click', () => {
          this.cb.onSfx?.('ui_click');
          emitSettings({ graphicsQuality: g.id });
        });
        gfxRow.appendChild(b);
      }
      disp.appendChild(gfxRow);

      const modeRow = document.createElement('div');
      modeRow.className = 'osrs-settings-mode-row';

      const modes: { id: ScreenMode; label: string; title: string; icon: HudIconName }[] = [
        { id: 'resizable', label: t('settings.resizable'), title: t('settings.resizable'), icon: 'resizableMode' },
        { id: 'fixed', label: t('settings.fixedMode'), title: `${t('settings.fixedMode')} (765×503)`, icon: 'fixedMode' },
      ];
      for (const m of modes) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `osrs-stone-btn osrs-btn-with-icon${this.settings.screenMode === m.id ? ' active' : ''}`;
        b.innerHTML = `${renderHudIcon(m.icon, 11, 'osrs-hud-svg')}<span class="osrs-btn-lbl">${escapeHtml(m.label)}</span>`;
        b.title = m.title;
        b.addEventListener('click', () => {
          this.cb.onSfx?.('ui_click');
          emitSettings({ screenMode: m.id });
        });
        modeRow.appendChild(b);
      }
      disp.appendChild(modeRow);

      const scaleRow = document.createElement('div');
      scaleRow.style.display = 'flex';
      scaleRow.style.alignItems = 'center';
      scaleRow.style.justifyContent = 'space-between';
      scaleRow.style.marginBottom = '5px';
      scaleRow.innerHTML = `<span class="osrs-p11 osrs-shadow" style="color:#E6D8B5">${escapeHtml(t('settings.uiScale'))}:</span>`;
      const scaleBtns = document.createElement('div');
      scaleBtns.style.display = 'flex';
      scaleBtns.style.gap = '2px';
      for (const sc of [1, 1.25, 1.5] as UiScale[]) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `osrs-stone-btn${this.settings.uiScale === sc ? ' active' : ''}`;
        b.style.padding = '2px 5px';
        b.textContent = `${sc}x`;
        b.addEventListener('click', () => {
          this.cb.onSfx?.('ui_click');
          emitSettings({ uiScale: sc });
        });
        scaleBtns.appendChild(b);
      }
      scaleRow.appendChild(scaleBtns);
      disp.appendChild(scaleRow);

      // Authentic 4-Pip OSRS Brightness Bar
      const brightRow = document.createElement('div');
      brightRow.className = 'osrs-pip-row';
      const bLbl = document.createElement('span');
      bLbl.className = 'osrs-inline-icon-lbl';
      bLbl.innerHTML = `${renderHudIcon('sun', 12, 'osrs-hud-svg')}<span>${escapeHtml(t('settings.bright'))}</span>`;
      const bTrack = document.createElement('div');
      bTrack.className = 'osrs-pip-track';
      for (let lvl = 1; lvl <= 4; lvl++) {
        const pip = document.createElement('button');
        pip.type = 'button';
        pip.className = `osrs-pip-btn${this.settings.brightness >= lvl ? ' on' : ''}`;
        pip.title = `${t('settings.bright')} ${lvl}/4`;
        pip.addEventListener('click', () => {
          this.cb.onSfx?.('ui_click');
          emitSettings({ brightness: lvl });
        });
        bTrack.appendChild(pip);
      }
      brightRow.append(bLbl, bTrack);
      disp.appendChild(brightRow);

      // Full-width 1-col toggle rows -> ZERO clipping across EN / PT-BR / ES on Desktop & Mobile!
      const toggleGrid = document.createElement('div');
      toggleGrid.className = 'osrs-settings-toggles-col';
      toggleGrid.appendChild(
        mkToggle(
          t('settings.hideRoofs'),
          this.settings.hideRoofs,
          () => emitSettings({ hideRoofs: !this.settings.hideRoofs }),
          undefined,
          'roof'
        )
      );
      toggleGrid.appendChild(
        mkToggle(
          t('settings.blackSky'),
          this.settings.classicBlackSkybox,
          () => emitSettings({ classicBlackSkybox: !this.settings.classicBlackSkybox }),
          undefined,
          'sky'
        )
      );
      toggleGrid.appendChild(
        mkToggle(
          t('settings.clearChat'),
          this.settings.translucentChatbox,
          () => emitSettings({ translucentChatbox: !this.settings.translucentChatbox }),
          undefined,
          'display'
        )
      );
      toggleGrid.appendChild(
        mkToggle(
          t('settings.splitPm'),
          this.settings.splitPrivateChat,
          () => emitSettings({ splitPrivateChat: !this.settings.splitPrivateChat }),
          undefined,
          'chatPrivate'
        )
      );
      toggleGrid.appendChild(
        mkToggle(
          t('settings.showPerf'),
          this.settings.showPerformanceStats,
          () => emitSettings({ showPerformanceStats: !this.settings.showPerformanceStats }),
          cpL(
            'Show subtle FPS, server tick, and online count pill below the minimap',
            'Exibe FPS, tick do servidor e jogadores online abaixo do minimapa',
            'Muestra FPS, tick del servidor y jugadores en línea debajo del minimapa'
          ),
          'info'
        )
      );
      disp.appendChild(toggleGrid);

      if (!this.tutorialRawMode && this.cb.onOpenPluginsHub) {
        const pluginsBtn = document.createElement('button');
        pluginsBtn.type = 'button';
        pluginsBtn.className = 'osrs-stone-btn osrs-btn-with-icon rl-settings-plugins-btn';
        pluginsBtn.dataset.settingsPluginsBtn = 'true';
        pluginsBtn.style.width = '100%';
        pluginsBtn.style.marginTop = '4px';
        pluginsBtn.innerHTML = `${renderHudIcon('plugins', 13, 'osrs-hud-svg')}<span>${escapeHtml(t('plugins.title'))}</span>`;
        pluginsBtn.title = cpL(
          'Configure Tile Indicators, Ground Items, XP/Loot Trackers, Distant Horizons & more',
          'Configure Indicadores, Itens no Chão, Rastreadores de XP/Loot, Distant Horizons e mais',
          'Configura Indicadores, Objetos en el Suelo, Rastreadores de XP/Botín, Distant Horizons y más'
        );
        pluginsBtn.addEventListener('click', () => {
          this.cb.onSfx?.('ui_click');
          this.cb.onOpenPluginsHub?.();
        });
        disp.appendChild(pluginsBtn);
      }
      scroll.appendChild(disp);

      if (this.cb.onOpenAccountSecurity) {
        const secGrp = document.createElement('div');
        secGrp.className = 'osrs-settings-group';
        secGrp.innerHTML = `<div class="osrs-settings-title osrs-inline-icon-lbl">${renderHudIcon('account', 12, 'osrs-hud-svg')}<span>${escapeHtml(t('tab.account'))}</span></div>`;
        const secBtn = document.createElement('button');
        secBtn.type = 'button';
        secBtn.className = 'osrs-stone-btn osrs-btn-with-icon green';
        secBtn.style.width = '100%';
        secBtn.innerHTML = `${renderHudIcon('shield', 13, 'osrs-hud-svg')}<span>${escapeHtml(t('settings.account'))}</span>`;
        secBtn.addEventListener('click', () => {
          this.cb.onSfx?.('ui_click');
          this.cb.onOpenAccountSecurity?.();
        });
        secGrp.appendChild(secBtn);
        scroll.appendChild(secGrp);
      }
    } else if (this.settingsSubTab === 'audio') {
      const audioGrp = document.createElement('div');
      audioGrp.className = 'osrs-settings-group osrs-settings-audio-grp';
      audioGrp.innerHTML = `<div class="osrs-settings-title osrs-inline-icon-lbl">${renderHudIcon('audio', 12, 'osrs-hud-svg')}<span>${escapeHtml(t('settings.audio'))}</span></div>`;

      // Wave 18: Fine-grained 0-100% (1% step) smooth sliders + individual SVG Mute toggles!
      // Updates DOM values & WebAudio GainNodes IN PLACE during drag (ZERO panel rebuild / focus loss!).
      const busVisualUpdaters: Array<() => void> = [];
      const mkAudioSlider = (opts: {
        busKey: 'master' | 'music' | 'sfx' | 'ambience';
        label: string;
        icon: HudIconName;
        getVol: () => number;
        setVol: (v: number) => void;
        getMuted: () => boolean;
        toggleMute: () => void;
      }) => {
        const row = document.createElement('div');
        row.className = 'osrs-audio-bus-row';
        row.dataset.audioBus = opts.busKey;

        const topLine = document.createElement('div');
        topLine.className = 'osrs-audio-bus-hdr';

        const lbl = document.createElement('span');
        lbl.className = 'osrs-inline-icon-lbl osrs-audio-bus-label';
        lbl.innerHTML = `${renderHudIcon(opts.icon, 11, 'osrs-hud-svg')}<span>${escapeHtml(opts.label)}</span>`;

        const pctEl = document.createElement('span');
        pctEl.className = 'osrs-audio-bus-pct';
        pctEl.dataset.audioPct = opts.busKey;

        topLine.append(lbl, pctEl);

        const ctrlLine = document.createElement('div');
        ctrlLine.className = 'osrs-audio-bus-ctrl';

        const muteBtn = document.createElement('button');
        muteBtn.type = 'button';
        muteBtn.className = 'osrs-stone-btn osrs-audio-mute-btn';
        muteBtn.dataset.audioMute = opts.busKey;

        const slider = document.createElement('input');
        slider.type = 'range';
        slider.min = '0';
        slider.max = '100';
        slider.step = '1';
        slider.className = 'osrs-audio-slider';
        slider.dataset.audioSlider = opts.busKey;
        slider.setAttribute('aria-label', opts.label);

        const syncRowVisual = () => {
          const pct = Math.round(Math.max(0, Math.min(1, opts.getVol())) * 100);
          const effectiveMuted =
            opts.busKey === 'master'
              ? this.audioState.muted
              : this.audioState.muted || opts.getMuted();
          const ownMuted = opts.getMuted();
          slider.value = String(pct);
          slider.style.setProperty('--osrs-fill', `${effectiveMuted ? 0 : pct}%`);
          row.classList.toggle('muted', effectiveMuted);
          muteBtn.classList.toggle('muted', ownMuted);
          muteBtn.innerHTML = renderHudIcon(
            ownMuted || pct === 0 ? 'volumeMute' : pct < 45 ? 'volumeLow' : 'volumeHigh',
            12,
            'osrs-hud-svg'
          );
          muteBtn.title = ownMuted
            ? t('settings.unmuteBus', { bus: opts.label })
            : t('settings.muteBus', { bus: opts.label });
          muteBtn.setAttribute('aria-pressed', ownMuted ? 'true' : 'false');
          pctEl.textContent = effectiveMuted ? '0%' : `${pct}%`;
        };
        busVisualUpdaters.push(syncRowVisual);
        syncRowVisual();

        slider.addEventListener('pointerdown', () => {
          this.isDraggingAudioSlider = true;
        });
        const endDrag = () => {
          this.isDraggingAudioSlider = false;
        };
        slider.addEventListener('pointerup', endDrag);
        slider.addEventListener('pointercancel', endDrag);
        slider.addEventListener('change', endDrag);
        slider.addEventListener('input', () => {
          const v = Math.max(0, Math.min(1, Number(slider.value) / 100));
          opts.setVol(v);
          for (const fn of busVisualUpdaters) fn();
          syncGlobalMuteBtn();
        });

        muteBtn.addEventListener('click', () => {
          this.cb.onSfx?.('ui_click');
          opts.toggleMute();
          for (const fn of busVisualUpdaters) fn();
          syncGlobalMuteBtn();
        });

        ctrlLine.append(muteBtn, slider);
        row.append(topLine, ctrlLine);
        return row;
      };

      audioGrp.appendChild(
        mkAudioSlider({
          busKey: 'master',
          label: t('settings.masterVolume'),
          icon: 'volumeHigh',
          getVol: () => this.audioState.masterVolume ?? this.settings.masterVolume ?? 0.85,
          setVol: (v) => {
            this.audioState.masterVolume = v;
            this.settings.masterVolume = v;
            if (v > 0 && this.audioState.muted) {
              this.audioState.muted = false;
              this.settings.muted = false;
              this.cb.onAudioMuteToggle(false);
            }
            this.cb.onAudioMasterVolumeChange?.(v);
          },
          getMuted: () => this.audioState.muted,
          toggleMute: () => {
            const next = !this.audioState.muted;
            this.audioState.muted = next;
            this.settings.muted = next;
            this.cb.onAudioMuteToggle(next);
          },
        })
      );
      audioGrp.appendChild(
        mkAudioSlider({
          busKey: 'music',
          label: t('settings.music'),
          icon: 'musicNote',
          getVol: () => this.audioState.musicVolume,
          setVol: (v) => {
            this.audioState.musicVolume = v;
            this.settings.musicVolume = v;
            if (v > 0 && this.audioState.musicMuted) {
              this.audioState.musicMuted = false;
              this.settings.musicMuted = false;
              this.cb.onAudioBusMuteToggle?.('music', false);
            }
            this.cb.onAudioVolumeChange('music', v);
          },
          getMuted: () => Boolean(this.audioState.musicMuted),
          toggleMute: () => {
            const next = !this.audioState.musicMuted;
            this.audioState.musicMuted = next;
            this.settings.musicMuted = next;
            this.cb.onAudioBusMuteToggle?.('music', next);
          },
        })
      );
      audioGrp.appendChild(
        mkAudioSlider({
          busKey: 'sfx',
          label: t('settings.sfx'),
          icon: 'audio',
          getVol: () => this.audioState.sfxVolume,
          setVol: (v) => {
            this.audioState.sfxVolume = v;
            this.settings.sfxVolume = v;
            if (v > 0 && this.audioState.sfxMuted) {
              this.audioState.sfxMuted = false;
              this.settings.sfxMuted = false;
              this.cb.onAudioBusMuteToggle?.('sfx', false);
            }
            this.cb.onAudioVolumeChange('sfx', v);
          },
          getMuted: () => Boolean(this.audioState.sfxMuted),
          toggleMute: () => {
            const next = !this.audioState.sfxMuted;
            this.audioState.sfxMuted = next;
            this.settings.sfxMuted = next;
            this.cb.onAudioBusMuteToggle?.('sfx', next);
          },
        })
      );
      audioGrp.appendChild(
        mkAudioSlider({
          busKey: 'ambience',
          label: t('settings.ambience'),
          icon: 'volumeLow',
          getVol: () => this.audioState.ambienceVolume,
          setVol: (v) => {
            this.audioState.ambienceVolume = v;
            this.settings.ambienceVolume = v;
            if (v > 0 && this.audioState.ambienceMuted) {
              this.audioState.ambienceMuted = false;
              this.settings.ambienceMuted = false;
              this.cb.onAudioBusMuteToggle?.('ambience', false);
            }
            this.cb.onAudioVolumeChange('ambience', v);
          },
          getMuted: () => Boolean(this.audioState.ambienceMuted),
          toggleMute: () => {
            const next = !this.audioState.ambienceMuted;
            this.audioState.ambienceMuted = next;
            this.settings.ambienceMuted = next;
            this.cb.onAudioBusMuteToggle?.('ambience', next);
          },
        })
      );

      const muteBtn = document.createElement('button');
      muteBtn.type = 'button';
      muteBtn.dataset.audioGlobalMute = 'true';
      muteBtn.style.width = '100%';
      muteBtn.style.marginTop = '4px';
      const syncGlobalMuteBtn = () => {
        const isMuted = this.audioState.muted;
        muteBtn.className = `osrs-stone-btn osrs-btn-with-icon${isMuted ? ' active' : ''}`;
        muteBtn.setAttribute('aria-pressed', isMuted ? 'true' : 'false');
        const label = t(isMuted ? 'settings.unmute' : 'settings.mute');
        muteBtn.title = label;
        muteBtn.innerHTML = `${renderHudIcon(isMuted ? 'volumeMute' : 'volumeHigh', 12, 'osrs-hud-svg')}<span>${escapeHtml(label)}</span>`;
      };
      syncGlobalMuteBtn();
      muteBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        const next = !this.audioState.muted;
        this.audioState.muted = next;
        this.settings.muted = next;
        this.cb.onAudioMuteToggle(next);
        for (const fn of busVisualUpdaters) fn();
        syncGlobalMuteBtn();
      });
      audioGrp.appendChild(muteBtn);
      scroll.appendChild(audioGrp);
    } else {
      // Controls Sub-Tab
      const ctrlGrp = document.createElement('div');
      ctrlGrp.className = 'osrs-settings-group';
      ctrlGrp.innerHTML = `<div class="osrs-settings-title osrs-inline-icon-lbl">${renderHudIcon('controls', 12, 'osrs-hud-svg')}<span>${escapeHtml(t('settings.controls'))}</span></div>`;

      const ctrlGrid = document.createElement('div');
      ctrlGrid.style.display = 'grid';
      ctrlGrid.style.gridTemplateColumns = '1fr';
      ctrlGrid.style.gap = '4px';
      ctrlGrid.appendChild(
        mkToggle(
          t('settings.shiftDrop'),
          this.settings.shiftClickDrop,
          () => emitSettings({ shiftClickDrop: !this.settings.shiftClickDrop }),
          'Hold Shift + Left-Click items in Inventory to drop instantly',
          'shiftDrop'
        )
      );
      ctrlGrid.appendChild(
        mkToggle(
          t('settings.escClose'),
          this.settings.escClosesInterface,
          () => emitSettings({ escClosesInterface: !this.settings.escClosesInterface }),
          'Press Escape to close modals or return to Inventory',
          'escKey'
        )
      );
      ctrlGrid.appendChild(
        mkToggle(
          t('settings.acceptAid'),
          this.settings.acceptAid,
          () => emitSettings({ acceptAid: !this.settings.acceptAid }),
          undefined,
          'aidHeart'
        )
      );
      if (isMobileMode()) {
        ctrlGrid.appendChild(
          mkToggle(
            'Tap-to-Drop',
            isTapToDropEnabled(),
            () => setTapToDropEnabled(!isTapToDropEnabled()),
            'Single-tap inventory items to drop them (paused while modals are open)',
            'shiftDrop'
          )
        );
        ctrlGrid.appendChild(
          mkToggle(
            '1-Tap Menu',
            isSingleTapMenuEnabled(),
            () => setSingleTapMenuEnabled(!isSingleTapMenuEnabled()),
            'Single-tap opens Choose Option context menu',
            'controls'
          )
        );
      }
      ctrlGrp.appendChild(ctrlGrid);

      const camRow = document.createElement('div');
      camRow.className = 'osrs-slider-row';
      camRow.style.marginTop = '8px';
      const camLbl = document.createElement('span');
      camLbl.textContent = t('settings.cameraSpeed');
      const camRange = document.createElement('input');
      camRange.type = 'range';
      camRange.min = '0.5';
      camRange.max = '2.0';
      camRange.step = '0.1';
      camRange.value = `${this.settings.cameraSpeed}`;
      camRange.addEventListener('input', () => {
        this.settings.cameraSpeed = Number(camRange.value);
        this.cb.onSettingsChange({ ...this.settings });
      });
      camRow.append(camLbl, camRange);
      ctrlGrp.appendChild(camRow);
      scroll.appendChild(ctrlGrp);

      // Admin-Only Tools & Bot Stress Controls (strictly gated by server isAdmin!)
      if (this.isSelfAdmin()) {
        const botGrp = document.createElement('div');
        botGrp.className = 'osrs-settings-group';
        botGrp.innerHTML = `<div class="osrs-settings-title osrs-inline-icon-lbl">${renderHudIcon('crown', 12, 'osrs-hud-svg')}<span>${escapeHtml(t('settings.adminTools'))}</span></div>`;
        if (this.cb.onOpenAdminPanel) {
          const openAdminBtn = document.createElement('button');
          openAdminBtn.type = 'button';
          openAdminBtn.className = 'osrs-stone-btn osrs-btn-with-icon osrs-admin-panel-btn';
          openAdminBtn.style.width = '100%';
          openAdminBtn.style.marginBottom = '6px';
          openAdminBtn.innerHTML = `${renderHudIcon('crown', 13, 'osrs-hud-svg')}<span>${escapeHtml(t('admin.title'))}</span>`;
          openAdminBtn.addEventListener('click', () => {
            this.cb.onSfx?.('ui_click');
            this.cb.onOpenAdminPanel?.();
          });
          botGrp.appendChild(openAdminBtn);
        }
        const botRow = document.createElement('div');
        botRow.style.display = 'grid';
        botRow.style.gridTemplateColumns = 'repeat(3, 1fr)';
        botRow.style.gap = '3px';
        for (const [count, label] of [
          [0, '0'],
          [50, '50'],
          [150, '150'],
          [250, '250'],
          [1000, '1k'],
          [10000, '10k'],
        ] as const) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = `osrs-stone-btn${this.activeBotDemoCount === count ? ' active' : ''}`;
          b.textContent = label;
          b.title = `Spawn ${count.toLocaleString('en-US')} live server bots`;
          b.addEventListener('click', () => {
            this.cb.onSfx?.('ui_click');
            this.activeBotDemoCount = count;
            this.cb.onStressBots(count);
            this.renderActivePanel();
          });
          botRow.appendChild(b);
        }
        botGrp.appendChild(botRow);
        scroll.appendChild(botGrp);
      }
    }

    this.panelWell.appendChild(scroll);
  }

  // =========================================================================
  // 13. EMOTES (All 27 Authentic F2P Emotes in Scrollable 4-Column Stone Grid!)
  // =========================================================================
  private renderEmotesTab(): void {
    const head = document.createElement('div');
    head.className = 'osrs-quest-header';
    head.style.marginBottom = '4px';
    head.innerHTML = `<span>${escapeHtml(t('tab.emotes'))}</span><span style="color:#C9B992;font-size:10px">${F2P_EMOTES.length} F2P</span>`;
    this.panelWell.appendChild(head);

    const scroll = document.createElement('div');
    scroll.className = 'osrs-scroll';
    scroll.style.flex = '1';
    scroll.style.minHeight = '0';

    const grid = document.createElement('div');
    grid.className = 'osrs-emote-grid-4';

    const quests = this.state?.quests;
    for (const em of F2P_EMOTES) {
      const locked =
        em.unlockSource === 'below_ice_mountain' &&
        (quests?.below_ice_mountain ?? 0) < 2;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `osrs-emote-btn${locked ? ' locked' : ''}`;
      btn.dataset.emoteId = em.id;
      const locEmName = localizeEmoteName(em.id, em.name);
      btn.innerHTML =
        `<span class="emote-icon-slot">` +
        `${renderEmoteIcon(em.id, 28, 'emote-svg')}` +
        (locked ? `<span class="emote-lock-badge">${renderHudIcon('lock', 11, 'osrs-hud-svg')}</span>` : '') +
        `</span>` +
        `<span class="emote-lbl">${escapeHtml(locEmName)}</span>`;
      btn.title = locked
        ? `${locEmName} (${cpL('Unlock via Below Ice Mountain', 'Desbloqueie em Below Ice Mountain', 'Desbloquea en Below Ice Mountain')})`
        : locEmName;
      btn.addEventListener('mouseenter', () =>
        this.cb.onHoverChange?.({ verb: 'Perform', targetName: locEmName, targetKind: 'none' })
      );
      btn.addEventListener('mouseleave', () => this.cb.onHoverChange?.(null));
      btn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        if (locked) {
          this.cb.onGameMessage?.(
            cpL(
              `You must complete Below Ice Mountain to unlock the ${em.name} emote.`,
              `Conclua Below Ice Mountain para desbloquear o emote ${locEmName}.`,
              `Completa Below Ice Mountain para desbloquear el gesto ${locEmName}.`
            )
          );
          return;
        }
        this.cb.onSend({ t: 'emote', animId: em.animId, emoteId: em.id });
      });
      grid.appendChild(btn);
    }
    scroll.appendChild(grid);
    this.panelWell.appendChild(scroll);
  }

  // =========================================================================
  // 14. MUSIC PLAYER (Green=Unlocked / Red=Locked / Cyan=Playing + Loop/Shuffle/Filter!)
  // =========================================================================
  private renderMusicTab(): void {
    const unlockedSet = new Set<string>([
      ...(this.state?.unlockedTracks ?? []),
      ...(this.audioState.unlockedTracks ?? []),
    ]);

    const head = document.createElement('div');
    head.className = 'osrs-quest-header';
    head.innerHTML = `<span>${escapeHtml(t('tab.music'))}</span><span style="color:#FFFF00">${unlockedSet.size} / ${MUSIC_TRACK_LIST.length}</span>`;
    this.panelWell.appendChild(head);

    const ctrlRow = document.createElement('div');
    ctrlRow.style.display = 'flex';
    ctrlRow.style.alignItems = 'center';
    ctrlRow.style.justifyContent = 'space-between';
    ctrlRow.style.margin = '3px 0';
    ctrlRow.style.gap = '3px';

    const playing = document.createElement('div');
    playing.className = 'osrs-p11 osrs-shadow osrs-inline-icon-lbl';
    playing.style.color = '#00FFFF';
    playing.style.flex = '1';
    playing.style.minWidth = '0';
    playing.style.overflow = 'hidden';
    const curTrack = MUSIC_TRACK_LIST.find((t) => t.id === this.audioState.currentTrackId);
    const mLang = getLang();
    const silenceLbl = mLang === 'pt-BR' ? 'Silêncio' : mLang === 'es' ? 'Silencio' : 'Silence';
    playing.innerHTML = `${renderHudIcon('musicNote', 12, 'osrs-hud-svg')}<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(curTrack ? curTrack.name : silenceLbl)}</span>`;

    const modeBtns = document.createElement('div');
    modeBtns.style.display = 'flex';
    modeBtns.style.gap = '2px';
    modeBtns.style.flexShrink = '0';

    const autoBtn = document.createElement('button');
    autoBtn.type = 'button';
    autoBtn.className = `osrs-stone-btn osrs-btn-with-icon${this.audioState.autoMode ? ' active' : ''}`;
    autoBtn.style.padding = '1px 4px';
    autoBtn.style.fontSize = '9px';
    autoBtn.innerHTML = `${renderHudIcon('autoMode', 10, 'osrs-hud-svg')}<span>${escapeHtml(t('music.auto'))}</span>`;
    autoBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.audioState.autoMode = true;
      this.cb.onMusicAutoToggle(true);
      this.renderActivePanel();
    });

    const manBtn = document.createElement('button');
    manBtn.type = 'button';
    manBtn.className = `osrs-stone-btn osrs-btn-with-icon${!this.audioState.autoMode ? ' active' : ''}`;
    manBtn.style.padding = '1px 4px';
    manBtn.style.fontSize = '9px';
    manBtn.innerHTML = `${renderHudIcon('manualMode', 10, 'osrs-hud-svg')}<span>${escapeHtml(t('music.manual'))}</span>`;
    manBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.audioState.autoMode = false;
      this.cb.onMusicAutoToggle(false);
      this.renderActivePanel();
    });

    const loopBtn = document.createElement('button');
    loopBtn.type = 'button';
    loopBtn.className = `osrs-stone-btn osrs-icon-only-btn${this.musicLoop ? ' active' : ''}`;
    loopBtn.style.padding = '1px 4px';
    const loopTip =
      mLang === 'pt-BR'
        ? 'Repetir faixa atual'
        : mLang === 'es'
          ? 'Repetir pista actual'
          : 'Loop current track';
    loopBtn.title = loopTip;
    loopBtn.setAttribute('aria-label', loopTip);
    loopBtn.innerHTML = renderHudIcon('loop', 11, 'osrs-hud-svg');
    loopBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.musicLoop = !this.musicLoop;
      this.renderActivePanel();
    });

    const shufBtn = document.createElement('button');
    shufBtn.type = 'button';
    shufBtn.className = 'osrs-stone-btn osrs-icon-only-btn';
    shufBtn.style.padding = '1px 4px';
    const shufTip =
      mLang === 'pt-BR'
        ? 'Tocar faixa desbloqueada aleatória'
        : mLang === 'es'
          ? 'Reproducir pista desbloqueada aleatoria'
          : 'Play random unlocked track';
    shufBtn.title = shufTip;
    shufBtn.setAttribute('aria-label', shufTip);
    shufBtn.innerHTML = renderHudIcon('shuffle', 11, 'osrs-hud-svg');
    shufBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      const unlockedList = MUSIC_TRACK_LIST.filter((t) => unlockedSet.has(t.id));
      if (unlockedList.length === 0) return;
      const pick = unlockedList[Math.floor(Math.random() * unlockedList.length)];
      this.audioState.autoMode = false;
      this.audioState.currentTrackId = pick.id;
      this.cb.onMusicTrackSelect(pick.id);
      this.renderActivePanel();
    });

    modeBtns.append(autoBtn, manBtn, loopBtn, shufBtn);
    ctrlRow.append(playing, modeBtns);
    this.panelWell.appendChild(ctrlRow);

    // Filter row: All / Unlocked / Locked
    const fRow = document.createElement('div');
    fRow.className = 'osrs-music-filters';
    for (const [fid, flbl] of [
      ['all', t('music.all')],
      ['unlocked', t('music.unlocked')],
      ['locked', t('music.locked')],
    ] as const) {
      const fb = document.createElement('button');
      fb.type = 'button';
      fb.className = `osrs-stone-btn${this.musicFilter === fid ? ' active' : ''}`;
      fb.textContent = flbl;
      fb.title = flbl;
      fb.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.musicFilter = fid;
        this.renderActivePanel();
      });
      fRow.appendChild(fb);
    }
    this.panelWell.appendChild(fRow);

    const list = document.createElement('div');
    list.className = 'osrs-scroll';
    list.style.flex = '1';
    list.style.minHeight = '0';

    for (const track of MUSIC_TRACK_LIST) {
      const unlocked = unlockedSet.has(track.id);
      if (this.musicFilter === 'unlocked' && !unlocked) continue;
      if (this.musicFilter === 'locked' && unlocked) continue;
      const isPlaying = this.audioState.currentTrackId === track.id;
      const row = document.createElement('div');
      row.className = `osrs-list-row${!unlocked ? ' locked' : ''}`;
      // Authentic OSRS colors: Cyan = playing, Green = unlocked, Red = locked!
      row.style.color = isPlaying ? '#00FFFF' : unlocked ? '#00FF00' : '#FF3838';
      row.style.fontWeight = isPlaying ? '700' : '400';
      const prettyZone = prettifyMusicZone(track.zone);
      const locHint = localizeMusicHint(track.unlockHint, getLang());
      row.title = unlocked
        ? `${track.name} — ${prettyZone} (${Math.round(track.durationSec)}s)`
        : `${track.name} (${cpL('Locked', 'Bloqueada', 'Bloqueada')}) — ${locHint}`;
      const statusSvg = isPlaying
        ? renderHudIcon('musicNote', 11, 'osrs-hud-svg')
        : unlocked
          ? renderHudIcon('unlock', 10, 'osrs-hud-svg')
          : renderHudIcon('lock', 10, 'osrs-hud-svg');
      row.innerHTML = `<span class="osrs-inline-icon-lbl" style="min-width:0;overflow:hidden">${statusSvg}<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(track.name)}</span></span><span class="osrs-music-zone-lbl">${escapeHtml(prettyZone)}</span>`;
      row.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        // FIX: Never play or fake-switch to a locked track! Show unlock hint in chatbox instead!
        if (!unlocked) {
          this.cb.onGameMessage?.(
            cpL(
              `You have not unlocked "${track.name}" yet. Unlock hint: ${locHint}`,
              `Você ainda não desbloqueou "${track.name}". Dica: ${locHint}`,
              `Aún no has desbloqueado "${track.name}". Pista: ${locHint}`
            )
          );
          return;
        }
        this.audioState.autoMode = false;
        this.audioState.currentTrackId = track.id;
        this.cb.onMusicTrackSelect(track.id);
        this.renderActivePanel();
      });
      list.appendChild(row);
    }
    this.panelWell.appendChild(list);
  }

  destroy(): void {
    this.unsubUiMode();
    this.unsubMobileToggles();
    this.unsubLang();
    if (this.settingsLangCleanup) {
      this.settingsLangCleanup();
      this.settingsLangCleanup = null;
    }
    window.removeEventListener('keydown', this.keyHandler);
    window.removeEventListener('keyup', this.keyUpHandler);
    window.removeEventListener('blur', this.blurHandler);
    this.tooltipEl.remove();
    this.root.remove();
  }
}
