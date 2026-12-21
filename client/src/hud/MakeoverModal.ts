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

const BEARD_LABELS = ['Clean', 'Full Beard', 'Trimmed'] as const;
const TORSO_LABELS = ['Tunic', 'Vest', 'Shirt', 'Jerkin'] as const;
const LEGS_LABELS = ['Trousers', 'Flared', 'Breeches', 'Skirt'] as const;
const HAIR_LABELS = ['Short', 'Long', 'Spiky', 'Ponytail', 'Bald'] as const;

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
  private readonly titleSpan: HTMLSpanElement;
  private readonly subtitleSpan: HTMLSpanElement;
  private readonly skipTutorialBtn: HTMLButtonElement;
  private readonly closeBtn: HTMLButtonElement;
  private readonly acceptBtn: HTMLButtonElement;
  private readonly fallback2dCanvas: HTMLCanvasElement;
  private readonly preview3dCanvas: HTMLCanvasElement;
  private appearance: PlayerAppearance = { ...DEFAULT_APPEARANCE };
  private mode: MakeoverSalonKind = 'tutorial';
  private costGp = 0;
  private yawDeg = 0;
  private visible = false;
  private useExternal3dPreview = false;

  private partLabels = new Map<string, HTMLSpanElement>();
  private colorSwatches = new Map<string, HTMLDivElement>();
  private maleBtn!: HTMLButtonElement;
  private femaleBtn!: HTMLButtonElement;
  private beardRow!: HTMLDivElement;

  constructor(private readonly hostStage: HTMLElement, private readonly cb: MakeoverCallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'osrs-modal-window osrs-modal-surface osrs-makeover-modal';
    this.root.style.display = 'none';

    const titlebar = document.createElement('div');
    titlebar.className = 'osrs-modal-titlebar';
    this.titleSpan = document.createElement('span');
    this.titleSpan.textContent = 'Design Your Character';
    const rightHdr = document.createElement('div');
    rightHdr.style.display = 'flex';
    rightHdr.style.alignItems = 'center';
    rightHdr.style.gap = '6px';
    this.subtitleSpan = document.createElement('span');
    this.subtitleSpan.className = 'osrs-p11';
    this.subtitleSpan.style.color = '#C9B992';
    this.subtitleSpan.textContent = 'Tutorial Island';
    this.skipTutorialBtn = document.createElement('button');
    this.skipTutorialBtn.type = 'button';
    this.skipTutorialBtn.className = 'osrs-stone-btn osrs-skip-tutorial-banner-btn';
    this.skipTutorialBtn.dataset.skipTutorialBtn = 'makeover';
    this.skipTutorialBtn.textContent = 'Skip Tutorial';
    this.skipTutorialBtn.title = 'Skip Tutorial Island and go straight to Lumbridge';
    this.skipTutorialBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.skipTutorialBtn.disabled = true;
      this.hide();
      this.cb.onSkipTutorial?.();
    });
    this.closeBtn = document.createElement('button');
    this.closeBtn.type = 'button';
    this.closeBtn.className = 'osrs-close-x';
    this.closeBtn.textContent = 'X';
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

    // --- LEFT COLUMN: Appearance Style Cyclers ---
    const leftCol = document.createElement('div');
    leftCol.style.display = 'flex';
    leftCol.style.flexDirection = 'column';
    leftCol.style.gap = '7px';

    const leftTitle = document.createElement('div');
    leftTitle.className = 'osrs-b12 osrs-shadow';
    leftTitle.style.textAlign = 'center';
    leftTitle.style.color = '#FFFF00';
    leftTitle.textContent = 'Design';
    leftCol.appendChild(leftTitle);

    leftCol.appendChild(
      this.createCyclerRow('Head / Hair', 'hairStyle', () => HAIR_LABELS[this.appearance.hairStyle] ?? 'Short', (dir) => {
        this.appearance.hairStyle = (this.appearance.hairStyle + dir + HAIR_STYLE_NAMES.length) % HAIR_STYLE_NAMES.length;
      })
    );

    this.beardRow = this.createCyclerRow('Jaw / Beard', 'beardStyle', () => BEARD_LABELS[this.appearance.beardStyle] ?? 'Clean', (dir) => {
      if (this.appearance.gender === 1) return;
      this.appearance.beardStyle = (this.appearance.beardStyle + dir + BEARD_LABELS.length) % BEARD_LABELS.length;
    });
    leftCol.appendChild(this.beardRow);

    leftCol.appendChild(
      this.createCyclerRow('Torso', 'torsoStyle', () => TORSO_LABELS[this.appearance.torsoStyle] ?? 'Tunic', (dir) => {
        this.appearance.torsoStyle = (this.appearance.torsoStyle + dir + TORSO_LABELS.length) % TORSO_LABELS.length;
      })
    );

    leftCol.appendChild(
      this.createCyclerRow('Legs', 'legsStyle', () => LEGS_LABELS[this.appearance.legsStyle] ?? 'Trousers', (dir) => {
        this.appearance.legsStyle = (this.appearance.legsStyle + dir + LEGS_LABELS.length) % LEGS_LABELS.length;
      })
    );

    // Randomize button
    const randBtn = document.createElement('button');
    randBtn.type = 'button';
    randBtn.className = 'osrs-stone-btn';
    randBtn.style.marginTop = '4px';
    randBtn.textContent = 'Randomize';
    randBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.appearance = {
        gender: this.appearance.gender,
        hairStyle: Math.floor(Math.random() * HAIR_STYLE_NAMES.length),
        beardStyle: this.appearance.gender === 0 ? Math.floor(Math.random() * BEARD_LABELS.length) : 0,
        torsoStyle: Math.floor(Math.random() * TORSO_LABELS.length),
        legsStyle: Math.floor(Math.random() * LEGS_LABELS.length),
        skinColor: Math.floor(Math.random() * SKIN_COLORS.length),
        hairColor: Math.floor(Math.random() * HAIR_COLORS.length),
        torsoColor: Math.floor(Math.random() * TORSO_COLORS.length),
        legsColor: Math.floor(Math.random() * LEGS_COLORS.length),
        feetColor: Math.floor(Math.random() * FEET_COLORS.length),
      };
      this.syncUi();
    });
    leftCol.appendChild(randBtn);

    // --- CENTER COLUMN: Live Character Preview + Rotate + Accept ---
    const centerCol = document.createElement('div');
    centerCol.style.display = 'flex';
    centerCol.style.flexDirection = 'column';
    centerCol.style.alignItems = 'center';
    centerCol.style.gap = '6px';

    const previewWrap = document.createElement('div');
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

    const rotL = document.createElement('button');
    rotL.type = 'button';
    rotL.className = 'osrs-stone-btn';
    rotL.textContent = '◄ Rotate';
    rotL.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.yawDeg = (this.yawDeg - 45 + 360) % 360;
      this.renderPreview();
    });

    const rotR = document.createElement('button');
    rotR.type = 'button';
    rotR.className = 'osrs-stone-btn';
    rotR.textContent = 'Rotate ►';
    rotR.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.yawDeg = (this.yawDeg + 45) % 360;
      this.renderPreview();
    });

    rotRow.appendChild(rotL);
    rotRow.appendChild(rotR);
    centerCol.appendChild(rotRow);

    this.acceptBtn = document.createElement('button');
    this.acceptBtn.type = 'button';
    this.acceptBtn.className = 'osrs-stone-btn green';
    this.acceptBtn.style.width = '144px';
    this.acceptBtn.style.height = '28px';
    this.acceptBtn.style.fontSize = '12px';
    this.acceptBtn.textContent = 'Accept';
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
    rightCol.style.display = 'flex';
    rightCol.style.flexDirection = 'column';
    rightCol.style.gap = '6px';

    const genderRow = document.createElement('div');
    genderRow.style.display = 'grid';
    genderRow.style.gridTemplateColumns = '1fr 1fr';
    genderRow.style.gap = '4px';

    this.maleBtn = document.createElement('button');
    this.maleBtn.type = 'button';
    this.maleBtn.className = 'osrs-stone-btn active';
    this.maleBtn.textContent = '♂ Male';
    this.maleBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.appearance.gender = 0;
      this.syncUi();
    });

    this.femaleBtn = document.createElement('button');
    this.femaleBtn.type = 'button';
    this.femaleBtn.className = 'osrs-stone-btn';
    this.femaleBtn.textContent = '♀ Female';
    this.femaleBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.appearance.gender = 1;
      this.appearance.beardStyle = 0;
      this.syncUi();
    });

    genderRow.appendChild(this.maleBtn);
    genderRow.appendChild(this.femaleBtn);
    rightCol.appendChild(genderRow);

    const colorTitle = document.createElement('div');
    colorTitle.className = 'osrs-b12 osrs-shadow';
    colorTitle.style.textAlign = 'center';
    colorTitle.style.color = '#FFFF00';
    colorTitle.style.marginTop = '2px';
    colorTitle.textContent = 'Colours';
    rightCol.appendChild(colorTitle);

    rightCol.appendChild(
      this.createColorRow('Skin', 'skinColor', SKIN_COLORS, (dir) => {
        this.appearance.skinColor = (this.appearance.skinColor + dir + SKIN_COLORS.length) % SKIN_COLORS.length;
      })
    );
    rightCol.appendChild(
      this.createColorRow('Hair', 'hairColor', HAIR_COLORS, (dir) => {
        this.appearance.hairColor = (this.appearance.hairColor + dir + HAIR_COLORS.length) % HAIR_COLORS.length;
      })
    );
    rightCol.appendChild(
      this.createColorRow('Torso', 'torsoColor', TORSO_COLORS, (dir) => {
        this.appearance.torsoColor = (this.appearance.torsoColor + dir + TORSO_COLORS.length) % TORSO_COLORS.length;
      })
    );
    rightCol.appendChild(
      this.createColorRow('Legs', 'legsColor', LEGS_COLORS, (dir) => {
        this.appearance.legsColor = (this.appearance.legsColor + dir + LEGS_COLORS.length) % LEGS_COLORS.length;
      })
    );
    rightCol.appendChild(
      this.createColorRow('Feet', 'feetColor', FEET_COLORS, (dir) => {
        this.appearance.feetColor = (this.appearance.feetColor + dir + FEET_COLORS.length) % FEET_COLORS.length;
      })
    );

    body.appendChild(leftCol);
    body.appendChild(centerCol);
    body.appendChild(rightCol);
    this.root.appendChild(body);
    this.hostStage.appendChild(this.root);

    this.syncUi();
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
    wrap.appendChild(head);

    const row = document.createElement('div');
    row.style.display = 'flex';
    row.style.alignItems = 'center';
    row.style.justifyContent = 'space-between';
    row.style.marginTop = '2px';

    const prev = document.createElement('button');
    prev.type = 'button';
    prev.className = 'osrs-stone-btn';
    prev.style.padding = '1px 6px';
    prev.textContent = '<';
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
    next.className = 'osrs-stone-btn';
    next.style.padding = '1px 6px';
    next.textContent = '>';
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
    prev.className = 'osrs-stone-btn';
    prev.style.padding = '1px 5px';
    prev.textContent = '<';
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

    mid.appendChild(swatch);
    mid.appendChild(name);

    const next = document.createElement('button');
    next.type = 'button';
    next.className = 'osrs-stone-btn';
    next.style.padding = '1px 5px';
    next.textContent = '>';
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
    this.titleSpan.textContent = 'Design Your Character';
    this.subtitleSpan.textContent = 'Tutorial Island';
    this.skipTutorialBtn.style.display = 'inline-flex';
    this.skipTutorialBtn.disabled = false;
    this.closeBtn.style.display = 'none';
    this.acceptBtn.textContent = 'Accept';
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
    this.titleSpan.textContent =
      mode === 'hair'
        ? 'Falador Hairdresser'
        : mode === 'clothes'
          ? "Thessalia's Fine Clothes"
          : 'Makeover Mage';
    this.subtitleSpan.textContent = this.costGp > 0 ? `Fee: ${this.costGp.toLocaleString('en-US')} gp` : 'Free';
    this.closeBtn.style.display = 'inline-flex';
    this.acceptBtn.textContent = this.costGp > 0 ? `Confirm (${this.costGp} gp)` : 'Confirm';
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
    setLbl('hairStyle', HAIR_LABELS[this.appearance.hairStyle] ?? 'Short');
    setLbl('beardStyle', this.appearance.gender === 1 ? 'None' : BEARD_LABELS[this.appearance.beardStyle] ?? 'Clean');
    setLbl('torsoStyle', TORSO_LABELS[this.appearance.torsoStyle] ?? 'Tunic');
    setLbl('legsStyle', LEGS_LABELS[this.appearance.legsStyle] ?? 'Trousers');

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

    // Legs (classic tapered OSRS trousers or skirt!)
    ctx.fillStyle = legs;
    if (this.appearance.legsStyle === 3 || isFemale) {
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
    const dirs = ['S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE'];
    const dirName = dirs[Math.round(this.yawDeg / 45) % 8] ?? 'S';
    ctx.fillStyle = '#C9B992';
    ctx.font = 'bold 10px monospace';
    ctx.fillText(`Facing: ${dirName}`, 8, 14);
  }

  destroy(): void {
    this.root.remove();
  }
}
