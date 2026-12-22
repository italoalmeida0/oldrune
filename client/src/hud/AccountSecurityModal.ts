// Open OldRune — Classic Stone Account Security Modal
// Supports Email Binding, Password Change, Active Sessions, and RFC 6238 TOTP 2FA (SVG QR + 8 Backup Codes)

import { localizeAuthError, tExtra } from '../i18n/extraStrings.js';
import { onLangChange, t } from '../i18n/index.js';
import { renderHudIcon } from '../shared/hudSvgIcons.js';
import {
  captureScrollState,
  captureUiPreservation,
  escapeHtml,
  restoreScrollState,
  restoreUiPreservation,
  type ScrollSnapshot,
} from './hudTypes.js';
import { renderQrSvg } from './qrCode.js';

export type SecuritySubTab = 'email' | 'password' | '2fa';

export interface AccountSecurityCallbacks {
  getAuthToken: () => string | null;
  onTokenRotated?: (apiToken: string, wsToken?: string) => void;
  onLocalChat?: (text: string) => void;
  onSfx?: (sound: string) => void;
}

interface SecurityStatusResponse {
  ok?: boolean;
  error?: string;
  username?: string;
  email?: string | null;
  totpEnabled?: boolean;
  backupCodesRemaining?: number;
  smtpConfigured?: boolean;
}

export class AccountSecurityModal {
  readonly root: HTMLDivElement;

  private visible = false;
  private activeSubTab: SecuritySubTab = 'email';
  private lastRenderedSubTab: SecuritySubTab | '' = '';
  private readonly secScrollMemory = new Map<SecuritySubTab, ScrollSnapshot>();
  private loading = false;
  private busy = false;

  private statusMsg = '';
  private statusKind: 'info' | 'ok' | 'err' = 'info';

  private username = '';
  private email: string | null = null;
  private totpEnabled = false;
  private backupCodesRemaining = 0;

  // Ephemeral 2FA enrollment & session revocation state
  private pendingSetup: { secret: string; otpauthUri: string } | null = null;
  private revealedBackupCodes: string[] | null = null;
  private confirmLogoutAll = false;

  private keyHandler: (e: KeyboardEvent) => void;
  private unsubLang: () => void;

  constructor(private readonly hostStage: HTMLElement, private readonly cb: AccountSecurityCallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'osrs-modal-window osrs-modal-surface osrs-security-modal';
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

  isOpen(): boolean {
    return this.visible;
  }

  open(initialTab: SecuritySubTab = 'email'): void {
    this.visible = true;
    this.activeSubTab = initialTab;
    this.statusMsg = '';
    this.statusKind = 'info';
    this.pendingSetup = null;
    this.revealedBackupCodes = null;
    this.confirmLogoutAll = false;
    if (!this.root.isConnected) {
      this.hostStage.appendChild(this.root);
    }
    this.root.style.display = 'flex';
    this.render();
    void this.fetchStatus();
  }

  close(): void {
    if (!this.visible) return;
    if (this.lastRenderedSubTab && this.root.childElementCount > 0) {
      const snap = captureScrollState(this.root);
      if (snap.entries.size > 0) this.secScrollMemory.set(this.lastRenderedSubTab, snap);
    }
    this.lastRenderedSubTab = '';
    this.visible = false;
    this.pendingSetup = null;
    this.revealedBackupCodes = null;
    this.root.style.display = 'none';
    this.root.innerHTML = '';
  }

  private async apiRequest<T>(
    method: 'GET' | 'POST',
    path: string,
    body?: Record<string, unknown>
  ): Promise<{ ok: boolean; status: number; data: T & { ok?: boolean; error?: string; message?: string } }> {
    const token = this.cb.getAuthToken();
    if (!token) {
      return {
        ok: false,
        status: 401,
        data: { ok: false, error: tExtra('sec.errNoToken') } as T & {
          ok?: boolean;
          error?: string;
        },
      };
    }
    try {
      const res = await fetch(path, {
        method,
        credentials: 'include',
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const data = (await res.json().catch(() => ({}))) as T & {
        ok?: boolean;
        error?: string;
        message?: string;
      };
      return { ok: res.ok && data.ok !== false, status: res.status, data };
    } catch {
      return {
        ok: false,
        status: 0,
        data: { ok: false, error: tExtra('sec.errUnreachable') } as T & {
          ok?: boolean;
          error?: string;
        },
      };
    }
  }

  private async fetchStatus(): Promise<void> {
    this.loading = true;
    this.render();
    const res = await this.apiRequest<SecurityStatusResponse>('GET', '/api/account/security');
    this.loading = false;
    if (res.ok) {
      this.username = res.data.username ?? this.username;
      this.email = res.data.email ?? null;
      this.totpEnabled = Boolean(res.data.totpEnabled);
      this.backupCodesRemaining = res.data.backupCodesRemaining ?? 0;
    } else {
      this.statusMsg = localizeAuthError(res.data.error, 'sec.errLoad');
      this.statusKind = 'err';
    }
    if (this.visible) this.render();
  }

  private setStatus(msg: string, kind: 'info' | 'ok' | 'err'): void {
    this.statusMsg = msg;
    this.statusKind = kind;
  }

  private async copyToClipboard(text: string, label: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.setStatus(tExtra('sec.copied', { label }), 'ok');
    } catch {
      this.setStatus(tExtra('sec.copyManual', { label: label.toLowerCase() }), 'info');
    }
    if (this.visible) this.render();
  }

  private render(): void {
    if (!this.visible) return;
    const sameTab = this.lastRenderedSubTab === this.activeSubTab;
    const hadContent = this.root.childElementCount > 0;
    const prevUiSnap = sameTab && hadContent ? captureUiPreservation(this.root) : null;
    if (this.lastRenderedSubTab && hadContent) {
      const prevScroll = prevUiSnap ? prevUiSnap.scroll : captureScrollState(this.root);
      if (prevScroll.entries.size > 0) {
        this.secScrollMemory.set(this.lastRenderedSubTab, prevScroll);
      }
    }
    this.lastRenderedSubTab = this.activeSubTab;
    this.root.innerHTML = '';

    // Titlebar
    const bar = document.createElement('div');
    bar.className = 'osrs-modal-titlebar';
    const title = document.createElement('span');
    title.style.minWidth = '0';
    title.style.overflow = 'hidden';
    title.style.textOverflow = 'ellipsis';
    title.style.whiteSpace = 'nowrap';
    title.textContent = `${t('settings.account')} — Open OldRune`;
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'osrs-close-x';
    closeBtn.innerHTML = renderHudIcon('close', 13);
    closeBtn.setAttribute('aria-label', tExtra('sec.closeAria'));
    closeBtn.title = tExtra('common.close');
    closeBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.close();
    });
    bar.append(title, closeBtn);
    this.root.appendChild(bar);

    // Sub-tabs (Email | Password | 2FA)
    const tabBar = document.createElement('div');
    tabBar.className = 'osrs-security-tabs';
    tabBar.style.flexWrap = 'wrap';
    const tabs: { id: SecuritySubTab; html: string }[] = [
      {
        id: 'email',
        html: this.email
          ? `<span>${escapeHtml(tExtra('sec.tabEmail'))}</span> ${renderHudIcon('check', 12)}`
          : `<span>${escapeHtml(tExtra('sec.tabEmail'))}</span>`,
      },
      { id: 'password', html: `<span>${escapeHtml(t('login.password'))}</span>` },
      {
        id: '2fa',
        html: `<span>${escapeHtml(
          this.totpEnabled ? tExtra('sec.tab2faOn') : tExtra('sec.tab2faOff')
        )}</span>`,
      },
    ];
    for (const tab of tabs) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.securityTab = tab.id;
      b.className = `osrs-stone-btn${this.activeSubTab === tab.id ? ' active' : ''}`;
      b.style.display = 'inline-flex';
      b.style.alignItems = 'center';
      b.style.justifyContent = 'center';
      b.style.gap = '4px';
      b.style.minWidth = '0';
      b.innerHTML = tab.html;
      b.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.activeSubTab = tab.id;
        this.statusMsg = '';
        this.render();
      });
      tabBar.appendChild(b);
    }
    this.root.appendChild(tabBar);

    // Status summary strip
    const strip = document.createElement('div');
    strip.className = 'osrs-security-strip osrs-p11 osrs-shadow';
    strip.style.flexWrap = 'wrap';
    strip.innerHTML =
      `<span>${escapeHtml(tExtra('sec.stripEmail'))} <strong style="color:${this.email ? '#00FF80' : '#FFB040'}">${
        this.email ? escapeHtml(this.email) : escapeHtml(tExtra('sec.notSet'))
      }</strong></span>` +
      `<span class="osrs-security-sep" aria-hidden="true">·</span>` +
      `<span>${escapeHtml(tExtra('sec.strip2fa'))} <strong style="color:${this.totpEnabled ? '#00FF80' : '#FF7060'}">${
        this.totpEnabled
          ? escapeHtml(tExtra('sec.2faEnabledStrip', { count: this.backupCodesRemaining }))
          : escapeHtml(tExtra('sec.2faDisabledStrip'))
      }</strong></span>`;
    this.root.appendChild(strip);

    const body = document.createElement('div');
    body.className = 'osrs-security-body osrs-scroll';

    if (this.statusMsg) {
      const msgEl = document.createElement('div');
      msgEl.className = `osrs-security-status ${this.statusKind}`;
      msgEl.textContent = this.statusMsg;
      body.appendChild(msgEl);
    }

    if (this.loading) {
      const loadEl = document.createElement('div');
      loadEl.className = 'osrs-p12 osrs-shadow';
      loadEl.style.color = '#E6D8B5';
      loadEl.style.textAlign = 'center';
      loadEl.style.padding = '28px 0';
      loadEl.textContent = tExtra('sec.loading');
      body.appendChild(loadEl);
    } else if (this.activeSubTab === 'email') {
      this.renderEmailTab(body);
    } else if (this.activeSubTab === 'password') {
      this.renderPasswordTab(body);
    } else {
      this.renderTwoFactorTab(body);
    }

    this.root.appendChild(body);

    if (prevUiSnap) {
      restoreUiPreservation(this.root, prevUiSnap);
    } else {
      const remembered = this.secScrollMemory.get(this.activeSubTab);
      if (remembered) {
        restoreScrollState(this.root, remembered);
      }
    }
  }

  private renderEmailTab(body: HTMLDivElement): void {
    const info = document.createElement('div');
    info.className = 'osrs-p11 osrs-shadow';
    info.style.color = '#E6D8B5';
    info.style.lineHeight = '15px';
    info.textContent = this.email ? tExtra('sec.emailUpdateInfo') : tExtra('sec.emailBindInfo');
    body.appendChild(info);

    const form = document.createElement('form');
    form.className = 'osrs-security-form';

    const emailInput = document.createElement('input');
    emailInput.className = 'osrs-input';
    emailInput.type = 'email';
    emailInput.maxLength = 120;
    emailInput.placeholder = tExtra('sec.emailPlaceholder');
    emailInput.value = this.email ?? '';
    emailInput.dataset.securityEmailInput = 'true';

    const passInput = document.createElement('input');
    passInput.className = 'osrs-input';
    passInput.type = 'password';
    passInput.maxLength = 128;
    passInput.required = true;
    passInput.autocomplete = 'current-password';
    passInput.placeholder = tExtra('sec.curPassPlaceholder');
    passInput.dataset.securityEmailPasswordInput = 'true';

    const mkRow = (label: string, input: HTMLInputElement) => {
      const row = document.createElement('label');
      row.className = 'osrs-security-row';
      const span = document.createElement('span');
      span.textContent = label;
      row.append(span, input);
      return row;
    };

    form.appendChild(mkRow(tExtra('sec.emailAddrLabel'), emailInput));
    form.appendChild(mkRow(tExtra('sec.curPassLabel'), passInput));

    const saveBtn = document.createElement('button');
    saveBtn.type = 'submit';
    saveBtn.className = 'osrs-stone-btn green';
    saveBtn.style.minHeight = '30px';
    saveBtn.style.padding = '4px 12px';
    saveBtn.disabled = this.busy;
    saveBtn.textContent = this.busy ? '...' : t('settings.bindEmail');
    form.appendChild(saveBtn);

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (this.busy) return;
      const email = emailInput.value.trim();
      const password = passInput.value;
      if (!/^[^\s@<>(),;:"'[\]\\]+@[^\s@<>(),;:"'[\]\\]+\.[^\s@<>(),;:"'[\]\\]{2,}$/.test(email)) {
        this.setStatus(tExtra('sec.errEmailInvalid'), 'err');
        this.render();
        return;
      }
      if (!password) {
        this.setStatus(tExtra('sec.errCurPassRequired'), 'err');
        this.render();
        return;
      }
      this.cb.onSfx?.('ui_click');
      this.busy = true;
      this.setStatus(tExtra('sec.emailUpdating'), 'info');
      this.render();

      const res = await this.apiRequest<{ email?: string; message?: string }>('POST', '/api/account/email', {
        email,
        password,
      });
      this.busy = false;
      if (res.ok) {
        this.email = res.data.email ?? email;
        this.setStatus(tExtra('sec.emailUpdated'), 'ok');
        this.cb.onLocalChat?.(tExtra('sec.emailUpdatedChat'));
      } else {
        this.setStatus(localizeAuthError(res.data.error, 'sec.emailUpdateFail'), 'err');
      }
      if (this.visible) this.render();
    });

    body.appendChild(form);
  }

  private renderPasswordTab(body: HTMLDivElement): void {
    const info = document.createElement('div');
    info.className = 'osrs-p11 osrs-shadow';
    info.style.color = '#E6D8B5';
    info.style.lineHeight = '15px';
    info.textContent = tExtra('sec.passInfo');
    body.appendChild(info);

    const form = document.createElement('form');
    form.className = 'osrs-security-form';

    const curInput = document.createElement('input');
    curInput.className = 'osrs-input';
    curInput.type = 'password';
    curInput.maxLength = 64;
    curInput.autocomplete = 'current-password';
    curInput.placeholder = tExtra('sec.passCurPh');

    const newInput = document.createElement('input');
    newInput.className = 'osrs-input';
    newInput.type = 'password';
    newInput.maxLength = 64;
    newInput.autocomplete = 'new-password';
    newInput.placeholder = tExtra('sec.passNewPh');

    const confInput = document.createElement('input');
    confInput.className = 'osrs-input';
    confInput.type = 'password';
    confInput.maxLength = 64;
    confInput.autocomplete = 'new-password';
    confInput.placeholder = tExtra('sec.passConfPh');

    const mkRow = (label: string, input: HTMLInputElement) => {
      const row = document.createElement('label');
      row.className = 'osrs-security-row';
      const span = document.createElement('span');
      span.textContent = label;
      row.append(span, input);
      return row;
    };

    form.append(
      mkRow(tExtra('sec.passCurLabel'), curInput),
      mkRow(tExtra('sec.passNewLabel'), newInput),
      mkRow(tExtra('sec.passConfLabel'), confInput)
    );

    const submitBtn = document.createElement('button');
    submitBtn.type = 'submit';
    submitBtn.className = 'osrs-stone-btn green';
    submitBtn.style.minHeight = '30px';
    submitBtn.style.padding = '4px 12px';
    submitBtn.disabled = this.busy;
    submitBtn.textContent = this.busy ? '...' : t('settings.changePassword');
    form.appendChild(submitBtn);

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (this.busy) return;
      if (!curInput.value) {
        this.setStatus(tExtra('sec.errEnterCurPass'), 'err');
        this.render();
        return;
      }
      if (newInput.value.length < 4) {
        this.setStatus(tExtra('sec.errNewPassLen'), 'err');
        this.render();
        return;
      }
      if (newInput.value !== confInput.value) {
        this.setStatus(tExtra('sec.errNewPassMatch'), 'err');
        this.render();
        return;
      }
      this.cb.onSfx?.('ui_click');
      this.busy = true;
      this.setStatus(tExtra('sec.passUpdating'), 'info');
      this.render();

      const res = await this.apiRequest<{ token?: string; apiToken?: string; message?: string }>(
        'POST',
        '/api/account/change-password',
        { currentPassword: curInput.value, newPassword: newInput.value }
      );
      this.busy = false;
      if (res.ok) {
        const nextApiToken = res.data.apiToken || res.data.token;
        if (nextApiToken) this.cb.onTokenRotated?.(nextApiToken, res.data.token);
        this.setStatus(tExtra('sec.passChanged'), 'ok');
        this.cb.onLocalChat?.(tExtra('sec.passChangedChat'));
      } else {
        this.setStatus(localizeAuthError(res.data.error, 'sec.passChangeFail'), 'err');
      }
      if (this.visible) this.render();
    });

    body.appendChild(form);

    // Active Sessions / Sign Out All Devices (revokes all rotating refresh tokens + Bearer sessions)
    const sessWrap = document.createElement('div');
    sessWrap.style.marginTop = '10px';
    sessWrap.style.paddingTop = '8px';
    sessWrap.style.borderTop = '1px solid #262019';
    sessWrap.style.display = 'flex';
    sessWrap.style.flexDirection = 'column';
    sessWrap.style.gap = '6px';

    const sessInfo = document.createElement('div');
    sessInfo.className = 'osrs-p11 osrs-shadow';
    sessInfo.style.color = '#C9B992';
    sessInfo.style.lineHeight = '14px';
    sessInfo.textContent = tExtra('sec.sessionsInfo');

    const logoutAllLabel = t('settings.logoutAllDevices');
    const logoutAllBtn = document.createElement('button');
    logoutAllBtn.type = 'button';
    logoutAllBtn.dataset.logoutAllDevices = 'true';
    logoutAllBtn.className = 'osrs-stone-btn red';
    logoutAllBtn.style.minHeight = '28px';
    logoutAllBtn.style.padding = '4px 10px';
    logoutAllBtn.disabled = this.busy;
    logoutAllBtn.textContent = this.confirmLogoutAll ? `${logoutAllLabel}?` : logoutAllLabel;
    logoutAllBtn.addEventListener('click', async () => {
      if (this.busy) return;
      this.cb.onSfx?.('ui_click');
      if (!this.confirmLogoutAll) {
        this.confirmLogoutAll = true;
        this.setStatus(tExtra('sec.logoutAllConfirmPrompt', { btn: logoutAllLabel }), 'info');
        this.render();
        return;
      }
      this.confirmLogoutAll = false;
      this.busy = true;
      this.setStatus(tExtra('sec.logoutAllBusy'), 'info');
      this.render();

      const res = await this.apiRequest<{ message?: string }>('POST', '/api/auth/logout-all', {});
      this.busy = false;
      if (res.ok) {
        this.setStatus(tExtra('sec.logoutAllDone'), 'ok');
        this.cb.onLocalChat?.(tExtra('sec.logoutAllChat'));
      } else {
        this.setStatus(localizeAuthError(res.data.error, 'sec.logoutAllFail'), 'err');
      }
      if (this.visible) this.render();
    });

    sessWrap.append(sessInfo, logoutAllBtn);
    body.appendChild(sessWrap);
  }

  private renderTwoFactorTab(body: HTMLDivElement): void {
    // State A: Just enabled -> display 8 one-time Backup Recovery Codes!
    if (this.revealedBackupCodes && this.revealedBackupCodes.length > 0) {
      const warn = document.createElement('div');
      warn.className = 'osrs-p11 osrs-shadow';
      warn.style.color = '#FFFF00';
      warn.style.lineHeight = '15px';
      warn.textContent = tExtra('sec.2faBackupWarn');
      body.appendChild(warn);

      const grid = document.createElement('div');
      grid.className = 'osrs-backup-codes-grid';
      for (const code of this.revealedBackupCodes) {
        const chip = document.createElement('div');
        chip.className = 'osrs-backup-code-chip';
        chip.textContent = code;
        grid.appendChild(chip);
      }
      body.appendChild(grid);

      const row = document.createElement('div');
      row.style.display = 'flex';
      row.style.flexWrap = 'wrap';
      row.style.gap = '8px';
      row.style.justifyContent = 'center';

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'osrs-stone-btn';
      copyBtn.style.padding = '4px 10px';
      copyBtn.textContent = tExtra('sec.copyAllCodes');
      copyBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        void this.copyToClipboard(this.revealedBackupCodes!.join('\n'), tExtra('sec.backupCodesLabel'));
      });

      const doneBtn = document.createElement('button');
      doneBtn.type = 'button';
      doneBtn.className = 'osrs-stone-btn green';
      doneBtn.style.padding = '4px 12px';
      doneBtn.textContent = tExtra('sec.savedMyCodes');
      doneBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.revealedBackupCodes = null;
        this.render();
      });

      row.append(copyBtn, doneBtn);
      body.appendChild(row);
      return;
    }

    // State B: Setup QR code & verification step
    if (this.pendingSetup) {
      const setup = this.pendingSetup;
      const layout = document.createElement('div');
      layout.className = 'osrs-2fa-setup-layout';

      const qrWrap = document.createElement('div');
      qrWrap.className = 'osrs-2fa-qr-box';
      qrWrap.innerHTML = renderQrSvg(setup.otpauthUri, 152);
      layout.appendChild(qrWrap);

      const right = document.createElement('div');
      right.style.display = 'flex';
      right.style.flexDirection = 'column';
      right.style.gap = '6px';
      right.style.minWidth = '0';

      const instr = document.createElement('div');
      instr.className = 'osrs-p11 osrs-shadow';
      instr.style.color = '#E6D8B5';
      instr.style.lineHeight = '14px';
      instr.textContent = tExtra('sec.2faQrInstr');
      right.appendChild(instr);

      const secretRow = document.createElement('div');
      secretRow.className = 'osrs-2fa-secret-row';
      const secretCode = document.createElement('code');
      secretCode.className = 'osrs-2fa-secret-code';
      secretCode.textContent = setup.secret.replace(/(.{4})(?=.)/g, '$1 ');
      secretCode.title = setup.secret;
      const copyKeyBtn = document.createElement('button');
      copyKeyBtn.type = 'button';
      copyKeyBtn.className = 'osrs-stone-btn';
      copyKeyBtn.style.padding = '3px 8px';
      copyKeyBtn.textContent = tExtra('sec.copyKey');
      copyKeyBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        void this.copyToClipboard(setup.secret, tExtra('sec.secretKeyLabel'));
      });
      secretRow.append(secretCode, copyKeyBtn);
      right.appendChild(secretRow);

      const form = document.createElement('form');
      form.style.display = 'flex';
      form.style.flexDirection = 'column';
      form.style.gap = '6px';

      const codeInput = document.createElement('input');
      codeInput.className = 'osrs-input';
      codeInput.type = 'text';
      codeInput.inputMode = 'numeric';
      codeInput.maxLength = 10;
      codeInput.autocomplete = 'one-time-code';
      codeInput.placeholder = tExtra('sec.enter6DigitPh');
      codeInput.dataset.totpVerifyInput = 'true';
      form.appendChild(codeInput);

      const btnRow = document.createElement('div');
      btnRow.style.display = 'flex';
      btnRow.style.flexWrap = 'wrap';
      btnRow.style.gap = '6px';

      const verifyBtn = document.createElement('button');
      verifyBtn.type = 'submit';
      verifyBtn.className = 'osrs-stone-btn green';
      verifyBtn.style.flex = '1 1 110px';
      verifyBtn.style.padding = '4px 8px';
      verifyBtn.disabled = this.busy;
      verifyBtn.textContent = this.busy ? tExtra('sec.verifying') : tExtra('sec.confirmEnable');

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'osrs-stone-btn';
      cancelBtn.style.padding = '4px 10px';
      cancelBtn.textContent = tExtra('common.cancel');
      cancelBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.pendingSetup = null;
        this.statusMsg = '';
        this.render();
      });

      btnRow.append(verifyBtn, cancelBtn);
      form.appendChild(btnRow);

      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (this.busy) return;
        const code = codeInput.value.replace(/\s+/g, '').trim();
        if (code.length < 6) {
          this.setStatus(tExtra('sec.errEnter6Digit'), 'err');
          this.render();
          return;
        }
        this.cb.onSfx?.('ui_click');
        this.busy = true;
        this.setStatus(tExtra('sec.verifyingCode'), 'info');
        this.render();

        const res = await this.apiRequest<{
          totpEnabled?: boolean;
          backupCodes?: string[];
          message?: string;
        }>('POST', '/api/account/2fa/verify', { code });
        this.busy = false;
        if (res.ok) {
          this.totpEnabled = true;
          this.pendingSetup = null;
          this.revealedBackupCodes = res.data.backupCodes ?? [];
          this.backupCodesRemaining = this.revealedBackupCodes.length;
          this.setStatus(tExtra('sec.2faEnabledOk'), 'ok');
          this.cb.onLocalChat?.(tExtra('sec.2faEnabledChat'));
        } else {
          this.setStatus(localizeAuthError(res.data.error, 'sec.2faInvalidCode'), 'err');
        }
        if (this.visible) this.render();
      });

      right.appendChild(form);
      layout.appendChild(right);
      body.appendChild(layout);
      return;
    }

    // State C: 2FA Disabled -> Offer Enable 2FA
    if (!this.totpEnabled) {
      const info = document.createElement('div');
      info.className = 'osrs-p11 osrs-shadow';
      info.style.color = '#E6D8B5';
      info.style.lineHeight = '16px';
      info.textContent = tExtra('sec.2faDisabledInfo');
      body.appendChild(info);

      const enableBtn = document.createElement('button');
      enableBtn.type = 'button';
      enableBtn.dataset.enable2faBtn = 'true';
      enableBtn.className = 'osrs-stone-btn green';
      enableBtn.style.minHeight = '34px';
      enableBtn.style.padding = '5px 14px';
      enableBtn.style.marginTop = '8px';
      enableBtn.disabled = this.busy;
      enableBtn.textContent = this.busy ? '...' : t('settings.enable2fa');
      enableBtn.addEventListener('click', async () => {
        if (this.busy) return;
        this.cb.onSfx?.('ui_click');
        this.busy = true;
        this.setStatus(tExtra('sec.2faGenerating'), 'info');
        this.render();

        const res = await this.apiRequest<{
          secret?: string;
          otpauthUri?: string;
          otpauthUrl?: string;
        }>('POST', '/api/account/2fa/setup', {});
        this.busy = false;
        const uri = res.data.otpauthUri || res.data.otpauthUrl;
        if (res.ok && res.data.secret && uri) {
          this.pendingSetup = { secret: res.data.secret, otpauthUri: uri };
          this.statusMsg = '';
        } else {
          this.setStatus(localizeAuthError(res.data.error, 'sec.2faSetupFail'), 'err');
        }
        if (this.visible) this.render();
      });
      body.appendChild(enableBtn);
      return;
    }

    // State D: 2FA Enabled -> Show Active Badge + Disable 2FA form
    const activeInfo = document.createElement('div');
    activeInfo.className = 'osrs-p11 osrs-shadow';
    activeInfo.style.color = '#90FF90';
    activeInfo.style.lineHeight = '15px';
    activeInfo.textContent = tExtra('sec.2faActiveInfo', { count: this.backupCodesRemaining });
    body.appendChild(activeInfo);

    const form = document.createElement('form');
    form.className = 'osrs-security-form';

    const passInput = document.createElement('input');
    passInput.className = 'osrs-input';
    passInput.type = 'password';
    passInput.maxLength = 64;
    passInput.placeholder = tExtra('sec.passCurPh');

    const codeInput = document.createElement('input');
    codeInput.className = 'osrs-input';
    codeInput.type = 'text';
    codeInput.maxLength = 16;
    codeInput.placeholder = tExtra('sec.2faCodePh');

    const mkRow = (label: string, input: HTMLInputElement) => {
      const row = document.createElement('label');
      row.className = 'osrs-security-row';
      const span = document.createElement('span');
      span.textContent = label;
      row.append(span, input);
      return row;
    };

    form.append(mkRow(tExtra('sec.passLabel'), passInput), mkRow(tExtra('sec.2faCodeLabel'), codeInput));

    const disableBtn = document.createElement('button');
    disableBtn.type = 'submit';
    disableBtn.className = 'osrs-stone-btn red';
    disableBtn.style.minHeight = '30px';
    disableBtn.style.padding = '4px 12px';
    disableBtn.disabled = this.busy;
    disableBtn.textContent = this.busy ? '...' : t('settings.disable2fa');
    form.appendChild(disableBtn);

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (this.busy) return;
      const code = codeInput.value.replace(/\s+/g, '').trim();
      if (!passInput.value || !code) {
        this.setStatus(tExtra('sec.errDisableFields'), 'err');
        this.render();
        return;
      }
      this.cb.onSfx?.('ui_click');
      this.busy = true;
      this.setStatus(tExtra('sec.2faDisabling'), 'info');
      this.render();

      const res = await this.apiRequest<{ totpEnabled?: boolean; message?: string }>(
        'POST',
        '/api/account/2fa/disable',
        { password: passInput.value, code }
      );
      this.busy = false;
      if (res.ok) {
        this.totpEnabled = false;
        this.backupCodesRemaining = 0;
        this.setStatus(tExtra('sec.2faDisabledOk'), 'ok');
        this.cb.onLocalChat?.(tExtra('sec.2faDisabledChat'));
      } else {
        this.setStatus(localizeAuthError(res.data.error, 'sec.2faDisableFail'), 'err');
      }
      if (this.visible) this.render();
    });

    body.appendChild(form);
  }

  destroy(): void {
    this.unsubLang();
    window.removeEventListener('keydown', this.keyHandler);
    this.root.remove();
  }
}
