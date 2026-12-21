// Open OldRune — In-Game Administrator Control Panel Modal
// Visible strictly when server grants `isAdmin === true`.
// Tabs: Players | Broadcast | World & Items | Server Health

import { ALL_ITEMS } from '../../../shared/items.js';
import { NPC_ARCHETYPES } from '../../../shared/npcs.js';
import { SKILL_IDS, SKILL_META } from '../../../shared/skills.js';
import { onLangChange, t } from '../i18n/index.js';
import { escapeHtml, GOLD_CROWN_SVG } from './hudTypes.js';
import { spriteAtlas } from './spriteAtlas.js';

export type AdminPanelTab = 'players' | 'broadcast' | 'world' | 'health';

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
  combatLevel: number;
  hp: number;
  maxHp: number;
  zone: string;
  isAdmin: boolean;
  mutedUntil: number;
}

interface AdminServerStats {
  online: number;
  totalAccounts: number;
  avgTickMs: number;
  p99TickMs: number;
  memoryRssMb: number;
  uptimeSec: number;
}

interface AdminOverviewResponse {
  ok?: boolean;
  error?: string;
  message?: string;
  onlinePlayers?: AdminOnlinePlayer[];
  stats?: AdminServerStats;
}

interface AdminActionPayload {
  action:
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
    | 'demote';
  target?: string;
  value?: string;
  qty?: number;
  reason?: string;
}

const TELEPORT_PRESETS: readonly { label: string; value: string }[] = [
  { label: 'Lumbridge', value: 'lumbridge' },
  { label: 'Varrock', value: 'varrock' },
  { label: 'Grand Exchange', value: 'ge' },
  { label: 'Falador', value: 'falador' },
  { label: 'Edgeville', value: 'edgeville' },
  { label: 'Al Kharid', value: 'alkharid' },
  { label: 'Draynor', value: 'draynor' },
  { label: 'Karamja', value: 'karamja' },
  { label: 'Mage Bank', value: 'mage_bank' },
  { label: 'Fight Caves (Jad)', value: 'jad' },
  { label: 'God Wars', value: 'gwd' },
  { label: 'KBD Lair', value: 'kbd' },
  { label: 'Barrows', value: 'barrows' },
  { label: 'Slayer Tower', value: 'slayer_tower' },
  { label: 'Tutorial Island', value: 'tutorial' },
];

function formatUptime(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m ${rem}s`;
  if (m > 0) return `${m}m ${rem}s`;
  return `${rem}s`;
}

export class AdminPanelModal {
  readonly root: HTMLDivElement;

  private visible = false;
  private activeTab: AdminPanelTab = 'players';
  private loading = false;
  private busy = false;

  private statusMsg = '';
  private statusKind: 'info' | 'ok' | 'err' = 'info';

  private players: AdminOnlinePlayer[] = [];
  private stats: AdminServerStats | null = null;
  private playerFilter = '';
  private itemQuery = '';
  private selectedItemId = 'abyssal_whip';
  private giveQty = '1';
  private giveTarget = '';
  private npcQuery = '';
  private broadcastDraft = '';
  private confirmKey: string | null = null;
  private spectatorActive = false;
  private spectatorToggleHandler: (() => void) | null = null;

  private keyHandler: (e: KeyboardEvent) => void;
  private unsubLang: () => void;

  constructor(private readonly hostStage: HTMLElement, private readonly cb: AdminPanelCallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'osrs-modal-window osrs-modal-surface osrs-admin-modal';
    this.root.style.display = 'none';
    this.hostStage.appendChild(this.root);

    this.keyHandler = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && this.visible) {
        e.preventDefault();
        this.close();
      }
    };
    window.addEventListener('keydown', this.keyHandler);
    this.unsubLang = onLangChange(() => {
      if (this.visible) this.render();
    });
  }

  setSpectatorToggleHandler(fn: (() => void) | null): void {
    this.spectatorToggleHandler = fn;
  }

  setSpectatorActive(active: boolean): void {
    if (this.spectatorActive === active) return;
    this.spectatorActive = active;
    if (this.visible) this.render();
  }

  isOpen(): boolean {
    return this.visible;
  }

  open(initialTab: AdminPanelTab = 'players'): void {
    this.visible = true;
    this.activeTab = initialTab;
    this.statusMsg = '';
    this.statusKind = 'info';
    this.confirmKey = null;
    if (!this.root.isConnected) {
      this.hostStage.appendChild(this.root);
    }
    this.root.style.display = 'flex';
    this.render();
    void this.refreshOverview();
  }

  close(): void {
    if (!this.visible) return;
    this.visible = false;
    this.confirmKey = null;
    this.root.style.display = 'none';
    this.root.innerHTML = '';
  }

  private async apiRequest<T>(
    method: 'GET' | 'POST',
    path: string,
    body?: unknown
  ): Promise<{ ok: boolean; status: number; data: T & { ok?: boolean; error?: string; message?: string } }> {
    const token = this.cb.getAuthToken();
    if (!token) {
      return {
        ok: false,
        status: 401,
        data: { ok: false, error: 'Not signed in with an active admin session.' } as T & {
          ok: false;
          error: string;
        },
      };
    }
    try {
      const res = await fetch(path, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
      const json = (await res.json().catch(() => ({}))) as T & {
        ok?: boolean;
        error?: string;
        message?: string;
      };
      return { ok: res.ok && json.ok !== false, status: res.status, data: json };
    } catch (ex) {
      return {
        ok: false,
        status: 0,
        data: {
          ok: false,
          error: ex instanceof Error ? ex.message : 'Unable to reach server.',
        } as T & { ok: false; error: string },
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
      this.statusMsg = res.data.error || res.data.message || `Failed to load admin overview (${res.status}).`;
      this.statusKind = 'err';
    } else {
      this.players = Array.isArray(res.data.onlinePlayers) ? res.data.onlinePlayers : [];
      this.stats = res.data.stats ?? null;
    }
    this.render();
  }

  private async runAction(payload: AdminActionPayload, refreshAfter = false): Promise<boolean> {
    if (this.busy) return false;
    this.cb.onSfx?.('ui_click');
    this.busy = true;
    this.confirmKey = null;
    this.statusMsg = `Executing ${payload.action}...`;
    this.statusKind = 'info';
    this.render();

    const res = await this.apiRequest<{ message?: string }>('POST', '/api/admin/action', payload);
    this.busy = false;
    if (!this.visible) return res.ok;

    if (!res.ok) {
      this.statusMsg = res.data.error || res.data.message || `Admin action failed (${res.status}).`;
      this.statusKind = 'err';
      this.render();
      return false;
    }

    this.statusMsg = res.data.message || `Executed ${payload.action} successfully.`;
    this.statusKind = 'ok';
    this.cb.onLocalChat?.(`[Admin] ${this.statusMsg}`);
    if (refreshAfter) {
      await this.refreshOverview();
    } else {
      this.render();
    }
    return true;
  }

  private render(): void {
    if (!this.visible) return;
    this.root.innerHTML = '';

    // Titlebar with Golden Admin Crown
    const bar = document.createElement('div');
    bar.className = 'osrs-modal-titlebar';
    const titleSpan = document.createElement('span');
    titleSpan.className = 'osrs-admin-title-wrap';
    titleSpan.innerHTML = `${GOLD_CROWN_SVG}<span>Open OldRune — ${escapeHtml(t('admin.title'))}</span>`;

    const hdrActions = document.createElement('div');
    hdrActions.style.display = 'flex';
    hdrActions.style.alignItems = 'center';
    hdrActions.style.gap = '6px';

    const refreshBtn = document.createElement('button');
    refreshBtn.type = 'button';
    refreshBtn.className = 'osrs-stone-btn';
    refreshBtn.style.fontSize = '10px';
    refreshBtn.style.padding = '2px 7px';
    refreshBtn.textContent = this.loading ? 'Refreshing...' : 'Refresh';
    refreshBtn.disabled = this.loading || this.busy;
    refreshBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      void this.refreshOverview();
    });

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'osrs-close-x';
    closeBtn.textContent = 'X';
    closeBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.close();
    });
    hdrActions.append(refreshBtn, closeBtn);
    bar.append(titleSpan, hdrActions);
    this.root.appendChild(bar);

    // 4-Tab Bar
    const tabBar = document.createElement('div');
    tabBar.className = 'osrs-admin-tabs';
    const tabs: { id: AdminPanelTab; label: string }[] = [
      { id: 'players', label: `${t('admin.players')} (${this.players.length})` },
      { id: 'broadcast', label: t('admin.broadcast') },
      { id: 'world', label: `${t('admin.teleport')} & ${t('admin.spawn')}` },
      { id: 'health', label: 'Health' },
    ];
    for (const t of tabs) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `osrs-stone-btn${this.activeTab === t.id ? ' active' : ''}`;
      b.textContent = t.label;
      b.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.activeTab = t.id;
        this.confirmKey = null;
        this.render();
      });
      tabBar.appendChild(b);
    }
    this.root.appendChild(tabBar);

    const body = document.createElement('div');
    body.className = 'osrs-admin-body osrs-scroll';

    if (this.statusMsg) {
      const statusEl = document.createElement('div');
      statusEl.className = `osrs-security-status ${this.statusKind}`;
      statusEl.textContent = this.statusMsg;
      body.appendChild(statusEl);
    }

    if (this.activeTab === 'players') {
      this.renderPlayersTab(body);
    } else if (this.activeTab === 'broadcast') {
      this.renderBroadcastTab(body);
    } else if (this.activeTab === 'world') {
      this.renderWorldTab(body);
    } else {
      this.renderHealthTab(body);
    }

    this.root.appendChild(body);
  }

  private renderPlayersTab(body: HTMLElement): void {
    const filterRow = document.createElement('div');
    filterRow.className = 'osrs-admin-inline-row';

    const searchInput = document.createElement('input');
    searchInput.className = 'osrs-input';
    searchInput.type = 'text';
    searchInput.placeholder = 'Filter online players by name or zone...';
    searchInput.value = this.playerFilter;
    searchInput.style.flex = '1';
    searchInput.addEventListener('input', () => {
      this.playerFilter = searchInput.value;
      this.renderPlayerRows(listEl);
    });
    filterRow.appendChild(searchInput);
    body.appendChild(filterRow);

    const listEl = document.createElement('div');
    listEl.className = 'osrs-admin-player-list';
    this.renderPlayerRows(listEl);
    body.appendChild(listEl);

    // Quick Unban row
    const unbanForm = document.createElement('form');
    unbanForm.className = 'osrs-admin-inline-row';
    unbanForm.style.marginTop = '8px';
    unbanForm.style.borderTop = '1px solid #2b241c';
    unbanForm.style.paddingTop = '8px';

    const unbanInput = document.createElement('input');
    unbanInput.className = 'osrs-input';
    unbanInput.type = 'text';
    unbanInput.placeholder = 'Username to unban...';
    unbanInput.style.flex = '1';

    const unbanBtn = document.createElement('button');
    unbanBtn.type = 'submit';
    unbanBtn.className = 'osrs-stone-btn green';
    unbanBtn.textContent = 'Unban Account';
    unbanBtn.disabled = this.busy;

    unbanForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const target = unbanInput.value.trim();
      if (!target) return;
      unbanInput.value = '';
      void this.runAction({ action: 'unban', target }, false);
    });
    unbanForm.append(unbanInput, unbanBtn);
    body.appendChild(unbanForm);
  }

  private renderPlayerRows(container: HTMLElement): void {
    container.innerHTML = '';
    const q = this.playerFilter.trim().toLowerCase();
    const filtered = q
      ? this.players.filter(
          (p) => p.username.toLowerCase().includes(q) || p.zone.toLowerCase().includes(q)
        )
      : this.players;

    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'osrs-p11 osrs-shadow';
      empty.style.color = '#C9B992';
      empty.style.textAlign = 'center';
      empty.style.padding = '16px 0';
      empty.textContent = this.loading
        ? 'Loading online players...'
        : 'No matching online players.';
      container.appendChild(empty);
      return;
    }

    const now = Date.now();
    const selfLower = (this.cb.getSelfUsername?.() ?? '').toLowerCase();

    for (const p of filtered) {
      const card = document.createElement('div');
      card.className = 'osrs-admin-player-card';

      const isSelf = selfLower.length > 0 && p.username.toLowerCase() === selfLower;
      const isMuted = p.mutedUntil > now;
      const muteMinsLeft = isMuted ? Math.max(1, Math.ceil((p.mutedUntil - now) / 60_000)) : 0;

      const info = document.createElement('div');
      info.className = 'osrs-admin-player-meta';
      info.innerHTML =
        `<div class="osrs-b12 osrs-shadow" style="color:${p.isAdmin ? '#FFD848' : '#FFFFFF'}">` +
        `${p.isAdmin ? GOLD_CROWN_SVG : ''}${escapeHtml(p.username)}` +
        `${isSelf ? ' <span style="color:#00FF80;font-size:10px">(You)</span>' : ''}` +
        `${isMuted ? ` <span style="color:#FF7777;font-size:10px">[Muted ${muteMinsLeft}m]</span>` : ''}` +
        `</div>` +
        `<div class="osrs-p11 osrs-shadow" style="color:#C9B992">` +
        `Cb ${p.combatLevel} · HP ${p.hp}/${p.maxHp} · ${escapeHtml(p.zone)} (${Math.round(p.x)}, ${Math.round(p.z)} F${p.plane})` +
        `</div>`;

      const actions = document.createElement('div');
      actions.className = 'osrs-admin-player-actions';

      const mkBtn = (label: string, cls: string, onClick: () => void, title?: string) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `osrs-stone-btn ${cls}`;
        b.textContent = label;
        if (title) b.title = title;
        b.disabled = this.busy;
        b.addEventListener('click', onClick);
        return b;
      };

      if (!isSelf) {
        actions.appendChild(
          mkBtn('Tele-To', '', () => void this.runAction({ action: 'teleto', target: p.username }))
        );
        actions.appendChild(
          mkBtn('Summon', '', () => void this.runAction({ action: 'teletome', target: p.username }, true))
        );
        if (isMuted) {
          actions.appendChild(
            mkBtn('Unmute', 'green', () => void this.runAction({ action: 'unmute', target: p.username }, true))
          );
        } else {
          actions.appendChild(
            mkBtn('Mute 15m', '', () =>
              void this.runAction({ action: 'mute', target: p.username, value: '15', qty: 15 }, true)
            )
          );
        }
        actions.appendChild(
          mkBtn(t('admin.kick'), '', () => void this.runAction({ action: 'kick', target: p.username }, true))
        );

        const banKey = `ban:${p.username}`;
        const banArmed = this.confirmKey === banKey;
        actions.appendChild(
          mkBtn(
            banArmed ? `Confirm ${t('admin.ban')}` : t('admin.ban'),
            'red',
            () => {
              if (!banArmed) {
                this.confirmKey = banKey;
                this.render();
              } else {
                void this.runAction({ action: 'ban', target: p.username, reason: 'Banned by administrator.' }, true);
              }
            },
            'Permanently ban account and disconnect player'
          )
        );

        const rankAction = p.isAdmin ? 'demote' : 'promote';
        const rankKey = `${rankAction}:${p.username}`;
        const rankArmed = this.confirmKey === rankKey;
        actions.appendChild(
          mkBtn(
            rankArmed ? `Confirm ${p.isAdmin ? 'Demote' : 'Promote'}` : p.isAdmin ? 'Demote' : 'Promote',
            p.isAdmin ? '' : 'green',
            () => {
              if (!rankArmed) {
                this.confirmKey = rankKey;
                this.render();
              } else {
                void this.runAction({ action: rankAction, target: p.username }, true);
              }
            }
          )
        );
      } else {
        actions.appendChild(
          mkBtn('Heal', 'green', () => void this.runAction({ action: 'heal' }, true))
        );
        actions.appendChild(
          mkBtn(t('admin.godMode'), '', () => void this.runAction({ action: 'god' }))
        );
      }

      card.append(info, actions);
      container.appendChild(card);
    }
  }

  private renderBroadcastTab(body: HTMLElement): void {
    const info = document.createElement('div');
    info.className = 'osrs-p11 osrs-shadow';
    info.style.color = '#E6D8B5';
    info.style.lineHeight = '16px';
    info.textContent =
      'Send a global [Server Announcement] broadcast visible in gold to every online player across all regions.';
    body.appendChild(info);

    const form = document.createElement('form');
    form.className = 'osrs-security-form';

    const input = document.createElement('input');
    input.className = 'osrs-input';
    input.type = 'text';
    input.maxLength = 200;
    input.placeholder = 'Enter global server announcement...';
    input.value = this.broadcastDraft;
    input.addEventListener('input', () => {
      this.broadcastDraft = input.value;
      preview.textContent = `[Server Announcement] ${this.broadcastDraft.trim() || 'Your broadcast message appears here.'}`;
    });

    const preview = document.createElement('div');
    preview.className = 'osrs-admin-broadcast-preview osrs-b12 osrs-shadow';
    preview.textContent = `[Server Announcement] ${this.broadcastDraft.trim() || 'Your broadcast message appears here.'}`;

    const sendBtn = document.createElement('button');
    sendBtn.type = 'submit';
    sendBtn.className = 'osrs-stone-btn green';
    sendBtn.style.height = '30px';
    sendBtn.textContent = this.busy ? 'Broadcasting...' : 'Send Global Broadcast';
    sendBtn.disabled = this.busy;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text) {
        this.statusMsg = 'Enter a message to broadcast.';
        this.statusKind = 'err';
        this.render();
        return;
      }
      const ok = await this.runAction({ action: 'announce', value: text });
      if (ok) {
        this.broadcastDraft = '';
        this.render();
      }
    });

    form.append(input, preview, sendBtn);
    body.appendChild(form);

    // Quick preset buttons
    const presetsTitle = document.createElement('div');
    presetsTitle.className = 'osrs-settings-title';
    presetsTitle.style.marginTop = '10px';
    presetsTitle.textContent = 'Quick Templates';
    body.appendChild(presetsTitle);

    const presets = [
      'Welcome to Open OldRune! Explore the world or visit /wiki for guides.',
      'Server restart in 5 minutes for a quick update — please move to a safe area.',
      'Double XP event is live! Good luck on your drops, adventurers!',
    ];
    for (const preset of presets) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'osrs-stone-btn';
      btn.style.textAlign = 'left';
      btn.style.padding = '5px 8px';
      btn.style.fontSize = '10px';
      btn.textContent = preset;
      btn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.broadcastDraft = preset;
        this.render();
      });
      body.appendChild(btn);
    }
  }

  private renderWorldTab(body: HTMLElement): void {
    // 1. Self Quick Actions
    const quickSec = document.createElement('div');
    quickSec.className = 'osrs-admin-section';
    quickSec.innerHTML = '<div class="osrs-settings-title">Self Power Tools</div>';
    const quickRow = document.createElement('div');
    quickRow.className = 'osrs-admin-btn-grid';
    for (const [label, action, cls] of [
      ['Heal Full HP & Prayer', 'heal', 'green'],
      ['Max All Skills (99)', 'max', ''],
      ['Toggle God Mode', 'god', ''],
    ] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `osrs-stone-btn ${cls}`;
      b.textContent = label;
      b.disabled = this.busy;
      b.addEventListener('click', () => void this.runAction({ action }, true));
      quickRow.appendChild(b);
    }
    quickSec.appendChild(quickRow);

    // Admin Spectator / Invisible Fly toggle (1-click toggle for toggle_spectator!)
    const specBtn = document.createElement('button');
    specBtn.type = 'button';
    specBtn.dataset.adminSpectatorBtn = 'true';
    specBtn.className = `osrs-stone-btn osrs-admin-panel-btn${this.spectatorActive ? ' active green' : ''}`;
    specBtn.style.width = '100%';
    specBtn.style.marginTop = '4px';
    specBtn.textContent = this.spectatorActive
      ? `${t('admin.spectatorToggle')}: ${t('plugins.on')} (${t('spectator.exit')})`
      : `${t('admin.spectatorToggle')} (${t('plugins.off')})`;
    specBtn.title = t('spectator.controlsHint');
    specBtn.disabled = this.busy;
    specBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      if (this.spectatorToggleHandler) {
        this.spectatorToggleHandler();
        this.statusMsg = `${t('admin.spectatorToggle')} — ${t('spectator.controlsHint')}`;
        this.statusKind = 'ok';
        this.render();
      } else {
        void this.runAction({ action: 'god' });
      }
    });
    quickSec.appendChild(specBtn);
    body.appendChild(quickSec);

    // 2. Teleport Presets + Custom Coords
    const tpSec = document.createElement('div');
    tpSec.className = 'osrs-admin-section';
    tpSec.innerHTML = '<div class="osrs-settings-title">Teleport Presets</div>';
    const tpGrid = document.createElement('div');
    tpGrid.className = 'osrs-admin-tp-grid';
    for (const p of TELEPORT_PRESETS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'osrs-stone-btn';
      b.textContent = p.label;
      b.disabled = this.busy;
      b.addEventListener('click', () => void this.runAction({ action: 'tp', value: p.value }));
      tpGrid.appendChild(b);
    }
    tpSec.appendChild(tpGrid);

    const coordForm = document.createElement('form');
    coordForm.className = 'osrs-admin-inline-row';
    coordForm.style.marginTop = '6px';
    const xIn = document.createElement('input');
    xIn.className = 'osrs-input';
    xIn.type = 'number';
    xIn.placeholder = 'X';
    xIn.style.width = '72px';
    const zIn = document.createElement('input');
    zIn.className = 'osrs-input';
    zIn.type = 'number';
    zIn.placeholder = 'Z';
    zIn.style.width = '72px';
    const pIn = document.createElement('input');
    pIn.className = 'osrs-input';
    pIn.type = 'number';
    pIn.min = '0';
    pIn.max = '2';
    pIn.value = '0';
    pIn.placeholder = 'Plane';
    pIn.style.width = '54px';
    const tpGoBtn = document.createElement('button');
    tpGoBtn.type = 'submit';
    tpGoBtn.className = 'osrs-stone-btn green';
    tpGoBtn.textContent = 'Teleport Coords';
    tpGoBtn.disabled = this.busy;
    coordForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const x = Number(xIn.value);
      const z = Number(zIn.value);
      const plane = Math.max(0, Math.min(2, Number(pIn.value) || 0));
      if (!Number.isFinite(x) || !Number.isFinite(z)) return;
      void this.runAction({ action: 'tp', value: `${Math.round(x)} ${Math.round(z)} ${plane}` });
    });
    coordForm.append(xIn, zIn, pIn, tpGoBtn);
    tpSec.appendChild(coordForm);
    body.appendChild(tpSec);

    // 3. Give Item (Searchable across all 854 items!)
    const giveSec = document.createElement('div');
    giveSec.className = 'osrs-admin-section';
    giveSec.innerHTML = `<div class="osrs-settings-title">Give Item (${ALL_ITEMS.length} items)</div>`;

    const giveTop = document.createElement('div');
    giveTop.className = 'osrs-admin-inline-row';

    const itemSearch = document.createElement('input');
    itemSearch.className = 'osrs-input';
    itemSearch.type = 'text';
    itemSearch.placeholder = 'Search item name or ID (e.g. whip, shark, coins)...';
    itemSearch.value = this.itemQuery;
    itemSearch.style.flex = '1';

    const qtyInput = document.createElement('input');
    qtyInput.className = 'osrs-input';
    qtyInput.type = 'number';
    qtyInput.min = '1';
    qtyInput.max = '2147483647';
    qtyInput.value = this.giveQty;
    qtyInput.style.width = '76px';
    qtyInput.title = 'Quantity';
    qtyInput.addEventListener('input', () => {
      this.giveQty = qtyInput.value;
    });

    const targetInput = document.createElement('input');
    targetInput.className = 'osrs-input';
    targetInput.type = 'text';
    targetInput.placeholder = 'Target (blank = self)';
    targetInput.value = this.giveTarget;
    targetInput.style.width = '126px';
    targetInput.addEventListener('input', () => {
      this.giveTarget = targetInput.value;
    });

    giveTop.append(itemSearch, qtyInput, targetInput);
    giveSec.appendChild(giveTop);

    const resultsList = document.createElement('div');
    resultsList.className = 'osrs-admin-picker-list osrs-scroll';
    const renderItemResults = () => {
      resultsList.innerHTML = '';
      const q = this.itemQuery.trim().toLowerCase();
      const matches = q
        ? ALL_ITEMS.filter(
            (it) => it.name.toLowerCase().includes(q) || it.id.toLowerCase().includes(q)
          ).slice(0, 24)
        : ALL_ITEMS.slice(0, 18);

      for (const it of matches) {
        const row = document.createElement('div');
        row.className = `osrs-admin-picker-row${this.selectedItemId === it.id ? ' selected' : ''}`;
        const icon = document.createElement('img');
        icon.className = 'osrs-crisp';
        icon.width = 22;
        icon.height = 20;
        icon.src = spriteAtlas.getItemIconUrl(it.id);

        const label = document.createElement('span');
        label.className = 'osrs-p11 osrs-shadow';
        label.style.flex = '1';
        label.style.color = '#FFFFFF';
        label.textContent = `${it.name} (${it.id})`;

        const giveBtn = document.createElement('button');
        giveBtn.type = 'button';
        giveBtn.className = 'osrs-stone-btn green';
        giveBtn.style.padding = '2px 8px';
        giveBtn.style.fontSize = '10px';
        giveBtn.textContent = 'Give';
        giveBtn.disabled = this.busy;
        giveBtn.addEventListener('click', () => {
          this.selectedItemId = it.id;
          const qty = Math.max(1, Math.floor(Number(qtyInput.value) || 1));
          const target = targetInput.value.trim() || undefined;
          void this.runAction({ action: 'give', target, value: it.id, qty });
        });

        row.append(icon, label, giveBtn);
        resultsList.appendChild(row);
      }
    };
    itemSearch.addEventListener('input', () => {
      this.itemQuery = itemSearch.value;
      renderItemResults();
    });
    renderItemResults();
    giveSec.appendChild(resultsList);
    body.appendChild(giveSec);

    // 4. Set Skill Level
    const lvlSec = document.createElement('div');
    lvlSec.className = 'osrs-admin-section';
    lvlSec.innerHTML = '<div class="osrs-settings-title">Set Skill Level</div>';
    const lvlForm = document.createElement('form');
    lvlForm.className = 'osrs-admin-inline-row';

    const skillSel = document.createElement('select');
    skillSel.className = 'osrs-input';
    skillSel.style.flex = '1';
    for (const sid of SKILL_IDS) {
      const opt = document.createElement('option');
      opt.value = sid;
      opt.textContent = SKILL_META[sid].name;
      skillSel.appendChild(opt);
    }

    const lvlInput = document.createElement('input');
    lvlInput.className = 'osrs-input';
    lvlInput.type = 'number';
    lvlInput.min = '1';
    lvlInput.max = '99';
    lvlInput.value = '99';
    lvlInput.style.width = '64px';

    const lvlBtn = document.createElement('button');
    lvlBtn.type = 'submit';
    lvlBtn.className = 'osrs-stone-btn green';
    lvlBtn.textContent = 'Set Level';
    lvlBtn.disabled = this.busy;

    lvlForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const lvl = Math.max(1, Math.min(99, Math.floor(Number(lvlInput.value) || 1)));
      void this.runAction({ action: 'setlevel', value: `${skillSel.value} ${lvl}` });
    });
    lvlForm.append(skillSel, lvlInput, lvlBtn);
    lvlSec.appendChild(lvlForm);
    body.appendChild(lvlSec);

    // 5. Spawn NPC
    const npcSec = document.createElement('div');
    npcSec.className = 'osrs-admin-section';
    npcSec.innerHTML = `<div class="osrs-settings-title">Spawn NPC (${NPC_ARCHETYPES.length} types)</div>`;

    const npcSearch = document.createElement('input');
    npcSearch.className = 'osrs-input';
    npcSearch.type = 'text';
    npcSearch.placeholder = 'Search NPC name or ID (e.g. goblin, dragon, jad, guard)...';
    npcSearch.value = this.npcQuery;
    npcSearch.style.width = '100%';
    npcSec.appendChild(npcSearch);

    const npcList = document.createElement('div');
    npcList.className = 'osrs-admin-picker-list osrs-scroll';
    const renderNpcResults = () => {
      npcList.innerHTML = '';
      const q = this.npcQuery.trim().toLowerCase();
      const matches = q
        ? NPC_ARCHETYPES.filter(
            (n) => n.name.toLowerCase().includes(q) || n.typeId.toLowerCase().includes(q)
          ).slice(0, 20)
        : NPC_ARCHETYPES.slice(0, 12);
      for (const n of matches) {
        const row = document.createElement('div');
        row.className = 'osrs-admin-picker-row';
        const lbl = document.createElement('span');
        lbl.className = 'osrs-p11 osrs-shadow';
        lbl.style.flex = '1';
        lbl.style.color = '#FFFF88';
        lbl.textContent = `${n.name} (${n.typeId})${n.combatLevel ? ` · Lvl ${n.combatLevel}` : ''}`;

        const spBtn = document.createElement('button');
        spBtn.type = 'button';
        spBtn.className = 'osrs-stone-btn';
        spBtn.style.padding = '2px 8px';
        spBtn.style.fontSize = '10px';
        spBtn.textContent = 'Spawn';
        spBtn.disabled = this.busy;
        spBtn.addEventListener('click', () => {
          void this.runAction({ action: 'spawn', value: n.typeId });
        });
        row.append(lbl, spBtn);
        npcList.appendChild(row);
      }
    };
    npcSearch.addEventListener('input', () => {
      this.npcQuery = npcSearch.value;
      renderNpcResults();
    });
    renderNpcResults();
    npcSec.appendChild(npcList);
    body.appendChild(npcSec);
  }

  private renderHealthTab(body: HTMLElement): void {
    const s = this.stats;
    const grid = document.createElement('div');
    grid.className = 'osrs-admin-health-grid';

    const cells: [string, string, string][] = [
      ['Online Players', s ? s.online.toLocaleString('en-US') : '—', '#00FF80'],
      ['Total Accounts', s ? s.totalAccounts.toLocaleString('en-US') : '—', '#FFFF00'],
      [
        'Avg Tick',
        s ? `${s.avgTickMs.toFixed(2)} ms` : '—',
        s && s.avgTickMs > 80 ? '#FF5555' : '#00FF80',
      ],
      [
        'P99 Tick',
        s ? `${s.p99TickMs.toFixed(2)} ms` : '—',
        s && s.p99TickMs > 120 ? '#FF981F' : '#66CCFF',
      ],
      ['Memory RSS', s ? `${s.memoryRssMb.toFixed(1)} MB` : '—', '#E6D8B5'],
      ['Server Uptime', s ? formatUptime(s.uptimeSec) : '—', '#E6D8B5'],
    ];

    for (const [lbl, val, col] of cells) {
      const card = document.createElement('div');
      card.className = 'osrs-admin-stat-card';
      card.innerHTML =
        `<div class="osrs-p11 osrs-shadow" style="color:#C9B992">${escapeHtml(lbl)}</div>` +
        `<div class="osrs-b12 osrs-shadow" style="color:${col};font-size:15px;margin-top:3px">${escapeHtml(val)}</div>`;
      grid.appendChild(card);
    }
    body.appendChild(grid);

    if (this.cb.onStressBots) {
      const stressSec = document.createElement('div');
      stressSec.className = 'osrs-admin-section';
      stressSec.style.marginTop = '10px';
      stressSec.innerHTML = '<div class="osrs-settings-title">Admin Load Test Bots</div>';
      const row = document.createElement('div');
      row.className = 'osrs-admin-tp-grid';
      for (const [count, label] of [
        [0, 'Clear Bots (0)'],
        [50, '50 Bots'],
        [150, '150 Bots'],
        [250, '250 Bots'],
        [1000, '1,000 Bots'],
      ] as const) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `osrs-stone-btn${count === 0 ? ' red' : ''}`;
        b.textContent = label;
        b.addEventListener('click', () => {
          this.cb.onSfx?.('ui_click');
          this.cb.onStressBots?.(count);
        });
        row.appendChild(b);
      }
      stressSec.appendChild(row);
      body.appendChild(stressSec);
    }
  }

  destroy(): void {
    this.unsubLang();
    window.removeEventListener('keydown', this.keyHandler);
    this.root.remove();
  }
}
