// Open OldRune — Classic Login Screen (Flaming Twin Stone Pillars, Email Registration, 2FA,
// Forgot / Reset Password) & "Click Here to Play" Welcome Screen

import { MAX_QUEST_POINTS, QUESTS } from '../../../shared/quests.js';
import { PRAYERS } from '../../../shared/prayers.js';
import { SPELLS } from '../../../shared/spells.js';
import { MUSIC_TRACK_LIST } from '../audio/musicTracks.js';
import type { AuthResponse, WelcomeAccountSummary } from './hudTypes.js';
import { escapeHtml } from './hudTypes.js';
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
  private readonly worldPill: HTMLButtonElement;
  private readonly muteBtn: HTMLButtonElement;

  private mode: LoginScreenMode = 'landing';
  private visible = true;
  private busy = false;
  private onlineCount = 0;
  private tickMs = 0;
  private statusMessage = '';
  private statusIsError = false;
  private statusIsSuccess = false;
  private welcomeSummary: WelcomeAccountSummary | null = null;
  private pending2fa: { username: string; password: string; challengeToken: string } | null = null;
  private forgotEmailDraft = '';
  private urlResetToken: string | null = null;

  private embers: EmberParticle[] = [];
  private rafId: number | null = null;
  private lastFrameTs = 0;
  private resizeHandler: () => void;
  private unsubUiMode: () => void;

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

    // Subtle top-right site navigation links (Home & Wiki)
    const navLinks = document.createElement('div');
    navLinks.className = 'osrs-login-nav-links';
    navLinks.innerHTML = `
      <a class="osrs-stone-btn osrs-login-nav-link" href="/">Home</a>
      <a class="osrs-stone-btn osrs-login-nav-link" href="/wiki" target="_blank" rel="noopener noreferrer">Wiki</a>
    `;
    this.stage.appendChild(navLinks);

    // Carved stone banner across top center
    const banner = document.createElement('div');
    banner.className = 'osrs-login-banner';
    banner.innerHTML = `
      <div class="osrs-login-title">OPEN OLDRUNE</div>
      <div class="osrs-login-subtitle">CLASSIC 3D MMORPG</div>
    `;
    this.stage.appendChild(banner);

    // Central dynamic container (Landing / Login / Register / Welcome)
    this.boxContainer = document.createElement('div');
    this.stage.appendChild(this.boxContainer);

    // Bottom footer (World status + Music speaker toggle)
    const footer = document.createElement('div');
    footer.className = 'osrs-login-footer';

    this.worldPill = document.createElement('button');
    this.worldPill.type = 'button';
    this.worldPill.className = 'osrs-stone-btn';
    this.worldPill.style.padding = '5px 10px';
    this.worldPill.textContent = 'World 1 — Standard · Online: 0 | Tick: 0.0ms';
    footer.appendChild(this.worldPill);

    this.muteBtn = document.createElement('button');
    this.muteBtn.type = 'button';
    this.muteBtn.className = 'osrs-stone-btn';
    this.muteBtn.style.padding = '5px 10px';
    this.muteBtn.textContent = '♪ Music: ON';
    this.muteBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.cb.onToggleMute();
    });
    footer.appendChild(this.muteBtn);

    this.stage.appendChild(footer);
    this.root.appendChild(this.stage);
    parent.appendChild(this.root);

    this.resizeHandler = () => this.fitStage();
    window.addEventListener('resize', this.resizeHandler);
    this.unsubUiMode = onUiModeChange(() => {
      this.fitStage();
      if (this.visible) this.renderMode();
    });
    this.fitStage();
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

  private buildUiModeToggle(): HTMLDivElement {
    const curMode = getUiMode();
    const autoMode: UiMode = isAutoDetectedMobile() ? 'mobile' : 'desktop';

    const row = document.createElement('div');
    row.className = 'osrs-login-mode-row';

    const lbl = document.createElement('span');
    lbl.className = 'osrs-p11 osrs-shadow';
    lbl.style.color = '#E6D8B5';
    lbl.textContent = 'Interface:';
    row.appendChild(lbl);

    const group = document.createElement('div');
    group.className = 'osrs-login-mode-group';

    const options: { id: UiMode; label: string }[] = [
      { id: 'desktop', label: 'Desktop' },
      { id: 'mobile', label: 'Mobile' },
    ];
    for (const opt of options) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.uiModeBtn = opt.id;
      btn.className = `osrs-stone-btn osrs-login-mode-btn${curMode === opt.id ? ' active' : ''}`;
      const autoBadge =
        autoMode === opt.id ? `<span class="osrs-auto-badge">Auto</span>` : '';
      btn.innerHTML = `<span>${opt.label}</span>${autoBadge}`;
      btn.title =
        opt.id === 'mobile'
          ? 'Touch-friendly Mobile HUD & touch camera controls'
          : 'Classic Desktop HUD & mouse controls';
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
    this.worldPill.textContent = `World 1 — Standard · Online: ${onlineCount.toLocaleString('en-US')} | Tick: ${tickMs.toFixed(1)}ms`;
  }

  setMuted(muted: boolean): void {
    this.muteBtn.textContent = muted ? '✕ Music: MUTED' : '♪ Music: ON';
  }

  setError(msg: string): void {
    this.statusMessage = msg;
    this.statusIsError = true;
    this.statusIsSuccess = false;
    this.busy = false;
    this.renderMode();
  }

  showLogin(
    initialMode: 'landing' | 'login' | 'register' | 'forgot' | 'reset' = 'landing',
    message = ''
  ): void {
    this.visible = true;
    this.mode = this.urlResetToken ? 'reset' : initialMode;
    this.statusMessage = message;
    this.statusIsError = false;
    this.statusIsSuccess = false;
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

    if (this.mode === 'landing') {
      const heading = document.createElement('div');
      heading.className = 'osrs-b12 osrs-shadow';
      heading.style.color = '#FFFF00';
      heading.style.fontSize = '14px';
      heading.textContent = 'Welcome to Open OldRune';
      box.appendChild(heading);

      const sub = document.createElement('div');
      sub.className = 'osrs-p12 osrs-shadow';
      sub.style.color = '#E6D8B5';
      sub.style.textAlign = 'center';
      sub.textContent = 'Choose an option below to enter the medieval world of Open OldRune.';
      box.appendChild(sub);

      if (this.statusMessage) {
        const err = document.createElement('div');
        err.className = statusClass();
        err.textContent = this.statusMessage;
        box.appendChild(err);
      }

      const btnRow = document.createElement('div');
      btnRow.style.display = 'flex';
      btnRow.style.gap = '16px';
      btnRow.style.marginTop = '8px';

      const newBtn = document.createElement('button');
      newBtn.type = 'button';
      newBtn.className = 'osrs-stone-btn';
      newBtn.style.width = '146px';
      newBtn.style.height = '40px';
      newBtn.style.fontSize = '13px';
      newBtn.textContent = 'New User';
      newBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.mode = 'register';
        this.statusMessage = '';
        this.statusIsError = false;
        this.statusIsSuccess = false;
        this.renderMode();
      });

      const existingBtn = document.createElement('button');
      existingBtn.type = 'button';
      existingBtn.className = 'osrs-stone-btn';
      existingBtn.style.width = '146px';
      existingBtn.style.height = '40px';
      existingBtn.style.fontSize = '13px';
      existingBtn.textContent = 'Existing User';
      existingBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.mode = 'login';
        this.statusMessage = '';
        this.statusIsError = false;
        this.statusIsSuccess = false;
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
      note.textContent = 'Free-to-play classic 3D MMORPG with email recovery & optional 2FA security.';
      box.appendChild(note);
    } else if (this.mode === 'login') {
      const heading = document.createElement('div');
      heading.className = 'osrs-b12 osrs-shadow';
      heading.style.color = '#FFFF00';
      heading.textContent = 'Enter your username & password.';
      box.appendChild(heading);

      const err = document.createElement('div');
      err.className = statusClass();
      err.textContent = this.statusMessage;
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
      userInput.placeholder = '3–16 chars';
      userInput.value = savedUser;

      const passInput = document.createElement('input');
      passInput.className = 'osrs-input';
      passInput.type = 'password';
      passInput.maxLength = 128;
      passInput.autocomplete = 'current-password';

      const row1 = document.createElement('label');
      row1.className = 'osrs-login-form-row';
      row1.innerHTML = '<span>Username:</span>';
      row1.appendChild(userInput);

      const row2 = document.createElement('label');
      row2.className = 'osrs-login-form-row';
      row2.innerHTML = '<span>Password:</span>';
      row2.appendChild(passInput);

      const optsRow = document.createElement('div');
      optsRow.style.display = 'flex';
      optsRow.style.alignItems = 'center';
      optsRow.style.justifyContent = 'space-between';
      optsRow.style.gap = '8px';
      optsRow.style.padding = '0 4px';

      const rememberRow = document.createElement('label');
      rememberRow.className = 'osrs-p11 osrs-shadow';
      rememberRow.style.display = 'flex';
      rememberRow.style.alignItems = 'center';
      rememberRow.style.gap = '5px';
      rememberRow.style.color = '#E6D8B5';
      rememberRow.style.cursor = 'pointer';
      const rememberChk = document.createElement('input');
      rememberChk.type = 'checkbox';
      rememberChk.checked = savedUser.length > 0;
      rememberRow.append(rememberChk, document.createTextNode('Remember username'));

      const forgotLink = document.createElement('button');
      forgotLink.type = 'button';
      forgotLink.className = 'osrs-login-text-link osrs-p11 osrs-shadow';
      forgotLink.textContent = 'Forgot Password?';
      forgotLink.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.mode = 'forgot';
        this.statusMessage = '';
        this.statusIsError = false;
        this.statusIsSuccess = false;
        this.renderMode();
      });

      optsRow.append(rememberRow, forgotLink);

      form.appendChild(row1);
      form.appendChild(row2);
      form.appendChild(optsRow);

      const btnRow = document.createElement('div');
      btnRow.style.display = 'flex';
      btnRow.style.justifyContent = 'center';
      btnRow.style.gap = '14px';
      btnRow.style.marginTop = '4px';

      const submitBtn = document.createElement('button');
      submitBtn.type = 'submit';
      submitBtn.className = 'osrs-stone-btn green';
      submitBtn.style.width = '126px';
      submitBtn.style.height = '32px';
      submitBtn.textContent = this.busy ? 'Logging in...' : 'Login';
      submitBtn.disabled = this.busy;

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'osrs-stone-btn';
      cancelBtn.style.width = '106px';
      cancelBtn.style.height = '32px';
      cancelBtn.textContent = 'Cancel';
      cancelBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.mode = 'landing';
        this.statusMessage = '';
        this.statusIsError = false;
        this.statusIsSuccess = false;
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
          this.statusMessage = 'Username must be 3–16 characters.';
          this.statusIsError = true;
          this.statusIsSuccess = false;
          err.className = 'osrs-login-error err';
          err.textContent = this.statusMessage;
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
          this.statusMessage = 'Password must be at least 4 characters.';
          this.statusIsError = true;
          this.statusIsSuccess = false;
          err.className = 'osrs-login-error err';
          err.textContent = this.statusMessage;
          return;
        }
        this.cb.onSfx?.('ui_click');
        this.busy = true;
        submitBtn.disabled = true;
        submitBtn.textContent = 'Connecting...';
        err.className = 'osrs-login-error';
        err.textContent = 'Connecting to server...';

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
              this.statusMessage =
                result.message || 'Enter your 6-digit authenticator code or backup code.';
              this.statusIsError = false;
              this.statusIsSuccess = false;
              this.renderMode();
              return;
            }
            submitBtn.disabled = false;
            submitBtn.textContent = 'Login';
            this.statusMessage = result.error || 'Invalid username or password.';
            this.statusIsError = true;
            this.statusIsSuccess = false;
            err.className = 'osrs-login-error err';
            err.textContent = this.statusMessage;
          }
        } catch (ex) {
          this.busy = false;
          submitBtn.disabled = false;
          submitBtn.textContent = 'Login';
          err.className = 'osrs-login-error err';
          err.textContent = ex instanceof Error ? ex.message : 'Unable to reach server.';
        }
      });

      box.appendChild(form);
      box.appendChild(this.buildUiModeToggle());
      queueMicrotask(() => {
        if (!isMobileMode()) userInput.focus();
      });
    } else if (this.mode === '2fa' && this.pending2fa) {
      const pending = this.pending2fa;
      const heading = document.createElement('div');
      heading.className = 'osrs-b12 osrs-shadow';
      heading.style.color = '#FFFF00';
      heading.textContent = 'Two-Factor Authentication';
      box.appendChild(heading);

      const sub = document.createElement('div');
      sub.className = 'osrs-p11 osrs-shadow';
      sub.style.color = '#E6D8B5';
      sub.style.textAlign = 'center';
      sub.textContent = `Account: ${pending.username} — Enter your 6-digit authenticator code or 8-char backup code.`;
      box.appendChild(sub);

      const err = document.createElement('div');
      err.className = statusClass();
      err.textContent = this.statusMessage;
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
      codeInput.placeholder = '123456 or ABCD-EFGH';
      codeInput.style.textAlign = 'center';
      codeInput.style.letterSpacing = '2px';

      const row = document.createElement('label');
      row.className = 'osrs-login-form-row';
      row.innerHTML = '<span>2FA Code:</span>';
      row.appendChild(codeInput);
      form.appendChild(row);

      const btnRow = document.createElement('div');
      btnRow.style.display = 'flex';
      btnRow.style.justifyContent = 'center';
      btnRow.style.gap = '12px';

      const verifyBtn = document.createElement('button');
      verifyBtn.type = 'submit';
      verifyBtn.className = 'osrs-stone-btn green';
      verifyBtn.style.width = '136px';
      verifyBtn.style.height = '32px';
      verifyBtn.textContent = this.busy ? 'Verifying...' : 'Verify & Login';
      verifyBtn.disabled = this.busy;

      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'osrs-stone-btn';
      backBtn.style.width = '96px';
      backBtn.style.height = '32px';
      backBtn.textContent = 'Back';
      backBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.pending2fa = null;
        this.mode = 'login';
        this.statusMessage = '';
        this.statusIsError = false;
        this.statusIsSuccess = false;
        this.renderMode();
      });

      btnRow.append(verifyBtn, backBtn);
      form.appendChild(btnRow);

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (this.busy) return;
        const totpCode = codeInput.value.trim();
        if (totpCode.length < 6) {
          err.className = 'osrs-login-error err';
          err.textContent = 'Enter a valid 6-digit authenticator code or backup recovery code.';
          return;
        }
        this.cb.onSfx?.('ui_click');
        this.busy = true;
        verifyBtn.disabled = true;
        verifyBtn.textContent = 'Verifying...';
        err.className = 'osrs-login-error';
        err.textContent = 'Verifying authenticator code...';

        try {
          const result = await this.cb.onLogin(pending.username, pending.password, {
            totpCode,
            challengeToken: pending.challengeToken,
          });
          if (!result.ok) {
            this.busy = false;
            verifyBtn.disabled = false;
            verifyBtn.textContent = 'Verify & Login';
            err.className = 'osrs-login-error err';
            err.textContent = result.error || 'Invalid authenticator code.';
          } else {
            this.pending2fa = null;
          }
        } catch (ex) {
          this.busy = false;
          verifyBtn.disabled = false;
          verifyBtn.textContent = 'Verify & Login';
          err.className = 'osrs-login-error err';
          err.textContent = ex instanceof Error ? ex.message : 'Unable to reach server.';
        }
      });

      box.appendChild(form);
      queueMicrotask(() => {
        if (!isMobileMode()) codeInput.focus();
      });
    } else if (this.mode === 'forgot') {
      const heading = document.createElement('div');
      heading.className = 'osrs-b12 osrs-shadow';
      heading.style.color = '#FFFF00';
      heading.textContent = 'Recover Account Password';
      box.appendChild(heading);

      const sub = document.createElement('div');
      sub.className = 'osrs-p11 osrs-shadow';
      sub.style.color = '#E6D8B5';
      sub.style.textAlign = 'center';
      sub.textContent = 'Enter your registered email to receive a password reset link & code.';
      box.appendChild(sub);

      const err = document.createElement('div');
      err.className = statusClass();
      err.textContent = this.statusMessage;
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
      emailInput.placeholder = 'adventurer@example.com';
      emailInput.value = this.forgotEmailDraft;

      const row = document.createElement('label');
      row.className = 'osrs-login-form-row';
      row.innerHTML = '<span>Email:</span>';
      row.appendChild(emailInput);
      form.appendChild(row);

      const btnRow = document.createElement('div');
      btnRow.style.display = 'flex';
      btnRow.style.justifyContent = 'center';
      btnRow.style.gap = '10px';

      const sendBtn = document.createElement('button');
      sendBtn.type = 'submit';
      sendBtn.className = 'osrs-stone-btn green';
      sendBtn.style.width = '144px';
      sendBtn.style.height = '32px';
      sendBtn.textContent = this.busy ? 'Sending...' : 'Send Reset Link';
      sendBtn.disabled = this.busy;

      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'osrs-stone-btn';
      backBtn.style.width = '96px';
      backBtn.style.height = '32px';
      backBtn.textContent = 'Back';
      backBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.mode = 'login';
        this.statusMessage = '';
        this.statusIsError = false;
        this.statusIsSuccess = false;
        this.renderMode();
      });

      btnRow.append(sendBtn, backBtn);
      form.appendChild(btnRow);

      const haveCodeBtn = document.createElement('button');
      haveCodeBtn.type = 'button';
      haveCodeBtn.className = 'osrs-login-text-link osrs-p11 osrs-shadow';
      haveCodeBtn.style.alignSelf = 'center';
      haveCodeBtn.textContent = 'Already have a 6-digit reset code? Enter it here';
      haveCodeBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.forgotEmailDraft = emailInput.value.trim();
        this.mode = 'reset';
        this.statusMessage = '';
        this.statusIsError = false;
        this.statusIsSuccess = false;
        this.renderMode();
      });
      form.appendChild(haveCodeBtn);

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (this.busy) return;
        const email = emailInput.value.trim().toLowerCase();
        if (!SIMPLE_EMAIL_RE.test(email)) {
          err.className = 'osrs-login-error err';
          err.textContent = 'Please enter a valid email address.';
          return;
        }
        this.cb.onSfx?.('ui_click');
        this.forgotEmailDraft = email;
        this.busy = true;
        sendBtn.disabled = true;
        sendBtn.textContent = 'Sending...';
        err.className = 'osrs-login-error';
        err.textContent = 'Requesting password reset...';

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
          sendBtn.textContent = 'Send Reset Link';
          if (!res.ok || data.ok === false) {
            err.className = 'osrs-login-error err';
            err.textContent = data.error || 'Could not send reset email.';
          } else {
            this.statusMessage =
              data.message || 'If that email is registered, a reset link and code have been sent.';
            this.statusIsError = false;
            this.statusIsSuccess = true;
            err.className = 'osrs-login-error ok';
            err.textContent = this.statusMessage;
          }
        } catch (ex) {
          this.busy = false;
          sendBtn.disabled = false;
          sendBtn.textContent = 'Send Reset Link';
          err.className = 'osrs-login-error err';
          err.textContent = ex instanceof Error ? ex.message : 'Unable to reach server.';
        }
      });

      box.appendChild(form);
      queueMicrotask(() => {
        if (!isMobileMode()) emailInput.focus();
      });
    } else if (this.mode === 'reset') {
      const heading = document.createElement('div');
      heading.className = 'osrs-b12 osrs-shadow';
      heading.style.color = '#FFFF00';
      heading.textContent = 'Set New Password';
      box.appendChild(heading);

      const err = document.createElement('div');
      err.className = statusClass();
      err.textContent = this.statusMessage;
      box.appendChild(err);

      const form = document.createElement('form');
      form.style.width = '100%';
      form.style.display = 'flex';
      form.style.flexDirection = 'column';
      form.style.gap = '6px';

      const mkRow = (label: string, input: HTMLInputElement) => {
        const r = document.createElement('label');
        r.className = 'osrs-login-form-row';
        r.innerHTML = `<span>${label}</span>`;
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
        emailInput.placeholder = 'adventurer@example.com';
        emailInput.value = this.forgotEmailDraft;
        form.appendChild(mkRow('Email:', emailInput));

        codeInput = document.createElement('input');
        codeInput.className = 'osrs-input';
        codeInput.type = 'text';
        codeInput.maxLength = 12;
        codeInput.placeholder = '6-digit reset code';
        form.appendChild(mkRow('Reset Code:', codeInput));
      } else {
        const tokNotice = document.createElement('div');
        tokNotice.className = 'osrs-p11 osrs-shadow';
        tokNotice.style.color = '#00FF80';
        tokNotice.style.textAlign = 'center';
        tokNotice.textContent = 'Reset link verified — choose your new password below.';
        form.appendChild(tokNotice);
      }

      const newPassInput = document.createElement('input');
      newPassInput.className = 'osrs-input';
      newPassInput.type = 'password';
      newPassInput.maxLength = 128;
      newPassInput.autocomplete = 'new-password';
      newPassInput.placeholder = 'Min 4 characters';

      const confPassInput = document.createElement('input');
      confPassInput.className = 'osrs-input';
      confPassInput.type = 'password';
      confPassInput.maxLength = 128;
      confPassInput.autocomplete = 'new-password';
      confPassInput.placeholder = 'Re-enter new password';

      form.appendChild(mkRow('New Pass:', newPassInput));
      form.appendChild(mkRow('Confirm:', confPassInput));

      const btnRow = document.createElement('div');
      btnRow.style.display = 'flex';
      btnRow.style.justifyContent = 'center';
      btnRow.style.gap = '10px';
      btnRow.style.marginTop = '4px';

      const submitBtn = document.createElement('button');
      submitBtn.type = 'submit';
      submitBtn.className = 'osrs-stone-btn green';
      submitBtn.style.width = '144px';
      submitBtn.style.height = '30px';
      submitBtn.textContent = this.busy ? 'Updating...' : 'Update Password';
      submitBtn.disabled = this.busy;

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'osrs-stone-btn';
      cancelBtn.style.width = '96px';
      cancelBtn.style.height = '30px';
      cancelBtn.textContent = 'Back to Login';
      cancelBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.clearResetTokenFromUrl();
        this.mode = 'login';
        this.statusMessage = '';
        this.statusIsError = false;
        this.statusIsSuccess = false;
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
          err.className = 'osrs-login-error err';
          err.textContent = 'Password must be at least 4 characters.';
          return;
        }
        if (newPassword !== confirm) {
          err.className = 'osrs-login-error err';
          err.textContent = 'Passwords do not match.';
          return;
        }

        let payload: Record<string, string>;
        if (this.urlResetToken) {
          payload = { token: this.urlResetToken, newPassword };
        } else {
          const email = (emailInput?.value ?? '').trim().toLowerCase();
          const code = (codeInput?.value ?? '').trim();
          if (!SIMPLE_EMAIL_RE.test(email)) {
            err.className = 'osrs-login-error err';
            err.textContent = 'Please enter a valid email address.';
            return;
          }
          if (code.length < 4) {
            err.className = 'osrs-login-error err';
            err.textContent = 'Please enter your reset code.';
            return;
          }
          payload = { email, code, newPassword };
        }

        this.cb.onSfx?.('ui_click');
        this.busy = true;
        submitBtn.disabled = true;
        submitBtn.textContent = 'Updating...';
        err.className = 'osrs-login-error';
        err.textContent = 'Resetting password...';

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
            submitBtn.textContent = 'Update Password';
            err.className = 'osrs-login-error err';
            err.textContent = data.error || 'Reset link or code is invalid or expired.';
            return;
          }
          this.clearResetTokenFromUrl();
          this.mode = 'login';
          this.statusMessage = data.message || 'Password updated! You can now log in.';
          this.statusIsError = false;
          this.statusIsSuccess = true;
          this.renderMode();
        } catch (ex) {
          this.busy = false;
          submitBtn.disabled = false;
          submitBtn.textContent = 'Update Password';
          err.className = 'osrs-login-error err';
          err.textContent = ex instanceof Error ? ex.message : 'Unable to reach server.';
        }
      });

      box.appendChild(form);
      queueMicrotask(() => {
        if (!isMobileMode()) (emailInput ?? newPassInput).focus();
      });
    } else if (this.mode === 'register') {
      const heading = document.createElement('div');
      heading.className = 'osrs-b12 osrs-shadow';
      heading.style.color = '#FFFF00';
      heading.textContent = 'Create New Open OldRune Account';
      box.appendChild(heading);

      const err = document.createElement('div');
      err.className = statusClass();
      err.textContent = this.statusMessage;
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
      userInput.placeholder = '3–16 letters/numbers';

      const emailInput = document.createElement('input');
      emailInput.className = 'osrs-input';
      emailInput.type = 'email';
      emailInput.maxLength = 160;
      emailInput.autocomplete = 'email';
      emailInput.placeholder = 'you@example.com';

      const passInput = document.createElement('input');
      passInput.className = 'osrs-input';
      passInput.type = 'password';
      passInput.maxLength = 128;
      passInput.autocomplete = 'new-password';
      passInput.placeholder = 'Min 4 characters';

      const confirmInput = document.createElement('input');
      confirmInput.className = 'osrs-input';
      confirmInput.type = 'password';
      confirmInput.maxLength = 128;
      confirmInput.autocomplete = 'new-password';
      confirmInput.placeholder = 'Re-enter password';

      const mkRow = (label: string, input: HTMLInputElement) => {
        const row = document.createElement('label');
        row.className = 'osrs-login-form-row';
        row.innerHTML = `<span>${label}</span>`;
        row.appendChild(input);
        return row;
      };

      form.appendChild(mkRow('Username:', userInput));
      form.appendChild(mkRow('Email:', emailInput));
      form.appendChild(mkRow('Password:', passInput));
      form.appendChild(mkRow('Confirm Pass:', confirmInput));

      // Skip Tutorial Island checkbox (start directly in Lumbridge with standard starter kit!)
      const skipTutRow = document.createElement('label');
      skipTutRow.className = 'osrs-p11 osrs-shadow osrs-skip-tutorial-check';
      const skipTutChk = document.createElement('input');
      skipTutChk.type = 'checkbox';
      skipTutChk.id = 'osrs-register-skip-tutorial';
      skipTutChk.dataset.skipTutorialCheckbox = 'true';
      skipTutRow.append(
        skipTutChk,
        document.createTextNode('Skip Tutorial Island (start in Lumbridge)')
      );
      form.appendChild(skipTutRow);

      const btnRow = document.createElement('div');
      btnRow.style.display = 'flex';
      btnRow.style.justifyContent = 'center';
      btnRow.style.gap = '12px';
      btnRow.style.marginTop = '3px';

      const submitBtn = document.createElement('button');
      submitBtn.type = 'submit';
      submitBtn.className = 'osrs-stone-btn green';
      submitBtn.style.width = '136px';
      submitBtn.style.height = '30px';
      submitBtn.textContent = this.busy ? 'Creating...' : 'Create Account';
      submitBtn.disabled = this.busy;

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'osrs-stone-btn';
      cancelBtn.style.width = '96px';
      cancelBtn.style.height = '30px';
      cancelBtn.textContent = 'Cancel';
      cancelBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.mode = 'landing';
        this.statusMessage = '';
        this.statusIsError = false;
        this.statusIsSuccess = false;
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
          err.className = 'osrs-login-error err';
          err.textContent = 'Username must be 3–16 letters, numbers, spaces or underscores.';
          return;
        }
        if (!SIMPLE_EMAIL_RE.test(email)) {
          err.className = 'osrs-login-error err';
          err.textContent = 'Please enter a valid email address for account recovery.';
          return;
        }
        if (password.length < 4) {
          err.className = 'osrs-login-error err';
          err.textContent = 'Password must be at least 4 characters.';
          return;
        }
        if (password !== confirm) {
          err.className = 'osrs-login-error err';
          err.textContent = 'Passwords do not match.';
          return;
        }

        this.cb.onSfx?.('ui_click');
        const skipTutorial = skipTutChk.checked;
        this.busy = true;
        submitBtn.disabled = true;
        submitBtn.textContent = 'Creating...';
        err.className = 'osrs-login-error';
        err.textContent = skipTutorial
          ? 'Creating your character in Lumbridge...'
          : 'Creating your character on Tutorial Island...';

        try {
          const result = await this.cb.onRegister(username, password, skipTutorial, email);
          if (!result.ok) {
            this.busy = false;
            submitBtn.disabled = false;
            submitBtn.textContent = 'Create Account';
            err.className = 'osrs-login-error err';
            err.textContent = result.error || 'Could not create account.';
          }
        } catch (ex) {
          this.busy = false;
          submitBtn.disabled = false;
          submitBtn.textContent = 'Create Account';
          err.className = 'osrs-login-error err';
          err.textContent = ex instanceof Error ? ex.message : 'Unable to reach server.';
        }
      });

      box.appendChild(form);
      box.appendChild(this.buildUiModeToggle());
      queueMicrotask(() => {
        if (!isMobileMode()) userInput.focus();
      });
    }

    this.boxContainer.appendChild(box);
  }

  private renderWelcomeCard(s: WelcomeAccountSummary): void {
    const card = document.createElement('div');
    card.className = 'osrs-welcome-card';

    const lastStr =
      s.lastLoginAt > 0
        ? `Last logged in: ${new Date(s.lastLoginAt).toLocaleString()}`
        : 'Welcome to your brand new Open OldRune adventure!';

    const header = document.createElement('div');
    header.className = 'osrs-p12 osrs-shadow';
    header.style.color = '#FFFF00';
    header.style.textAlign = 'center';
    header.appendChild(document.createTextNode('Welcome back, '));
    const nameStrong = document.createElement('strong');
    nameStrong.style.color = '#FFFFFF';
    nameStrong.textContent = s.displayName || s.username;
    header.appendChild(nameStrong);
    header.appendChild(document.createTextNode(` — ${lastStr}`));
    card.appendChild(header);

    // Stats strip
    const statsGrid = document.createElement('div');
    statsGrid.style.display = 'grid';
    statsGrid.style.gridTemplateColumns = 'repeat(4, 1fr)';
    statsGrid.style.gap = '6px';
    statsGrid.style.width = '100%';

    const cells: [string, string, string][] = [
      ['Combat Level', `${s.combatLevel}`, '#FF981F'],
      ['Total Level', `${s.totalLevel}`, '#FFFF00'],
      ['Quest Points', `${s.questPoints} / ${MAX_QUEST_POINTS}`, '#66CCFF'],
      ['Players Online', `${s.onlineCount.toLocaleString('en-US')} / 10,000`, '#00FF00'],
    ];

    for (const [lbl, val, col] of cells) {
      const cell = document.createElement('div');
      cell.style.background = '#2b241c';
      cell.style.border = '1px solid #0e0c09';
      cell.style.boxShadow = 'inset 1px 1px 0 #594c3c';
      cell.style.padding = '5px 4px';
      cell.style.textAlign = 'center';
      cell.innerHTML = `
        <div class="osrs-p11 osrs-shadow" style="color:#C9B992">${escapeHtml(lbl)}</div>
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
    const tutMsg =
      s.tutorialStep < 25
        ? `<strong>Tutorial Island Active (Step ${s.tutorialStep}/25):</strong> Follow the flashing blue tab highlights and yellow Hint Arrow to master every skill and graduate to Lumbridge!`
        : `<strong>Message of the Week:</strong> Master all <strong>${QUESTS.length} Quests (${MAX_QUEST_POINTS} QP)</strong>, <strong>${SPELLS.length} Spells</strong>, <strong>${PRAYERS.length} Prayers</strong>, <strong>${MUSIC_TRACK_LIST.length} Music Tracks</strong>, <strong>13 Weapon Special Attacks</strong> (Godswords, Dragon Claws, Dark Bow, Whip) &amp; endgame bosses: <strong>TzTok-Jad</strong>, <strong>General Graardor (God Wars)</strong>, <strong>Slayer Tower</strong>, <strong>KBD</strong>, <strong>Giant Mole</strong> &amp; <strong>Barrows</strong>!`;
    scroll.innerHTML = `
      <div style="font-weight:700;color:#7a0000;margin-bottom:3px;text-align:center">Open OldRune — Adventurer's Guide</div>
      <div style="margin-bottom:4px">${tutMsg}</div>
      <div style="color:#3d2b15">
        <strong>Controls:</strong> Left-Click walk/interact · Right-Click <em>Choose Option</em> · Middle-Drag or Arrows rotate camera · Scroll zoom · <strong>F1–F12</strong> stone tabs · <strong>M</strong> World Map · <strong>Space</strong> continue dialogue
      </div>
    `;
    card.appendChild(scroll);
    card.appendChild(this.buildUiModeToggle());

    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'osrs-play-btn';
    playBtn.textContent = 'CLICK HERE TO PLAY';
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
      const dt = Math.min(0.05, (now - this.lastFrameTs) / 1000);
      this.lastFrameTs = now;
      this.drawArchwayAndFlames(now / 1000, dt);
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
    window.removeEventListener('resize', this.resizeHandler);
    this.root.remove();
  }
}
