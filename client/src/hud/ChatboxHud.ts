// Authentic 2007 OSRS Curled Parchment Chatbox (519x165),
// NPC Animated Dialogue, Make-X Production Bar, Staircase Chooser & Level-Up Celebration!

import {
  C2SMessage,
  ChatMessageEvent,
  ClimbChoicePrompt,
  DEFAULT_APPEARANCE,
  DialogueState,
  HAIR_COLORS,
  HintArrowState,
  MakeXPrompt,
  PlayerAppearance,
  SKIN_COLORS,
  TORSO_COLORS,
} from '../../../shared/index.js';
import { SKILL_META, SkillId } from '../../../shared/skills.js';
import {
  getLang,
  onLangChange,
  t,
  tAction,
  tDialogue,
  tExamine,
  tSkill,
  tSystem,
  tTutorial,
} from '../i18n/index.js';
import {
  ChatboxPromptRequest,
  ContextMenuOption,
  GOLD_CROWN_SVG,
  escapeHtml,
} from './hudTypes.js';
import { parseOsrsNumericInput, spriteAtlas } from './spriteAtlas.js';
import { renderHudIcon } from '../shared/hudSvgIcons.js';

export type ChatFilterTab = 'all' | 'game' | 'public' | 'private' | 'channel' | 'clan' | 'trade';
export type ChatFilterMode = 'On' | 'Friends' | 'Off' | 'Hide' | 'Filtered';

const STANDARD_FILTER_MODES: readonly ChatFilterMode[] = ['On', 'Friends', 'Off', 'Hide'];
const GAME_FILTER_MODES: readonly ChatFilterMode[] = ['On', 'Filtered', 'Off'];
const MAX_CHAT_MESSAGES = 100;
const SPLIT_PM_MAX_LINES = 5;

export interface LevelUpBannerState {
  skill: SkillId;
  newLevel: number;
  combatLevel: number;
}

export interface ChatboxCallbacks {
  onSend: (msg: C2SMessage) => void;
  onOpenReportAbuse?: () => void;
  onOpenContextMenu?: (clientX: number, clientY: number, options: ContextMenuOption[]) => void;
  onSfx?: (sound: string) => void;
}

export class ChatboxHud {
  readonly root: HTMLDivElement;
  private readonly mobileBarEl: HTMLDivElement;
  private readonly mobileToggleBtn: HTMLButtonElement;
  private readonly mobileToastEl: HTMLDivElement;
  private readonly splitPmEl: HTMLDivElement;
  private readonly tutorialStrip: HTMLDivElement;
  private readonly bodyEl: HTMLDivElement;
  private readonly filterBar: HTMLDivElement;

  private readonly chatLogEl: HTMLDivElement;
  private readonly promptNameEl: HTMLSpanElement;
  private readonly inputEl: HTMLInputElement;
  private readonly inputMirrorEl: HTMLSpanElement;
  private readonly mobileSendBtn: HTMLButtonElement;
  private reportBtn!: HTMLButtonElement;
  private readonly chatModeWrap: HTMLDivElement;
  private readonly overlayModeWrap: HTMLDivElement;

  private playerName = 'Adventurer';
  private playerAppearance: PlayerAppearance = { ...DEFAULT_APPEARANCE };
  private friendNames: ReadonlySet<string> = new Set();
  private pmTarget: string | null = null;
  private collapsed = false;
  private mobileExpanded = false;
  private translucent = false;
  private splitPrivateChat = true;

  private activeTab: ChatFilterTab = 'all';
  private tabModes: Record<Exclude<ChatFilterTab, 'all'>, ChatFilterMode> = {
    game: 'On',
    public: 'On',
    private: 'On',
    channel: 'On',
    clan: 'On',
    trade: 'On',
  };
  private filterButtons = new Map<ChatFilterTab, HTMLButtonElement>();

  private readonly msgRing: (ChatMessageEvent | undefined)[] = new Array(MAX_CHAT_MESSAGES);
  private msgWriteIdx = 0;
  private msgCount = 0;
  private readonly pendingDomMsgs: ChatMessageEvent[] = [];
  private chatFlushRafId: number | null = null;
  private fullRebuildPending = false;
  private dialogue: DialogueState | null = null;
  private makeX: MakeXPrompt | null = null;
  private makeXQty: number = 28; // 28 = All, or custom X
  private makeXCustomQty: number | null = null;
  private climbPrompt: ClimbChoicePrompt | null = null;
  private levelUpBanner: LevelUpBannerState | null = null;
  private chatPrompt: ChatboxPromptRequest | null = null;
  private lastTutorialHint: HintArrowState | null = null;
  private questDialogueHints: readonly string[] | null = null;

  private portraitAnimId: number | null = null;
  private keyHandler: (e: KeyboardEvent) => void;
  private unsubLang: () => void;

  constructor(anchor: HTMLElement, private readonly cb: ChatboxCallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'osrs-chatbox-wrap';

    // Compact Mobile Top-Left Toggle Pill + Last-Line Toast (hidden in Desktop mode!)
    this.mobileBarEl = document.createElement('div');
    this.mobileBarEl.className = 'osrs-mobile-chat-bar';

    this.mobileToggleBtn = document.createElement('button');
    this.mobileToggleBtn.type = 'button';
    this.mobileToggleBtn.className = 'osrs-stone-btn osrs-mobile-chat-btn';
    this.mobileToggleBtn.textContent = 'Chat ▼';
    this.mobileToggleBtn.title = 'Toggle chatbox';
    this.mobileToggleBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.setMobileExpanded(!this.mobileExpanded);
    });

    this.mobileToastEl = document.createElement('div');
    this.mobileToastEl.className = 'osrs-mobile-chat-toast osrs-p11 osrs-shadow';
    this.mobileToastEl.textContent = 'Welcome to Open OldRune.';
    this.mobileToastEl.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.setMobileExpanded(!this.mobileExpanded);
    });

    this.mobileBarEl.append(this.mobileToggleBtn, this.mobileToastEl);
    this.root.appendChild(this.mobileBarEl);

    // Split Private Chat floating stream directly above chatbox (classic cyan #00FFFF)
    this.splitPmEl = document.createElement('div');
    this.splitPmEl.className = 'osrs-split-pm-stack';
    this.root.appendChild(this.splitPmEl);

    // Tutorial Island objective strip right above chatbox
    this.tutorialStrip = document.createElement('div');
    this.tutorialStrip.className = 'osrs-tutorial-strip hidden';
    this.root.appendChild(this.tutorialStrip);

    // Parchment body (519x138)
    this.bodyEl = document.createElement('div');
    this.bodyEl.className = 'osrs-chat-body osrs-parchment-surface osrs-no-shadow';

    // Normal chat view
    this.chatModeWrap = document.createElement('div');
    this.chatModeWrap.style.display = 'flex';
    this.chatModeWrap.style.flexDirection = 'column';
    this.chatModeWrap.style.height = '100%';

    this.chatLogEl = document.createElement('div');
    this.chatLogEl.className = 'osrs-chat-log osrs-scroll';
    this.chatModeWrap.appendChild(this.chatLogEl);

    const inputRow = document.createElement('div');
    inputRow.className = 'osrs-chat-input-row';
    inputRow.addEventListener('click', () => {
      if (!this.hasOverlay()) this.inputEl.focus({ preventScroll: true });
    });

    this.promptNameEl = document.createElement('span');
    this.promptNameEl.className = 'osrs-chat-prompt-name';
    this.promptNameEl.textContent = `${this.playerName}:`;

    // Inline typing track so the classic blue blinking '*' sits IMMEDIATELY after the typed text!
    const inputTrack = document.createElement('div');
    inputTrack.className = 'osrs-chat-input-track';

    this.inputMirrorEl = document.createElement('span');
    this.inputMirrorEl.className = 'osrs-chat-input-mirror';
    this.inputMirrorEl.setAttribute('aria-hidden', 'true');

    this.inputEl = document.createElement('input');
    this.inputEl.className = 'osrs-chat-input';
    this.inputEl.type = 'text';
    this.inputEl.maxLength = 120;
    this.inputEl.spellcheck = false;
    this.inputEl.setAttribute('aria-label', 'Chat message');
    this.inputEl.addEventListener('input', () => this.syncInputWidth());
    this.inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        this.submitInput();
      } else if (e.key === 'Escape') {
        this.pmTarget = null;
        this.updatePromptLabel();
        this.inputEl.value = '';
        this.syncInputWidth();
        this.inputEl.blur();
      }
    });

    const asterisk = document.createElement('span');
    asterisk.className = 'osrs-chat-asterisk';
    asterisk.textContent = '*';

    this.mobileSendBtn = document.createElement('button');
    this.mobileSendBtn.type = 'button';
    this.mobileSendBtn.className = 'osrs-stone-btn osrs-btn-with-icon osrs-mobile-chat-send';
    this.mobileSendBtn.innerHTML = `${renderHudIcon('send', 11, 'osrs-hud-svg')}<span>${escapeHtml(t('chat.send'))}</span>`;
    this.mobileSendBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onSfx?.('ui_click');
      this.submitInput();
    });

    inputTrack.append(this.inputMirrorEl, this.inputEl, asterisk);
    inputRow.append(this.promptNameEl, inputTrack, this.mobileSendBtn);
    this.chatModeWrap.appendChild(inputRow);
    this.syncInputWidth();

    // Overlay mode (NPC Dialogue / Make-X / Climb Chooser / Level-Up)
    this.overlayModeWrap = document.createElement('div');
    this.overlayModeWrap.style.display = 'none';
    this.overlayModeWrap.style.height = '100%';

    this.bodyEl.appendChild(this.chatModeWrap);
    this.bodyEl.appendChild(this.overlayModeWrap);
    this.root.appendChild(this.bodyEl);

    // Bottom 8-button stone filter bar (23px tall)
    this.filterBar = document.createElement('div');
    this.filterBar.className = 'osrs-chat-filters';
    this.buildFilterBar();
    this.root.appendChild(this.filterBar);

    anchor.appendChild(this.root);

    // Global chatbox hotkeys (Space for Dialogue/Level-Up/Make-X, 1-5 for options, Enter to focus chat)
    this.keyHandler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target?.isContentEditable;
      if (typing) return;

      if (this.levelUpBanner && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        this.cb.onSfx?.('ui_click');
        this.levelUpBanner = null;
        this.renderActiveMode();
        return;
      }

      if (this.climbPrompt) {
        if (e.key === '1') {
          e.preventDefault();
          const id = this.climbPrompt.objectId;
          this.climbPrompt = null;
          this.cb.onSend({ t: 'climb_choice', objectId: id, direction: 'up' });
          this.renderActiveMode();
          return;
        }
        if (e.key === '2') {
          e.preventDefault();
          const id = this.climbPrompt.objectId;
          this.climbPrompt = null;
          this.cb.onSend({ t: 'climb_choice', objectId: id, direction: 'down' });
          this.renderActiveMode();
          return;
        }
        if (e.key === '3' || e.key === 'Escape') {
          e.preventDefault();
          this.climbPrompt = null;
          this.renderActiveMode();
          return;
        }
      }

      if (this.dialogue) {
        if (this.dialogue.options && this.dialogue.options.length > 0) {
          const num = Number(e.key);
          if (num >= 1 && num <= this.dialogue.options.length) {
            e.preventDefault();
            this.cb.onSfx?.('ui_click');
            this.cb.onSend({ t: 'dialogue_option', optionId: this.dialogue.options[num - 1].id });
            return;
          }
        } else if (this.dialogue.canContinue && e.key === ' ') {
          e.preventDefault();
          this.cb.onSfx?.('ui_click');
          this.cb.onSend({ t: 'dialogue_continue' });
          return;
        }
      }

      if (this.makeX) {
        if (e.key === 'Escape') {
          e.preventDefault();
          this.makeX = null;
          this.cb.onSend({ t: 'close_modal' });
          this.renderActiveMode();
          return;
        }
        if (e.key === ' ' && this.makeX.options.length > 0) {
          e.preventDefault();
          const first = this.makeX.options.find((o) => o.canMake) ?? this.makeX.options[0];
          if (first) this.confirmMakeX(first.recipeId);
          return;
        }
        const num = Number(e.key);
        if (num >= 1 && num <= this.makeX.options.length) {
          e.preventDefault();
          const opt = this.makeX.options[num - 1];
          if (opt && opt.canMake) this.confirmMakeX(opt.recipeId);
          return;
        }
      }

      if (e.key === 'Enter' && !this.hasOverlay()) {
        e.preventDefault();
        this.collapsed = false;
        this.bodyEl.classList.remove('collapsed');
        this.inputEl.focus({ preventScroll: true });
      }
    };
    window.addEventListener('keydown', this.keyHandler);

    spriteAtlas.onReady(() => {
      if (this.makeX || this.levelUpBanner) this.renderActiveMode();
    });

    this.unsubLang = onLangChange(() => {
      this.inputEl.setAttribute('aria-label', t('chat.placeholder'));
      this.inputEl.title = t('chat.placeholder');
      this.mobileSendBtn.innerHTML = `${renderHudIcon('send', 11, 'osrs-hud-svg')}<span>${escapeHtml(t('chat.send'))}</span>`;
      this.reportBtn.innerHTML = `${renderHudIcon('report', 10, 'osrs-hud-svg')}<span class="osrs-btn-lbl">${escapeHtml(t('chat.report'))}</span>`;
      this.reportBtn.title = t('chat.reportTitle');
      this.updateFilterBarVisuals();
      this.setTutorialHint(this.lastTutorialHint);
      this.renderChatLog();
      if (this.msgCount > 0) {
        const lastMsg = this.msgRing[(this.msgWriteIdx - 1 + MAX_CHAT_MESSAGES) % MAX_CHAT_MESSAGES];
        if (lastMsg) this.updateMobileToast(lastMsg);
      }
      if (this.hasOverlay()) this.renderActiveMode();
    });
  }

  private buildFilterBar(): void {
    const tabs: { id: ChatFilterTab; label: string; filterable: boolean }[] = [
      { id: 'all', label: 'All', filterable: false },
      { id: 'game', label: 'Game', filterable: true },
      { id: 'public', label: 'Public', filterable: true },
      { id: 'private', label: 'Private', filterable: true },
      { id: 'channel', label: 'Channel', filterable: true },
      { id: 'clan', label: 'Clan', filterable: true },
      { id: 'trade', label: 'Trade', filterable: true },
    ];

    for (const tTab of tabs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `osrs-chat-filter-btn${tTab.id === this.activeTab ? ' active' : ''}`;
      btn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        if (this.activeTab === tTab.id && !this.hasOverlay()) {
          this.collapsed = !this.collapsed;
          this.bodyEl.classList.toggle('collapsed', this.collapsed);
        } else {
          this.activeTab = tTab.id;
          this.collapsed = false;
          this.bodyEl.classList.remove('collapsed');
          this.updateFilterBarVisuals();
          this.renderChatLog();
        }
      });

      btn.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        const clearOpt: ContextMenuOption = {
          verb: t('chat.clearHistory'),
          onSelect: () => this.clearHistory(),
        };
        if (!tTab.filterable) {
          this.cb.onOpenContextMenu?.(e.clientX, e.clientY, [clearOpt]);
          return;
        }
        const key = tTab.id as Exclude<ChatFilterTab, 'all'>;
        const modes = key === 'game' ? GAME_FILTER_MODES : STANDARD_FILTER_MODES;
        if (this.cb.onOpenContextMenu) {
          const tabLbl = this.getFilterTabLabel(tTab.id);
          const opts: ContextMenuOption[] = modes.map((mode) => ({
            verb: `${tabLbl}:`,
            targetName: this.formatFilterMode(mode),
            onSelect: () => {
              this.tabModes[key] = mode;
              this.updateFilterBarVisuals();
              this.renderChatLog();
            },
          }));
          opts.push(clearOpt);
          this.cb.onOpenContextMenu(e.clientX, e.clientY, opts);
        } else {
          const idx = modes.indexOf(this.tabModes[key]);
          this.tabModes[key] = modes[(idx + 1) % modes.length];
          this.updateFilterBarVisuals();
          this.renderChatLog();
        }
      });

      this.filterButtons.set(tTab.id, btn);
      this.filterBar.appendChild(btn);
    }

    const reportBtn = document.createElement('button');
    reportBtn.type = 'button';
    reportBtn.className = 'osrs-chat-filter-btn report';
    reportBtn.innerHTML = `${renderHudIcon('report', 10, 'osrs-hud-svg')}<span class="osrs-btn-lbl">${escapeHtml(t('chat.report'))}</span>`;
    reportBtn.title = t('chat.reportTitle');
    reportBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      if (this.cb.onOpenReportAbuse) {
        this.cb.onOpenReportAbuse();
      } else {
        this.pushMessage({
          channel: 'game',
          text: 'Thank you for helping keep Open OldRune safe and respectful!',
          ts: Date.now(),
        });
      }
    });
    this.reportBtn = reportBtn;
    this.filterBar.appendChild(reportBtn);

    this.updateFilterBarVisuals();
  }

  private syncInputWidth(): void {
    this.inputMirrorEl.textContent = this.inputEl.value;
    const measured = Math.min(360, Math.max(4, this.inputMirrorEl.offsetWidth + 2));
    this.inputEl.style.width = `${measured}px`;
  }

  private modeColor(mode: ChatFilterMode): string {
    if (mode === 'On') return '#00D800';
    if (mode === 'Friends') return '#E0B800';
    if (mode === 'Filtered') return '#E0B800';
    if (mode === 'Hide') return '#38A8E8';
    return '#E83030';
  }

  private getFilterTabLabel(id: ChatFilterTab): string {
    switch (id) {
      case 'all':
        return t('chat.all');
      case 'game':
        return t('chat.game');
      case 'public':
        return t('chat.public');
      case 'private':
        return t('chat.private');
      case 'trade':
        return t('chat.trade');
      case 'channel':
        return getLang() === 'en' ? 'Channel' : 'Canal';
      case 'clan':
        return getLang() === 'pt-BR' ? 'Clã' : 'Clan';
    }
  }

  private formatFilterMode(mode: ChatFilterMode): string {
    const lang = getLang();
    switch (mode) {
      case 'On':
        return lang === 'pt-BR' ? 'Lig.' : lang === 'es' ? 'Sí' : 'On';
      case 'Off':
        return lang === 'pt-BR' ? 'Desl.' : lang === 'es' ? 'No' : 'Off';
      case 'Hide':
        return t('chat.stateHide');
      case 'Friends':
        return t('chat.stateFriends');
      case 'Filtered':
        return lang === 'en' ? 'Filt.' : 'Filtr.';
    }
  }

  private updateFilterBarVisuals(): void {
    for (const [id, btn] of this.filterButtons) {
      btn.classList.toggle('active', id === this.activeTab);
      const label = this.getFilterTabLabel(id);
      btn.title = label;
      if (id === 'all') {
        btn.innerHTML = `<span>${escapeHtml(label)}</span>`;
      } else {
        const mode = this.tabModes[id];
        const modeLabel = this.formatFilterMode(mode);
        btn.innerHTML = `<span>${escapeHtml(label)}</span><span class="osrs-chat-filter-mode" style="color:${this.modeColor(mode)}">${escapeHtml(modeLabel)}</span>`;
      }
    }
  }

  private updatePromptLabel(): void {
    const lang = getLang();
    const toPrefix = lang === 'pt-BR' ? 'Para' : lang === 'es' ? 'Para' : 'To';
    if (this.pmTarget) {
      this.promptNameEl.textContent = `${toPrefix} ${this.pmTarget}:`;
      this.promptNameEl.style.color = '#006688';
    } else {
      this.promptNameEl.textContent = `${this.playerName}:`;
      this.promptNameEl.style.color = '';
    }
  }

  private submitInput(): void {
    const raw = this.inputEl.value.trim();
    this.inputEl.value = '';
    this.syncInputWidth();
    if (!raw) {
      this.inputEl.blur();
      return;
    }

    if (this.pmTarget) {
      this.cb.onSend({ t: 'chat_pm', toUsername: this.pmTarget, text: raw });
      this.pmTarget = null;
      this.updatePromptLabel();
      return;
    }

    if (raw.startsWith('::')) {
      this.cb.onSend({ t: 'command', text: raw });
    } else if (raw.startsWith('/')) {
      this.cb.onSend({ t: 'command', text: `::${raw.slice(1)}` });
    } else {
      this.cb.onSend({ t: 'chat_public', text: raw });
    }
  }

  setPlayerName(name: string): void {
    this.playerName = name || 'Adventurer';
    this.updatePromptLabel();
  }

  setPlayerAppearance(app: PlayerAppearance): void {
    this.playerAppearance = { ...app };
  }

  setFriendNames(names: ReadonlySet<string>): void {
    this.friendNames = names;
  }

  setSplitPrivateChat(enabled: boolean): void {
    this.splitPrivateChat = enabled;
    this.splitPmEl.style.display = enabled ? 'flex' : 'none';
    this.renderChatLog();
  }

  clearHistory(): void {
    this.msgRing.fill(undefined);
    this.msgWriteIdx = 0;
    this.msgCount = 0;
    this.pendingDomMsgs.length = 0;
    this.fullRebuildPending = false;
    this.chatLogEl.innerHTML = '';
    this.splitPmEl.innerHTML = '';
  }

  openPrompt(req: ChatboxPromptRequest): void {
    this.chatPrompt = req;
    this.collapsed = false;
    this.bodyEl.classList.remove('collapsed');
    this.renderActiveMode();
  }

  closePrompt(invokeCancel = false): void {
    if (!this.chatPrompt) return;
    const prev = this.chatPrompt;
    this.chatPrompt = null;
    this.renderActiveMode();
    if (invokeCancel) prev.onCancel?.();
  }

  hasActivePrompt(): boolean {
    return this.chatPrompt !== null;
  }

  setTranslucent(enabled: boolean): void {
    this.translucent = enabled;
    this.bodyEl.classList.toggle('translucent', enabled && !this.hasOverlay());
    this.renderChatLog();
  }

  setMobileExpanded(expanded: boolean): void {
    this.mobileExpanded = expanded;
    this.root.classList.toggle('mobile-expanded', expanded);
    this.mobileToggleBtn.classList.toggle('active', expanded);
    this.mobileToggleBtn.classList.remove('has-unread');
    this.mobileToggleBtn.textContent = expanded ? 'Chat ▲' : 'Chat ▼';
    if (expanded) {
      this.collapsed = false;
      this.bodyEl.classList.remove('collapsed');
      queueMicrotask(() => {
        this.chatLogEl.scrollTop = this.chatLogEl.scrollHeight;
      });
    }
  }

  isMobileExpanded(): boolean {
    return this.mobileExpanded;
  }

  openPmPrompt(username: string): void {
    this.pmTarget = username;
    this.collapsed = false;
    this.bodyEl.classList.remove('collapsed');
    this.setMobileExpanded(true);
    this.updatePromptLabel();
    this.inputEl.focus({ preventScroll: true });
  }

  setTutorialHint(hint: HintArrowState | null): void {
    this.lastTutorialHint = hint;
    const shell = this.root.closest('.osrs-hud-shell');
    if (!hint || hint.step >= 25) {
      this.tutorialStrip.classList.add('hidden');
      this.tutorialStrip.innerHTML = '';
      shell?.classList.remove('has-tutorial-strip');
      return;
    }
    this.tutorialStrip.classList.remove('hidden');
    this.tutorialStrip.innerHTML = '';
    shell?.classList.add('has-tutorial-strip');

    const locStep = tTutorial(hint.step);
    const lang = getLang();
    const rawTitle = hint.title || '';
    const rawInst = hint.instruction || '';
    const trTitle = rawTitle ? tDialogue(rawTitle) : '';
    const trInst = rawInst ? tDialogue(rawInst) : '';
    const title =
      lang === 'en'
        ? rawTitle || locStep?.title || ''
        : trTitle && trTitle !== rawTitle
          ? trTitle
          : (locStep?.title ?? rawTitle);
    const instruction =
      lang === 'en'
        ? rawInst || locStep?.instruction || ''
        : trInst && trInst !== rawInst
          ? trInst
          : (locStep?.instruction ?? rawInst);

    const textWrap = document.createElement('div');
    textWrap.className = 'osrs-tutorial-strip-text';
    textWrap.innerHTML = `
      <span style="color:#FF981F;font-weight:700">[Tutorial ${Math.round(Number(hint.progressPct) || 0)}% — ${escapeHtml(title)}]</span>
      <span style="color:#FFFFFF;margin-left:5px">${escapeHtml(instruction)}</span>
    `;

    const skipBtn = document.createElement('button');
    skipBtn.type = 'button';
    skipBtn.className = 'osrs-stone-btn osrs-skip-tutorial-banner-btn';
    skipBtn.dataset.skipTutorialBtn = 'banner';
    skipBtn.textContent = t('settings.skipTutorialNow');
    skipBtn.title = t('login.skipTutorial');
    skipBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onSfx?.('ui_click');
      skipBtn.disabled = true;
      this.cb.onSend({ t: 'skip_tutorial' });
    });

    this.tutorialStrip.append(textWrap, skipBtn);
  }

  private enqueueRingMessage(msg: ChatMessageEvent): void {
    this.msgRing[this.msgWriteIdx] = msg;
    this.msgWriteIdx = (this.msgWriteIdx + 1) % MAX_CHAT_MESSAGES;
    if (this.msgCount < MAX_CHAT_MESSAGES) {
      this.msgCount++;
    }
    if (!this.fullRebuildPending) {
      this.pendingDomMsgs.push(msg);
      if (this.pendingDomMsgs.length > MAX_CHAT_MESSAGES) {
        this.fullRebuildPending = true;
        this.pendingDomMsgs.length = 0;
      }
    }
    this.updateMobileToast(msg);
    if (!this.mobileExpanded && !this.hasOverlay()) {
      this.mobileToggleBtn.classList.add('has-unread');
    }
  }

  private updateMobileToast(msg: ChatMessageEvent): void {
    const toastPrefix = msg.from ? `${msg.from}: ` : '';
    const isPlayerChat =
      msg.channel === 'public' || msg.channel === 'private_in' || msg.channel === 'private_out';
    const isExamine = (msg.channel as string) === 'examine';
    const body = isPlayerChat ? msg.text : isExamine ? tExamine(msg.text) : tSystem(msg.text);
    this.mobileToastEl.textContent = `${toastPrefix}${body}`;
  }

  private scheduleChatFlush(): void {
    if (this.chatFlushRafId !== null) return;
    this.chatFlushRafId = requestAnimationFrame(() => {
      this.chatFlushRafId = null;
      this.flushChatLog();
    });
  }

  pushMessage(msg: ChatMessageEvent): void {
    this.enqueueRingMessage(msg);
    if (
      this.splitPrivateChat &&
      (msg.channel === 'private_in' || msg.channel === 'private_out') &&
      this.tabModes.private !== 'Off' &&
      this.tabModes.private !== 'Hide'
    ) {
      this.pushSplitPmLine(msg);
    }
    this.scheduleChatFlush();
  }

  private pushSplitPmLine(m: ChatMessageEvent): void {
    if (
      this.tabModes.private === 'Friends' &&
      m.channel === 'private_in' &&
      m.from &&
      !this.friendNames.has(m.from.toLowerCase())
    ) {
      return;
    }
    const line = document.createElement('div');
    line.className = 'osrs-split-pm-line osrs-shadow';
    if (m.isAdmin) {
      const crownSpan = document.createElement('span');
      crownSpan.innerHTML = GOLD_CROWN_SVG;
      line.appendChild(crownSpan);
    }
    const lang = getLang();
    const fromPrefix = lang === 'pt-BR' ? 'De' : lang === 'es' ? 'De' : 'From';
    const toPrefix = lang === 'pt-BR' ? 'Para' : lang === 'es' ? 'Para' : 'To';
    const prefix =
      m.channel === 'private_in'
        ? `${fromPrefix} ${m.from ?? '?'}: `
        : `${toPrefix} ${m.from ?? '?'}: `;
    line.appendChild(document.createTextNode(`${prefix}${m.text}`));
    if (m.from) {
      line.title =
        lang === 'pt-BR'
          ? `Clique para responder a ${m.from}`
          : lang === 'es'
            ? `Haz clic para responder a ${m.from}`
            : `Click to reply to ${m.from}`;
      line.addEventListener('click', () => this.openPmPrompt(m.from!));
    }
    this.splitPmEl.appendChild(line);
    while (this.splitPmEl.childElementCount > SPLIT_PM_MAX_LINES) {
      this.splitPmEl.firstElementChild?.remove();
    }
    window.setTimeout(() => {
      line.classList.add('fading');
      window.setTimeout(() => line.remove(), 450);
    }, 12_000);
  }

  pushMessages(msgs: readonly ChatMessageEvent[]): void {
    if (msgs.length === 0) return;
    for (let i = 0; i < msgs.length; i++) {
      this.enqueueRingMessage(msgs[i]);
    }
    this.scheduleChatFlush();
  }

  /**
   * Wave 16D Spigot ClearChat: sweeps all public chat entries from the ring buffer
   * and appends a localized moderator notice.
   */
  clearPublicChat(notice?: string): void {
    const kept: ChatMessageEvent[] = [];
    const start = (this.msgWriteIdx - this.msgCount + MAX_CHAT_MESSAGES) % MAX_CHAT_MESSAGES;
    for (let i = 0; i < this.msgCount; i++) {
      const m = this.msgRing[(start + i) % MAX_CHAT_MESSAGES];
      if (m && m.channel !== 'public') kept.push(m);
    }
    this.msgRing.fill(undefined);
    this.msgWriteIdx = 0;
    this.msgCount = 0;
    this.pendingDomMsgs.length = 0;
    this.fullRebuildPending = true;
    for (let i = 0; i < kept.length; i++) {
      this.msgRing[this.msgWriteIdx] = kept[i];
      this.msgWriteIdx = (this.msgWriteIdx + 1) % MAX_CHAT_MESSAGES;
      this.msgCount++;
    }
    const lang = getLang();
    const fallbackNotice =
      lang === 'pt-BR'
        ? 'Chat público limpo por um administrador.'
        : lang === 'es'
          ? 'Chat público limpiado por un administrador.'
          : 'Chat cleared by an administrator.';
    this.enqueueRingMessage({
      channel: 'game',
      text: notice || fallbackNotice,
      ts: Date.now(),
    });
    this.renderChatLog();
  }

  setQuestDialogueHints(hints: readonly string[] | null): void {
    this.questDialogueHints = hints && hints.length > 0 ? hints : null;
    if (this.dialogue) this.renderActiveMode();
  }

  setDialogue(dialogue: DialogueState | null): void {
    this.dialogue = dialogue;
    if (dialogue) {
      this.makeX = null;
      this.climbPrompt = null;
      this.collapsed = false;
      this.bodyEl.classList.remove('collapsed');
    }
    this.renderActiveMode();
  }

  setMakeX(prompt: MakeXPrompt | null): void {
    this.makeX = prompt;
    if (prompt) {
      this.dialogue = null;
      this.climbPrompt = null;
      this.collapsed = false;
      this.bodyEl.classList.remove('collapsed');
    }
    this.renderActiveMode();
  }

  setClimbPrompt(prompt: ClimbChoicePrompt | null): void {
    this.climbPrompt = prompt;
    if (prompt) {
      this.dialogue = null;
      this.makeX = null;
      this.collapsed = false;
      this.bodyEl.classList.remove('collapsed');
    }
    this.renderActiveMode();
  }

  showLevelUp(banner: LevelUpBannerState): void {
    this.levelUpBanner = banner;
    this.collapsed = false;
    this.bodyEl.classList.remove('collapsed');
    this.renderActiveMode();
  }

  clearOverlays(): void {
    this.chatPrompt = null;
    this.dialogue = null;
    this.makeX = null;
    this.climbPrompt = null;
    this.levelUpBanner = null;
    this.renderActiveMode();
  }

  hasActiveOverlay(): boolean {
    return this.hasOverlay();
  }

  private hasOverlay(): boolean {
    return !!(this.chatPrompt || this.levelUpBanner || this.climbPrompt || this.dialogue || this.makeX);
  }

  private confirmMakeX(recipeId: string): void {
    this.cb.onSfx?.('ui_click');
    const qty = this.makeXQty;
    this.makeX = null;
    this.cb.onSend({ t: 'makex_confirm', recipeId, qty });
    this.renderActiveMode();
  }

  private createChatLineEl(m: ChatMessageEvent): HTMLDivElement {
    const line = document.createElement('div');
    line.className = 'osrs-chat-line';

    if (m.channel === 'public' && m.from) {
      if (m.isAdmin) {
        const crownSpan = document.createElement('span');
        crownSpan.innerHTML = GOLD_CROWN_SVG;
        line.appendChild(crownSpan);
      }
      const nameSpan = document.createElement('span');
      nameSpan.style.color = m.isAdmin
        ? this.translucent
          ? '#FFD848'
          : '#6E4200'
        : this.translucent
          ? '#FFFFFF'
          : '#000000';
      nameSpan.style.fontWeight = '700';
      nameSpan.textContent = `${m.from}: `;

      const bodySpan = document.createElement('span');
      bodySpan.style.color = this.translucent ? '#88CCFF' : '#0000FF';
      bodySpan.textContent = m.text;

      line.appendChild(nameSpan);
      line.appendChild(bodySpan);
    } else if (m.channel === 'private_in' || m.channel === 'private_out') {
      line.style.color = this.translucent ? '#00FFFF' : '#800000';
      if (m.isAdmin) {
        const crownSpan = document.createElement('span');
        crownSpan.innerHTML = GOLD_CROWN_SVG;
        line.appendChild(crownSpan);
      }
      const prefix = m.channel === 'private_in' ? `From ${m.from ?? '?'}: ` : `To ${m.from ?? '?'}: `;
      line.appendChild(document.createTextNode(`${prefix}${m.text}`));
      if (m.from) {
        line.style.cursor = 'pointer';
        line.addEventListener('click', () => this.openPmPrompt(m.from!));
      }
    } else if (m.channel === 'trade') {
      line.style.color = this.translucent ? '#E078FF' : '#800080';
      line.textContent = tSystem(m.text);
      if (m.fromPlayerId !== undefined) {
        const lang = getLang();
        line.classList.add('trade-clickable');
        line.title =
          lang === 'pt-BR'
            ? 'Clique para aceitar o pedido de troca'
            : lang === 'es'
              ? 'Haz clic para aceptar la solicitud de intercambio'
              : 'Click to accept trade request';
        line.addEventListener('click', () => {
          this.cb.onSfx?.('ui_click');
          this.cb.onSend({ t: 'trade_accept_request', fromPlayerId: m.fromPlayerId! });
        });
      }
    } else if (
      m.channel === 'alert' &&
      (m.text.startsWith('[Server Announcement]') || m.text.startsWith('[Announcement]'))
    ) {
      line.classList.add('osrs-chat-announcement');
      const crownSpan = document.createElement('span');
      crownSpan.innerHTML = GOLD_CROWN_SVG;
      const msgSpan = document.createElement('span');
      msgSpan.textContent = m.text;
      line.append(crownSpan, msgSpan);
    } else if (m.channel === 'alert') {
      line.style.color = this.translucent ? '#FF6666' : '#A80000';
      line.style.fontWeight = '700';
      line.textContent = tSystem(m.text);
    } else if (m.channel === 'milestone') {
      line.style.color = this.translucent ? '#77BBFF' : '#000080';
      line.style.fontWeight = '700';
      line.textContent = tSystem(m.text);
    } else if ((m.channel as string) === 'examine') {
      line.style.color = this.translucent ? '#F0E6CC' : '#000000';
      line.textContent = tExamine(m.text);
    } else {
      line.style.color = this.translucent ? '#F0E6CC' : '#000000';
      line.textContent = tSystem(m.text);
    }

    if (this.translucent) {
      line.style.textShadow = '1px 1px 0 #000000';
    }
    return line;
  }

  private flushChatLog(): void {
    if (this.fullRebuildPending) {
      this.fullRebuildPending = false;
      this.pendingDomMsgs.length = 0;
      this.rebuildChatLogNow();
      return;
    }
    if (this.pendingDomMsgs.length === 0) return;

    const wasAtBottom =
      this.chatLogEl.scrollHeight - this.chatLogEl.scrollTop - this.chatLogEl.clientHeight < 24;

    const frag = document.createDocumentFragment();
    for (let i = 0; i < this.pendingDomMsgs.length; i++) {
      const m = this.pendingDomMsgs[i];
      if (!this.passesFilter(m)) continue;
      frag.appendChild(this.createChatLineEl(m));
    }
    this.pendingDomMsgs.length = 0;

    if (frag.childNodes.length > 0) {
      const prevTop = this.chatLogEl.scrollTop;
      let trimmedHeight = 0;
      this.chatLogEl.appendChild(frag);
      while (this.chatLogEl.childElementCount > MAX_CHAT_MESSAGES) {
        const first = this.chatLogEl.firstElementChild as HTMLElement | null;
        if (!first) break;
        if (!wasAtBottom) trimmedHeight += first.offsetHeight;
        first.remove();
      }
      if (wasAtBottom) {
        this.chatLogEl.scrollTop = this.chatLogEl.scrollHeight;
      } else if (trimmedHeight > 0) {
        this.chatLogEl.scrollTop = Math.max(0, prevTop - trimmedHeight);
      }
    }
  }

  private renderChatLog(): void {
    if (this.chatFlushRafId !== null) {
      cancelAnimationFrame(this.chatFlushRafId);
      this.chatFlushRafId = null;
    }
    this.fullRebuildPending = false;
    this.pendingDomMsgs.length = 0;
    this.rebuildChatLogNow();
  }

  private rebuildChatLogNow(): void {
    const prevTop = this.chatLogEl.scrollTop;
    const wasAtBottom =
      this.chatLogEl.scrollHeight - prevTop - this.chatLogEl.clientHeight < 24;

    const frag = document.createDocumentFragment();
    const startIdx = (this.msgWriteIdx - this.msgCount + MAX_CHAT_MESSAGES) % MAX_CHAT_MESSAGES;
    for (let i = 0; i < this.msgCount; i++) {
      const m = this.msgRing[(startIdx + i) % MAX_CHAT_MESSAGES];
      if (!m || !this.passesFilter(m)) continue;
      frag.appendChild(this.createChatLineEl(m));
    }

    this.chatLogEl.innerHTML = '';
    this.chatLogEl.appendChild(frag);

    if (wasAtBottom) {
      this.chatLogEl.scrollTop = this.chatLogEl.scrollHeight;
    } else {
      this.chatLogEl.scrollTop = Math.min(
        prevTop,
        Math.max(0, this.chatLogEl.scrollHeight - this.chatLogEl.clientHeight)
      );
    }
  }

  private isFilteredGameSpam(text: string): boolean {
    const t = text.toLowerCase();
    return (
      t.startsWith('you swing your') ||
      t.startsWith('you attempt to') ||
      t.startsWith('you cast your') ||
      t === 'nothing interesting happens.' ||
      t.startsWith('you catch some') ||
      t.startsWith('you manage to mine') ||
      t.startsWith('you get some logs')
    );
  }

  private passesChannelMode(m: ChatMessageEvent): boolean {
    const senderLower = (m.from ?? '').toLowerCase();
    const isSelf = senderLower !== '' && senderLower === this.playerName.toLowerCase();
    const isFriend = isSelf || (senderLower !== '' && this.friendNames.has(senderLower));

    if (m.channel === 'game') {
      if (this.tabModes.game === 'Off') return false;
      if (this.tabModes.game === 'Filtered' && this.isFilteredGameSpam(m.text)) return false;
      return true;
    }
    if (m.channel === 'public') {
      if (this.tabModes.public === 'Off' || this.tabModes.public === 'Hide') return false;
      if (this.tabModes.public === 'Friends' && !isFriend) return false;
      return true;
    }
    if (m.channel === 'private_in' || m.channel === 'private_out') {
      if (this.tabModes.private === 'Off' || this.tabModes.private === 'Hide') return false;
      if (this.tabModes.private === 'Friends' && m.channel === 'private_in' && !isFriend) return false;
      // When Split Private Chat is active and viewing 'All', PMs float cleanly above the chatbox!
      if (this.splitPrivateChat && this.activeTab === 'all') return false;
      return true;
    }
    if (m.channel === 'trade') {
      if (this.tabModes.trade === 'Off' || this.tabModes.trade === 'Hide') return false;
      if (this.tabModes.trade === 'Friends' && !isFriend) return false;
      return true;
    }
    return true;
  }

  private passesFilter(m: ChatMessageEvent): boolean {
    if (!this.passesChannelMode(m)) return false;
    if (this.activeTab === 'all') return true;
    if (this.activeTab === 'game') {
      return m.channel === 'game' || m.channel === 'alert' || m.channel === 'milestone';
    }
    if (this.activeTab === 'public') return m.channel === 'public';
    if (this.activeTab === 'private') return m.channel === 'private_in' || m.channel === 'private_out';
    if (this.activeTab === 'trade') return m.channel === 'trade';
    if (this.activeTab === 'channel' || this.activeTab === 'clan') {
      if (this.tabModes[this.activeTab] === 'Off' || this.tabModes[this.activeTab] === 'Hide') return false;
      return m.channel === 'milestone' || m.channel === 'alert';
    }
    return true;
  }

  private stopPortraitAnim(): void {
    if (this.portraitAnimId !== null) {
      cancelAnimationFrame(this.portraitAnimId);
      this.portraitAnimId = null;
    }
  }

  private renderActiveMode(): void {
    this.stopPortraitAnim();
    const overlayActive = this.hasOverlay();
    this.root.classList.toggle('has-overlay', overlayActive);
    this.bodyEl.classList.toggle('translucent', this.translucent && !overlayActive);

    if (!overlayActive) {
      this.overlayModeWrap.innerHTML = '';
      this.overlayModeWrap.style.display = 'none';
      this.chatModeWrap.style.display = 'flex';
      this.flushChatLog();
      queueMicrotask(() => {
        this.chatLogEl.scrollTop = this.chatLogEl.scrollHeight;
      });
      return;
    }

    // Preserve active prompt input text & caret across live language switches!
    const activePromptInput = this.chatPrompt
      ? this.overlayModeWrap.querySelector<HTMLInputElement>('.osrs-chat-prompt-input')
      : null;
    const savedPromptValue = activePromptInput ? activePromptInput.value : null;
    const savedSelStart = activePromptInput ? activePromptInput.selectionStart : null;
    const savedSelEnd = activePromptInput ? activePromptInput.selectionEnd : null;

    this.chatModeWrap.style.display = 'none';
    this.overlayModeWrap.style.display = 'block';
    this.overlayModeWrap.innerHTML = '';

    // Priority 0: Authentic OSRS Parchment Chatbox Input Prompt ("Enter amount:" / "Enter text:")
    if (this.chatPrompt) {
      const req = this.chatPrompt;
      const box = document.createElement('div');
      box.className = 'osrs-chat-prompt-box';

      const titleEl = document.createElement('div');
      titleEl.className = 'osrs-chat-prompt-title';
      titleEl.textContent = this.resolvePromptTitle(req);
      box.appendChild(titleEl);

      if (req.subtitle) {
        const subEl = document.createElement('div');
        subEl.className = 'osrs-p11';
        subEl.style.color = '#4a3518';
        subEl.textContent = req.subtitle;
        box.appendChild(subEl);
      }

      const fieldRow = document.createElement('div');
      fieldRow.className = 'osrs-chat-prompt-field-row';

      const inp = document.createElement('input');
      inp.type = 'text';
      inp.className = 'osrs-chat-prompt-input';
      inp.value = savedPromptValue !== null ? savedPromptValue : (req.defaultValue ?? '');
      inp.maxLength = req.maxLength ?? (req.numeric ? 14 : 60);
      inp.spellcheck = false;
      const lang = getLang();
      inp.placeholder = req.numeric
        ? lang === 'pt-BR'
          ? 'ex: 50, 10k, 2.5m'
          : lang === 'es'
            ? 'ej: 50, 10k, 2.5m'
            : 'e.g. 50, 10k, 2.5m'
        : '';

      const errEl = document.createElement('div');
      errEl.className = 'osrs-p11';
      errEl.style.color = '#A00000';
      errEl.style.minHeight = '14px';

      const doSubmit = () => {
        const raw = inp.value.trim();
        if (req.numeric) {
          const parsed = parseOsrsNumericInput(raw);
          if (parsed === null || parsed <= 0) {
            errEl.textContent =
              lang === 'pt-BR'
                ? 'Digite um número positivo (suporta k / m / b).'
                : lang === 'es'
                  ? 'Introduce un número positivo (admite k / m / b).'
                  : 'Enter a positive number (supports k / m / b shorthand).';
            return;
          }
          const cbFn = req.onSubmit;
          this.chatPrompt = null;
          this.renderActiveMode();
          cbFn(String(parsed));
          return;
        }
        if (!raw) {
          this.closePrompt(true);
          return;
        }
        const cbFn = req.onSubmit;
        this.chatPrompt = null;
        this.renderActiveMode();
        cbFn(raw);
      };

      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
          this.cb.onSfx?.('ui_click');
          doSubmit();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          this.closePrompt(true);
        }
      });

      const okBtn = document.createElement('button');
      okBtn.type = 'button';
      okBtn.className = 'osrs-stone-btn';
      okBtn.textContent =
        lang === 'pt-BR' ? 'Confirmar' : lang === 'es' ? 'Confirmar' : 'Confirm';
      okBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        doSubmit();
      });

      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'osrs-stone-btn';
      cancelBtn.textContent = tAction('Cancel');
      cancelBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.closePrompt(true);
      });

      fieldRow.append(inp, okBtn, cancelBtn);
      box.append(fieldRow, errEl);
      this.overlayModeWrap.appendChild(box);
      queueMicrotask(() => {
        inp.focus({ preventScroll: true });
        if (savedPromptValue !== null && savedSelStart !== null && savedSelEnd !== null) {
          try {
            inp.setSelectionRange(savedSelStart, savedSelEnd);
          } catch {
            // Non-selectable input state
          }
        } else {
          inp.select();
        }
      });
      return;
    }

    // Priority 1: Level-Up Celebration Banner
    if (this.levelUpBanner) {
      const b = this.levelUpBanner;
      const meta = SKILL_META[b.skill];
      const wrap = document.createElement('div');
      wrap.className = 'osrs-dialogue-view';

      const badge = document.createElement('div');
      badge.style.width = '78px';
      badge.style.display = 'flex';
      badge.style.flexDirection = 'column';
      badge.style.alignItems = 'center';
      badge.style.justifyContent = 'center';
      badge.style.gap = '4px';

      const icon = document.createElement('img');
      icon.className = 'osrs-crisp';
      icon.style.width = '48px';
      icon.style.height = '48px';
      icon.src = spriteAtlas.getUiIconUrl(`skill_${b.skill}`);
      badge.appendChild(icon);

      const content = document.createElement('div');
      content.className = 'osrs-dialogue-content';
      const skName = tSkill(b.skill) || meta.name;
      const lang = getLang();
      const lvlUpTitle =
        lang === 'pt-BR'
          ? `Parabéns! Você avançou um nível em ${skName}!`
          : lang === 'es'
            ? `¡Felicidades! ¡Subiste un nivel en ${skName}!`
            : `Congratulations, you just advanced a ${skName} level!`;
      const lvlNowLine =
        lang === 'pt-BR'
          ? `Seu nível de ${skName} agora é ${Number(b.newLevel) || 1}.`
          : lang === 'es'
            ? `Tu nivel de ${skName} ahora es ${Number(b.newLevel) || 1}.`
            : `Your ${skName} level is now ${Number(b.newLevel) || 1}.`;
      content.innerHTML = `
        <div class="osrs-q8" style="color:#000080;font-size:15px">${escapeHtml(lvlUpTitle)}</div>
        <div class="osrs-dialogue-text" style="margin-top:6px;font-weight:700">${escapeHtml(lvlNowLine)}</div>
        <div class="osrs-p11" style="color:#4a3518">${escapeHtml(t('hud.combatLevel', { lvl: Number(b.combatLevel) || 3 }))}</div>
      `;

      const cont = document.createElement('div');
      cont.className = 'osrs-dialogue-continue';
      const spaceWord =
        getLang() === 'pt-BR' ? 'Espaço' : getLang() === 'es' ? 'Espacio' : 'Space';
      cont.textContent = `${t('dialogue.continue')} (${spaceWord})`;
      cont.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.levelUpBanner = null;
        this.renderActiveMode();
      });
      content.appendChild(cont);

      wrap.appendChild(badge);
      wrap.appendChild(content);
      this.overlayModeWrap.appendChild(wrap);
      // Post-render auto-fit guard: step down dialogue typography cleanly if localized 4-5 line
      // bodies + multi-option menus exceed the 122-124px parchment height so Option 2 NEVER clips!
      const fitDialogueContent = (): void => {
        if (!content.isConnected || content.clientHeight <= 0) return;
        wrap.classList.remove('osrs-dialogue-compact', 'osrs-dialogue-tight');
        if (content.scrollHeight > content.clientHeight + 1) {
          wrap.classList.add('osrs-dialogue-compact');
        }
        if (content.scrollHeight > content.clientHeight + 1) {
          wrap.classList.add('osrs-dialogue-tight');
        }
        content.scrollTop = 0;
      };
      fitDialogueContent();
      requestAnimationFrame(fitDialogueContent);
      return;
    }

    // Priority 2: Staircase Climb Chooser
    if (this.climbPrompt) {
      const cp = this.climbPrompt;
      const content = document.createElement('div');
      content.className = 'osrs-dialogue-content';
      const titleEl = document.createElement('div');
      titleEl.className = 'osrs-dialogue-name';
      titleEl.textContent = cp.title ? tDialogue(cp.title) : t('dialogue.selectOption');
      content.appendChild(titleEl);

      const opts = document.createElement('div');
      opts.className = 'osrs-dialogue-options';

      const mkOpt = (label: string, onClick: () => void) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'osrs-dialogue-opt-btn';
        btn.textContent = label;
        btn.addEventListener('click', () => {
          this.cb.onSfx?.('ui_click');
          onClick();
        });
        opts.appendChild(btn);
      };

      const lang = getLang();
      const upFallback =
        lang === 'pt-BR'
          ? 'Subir as escadas'
          : lang === 'es'
            ? 'Subir las escaleras'
            : 'Climb up the stairs';
      const downFallback =
        lang === 'pt-BR'
          ? 'Descer as escadas'
          : lang === 'es'
            ? 'Bajar las escaleras'
            : 'Climb down the stairs';
      mkOpt(`1. ${cp.upLabel ? tDialogue(cp.upLabel) : upFallback}`, () => {
        this.climbPrompt = null;
        this.cb.onSend({ t: 'climb_choice', objectId: cp.objectId, direction: 'up' });
        this.renderActiveMode();
      });
      mkOpt(`2. ${cp.downLabel ? tDialogue(cp.downLabel) : downFallback}`, () => {
        this.climbPrompt = null;
        this.cb.onSend({ t: 'climb_choice', objectId: cp.objectId, direction: 'down' });
        this.renderActiveMode();
      });
      mkOpt(`3. ${tAction('Cancel')}`, () => {
        this.climbPrompt = null;
        this.renderActiveMode();
      });

      content.appendChild(opts);
      this.overlayModeWrap.appendChild(content);
      return;
    }

    // Priority 3: NPC / Player / Item Dialogue Mode
    if (this.dialogue) {
      const d = this.dialogue;
      const wrap = document.createElement('div');
      const isOptionMenu = !!(d.options && d.options.length > 0);
      wrap.className = isOptionMenu ? 'osrs-dialogue-view has-options' : 'osrs-dialogue-view';
      const modelKey = (d.npcModelId ?? '').trim();
      const isItemDialogue = modelKey.startsWith('item:');
      const isPlayerSpeaking =
        !isOptionMenu &&
        !isItemDialogue &&
        (modelKey === 'player' ||
          d.npcName.trim().toLowerCase() === 'you' ||
          d.npcName.trim().toLowerCase() === this.playerName.trim().toLowerCase());
      const showPortrait =
        !isOptionMenu || (!!d.npcName && !/^select an option$/i.test(d.npcName.trim()));

      const content = document.createElement('div');
      content.className = 'osrs-dialogue-content';

      const title = document.createElement('div');
      title.className = 'osrs-dialogue-name';
      const rawNpcTitle = (d.npcName ?? '').trim();
      const isGenericOptTitle = !rawNpcTitle || /^select an option$/i.test(rawNpcTitle);
      const isGenericPromptHeader =
        /^choose an option:?$/i.test(rawNpcTitle) ||
        /^choose a destination:?$/i.test(rawNpcTitle) ||
        /^select a destination:?$/i.test(rawNpcTitle) ||
        /^make dough$/i.test(rawNpcTitle);
      // HARD RULE: Never translate actual NPC or player names; only generic prompt titles!
      title.textContent = isOptionMenu
        ? isGenericOptTitle
          ? t('dialogue.selectOption')
          : isGenericPromptHeader
            ? tDialogue(rawNpcTitle)
            : d.npcName
        : isPlayerSpeaking
          ? this.playerName
          : isGenericPromptHeader
            ? tDialogue(rawNpcTitle)
            : d.npcName;
      content.appendChild(title);

      for (const line of d.lines) {
        const p = document.createElement('div');
        p.className = 'osrs-dialogue-text';
        p.textContent = tDialogue(line);
        content.appendChild(p);
      }

      if (isOptionMenu && d.options) {
        const opts = document.createElement('div');
        opts.className = 'osrs-dialogue-options';
        d.options.forEach((opt, i) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          // Keep Quest Helper matching against raw English option text BEFORE translating label!
          const lblLower = opt.label.toLowerCase();
          const isQuestRec = Boolean(
            this.questDialogueHints &&
              this.questDialogueHints.some((h) => lblLower.includes(h.toLowerCase()))
          );
          const displayLabel = tDialogue(opt.label);
          btn.className = `osrs-dialogue-opt-btn${isQuestRec ? ' rl-quest-hl' : ''}`;
          if (isQuestRec) btn.dataset.questDialogueHint = 'true';
          const qArrow = renderHudIcon('chevronRight', 10, 'osrs-hud-svg');
          btn.innerHTML = isQuestRec
            ? `${qArrow} <span class="rl-quest-hl-tag">[${escapeHtml(t('plugins.questHelper.title'))}]</span> <span>${i + 1}. ${escapeHtml(displayLabel)}</span>`
            : `${i + 1}. ${escapeHtml(displayLabel)}`;
          btn.addEventListener('click', () => {
            this.cb.onSfx?.('ui_click');
            this.cb.onSend({ t: 'dialogue_option', optionId: opt.id });
          });
          opts.appendChild(btn);
        });
        content.appendChild(opts);
      } else if (d.canContinue) {
        const cont = document.createElement('div');
        cont.className = 'osrs-dialogue-continue';
        cont.textContent = t('dialogue.continue');
        cont.addEventListener('click', () => {
          this.cb.onSfx?.('ui_click');
          this.cb.onSend({ t: 'dialogue_continue' });
        });
        content.appendChild(cont);
      }

      if (isItemDialogue) {
        const itemId = modelKey.slice('item:'.length);
        const itemBox = document.createElement('div');
        itemBox.className = 'osrs-dialogue-item-box';
        const img = document.createElement('img');
        img.className = 'osrs-crisp';
        img.style.width = '64px';
        img.style.height = '56px';
        img.src = spriteAtlas.getItemIconUrl(itemId);
        itemBox.appendChild(img);
        wrap.append(itemBox, content);
      } else if (isPlayerSpeaking && showPortrait) {
        const portrait = document.createElement('canvas');
        portrait.width = 78;
        portrait.height = 96;
        portrait.className = 'osrs-dialogue-portrait osrs-crisp';
        wrap.append(content, portrait);
        this.startPlayerPortraitAnim(portrait);
      } else if (showPortrait) {
        const portrait = document.createElement('canvas');
        portrait.width = 78;
        portrait.height = 96;
        portrait.className = 'osrs-dialogue-portrait osrs-crisp';
        wrap.append(portrait, content);
        this.startNpcPortraitAnim(portrait, d.npcName, d.npcModelId);
      } else {
        wrap.appendChild(content);
      }

      this.overlayModeWrap.appendChild(wrap);
      // Post-render auto-fit guard: step down dialogue typography cleanly if localized 4-5 line
      // bodies + multi-option menus exceed the 122-124px parchment height so Option 2 NEVER clips!
      const fitDialogueContent = (): void => {
        if (!content.isConnected || content.clientHeight <= 0) return;
        wrap.classList.remove('osrs-dialogue-compact', 'osrs-dialogue-tight');
        if (content.scrollHeight > content.clientHeight + 1) {
          wrap.classList.add('osrs-dialogue-compact');
        }
        if (content.scrollHeight > content.clientHeight + 1) {
          wrap.classList.add('osrs-dialogue-tight');
        }
        content.scrollTop = 0;
      };
      fitDialogueContent();
      requestAnimationFrame(fitDialogueContent);
      return;
    }

    // Priority 4: Chatbox Make-X Production Bar
    if (this.makeX) {
      const mx = this.makeX;
      const view = document.createElement('div');
      view.className = 'osrs-makex-view';

      const header = document.createElement('div');
      header.className = 'osrs-makex-header';

      const title = document.createElement('div');
      title.style.fontWeight = '700';
      title.style.fontSize = '12px';
      title.style.color = '#4a3214';
      title.textContent =
        !mx.title || /^what would you like to make\??$/i.test(mx.title.trim())
          ? t('makex.title')
          : tDialogue(mx.title);
      header.appendChild(title);

      const qtyBar = document.createElement('div');
      qtyBar.className = 'osrs-makex-qty-bar';
      const qtys: { label: string; val: number }[] = [
        { label: '1', val: 1 },
        { label: '5', val: 5 },
        { label: '10', val: 10 },
        { label: t('makex.all'), val: 28 },
      ];
      for (const q of qtys) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `osrs-stone-btn${this.makeXQty === q.val && this.makeXCustomQty === null ? ' active' : ''}`;
        b.style.padding = '2px 7px';
        b.textContent = q.label;
        b.addEventListener('click', () => {
          this.cb.onSfx?.('ui_click');
          this.makeXCustomQty = null;
          this.makeXQty = q.val;
          this.renderActiveMode();
        });
        qtyBar.appendChild(b);
      }
      const xBtn = document.createElement('button');
      xBtn.type = 'button';
      xBtn.className = `osrs-stone-btn${this.makeXCustomQty !== null ? ' active' : ''}`;
      xBtn.style.padding = '2px 7px';
      xBtn.textContent = this.makeXCustomQty !== null ? `X (${this.makeXCustomQty})` : 'X';
      xBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.openPrompt({
          title: 'How many would you like to make?',
          numeric: true,
          defaultValue: String(this.makeXCustomQty ?? 14),
          onSubmit: (v) => {
            const n = Math.max(1, Math.min(28, Number(v) || 1));
            this.makeXCustomQty = n;
            this.makeXQty = n;
            this.renderActiveMode();
          },
        });
      });
      qtyBar.appendChild(xBtn);
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'osrs-close-x';
      closeBtn.innerHTML = renderHudIcon('close', 11, 'osrs-hud-svg');
      closeBtn.setAttribute('aria-label', t('settings.close'));
      closeBtn.addEventListener('click', () => {
        this.makeX = null;
        this.cb.onSend({ t: 'close_modal' });
        this.renderActiveMode();
      });
      qtyBar.appendChild(closeBtn);
      header.appendChild(qtyBar);
      view.appendChild(header);

      const cards = document.createElement('div');
      cards.className = 'osrs-makex-cards';
      const mkLang = getLang();
      const lvlShort = mkLang === 'pt-BR' ? 'Nv.' : mkLang === 'es' ? 'Niv.' : 'Lvl';
      const maxShort = mkLang === 'pt-BR' || mkLang === 'es' ? 'Máx.' : 'Max';
      mx.options.forEach((opt, idx) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `osrs-makex-card${opt.canMake ? '' : ' disabled'}`;
        card.title = `${opt.name} (${lvlShort} ${opt.levelReq})`;

        const badge = document.createElement('span');
        badge.className = 'osrs-makex-key';
        badge.textContent = `${idx + 1}`;
        card.appendChild(badge);

        const img = document.createElement('img');
        img.className = 'osrs-item-icon osrs-crisp';
        img.src = spriteAtlas.getItemIconUrl(opt.itemId);
        card.appendChild(img);

        const nm = document.createElement('div');
        nm.style.fontSize = '9px';
        nm.style.lineHeight = '10px';
        nm.style.fontWeight = '700';
        nm.style.marginTop = '2px';
        nm.style.textAlign = 'center';
        nm.style.maxWidth = '100%';
        nm.style.overflow = 'hidden';
        nm.style.textOverflow = 'ellipsis';
        nm.textContent = opt.name;
        card.appendChild(nm);

        const sub = document.createElement('div');
        sub.style.fontSize = '9px';
        sub.style.color = opt.canMake ? '#1b5e1b' : '#8c1010';
        sub.textContent = opt.canMake ? `${maxShort} ${opt.maxQty}` : `${lvlShort} ${opt.levelReq}`;
        card.appendChild(sub);

        if (opt.canMake) {
          card.addEventListener('click', () => this.confirmMakeX(opt.recipeId));
        }
        cards.appendChild(card);
      });

      view.appendChild(cards);
      this.overlayModeWrap.appendChild(view);
    }
  }

  private resolvePromptTitle(req: ChatboxPromptRequest): string {
    if (req.resolveTitle) return req.resolveTitle();
    const raw = req.title;
    const lang = getLang();
    if (lang === 'en') return raw;
    if (raw === 'How many would you like to make?') {
      return lang === 'pt-BR'
        ? 'Quantos você gostaria de fazer?'
        : '¿Cuántos te gustaría hacer?';
    }
    const depMatch = /^Deposit how many (.+)\?$/.exec(raw);
    if (depMatch) {
      return lang === 'pt-BR'
        ? `Depositar quantos ${depMatch[1]}?`
        : `¿Depositar cuántos ${depMatch[1]}?`;
    }
    const offMatch = /^Offer how many (.+)\?$/.exec(raw);
    if (offMatch) {
      return lang === 'pt-BR'
        ? `Oferecer quantos ${offMatch[1]}?`
        : `¿Ofrecer cuántos ${offMatch[1]}?`;
    }
    return tDialogue(raw);
  }

  private startNpcPortraitAnim(canvas: HTMLCanvasElement, npcName: string, modelId?: string): void {
    const key = `${modelId ?? ''} ${npcName}`.toLowerCase();
    const isDeath =
      key.includes('death_reaper') ||
      key.includes('reaper') ||
      npcName.trim().toLowerCase() === 'death';

    if (isDeath) {
      const drawDeath = (now: number) => {
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const sec = now / 1000;
        const talk = Math.abs(Math.sin(sec * 8.4));
        const hover = Math.sin(sec * 2.2) * 1.8;
        const eyePulse = 0.78 + 0.22 * Math.sin(sec * 3.8);

        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, 78, 96);

        // Abyssal Death's Domain vignette alcove
        const bg = ctx.createRadialGradient(39, 44, 6, 39, 48, 56);
        bg.addColorStop(0, '#223340');
        bg.addColorStop(0.6, '#121922');
        bg.addColorStop(1, '#080B0F');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, 78, 96);

        ctx.strokeStyle = '#3A5362';
        ctx.lineWidth = 2;
        ctx.strokeRect(1, 1, 76, 94);

        const cx = 39;
        const cy = 50 + hover;

        // Scythe oak haft & curved silver-steel blade behind right shoulder
        ctx.strokeStyle = '#3C2A1A';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx + 22, 95);
        ctx.lineTo(cx + 18, cy - 32);
        ctx.stroke();

        ctx.fillStyle = '#9FB6C8';
        ctx.strokeStyle = '#0B1016';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(cx + 18, cy - 32);
        ctx.quadraticCurveTo(cx - 8, cy - 42, cx - 26, cy - 22);
        ctx.quadraticCurveTo(cx - 6, cy - 31, cx + 16, cy - 25);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = '#E0F7FF';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx + 15, cy - 30);
        ctx.quadraticCurveTo(cx - 7, cy - 38, cx - 23, cy - 23);
        ctx.stroke();

        // Flowing obsidian hooded cloak & tattered shoulders
        ctx.fillStyle = '#151820';
        ctx.strokeStyle = '#07080B';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cx - 33, 96);
        ctx.lineTo(cx - 28, cy + 16);
        ctx.lineTo(cx - 19, cy - 16);
        ctx.quadraticCurveTo(cx, cy - 38, cx + 19, cy - 16);
        ctx.lineTo(cx + 28, cy + 16);
        ctx.lineTo(cx + 33, 96);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Subtle pale-cyan cloak fold rim highlights
        ctx.strokeStyle = '#2E4352';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(cx - 25, cy + 20);
        ctx.lineTo(cx - 17, cy - 14);
        ctx.quadraticCurveTo(cx, cy - 33, cx + 17, cy - 14);
        ctx.lineTo(cx + 25, cy + 20);
        ctx.stroke();

        // Deep hood shadow cavity
        ctx.fillStyle = '#06080B';
        ctx.beginPath();
        ctx.moveTo(cx - 15, cy - 12);
        ctx.quadraticCurveTo(cx, cy - 28, cx + 15, cy - 12);
        ctx.lineTo(cx + 14, cy + 16);
        ctx.quadraticCurveTo(cx, cy + 24, cx - 14, cy + 16);
        ctx.closePath();
        ctx.fill();

        // Sculpted pale bone skull cranium & cheekbones
        ctx.fillStyle = '#D9D2C2';
        ctx.strokeStyle = '#141312';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(cx - 11, cy - 12);
        ctx.quadraticCurveTo(cx, cy - 21, cx + 11, cy - 12);
        ctx.lineTo(cx + 12, cy + 2);
        ctx.lineTo(cx + 8, cy + 7);
        ctx.lineTo(cx - 8, cy + 7);
        ctx.lineTo(cx - 12, cy + 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Forehead bone highlight
        ctx.fillStyle = '#EFE9DC';
        ctx.beginPath();
        ctx.moveTo(cx - 8, cy - 12);
        ctx.quadraticCurveTo(cx - 2, cy - 17, cx + 5, cy - 13);
        ctx.lineTo(cx + 2, cy - 6);
        ctx.lineTo(cx - 7, cy - 6);
        ctx.closePath();
        ctx.fill();

        // Articulated talking lower jaw / mandible
        const jawDrop = Math.round(talk * 4.2);
        ctx.fillStyle = '#C4BCA9';
        ctx.beginPath();
        ctx.moveTo(cx - 7, cy + 7 + jawDrop);
        ctx.lineTo(cx + 7, cy + 7 + jawDrop);
        ctx.lineTo(cx + 5, cy + 14 + jawDrop);
        ctx.lineTo(cx - 5, cy + 14 + jawDrop);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Dark mouth gap & grim skeletal teeth
        ctx.fillStyle = '#090A0D';
        ctx.fillRect(cx - 6, cy + 6, 12, 2 + jawDrop);
        ctx.fillStyle = '#EAE4D6';
        for (let tx = -5; tx <= 3; tx += 3) {
          ctx.fillRect(cx + tx, cy + 5, 2, 2);
          ctx.fillRect(cx + tx, cy + 7 + jawDrop, 2, 2);
        }

        // Hollow black eye sockets + triangular nasal cavity
        ctx.fillStyle = '#06070A';
        ctx.fillRect(cx - 9, cy - 6, 6, 6);
        ctx.fillRect(cx + 3, cy - 6, 6, 6);
        ctx.beginPath();
        ctx.moveTo(cx, cy - 1);
        ctx.lineTo(cx + 2.5, cy + 4);
        ctx.lineTo(cx - 2.5, cy + 4);
        ctx.closePath();
        ctx.fill();

        // Twin glowing spectral cyan Reaper eyes
        ctx.fillStyle = `rgba(92, 238, 255, ${(0.35 * eyePulse).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(cx - 6, cy - 3, 4.5, 0, Math.PI * 2);
        ctx.arc(cx + 6, cy - 3, 4.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#66F2FF';
        ctx.fillRect(cx - 7, cy - 4, 3, 2);
        ctx.fillRect(cx + 4, cy - 4, 3, 2);
        ctx.fillStyle = '#E8FFFF';
        ctx.fillRect(cx - 6, cy - 4, 1, 1);
        ctx.fillRect(cx + 5, cy - 4, 1, 1);

        // Spectral cloak clasp pin
        ctx.fillStyle = '#7CEEFF';
        ctx.fillRect(cx - 2, cy + 22, 4, 4);

        this.portraitAnimId = requestAnimationFrame(drawDeath);
      };
      this.portraitAnimId = requestAnimationFrame(drawDeath);
      return;
    }

    const isCook = key.includes('cook') || key.includes('chef');
    const isWizard =
      key.includes('magic') ||
      key.includes('wizard') ||
      key.includes('sedridor') ||
      key.includes('aubury') ||
      key.includes('aggie');
    const isDarkWizard = key.includes('dark_wizard') || key.includes('dark wizard');
    const isMonk =
      key.includes('monk') ||
      key.includes('brace') ||
      key.includes('aereck') ||
      key.includes('urhney');
    const isDuke =
      key.includes('duke') || key.includes('horacio') || key.includes('king') || key.includes('emir');
    const isBanker =
      key.includes('bank') || key.includes('financial') || key.includes('clerk') || key.includes('advisor');
    const isGoblin =
      key.includes('goblin') || key.includes('wartface') || key.includes('bentnoze');
    const isGuard =
      key.includes('guard') ||
      key.includes('combat') ||
      key.includes('knight') ||
      key.includes('warrior');
    const isWhiteKnight = key.includes('white') || key.includes('falador');
    const isRanger = key.includes('survival') || key.includes('fred') || key.includes('farmer');
    const isMiner = key.includes('mining') || key.includes('dwarf') || key.includes('smith');
    const isSailor = key.includes('seaman') || key.includes('captain') || key.includes('pirate') || key.includes('sailor');
    const isQuestGuide = key.includes('quest');

    const tunicBase = isCook
      ? '#EFECE4'
      : isDarkWizard
        ? '#26242E'
        : isWizard
          ? '#244A94'
          : isMonk
            ? '#7D5B39'
            : isDuke
              ? '#78223C'
              : isBanker
                ? '#363C4A'
                : isWhiteKnight
                  ? '#D8DCE4'
                  : isGuard
                    ? '#6B727C'
                    : isRanger
                      ? '#3A6B32'
                      : isMiner
                        ? '#5E4024'
                        : isSailor
                          ? '#264E86'
                          : isQuestGuide
                            ? '#295BA8'
                            : isGoblin
                              ? '#6B4828'
                              : '#2E6E7D';
    const tunicShade = isCook
      ? '#C8C2B4'
      : isWhiteKnight
        ? '#9DA4B2'
        : isGoblin
          ? '#4A3018'
          : '#1D2228';

    const skinMid = isGoblin ? '#678C38' : '#DFB28C';
    const skinHi = isGoblin ? '#85AF4C' : '#F2CBA8';
    const skinLo = isGoblin ? '#466424' : '#B88760';

    const draw = (now: number) => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const t = now / 1000;
      const talk = Math.abs(Math.sin(t * 9.2));
      const bob = Math.sin(t * 2.8) * 1.3;
      const blink = Math.sin(t * 1.45) > 0.96;

      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, 78, 96);

      // Classic warm OSRS portrait vignette alcove
      const bg = ctx.createRadialGradient(39, 44, 10, 39, 48, 56);
      bg.addColorStop(0, '#B59E74');
      bg.addColorStop(0.75, '#8A734E');
      bg.addColorStop(1, '#5E4C32');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 78, 96);

      const cx = 40;
      const cy = 50 + bob;

      // Subtle inner stone bevel border
      ctx.strokeStyle = '#4B3A24';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, 76, 94);

      // Shoulders & Layered Medieval Tunic Bust (3/4 angled)
      ctx.fillStyle = tunicBase;
      ctx.strokeStyle = '#18130E';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - 30, 96);
      ctx.lineTo(cx - 26, cy + 22);
      ctx.lineTo(cx - 10, cy + 16);
      ctx.lineTo(cx + 12, cy + 16);
      ctx.lineTo(cx + 27, cy + 23);
      ctx.lineTo(cx + 30, 96);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Right-side shoulder shadow + collar lapels
      ctx.fillStyle = tunicShade;
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.moveTo(cx + 8, cy + 16);
      ctx.lineTo(cx + 27, cy + 23);
      ctx.lineTo(cx + 30, 96);
      ctx.lineTo(cx + 12, 96);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;

      // V-neck collar / cravat / gold trim
      if (isBanker || isCook) {
        ctx.fillStyle = '#F2EFE8';
        ctx.beginPath();
        ctx.moveTo(cx - 7, cy + 17);
        ctx.lineTo(cx + 7, cy + 17);
        ctx.lineTo(cx, cy + 32);
        ctx.closePath();
        ctx.fill();
      } else if (isDuke) {
        ctx.fillStyle = '#D9A426';
        ctx.fillRect(cx - 12, cy + 18, 24, 4);
      } else if (isMonk) {
        ctx.fillStyle = '#5E4226';
        ctx.beginPath();
        ctx.ellipse(cx, cy + 21, 16, 6, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Neck with under-chin cast shadow
      ctx.fillStyle = skinLo;
      ctx.fillRect(cx - 6, cy + 12, 12, 10);

      // Goblin long swept pointed ears behind head
      if (isGoblin) {
        ctx.fillStyle = skinMid;
        ctx.beginPath();
        ctx.moveTo(cx - 14, cy - 3);
        ctx.lineTo(cx - 33, cy - 11);
        ctx.lineTo(cx - 15, cy + 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx + 14, cy - 3);
        ctx.lineTo(cx + 33, cy - 11);
        ctx.lineTo(cx + 15, cy + 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        // Human ear wedges
        ctx.fillStyle = skinLo;
        ctx.fillRect(cx - 19, cy - 5, 4, 8);
        ctx.fillRect(cx + 15, cy - 5, 4, 8);
      }

      // Sculpted OSRS Faceted Head (tapered chin & cheekbones)
      ctx.fillStyle = skinMid;
      ctx.beginPath();
      ctx.moveTo(cx - 15, cy - 19);
      ctx.lineTo(cx + 14, cy - 19);
      ctx.lineTo(cx + 17, cy - 3);
      ctx.lineTo(cx + 14, cy + 9);
      ctx.lineTo(cx + 6, cy + 17);
      ctx.lineTo(cx - 7, cy + 17);
      ctx.lineTo(cx - 15, cy + 9);
      ctx.lineTo(cx - 17, cy - 3);
      ctx.closePath();
      ctx.fill();

      // Sunlit upper-left forehead & cheek facet
      ctx.fillStyle = skinHi;
      ctx.beginPath();
      ctx.moveTo(cx - 14, cy - 17);
      ctx.lineTo(cx + 4, cy - 17);
      ctx.lineTo(cx - 2, cy + 3);
      ctx.lineTo(cx - 15, cy + 1);
      ctx.closePath();
      ctx.fill();

      // Shaded right jaw facet
      ctx.fillStyle = skinLo;
      ctx.beginPath();
      ctx.moveTo(cx + 8, cy - 15);
      ctx.lineTo(cx + 16, cy - 3);
      ctx.lineTo(cx + 13, cy + 9);
      ctx.lineTo(cx + 5, cy + 16);
      ctx.lineTo(cx + 4, cy + 2);
      ctx.closePath();
      ctx.fill();

      // Crisp OSRS head outline
      ctx.strokeStyle = '#18130E';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - 15, cy - 19);
      ctx.lineTo(cx + 14, cy - 19);
      ctx.lineTo(cx + 17, cy - 3);
      ctx.lineTo(cx + 14, cy + 9);
      ctx.lineTo(cx + 6, cy + 17);
      ctx.lineTo(cx - 7, cy + 17);
      ctx.lineTo(cx - 15, cy + 9);
      ctx.lineTo(cx - 17, cy - 3);
      ctx.closePath();
      ctx.stroke();

      // Brow ridge & expressive eyebrows
      ctx.fillStyle = isWizard ? '#D8D6CE' : isGoblin ? '#2F4616' : '#3B2614';
      ctx.fillRect(cx - 12, cy - 9, 8, 2);
      ctx.fillRect(cx + 3, cy - 9, 8, 2);

      // Expressive eyes (with subtle blink)
      if (blink) {
        ctx.fillStyle = '#1A1410';
        ctx.fillRect(cx - 11, cy - 4, 6, 1.5);
        ctx.fillRect(cx + 4, cy - 4, 6, 1.5);
      } else {
        ctx.fillStyle = isGoblin ? '#FFE038' : '#F4F2EA';
        ctx.fillRect(cx - 11, cy - 6, 6, 4);
        ctx.fillRect(cx + 4, cy - 6, 6, 4);
        ctx.fillStyle = isGoblin ? '#991818' : '#181410';
        ctx.fillRect(cx - 9, cy - 5, 3, 3);
        ctx.fillRect(cx + 5, cy - 5, 3, 3);
      }

      // Sculpted wedge nose
      ctx.fillStyle = skinLo;
      ctx.beginPath();
      ctx.moveTo(cx - 1, cy - 4);
      ctx.lineTo(cx + 3, cy + 4);
      ctx.lineTo(cx - 3, cy + 4);
      ctx.closePath();
      ctx.fill();

      // Beard (Wizard / Duke / Miner)
      if (isWizard || isDuke || isMiner) {
        ctx.fillStyle = isWizard ? '#E6E4DC' : isMiner ? '#5C3A1E' : '#4A321C';
        ctx.beginPath();
        ctx.moveTo(cx - 14, cy + 7);
        ctx.lineTo(cx + 13, cy + 7);
        ctx.lineTo(cx + 7, cy + (isWizard ? 29 : 21));
        ctx.lineTo(cx, cy + (isWizard ? 34 : 24));
        ctx.lineTo(cx - 7, cy + (isWizard ? 29 : 21));
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Animated talking mouth
      const mouthH = Math.max(2, Math.round(2 + talk * 4.5));
      ctx.fillStyle = '#3B1111';
      ctx.fillRect(cx - 5, cy + 8, 9, mouthH);
      if (mouthH >= 4) {
        ctx.fillStyle = isGoblin ? '#E6D878' : '#EFECE4';
        ctx.fillRect(cx - 4, cy + 8, 7, 1.5);
      }

      // Iconic Headgear & Hair
      if (isCook) {
        // Puffy pleated Chef Toque
        ctx.fillStyle = '#F5F2EB';
        ctx.beginPath();
        ctx.arc(cx - 8, cy - 26, 9, 0, Math.PI * 2);
        ctx.arc(cx, cy - 29, 10, 0, Math.PI * 2);
        ctx.arc(cx + 8, cy - 26, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(cx - 15, cy - 24, 30, 9);
        ctx.strokeRect(cx - 15, cy - 24, 30, 9);
      } else if (isWizard) {
        const hatCol = isDarkWizard ? '#201E28' : '#1E4690';
        ctx.fillStyle = hatCol;
        ctx.beginPath();
        ctx.ellipse(cx, cy - 17, 26, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx - 15, cy - 17);
        ctx.lineTo(cx + 15, cy - 17);
        ctx.lineTo(cx + 6, cy - 42);
        ctx.lineTo(cx - 5, cy - 35);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Gold wizard star
        ctx.fillStyle = '#E8BE38';
        ctx.fillRect(cx - 2, cy - 27, 4, 4);
      } else if (isDuke) {
        // Golden Royal Crown
        ctx.fillStyle = '#E0AE2A';
        ctx.beginPath();
        ctx.moveTo(cx - 15, cy - 16);
        ctx.lineTo(cx - 14, cy - 28);
        ctx.lineTo(cx - 7, cy - 21);
        ctx.lineTo(cx, cy - 30);
        ctx.lineTo(cx + 7, cy - 21);
        ctx.lineTo(cx + 14, cy - 28);
        ctx.lineTo(cx + 15, cy - 16);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#C82222';
        ctx.fillRect(cx - 2, cy - 22, 4, 4);
      } else if (isGuard) {
        // Metallic Open-Face Med Helm + Nasal Bar
        ctx.fillStyle = isWhiteKnight ? '#E2E6EE' : '#8E98A4';
        ctx.beginPath();
        ctx.arc(cx, cy - 15, 17, Math.PI, 0, false);
        ctx.lineTo(cx + 17, cy - 9);
        ctx.lineTo(cx - 17, cy - 9);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillRect(cx - 2, cy - 12, 4, 11);
      } else if (isSailor) {
        ctx.fillStyle = '#243C68';
        ctx.fillRect(cx - 18, cy - 24, 36, 9);
        ctx.strokeRect(cx - 18, cy - 24, 36, 9);
        ctx.fillStyle = '#E8C840';
        ctx.fillRect(cx - 3, cy - 22, 6, 4);
      } else if (isMonk) {
        // Classic Monk Tonsure Ring
        ctx.fillStyle = '#6B4828';
        ctx.fillRect(cx - 17, cy - 15, 5, 11);
        ctx.fillRect(cx + 12, cy - 15, 5, 11);
      } else if (!isGoblin) {
        // Sculpted Medieval Hair Crop
        ctx.fillStyle = isRanger ? '#5C3E22' : '#4A321C';
        ctx.beginPath();
        ctx.moveTo(cx - 17, cy - 12);
        ctx.lineTo(cx - 15, cy - 24);
        ctx.lineTo(cx, cy - 26);
        ctx.lineTo(cx + 15, cy - 23);
        ctx.lineTo(cx + 17, cy - 12);
        ctx.lineTo(cx + 10, cy - 16);
        ctx.lineTo(cx - 10, cy - 16);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      this.portraitAnimId = requestAnimationFrame(draw);
    };
    this.portraitAnimId = requestAnimationFrame(draw);
  }

  private startPlayerPortraitAnim(canvas: HTMLCanvasElement): void {
    const app = this.playerAppearance;
    const skin = SKIN_COLORS[app.skinColor % SKIN_COLORS.length] ?? '#DFB28C';
    const hair = HAIR_COLORS[app.hairColor % HAIR_COLORS.length] ?? '#4A321C';
    const tunic = TORSO_COLORS[app.torsoColor % TORSO_COLORS.length] ?? '#3A6E2F';
    const draw = (now: number) => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const t = now / 1000;
      const talk = Math.abs(Math.sin(t * 9.0));
      const bob = Math.sin(t * 2.6) * 1.2;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, 78, 96);

      const bg = ctx.createRadialGradient(39, 44, 10, 39, 48, 56);
      bg.addColorStop(0, '#B59E74');
      bg.addColorStop(0.75, '#8A734E');
      bg.addColorStop(1, '#5E4C32');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 78, 96);
      ctx.strokeStyle = '#4B3A24';
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, 76, 94);

      const cx = 38;
      const cy = 50 + bob;

      // Tunic shoulders
      ctx.fillStyle = tunic;
      ctx.strokeStyle = '#18130E';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - 28, 96);
      ctx.lineTo(cx - 24, cy + 22);
      ctx.lineTo(cx + 24, cy + 22);
      ctx.lineTo(cx + 28, 96);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Neck & Head
      ctx.fillStyle = skin;
      ctx.fillRect(cx - 6, cy + 12, 12, 10);
      ctx.beginPath();
      ctx.moveTo(cx - 14, cy - 18);
      ctx.lineTo(cx + 14, cy - 18);
      ctx.lineTo(cx + 16, cy - 2);
      ctx.lineTo(cx + 12, cy + 11);
      ctx.lineTo(cx + 6, cy + 17);
      ctx.lineTo(cx - 6, cy + 17);
      ctx.lineTo(cx - 12, cy + 11);
      ctx.lineTo(cx - 16, cy - 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Eyes
      ctx.fillStyle = '#F4F2EA';
      ctx.fillRect(cx - 10, cy - 6, 5, 4);
      ctx.fillRect(cx + 4, cy - 6, 5, 4);
      ctx.fillStyle = '#181410';
      ctx.fillRect(cx - 9, cy - 5, 3, 3);
      ctx.fillRect(cx + 5, cy - 5, 3, 3);

      // Beard (if male & beardStyle > 0)
      if (app.gender === 0 && app.beardStyle > 0) {
        ctx.fillStyle = hair;
        ctx.beginPath();
        ctx.moveTo(cx - 12, cy + 8);
        ctx.lineTo(cx + 12, cy + 8);
        ctx.lineTo(cx + 6, cy + 20);
        ctx.lineTo(cx - 6, cy + 20);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Talking mouth
      const mouthH = Math.max(2, Math.round(2 + talk * 4.2));
      ctx.fillStyle = '#3B1111';
      ctx.fillRect(cx - 4, cy + 8, 8, mouthH);

      // Hair (unless bald style 4)
      if (app.hairStyle !== 4) {
        ctx.fillStyle = hair;
        ctx.beginPath();
        ctx.moveTo(cx - 16, cy - 10);
        ctx.lineTo(cx - 15, cy - 24);
        ctx.lineTo(cx, cy - 26);
        ctx.lineTo(cx + 15, cy - 24);
        ctx.lineTo(cx + 16, cy - 10);
        ctx.lineTo(cx + 9, cy - 15);
        ctx.lineTo(cx - 9, cy - 15);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      this.portraitAnimId = requestAnimationFrame(draw);
    };
    this.portraitAnimId = requestAnimationFrame(draw);
  }

  destroy(): void {
    this.unsubLang();
    this.stopPortraitAnim();
    if (this.chatFlushRafId !== null) {
      cancelAnimationFrame(this.chatFlushRafId);
      this.chatFlushRafId = null;
    }
    window.removeEventListener('keydown', this.keyHandler);
    this.root.remove();
  }
}
