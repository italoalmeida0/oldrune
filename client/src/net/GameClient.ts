// Tunnel-safe WebSocket Client, REST Auth (Email + TOTP 2FA + Reset + Admin), and Binary S2C_TICK Dispatcher

import {
  BINARY_PLAYER_META_VERSION,
  BINARY_SECTOR_TICK_VERSION,
  BINARY_SELF_TICK_VERSION,
  BINARY_TICK_VERSION,
  C2SMessage,
  S2CMessage,
  SkillId,
  TickFrame,
  decodePlayerMetaBinary,
  decodeSectorTickBinary,
  decodeSelfTickBinary,
  decodeTickBinary,
  getBinaryFrameVersion,
} from '../../../shared/index.js';
import { GameStore } from './GameStore.js';

export interface AuthApiResult {
  ok: boolean;
  token?: string;
  apiToken?: string;
  username?: string;
  accountId?: number;
  email?: string | null;
  totpEnabled?: boolean;
  isAdmin?: boolean;
  requires2FA?: boolean;
  challengeToken?: string;
  usedBackupCode?: boolean;
  backupCodesRemaining?: number;
  message?: string;
  error?: string;
  status: number;
}

export interface SimpleApiResult {
  ok: boolean;
  message?: string;
  error?: string;
  status: number;
}

export interface AccountSecurityInfo {
  ok: boolean;
  username?: string;
  email?: string | null;
  totpEnabled?: boolean;
  isAdmin?: boolean;
  backupCodesRemaining?: number;
  smtpConfigured?: boolean;
  error?: string;
  status: number;
}

export interface TotpSetupResult {
  ok: boolean;
  secret?: string;
  otpauthUri?: string;
  issuer?: string;
  accountName?: string;
  error?: string;
  status: number;
}

export interface TotpVerifyResult {
  ok: boolean;
  totpEnabled?: boolean;
  backupCodes?: string[];
  message?: string;
  error?: string;
  status: number;
}

export interface AdminOverviewPlayer {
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

export interface AdminOverviewResult {
  ok: boolean;
  onlinePlayers?: AdminOverviewPlayer[];
  stats?: {
    online: number;
    totalAccounts: number;
    avgTickMs: number;
    p99TickMs: number;
    memoryRssMb: number;
    uptimeSec: number;
  };
  error?: string;
  status: number;
}

export interface PublicStatsInfo {
  ok: boolean;
  onlinePlayers: number;
  totalAccounts: number;
  npcs: number;
  quests: number;
  skills: number;
  dungeons: number;
  items: number;
  uptimeSec: number;
}

export interface ServerHealthInfo {
  ok: boolean;
  onlineCount: number;
  humanCount: number;
  botCount: number;
  avgTickMs: number;
  uptimeSec: number;
}

export interface LevelUpNotice {
  skill: SkillId;
  newLevel: number;
  combatLevel: number;
}

export interface QuestCompleteNotice {
  questId: string;
  title: string;
  questPointsAwarded: number;
  rewardLines: string[];
}

export class GameClient {
  readonly store: GameStore;

  private ws: WebSocket | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private activeToken: string | null = null;
  private apiToken: string | null = null;
  private manualClose = false;
  private unloadSent = false;
  private visibilityListenerBound = false;
  private readonly handleVisibilityChange = (): void => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible' && this.isConnected()) {
      this.send({ t: 'ping', ts: Date.now() });
    }
  };

  private tickListeners = new Set<(frame: TickFrame) => void>();
  private messageListeners = new Set<(msg: S2CMessage) => void>();
  private sfxListeners = new Set<(sound: string, x?: number, z?: number) => void>();
  private levelUpListeners = new Set<(ev: LevelUpNotice) => void>();
  private questCompleteListeners = new Set<(ev: QuestCompleteNotice) => void>();

  constructor(store?: GameStore) {
    this.store = store ?? new GameStore();
  }

  // === REST Authentication, Account Security, Password Reset & Admin Helpers ===

  async registerAccount(
    username: string,
    password: string,
    skipTutorial?: boolean,
    email?: string
  ): Promise<AuthApiResult> {
    return this.postAuth('/api/register', {
      username: username.trim(),
      password,
      ...(email && email.trim() ? { email: email.trim() } : {}),
      ...(skipTutorial === true ? { skipTutorial: true } : {}),
    });
  }

  async loginAccount(
    username: string,
    password: string,
    totpCode?: string
  ): Promise<AuthApiResult> {
    return this.postAuth('/api/login', {
      username: username.trim(),
      password,
      ...(totpCode && totpCode.trim() ? { totpCode: totpCode.trim() } : {}),
    });
  }

  async verifyLogin2FA(challengeToken: string, totpCode: string): Promise<AuthApiResult> {
    return this.postAuth('/api/login', {
      challengeToken,
      totpCode: totpCode.trim(),
    });
  }

  private async postAuth(
    endpoint: '/api/register' | '/api/login',
    payload: Record<string, unknown>
  ): Promise<AuthApiResult> {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<AuthApiResult>;
      if (!res.ok) {
        const error = data.error ?? data.message ?? `Authentication failed (HTTP ${res.status})`;
        this.store.setAuthError(error);
        return { ok: false, error, status: res.status };
      }
      if (data.requires2FA) {
        this.store.setAuthError(null);
        return {
          ok: false,
          requires2FA: true,
          challengeToken: data.challengeToken,
          username: data.username,
          message: data.message ?? 'Two-factor authentication code required.',
          status: res.status,
        };
      }
      if (data.ok === false) {
        const error = data.error ?? data.message ?? 'Authentication failed.';
        this.store.setAuthError(error);
        return { ok: false, error, status: res.status };
      }
      this.store.setAuthError(null);
      this.unloadSent = false;
      const bearer = data.apiToken ?? data.token ?? null;
      if (bearer) {
        this.apiToken = bearer;
        this.store.apiToken = bearer;
      }
      if (data.email !== undefined) this.store.email = data.email ?? null;
      if (data.totpEnabled !== undefined) this.store.totpEnabled = Boolean(data.totpEnabled);
      if (data.isAdmin !== undefined) this.store.isAdmin = Boolean(data.isAdmin);
      return {
        ok: true,
        token: data.token,
        apiToken: data.apiToken ?? data.token,
        username: data.username,
        accountId: data.accountId,
        email: data.email,
        totpEnabled: data.totpEnabled,
        isAdmin: data.isAdmin,
        usedBackupCode: data.usedBackupCode,
        backupCodesRemaining: data.backupCodesRemaining,
        message: data.message,
        status: res.status,
      };
    } catch {
      const error = 'Unable to reach the Open OldRune server. Please check your connection.';
      this.store.setAuthError(error);
      return { ok: false, error, status: 0 };
    }
  }

  private authHeaders(): Record<string, string> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const bearer = this.apiToken ?? this.activeToken;
    if (bearer) headers.Authorization = `Bearer ${bearer}`;
    return headers;
  }

  async forgotPassword(email: string): Promise<SimpleApiResult> {
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<SimpleApiResult>;
      return {
        ok: res.ok && data.ok !== false,
        message: data.message,
        error: data.error,
        status: res.status,
      };
    } catch {
      return { ok: false, error: 'Unable to reach the Open OldRune server.', status: 0 };
    }
  }

  async resetPassword(payload: {
    token?: string;
    email?: string;
    code?: string;
    newPassword: string;
  }): Promise<SimpleApiResult> {
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<SimpleApiResult>;
      return {
        ok: res.ok && data.ok !== false,
        message: data.message,
        error: data.error,
        status: res.status,
      };
    } catch {
      return { ok: false, error: 'Unable to reach the Open OldRune server.', status: 0 };
    }
  }

  async fetchAccountSecurity(): Promise<AccountSecurityInfo> {
    try {
      const res = await fetch('/api/account/security', { headers: this.authHeaders() });
      const data = (await res.json().catch(() => ({}))) as Partial<AccountSecurityInfo>;
      if (res.ok && data.ok !== false) {
        if (data.email !== undefined) this.store.email = data.email ?? null;
        if (data.totpEnabled !== undefined) this.store.totpEnabled = Boolean(data.totpEnabled);
        if (data.isAdmin !== undefined) this.store.isAdmin = Boolean(data.isAdmin);
      }
      return { ok: res.ok && data.ok !== false, ...data, status: res.status };
    } catch {
      return { ok: false, error: 'Unable to load account security settings.', status: 0 };
    }
  }

  async updateAccountEmail(email: string, password?: string): Promise<SimpleApiResult & { email?: string }> {
    try {
      const res = await fetch('/api/account/email', {
        method: 'POST',
        headers: this.authHeaders(),
        body: JSON.stringify({ email: email.trim(), ...(password ? { password } : {}) }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<SimpleApiResult & { email?: string }>;
      if (res.ok && data.ok !== false && data.email) {
        this.store.email = data.email;
      }
      return { ok: res.ok && data.ok !== false, ...data, status: res.status };
    } catch {
      return { ok: false, error: 'Unable to update email address.', status: 0 };
    }
  }

  async changeAccountPassword(
    currentPassword: string,
    newPassword: string
  ): Promise<SimpleApiResult & { token?: string; apiToken?: string }> {
    try {
      const res = await fetch('/api/account/change-password', {
        method: 'POST',
        headers: this.authHeaders(),
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<
        SimpleApiResult & { token?: string; apiToken?: string }
      >;
      const nextBearer = data.apiToken ?? data.token;
      if (res.ok && data.ok !== false && nextBearer) {
        this.apiToken = nextBearer;
        this.store.apiToken = nextBearer;
      }
      return { ok: res.ok && data.ok !== false, ...data, status: res.status };
    } catch {
      return { ok: false, error: 'Unable to change password.', status: 0 };
    }
  }

  async setup2FA(): Promise<TotpSetupResult> {
    try {
      const res = await fetch('/api/account/2fa/setup', {
        method: 'POST',
        headers: this.authHeaders(),
        body: '{}',
      });
      const data = (await res.json().catch(() => ({}))) as Partial<TotpSetupResult>;
      return { ok: res.ok && data.ok !== false, ...data, status: res.status };
    } catch {
      return { ok: false, error: 'Unable to start 2FA setup.', status: 0 };
    }
  }

  async verify2FA(code: string): Promise<TotpVerifyResult> {
    try {
      const res = await fetch('/api/account/2fa/verify', {
        method: 'POST',
        headers: this.authHeaders(),
        body: JSON.stringify({ code: code.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<TotpVerifyResult>;
      if (res.ok && data.ok !== false) {
        this.store.totpEnabled = true;
      }
      return { ok: res.ok && data.ok !== false, ...data, status: res.status };
    } catch {
      return { ok: false, error: 'Unable to verify 2FA code.', status: 0 };
    }
  }

  async disable2FA(password: string, code: string): Promise<SimpleApiResult> {
    try {
      const res = await fetch('/api/account/2fa/disable', {
        method: 'POST',
        headers: this.authHeaders(),
        body: JSON.stringify({ password, code: code.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<SimpleApiResult>;
      if (res.ok && data.ok !== false) {
        this.store.totpEnabled = false;
      }
      return { ok: res.ok && data.ok !== false, ...data, status: res.status };
    } catch {
      return { ok: false, error: 'Unable to disable 2FA.', status: 0 };
    }
  }

  async fetchAdminOverview(): Promise<AdminOverviewResult> {
    try {
      const res = await fetch('/api/admin/overview', { headers: this.authHeaders() });
      const data = (await res.json().catch(() => ({}))) as Partial<AdminOverviewResult>;
      return { ok: res.ok && data.ok !== false, ...data, status: res.status };
    } catch {
      return { ok: false, error: 'Unable to reach admin endpoint.', status: 0 };
    }
  }

  async postAdminAction(payload: {
    action: string;
    target?: string;
    value?: string | number;
    qty?: number;
    reason?: string;
  }): Promise<SimpleApiResult> {
    try {
      const res = await fetch('/api/admin/action', {
        method: 'POST',
        headers: this.authHeaders(),
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<SimpleApiResult>;
      return { ok: res.ok && data.ok !== false, ...data, status: res.status };
    } catch {
      return { ok: false, error: 'Unable to execute admin action.', status: 0 };
    }
  }

  async fetchStats(): Promise<PublicStatsInfo | null> {
    try {
      const res = await fetch('/api/stats');
      if (!res.ok) return null;
      return (await res.json()) as PublicStatsInfo;
    } catch {
      return null;
    }
  }

  async fetchHealth(): Promise<ServerHealthInfo | null> {
    try {
      const res = await fetch('/api/health');
      if (!res.ok) return null;
      const d = (await res.json()) as Partial<ServerHealthInfo & { status?: string }>;
      return {
        ok: d.status === 'ok' || Boolean(d.ok),
        onlineCount: d.onlineCount ?? 0,
        humanCount: d.humanCount ?? 0,
        botCount: d.botCount ?? 0,
        avgTickMs: d.avgTickMs ?? 0,
        uptimeSec: d.uptimeSec ?? 0,
      };
    } catch {
      return null;
    }
  }

  // === Tunnel-Safe WebSocket Lifecycle ===

  buildWsUrl(token?: string): string {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const base = `${proto}//${window.location.host}/ws`;
    return token ? `${base}?token=${encodeURIComponent(token)}` : base;
  }

  connectWithToken(token: string): void {
    this.unloadSent = false;
    this.activeToken = token;
    this.openSocket(this.buildWsUrl(token), () => {
      // Send explicit auth token handshake immediately on open (server accepts query OR json handshake)
      this.sendRaw({ t: 'auth_token', token });
    });
  }

  connectWithCredentials(
    mode: 'login' | 'register',
    username: string,
    password: string,
    skipTutorial?: boolean
  ): void {
    this.unloadSent = false;
    this.activeToken = null;
    this.openSocket(this.buildWsUrl(), () => {
      if (mode === 'register') {
        this.send({
          t: 'auth_register',
          username,
          password,
          ...(skipTutorial ? { skipTutorial: true } : {}),
        });
      } else {
        this.send({ t: 'auth_login', username, password });
      }
    });
  }

  private openSocket(url: string, onOpenHandshake: () => void): void {
    this.closeSocket(false);
    this.manualClose = false;
    this.unloadSent = false;
    this.store.setConnectionStatus('connecting');
    this.store.setAuthError(null);

    const ws = new WebSocket(url);
    ws.binaryType = 'arraybuffer';
    this.ws = ws;

    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.store.setConnectionStatus('connected');
      onOpenHandshake();
      this.startPingLoop();
    };

    ws.onmessage = (event: MessageEvent) => {
      if (this.ws !== ws) return;
      if (event.data instanceof ArrayBuffer) {
        this.handleBinaryFrame(event.data);
      } else if (typeof event.data === 'string') {
        this.handleTextFrame(event.data);
      } else if (event.data instanceof Blob) {
        event.data.arrayBuffer().then((buf) => this.handleBinaryFrame(buf)).catch(() => {});
      }
    };

    ws.onerror = () => {
      if (this.ws !== ws) return;
      if (!this.store.loggedIn) {
        this.store.setAuthError('Connection lost to Open OldRune World 1.');
      }
    };

    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.stopPingLoop();
      this.ws = null;
      this.store.setConnectionStatus('disconnected');
      if (!this.manualClose && this.store.loggedIn) {
        this.store.pushChat({
          channel: 'alert',
          text: 'Connection lost — please log back in to continue.',
          ts: Date.now(),
        });
      }
    };
  }

  disconnect(): void {
    this.manualClose = true;
    this.activeToken = null;
    this.apiToken = null;
    this.closeSocket(true);
    this.store.resetSession();
    this.store.setConnectionStatus('disconnected');
  }

  logout(): void {
    if (this.isConnected()) {
      this.send({ t: 'logout' });
    }
    this.manualClose = true;
    this.unloadSent = false;
    this.activeToken = null;
    this.apiToken = null;
    this.closeSocket(false);
    this.store.resetSession();
    this.store.setConnectionStatus('disconnected');
  }

  /**
   * Idempotent unload disconnect called from `pagehide` and `beforeunload`:
   * immediately sends WS `{ t: 'logout' }`, closes socket, and fires a keepalive
   * `POST /api/logout` (with `navigator.sendBeacon` fallback) so the player drops
   * offline in < 50ms when closing the tab (while preserving 10s X-log if in combat).
   */
  logoutOnUnload(): void {
    if (this.unloadSent) return;
    const token = this.getApiToken();
    const hasActiveSession =
      this.ws !== null || Boolean(token) || this.store.loggedIn;
    if (!hasActiveSession) return;

    this.unloadSent = true;
    this.manualClose = true;
    this.stopPingLoop();

    if (this.ws) {
      const sock = this.ws;
      this.ws = null;
      try {
        if (sock.readyState === WebSocket.OPEN) {
          sock.send(JSON.stringify({ t: 'logout' }));
        }
      } catch {
        // ignore send errors during page teardown
      }
      try {
        if (sock.readyState === WebSocket.OPEN || sock.readyState === WebSocket.CONNECTING) {
          sock.close(1000, 'Tab closed');
        }
      } catch {
        // ignore close errors during page teardown
      }
    }

    if (!token) return;

    const payload = JSON.stringify({ token });
    const trySendBeacon = (): void => {
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
          const blob = new Blob([payload], { type: 'application/json' });
          navigator.sendBeacon('/api/logout', blob);
        }
      } catch {
        // ignore beacon errors
      }
    };

    try {
      if (typeof fetch === 'function') {
        void fetch('/api/logout', {
          method: 'POST',
          keepalive: true,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: payload,
        }).catch(() => {
          trySendBeacon();
        });
      } else {
        trySendBeacon();
      }
    } catch {
      trySendBeacon();
    }
  }

  private closeSocket(immediate: boolean): void {
    this.stopPingLoop();
    if (this.ws) {
      const old = this.ws;
      this.ws = null;
      try {
        if (immediate || old.readyState === WebSocket.OPEN || old.readyState === WebSocket.CONNECTING) {
          old.close(1000, 'Client disconnect');
        }
      } catch {
        // Ignore close errors
      }
    }
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    this.pingTimer = setInterval(() => {
      if (this.isConnected()) {
        this.send({ t: 'ping', ts: Date.now() });
      }
    }, 4000);
    if (typeof document !== 'undefined' && !this.visibilityListenerBound) {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
      this.visibilityListenerBound = true;
    }
  }

  private stopPingLoop(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (typeof document !== 'undefined' && this.visibilityListenerBound) {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      this.visibilityListenerBound = false;
    }
  }

  isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  getActiveToken(): string | null {
    return this.activeToken;
  }

  getApiToken(): string | null {
    return this.apiToken ?? this.activeToken;
  }

  setApiToken(token: string | null): void {
    this.apiToken = token;
    this.store.apiToken = token;
  }

  send(msg: C2SMessage): boolean {
    return this.sendRaw(msg);
  }

  sendSkipTutorial(): boolean {
    return this.send({ t: 'skip_tutorial' });
  }

  sendRaw(payload: unknown): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    try {
      this.ws.send(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  // === Incoming Frame Dispatch ===

  private handleBinaryFrame(buf: ArrayBuffer): void {
    const ver = getBinaryFrameVersion(buf);
    if (ver === 0) return;
    try {
      if (ver === BINARY_TICK_VERSION) {
        const frame = decodeTickBinary(buf);
        this.store.applyTickFrame(frame);
        for (const fn of this.tickListeners) fn(frame);
      } else if (ver === BINARY_SECTOR_TICK_VERSION) {
        const sector = decodeSectorTickBinary(buf);
        const { frame, missingMetaIds } = this.store.applySectorTick(sector);
        if (missingMetaIds.length > 0) {
          this.send({ t: 'meta_req', ids: missingMetaIds });
        }
        for (const fn of this.tickListeners) fn(frame);
      } else if (ver === BINARY_SELF_TICK_VERSION) {
        const selfFrame = decodeSelfTickBinary(buf);
        const frame = this.store.applySelfTick(selfFrame);
        for (const fn of this.tickListeners) fn(frame);
      } else if (ver === BINARY_PLAYER_META_VERSION) {
        const entries = decodePlayerMetaBinary(buf);
        this.store.applyPlayerMetaBatch(entries);
      }
    } catch (err) {
      console.error(`[GameClient] Failed to decode binary frame v${ver}:`, err);
    }
  }

  private handleTextFrame(raw: string): void {
    let msg: S2CMessage;
    try {
      msg = JSON.parse(raw) as S2CMessage;
    } catch {
      return;
    }
    this.store.applyServerMessage(msg);

    if (msg.t === 'sfx') {
      for (const fn of this.sfxListeners) fn(msg.sound, msg.x, msg.z);
    } else if (msg.t === 'level_up') {
      const notice: LevelUpNotice = {
        skill: msg.skill,
        newLevel: msg.newLevel,
        combatLevel: msg.combatLevel,
      };
      for (const fn of this.levelUpListeners) fn(notice);
    } else if (msg.t === 'quest_complete') {
      const notice: QuestCompleteNotice = {
        questId: msg.questId,
        title: msg.title,
        questPointsAwarded: msg.questPointsAwarded,
        rewardLines: msg.rewardLines,
      };
      for (const fn of this.questCompleteListeners) fn(notice);
    }

    for (const fn of this.messageListeners) fn(msg);
  }

  // === Typed Subscriptions ===

  onTick(listener: (frame: TickFrame) => void): () => void {
    this.tickListeners.add(listener);
    return () => this.tickListeners.delete(listener);
  }

  onMessage(listener: (msg: S2CMessage) => void): () => void {
    this.messageListeners.add(listener);
    return () => this.messageListeners.delete(listener);
  }

  onSfx(listener: (sound: string, x?: number, z?: number) => void): () => void {
    this.sfxListeners.add(listener);
    return () => this.sfxListeners.delete(listener);
  }

  onLevelUp(listener: (ev: LevelUpNotice) => void): () => void {
    this.levelUpListeners.add(listener);
    return () => this.levelUpListeners.delete(listener);
  }

  onQuestComplete(listener: (ev: QuestCompleteNotice) => void): () => void {
    this.questCompleteListeners.add(listener);
    return () => this.questCompleteListeners.delete(listener);
  }
}
