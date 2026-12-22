// Open OldRune — Admin Panel PRO MAX (Gilded Medieval Command Center)
// Strictly gated behind server `isAdmin === true` Bearer authentication.
// 6 Tabs: Vault & Inv (OpenInv + Bank Anywhere + Whois) | Power & Items (Kits, 854 Items, 23 Skills, 25 Quests)
//       | World & Events (Timed Bonus Events, ClearLag, HealAll, TPAll, Drop Party, Teleports, 256 NPCs)
//       | Players (Online + All DB Accounts, Freeze, Smite, Kill, Jail, Temp-Ban, Vault Jump)
//       | Broadcast & Chat (/title Banner, Chat Announcement, /sc Staff Chat, ChatControl Mute/Slow/Clear)
//       | Health & Audit (KPI Metrics, Maintenance Mode, Save All, CoreProtect Audit Log, Bot Stress)
// 100% localized EN | PT-BR | ES, ZERO Unicode emojis, crisp medieval SVGs!

import { ALL_ITEMS, getItem } from '../../../shared/items.js';
import { NPC_ARCHETYPES } from '../../../shared/npcs.js';
import { QUESTS } from '../../../shared/quests.js';
import { SKILL_IDS, SKILL_META, type SkillId } from '../../../shared/skills.js';
import type { ItemStack } from '../../../shared/types.js';
import { formatNumber, getLang, onLangChange, t, tQuest, tSkill } from '../i18n/index.js';
import { renderSkillIcon } from '../shared/customSvgIcons.js';
import { renderHudIcon, type HudIconName } from '../shared/hudSvgIcons.js';
import {
  captureScrollState,
  captureUiPreservation,
  escapeHtml,
  mergeScrollSnapshots,
  restoreScrollState,
  restoreUiPreservation,
  type ScrollSnapshot,
} from './hudTypes.js';
import { formatGp, formatOsrsStack, spriteAtlas } from './spriteAtlas.js';

export type AdminPanelTab = 'vault' | 'power' | 'world' | 'players' | 'broadcast' | 'health';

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

export interface AdminPanelCallbacks {
  getAuthToken: () => string | null;
  getSelfUsername?: () => string;
  onStressBots?: (count: number) => void;
  onLocalChat?: (text: string) => void;
  onSfx?: (sound: string) => void;
}

interface AdminOnlinePlayer {
  id: number;
  username: string;
  plane: number;
  x: number;
  z: number;
  zone?: string;
  combatLevel: number;
  hp: number;
  maxHp: number;
  isAdmin: boolean;
  godMode: boolean;
  spectator?: boolean;
  frozen?: boolean;
  jailed?: boolean;
  mutedUntil: number;
}

interface AdminDbAccount {
  id: number;
  username: string;
  displayName?: string;
  isAdmin: boolean;
  banned: boolean;
  bannedUntil?: number;
  mutedUntil: number;
  online: boolean;
  combatLevel: number;
  totalLevel: number;
  zone?: string;
}

interface AdminServerStats {
  online?: number;
  visibleOnline?: number;
  spectators?: number;
  onlineCount?: number;
  botCount?: number;
  npcCount?: number;
  totalAccounts: number;
  avgTickMs: number;
  p99TickMs: number;
  uptimeSec: number;
  memoryRssMb?: number;
  rssMb?: number;
  heapMb?: number;
}

interface AdminServerControls {
  xpRate: number;
  maintenanceMode: boolean;
  maintenanceReason: string;
  chatMuted: boolean;
  chatSlowSeconds: number;
}

interface AdminOverviewResponse {
  ok: boolean;
  onlinePlayers: AdminOnlinePlayer[];
  stats: AdminServerStats;
  serverControls?: AdminServerControls;
  activeEvents?: ServerBonusEvent[];
  error?: string;
  message?: string;
}

interface AdminPlayerStorage {
  username: string;
  accountId: number;
  online: boolean;
  isAdmin: boolean;
  godMode: boolean;
  spectator: boolean;
  banned: boolean;
  bannedUntil?: number;
  banReason?: string;
  mutedUntil: number;
  frozen?: boolean;
  jailed?: boolean;
  plane: number;
  x: number;
  z: number;
  zone: string;
  combatLevel: number;
  totalLevel: number;
  hp: number;
  maxHp: number;
  inventory: (ItemStack | null)[];
  bank: { itemId: string; qty: number; tab?: number }[];
  equipment: Record<string, ItemStack | null>;
  skills: Record<string, { level: number; xpTenths: number }>;
  quests: Record<string, number>;
  tutorialStep: number;
  coinsTotal: number;
  createdAt?: number;
  email?: string | null;
  twoFactorEnabled?: boolean;
  questsCompleted?: number;
  totalQuests?: number;
}

interface AdminAuditEntry {
  id: number;
  createdAt?: number;
  created_at?: number;
  adminUsername?: string;
  admin_username?: string;
  action: string;
  target: string;
  details: string;
}

interface AdminActionPayload {
  action: string;
  target?: string;
  value?: string;
  qty?: number;
  message?: string;
  reason?: string;
  durationMinutes?: number;
  x?: number;
  z?: number;
  plane?: number;
}

const EQUIP_SLOT_ORDER = [
  'head',
  'cape',
  'neck',
  'ammo',
  'weapon',
  'body',
  'shield',
  'legs',
  'hands',
  'feet',
  'ring',
] as const;

const TELEPORT_GROUPS: readonly {
  groupKey: 'cities' | 'dungeons' | 'special';
  places: readonly { label: string; value: string }[];
}[] = [
  {
    groupKey: 'cities',
    places: [
      { label: 'Lumbridge', value: 'lumbridge' },
      { label: 'Varrock', value: 'varrock' },
      { label: 'Grand Exchange', value: 'ge' },
      { label: 'Falador', value: 'falador' },
      { label: 'Draynor', value: 'draynor' },
      { label: 'Al Kharid', value: 'alkharid' },
      { label: 'Edgeville', value: 'edgeville' },
      { label: 'Barbarian Vlg', value: 'barbarian' },
      { label: 'Port Sarim', value: 'portsarim' },
      { label: 'Rimmington', value: 'rimmington' },
      { label: 'Karamja', value: 'karamja' },
      { label: 'Duel Arena', value: 'duel_arena' },
    ],
  },
  {
    groupKey: 'dungeons',
    places: [
      { label: 'Wilderness', value: 'wilderness' },
      { label: 'KBD Lair', value: 'kbd' },
      { label: 'Crandor (Elvarg)', value: 'elvarg' },
      { label: 'Obor Lair', value: 'obor' },
      { label: 'Bryophyta', value: 'bryophyta' },
      { label: 'Stronghold', value: 'stronghold' },
    ],
  },
  {
    groupKey: 'special',
    places: [
      { label: "Wizards' Tower", value: 'wizards_tower' },
      { label: 'Tutorial Island', value: 'tutorial' },
      { label: 'Port Sarim Jail', value: 'portsarim' },
      { label: 'Taverley', value: 'taverley' },
    ],
  },
];

function L(en: string, pt: string, es: string): string {
  const lang = getLang();
  if (lang === 'pt-BR') return pt;
  if (lang === 'es') return es;
  return en;
}

const BUILT_IN_MAINT_DEFAULTS = new Set<string>([
  'Server maintenance in progress.',
  'Server is currently under maintenance. Please try again shortly.',
  'Manutenção do servidor em andamento.',
  'Servidor em manutenção no momento. Tente novamente em breve.',
  'Mantenimiento del servidor en curso.',
  'El servidor está en mantenimiento. Inténtalo de nuevo en breve.',
]);

function getDefaultMaintenanceNotice(): string {
  return L(
    'Server is currently under maintenance. Please try again shortly.',
    'Servidor em manutenção no momento. Tente novamente em breve.',
    'El servidor está en mantenimiento. Inténtalo de nuevo en breve.'
  );
}

function formatUptime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${s % 60}s`;
}

function formatCountdown(endsAt: number, now: number): string {
  if (endsAt <= 0) return L('Unlimited', 'Ilimitado', 'Ilimitado');
  const sec = Math.max(0, Math.ceil((endsAt - now) / 1000));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function formatAuditTime(ts: number): string {
  if (!ts || !Number.isFinite(ts)) return '--:--';
  const d = new Date(ts);
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export class AdminPanelModal {
  readonly root: HTMLDivElement;

  private visible = false;
  private activeTab: AdminPanelTab = 'vault';
  private loading = false;
  private busy = false;
  private statusMsg = '';
  private statusKind: 'ok' | 'err' | 'info' = 'info';

  // Overview + Spigot Server Controls + Active Bonus Events
  private players: AdminOnlinePlayer[] = [];
  private dbAccounts: AdminDbAccount[] = [];
  private accountsLoaded = false;
  private playersView: 'online' | 'db' = 'online';
  private playerSearch = '';

  private stats: AdminServerStats | null = null;
  private serverControls: AdminServerControls = {
    xpRate: 1,
    maintenanceMode: false,
    maintenanceReason: '',
    chatMuted: false,
    chatSlowSeconds: 0,
  };
  private activeEvents: ServerBonusEvent[] = [];
  private auditLogs: AdminAuditEntry[] = [];
  private auditSearch = '';
  private auditLoaded = false;

  // Vault / OpenInv Inspector State
  private vaultTarget = '';
  private vaultSubTab: 'inventory' | 'bank' | 'equipment' = 'inventory';
  private vaultFilter = '';
  private vaultStorage: AdminPlayerStorage | null = null;
  private vaultLoading = false;
  private vaultInjectQuery = '';
  private vaultInjectItemId = 'coins';
  private vaultInjectQty = 1000;
  private vaultEcoQty = 1000000;

  // Power & Items State
  private itemTarget = '';
  private itemSearch = '';
  private itemQty = 1;
  private selectedSkill: SkillId = 'attack';
  private skillTargetLevel = 99;
  private skillTargetUser = '';
  private selectedQuestId = QUESTS[0]?.id ?? 'cooks_assistant';
  private questTargetUser = '';

  // World & Events Builder State
  private eventKind: 'xp_boost' | 'drop_rate' | 'gold_boost' = 'xp_boost';
  private eventMultiplier = 2;
  private eventSkill: SkillId | 'all' = 'all';
  private eventDurationMins = 60;
  private eventLabel = '';
  private dropPartyItemId = 'coins';
  private dropPartyQty = 10000;
  private npcSearch = '';
  private tpX = 454;
  private tpZ = 826;
  private tpPlane = 0;

  // Broadcast & Chat State
  private broadcastMode: 'title' | 'chat' = 'title';
  private broadcastTitle = '';
  private broadcastText = '';
  private staffChatText = '';
  private maintenanceDraftReason = '';

  // Shared UI State
  private confirmKey: string | null = null;
  private activeBotCount = 0;
  private spectatorActive = false;
  private spectatorToggleHandler: (() => void) | null = null;
  private lastRenderedAdminKey = '';
  private readonly adminScrollMemory = new Map<string, ScrollSnapshot>();
  private readonly keyHandler: (e: KeyboardEvent) => void;
  private readonly unsubLang: () => void;
  private readonly eventCountdownTimer: ReturnType<typeof setInterval>;

  constructor(
    private readonly modalStage: HTMLElement,
    private readonly cb: AdminPanelCallbacks
  ) {
    this.root = document.createElement('div');
    this.root.className = 'osrs-modal-window osrs-modal-surface osrs-admin-modal';
    this.root.dataset.adminModal = 'true';
    this.root.style.display = 'none';
    this.modalStage.appendChild(this.root);

    this.keyHandler = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && this.visible) {
        e.preventDefault();
        this.close();
      }
    };
    window.addEventListener('keydown', this.keyHandler);
    this.unsubLang = onLangChange(() => {
      this.syncLocalizedDefaultMaintenance();
      if (this.visible) this.render();
    });
    this.eventCountdownTimer = setInterval(() => {
      if (this.visible && this.activeTab === 'world' && this.activeEvents.length > 0) {
        const nodes = this.root.querySelectorAll<HTMLElement>('[data-event-ends-at]');
        const now = Date.now();
        nodes.forEach((el) => {
          const endsAt = Number(el.dataset.eventEndsAt ?? 0);
          el.textContent = formatCountdown(endsAt, now);
        });
      }
    }, 1000);
  }

  isOpen(): boolean {
    return this.visible;
  }

  setSpectatorActive(active: boolean): void {
    if (this.spectatorActive === active) return;
    this.spectatorActive = active;
    if (this.visible) this.render();
  }

  setSpectatorToggleHandler(fn: () => void): void {
    this.spectatorToggleHandler = fn;
  }

  setActiveEvents(events: readonly ServerBonusEvent[]): void {
    this.activeEvents = [...events];
    if (this.visible) this.render();
  }

  open(tab: AdminPanelTab = 'vault'): void {
    this.activeTab = tab;
    this.visible = true;
    this.confirmKey = null;
    this.statusMsg = '';
    if (!this.vaultTarget) {
      this.vaultTarget = this.cb.getSelfUsername?.() ?? '';
    }
    if (!this.root.isConnected) {
      this.modalStage.appendChild(this.root);
    }
    this.root.style.display = 'flex';
    this.render();
    void this.refreshOverview();
    if (tab === 'vault') {
      void this.loadVaultStorage(this.vaultTarget);
    } else if (tab === 'health') {
      void this.loadAuditLog();
    }
  }

  close(): void {
    if (!this.visible) return;
    if (this.lastRenderedAdminKey && this.root.childElementCount > 0) {
      const snap = captureScrollState(this.root);
      if (snap.entries.size > 0) {
        this.adminScrollMemory.set(
          this.lastRenderedAdminKey,
          mergeScrollSnapshots(this.adminScrollMemory.get(this.lastRenderedAdminKey), snap)
        );
      }
    }
    this.lastRenderedAdminKey = '';
    this.visible = false;
    this.confirmKey = null;
    this.root.style.display = 'none';
    this.root.innerHTML = '';
  }

  // =========================================================================
  // AUTHENTICATED ADMIN REST HELPERS
  // =========================================================================
  private async apiRequest<T>(
    method: 'GET' | 'POST',
    url: string,
    body?: unknown
  ): Promise<{ ok: boolean; status: number; data: T }> {
    const token = this.cb.getAuthToken();
    if (!token) {
      return {
        ok: false,
        status: 401,
        data: {
          error: L(
            'Missing session token — please sign in again.',
            'Token de sessão ausente — entre novamente.',
            'Falta el token de sesión — vuelve a iniciar sesión.'
          ),
        } as unknown as T,
      };
    }
    try {
      const res = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
      const data = (await res.json().catch(() => ({}))) as T;
      return { ok: res.ok, status: res.status, data };
    } catch {
      return {
        ok: false,
        status: 0,
        data: {
          error: L(
            'Unable to reach Open OldRune server.',
            'Não foi possível conectar ao servidor Open OldRune.',
            'No se pudo conectar con el servidor Open OldRune.'
          ),
        } as unknown as T,
      };
    }
  }

  private async refreshOverview(): Promise<void> {
    this.loading = true;
    this.render();
    const res = await this.apiRequest<AdminOverviewResponse>('GET', '/api/admin/overview');
    this.loading = false;
    if (!this.visible) return;
    if (!res.ok) {
      this.statusMsg =
        res.data.error ||
        res.data.message ||
        L(
          `Failed to load admin overview (${res.status}).`,
          `Falha ao carregar painel admin (${res.status}).`,
          `Error al cargar el panel admin (${res.status}).`
        );
      this.statusKind = 'err';
    } else {
      this.players = Array.isArray(res.data.onlinePlayers) ? res.data.onlinePlayers : [];
      this.stats = res.data.stats ?? null;
      if (res.data.serverControls) {
        this.serverControls = { ...this.serverControls, ...res.data.serverControls };
        const rawReason = (this.serverControls.maintenanceReason ?? '').trim();
        if (!this.maintenanceDraftReason.trim()) {
          this.maintenanceDraftReason =
            !rawReason || BUILT_IN_MAINT_DEFAULTS.has(rawReason)
              ? getDefaultMaintenanceNotice()
              : rawReason;
        } else {
          this.syncLocalizedDefaultMaintenance();
        }
      }
      if (Array.isArray(res.data.activeEvents)) {
        this.activeEvents = res.data.activeEvents;
      }
    }
    this.render();
  }

  private async loadVaultStorage(targetUser: string): Promise<void> {
    this.vaultLoading = true;
    this.render();
    const q = targetUser.trim() ? `?target=${encodeURIComponent(targetUser.trim())}` : '';
    const res = await this.apiRequest<{
      ok?: boolean;
      storage?: AdminPlayerStorage;
      error?: string;
      message?: string;
    }>('GET', `/api/admin/player-storage${q}`);
    this.vaultLoading = false;
    if (!this.visible) return;
    if (!res.ok || !res.data.storage) {
      this.statusMsg =
        res.data.error ||
        res.data.message ||
        L(
          'Could not load player vault/inventory.',
          'Não foi possível carregar o cofre/inventário do jogador.',
          'No se pudo cargar el banco/inventario del jugador.'
        );
      this.statusKind = 'err';
    } else {
      this.vaultStorage = res.data.storage;
      this.vaultTarget = res.data.storage.username;
    }
    this.render();
  }

  private async loadDbAccounts(query = this.playerSearch): Promise<void> {
    const q = query.trim() ? `q=${encodeURIComponent(query.trim())}&` : '';
    const res = await this.apiRequest<{
      ok?: boolean;
      accounts?: AdminDbAccount[];
      error?: string;
    }>('GET', `/api/admin/accounts?${q}limit=50`);
    if (!this.visible) return;
    if (res.ok && Array.isArray(res.data.accounts)) {
      this.dbAccounts = res.data.accounts;
      this.accountsLoaded = true;
    }
    this.render();
  }

  private async loadAuditLog(query = this.auditSearch): Promise<void> {
    const q = query.trim() ? `q=${encodeURIComponent(query.trim())}&` : '';
    const res = await this.apiRequest<{
      ok?: boolean;
      logs?: AdminAuditEntry[];
      entries?: AdminAuditEntry[];
      error?: string;
    }>('GET', `/api/admin/audit-log?${q}limit=100`);
    if (!this.visible) return;
    const rows = res.data.logs ?? res.data.entries;
    if (res.ok && Array.isArray(rows)) {
      this.auditLogs = rows;
      this.auditLoaded = true;
    }
    this.render();
  }

  private async runAction(
    payload: AdminActionPayload,
    opts: { refreshOverview?: boolean; refreshVault?: boolean; refreshAudit?: boolean; closeAfter?: boolean } = {}
  ): Promise<boolean> {
    if (this.busy) return false;
    this.cb.onSfx?.('ui_click');
    this.busy = true;
    this.confirmKey = null;
    this.statusMsg = L(
      `Executing ${payload.action}...`,
      `Executando ${payload.action}...`,
      `Ejecutando ${payload.action}...`
    );
    this.statusKind = 'info';
    this.render();

    const res = await this.apiRequest<{
      ok?: boolean;
      message?: string;
      error?: string;
      activeEvents?: ServerBonusEvent[];
    }>('POST', '/api/admin/action', payload);
    this.busy = false;
    if (!this.visible) return res.ok;

    if (!res.ok) {
      this.statusMsg =
        res.data.error ||
        res.data.message ||
        L(
          `Admin action failed (${res.status}).`,
          `Falha na ação admin (${res.status}).`,
          `Error en la acción admin (${res.status}).`
        );
      this.statusKind = 'err';
      this.render();
      return false;
    }

    this.statusMsg =
      res.data.message ||
      L(
        `Executed ${payload.action} successfully.`,
        `Ação ${payload.action} executada com sucesso.`,
        `Acción ${payload.action} ejecutada correctamente.`
      );
    this.statusKind = 'ok';
    if (Array.isArray(res.data.activeEvents)) {
      this.activeEvents = res.data.activeEvents;
    }
    this.cb.onLocalChat?.(`[Admin] ${this.statusMsg}`);

    if (opts.closeAfter) {
      this.close();
      return true;
    }
    if (opts.refreshVault) {
      await this.loadVaultStorage(this.vaultTarget);
    }
    if (opts.refreshOverview) {
      await this.refreshOverview();
    }
    if (opts.refreshAudit) {
      await this.loadAuditLog();
    }
    if (!opts.refreshVault && !opts.refreshOverview && !opts.refreshAudit) {
      this.render();
    }
    return true;
  }

  // =========================================================================
  // MAIN RENDERER (HEADER + LIVE TELEMETRY STRIP + 6 TABS + BODY)
  // =========================================================================
  private render(): void {
    if (!this.visible) return;
    const viewKey = `${this.activeTab}:${this.vaultSubTab}:${this.playersView}`;
    const sameView = this.lastRenderedAdminKey === viewKey;
    const hadContent = this.root.childElementCount > 0;
    const prevUiSnap = sameView && hadContent ? captureUiPreservation(this.root) : null;
    if (this.lastRenderedAdminKey && hadContent) {
      const prevScroll = prevUiSnap ? prevUiSnap.scroll : captureScrollState(this.root);
      if (prevScroll.entries.size > 0) {
        this.adminScrollMemory.set(
          this.lastRenderedAdminKey,
          mergeScrollSnapshots(this.adminScrollMemory.get(this.lastRenderedAdminKey), prevScroll)
        );
      }
    }
    this.lastRenderedAdminKey = viewKey;
    this.root.innerHTML = '';

    // 1. Gilded Header + Live Telemetry Chips
    const bar = document.createElement('div');
    bar.className = 'osrs-modal-titlebar osrs-admin-titlebar';

    const titleSpan = document.createElement('span');
    titleSpan.className = 'osrs-admin-title-wrap';
    titleSpan.innerHTML = `${renderHudIcon('crown', 15, 'osrs-hud-svg')}<span>Open OldRune — ${escapeHtml(t('admin.title'))} <em class="osrs-admin-pro-tag">PRO MAX</em></span>`;

    const hdrActions = document.createElement('div');
    hdrActions.className = 'osrs-admin-hdr-actions';

    // Live status badges in sleek telemetry strip directly below titlebar
    const flags = document.createElement('div');
    flags.className = 'osrs-admin-hdr-pills';
    if (this.stats) {
      const onlineNum = this.stats.online ?? this.stats.onlineCount ?? 0;
      const rssNum = this.stats.memoryRssMb ?? this.stats.rssMb ?? 0;
      const avgTick = Number.isFinite(this.stats.avgTickMs) ? this.stats.avgTickMs : 0;
      const tickCls = avgTick < 20 ? 'ok' : avgTick < 50 ? 'warn' : 'bad';
      flags.innerHTML +=
        `<span class="osrs-adm-pill">${onlineNum} ${escapeHtml(L('online', 'online', 'en línea'))}</span>` +
        `<span class="osrs-adm-pill ${tickCls}">${avgTick.toFixed(1)}ms</span>` +
        `<span class="osrs-adm-pill">${Math.round(rssNum)}MB</span>`;
    }
    if (this.serverControls.xpRate > 1) {
      flags.innerHTML += `<span class="osrs-adm-pill gold">XP ${this.serverControls.xpRate}x</span>`;
    }
    if (this.activeEvents.length > 0) {
      flags.innerHTML += `<span class="osrs-adm-pill gold">${this.activeEvents.length} ${escapeHtml(L('Evt', 'Evt', 'Evt'))}</span>`;
    }
    if (this.serverControls.maintenanceMode) {
      flags.innerHTML += `<span class="osrs-adm-pill danger">${escapeHtml(L('MAINT', 'MANUT', 'MANT'))}</span>`;
    }
    if (this.serverControls.chatMuted) {
      flags.innerHTML += `<span class="osrs-adm-pill danger">${escapeHtml(L('CHAT LOCKED', 'CHAT TRAVADO', 'CHAT CERRADO'))}</span>`;
    }
    if (this.serverControls.chatSlowSeconds > 0) {
      flags.innerHTML += `<span class="osrs-adm-pill warn">SLOW ${this.serverControls.chatSlowSeconds}s</span>`;
    }
    if (this.spectatorActive) {
      flags.innerHTML += `<span class="osrs-adm-pill cyan">SPEC</span>`;
    }
    const selfName = this.cb.getSelfUsername?.().toLowerCase() ?? '';
    const selfRow = this.players.find((p) => p.username.toLowerCase() === selfName);
    if (selfRow?.godMode) {
      flags.innerHTML += `<span class="osrs-adm-pill gold">GOD</span>`;
    }

    const refreshBtn = document.createElement('button');
    refreshBtn.type = 'button';
    refreshBtn.className = 'osrs-stone-btn osrs-btn-with-icon';
    refreshBtn.style.fontSize = '10px';
    refreshBtn.style.padding = '2px 7px';
    refreshBtn.innerHTML = `${renderHudIcon('refresh', 11, 'osrs-hud-svg')}<span>${escapeHtml(
      this.loading ? L('Loading...', 'Carregando...', 'Cargando...') : L('Refresh', 'Atualizar', 'Actualizar')
    )}</span>`;
    refreshBtn.disabled = this.loading || this.busy;
    refreshBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      void this.refreshOverview();
      if (this.activeTab === 'vault') void this.loadVaultStorage(this.vaultTarget);
      if (this.activeTab === 'players' && this.playersView === 'db') void this.loadDbAccounts();
      if (this.activeTab === 'health') void this.loadAuditLog();
    });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'osrs-close-x';
    closeBtn.setAttribute('aria-label', t('settings.close'));
    closeBtn.innerHTML = renderHudIcon('close', 11, 'osrs-hud-svg');
    closeBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.close();
    });

    hdrActions.append(refreshBtn, closeBtn);
    bar.append(titleSpan, hdrActions);
    this.root.appendChild(bar);
    if (flags.childElementCount > 0) {
      this.root.appendChild(flags);
    }

    // 2. 6 Clean Icon+Label Tabs
    const tabBar = document.createElement('div');
    tabBar.className = 'osrs-admin-tabs osrs-admin-tabs-6';
    const tabs: readonly [AdminPanelTab, HudIconName, string][] = [
      ['vault', 'lootBag', L('Vault & Inv', 'Cofre e Inv.', 'Banco e Inv.')],
      ['power', 'specialAttack', L('Power & Items', 'Poder e Itens', 'Poder e Ítems')],
      ['world', 'worldMap', L('Events', 'Eventos', 'Eventos')],
      ['players', 'account', `${L('Players', 'Jogadores', 'Jugadores')} (${this.players.length})`],
      ['broadcast', 'send', L('Broadcast', 'Avisos', 'Avisos')],
      ['health', 'shield', L('Health & Audit', 'Saúde e Logs', 'Salud y Logs')],
    ];
    for (const [id, icon, label] of tabs) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.adminTab = id;
      b.className = `osrs-stone-btn osrs-btn-with-icon${this.activeTab === id ? ' active' : ''}`;
      b.innerHTML = `${renderHudIcon(icon, 12, 'osrs-hud-svg')}<span class="osrs-btn-lbl">${escapeHtml(label)}</span>`;
      b.title = label;
      b.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.activeTab = id;
        this.confirmKey = null;
        this.render();
        if (id === 'vault' && !this.vaultStorage) {
          void this.loadVaultStorage(this.vaultTarget);
        } else if (id === 'health' && !this.auditLoaded) {
          void this.loadAuditLog();
        }
      });
      tabBar.appendChild(b);
    }
    this.root.appendChild(tabBar);

    // 3. Status feedback bar
    if (this.statusMsg) {
      const banner = document.createElement('div');
      banner.className = `osrs-sec-status ${this.statusKind}`;
      banner.textContent = this.statusMsg;
      this.root.appendChild(banner);
    }

    // 4. Scrollable tab body
    const body = document.createElement('div');
    body.className = 'osrs-admin-body osrs-scroll';
    if (this.activeTab === 'vault') this.renderVaultTab(body);
    else if (this.activeTab === 'power') this.renderPowerTab(body);
    else if (this.activeTab === 'world') this.renderWorldEventsTab(body);
    else if (this.activeTab === 'players') this.renderPlayersTab(body);
    else if (this.activeTab === 'broadcast') this.renderBroadcastChatTab(body);
    else this.renderHealthAuditTab(body);

    this.root.appendChild(body);

    const remembered = this.adminScrollMemory.get(viewKey);
    if (prevUiSnap) {
      restoreUiPreservation(this.root, {
        focus: prevUiSnap.focus,
        scroll: mergeScrollSnapshots(remembered, prevUiSnap.scroll),
      });
    } else if (remembered) {
      restoreScrollState(this.root, remembered);
    }
  }

  // =========================================================================
  // TAB 1: VAULT & INV (TRUE OPENINV BIDIRECTIONAL EDITOR + BANK ANYWHERE + WHOIS)
  // =========================================================================
  private renderVaultTab(body: HTMLDivElement): void {
    // Top Target & Open Bank Bar
    const topSec = document.createElement('div');
    topSec.className = 'osrs-admin-section osrs-adm-gold-card';

    const targetRow = document.createElement('div');
    targetRow.className = 'osrs-admin-inline-form';

    const myBtn = document.createElement('button');
    myBtn.type = 'button';
    myBtn.className = 'osrs-stone-btn osrs-btn-with-icon';
    myBtn.innerHTML = `${renderHudIcon('account', 12, 'osrs-hud-svg')}<span>${escapeHtml(L('My Account', 'Minha Conta', 'Mi Cuenta'))}</span>`;
    myBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.vaultTarget = this.cb.getSelfUsername?.() ?? '';
      void this.loadVaultStorage(this.vaultTarget);
    });

    const targetInput = document.createElement('input');
    targetInput.className = 'osrs-input';
    targetInput.style.flex = '1';
    targetInput.style.minWidth = '110px';
    targetInput.placeholder = L('Player username (blank = self)', 'Jogador (vazio = você)', 'Jugador (vacío = tú)');
    targetInput.value = this.vaultTarget;
    targetInput.addEventListener('input', () => {
      this.vaultTarget = targetInput.value;
    });
    targetInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        void this.loadVaultStorage(this.vaultTarget);
      }
    });

    const loadBtn = document.createElement('button');
    loadBtn.type = 'button';
    loadBtn.className = 'osrs-stone-btn osrs-btn-with-icon green';
    loadBtn.innerHTML = `${renderHudIcon('search', 12, 'osrs-hud-svg')}<span>${escapeHtml(L('Load', 'Carregar', 'Cargar'))}</span>`;
    loadBtn.disabled = this.vaultLoading;
    loadBtn.addEventListener('click', () => void this.loadVaultStorage(this.vaultTarget));

    const openBankBtn = document.createElement('button');
    openBankBtn.type = 'button';
    openBankBtn.dataset.adminOpenBank = 'true';
    openBankBtn.className = 'osrs-stone-btn osrs-btn-with-icon osrs-admin-panel-btn';
    openBankBtn.innerHTML = `${renderHudIcon('priceCheck', 13, 'osrs-hud-svg')}<span>${escapeHtml(
      L('Open My Bank Anywhere', 'Abrir Meu Banco Aqui', 'Abrir Mi Banco Aquí')
    )}</span>`;
    openBankBtn.disabled = this.busy;
    openBankBtn.addEventListener('click', () => {
      void this.runAction({ action: 'open_bank' }, { closeAfter: true });
    });

    targetRow.append(myBtn, targetInput, loadBtn, openBankBtn);
    topSec.appendChild(targetRow);
    body.appendChild(topSec);

    if (this.vaultLoading && !this.vaultStorage) {
      const ld = document.createElement('div');
      ld.className = 'osrs-p11 osrs-shadow';
      ld.style.padding = '16px';
      ld.style.textAlign = 'center';
      ld.style.color = '#FFD848';
      ld.textContent = L('Loading player vault & inventory...', 'Carregando cofre e inventário...', 'Cargando banco e inventario...');
      body.appendChild(ld);
      return;
    }

    const st = this.vaultStorage;
    if (!st) {
      const em = document.createElement('div');
      em.className = 'osrs-p11 osrs-shadow';
      em.style.padding = '16px';
      em.style.textAlign = 'center';
      em.style.color = '#C9B992';
      em.textContent = L(
        'Enter any player username and click Load to inspect & edit their Inventory, Bank, and Equipment.',
        'Digite o nome de qualquer jogador e clique em Carregar para ver e editar Mochila, Banco e Equipamento.',
        'Escribe el nombre de cualquier jugador y haz clic en Cargar para inspeccionar y editar Inventario, Banco y Equipo.'
      );
      body.appendChild(em);
      return;
    }

    const selfLower = (this.cb.getSelfUsername?.() ?? '').toLowerCase();
    const isSelf = !selfLower || st.username.toLowerCase() === selfLower;
    const invCount = st.inventory.filter(Boolean).length;
    const equipCount = Object.values(st.equipment ?? {}).filter(Boolean).length;

    // Whois + Summary Card
    const whoisSec = document.createElement('div');
    whoisSec.className = 'osrs-admin-section osrs-adm-whois-card';
    const badges: string[] = [];
    badges.push(
      st.online
        ? `<span class="osrs-adm-pill ok">${escapeHtml(L('ONLINE', 'ONLINE', 'EN LÍNEA'))}</span>`
        : `<span class="osrs-adm-pill">${escapeHtml(L('OFFLINE', 'OFFLINE', 'DESCONECTADO'))}</span>`
    );
    if (st.isAdmin) badges.push(`<span class="osrs-adm-pill gold">ADMIN</span>`);
    if (st.godMode) badges.push(`<span class="osrs-adm-pill gold">GOD</span>`);
    if (st.spectator) badges.push(`<span class="osrs-adm-pill cyan">SPEC</span>`);
    if (st.frozen) badges.push(`<span class="osrs-adm-pill cyan">${escapeHtml(L('FROZEN', 'CONGELADO', 'CONGELADO'))}</span>`);
    if (st.jailed) badges.push(`<span class="osrs-adm-pill warn">${escapeHtml(L('JAILED', 'PRESO', 'ENCARCELADO'))}</span>`);
    if (st.banned) badges.push(`<span class="osrs-adm-pill danger">${escapeHtml(L('BANNED', 'BANIDO', 'BANEADO'))}</span>`);
    if (st.mutedUntil > Date.now()) badges.push(`<span class="osrs-adm-pill warn">${escapeHtml(L('MUTED', 'MUTADO', 'SILENCIADO'))}</span>`);

    const qDone = st.questsCompleted ?? Object.values(st.quests ?? {}).filter((v) => v > 0).length;
    const qTot = st.totalQuests ?? QUESTS.length;

    const whoisTop = document.createElement('div');
    whoisTop.className = 'osrs-adm-whois-hdr';
    whoisTop.innerHTML =
      `<div class="osrs-inline-icon-lbl">` +
      `${st.isAdmin ? renderHudIcon('crown', 13, 'osrs-hud-svg') : renderHudIcon('account', 13, 'osrs-hud-svg')}` +
      `<strong style="color:#FFD848;font-size:12px">${escapeHtml(st.username)}</strong>` +
      `<span style="color:#C9B992;font-size:10px">#${st.accountId}</span>` +
      `</div>` +
      `<div class="osrs-admin-hdr-pills">${badges.join('')}</div>`;
    whoisSec.appendChild(whoisTop);

    const metaRow = document.createElement('div');
    metaRow.className = 'osrs-adm-summary-chips';
    metaRow.innerHTML =
      `<span>${escapeHtml(L('Cmb', 'Cmb', 'Cmb'))} <strong>${st.combatLevel}</strong> · ${escapeHtml(L('Total', 'Total', 'Total'))} <strong>${st.totalLevel}</strong></span>` +
      `<span>${escapeHtml(st.zone || 'Gielinor')} (${Math.floor(st.x)}, ${Math.floor(st.z)}, P${st.plane})</span>` +
      `<span>${escapeHtml(L('Inv', 'Mochila', 'Inv'))}: <strong>${invCount}/28</strong></span>` +
      `<span>${escapeHtml(L('Bank', 'Banco', 'Banco'))}: <strong>${st.bank.length}</strong></span>` +
      `<span>${escapeHtml(L('Equip', 'Equip', 'Equipo'))}: <strong>${equipCount}/11</strong></span>` +
      `<span style="color:#FFD848">GP: <strong>${formatGp(st.coinsTotal)}</strong></span>` +
      `<span>${escapeHtml(L('Quests', 'Missões', 'Misiones'))}: <strong>${qDone}/${qTot}</strong></span>` +
      (st.twoFactorEnabled !== undefined
        ? `<span>2FA: <strong>${st.twoFactorEnabled ? L('ON', 'Ativo', 'Activo') : L('OFF', 'Inativo', 'Inactivo')}</strong></span>`
        : '');
    whoisSec.appendChild(metaRow);

    // /eco Quick GP Bar + Clone Loadout
    const ecoRow = document.createElement('div');
    ecoRow.className = 'osrs-admin-inline-form';
    ecoRow.style.marginTop = '5px';

    const ecoInput = document.createElement('input');
    ecoInput.type = 'number';
    ecoInput.min = '1';
    ecoInput.max = '2000000000';
    ecoInput.className = 'osrs-input';
    ecoInput.style.width = '106px';
    ecoInput.value = `${this.vaultEcoQty}`;
    ecoInput.addEventListener('input', () => {
      this.vaultEcoQty = Math.max(1, Math.min(2_000_000_000, Math.floor(Number(ecoInput.value) || 1)));
    });

    const mkEcoBtn = (lbl: string, mode: 'give' | 'take' | 'set', qtyOverride?: number, cls = '') => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `osrs-stone-btn ${cls}`;
      b.style.fontSize = '10px';
      b.textContent = lbl;
      b.disabled = this.busy;
      b.addEventListener('click', () => {
        void this.runAction(
          { action: 'eco_gp', target: st.username, value: mode, qty: qtyOverride ?? this.vaultEcoQty },
          { refreshVault: true }
        );
      });
      return b;
    };

    ecoRow.append(
      mkEcoBtn('+1M GP', 'give', 1_000_000, 'green'),
      mkEcoBtn('+10M GP', 'give', 10_000_000, 'green'),
      ecoInput,
      mkEcoBtn(L('Give GP', 'Dar GP', 'Dar GP'), 'give'),
      mkEcoBtn(L('Take GP', 'Tirar GP', 'Quitar GP'), 'take'),
      mkEcoBtn(L('Set GP', 'Definir GP', 'Fijar GP'), 'set')
    );

    if (!isSelf) {
      const cloneBtn = document.createElement('button');
      cloneBtn.type = 'button';
      cloneBtn.className = 'osrs-stone-btn osrs-btn-with-icon osrs-admin-panel-btn';
      cloneBtn.style.fontSize = '10px';
      cloneBtn.innerHTML = `${renderHudIcon('equipStats', 11, 'osrs-hud-svg')}<span>${escapeHtml(
        L('Clone Loadout', 'Clonar Kit', 'Clonar Equipo')
      )}</span>`;
      cloneBtn.disabled = this.busy;
      cloneBtn.addEventListener('click', () => {
        void this.runAction({ action: 'clone_inv', target: st.username });
      });
      ecoRow.appendChild(cloneBtn);
    }
    whoisSec.appendChild(ecoRow);
    body.appendChild(whoisSec);

    // Quick "Inject Item into This Player" Bar right inside Vault!
    const injectSec = document.createElement('div');
    injectSec.className = 'osrs-admin-section';
    const injHdr = document.createElement('div');
    injHdr.className = 'osrs-settings-title osrs-inline-icon-lbl';
    injHdr.innerHTML = `${renderHudIcon('lootBag', 12, 'osrs-hud-svg')}<span>${escapeHtml(
      L(`Inject Item -> ${st.username}`, `Injetar Item -> ${st.username}`, `Inyectar Objeto -> ${st.username}`)
    )}</span>`;
    injectSec.appendChild(injHdr);

    const injRow = document.createElement('div');
    injRow.className = 'osrs-admin-inline-form';

    const injSearch = document.createElement('input');
    injSearch.className = 'osrs-input';
    injSearch.style.width = '130px';
    injSearch.placeholder = L('Search item...', 'Buscar item...', 'Buscar objeto...');
    injSearch.value = this.vaultInjectQuery;

    const injSelect = document.createElement('select');
    injSelect.className = 'osrs-input';
    injSelect.style.flex = '1';
    injSelect.style.minWidth = '130px';

    const populateInjSelect = () => {
      const q = this.vaultInjectQuery.trim().toLowerCase();
      const matches = ALL_ITEMS.filter(
        (it) => !q || it.name.toLowerCase().includes(q) || it.id.toLowerCase().includes(q)
      ).slice(0, 60);
      injSelect.innerHTML = '';
      if (matches.length === 0) {
        const opt = document.createElement('option');
        opt.value = '';
        opt.textContent = L('No match', 'Sem resultado', 'Sin resultados');
        injSelect.appendChild(opt);
      } else {
        if (!matches.some((m) => m.id === this.vaultInjectItemId)) {
          this.vaultInjectItemId = matches[0].id;
        }
        for (const it of matches) {
          const opt = document.createElement('option');
          opt.value = it.id;
          opt.textContent = `${it.name} (${it.id})`;
          if (it.id === this.vaultInjectItemId) opt.selected = true;
          injSelect.appendChild(opt);
        }
      }
    };
    populateInjSelect();
    injSearch.addEventListener('input', () => {
      this.vaultInjectQuery = injSearch.value;
      populateInjSelect();
    });
    injSelect.addEventListener('change', () => {
      this.vaultInjectItemId = injSelect.value;
    });

    const injQty = document.createElement('input');
    injQty.type = 'number';
    injQty.min = '1';
    injQty.max = '2000000000';
    injQty.className = 'osrs-input';
    injQty.style.width = '78px';
    injQty.value = `${this.vaultInjectQty}`;
    injQty.addEventListener('input', () => {
      this.vaultInjectQty = Math.max(1, Math.min(2_000_000_000, Math.floor(Number(injQty.value) || 1)));
    });

    const injInvBtn = document.createElement('button');
    injInvBtn.type = 'button';
    injInvBtn.className = 'osrs-stone-btn green';
    injInvBtn.textContent = L('+ Target Inv', '+ Mochila', '+ Inv');
    injInvBtn.disabled = this.busy;
    injInvBtn.addEventListener('click', () => {
      if (!this.vaultInjectItemId) return;
      void this.runAction(
        { action: 'give', target: st.username, value: this.vaultInjectItemId, qty: this.vaultInjectQty },
        { refreshVault: true }
      );
    });

    const injBankBtn = document.createElement('button');
    injBankBtn.type = 'button';
    injBankBtn.className = 'osrs-stone-btn osrs-admin-panel-btn';
    injBankBtn.textContent = L('+ Target Bank', '+ Banco', '+ Banco');
    injBankBtn.disabled = this.busy;
    injBankBtn.addEventListener('click', () => {
      if (!this.vaultInjectItemId) return;
      void this.runAction(
        { action: 'give_bank', target: st.username, value: this.vaultInjectItemId, qty: this.vaultInjectQty },
        { refreshVault: true }
      );
    });

    injRow.append(injSearch, injSelect, injQty, injInvBtn, injBankBtn);
    injectSec.appendChild(injRow);
    body.appendChild(injectSec);

    // Sub-tabs (Inventory | Bank | Equipment) + Search filter + Visual Sprite Grid
    const gridSec = document.createElement('div');
    gridSec.className = 'osrs-admin-section';

    const subBar = document.createElement('div');
    subBar.className = 'osrs-admin-inline-form';
    subBar.style.marginBottom = '6px';

    for (const [subId, subLbl] of [
      ['inventory', `${L('Inventory', 'Mochila', 'Inventario')} (${invCount}/28)`],
      ['bank', `${L('Bank', 'Banco', 'Banco')} (${st.bank.length})`],
      ['equipment', `${L('Equipment', 'Equipamento', 'Equipo')} (${equipCount}/11)`],
    ] as const) {
      const sb = document.createElement('button');
      sb.type = 'button';
      sb.dataset.vaultSub = subId;
      sb.className = `osrs-stone-btn${this.vaultSubTab === subId ? ' active' : ''}`;
      sb.textContent = subLbl;
      sb.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.vaultSubTab = subId;
        this.render();
      });
      subBar.appendChild(sb);
    }

    const filterInput = document.createElement('input');
    filterInput.className = 'osrs-input';
    filterInput.style.flex = '1';
    filterInput.style.minWidth = '110px';
    filterInput.placeholder = L('Filter items...', 'Filtrar itens...', 'Filtrar objetos...');
    filterInput.value = this.vaultFilter;
    filterInput.addEventListener('input', () => {
      this.vaultFilter = filterInput.value;
      renderGrid();
    });
    subBar.appendChild(filterInput);
    gridSec.appendChild(subBar);

    const gridWrap = document.createElement('div');
    gridWrap.className = 'osrs-adm-vault-grid';
    gridSec.appendChild(gridWrap);

    const renderGrid = () => {
      gridWrap.innerHTML = '';
      const q = this.vaultFilter.trim().toLowerCase();

      const mkItemCard = (opts: {
        itemId: string;
        qty: number;
        slotTag: string;
        onMinusOne?: () => void;
        onEditQty?: () => void;
        onDelete: () => void;
      }) => {
        const def = getItem(opts.itemId);
        const name = def?.name ?? opts.itemId;
        if (q && !name.toLowerCase().includes(q) && !opts.itemId.toLowerCase().includes(q)) return null;

        const card = document.createElement('div');
        card.className = 'osrs-adm-item-card';

        const iconWell = document.createElement('div');
        iconWell.className = 'osrs-adm-item-well';
        const img = document.createElement('img');
        img.className = 'osrs-crisp';
        img.src = spriteAtlas.getItemIconUrl(opts.itemId, { qty: opts.qty });
        img.width = 36;
        img.height = 32;
        img.alt = name;
        iconWell.appendChild(img);

        const badge = formatOsrsStack(opts.qty, opts.qty > 1);
        if (badge) {
          const qtyEl = document.createElement('span');
          qtyEl.className = 'osrs-stack-qty';
          qtyEl.style.color = badge.color;
          qtyEl.textContent = badge.text;
          iconWell.appendChild(qtyEl);
        }

        const info = document.createElement('div');
        info.className = 'osrs-adm-item-info';
        info.innerHTML =
          `<div class="osrs-adm-item-name" title="${escapeHtml(name)}">${escapeHtml(name)}</div>` +
          `<div class="osrs-adm-item-meta">${escapeHtml(opts.slotTag)} · x${formatNumber(opts.qty)}</div>`;

        const btns = document.createElement('div');
        btns.className = 'osrs-adm-item-btns';

        if (opts.onMinusOne && opts.qty > 1) {
          const m1 = document.createElement('button');
          m1.type = 'button';
          m1.className = 'osrs-stone-btn osrs-adm-mini-btn';
          m1.textContent = '-1';
          m1.title = L('Remove 1', 'Remover 1', 'Quitar 1');
          m1.disabled = this.busy;
          m1.addEventListener('click', opts.onMinusOne);
          btns.appendChild(m1);
        }
        if (opts.onEditQty) {
          const ed = document.createElement('button');
          ed.type = 'button';
          ed.className = 'osrs-stone-btn osrs-adm-mini-btn';
          ed.textContent = L('Qty', 'Qtd', 'Cant');
          ed.title = L('Set exact quantity', 'Definir quantidade exata', 'Fijar cantidad exacta');
          ed.disabled = this.busy;
          ed.addEventListener('click', opts.onEditQty);
          btns.appendChild(ed);
        }

        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'osrs-stone-btn red osrs-adm-mini-btn osrs-icon-only-btn';
        del.title = L('Delete stack', 'Apagar item', 'Eliminar objeto');
        del.setAttribute('aria-label', del.title);
        del.innerHTML = renderHudIcon('trash', 11, 'osrs-hud-svg');
        del.disabled = this.busy;
        del.addEventListener('click', opts.onDelete);
        btns.appendChild(del);

        card.append(iconWell, info, btns);
        return card;
      };

      let count = 0;
      if (this.vaultSubTab === 'inventory') {
        for (let slot = 0; slot < st.inventory.length; slot++) {
          const it = st.inventory[slot];
          if (!it || it.qty <= 0) continue;
          const card = mkItemCard({
            itemId: it.itemId,
            qty: it.qty,
            slotTag: `#${slot}`,
            onMinusOne: () => {
              void this.runAction(
                { action: 'delete_inv_slot', target: st.username, value: String(slot), qty: 1 },
                { refreshVault: true }
              );
            },
            onEditQty: () => {
              const raw = window.prompt(
                L(`New quantity for slot #${slot} (0 = delete):`, `Nova quantidade para slot #${slot} (0 = apagar):`, `Nueva cantidad para ranura #${slot} (0 = eliminar):`),
                String(it.qty)
              );
              if (raw === null) return;
              const n = Math.max(0, Math.min(2_000_000_000, Math.floor(Number(raw))));
              if (!Number.isFinite(n)) return;
              void this.runAction(
                { action: 'set_inv_qty', target: st.username, value: String(slot), qty: n },
                { refreshVault: true }
              );
            },
            onDelete: () => {
              void this.runAction(
                { action: 'delete_inv_slot', target: st.username, value: String(slot) },
                { refreshVault: true }
              );
            },
          });
          if (card) {
            gridWrap.appendChild(card);
            count++;
          }
        }
      } else if (this.vaultSubTab === 'bank') {
        for (const it of st.bank) {
          if (!it || it.qty <= 0) continue;
          const card = mkItemCard({
            itemId: it.itemId,
            qty: it.qty,
            slotTag: `T${it.tab ?? 0}`,
            onMinusOne: () => {
              void this.runAction(
                { action: 'delete_bank_item', target: st.username, value: it.itemId, qty: 1 },
                { refreshVault: true }
              );
            },
            onEditQty: () => {
              const raw = window.prompt(
                L(`New bank quantity for ${it.itemId} (0 = delete):`, `Nova quantidade no banco para ${it.itemId} (0 = apagar):`, `Nueva cantidad en banco para ${it.itemId} (0 = eliminar):`),
                String(it.qty)
              );
              if (raw === null) return;
              const n = Math.max(0, Math.min(2_000_000_000, Math.floor(Number(raw))));
              if (!Number.isFinite(n)) return;
              void this.runAction(
                { action: 'set_bank_qty', target: st.username, value: it.itemId, qty: n },
                { refreshVault: true }
              );
            },
            onDelete: () => {
              void this.runAction(
                { action: 'delete_bank_item', target: st.username, value: it.itemId },
                { refreshVault: true }
              );
            },
          });
          if (card) {
            gridWrap.appendChild(card);
            count++;
          }
        }
      } else {
        for (const slotKey of EQUIP_SLOT_ORDER) {
          const it = st.equipment?.[slotKey];
          if (!it || it.qty <= 0) continue;
          const card = mkItemCard({
            itemId: it.itemId,
            qty: it.qty,
            slotTag: slotKey,
            onDelete: () => {
              void this.runAction(
                { action: 'delete_equip_slot', target: st.username, value: slotKey },
                { refreshVault: true }
              );
            },
          });
          if (card) {
            gridWrap.appendChild(card);
            count++;
          }
        }
      }

      if (count === 0) {
        const emp = document.createElement('div');
        emp.className = 'osrs-p11 osrs-shadow';
        emp.style.gridColumn = '1 / -1';
        emp.style.padding = '12px';
        emp.style.textAlign = 'center';
        emp.style.color = '#B8A888';
        emp.textContent = L('No items found in this storage.', 'Nenhum item encontrado aqui.', 'No se encontraron objetos aquí.');
        gridWrap.appendChild(emp);
      }
    };
    renderGrid();
    body.appendChild(gridSec);

    // Safe Danger Zone Wipe Bar (2-click Confirm!)
    const dangerSec = document.createElement('div');
    dangerSec.className = 'osrs-admin-section osrs-adm-danger-zone';
    dangerSec.innerHTML = `<div class="osrs-settings-title osrs-inline-icon-lbl" style="color:#FF7868">${renderHudIcon('warning', 12, 'osrs-hud-svg')}<span>${escapeHtml(
      L(`Danger Zone — Wipe Storage (${st.username})`, `Zona de Perigo — Limpar (${st.username})`, `Zona de Peligro — Borrar (${st.username})`)
    )}</span></div>`;

    const dangerRow = document.createElement('div');
    dangerRow.className = 'osrs-admin-btn-grid';
    const mkConfirmWipe = (key: string, lbl: string, onConfirmed: () => Promise<void>) => {
      const armed = this.confirmKey === key;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `osrs-stone-btn osrs-btn-with-icon ${armed ? 'red active' : 'red'}`;
      b.innerHTML = `${renderHudIcon('trash', 11, 'osrs-hud-svg')}<span>${escapeHtml(
        armed ? L('Confirm?', 'Confirmar?', '¿Confirmar?') : lbl
      )}</span>`;
      b.disabled = this.busy;
      b.addEventListener('click', () => {
        if (!armed) {
          this.cb.onSfx?.('ui_click');
          this.confirmKey = key;
          this.render();
          return;
        }
        void onConfirmed();
      });
      return b;
    };

    dangerRow.append(
      mkConfirmWipe(`wipe_inv:${st.username}`, L('Clear Inventory', 'Limpar Mochila', 'Vaciar Inv.'), async () => {
        await this.runAction({ action: 'clear_inv', target: st.username }, { refreshVault: true });
      }),
      mkConfirmWipe(`wipe_bank:${st.username}`, L('Clear Bank', 'Limpar Banco', 'Vaciar Banco'), async () => {
        await this.runAction({ action: 'clear_bank', target: st.username }, { refreshVault: true });
      }),
      mkConfirmWipe(`wipe_equip:${st.username}`, L('Clear Equipment', 'Limpar Equip.', 'Vaciar Equipo'), async () => {
        await this.runAction({ action: 'clear_equip', target: st.username }, { refreshVault: true });
      }),
      mkConfirmWipe(`wipe_all:${st.username}`, L('Wipe All 3', 'Limpar Tudo', 'Borrar Todo'), async () => {
        await this.runAction({ action: 'clear_inv', target: st.username });
        await this.runAction({ action: 'clear_bank', target: st.username });
        await this.runAction({ action: 'clear_equip', target: st.username }, { refreshVault: true });
      })
    );
    dangerSec.appendChild(dangerRow);
    body.appendChild(dangerSec);
  }

  // =========================================================================
  // TAB 2: POWER & ITEMS (SWITCHES + LOADOUT KITS + 854 ITEMS + 23 SKILLS + 25 QUESTS)
  // =========================================================================
  private renderPowerTab(body: HTMLDivElement): void {
    // 1. Power Switches Grid
    const pSec = document.createElement('div');
    pSec.className = 'osrs-admin-section';
    pSec.innerHTML = `<div class="osrs-settings-title osrs-inline-icon-lbl">${renderHudIcon('specialAttack', 12, 'osrs-hud-svg')}<span>${escapeHtml(
      L('Admin Power Switches', 'Controles Rápidos Admin', 'Poderes Rápidos Admin')
    )}</span></div>`;

    const pGrid = document.createElement('div');
    pGrid.className = 'osrs-adm-power-grid';

    const mkPowerBtn = (icon: HudIconName, label: string, cls: string, onClick: () => void, dataAttr?: string) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `osrs-stone-btn osrs-btn-with-icon ${cls}`;
      if (dataAttr) b.dataset[dataAttr] = 'true';
      b.innerHTML = `${renderHudIcon(icon, 13, 'osrs-hud-svg')}<span class="osrs-btn-lbl">${escapeHtml(label)}</span>`;
      b.disabled = this.busy;
      b.addEventListener('click', onClick);
      return b;
    };

    const resetSkKey = 'power_reset_skills';
    const resetSkArmed = this.confirmKey === resetSkKey;

    pGrid.append(
      mkPowerBtn('priceCheck', L('Open Bank', 'Abrir Banco', 'Abrir Banco'), 'osrs-admin-panel-btn', () => {
        void this.runAction({ action: 'open_bank' }, { closeAfter: true });
      }),
      mkPowerBtn('heart', L('Heal Full', 'Curar Tudo', 'Curar Todo'), 'green', () => {
        void this.runAction({ action: 'heal' }, { refreshOverview: true });
      }),
      mkPowerBtn('shield', L('God Mode', 'Modo Deus', 'Modo Dios'), '', () => {
        void this.runAction({ action: 'god' }, { refreshOverview: true });
      }),
      mkPowerBtn(
        this.spectatorActive ? 'landDown' : 'eyeOff',
        this.spectatorActive ? L('Exit Spectator', 'Sair Espectador', 'Salir Espectador') : L('Spectator Fly', 'Voo Espectador', 'Vuelo Espectador'),
        this.spectatorActive ? 'active green' : 'osrs-admin-panel-btn',
        () => {
          this.cb.onSfx?.('ui_click');
          if (this.spectatorToggleHandler) {
            this.spectatorToggleHandler();
            this.statusMsg = `${t('admin.spectatorToggle')} — ${t('spectator.controlsHint')}`;
            this.statusKind = 'ok';
            this.render();
          }
        },
        'adminSpectatorBtn'
      ),
      mkPowerBtn('crown', L('Max 99 All', 'Max 99 Tudo', 'Máx 99 Todo'), '', () => {
        void this.runAction({ action: 'max' }, { refreshOverview: true });
      }),
      mkPowerBtn(
        'reset',
        resetSkArmed ? L('Confirm Reset?', 'Confirmar Reset?', '¿Confirmar Reset?') : L('Reset Skills', 'Zerar Habilidades', 'Reiniciar Hab.'),
        'red',
        () => {
          if (!resetSkArmed) {
            this.confirmKey = resetSkKey;
            this.render();
            return;
          }
          void this.runAction({ action: 'reset_skills' }, { refreshOverview: true });
        }
      ),
      mkPowerBtn('wings', L('Skip Tutorial', 'Pular Tutorial', 'Saltar Tutorial'), '', () => {
        void this.runAction({ action: 'skip_tutorial' }, { refreshOverview: true });
      }),
      mkPowerBtn('trash', L('Clear Temp NPCs', 'Limpar NPCs Temp', 'Borrar NPCs Temp'), '', () => {
        void this.runAction({ action: 'clear_temp_npcs' }, { refreshOverview: true });
      })
    );
    pSec.appendChild(pGrid);
    body.appendChild(pSec);

    // 2. 1-Click Loadout Kits
    const kitSec = document.createElement('div');
    kitSec.className = 'osrs-admin-section';
    kitSec.innerHTML = `<div class="osrs-settings-title osrs-inline-icon-lbl">${renderHudIcon('equipStats', 12, 'osrs-hud-svg')}<span>${escapeHtml(
      L('1-Click Admin Loadout Kits', 'Kits Prontos (1 Clique)', 'Kits Listos (1 Clic)')
    )}</span></div>`;
    const kitRow = document.createElement('div');
    kitRow.className = 'osrs-admin-btn-grid';
    for (const [kitId, kitLabel, kitIcon] of [
      ['max_gear', L('Max Gear', 'Equip. Máximo', 'Equipo Máximo'), 'swordAggressive' as HudIconName],
      ['all_runes', L('100k All Runes', '100k Runas', '100k Runas'), 'magicCast' as HudIconName],
      ['skiller_tools', L('Skiller Tools', 'Ferramentas', 'Herramientas'), 'pickaxeOre' as HudIconName],
      ['boss_food', L('Boss Food', 'Comida Chefe', 'Comida Jefe'), 'heart' as HudIconName],
      ['coins_10m', '+10M GP', 'priceCheck' as HudIconName],
    ] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'osrs-stone-btn osrs-btn-with-icon';
      b.innerHTML = `${renderHudIcon(kitIcon, 12, 'osrs-hud-svg')}<span>${escapeHtml(kitLabel)}</span>`;
      b.disabled = this.busy;
      b.addEventListener('click', () => {
        void this.runAction({ action: 'give_kit', value: kitId, target: this.itemTarget.trim() || undefined });
      });
      kitRow.appendChild(b);
    }
    kitSec.appendChild(kitRow);
    body.appendChild(kitSec);

    // 3. 854-Item Spawner ([+ Inv] & [+ Bank] per row!)
    const itemSec = document.createElement('div');
    itemSec.className = 'osrs-admin-section';
    itemSec.innerHTML = `<div class="osrs-settings-title osrs-inline-icon-lbl">${renderHudIcon('lootBag', 12, 'osrs-hud-svg')}<span>${escapeHtml(
      L(`Item Spawner (${ALL_ITEMS.length} Items)`, `Criar Itens (${ALL_ITEMS.length})`, `Generador de Objetos (${ALL_ITEMS.length})`)
    )}</span></div>`;

    const ctrlRow = document.createElement('div');
    ctrlRow.className = 'osrs-admin-inline-form';

    const tgtIn = document.createElement('input');
    tgtIn.className = 'osrs-input';
    tgtIn.style.width = '115px';
    tgtIn.placeholder = L('Target (blank=self)', 'Alvo (vazio=você)', 'Destino (vacío=tú)');
    tgtIn.value = this.itemTarget;
    tgtIn.addEventListener('input', () => {
      this.itemTarget = tgtIn.value;
    });

    const srchIn = document.createElement('input');
    srchIn.className = 'osrs-input';
    srchIn.style.flex = '1';
    srchIn.style.minWidth = '120px';
    srchIn.placeholder = L('Search item name or ID...', 'Buscar item por nome ou ID...', 'Buscar objeto por nombre o ID...');
    srchIn.value = this.itemSearch;

    const qtyIn = document.createElement('input');
    qtyIn.type = 'number';
    qtyIn.min = '1';
    qtyIn.max = '2000000000';
    qtyIn.className = 'osrs-input';
    qtyIn.style.width = '78px';
    qtyIn.value = `${this.itemQty}`;
    qtyIn.addEventListener('input', () => {
      this.itemQty = Math.max(1, Math.min(2_000_000_000, Math.floor(Number(qtyIn.value) || 1)));
    });
    ctrlRow.append(tgtIn, srchIn, qtyIn);
    itemSec.appendChild(ctrlRow);

    const qtyChips = document.createElement('div');
    qtyChips.className = 'osrs-adm-chip-row';
    for (const [qVal, qLbl] of [
      [1, '1'],
      [10, '10'],
      [100, '100'],
      [1000, '1k'],
      [100000, '100k'],
      [10000000, '10M'],
    ] as const) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `osrs-stone-btn${this.itemQty === qVal ? ' active' : ''}`;
      chip.style.fontSize = '9.5px';
      chip.style.padding = '1px 6px';
      chip.textContent = qLbl;
      chip.addEventListener('click', () => {
        this.itemQty = qVal;
        qtyIn.value = `${qVal}`;
        qtyChips.querySelectorAll('button').forEach((b) => b.classList.remove('active'));
        chip.classList.add('active');
      });
      qtyChips.appendChild(chip);
    }
    itemSec.appendChild(qtyChips);

    const itemList = document.createElement('div');
    itemList.className = 'osrs-admin-picker-list osrs-scroll';
    const renderItems = () => {
      itemList.innerHTML = '';
      const q = this.itemSearch.trim().toLowerCase();
      const matches = ALL_ITEMS.filter(
        (it) => !q || it.name.toLowerCase().includes(q) || it.id.toLowerCase().includes(q)
      ).slice(0, 32);
      for (const it of matches) {
        const row = document.createElement('div');
        row.className = 'osrs-admin-picker-row';
        const img = document.createElement('img');
        img.className = 'osrs-crisp';
        img.width = 24;
        img.height = 22;
        img.src = spriteAtlas.getItemIconUrl(it.id);
        const lbl = document.createElement('span');
        lbl.className = 'osrs-admin-picker-name';
        lbl.innerHTML = `<strong>${escapeHtml(it.name)}</strong> <span style="color:#9E8D6D">(${escapeHtml(it.id)})</span>`;

        const invBtn = document.createElement('button');
        invBtn.type = 'button';
        invBtn.className = 'osrs-stone-btn green';
        invBtn.textContent = L('+ Inv', '+ Inv', '+ Inv');
        invBtn.disabled = this.busy;
        invBtn.addEventListener('click', () => {
          void this.runAction({
            action: 'give',
            target: this.itemTarget.trim() || undefined,
            value: it.id,
            qty: this.itemQty,
          });
        });

        const bankBtn = document.createElement('button');
        bankBtn.type = 'button';
        bankBtn.className = 'osrs-stone-btn osrs-admin-panel-btn';
        bankBtn.textContent = L('+ Bank', '+ Banco', '+ Banco');
        bankBtn.disabled = this.busy;
        bankBtn.addEventListener('click', () => {
          void this.runAction({
            action: 'give_bank',
            target: this.itemTarget.trim() || undefined,
            value: it.id,
            qty: this.itemQty,
          });
        });

        row.append(img, lbl, invBtn, bankBtn);
        itemList.appendChild(row);
      }
    };
    srchIn.addEventListener('input', () => {
      this.itemSearch = srchIn.value;
      renderItems();
    });
    renderItems();
    itemSec.appendChild(itemList);
    body.appendChild(itemSec);

    // 4. Interactive 23-Skill Grid + Set Level
    const skSec = document.createElement('div');
    skSec.className = 'osrs-admin-section';
    skSec.innerHTML = `<div class="osrs-settings-title osrs-inline-icon-lbl">${renderHudIcon('calc', 12, 'osrs-hud-svg')}<span>${escapeHtml(
      L('Set Skill Level (1–99)', 'Definir Nível de Perícia (1–99)', 'Fijar Nivel de Habilidad (1–99)')
    )}</span></div>`;

    const skGrid = document.createElement('div');
    skGrid.className = 'osrs-adm-skill-grid';
    for (const sid of SKILL_IDS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `osrs-stone-btn osrs-adm-skill-btn${this.selectedSkill === sid ? ' active' : ''}`;
      b.title = tSkill(sid) || SKILL_META[sid].name;
      b.innerHTML = renderSkillIcon(sid, 18, 'osrs-hud-svg');
      b.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.selectedSkill = sid;
        this.render();
      });
      skGrid.appendChild(b);
    }
    skSec.appendChild(skGrid);

    const skRow = document.createElement('div');
    skRow.className = 'osrs-admin-inline-form';
    skRow.style.marginTop = '5px';

    const skLbl = document.createElement('span');
    skLbl.className = 'osrs-p11 osrs-shadow';
    skLbl.style.color = '#FFD848';
    skLbl.style.fontWeight = '700';
    skLbl.textContent = tSkill(this.selectedSkill) || SKILL_META[this.selectedSkill].name;

    const skTgt = document.createElement('input');
    skTgt.className = 'osrs-input';
    skTgt.style.flex = '1';
    skTgt.placeholder = L('Target (blank=self)', 'Alvo (vazio=você)', 'Destino (vacío=tú)');
    skTgt.value = this.skillTargetUser;
    skTgt.addEventListener('input', () => {
      this.skillTargetUser = skTgt.value;
    });

    const skLvl = document.createElement('input');
    skLvl.type = 'number';
    skLvl.min = '1';
    skLvl.max = '99';
    skLvl.className = 'osrs-input';
    skLvl.style.width = '56px';
    skLvl.value = `${this.skillTargetLevel}`;
    skLvl.addEventListener('input', () => {
      this.skillTargetLevel = Math.max(1, Math.min(99, Math.floor(Number(skLvl.value) || 1)));
    });

    const skGo = document.createElement('button');
    skGo.type = 'button';
    skGo.className = 'osrs-stone-btn green';
    skGo.textContent = L('Set Level', 'Definir Nível', 'Fijar Nivel');
    skGo.disabled = this.busy;
    skGo.addEventListener('click', () => {
      void this.runAction({
        action: 'setlevel',
        target: this.skillTargetUser.trim() || undefined,
        value: this.selectedSkill,
        qty: this.skillTargetLevel,
      });
    });

    skRow.append(skLbl, skTgt, skLvl, skGo);
    skSec.appendChild(skRow);
    body.appendChild(skSec);

    // 5. Quest Control (Complete / Reset / Complete All 25)
    const qSec = document.createElement('div');
    qSec.className = 'osrs-admin-section';
    qSec.innerHTML = `<div class="osrs-settings-title osrs-inline-icon-lbl">${renderHudIcon('questStar', 12, 'osrs-hud-svg')}<span>${escapeHtml(
      L(`Quest Control (${QUESTS.length} Quests)`, `Controle de Missões (${QUESTS.length})`, `Control de Misiones (${QUESTS.length})`)
    )}</span></div>`;

    const qRow = document.createElement('div');
    qRow.className = 'osrs-admin-inline-form';

    const qTgt = document.createElement('input');
    qTgt.className = 'osrs-input';
    qTgt.style.width = '106px';
    qTgt.placeholder = L('Target (self)', 'Alvo (você)', 'Jugador (tú)');
    qTgt.value = this.questTargetUser;
    qTgt.addEventListener('input', () => {
      this.questTargetUser = qTgt.value;
    });

    const qSel = document.createElement('select');
    qSel.className = 'osrs-input';
    qSel.style.flex = '1';
    for (const q of QUESTS) {
      const opt = document.createElement('option');
      opt.value = q.id;
      opt.textContent = tQuest(q.id)?.name ?? q.name;
      if (q.id === this.selectedQuestId) opt.selected = true;
      qSel.appendChild(opt);
    }
    qSel.addEventListener('change', () => {
      this.selectedQuestId = qSel.value as typeof this.selectedQuestId;
    });

    const qCompBtn = document.createElement('button');
    qCompBtn.type = 'button';
    qCompBtn.className = 'osrs-stone-btn green';
    qCompBtn.textContent = L('Complete', 'Concluir', 'Completar');
    qCompBtn.disabled = this.busy;
    qCompBtn.addEventListener('click', () => {
      void this.runAction({
        action: 'complete_quest',
        target: this.questTargetUser.trim() || undefined,
        value: this.selectedQuestId,
      });
    });

    const qResetBtn = document.createElement('button');
    qResetBtn.type = 'button';
    qResetBtn.className = 'osrs-stone-btn';
    qResetBtn.textContent = L('Reset', 'Resetar', 'Reiniciar');
    qResetBtn.disabled = this.busy;
    qResetBtn.addEventListener('click', () => {
      void this.runAction({
        action: 'reset_quest',
        target: this.questTargetUser.trim() || undefined,
        value: this.selectedQuestId,
      });
    });

    const qAllBtn = document.createElement('button');
    qAllBtn.type = 'button';
    qAllBtn.className = 'osrs-stone-btn osrs-admin-panel-btn';
    qAllBtn.textContent = L(`Complete All ${QUESTS.length}`, `Concluir Todas (${QUESTS.length})`, `Completar Todas (${QUESTS.length})`);
    qAllBtn.disabled = this.busy;
    qAllBtn.addEventListener('click', () => {
      void this.runAction({
        action: 'complete_quest',
        target: this.questTargetUser.trim() || undefined,
        value: 'all',
      });
    });

    qRow.append(qTgt, qSel, qCompBtn, qResetBtn, qAllBtn);
    qSec.appendChild(qRow);
    body.appendChild(qSec);
  }

  // =========================================================================
  // TAB 3: WORLD & EVENTS (TIMED BONUS EVENTS + SPIGOT EVENTS + TELEPORTS + NPCS)
  // =========================================================================
  private renderWorldEventsTab(body: HTMLDivElement): void {
    // 1. Timed Bonus Events Engine (2x XP / 2x Drops / 2x GP!)
    const evSec = document.createElement('div');
    evSec.className = 'osrs-admin-section osrs-adm-gold-card';
    evSec.innerHTML = `<div class="osrs-settings-title osrs-inline-icon-lbl">${renderHudIcon('questStar', 13, 'osrs-hud-svg')}<span>${escapeHtml(
      L('Timed Server Bonus Events (2x XP / Drops / GP)', 'Eventos de Bônus Cronometrados (XP / Drops / Ouro)', 'Eventos de Bonificación (XP / Botín / Oro)')
    )}</span></div>`;

    // Quick 1-click event presets
    const quickEvRow = document.createElement('div');
    quickEvRow.className = 'osrs-adm-chip-row';
    quickEvRow.style.marginBottom = '6px';
    const startTimedEvent = (cfg: {
      kind: 'xp_boost' | 'drop_rate' | 'gold_boost';
      multiplier: number;
      durationMinutes: number;
      skill?: SkillId | 'all';
      label: string;
    }) => {
      void this.runAction(
        {
          action: 'start_event',
          value: JSON.stringify(cfg),
          qty: cfg.durationMinutes,
        },
        { refreshOverview: true }
      );
    };
    for (const preset of [
      {
        lbl: L('2x XP (1h)', '2x XP (1h)', '2x XP (1h)'),
        cfg: { kind: 'xp_boost' as const, multiplier: 2, durationMinutes: 60, skill: 'all' as const, label: 'Double XP Hour' },
      },
      {
        lbl: L('2x Drops (1h)', '2x Drops (1h)', '2x Botín (1h)'),
        cfg: { kind: 'drop_rate' as const, multiplier: 2, durationMinutes: 60, label: 'Double Drops Hour' },
      },
      {
        lbl: L('2x GP (30m)', '2x Ouro (30m)', '2x Oro (30m)'),
        cfg: { kind: 'gold_boost' as const, multiplier: 2, durationMinutes: 30, label: 'Gold Rush 30m' },
      },
    ]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'osrs-stone-btn osrs-btn-with-icon green';
      b.style.fontSize = '10px';
      b.innerHTML = `${renderHudIcon('play', 10, 'osrs-hud-svg')}<span>${escapeHtml(preset.lbl)}</span>`;
      b.disabled = this.busy;
      b.addEventListener('click', () => startTimedEvent(preset.cfg));
      quickEvRow.appendChild(b);
    }
    evSec.appendChild(quickEvRow);

    // Custom Event Builder
    const bRow1 = document.createElement('div');
    bRow1.className = 'osrs-admin-inline-form';
    for (const [k, kLbl] of [
      ['xp_boost', L('XP Boost', 'Bônus XP', 'Bono XP')],
      ['drop_rate', L('Double Drops', 'Drops Raros', 'Botín Raro')],
      ['gold_boost', L('Gold Boost', 'Bônus Ouro', 'Bono Oro')],
    ] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `osrs-stone-btn${this.eventKind === k ? ' active' : ''}`;
      b.style.fontSize = '10px';
      b.textContent = kLbl;
      b.addEventListener('click', () => {
        this.eventKind = k;
        this.render();
      });
      bRow1.appendChild(b);
    }

    for (const mult of [1.5, 2, 3, 5, 10]) {
      const mb = document.createElement('button');
      mb.type = 'button';
      mb.className = `osrs-stone-btn${this.eventMultiplier === mult ? ' active' : ''}`;
      mb.style.fontSize = '10px';
      mb.style.padding = '2px 6px';
      mb.textContent = `${mult}x`;
      mb.addEventListener('click', () => {
        this.eventMultiplier = mult;
        this.render();
      });
      bRow1.appendChild(mb);
    }
    evSec.appendChild(bRow1);

    const bRow2 = document.createElement('div');
    bRow2.className = 'osrs-admin-inline-form';
    bRow2.style.marginTop = '4px';

    if (this.eventKind === 'xp_boost') {
      const skSel = document.createElement('select');
      skSel.className = 'osrs-input';
      skSel.style.width = '126px';
      const allOpt = document.createElement('option');
      allOpt.value = 'all';
      allOpt.textContent = L('All Skills', 'Todas', 'Todas');
      skSel.appendChild(allOpt);
      for (const sid of SKILL_IDS) {
        const o = document.createElement('option');
        o.value = sid;
        o.textContent = tSkill(sid) || SKILL_META[sid].name;
        if (this.eventSkill === sid) o.selected = true;
        skSel.appendChild(o);
      }
      skSel.addEventListener('change', () => {
        this.eventSkill = skSel.value as SkillId | 'all';
      });
      bRow2.appendChild(skSel);
    }

    for (const [mins, mLbl] of [
      [15, '15m'],
      [30, '30m'],
      [60, '1h'],
      [120, '2h'],
      [360, '6h'],
      [1440, '24h'],
    ] as const) {
      const db = document.createElement('button');
      db.type = 'button';
      db.className = `osrs-stone-btn${this.eventDurationMins === mins ? ' active' : ''}`;
      db.style.fontSize = '9.5px';
      db.style.padding = '2px 5px';
      db.textContent = mLbl;
      db.addEventListener('click', () => {
        this.eventDurationMins = mins;
        this.render();
      });
      bRow2.appendChild(db);
    }

    const customMin = document.createElement('input');
    customMin.type = 'number';
    customMin.min = '0';
    customMin.max = '43200';
    customMin.className = 'osrs-input';
    customMin.style.width = '64px';
    customMin.title = L('Minutes (0 = unlimited)', 'Minutos (0 = ilimitado)', 'Minutos (0 = ilimitado)');
    customMin.value = `${this.eventDurationMins}`;
    customMin.addEventListener('input', () => {
      this.eventDurationMins = Math.max(0, Math.min(43200, Math.floor(Number(customMin.value) || 0)));
    });
    bRow2.appendChild(customMin);
    evSec.appendChild(bRow2);

    const bRow3 = document.createElement('div');
    bRow3.className = 'osrs-admin-inline-form';
    bRow3.style.marginTop = '4px';

    const lblIn = document.createElement('input');
    lblIn.className = 'osrs-input';
    lblIn.style.flex = '1';
    lblIn.placeholder = L('Optional Event Title (e.g. Double XP Weekend)...', 'Título opcional do evento (ex: Fim de Semana 2x XP)...', 'Título opcional del evento...');
    lblIn.value = this.eventLabel;
    lblIn.addEventListener('input', () => {
      this.eventLabel = lblIn.value;
    });

    const startEvBtn = document.createElement('button');
    startEvBtn.type = 'button';
    startEvBtn.dataset.adminStartEvent = 'true';
    startEvBtn.className = 'osrs-stone-btn osrs-btn-with-icon osrs-admin-panel-btn';
    startEvBtn.innerHTML = `${renderHudIcon('questStar', 12, 'osrs-hud-svg')}<span>${escapeHtml(
      L('Start Bonus Event', 'Iniciar Evento de Bônus', 'Iniciar Evento de Bono')
    )}</span>`;
    startEvBtn.disabled = this.busy;
    startEvBtn.addEventListener('click', () => {
      const defLabel =
        this.eventKind === 'xp_boost'
          ? `${this.eventMultiplier}x ${this.eventSkill === 'all' ? 'XP' : `${SKILL_META[this.eventSkill].name} XP`}`
          : this.eventKind === 'drop_rate'
            ? `${this.eventMultiplier}x Rare Drops`
            : `${this.eventMultiplier}x Gold Drops`;
      startTimedEvent({
        kind: this.eventKind,
        multiplier: this.eventMultiplier,
        durationMinutes: this.eventDurationMins,
        ...(this.eventKind === 'xp_boost' ? { skill: this.eventSkill } : {}),
        label: this.eventLabel.trim() || defLabel,
      });
    });

    bRow3.append(lblIn, startEvBtn);
    evSec.appendChild(bRow3);

    // Active Running Events List
    if (this.activeEvents.length > 0) {
      const activeList = document.createElement('div');
      activeList.className = 'osrs-adm-active-events';
      const now = Date.now();
      for (const ev of this.activeEvents) {
        const card = document.createElement('div');
        card.className = 'osrs-adm-event-card';
        const left = document.createElement('div');
        left.className = 'osrs-inline-icon-lbl';
        left.innerHTML =
          `${renderHudIcon(ev.kind === 'drop_rate' ? 'lootBag' : ev.kind === 'gold_boost' ? 'priceCheck' : 'questStar', 13, 'osrs-hud-svg')}` +
          `<strong style="color:#FFD848">${escapeHtml(ev.label)}</strong>` +
          `<span class="osrs-adm-pill gold">${ev.multiplier}x</span>` +
          `<span class="osrs-adm-pill cyan" data-event-ends-at="${ev.endsAt}">${escapeHtml(formatCountdown(ev.endsAt, now))}</span>`;

        const right = document.createElement('div');
        right.className = 'osrs-adm-item-btns';

        const p15 = document.createElement('button');
        p15.type = 'button';
        p15.className = 'osrs-stone-btn osrs-adm-mini-btn';
        p15.textContent = '+15m';
        p15.disabled = this.busy;
        p15.addEventListener('click', () => {
          void this.runAction({ action: 'extend_event', value: ev.id, qty: 15 }, { refreshOverview: true });
        });

        const p60 = document.createElement('button');
        p60.type = 'button';
        p60.className = 'osrs-stone-btn osrs-adm-mini-btn';
        p60.textContent = '+60m';
        p60.disabled = this.busy;
        p60.addEventListener('click', () => {
          void this.runAction({ action: 'extend_event', value: ev.id, qty: 60 }, { refreshOverview: true });
        });

        const stopBtn = document.createElement('button');
        stopBtn.type = 'button';
        stopBtn.className = 'osrs-stone-btn red osrs-adm-mini-btn';
        stopBtn.textContent = L('Stop', 'Parar', 'Detener');
        stopBtn.disabled = this.busy;
        stopBtn.addEventListener('click', () => {
          void this.runAction({ action: 'stop_event', value: ev.id }, { refreshOverview: true });
        });

        right.append(p15, p60, stopBtn);
        card.append(left, right);
        activeList.appendChild(card);
      }
      evSec.appendChild(activeList);
    }
    body.appendChild(evSec);

    // 2. Spigot World Event Controls (ClearLag, Heal All, TP All, Global XP Rate, Drop Party)
    const spSec = document.createElement('div');
    spSec.className = 'osrs-admin-section';
    spSec.innerHTML = `<div class="osrs-settings-title osrs-inline-icon-lbl">${renderHudIcon('plugins', 12, 'osrs-hud-svg')}<span>${escapeHtml(
      L('Spigot Server Event Controls', 'Controles de Eventos do Servidor', 'Controles de Eventos del Servidor')
    )}</span></div>`;

    const spRow = document.createElement('div');
    spRow.className = 'osrs-admin-btn-grid';

    const clearLagBtn = document.createElement('button');
    clearLagBtn.type = 'button';
    clearLagBtn.className = 'osrs-stone-btn osrs-btn-with-icon';
    clearLagBtn.innerHTML = `${renderHudIcon('trash', 12, 'osrs-hud-svg')}<span>ClearLag</span>`;
    clearLagBtn.disabled = this.busy;
    clearLagBtn.addEventListener('click', () => {
      void this.runAction({ action: 'clearlag' }, { refreshOverview: true });
    });

    const healAllBtn = document.createElement('button');
    healAllBtn.type = 'button';
    healAllBtn.className = 'osrs-stone-btn osrs-btn-with-icon green';
    healAllBtn.innerHTML = `${renderHudIcon('heart', 12, 'osrs-hud-svg')}<span>${escapeHtml(L('Heal All', 'Curar Todos', 'Curar a Todos'))}</span>`;
    healAllBtn.disabled = this.busy;
    healAllBtn.addEventListener('click', () => {
      void this.runAction({ action: 'heal_all' }, { refreshOverview: true });
    });

    const tpAllKey = 'world_tpall';
    const tpAllArmed = this.confirmKey === tpAllKey;
    const tpAllBtn = document.createElement('button');
    tpAllBtn.type = 'button';
    tpAllBtn.className = `osrs-stone-btn osrs-btn-with-icon ${tpAllArmed ? 'red active' : ''}`;
    tpAllBtn.innerHTML = `${renderHudIcon('recenter', 12, 'osrs-hud-svg')}<span>${escapeHtml(
      tpAllArmed ? L('Confirm TP All?', 'Confirmar TP Todos?', '¿Confirmar TP Todos?') : L('TP All Here', 'TP Todos Aqui', 'TP Todos Aquí')
    )}</span>`;
    tpAllBtn.disabled = this.busy;
    tpAllBtn.addEventListener('click', () => {
      if (!tpAllArmed) {
        this.confirmKey = tpAllKey;
        this.render();
        return;
      }
      void this.runAction({ action: 'tpall' }, { refreshOverview: true });
    });

    spRow.append(clearLagBtn, healAllBtn, tpAllBtn);
    spSec.appendChild(spRow);

    // Base Global XP Rate multiplier row
    const xpRow = document.createElement('div');
    xpRow.className = 'osrs-admin-inline-form';
    xpRow.style.marginTop = '5px';
    const xpLbl = document.createElement('span');
    xpLbl.className = 'osrs-p11 osrs-shadow';
    xpLbl.style.color = '#E6D8B5';
    xpLbl.textContent = L('Base XP Rate:', 'Taxa Base XP:', 'Tasa Base XP:');
    xpRow.appendChild(xpLbl);
    for (const rate of [1, 2, 3, 5, 10]) {
      const rb = document.createElement('button');
      rb.type = 'button';
      rb.className = `osrs-stone-btn${this.serverControls.xpRate === rate ? ' active' : ''}`;
      rb.style.fontSize = '10px';
      rb.style.padding = '2px 7px';
      rb.textContent = `${rate}x`;
      rb.disabled = this.busy;
      rb.addEventListener('click', () => {
        void this.runAction({ action: 'xp_rate', qty: rate }, { refreshOverview: true });
      });
      xpRow.appendChild(rb);
    }
    spSec.appendChild(xpRow);

    // Drop Party Spawner
    const dpRow = document.createElement('div');
    dpRow.className = 'osrs-admin-inline-form';
    dpRow.style.marginTop = '5px';

    const dpSel = document.createElement('select');
    dpSel.className = 'osrs-input';
    dpSel.style.flex = '1';
    for (const pid of [
      'coins',
      'rune_scimitar',
      'rune_platebody',
      'lobster',
      'swordfish',
      'nature_rune',
      'law_rune',
      'death_rune',
      'diamond',
      'ruby',
      'dragon_bones',
    ]) {
      const def = getItem(pid);
      if (!def) continue;
      const o = document.createElement('option');
      o.value = def.id;
      o.textContent = def.name;
      if (this.dropPartyItemId === def.id) o.selected = true;
      dpSel.appendChild(o);
    }
    dpSel.addEventListener('change', () => {
      this.dropPartyItemId = dpSel.value;
    });

    const dpQty = document.createElement('input');
    dpQty.type = 'number';
    dpQty.min = '1';
    dpQty.max = '10000000';
    dpQty.className = 'osrs-input';
    dpQty.style.width = '82px';
    dpQty.value = `${this.dropPartyQty}`;
    dpQty.addEventListener('input', () => {
      this.dropPartyQty = Math.max(1, Math.min(10_000_000, Math.floor(Number(dpQty.value) || 1)));
    });

    const dpBtn = document.createElement('button');
    dpBtn.type = 'button';
    dpBtn.className = 'osrs-stone-btn osrs-btn-with-icon osrs-admin-panel-btn';
    dpBtn.innerHTML = `${renderHudIcon('lootBag', 12, 'osrs-hud-svg')}<span>${escapeHtml(
      L('Drop Party (Ring)', 'Chuva de Itens', 'Lluvia de Objetos')
    )}</span>`;
    dpBtn.disabled = this.busy;
    dpBtn.addEventListener('click', () => {
      void this.runAction({ action: 'drop_party', value: this.dropPartyItemId, qty: this.dropPartyQty });
    });

    dpRow.append(dpSel, dpQty, dpBtn);
    spSec.appendChild(dpRow);
    body.appendChild(spSec);

    // 3. Categorized Teleport Cards + Custom Coords
    const tpSec = document.createElement('div');
    tpSec.className = 'osrs-admin-section';
    tpSec.innerHTML = `<div class="osrs-settings-title osrs-inline-icon-lbl">${renderHudIcon('compass', 12, 'osrs-hud-svg')}<span>${escapeHtml(
      L('Teleports (Cities, Bosses & Custom Coords)', 'Teleportes (Cidades, Chefes e Coordenadas)', 'Teletransportes (Ciudades, Jefes y Coords)')
    )}</span></div>`;

    for (const grp of TELEPORT_GROUPS) {
      const subLbl = document.createElement('div');
      subLbl.className = 'osrs-adm-sub-lbl';
      subLbl.textContent =
        grp.groupKey === 'cities'
          ? L('Cities', 'Cidades', 'Ciudades')
          : grp.groupKey === 'dungeons'
            ? L('Bosses & Dungeons', 'Chefes e Masmorras', 'Jefes y Mazmorras')
            : L('Skilling & Special', 'Treino e Especiais', 'Habilidades y Especiales');
      tpSec.appendChild(subLbl);

      const tpGrid = document.createElement('div');
      tpGrid.className = 'osrs-admin-tp-grid';
      for (const p of grp.places) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'osrs-stone-btn';
        b.textContent = p.label;
        b.disabled = this.busy;
        b.addEventListener('click', () => void this.runAction({ action: 'tp', value: p.value }));
        tpGrid.appendChild(b);
      }
      tpSec.appendChild(tpGrid);
    }

    const coordForm = document.createElement('form');
    coordForm.className = 'osrs-admin-inline-form';
    coordForm.style.marginTop = '6px';
    const xIn = document.createElement('input');
    xIn.type = 'number';
    xIn.className = 'osrs-input';
    xIn.style.width = '68px';
    xIn.value = `${this.tpX}`;
    xIn.placeholder = 'X';
    const zIn = document.createElement('input');
    zIn.type = 'number';
    zIn.className = 'osrs-input';
    zIn.style.width = '68px';
    zIn.value = `${this.tpZ}`;
    zIn.placeholder = 'Z';
    const pIn = document.createElement('input');
    pIn.type = 'number';
    pIn.min = '0';
    pIn.max = '2';
    pIn.className = 'osrs-input';
    pIn.style.width = '48px';
    pIn.value = `${this.tpPlane}`;
    pIn.placeholder = 'P';
    const tpGo = document.createElement('button');
    tpGo.type = 'submit';
    tpGo.className = 'osrs-stone-btn green';
    tpGo.textContent = L('TP (X, Z, P)', 'TP (X, Z, P)', 'TP (X, Z, P)');
    tpGo.disabled = this.busy;
    coordForm.addEventListener('submit', (e) => {
      e.preventDefault();
      this.tpX = Math.max(0, Math.min(1023, Math.floor(Number(xIn.value) || 0)));
      this.tpZ = Math.max(0, Math.min(1023, Math.floor(Number(zIn.value) || 0)));
      this.tpPlane = Math.max(0, Math.min(2, Math.floor(Number(pIn.value) || 0)));
      void this.runAction({ action: 'tp', value: `${this.tpX} ${this.tpZ} ${this.tpPlane}` });
    });
    coordForm.append(xIn, zIn, pIn, tpGo);
    tpSec.appendChild(coordForm);
    body.appendChild(tpSec);

    // 4. 256-NPC Spawner
    const npcSec = document.createElement('div');
    npcSec.className = 'osrs-admin-section';
    npcSec.innerHTML = `<div class="osrs-settings-title osrs-inline-icon-lbl">${renderHudIcon('npcMonster', 12, 'osrs-hud-svg')}<span>${escapeHtml(
      L(`NPC Spawner (${NPC_ARCHETYPES.length} Archetypes)`, `Invocar NPCs (${NPC_ARCHETYPES.length})`, `Generador de NPCs (${NPC_ARCHETYPES.length})`)
    )}</span></div>`;

    const npcBar = document.createElement('div');
    npcBar.className = 'osrs-admin-inline-form';
    const npcSrch = document.createElement('input');
    npcSrch.className = 'osrs-input';
    npcSrch.style.flex = '1';
    npcSrch.placeholder = L('Search NPC (e.g. goblin, kbd, elvarg, cow)...', 'Buscar NPC (ex: goblin, kbd, elvarg)...', 'Buscar NPC (ej: goblin, kbd, elvarg)...');
    npcSrch.value = this.npcSearch;

    const clrNpcsBtn = document.createElement('button');
    clrNpcsBtn.type = 'button';
    clrNpcsBtn.className = 'osrs-stone-btn red';
    clrNpcsBtn.textContent = L('Clear Temp NPCs', 'Limpar NPCs Temp', 'Borrar NPCs Temp');
    clrNpcsBtn.disabled = this.busy;
    clrNpcsBtn.addEventListener('click', () => {
      void this.runAction({ action: 'clear_temp_npcs' }, { refreshOverview: true });
    });
    npcBar.append(npcSrch, clrNpcsBtn);
    npcSec.appendChild(npcBar);

    const npcList = document.createElement('div');
    npcList.className = 'osrs-admin-picker-list osrs-scroll';
    const renderNpcs = () => {
      npcList.innerHTML = '';
      const q = this.npcSearch.trim().toLowerCase();
      const matches = NPC_ARCHETYPES.filter(
        (n) => !q || n.name.toLowerCase().includes(q) || n.typeId.toLowerCase().includes(q)
      ).slice(0, 24);
      for (const n of matches) {
        const row = document.createElement('div');
        row.className = 'osrs-admin-picker-row';
        const lbl = document.createElement('span');
        lbl.className = 'osrs-admin-picker-name';
        const lvlAbbr = L('Lvl', 'Nv.', 'Niv.');
        lbl.innerHTML = `<strong>${escapeHtml(n.name)}</strong> <span style="color:#9E8D6D">(${lvlAbbr} ${n.combatLevel} · ${escapeHtml(n.typeId)})</span>`;

        const s1 = document.createElement('button');
        s1.type = 'button';
        s1.className = 'osrs-stone-btn green';
        s1.textContent = L('Spawn 1', 'Invocar 1', 'Invocar 1');
        s1.disabled = this.busy;
        s1.addEventListener('click', () => void this.runAction({ action: 'spawn', value: n.typeId }));

        const s5 = document.createElement('button');
        s5.type = 'button';
        s5.className = 'osrs-stone-btn';
        s5.textContent = L('Spawn 5', 'Invocar 5', 'Invocar 5');
        s5.disabled = this.busy;
        s5.addEventListener('click', () => {
          void (async () => {
            for (let i = 0; i < 5; i++) {
              const ok = await this.runAction({ action: 'spawn', value: n.typeId });
              if (!ok) break;
            }
          })();
        });

        row.append(lbl, s1, s5);
        npcList.appendChild(row);
      }
    };
    npcSrch.addEventListener('input', () => {
      this.npcSearch = npcSrch.value;
      renderNpcs();
    });
    renderNpcs();
    npcSec.appendChild(npcList);
    body.appendChild(npcSec);
  }

  // =========================================================================
  // TAB 4: PLAYERS (ONLINE + ALL DB ACCOUNTS + FREEZE / SMITE / KILL / JAIL / TEMP-BAN / VAULT)
  // =========================================================================
  private renderPlayersTab(body: HTMLDivElement): void {
    const topBar = document.createElement('div');
    topBar.className = 'osrs-admin-inline-form';
    topBar.style.marginBottom = '6px';

    const onBtn = document.createElement('button');
    onBtn.type = 'button';
    onBtn.className = `osrs-stone-btn${this.playersView === 'online' ? ' active' : ''}`;
    onBtn.textContent = `${L('Online', 'Online', 'En línea')} (${this.players.length})`;
    onBtn.addEventListener('click', () => {
      this.playersView = 'online';
      this.render();
    });

    const dbBtn = document.createElement('button');
    dbBtn.type = 'button';
    dbBtn.className = `osrs-stone-btn${this.playersView === 'db' ? ' active' : ''}`;
    dbBtn.textContent = `${L('All Accounts (DB)', 'Todas Contas (DB)', 'Todas Cuentas (DB)')}${this.accountsLoaded ? ` (${this.dbAccounts.length})` : ''}`;
    dbBtn.addEventListener('click', () => {
      this.playersView = 'db';
      void this.loadDbAccounts();
    });

    const srch = document.createElement('input');
    srch.className = 'osrs-input';
    srch.style.flex = '1';
    srch.style.minWidth = '120px';
    srch.placeholder = L('Filter username...', 'Filtrar jogador...', 'Filtrar jugador...');
    srch.value = this.playerSearch;
    srch.addEventListener('input', () => {
      this.playerSearch = srch.value;
      if (this.playersView === 'online') renderPlayerCards();
    });
    srch.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && this.playersView === 'db') {
        e.preventDefault();
        void this.loadDbAccounts(this.playerSearch);
      }
    });

    topBar.append(onBtn, dbBtn, srch);
    if (this.playersView === 'db') {
      const goDb = document.createElement('button');
      goDb.type = 'button';
      goDb.className = 'osrs-stone-btn green';
      goDb.textContent = L('Search DB', 'Buscar DB', 'Buscar DB');
      goDb.addEventListener('click', () => void this.loadDbAccounts(this.playerSearch));
      topBar.appendChild(goDb);
    }
    body.appendChild(topBar);

    const list = document.createElement('div');
    list.className = 'osrs-admin-player-list';
    body.appendChild(list);

    const selfName = (this.cb.getSelfUsername?.() ?? '').toLowerCase();
    const mkBtn = (label: string, cls: string, onClick: () => void, icon?: HudIconName) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `osrs-stone-btn ${icon ? 'osrs-btn-with-icon ' : ''}${cls}`;
      b.style.fontSize = '9.5px';
      b.style.padding = '2px 5px';
      b.innerHTML = icon
        ? `${renderHudIcon(icon, 10, 'osrs-hud-svg')}<span>${escapeHtml(label)}</span>`
        : escapeHtml(label);
      b.disabled = this.busy;
      b.addEventListener('click', onClick);
      return b;
    };

    const mkConfirmBtn = (key: string, label: string, cls: string, action: () => Promise<void>) => {
      const armed = this.confirmKey === key;
      return mkBtn(armed ? L('Confirm?', 'Confirmar?', '¿Confirmar?') : label, armed ? 'red active' : cls, () => {
        if (!armed) {
          this.cb.onSfx?.('ui_click');
          this.confirmKey = key;
          this.render();
          return;
        }
        void action();
      });
    };

    const jumpToVault = (username: string) => {
      this.cb.onSfx?.('ui_click');
      this.vaultTarget = username;
      this.activeTab = 'vault';
      this.render();
      void this.loadVaultStorage(username);
    };

    const renderPlayerCards = () => {
      list.innerHTML = '';
      const q = this.playerSearch.trim().toLowerCase();

      if (this.playersView === 'online') {
        const filtered = this.players.filter((p) => !q || p.username.toLowerCase().includes(q));
        if (filtered.length === 0) {
          list.innerHTML = `<div class="osrs-p11 osrs-shadow" style="color:#C9B992;padding:12px;text-align:center">${escapeHtml(
            L('No online players match filter.', 'Nenhum jogador online encontrado.', 'Ningún jugador en línea coincide.')
          )}</div>`;
          return;
        }
        for (const p of filtered) {
          const isSelf = p.username.toLowerCase() === selfName;
          const isMuted = p.mutedUntil > Date.now();
          const card = document.createElement('div');
          card.className = 'osrs-admin-player-card';

          const badges: string[] = [];
          if (p.godMode) badges.push('<span class="osrs-adm-pill gold">GOD</span>');
          if (p.spectator) badges.push('<span class="osrs-adm-pill cyan">SPEC</span>');
          if (p.frozen) badges.push(`<span class="osrs-adm-pill cyan">${escapeHtml(L('FROZEN', 'CONGELADO', 'CONGELADO'))}</span>`);
          if (p.jailed) badges.push(`<span class="osrs-adm-pill warn">${escapeHtml(L('JAILED', 'PRESO', 'ENCARCELADO'))}</span>`);
          if (isMuted) badges.push(`<span class="osrs-adm-pill warn">${escapeHtml(L('MUTED', 'MUTADO', 'SILENCIADO'))}</span>`);

          const meta = document.createElement('div');
          meta.className = 'osrs-admin-player-meta';
          meta.innerHTML =
            `<div class="osrs-admin-player-name osrs-inline-icon-lbl">` +
            `${p.isAdmin ? renderHudIcon('crown', 12, 'osrs-hud-svg') : ''}` +
            `<span>${escapeHtml(p.username)}</span>` +
            `${badges.join('')}` +
            `</div>` +
            `<div class="osrs-admin-player-sub">Cmb ${p.combatLevel} · HP ${p.hp}/${p.maxHp} · ${escapeHtml(p.zone ?? '')} (${p.x}, ${p.z}, P${p.plane})</div>`;

          const acts = document.createElement('div');
          acts.className = 'osrs-admin-player-actions';

          acts.append(
            mkBtn(L('Vault', 'Cofre', 'Banco'), 'osrs-admin-panel-btn', () => jumpToVault(p.username), 'lootBag'),
            mkBtn(L('Heal', 'Curar', 'Curar'), 'green', () => {
              void this.runAction({ action: 'heal', target: p.username }, { refreshOverview: true });
            })
          );

          if (!isSelf) {
            acts.append(
              mkBtn('Tele-To', '', () => void this.runAction({ action: 'teleto', target: p.username }, { refreshOverview: true })),
              mkBtn(L('Summon', 'Puxar', 'Traer'), '', () => void this.runAction({ action: 'teletome', target: p.username }, { refreshOverview: true })),
              mkBtn(
                p.frozen ? L('Unfreeze', 'Descongelar', 'Descongelar') : L('Freeze', 'Congelar', 'Congelar'),
                p.frozen ? 'active' : '',
                () => void this.runAction({ action: p.frozen ? 'unfreeze' : 'freeze', target: p.username }, { refreshOverview: true })
              ),
              mkBtn(L('Smite', 'Raio', 'Rayo'), '', () => void this.runAction({ action: 'smite', target: p.username }, { refreshOverview: true })),
              mkConfirmBtn(`kill:${p.username}`, L('Kill', 'Matar', 'Matar'), 'red', async () => {
                await this.runAction({ action: 'kill', target: p.username }, { refreshOverview: true });
              }),
              mkBtn(
                p.jailed ? L('Unjail', 'Soltar', 'Liberar') : L('Jail', 'Prender', 'Cárcel'),
                '',
                () => void this.runAction({ action: p.jailed ? 'unjail' : 'jail', target: p.username }, { refreshOverview: true })
              ),
              mkBtn(
                isMuted ? L('Unmute', 'Desmutar', 'Hablar') : L('Mute 15m', 'Mutar 15m', 'Silenc. 15m'),
                '',
                () =>
                  void this.runAction(
                    { action: isMuted ? 'unmute' : 'mute', target: p.username, qty: 15 },
                    { refreshOverview: true }
                  )
              ),
              mkBtn(L('Kick', 'Expulsar', 'Expulsar'), '', () => void this.runAction({ action: 'kick', target: p.username }, { refreshOverview: true })),
              mkBtn('TempBan 1h', 'red', () => {
                void this.runAction({ action: 'tempban', target: p.username, qty: 60, reason: 'Temporary 1h ban' }, { refreshOverview: true });
              }),
              mkBtn('24h', 'red', () => {
                void this.runAction({ action: 'tempban', target: p.username, qty: 1440, reason: 'Temporary 24h ban' }, { refreshOverview: true });
              }),
              mkBtn('7d', 'red', () => {
                void this.runAction({ action: 'tempban', target: p.username, qty: 10080, reason: 'Temporary 7d ban' }, { refreshOverview: true });
              }),
              mkConfirmBtn(`ban:${p.username}`, L('Ban', 'Banir', 'Banear'), 'red', async () => {
                await this.runAction({ action: 'ban', target: p.username }, { refreshOverview: true });
              }),
              mkConfirmBtn(
                `role:${p.username}`,
                p.isAdmin ? L('Demote', 'Rebaixar', 'Degradar') : L('Promote', 'Promover', 'Ascender'),
                '',
                async () => {
                  await this.runAction({ action: p.isAdmin ? 'demote' : 'promote', target: p.username }, { refreshOverview: true });
                }
              )
            );
          }

          card.append(meta, acts);
          list.appendChild(card);
        }
      } else {
        if (this.dbAccounts.length === 0) {
          list.innerHTML = `<div class="osrs-p11 osrs-shadow" style="color:#C9B992;padding:12px;text-align:center">${escapeHtml(
            L('No database accounts matched.', 'Nenhuma conta encontrada no banco.', 'No se encontraron cuentas.')
          )}</div>`;
          return;
        }
        for (const a of this.dbAccounts) {
          const isSelf = a.username.toLowerCase() === selfName;
          const card = document.createElement('div');
          card.className = 'osrs-admin-player-card';

          const badges: string[] = [];
          badges.push(
            a.online
              ? `<span class="osrs-adm-pill ok">ON</span>`
              : `<span class="osrs-adm-pill">OFF</span>`
          );
          if (a.banned) badges.push(`<span class="osrs-adm-pill danger">${escapeHtml(L('BANNED', 'BANIDO', 'BANEADO'))}</span>`);
          if (a.mutedUntil > Date.now()) badges.push(`<span class="osrs-adm-pill warn">${escapeHtml(L('MUTED', 'MUTADO', 'SILENCIADO'))}</span>`);

          const meta = document.createElement('div');
          meta.className = 'osrs-admin-player-meta';
          meta.innerHTML =
            `<div class="osrs-admin-player-name osrs-inline-icon-lbl">` +
            `${a.isAdmin ? renderHudIcon('crown', 12, 'osrs-hud-svg') : ''}` +
            `<span>${escapeHtml(a.username)}</span>${badges.join('')}` +
            `</div>` +
            `<div class="osrs-admin-player-sub">#${a.id} · Cmb ${a.combatLevel} · Total ${a.totalLevel} · ${escapeHtml(a.zone ?? 'Gielinor')}</div>`;

          const acts = document.createElement('div');
          acts.className = 'osrs-admin-player-actions';
          acts.append(
            mkBtn(L('Vault', 'Cofre', 'Banco'), 'osrs-admin-panel-btn', () => jumpToVault(a.username), 'lootBag')
          );
          if (!isSelf) {
            acts.append(
              mkConfirmBtn(
                `dbban:${a.username}`,
                a.banned ? L('Unban', 'Desbanir', 'Desbanear') : L('Ban', 'Banir', 'Banear'),
                a.banned ? 'green' : 'red',
                async () => {
                  await this.runAction({ action: a.banned ? 'unban' : 'ban', target: a.username });
                  await this.loadDbAccounts();
                }
              ),
              mkConfirmBtn(
                `dbrole:${a.username}`,
                a.isAdmin ? L('Demote', 'Rebaixar', 'Degradar') : L('Promote', 'Promover', 'Ascender'),
                '',
                async () => {
                  await this.runAction({ action: a.isAdmin ? 'demote' : 'promote', target: a.username });
                  await this.loadDbAccounts();
                }
              )
            );
          }
          card.append(meta, acts);
          list.appendChild(card);
        }
      }
    };
    renderPlayerCards();
  }

  // =========================================================================
  // TAB 5: BROADCAST & CHAT (/title BANNER, ANNOUNCEMENT, /sc STAFF CHAT, CHATCONTROL)
  // =========================================================================
  private renderBroadcastChatTab(body: HTMLDivElement): void {
    // 1. Broadcast Composer (/title Banner vs Chat Announcement)
    const bSec = document.createElement('div');
    bSec.className = 'osrs-admin-section';
    bSec.innerHTML = `<div class="osrs-settings-title osrs-inline-icon-lbl">${renderHudIcon('send', 12, 'osrs-hud-svg')}<span>${escapeHtml(
      L('Server Broadcast (/title Banner & Global Chat)', 'Transmissão Global (Banner /title e Chat)', 'Anuncio Global (Banner /title y Chat)')
    )}</span></div>`;

    const modeRow = document.createElement('div');
    modeRow.className = 'osrs-admin-inline-form';
    modeRow.style.marginBottom = '6px';
    for (const [m, mLbl] of [
      ['title', L('Title Banner (/title @a)', 'Banner na Tela (/title)', 'Banner en Pantalla (/title)')],
      ['chat', L('Chat Announcement', 'Aviso no Chat', 'Anuncio en Chat')],
    ] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `osrs-stone-btn${this.broadcastMode === m ? ' active' : ''}`;
      b.textContent = mLbl;
      b.addEventListener('click', () => {
        this.broadcastMode = m;
        this.render();
      });
      modeRow.appendChild(b);
    }
    bSec.appendChild(modeRow);

    const preview = document.createElement('div');
    preview.className = 'osrs-adm-broadcast-preview';
    const updatePreview = () => {
      const hdr =
        this.broadcastMode === 'title'
          ? this.broadcastTitle.trim() || L('SERVER ANNOUNCEMENT', 'AVISO DO SERVIDOR', 'ANUNCIO DEL SERVIDOR')
          : L('[Broadcast]', '[Aviso Global]', '[Anuncio Global]');
      const sub =
        this.broadcastText.trim() ||
        L('Your live announcement message appears here...', 'Sua mensagem global aparece aqui...', 'Tu anuncio global aparece aquí...');
      preview.innerHTML =
        `<div class="osrs-adm-prev-hdr">${renderHudIcon('crown', 13, 'osrs-hud-svg')}<span>${escapeHtml(hdr)}</span></div>` +
        `<div class="osrs-adm-prev-sub">${escapeHtml(sub)}</div>`;
    };

    if (this.broadcastMode === 'title') {
      const tIn = document.createElement('input');
      tIn.className = 'osrs-input';
      tIn.style.width = '100%';
      tIn.style.marginBottom = '4px';
      tIn.maxLength = 80;
      tIn.placeholder = L('Banner Title (e.g. DOUBLE XP EVENT LIVE!)', 'Título do Banner (ex: EVENTO 2x XP ATIVO!)', 'Título del Banner...');
      tIn.value = this.broadcastTitle;
      tIn.addEventListener('input', () => {
        this.broadcastTitle = tIn.value;
        updatePreview();
      });
      bSec.appendChild(tIn);
    }

    const msgArea = document.createElement('textarea');
    msgArea.className = 'osrs-input';
    msgArea.rows = 2;
    msgArea.maxLength = 180;
    msgArea.style.width = '100%';
    msgArea.style.resize = 'none';
    msgArea.placeholder = L('Subtitle / announcement message (max 180 chars)...', 'Subtítulo / mensagem de aviso (máx 180 chars)...', 'Subtítulo / mensaje (máx 180 car.)...');
    msgArea.value = this.broadcastText;
    msgArea.addEventListener('input', () => {
      this.broadcastText = msgArea.value;
      updatePreview();
    });
    bSec.appendChild(msgArea);
    updatePreview();
    bSec.appendChild(preview);

    const tplRow = document.createElement('div');
    tplRow.className = 'osrs-adm-chip-row';
    tplRow.style.margin = '5px 0';
    for (const [tplTitle, tplMsg] of [
      [
        L('SERVER EVENT', 'EVENTO NO SERVIDOR', 'EVENTO DEL SERVIDOR'),
        L('Drop party at Grand Exchange in 2 minutes!', 'Chuva de itens no Grand Exchange em 2 minutos!', '¡Lluvia de objetos en Grand Exchange en 2 minutos!'),
      ],
      [
        L('MAINTENANCE', 'MANUTENÇÃO', 'MANTENIMIENTO'),
        L('Server restart in 5 minutes — save your items!', 'Reinício do servidor em 5 minutos — guarde seus itens!', '¡Reinicio del servidor en 5 minutos — guarda tus objetos!'),
      ],
      [
        L('WELCOME', 'BEM-VINDO', 'BIENVENIDO'),
        L('Welcome to Open OldRune! Need help? Check the Wiki!', 'Bem-vindo ao Open OldRune! Confira a Wiki!', '¡Bienvenido a Open OldRune! ¡Revisa la Wiki!'),
      ],
    ] as const) {
      const tb = document.createElement('button');
      tb.type = 'button';
      tb.className = 'osrs-stone-btn';
      tb.style.fontSize = '9.5px';
      tb.textContent = tplTitle;
      tb.addEventListener('click', () => {
        this.broadcastTitle = tplTitle;
        this.broadcastText = tplMsg;
        this.render();
      });
      tplRow.appendChild(tb);
    }
    bSec.appendChild(tplRow);

    const sendBtn = document.createElement('button');
    sendBtn.type = 'button';
    sendBtn.className = 'osrs-stone-btn osrs-btn-with-icon osrs-admin-panel-btn';
    sendBtn.innerHTML = `${renderHudIcon('send', 12, 'osrs-hud-svg')}<span>${escapeHtml(
      this.broadcastMode === 'title'
        ? L('Send Gilded Title Banner to All Players', 'Enviar Banner Dourado para Todos', 'Enviar Banner Dorado a Todos')
        : L('Send Global Chat Announcement', 'Enviar Aviso Global no Chat', 'Enviar Anuncio Global en Chat')
    )}</span>`;
    sendBtn.disabled = this.busy;
    sendBtn.addEventListener('click', () => {
      if (this.broadcastMode === 'title') {
        const title = this.broadcastTitle.trim() || this.broadcastText.trim();
        if (!title) return;
        void this.runAction({
          action: 'title_broadcast',
          value: title,
          reason: this.broadcastText.trim() || undefined,
        });
      } else {
        const text = this.broadcastText.trim();
        if (!text) return;
        void this.runAction({ action: 'announce', value: text });
      }
    });
    bSec.appendChild(sendBtn);
    body.appendChild(bSec);

    // 2. Staff Chat (/sc)
    const scSec = document.createElement('div');
    scSec.className = 'osrs-admin-section';
    scSec.innerHTML = `<div class="osrs-settings-title osrs-inline-icon-lbl">${renderHudIcon('crown', 12, 'osrs-hud-svg')}<span>${escapeHtml(
      L('Staff Chat (/sc — Admins Only)', 'Chat da Equipe (/sc — Só Admins)', 'Chat de Staff (/sc — Solo Admins)')
    )}</span></div>`;
    const scForm = document.createElement('form');
    scForm.className = 'osrs-admin-inline-form';
    const scIn = document.createElement('input');
    scIn.className = 'osrs-input';
    scIn.style.flex = '1';
    scIn.placeholder = L('Message online admins only...', 'Mensagem apenas para admins online...', 'Mensaje solo para admins en línea...');
    scIn.value = this.staffChatText;
    scIn.addEventListener('input', () => {
      this.staffChatText = scIn.value;
    });
    const scBtn = document.createElement('button');
    scBtn.type = 'submit';
    scBtn.className = 'osrs-stone-btn green';
    scBtn.textContent = L('Send /sc', 'Enviar /sc', 'Enviar /sc');
    scBtn.disabled = this.busy;
    scForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const txt = this.staffChatText.trim();
      if (!txt) return;
      this.staffChatText = '';
      void this.runAction({ action: 'staff_chat', value: txt });
    });
    scForm.append(scIn, scBtn);
    scSec.appendChild(scForm);
    body.appendChild(scSec);

    // 3. Spigot ChatControl Bar (Mute Global Chat, Slowmode, Clear Chat)
    const ccSec = document.createElement('div');
    ccSec.className = 'osrs-admin-section';
    ccSec.innerHTML = `<div class="osrs-settings-title osrs-inline-icon-lbl">${renderHudIcon('shield', 12, 'osrs-hud-svg')}<span>${escapeHtml(
      L('ChatControl (Global Moderation)', 'Controle de Chat (Moderação Global)', 'Control de Chat (Moderación Global)')
    )}</span></div>`;

    const ccRow = document.createElement('div');
    ccRow.className = 'osrs-admin-inline-form';

    const muteChatBtn = document.createElement('button');
    muteChatBtn.type = 'button';
    muteChatBtn.className = `osrs-stone-btn osrs-btn-with-icon ${this.serverControls.chatMuted ? 'red active' : ''}`;
    muteChatBtn.innerHTML = `${renderHudIcon(this.serverControls.chatMuted ? 'lock' : 'unlock', 12, 'osrs-hud-svg')}<span>${escapeHtml(
      this.serverControls.chatMuted
        ? L('Global Chat: MUTED', 'Chat Global: TRAVADO', 'Chat Global: CERRADO')
        : L('Mute Global Chat', 'Travar Chat Global', 'Cerrar Chat Global')
    )}</span>`;
    muteChatBtn.disabled = this.busy;
    muteChatBtn.addEventListener('click', () => {
      void this.runAction(
        { action: 'mute_chat', value: this.serverControls.chatMuted ? 'off' : 'on' },
        { refreshOverview: true }
      );
    });

    const clrChatBtn = document.createElement('button');
    clrChatBtn.type = 'button';
    clrChatBtn.className = 'osrs-stone-btn osrs-btn-with-icon';
    clrChatBtn.innerHTML = `${renderHudIcon('trash', 12, 'osrs-hud-svg')}<span>${escapeHtml(
      L('Clear Public Chat', 'Limpar Chat Público', 'Limpiar Chat Público')
    )}</span>`;
    clrChatBtn.disabled = this.busy;
    clrChatBtn.addEventListener('click', () => {
      void this.runAction({ action: 'clear_chat' });
    });

    ccRow.append(muteChatBtn, clrChatBtn);
    ccSec.appendChild(ccRow);

    const slowRow = document.createElement('div');
    slowRow.className = 'osrs-admin-inline-form';
    slowRow.style.marginTop = '5px';
    const slowLbl = document.createElement('span');
    slowLbl.className = 'osrs-p11 osrs-shadow';
    slowLbl.style.color = '#E6D8B5';
    slowLbl.textContent = L('Chat Slowmode:', 'Modo Lento:', 'Modo Lento:');
    slowRow.appendChild(slowLbl);
    for (const sec of [0, 3, 5, 10]) {
      const sb = document.createElement('button');
      sb.type = 'button';
      sb.className = `osrs-stone-btn${this.serverControls.chatSlowSeconds === sec ? ' active' : ''}`;
      sb.style.fontSize = '10px';
      sb.textContent = sec === 0 ? L('OFF', 'Desl.', 'No') : `${sec}s`;
      sb.disabled = this.busy;
      sb.addEventListener('click', () => {
        void this.runAction({ action: 'slow_chat', qty: sec }, { refreshOverview: true });
      });
      slowRow.appendChild(sb);
    }
    ccSec.appendChild(slowRow);
    body.appendChild(ccSec);
  }

  // =========================================================================
  // TAB 6: HEALTH & AUDIT (KPI CARDS + MAINTENANCE + SAVE ALL + COREPROTECT AUDIT LOG)
  // =========================================================================
  private renderHealthAuditTab(body: HTMLDivElement): void {
    // 1. KPI Metric Cards
    const kpiGrid = document.createElement('div');
    kpiGrid.className = 'osrs-adm-kpi-grid';
    const s = this.stats;
    const tickPct = s ? Math.min(100, Math.round((s.avgTickMs / 100) * 100)) : 0;
    const tickCol = !s ? '#C9B992' : s.avgTickMs < 20 ? '#58FF7A' : s.avgTickMs < 50 ? '#FFD848' : '#FF5858';

    const onlineNum = s ? (s.online ?? s.onlineCount ?? 0) : 0;
    const rssNum = s ? (s.memoryRssMb ?? s.rssMb ?? 0) : 0;
    const specNum = s ? (s.spectators ?? 0) : 0;
    const kpis: readonly [string, string, string, string?][] = [
      [L('Online Players', 'Jogadores Online', 'Jugadores En Línea'), s ? `${onlineNum}` : '--', '#58FF7A'],
      [L('Total Accounts', 'Total de Contas', 'Total de Cuentas'), s ? formatNumber(s.totalAccounts ?? 0) : '--', '#FFD848'],
      [
        L('Tick Avg / P99', 'Tick Méd / P99', 'Tick Prom / P99'),
        s ? `${(s.avgTickMs ?? 0).toFixed(1)} / ${(s.p99TickMs ?? 0).toFixed(1)} ms` : '--',
        tickCol,
        `<div class="rl-mini-bar" style="margin-top:3px"><div class="rl-mini-fill" style="width:${tickPct}%;background:${tickCol}"></div></div>`,
      ],
      [L('Memory RSS', 'Memória RSS', 'Memoria RSS'), s ? `${Math.round(rssNum)} MB` : '--', '#66EEFF'],
      [
        L('Spectators', 'Espectadores', 'Espectadores'),
        s ? `${specNum}` : '--',
        '#90EEFF',
      ],
      [L('Uptime', 'Tempo Ativo', 'Tiempo Activo'), s ? formatUptime(s.uptimeSec ?? 0) : '--', '#E6D8B5'],
    ];
    for (const [label, val, col, extra] of kpis) {
      const card = document.createElement('div');
      card.className = 'osrs-adm-kpi-card';
      card.innerHTML =
        `<div class="osrs-adm-kpi-lbl">${escapeHtml(label)}</div>` +
        `<div class="osrs-adm-kpi-val" style="color:${col}">${escapeHtml(val)}</div>` +
        (extra ?? '');
      kpiGrid.appendChild(card);
    }
    body.appendChild(kpiGrid);

    // 2. Maintenance Mode + Server Controls
    const mSec = document.createElement('div');
    mSec.className = 'osrs-admin-section';
    mSec.innerHTML = `<div class="osrs-settings-title osrs-inline-icon-lbl">${renderHudIcon('shield', 12, 'osrs-hud-svg')}<span>${escapeHtml(
      L('Maintenance Mode & Server Controls', 'Modo Manutenção e Controle do Servidor', 'Modo Mantenimiento y Control')
    )}</span></div>`;

    this.syncLocalizedDefaultMaintenance();
    const maintRow = document.createElement('div');
    maintRow.className = 'osrs-admin-inline-form';
    const maintReasonIn = document.createElement('input');
    maintReasonIn.className = 'osrs-input';
    maintReasonIn.style.flex = '1';
    maintReasonIn.placeholder = L('Maintenance notice shown to players...', 'Aviso de manutenção exibido aos jogadores...', 'Aviso de mantenimiento para jugadores...');
    maintReasonIn.value = this.maintenanceDraftReason;
    maintReasonIn.addEventListener('input', () => {
      this.maintenanceDraftReason = maintReasonIn.value;
    });

    const maintBtn = document.createElement('button');
    maintBtn.type = 'button';
    maintBtn.className = `osrs-stone-btn osrs-btn-with-icon ${this.serverControls.maintenanceMode ? 'red active' : ''}`;
    maintBtn.innerHTML = `${renderHudIcon(this.serverControls.maintenanceMode ? 'lock' : 'unlock', 12, 'osrs-hud-svg')}<span>${escapeHtml(
      this.serverControls.maintenanceMode
        ? L('Maintenance: ON', 'Manutenção: ATIVA', 'Mantenimiento: ACTIVO')
        : L('Enable Maintenance', 'Ativar Manutenção', 'Activar Mantenimiento')
    )}</span>`;
    maintBtn.disabled = this.busy;
    maintBtn.addEventListener('click', () => {
      void this.runAction(
        {
          action: 'maintenance',
          value: this.serverControls.maintenanceMode ? 'off' : 'on',
          reason: this.maintenanceDraftReason.trim() || undefined,
        },
        { refreshOverview: true, refreshAudit: true }
      );
    });
    maintRow.append(maintReasonIn, maintBtn);
    mSec.appendChild(maintRow);

    const opsRow = document.createElement('div');
    opsRow.className = 'osrs-admin-btn-grid';
    opsRow.style.marginTop = '5px';

    const saveAllBtn = document.createElement('button');
    saveAllBtn.type = 'button';
    saveAllBtn.className = 'osrs-stone-btn osrs-btn-with-icon green';
    saveAllBtn.innerHTML = `${renderHudIcon('check', 12, 'osrs-hud-svg')}<span>${escapeHtml(L('Save All Now', 'Salvar Tudo Agora', 'Guardar Todo Ahora'))}</span>`;
    saveAllBtn.disabled = this.busy;
    saveAllBtn.addEventListener('click', () => {
      void this.runAction({ action: 'save_all' }, { refreshAudit: true });
    });

    const clrGroundBtn = document.createElement('button');
    clrGroundBtn.type = 'button';
    clrGroundBtn.className = 'osrs-stone-btn osrs-btn-with-icon';
    clrGroundBtn.innerHTML = `${renderHudIcon('trash', 12, 'osrs-hud-svg')}<span>${escapeHtml(L('Clear Ground Drops', 'Limpar Itens no Chão', 'Limpiar Suelo'))}</span>`;
    clrGroundBtn.disabled = this.busy;
    clrGroundBtn.addEventListener('click', () => {
      void this.runAction({ action: 'clear_ground' }, { refreshAudit: true });
    });

    const kickAllKey = 'health_kick_all';
    const kickAllArmed = this.confirmKey === kickAllKey;
    const kickAllBtn = document.createElement('button');
    kickAllBtn.type = 'button';
    kickAllBtn.className = `osrs-stone-btn osrs-btn-with-icon ${kickAllArmed ? 'red active' : 'red'}`;
    kickAllBtn.innerHTML = `${renderHudIcon('warning', 12, 'osrs-hud-svg')}<span>${escapeHtml(
      kickAllArmed ? L('Confirm Kick All?', 'Confirmar Expulsar Todos?', '¿Confirmar Expulsar?') : L('Kick All Non-Admins', 'Expulsar Não-Admins', 'Expulsar No-Admins')
    )}</span>`;
    kickAllBtn.disabled = this.busy;
    kickAllBtn.addEventListener('click', () => {
      if (!kickAllArmed) {
        this.confirmKey = kickAllKey;
        this.render();
        return;
      }
      void this.runAction({ action: 'kick_all' }, { refreshOverview: true, refreshAudit: true });
    });

    opsRow.append(saveAllBtn, clrGroundBtn, kickAllBtn);
    mSec.appendChild(opsRow);

    if (this.cb.onStressBots) {
      const botRow = document.createElement('div');
      botRow.className = 'osrs-admin-inline-form';
      botRow.style.marginTop = '5px';
      const botLbl = document.createElement('span');
      botLbl.className = 'osrs-p11 osrs-shadow';
      botLbl.style.color = '#E6D8B5';
      botLbl.textContent = L('Stress Bots:', 'Bots de Teste:', 'Bots de Prueba:');
      botRow.appendChild(botLbl);
      for (const [count, lbl] of [
        [0, '0'],
        [50, '50'],
        [150, '150'],
        [250, '250'],
        [1000, '1k'],
        [10000, '10k'],
      ] as const) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `osrs-stone-btn${this.activeBotCount === count ? ' active' : ''}`;
        b.style.fontSize = '9.5px';
        b.style.padding = '2px 6px';
        b.textContent = lbl;
        b.addEventListener('click', () => {
          this.cb.onSfx?.('ui_click');
          this.activeBotCount = count;
          this.cb.onStressBots?.(count);
          this.render();
        });
        botRow.appendChild(b);
      }
      mSec.appendChild(botRow);
    }
    body.appendChild(mSec);

    // 3. CoreProtect-style Persistent Admin Audit Log
    const logSec = document.createElement('div');
    logSec.className = 'osrs-admin-section';
    logSec.innerHTML = `<div class="osrs-settings-title osrs-inline-icon-lbl">${renderHudIcon('clock', 12, 'osrs-hud-svg')}<span>${escapeHtml(
      L('CoreProtect Audit Log (Recent Admin Actions)', 'Log de Auditoria (Ações Recentes)', 'Registro de Auditoría (Acciones Recientes)')
    )}</span></div>`;

    const logBar = document.createElement('div');
    logBar.className = 'osrs-admin-inline-form';
    const logSrch = document.createElement('input');
    logSrch.className = 'osrs-input';
    logSrch.style.flex = '1';
    logSrch.placeholder = L('Filter by admin, action, or target...', 'Filtrar por admin, ação ou alvo...', 'Filtrar por admin, acción o destino...');
    logSrch.value = this.auditSearch;
    logSrch.addEventListener('input', () => {
      this.auditSearch = logSrch.value;
    });
    logSrch.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        void this.loadAuditLog(this.auditSearch);
      }
    });

    const reloadLogBtn = document.createElement('button');
    reloadLogBtn.type = 'button';
    reloadLogBtn.className = 'osrs-stone-btn osrs-btn-with-icon';
    reloadLogBtn.innerHTML = `${renderHudIcon('refresh', 11, 'osrs-hud-svg')}<span>${escapeHtml(L('Load Log', 'Carregar Log', 'Cargar Log'))}</span>`;
    reloadLogBtn.addEventListener('click', () => void this.loadAuditLog(this.auditSearch));

    logBar.append(logSrch, reloadLogBtn);
    logSec.appendChild(logBar);

    const tbl = document.createElement('div');
    tbl.className = 'osrs-adm-audit-table osrs-scroll';
    if (this.auditLogs.length === 0) {
      tbl.innerHTML = `<div class="osrs-p11 osrs-shadow" style="color:#B8A888;padding:10px;text-align:center">${escapeHtml(
        L('No audit entries recorded yet.', 'Nenhum registro de auditoria encontrado.', 'Sin registros de auditoría.')
      )}</div>`;
    } else {
      let html =
        `<div class="osrs-adm-audit-row hdr">` +
        `<span>${escapeHtml(L('Time', 'Hora', 'Hora'))}</span>` +
        `<span>Admin</span>` +
        `<span>${escapeHtml(L('Action', 'Ação', 'Acción'))}</span>` +
        `<span>${escapeHtml(L('Target', 'Alvo', 'Destino'))}</span>` +
        `<span>${escapeHtml(L('Details', 'Detalhes', 'Detalles'))}</span>` +
        `</div>`;
      for (const row of this.auditLogs) {
        const ts = row.createdAt ?? row.created_at ?? 0;
        const adm = row.adminUsername ?? row.admin_username ?? '?';
        html +=
          `<div class="osrs-adm-audit-row">` +
          `<span class="osrs-adm-audit-cell" style="color:#9E8D6D" title="${escapeHtml(formatAuditTime(ts))}">${escapeHtml(formatAuditTime(ts))}</span>` +
          `<span class="osrs-adm-audit-cell osrs-adm-audit-admin" style="color:#FFD848" title="${escapeHtml(adm)}">${renderHudIcon('crown', 11, 'osrs-hud-svg')}<span>${escapeHtml(adm)}</span></span>` +
          `<span class="osrs-adm-audit-cell" style="color:#66EEFF" title="${escapeHtml(row.action)}">${escapeHtml(row.action)}</span>` +
          `<span class="osrs-adm-audit-cell" title="${escapeHtml(row.target || '')}">${escapeHtml(row.target || '—')}</span>` +
          `<span class="osrs-adm-audit-det" title="${escapeHtml(row.details || '')}">${escapeHtml(row.details || '—')}</span>` +
          `</div>`;
      }
      tbl.innerHTML = html;
    }
    logSec.appendChild(tbl);
    body.appendChild(logSec);
  }

  private syncLocalizedDefaultMaintenance(): void {
    if (this.serverControls.maintenanceMode) return;
    const cur = this.maintenanceDraftReason.trim();
    if (!cur || BUILT_IN_MAINT_DEFAULTS.has(cur)) {
      this.maintenanceDraftReason = getDefaultMaintenanceNotice();
    }
  }

  destroy(): void {
    clearInterval(this.eventCountdownTimer);
    this.unsubLang();
    window.removeEventListener('keydown', this.keyHandler);
    this.root.remove();
  }
}
