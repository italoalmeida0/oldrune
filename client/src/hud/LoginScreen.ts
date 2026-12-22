// Open OldRune — Classic Login Screen (Flaming Twin Stone Pillars, Email Registration, 2FA,
// Forgot / Reset Password) & "Click Here to Play" Welcome Screen

import { MAX_QUEST_POINTS, QUESTS } from '../../../shared/quests.js';
import { PRAYERS } from '../../../shared/prayers.js';
import { SPELLS } from '../../../shared/spells.js';
import { MUSIC_TRACK_LIST } from '../audio/musicTracks.js';
import { localizeAuthError, tExtra, type ExtraStringKey } from '../i18n/extraStrings.js';
import { formatNumber, getLang, getLangMeta, onLangChange, t } from '../i18n/index.js';
import { renderHudIcon } from '../shared/hudSvgIcons.js';
import type { AuthResponse, WelcomeAccountSummary } from './hudTypes.js';
import { createLangSwitcher, escapeHtml } from './hudTypes.js';
import {
  getUiMode,
  isAutoDetectedMobile,
  isMobileMode,
  onUiModeChange,
  setUiMode,
  type UiMode,
} from './uiMode.js';

export type LoginScreenMode =
  | 'landing'
  | 'login'
  | 'register'
  | '2fa'
  | 'forgot'
  | 'reset'
  | 'welcome';

export interface LoginScreenCallbacks {
  onLogin: (
    username: string,
    password: string,
    opts?: { totpCode?: string; challengeToken?: string }
  ) => Promise<AuthResponse>;
  onRegister: (
    username: string,
    password: string,
    skipTutorial?: boolean,
    email?: string
  ) => Promise<AuthResponse>;
  onEnterWorld: () => void;
  onToggleMute: () => void;
  onSfx?: (sound: string) => void;
}

const SIMPLE_EMAIL_RE = /^[^\s@<>(),;:"[\]\\]+@[^\s@<>(),;:"[\]\\]+\.[^\s@<>(),;:"[\]\\]{2,}$/;

interface EmberParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
}

export class LoginScreen {
  readonly root: HTMLDivElement;
  private readonly stage: HTMLDivElement;
  private readonly bgCanvas: HTMLCanvasElement;
  private readonly boxContainer: HTMLDivElement;
  private readonly homeNavLink: HTMLAnchorElement;
  private readonly bannerSubtitleEl: HTMLDivElement;
  private readonly worldPill: HTMLButtonElement;
  private readonly muteBtn: HTMLButtonElement;
  private mutedState = false;
  private langSwitcherHandle: { el: HTMLDivElement; destroy: () => void };

  private mode: LoginScreenMode = 'landing';
  private visible = true;
  private busy = false;
  private onlineCount = 0;
  private tickMs = 0;
  private statusMessage = '';
  private statusKey: { source: 't' | 'extra'; key: string; params?: Record<string, string | number> } | null = null;
  private statusRawError: { raw?: string; fallbackKey: ExtraStringKey } | null = null;
  private statusIsError = false;
  private statusIsSuccess = false;
  private restoringSession = false;
  private keepSignedIn = true;
  private welcomeSummary: WelcomeAccountSummary | null = null;
  private pending2fa: { username: string; password: string; challengeToken: string } | null = null;
  private forgotEmailDraft = '';
  private urlResetToken: string | null = null;

  private embers: EmberParticle[] = [];
  private rafId: number | null = null;
  private lastFrameTs = 0;
  private resizeHandler: () => void;
  private unsubUiMode: () => void;
  private unsubLang: () => void;

  constructor(parent: HTMLElement, private readonly cb: LoginScreenCallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'osrs-login-overlay';

    this.stage = document.createElement('div');
    this.stage.className = 'osrs-login-stage';

    this.bgCanvas = document.createElement('canvas');
    this.bgCanvas.width = 765;
    this.bgCanvas.height = 503;
    this.bgCanvas.className = 'osrs-login-bg-canvas osrs-crisp';
    this.stage.appendChild(this.bgCanvas);

    // Subtle top-right site navigation links (Language Switcher + Home & Wiki)
    const navLinks = document.createElement('div');
    navLinks.className = 'osrs-login-nav-links';
    this.langSwitcherHandle = createLangSwitcher({ compact: true, onSfx: this.cb.onSfx });
    this.homeNavLink = document.createElement('a');
    this.homeNavLink.className = 'osrs-stone-btn osrs-login-nav-link';
    this.homeNavLink.href = '/';
    this.homeNavLink.textContent = t('wiki.home');
    const wikiLink = document.createElement('a');
    wikiLink.className = 'osrs-stone-btn osrs-login-nav-link';
    wikiLink.href = '/wiki';
    wikiLink.target = '_blank';
    wikiLink.rel = 'noopener noreferrer';
    wikiLink.textContent = tExtra('login.wikiLabel');
    navLinks.append(this.langSwitcherHandle.el, this.homeNavLink, wikiLink);
    this.stage.appendChild(navLinks);

    // Carved stone banner across top center
    const banner = document.createElement('div');
    banner.className = 'osrs-login-banner';
    const titleEl = document.createElement('div');
    titleEl.className = 'osrs-login-title';
    titleEl.textContent = 'OPEN OLDRUNE';
    this.bannerSubtitleEl = document.createElement('div');
    this.bannerSubtitleEl.className = 'osrs-login-subtitle';
    this.bannerSubtitleEl.textContent = tExtra('login.subtitle');
    banner.append(titleEl, this.bannerSubtitleEl);
    this.stage.appendChild(banner);

    // Central dynamic container (Landing / Login / Register / Welcome)
    this.boxContainer = document.createElement('div');
    this.boxContainer.className = 'osrs-login-box-wrap';
    this.stage.appendChild(this.boxContainer);

    // Bottom footer (World status + Music speaker toggle)
    const footer = document.createElement('div');
    footer.className = 'osrs-login-footer';
    footer.style.flexWrap = 'wrap';
    footer.style.gap = '6px';
    footer.style.maxWidth = '100%';
    footer.style.boxSizing = 'border-box';

    this.worldPill = document.createElement('button');
    this.worldPill.type = 'button';
    this.worldPill.className = 'osrs-stone-btn';
    this.worldPill.style.padding = '3px 8px';
    this.worldPill.style.fontSize = '11px';
    this.worldPill.style.maxWidth = '100%';
    this.worldPill.style.minWidth = '0';
    this.worldPill.style.whiteSpace = 'nowrap';
    this.worldPill.style.overflow = 'hidden';
    this.worldPill.style.textOverflow = 'ellipsis';
    this.worldPill.style.boxSizing = 'border-box';
    footer.appendChild(this.worldPill);

    this.muteBtn = document.createElement('button');
    this.muteBtn.type = 'button';
    this.muteBtn.className = 'osrs-stone-btn';
    this.muteBtn.style.padding = '3px 8px';
    this.muteBtn.style.fontSize = '11px';
    this.muteBtn.style.maxWidth = '100%';
    this.muteBtn.style.minWidth = '0';
    this.muteBtn.style.whiteSpace = 'nowrap';
    this.muteBtn.style.boxSizing = 'border-box';
    this.muteBtn.style.display = 'inline-flex';
    this.muteBtn.style.alignItems = 'center';
    this.muteBtn.style.gap = '5px';
    this.muteBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.cb.onToggleMute();
    });
    footer.appendChild(this.muteBtn);

    this.stage.appendChild(footer);
    this.root.appendChild(this.stage);
    parent.appendChild(this.root);

    this.resizeHandler = () => {
      this.fitStage();
      this.refreshStaticChrome();
    };
    window.addEventListener('resize', this.resizeHandler);
    this.unsubUiMode = onUiModeChange(() => {
      this.fitStage();
      if (this.visible) this.renderMode();
    });
    this.unsubLang = onLangChange(() => {
      this.refreshStaticChrome();
      if (this.visible) this.renderMode();
    });
    this.refreshStaticChrome();
    this.fitStage();
    try {
      const savedKeep = localStorage.getItem('oldrune_keep_signed_in');
      if (savedKeep === '0') this.keepSignedIn = false;
    } catch {
      // ignore storage errors
    }
    // Auto-open Reset Password flow when arriving from email link (?reset_token=...)
    try {
      const qs = new URLSearchParams(window.location.search);
      const tok = qs.get('reset_token')?.trim();
      if (tok) {
        this.urlResetToken = tok;
        this.mode = 'reset';
      }
    } catch {
      // ignore URL parsing issues
    }
    this.renderMode();
    this.startFlameLoop();
    void this.pollServerHealth();
  }

  private async pollServerHealth(): Promise<void> {
    try {
      const res = await fetch('/api/health');
      if (!res.ok) return;
      const data = (await res.json()) as {
        online?: number;
        onlineCount?: number;
        players?: number;
        avgTickMs?: number;
        tickMs?: number;
        lastTickMs?: number;
      };
      this.setWorldStatus(
        data.online ?? data.onlineCount ?? data.players ?? this.onlineCount,
        data.avgTickMs ?? data.tickMs ?? data.lastTickMs ?? this.tickMs
      );
    } catch {
      // Server may not be reachable yet during static render
    }
  }

  private fitStage(): void {
    if (isMobileMode()) {
      this.stage.style.transform = '';
      return;
    }
    const scaleX = (window.innerWidth - 16) / 765;
    const scaleY = (window.innerHeight - 16) / 503;
    const scale = Math.max(0.55, Math.min(1.6, Math.min(scaleX, scaleY)));
    this.stage.style.transform = `scale(${scale.toFixed(3)})`;
  }

  private clearStatus(): void {
    this.statusMessage = '';
    this.statusKey = null;
    this.statusRawError = null;
    this.statusIsError = false;
    this.statusIsSuccess = false;
  }

  private setStatusT(key: string, kind: 'info' | 'err' | 'ok' = 'err', params?: Record<string, string | number>): void {
    this.statusKey = { source: 't', key, params };
    this.statusRawError = null;
    this.statusMessage = t(key, params);
    this.statusIsError = kind === 'err';
    this.statusIsSuccess = kind === 'ok';
  }

  private setStatusExtra(
    key: ExtraStringKey,
    kind: 'info' | 'err' | 'ok' = 'err',
    params?: Record<string, string | number>
  ): void {
    this.statusKey = { source: 'extra', key, params };
    this.statusRawError = null;
    this.statusMessage = tExtra(key, params);
    this.statusIsError = kind === 'err';
    this.statusIsSuccess = kind === 'ok';
  }

  private setStatusRaw(raw: string | undefined, fallbackKey: ExtraStringKey, kind: 'info' | 'err' | 'ok' = 'err'): void {
    this.statusKey = null;
    this.statusRawError = { raw, fallbackKey };
    this.statusMessage = localizeAuthError(raw, fallbackKey);
    this.statusIsError = kind === 'err';
    this.statusIsSuccess = kind === 'ok';
  }

  private getResolvedStatusMessage(): string {
    if (this.statusKey) {
      return this.statusKey.source === 't'
        ? t(this.statusKey.key, this.statusKey.params)
        : tExtra(this.statusKey.key as ExtraStringKey, this.statusKey.params);
    }
    if (this.statusRawError) {
      return localizeAuthError(this.statusRawError.raw, this.statusRawError.fallbackKey);
    }
    return this.statusMessage;
  }

  private refreshStaticChrome(): void {
    this.homeNavLink.textContent = t('wiki.home');
    this.bannerSubtitleEl.textContent = tExtra('login.subtitle');
    const narrow = typeof window !== 'undefined' && window.innerWidth <= 440;
    const prefix = narrow ? tExtra('login.worldShort') : tExtra('login.worldPrefix');
    const tickPart = narrow ? `${this.tickMs.toFixed(1)}ms` : `Tick: ${this.tickMs.toFixed(1)}ms`;
    this.worldPill.textContent = `${prefix} · ${t('login.playersOnline', {
      count: formatNumber(this.onlineCount),
    })} | ${tickPart}`;
    this.muteBtn.innerHTML = this.mutedState
      ? `${renderHudIcon('volumeMute', 13)}<span>${escapeHtml(tExtra('login.musicMuted'))}</span>`
      : `${renderHudIcon('musicNote', 13)}<span>${escapeHtml(tExtra('login.musicOn'))}</span>`;
  }

  private buildUiModeToggle(): HTMLDivElement {
    const curMode = getUiMode();
    const autoMode: UiMode = isAutoDetectedMobile() ? 'mobile' : 'desktop';

    const row = document.createElement('div');
    row.className = 'osrs-login-mode-row';

    const lbl = document.createElement('span');
    lbl.className = 'osrs-p11 osrs-shadow';
    lbl.style.color = '#E6D8B5';
    lbl.textContent = `${t('settings.uiMode')}:`;
    row.appendChild(lbl);

    const group = document.createElement('div');
    group.className = 'osrs-login-mode-group';

    const options: { id: UiMode; label: string; icon: 'desktop' | 'mobile' }[] = [
      { id: 'desktop', label: t('login.desktopMode'), icon: 'desktop' },
      { id: 'mobile', label: t('login.mobileMode'), icon: 'mobile' },
    ];
    for (const opt of options) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.uiModeBtn = opt.id;
      btn.className = `osrs-stone-btn osrs-login-mode-btn${curMode === opt.id ? ' active' : ''}`;
      const autoBadge =
        autoMode === opt.id ? `<span class="osrs-auto-badge">${escapeHtml(tExtra('common.auto'))}</span>` : '';
      btn.innerHTML = `${renderHudIcon(opt.icon, 12)}<span>${escapeHtml(opt.label)}</span>${autoBadge}`;
      btn.title = opt.id === 'mobile' ? tExtra('login.mobileTip') : tExtra('login.desktopTip');
      btn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        setUiMode(opt.id, true);
      });
      group.appendChild(btn);
    }

    row.appendChild(group);
    return row;
  }

  setWorldStatus(onlineCount: number, tickMs: number): void {
    this.onlineCount = onlineCount;
    this.tickMs = tickMs;
    this.refreshStaticChrome();
  }

  setMuted(muted: boolean): void {
    this.mutedState = muted;
    this.refreshStaticChrome();
  }

  setError(msg: string): void {
    this.restoringSession = false;
    this.setStatusRaw(msg, 'login.errUnreachable', 'err');
    this.busy = false;
    this.renderMode();
  }

  getKeepSignedIn(): boolean {
    return this.keepSignedIn;
  }

  setRestoringSession(restoring: boolean, notice = '', isError = false): void {
    this.restoringSession = restoring;
    if (restoring) {
      if (notice) {
        this.setStatusRaw(notice, 'login.errUnreachable', 'info');
      } else {
        this.setStatusT('login.restoringSession', 'info');
      }
    } else if (notice) {
      this.setStatusRaw(notice, 'login.errUnreachable', isError ? 'err' : 'ok');
    } else if (
      this.statusKey?.key === 'login.restoringSession' ||
      this.statusMessage === 'Restoring session...' ||
      this.statusMessage === t('login.restoringSession')
    ) {
      this.clearStatus();
    }
    if (this.visible) {
      this.renderMode();
    }
  }

  showLogin(
    initialMode: 'landing' | 'login' | 'register' | 'forgot' | 'reset' = 'landing',
    message = ''
  ): void {
    this.visible = true;
    this.mode = this.urlResetToken ? 'reset' : initialMode;
    if (message) {
      this.setStatusRaw(message, 'login.errUnreachable', 'info');
    } else {
      this.clearStatus();
    }
    this.pending2fa = null;
    this.busy = false;
    this.root.classList.remove('hidden');
    this.renderMode();
    this.startFlameLoop();
  }

  private clearResetTokenFromUrl(): void {
    this.urlResetToken = null;
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('reset_token')) {
        url.searchParams.delete('reset_token');
        const nextUrl = `${url.pathname}${url.search}${url.hash}`;
        window.history.replaceState({}, '', nextUrl);
      }
    } catch {
      // ignore history errors
    }
  }

  showWelcome(summary: WelcomeAccountSummary): void {
    this.visible = true;
    this.mode = 'welcome';
    this.welcomeSummary = summary;
    this.setWorldStatus(summary.onlineCount, this.tickMs);
    this.root.classList.remove('hidden');
    this.renderMode();
    this.startFlameLoop();
  }

  hide(): void {
    this.visible = false;
    this.root.classList.add('hidden');
    this.stopFlameLoop();
  }

  isVisible(): boolean {
    return this.visible;
  }

  private renderMode(): void {
    this.boxContainer.innerHTML = '';

    if (this.mode === 'welcome' && this.welcomeSummary) {
      this.renderWelcomeCard(this.welcomeSummary);
      return;
    }

    const box = document.createElement('div');
    box.className = 'osrs-login-box';

    const statusClass = (): string =>
      `osrs-login-error${this.statusIsError ? ' err' : this.statusIsSuccess ? ' ok' : ''}`;
    const resolvedStatus = this.getResolvedStatusMessage();

    if (this.mode === 'landing') {
      const heading = document.createElement('div');
      heading.className = 'osrs-b12 osrs-shadow';
      heading.style.color = '#FFFF00';
      heading.style.fontSize = '14px';
      heading.textContent = t('login.welcome');
      box.appendChild(heading);

      const sub = document.createElement('div');
      sub.className = 'osrs-p12 osrs-shadow';
      sub.style.color = '#E6D8B5';
      sub.style.textAlign = 'center';
      sub.textContent = tExtra('login.chooseOption');
      box.appendChild(sub);

      if (resolvedStatus || this.restoringSession) {
        const err = document.createElement('div');
        err.className = statusClass();
        err.dataset.loginStatus = this.restoringSession ? 'restoring' : 'message';
        err.textContent = resolvedStatus || t('login.restoringSession');
        box.appendChild(err);
      }

      const btnRow = document.createElement('div');
      btnRow.style.display = 'flex';
      btnRow.style.flexWrap = 'wrap';
      btnRow.style.justifyContent = 'center';
      btnRow.style.gap = '12px';
      btnRow.style.marginTop = '8px';

      const newBtn = document.createElement('button');
      newBtn.type = 'button';
      newBtn.className = 'osrs-stone-btn';
      newBtn.style.minWidth = '138px';
      newBtn.style.padding = '0 14px';
      newBtn.style.height = '40px';
      newBtn.style.fontSize = '13px';
      newBtn.textContent = t('login.newUser');
      newBtn.title = t('login.newUser');
      newBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.mode = 'register';
        this.clearStatus();
        this.renderMode();
      });

      const existingBtn = document.createElement('button');
      existingBtn.type = 'button';
      existingBtn.className = 'osrs-stone-btn';
      existingBtn.style.minWidth = '138px';
      existingBtn.style.padding = '0 14px';
      existingBtn.style.height = '40px';
      existingBtn.style.fontSize = '13px';
      existingBtn.textContent = t('login.existingUser');
      existingBtn.title = t('login.existingUser');
      existingBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.mode = 'login';
        this.clearStatus();
        this.renderMode();
      });

      btnRow.appendChild(newBtn);
      btnRow.appendChild(existingBtn);
      box.appendChild(btnRow);
      box.appendChild(this.buildUiModeToggle());

      const note = document.createElement('div');
      note.className = 'osrs-p11 osrs-shadow';
      note.style.color = '#C9B992';
      note.style.marginTop = '4px';
      note.textContent = tExtra('login.freeNote');
      box.appendChild(note);
    } else if (this.mode === 'login') {
      const heading = document.createElement('div');
      heading.className = 'osrs-b12 osrs-shadow';
      heading.style.color = '#FFFF00';
      heading.textContent = tExtra('login.enterCreds');
      box.appendChild(heading);

      const err = document.createElement('div');
      err.className = statusClass();
      err.textContent = resolvedStatus;
      box.appendChild(err);

      const form = document.createElement('form');
      form.style.width = '100%';
      form.style.display = 'flex';
      form.style.flexDirection = 'column';
      form.style.gap = '7px';

      const savedUser = (() => {
        try {
          return (
            localStorage.getItem('open_oldrune_remember_user') ||
            localStorage.getItem('gielinor2007_remember_user') ||
            ''
          );
        } catch {
          return '';
        }
      })();

      const userInput = document.createElement('input');
      userInput.className = 'osrs-input';
      userInput.type = 'text';
      userInput.maxLength = 16;
      userInput.autocomplete = 'username';
      userInput.placeholder = t('login.userPh');
      userInput.value = savedUser;

      const passInput = document.createElement('input');
      passInput.className = 'osrs-input';
      passInput.type = 'password';
      passInput.maxLength = 128;
      passInput.autocomplete = 'current-password';
      passInput.placeholder = t('login.passPh');

      const row1 = document.createElement('label');
      row1.className = 'osrs-login-form-row';
      row1.innerHTML = `<span>${escapeHtml(t('login.username'))}:</span>`;
      row1.appendChild(userInput);

      const row2 = document.createElement('label');
      row2.className = 'osrs-login-form-row';
      row2.innerHTML = `<span>${escapeHtml(t('login.password'))}:</span>`;
      row2.appendChild(passInput);

      const optsRow = document.createElement('div');
      optsRow.style.display = 'flex';
      optsRow.style.alignItems = 'center';
      optsRow.style.justifyContent = 'space-between';
      optsRow.style.gap = '8px';
      optsRow.style.padding = '0 4px';

      const rememberRow = document.createElement('label');
      rememberRow.className = 'osrs-p11 osrs-shadow osrs-login-check-row';
      rememberRow.style.color = '#E6D8B5';
      const rememberChk = document.createElement('input');
      rememberChk.type = 'checkbox';
      rememberChk.checked = savedUser.length > 0;
      rememberRow.append(rememberChk, document.createTextNode(tExtra('login.rememberUser')));

      const keepRow = document.createElement('label');
      keepRow.className = 'osrs-p11 osrs-shadow osrs-login-check-row';
      keepRow.style.color = '#FFE888';
      const keepChk = document.createElement('input');
      keepChk.type = 'checkbox';
      keepChk.checked = this.keepSignedIn;
      keepChk.dataset.keepSignedIn = 'true';
      keepChk.addEventListener('change', () => {
        this.keepSignedIn = keepChk.checked;
        try {
          localStorage.setItem('oldrune_keep_signed_in', this.keepSignedIn ? '1' : '0');
        } catch {
          // ignore storage errors
        }
      });
      keepRow.append(keepChk, document.createTextNode(t('login.keepSignedIn')));

      const forgotLink = document.createElement('button');
      forgotLink.type = 'button';
      forgotLink.className = 'osrs-login-text-link osrs-p11 osrs-shadow';
      forgotLink.textContent = t('login.forgotPassword');
      forgotLink.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.mode = 'forgot';
        this.clearStatus();
        this.renderMode();
      });

      const leftChecks = document.createElement('div');
      leftChecks.style.display = 'flex';
      leftChecks.style.alignItems = 'center';
      leftChecks.style.gap = '10px';
      leftChecks.style.flexWrap = 'wrap';
      leftChecks.append(keepRow, rememberRow);

      optsRow.append(leftChecks, forgotLink);

      form.appendChild(row1);
      form.appendChild(row2);
      form.appendChild(optsRow);

      const btnRow = document.createElement('div');
      btnRow.style.display = 'flex';
      btnRow.style.flexWrap = 'wrap';
      btnRow.style.justifyContent = 'center';
      btnRow.style.gap = '12px';
      btnRow.style.marginTop = '4px';

      const submitBtn = document.createElement('button');
      submitBtn.type = 'submit';
      submitBtn.className = 'osrs-stone-btn green';
      submitBtn.style.minWidth = '122px';
      submitBtn.style.padding = '0 14px';
      submitBtn.style.height = '32px';
      submitBtn.textContent = this.busy ? tExtra('login.loggingIn') : t('login.signIn');
      submitBtn.disabled = this.busy;

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'osrs-stone-btn';
      cancelBtn.style.minWidth = '96px';
      cancelBtn.style.padding = '0 12px';
      cancelBtn.style.height = '32px';
      cancelBtn.textContent = t('login.cancel');
      cancelBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.mode = 'landing';
        this.clearStatus();
        this.renderMode();
      });

      btnRow.appendChild(submitBtn);
      btnRow.appendChild(cancelBtn);
      form.appendChild(btnRow);

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (this.busy) return;
        const username = userInput.value.trim();
        const password = passInput.value;
        if (username.length < 3 || username.length > 16) {
          this.setStatusT('login.errUserLen', 'err');
          err.className = 'osrs-login-error err';
          err.textContent = this.getResolvedStatusMessage();
          return;
        }
        try {
          if (rememberChk.checked) {
            localStorage.setItem('open_oldrune_remember_user', username);
          } else {
            localStorage.removeItem('open_oldrune_remember_user');
            localStorage.removeItem('gielinor2007_remember_user');
          }
        } catch {
          // ignore storage errors
        }
        if (password.length < 4) {
          this.setStatusT('login.errPassLen', 'err');
          err.className = 'osrs-login-error err';
          err.textContent = this.getResolvedStatusMessage();
          return;
        }
        this.cb.onSfx?.('ui_click');
        this.busy = true;
        submitBtn.disabled = true;
        submitBtn.textContent = tExtra('login.connecting');
        this.setStatusExtra('login.connectingServer', 'info');
        err.className = 'osrs-login-error';
        err.textContent = this.getResolvedStatusMessage();

        try {
          const result = await this.cb.onLogin(username, password);
          if (!result.ok) {
            this.busy = false;
            if (result.requires2FA && result.challengeToken) {
              this.pending2fa = {
                username: result.username || username,
                password,
                challengeToken: result.challengeToken,
              };
              this.mode = '2fa';
              this.setStatusT('login.twoFaPrompt', 'info');
              this.renderMode();
              return;
            }
            submitBtn.disabled = false;
            submitBtn.textContent = t('login.signIn');
            if (result.error && result.error !== 'Invalid username or password.') {
              this.setStatusRaw(result.error, 'login.errUnreachable', 'err');
            } else {
              this.setStatusT('login.invalidCreds', 'err');
            }
            err.className = 'osrs-login-error err';
            err.textContent = this.getResolvedStatusMessage();
          }
        } catch (ex) {
          this.busy = false;
          submitBtn.disabled = false;
          submitBtn.textContent = t('login.signIn');
          this.setStatusRaw(ex instanceof Error ? ex.message : undefined, 'login.errUnreachable', 'err');
          err.className = 'osrs-login-error err';
          err.textContent = this.getResolvedStatusMessage();
        }
      });

      box.appendChild(form);
      box.appendChild(this.buildUiModeToggle());
      queueMicrotask(() => {
        if (!isMobileMode()) userInput.focus({ preventScroll: true });
      });
    } else if (this.mode === '2fa' && this.pending2fa) {
      const pending = this.pending2fa;
      const heading = document.createElement('div');
      heading.className = 'osrs-b12 osrs-shadow';
      heading.style.color = '#FFFF00';
      heading.textContent = t('login.twoFaTitle');
      box.appendChild(heading);

      const sub = document.createElement('div');
      sub.className = 'osrs-p11 osrs-shadow';
      sub.style.color = '#E6D8B5';
      sub.style.textAlign = 'center';
      sub.textContent = `${tExtra('login.accountPrefix')} ${pending.username} — ${t('login.twoFaPrompt')}`;
      box.appendChild(sub);

      const err = document.createElement('div');
      err.className = statusClass();
      err.textContent = resolvedStatus;
      box.appendChild(err);

      const form = document.createElement('form');
      form.style.width = '100%';
      form.style.display = 'flex';
      form.style.flexDirection = 'column';
      form.style.gap = '8px';

      const codeInput = document.createElement('input');
      codeInput.className = 'osrs-input';
      codeInput.type = 'text';
      codeInput.maxLength = 16;
      codeInput.autocomplete = 'one-time-code';
      codeInput.placeholder = '123456 / ABCD-EFGH';
      codeInput.style.textAlign = 'center';
      codeInput.style.letterSpacing = '2px';

      const row = document.createElement('label');
      row.className = 'osrs-login-form-row';
      row.innerHTML = `<span>${escapeHtml(t('login.twoFaCode'))}:</span>`;
      row.appendChild(codeInput);
      form.appendChild(row);

      const btnRow = document.createElement('div');
      btnRow.style.display = 'flex';
      btnRow.style.flexWrap = 'wrap';
      btnRow.style.justifyContent = 'center';
      btnRow.style.gap = '10px';

      const verifyBtn = document.createElement('button');
      verifyBtn.type = 'submit';
      verifyBtn.className = 'osrs-stone-btn green';
      verifyBtn.style.minWidth = '126px';
      verifyBtn.style.padding = '0 14px';
      verifyBtn.style.height = '32px';
      verifyBtn.textContent = this.busy ? tExtra('login.verifying') : t('login.verify');
      verifyBtn.disabled = this.busy;

      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'osrs-stone-btn';
      backBtn.style.minWidth = '92px';
      backBtn.style.padding = '0 12px';
      backBtn.style.height = '32px';
      backBtn.textContent = t('login.back');
      backBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.pending2fa = null;
        this.mode = 'login';
        this.clearStatus();
        this.renderMode();
      });

      btnRow.append(verifyBtn, backBtn);
      form.appendChild(btnRow);

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (this.busy) return;
        const totpCode = codeInput.value.trim();
        if (totpCode.length < 6) {
          this.setStatusExtra('login.err2faCodeLen', 'err');
          err.className = 'osrs-login-error err';
          err.textContent = this.getResolvedStatusMessage();
          return;
        }
        this.cb.onSfx?.('ui_click');
        this.busy = true;
        verifyBtn.disabled = true;
        verifyBtn.textContent = tExtra('login.verifying');
        this.setStatusExtra('login.verifying', 'info');
        err.className = 'osrs-login-error';
        err.textContent = this.getResolvedStatusMessage();

        try {
          const result = await this.cb.onLogin(pending.username, pending.password, {
            totpCode,
            challengeToken: pending.challengeToken,
          });
          if (!result.ok) {
            this.busy = false;
            verifyBtn.disabled = false;
            verifyBtn.textContent = t('login.verify');
            this.setStatusRaw(result.error, 'login.err2faInvalid', 'err');
            err.className = 'osrs-login-error err';
            err.textContent = this.getResolvedStatusMessage();
          } else {
            this.pending2fa = null;
          }
        } catch (ex) {
          this.busy = false;
          verifyBtn.disabled = false;
          verifyBtn.textContent = t('login.verify');
          this.setStatusRaw(ex instanceof Error ? ex.message : undefined, 'login.errUnreachable', 'err');
          err.className = 'osrs-login-error err';
          err.textContent = this.getResolvedStatusMessage();
        }
      });

      box.appendChild(form);
      queueMicrotask(() => {
        if (!isMobileMode()) codeInput.focus({ preventScroll: true });
      });
    } else if (this.mode === 'forgot') {
      const heading = document.createElement('div');
      heading.className = 'osrs-b12 osrs-shadow';
      heading.style.color = '#FFFF00';
      heading.textContent = t('login.resetTitle');
      box.appendChild(heading);

      const sub = document.createElement('div');
      sub.className = 'osrs-p11 osrs-shadow';
      sub.style.color = '#E6D8B5';
      sub.style.textAlign = 'center';
      sub.textContent = tExtra('login.recoverSub');
      box.appendChild(sub);

      const err = document.createElement('div');
      err.className = statusClass();
      err.textContent = resolvedStatus;
      box.appendChild(err);

      const form = document.createElement('form');
      form.style.width = '100%';
      form.style.display = 'flex';
      form.style.flexDirection = 'column';
      form.style.gap = '8px';

      const emailInput = document.createElement('input');
      emailInput.className = 'osrs-input';
      emailInput.type = 'email';
      emailInput.maxLength = 160;
      emailInput.autocomplete = 'email';
      emailInput.placeholder = t('login.emailPh');
      emailInput.value = this.forgotEmailDraft;

      const row = document.createElement('label');
      row.className = 'osrs-login-form-row';
      row.innerHTML = `<span>${escapeHtml(tExtra('login.emailLabel'))}</span>`;
      row.appendChild(emailInput);
      form.appendChild(row);

      const btnRow = document.createElement('div');
      btnRow.style.display = 'flex';
      btnRow.style.flexWrap = 'wrap';
      btnRow.style.justifyContent = 'center';
      btnRow.style.gap = '10px';

      const sendBtn = document.createElement('button');
      sendBtn.type = 'submit';
      sendBtn.className = 'osrs-stone-btn green';
      sendBtn.style.minWidth = '136px';
      sendBtn.style.padding = '0 14px';
      sendBtn.style.height = '32px';
      sendBtn.textContent = this.busy ? tExtra('login.sending') : t('login.sendResetCode');
      sendBtn.disabled = this.busy;

      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'osrs-stone-btn';
      backBtn.style.minWidth = '92px';
      backBtn.style.padding = '0 12px';
      backBtn.style.height = '32px';
      backBtn.textContent = t('login.back');
      backBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.mode = 'login';
        this.clearStatus();
        this.renderMode();
      });

      btnRow.append(sendBtn, backBtn);
      form.appendChild(btnRow);

      const haveCodeBtn = document.createElement('button');
      haveCodeBtn.type = 'button';
      haveCodeBtn.className = 'osrs-login-text-link osrs-p11 osrs-shadow';
      haveCodeBtn.style.alignSelf = 'center';
      haveCodeBtn.textContent = tExtra('login.haveCode');
      haveCodeBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.forgotEmailDraft = emailInput.value.trim();
        this.mode = 'reset';
        this.clearStatus();
        this.renderMode();
      });
      form.appendChild(haveCodeBtn);

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (this.busy) return;
        const email = emailInput.value.trim().toLowerCase();
        if (!SIMPLE_EMAIL_RE.test(email)) {
          this.setStatusT('login.errEmailInvalid', 'err');
          err.className = 'osrs-login-error err';
          err.textContent = this.getResolvedStatusMessage();
          return;
        }
        this.cb.onSfx?.('ui_click');
        this.forgotEmailDraft = email;
        this.busy = true;
        sendBtn.disabled = true;
        sendBtn.textContent = tExtra('login.sending');
        this.setStatusExtra('login.sending', 'info');
        err.className = 'osrs-login-error';
        err.textContent = this.getResolvedStatusMessage();

        try {
          const res = await fetch('/api/auth/forgot-password', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email }),
          });
          const data = (await res.json().catch(() => ({}))) as {
            ok?: boolean;
            error?: string;
            message?: string;
          };
          this.busy = false;
          sendBtn.disabled = false;
          sendBtn.textContent = t('login.sendResetCode');
          if (!res.ok || data.ok === false) {
            this.setStatusRaw(data.error, 'login.errResetSend', 'err');
            err.className = 'osrs-login-error err';
            err.textContent = this.getResolvedStatusMessage();
          } else {
            this.setStatusExtra('login.resetSentFallback', 'ok');
            err.className = 'osrs-login-error ok';
            err.textContent = this.getResolvedStatusMessage();
          }
        } catch (ex) {
          this.busy = false;
          sendBtn.disabled = false;
          sendBtn.textContent = t('login.sendResetCode');
          this.setStatusRaw(ex instanceof Error ? ex.message : undefined, 'login.errUnreachable', 'err');
          err.className = 'osrs-login-error err';
          err.textContent = this.getResolvedStatusMessage();
        }
      });

      box.appendChild(form);
      queueMicrotask(() => {
        if (!isMobileMode()) emailInput.focus({ preventScroll: true });
      });
    } else if (this.mode === 'reset') {
      const heading = document.createElement('div');
      heading.className = 'osrs-b12 osrs-shadow';
      heading.style.color = '#FFFF00';
      heading.textContent = tExtra('login.setNewPass');
      box.appendChild(heading);

      const err = document.createElement('div');
      err.className = statusClass();
      err.textContent = resolvedStatus;
      box.appendChild(err);

      const form = document.createElement('form');
      form.style.width = '100%';
      form.style.display = 'flex';
      form.style.flexDirection = 'column';
      form.style.gap = '6px';

      const mkRow = (label: string, input: HTMLInputElement) => {
        const r = document.createElement('label');
        r.className = 'osrs-login-form-row';
        r.innerHTML = `<span>${escapeHtml(label)}</span>`;
        r.appendChild(input);
        return r;
      };

      let emailInput: HTMLInputElement | null = null;
      let codeInput: HTMLInputElement | null = null;

      if (!this.urlResetToken) {
        emailInput = document.createElement('input');
        emailInput.className = 'osrs-input';
        emailInput.type = 'email';
        emailInput.maxLength = 160;
        emailInput.placeholder = t('login.emailPh');
        emailInput.value = this.forgotEmailDraft;
        form.appendChild(mkRow(tExtra('login.emailLabel'), emailInput));

        codeInput = document.createElement('input');
        codeInput.className = 'osrs-input';
        codeInput.type = 'text';
        codeInput.maxLength = 12;
        codeInput.placeholder = t('login.resetCode');
        form.appendChild(mkRow(`${t('login.resetCode')}:`, codeInput));
      } else {
        const tokNotice = document.createElement('div');
        tokNotice.className = 'osrs-p11 osrs-shadow';
        tokNotice.style.color = '#00FF80';
        tokNotice.style.textAlign = 'center';
        tokNotice.textContent = tExtra('login.resetVerified');
        form.appendChild(tokNotice);
      }

      const newPassInput = document.createElement('input');
      newPassInput.className = 'osrs-input';
      newPassInput.type = 'password';
      newPassInput.maxLength = 128;
      newPassInput.autocomplete = 'new-password';
      newPassInput.placeholder = t('login.passPh');

      const confPassInput = document.createElement('input');
      confPassInput.className = 'osrs-input';
      confPassInput.type = 'password';
      confPassInput.maxLength = 128;
      confPassInput.autocomplete = 'new-password';
      confPassInput.placeholder = t('login.confirmPassword');

      form.appendChild(mkRow(`${t('login.newPassword')}:`, newPassInput));
      form.appendChild(mkRow(`${t('login.confirmPassword')}:`, confPassInput));

      const btnRow = document.createElement('div');
      btnRow.style.display = 'flex';
      btnRow.style.flexWrap = 'wrap';
      btnRow.style.justifyContent = 'center';
      btnRow.style.gap = '10px';
      btnRow.style.marginTop = '4px';

      const submitBtn = document.createElement('button');
      submitBtn.type = 'submit';
      submitBtn.className = 'osrs-stone-btn green';
      submitBtn.style.minWidth = '136px';
      submitBtn.style.padding = '0 14px';
      submitBtn.style.height = '30px';
      submitBtn.textContent = this.busy ? tExtra('login.updating') : t('login.confirmReset');
      submitBtn.disabled = this.busy;

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'osrs-stone-btn';
      cancelBtn.style.minWidth = '92px';
      cancelBtn.style.padding = '0 12px';
      cancelBtn.style.height = '30px';
      cancelBtn.textContent = t('login.back');
      cancelBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.clearResetTokenFromUrl();
        this.mode = 'login';
        this.clearStatus();
        this.renderMode();
      });

      btnRow.append(submitBtn, cancelBtn);
      form.appendChild(btnRow);

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (this.busy) return;
        const newPassword = newPassInput.value;
        const confirm = confPassInput.value;
        if (newPassword.length < 4) {
          this.setStatusT('login.errPassLen', 'err');
          err.className = 'osrs-login-error err';
          err.textContent = this.getResolvedStatusMessage();
          return;
        }
        if (newPassword !== confirm) {
          this.setStatusT('login.errPassMatch', 'err');
          err.className = 'osrs-login-error err';
          err.textContent = this.getResolvedStatusMessage();
          return;
        }

        let payload: Record<string, string>;
        if (this.urlResetToken) {
          payload = { token: this.urlResetToken, newPassword };
        } else {
          const email = (emailInput?.value ?? '').trim().toLowerCase();
          const code = (codeInput?.value ?? '').trim();
          if (!SIMPLE_EMAIL_RE.test(email)) {
            this.setStatusT('login.errEmailInvalid', 'err');
            err.className = 'osrs-login-error err';
            err.textContent = this.getResolvedStatusMessage();
            return;
          }
          if (code.length < 4) {
            this.setStatusExtra('login.errResetCode', 'err');
            err.className = 'osrs-login-error err';
            err.textContent = this.getResolvedStatusMessage();
            return;
          }
          payload = { email, code, newPassword };
        }

        this.cb.onSfx?.('ui_click');
        this.busy = true;
        submitBtn.disabled = true;
        submitBtn.textContent = tExtra('login.updating');
        this.setStatusExtra('login.updating', 'info');
        err.className = 'osrs-login-error';
        err.textContent = this.getResolvedStatusMessage();

        try {
          const res = await fetch('/api/auth/reset-password', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          const data = (await res.json().catch(() => ({}))) as {
            ok?: boolean;
            error?: string;
            message?: string;
          };
          this.busy = false;
          if (!res.ok || data.ok === false) {
            submitBtn.disabled = false;
            submitBtn.textContent = t('login.confirmReset');
            this.setStatusRaw(data.error, 'login.errResetInvalid', 'err');
            err.className = 'osrs-login-error err';
            err.textContent = this.getResolvedStatusMessage();
            return;
          }
          this.clearResetTokenFromUrl();
          this.mode = 'login';
          this.setStatusExtra('login.resetSuccess', 'ok');
          this.renderMode();
        } catch (ex) {
          this.busy = false;
          submitBtn.disabled = false;
          submitBtn.textContent = t('login.confirmReset');
          this.setStatusRaw(ex instanceof Error ? ex.message : undefined, 'login.errUnreachable', 'err');
          err.className = 'osrs-login-error err';
          err.textContent = this.getResolvedStatusMessage();
        }
      });

      box.appendChild(form);
      queueMicrotask(() => {
        if (!isMobileMode()) (emailInput ?? newPassInput).focus({ preventScroll: true });
      });
    } else if (this.mode === 'register') {
      const heading = document.createElement('div');
      heading.className = 'osrs-b12 osrs-shadow';
      heading.style.color = '#FFFF00';
      heading.textContent = tExtra('login.creatingAccount');
      box.appendChild(heading);

      const err = document.createElement('div');
      err.className = statusClass();
      err.textContent = resolvedStatus;
      box.appendChild(err);

      const form = document.createElement('form');
      form.style.width = '100%';
      form.style.display = 'flex';
      form.style.flexDirection = 'column';
      form.style.gap = '5px';

      const userInput = document.createElement('input');
      userInput.className = 'osrs-input';
      userInput.type = 'text';
      userInput.maxLength = 16;
      userInput.autocomplete = 'username';
      userInput.placeholder = t('login.userPh');

      const emailInput = document.createElement('input');
      emailInput.className = 'osrs-input';
      emailInput.type = 'email';
      emailInput.maxLength = 160;
      emailInput.autocomplete = 'email';
      emailInput.placeholder = t('login.emailPh');

      const passInput = document.createElement('input');
      passInput.className = 'osrs-input';
      passInput.type = 'password';
      passInput.maxLength = 128;
      passInput.autocomplete = 'new-password';
      passInput.placeholder = t('login.passPh');

      const confirmInput = document.createElement('input');
      confirmInput.className = 'osrs-input';
      confirmInput.type = 'password';
      confirmInput.maxLength = 128;
      confirmInput.autocomplete = 'new-password';
      confirmInput.placeholder = t('login.confirmPassword');

      const mkRow = (label: string, input: HTMLInputElement) => {
        const row = document.createElement('label');
        row.className = 'osrs-login-form-row';
        row.innerHTML = `<span>${escapeHtml(label)}</span>`;
        row.appendChild(input);
        return row;
      };

      form.appendChild(mkRow(`${t('login.username')}:`, userInput));
      form.appendChild(mkRow(tExtra('login.emailLabel'), emailInput));
      form.appendChild(mkRow(`${t('login.password')}:`, passInput));
      form.appendChild(mkRow(`${t('login.confirmPassword')}:`, confirmInput));

      // Skip Tutorial Island checkbox (start directly in Lumbridge with standard starter kit!)
      const skipTutRow = document.createElement('label');
      skipTutRow.className = 'osrs-p11 osrs-shadow osrs-skip-tutorial-check';
      const skipTutChk = document.createElement('input');
      skipTutChk.type = 'checkbox';
      skipTutChk.id = 'osrs-register-skip-tutorial';
      skipTutChk.dataset.skipTutorialCheckbox = 'true';
      skipTutRow.append(skipTutChk, document.createTextNode(tExtra('login.skipTutorialLong')));
      form.appendChild(skipTutRow);

      const btnRow = document.createElement('div');
      btnRow.style.display = 'flex';
      btnRow.style.flexWrap = 'wrap';
      btnRow.style.justifyContent = 'center';
      btnRow.style.gap = '10px';
      btnRow.style.marginTop = '3px';

      const submitBtn = document.createElement('button');
      submitBtn.type = 'submit';
      submitBtn.className = 'osrs-stone-btn green';
      submitBtn.style.minWidth = '136px';
      submitBtn.style.padding = '0 14px';
      submitBtn.style.height = '30px';
      submitBtn.textContent = this.busy ? t('login.creating') : t('login.createAccount');
      submitBtn.disabled = this.busy;

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'osrs-stone-btn';
      cancelBtn.style.minWidth = '92px';
      cancelBtn.style.padding = '0 12px';
      cancelBtn.style.height = '30px';
      cancelBtn.textContent = t('login.cancel');
      cancelBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.mode = 'landing';
        this.clearStatus();
        this.renderMode();
      });

      btnRow.appendChild(submitBtn);
      btnRow.appendChild(cancelBtn);
      form.appendChild(btnRow);

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (this.busy) return;
        const username = userInput.value.trim();
        const email = emailInput.value.trim().toLowerCase();
        const password = passInput.value;
        const confirm = confirmInput.value;

        if (!/^[A-Za-z0-9 _-]{3,16}$/.test(username)) {
          this.setStatusT('login.errUserLen', 'err');
          err.className = 'osrs-login-error err';
          err.textContent = this.getResolvedStatusMessage();
          return;
        }
        if (!SIMPLE_EMAIL_RE.test(email)) {
          this.setStatusT('login.errEmailInvalid', 'err');
          err.className = 'osrs-login-error err';
          err.textContent = this.getResolvedStatusMessage();
          return;
        }
        if (password.length < 4) {
          this.setStatusT('login.errPassLen', 'err');
          err.className = 'osrs-login-error err';
          err.textContent = this.getResolvedStatusMessage();
          return;
        }
        if (password !== confirm) {
          this.setStatusT('login.errPassMatch', 'err');
          err.className = 'osrs-login-error err';
          err.textContent = this.getResolvedStatusMessage();
          return;
        }

        this.cb.onSfx?.('ui_click');
        const skipTutorial = skipTutChk.checked;
        this.busy = true;
        submitBtn.disabled = true;
        submitBtn.textContent = t('login.creating');
        this.setStatusT('login.creating', 'info');
        err.className = 'osrs-login-error';
        err.textContent = this.getResolvedStatusMessage();

        try {
          const result = await this.cb.onRegister(username, password, skipTutorial, email);
          if (!result.ok) {
            this.busy = false;
            submitBtn.disabled = false;
            submitBtn.textContent = t('login.createAccount');
            this.setStatusRaw(result.error, 'login.errCreateAccount', 'err');
            err.className = 'osrs-login-error err';
            err.textContent = this.getResolvedStatusMessage();
          }
        } catch (ex) {
          this.busy = false;
          submitBtn.disabled = false;
          submitBtn.textContent = t('login.createAccount');
          this.setStatusRaw(ex instanceof Error ? ex.message : undefined, 'login.errUnreachable', 'err');
          err.className = 'osrs-login-error err';
          err.textContent = this.getResolvedStatusMessage();
        }
      });

      box.appendChild(form);
      box.appendChild(this.buildUiModeToggle());
      queueMicrotask(() => {
        if (!isMobileMode()) userInput.focus({ preventScroll: true });
      });
    }

    this.boxContainer.appendChild(box);
  }

  private renderWelcomeCard(s: WelcomeAccountSummary): void {
    const card = document.createElement('div');
    card.className = 'osrs-welcome-card';

    const locale = getLangMeta(getLang()).locale;
    const lastStr =
      s.lastLoginAt > 0
        ? `${tExtra('login.lastLogin')} ${new Date(s.lastLoginAt).toLocaleString(locale)}`
        : tExtra('login.brandNew');

    const header = document.createElement('div');
    header.className = 'osrs-p12 osrs-shadow';
    header.style.color = '#FFFF00';
    header.style.textAlign = 'center';
    header.appendChild(document.createTextNode(`${tExtra('login.welcomeBack')} `));
    const nameStrong = document.createElement('strong');
    nameStrong.style.color = '#FFFFFF';
    nameStrong.textContent = s.displayName || s.username;
    header.appendChild(nameStrong);
    header.appendChild(document.createTextNode(` — ${lastStr}`));
    card.appendChild(header);

    // Stats strip (4-col desktop, 2x2 mobile via .osrs-welcome-stats-grid)
    const statsGrid = document.createElement('div');
    statsGrid.className = 'osrs-welcome-stats-grid';

    const cells: [string, string, string][] = [
      [t('site.hs.combatLevel'), `${s.combatLevel}`, '#FF981F'],
      [t('site.hs.colTotalLevel'), `${s.totalLevel}`, '#FFFF00'],
      [t('wiki.quests.questPoints'), `${s.questPoints} / ${MAX_QUEST_POINTS}`, '#66CCFF'],
      [t('site.hero.online'), `${formatNumber(s.onlineCount)} / ${formatNumber(10000)}`, '#00FF00'],
    ];

    for (const [lbl, val, col] of cells) {
      const cell = document.createElement('div');
      cell.style.background = '#2b241c';
      cell.style.border = '1px solid #0e0c09';
      cell.style.boxShadow = 'inset 1px 1px 0 #594c3c';
      cell.style.padding = '5px 4px';
      cell.style.textAlign = 'center';
      cell.innerHTML = `
        <div class="osrs-p11 osrs-shadow" style="color:#C9B992;white-space:nowrap;overflow:hidden;text-overflow:ellipsis" title="${escapeHtml(lbl)}">${escapeHtml(lbl)}</div>
        <div class="osrs-b12 osrs-shadow" style="color:${col};font-size:14px;margin-top:2px">${escapeHtml(val)}</div>
      `;
      statsGrid.appendChild(cell);
    }
    card.appendChild(statsGrid);

    // Classic Parchment Message of the Week + Controls
    const scroll = document.createElement('div');
    scroll.className = 'osrs-parchment-surface osrs-no-shadow';
    scroll.style.width = '100%';
    scroll.style.padding = '8px 12px';
    scroll.style.color = '#24180c';
    scroll.style.fontSize = '11px';
    scroll.style.lineHeight = '15px';
    const lang = getLang();
    const tutMsg =
      s.tutorialStep < 25
        ? lang === 'pt-BR'
          ? `<strong>Tutorial Island Ativo (${s.tutorialStep}/25):</strong> Siga as abas piscantes e a seta amarela para dominar as perícias e chegar em Lumbridge!`
          : lang === 'es'
            ? `<strong>Tutorial Island Activo (${s.tutorialStep}/25):</strong> ¡Sigue las pestañas parpadeantes y la flecha amarilla para llegar a Lumbridge!`
            : `<strong>Tutorial Island Active (Step ${s.tutorialStep}/25):</strong> Follow the flashing blue tab highlights and yellow Hint Arrow to master every skill and graduate to Lumbridge!`
        : lang === 'pt-BR'
          ? `<strong>Mensagem da Semana:</strong> Domine todas as <strong>${QUESTS.length} Missões (${MAX_QUEST_POINTS} PM)</strong>, <strong>${SPELLS.length} Magias</strong>, <strong>${PRAYERS.length} Orações</strong>, <strong>${MUSIC_TRACK_LIST.length} Músicas</strong> e chefes: <strong>TzTok-Jad</strong>, <strong>General Graardor</strong>, <strong>KBD</strong>, <strong>Giant Mole</strong> e <strong>Barrows</strong>!`
          : lang === 'es'
            ? `<strong>Mensaje de la Semana:</strong> Domina las <strong>${QUESTS.length} Misiones (${MAX_QUEST_POINTS} PM)</strong>, <strong>${SPELLS.length} Hechizos</strong>, <strong>${PRAYERS.length} Oraciones</strong>, <strong>${MUSIC_TRACK_LIST.length} Pistas</strong> y jefes: <strong>TzTok-Jad</strong>, <strong>General Graardor</strong>, <strong>KBD</strong>, <strong>Giant Mole</strong> y <strong>Barrows</strong>.`
            : `<strong>Message of the Week:</strong> Master all <strong>${QUESTS.length} Quests (${MAX_QUEST_POINTS} QP)</strong>, <strong>${SPELLS.length} Spells</strong>, <strong>${PRAYERS.length} Prayers</strong>, <strong>${MUSIC_TRACK_LIST.length} Music Tracks</strong>, <strong>13 Weapon Special Attacks</strong> (Godswords, Dragon Claws, Dark Bow, Whip) &amp; endgame bosses: <strong>TzTok-Jad</strong>, <strong>General Graardor (God Wars)</strong>, <strong>Slayer Tower</strong>, <strong>KBD</strong>, <strong>Giant Mole</strong> &amp; <strong>Barrows</strong>!`;
    scroll.innerHTML = `
      <div style="font-weight:700;color:#7a0000;margin-bottom:3px;text-align:center">${escapeHtml(tExtra('login.guideHeading'))}</div>
      <div style="margin-bottom:4px">${tutMsg}</div>
      <div style="color:#3d2b15">
        <strong>${escapeHtml(tExtra('login.controlsLabel'))}</strong> ${escapeHtml(tExtra('login.controlsBody'))}
      </div>
    `;
    card.appendChild(scroll);
    card.appendChild(this.buildUiModeToggle());

    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'osrs-play-btn';
    playBtn.textContent = t('login.clickToPlay').toUpperCase();
    playBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.hide();
      this.cb.onEnterWorld();
    });
    card.appendChild(playBtn);

    this.boxContainer.appendChild(card);
  }

  private startFlameLoop(): void {
    if (this.rafId !== null) return;
    this.lastFrameTs = performance.now();
    const tick = (now: number) => {
      if (!this.visible) {
        this.rafId = null;
        return;
      }
      // On Mobile mode, live 3D HDOS Lumbridge Castle shines directly through the glass scrim
      if (!isMobileMode()) {
        const dt = Math.min(0.05, (now - this.lastFrameTs) / 1000);
        this.lastFrameTs = now;
        this.drawArchwayAndFlames(now / 1000, dt);
      } else {
        this.lastFrameTs = now;
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stopFlameLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private drawArchwayAndFlames(t: number, dt: number): void {
    const ctx = this.bgCanvas.getContext('2d');
    if (!ctx) return;
    const W = 765;
    const H = 503;

    // 1. Deep moody castle dungeon hallway backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#141210');
    bgGrad.addColorStop(0.45, '#221e19');
    bgGrad.addColorStop(1, '#12100d');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Cobblestone / brick rows in background arch
    ctx.fillStyle = '#2d2821';
    for (let row = 0; row < 20; row++) {
      const y = row * 26;
      const offset = (row % 2) * 28;
      for (let col = -1; col < 14; col++) {
        const x = col * 58 + offset;
        const shade = ((row * 17 + col * 31) & 7) * 2;
        ctx.fillStyle = `rgb(${38 + shade}, ${34 + shade}, ${28 + shade})`;
        ctx.fillRect(x + 2, y + 2, 54, 22);
      }
    }

    // Dark recessed central dungeon arch
    ctx.fillStyle = '#0d0c0a';
    ctx.beginPath();
    ctx.moveTo(180, H);
    ctx.lineTo(180, 175);
    ctx.arc(W / 2, 175, 202, Math.PI, 0, false);
    ctx.lineTo(585, H);
    ctx.closePath();
    ctx.fill();

    // Subtle stone arch voussoirs
    ctx.strokeStyle = '#5c5244';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(W / 2, 175, 204, Math.PI, 0, false);
    ctx.stroke();

    // Flickering warm brazier ambient illumination on stone walls
    const flicker = 0.85 + Math.sin(t * 17) * 0.08 + Math.cos(t * 29) * 0.07;
    const drawGlow = (cx: number, cy: number) => {
      const g = ctx.createRadialGradient(cx, cy, 8, cx, cy, 185);
      g.addColorStop(0, `rgba(255, 140, 20, ${0.34 * flicker})`);
      g.addColorStop(0.5, `rgba(210, 75, 12, ${0.14 * flicker})`);
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - 190, cy - 190, 380, 380);
    };
    drawGlow(102, 226);
    drawGlow(663, 226);

    // 2. Twin Foreground Carved Stone Pillars (Left X=58..146, Right X=619..707)
    const drawPillar = (px: number) => {
      // Main shaft
      ctx.fillStyle = '#474139';
      ctx.fillRect(px, 244, 88, H - 244);
      // Left highlight & right shadow bevel
      ctx.fillStyle = '#685f52';
      ctx.fillRect(px + 2, 244, 10, H - 244);
      ctx.fillStyle = '#26221c';
      ctx.fillRect(px + 74, 244, 14, H - 244);
      // Carved stone block seams
      ctx.fillStyle = '#1b1814';
      for (let by = 276; by < H; by += 34) {
        ctx.fillRect(px, by, 88, 2);
      }
      // Brazier iron bowl & carved stone capital
      ctx.fillStyle = '#5c5347';
      ctx.fillRect(px - 10, 232, 108, 16);
      ctx.fillStyle = '#29241e';
      ctx.fillRect(px - 6, 220, 100, 14);
      ctx.strokeStyle = '#0e0c09';
      ctx.lineWidth = 2;
      ctx.strokeRect(px - 10, 232, 108, 16);
      // Glowing coals
      ctx.fillStyle = '#d94414';
      ctx.fillRect(px + 6, 217, 76, 6);
    };
    drawPillar(58);
    drawPillar(619);

    // 3. Spawn & update animated OSRS pixel flame particles in both braziers
    for (const bx of [102, 663]) {
      for (let i = 0; i < 4; i++) {
        this.embers.push({
          x: bx + (Math.random() - 0.5) * 52,
          y: 218 + (Math.random() - 0.5) * 6,
          vx: (Math.random() - 0.5) * 22,
          vy: -(48 + Math.random() * 88),
          life: 0,
          maxLife: 0.45 + Math.random() * 0.55,
          size: 4 + Math.floor(Math.random() * 6),
        });
      }
    }

    const nextEmbers: EmberParticle[] = [];
    for (const p of this.embers) {
      p.life += dt;
      if (p.life >= p.maxLife) continue;
      p.x += (p.vx + Math.sin(t * 9 + p.y * 0.08) * 14) * dt;
      p.y += p.vy * dt;
      const ratio = p.life / p.maxLife;
      const sz = Math.max(2, Math.round(p.size * (1 - ratio * 0.65)));

      if (ratio < 0.25) ctx.fillStyle = '#FFF4A0';
      else if (ratio < 0.55) ctx.fillStyle = '#FFD030';
      else if (ratio < 0.8) ctx.fillStyle = '#FF6A00';
      else ctx.fillStyle = '#9E1E0E';

      ctx.fillRect(Math.round(p.x - sz / 2), Math.round(p.y - sz / 2), sz, sz);
      nextEmbers.push(p);
    }
    this.embers = nextEmbers.slice(-260);
  }

  destroy(): void {
    this.stopFlameLoop();
    this.unsubUiMode();
    this.unsubLang();
    this.langSwitcherHandle.destroy();
    window.removeEventListener('resize', this.resizeHandler);
    this.root.remove();
  }
}
