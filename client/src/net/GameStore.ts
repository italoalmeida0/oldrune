// Reactive Client State Store for Open OldRune (zero-churn section subscriptions + delta-meta player cache)

import {
  BankTabState,
  ChatMessageEvent,
  ClimbChoicePrompt,
  CombatStyle,
  DEFAULT_APPEARANCE,
  DialogueState,
  EquipmentMap,
  EquipmentSlot,
  FriendEntry,
  FullPlayerSyncPayload,
  GeOfferState,
  GraphicsQuality,
  GroundItemState,
  HintArrowState,
  HitsplatEvent,
  INVENTORY_SIZE,
  ITEMS_BY_ID,
  ItemStack,
  LUMBRIDGE_SPAWN,
  MakeXPrompt,
  NpcPublicState,
  ObjectDeltaEvent,
  ObjectDeltaState,
  ObjectDeltaStateCode,
  Plane,
  PlayerAppearance,
  PlayerMetaEntry,
  PlayerPublicState,
  PlayerSkills,
  PrayerId,
  QuestId,
  S2CMessage,
  SectorTickFrame,
  SelfTickFrame,
  ShopViewState,
  SkillId,
  SPECTATOR_DEFAULT_SPEED,
  SpellId,
  TickFrame,
  TradeScreenState,
  TutorialStep,
  VISIBLE_EQUIP_SLOTS,
  createInitialSkills,
  getTutorialHintArrow,
  getWildernessLevel,
  totalXp,
} from '../../../shared/index.js';

export type StoreSection =
  | 'auth'
  | 'vitals'
  | 'skills'
  | 'inventory'
  | 'equipment'
  | 'prayers'
  | 'quests'
  | 'tutorial'
  | 'chat'
  | 'modal'
  | 'friends'
  | 'tick'
  | 'settings';

export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

export interface ClientSettings {
  fixedMode: boolean;
  graphicsQuality: GraphicsQuality;
  hideRoofs: boolean;
  classicBlackSky: boolean;
  cameraSpeed: number; // 0.5 .. 2.0
  uiScale: number; // 1.0 | 1.25 | 1.5
  chatTransparent: boolean;
}

export interface SmithingModalState {
  barItemId: string;
  barCount: number;
  smithingLevel: number;
}

export interface TanningModalState {
  cowhideCount: number;
  coins: number;
}

export interface GeSearchResult {
  itemId: string;
  name: string;
  guidePrice: number;
}

export interface DynamicFireState {
  objectId: number;
  plane: Plane;
  x: number;
  z: number;
}

const SETTINGS_STORAGE_KEY = 'open_oldrune_settings_v1';
const LEGACY_SETTINGS_STORAGE_KEY = 'gielinor2007_settings_v1';
const MAX_CHAT_LINES = 200;
const MAX_PLAYER_META_CACHE = 512;
const MAX_META_REQ_PER_TICK = 64;

interface CachedPlayerMeta {
  name: string;
  appearance: PlayerAppearance;
  visibleEquip: Partial<Record<EquipmentSlot, number>>;
  metaVersion: number;
  isAdmin?: boolean;
}

function loadSavedSettings(): ClientSettings {
  const defaults: ClientSettings = {
    fixedMode: false,
    graphicsQuality: 'hdos_ultra',
    hideRoofs: false,
    classicBlackSky: false,
    cameraSpeed: 1.0,
    uiScale: 1.0,
    chatTransparent: false,
  };
  try {
    if (typeof localStorage === 'undefined') return defaults;
    const raw =
      localStorage.getItem(SETTINGS_STORAGE_KEY) ??
      localStorage.getItem(LEGACY_SETTINGS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<ClientSettings>;
    return { ...defaults, ...parsed };
  } catch {
    return defaults;
  }
}

export class GameStore {
  // Connection & Auth
  connectionStatus: ConnectionStatus = 'disconnected';
  authError: string | null = null;
  loggedIn = false;
  inWorld = false;
  rttMs = 0;
  onlineCount = 0;
  serverTickDurationMs = 0;
  currentTick = 0;

  // Player Identity & Position
  playerId = 0;
  username = '';
  displayName = '';
  email: string | null = null;
  totpEnabled = false;
  isAdmin = false;
  spectator = false;
  flyY = 0;
  flySpeed: number = SPECTATOR_DEFAULT_SPEED;
  apiToken: string | null = null;
  rights = 0;
  x: number = LUMBRIDGE_SPAWN.x;
  z: number = LUMBRIDGE_SPAWN.z;
  plane: Plane = 0;
  appearance: PlayerAppearance = { ...DEFAULT_APPEARANCE };
  needsMakeover = false;
  tutorialStep: TutorialStep = 0;
  hintArrow: HintArrowState = getTutorialHintArrow(0);
  homeTpReadyAt = 0;
  lastLoginAt = 0;

  // Vitals & Combat
  hp = 10;
  maxHp = 10;
  prayer = 1;
  maxPrayer = 1;
  runEnergy = 10000;
  runEnabled = false;
  specialEnergy = 100;
  specArmed = false;
  autoRetaliate = true;
  inCombat = false;
  stunned = false;
  skulled = false;
  multiCombat = false;
  wildernessLevel = 0;
  combatStyle: CombatStyle = 'accurate';
  autocastSpell: SpellId | null = null;
  activePrayers: PrayerId[] = [];
  quickPrayers: PrayerId[] = [];

  // Skills
  skills: PlayerSkills = createInitialSkills();
  combatLevel = 3;
  totalLevel = 32;
  totalXpValue = 1154;

  // Inventory & Equipment
  inventory: (ItemStack | null)[] = new Array(INVENTORY_SIZE).fill(null);
  equipment: EquipmentMap = {};
  weightKg = 0;

  // Quests (All 22 Real OSRS F2P Quests — 44 QP)
  quests: Record<QuestId, number> = {
    cooks_assistant: 0,
    sheep_shearer: 0,
    goblin_diplomacy: 0,
    restless_ghost: 0,
    rune_mysteries: 0,
    vampyre_slayer: 0,
    romeo_and_juliet: 0,
    demon_slayer: 0,
    dragon_slayer: 0,
    imp_catcher: 0,
    dorics_quest: 0,
    ernest_the_chicken: 0,
    shield_of_arrav: 0,
    prince_ali_rescue: 0,
    black_knights_fortress: 0,
    the_knights_sword: 0,
    pirates_treasure: 0,
    witchs_potion: 0,
    misthalin_mystery: 0,
    the_corsair_curse: 0,
    x_marks_the_spot: 0,
    below_ice_mountain: 0,
    druidic_ritual: 0,
    lost_city: 0,
    warriors_guild_defenders: 0,
  };
  questPoints = 0;

  // Active Modals & Prompts
  dialogue: DialogueState | null = null;
  climbPrompt: ClimbChoicePrompt | null = null;
  makeXPrompt: MakeXPrompt | null = null;
  smithingModal: SmithingModalState | null = null;
  tanningModal: TanningModalState | null = null;
  bank: BankTabState | null = null;
  shop: ShopViewState | null = null;
  trade: TradeScreenState | null = null;
  geOpen = false;
  geSlots: GeOfferState[] = [];
  geGuidePrices: Record<string, number> = {};
  geSearchResults: GeSearchResult[] = [];

  // Social, Audio & Chat
  friends: FriendEntry[] = [];
  ignores: string[] = [];
  unlockedTracks: string[] = ['scape_main', 'newbie_melody'];
  chatLog: ChatMessageEvent[] = [];

  // Live World State from Binary S2C_TICK (double-buffered Maps for zero-GC 10k-hotspot ticks!)
  players = new Map<number, PlayerPublicState>();
  npcs = new Map<number, NpcPublicState>();
  groundItems = new Map<number, GroundItemState>();
  objectStates = new Map<number, ObjectDeltaStateCode>();
  dynamicFires = new Map<number, DynamicFireState>();
  latestTick: TickFrame | null = null;
  lastTickReceivedAt = 0;

  // Double-buffered scratch Maps & v3/v4/v5 split-tick merge buffers
  private playersScratch = new Map<number, PlayerPublicState>();
  private npcsScratch = new Map<number, NpcPublicState>();
  private groundScratch = new Map<number, GroundItemState>();
  private publicGroundItems: GroundItemState[] = [];
  private privateGroundItems: GroundItemState[] = [];
  private selfPublicState: PlayerPublicState | null = null;
  private selfVisibleEquip: Partial<Record<EquipmentSlot, number>> = {};
  private lastSelfHitsplatsTick = -1;
  private lastSelfHitsplats: HitsplatEvent[] = [];
  private lastSectorHitsplatsTick = -1;
  private lastSectorHitsplats: HitsplatEvent[] = [];
  private lastSelfTick = -1;
  private lastSectorTick = -1;
  private ignoreSet = new Set<string>();
  private metaReqSentTick = new Map<number, number>();

  // LRU-capped (512 entries) cache for player name, appearance & visible equipment
  private playerMetaCache = new Map<number, CachedPlayerMeta>();

  // Client Settings
  settings: ClientSettings = loadSavedSettings();

  // Listeners
  private globalListeners = new Set<(section: StoreSection) => void>();
  private sectionListeners = new Map<StoreSection, Set<() => void>>();

  subscribe(listener: (section: StoreSection) => void): () => void {
    this.globalListeners.add(listener);
    return () => this.globalListeners.delete(listener);
  }

  subscribeSection(section: StoreSection, listener: () => void): () => void {
    let set = this.sectionListeners.get(section);
    if (!set) {
      set = new Set();
      this.sectionListeners.set(section, set);
    }
    set.add(listener);
    return () => set!.delete(listener);
  }

  emit(section: StoreSection): void {
    const set = this.sectionListeners.get(section);
    if (set) {
      for (const fn of set) fn();
    }
    for (const fn of this.globalListeners) fn(section);
  }

  setConnectionStatus(status: ConnectionStatus): void {
    if (this.connectionStatus === status) return;
    this.connectionStatus = status;
    this.emit('auth');
  }

  setAuthError(message: string | null): void {
    this.authError = message;
    this.emit('auth');
  }

  enterWorld(): void {
    this.inWorld = true;
    this.emit('auth');
  }

  updateSettings(patch: Partial<ClientSettings>): void {
    this.settings = { ...this.settings, ...patch };
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(this.settings));
      }
    } catch {
      // Ignore storage errors in private browsing
    }
    this.emit('settings');
  }

  pushChat(msg: ChatMessageEvent): void {
    this.chatLog.push(msg);
    if (this.chatLog.length > MAX_CHAT_LINES) {
      this.chatLog.splice(0, this.chatLog.length - MAX_CHAT_LINES);
    }
    this.emit('chat');
  }

  clearModals(): void {
    const hadAny =
      this.dialogue !== null ||
      this.climbPrompt !== null ||
      this.makeXPrompt !== null ||
      this.smithingModal !== null ||
      this.tanningModal !== null ||
      this.bank !== null ||
      this.shop !== null ||
      this.trade !== null ||
      this.geOpen;
    this.dialogue = null;
    this.climbPrompt = null;
    this.makeXPrompt = null;
    this.smithingModal = null;
    this.tanningModal = null;
    this.bank = null;
    this.shop = null;
    this.trade = null;
    this.geOpen = false;
    if (hadAny) this.emit('modal');
  }

  resetSession(): void {
    this.loggedIn = false;
    this.inWorld = false;
    this.playerId = 0;
    this.email = null;
    this.totpEnabled = false;
    this.isAdmin = false;
    this.spectator = false;
    this.flyY = 0;
    this.flySpeed = SPECTATOR_DEFAULT_SPEED;
    this.apiToken = null;
    this.wildernessLevel = 0;
    this.players.clear();
    this.playersScratch.clear();
    this.npcs.clear();
    this.npcsScratch.clear();
    this.groundItems.clear();
    this.groundScratch.clear();
    this.publicGroundItems.length = 0;
    this.privateGroundItems.length = 0;
    this.selfPublicState = null;
    this.selfVisibleEquip = {};
    this.lastSelfHitsplatsTick = -1;
    this.lastSelfHitsplats = [];
    this.lastSectorHitsplatsTick = -1;
    this.lastSectorHitsplats = [];
    this.lastSelfTick = -1;
    this.lastSectorTick = -1;
    this.skulled = false;
    this.multiCombat = false;
    this.objectStates.clear();
    this.dynamicFires.clear();
    this.playerMetaCache.clear();
    this.metaReqSentTick.clear();
    this.ignoreSet.clear();
    this.latestTick = null;
    this.clearModals();
    this.emit('auth');
  }

  private getMetaLRU(id: number): CachedPlayerMeta | undefined {
    const entry = this.playerMetaCache.get(id);
    if (!entry) return undefined;
    // Refresh LRU recency in O(1)
    this.playerMetaCache.delete(id);
    this.playerMetaCache.set(id, entry);
    return entry;
  }

  private setMetaLRU(id: number, meta: CachedPlayerMeta): void {
    if (this.playerMetaCache.has(id)) {
      this.playerMetaCache.delete(id);
    } else if (this.playerMetaCache.size >= MAX_PLAYER_META_CACHE) {
      const oldestKey = this.playerMetaCache.keys().next().value;
      if (oldestKey !== undefined && oldestKey !== this.playerId) {
        this.playerMetaCache.delete(oldestKey);
      } else {
        // Evict second-oldest if oldest happened to be self
        const iter = this.playerMetaCache.keys();
        iter.next();
        const second = iter.next().value;
        if (second !== undefined) this.playerMetaCache.delete(second);
      }
    }
    this.playerMetaCache.set(id, meta);
  }

  private rebuildSelfVisibleEquip(): void {
    const out: Partial<Record<EquipmentSlot, number>> = {};
    for (let i = 0; i < VISIBLE_EQUIP_SLOTS.length; i++) {
      const slot = VISIBLE_EQUIP_SLOTS[i];
      const st = this.equipment[slot];
      if (st) {
        const def = ITEMS_BY_ID[st.itemId];
        if (def) out[slot] = def.numericId;
      }
    }
    this.selfVisibleEquip = out;
    if (this.playerId > 0) {
      const prev = this.playerMetaCache.get(this.playerId);
      this.setMetaLRU(this.playerId, {
        name: this.displayName || this.username,
        appearance: this.appearance,
        visibleEquip: out,
        metaVersion: prev?.metaVersion ?? 0,
        isAdmin: this.isAdmin,
      });
    }
    if (this.selfPublicState) {
      this.selfPublicState.visibleEquip = out;
      this.selfPublicState.appearance = this.appearance;
      this.selfPublicState.name = this.displayName || this.username;
      this.selfPublicState.isAdmin = this.isAdmin;
    }
  }

  private rebuildIgnoreSet(): void {
    this.ignoreSet.clear();
    for (let i = 0; i < this.ignores.length; i++) {
      this.ignoreSet.add(this.ignores[i].toLowerCase());
    }
  }

  private applyObjectDeltas(deltas: readonly ObjectDeltaEvent[]): void {
    for (let i = 0; i < deltas.length; i++) {
      const d = deltas[i];
      if (d.state === ObjectDeltaState.FIRE_SPAWN) {
        this.dynamicFires.set(d.objectId, { objectId: d.objectId, plane: d.plane, x: d.x, z: d.z });
      } else if (d.state === ObjectDeltaState.FIRE_DESPAWN) {
        this.dynamicFires.delete(d.objectId);
      } else if (d.state === ObjectDeltaState.NORMAL) {
        this.objectStates.delete(d.objectId);
      } else {
        this.objectStates.set(d.objectId, d.state);
      }
    }
  }

  private rebuildMergedGroundItems(): GroundItemState[] {
    const nextGround = this.groundScratch;
    nextGround.clear();
    const out: GroundItemState[] = [];
    for (let i = 0; i < this.publicGroundItems.length; i++) {
      const g = this.publicGroundItems[i];
      nextGround.set(g.id, g);
      out.push(g);
    }
    for (let i = 0; i < this.privateGroundItems.length; i++) {
      const g = this.privateGroundItems[i];
      if (!nextGround.has(g.id)) {
        nextGround.set(g.id, g);
        out.push(g);
      }
    }
    this.groundScratch = this.groundItems;
    this.groundItems = nextGround;
    return out;
  }

  applyFullSync(state: FullPlayerSyncPayload): void {
    this.loggedIn = true;
    this.authError = null;
    this.playerId = state.playerId;
    this.username = state.username;
    this.displayName = state.displayName;
    this.rights = state.rights;
    this.isAdmin = Boolean(state.isAdmin ?? state.rights >= 2);
    if (state.spectator !== undefined) {
      this.spectator = Boolean(state.spectator);
      this.flyY = this.spectator ? (state.flyY ?? 0) : 0;
      if (state.flySpeed !== undefined) this.flySpeed = state.flySpeed;
    }
    this.x = state.x;
    this.z = state.z;
    this.plane = state.plane;
    this.tutorialStep = state.tutorialStep;
    this.hintArrow = state.hintArrow;
    this.appearance = { ...state.appearance };
    this.needsMakeover = state.needsMakeover;
    this.skills = state.skills;
    this.combatLevel = state.combatLevel;
    this.totalLevel = state.totalLevel;
    this.totalXpValue = totalXp(state.skills);
    this.hp = state.currentHp;
    this.maxHp = state.skills.hitpoints.level;
    this.prayer = state.currentPrayer;
    this.maxPrayer = state.skills.prayer.level;
    this.runEnergy = state.runEnergy;
    this.runEnabled = state.runEnabled;
    this.specialEnergy = state.specialEnergy;
    this.specArmed = state.specArmed;
    this.autoRetaliate = state.autoRetaliate;
    this.combatStyle = state.combatStyle;
    this.autocastSpell = state.autocastSpell;
    this.activePrayers = [...state.activePrayers];
    this.quickPrayers = [...state.quickPrayers];
    this.inventory = state.inventory.slice(0, INVENTORY_SIZE);
    while (this.inventory.length < INVENTORY_SIZE) this.inventory.push(null);
    this.equipment = { ...state.equipment };
    this.weightKg = state.weightKg;
    this.quests = { ...this.quests, ...state.quests };
    this.questPoints = state.questPoints;
    this.friends = [...state.friends];
    this.ignores = [...state.ignores];
    this.rebuildIgnoreSet();
    this.rebuildSelfVisibleEquip();
    this.unlockedTracks = [...state.unlockedTracks];
    this.homeTpReadyAt = state.homeTpReadyAt;
    this.lastLoginAt = state.lastLoginAt;
    this.onlineCount = state.onlineCount;

    this.emit('auth');
    this.emit('vitals');
    this.emit('skills');
    this.emit('inventory');
    this.emit('equipment');
    this.emit('prayers');
    this.emit('quests');
    this.emit('tutorial');
    this.emit('friends');
  }

  applyPartialSync(patch: Partial<FullPlayerSyncPayload>): void {
    if (patch.x !== undefined) this.x = patch.x;
    if (patch.z !== undefined) this.z = patch.z;
    if (patch.plane !== undefined) this.plane = patch.plane;
    if (patch.isAdmin !== undefined) {
      this.isAdmin = Boolean(patch.isAdmin);
      if (this.selfPublicState) this.selfPublicState.isAdmin = this.isAdmin;
      this.emit('auth');
      this.emit('vitals');
    }
    if (patch.appearance) {
      this.appearance = { ...patch.appearance };
      this.rebuildSelfVisibleEquip();
      this.emit('equipment');
    }
    if (patch.needsMakeover !== undefined) {
      this.needsMakeover = patch.needsMakeover;
      this.emit('tutorial');
    }
    if (patch.tutorialStep !== undefined) {
      this.tutorialStep = patch.tutorialStep;
      this.hintArrow = patch.hintArrow ?? getTutorialHintArrow(patch.tutorialStep);
      this.emit('tutorial');
    }
    if (patch.combatStyle !== undefined) {
      this.combatStyle = patch.combatStyle;
      this.emit('vitals');
    }
    if (patch.autocastSpell !== undefined) {
      this.autocastSpell = patch.autocastSpell;
      this.emit('vitals');
    }
    if (patch.autoRetaliate !== undefined) {
      this.autoRetaliate = patch.autoRetaliate;
      this.emit('vitals');
    }
    if (patch.quickPrayers !== undefined) {
      this.quickPrayers = [...patch.quickPrayers];
      this.emit('prayers');
    }
    if (patch.unlockedTracks !== undefined) {
      this.unlockedTracks = [...patch.unlockedTracks];
      this.emit('settings');
    }
    if (patch.homeTpReadyAt !== undefined) {
      this.homeTpReadyAt = patch.homeTpReadyAt;
    }
    if (patch.onlineCount !== undefined) {
      this.onlineCount = patch.onlineCount;
      this.emit('vitals');
    }
  }

  applyTickFrame(frame: TickFrame): void {
    this.currentTick = frame.tick;
    this.serverTickDurationMs = frame.tickDurationMs;
    this.onlineCount = frame.onlineCount;
    this.lastTickReceivedAt = performance.now();
    this.latestTick = frame;

    // Self vitals
    this.plane = frame.self.plane;
    this.hp = frame.self.hp;
    this.maxHp = frame.self.maxHp;
    this.prayer = frame.self.prayer;
    this.maxPrayer = frame.self.maxPrayer;
    this.runEnergy = frame.self.runEnergy;
    this.specialEnergy = frame.self.specEnergy;
    this.runEnabled = frame.self.runEnabled;
    this.specArmed = frame.self.specArmed;
    this.inCombat = frame.self.inCombat;
    this.stunned = frame.self.stunned;
    if (frame.self.isAdmin !== undefined) this.isAdmin = Boolean(frame.self.isAdmin);
    if (frame.source !== 'sector') {
      this.spectator = Boolean(frame.self.spectator);
      this.flyY = this.spectator ? (frame.self.flyY ?? this.flyY) : 0;
      if (frame.self.flySpeed !== undefined) this.flySpeed = frame.self.flySpeed;
    }

    // Merge delta-meta players cleanly (double-buffered Map reuse + 512 LRU cache)
    const nextPlayers = this.playersScratch;
    nextPlayers.clear();
    for (let i = 0; i < frame.players.length; i++) {
      const p = frame.players[i];
      if (p.name.length > 0) {
        this.setMetaLRU(p.id, {
          name: p.name,
          appearance: p.appearance,
          visibleEquip: p.visibleEquip,
          metaVersion: p.metaVersion ?? 0,
          isAdmin: p.isAdmin,
        });
      } else {
        const cached = this.getMetaLRU(p.id);
        if (cached) {
          p.name = cached.name;
          p.appearance = cached.appearance;
          if (p.isAdmin === undefined && cached.isAdmin !== undefined) {
            p.isAdmin = cached.isAdmin;
          }
        }
      }
      if (p.id === frame.selfId) {
        this.x = p.x;
        this.z = p.z;
        this.plane = p.plane;
        this.selfPublicState = p;
      }
      nextPlayers.set(p.id, p);
    }
    this.playersScratch = this.players;
    this.players = nextPlayers;
    this.wildernessLevel =
      frame.self.wildernessLevel !== undefined
        ? frame.self.wildernessLevel
        : getWildernessLevel(this.x, this.z, this.plane);

    // NPCs (double-buffered Map reuse)
    const nextNpcs = this.npcsScratch;
    nextNpcs.clear();
    for (let i = 0; i < frame.npcs.length; i++) {
      const n = frame.npcs[i];
      nextNpcs.set(n.id, n);
    }
    this.npcsScratch = this.npcs;
    this.npcs = nextNpcs;

    // Ground items (double-buffered Map reuse)
    const nextGround = this.groundScratch;
    nextGround.clear();
    for (let i = 0; i < frame.groundItems.length; i++) {
      const g = frame.groundItems[i];
      nextGround.set(g.id, g);
    }
    this.groundScratch = this.groundItems;
    this.groundItems = nextGround;

    // Apply object/door/fire deltas persistently
    this.applyObjectDeltas(frame.objectDeltas);

    this.emit('vitals');
    this.emit('tick');
  }

  /**
   * Applies v4 S2C_SELF_TICK (~44B personal frame) — guarantees local player ALWAYS renders
   * smoothly with exact vitals, XP drops, private loot & hitsplats even in a 10,000-player hotspot!
   */
  applySelfTick(frame: SelfTickFrame): TickFrame {
    this.currentTick = frame.tick;
    this.serverTickDurationMs = frame.tickDurationMs;
    this.onlineCount = frame.onlineCount;
    this.lastTickReceivedAt = performance.now();

    if (this.playerId === 0) this.playerId = frame.selfId;

    this.plane = frame.self.plane;
    this.x = frame.x;
    this.z = frame.z;
    this.hp = frame.self.hp;
    this.maxHp = frame.self.maxHp;
    this.prayer = frame.self.prayer;
    this.maxPrayer = frame.self.maxPrayer;
    this.runEnergy = frame.self.runEnergy;
    this.specialEnergy = frame.self.specEnergy;
    this.runEnabled = frame.self.runEnabled;
    this.specArmed = frame.self.specArmed;
    this.inCombat = frame.self.inCombat;
    this.stunned = frame.self.stunned;
    this.skulled = Boolean(frame.self.skulled);
    this.multiCombat = Boolean(frame.self.multiCombat);
    if (frame.self.isAdmin !== undefined) this.isAdmin = Boolean(frame.self.isAdmin);
    this.spectator = Boolean(frame.self.spectator);
    this.flyY = this.spectator ? (frame.self.flyY ?? this.flyY) : 0;
    if (frame.self.flySpeed !== undefined) this.flySpeed = frame.self.flySpeed;
    this.combatLevel = frame.combatLevel;
    this.lastSelfTick = frame.tick;
    this.wildernessLevel =
      frame.self.wildernessLevel !== undefined
        ? frame.self.wildernessLevel
        : getWildernessLevel(this.x, this.z, this.plane);

    const selfMeta = this.getMetaLRU(frame.selfId);
    const selfPub: PlayerPublicState = {
      id: frame.selfId,
      name: this.displayName || selfMeta?.name || this.username,
      plane: frame.self.plane,
      prevX: frame.prevX,
      prevZ: frame.prevZ,
      midX: frame.midX,
      midZ: frame.midZ,
      x: frame.x,
      z: frame.z,
      ran: frame.ran,
      facing: frame.facing,
      animId: frame.animId,
      animSeq: frame.animSeq,
      combatLevel: frame.combatLevel,
      hp: frame.self.hp,
      maxHp: frame.self.maxHp,
      inCombat: frame.self.inCombat,
      stunned: frame.self.stunned,
      dead: frame.dead,
      overheadPrayer: frame.overheadPrayer,
      appearance: this.appearance,
      visibleEquip: this.selfVisibleEquip,
      metaVersion: frame.metaVersion,
      skulled: Boolean(frame.self.skulled),
      isAdmin: frame.self.isAdmin ?? this.isAdmin,
    };
    this.selfPublicState = selfPub;
    this.players.set(frame.selfId, selfPub);

    this.privateGroundItems = frame.privateGroundItems;
    const mergedGround = this.rebuildMergedGroundItems();

    if (frame.personalObjectDeltas && frame.personalObjectDeltas.length > 0) {
      this.applyObjectDeltas(frame.personalObjectDeltas);
    }

    this.lastSelfHitsplatsTick = frame.tick;
    this.lastSelfHitsplats = frame.selfHitsplats;

    // Deduplicate against sector hitsplats if v3 arrived before v4 on the same tick
    let selfHitsplats = frame.selfHitsplats;
    if (this.lastSectorHitsplatsTick === frame.tick && this.lastSectorHitsplats.length > 0 && selfHitsplats.length > 0) {
      const filtered: HitsplatEvent[] = [];
      for (let i = 0; i < selfHitsplats.length; i++) {
        const h = selfHitsplats[i];
        let dup = false;
        for (let j = 0; j < this.lastSectorHitsplats.length; j++) {
          const sh = this.lastSectorHitsplats[j];
          if (sh.targetKind === h.targetKind && sh.targetId === h.targetId && sh.damage === h.damage && sh.hitType === h.hitType) {
            dup = true;
            break;
          }
        }
        if (!dup) filtered.push(h);
      }
      selfHitsplats = filtered;
    }

    // Emit source:'self' containing ONLY [selfPub] and npcs:[] so CharacterRenderer & NpcRenderer
    // NEVER replay stale T-1 crowd players/NPCs or double-reset tickStartMs! (#348/#350/#352/#361)
    const unified: TickFrame = {
      tick: frame.tick,
      source: 'self',
      tickDurationMs: frame.tickDurationMs,
      onlineCount: frame.onlineCount,
      selfId: frame.selfId,
      self: frame.self,
      players: [selfPub],
      npcs: [],
      groundItems: mergedGround,
      objectDeltas: frame.personalObjectDeltas ?? [],
      hitsplats: selfHitsplats,
      projectiles: [],
      overheadChats: [],
      xpDrops: frame.xpDrops,
    };
    this.latestTick = unified;
    this.emit('vitals');
    this.emit('tick');
    return unified;
  }

  /**
   * Applies v3 S2C_SECTOR_TICK (shared zero-copy sector broadcast) — merges up to 96 nearby
   * players with local 512-LRU meta cache, always preserving self in store.players, and emits
   * source:'sector' so self.tickStartMs is NEVER reset backwards when v4 already delivered tick T!
   */
  applySectorTick(sector: SectorTickFrame): { frame: TickFrame; missingMetaIds: number[] } {
    this.currentTick = Math.max(this.currentTick, sector.tick);
    this.lastSectorTick = sector.tick;
    this.lastTickReceivedAt = performance.now();

    const nextPlayers = this.playersScratch;
    nextPlayers.clear();
    const missingMetaIds: number[] = [];
    const playersArr: PlayerPublicState[] = [];
    let selfIncluded = false;
    const selfAlreadyFreshened = this.lastSelfTick >= sector.tick;

    for (let i = 0; i < sector.players.length; i++) {
      const sp = sector.players[i];
      if (sp.id === this.playerId && this.selfPublicState) {
        // Keep authoritative self state from S2C_SELF_TICK if already fresher/same tick
        const pub = selfAlreadyFreshened
          ? this.selfPublicState
          : {
              ...this.selfPublicState,
              plane: sp.plane,
              x: sp.x,
              z: sp.z,
              prevX: sp.prevX,
              prevZ: sp.prevZ,
              midX: sp.midX,
              midZ: sp.midZ,
              ran: sp.ran,
              facing: sp.facing,
              animId: sp.animId,
              animSeq: sp.animSeq,
              combatLevel: sp.combatLevel,
              hp: sp.hp,
              maxHp: sp.maxHp,
              inCombat: sp.inCombat,
              stunned: sp.stunned,
              dead: sp.dead,
              overheadPrayer: sp.overheadPrayer,
              metaVersion: sp.metaVersion,
              skulled: sp.skulled,
              isAdmin: sp.isAdmin ?? this.isAdmin,
            };
        this.selfPublicState = pub;
        nextPlayers.set(sp.id, pub);
        playersArr.push(pub);
        selfIncluded = true;
        continue;
      }

      const cached = this.getMetaLRU(sp.id);
      if (
        (!cached || cached.metaVersion !== sp.metaVersion) &&
        missingMetaIds.length < MAX_META_REQ_PER_TICK
      ) {
        const lastReq = this.metaReqSentTick.get(sp.id) ?? -999;
        if (sector.tick - lastReq >= 3) {
          this.metaReqSentTick.set(sp.id, sector.tick);
          missingMetaIds.push(sp.id);
        }
      }

      const pub: PlayerPublicState = {
        id: sp.id,
        name: cached?.name ?? '',
        plane: sp.plane,
        prevX: sp.prevX,
        prevZ: sp.prevZ,
        midX: sp.midX,
        midZ: sp.midZ,
        x: sp.x,
        z: sp.z,
        ran: sp.ran,
        facing: sp.facing,
        animId: sp.animId,
        animSeq: sp.animSeq,
        combatLevel: sp.combatLevel,
        hp: sp.hp,
        maxHp: sp.maxHp,
        inCombat: sp.inCombat,
        stunned: sp.stunned,
        dead: sp.dead,
        overheadPrayer: sp.overheadPrayer,
        appearance: cached?.appearance ?? DEFAULT_APPEARANCE,
        visibleEquip: cached?.visibleEquip ?? {},
        metaVersion: sp.metaVersion,
        skulled: sp.skulled,
        isAdmin: sp.isAdmin ?? cached?.isAdmin,
      };
      nextPlayers.set(sp.id, pub);
      playersArr.push(pub);
    }

    // Guarantee self ALWAYS remains rendered even if outside sector's top-96 crowd!
    if (!selfIncluded && this.playerId > 0 && this.selfPublicState) {
      nextPlayers.set(this.playerId, this.selfPublicState);
      playersArr.push(this.selfPublicState);
    }

    // Keep metaReqSentTick bounded during heavy 10k rotation
    if (this.metaReqSentTick.size > 1024) {
      this.metaReqSentTick.clear();
    }

    this.playersScratch = this.players;
    this.players = nextPlayers;

    // NPCs
    const nextNpcs = this.npcsScratch;
    nextNpcs.clear();
    for (let i = 0; i < sector.npcs.length; i++) {
      const n = sector.npcs[i];
      nextNpcs.set(n.id, n);
    }
    this.npcsScratch = this.npcs;
    this.npcs = nextNpcs;

    // Merge public + private ground items
    this.publicGroundItems = sector.groundItems;
    const mergedGround = this.rebuildMergedGroundItems();

    // Object/door/fire deltas
    this.applyObjectDeltas(sector.objectDeltas);

    // Deduplicate hitsplats already delivered via S2C_SELF_TICK on the same tick
    this.lastSectorHitsplatsTick = sector.tick;
    this.lastSectorHitsplats = sector.hitsplats;
    let hitsplats = sector.hitsplats;
    if (this.lastSelfHitsplatsTick === sector.tick && this.lastSelfHitsplats.length > 0 && hitsplats.length > 0) {
      const filtered: HitsplatEvent[] = [];
      for (let i = 0; i < hitsplats.length; i++) {
        const h = hitsplats[i];
        let dup = false;
        for (let j = 0; j < this.lastSelfHitsplats.length; j++) {
          const sh = this.lastSelfHitsplats[j];
          if (sh.targetKind === h.targetKind && sh.targetId === h.targetId && sh.damage === h.damage && sh.hitType === h.hitType) {
            dup = true;
            break;
          }
        }
        if (!dup) filtered.push(h);
      }
      hitsplats = filtered;
    }

    const unified: TickFrame = {
      tick: sector.tick,
      source: 'sector',
      tickDurationMs: this.serverTickDurationMs,
      onlineCount: this.onlineCount,
      selfId: this.playerId,
      self: {
        plane: this.plane,
        hp: this.hp,
        maxHp: this.maxHp,
        prayer: this.prayer,
        maxPrayer: this.maxPrayer,
        runEnergy: this.runEnergy,
        specEnergy: this.specialEnergy,
        runEnabled: this.runEnabled,
        specArmed: this.specArmed,
        inCombat: this.inCombat,
        stunned: this.stunned,
        skulled: this.skulled,
        multiCombat: this.multiCombat,
        isAdmin: this.isAdmin,
        wildernessLevel: this.wildernessLevel,
        ...(this.spectator
          ? { spectator: true, flyY: this.flyY, flySpeed: this.flySpeed }
          : {}),
      },
      players: playersArr,
      npcs: sector.npcs,
      groundItems: mergedGround,
      objectDeltas: sector.objectDeltas,
      hitsplats,
      projectiles: sector.projectiles,
      overheadChats: sector.overheadChats,
      xpDrops: [],
    };
    this.latestTick = unified;
    this.emit('tick');
    return { frame: unified, missingMetaIds };
  }

  /**
   * Applies v5 S2C_PLAYER_META batch into the 512-LRU meta cache and live players Map.
   */
  applyPlayerMetaBatch(entries: readonly PlayerMetaEntry[]): void {
    let touchedLive = false;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      this.setMetaLRU(e.id, {
        name: e.name,
        appearance: e.appearance,
        visibleEquip: e.visibleEquip,
        metaVersion: e.metaVersion,
        isAdmin: e.isAdmin,
      });
      this.metaReqSentTick.delete(e.id);
      const live = this.players.get(e.id);
      if (live) {
        live.name = e.name;
        live.appearance = e.appearance;
        live.visibleEquip = e.visibleEquip;
        live.metaVersion = e.metaVersion;
        if (e.isAdmin !== undefined) live.isAdmin = e.isAdmin;
        touchedLive = true;
      }
    }
    if (touchedLive) {
      this.emit('tick');
    }
  }

  applyServerMessage(msg: S2CMessage): void {
    switch (msg.t) {
      case 'auth_error':
        this.setAuthError(msg.message);
        break;
      case 'auth_ok':
        this.applyFullSync(msg.state);
        break;
      case 'pong':
        this.rttMs = Math.max(0, Math.round(Date.now() - msg.ts));
        this.emit('vitals');
        break;
      case 'state_sync':
        this.applyPartialSync(msg.state);
        break;
      case 'inventory_sync':
        this.inventory = msg.inventory.slice(0, INVENTORY_SIZE);
        while (this.inventory.length < INVENTORY_SIZE) this.inventory.push(null);
        this.weightKg = msg.weightKg;
        this.emit('inventory');
        break;
      case 'equipment_sync':
        this.equipment = { ...msg.equipment };
        this.weightKg = msg.weightKg;
        this.combatStyle = msg.combatStyle;
        this.rebuildSelfVisibleEquip();
        this.emit('equipment');
        break;
      case 'skills_sync':
        this.skills = msg.skills;
        this.combatLevel = msg.combatLevel;
        this.totalLevel = msg.totalLevel;
        this.totalXpValue = totalXp(msg.skills);
        this.maxHp = msg.skills.hitpoints.level;
        this.maxPrayer = msg.skills.prayer.level;
        this.emit('skills');
        this.emit('vitals');
        break;
      case 'prayers_sync':
        this.activePrayers = [...msg.activePrayers];
        this.prayer = msg.currentPrayer;
        this.emit('prayers');
        this.emit('vitals');
        break;
      case 'quests_sync':
        this.quests = { ...this.quests, ...msg.quests };
        this.questPoints = msg.questPoints;
        this.emit('quests');
        break;
      case 'tutorial_sync':
        this.tutorialStep = msg.step;
        this.hintArrow = msg.hintArrow;
        if (msg.needsMakeover !== undefined) this.needsMakeover = msg.needsMakeover;
        this.emit('tutorial');
        break;
      case 'level_up':
        this.combatLevel = msg.combatLevel;
        this.pushChat({
          channel: 'milestone',
          text: `Congratulations, you just advanced a ${msg.skill} level! You are now level ${msg.newLevel}.`,
          ts: Date.now(),
        });
        this.emit('skills');
        break;
      case 'quest_complete':
        this.pushChat({
          channel: 'milestone',
          text: `Quest complete: ${msg.title}! You are awarded ${msg.questPointsAwarded} Quest Point${msg.questPointsAwarded > 1 ? 's' : ''}.`,
          ts: Date.now(),
        });
        this.emit('quests');
        break;
      case 'chat':
        if (msg.msg.from && this.ignoreSet.has(msg.msg.from.toLowerCase())) break;
        this.pushChat(msg.msg);
        break;
      case 'public_chat_batch': {
        let added = false;
        for (let i = 0; i < msg.items.length; i++) {
          const item = msg.items[i];
          if (item.from && this.ignoreSet.has(item.from.toLowerCase())) continue;
          this.chatLog.push(item);
          added = true;
        }
        if (this.chatLog.length > MAX_CHAT_LINES) {
          this.chatLog.splice(0, this.chatLog.length - MAX_CHAT_LINES);
        }
        if (added) this.emit('chat');
        break;
      }
      case 'dialogue':
        this.dialogue = msg.dialogue;
        this.emit('modal');
        break;
      case 'climb_prompt':
        this.climbPrompt = msg.prompt;
        this.emit('modal');
        break;
      case 'makex_prompt':
        this.makeXPrompt = msg.prompt;
        this.emit('modal');
        break;
      case 'smithing_open':
        this.smithingModal = {
          barItemId: msg.barItemId,
          barCount: msg.barCount,
          smithingLevel: msg.smithingLevel,
        };
        this.emit('modal');
        break;
      case 'tanning_open':
        this.tanningModal = {
          cowhideCount: msg.cowhideCount,
          coins: msg.coins,
        };
        this.emit('modal');
        break;
      case 'bank_open':
        this.bank = msg.bank;
        this.emit('modal');
        break;
      case 'bank_close':
        this.bank = null;
        this.emit('modal');
        break;
      case 'shop_open':
        this.shop = msg.shop;
        this.emit('modal');
        break;
      case 'shop_close':
        this.shop = null;
        this.emit('modal');
        break;
      case 'trade_state':
        this.trade = msg.trade;
        this.emit('modal');
        break;
      case 'ge_state':
        this.geOpen = true;
        this.geSlots = msg.slots;
        this.geGuidePrices = { ...this.geGuidePrices, ...msg.guidePrices };
        this.emit('modal');
        break;
      case 'ge_search_results':
        this.geSearchResults = msg.results;
        this.emit('modal');
        break;
      case 'friends_sync':
        this.friends = [...msg.friends];
        this.ignores = [...msg.ignores];
        this.rebuildIgnoreSet();
        this.emit('friends');
        break;
      case 'modal_close':
        this.clearModals();
        break;
      case 'spectator_state':
        this.spectator = Boolean(msg.spectator);
        this.flyY = this.spectator ? msg.flyY : 0;
        this.flySpeed = msg.flySpeed;
        this.plane = msg.plane;
        this.x = msg.x;
        this.z = msg.z;
        this.emit('vitals');
        break;
      case 'logout_ok':
        this.resetSession();
        break;
      case 'sfx':
        // Handled by AudioEngine listener via GameClient.onSfx
        break;
    }
  }

  getSelfPlayer(): PlayerPublicState | undefined {
    return this.players.get(this.playerId);
  }

  getSkillLevel(skill: SkillId): number {
    return this.skills[skill]?.level ?? 1;
  }
}
