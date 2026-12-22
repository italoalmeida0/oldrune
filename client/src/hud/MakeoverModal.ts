// Authentic 2007 OSRS Tutorial Island "Design Your Character" Makeover Modal (500x324)

import {
  DEFAULT_APPEARANCE,
  FEET_COLORS,
  HAIR_COLORS,
  HAIR_STYLE_NAMES,
  LEGS_COLORS,
  PlayerAppearance,
  SKIN_COLORS,
  TORSO_COLORS,
} from '../../../shared/types.js';
import { tExtra, type ExtraStringKey } from '../i18n/extraStrings.js';
import { formatNumber, getLang, onLangChange, t } from '../i18n/index.js';
import { renderHudIcon } from '../shared/hudSvgIcons.js';
import { escapeHtml } from './hudTypes.js';

const BEARD_KEYS: readonly ExtraStringKey[] = [
  'makeover.beardClean',
  'makeover.beardFull',
  'makeover.beardTrimmed',
];
const TORSO_KEYS: readonly ExtraStringKey[] = [
  'makeover.torsoTunic',
  'makeover.torsoVest',
  'makeover.torsoShirt',
  'makeover.torsoJerkin',
];
const LEGS_KEYS: readonly ExtraStringKey[] = [
  'makeover.legsTrousers',
  'makeover.legsFlared',
  'makeover.legsBreeches',
  'makeover.legsSkirt',
];
const HAIR_KEYS: readonly ExtraStringKey[] = [
  'makeover.hairShort',
  'makeover.hairLong',
  'makeover.hairSpiky',
  'makeover.hairPonytail',
  'makeover.hairBald',
];
const COMPASS_DIRS_BY_LANG = {
  en: ['S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE'],
  'pt-BR': ['S', 'SO', 'O', 'NO', 'N', 'NE', 'L', 'SE'],
  es: ['S', 'SO', 'O', 'NO', 'N', 'NE', 'E', 'SE'],
} as const;

export type MakeoverSalonKind = 'tutorial' | 'hair' | 'clothes' | 'makeover';

export interface MakeoverCallbacks {
  onAccept: (appearance: PlayerAppearance) => void;
  onSalonAccept?: (mode: 'hair' | 'clothes' | 'makeover', appearance: PlayerAppearance) => void;
  onSkipTutorial?: () => void;
  onPreviewChange?: (appearance: PlayerAppearance, yawDeg: number) => void;
  onSfx?: (sound: string) => void;
}

export class MakeoverModal {
  readonly root: HTMLDivElement;
  private readonly bodyEl: HTMLDivElement;
  private readonly leftCol: HTMLDivElement;
  private readonly centerCol: HTMLDivElement;
  private readonly rightCol: HTMLDivElement;
  private readonly previewWrap: HTMLDivElement;
  private readonly titleSpan: HTMLSpanElement;
  private readonly subtitleSpan: HTMLSpanElement;
  private readonly skipTutorialBtn: HTMLButtonElement;
  private readonly closeBtn: HTMLButtonElement;
  private readonly acceptBtn: HTMLButtonElement;
  private readonly leftTitleEl: HTMLDivElement;
  private readonly colorTitleEl: HTMLDivElement;
  private readonly randBtn: HTMLButtonElement;
  private readonly rotLBtn: HTMLButtonElement;
  private readonly rotRBtn: HTMLButtonElement;
  private readonly fallback2dCanvas: HTMLCanvasElement;
  private readonly preview3dCanvas: HTMLCanvasElement;
  private appearance: PlayerAppearance = { ...DEFAULT_APPEARANCE };
  private mode: MakeoverSalonKind = 'tutorial';
  private costGp = 0;
  private yawDeg = 0;
  private visible = false;
  private useExternal3dPreview = false;

  private partLabels = new Map<string, HTMLSpanElement>();
  private partTitles = new Map<string, HTMLElement>();
  private colorSwatches = new Map<string, HTMLDivElement>();
  private colorTitles = new Map<string, HTMLSpanElement>();
  private maleBtn!: HTMLButtonElement;
  private femaleBtn!: HTMLButtonElement;
  private beardRow!: HTMLDivElement;
  private resizeHandler: () => void;
  private unsubLang: () => void;

  constructor(private readonly hostStage: HTMLElement, private readonly cb: MakeoverCallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'osrs-modal-window osrs-modal-surface osrs-makeover-modal';
    this.root.style.display = 'none';
    this.root.style.boxSizing = 'border-box';
    this.root.style.overflowX = 'hidden';

    const titlebar = document.createElement('div');
    titlebar.className = 'osrs-modal-titlebar';
    titlebar.style.gap = '6px';
    titlebar.style.minWidth = '0';
    this.titleSpan = document.createElement('span');
    this.titleSpan.style.minWidth = '0';
    this.titleSpan.style.overflow = 'hidden';
    this.titleSpan.style.textOverflow = 'ellipsis';
    this.titleSpan.style.whiteSpace = 'nowrap';
    this.titleSpan.textContent = t('makeover.title');
    const rightHdr = document.createElement('div');
    rightHdr.style.display = 'flex';
    rightHdr.style.alignItems = 'center';
    rightHdr.style.gap = '6px';
    rightHdr.style.flexShrink = '0';
    this.subtitleSpan = document.createElement('span');
    this.subtitleSpan.className = 'osrs-p11';
    this.subtitleSpan.style.color = '#C9B992';
    this.subtitleSpan.textContent = 'Tutorial Island';
    this.skipTutorialBtn = document.createElement('button');
    this.skipTutorialBtn.type = 'button';
    this.skipTutorialBtn.className = 'osrs-stone-btn osrs-skip-tutorial-banner-btn';
    this.skipTutorialBtn.dataset.skipTutorialBtn = 'makeover';
    this.skipTutorialBtn.textContent = t('settings.skipTutorialNow');
    this.skipTutorialBtn.title = tExtra('makeover.skipTip');
    this.skipTutorialBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.skipTutorialBtn.disabled = true;
      this.hide();
      this.cb.onSkipTutorial?.();
    });
    this.closeBtn = document.createElement('button');
    this.closeBtn.type = 'button';
    this.closeBtn.className = 'osrs-close-x';
    this.closeBtn.innerHTML = renderHudIcon('close', 13);
    this.closeBtn.setAttribute('aria-label', tExtra('common.close'));
    this.closeBtn.title = tExtra('common.close');
    this.closeBtn.style.display = 'none';
    this.closeBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.hide();
    });
    rightHdr.append(this.subtitleSpan, this.skipTutorialBtn, this.closeBtn);
    titlebar.append(this.titleSpan, rightHdr);
    this.root.appendChild(titlebar);

    const body = document.createElement('div');
    body.className = 'osrs-makeover-body';
    this.bodyEl = body;

    // --- LEFT COLUMN: Appearance Style Cyclers ---
    const leftCol = document.createElement('div');
    this.leftCol = leftCol;
    leftCol.style.display = 'flex';
    leftCol.style.flexDirection = 'column';
    leftCol.style.gap = '7px';
    leftCol.style.minWidth = '0';

    this.leftTitleEl = document.createElement('div');
    this.leftTitleEl.className = 'osrs-b12 osrs-shadow';
    this.leftTitleEl.style.textAlign = 'center';
    this.leftTitleEl.style.color = '#FFFF00';
    this.leftTitleEl.textContent = tExtra('makeover.design');
    leftCol.appendChild(this.leftTitleEl);

    leftCol.appendChild(
      this.createCyclerRow(
        tExtra('makeover.headHair'),
        'hairStyle',
        () => tExtra(HAIR_KEYS[this.appearance.hairStyle] ?? 'makeover.hairShort'),
        (dir) => {
          this.appearance.hairStyle =
            (this.appearance.hairStyle + dir + HAIR_STYLE_NAMES.length) % HAIR_STYLE_NAMES.length;
        }
      )
    );

    this.beardRow = this.createCyclerRow(
      tExtra('makeover.jawBeard'),
      'beardStyle',
      () => tExtra(BEARD_KEYS[this.appearance.beardStyle] ?? 'makeover.beardClean'),
      (dir) => {
        if (this.appearance.gender === 1) return;
        const count = BEARD_KEYS.length;
        this.appearance.beardStyle = (this.appearance.beardStyle + dir + count) % count;
      }
    );
    leftCol.appendChild(this.beardRow);

    leftCol.appendChild(
      this.createCyclerRow(
        t('makeover.torso'),
        'torsoStyle',
        () => tExtra(TORSO_KEYS[this.appearance.torsoStyle] ?? 'makeover.torsoTunic'),
        (dir) => {
          const count = TORSO_KEYS.length;
          this.appearance.torsoStyle = (this.appearance.torsoStyle + dir + count) % count;
        }
      )
    );

    leftCol.appendChild(
      this.createCyclerRow(
        t('makeover.legs'),
        'legsStyle',
        () => tExtra(LEGS_KEYS[this.appearance.legsStyle] ?? 'makeover.legsTrousers'),
        (dir) => {
          const count = LEGS_KEYS.length;
          this.appearance.legsStyle = (this.appearance.legsStyle + dir + count) % count;
        }
      )
    );

    // Randomize button
    this.randBtn = document.createElement('button');
    this.randBtn.type = 'button';
    this.randBtn.className = 'osrs-stone-btn';
    this.randBtn.dataset.makeoverCtrl = 'randomize';
    this.randBtn.style.marginTop = '4px';
    this.randBtn.style.display = 'inline-flex';
    this.randBtn.style.alignItems = 'center';
    this.randBtn.style.justifyContent = 'center';
    this.randBtn.style.gap = '4px';
    this.randBtn.innerHTML = `${renderHudIcon('shuffle', 12)}<span>${escapeHtml(tExtra('makeover.randomize'))}</span>`;
    this.randBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.appearance = {
        gender: this.appearance.gender,
        hairStyle: Math.floor(Math.random() * HAIR_STYLE_NAMES.length),
        beardStyle: this.appearance.gender === 0 ? Math.floor(Math.random() * BEARD_KEYS.length) : 0,
        torsoStyle: Math.floor(Math.random() * TORSO_KEYS.length),
        legsStyle: Math.floor(Math.random() * LEGS_KEYS.length),
        skinColor: Math.floor(Math.random() * SKIN_COLORS.length),
        hairColor: Math.floor(Math.random() * HAIR_COLORS.length),
        torsoColor: Math.floor(Math.random() * TORSO_COLORS.length),
        legsColor: Math.floor(Math.random() * LEGS_COLORS.length),
        feetColor: Math.floor(Math.random() * FEET_COLORS.length),
      };
      this.syncUi();
    });
    leftCol.appendChild(this.randBtn);

    // --- CENTER COLUMN: Live Character Preview + Rotate + Accept ---
    const centerCol = document.createElement('div');
    this.centerCol = centerCol;
    centerCol.style.display = 'flex';
    centerCol.style.flexDirection = 'column';
    centerCol.style.alignItems = 'center';
    centerCol.style.gap = '6px';
    centerCol.style.minWidth = '0';

    const previewWrap = document.createElement('div');
    this.previewWrap = previewWrap;
    previewWrap.style.position = 'relative';
    previewWrap.style.width = '160px';
    previewWrap.style.height = '196px';
    previewWrap.style.border = '2px solid #14110d';
    previewWrap.style.background = '#2b241c';
    previewWrap.style.boxShadow = 'inset 1px 1px 0 #17130f, inset -1px -1px 0 #5c5040';
    previewWrap.style.overflow = 'hidden';

    this.fallback2dCanvas = document.createElement('canvas');
    this.fallback2dCanvas.width = 160;
    this.fallback2dCanvas.height = 196;
    this.fallback2dCanvas.className = 'osrs-crisp';
    this.fallback2dCanvas.style.position = 'absolute';
    this.fallback2dCanvas.style.inset = '0';
    this.fallback2dCanvas.style.width = '100%';
    this.fallback2dCanvas.style.height = '100%';
    this.fallback2dCanvas.style.display = 'block';

    // Dedicated pristine WebGL2 canvas (NEVER acquires a '2d' context!)
    this.preview3dCanvas = document.createElement('canvas');
    this.preview3dCanvas.width = 160;
    this.preview3dCanvas.height = 196;
    this.preview3dCanvas.className = 'osrs-crisp';
    this.preview3dCanvas.style.position = 'absolute';
    this.preview3dCanvas.style.inset = '0';
    this.preview3dCanvas.style.width = '100%';
    this.preview3dCanvas.style.height = '100%';
    this.preview3dCanvas.style.display = 'block';
    this.preview3dCanvas.style.pointerEvents = 'none';

    previewWrap.appendChild(this.fallback2dCanvas);
    previewWrap.appendChild(this.preview3dCanvas);
    centerCol.appendChild(previewWrap);

    const rotRow = document.createElement('div');
    rotRow.style.display = 'flex';
    rotRow.style.gap = '8px';

    this.rotLBtn = document.createElement('button');
    this.rotLBtn.type = 'button';
    this.rotLBtn.className = 'osrs-stone-btn';
    this.rotLBtn.dataset.makeoverCtrl = 'rotateLeft';
    this.rotLBtn.style.display = 'inline-flex';
    this.rotLBtn.style.alignItems = 'center';
    this.rotLBtn.style.gap = '3px';
    this.rotLBtn.innerHTML = `${renderHudIcon('chevronLeft', 11)}<span>${escapeHtml(tExtra('makeover.rotate'))}</span>`;
    this.rotLBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.yawDeg = (this.yawDeg - 45 + 360) % 360;
      this.renderPreview();
    });

    this.rotRBtn = document.createElement('button');
    this.rotRBtn.type = 'button';
    this.rotRBtn.className = 'osrs-stone-btn';
    this.rotRBtn.dataset.makeoverCtrl = 'rotateRight';
    this.rotRBtn.style.display = 'inline-flex';
    this.rotRBtn.style.alignItems = 'center';
    this.rotRBtn.style.gap = '3px';
    this.rotRBtn.innerHTML = `<span>${escapeHtml(tExtra('makeover.rotate'))}</span>${renderHudIcon('chevronRight', 11)}`;
    this.rotRBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.yawDeg = (this.yawDeg + 45) % 360;
      this.renderPreview();
    });

    rotRow.appendChild(this.rotLBtn);
    rotRow.appendChild(this.rotRBtn);
    centerCol.appendChild(rotRow);

    this.acceptBtn = document.createElement('button');
    this.acceptBtn.type = 'button';
    this.acceptBtn.className = 'osrs-stone-btn green';
    this.acceptBtn.style.minWidth = '144px';
    this.acceptBtn.style.maxWidth = '100%';
    this.acceptBtn.style.padding = '3px 10px';
    this.acceptBtn.style.minHeight = '28px';
    this.acceptBtn.style.fontSize = '12px';
    this.acceptBtn.textContent = t('makeover.accept');
    this.acceptBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      const snap = { ...this.appearance };
      const curMode = this.mode;
      this.hide();
      if (curMode === 'tutorial') {
        this.cb.onAccept(snap);
      } else {
        this.cb.onSalonAccept?.(curMode, snap);
      }
    });
    centerCol.appendChild(this.acceptBtn);

    // --- RIGHT COLUMN: Gender Toggle & 5 Classic Color Pickers ---
    const rightCol = document.createElement('div');
    this.rightCol = rightCol;
    rightCol.style.display = 'flex';
    rightCol.style.flexDirection = 'column';
    rightCol.style.gap = '6px';
    rightCol.style.minWidth = '0';

    const genderRow = document.createElement('div');
    genderRow.style.display = 'grid';
    genderRow.style.gridTemplateColumns = '1fr 1fr';
    genderRow.style.gap = '4px';

    this.maleBtn = document.createElement('button');
    this.maleBtn.type = 'button';
    this.maleBtn.dataset.makeoverCtrl = 'genderMale';
    this.maleBtn.className = 'osrs-stone-btn active';
    this.maleBtn.textContent = tExtra('makeover.male');
    this.maleBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.appearance.gender = 0;
      this.syncUi();
    });

    this.femaleBtn = document.createElement('button');
    this.femaleBtn.type = 'button';
    this.femaleBtn.dataset.makeoverCtrl = 'genderFemale';
    this.femaleBtn.className = 'osrs-stone-btn';
    this.femaleBtn.textContent = tExtra('makeover.female');
    this.femaleBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.appearance.gender = 1;
      this.appearance.beardStyle = 0;
      this.syncUi();
    });

    genderRow.appendChild(this.maleBtn);
    genderRow.appendChild(this.femaleBtn);
    rightCol.appendChild(genderRow);

    this.colorTitleEl = document.createElement('div');
    this.colorTitleEl.className = 'osrs-b12 osrs-shadow';
    this.colorTitleEl.style.textAlign = 'center';
    this.colorTitleEl.style.color = '#FFFF00';
    this.colorTitleEl.style.marginTop = '2px';
    this.colorTitleEl.textContent = tExtra('makeover.colours');
    rightCol.appendChild(this.colorTitleEl);

    rightCol.appendChild(
      this.createColorRow(t('makeover.skin'), 'skinColor', SKIN_COLORS, (dir) => {
        this.appearance.skinColor = (this.appearance.skinColor + dir + SKIN_COLORS.length) % SKIN_COLORS.length;
      })
    );
    rightCol.appendChild(
      this.createColorRow(t('makeover.hair'), 'hairColor', HAIR_COLORS, (dir) => {
        this.appearance.hairColor = (this.appearance.hairColor + dir + HAIR_COLORS.length) % HAIR_COLORS.length;
      })
    );
    rightCol.appendChild(
      this.createColorRow(t('makeover.torso'), 'torsoColor', TORSO_COLORS, (dir) => {
        this.appearance.torsoColor = (this.appearance.torsoColor + dir + TORSO_COLORS.length) % TORSO_COLORS.length;
      })
    );
    rightCol.appendChild(
      this.createColorRow(t('makeover.legs'), 'legsColor', LEGS_COLORS, (dir) => {
        this.appearance.legsColor = (this.appearance.legsColor + dir + LEGS_COLORS.length) % LEGS_COLORS.length;
      })
    );
    rightCol.appendChild(
      this.createColorRow(tExtra('makeover.feet'), 'feetColor', FEET_COLORS, (dir) => {
        this.appearance.feetColor = (this.appearance.feetColor + dir + FEET_COLORS.length) % FEET_COLORS.length;
      })
    );

    body.appendChild(leftCol);
    body.appendChild(centerCol);
    body.appendChild(rightCol);
    this.root.appendChild(body);
    this.hostStage.appendChild(this.root);

    this.resizeHandler = () => this.applyResponsiveLayout();
    window.addEventListener('resize', this.resizeHandler);

    this.unsubLang = onLangChange(() => {
      this.applyLocaleLabels();
      this.syncUi();
    });

    this.applyResponsiveLayout();
    this.syncUi();
  }

  private applyResponsiveLayout(): void {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
    const narrow = vw <= 540;
    if (narrow) {
      this.root.style.width = 'min(500px, calc(100vw - 12px))';
      this.root.style.maxWidth = 'calc(100% - 12px)';
      this.root.style.height = 'auto';
      this.root.style.maxHeight = 'calc(100dvh - 16px)';
      this.root.style.overflowX = 'hidden';
      this.root.style.overflowY = 'hidden';

      this.bodyEl.style.display = 'flex';
      this.bodyEl.style.flexDirection = 'column';
      this.bodyEl.style.alignItems = 'stretch';
      this.bodyEl.style.gap = '8px';
      this.bodyEl.style.padding = '8px';
      this.bodyEl.style.overflowY = 'auto';
      this.bodyEl.style.overflowX = 'hidden';

      this.centerCol.style.order = '-1';
      this.leftCol.style.width = '100%';
      this.centerCol.style.width = '100%';
      this.rightCol.style.width = '100%';
      this.previewWrap.style.width = '144px';
      this.previewWrap.style.height = '172px';
      this.subtitleSpan.style.display = this.mode === 'tutorial' && vw <= 430 ? 'none' : '';
    } else {
      this.root.style.width = 'min(504px, calc(100% - 12px))';
      this.root.style.maxWidth = 'calc(100% - 12px)';
      this.root.style.height = 'min(334px, calc(100% - 12px))';
      this.root.style.maxHeight = 'calc(100dvh - 16px)';
      this.root.style.overflowX = 'hidden';
      this.root.style.overflowY = 'hidden';

      this.bodyEl.style.display = 'grid';
      this.bodyEl.style.gridTemplateColumns = 'minmax(0, 144px) minmax(0, 1fr) minmax(0, 150px)';
      this.bodyEl.style.flexDirection = '';
      this.bodyEl.style.alignItems = 'center';
      this.bodyEl.style.gap = '8px';
      this.bodyEl.style.padding = '8px 10px';
      this.bodyEl.style.overflowY = 'auto';
      this.bodyEl.style.overflowX = 'hidden';

      this.centerCol.style.order = '';
      this.leftCol.style.width = '';
      this.centerCol.style.width = '';
      this.rightCol.style.width = '';
      this.previewWrap.style.width = '160px';
      this.previewWrap.style.height = '196px';
      this.subtitleSpan.style.display = '';
    }
  }

  private applyLocaleLabels(): void {
    this.leftTitleEl.textContent = tExtra('makeover.design');
    this.colorTitleEl.textContent = tExtra('makeover.colours');
    this.randBtn.innerHTML = `${renderHudIcon('shuffle', 12)}<span>${escapeHtml(tExtra('makeover.randomize'))}</span>`;
    this.rotLBtn.innerHTML = `${renderHudIcon('chevronLeft', 11)}<span>${escapeHtml(tExtra('makeover.rotate'))}</span>`;
    this.rotRBtn.innerHTML = `<span>${escapeHtml(tExtra('makeover.rotate'))}</span>${renderHudIcon('chevronRight', 11)}`;
    this.maleBtn.textContent = tExtra('makeover.male');
    this.femaleBtn.textContent = tExtra('makeover.female');
    this.skipTutorialBtn.textContent = t('settings.skipTutorialNow');
    this.skipTutorialBtn.title = tExtra('makeover.skipTip');
    this.closeBtn.setAttribute('aria-label', tExtra('common.close'));
    this.closeBtn.title = tExtra('common.close');

    const setTitle = (k: string, text: string) => {
      const el = this.partTitles.get(k);
      if (el) el.textContent = text;
    };
    setTitle('hairStyle', tExtra('makeover.headHair'));
    setTitle('beardStyle', tExtra('makeover.jawBeard'));
    setTitle('torsoStyle', t('makeover.torso'));
    setTitle('legsStyle', t('makeover.legs'));

    const setColTitle = (k: string, text: string) => {
      const el = this.colorTitles.get(k);
      if (el) el.textContent = text;
    };
    setColTitle('skinColor', t('makeover.skin'));
    setColTitle('hairColor', t('makeover.hair'));
    setColTitle('torsoColor', t('makeover.torso'));
    setColTitle('legsColor', t('makeover.legs'));
    setColTitle('feetColor', tExtra('makeover.feet'));

    if (this.mode === 'tutorial') {
      this.titleSpan.textContent = t('makeover.title');
      this.subtitleSpan.textContent = 'Tutorial Island';
      this.acceptBtn.textContent = t('makeover.accept');
    } else {
      this.titleSpan.textContent =
        this.mode === 'hair'
          ? 'Falador Hairdresser'
          : this.mode === 'clothes'
            ? "Thessalia's Fine Clothes"
            : 'Makeover Mage';
      this.subtitleSpan.textContent =
        this.costGp > 0 ? `${tExtra('makeover.fee')}: ${formatNumber(this.costGp)} gp` : tExtra('makeover.free');
      this.acceptBtn.textContent =
        this.costGp > 0 ? `${tExtra('common.confirm')} (${formatNumber(this.costGp)} gp)` : tExtra('common.confirm');
    }
  }

  private createCyclerRow(
    title: string,
    key: string,
    getLabel: () => string,
    onStep: (dir: -1 | 1) => void
  ): HTMLDivElement {
    const wrap = document.createElement('div');
    wrap.style.background = '#383026';
    wrap.style.border = '1px solid #14110d';
    wrap.style.padding = '3px 5px';

    const head = document.createElement('div');
    head.className = 'osrs-p11 osrs-shadow';
    head.style.color = '#FF981F';
    head.style.textAlign = 'center';
    head.textContent = title;
    this.partTitles.set(key, head);
    wrap.appendChild(head);

    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.alignItems = 'center';
    row.style.justifyContent = 'space-between';
    row.style.marginTop = '2px';

    const prev = document.createElement('button');
    prev.type = 'button';
    prev.dataset.makeoverCtrl = `${key}:prev`;
    prev.className = 'osrs-stone-btn';
    prev.style.padding = '2px 4px';
    prev.style.display = 'inline-flex';
    prev.style.alignItems = 'center';
    prev.innerHTML = renderHudIcon('chevronLeft', 11);
    prev.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      onStep(-1);
      this.syncUi();
    });

    const lbl = document.createElement('span');
    lbl.className = 'osrs-p11 osrs-shadow';
    lbl.style.color = '#FFFFFF';
    lbl.textContent = getLabel();
    this.partLabels.set(key, lbl);

    const next = document.createElement('button');
    next.type = 'button';
    next.dataset.makeoverCtrl = `${key}:next`;
    next.className = 'osrs-stone-btn';
    next.style.padding = '2px 4px';
    next.style.display = 'inline-flex';
    next.style.alignItems = 'center';
    next.innerHTML = renderHudIcon('chevronRight', 11);
    next.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      onStep(1);
      this.syncUi();
    });

    row.appendChild(prev);
    row.appendChild(lbl);
    row.appendChild(next);
    wrap.appendChild(row);
    return wrap;
  }

  private createColorRow(
    title: string,
    key: keyof Pick<PlayerAppearance, 'skinColor' | 'hairColor' | 'torsoColor' | 'legsColor' | 'feetColor'>,
    palette: readonly string[],
    onStep: (dir: -1 | 1) => void
  ): HTMLDivElement {
    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.alignItems = 'center';
    row.style.justifyContent = 'space-between';
    row.style.background = '#383026';
    row.style.border = '1px solid #14110d';
    row.style.padding = '2px 4px';

    const prev = document.createElement('button');
    prev.type = 'button';
    prev.dataset.makeoverCtrl = `${key}:prev`;
    prev.className = 'osrs-stone-btn';
    prev.style.padding = '2px 4px';
    prev.style.display = 'inline-flex';
    prev.style.alignItems = 'center';
    prev.innerHTML = renderHudIcon('chevronLeft', 11);
    prev.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      onStep(-1);
      this.syncUi();
    });

    const mid = document.createElement('div');
    mid.style.display = 'flex';
    mid.style.alignItems = 'center';
    mid.style.gap = '5px';

    const swatch = document.createElement('div');
    swatch.style.width = '14px';
    swatch.style.height = '14px';
    swatch.style.border = '1px solid #000000';
    swatch.style.background = palette[this.appearance[key]] ?? palette[0];
    this.colorSwatches.set(key, swatch);

    const name = document.createElement('span');
    name.className = 'osrs-p11 osrs-shadow';
    name.style.color = '#E6D8B5';
    name.textContent = title;
    this.colorTitles.set(key, name);

    mid.appendChild(swatch);
    mid.appendChild(name);

    const next = document.createElement('button');
    next.type = 'button';
    next.dataset.makeoverCtrl = `${key}:next`;
    next.className = 'osrs-stone-btn';
    next.style.padding = '2px 4px';
    next.style.display = 'inline-flex';
    next.style.alignItems = 'center';
    next.innerHTML = renderHudIcon('chevronRight', 11);
    next.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      onStep(1);
      this.syncUi();
    });

    row.appendChild(prev);
    row.appendChild(mid);
    row.appendChild(next);
    return row;
  }

  getPreviewCanvas(): HTMLCanvasElement {
    return this.preview3dCanvas;
  }

  setExternal3dPreview(enabled: boolean): void {
    this.useExternal3dPreview = enabled;
    this.fallback2dCanvas.style.display = enabled ? 'none' : 'block';
    if (!enabled) this.renderPreview();
  }

  open(initial?: PlayerAppearance): void {
    this.mode = 'tutorial';
    this.costGp = 0;
    this.skipTutorialBtn.style.display = 'inline-flex';
    this.skipTutorialBtn.disabled = false;
    this.closeBtn.style.display = 'none';
    this.applyLocaleLabels();
    this.applyResponsiveLayout();
    this.yawDeg = 0;
    this.appearance = initial ? { ...initial } : { ...DEFAULT_APPEARANCE };
    this.visible = true;
    if (!this.root.isConnected) {
      this.hostStage.appendChild(this.root);
    }
    this.root.style.display = 'flex';
    this.syncUi();
  }

  openSalon(mode: 'hair' | 'clothes' | 'makeover', costGp: number, initial?: PlayerAppearance): void {
    this.mode = mode;
    this.costGp = Math.max(0, costGp);
    this.skipTutorialBtn.style.display = 'none';
    this.closeBtn.style.display = 'inline-flex';
    this.applyLocaleLabels();
    this.applyResponsiveLayout();
    this.yawDeg = 0;
    this.appearance = initial ? { ...initial } : { ...DEFAULT_APPEARANCE };
    this.visible = true;
    if (!this.root.isConnected) {
      this.hostStage.appendChild(this.root);
    }
    this.root.style.display = 'flex';
    this.syncUi();
  }

  hide(): void {
    this.visible = false;
    this.root.style.display = 'none';
  }

  isOpen(): boolean {
    return this.visible;
  }

  private syncUi(): void {
    this.maleBtn.classList.toggle('active', this.appearance.gender === 0);
    this.femaleBtn.classList.toggle('active', this.appearance.gender === 1);
    this.beardRow.style.opacity = this.appearance.gender === 1 ? '0.45' : '1';

    const setLbl = (k: string, text: string) => {
      const el = this.partLabels.get(k);
      if (el) el.textContent = text;
    };
    setLbl('hairStyle', tExtra(HAIR_KEYS[this.appearance.hairStyle] ?? 'makeover.hairShort'));
    setLbl(
      'beardStyle',
      this.appearance.gender === 1
        ? tExtra('makeover.none')
        : tExtra(BEARD_KEYS[this.appearance.beardStyle] ?? 'makeover.beardClean')
    );
    setLbl('torsoStyle', tExtra(TORSO_KEYS[this.appearance.torsoStyle] ?? 'makeover.torsoTunic'));
    setLbl('legsStyle', tExtra(LEGS_KEYS[this.appearance.legsStyle] ?? 'makeover.legsTrousers'));

    const setSwatch = (k: string, col: string) => {
      const el = this.colorSwatches.get(k);
      if (el) el.style.background = col;
    };
    setSwatch('skinColor', SKIN_COLORS[this.appearance.skinColor] ?? SKIN_COLORS[0]);
    setSwatch('hairColor', HAIR_COLORS[this.appearance.hairColor] ?? HAIR_COLORS[0]);
    setSwatch('torsoColor', TORSO_COLORS[this.appearance.torsoColor] ?? TORSO_COLORS[0]);
    setSwatch('legsColor', LEGS_COLORS[this.appearance.legsColor] ?? LEGS_COLORS[0]);
    setSwatch('feetColor', FEET_COLORS[this.appearance.feetColor] ?? FEET_COLORS[0]);

    this.renderPreview();
  }

  private renderPreview(): void {
    this.cb.onPreviewChange?.({ ...this.appearance }, this.yawDeg);
    if (this.useExternal3dPreview) return;

    const ctx = this.fallback2dCanvas.getContext('2d');
    if (!ctx) return;
    const W = this.fallback2dCanvas.width;
    const H = this.fallback2dCanvas.height;
    ctx.imageSmoothingEnabled = false;

    // Dark stone chamber backdrop + floor pedestal
    ctx.fillStyle = '#252019';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#383026';
    ctx.beginPath();
    ctx.ellipse(W / 2, H - 24, 52, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#5e5242';
    ctx.lineWidth = 2;
    ctx.stroke();

    const skin = SKIN_COLORS[this.appearance.skinColor] ?? SKIN_COLORS[2];
    const hair = HAIR_COLORS[this.appearance.hairColor] ?? HAIR_COLORS[0];
    const torso = TORSO_COLORS[this.appearance.torsoColor] ?? TORSO_COLORS[0];
    const legs = LEGS_COLORS[this.appearance.legsColor] ?? LEGS_COLORS[0];
    const feet = FEET_COLORS[this.appearance.feetColor] ?? FEET_COLORS[0];
    const isFemale = this.appearance.gender === 1;
    const facingBack = this.yawDeg >= 135 && this.yawDeg <= 225;
    const sideSkew = Math.sin((this.yawDeg * Math.PI) / 180) * 6;
    const cx = W / 2;

    // Shadow under feet
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(cx, H - 25, 28, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Feet / Boots
    ctx.fillStyle = feet;
    ctx.strokeStyle = '#0e0c09';
    ctx.lineWidth = 1.5;
    ctx.fillRect(cx - 18 + sideSkew * 0.3, H - 36, 14, 12);
    ctx.strokeRect(cx - 18 + sideSkew * 0.3, H - 36, 14, 12);
    ctx.fillRect(cx + 4 + sideSkew * 0.3, H - 36, 14, 12);
    ctx.strokeRect(cx + 4 + sideSkew * 0.3, H - 36, 14, 12);

    // Legs (classic tapered OSRS trousers or skirt — synced 1:1 with 3D Wear_LegsSkirt!)
    ctx.fillStyle = legs;
    if (this.appearance.legsStyle === 3) {
      ctx.beginPath();
      ctx.moveTo(cx - 15, H - 86);
      ctx.lineTo(cx + 15, H - 86);
      ctx.lineTo(cx + 21, H - 35);
      ctx.lineTo(cx - 21, H - 35);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillRect(cx - 16, H - 86, 13, 52);
      ctx.strokeRect(cx - 16, H - 86, 13, 52);
      ctx.fillRect(cx + 3, H - 86, 13, 52);
      ctx.strokeRect(cx + 3, H - 86, 13, 52);
    }

    // Arms & Mitten Hands
    const shoulderW = isFemale ? 20 : 25;
    ctx.fillStyle = this.appearance.torsoStyle === 1 ? skin : torso;
    ctx.fillRect(cx - shoulderW - 9, H - 134, 10, 44);
    ctx.strokeRect(cx - shoulderW - 9, H - 134, 10, 44);
    ctx.fillRect(cx + shoulderW - 1, H - 134, 10, 44);
    ctx.strokeRect(cx + shoulderW - 1, H - 134, 10, 44);

    // Hands
    ctx.fillStyle = skin;
    ctx.fillRect(cx - shoulderW - 9, H - 91, 10, 10);
    ctx.strokeRect(cx - shoulderW - 9, H - 91, 10, 10);
    ctx.fillRect(cx + shoulderW - 1, H - 91, 10, 10);
    ctx.strokeRect(cx + shoulderW - 1, H - 91, 10, 10);

    // Tapered OSRS Trapezoid Torso
    const waistW = isFemale ? 13 : 16;
    ctx.fillStyle = torso;
    ctx.beginPath();
    ctx.moveTo(cx - shoulderW, H - 136);
    ctx.lineTo(cx + shoulderW, H - 136);
    ctx.lineTo(cx + waistW, H - 84);
    ctx.lineTo(cx - waistW, H - 84);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle chest V / collar detail
    if (this.appearance.torsoStyle === 2 || this.appearance.torsoStyle === 3) {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(cx - 2, H - 132, 4, 46);
    }

    // Neck & Faceted OSRS Head
    ctx.fillStyle = skin;
    ctx.fillRect(cx - 5, H - 144, 10, 10);
    ctx.beginPath();
    ctx.moveTo(cx - 12, H - 170);
    ctx.lineTo(cx + 12, H - 170);
    ctx.lineTo(cx + 13, H - 150);
    ctx.lineTo(cx + 7, H - 141);
    ctx.lineTo(cx - 7, H - 141);
    ctx.lineTo(cx - 13, H - 150);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Hair Styles
    if (this.appearance.hairStyle !== 4) {
      ctx.fillStyle = hair;
      if (this.appearance.hairStyle === 0) {
        // Short classic crop
        ctx.fillRect(cx - 13, H - 175, 26, 10);
        if (facingBack) ctx.fillRect(cx - 13, H - 166, 26, 18);
      } else if (this.appearance.hairStyle === 1) {
        // Long flowing
        ctx.fillRect(cx - 15, H - 175, 30, 10);
        ctx.fillRect(cx - 16, H - 166, 6, 30);
        ctx.fillRect(cx + 10, H - 166, 6, 30);
        if (facingBack) ctx.fillRect(cx - 15, H - 166, 30, 34);
      } else if (this.appearance.hairStyle === 2) {
        // Spiky
        ctx.beginPath();
        ctx.moveTo(cx - 13, H - 167);
        ctx.lineTo(cx - 10, H - 181);
        ctx.lineTo(cx - 4, H - 172);
        ctx.lineTo(cx, H - 183);
        ctx.lineTo(cx + 5, H - 172);
        ctx.lineTo(cx + 11, H - 180);
        ctx.lineTo(cx + 13, H - 167);
        ctx.closePath();
        ctx.fill();
      } else if (this.appearance.hairStyle === 3) {
        // Ponytail
        ctx.fillRect(cx - 13, H - 175, 26, 10);
        ctx.fillRect(cx + (facingBack ? -4 : 11), H - 166, 8, 26);
      }
      ctx.strokeRect(cx - 13, H - 175, 26, 9);
    }

    // Face eyes & Beard (when not facing straight back)
    if (!facingBack) {
      ctx.fillStyle = '#181410';
      ctx.fillRect(cx - 7 + sideSkew * 0.5, H - 158, 3, 3);
      ctx.fillRect(cx + 4 + sideSkew * 0.5, H - 158, 3, 3);
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(cx - 1 + sideSkew * 0.5, H - 154, 2, 4);

      if (this.appearance.gender === 0 && this.appearance.beardStyle > 0) {
        ctx.fillStyle = hair;
        if (this.appearance.beardStyle === 1) {
          // Full classic OSRS beard
          ctx.beginPath();
          ctx.moveTo(cx - 11, H - 150);
          ctx.lineTo(cx + 11, H - 150);
          ctx.lineTo(cx + 6, H - 129);
          ctx.lineTo(cx, H - 125);
          ctx.lineTo(cx - 6, H - 129);
          ctx.closePath();
          ctx.fill();
        } else {
          // Trimmed goatee
          ctx.fillRect(cx - 7, H - 147, 14, 7);
        }
      }
    }

    // Direction compass badge at bottom of preview
    const dirs = COMPASS_DIRS_BY_LANG[getLang()];
    const dirName = dirs[Math.round(this.yawDeg / 45) % 8] ?? 'S';
    ctx.fillStyle = '#C9B992';
    ctx.font = 'bold 10px monospace';
    ctx.fillText(tExtra('makeover.facing', { dir: dirName }), 8, 14);
  }

  destroy(): void {
    this.unsubLang();
    window.removeEventListener('resize', this.resizeHandler);
    this.root.remove();
  }
}
