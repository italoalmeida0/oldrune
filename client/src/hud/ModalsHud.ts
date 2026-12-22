// Authentic 2007 OSRS MMO Modals:
// - 400-Slot Tabbed Bank (Tabs, Search, Item/Note, 1/5/10/X/All, Swap/Insert, Deposit Inv/Equip)
// - 2-Screen Anti-Scam Player Trade (Screen 1 Split Offer + Red Modified Warning -> Screen 2 Confirmation)
// - 6-Slot Grand Exchange (Overview, Create Buy/Sell Offer Search, Progress Bars, Abort, Collect to Inv/Notes/Bank)
// - Anvil Smithing Modal (Bronze-Rune Weapons & Armor w/ Bar Counts & Level Reqs)
// - NPC Shop Modal (Buy/Sell 1/5/10/50 + Live Stock)
// - Ellis's Al Kharid Tanning Modal
// - Skill Guide, Quest Journal, Quest Complete Scroll & Equipment Stats Modals

import {
  BANK_SIZE,
  BankTabState,
  C2SMessage,
  DeathOfficeSummary,
  EquipmentMap,
  EquipmentSlot,
  GeOfferSide,
  GeOfferState,
  GravestoneSummary,
  ItemStack,
  ShopViewState,
  TradeScreenState,
} from '../../../shared/index.js';
import { localizeSkillGuideCategory, localizeSkillGuideText } from '../../../shared/i18n.js';
import {
  ALL_ITEMS,
  getItem,
  SMITHING_BY_BAR,
  sumEquipmentBonuses,
} from '../../../shared/items.js';
import { QUESTS_BY_ID, QuestId } from '../../../shared/quests.js';
import { SKILL_META, SkillId } from '../../../shared/skills.js';
import {
  formatNumber,
  getLang,
  onLangChange,
  t,
  tDialogue,
  tExamine,
  tQuest,
  tSkill,
} from '../i18n/index.js';
import {
  buildCanoeBody,
  buildClueScrollBody,
  buildDeathOfficeBody,
  buildGravestoneBody,
  buildItemsKeptOnDeathBody,
  buildJewelleryBody,
  buildPriceCheckerBody,
  buildReportAbuseBody,
  buildSailingOverlay,
  buildStrongholdBootsBody,
  buildStrongholdQuizBody,
  CanoeOpenPayload,
  ClueScrollModalPayload,
  F2P_SKILL_GUIDES,
  formatGravestoneTimer,
  JewelleryOpenPayload,
  KeptOnDeathViewData,
  StrongholdQuizPayload,
} from './F2pModalsExtra.js';
import { renderHudIcon } from '../shared/hudSvgIcons.js';
import type { ChatboxPromptRequest, ContextMenuOption, ScrollSnapshot } from './hudTypes.js';
import {
  captureScrollState,
  captureUiPreservation,
  escapeHtml,
  restoreScrollState,
  restoreUiPreservation,
} from './hudTypes.js';
import { formatGp, formatOsrsStack, spriteAtlas } from './spriteAtlas.js';

export interface SmithingState {
  barItemId: string;
  barCount: number;
  smithingLevel: number;
}

export interface TanningState {
  cowhideCount: number;
  coins: number;
}

export interface QuestCompleteBanner {
  questId: QuestId;
  title: string;
  questPointsAwarded: number;
  rewardLines: string[];
}

export interface GeSearchEntry {
  itemId: string;
  name: string;
  guidePrice: number;
}

type ActiveModalType =
  | 'none'
  | 'bank'
  | 'trade'
  | 'ge'
  | 'smithing'
  | 'shop'
  | 'tanning'
  | 'skill_guide'
  | 'quest_journal'
  | 'quest_complete'
  | 'equip_stats'
  | 'kept_on_death'
  | 'gravestone'
  | 'death_office'
  | 'price_checker'
  | 'jewellery'
  | 'clue_scroll'
  | 'canoe'
  | 'stronghold_quiz'
  | 'stronghold_boots'
  | 'report_abuse';

interface GeHistoryRecord {
  side: GeOfferSide;
  itemId: string;
  qty: number;
  priceEach: number;
  ts: number;
}

export interface ModalsCallbacks {
  onSend: (msg: C2SMessage) => void;
  onOpenContextMenu: (clientX: number, clientY: number, options: ContextMenuOption[]) => void;
  onRequestChatPrompt?: (req: ChatboxPromptRequest) => void;
  onLocalChat: (text: string) => void;
  onExamineItem?: (itemId: string, qty?: number) => void;
  onSfx?: (sound: string) => void;
}

export class ModalsHud {
  private readonly container: HTMLDivElement;
  private activeModal: ActiveModalType = 'none';

  // Synced modal states
  private bank: BankTabState | null = null;
  private bankSearchOpen = false;
  private bankSearchQuery = '';
  private bankDragIndex: number | null = null;
  private bankPlaceholdersOn = false;
  private bankShowWorn = false;

  private trade: TradeScreenState | null = null;

  private geSlots: GeOfferState[] = [];
  private geGuidePrices: Record<string, number> = {};
  private geSearchResults: GeSearchEntry[] = [];
  private geHistory: GeHistoryRecord[] = [];
  private geView:
    | { mode: 'overview' }
    | { mode: 'history' }
    | { mode: 'setup'; slot: number; side: GeOfferSide; itemId: string; qty: number; price: number; search: string }
    | { mode: 'detail'; slot: number } = { mode: 'overview' };

  private smithing: SmithingState | null = null;
  private smithQty: number = 1;

  private shop: ShopViewState | null = null;
  private tanning: TanningState | null = null;
  private skillGuideId: SkillId = 'attack';
  private skillGuideSubIdx = 0;
  private questJournalId: QuestId = 'cooks_assistant';
  private questStages: Partial<Record<QuestId, number>> = {};
  private questCompleteBanner: QuestCompleteBanner | null = null;
  private equipmentSnapshot: EquipmentMap = {};
  private inventorySnapshot: (ItemStack | null)[] = [];
  private weightSnapshot = 0;

  // Extra F2P modal states
  private keptData: KeptOnDeathViewData = { skulled: false, protectItem: false, wildernessLevel: 0 };
  private gravestoneState: GravestoneSummary | null = null;
  private gravestoneSyncAtMs = 0;
  private gravestoneTickId: ReturnType<typeof setInterval> | null = null;
  private deathOfficeState: DeathOfficeSummary | null = null;
  private priceCheckItems: ItemStack[] = [];
  private jewelleryState: JewelleryOpenPayload | null = null;
  private jewelleryQty = 1;
  private clueState: ClueScrollModalPayload | null = null;
  private canoeState: CanoeOpenPayload | null = null;
  private canoeTier: 'log' | 'dugout' | 'stable' | 'waka' = 'log';
  private strongholdQuiz: StrongholdQuizPayload | null = null;

  private keyHandler: (e: KeyboardEvent) => void;
  private unsubLang: () => void;
  private lastRenderedModalKey = '';
  private readonly modalScrollMemory = new Map<string, ScrollSnapshot>();

  constructor(private readonly stage: HTMLElement, private readonly cb: ModalsCallbacks) {
    this.container = document.createElement('div');
    this.container.style.display = 'contents';
    this.stage.appendChild(this.container);

    this.keyHandler = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && this.activeModal !== 'none') {
        const target = e.target as HTMLElement | null;
        if (target instanceof HTMLInputElement) {
          target.blur();
          return;
        }
        e.preventDefault();
        this.closeModal(true);
      }
    };
    window.addEventListener('keydown', this.keyHandler);

    spriteAtlas.onReady(() => {
      if (this.activeModal !== 'none') this.render();
    });
    this.unsubLang = onLangChange(() => {
      if (this.activeModal !== 'none') this.render();
    });
  }

  getInventoryTargetMode(): 'bank' | 'trade' | 'shop' | 'ge' | null {
    if (this.activeModal === 'bank') return 'bank';
    if (this.activeModal === 'trade' && this.trade?.stage === 1) return 'trade';
    if (this.activeModal === 'shop') return 'shop';
    if (this.activeModal === 'ge') return 'ge';
    return null;
  }

  isOpen(): boolean {
    return this.activeModal !== 'none';
  }

  getGeGuidePrices(): Readonly<Record<string, number>> {
    return this.geGuidePrices;
  }

  isStationaryWorldModalOpen(): boolean {
    return (
      this.activeModal === 'bank' ||
      this.activeModal === 'shop' ||
      this.activeModal === 'ge' ||
      this.activeModal === 'smithing' ||
      this.activeModal === 'tanning' ||
      this.activeModal === 'jewellery' ||
      this.activeModal === 'canoe'
    );
  }

  /**
   * Called when player clicks an inventory item while a modal (Bank/Trade/Shop/GE/PriceChecker) is open!
   */
  handleInventoryItemClick(slot: number, stack: ItemStack, explicitQty?: number | 'all' | 'value'): boolean {
    if (this.activeModal === 'price_checker') {
      const existing = this.priceCheckItems.find((it) => it.itemId === stack.itemId && !!it.noted === !!stack.noted);
      if (existing) existing.qty += stack.qty;
      else this.priceCheckItems.push({ ...stack });
      this.render();
      return true;
    }

    if (this.activeModal === 'bank' && this.bank) {
      const qty: number | 'all' =
        explicitQty !== undefined && explicitQty !== 'value'
          ? explicitQty
          : this.bank.defaultQty === 'X'
            ? this.bank.customX
            : this.bank.defaultQty;
      this.cb.onSend({
        t: 'bank_deposit',
        invSlot: slot,
        qty,
        tab: this.bank.activeTab > 0 ? this.bank.activeTab : undefined,
      });
      return true;
    }

    if (this.activeModal === 'trade' && this.trade?.stage === 1) {
      this.cb.onSend({
        t: 'trade_offer',
        invSlot: slot,
        qty: explicitQty !== undefined && explicitQty !== 'value' ? explicitQty : 1,
      });
      return true;
    }

    if (this.activeModal === 'shop' && this.shop) {
      if (explicitQty === 'value' || explicitQty === undefined) {
        const def = getItem(stack.itemId);
        const shopEntry = this.shop.items.find((it) => it.itemId === stack.itemId);
        const sellPrice = shopEntry?.sellPrice ?? Math.max(1, Math.floor((def?.value ?? 1) * 0.4));
        this.cb.onSend({ t: 'shop_value', shopId: this.shop.shopId, invSlot: slot });
        if (!this.shop.isGeneralStore && !shopEntry) {
          this.cb.onLocalChat(t('shop.cantSell', { item: def?.name ?? stack.itemId }));
        } else {
          this.cb.onLocalChat(t('shop.sellValue', { item: def?.name ?? stack.itemId, price: formatGp(sellPrice) }));
        }
        return true;
      }
      const qty = typeof explicitQty === 'number' ? explicitQty : 1;
      this.cb.onSend({ t: 'shop_sell', shopId: this.shop.shopId, invSlot: slot, qty });
      return true;
    }

    if (this.activeModal === 'ge') {
      const def = getItem(stack.itemId);
      if (!def || !def.tradeable || stack.itemId === 'coins') {
        this.cb.onLocalChat(t('ge.cantSell'));
        return true;
      }
      const emptySlot =
        this.geView.mode === 'setup'
          ? this.geView.slot
          : this.geSlots.find((s) => s.status === 'EMPTY')?.slot ?? -1;
      if (emptySlot < 0) {
        this.cb.onLocalChat(t('ge.slotsFull'));
        return true;
      }
      const guide = this.geGuidePrices[stack.itemId] ?? Math.max(1, def.value);
      this.geView = {
        mode: 'setup',
        slot: emptySlot,
        side: 'SELL',
        itemId: stack.itemId,
        qty: stack.qty,
        price: guide,
        search: def.name,
      };
      this.render();
      return true;
    }

    return false;
  }

  setQuestStages(stages: Partial<Record<QuestId, number>>): void {
    this.questStages = { ...stages };
    if (this.activeModal === 'quest_journal') this.render();
  }

  setEquipment(eq: EquipmentMap, weightKg?: number): void {
    this.equipmentSnapshot = { ...eq };
    if (weightKg !== undefined) this.weightSnapshot = weightKg;
    if (this.activeModal === 'equip_stats' || (this.activeModal === 'bank' && this.bankShowWorn)) {
      this.render();
    }
  }

  setInventorySnapshot(inv: readonly (ItemStack | null)[], weightKg?: number): void {
    this.inventorySnapshot = inv.map((it) => (it ? { ...it } : null));
    if (weightKg !== undefined) this.weightSnapshot = weightKg;
  }

  openItemsKeptOnDeath(data?: Partial<KeptOnDeathViewData>): void {
    this.keptData = {
      skulled: data?.skulled ?? this.keptData.skulled,
      protectItem: data?.protectItem ?? this.keptData.protectItem,
      wildernessLevel: data?.wildernessLevel ?? this.keptData.wildernessLevel,
      kept: data?.kept,
      lost: data?.lost,
      riskValueGp: data?.riskValueGp,
      gravestoneFeeGp: data?.gravestoneFeeGp,
      isSafeArea: data?.isSafeArea,
      goesToGravestone: data?.goesToGravestone,
    };
    this.activeModal = 'kept_on_death';
    this.render();
  }

  openGravestone(gravestone: GravestoneSummary): void {
    this.gravestoneState = gravestone;
    this.gravestoneSyncAtMs = Date.now();
    this.activeModal = 'gravestone';
    this.ensureGravestoneModalTick();
    this.render();
  }

  syncGravestone(gravestone: GravestoneSummary | null): void {
    this.gravestoneState = gravestone;
    this.gravestoneSyncAtMs = Date.now();
    if (this.activeModal === 'gravestone') {
      if (!gravestone || gravestone.items.length === 0) {
        this.closeModal(false);
      } else {
        this.render();
      }
    }
  }

  openDeathOffice(office: DeathOfficeSummary): void {
    this.deathOfficeState = office;
    this.activeModal = 'death_office';
    this.render();
  }

  private ensureGravestoneModalTick(): void {
    if (this.gravestoneTickId) return;
    this.gravestoneTickId = setInterval(() => {
      if (this.activeModal !== 'gravestone' || !this.gravestoneState) {
        if (this.gravestoneTickId) {
          clearInterval(this.gravestoneTickId);
          this.gravestoneTickId = null;
        }
        return;
      }
      const elapsed = Math.floor((Date.now() - this.gravestoneSyncAtMs) / 1000);
      const rem = Math.max(0, this.gravestoneState.remainingSeconds - elapsed);
      const timerEl = this.container.querySelector<HTMLElement>('[data-gravestone-timer="true"]');
      if (timerEl) {
        timerEl.textContent = t('death.gravestoneRemaining', {
          time: formatGravestoneTimer(rem),
        });
      }
    }, 1000);
  }

  openPriceChecker(): void {
    this.activeModal = 'price_checker';
    this.render();
  }

  openJewellery(payload: JewelleryOpenPayload): void {
    this.jewelleryState = payload;
    this.activeModal = 'jewellery';
    this.render();
  }

  openClueScroll(payload: ClueScrollModalPayload): void {
    this.clueState = payload;
    this.activeModal = 'clue_scroll';
    this.render();
  }

  openCanoe(payload: CanoeOpenPayload): void {
    this.canoeState = payload;
    this.canoeTier =
      payload.woodcuttingLevel >= 57
        ? 'waka'
        : payload.woodcuttingLevel >= 42
          ? 'stable'
          : payload.woodcuttingLevel >= 27
            ? 'dugout'
            : 'log';
    this.activeModal = 'canoe';
    this.render();
  }

  openStrongholdQuiz(payload: StrongholdQuizPayload): void {
    this.strongholdQuiz = payload;
    this.activeModal = 'stronghold_quiz';
    this.render();
  }

  openStrongholdBoots(): void {
    this.activeModal = 'stronghold_boots';
    this.render();
  }

  openReportAbuse(): void {
    this.activeModal = 'report_abuse';
    this.render();
  }

  showSailingOverlay(fromName: string, toName: string, durationMs = 2600): void {
    const overlay = buildSailingOverlay(fromName, toName, durationMs, () => {
      overlay.remove();
    });
    this.stage.appendChild(overlay);
  }

  openBank(bank: BankTabState): void {
    this.bank = bank;
    this.activeModal = 'bank';
    this.render();
  }

  closeBank(): void {
    if (this.activeModal === 'bank') this.closeModal(false);
  }

  setTrade(trade: TradeScreenState | null): void {
    this.trade = trade;
    if (trade) {
      this.activeModal = 'trade';
      this.render();
    } else if (this.activeModal === 'trade') {
      this.closeModal(false);
    }
  }

  setGeState(slots: GeOfferState[], guidePrices: Record<string, number>): void {
    // Track newly completed offers in local GE History tab!
    for (const s of slots) {
      if (s.status === 'COMPLETED' && s.qtyFilled > 0) {
        const dup = this.geHistory.some(
          (h) => h.itemId === s.itemId && h.side === s.side && h.qty === s.qtyFilled && h.priceEach === s.limitPrice
        );
        if (!dup) {
          this.geHistory.unshift({
            side: s.side,
            itemId: s.itemId,
            qty: s.qtyFilled,
            priceEach: s.limitPrice,
            ts: Date.now(),
          });
          if (this.geHistory.length > 20) this.geHistory.pop();
        }
      }
    }
    this.geSlots = slots;
    this.geGuidePrices = { ...this.geGuidePrices, ...guidePrices };
    if (this.activeModal !== 'ge') {
      this.geView = { mode: 'overview' };
    } else if (this.geView.mode === 'detail') {
      const detailSlot = this.geView.slot;
      const slot = this.geSlots.find((s) => s.slot === detailSlot);
      if (!slot || slot.status === 'EMPTY') {
        this.geView = { mode: 'overview' };
      }
    }
    this.activeModal = 'ge';
    this.render();
  }

  setGeSearchResults(results: GeSearchEntry[]): void {
    this.geSearchResults = results;
    if (this.activeModal === 'ge' && this.geView.mode === 'setup') {
      const drop = this.container.querySelector<HTMLDivElement>('.osrs-ge-search-drop');
      if (drop) {
        this.populateGeAutocomplete(drop, this.geView);
      } else {
        this.render();
      }
    }
  }

  openSmithing(state: SmithingState): void {
    this.smithing = state;
    this.activeModal = 'smithing';
    this.render();
  }

  openShop(shop: ShopViewState): void {
    this.shop = shop;
    this.activeModal = 'shop';
    this.render();
  }

  closeShop(): void {
    if (this.activeModal === 'shop') this.closeModal(false);
  }

  openTanning(state: TanningState): void {
    this.tanning = state;
    this.activeModal = 'tanning';
    this.render();
  }

  openSkillGuide(skillId: SkillId): void {
    this.skillGuideId = skillId;
    this.skillGuideSubIdx = 0;
    this.activeModal = 'skill_guide';
    this.render();
  }

  openQuestJournal(questId: QuestId): void {
    this.questJournalId = questId;
    this.activeModal = 'quest_journal';
    this.render();
  }

  showQuestComplete(banner: QuestCompleteBanner): void {
    this.questCompleteBanner = banner;
    this.activeModal = 'quest_complete';
    this.render();
  }

  openEquipmentStats(equipment: EquipmentMap): void {
    this.equipmentSnapshot = { ...equipment };
    this.activeModal = 'equip_stats';
    this.render();
  }

  closeModal(notifyServer: boolean): void {
    const prev = this.activeModal;
    this.activeModal = 'none';
    this.lastRenderedModalKey = '';
    this.modalScrollMemory.clear();
    this.container.innerHTML = '';
    if (notifyServer) {
      if (prev === 'trade') {
        this.cb.onSend({ t: 'trade_decline' });
      } else if (
        prev === 'bank' ||
        prev === 'ge' ||
        prev === 'smithing' ||
        prev === 'shop' ||
        prev === 'tanning'
      ) {
        this.cb.onSend({ t: 'close_modal' });
      }
    }
  }

  private getModalScrollKey(): string {
    if (this.activeModal === 'bank') return `bank:${this.bank?.activeTab ?? 0}`;
    if (this.activeModal === 'skill_guide') return `skill_guide:${this.skillGuideId}:${this.skillGuideSubIdx}`;
    if (this.activeModal === 'quest_journal') return `quest_journal:${this.questJournalId}`;
    if (this.activeModal === 'ge') return `ge:${this.geView.mode}`;
    if (this.activeModal === 'trade') return `trade:${this.trade?.stage ?? 1}`;
    return this.activeModal;
  }

  private render(): void {
    const modalKey = this.getModalScrollKey();
    const sameView = this.lastRenderedModalKey === modalKey && this.activeModal !== 'none';
    const hadContent = this.container.childElementCount > 0;
    const prevUiSnap = sameView && hadContent ? captureUiPreservation(this.container) : null;
    if (this.lastRenderedModalKey && hadContent) {
      const prevScroll = prevUiSnap ? prevUiSnap.scroll : captureScrollState(this.container);
      if (prevScroll.entries.size > 0) {
        this.modalScrollMemory.set(this.lastRenderedModalKey, prevScroll);
      }
    }
    this.lastRenderedModalKey = this.activeModal === 'none' ? '' : modalKey;
    this.container.innerHTML = '';
    switch (this.activeModal) {
      case 'bank':
        if (this.bank) this.renderBank(this.bank);
        break;
      case 'trade':
        if (this.trade) this.renderTrade(this.trade);
        break;
      case 'ge':
        this.renderGe();
        break;
      case 'smithing':
        if (this.smithing) this.renderSmithing(this.smithing);
        break;
      case 'shop':
        if (this.shop) this.renderShop(this.shop);
        break;
      case 'tanning':
        if (this.tanning) this.renderTanning(this.tanning);
        break;
      case 'skill_guide':
        this.renderSkillGuide();
        break;
      case 'quest_journal':
        this.renderQuestJournal();
        break;
      case 'quest_complete':
        if (this.questCompleteBanner) this.renderQuestComplete(this.questCompleteBanner);
        break;
      case 'equip_stats':
        this.renderEquipmentStats();
        break;
      case 'kept_on_death':
        this.renderKeptOnDeath();
        break;
      case 'gravestone':
        if (this.gravestoneState) this.renderGravestone(this.gravestoneState);
        break;
      case 'death_office':
        if (this.deathOfficeState) this.renderDeathOffice(this.deathOfficeState);
        break;
      case 'price_checker':
        this.renderPriceChecker();
        break;
      case 'jewellery':
        if (this.jewelleryState) this.renderJewellery(this.jewelleryState);
        break;
      case 'clue_scroll':
        if (this.clueState) this.renderClueScroll(this.clueState);
        break;
      case 'canoe':
        if (this.canoeState) this.renderCanoe(this.canoeState);
        break;
      case 'stronghold_quiz':
        if (this.strongholdQuiz) this.renderStrongholdQuiz(this.strongholdQuiz);
        break;
      case 'stronghold_boots':
        this.renderStrongholdBoots();
        break;
      case 'report_abuse':
        this.renderReportAbuse();
        break;
      case 'none':
        break;
    }

    if (this.activeModal !== 'none') {
      if (prevUiSnap) {
        restoreUiPreservation(this.container, prevUiSnap);
      } else {
        const remembered = this.modalScrollMemory.get(modalKey);
        if (remembered) {
          restoreScrollState(this.container, remembered);
        }
      }
    }
  }

  private makeTitlebar(title: string, leftBadge?: string, extraRight?: HTMLElement): HTMLDivElement {
    const bar = document.createElement('div');
    bar.className = 'osrs-modal-titlebar';
    bar.style.minHeight = '28px';
    bar.style.height = 'auto';
    bar.style.gap = '6px';

    const left = document.createElement('div');
    left.style.display = 'flex';
    left.style.alignItems = 'center';
    left.style.gap = '8px';
    left.style.minWidth = '0';
    left.style.flex = '1';
    left.style.overflow = 'hidden';
    if (leftBadge) {
      const b = document.createElement('span');
      b.className = 'osrs-p11';
      b.style.color = '#E6D8B5';
      b.style.whiteSpace = 'nowrap';
      b.style.flexShrink = '0';
      b.textContent = leftBadge;
      left.appendChild(b);
    }
    const titleSpan = document.createElement('span');
    titleSpan.style.whiteSpace = 'nowrap';
    titleSpan.style.overflow = 'hidden';
    titleSpan.style.textOverflow = 'ellipsis';
    titleSpan.style.minWidth = '0';
    titleSpan.title = title;
    titleSpan.textContent = title;
    left.appendChild(titleSpan);

    const right = document.createElement('div');
    right.style.display = 'flex';
    right.style.alignItems = 'center';
    right.style.gap = '4px';
    right.style.flexShrink = '0';
    if (extraRight) right.appendChild(extraRight);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'osrs-close-x';
    closeBtn.title = t('settings.close');
    closeBtn.setAttribute('aria-label', t('settings.close'));
    closeBtn.style.display = 'inline-flex';
    closeBtn.style.alignItems = 'center';
    closeBtn.style.justifyContent = 'center';
    closeBtn.innerHTML = renderHudIcon('close', 11);
    closeBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.closeModal(true);
    });
    right.appendChild(closeBtn);

    bar.appendChild(left);
    bar.appendChild(right);
    return bar;
  }

  // =========================================================================
  // 1. 400-SLOT TABBED BANK MODAL (In-place Search, Placeholders, Worn Gear, Total Value!)
  // =========================================================================
  private renderBank(bank: BankTabState): void {
    const win = document.createElement('div');
    win.className = 'osrs-modal-window osrs-modal-surface osrs-bank-modal';

    // Compute approximate Bank Total Value
    let bankValueGp = 0;
    for (const st of bank.items) {
      if (st.qty <= 0) continue;
      const val = st.itemId === 'coins' ? 1 : (this.geGuidePrices[st.itemId] ?? Math.max(1, getItem(st.itemId)?.value ?? 1));
      bankValueGp += val * st.qty;
    }

    const isNarrow = typeof window !== 'undefined' && window.innerWidth <= 540;
    const isVeryNarrow = typeof window !== 'undefined' && window.innerWidth <= 430;

    const headerRight = document.createElement('div');
    headerRight.style.display = 'flex';
    headerRight.style.alignItems = 'center';
    headerRight.style.gap = '3px';
    headerRight.style.flexShrink = '0';

    const wornToggle = document.createElement('button');
    wornToggle.type = 'button';
    wornToggle.className = `osrs-stone-btn${this.bankShowWorn ? ' active' : ''}`;
    wornToggle.style.display = 'inline-flex';
    wornToggle.style.alignItems = 'center';
    wornToggle.style.gap = '3px';
    wornToggle.style.padding = isVeryNarrow ? '1px 4px' : '1px 5px';
    wornToggle.style.fontSize = isVeryNarrow ? '10px' : '';
    wornToggle.style.whiteSpace = 'nowrap';
    wornToggle.title = t('bank.wornTitle');
    wornToggle.innerHTML = `${renderHudIcon('equipStats', 11)}<span>${escapeHtml(t('bank.worn'))}</span>`;
    wornToggle.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.bankShowWorn = !this.bankShowWorn;
      this.render();
    });

    const searchToggle = document.createElement('button');
    searchToggle.type = 'button';
    searchToggle.className = `osrs-stone-btn${this.bankSearchOpen ? ' active' : ''}`;
    searchToggle.style.display = 'inline-flex';
    searchToggle.style.alignItems = 'center';
    searchToggle.style.gap = '3px';
    searchToggle.style.padding = isVeryNarrow ? '1px 4px' : '1px 5px';
    searchToggle.style.fontSize = isVeryNarrow ? '10px' : '';
    searchToggle.style.whiteSpace = 'nowrap';
    searchToggle.title = t('bank.searchBtn');
    searchToggle.innerHTML = `${renderHudIcon('search', 11)}<span>${escapeHtml(t('bank.searchBtn'))}</span>`;
    searchToggle.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.bankSearchOpen = !this.bankSearchOpen;
      if (!this.bankSearchOpen) this.bankSearchQuery = '';
      this.render();
    });

    headerRight.append(wornToggle, searchToggle);

    const bankHeading = isVeryNarrow ? t('bank.shortTitle') : t('bank.title');
    win.appendChild(
      this.makeTitlebar(
        `${bankHeading} (~${formatGp(bankValueGp)} gp)`,
        `${bank.items.length}/${bank.maxSlots || BANK_SIZE}`,
        headerRight
      )
    );

    // Tab bar (All + custom tabs + right-click Collapse tab!)
    const tabsBar = document.createElement('div');
    tabsBar.className = 'osrs-bank-tabs';
    tabsBar.style.maxWidth = '100%';
    tabsBar.style.boxSizing = 'border-box';
    tabsBar.style.overflowX = 'auto';

    const mkBankTab = (tabNum: number, labelHtml: string, title: string) => {
      const tb = document.createElement('div');
      tb.className = `osrs-bank-tab${bank.activeTab === tabNum ? ' active' : ''}`;
      tb.innerHTML = labelHtml;
      tb.title = title;
      tb.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        bank.activeTab = tabNum;
        this.render();
      });
      if (tabNum > 0) {
        tb.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          this.cb.onOpenContextMenu(e.clientX, e.clientY, [
            {
              verb: 'Collapse tab',
              targetName: t('bank.tabNum', { n: tabNum }),
              onSelect: () => {
                bank.items.forEach((it, idx) => {
                  if (it.tab === tabNum) {
                    this.cb.onSend({
                      t: 'bank_move',
                      fromIndex: idx,
                      toIndex: idx,
                      mode: 'insert',
                      targetTab: 0,
                    });
                  }
                });
                bank.activeTab = 0;
                this.render();
              },
            },
          ]);
        });
      }
      tb.addEventListener('dragover', (e) => {
        if (this.bankDragIndex !== null) e.preventDefault();
      });
      tb.addEventListener('drop', (e) => {
        e.preventDefault();
        if (this.bankDragIndex !== null) {
          this.cb.onSend({
            t: 'bank_move',
            fromIndex: this.bankDragIndex,
            toIndex: this.bankDragIndex,
            mode: bank.rearrangeMode,
            targetTab: tabNum,
          });
          this.bankDragIndex = null;
        }
      });
      return tb;
    };

    tabsBar.appendChild(mkBankTab(0, '∞', t('bank.allTab')));
    const maxTab = Math.max(bank.tabCount, ...bank.items.map((it) => it.tab));
    for (let tabIdx = 1; tabIdx <= Math.min(8, maxTab); tabIdx++) {
      const first = bank.items.find((it) => it.tab === tabIdx);
      const html = first
        ? `<img class="osrs-crisp" style="width:28px;height:24px" src="${spriteAtlas.getItemIconUrl(first.itemId, { qty: Math.max(1, first.qty) })}" />`
        : `${tabIdx}`;
      tabsBar.appendChild(mkBankTab(tabIdx, html, t('bank.tabTip', { n: tabIdx })));
    }
    if (maxTab < 8) {
      tabsBar.appendChild(mkBankTab(maxTab + 1, '+', t('bank.newTabTip')));
    }

    // Main scrollable grid (refreshed in-place by searchInput without losing focus!)
    const bodySplit = document.createElement('div');
    bodySplit.style.display = 'flex';
    bodySplit.style.flexDirection = isNarrow && this.bankShowWorn ? 'column' : 'row';
    bodySplit.style.flex = '1';
    bodySplit.style.minHeight = '0';
    bodySplit.style.minWidth = '0';
    bodySplit.style.overflow = 'hidden';

    const grid = document.createElement('div');
    grid.className = 'osrs-bank-grid osrs-scroll';
    grid.style.flex = '1';
    grid.style.minWidth = '0';
    grid.style.minHeight = '0';
    if (isNarrow) {
      grid.style.gridTemplateColumns = 'repeat(auto-fill, minmax(38px, 1fr))';
    }

    const populateBankGrid = (resetScroll = false) => {
      const prevGridTop = resetScroll ? 0 : grid.scrollTop;
      grid.innerHTML = '';
      const q = this.bankSearchQuery.trim().toLowerCase();
      let rendered = 0;

      bank.items.forEach((stack, realIdx) => {
        if (bank.activeTab > 0 && stack.tab !== bank.activeTab) return;
        const def = getItem(stack.itemId);
        const name = def?.name ?? stack.itemId;
        if (q && !name.toLowerCase().includes(q)) return;
        rendered++;

        const isPlaceholder = stack.qty <= 0;
        const cell = document.createElement('div');
        cell.className = `osrs-bank-cell${isPlaceholder ? ' placeholder' : ''}`;
        cell.title = isPlaceholder
          ? t('bank.placeholderTip', { item: name })
          : `${name} (${formatNumber(stack.qty)})`;
        cell.draggable = true;

        cell.addEventListener('dragstart', () => {
          this.bankDragIndex = realIdx;
        });
        cell.addEventListener('dragover', (e) => {
          if (this.bankDragIndex !== null) e.preventDefault();
        });
        cell.addEventListener('drop', (e) => {
          e.preventDefault();
          if (this.bankDragIndex !== null && this.bankDragIndex !== realIdx) {
            this.cb.onSend({
              t: 'bank_move',
              fromIndex: this.bankDragIndex,
              toIndex: realIdx,
              mode: bank.rearrangeMode,
            });
          }
          this.bankDragIndex = null;
        });

        const img = document.createElement('img');
        img.className = 'osrs-item-icon osrs-crisp';
        img.src = spriteAtlas.getItemIconUrl(stack.itemId, { qty: Math.max(1, stack.qty) });
        if (isPlaceholder) img.style.opacity = '0.38';
        cell.appendChild(img);

        if (!isPlaceholder) {
          const qtyBadge = formatOsrsStack(stack.qty, true);
          if (qtyBadge) {
            const span = document.createElement('span');
            span.className = 'osrs-stack-qty';
            span.style.color = qtyBadge.color;
            span.textContent = qtyBadge.text;
            cell.appendChild(span);
          }
        }

        cell.addEventListener('click', () => {
          this.cb.onSfx?.('ui_click');
          if (isPlaceholder) {
            this.cb.onSend({ t: 'bank_withdraw', bankIndex: realIdx, qty: 0, asNote: false });
            return;
          }
          const qty: number | 'all' =
            bank.defaultQty === 'X' ? bank.customX : bank.defaultQty;
          this.cb.onSend({
            t: 'bank_withdraw',
            bankIndex: realIdx,
            qty,
            asNote: bank.withdrawAsNote,
          });
        });

        cell.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          if (isPlaceholder) {
            this.cb.onOpenContextMenu(e.clientX, e.clientY, [
              {
                verb: 'Release',
                targetName: `${name} (${t('bank.placeholderShort')})`,
                targetKind: 'item',
                onSelect: () => this.cb.onSend({ t: 'bank_withdraw', bankIndex: realIdx, qty: 0, asNote: false }),
              },
            ]);
            return;
          }
          const opts: ContextMenuOption[] = [
            { verb: 'Withdraw-1', targetName: name, targetKind: 'item', onSelect: () => this.cb.onSend({ t: 'bank_withdraw', bankIndex: realIdx, qty: 1, asNote: bank.withdrawAsNote }) },
            { verb: 'Withdraw-5', targetName: name, targetKind: 'item', onSelect: () => this.cb.onSend({ t: 'bank_withdraw', bankIndex: realIdx, qty: 5, asNote: bank.withdrawAsNote }) },
            { verb: 'Withdraw-10', targetName: name, targetKind: 'item', onSelect: () => this.cb.onSend({ t: 'bank_withdraw', bankIndex: realIdx, qty: 10, asNote: bank.withdrawAsNote }) },
            { verb: `Withdraw-${bank.customX}`, targetName: name, targetKind: 'item', onSelect: () => this.cb.onSend({ t: 'bank_withdraw', bankIndex: realIdx, qty: bank.customX, asNote: bank.withdrawAsNote }) },
            {
              verb: 'Withdraw-X',
              targetName: name,
              targetKind: 'item',
              onSelect: () => {
                this.cb.onRequestChatPrompt?.({
                  title: t('bank.withdrawPrompt', { item: name }),
                  resolveTitle: () => t('bank.withdrawPrompt', { item: name }),
                  numeric: true,
                  defaultValue: `${bank.customX}`,
                  onSubmit: (val) => {
                    const n = Math.max(1, Number(val) || 1);
                    this.cb.onSend({ t: 'bank_settings', customX: n });
                    this.cb.onSend({ t: 'bank_withdraw', bankIndex: realIdx, qty: n, asNote: bank.withdrawAsNote });
                  },
                });
              },
            },
            { verb: 'Withdraw-All', targetName: name, targetKind: 'item', onSelect: () => this.cb.onSend({ t: 'bank_withdraw', bankIndex: realIdx, qty: 'all', asNote: bank.withdrawAsNote }) },
            { verb: 'Withdraw-All-but-1', targetName: name, targetKind: 'item', onSelect: () => this.cb.onSend({ t: 'bank_withdraw', bankIndex: realIdx, qty: Math.max(0, stack.qty - 1), asNote: bank.withdrawAsNote }) },
            {
              verb: 'Examine',
              targetName: name,
              targetKind: 'item',
              onSelect: () => {
                this.cb.onLocalChat(def?.examine ?? t('common.itsItem', { item: name }));
                this.cb.onExamineItem?.(stack.itemId, stack.qty);
              },
            },
          ];
          this.cb.onOpenContextMenu(e.clientX, e.clientY, opts);
        });

        grid.appendChild(cell);
      });

      if (bank.items.length === 0) {
        grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:#C9B992;margin-top:52px;padding:0 12px" class="osrs-p12 osrs-shadow">${escapeHtml(t('bank.empty'))}</div>`;
      } else if (rendered === 0) {
        grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:#C9B992;margin-top:52px;padding:0 12px" class="osrs-p12 osrs-shadow">${escapeHtml(t('bank.noMatch', { q: this.bankSearchQuery }))}</div>`;
      }
      if (prevGridTop > 0) {
        grid.scrollTop = Math.min(
          prevGridTop,
          Math.max(0, grid.scrollHeight - grid.clientHeight)
        );
      }
    };

    if (this.bankSearchOpen) {
      const searchInput = document.createElement('input');
      searchInput.className = 'osrs-input';
      searchInput.style.marginLeft = 'auto';
      searchInput.style.width = '128px';
      searchInput.style.height = '24px';
      searchInput.style.marginBottom = '4px';
      searchInput.placeholder = t('bank.search');
      searchInput.value = this.bankSearchQuery;
      searchInput.addEventListener('input', () => {
        this.bankSearchQuery = searchInput.value;
        populateBankGrid(true); // In-place refresh — ZERO focus loss!
      });
      tabsBar.appendChild(searchInput);
      queueMicrotask(() => {
        searchInput.focus({ preventScroll: true });
        searchInput.setSelectionRange(searchInput.value.length, searchInput.value.length);
      });
    }
    win.appendChild(tabsBar);

    populateBankGrid();
    bodySplit.appendChild(grid);

    // Optional Worn Equipment Drawer inside Bank!
    if (this.bankShowWorn) {
      const wornPane = document.createElement('div');
      wornPane.className = 'osrs-bank-worn-pane';
      if (isNarrow) {
        wornPane.style.width = '100%';
        wornPane.style.maxHeight = '108px';
        wornPane.style.overflowY = 'auto';
        wornPane.style.borderLeft = 'none';
        wornPane.style.borderTop = '1px solid #14110d';
        wornPane.style.padding = '4px 6px';
        wornPane.style.boxSizing = 'border-box';
        wornPane.style.flexShrink = '0';
      }
      wornPane.innerHTML = `<div class="osrs-p11 osrs-shadow" style="color:#FF981F;text-align:center;font-weight:700;margin-bottom:4px">${escapeHtml(t('bank.wornGear'))}</div>`;
      const miniPaper = document.createElement('div');
      miniPaper.className = 'osrs-equip-paperdoll compact';
      if (isNarrow) {
        miniPaper.style.display = 'grid';
        miniPaper.style.gridTemplateColumns = 'repeat(auto-fill, minmax(34px, 1fr))';
        miniPaper.style.gap = '3px';
        miniPaper.style.width = '100%';
      }
      const layout: (EquipmentSlot | null)[] = isNarrow
        ? ['head', 'cape', 'neck', 'ammo', 'weapon', 'body', 'shield', 'legs', 'hands', 'feet', 'ring']
        : [
            null, 'head', null,
            'cape', 'neck', 'ammo',
            'weapon', 'body', 'shield',
            null, 'legs', null,
            'hands', 'feet', 'ring',
          ];
      for (const slot of layout) {
        if (!slot) {
          miniPaper.appendChild(document.createElement('div'));
          continue;
        }
        const b = document.createElement('div');
        b.className = 'osrs-equip-slot compact';
        const st = this.equipmentSnapshot[slot];
        if (st) {
          const img = document.createElement('img');
          img.className = 'osrs-item-icon osrs-crisp';
          img.src = spriteAtlas.getItemIconUrl(st.itemId, { qty: st.qty });
          b.title = t('equip.removeTip', { item: getItem(st.itemId)?.name ?? st.itemId });
          b.appendChild(img);
          b.addEventListener('click', () => {
            this.cb.onSfx?.('ui_click');
            this.cb.onSend({ t: 'equip_remove', equipSlot: slot });
          });
        } else {
          const sil = document.createElement('img');
          sil.className = 'osrs-equip-silhouette osrs-crisp';
          sil.src = spriteAtlas.getUiIconUrl(`equip_slot_${slot}`);
          b.appendChild(sil);
        }
        miniPaper.appendChild(b);
      }
      wornPane.appendChild(miniPaper);
      bodySplit.appendChild(wornPane);
    }

    win.appendChild(bodySplit);

    // Bottom Toolbar (Rearrange | Withdraw As | Quantity | Placeholders | Deposit)
    const bar = document.createElement('div');
    bar.className = 'osrs-bank-toolbar';
    bar.style.flexWrap = 'wrap';
    bar.style.height = 'auto';
    bar.style.minHeight = '44px';
    bar.style.boxSizing = 'border-box';
    bar.style.maxWidth = '100%';
    bar.style.overflow = 'hidden';
    bar.style.gap = '4px 5px';
    bar.style.padding = '4px 6px';

    const mkGroup = (label: string, btns: HTMLButtonElement[]) => {
      const g = document.createElement('div');
      g.className = 'osrs-toolbar-group';
      g.style.minWidth = '0';
      const l = document.createElement('div');
      l.className = 'osrs-toolbar-group-label';
      l.textContent = label;
      const row = document.createElement('div');
      row.className = 'osrs-toolbar-btns';
      for (const b of btns) row.appendChild(b);
      g.appendChild(l);
      g.appendChild(row);
      return g;
    };

    const mkBtn = (text: string, active: boolean, onClick: () => void, title?: string) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `osrs-stone-btn${active ? ' active' : ''}`;
      b.style.padding = '2px 4px';
      b.style.fontSize = '10px';
      b.style.whiteSpace = 'nowrap';
      b.textContent = text;
      if (title) b.title = title;
      b.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        onClick();
      });
      return b;
    };

    bar.appendChild(
      mkGroup(t('bank.rearrange'), [
        mkBtn(t('bank.swap'), bank.rearrangeMode === 'swap', () => this.cb.onSend({ t: 'bank_settings', rearrangeMode: 'swap' })),
        mkBtn(t('bank.insert'), bank.rearrangeMode === 'insert', () => this.cb.onSend({ t: 'bank_settings', rearrangeMode: 'insert' })),
      ])
    );

    bar.appendChild(
      mkGroup(t('bank.withdraw'), [
        mkBtn(t('bank.withdrawItem'), !bank.withdrawAsNote, () => this.cb.onSend({ t: 'bank_settings', withdrawAsNote: false })),
        mkBtn(t('bank.withdrawNote'), bank.withdrawAsNote, () => this.cb.onSend({ t: 'bank_settings', withdrawAsNote: true })),
      ])
    );

    bar.appendChild(
      mkGroup(t('ge.quantity'), [
        mkBtn('1', bank.defaultQty === 1, () => this.cb.onSend({ t: 'bank_settings', defaultQty: 1 })),
        mkBtn('5', bank.defaultQty === 5, () => this.cb.onSend({ t: 'bank_settings', defaultQty: 5 })),
        mkBtn('10', bank.defaultQty === 10, () => this.cb.onSend({ t: 'bank_settings', defaultQty: 10 })),
        mkBtn(`X(${bank.customX})`, bank.defaultQty === 'X', () => {
          this.cb.onRequestChatPrompt?.({
            title: t('bank.enterXPrompt'),
            resolveTitle: () => t('bank.enterXPrompt'),
            numeric: true,
            defaultValue: `${bank.customX}`,
            onSubmit: (val) => {
              const parsed = Math.max(1, Number(val) || bank.customX);
              this.cb.onSend({ t: 'bank_settings', defaultQty: 'X', customX: parsed });
            },
          });
        }),
        mkBtn(t('makex.all'), bank.defaultQty === 'all', () => this.cb.onSend({ t: 'bank_settings', defaultQty: 'all' })),
      ])
    );

    const phBtn = mkBtn(
      '',
      this.bankPlaceholdersOn,
      () => {
        this.bankPlaceholdersOn = !this.bankPlaceholdersOn;
        this.cb.onSend({ t: 'bank_toggle_placeholders', enabled: this.bankPlaceholdersOn });
        this.cb.onSend({ t: 'bank_settings', placeholders: this.bankPlaceholdersOn });
        this.render();
      },
      t('bank.placeholders')
    );
    phBtn.style.display = 'inline-flex';
    phBtn.style.alignItems = 'center';
    phBtn.style.justifyContent = 'center';
    phBtn.innerHTML = renderHudIcon(this.bankPlaceholdersOn ? 'lock' : 'unlock', 12);

    bar.appendChild(
      mkGroup(t('bank.depositGroup'), [
        phBtn,
        mkBtn(t('bank.btnInv'), false, () => this.cb.onSend({ t: 'bank_deposit_inventory' }), t('bank.depositInv')),
        mkBtn(t('bank.btnEquip'), false, () => this.cb.onSend({ t: 'bank_deposit_equipment' }), t('bank.depositGear')),
      ])
    );

    win.appendChild(bar);
    this.container.appendChild(win);
  }

  // =========================================================================
  // 2. 2-SCREEN ANTI-SCAM PLAYER TRADE WINDOW (492 x 324)
  // =========================================================================
  private renderTrade(trade: TradeScreenState): void {
    const win = document.createElement('div');
    win.className = 'osrs-modal-window osrs-modal-surface osrs-trade-modal';
    win.appendChild(
      this.makeTitlebar(
        trade.stage === 1
          ? t('trade.title', { name: trade.partnerName })
          : `${t('trade.confirmTitle')}: ${trade.partnerName}`
      )
    );

    if (trade.stage === 1) {
      const cols = document.createElement('div');
      cols.className = 'osrs-trade-columns';

      const buildOfferCol = (
        title: string,
        items: ItemStack[],
        valueGp: number,
        removable: boolean,
        modifiedSlots: number[]
      ) => {
        const col = document.createElement('div');
        col.style.display = 'flex';
        col.style.flexDirection = 'column';
        col.style.gap = '4px';
        col.style.minHeight = '0';

        const titleEl = document.createElement('div');
        titleEl.className = 'osrs-p11 osrs-shadow';
        titleEl.style.textAlign = 'center';
        titleEl.style.color = '#FFFF00';
        titleEl.style.fontWeight = '700';
        titleEl.textContent = title;
        const valEl = document.createElement('div');
        valEl.className = 'osrs-p11 osrs-shadow';
        valEl.style.textAlign = 'center';
        valEl.style.color = '#E6D8B5';
        valEl.textContent = t('trade.valueGp', { gp: formatGp(valueGp) });
        col.append(titleEl, valEl);

        const grid = document.createElement('div');
        grid.className = 'osrs-trade-grid osrs-scroll';

        items.forEach((stack, idx) => {
          const def = getItem(stack.itemId);
          const name = def?.name ?? stack.itemId;
          const isModSlot = modifiedSlots.includes(idx);
          const cell = document.createElement('div');
          cell.className = `osrs-trade-slot${isModSlot ? ' modified' : ''}`;
          cell.title = removable ? t('trade.clickRemove', { item: name }) : name;

          const img = document.createElement('img');
          img.className = 'osrs-item-icon osrs-crisp';
          img.src = spriteAtlas.getItemIconUrl(stack.itemId, { qty: stack.qty, noted: !!stack.noted });
          cell.appendChild(img);

          if (isModSlot) {
            const bang = document.createElement('span');
            bang.className = 'osrs-trade-bang';
            bang.textContent = '!';
            cell.appendChild(bang);
          }

          const badge = formatOsrsStack(stack.qty, !!(def?.stackable || stack.noted));
          if (badge) {
            const sp = document.createElement('span');
            sp.className = 'osrs-stack-qty';
            sp.style.color = badge.color;
            sp.textContent = badge.text;
            cell.appendChild(sp);
          }

          if (removable) {
            cell.addEventListener('click', () => {
              this.cb.onSfx?.('ui_click');
              this.cb.onSend({ t: 'trade_remove', offerIndex: idx, qty: 1 });
            });
            cell.addEventListener('contextmenu', (e) => {
              e.preventDefault();
              this.cb.onOpenContextMenu(e.clientX, e.clientY, [
                { verb: 'Remove-1', targetName: name, targetKind: 'item', onSelect: () => this.cb.onSend({ t: 'trade_remove', offerIndex: idx, qty: 1 }) },
                { verb: 'Remove-5', targetName: name, targetKind: 'item', onSelect: () => this.cb.onSend({ t: 'trade_remove', offerIndex: idx, qty: 5 }) },
                { verb: 'Remove-10', targetName: name, targetKind: 'item', onSelect: () => this.cb.onSend({ t: 'trade_remove', offerIndex: idx, qty: 10 }) },
                {
                  verb: 'Remove-X',
                  targetName: name,
                  targetKind: 'item',
                  onSelect: () => {
                    this.cb.onRequestChatPrompt?.({
                      title: t('trade.removePrompt', { item: name }),
                      resolveTitle: () => t('trade.removePrompt', { item: name }),
                      numeric: true,
                      defaultValue: '10',
                      onSubmit: (v) => this.cb.onSend({ t: 'trade_remove', offerIndex: idx, qty: Math.max(1, Number(v) || 1) }),
                    });
                  },
                },
                { verb: 'Remove-All', targetName: name, targetKind: 'item', onSelect: () => this.cb.onSend({ t: 'trade_remove', offerIndex: idx, qty: 'all' }) },
              ]);
            });
          }

          grid.appendChild(cell);
        });

        col.appendChild(grid);
        return col;
      };

      cols.appendChild(buildOfferCol(t('trade.yourOffer'), trade.myOffer, trade.myValueGp, true, []));

      // Center Controls & Anti-Scam Warning
      const mid = document.createElement('div');
      mid.style.display = 'flex';
      mid.style.flexDirection = 'column';
      mid.style.alignItems = 'center';
      mid.style.justifyContent = 'center';
      mid.style.gap = '7px';
      mid.style.textAlign = 'center';

      const freeLbl = document.createElement('div');
      freeLbl.className = 'osrs-p11 osrs-shadow';
      freeLbl.style.color = '#C9B992';
      freeLbl.textContent = t('trade.freeSlots', { name: trade.partnerName, slots: trade.partnerFreeSlots });
      mid.appendChild(freeLbl);

      const deltaGp = trade.partnerValueGp - trade.myValueGp;
      const deltaEl = document.createElement('div');
      deltaEl.className = 'osrs-p11 osrs-shadow';
      deltaEl.style.fontWeight = '700';
      deltaEl.style.color = deltaGp > 0 ? '#00FF00' : deltaGp < 0 ? '#FF5050' : '#E6D8B5';
      deltaEl.textContent =
        deltaGp === 0
          ? t('trade.wealthEven')
          : t('trade.wealthNet', { sign: deltaGp > 0 ? '+' : '-', gp: formatGp(Math.abs(deltaGp)) });
      mid.appendChild(deltaEl);

      if (trade.modifiedWarning || trade.modifiedLockTicks > 0) {
        const warn = document.createElement('div');
        warn.className = 'osrs-b12 osrs-shadow';
        warn.style.color = '#FF2828';
        warn.textContent =
          trade.modifiedLockTicks > 0
            ? `${t('trade.warningChanged')} (${Math.ceil(trade.modifiedLockTicks * 0.6)}s)`
            : t('trade.warningChanged');
        mid.appendChild(warn);
      }

      const acceptBtn = document.createElement('button');
      acceptBtn.type = 'button';
      acceptBtn.className = 'osrs-stone-btn green';
      acceptBtn.style.width = '92px';
      acceptBtn.style.height = '28px';
      acceptBtn.textContent = t('trade.accept');
      acceptBtn.disabled = trade.modifiedLockTicks > 0 || trade.myAccepted;
      acceptBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.cb.onSend({ t: 'trade_accept' });
      });
      mid.appendChild(acceptBtn);

      const declineBtn = document.createElement('button');
      declineBtn.type = 'button';
      declineBtn.className = 'osrs-stone-btn red';
      declineBtn.style.width = '92px';
      declineBtn.style.height = '28px';
      declineBtn.textContent = t('trade.decline');
      declineBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.cb.onSend({ t: 'trade_decline' });
      });
      mid.appendChild(declineBtn);

      const status = document.createElement('div');
      status.className = 'osrs-p11 osrs-shadow';
      status.style.color = '#FFFF00';
      status.textContent = trade.myAccepted
        ? t('trade.waitingOther')
        : trade.partnerAccepted
          ? t('trade.otherAccepted')
          : t('trade.clickToOffer');
      mid.appendChild(status);

      cols.appendChild(mid);
      cols.appendChild(
        buildOfferCol(
          `${trade.partnerName} (${t('trade.theirOffer')})`,
          trade.partnerOffer,
          trade.partnerValueGp,
          false,
          trade.modifiedSlots
        )
      );

      win.appendChild(cols);
    } else {
      // SCREEN 2: Read-Only Anti-Scam Confirmation Ledger
      const body = document.createElement('div');
      body.style.flex = '1';
      body.style.display = 'flex';
      body.style.flexDirection = 'column';
      body.style.padding = '8px 10px';
      body.style.gap = '8px';

      const split = document.createElement('div');
      split.style.flex = '1';
      split.style.display = 'grid';
      split.style.gridTemplateColumns = '1fr 1fr';
      split.style.gap = '10px';
      split.style.overflow = 'hidden';

      const mkLedger = (heading: string, list: ItemStack[], valGp: number) => {
        const box = document.createElement('div');
        box.style.background = '#332b22';
        box.style.border = '1px solid #14110d';
        box.style.padding = '6px';
        box.style.display = 'flex';
        box.style.flexDirection = 'column';
        box.style.overflow = 'hidden';

        const h = document.createElement('div');
        h.className = 'osrs-b12 osrs-shadow';
        h.style.color = '#FF981F';
        h.style.textAlign = 'center';
        h.style.marginBottom = '4px';
        h.textContent = `${heading} (${formatGp(valGp)} gp)`;
        box.appendChild(h);

        const ul = document.createElement('div');
        ul.className = 'osrs-scroll osrs-p11 osrs-shadow';
        ul.style.flex = '1';
        ul.style.color = '#FFFFFF';
        if (list.length === 0) {
          ul.innerHTML = `<div style="color:#C9B992;text-align:center;margin-top:14px">${escapeHtml(t('trade.nothing'))}</div>`;
        } else {
          for (const st of list) {
            const nm = getItem(st.itemId)?.name ?? st.itemId;
            const line = document.createElement('div');
            line.textContent = `${nm}${st.noted ? ` (${t('bank.withdrawNote')})` : ''} x ${formatNumber(st.qty)}`;
            ul.appendChild(line);
          }
        }
        box.appendChild(ul);
        return box;
      };

      split.appendChild(mkLedger(t('trade.aboutToGive'), trade.myOffer, trade.myValueGp));
      split.appendChild(mkLedger(t('trade.willReceive'), trade.partnerOffer, trade.partnerValueGp));
      body.appendChild(split);

      const warn = document.createElement('div');
      warn.className = 'osrs-b12 osrs-shadow';
      warn.style.color = '#FFFF00';
      warn.style.textAlign = 'center';
      warn.textContent =
        trade.myAccepted
          ? t('trade.waitingConfirm')
          : trade.partnerAccepted
            ? t('trade.otherAcceptedConfirm')
            : t('trade.confirmPrompt');
      body.appendChild(warn);

      const btns = document.createElement('div');
      btns.style.display = 'flex';
      btns.style.justifyContent = 'center';
      btns.style.gap = '18px';

      const acc = document.createElement('button');
      acc.type = 'button';
      acc.className = 'osrs-stone-btn green';
      acc.style.width = '112px';
      acc.style.height = '28px';
      acc.textContent = t('trade.accept');
      acc.disabled = trade.myAccepted;
      acc.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.cb.onSend({ t: 'trade_accept' });
      });

      const dec = document.createElement('button');
      dec.type = 'button';
      dec.className = 'osrs-stone-btn red';
      dec.style.width = '112px';
      dec.style.height = '28px';
      dec.textContent = t('trade.decline');
      dec.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.cb.onSend({ t: 'trade_decline' });
      });

      btns.appendChild(acc);
      btns.appendChild(dec);
      body.appendChild(btns);
      win.appendChild(body);
    }

    this.container.appendChild(win);
  }

  // =========================================================================
  // 3. GRAND EXCHANGE WINDOW (History + Collect All + Non-Flickering Search + Fine-Tune!)
  // =========================================================================
  private populateGeAutocomplete(
    drop: HTMLDivElement,
    v: Extract<typeof this.geView, { mode: 'setup' }>
  ): void {
    drop.innerHTML = '';
    const q = v.search.trim().toLowerCase();
    if (q.length === 0 || (v.itemId && (getItem(v.itemId)?.name.toLowerCase() ?? '') === q)) {
      drop.style.display = 'none';
      return;
    }
    const matches: GeSearchEntry[] =
      this.geSearchResults.length > 0
        ? this.geSearchResults
        : ALL_ITEMS.filter(
            (it) => it.tradeable && it.id !== 'coins' && it.name.toLowerCase().includes(q)
          )
            .slice(0, 6)
            .map((it) => ({
              itemId: it.id,
              name: it.name,
              guidePrice: this.geGuidePrices[it.id] ?? Math.max(1, it.value),
            }));
    if (matches.length === 0) {
      drop.style.display = 'none';
      return;
    }
    drop.style.display = 'block';
    for (const m of matches.slice(0, 6)) {
      const r = document.createElement('div');
      r.className = 'osrs-list-row';
      r.innerHTML = `
        <span style="display:flex;align-items:center;gap:5px;color:#FFFFFF">
          <img class="osrs-crisp" style="width:20px;height:18px" src="${escapeHtml(spriteAtlas.getItemIconUrl(m.itemId))}" />
          ${escapeHtml(m.name)}
        </span>
        <span style="color:#FFFF00">${formatGp(m.guidePrice)} gp</span>
      `;
      r.addEventListener('click', () => {
        v.itemId = m.itemId;
        v.search = m.name;
        v.price = Math.max(1, m.guidePrice);
        this.render();
      });
      drop.appendChild(r);
    }
  }

  private renderGe(): void {
    const win = document.createElement('div');
    win.className = 'osrs-modal-window osrs-modal-surface osrs-ge-modal';

    const extraRight = document.createElement('div');
    extraRight.style.display = 'flex';
    extraRight.style.alignItems = 'center';
    extraRight.style.gap = '4px';

    const localizeGeStatus = (status: string): string => {
      if (status === 'COMPLETED') return t('ge.statusCompleted');
      if (status === 'CANCELLED') return t('ge.statusCancelled');
      if (status === 'ACTIVE') return t('ge.statusActive');
      return status;
    };

    if (this.geView.mode !== 'overview') {
      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'osrs-stone-btn';
      backBtn.style.display = 'inline-flex';
      backBtn.style.alignItems = 'center';
      backBtn.style.gap = '3px';
      backBtn.innerHTML = `${renderHudIcon('chevronLeft', 11)}<span>${escapeHtml(t('login.back'))}</span>`;
      backBtn.addEventListener('click', () => {
        this.geView = { mode: 'overview' };
        this.render();
      });
      extraRight.appendChild(backBtn);
    } else {
      const histBtn = document.createElement('button');
      histBtn.type = 'button';
      histBtn.className = 'osrs-stone-btn';
      histBtn.style.display = 'inline-flex';
      histBtn.style.alignItems = 'center';
      histBtn.style.gap = '3px';
      histBtn.innerHTML = `${renderHudIcon('clock', 11)}<span>${escapeHtml(t('ge.history'))}</span>`;
      histBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.geView = { mode: 'history' };
        this.render();
      });

      const collectAll = document.createElement('button');
      collectAll.type = 'button';
      collectAll.className = 'osrs-stone-btn green';
      collectAll.textContent = t('ge.collect');
      collectAll.title = t('ge.collectAllTip');
      collectAll.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.cb.onSend({ t: 'ge_collect_all', toBank: false });
      });
      extraRight.append(histBtn, collectAll);
    }

    win.appendChild(
      this.makeTitlebar(
        t('ge.title'),
        t('ge.slotsCount', { count: Math.max(6, this.geSlots.length) }),
        extraRight
      )
    );

    if (this.geView.mode === 'history') {
      const body = document.createElement('div');
      body.className = 'osrs-scroll';
      body.style.flex = '1';
      body.style.padding = '8px 12px';
      if (this.geHistory.length === 0) {
        body.innerHTML = `<div class="osrs-p12 osrs-shadow" style="text-align:center;color:#C9B992;margin-top:68px">${escapeHtml(t('ge.historyEmpty'))}</div>`;
      } else {
        for (const h of this.geHistory) {
          const def = getItem(h.itemId);
          const row = document.createElement('div');
          row.className = 'osrs-list-row';
          row.style.padding = '4px 6px';
          row.innerHTML = `
            <span style="display:flex;align-items:center;gap:6px">
              <strong style="color:${h.side === 'BUY' ? '#66FF66' : '#FF981F'}">${escapeHtml(h.side === 'BUY' ? t('ge.bought') : t('ge.sold'))}</strong>
              <img class="osrs-crisp" style="width:22px;height:20px" src="${escapeHtml(spriteAtlas.getItemIconUrl(h.itemId, { qty: h.qty }))}" />
              <span style="color:#FFFFFF">${formatNumber(h.qty)} × ${escapeHtml(def?.name ?? h.itemId)}</span>
            </span>
            <span style="color:#FFFF00">${formatGp(h.qty * h.priceEach)} gp</span>
          `;
          body.appendChild(row);
        }
      }
      win.appendChild(body);
      this.container.appendChild(win);
      return;
    }

    if (this.geView.mode === 'overview') {
      const isCompactGe = typeof window !== 'undefined' && window.innerWidth <= 430;
      const grid = document.createElement('div');
      grid.className = 'osrs-ge-grid';
      if (isCompactGe) {
        grid.style.gridTemplateColumns = 'repeat(2, minmax(0, 1fr))';
      }

      for (let i = 0; i < 6; i++) {
        const st = this.geSlots.find((s) => s.slot === i) ?? {
          slot: i,
          side: 'BUY' as GeOfferSide,
          status: 'EMPTY' as const,
          itemId: '',
          qtyTotal: 0,
          qtyFilled: 0,
          limitPrice: 0,
          coinsEscrowed: 0,
          collectItemId: null,
          collectItemQty: 0,
          collectCoins: 0,
        };

        const card = document.createElement('div');
        card.className = `osrs-ge-card${st.status !== 'EMPTY' ? ' clickable' : ''}`;
        card.style.minWidth = '0';

        if (st.status === 'EMPTY') {
          card.innerHTML = `<div class="osrs-p11 osrs-shadow" style="text-align:center;color:#C9B992">${escapeHtml(t('ge.emptySlot'))} ${i + 1}</div>`;
          const btnRow = document.createElement('div');
          btnRow.style.display = 'grid';
          btnRow.style.gridTemplateColumns = 'minmax(0, 1fr) minmax(0, 1fr)';
          btnRow.style.gap = isCompactGe ? '4px' : '6px';
          btnRow.style.margin = 'auto 0';

          const buyBtn = document.createElement('button');
          buyBtn.type = 'button';
          buyBtn.className = 'osrs-stone-btn green';
          buyBtn.style.height = '44px';
          buyBtn.style.padding = '3px 4px';
          buyBtn.style.fontSize = '10px';
          buyBtn.style.minWidth = '0';
          buyBtn.textContent = t('ge.buy');
          buyBtn.addEventListener('click', () => {
            this.cb.onSfx?.('ui_click');
            this.geView = { mode: 'setup', slot: i, side: 'BUY', itemId: 'bronze_sword', qty: 1, price: this.geGuidePrices['bronze_sword'] ?? 26, search: '' };
            this.render();
          });

          const sellBtn = document.createElement('button');
          sellBtn.type = 'button';
          sellBtn.className = 'osrs-stone-btn';
          sellBtn.style.height = '44px';
          sellBtn.style.padding = '3px 4px';
          sellBtn.style.fontSize = '10px';
          sellBtn.style.minWidth = '0';
          sellBtn.textContent = t('ge.sell');
          sellBtn.addEventListener('click', () => {
            this.cb.onSfx?.('ui_click');
            this.geView = { mode: 'setup', slot: i, side: 'SELL', itemId: '', qty: 1, price: 1, search: '' };
            this.render();
          });

          btnRow.appendChild(buyBtn);
          btnRow.appendChild(sellBtn);
          card.appendChild(btnRow);
        } else {
          const def = getItem(st.itemId);
          const pct = st.qtyTotal > 0 ? Math.min(100, Math.round((st.qtyFilled / st.qtyTotal) * 100)) : 0;
          const barCol =
            st.status === 'COMPLETED'
              ? '#24A824'
              : st.status === 'CANCELLED'
                ? '#B82424'
                : '#C8A820';

          card.innerHTML = `
            <div style="display:flex;justify-content:space-between;font-size:10px" class="osrs-shadow">
              <strong style="color:${st.side === 'BUY' ? '#66FF66' : '#FF981F'}">${escapeHtml((st.side === 'BUY' ? t('ge.buy') : t('ge.sell')).toUpperCase())}</strong>
              <span style="color:#E6D8B5">${st.qtyFilled}/${st.qtyTotal}</span>
            </div>
            <div style="display:flex;align-items:center;gap:5px">
              <img class="osrs-item-icon osrs-crisp" src="${escapeHtml(spriteAtlas.getItemIconUrl(st.itemId, { qty: st.qtyTotal }))}" />
              <div style="min-width:0;overflow:hidden">
                <div class="osrs-p11 osrs-shadow" style="color:#FFFFFF;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(def?.name ?? st.itemId)}</div>
                <div class="osrs-p11 osrs-shadow" style="color:#FFFF00">${escapeHtml(t('ge.gpEach', { price: formatGp(st.limitPrice) }))}</div>
              </div>
            </div>
            <div class="osrs-progress-bar" style="height:10px;margin:2px 0">
              <div style="height:100%;width:${pct}%;background:${barCol}"></div>
            </div>
            <div class="osrs-p11 osrs-shadow" style="text-align:center;color:${st.collectCoins > 0 || st.collectItemQty > 0 ? '#00FF00' : '#C9B992'}">
              ${escapeHtml(st.collectCoins > 0 || st.collectItemQty > 0 ? t('ge.itemsReady') : localizeGeStatus(st.status))}
            </div>
          `;
          card.addEventListener('click', () => {
            this.cb.onSfx?.('ui_click');
            this.geView = { mode: 'detail', slot: i };
            this.render();
          });
        }
        grid.appendChild(card);
      }

      win.appendChild(grid);
    } else if (this.geView.mode === 'setup') {
      const v = this.geView;
      const body = document.createElement('div');
      body.style.flex = '1';
      body.style.padding = '8px 12px';
      body.style.display = 'flex';
      body.style.flexDirection = 'column';
      body.style.gap = '6px';

      const topRow = document.createElement('div');
      topRow.style.display = 'flex';
      topRow.style.gap = '8px';
      topRow.style.alignItems = 'center';

      const sideBadge = document.createElement('span');
      sideBadge.className = 'osrs-b12 osrs-shadow';
      sideBadge.style.color = v.side === 'BUY' ? '#00FF00' : '#FF981F';
      sideBadge.textContent = v.side === 'BUY' ? t('ge.buyOffer') : t('ge.sellOffer');
      topRow.appendChild(sideBadge);

      const drop = document.createElement('div');
      drop.className = 'osrs-ge-search-drop osrs-scroll';
      drop.style.background = '#2b241c';
      drop.style.border = '1px solid #0e0c09';
      drop.style.maxHeight = '76px';
      drop.style.display = 'none';

      const searchInput = document.createElement('input');
      searchInput.className = 'osrs-input';
      searchInput.style.flex = '1';
      searchInput.placeholder = t('ge.searchPlaceholder');
      searchInput.value = v.search;
      searchInput.addEventListener('input', () => {
        v.search = searchInput.value;
        if (v.search.trim().length >= 2) {
          this.cb.onSend({ t: 'ge_search', query: v.search.trim() });
        }
        this.populateGeAutocomplete(drop, v); // In-place dropdown refresh — ZERO focus loss!
      });
      topRow.appendChild(searchInput);
      body.appendChild(topRow);

      this.populateGeAutocomplete(drop, v);
      body.appendChild(drop);

      const def = v.itemId ? getItem(v.itemId) : undefined;
      const guidePrice = v.itemId ? this.geGuidePrices[v.itemId] ?? Math.max(1, def?.value ?? 1) : 1;

      const selectedCard = document.createElement('div');
      selectedCard.style.display = 'flex';
      selectedCard.style.alignItems = 'center';
      selectedCard.style.gap = '10px';
      selectedCard.style.background = '#383026';
      selectedCard.style.border = '1px solid #14110d';
      selectedCard.style.padding = '6px 10px';
      selectedCard.innerHTML = def
        ? `
          <img class="osrs-item-icon osrs-crisp" src="${escapeHtml(spriteAtlas.getItemIconUrl(def.id, { qty: v.qty }))}" />
          <div style="min-width:0">
            <div class="osrs-b12 osrs-shadow" style="color:#FFFF00">${escapeHtml(def.name)} <span style="color:#C9B992;font-size:10px">${escapeHtml(t('ge.guideParen', { price: formatGp(guidePrice) }))}</span></div>
            <div class="osrs-p11 osrs-shadow" style="color:#DDD2B5;font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(def.examine ? tExamine(def.examine) : t('ge.tradeableFallback'))}</div>
          </div>
        `
        : `<div class="osrs-p12 osrs-shadow" style="color:#C9B992">${escapeHtml(t('ge.selectItemHint'))}</div>`;
      body.appendChild(selectedCard);

      // Quantity & Price +/- Controls (with flanking -1 / +1 buttons + parchment Chatbox Prompt!)
      const ctrlGrid = document.createElement('div');
      ctrlGrid.style.display = 'grid';
      ctrlGrid.style.gridTemplateColumns = '1fr 1fr';
      ctrlGrid.style.gap = '10px';

      const qtyBox = document.createElement('div');
      qtyBox.innerHTML = `<div class="osrs-p11 osrs-shadow" style="color:#FF981F;margin-bottom:3px">${escapeHtml(t('ge.quantity'))}: <strong style="color:#FFFFFF">${formatNumber(v.qty)}</strong></div>`;
      const qtyBtns = document.createElement('div');
      qtyBtns.style.display = 'flex';
      qtyBtns.style.gap = '2px';
      const mkQ = (lbl: string, fn: () => void) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'osrs-stone-btn';
        b.style.padding = '2px 5px';
        b.textContent = lbl;
        b.addEventListener('click', () => {
          this.cb.onSfx?.('ui_click');
          fn();
          this.render();
        });
        return b;
      };
      qtyBtns.appendChild(mkQ('-1', () => { v.qty = Math.max(1, v.qty - 1); }));
      qtyBtns.appendChild(mkQ('+1', () => { v.qty = Math.min(1000000, v.qty + 1); }));
      qtyBtns.appendChild(mkQ('+10', () => { v.qty = Math.min(1000000, v.qty + 10); }));
      qtyBtns.appendChild(mkQ('+100', () => { v.qty = Math.min(1000000, v.qty + 100); }));
      qtyBtns.appendChild(mkQ('+1K', () => { v.qty = Math.min(1000000, v.qty + 1000); }));
      const qtySet = document.createElement('button');
      qtySet.type = 'button';
      qtySet.className = 'osrs-stone-btn';
      qtySet.style.padding = '2px 5px';
      qtySet.textContent = '...';
      qtySet.title = t('ge.customQtyTip');
      qtySet.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.cb.onRequestChatPrompt?.({
          title: t('ge.customQtyPrompt'),
          resolveTitle: () => t('ge.customQtyPrompt'),
          numeric: true,
          defaultValue: `${v.qty}`,
          onSubmit: (val) => {
            const n = Math.max(1, Math.min(10000000, Number(val) || v.qty));
            v.qty = n;
            this.render();
          },
        });
      });
      qtyBtns.appendChild(qtySet);
      qtyBox.appendChild(qtyBtns);

      const priceBox = document.createElement('div');
      priceBox.innerHTML = `<div class="osrs-p11 osrs-shadow" style="color:#FF981F;margin-bottom:3px">${escapeHtml(t('ge.priceEach'))}: <strong style="color:#FFFF00">${formatGp(v.price)} gp</strong></div>`;
      const priceBtns = document.createElement('div');
      priceBtns.style.display = 'flex';
      priceBtns.style.gap = '2px';
      const mkP = (label: string, fn: () => void) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'osrs-stone-btn';
        b.style.padding = '2px 5px';
        b.textContent = label;
        b.addEventListener('click', () => {
          this.cb.onSfx?.('ui_click');
          fn();
          this.render();
        });
        return b;
      };
      priceBtns.appendChild(mkP('-5%', () => { v.price = Math.max(1, Math.floor(v.price * 0.95)); }));
      priceBtns.appendChild(mkP('-1', () => { v.price = Math.max(1, v.price - 1); }));
      priceBtns.appendChild(mkP(t('ge.guideShort'), () => { v.price = guidePrice; }));
      priceBtns.appendChild(mkP('+1', () => { v.price = v.price + 1; }));
      priceBtns.appendChild(mkP('+5%', () => { v.price = Math.max(v.price + 1, Math.ceil(v.price * 1.05)); }));
      const priceSet = document.createElement('button');
      priceSet.type = 'button';
      priceSet.className = 'osrs-stone-btn';
      priceSet.style.padding = '2px 5px';
      priceSet.textContent = '...';
      priceSet.title = t('ge.customPriceTip');
      priceSet.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.cb.onRequestChatPrompt?.({
          title: t('ge.customPricePrompt'),
          resolveTitle: () => t('ge.customPricePrompt'),
          numeric: true,
          defaultValue: `${v.price}`,
          onSubmit: (val) => {
            const n = Math.max(1, Number(val) || v.price);
            v.price = n;
            this.render();
          },
        });
      });
      priceBtns.appendChild(priceSet);
      priceBox.appendChild(priceBtns);

      ctrlGrid.appendChild(qtyBox);
      ctrlGrid.appendChild(priceBox);
      body.appendChild(ctrlGrid);

      // Total & Confirm
      const footer = document.createElement('div');
      footer.style.marginTop = 'auto';
      footer.style.display = 'flex';
      footer.style.alignItems = 'center';
      footer.style.justifyContent = 'space-between';
      footer.innerHTML = `<div class="osrs-b12 osrs-shadow" style="color:#FFFF00">${escapeHtml(t('ge.totalGp', { gp: formatGp(v.qty * v.price) }))}</div>`;

      const confirmBtn = document.createElement('button');
      confirmBtn.type = 'button';
      confirmBtn.className = 'osrs-stone-btn green';
      confirmBtn.style.width = '144px';
      confirmBtn.style.height = '28px';
      confirmBtn.textContent = t('ge.confirmOffer');
      confirmBtn.disabled = !v.itemId || v.qty <= 0 || v.price <= 0;
      confirmBtn.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.cb.onSend({
          t: 'ge_place_offer',
          slot: v.slot,
          side: v.side,
          itemId: v.itemId,
          qty: v.qty,
          limitPrice: v.price,
        });
        this.geView = { mode: 'overview' };
        this.render();
      });
      footer.appendChild(confirmBtn);
      body.appendChild(footer);

      win.appendChild(body);
    } else if (this.geView.mode === 'detail') {
      const slotIdx = this.geView.slot;
      const st = this.geSlots.find((s) => s.slot === slotIdx);
      if (!st) {
        this.geView = { mode: 'overview' };
        this.render();
        return;
      }
      const def = getItem(st.itemId);
      const pct = st.qtyTotal > 0 ? Math.min(100, Math.round((st.qtyFilled / st.qtyTotal) * 100)) : 0;

      const body = document.createElement('div');
      body.style.flex = '1';
      body.style.padding = '12px 16px';
      body.style.display = 'flex';
      body.style.flexDirection = 'column';
      body.style.gap = '10px';

      body.innerHTML = `
        <div style="display:flex;align-items:center;gap:12px">
          <img class="osrs-item-icon osrs-crisp" src="${escapeHtml(spriteAtlas.getItemIconUrl(st.itemId, { qty: st.qtyTotal }))}" />
          <div>
            <div class="osrs-b12 osrs-shadow" style="color:#FFFF00">${escapeHtml((st.side === 'BUY' ? t('ge.buy') : t('ge.sell')).toUpperCase())}: ${escapeHtml(def?.name ?? st.itemId)}</div>
            <div class="osrs-p12 osrs-shadow" style="color:#E6D8B5">${escapeHtml(t('ge.filledLine', { filled: st.qtyFilled, total: st.qtyTotal, price: formatGp(st.limitPrice), status: localizeGeStatus(st.status) }))}</div>
          </div>
        </div>
        <div class="osrs-progress-bar" style="height:14px">
          <div style="height:100%;width:${pct}%;background:${st.status === 'COMPLETED' ? '#24A824' : st.status === 'CANCELLED' ? '#B82424' : '#C8A820'}"></div>
        </div>
      `;

      // Collection Boxes
      const colRow = document.createElement('div');
      colRow.style.display = 'flex';
      colRow.style.alignItems = 'center';
      colRow.style.justifyContent = 'space-between';
      colRow.style.flexWrap = 'wrap';
      colRow.style.gap = '6px';
      colRow.style.background = '#383026';
      colRow.style.border = '1px solid #14110d';
      colRow.style.padding = '8px 12px';

      const boxes = document.createElement('div');
      boxes.style.display = 'flex';
      boxes.style.gap = '10px';
      boxes.innerHTML = `
        <div class="osrs-p11 osrs-shadow" style="color:#E6D8B5">
          ${escapeHtml(t('ge.readyItems'))} <strong style="color:#FFFFFF">${st.collectItemQty > 0 ? `${escapeHtml(getItem(st.collectItemId ?? st.itemId)?.name ?? st.itemId)} x${st.collectItemQty}` : escapeHtml(t('common.none'))}</strong><br/>
          ${escapeHtml(t('ge.readyCoins'))} <strong style="color:#FFFF00">${formatGp(st.collectCoins)} gp</strong>
        </div>
      `;
      colRow.appendChild(boxes);

      const actBtns = document.createElement('div');
      actBtns.style.display = 'flex';
      actBtns.style.gap = '6px';

      const colInv = document.createElement('button');
      colInv.type = 'button';
      colInv.className = 'osrs-stone-btn green';
      colInv.textContent = t('ge.collectInv');
      colInv.disabled = st.collectCoins <= 0 && st.collectItemQty <= 0;
      colInv.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.cb.onSend({ t: 'ge_collect', slot: st.slot, toBank: false, asNotes: st.collectItemQty > 1 });
      });

      const colBank = document.createElement('button');
      colBank.type = 'button';
      colBank.className = 'osrs-stone-btn';
      colBank.textContent = t('ge.toBank');
      colBank.disabled = st.collectCoins <= 0 && st.collectItemQty <= 0;
      colBank.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.cb.onSend({ t: 'ge_collect', slot: st.slot, toBank: true });
      });

      actBtns.appendChild(colInv);
      actBtns.appendChild(colBank);
      colRow.appendChild(actBtns);
      body.appendChild(colRow);

      if (st.status === 'ACTIVE') {
        const abortBtn = document.createElement('button');
        abortBtn.type = 'button';
        abortBtn.className = 'osrs-stone-btn red';
        abortBtn.style.alignSelf = 'flex-start';
        abortBtn.textContent = t('ge.abort');
        abortBtn.addEventListener('click', () => {
          this.cb.onSfx?.('ui_click');
          this.cb.onSend({ t: 'ge_abort_offer', slot: st.slot });
        });
        body.appendChild(abortBtn);
      }

      win.appendChild(body);
    }

    this.container.appendChild(win);
  }

  // =========================================================================
  // 4. ANVIL SMITHING MODAL (Grouped 2007 Columns: Weapons | Armour | Nails & Misc + X Qty!)
  // =========================================================================
  private renderSmithing(sm: SmithingState): void {
    const win = document.createElement('div');
    win.className = 'osrs-modal-window osrs-modal-surface osrs-smith-modal';

    const barDef = getItem(sm.barItemId);
    const qtyBar = document.createElement('div');
    qtyBar.style.display = 'flex';
    qtyBar.style.gap = '2px';
    for (const q of [1, 5, 10, 28] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `osrs-stone-btn${this.smithQty === q ? ' active' : ''}`;
      b.style.padding = '1px 5px';
      b.textContent = q === 28 ? t('makex.all') : `${q}`;
      b.addEventListener('click', () => {
        this.smithQty = q;
        this.render();
      });
      qtyBar.appendChild(b);
    }
    const xBtn = document.createElement('button');
    xBtn.type = 'button';
    xBtn.className = `osrs-stone-btn${![1, 5, 10, 28].includes(this.smithQty) ? ' active' : ''}`;
    xBtn.style.padding = '1px 5px';
    xBtn.textContent = ![1, 5, 10, 28].includes(this.smithQty) ? `X(${this.smithQty})` : 'X';
    xBtn.addEventListener('click', () => {
      this.cb.onRequestChatPrompt?.({
        title: t('smith.promptMany'),
        resolveTitle: () => t('smith.promptMany'),
        numeric: true,
        defaultValue: `${this.smithQty}`,
        onSubmit: (v) => {
          this.smithQty = Math.max(1, Math.min(28, Number(v) || 1));
          this.render();
        },
      });
    });
    qtyBar.appendChild(xBtn);

    win.appendChild(
      this.makeTitlebar(
        `${t('makex.title')} (${barDef?.name ?? sm.barItemId}: ${sm.barCount})`,
        `${tSkill('smithing')} ${sm.smithingLevel}`,
        qtyBar
      )
    );

    const recipes = SMITHING_BY_BAR[sm.barItemId] ?? [];
    const weapons: typeof recipes = [];
    const armour: typeof recipes = [];
    const misc: typeof recipes = [];
    for (const r of recipes) {
      const k = r.outputItemId.toLowerCase();
      if (
        k.includes('dagger') ||
        k.includes('sword') ||
        k.includes('scimitar') ||
        k.includes('mace') ||
        k.includes('axe') ||
        k.includes('warhammer') ||
        k.includes('spear')
      ) {
        weapons.push(r);
      } else if (
        k.includes('helm') ||
        k.includes('shield') ||
        k.includes('plate') ||
        k.includes('chain') ||
        k.includes('skirt') ||
        k.includes('boots')
      ) {
        armour.push(r);
      } else {
        misc.push(r);
      }
    }

    const colsWrap = document.createElement('div');
    colsWrap.className = 'osrs-smith-columns osrs-scroll';

    const buildCol = (heading: string, list: typeof recipes) => {
      const col = document.createElement('div');
      col.className = 'osrs-smith-col';
      const h = document.createElement('div');
      h.className = 'osrs-p11 osrs-shadow';
      h.style.color = '#FF981F';
      h.style.fontWeight = '700';
      h.style.borderBottom = '1px solid #1e1812';
      h.style.paddingBottom = '2px';
      h.textContent = heading;
      col.appendChild(h);

      for (const r of list) {
        const outDef = getItem(r.outputItemId);
        const lvlOk = sm.smithingLevel >= r.reqLevel;
        const barOk = sm.barCount >= r.barsRequired;

        const cell = document.createElement('div');
        cell.className = `osrs-smith-cell${lvlOk ? '' : ' locked'}`;
        cell.innerHTML = `
          <img class="osrs-item-icon osrs-crisp" src="${spriteAtlas.getItemIconUrl(r.outputItemId, { qty: r.outputQty })}" />
          <div style="min-width:0;overflow:hidden">
            <div class="osrs-p11 osrs-shadow" style="color:${lvlOk ? '#FFFFFF' : '#999999'};font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">
              ${escapeHtml((outDef?.name ?? r.outputItemId).replace(/^(Bronze|Iron|Steel|Mithril|Adamant|Rune)\s+/i, ''))}
            </div>
            <div class="osrs-p11 osrs-shadow" style="color:${barOk ? '#00FF00' : '#FF6020'}">${escapeHtml(t(r.barsRequired > 1 ? 'smith.barsPlural' : 'smith.barsSingle', { n: r.barsRequired }))}</div>
            <div class="osrs-p11 osrs-shadow" style="color:${lvlOk ? '#C9B992' : '#FF4040'}">${escapeHtml(t('skillguide.level'))} ${r.reqLevel}</div>
          </div>
        `;

        cell.addEventListener('click', () => {
          this.cb.onSfx?.('ui_click');
          this.cb.onSend({ t: 'smith_anvil', recipeId: r.id, qty: this.smithQty });
          this.closeModal(false);
        });

        cell.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          const nm = outDef?.name ?? r.outputItemId;
          this.cb.onOpenContextMenu(e.clientX, e.clientY, [
            { verb: 'Smith 1', targetName: nm, targetKind: 'item', onSelect: () => { this.cb.onSend({ t: 'smith_anvil', recipeId: r.id, qty: 1 }); this.closeModal(false); } },
            { verb: 'Smith 5', targetName: nm, targetKind: 'item', onSelect: () => { this.cb.onSend({ t: 'smith_anvil', recipeId: r.id, qty: 5 }); this.closeModal(false); } },
            { verb: 'Smith 10', targetName: nm, targetKind: 'item', onSelect: () => { this.cb.onSend({ t: 'smith_anvil', recipeId: r.id, qty: 10 }); this.closeModal(false); } },
            {
              verb: 'Smith X',
              targetName: nm,
              targetKind: 'item',
              onSelect: () => {
                this.cb.onRequestChatPrompt?.({
                  title: t('smith.promptItem', { item: nm }),
                  resolveTitle: () => t('smith.promptItem', { item: nm }),
                  numeric: true,
                  defaultValue: '14',
                  onSubmit: (v) => {
                    this.cb.onSend({ t: 'smith_anvil', recipeId: r.id, qty: Math.max(1, Math.min(28, Number(v) || 1)) });
                    this.closeModal(false);
                  },
                });
              },
            },
            { verb: 'Smith All', targetName: nm, targetKind: 'item', onSelect: () => { this.cb.onSend({ t: 'smith_anvil', recipeId: r.id, qty: 28 }); this.closeModal(false); } },
          ]);
        });

        col.appendChild(cell);
      }
      return col;
    };

    colsWrap.appendChild(buildCol(t('smith.catWeapons'), weapons));
    colsWrap.appendChild(buildCol(t('smith.catArmour'), armour));
    if (misc.length > 0) colsWrap.appendChild(buildCol(t('smith.catMisc'), misc));

    win.appendChild(colsWrap);
    this.container.appendChild(win);
  }

  // =========================================================================
  // 5. NPC SHOP MODAL (Authentic OSRS: Left-Click = Value ONLY, Right-Click = Buy/Sell 1/5/10/50!)
  // =========================================================================
  private renderShop(shop: ShopViewState): void {
    const win = document.createElement('div');
    win.className = 'osrs-modal-window osrs-modal-surface osrs-shop-modal';
    win.appendChild(
      this.makeTitlebar(
        shop.name,
        shop.isGeneralStore ? t('wiki.shops.generalSingle') : t('wiki.shops.specialtySingle')
      )
    );

    const grid = document.createElement('div');
    grid.className = 'osrs-bank-grid osrs-scroll';

    for (const entry of shop.items) {
      const def = getItem(entry.itemId);
      const name = def?.name ?? entry.itemId;
      const cell = document.createElement('div');
      cell.className = 'osrs-bank-cell';
      cell.title = t('shop.cellTip', { item: name, price: formatGp(entry.buyPrice), stock: entry.stock });

      const img = document.createElement('img');
      img.className = 'osrs-item-icon osrs-crisp';
      img.src = spriteAtlas.getItemIconUrl(entry.itemId, { qty: Math.max(1, entry.stock) });
      if (entry.stock <= 0) img.style.opacity = '0.35';
      cell.appendChild(img);

      const qtyBadge = formatOsrsStack(entry.stock, true);
      if (qtyBadge) {
        const sp = document.createElement('span');
        sp.className = 'osrs-stack-qty';
        sp.style.color = qtyBadge.color;
        sp.textContent = qtyBadge.text;
        cell.appendChild(sp);
      }

      // CRITICAL OSRS AUTHENTICITY FIX: Left-click ONLY prints Value (prevents accidental purchases!)
      cell.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.cb.onSend({ t: 'shop_value', shopId: shop.shopId, itemId: entry.itemId });
        this.cb.onLocalChat(t('shop.buyValue', { item: name, price: formatGp(entry.buyPrice) }));
      });

      cell.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        this.cb.onOpenContextMenu(e.clientX, e.clientY, [
          { verb: 'Value', targetName: name, targetKind: 'item', onSelect: () => { this.cb.onSend({ t: 'shop_value', shopId: shop.shopId, itemId: entry.itemId }); this.cb.onLocalChat(t('shop.buyValue', { item: name, price: formatGp(entry.buyPrice) })); } },
          { verb: 'Buy 1', targetName: name, targetKind: 'item', onSelect: () => this.cb.onSend({ t: 'shop_buy', shopId: shop.shopId, itemId: entry.itemId, qty: 1 }) },
          { verb: 'Buy 5', targetName: name, targetKind: 'item', onSelect: () => this.cb.onSend({ t: 'shop_buy', shopId: shop.shopId, itemId: entry.itemId, qty: 5 }) },
          { verb: 'Buy 10', targetName: name, targetKind: 'item', onSelect: () => this.cb.onSend({ t: 'shop_buy', shopId: shop.shopId, itemId: entry.itemId, qty: 10 }) },
          { verb: 'Buy 50', targetName: name, targetKind: 'item', onSelect: () => this.cb.onSend({ t: 'shop_buy', shopId: shop.shopId, itemId: entry.itemId, qty: 50 }) },
          {
            verb: 'Examine',
            targetName: name,
            targetKind: 'item',
            onSelect: () => {
              this.cb.onLocalChat(def?.examine ?? t('common.itsItem', { item: name }));
              this.cb.onExamineItem?.(entry.itemId, 1);
            },
          },
        ]);
      });

      grid.appendChild(cell);
    }

    win.appendChild(grid);

    const tip = document.createElement('div');
    tip.className = 'osrs-p11 osrs-shadow';
    tip.style.padding = '5px 10px';
    tip.style.background = '#3a3126';
    tip.style.borderTop = '1px solid #14110d';
    tip.style.color = '#E6D8B5';
    tip.textContent = t('shop.footerTip');
    win.appendChild(tip);

    this.container.appendChild(win);
  }

  // =========================================================================
  // 6. ELLIS'S TANNING MODAL
  // =========================================================================
  private renderTanning(tan: TanningState): void {
    const win = document.createElement('div');
    win.className = 'osrs-modal-window osrs-modal-surface osrs-info-modal';
    win.appendChild(
      this.makeTitlebar(t('tan.title'), t('tan.hidesBadge', { count: tan.cowhideCount, gp: formatGp(tan.coins) }))
    );

    const body = document.createElement('div');
    body.style.padding = '12px';
    body.style.display = 'grid';
    body.style.gridTemplateColumns = '1fr 1fr';
    body.style.gap = '10px';

    const recipes = [
      { id: 'tan_soft_leather', itemId: 'leather', name: 'Soft Leather', cost: 1 },
      { id: 'tan_hard_leather', itemId: 'hard_leather', name: 'Hard Leather', cost: 3 },
    ];

    for (const r of recipes) {
      const card = document.createElement('div');
      card.style.background = '#383026';
      card.style.border = '1px solid #14110d';
      card.style.padding = '10px';
      card.style.display = 'flex';
      card.style.flexDirection = 'column';
      card.style.alignItems = 'center';
      card.style.gap = '6px';
      card.innerHTML = `
        <img class="osrs-item-icon osrs-crisp" src="${spriteAtlas.getItemIconUrl(r.itemId)}" />
        <div class="osrs-b12 osrs-shadow" style="color:#FFFF00">${escapeHtml(r.name)}</div>
        <div class="osrs-p11 osrs-shadow" style="color:#00FF00">${escapeHtml(t('tan.costPerHide', { cost: r.cost }))}</div>
      `;

      const row = document.createElement('div');
      row.style.display = 'flex';
      row.style.gap = '4px';
      for (const q of [1, 5, 28]) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'osrs-stone-btn';
        b.textContent = q === 28 ? t('makex.all') : `${q}`;
        b.addEventListener('click', () => {
          this.cb.onSfx?.('ui_click');
          this.cb.onSend({ t: 'tan_hide', recipeId: r.id, qty: q });
        });
        row.appendChild(b);
      }
      card.appendChild(row);
      body.appendChild(card);
    }

    win.appendChild(body);
    this.container.appendChild(win);
  }

  // =========================================================================
  // 7. AUTHENTIC PARCHMENT SKILL GUIDE (36x32 Item Icons + Right-Hand Sub-Tabs!)
  // =========================================================================
  private renderSkillGuide(): void {
    const meta = SKILL_META[this.skillGuideId];
    const skName = tSkill(this.skillGuideId) || meta.name;
    const cats = F2P_SKILL_GUIDES[this.skillGuideId] ?? [
      {
        name: 'Overview',
        entries: [{ lvl: 1, itemId: 'coins', label: `${skName}` }],
      },
    ];
    const activeCatIdx = Math.min(this.skillGuideSubIdx, cats.length - 1);
    const activeCat = cats[activeCatIdx];

    const lang = getLang();
    const win = document.createElement('div');
    win.className = 'osrs-modal-window osrs-parchment-surface osrs-skillguide-modal osrs-no-shadow';
    win.appendChild(
      this.makeTitlebar(
        `${t('skillguide.title', { skill: skName })} — ${localizeSkillGuideCategory(activeCat.name, lang)}`,
        meta.playable ? t('wiki.skills.playable') : t('skillguide.bonus')
      )
    );

    const layout = document.createElement('div');
    layout.className = 'osrs-skillguide-layout';

    const list = document.createElement('div');
    list.className = 'osrs-skillguide-list osrs-scroll';

    for (const r of activeCat.entries) {
      const row = document.createElement('div');
      row.className = 'osrs-skillguide-row';
      const locLabel = localizeSkillGuideText(r.label, lang);
      const locSub = r.sub ? localizeSkillGuideText(r.sub, lang) : '';
      row.innerHTML = `
        <div class="sg-lvl">${r.lvl}</div>
        <img class="osrs-item-icon osrs-crisp" src="${spriteAtlas.getItemIconUrl(r.itemId)}" />
        <div style="min-width:0;flex:1">
          <div style="font-weight:700;color:#2b1a08;font-size:12px">${escapeHtml(locLabel)}</div>
          ${locSub ? `<div style="color:#5c4224;font-size:10px">${escapeHtml(locSub)}</div>` : ''}
        </div>
      `;
      list.appendChild(row);
    }
    layout.appendChild(list);

    if (cats.length > 1) {
      const sideTabs = document.createElement('div');
      sideTabs.className = 'osrs-skillguide-tabs';
      cats.forEach((cat, idx) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `osrs-stone-btn osrs-sg-tab-btn${idx === activeCatIdx ? ' active' : ''}`;
        b.style.fontSize = '10px';
        b.style.padding = '3px 5px';
        b.style.whiteSpace = 'normal';
        b.style.lineHeight = '1.15';
        b.style.height = 'auto';
        b.style.minHeight = '26px';
        b.style.minWidth = '0';
        b.style.maxWidth = '100%';
        b.style.boxSizing = 'border-box';
        b.style.textAlign = 'center';
        b.style.overflowWrap = 'break-word';
        b.textContent = localizeSkillGuideCategory(cat.name, lang);
        b.addEventListener('click', () => {
          this.cb.onSfx?.('ui_click');
          this.skillGuideSubIdx = idx;
          this.render();
        });
        sideTabs.appendChild(b);
      });
      layout.appendChild(sideTabs);
    }

    win.appendChild(layout);
    this.container.appendChild(win);
  }

  // =========================================================================
  // 8. PARCHMENT QUEST JOURNAL POPUP
  // =========================================================================
  private renderQuestJournal(): void {
    const q = QUESTS_BY_ID[this.questJournalId];
    const locQ = tQuest(this.questJournalId);
    const stage = this.questStages[this.questJournalId] ?? 0;
    const lang = getLang();

    const win = document.createElement('div');
    win.className = 'osrs-modal-window osrs-parchment-surface osrs-info-modal osrs-no-shadow';
    win.style.color = '#1e140a';

    const questTitle = locQ?.name ?? q.name;
    const questDiff = locQ?.difficulty ?? q.difficulty;
    const bar = this.makeTitlebar(
      questTitle,
      `${questDiff} · ${q.rewards.questPoints} ${t('wiki.quests.colQp')}`
    );
    win.appendChild(bar);

    const body = document.createElement('div');
    body.className = 'osrs-scroll';
    body.style.padding = '12px 16px';
    body.style.maxHeight = '265px';
    body.style.lineHeight = '16px';
    body.style.fontSize = '12px';

    const completeLbl =
      lang === 'pt-BR' ? 'MISSÃO CONCLUÍDA' : lang === 'es' ? 'MISIÓN COMPLETADA' : 'QUEST COMPLETE';
    const progressLbl =
      lang === 'pt-BR'
        ? `EM ANDAMENTO (${stage}/${q.completeStage})`
        : lang === 'es'
          ? `EN PROGRESO (${stage}/${q.completeStage})`
          : `IN PROGRESS (Stage ${stage}/${q.completeStage})`;
    const notStartedLbl =
      lang === 'pt-BR' ? 'NÃO INICIADA' : lang === 'es' ? 'NO INICIADA' : 'NOT STARTED';

    const status =
      stage >= q.completeStage
        ? `<span style="color:#166616;font-weight:700">${completeLbl}</span>`
        : stage > 0
          ? `<span style="color:#8a5600;font-weight:700">${progressLbl}</span>`
          : `<span style="color:#8c0000;font-weight:700">${notStartedLbl}</span>`;

    const startLoc = locQ?.startLocation ?? q.startLocation;
    body.innerHTML = `
      <div style="text-align:center;margin-bottom:8px">${status}</div>
      <div style="margin-bottom:8px;color:#4a3214"><strong>${escapeHtml(t('wiki.quests.startLocation'))}:</strong> ${escapeHtml(startLoc)}</div>
    `;

    for (let s = 0; s <= stage; s++) {
      const locLines = locQ?.stageJournal[s];
      const rawLines = locLines ?? q.stageJournal[s];
      if (!rawLines) continue;
      const past = s < stage;
      for (const l of rawLines) {
        const p = document.createElement('div');
        p.style.marginBottom = '4px';
        p.style.color = past ? '#5c4d38' : '#000080';
        p.style.textDecoration = past ? 'line-through' : 'none';
        p.textContent = locLines ? l : tDialogue(l);
        body.appendChild(p);
      }
    }

    // Classic Quest Rewards summary block (Item names kept 100% English!)
    const rewardParts: string[] = [
      `${q.rewards.questPoints} ${t('wiki.quests.questPoints')}`,
    ];
    if (q.rewards.xp) {
      for (const [sk, amt] of Object.entries(q.rewards.xp)) {
        if (amt) {
          const skName = tSkill(sk as SkillId) || SKILL_META[sk as SkillId]?.name || sk;
          rewardParts.push(`${formatNumber(amt)} ${skName} XP`);
        }
      }
    }
    if (q.rewards.items) {
      for (const it of q.rewards.items) {
        const nm = getItem(it.itemId)?.name ?? it.itemId;
        rewardParts.push(it.qty > 1 ? `${formatNumber(it.qty)} × ${nm}` : nm);
      }
    }
    const unlockTxt =
      locQ?.unlockText ?? (q.rewards.unlockText ? tDialogue(q.rewards.unlockText) : undefined);
    if (unlockTxt) rewardParts.push(unlockTxt);

    const rewardBox = document.createElement('div');
    rewardBox.style.marginTop = '8px';
    rewardBox.style.paddingTop = '6px';
    rewardBox.style.borderTop = '1px solid #8c7856';
    rewardBox.style.fontSize = '11px';
    rewardBox.style.color = '#3b2610';
    rewardBox.innerHTML = `<strong>${escapeHtml(t('wiki.quests.rewards'))}:</strong> ${escapeHtml(rewardParts.join(' · '))}`;
    body.appendChild(rewardBox);

    win.appendChild(body);
    this.container.appendChild(win);
  }

  // =========================================================================
  // 9. QUEST COMPLETE SCROLL (Fixed Duplicate Quest Points Line!)
  // =========================================================================
  private renderQuestComplete(b: QuestCompleteBanner): void {
    const locQ = tQuest(b.questId);
    const title = locQ?.name ?? b.title;
    const win = document.createElement('div');
    win.className = 'osrs-modal-window osrs-parchment-surface osrs-info-modal osrs-no-shadow';
    win.style.color = '#1e140a';
    win.appendChild(this.makeTitlebar(`${t('wiki.quests.stageDone')} — ${title}!`));

    // Deduplicate any server rewardLine that already mentions Quest Point(s)
    const dedupedRewards = b.rewardLines.filter((l) => !/quest\s*point/i.test(l));

    const body = document.createElement('div');
    body.style.padding = '16px';
    body.style.textAlign = 'center';
    body.innerHTML = `
      <div class="osrs-q8" style="color:#7a0000;font-size:18px;margin-bottom:8px">${escapeHtml(t('wiki.quests.stageDone'))}!</div>
      <div style="font-size:13px;font-weight:700;margin-bottom:10px">${escapeHtml(title)}</div>
      <div style="font-weight:700;color:#000080;margin-bottom:6px">${escapeHtml(t('wiki.quests.rewards'))}:</div>
      <div style="color:#2b1c0e;line-height:18px">
        <div>${b.questPointsAwarded} ${escapeHtml(t('wiki.quests.questPoints'))}</div>
        ${dedupedRewards.map((l) => `<div>${escapeHtml(tDialogue(l))}</div>`).join('')}
      </div>
    `;
    win.appendChild(body);
    this.container.appendChild(win);
  }

  // =========================================================================
  // 10. AUTHENTIC 3-COLUMN EQUIPMENT STATS (Bonuses + Interactive Paperdoll + Weight!)
  // =========================================================================
  private renderEquipmentStats(): void {
    const bonuses = sumEquipmentBonuses(
      Object.values(this.equipmentSnapshot).map((st) => st?.itemId)
    );
    const weaponDef = this.equipmentSnapshot.weapon
      ? getItem(this.equipmentSnapshot.weapon.itemId)
      : undefined;
    const atkSpeed = weaponDef?.attackSpeed ?? 4;
    const fmt = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

    const win = document.createElement('div');
    win.className = 'osrs-modal-window osrs-modal-surface osrs-equipstats-modal';
    win.appendChild(
      this.makeTitlebar(
        t('tab.equipment'),
        t('hud.weight', { kg: this.weightSnapshot.toFixed(1) })
      )
    );

    const body = document.createElement('div');
    body.className = 'osrs-equipstats-body osrs-p11 osrs-shadow';

    // Col 1: Attack / Defence / Other Bonuses
    const leftCol = document.createElement('div');
    leftCol.innerHTML = `
      <div style="color:#FF981F;font-weight:700;margin-bottom:3px">${escapeHtml(t('equip.atkBonus'))}</div>
      <div style="color:#E6D8B5">${escapeHtml(t('equip.stab'))}: <strong style="color:#FFFFFF">${fmt(bonuses.stabAtk)}</strong></div>
      <div style="color:#E6D8B5">${escapeHtml(t('equip.slash'))}: <strong style="color:#FFFFFF">${fmt(bonuses.slashAtk)}</strong></div>
      <div style="color:#E6D8B5">${escapeHtml(t('equip.crush'))}: <strong style="color:#FFFFFF">${fmt(bonuses.crushAtk)}</strong></div>
      <div style="color:#E6D8B5">${escapeHtml(t('equip.magic'))}: <strong style="color:#FFFFFF">${fmt(bonuses.magicAtk)}</strong></div>
      <div style="color:#E6D8B5">${escapeHtml(t('equip.ranged'))}: <strong style="color:#FFFFFF">${fmt(bonuses.rangedAtk)}</strong></div>
      <div style="color:#FF981F;font-weight:700;margin-top:7px;margin-bottom:3px">${escapeHtml(t('equip.defBonus'))}</div>
      <div style="color:#E6D8B5">${escapeHtml(t('equip.stab'))}: <strong style="color:#FFFFFF">${fmt(bonuses.stabDef)}</strong></div>
      <div style="color:#E6D8B5">${escapeHtml(t('equip.slash'))}: <strong style="color:#FFFFFF">${fmt(bonuses.slashDef)}</strong></div>
      <div style="color:#E6D8B5">${escapeHtml(t('equip.crush'))}: <strong style="color:#FFFFFF">${fmt(bonuses.crushDef)}</strong></div>
      <div style="color:#E6D8B5">${escapeHtml(t('equip.magic'))}: <strong style="color:#FFFFFF">${fmt(bonuses.magicDef)}</strong></div>
      <div style="color:#E6D8B5">${escapeHtml(t('equip.ranged'))}: <strong style="color:#FFFFFF">${fmt(bonuses.rangedDef)}</strong></div>
    `;

    // Col 2: Interactive 11-Slot Paperdoll (click any worn item to remove!)
    const midCol = document.createElement('div');
    midCol.style.display = 'flex';
    midCol.style.flexDirection = 'column';
    midCol.style.alignItems = 'center';
    const paper = document.createElement('div');
    paper.className = 'osrs-equip-paperdoll';
    const layout: (EquipmentSlot | null)[] = [
      null, 'head', null,
      'cape', 'neck', 'ammo',
      'weapon', 'body', 'shield',
      null, 'legs', null,
      'hands', 'feet', 'ring',
    ];
    for (const slot of layout) {
      if (!slot) {
        paper.appendChild(document.createElement('div'));
        continue;
      }
      const box = document.createElement('div');
      box.className = 'osrs-equip-slot';
      const st = this.equipmentSnapshot[slot];
      if (st) {
        const def = getItem(st.itemId);
        box.title = t('trade.clickRemove', { item: def?.name ?? st.itemId });
        const img = document.createElement('img');
        img.className = 'osrs-item-icon osrs-crisp';
        img.src = spriteAtlas.getItemIconUrl(st.itemId, { qty: st.qty });
        box.appendChild(img);
        box.addEventListener('click', () => {
          this.cb.onSfx?.('ui_click');
          this.cb.onSend({ t: 'equip_remove', equipSlot: slot });
        });
      } else {
        const sil = document.createElement('img');
        sil.className = 'osrs-equip-silhouette osrs-crisp';
        sil.src = spriteAtlas.getUiIconUrl(`equip_slot_${slot}`);
        box.appendChild(sil);
      }
      paper.appendChild(box);
    }
    midCol.appendChild(paper);

    // Col 3: Other Bonuses & Weapon Speed
    const rightCol = document.createElement('div');
    rightCol.innerHTML = `
      <div style="color:#FF981F;font-weight:700;margin-bottom:3px">${escapeHtml(t('equip.otherBonus'))}</div>
      <div style="color:#E6D8B5">${escapeHtml(t('equip.meleeStr'))} <strong style="color:#00FF00">${fmt(bonuses.meleeStr)}</strong></div>
      <div style="color:#E6D8B5">${escapeHtml(t('equip.rangedStr'))} <strong style="color:#00FF00">${fmt(bonuses.rangedStr)}</strong></div>
      <div style="color:#E6D8B5">${escapeHtml(t('equip.magicDmg'))} <strong style="color:#66E8FF">+${bonuses.magicDmgPct ?? 0}%</strong></div>
      <div style="color:#E6D8B5">${escapeHtml(t('equip.prayer'))} <strong style="color:#66E8FF">${fmt(bonuses.prayer)}</strong></div>
      <div style="color:#FF981F;font-weight:700;margin-top:9px;margin-bottom:3px">${escapeHtml(t('equip.weaponInfo'))}</div>
      <div style="color:#E6D8B5">${escapeHtml(t('equip.weapon'))} <strong style="color:#FFFF00">${escapeHtml(weaponDef?.name ?? t('equip.unarmed'))}</strong></div>
      <div style="color:#E6D8B5">${escapeHtml(t('equip.atkSpeed'))} <strong style="color:#FFFFFF">${escapeHtml(t('equip.ticksFmt', { ticks: atkSpeed, sec: (atkSpeed * 0.6).toFixed(1) }))}</strong></div>
      <div style="color:#E6D8B5">${escapeHtml(t('equip.totalWeight'))} <strong style="color:#FFFFFF">${this.weightSnapshot.toFixed(1)} kg</strong></div>
    `;

    body.append(leftCol, midCol, rightCol);
    win.appendChild(body);
    this.container.appendChild(win);
  }

  // =========================================================================
  // 11-18. NEW AUTHENTIC F2P MODALS (Kept on Death, Price Checker, Jewellery, Clue, Canoe, Stronghold, Report)
  // =========================================================================
  private renderKeptOnDeath(): void {
    const win = document.createElement('div');
    win.className = 'osrs-modal-window osrs-modal-surface osrs-info-modal';
    win.appendChild(this.makeTitlebar(t('death.title')));
    win.appendChild(
      buildItemsKeptOnDeathBody(this.inventorySnapshot, this.equipmentSnapshot, this.keptData, () =>
        this.render()
      )
    );
    this.container.appendChild(win);
  }

  private renderPriceChecker(): void {
    const win = document.createElement('div');
    win.className = 'osrs-modal-window osrs-modal-surface osrs-bank-modal';
    win.appendChild(this.makeTitlebar(t('priceCheck.title')));
    win.appendChild(
      buildPriceCheckerBody(
        this.priceCheckItems,
        this.geGuidePrices,
        this.inventorySnapshot,
        (idx) => {
          this.cb.onSfx?.('ui_click');
          this.priceCheckItems.splice(idx, 1);
          this.render();
        },
        () => {
          this.cb.onSfx?.('ui_click');
          this.priceCheckItems = [];
          for (const st of this.inventorySnapshot) {
            if (!st) continue;
            const ex = this.priceCheckItems.find((x) => x.itemId === st.itemId && !!x.noted === !!st.noted);
            if (ex) ex.qty += st.qty;
            else this.priceCheckItems.push({ ...st });
          }
          this.render();
        },
        () => {
          this.cb.onSfx?.('ui_click');
          this.priceCheckItems = [];
          this.render();
        }
      )
    );
    this.container.appendChild(win);
  }

  private renderJewellery(st: JewelleryOpenPayload): void {
    const win = document.createElement('div');
    win.className = 'osrs-modal-window osrs-modal-surface osrs-smith-modal';
    win.appendChild(this.makeTitlebar(t('makex.title'), `${tSkill('crafting')} ${st.craftingLevel}`));
    win.appendChild(
      buildJewelleryBody(
        st,
        this.jewelleryQty,
        (q) => {
          this.cb.onSfx?.('ui_click');
          this.jewelleryQty = q;
          this.render();
        },
        (recipeId, qty) => {
          this.cb.onSfx?.('ui_click');
          this.cb.onSend({ t: 'craft_jewellery', recipeId, qty });
          this.closeModal(false);
        }
      )
    );
    this.container.appendChild(win);
  }

  private renderClueScroll(clue: ClueScrollModalPayload): void {
    const win = document.createElement('div');
    win.className = 'osrs-modal-window osrs-parchment-surface osrs-info-modal osrs-no-shadow';
    win.appendChild(this.makeTitlebar(clue.title ? tDialogue(clue.title) : t('clue.defaultTitle')));
    win.appendChild(buildClueScrollBody(clue));
    this.container.appendChild(win);
  }

  private renderCanoe(st: CanoeOpenPayload): void {
    const win = document.createElement('div');
    win.className = 'osrs-modal-window osrs-modal-surface osrs-info-modal';
    win.appendChild(this.makeTitlebar(t('canoe.title'), `${tSkill('woodcutting')} ${st.woodcuttingLevel}`));
    win.appendChild(
      buildCanoeBody(
        st,
        this.canoeTier,
        (tier) => {
          this.cb.onSfx?.('ui_click');
          this.canoeTier = tier;
          this.render();
        },
        (stationId, tier, destId) => {
          this.cb.onSfx?.('ui_click');
          this.cb.onSend({ t: 'canoe_travel', stationId, tier, destId });
          this.closeModal(false);
        }
      )
    );
    this.container.appendChild(win);
  }

  private renderStrongholdQuiz(quiz: StrongholdQuizPayload): void {
    const win = document.createElement('div');
    win.className = 'osrs-modal-window osrs-parchment-surface osrs-info-modal osrs-no-shadow';
    win.appendChild(this.makeTitlebar(t('stronghold.quizTitle', { floor: quiz.floor })));
    win.appendChild(
      buildStrongholdQuizBody(quiz, (doorId, optionIndex) => {
        this.cb.onSfx?.('ui_click');
        this.cb.onSend({ t: 'stronghold_answer', doorId, optionIndex });
        this.closeModal(false);
      })
    );
    this.container.appendChild(win);
  }

  private renderStrongholdBoots(): void {
    const win = document.createElement('div');
    win.className = 'osrs-modal-window osrs-modal-surface osrs-info-modal';
    win.appendChild(this.makeTitlebar(t('stronghold.bootsTitle')));
    win.appendChild(
      buildStrongholdBootsBody((bootId) => {
        this.cb.onSfx?.('ui_click');
        this.cb.onSend({ t: 'dialogue_option', optionId: bootId });
        this.closeModal(false);
      })
    );
    this.container.appendChild(win);
  }

  private renderGravestone(gravestone: GravestoneSummary): void {
    const elapsed = Math.floor((Date.now() - this.gravestoneSyncAtMs) / 1000);
    const liveGrave: GravestoneSummary = {
      ...gravestone,
      remainingSeconds: Math.max(0, gravestone.remainingSeconds - elapsed),
    };
    const win = document.createElement('div');
    win.className = 'osrs-modal-window osrs-modal-surface osrs-info-modal osrs-death-modal';
    win.appendChild(
      this.makeTitlebar(
        t('death.gravestoneTitle'),
        `${liveGrave.items.length} · ${liveGrave.regionName}`
      )
    );
    win.appendChild(
      buildGravestoneBody(liveGrave, {
        onTake: (index, autoEquip) => {
          this.cb.onSfx?.('ui_click');
          this.cb.onSend({ t: 'gravestone_take', index, autoEquip });
        },
        onTakeAll: (autoEquip) => {
          this.cb.onSfx?.('ui_click');
          this.cb.onSend({ t: 'gravestone_take_all', autoEquip });
        },
      })
    );
    this.container.appendChild(win);
  }

  private renderDeathOffice(office: DeathOfficeSummary): void {
    const win = document.createElement('div');
    win.className = 'osrs-modal-window osrs-modal-surface osrs-info-modal osrs-death-modal';
    win.appendChild(
      this.makeTitlebar(t('death.officeTitle'), `${office.items.length}`)
    );
    win.appendChild(
      buildDeathOfficeBody(office, {
        onTake: (index, autoEquip) => {
          this.cb.onSfx?.('ui_click');
          this.cb.onSend({ t: 'death_office_take', index, autoEquip });
        },
        onTakeAll: (autoEquip) => {
          this.cb.onSfx?.('ui_click');
          this.cb.onSend({ t: 'death_office_take_all', autoEquip });
        },
        onSummonGravestone: () => {
          this.cb.onSfx?.('ui_click');
          this.cb.onSend({ t: 'death_office_summon_gravestone' });
        },
        onDepositCoffer: () => {
          this.cb.onSfx?.('ui_click');
          this.cb.onRequestChatPrompt?.({
            title: t('death.cofferDepositPrompt'),
            resolveTitle: () => t('death.cofferDepositPrompt'),
            numeric: true,
            defaultValue: '10000',
            onSubmit: (v) => {
              const amountGp = Math.max(1, Math.floor(Number(v) || 0));
              if (amountGp > 0) {
                this.cb.onSend({ t: 'death_coffer_deposit', amountGp });
              }
            },
          });
        },
      })
    );
    this.container.appendChild(win);
  }

  private renderReportAbuse(): void {
    const win = document.createElement('div');
    win.className = 'osrs-modal-window osrs-modal-surface osrs-info-modal';
    win.appendChild(this.makeTitlebar(t('chat.reportTitle')));
    win.appendChild(
      buildReportAbuseBody((targetUser, rule, addIgnore) => {
        this.cb.onSfx?.('ui_click');
        if (addIgnore && targetUser && targetUser !== t('report.unknownPlayer')) {
          this.cb.onSend({ t: 'ignore_add', username: targetUser });
        }
        this.cb.onLocalChat(t('report.logged', { rule, user: targetUser }));
        this.closeModal(false);
      })
    );
    this.container.appendChild(win);
  }

  destroy(): void {
    if (this.gravestoneTickId) {
      clearInterval(this.gravestoneTickId);
      this.gravestoneTickId = null;
    }
    this.unsubLang();
    window.removeEventListener('keydown', this.keyHandler);
    this.container.remove();
  }
}
