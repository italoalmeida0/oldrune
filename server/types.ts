// Authoritative Server Internal State, Database Contract, WorldHost & GameplaySystems Interfaces
// Owned by server-core; imported by server-gameplay (server/systems/*) and server-core modules.

import type { Database } from 'bun:sqlite';
import type {
  AnimId,
  BankTabState,
  ClimbChoicePrompt,
  CombatStyle,
  DialogueState,
  EquipmentMap,
  GeOfferState,
  GravestoneItem,
  GravestoneSummary,
  HintArrowState,
  HitsplatEvent,
  HitsplatType,
  HudTabId,
  ItemStack,
  ObjectDeltaStateCode,
  OverheadChat,
  Plane,
  PlayerAppearance,
  ProjectileEvent,
  TutorialStep,
  WallEdgeDef,
  XpDropEvent,
} from '../shared/types.js';
import type { PlayerSkills, SkillId } from '../shared/skills.js';
import type { PrayerId } from '../shared/prayers.js';
import type { SpellId } from '../shared/spells.js';
import type { QuestId } from '../shared/quests.js';
import type { NpcArchetype } from '../shared/npcs.js';
import type { WorldMapData } from '../shared/worldMap.js';
import type { C2SMessage, ChatMessageEvent, S2CMessage } from '../shared/protocol.js';

// ============================================================================
// SOCKET & PERSISTENCE CONTRACTS
// ============================================================================

export interface PlayerSocket {
  send(data: string | Uint8Array | ArrayBuffer, compress?: boolean): number | void;
  subscribe?(topic: string): void;
  unsubscribe?(topic: string): void;
  close(code?: number, reason?: string): void;
  readonly readyState: number;
}

/**
 * Bitmask tracking which SQLite tables changed for a player since their last save,
 * so walking 1 tile writes ONLY 1 UPDATE player_state statement instead of 50+ ops.
 */
export const DirtyFlag = {
  NONE: 0,
  STATE: 1 << 0,
  SKILLS: 1 << 1,
  INVENTORY: 1 << 2,
  EQUIPMENT: 1 << 3,
  BANK: 1 << 4,
  QUESTS: 1 << 5,
  FRIENDS: 1 << 6,
  ALL: 0x7f,
} as const;

export interface PlayerSettings {
  hideRoofs: boolean;
  blackSkybox: boolean;
  fixedMode: boolean;
  musicVolume: number;
  sfxVolume: number;
  ambienceVolume: number;
}

export const DEFAULT_PLAYER_SETTINGS: PlayerSettings = {
  hideRoofs: false,
  blackSkybox: false,
  fixedMode: false,
  musicVolume: 0.5,
  sfxVolume: 0.7,
  ambienceVolume: 0.4,
};

export interface AccountRow {
  id: number;
  username: string;
  display_name: string;
  password_hash: string;
  created_at: number;
  last_login_at: number;
  rights: number;
  email: string | null;
  totp_secret: string | null;
  totp_enabled: number;
  totp_backup_codes: string | null;
  is_admin: number;
  banned: number;
  ban_reason: string | null;
  banned_until?: number;
  muted_until: number;
}

export interface PasswordResetRow {
  id: number;
  account_id: number;
  token_hash: string;
  code_hash: string;
  expires_at: number;
  used_at: number | null;
  created_at: number;
  failed_attempts: number;
}

export interface RefreshTokenRow {
  id: number;
  account_id: number;
  family_id: string;
  token_hash: string;
  expires_at: number;
  rotated_at: number | null;
  revoked_at: number | null;
  created_at: number;
  user_agent: string | null;
}

export interface HighscoreAccountRaw {
  accountId: number;
  username: string;
  displayName: string;
  isAdmin: boolean;
  skillsXpTenths: Partial<Record<SkillId, number>>;
}

export interface GeMarketOfferAgg {
  itemId: string;
  activeBuyOffers: number;
  activeSellOffers: number;
  bestBuyPrice: number | null;
  bestSellPrice: number | null;
}

export interface GeGuidePriceRow {
  itemId: string;
  guidePrice: number;
  volume24h: number;
}

export interface GeRecentTradeRow {
  txId: number;
  itemId: string;
  qty: number;
  execPrice: number;
  executedAt: number;
}

export type AdminActionName =
  | 'announce'
  | 'kick'
  | 'mute'
  | 'unmute'
  | 'ban'
  | 'unban'
  | 'teleto'
  | 'teletome'
  | 'give'
  | 'tp'
  | 'setlevel'
  | 'max'
  | 'heal'
  | 'god'
  | 'spawn'
  | 'promote'
  | 'demote'
  // Wave 16B — Admin Panel PRO MAX (Vault, Kits, Quests, Skills, Maintenance)
  | 'open_bank'
  | 'clear_inv'
  | 'clear_bank'
  | 'clear_equip'
  | 'delete_inv_slot'
  | 'delete_bank_item'
  | 'delete_equip_slot'
  | 'give_bank'
  | 'give_kit'
  | 'complete_quest'
  | 'reset_quest'
  | 'reset_skills'
  | 'skip_tutorial'
  | 'clear_temp_npcs'
  | 'clear_ground'
  | 'save_all'
  | 'kick_all'
  // Wave 16D — Spigot / EssentialsX / ClearLagg / CoreProtect / ChatControl
  | 'freeze'
  | 'unfreeze'
  | 'smite'
  | 'kill'
  | 'heal_all'
  | 'tpall'
  | 'clearlag'
  | 'xp_rate'
  | 'drop_party'
  | 'mute_chat'
  | 'slow_chat'
  | 'clear_chat'
  | 'staff_chat'
  | 'title_broadcast'
  | 'maintenance'
  // Wave 16E — Timed Bonus Events, Bidirectional OpenInv/Bank Editor, Jail & Temp-Ban
  | 'start_event'
  | 'stop_event'
  | 'extend_event'
  | 'set_inv_qty'
  | 'set_bank_qty'
  | 'eco_gp'
  | 'clone_inv'
  | 'jail'
  | 'unjail'
  | 'tempban';

export interface AdminAuditLogRow {
  id: number;
  created_at: number;
  admin_username: string;
  action: string;
  target: string;
  details: string;
}

export interface PersistedGravestoneRow {
  account_id: number;
  gravestone_id: string;
  plane: Plane;
  x: number;
  z: number;
  region_name: string;
  remaining_seconds: number;
  max_seconds: number;
  items_json: string;
  created_at: number;
}

export interface PersistedDeathOfficeRow {
  account_id: number;
  items_json: string;
  coffer_gp: number;
  updated_at: number;
}

export interface AdminActionPayload {
  action: AdminActionName;
  target?: string;
  value?: string;
  qty?: number;
  reason?: string;
}

export interface AdminActionResult {
  ok: boolean;
  message?: string;
  error?: string;
}

export interface LoadedPlayerRecord {
  account: AccountRow;
  x: number;
  z: number;
  plane: Plane;
  tutorialStep: TutorialStep;
  makeoverDone: boolean;
  tutorialFlags: Record<string, boolean>;
  clueStepId: string | null;
  clueStepsDone: number;
  flourBinCount: number;
  skullTicksLeft: number;
  currentHp: number;
  currentPrayer: number;
  runEnergy: number;
  runEnabled: boolean;
  specialEnergy: number;
  combatStyle: CombatStyle;
  autoRetaliate: boolean;
  autocastSpell: SpellId | null;
  quickPrayers: PrayerId[];
  homeTpReadyAt: number;
  appearance: PlayerAppearance;
  settings: PlayerSettings;
  unlockedTracks: string[];
  friends: string[];
  ignores: string[];
  skills: PlayerSkills;
  inventory: (ItemStack | null)[];
  equipment: EquipmentMap;
  bank: BankTabState;
  quests: Record<QuestId, number>;
  geOffers: GeOfferState[];
}

export interface GeOfferRow {
  offer_id: number;
  account_id: number;
  slot: number;
  side: 'BUY' | 'SELL';
  item_id: string;
  qty_total: number;
  qty_filled: number;
  limit_price: number;
  coins_escrowed: number;
  collect_item_id: string | null;
  collect_item_qty: number;
  collect_coins: number;
  status: 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
  created_at: number;
  updated_at: number;
}

export interface GameDatabase {
  readonly sqlite: Database;
  getAccountByUsername(username: string): AccountRow | null;
  getAccountByEmail(email: string): AccountRow | null;
  getAccountById(id: number): AccountRow | null;
  getTotalAccountCount(): number;
  createAccount(
    username: string,
    displayName: string,
    passwordHash: string,
    opts?: { skipTutorial?: boolean; email?: string | null; isAdmin?: boolean }
  ): AccountRow;
  updateLastLogin(accountId: number, ts: number): void;
  updateAccountPassword(accountId: number, passwordHash: string): void;
  updateAccountEmail(accountId: number, email: string | null): void;
  updateAccountTotp(
    accountId: number,
    secret: string | null,
    enabled: boolean,
    backupCodesJson: string | null
  ): void;
  updateAccountBackupCodes(accountId: number, backupCodesJson: string | null): void;
  setAccountAdmin(accountId: number, isAdmin: boolean): void;
  setAccountBan(accountId: number, banned: boolean, reason?: string | null): void;
  setAccountTempBan(accountId: number, bannedUntil: number, reason?: string | null): void;
  setAccountMutedUntil(accountId: number, mutedUntil: number): void;
  createPasswordReset(
    accountId: number,
    tokenHash: string,
    codeHash: string,
    expiresAt: number
  ): number;
  findActivePasswordResetByTokenHash(tokenHash: string, now: number): PasswordResetRow | null;
  findActivePasswordResetByAccountAndCodeHash(
    accountId: number,
    codeHash: string,
    now: number
  ): PasswordResetRow | null;
  markPasswordResetUsed(resetId: number, usedAt: number): void;
  invalidatePasswordResetsForAccount(accountId: number, usedAt: number): void;
  recordFailedPasswordResetAttempt(accountId: number, now: number, maxAttempts?: number): number;
  createRefreshToken(
    accountId: number,
    familyId: string,
    tokenHash: string,
    expiresAt: number,
    userAgent?: string | null
  ): number;
  getRefreshTokenByHash(tokenHash: string): RefreshTokenRow | null;
  rotateRefreshTokenRow(
    oldId: number,
    accountId: number,
    familyId: string,
    newTokenHash: string,
    newExpiresAt: number,
    now: number,
    userAgent?: string | null
  ): boolean;
  revokeRefreshTokenFamily(familyId: string, now: number): void;
  revokeAllRefreshTokensForAccount(accountId: number, now: number): void;
  pruneExpiredRefreshTokens(now: number): void;
  getHighscoreAccounts(): HighscoreAccountRaw[];
  getGeMarketSnapshot(recentLimit?: number): {
    offers: GeMarketOfferAgg[];
    guides: GeGuidePriceRow[];
    lastTrades: Map<string, number>;
    recentTrades: GeRecentTradeRow[];
    activeOffersCount: number;
  };
  loadPlayer(accountId: number): LoadedPlayerRecord | null;
  savePlayer(player: ServerPlayer, currentTick?: number): void;
  savePlayersBatch(players: readonly ServerPlayer[], currentTick?: number): void;
  // Wave 16B/16D Admin Panel PRO MAX & CoreProtect Audit Log helpers
  searchAccounts(query: string, limit?: number): AccountRow[];
  replaceOfflineInventory(accountId: number, inventory: (ItemStack | null)[]): void;
  replaceOfflineBank(accountId: number, bank: BankTabState): void;
  replaceOfflineEquipment(accountId: number, equipment: EquipmentMap): void;
  replaceOfflineSkills(accountId: number, skills: PlayerSkills, hp: number, prayer: number): void;
  replaceOfflineQuests(accountId: number, quests: Record<QuestId, number>): void;
  updateOfflineTutorialAndPosition(
    accountId: number,
    tutorialStep: number,
    makeoverDone: boolean,
    pos?: { plane: Plane; x: number; z: number }
  ): void;
  insertAdminAuditLog(
    adminUsername: string,
    action: string,
    target: string,
    details: string,
    createdAt?: number
  ): number;
  queryAdminAuditLog(filter?: string, limit?: number): AdminAuditLogRow[];
  checkpointWal(): void;
  // Grand Exchange helpers backed by SQLite
  loadGeOffersForAccount(accountId: number): GeOfferState[];
  getGuidePrice(itemId: string): number;
  updateGuidePrice(itemId: string, execPrice: number, qty: number): number;
  getAllGuidePrices(): Record<string, number>;
  // Wave 18: Gravestone & Death's Office persistence
  loadGravestone(accountId: number): PersistedGravestoneRow | null;
  saveGravestone(row: PersistedGravestoneRow): void;
  deleteGravestone(accountId: number): void;
  loadDeathOffice(accountId: number): PersistedDeathOfficeRow | null;
  saveDeathOffice(row: PersistedDeathOfficeRow): void;
  close(): void;
}

// ============================================================================
// PENDING INTERACTIONS, SKILLING, DIALOGUE & TUTORIAL EVENTS
// ============================================================================

export type PendingInteraction =
  | { kind: 'object'; objectId: number; action: string; x: number; z: number; plane: Plane }
  | { kind: 'wall'; wallId: number; action: string; x: number; z: number; plane: Plane }
  | { kind: 'npc'; npcId: number; action: string }
  | { kind: 'ground'; groundId: number; action: 'Take' | 'Examine'; x: number; z: number; plane: Plane }
  | { kind: 'player'; playerId: number; action: 'Follow' | 'Trade' | 'Attack' | 'Examine' }
  | { kind: 'item_on_object'; slot: number; objectId: number; x: number; z: number; plane: Plane }
  | { kind: 'item_on_npc'; slot: number; npcId: number }
  | { kind: 'spell_npc'; spellId: SpellId; npcId: number }
  | { kind: 'spell_player'; spellId: SpellId; targetPlayerId: number }
  | { kind: 'spell_ground'; spellId: SpellId; groundId: number; x: number; z: number; plane: Plane };

export type ActiveSkillingKind =
  | 'woodcutting'
  | 'mining'
  | 'fishing'
  | 'cooking'
  | 'smelting'
  | 'smithing'
  | 'spinning'
  | 'leather'
  | 'gem'
  | 'fletch'
  | 'firemaking'
  | 'agility'
  | 'runecrafting'
  | 'thieving'
  | 'home_teleport';

export interface ActiveSkillingTask {
  kind: ActiveSkillingKind;
  nextTick: number;
  objectId?: number;
  fireId?: number;
  recipeId?: string;
  remainingQty?: number;
  targetX?: number;
  targetZ?: number;
  targetPlane?: Plane;
  meta?: Record<string, unknown>;
}

export interface PendingMakeXContext {
  kind: 'cook' | 'smelt' | 'spin' | 'leather' | 'gem' | 'fletch';
  objectId?: number;
  fireId?: number;
  isRange?: boolean;
  isCookOMatic?: boolean;
  rawItemId?: string;
}

export interface ActiveDialogueStep {
  npcId?: number;
  npcName: string;
  npcModelId?: string;
  lines: string[];
  options?: { id: string; label: string }[];
  onContinue?: () => void;
  onOption?: (optionId: string) => void;
}

export interface ActiveDialogueContext {
  current: ActiveDialogueStep;
  queue: ActiveDialogueStep[];
}

export type TutorialEvent =
  | { kind: 'makeover_accepted' }
  | { kind: 'tab_opened'; tab: HudTabId }
  | { kind: 'run_toggled' }
  | { kind: 'emote_performed' }
  | { kind: 'tree_chopped' }
  | { kind: 'fire_lit' }
  | { kind: 'fish_caught'; itemId: string }
  | { kind: 'food_cooked'; itemId: string }
  | { kind: 'dough_made' }
  | { kind: 'rock_prospected'; resourceType: string }
  | { kind: 'ore_mined'; itemId: string }
  | { kind: 'bar_smelted'; itemId: string }
  | { kind: 'item_smithed'; itemId: string }
  | { kind: 'item_equipped'; itemId: string }
  | { kind: 'rat_killed'; style: 'melee' | 'ranged' }
  | { kind: 'bank_opened' }
  | { kind: 'bank_closed' }
  | { kind: 'wind_strike_cast' }
  | { kind: 'door_passed'; wallId: number }
  | { kind: 'ladder_used'; objectId: number }
  | { kind: 'entered_zone'; x: number; z: number };

// ============================================================================
// RUNTIME WORLD ENTITIES
// ============================================================================

export interface ServerPlayer {
  id: number;
  accountId: number;
  username: string;
  displayName: string;
  rights: number;
  isAdmin?: boolean;
  mutedUntil?: number;
  godMode?: boolean;
  spectator?: boolean;
  flyY?: number;
  flySpeed?: number;
  lastSpectatorMoveMs?: number;
  isBot: boolean;
  ephemeral: boolean;
  ws: PlayerSocket | null;
  connectedAt: number;
  lastLoginAt: number;
  dirty: boolean;
  dirtyMask: number;

  // Position & Movement
  plane: Plane;
  x: number;
  z: number;
  prevX: number;
  prevZ: number;
  midX: number;
  midZ: number;
  ran: boolean;
  facing: number; // 0..255 (0=S/+Z, 64=W/-X, 128=N/-Z, 192=E/+X)
  path: { x: number; z: number }[];
  pathHead: number;
  pathRef: { x: number; z: number }[] | null;
  animId: AnimId;
  animSeq: number;
  animUntilTick: number;
  followPlayerId: number | null;

  // Appearance, Tutorial & Settings
  appearance: PlayerAppearance;
  makeoverDone: boolean;
  tutorialStep: TutorialStep;
  tutorialFlags: Record<string, boolean>;
  settings: PlayerSettings;
  metaVersion: number;
  metaSlab: Uint8Array | null;
  sectorKey: number;
  sectorTopic: string | null;
  personalTopic: string | null;
  lastPublicChatTick: number;

  // Skills & Vitals
  skills: PlayerSkills;
  combatLevel: number;
  totalLevel: number;
  currentHp: number;
  currentPrayer: number;
  prayerDrainCounter: number;
  runEnergy: number; // 0..10000
  runEnabled: boolean;
  specialEnergy: number; // 0..100
  specArmed: boolean;
  specRegenTick: number;
  hpRegenTick: number;
  statRestoreTick: number;

  // Items & Economy
  inventory: (ItemStack | null)[]; // Fixed length 28
  equipment: EquipmentMap;
  weightKg: number;
  bank: BankTabState;
  bankOpen: boolean;
  remoteBankAccess?: boolean;
  frozen?: boolean;
  jailed?: boolean;
  openShopId: string | null;
  geOpen: boolean;
  geOffers: GeOfferState[];

  // Combat, Magic & Prayer
  combatStyle: CombatStyle;
  autoRetaliate: boolean;
  autocastSpell: SpellId | null;
  manualCastSpell: SpellId | null;
  activePrayers: PrayerId[];
  quickPrayers: PrayerId[];
  protectionDisabledUntilTick: number;
  combatTargetKind: 'npc' | 'player' | null;
  combatTargetId: number | null;
  lastAttackerNpcId: number | null;
  lastAttackerPlayerId: number | null;
  lastAttackedAtTick: number;
  inCombatUntilTick: number;
  skullUntilTick: number;
  teleblockedUntilTick: number;
  pvpDamageContributors: Map<number, { damage: number; lastTick: number }>;
  xLogUntilTick: number;
  attackDelay: number;
  eatDelay: number;
  potionDelay: number;
  actionDelay: number;
  stunUntilTick: number;
  bindUntilTick: number;
  dead: boolean;
  deathTick: number;
  // Wave 18: Gravestone & Death's Office runtime state
  activeGravestone?: GravestoneSummary | null;
  deathOfficeItems?: GravestoneItem[];
  deathCofferGp?: number;
  gravestoneTickAccum?: number;
  homeTpReadyAt: number;
  pendingTeleport: { plane: Plane; x: number; z: number; arriveTick: number; message?: string } | null;

  // Interactions, Skilling, Dialogue & Quests
  pendingInteraction: PendingInteraction | null;
  activeSkilling: ActiveSkillingTask | null;
  pendingMakeX: PendingMakeXContext | null;
  activeDialogue: ActiveDialogueContext | null;
  activeClimbPrompt: ClimbChoicePrompt | null;
  quests: Record<QuestId, number>;
  questPoints: number;
  clueStepId: string | null;
  clueStepsDone: number;

  // Trading & Social
  activeTradeId: string | null;
  incomingTradeRequests: Map<number, number>; // fromPlayerId -> expiresAtTick
  friends: string[];
  ignores: string[];
  unlockedTracks: string[];

  // Miscellaneous Gameplay Counters
  hopperHasWheat: boolean;
  flourBinCount: number;
  threadUses: number;
  draynorLapStage: number;
  lumbridgeLapStage: number;

  // Tick Queues
  commandQueue: C2SMessage[];
  commandHead: number;
  pendingXpDrops: XpDropEvent[];
  pendingSelfHitsplats: HitsplatEvent[];
}

export interface ServerNpc {
  id: number;
  typeId: string;
  typeIndex: number;
  archetype: NpcArchetype;
  spawnPlane: Plane;
  spawnX: number;
  spawnZ: number;
  spawnFacing: number;
  plane: Plane;
  x: number;
  z: number;
  prevX: number;
  prevZ: number;
  facing: number;
  animId: AnimId;
  animUntilTick: number;
  hp: number;
  maxHp: number;
  currentAttack: number;
  currentStrength: number;
  currentDefence: number;
  combatTargetPlayerId: number | null;
  damageContributors: Map<number, number>; // playerId -> totalDamage
  inCombatUntilTick: number;
  attackDelay: number;
  bindUntilTick: number;
  dead: boolean;
  respawnAtTick: number;
  sheared: boolean;
  regrowWoolAtTick: number;
  temporary?: boolean;
  ownerPlayerId?: number | null;
  despawnAtTick?: number;
}

export interface ServerGroundItem {
  id: number;
  itemId: string;
  itemNumericId: number;
  qty: number;
  noted: boolean;
  plane: Plane;
  x: number;
  z: number;
  ownerPlayerId: number | null; // null = visible to all players
  publicAtTick: number;
  despawnAtTick: number;
  worldSpawnId?: number;
}

export interface ServerFire {
  id: number; // >= 50001 for ObjectDeltaEvent fire namespace
  plane: Plane;
  x: number;
  z: number;
  ownerPlayerId: number;
  expiresAtTick: number;
}

export interface ServerDoorState {
  wallId: number;
  open: boolean;
  defaultOpen: boolean;
  autoCloseAtTick: number;
}

export interface ServerObjectState {
  objectId: number;
  state: ObjectDeltaStateCode;
  respawnAtTick: number;
}

export interface ActiveTrade {
  id: string;
  playerAId: number;
  playerBId: number;
  stage: 1 | 2;
  offerA: ItemStack[];
  offerB: ItemStack[];
  acceptedA: boolean;
  acceptedB: boolean;
  modifiedLockUntilTick: number;
  modifiedSlotsA: number[];
  modifiedSlotsB: number[];
}

export interface ShopRuntimeState {
  shopId: string;
  stock: Map<string, number>; // itemId -> current qty
  baseStock: Map<string, number>; // itemId -> initial qty
  priceOverrides: Map<string, number>;
  lastRestockTick: number;
}

export interface PendingProjectileImpact {
  impactTick: number;
  attackerKind: 'player' | 'npc';
  attackerId: number;
  targetKind: 'player' | 'npc';
  targetId: number;
  plane: Plane;
  style: 'ranged' | 'magic';
  damage: number;
  hitType: HitsplatType;
  splashed?: boolean;
  spellId?: SpellId;
  arrowItemId?: string;
  dropArrowX?: number;
  dropArrowZ?: number;
  xpAwards?: { skill: SkillId; xp: number }[];
  onLand?: () => void;
}

// ============================================================================
// WORLDHOST & GAMEPLAY SYSTEMS CONTRACT
// ============================================================================

export interface WorldHost {
  readonly map: WorldMapData;
  readonly db: GameDatabase;
  readonly tick: number;
  readonly players: Map<number, ServerPlayer>;
  readonly npcs: Map<number, ServerNpc>;
  readonly groundItems: Map<number, ServerGroundItem>;
  readonly fires: Map<number, ServerFire>;
  readonly doors: Map<number, ServerDoorState>;
  readonly objectStates: Map<number, ServerObjectState>;
  readonly trades: Map<string, ActiveTrade>;
  readonly shops: Map<string, ShopRuntimeState>;

  // Networking & Sync
  sendJson(player: ServerPlayer, msg: S2CMessage): void;
  addChat(
    player: ServerPlayer,
    text: string,
    channel?: ChatMessageEvent['channel'],
    from?: string,
    fromPlayerId?: number
  ): void;
  sendSfx(player: ServerPlayer, sound: string, x?: number, z?: number): void;
  broadcastSfx(plane: Plane, x: number, z: number, sound: string, radius?: number): void;
  sendSkills(player: ServerPlayer): void;
  sendInventory(player: ServerPlayer): void;
  sendEquipment(player: ServerPlayer): void;
  sendPrayers(player: ServerPlayer): void;
  sendQuests(player: ServerPlayer): void;
  sendBank(player: ServerPlayer): void;
  sendTutorialState(player: ServerPlayer): void;
  sendFriends(player: ServerPlayer): void;
  sendDialogue(player: ServerPlayer, step: ActiveDialogueStep | null, queue?: ActiveDialogueStep[]): void;
  sendFullSync(player: ServerPlayer): void;
  broadcastGlobal(text: string, channel?: ChatMessageEvent['channel']): void;

  // Entity Lookups & Spatial Queries
  getPlayerById(id: number): ServerPlayer | undefined;
  getPlayerByUsername(username: string): ServerPlayer | undefined;
  getNpcById(id: number): ServerNpc | undefined;
  hasLivingPlayerAt(plane: Plane, x: number, z: number): boolean;
  getNearbyPlayers(
    plane: Plane,
    x: number,
    z: number,
    radius?: number,
    maxCount?: number
  ): ServerPlayer[];
  getNearbyNpcs(plane: Plane, x: number, z: number, radius?: number): ServerNpc[];
  getNearbyGroundItems(plane: Plane, x: number, z: number, radius?: number): ServerGroundItem[];
  getFireAt(plane: Plane, x: number, z: number): ServerFire | undefined;
  spawnNpc(
    typeId: string,
    plane: Plane,
    x: number,
    z: number,
    opts?: { temporary?: boolean; ownerPlayerId?: number; despawnTicks?: number; facing?: number }
  ): ServerNpc | null;
  removeNpc(npcId: number): void;
  moveNpc(npc: ServerNpc, newX: number, newZ: number, newPlane?: Plane): void;

  // World Mutations & Deltas
  addGroundItem(
    itemId: string,
    qty: number,
    plane: Plane,
    x: number,
    z: number,
    opts?: {
      ownerPlayerId?: number | null;
      noted?: boolean;
      publicTicks?: number;
      despawnTicks?: number;
      worldSpawnId?: number;
    }
  ): ServerGroundItem;
  removeGroundItem(groundId: number): ServerGroundItem | undefined;
  spawnFire(
    plane: Plane,
    x: number,
    z: number,
    ownerPlayerId: number,
    durationTicks?: number
  ): ServerFire;
  setObjectState(objectId: number, state: ObjectDeltaStateCode, respawnTicks?: number): void;
  getObjectState(objectId: number): ObjectDeltaStateCode;
  isDoorOpen(wallId: number): boolean;
  toggleDoor(wallId: number, forceOpen?: boolean, autoCloseTicks?: number): boolean;

  // Combat, Wilderness PvP, Animation & Visual Events
  isMultiCombat(plane: Plane, x: number, z: number): boolean;
  applySkull(player: ServerPlayer, durationTicks?: number): void;
  isSkulled(player: ServerPlayer): boolean;
  isInSingleCombatWithOther(
    target: ServerPlayer | ServerNpc,
    attackerKind: 'player' | 'npc',
    attackerId: number
  ): boolean;
  recordPvpDamage(victim: ServerPlayer, attackerPlayerId: number, damage: number): void;
  getTopPvpKiller(victim: ServerPlayer): ServerPlayer | null;
  handlePlayerDeath(player: ServerPlayer, killerPlayerId?: number | null): void;
  queueHitsplat(event: HitsplatEvent, plane: Plane, x: number, z: number): void;
  queueProjectile(event: ProjectileEvent): void;
  scheduleProjectileImpact(impact: PendingProjectileImpact): void;
  queueOverhead(event: OverheadChat, plane: Plane, x: number, z: number): void;
  queueXpDrop(player: ServerPlayer, skill: SkillId, xpTenths: number): void;
  getActiveBonusMultiplier?(
    kind: 'xp_boost' | 'drop_rate' | 'gold_boost',
    skill?: SkillId
  ): number;
  playPlayerAnim(player: ServerPlayer, animId: AnimId, durationTicks?: number): void;
  playNpcAnim(npc: ServerNpc, animId: AnimId, durationTicks?: number): void;
  faceTile(entity: { x: number; z: number; facing: number }, tx: number, tz: number): void;

  // Movement, Pathfinding & Collision
  queuePathTo(
    player: ServerPlayer,
    tx: number,
    tz: number,
    opts?: {
      adjacent?: boolean;
      cardinalOnly?: boolean;
      targetWidth?: number;
      targetDepth?: number;
    }
  ): boolean;
  teleportPlayer(player: ServerPlayer, plane: Plane, x: number, z: number): void;
  clearPlayerActions(player: ServerPlayer, keepCombat?: boolean): void;
  canStep(plane: Plane, x1: number, z1: number, x2: number, z2: number): boolean;
  canNpcStep(plane: Plane, x: number, z: number, dx: number, dz: number, size: number): boolean;
  hasLineOfSight(plane: Plane, x0: number, z0: number, x1: number, z1: number): boolean;

  // Skills, Inventory & Persistence
  grantXp(player: ServerPlayer, skill: SkillId, xp: number): { leveledUp: boolean; newLevel: number };
  recalcWeight(player: ServerPlayer): number;
  giveItem(
    player: ServerPlayer,
    itemId: string,
    qty?: number,
    opts?: { noted?: boolean; dropIfFull?: boolean }
  ): number;
  removeItem(
    player: ServerPlayer,
    itemId: string,
    qty?: number,
    opts?: { noted?: boolean; slot?: number }
  ): number;
  countItem(player: ServerPlayer, itemId: string, opts?: { includeNoted?: boolean }): number;
  freeInventorySlots(player: ServerPlayer): number;
  hasSpaceFor(
    player: ServerPlayer,
    items: readonly { itemId: string; qty: number; noted?: boolean }[]
  ): boolean;
  savePlayerDirty(player: ServerPlayer, immediate?: boolean): void;

  // System Bridges & Server Telemetry
  notifyTutorialEvent(player: ServerPlayer, event: TutorialEvent): void;
  notifyQuestKill(player: ServerPlayer, npc: ServerNpc): void;
  getOnlineCount(): number;
  setBotCount(count: number, mode?: 'spread' | 'hotspot'): number;
}

/**
 * Unified gameplay systems contract exported from server/systems/index.ts.
 * GameWorld calls these hooks on every 600ms tick and incoming C2SMessage.
 */
export interface GameplaySystems {
  init(world: WorldHost): void;
  onPlayerJoin(world: WorldHost, player: ServerPlayer): void;
  onPlayerLeave(world: WorldHost, player: ServerPlayer): void;
  handleMessage(world: WorldHost, player: ServerPlayer, msg: C2SMessage): boolean;
  handleInteractionArrived(
    world: WorldHost,
    player: ServerPlayer,
    interaction: PendingInteraction
  ): void;
  tickPlayerCombatAndSkilling(world: WorldHost, player: ServerPlayer): void;
  tickNpcs(world: WorldHost): void;
  tickPrayersAndRegen(world: WorldHost, player: ServerPlayer): void;
  tickWorldSystems(world: WorldHost): void;
  onTutorialEvent(world: WorldHost, player: ServerPlayer, event: TutorialEvent): void;
  onNpcKilled(world: WorldHost, killer: ServerPlayer, npc: ServerNpc): void;
  onPlayerDeath?(world: WorldHost, player: ServerPlayer, killerPlayerId?: number | null): void;
  canPassTutorialGate(world: WorldHost, player: ServerPlayer, wall: WallEdgeDef): boolean;
  getHintArrow?(player: ServerPlayer): HintArrowState;
}
