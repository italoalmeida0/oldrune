// Interactive Dynamic World Map Modal (Full 1024x1024x3 F2P Gielinor Continent + 12+ Underground Dungeons!)
// - Dungeon Area Selector Dropdown (Gielinor Surface + all Dungeons & Runecrafting Altars!)
// - Floor/Plane Selector (F0 / F1 / F2)
// - 24+ Authentic Circular OSRS Facility Icons (drawMapFacilityIcon) + Yellow Hover Tooltips
// - All 25 Quests Stars with Completed Status & Hide Done Quests Toggle
// - NW_DIAG / NE_DIAG Diagonal Walls, Hedges, Low Stone, Archways & Stiles
// - Clickable Overview Inset Minimap, Key/Labels Toggles & Viewport-Clamped Region Labels!

import {
  CAVERN_REGION_BOUNDS,
  GravestoneSummary,
  isInsideCavernBounds,
  LUMBRIDGE_SPAWN,
  OVERLAY_COLORS,
  PLANES,
  Plane,
  TileOverlay,
  TileOverlayId,
  TileUnderlayId,
  UNDERLAY_COLORS,
  WORLD_SIZE,
} from '../../../shared/types.js';
import { NPC_SPAWNS } from '../../../shared/npcs.js';
import { QUESTS, QuestId } from '../../../shared/quests.js';
import { ALTAR_PORTALS, DUNGEON_PORTALS } from '../../../shared/regions/index.js';
import {
  getTileIndex,
  getZoneAt,
  REGION_MAP_LABELS,
  WorldMapData,
  ZONES,
} from '../../../shared/worldMap.js';
import { getLang, onLangChange, t, tQuest } from '../i18n/index.js';
import type { ContextMenuOption, QuestBeaconTarget } from './hudTypes.js';
import { formatGravestoneTimer } from './F2pModalsExtra.js';
import { drawMapFacilityIcon, MapFacilityKind } from './spriteAtlas.js';
import { renderHudIcon } from '../shared/hudSvgIcons.js';
import { isMobileMode } from './uiMode.js';

function hexToAbgr32(hex: string): number {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  const v = parseInt(clean, 16);
  const r = (v >> 16) & 0xff;
  const g = (v >> 8) & 0xff;
  const b = v & 0xff;
  return ((0xff << 24) | (b << 16) | (g << 8) | r) >>> 0;
}

function buildAbgrTable(colors: Record<number, string>, fallbackHex: string): Uint32Array {
  const lut = new Uint32Array(256);
  const fb = hexToAbgr32(fallbackHex);
  lut.fill(fb);
  for (const [k, hex] of Object.entries(colors)) {
    const idx = Number(k);
    if (idx >= 0 && idx < 256) lut[idx] = hexToAbgr32(hex);
  }
  return lut;
}

interface MapLandmark {
  name: string;
  x: number;
  z: number;
  tier: 'region' | 'city' | 'landmark';
  category: 'region' | 'quest' | 'bank' | 'facility';
  priority: number;
  minZoom: number;
}

interface FacilityMarker {
  x: number;
  z: number;
  plane: Plane;
  kind: MapFacilityKind;
  tooltip: string;
}

interface AreaViewOption {
  id: string;
  name: string;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number } | null;
  focusX?: number;
  focusZ?: number;
}

interface RectBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function boxesOverlap(a: RectBox, b: RectBox, pad = 3): boolean {
  return !(
    a.x2 + pad < b.x1 ||
    a.x1 - pad > b.x2 ||
    a.y2 + pad < b.y1 ||
    a.y1 - pad > b.y2
  );
}

export interface WorldMapCallbacks {
  onWalkTile: (x: number, z: number) => void;
  onOpenContextMenu?: (clientX: number, clientY: number, options: ContextMenuOption[]) => void;
  onSetShortestPath?: (x: number, z: number, plane: Plane, label?: string) => void;
  onClearShortestPath?: () => void;
  onSfx?: (sound: string) => void;
}

export class WorldMapModal {
  readonly root: HTMLDivElement;
  private readonly titleEl: HTMLSpanElement;
  private readonly areaSelect: HTMLSelectElement;
  private readonly planeBtns: HTMLButtonElement[] = [];
  private readonly sidebarEl: HTMLDivElement;
  private readonly canvasWrap: HTMLDivElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly listEl: HTMLDivElement;
  private readonly searchInput: HTMLInputElement;
  private readonly footerCoords: HTMLSpanElement;
  private keyToggleBtn: HTMLButtonElement | null = null;

  private mapSize = WORLD_SIZE;
  private sourceMap: WorldMapData | null = null;
  private prebakedRgba: readonly Uint8ClampedArray[] | null = null;
  private metadataBaked = false;
  private canvasesBaked = false;
  private planeCanvases: HTMLCanvasElement[] = [];
  private unmaskedCanvas: HTMLCanvasElement | null = null;
  private landmarks: MapLandmark[] = [];
  private facilityMarkers: FacilityMarker[] = [];
  private questStars: { questId: QuestId; name: string; completeStage: number; x: number; z: number }[] = [];
  private questStages: Partial<Record<QuestId, number>> = {};
  private undergroundMaskRects: { minX: number; maxX: number; minZ: number; maxZ: number }[] = [];
  private areaOptions: AreaViewOption[] = [{ id: 'surface', name: 'Gielinor Surface', bounds: null }];
  private selectedAreaId = 'surface';
  private activePlane: Plane = 0;

  private showLabels = true;
  private showOverview = true;
  private showSidebar = true;
  private hideCompletedQuests = false;

  private visible = false;
  private playerX: number = LUMBRIDGE_SPAWN.x;
  private playerZ: number = LUMBRIDGE_SPAWN.z;
  private centerX: number = LUMBRIDGE_SPAWN.x;
  private centerZ: number = LUMBRIDGE_SPAWN.z;
  private zoom = 1.5;

  private hoverMouseX = -1;
  private hoverMouseY = -1;
  private hoveredTooltip: string | null = null;
  private shortestPath: readonly { x: number; z: number; plane: Plane }[] = [];
  private shortestPathColor = '#00E5FF';
  private questHelperTarget: QuestBeaconTarget | null = null;
  private activeGravestone: GravestoneSummary | null = null;
  private gravestoneSyncAtMs = 0;
  private tutorialRawMode = false;
  private shortestPathEnabled = true;

  private dragging = false;
  private dragPointerId: number | null = null;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragOriginCx = 0;
  private dragOriginCz = 0;
  private movedDuringDrag = false;

  private rafId: number | null = null;
  private keyHandler: (e: KeyboardEvent) => void;
  private windowPointerMoveHandler: (e: PointerEvent) => void;
  private windowPointerUpHandler: (e: PointerEvent) => void;
  private windowBlurHandler: () => void;
  private unsubLang: () => void;

  constructor(parent: HTMLElement, private readonly cb: WorldMapCallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'osrs-worldmap-overlay osrs-modal-surface hidden';

    // Titlebar
    const bar = document.createElement('div');
    bar.className = 'osrs-modal-titlebar osrs-worldmap-titlebar';

    const getWorldMapTitle = (size: number) => {
      const lang = getLang();
      const base =
        lang === 'pt-BR'
          ? 'Mapa-Múndi de Gielinor'
          : lang === 'es'
            ? 'Mapa Mundial de Gielinor'
            : 'World Map of Gielinor';
      return `${base} (${size} × ${size})`;
    };
    this.titleEl = document.createElement('span');
    this.titleEl.className = 'osrs-worldmap-title';
    this.titleEl.textContent = getWorldMapTitle(WORLD_SIZE);

    const controls = document.createElement('div');
    controls.className = 'osrs-worldmap-controls';

    // Dungeon / Area Dropdown
    this.areaSelect = document.createElement('select');
    this.areaSelect.className = 'osrs-input osrs-worldmap-select';
    this.areaSelect.title = 'Switch between Gielinor Surface and Underground Dungeons';
    this.areaSelect.addEventListener('change', () => {
      this.cb.onSfx?.('ui_click');
      this.selectArea(this.areaSelect.value);
    });
    controls.appendChild(this.areaSelect);

    // Floor / Plane selector (F0 | F1 | F2)
    for (const p of [0, 1, 2] as Plane[]) {
      const pb = document.createElement('button');
      pb.type = 'button';
      pb.className = `osrs-stone-btn${p === 0 ? ' active' : ''}`;
      pb.style.padding = '2px 5px';
      pb.textContent = `F${p}`;
      pb.title =
        p === 0 ? t('worldmap.surface') : p === 1 ? t('worldmap.floor1') : t('worldmap.floor2');
      pb.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.activePlane = p;
        this.planeBtns.forEach((b, idx) => b.classList.toggle('active', idx === p));
      });
      this.planeBtns.push(pb);
      controls.appendChild(pb);
    }

    const wmCopy = () => {
      const l = getLang();
      if (l === 'pt-BR') {
        return {
          areaTip: 'Alternar entre Superfície de Gielinor e Masmorras',
          findMe: 'Me achar',
          findMeTip: 'Centralizar no jogador',
          fullMap: 'Mapa inteiro',
          fullMapTip: 'Ajustar mapa completo',
          zoomOut: 'Diminuir zoom',
          zoomIn: 'Aumentar zoom',
          closeMap: 'Fechar Mapa Mundi',
          quest: 'Missão',
          bankGe: 'Banco / GE',
          furnace: 'Fornalha',
          anvil: 'Bigorna',
          altar: 'Altar',
          rcAltar: 'Altar RC',
          fishing: 'Pesca',
          mining: 'Mineração',
          ship: 'Navio',
          dungeon: 'Masmorra',
          hoverWalk: 'Passe o mouse · Clique para andar!',
          footerHelp: 'Arraste para mover · Roda para zoom · Clique para andar',
          keyLbl: 'Legenda',
          overviewLbl: 'Visão',
          labelsLbl: 'Rótulos',
          hideDoneLbl: 'Ocultar concl.',
          escHint: 'M / Esc p/ fechar',
          shortestHere: 'Menor Caminho aqui',
          walkHere: 'Andar até aqui',
          cancelPath: 'Cancelar',
          pathName: 'Menor Caminho',
        };
      }
      if (l === 'es') {
        return {
          areaTip: 'Cambiar entre Superficie de Gielinor y Mazmorras',
          findMe: 'Ubicarme',
          findMeTip: 'Centrar en el jugador',
          fullMap: 'Mapa completo',
          fullMapTip: 'Ajustar mapa entero',
          zoomOut: 'Alejar',
          zoomIn: 'Acercar',
          closeMap: 'Cerrar Mapa Mundi',
          quest: 'Misión',
          bankGe: 'Banco / GE',
          furnace: 'Horno',
          anvil: 'Yunque',
          altar: 'Altar',
          rcAltar: 'Altar RC',
          fishing: 'Pesca',
          mining: 'Minería',
          ship: 'Barco',
          dungeon: 'Mazmorra',
          hoverWalk: 'Pasa el cursor · ¡Clic para caminar!',
          footerHelp: 'Arrastra para mover · Rueda para zoom · Clic para caminar',
          keyLbl: 'Leyenda',
          overviewLbl: 'Vista',
          labelsLbl: 'Etiquetas',
          hideDoneLbl: 'Ocultar comp.',
          escHint: 'M / Esc cerrar',
          shortestHere: 'Ruta Más Corta aquí',
          walkHere: 'Caminar aquí',
          cancelPath: 'Cancelar',
          pathName: 'Ruta Más Corta',
        };
      }
      return {
        areaTip: 'Switch between Gielinor Surface and Underground Dungeons',
        findMe: 'Find Me',
        findMeTip: 'Center on player',
        fullMap: 'Full Map',
        fullMapTip: 'Fit whole map',
        zoomOut: 'Zoom Out',
        zoomIn: 'Zoom In',
        closeMap: 'Close World Map',
        quest: 'Quest',
        bankGe: 'Bank / GE',
        furnace: 'Furnace',
        anvil: 'Anvil',
        altar: 'Altar',
        rcAltar: 'RC Altar',
        fishing: 'Fishing',
        mining: 'Mining',
        ship: 'Ship',
        dungeon: 'Dungeon',
        hoverWalk: 'Hover icons · Click to walk!',
        footerHelp: 'Drag to pan · Scroll to zoom · Click map to walk',
        keyLbl: 'Key',
        overviewLbl: 'Overview',
        labelsLbl: 'Labels',
        hideDoneLbl: 'Hide Done',
        escHint: 'M / Esc to close',
        shortestHere: 'Shortest Path here',
        walkHere: 'Walk here',
        cancelPath: 'Cancel',
        pathName: 'Shortest Path',
      };
    };
    const wc = wmCopy();

    const mkBtn = (html: string, fn: () => void, title?: string, cls = 'osrs-stone-btn osrs-btn-with-icon') => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = cls;
      b.innerHTML = html;
      if (title) {
        b.title = title;
        b.setAttribute('aria-label', title);
      }
      b.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        fn();
      });
      return b;
    };

    const findMeBtn = mkBtn(
      `${renderHudIcon('recenter', 12, 'osrs-hud-svg')}<span>${wc.findMe}</span>`,
      () => this.findMe(),
      wc.findMeTip
    );
    controls.appendChild(findMeBtn);
    const fullMapBtn = mkBtn(
      `${renderHudIcon('worldMap', 12, 'osrs-hud-svg')}<span>${wc.fullMap}</span>`,
      () => this.fitWholeMap(),
      wc.fullMapTip
    );
    fullMapBtn.classList.add('osrs-wm-desktop-only');
    controls.appendChild(fullMapBtn);
    const zoomOutBtn = mkBtn(
      renderHudIcon('zoomOut', 12, 'osrs-hud-svg'),
      () => this.setZoom(this.zoom * 0.8),
      wc.zoomOut,
      'osrs-stone-btn osrs-icon-only-btn'
    );
    controls.appendChild(zoomOutBtn);
    const zoomInBtn = mkBtn(
      renderHudIcon('zoomIn', 12, 'osrs-hud-svg'),
      () => this.setZoom(this.zoom * 1.25),
      wc.zoomIn,
      'osrs-stone-btn osrs-icon-only-btn'
    );
    controls.appendChild(zoomInBtn);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'osrs-close-x osrs-wm-close-btn';
    closeBtn.innerHTML = renderHudIcon('close', 11, 'osrs-hud-svg');
    closeBtn.title = wc.closeMap;
    closeBtn.setAttribute('aria-label', wc.closeMap);
    closeBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.close();
    });
    controls.appendChild(closeBtn);

    bar.appendChild(this.titleEl);
    bar.appendChild(controls);
    this.root.appendChild(bar);

    // Body: Left landmark & Key sidebar + Right pan/zoom map canvas
    const body = document.createElement('div');
    body.className = 'osrs-worldmap-body';

    this.sidebarEl = document.createElement('div');
    this.sidebarEl.className = 'osrs-worldmap-sidebar';

    this.searchInput = document.createElement('input');
    this.searchInput.className = 'osrs-input';
    this.searchInput.placeholder = t('worldmap.search');
    this.searchInput.addEventListener('input', () => this.renderLandmarkList());
    this.sidebarEl.appendChild(this.searchInput);

    this.listEl = document.createElement('div');
    this.listEl.className = 'osrs-scroll';
    this.listEl.style.flex = '1';
    this.sidebarEl.appendChild(this.listEl);

    // Expanded Authentic Key Legend (clean 2-col non-wrapping grid — ZERO clipping!)
    const legend = document.createElement('div');
    legend.className = 'osrs-p11 osrs-shadow';
    legend.style.borderTop = '1px solid #1f1a14';
    legend.style.paddingTop = '5px';
    legend.style.flexShrink = '0';
    legend.style.fontSize = '10px';
    legend.style.lineHeight = '13px';
    legend.style.color = '#E6D8B5';
    const renderLegendHtml = (c: ReturnType<typeof wmCopy>) => `
      <div class="osrs-wm-legend-grid">
        <div class="osrs-inline-icon-lbl">${renderHudIcon('questStar', 11, 'osrs-hud-svg')}<span>${c.quest}</span></div>
        <div class="osrs-inline-icon-lbl">${renderHudIcon('priceCheck', 11, 'osrs-hud-svg')}<span>${c.bankGe}</span></div>
        <div class="osrs-inline-icon-lbl">${renderHudIcon('flameFire', 11, 'osrs-hud-svg')}<span>${c.furnace}</span></div>
        <div class="osrs-inline-icon-lbl">${renderHudIcon('anvilBar', 11, 'osrs-hud-svg')}<span>${c.anvil}</span></div>
        <div class="osrs-inline-icon-lbl">${renderHudIcon('prayerStar', 11, 'osrs-hud-svg')}<span>${c.altar}</span></div>
        <div class="osrs-inline-icon-lbl">${renderHudIcon('runeAltar', 11, 'osrs-hud-svg')}<span>${c.rcAltar}</span></div>
        <div class="osrs-inline-icon-lbl">${renderHudIcon('fishHook', 11, 'osrs-hud-svg')}<span>${c.fishing}</span></div>
        <div class="osrs-inline-icon-lbl">${renderHudIcon('pickaxeOre', 11, 'osrs-hud-svg')}<span>${c.mining}</span></div>
        <div class="osrs-inline-icon-lbl">${renderHudIcon('compass', 11, 'osrs-hud-svg')}<span>${c.ship}</span></div>
        <div class="osrs-inline-icon-lbl">${renderHudIcon('skull', 11, 'osrs-hud-svg')}<span>${c.dungeon}</span></div>
      </div>
      <div style="color:#FFFF00;margin-top:3px;font-size:9.5px">${c.hoverWalk}</div>
    `;
    legend.innerHTML = renderLegendHtml(wc);
    this.sidebarEl.appendChild(legend);

    this.canvasWrap = document.createElement('div');
    this.canvasWrap.className = 'osrs-worldmap-canvas-wrap';

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'osrs-crisp';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.display = 'block';
    this.canvas.style.touchAction = 'none';
    this.canvasWrap.appendChild(this.canvas);

    body.appendChild(this.sidebarEl);
    body.appendChild(this.canvasWrap);
    this.root.appendChild(body);

    // Footer with toggles (Key | Overview | Labels | Hide Done)
    const footer = document.createElement('div');
    footer.className = 'osrs-worldmap-footer';
    this.footerCoords = document.createElement('span');
    this.footerCoords.className = 'osrs-wm-footer-coords';
    this.footerCoords.textContent = wc.footerHelp;

    const footerToggles = document.createElement('div');
    footerToggles.className = 'osrs-wm-footer-toggles';

    const mkFooterToggle = (lbl: string, initial: boolean, onToggle: (on: boolean) => void) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `osrs-stone-btn${initial ? ' active' : ''}`;
      b.style.padding = '1px 5px';
      b.style.fontSize = '10px';
      b.style.whiteSpace = 'nowrap';
      b.textContent = lbl;
      b.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        const next = !b.classList.contains('active');
        b.classList.toggle('active', next);
        onToggle(next);
      });
      return b;
    };

    this.keyToggleBtn = mkFooterToggle(wc.keyLbl, this.showSidebar, (on) => {
      this.showSidebar = on;
      this.sidebarEl.style.display = on ? 'flex' : 'none';
    });
    const overviewBtn = mkFooterToggle(wc.overviewLbl, this.showOverview, (on) => {
      this.showOverview = on;
    });
    const labelsBtn = mkFooterToggle(wc.labelsLbl, this.showLabels, (on) => {
      this.showLabels = on;
    });
    const hideDoneBtn = mkFooterToggle(wc.hideDoneLbl, this.hideCompletedQuests, (on) => {
      this.hideCompletedQuests = on;
    });
    footerToggles.append(this.keyToggleBtn, overviewBtn, labelsBtn, hideDoneBtn);

    const keyHint = document.createElement('span');
    keyHint.className = 'osrs-wm-key-hint';
    keyHint.style.color = '#FF981F';
    keyHint.style.marginLeft = '6px';
    keyHint.textContent = wc.escHint;
    footerToggles.appendChild(keyHint);

    footer.append(this.footerCoords, footerToggles);
    this.root.appendChild(footer);

    parent.appendChild(this.root);

    this.windowPointerMoveHandler = (e: PointerEvent) => this.handleWindowPointerMove(e);
    this.windowPointerUpHandler = (e: PointerEvent) => this.handleWindowPointerUp(e);
    this.windowBlurHandler = () => {
      this.dragging = false;
      this.dragPointerId = null;
    };
    this.wireCanvasEvents();
    this.rebuildMetadata(null);
    this.renderLandmarkList();

    this.keyHandler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        target?.isContentEditable;
      if (typing) return;

      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        if (this.visible) this.close();
        else this.open();
      } else if (e.key === 'Escape' && this.visible) {
        e.preventDefault();
        this.close();
      }
    };
    window.addEventListener('keydown', this.keyHandler);

    this.unsubLang = onLangChange(() => {
      const c = wmCopy();
      this.titleEl.textContent = getWorldMapTitle(this.mapSize);
      this.areaSelect.title = c.areaTip;
      const surfaceLabel =
        getLang() === 'pt-BR'
          ? 'Superfície de Gielinor'
          : getLang() === 'es'
            ? 'Superficie de Gielinor'
            : 'Gielinor Surface (Overworld)';
      if (this.areaSelect.options[0]?.value === 'surface') {
        this.areaSelect.options[0].textContent = surfaceLabel;
      }
      if (this.areaOptions[0]?.id === 'surface') {
        this.areaOptions[0].name = surfaceLabel;
      }
      this.searchInput.placeholder = t('worldmap.search');
      findMeBtn.innerHTML = `${renderHudIcon('recenter', 12, 'osrs-hud-svg')}<span>${c.findMe}</span>`;
      findMeBtn.title = c.findMeTip;
      fullMapBtn.innerHTML = `${renderHudIcon('worldMap', 12, 'osrs-hud-svg')}<span>${c.fullMap}</span>`;
      fullMapBtn.title = c.fullMapTip;
      zoomOutBtn.title = c.zoomOut;
      zoomInBtn.title = c.zoomIn;
      closeBtn.title = c.closeMap;
      closeBtn.setAttribute('aria-label', c.closeMap);
      legend.innerHTML = renderLegendHtml(c);
      this.footerCoords.textContent = c.footerHelp;
      if (this.keyToggleBtn) this.keyToggleBtn.textContent = c.keyLbl;
      overviewBtn.textContent = c.overviewLbl;
      labelsBtn.textContent = c.labelsLbl;
      hideDoneBtn.textContent = c.hideDoneLbl;
      keyHint.textContent = c.escHint;
      if (this.planeBtns[0]) this.planeBtns[0].title = t('worldmap.surface');
      if (this.planeBtns[1]) this.planeBtns[1].title = t('worldmap.floor1');
      if (this.planeBtns[2]) this.planeBtns[2].title = t('worldmap.floor2');
    });
  }

  setQuestStages(stages: Partial<Record<QuestId, number>>): void {
    this.questStages = { ...stages };
  }

  setShortestPath(tiles: readonly { x: number; z: number; plane: Plane }[] | null, color?: string): void {
    this.shortestPath = tiles && tiles.length > 0 ? tiles : [];
    if (color) this.shortestPathColor = color;
  }

  setQuestHelperTarget(target: QuestBeaconTarget | null): void {
    this.questHelperTarget = target;
  }

  setGravestone(gravestone: GravestoneSummary | null): void {
    this.activeGravestone = gravestone;
    this.gravestoneSyncAtMs = Date.now();
  }

  setTutorialRawMode(active: boolean): void {
    this.tutorialRawMode = Boolean(active);
    if (this.tutorialRawMode) {
      this.shortestPath = [];
      this.questHelperTarget = null;
    }
  }

  setShortestPathEnabled(enabled: boolean): void {
    this.shortestPathEnabled = Boolean(enabled);
    if (!this.shortestPathEnabled) {
      this.shortestPath = [];
    }
  }

  private getSelectedArea(): AreaViewOption {
    return this.areaOptions.find((a) => a.id === this.selectedAreaId) ?? this.areaOptions[0];
  }

  private selectArea(areaId: string): void {
    this.selectedAreaId = areaId;
    this.areaSelect.value = areaId;
    const area = this.getSelectedArea();
    if (area.bounds) {
      const cx = area.focusX ?? (area.bounds.minX + area.bounds.maxX) / 2;
      const cz = area.focusZ ?? (area.bounds.minZ + area.bounds.maxZ) / 2;
      const rect = this.canvasWrap.getBoundingClientRect();
      const bw = Math.max(24, area.bounds.maxX - area.bounds.minX);
      const bh = Math.max(24, area.bounds.maxZ - area.bounds.minZ);
      const fitZoom = Math.min(
        5.5,
        Math.max(2.6, Math.min(((rect.width || 720) - 48) / bw, ((rect.height || 520) - 48) / bh))
      );
      this.activePlane = 0;
      this.planeBtns.forEach((b, idx) => b.classList.toggle('active', idx === 0));
      this.focusPoint(cx, cz, fitZoom);
    } else {
      this.fitWholeMap();
    }
  }

  private findMe(): void {
    if (this.isInsideUndergroundMask(this.playerX, this.playerZ)) {
      const match = this.areaOptions.find(
        (a) =>
          a.bounds &&
          this.playerX >= a.bounds.minX &&
          this.playerX <= a.bounds.maxX &&
          this.playerZ >= a.bounds.minZ &&
          this.playerZ <= a.bounds.maxZ
      );
      if (match) {
        this.selectedAreaId = match.id;
        this.areaSelect.value = match.id;
      }
    } else {
      this.selectedAreaId = 'surface';
      this.areaSelect.value = 'surface';
    }
    this.focusPoint(this.playerX, this.playerZ, 2.8);
  }

  private wireCanvasEvents(): void {
    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      // Check click/tap inside bottom-right Overview inset minimap first!
      if (this.showOverview && this.selectedAreaId === 'surface') {
        const rect = this.canvas.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const ovW = 112;
        const ovH = 140;
        const ovX = rect.width - ovW - 10;
        const ovY = rect.height - ovH - 10;
        if (mx >= ovX && mx <= ovX + ovW && my >= ovY && my <= ovY + ovH) {
          const surfaceSpanX = Math.min(this.mapSize, CAVERN_REGION_BOUNDS.minX);
          this.centerX = ((mx - ovX) / ovW) * surfaceSpanX;
          this.centerZ = ((my - ovY) / ovH) * this.mapSize;
          this.cb.onSfx?.('ui_click');
          return;
        }
      }
      this.dragging = true;
      this.dragPointerId = e.pointerId;
      this.movedDuringDrag = false;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
      this.dragOriginCx = this.centerX;
      this.dragOriginCz = this.centerZ;
    });

    window.addEventListener('pointermove', this.windowPointerMoveHandler);
    window.addEventListener('pointerup', this.windowPointerUpHandler);
    window.addEventListener('pointercancel', this.windowPointerUpHandler);
    window.addEventListener('blur', this.windowBlurHandler);

    this.canvas.addEventListener('pointerleave', () => {
      if (!this.dragging) {
        this.hoverMouseX = -1;
        this.hoverMouseY = -1;
        this.hoveredTooltip = null;
      }
    });

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.18 : 0.84;
        this.setZoom(this.zoom * factor);
      },
      { passive: false }
    );

    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (!this.cb.onOpenContextMenu) return;
      const tile = this.clientToTile(e.clientX, e.clientY);
      if (!tile) return;
      const isSurface = this.selectedAreaId === 'surface';
      if (isSurface && this.isInsideUndergroundMask(tile.x, tile.z)) return;
      const zName = getZoneAt(tile.x, tile.z).name;
      const lang = getLang();
      const shortestHere =
        lang === 'pt-BR' ? 'Menor Caminho aqui' : lang === 'es' ? 'Ruta Más Corta aquí' : 'Shortest Path here';
      const walkHere = lang === 'pt-BR' ? 'Andar até aqui' : lang === 'es' ? 'Caminar aquí' : 'Walk here';
      const cancelVerb = lang === 'pt-BR' ? 'Cancelar' : lang === 'es' ? 'Cancelar' : 'Cancel';
      const pathName = lang === 'pt-BR' ? 'Menor Caminho' : lang === 'es' ? 'Ruta Más Corta' : 'Shortest Path';
      const opts: ContextMenuOption[] = [];
      if (!this.tutorialRawMode && this.shortestPathEnabled && this.cb.onSetShortestPath) {
        opts.push({
          verb: shortestHere,
          targetName: zName,
          targetKind: 'scenery',
          onSelect: () => {
            this.cb.onSfx?.('ui_click');
            this.cb.onSetShortestPath?.(tile.x, tile.z, this.activePlane, zName);
          },
        });
      }
      opts.push({
        verb: walkHere,
        targetName: zName,
        targetKind: 'none',
        onSelect: () => {
          this.cb.onSfx?.('ui_click');
          this.cb.onWalkTile(tile.x, tile.z);
        },
      });
      if (!this.tutorialRawMode && this.shortestPathEnabled && this.shortestPath.length > 0 && this.cb.onClearShortestPath) {
        opts.push({
          verb: cancelVerb,
          targetName: pathName,
          targetKind: 'none',
          onSelect: () => {
            this.cb.onSfx?.('ui_click');
            this.cb.onClearShortestPath?.();
          },
        });
      }
      this.cb.onOpenContextMenu(e.clientX, e.clientY, opts);
    });
  }

  private handleWindowPointerMove(e: PointerEvent): void {
    if (!this.visible) return;
    const rect = this.canvas.getBoundingClientRect();
    this.hoverMouseX = e.clientX - rect.left;
    this.hoverMouseY = e.clientY - rect.top;

    if (this.dragging && (this.dragPointerId === null || e.pointerId === this.dragPointerId)) {
      const dx = e.clientX - this.dragStartX;
      const dy = e.clientY - this.dragStartY;
      const dragThresh = e.pointerType === 'touch' ? 8 : 4;
      if (Math.abs(dx) > dragThresh || Math.abs(dy) > dragThresh) this.movedDuringDrag = true;
      this.centerX = Math.max(0, Math.min(this.mapSize, this.dragOriginCx - dx / this.zoom));
      this.centerZ = Math.max(0, Math.min(this.mapSize, this.dragOriginCz - dy / this.zoom));
    } else if (e.pointerType !== 'touch') {
      const tile = this.clientToTile(e.clientX, e.clientY);
      if (tile) {
        const isSurface = this.selectedAreaId === 'surface';
        if (isSurface && this.isInsideUndergroundMask(tile.x, tile.z)) {
          this.footerCoords.textContent = `Open Sea (${tile.x}, ${tile.z})`;
        } else {
          const z = getZoneAt(tile.x, tile.z);
          this.footerCoords.textContent = `Tile (${tile.x}, ${tile.z}, F${this.activePlane}) — ${z.name} · Click to walk`;
        }
      }
    }
  }

  private handleWindowPointerUp(e: PointerEvent): void {
    if (!this.dragging) return;
    if (this.dragPointerId !== null && e.pointerId !== this.dragPointerId) return;
    const wasCancel = e.type === 'pointercancel';
    this.dragging = false;
    this.dragPointerId = null;
    if (!wasCancel && !this.movedDuringDrag && this.visible) {
      const tile = this.clientToTile(e.clientX, e.clientY);
      if (tile) {
        const isSurface = this.selectedAreaId === 'surface';
        if (!isSurface || !this.isInsideUndergroundMask(tile.x, tile.z)) {
          this.cb.onSfx?.('ui_click');
          this.cb.onWalkTile(tile.x, tile.z);
        }
      }
    }
  }

  private isInsideUndergroundMask(x: number, z: number): boolean {
    if (x >= CAVERN_REGION_BOUNDS.minX) return true;
    if (isInsideCavernBounds(x, z)) return true;
    for (const r of this.undergroundMaskRects) {
      if (x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ) return true;
    }
    return false;
  }

  private clientToTile(clientX: number, clientY: number): { x: number; z: number } | null {
    const rect = this.canvas.getBoundingClientRect();
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      return null;
    }
    const sx = clientX - rect.left - rect.width / 2;
    const sy = clientY - rect.top - rect.height / 2;
    const tx = Math.floor(this.centerX + sx / this.zoom);
    const tz = Math.floor(this.centerZ + sy / this.zoom);
    if (tx < 0 || tx >= this.mapSize || tz < 0 || tz >= this.mapSize) return null;
    return { x: tx, z: tz };
  }

  private setZoom(next: number): void {
    const minZoom = this.mapSize >= 1024 ? 0.52 : this.mapSize >= 512 ? 1.0 : 1.5;
    this.zoom = Math.max(minZoom, Math.min(9.0, next));
  }

  private fitWholeMap(): void {
    this.selectedAreaId = 'surface';
    this.areaSelect.value = 'surface';
    const rect = this.canvasWrap.getBoundingClientRect();
    const w = rect.width || 800;
    const h = rect.height || 600;
    const surfaceSpanX = Math.min(this.mapSize, CAVERN_REGION_BOUNDS.minX);
    this.centerX = surfaceSpanX * 0.49;
    this.centerZ = this.mapSize * 0.51;
    const fitX = (w - 28) / surfaceSpanX;
    const fitY = (h - 28) / this.mapSize;
    this.setZoom(Math.min(fitX, fitY));
  }

  private focusPoint(x: number, z: number, zoom?: number): void {
    this.centerX = x;
    this.centerZ = z;
    if (zoom) this.setZoom(zoom);
  }

  private rebuildMetadata(map: WorldMapData | null): void {
    // 1. Collect ALL underground cavern/altar/NW-void rects to mask cleanly as ocean on Overworld Map,
    //    AND sync the Dungeon Area Selector Dropdown to ALL underground realms, Wave 4/6/10 dungeons & 6 RC altars!
    const rects: { minX: number; maxX: number; minZ: number; maxZ: number }[] = [
      {
        minX: CAVERN_REGION_BOUNDS.minX,
        maxX: CAVERN_REGION_BOUNDS.maxX,
        minZ: 0,
        maxZ: this.mapSize - 1,
      },
    ];
    // Keep east-strip & NW-void maps separate so reused ZoneIds (e.g. draynor_crypt / wizards_basement)
    // NEVER overwrite east-strip dungeon bounds with NW-void bounds!
    const eastZoneBoundsById = new Map<string, { minX: number; maxX: number; minZ: number; maxZ: number }>();
    const nwZoneBoundsByKey = new Map<string, { minX: number; maxX: number; minZ: number; maxZ: number }>();
    for (const z of ZONES) {
      const inEastCavernStrip = z.minX >= CAVERN_REGION_BOUNDS.minX;
      const inNwVoid = z.maxX <= 120 && z.maxZ <= 420 && z.id !== 'lumbridge';
      const isUndergroundZone = inEastCavernStrip || inNwVoid || z.biome === 'cavern' || z.biome === 'altar';
      if (isUndergroundZone) {
        const b = {
          minX: inEastCavernStrip ? Math.max(CAVERN_REGION_BOUNDS.minX, z.minX - 2) : Math.max(0, z.minX - 2),
          maxX: Math.min(this.mapSize - 1, z.maxX + 2),
          minZ: Math.max(0, z.minZ - 2),
          maxZ: Math.min(this.mapSize - 1, z.maxZ + 2),
        };
        rects.push(b);
        if (inEastCavernStrip) {
          eastZoneBoundsById.set(z.id, b);
        } else {
          nwZoneBoundsByKey.set(z.name.toLowerCase(), b);
          if (!nwZoneBoundsByKey.has(z.id)) {
            nwZoneBoundsByKey.set(z.id, b);
          }
        }
      }
    }
    const maybeExtra = (
      map as (WorldMapData & { undergroundRects?: { minX: number; maxX: number; minZ: number; maxZ: number }[] }) | null
    )?.undergroundRects;
    if (Array.isArray(maybeExtra)) {
      for (const r of maybeExtra) rects.push(r);
    }
    this.undergroundMaskRects = rects;

    const boundsFor = (
      zoneId: string,
      fallbackCenter: { x: number; z: number },
      halfW = 48,
      halfH = 44,
      clampToEastStrip = true
    ): { minX: number; maxX: number; minZ: number; maxZ: number } => {
      const resolved = clampToEastStrip
        ? eastZoneBoundsById.get(zoneId)
        : nwZoneBoundsByKey.get(zoneId.toLowerCase());
      return (
        resolved ?? {
          minX: clampToEastStrip
            ? Math.max(CAVERN_REGION_BOUNDS.minX, fallbackCenter.x - halfW)
            : Math.max(0, fallbackCenter.x - halfW),
          maxX: Math.min(this.mapSize - 1, fallbackCenter.x + halfW),
          minZ: Math.max(0, fallbackCenter.z - halfH),
          maxZ: Math.min(this.mapSize - 1, fallbackCenter.z + halfH),
        }
      );
    };

    // Exact 1:1.02 Dungeon & Elemental Altar Realm Dropdown synced to DUNGEON_PORTALS & ALTAR_PORTALS!
    const surfaceOverworldName =
      getLang() === 'pt-BR'
        ? 'Superfície de Gielinor'
        : getLang() === 'es'
          ? 'Superficie de Gielinor'
          : 'Gielinor Surface (Overworld)';
    const areas: AreaViewOption[] = [
      { id: 'surface', name: surfaceOverworldName, bounds: null },
      {
        id: 'realm:tutorial_cave',
        name: 'Dungeon: Tutorial Island Cavern',
        bounds: boundsFor('cavern_tutorial', DUNGEON_PORTALS.tutorialCave.entry, 40, 28),
        focusX: (820 + 896) / 2,
        focusZ: (8 + 60) / 2,
      },
      {
        id: 'realm:lumbridge_cellar',
        name: 'Dungeon: Lumbridge Castle Cellar',
        bounds: boundsFor('lumbridge_cellar', DUNGEON_PORTALS.lumbridgeCellar.entry, 38, 28),
        focusX: (928 + 1002) / 2,
        focusZ: (8 + 60) / 2,
      },
      {
        id: 'realm:stronghold_f1',
        name: 'Stronghold F1 — Vault of War',
        bounds: { minX: 820, maxX: 918, minZ: 70, maxZ: 152 },
        focusX: (820 + 918) / 2,
        focusZ: (70 + 152) / 2,
      },
      {
        id: 'realm:stronghold_f2',
        name: 'Stronghold F2 — Catacomb of Famine',
        bounds: { minX: 924, maxX: 1020, minZ: 70, maxZ: 152 },
        focusX: (924 + 1020) / 2,
        focusZ: (70 + 152) / 2,
      },
      {
        id: 'realm:stronghold_f3',
        name: 'Stronghold F3 — Pit of Pestilence',
        bounds: { minX: 820, maxX: 918, minZ: 162, maxZ: 244 },
        focusX: (820 + 918) / 2,
        focusZ: (162 + 244) / 2,
      },
      {
        id: 'realm:stronghold_f4',
        name: 'Stronghold F4 — Sepulchre of Death',
        bounds: { minX: 924, maxX: 1020, minZ: 162, maxZ: 244 },
        focusX: (924 + 1020) / 2,
        focusZ: (162 + 244) / 2,
      },
      {
        id: 'realm:edgeville_dungeon',
        name: "Dungeon: Edgeville & Obor's Lair",
        bounds: boundsFor('varrock_dungeon', DUNGEON_PORTALS.edgevilleDungeon.entry, 50, 50),
        focusX: (820 + 918) / 2,
        focusZ: (254 + 352) / 2,
      },
      {
        id: 'realm:varrock_sewers',
        name: "Dungeon: Varrock Sewers & Bryophyta",
        bounds: boundsFor('varrock_sewers', DUNGEON_PORTALS.varrockSewers.entry, 50, 50),
        focusX: (924 + 1020) / 2,
        focusZ: (254 + 352) / 2,
      },
      {
        id: 'realm:dwarven_mine',
        name: 'Dungeon: Dwarven Mine & Mining Guild',
        bounds: boundsFor('dwarven_mine', DUNGEON_PORTALS.dwarvenMine.entryIceMountain, 50, 52),
        focusX: (820 + 918) / 2,
        focusZ: (362 + 466) / 2,
      },
      {
        id: 'realm:asgarnian_ice',
        name: 'Dungeon: Asgarnian Ice Dungeon',
        bounds: boundsFor('asgarnian_ice_dungeon', DUNGEON_PORTALS.asgarnianIceDungeon.entry, 50, 50),
        focusX: (924 + 1020) / 2,
        focusZ: (362 + 460) / 2,
      },
      {
        id: 'realm:karamja_elvarg',
        name: "Dungeon: Karamja Volcano & Elvarg's Lair",
        bounds: boundsFor('karamja_dungeon', DUNGEON_PORTALS.karamjaVolcano.entry, 50, 52),
        focusX: (820 + 918) / 2,
        focusZ: (476 + 580) / 2,
      },
      {
        id: 'realm:draynor_subterranean',
        name: 'Dungeon: Draynor Manor Basement & Crypt',
        bounds: boundsFor('draynor_crypt', DUNGEON_PORTALS.draynorLevers.entry, 50, 48),
        focusX: (924 + 1020) / 2,
        focusZ: (476 + 570) / 2,
      },
      {
        id: 'realm:wizards_basement',
        name: "Dungeon: Wizards' Tower Basement",
        bounds: boundsFor('wizards_basement', DUNGEON_PORTALS.wizardsBasement.entry, 34, 32),
        focusX: DUNGEON_PORTALS.wizardsBasement.entry.x,
        focusZ: (590 + 652) / 2,
      },
      {
        id: 'realm:corsair_dungeon',
        name: 'Dungeon: Corsair Cove Ogress Dungeon',
        bounds: boundsFor('corsair_dungeon', DUNGEON_PORTALS.corsairDungeon.entry, 62, 42),
        focusX: (894 + 1018) / 2,
        focusZ: (590 + 672) / 2,
      },
      {
        id: 'realm:camdozaal',
        name: 'Dungeon: Ruins of Camdozaal',
        bounds: boundsFor('camdozaal', DUNGEON_PORTALS.camdozaal.entry, 50, 50),
        focusX: (820 + 918) / 2,
        focusZ: (682 + 780) / 2,
      },
      {
        id: 'realm:rune_essence_mine',
        name: 'Realm: Rune Essence Mine',
        bounds: boundsFor('rune_essence_mine', DUNGEON_PORTALS.runeEssenceMine.entry, 50, 50),
        focusX: DUNGEON_PORTALS.runeEssenceMine.entry.x,
        focusZ: DUNGEON_PORTALS.runeEssenceMine.entry.z,
      },
      {
        id: 'altar:air',
        name: 'Altar: Air Runecrafting Temple',
        bounds: boundsFor('air_altar', ALTAR_PORTALS.air.altarPos, 34, 34),
        focusX: ALTAR_PORTALS.air.altarPos.x,
        focusZ: ALTAR_PORTALS.air.altarPos.z + 8,
      },
      {
        id: 'altar:mind',
        name: 'Altar: Mind Runecrafting Temple',
        bounds: boundsFor('mind_altar', ALTAR_PORTALS.mind.altarPos, 34, 34),
        focusX: ALTAR_PORTALS.mind.altarPos.x,
        focusZ: ALTAR_PORTALS.mind.altarPos.z + 8,
      },
      {
        id: 'altar:water',
        name: 'Altar: Water Runecrafting Temple',
        bounds: boundsFor('water_altar', ALTAR_PORTALS.water.altarPos, 34, 34),
        focusX: ALTAR_PORTALS.water.altarPos.x,
        focusZ: ALTAR_PORTALS.water.altarPos.z + 8,
      },
      {
        id: 'altar:earth',
        name: 'Altar: Earth Runecrafting Temple',
        bounds: boundsFor('earth_altar', ALTAR_PORTALS.earth.altarPos, 34, 34),
        focusX: ALTAR_PORTALS.earth.altarPos.x,
        focusZ: ALTAR_PORTALS.earth.altarPos.z + 8,
      },
      {
        id: 'altar:fire',
        name: 'Altar: Fire Runecrafting Temple',
        bounds: boundsFor('fire_altar', ALTAR_PORTALS.fire.altarPos, 34, 34),
        focusX: ALTAR_PORTALS.fire.altarPos.x,
        focusZ: ALTAR_PORTALS.fire.altarPos.z + 8,
      },
      {
        id: 'altar:body',
        name: 'Altar: Body Runecrafting Temple',
        bounds: boundsFor('body_altar', ALTAR_PORTALS.body.altarPos, 34, 34),
        focusX: ALTAR_PORTALS.body.altarPos.x,
        focusZ: ALTAR_PORTALS.body.altarPos.z + 8,
      },
      // === WAVE 4 FREE BONUS REALMS & BOSS LAIRS ===
      {
        id: 'realm:kbd_lair',
        name: 'Boss: King Black Dragon Lair',
        bounds: boundsFor('kbd_lair', DUNGEON_PORTALS.kbdLair.bossPos, 24, 20),
        focusX: DUNGEON_PORTALS.kbdLair.bossPos.x,
        focusZ: Math.round((940 + 978) / 2),
      },
      {
        id: 'realm:giant_mole_lair',
        name: 'Boss: Giant Mole Lair',
        bounds: boundsFor('giant_mole_lair', DUNGEON_PORTALS.giantMoleLair.entry, 39, 20),
        focusX: DUNGEON_PORTALS.giantMoleLair.entry.x,
        focusZ: DUNGEON_PORTALS.giantMoleLair.entry.z,
      },
      {
        id: 'realm:zanaris_glade',
        name: 'Realm: Zanaris Fairy Glade',
        bounds: boundsFor('zanaris', DUNGEON_PORTALS.zanarisGlade.fairyRingPos, 35, 20),
        focusX: DUNGEON_PORTALS.zanarisGlade.fairyRingPos.x,
        focusZ: DUNGEON_PORTALS.zanarisGlade.fairyRingPos.z,
      },
      {
        id: 'realm:taverley_dungeon',
        name: 'Dungeon: Taverley Dungeon',
        bounds: boundsFor('taverley_dungeon', DUNGEON_PORTALS.taverleyDungeon.entry, 55, 20),
        focusX: Math.round((818 + 928) / 2),
        focusZ: Math.round((980 + 1018) / 2),
      },
      {
        id: 'realm:barrows_crypt',
        name: 'Boss: Barrows Crypt',
        bounds: boundsFor('barrows_crypt', DUNGEON_PORTALS.barrowsCrypt.rewardChestPos, 44, 20),
        focusX: DUNGEON_PORTALS.barrowsCrypt.rewardChestPos.x,
        focusZ: DUNGEON_PORTALS.barrowsCrypt.rewardChestPos.z,
      },
      // === WAVE 6 ULTIMATE FREE ENDGAME REALMS (NW Void — un-clamped ZoneDef bounds!) ===
      {
        id: 'realm:tzhaar_fight_cave',
        name: 'Boss: TzHaar Fight Cave (TzTok-Jad)',
        bounds: boundsFor('tzhaar_fight_cave', DUNGEON_PORTALS.tzhaarFightCave.bossPos, 36, 31, false),
        focusX: DUNGEON_PORTALS.tzhaarFightCave.bossPos.x,
        focusZ: Math.round((DUNGEON_PORTALS.tzhaarFightCave.bossPos.z + DUNGEON_PORTALS.tzhaarFightCave.entry.z) / 2),
      },
      {
        id: 'realm:god_wars_dungeon',
        name: 'Boss: God Wars Dungeon (Bandos)',
        bounds: boundsFor('god_wars_dungeon', DUNGEON_PORTALS.godWarsDungeon.bossPos, 36, 31, false),
        focusX: Math.round((DUNGEON_PORTALS.godWarsDungeon.entry.x + DUNGEON_PORTALS.godWarsDungeon.altarPos.x) / 2),
        focusZ: DUNGEON_PORTALS.godWarsDungeon.bossPos.z,
      },
      {
        id: 'realm:slayer_tower',
        name: 'Dungeon: Morytania Slayer Tower',
        bounds: boundsFor('slayer_tower', DUNGEON_PORTALS.slayerTower.vannakaPos, 39, 31, false),
        focusX: DUNGEON_PORTALS.slayerTower.vannakaPos.x,
        focusZ: Math.round((DUNGEON_PORTALS.slayerTower.gargoyleWing.z + DUNGEON_PORTALS.slayerTower.entry.z) / 2),
      },
      // === WAVE 10 ICONIC F2P UNDERGROUND REALMS (NW Void — un-clamped ZoneDef bounds!) ===
      {
        id: 'realm:lumbridge_swamp_caves',
        name: 'Dungeon: Lumbridge Swamp Caves',
        bounds: boundsFor('Lumbridge Swamp Caves', DUNGEON_PORTALS.lumbridgeSwampCaves.entry, 34, 28, false),
        focusX: Math.round((DUNGEON_PORTALS.lumbridgeSwampCaves.entry.x + DUNGEON_PORTALS.lumbridgeSwampCaves.cellarBreachEntry.x) / 2),
        focusZ: 331,
      },
      {
        id: 'realm:draynor_sewers',
        name: 'Dungeon: Draynor Sewers',
        bounds: boundsFor('Draynor Sewers', DUNGEON_PORTALS.draynorSewers.entry, 23, 21, false),
        focusX: DUNGEON_PORTALS.draynorSewers.entry.x,
        focusZ: 325,
      },
      {
        id: 'realm:melzars_maze_basement',
        name: "Dungeon: Melzar's Maze Basement",
        bounds: boundsFor("Melzar's Maze Basement", DUNGEON_PORTALS.melzarsMazeBasement.entry, 23, 23, false),
        focusX: Math.round((DUNGEON_PORTALS.melzarsMazeBasement.entry.x + DUNGEON_PORTALS.melzarsMazeBasement.mapChestPos.x) / 2),
        focusZ: 369,
      },
      {
        id: 'realm:mage_bank_cavern',
        name: 'Dungeon: Mage Bank Cavern',
        bounds: boundsFor('Mage Bank Cavern', DUNGEON_PORTALS.mageBankCavern.entry, 34, 18, false),
        focusX: Math.round((DUNGEON_PORTALS.mageBankCavern.westChamberArrival.x + DUNGEON_PORTALS.mageBankCavern.entry.x) / 2),
        focusZ: DUNGEON_PORTALS.mageBankCavern.entry.z,
      },
    ];

    this.areaOptions = areas;

    this.areaSelect.innerHTML = '';
    for (const a of areas) {
      const opt = document.createElement('option');
      opt.value = a.id;
      opt.textContent = a.name;
      this.areaSelect.appendChild(opt);
    }
    this.areaSelect.value = this.selectedAreaId;

    // 2. Curated landmarks from REGION_MAP_LABELS
    const lms: MapLandmark[] = [];
    const seenNames = new Set<string>();
    const addLm = (lm: MapLandmark) => {
      const k = lm.name.toLowerCase();
      if (seenNames.has(k)) return;
      seenNames.add(k);
      lms.push(lm);
    };

    const sourceLabels = map?.regionLabels?.length ? map.regionLabels : REGION_MAP_LABELS;
    for (const lbl of sourceLabels) {
      if (this.isInsideUndergroundMask(lbl.x, lbl.z)) continue;
      const lower = lbl.name.toLowerCase();
      const isBank = lower.includes('grand exchange') || lower.includes('bank');
      addLm({
        name: lbl.name,
        x: lbl.x,
        z: lbl.z,
        tier: lbl.tier,
        category: isBank ? 'bank' : lbl.tier === 'landmark' ? 'facility' : 'region',
        priority: lbl.tier === 'region' ? 12 : lbl.tier === 'city' ? 9 : 6,
        minZoom: lbl.tier === 'region' ? 0 : lbl.tier === 'city' ? 0.52 : 0.72,
      });
    }
    // Wave 4 & Wave 6 surface landmarks (deduplicated via addLm if already added in REGION_MAP_LABELS)
    const bonusSurfaceLandmarks: { name: string; x: number; z: number }[] = [
      { name: "Warriors' Guild", x: 64, z: 470 },
      { name: 'Taverley Dungeon', x: DUNGEON_PORTALS.taverleyDungeon.surfaceTaverleyExit.x, z: DUNGEON_PORTALS.taverleyDungeon.surfaceTaverleyExit.z },
      { name: 'Barrows Crypt', x: DUNGEON_PORTALS.barrowsCrypt.surfacePaterdomusExit.x, z: DUNGEON_PORTALS.barrowsCrypt.surfacePaterdomusExit.z },
      { name: 'Falador Mole Hill', x: DUNGEON_PORTALS.giantMoleLair.surfaceFaladorParkExit.x, z: DUNGEON_PORTALS.giantMoleLair.surfaceFaladorParkExit.z },
      { name: 'Zanaris Shed', x: DUNGEON_PORTALS.zanarisGlade.surfaceZanarisShedExit.x, z: DUNGEON_PORTALS.zanarisGlade.surfaceZanarisShedExit.z },
      { name: 'KBD Lever', x: DUNGEON_PORTALS.kbdLair.surfaceLavaMazeExit.x, z: DUNGEON_PORTALS.kbdLair.surfaceLavaMazeExit.z },
      { name: 'Fight Cave', x: DUNGEON_PORTALS.tzhaarFightCave.surfaceKaramjaVolcanoExit.x, z: DUNGEON_PORTALS.tzhaarFightCave.surfaceKaramjaVolcanoExit.z },
      { name: 'God Wars Crevice', x: DUNGEON_PORTALS.godWarsDungeon.surfaceIceMountainExit.x, z: DUNGEON_PORTALS.godWarsDungeon.surfaceIceMountainExit.z },
      { name: 'Slayer Tower', x: DUNGEON_PORTALS.slayerTower.surfacePaterdomusExit.x, z: DUNGEON_PORTALS.slayerTower.surfacePaterdomusExit.z },
      { name: 'Lumbridge Swamp Cave', x: DUNGEON_PORTALS.lumbridgeSwampCaves.surfaceLumbridgeSwampExit.x, z: DUNGEON_PORTALS.lumbridgeSwampCaves.surfaceLumbridgeSwampExit.z },
      { name: 'Draynor Sewers', x: DUNGEON_PORTALS.draynorSewers.surfaceDraynorExit.x, z: DUNGEON_PORTALS.draynorSewers.surfaceDraynorExit.z },
      { name: "Melzar's Maze", x: DUNGEON_PORTALS.melzarsMazeBasement.surfaceMelzarsExit.x, z: DUNGEON_PORTALS.melzarsMazeBasement.surfaceMelzarsExit.z },
      { name: 'Mage Bank Lever', x: DUNGEON_PORTALS.mageBankCavern.surfaceMageArenaExit.x, z: DUNGEON_PORTALS.mageBankCavern.surfaceMageArenaExit.z },
    ];
    for (const wlm of bonusSurfaceLandmarks) {
      addLm({
        name: wlm.name,
        x: wlm.x,
        z: wlm.z,
        tier: 'landmark',
        category: 'facility',
        priority: 6,
        minZoom: 0.72,
      });
    }
    this.landmarks = lms;

    // 3. Pre-cache deduplicated 24+ OSRS facility icons across all planes!
    const facilities: FacilityMarker[] = [];
    const seen = new Set<string>();
    const bucketTiles = this.mapSize >= 1024 ? 14 : 8;
    const addFac = (plane: Plane, x: number, z: number, kind: MapFacilityKind, tooltip: string, bucket = bucketTiles) => {
      const key = `${plane}:${kind}:${Math.floor(x / bucket)}:${Math.floor(z / bucket)}`;
      if (seen.has(key)) return;
      seen.add(key);
      facilities.push({ x, z, plane, kind, tooltip });
    };

    if (map) {
      for (const obj of map.objects) {
        const cat = String(obj.category);
        const nm = (obj.name || '').toLowerCase();
        const mod = (obj.modelId || '').toLowerCase();
        const fx = obj.x + obj.width * 0.5;
        const fz = obj.z + obj.depth * 0.5;
        const pl = obj.plane as Plane;

        if (cat === 'bank_booth' || cat === 'bank_chest') addFac(pl, fx, fz, 'bank', `${getZoneAt(obj.x, obj.z).name} Bank`, 16);
        else if (cat === 'ge_booth') addFac(pl, fx, fz, 'ge', 'Grand Exchange', 24);
        else if (cat === 'furnace') addFac(pl, fx, fz, 'furnace', 'Furnace', 14);
        else if (cat === 'anvil') addFac(pl, fx, fz, 'anvil', 'Anvil', 14);
        else if (cat === 'runecraft_altar') {
          addFac(pl, fx, fz, 'rc_altar', obj.name || 'Runecrafting Altar', 12);
        } else if (cat === 'altar' || cat === 'godsword_altar') {
          const isRc = nm.includes('rune') || mod.includes('rune');
          const defaultLbl = cat === 'godsword_altar' ? 'Bandos Altar' : isRc ? 'Runecrafting Altar' : 'Prayer Altar';
          addFac(pl, fx, fz, isRc ? 'rc_altar' : 'altar', obj.name || defaultLbl, 14);
        } else if (cat === 'portal') {
          addFac(pl, fx, fz, nm.includes('exit') ? 'dungeon' : 'rc_altar', obj.name || 'Portal', 14);
        } else if (cat === 'range' || nm.includes('range') || nm.includes('stove')) {
          addFac(pl, fx, fz, 'cooking', 'Cooking Range', 16);
        } else if (cat === 'fishing_spot') addFac(pl, fx, fz, 'fishing', 'Fishing Spot', 18);
        else if (cat === 'rock') addFac(pl, fx, fz, 'mining', 'Mining Site', 24);
        else if (cat === 'ship_charter' || mod === 'sailing_ship') addFac(pl, fx, fz, 'ship', 'Charter Ship', 18);
        else if (nm.includes('canoe')) addFac(pl, fx, fz, 'canoe', 'Canoe Station', 16);
        else if (nm.includes('spinning wheel')) addFac(pl, fx, fz, 'spinning', 'Spinning Wheel', 16);
        else if (nm.includes('pottery')) addFac(pl, fx, fz, 'pottery', 'Pottery Wheel / Oven', 16);
        else if (nm.includes('windmill') || nm.includes('hopper')) addFac(pl, fx, fz, 'windmill', 'Windmill', 20);
        else if (cat === 'trapdoor' || cat === 'sarcophagus' || cat === 'mole_hill' || cat === 'slayer_pillar' || nm.includes('dungeon') || nm.includes('cave entrance')) {
          const fallbackLabel =
            cat === 'sarcophagus'
              ? 'Barrows Sarcophagus'
              : cat === 'mole_hill'
                ? 'Giant Mole Hill'
                : cat === 'slayer_pillar'
                  ? 'Slayer Tower'
                  : 'Dungeon Entrance';
          addFac(pl, fx, fz, 'dungeon', obj.name || fallbackLabel, cat === 'sarcophagus' ? 10 : cat === 'slayer_pillar' ? 18 : 14);
        } else if (cat === 'tzhaar_vent') {
          const isEntrance = nm.includes('entrance') || nm.includes('cave') || nm.includes('exit');
          addFac(
            pl,
            fx,
            fz,
            isEntrance ? 'dungeon' : 'furnace',
            obj.name || (isEntrance ? 'TzHaar Fight Cave' : 'TzHaar Lava Vent'),
            isEntrance ? 12 : 18
          );
        } else if (cat === 'barrows_chest') {
          addFac(pl, fx, fz, 'ge', obj.name || 'Barrows Reward Chest', 12);
        } else if (cat === 'fairy_ring' || nm.includes('mysterious ruins') || nm.includes('runecraft')) {
          addFac(pl, fx, fz, 'rc_altar', obj.name || (cat === 'fairy_ring' ? 'Fairy Ring' : 'Mysterious Ruins'), 14);
        }
      }
    }

    for (const sp of NPC_SPAWNS) {
      const t = sp.typeId.toLowerCase();
      const pl = sp.plane as Plane;
      if (t.includes('tanner') || t.includes('ellis')) addFac(pl, sp.x, sp.z, 'tanner', 'Tannery', 16);
      else if (t.includes('hairdresser')) addFac(pl, sp.x, sp.z, 'hairdresser', 'Hairdresser', 16);
      else if (t.includes('thessalia')) addFac(pl, sp.x, sp.z, 'makeover', "Thessalia's Fine Clothes", 16);
      else if (t.includes('makeover')) addFac(pl, sp.x, sp.z, 'makeover', 'Makeover Mage', 16);
      else if (t.includes('aubury') || t.includes('betty') || (t.includes('magic') && t.includes('shop'))) {
        addFac(pl, sp.x, sp.z, 'shop_magic', 'Rune & Magic Shop', 16);
      } else if (t.includes('horvik') || t.includes('scavvo') || t.includes('lowe') || t.includes('sword')) {
        addFac(pl, sp.x, sp.z, 'shop_sword', 'Weapons & Armour Shop', 16);
      } else if (t.includes('bartender') || t.includes('barmaid')) {
        addFac(pl, sp.x, sp.z, 'shop_pub', 'Pub / Inn', 16);
      } else if (t.includes('shop') || t.includes('store') || t.includes('merchant')) {
        addFac(pl, sp.x, sp.z, 'shop_general', 'General Store', 18);
      }
    }
    this.facilityMarkers = facilities;

    // 4. Derive ALL Quest Star positions dynamically from NPC_SPAWNS (with surface portal fallback)!
    const questFallbackPos: Partial<Record<QuestId, { x: number; z: number }>> = {
      lost_city: DUNGEON_PORTALS.zanarisGlade.surfaceZanarisShedExit,
    };
    const stars: { questId: QuestId; name: string; completeStage: number; x: number; z: number }[] = [];
    for (const q of QUESTS) {
      const spawn = NPC_SPAWNS.find((sp) => sp.typeId === q.startNpcId);
      const pos = spawn ? { x: spawn.x, z: spawn.z } : questFallbackPos[q.id];
      if (pos) {
        stars.push({
          questId: q.id,
          name: q.name,
          completeStage: q.completeStage,
          x: pos.x,
          z: pos.z,
        });
      }
    }
    this.questStars = stars;
  }

  private lastLandmarkSearch = '';

  private renderLandmarkList(): void {
    const q = this.searchInput.value.trim().toLowerCase();
    const prevTop = q === this.lastLandmarkSearch ? this.listEl.scrollTop : 0;
    this.lastLandmarkSearch = q;
    this.listEl.innerHTML = '';
    for (const lm of this.landmarks) {
      if (q && !lm.name.toLowerCase().includes(q)) continue;
      const row = document.createElement('div');
      row.className = 'osrs-list-row';
      row.style.color =
        lm.category === 'bank'
          ? '#FFD030'
          : lm.tier === 'region'
            ? '#FFF088'
            : lm.tier === 'city'
              ? '#FFFFFF'
              : '#D6C8A5';
      row.style.fontWeight = lm.tier === 'region' ? '700' : '400';
      row.textContent = lm.name;
      row.addEventListener('click', () => {
        this.cb.onSfx?.('ui_click');
        this.selectedAreaId = 'surface';
        this.areaSelect.value = 'surface';
        this.focusPoint(lm.x, lm.z, this.mapSize >= 1024 ? 2.4 : 3.8);
      });
      this.listEl.appendChild(row);
    }
    if (prevTop > 0) {
      this.listEl.scrollTop = Math.min(
        prevTop,
        Math.max(0, this.listEl.scrollHeight - this.listEl.clientHeight)
      );
    }
  }

  private bakePlaneCanvas(map: WorldMapData, plane: Plane, maskUnderground: boolean): HTMLCanvasElement {
    const scale = this.mapSize >= 512 ? 1 : 2;
    const w = this.mapSize * scale;
    const h = this.mapSize * scale;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    const ulLut = buildAbgrTable(UNDERLAY_COLORS as Record<number, string>, '#4D7A32');
    const ovLut = buildAbgrTable(OVERLAY_COLORS as Record<number, string>, '#787670');
    const oceanHex = OVERLAY_COLORS[TileOverlay.WATER_OCEAN] ?? '#2E6FA3';
    const bgAbgr = plane === 0 && maskUnderground ? hexToAbgr32(oceanHex) : hexToAbgr32('#0B0A08');

    const imgData = ctx.createImageData(w, h);
    const px32 = new Uint32Array(imgData.data.buffer);
    const baseOffset = getTileIndex(plane, 0, 0);

    for (let z = 0; z < this.mapSize; z++) {
      const rowBase = baseOffset + z * this.mapSize;
      for (let x = 0; x < this.mapSize; x++) {
        let col32 = bgAbgr;
        const masked = maskUnderground && this.isInsideUndergroundMask(x, z);
        if (!masked) {
          const idx = rowBase + x;
          const ov = map.overlays[idx] as TileOverlayId;
          const ul = map.underlays[idx] as TileUnderlayId;
          if (plane === 0 || ov !== TileOverlay.NONE || map.buildingIds[idx] !== 0) {
            col32 = ov !== TileOverlay.NONE ? ovLut[ov] : ulLut[ul];
          }
        }
        if (scale === 1) {
          px32[z * w + x] = col32;
        } else {
          const dy = z * 2 * w + x * 2;
          px32[dy] = col32;
          px32[dy + 1] = col32;
          px32[dy + w] = col32;
          px32[dy + w + 1] = col32;
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);

    // Walls & buildings (supports NW_DIAG / NE_DIAG + hedges/low stone/archways/stiles!)
    for (const wall of map.walls) {
      if (wall.plane !== plane) continue;
      if (maskUnderground && this.isInsideUndergroundMask(wall.x, wall.z)) continue;
      const kind = String(wall.kind);
      const edge = String(wall.edge);
      ctx.fillStyle =
        kind.includes('door') || kind.includes('gate') || kind === 'portcullis'
          ? '#FF3030'
          : kind === 'wall_hedge'
            ? '#2A5E1E'
            : kind === 'stile' || kind === 'wall_fence'
              ? '#C4A876'
              : kind === 'wall_low_stone'
                ? '#B6B2A8'
                : '#EFECE4';
      const px = wall.x * scale;
      const pz = wall.z * scale;
      if (scale === 1) {
        ctx.fillRect(px, pz, 1, 1);
      } else if (edge === 'NW_DIAG') {
        ctx.fillRect(px, pz, 1, 1);
        ctx.fillRect(px + scale - 1, pz + scale - 1, 1, 1);
      } else if (edge === 'NE_DIAG') {
        ctx.fillRect(px + scale - 1, pz, 1, 1);
        ctx.fillRect(px, pz + scale - 1, 1, 1);
      } else {
        if (edge === 'N') ctx.fillRect(px, pz, scale, 1);
        else if (edge === 'S') ctx.fillRect(px, pz + scale - 1, scale, 1);
        else if (edge === 'W') ctx.fillRect(px, pz, 1, scale);
        else if (edge === 'E') ctx.fillRect(px + scale - 1, pz, 1, scale);
      }
    }

    // Crisp leafy tree rosettes, golden wheat, and Wilderness Ditch line
    for (const obj of map.objects) {
      if (obj.plane !== plane) continue;
      if (maskUnderground && this.isInsideUndergroundMask(obj.x, obj.z)) continue;
      if (obj.category === 'tree') {
        const cx = (obj.x + obj.width * 0.5) * scale;
        const cz = (obj.z + obj.depth * 0.5) * scale;
        const r = scale === 1 ? 1.4 : 2.1;
        ctx.fillStyle = '#142B0C';
        ctx.beginPath();
        ctx.arc(cx, cz, r + 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = obj.modelId.includes('dead')
          ? '#5E5346'
          : obj.modelId.includes('snow')
            ? '#D8E6F0'
            : '#2D6B1D';
        ctx.beginPath();
        ctx.arc(cx, cz, r, 0, Math.PI * 2);
        ctx.fill();
      } else if (obj.category === 'wheat') {
        ctx.fillStyle = '#DFBC46';
        ctx.fillRect(obj.x * scale, obj.z * scale, scale, scale);
      } else if (String(obj.category) === 'wilderness_ditch') {
        ctx.fillStyle = '#E82020';
        ctx.fillRect(
          obj.x * scale,
          obj.z * scale,
          Math.max(1, obj.width * scale),
          Math.max(1, scale)
        );
      }
    }

    return c;
  }

  private buildCanvasFromPrebakedRgba(
    srcRgba: Uint8ClampedArray,
    plane: Plane,
    maskUnderground: boolean
  ): HTMLCanvasElement {
    const size = this.mapSize;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    if (!maskUnderground) {
      const view = new Uint8ClampedArray(
        srcRgba.buffer as ArrayBuffer,
        srcRgba.byteOffset,
        srcRgba.byteLength
      );
      ctx.putImageData(new ImageData(view, size, size), 0, 0);
      return c;
    }

    // Copy prebaked plane buffer and mask underground rects in fast Uint32 spans (<1ms per plane!)
    const copy = new Uint8ClampedArray(srcRgba.length);
    copy.set(srcRgba);
    const px32 = new Uint32Array(copy.buffer);
    const oceanHex = OVERLAY_COLORS[TileOverlay.WATER_OCEAN] ?? '#2E6FA3';
    const bgAbgr = plane === 0 ? hexToAbgr32(oceanHex) : hexToAbgr32('#0B0A08');

    const fillMaskedRect = (minX: number, maxX: number, minZ: number, maxZ: number) => {
      const x0 = Math.max(0, Math.min(size - 1, minX | 0));
      const x1 = Math.max(0, Math.min(size - 1, maxX | 0));
      const z0 = Math.max(0, Math.min(size - 1, minZ | 0));
      const z1 = Math.max(0, Math.min(size - 1, maxZ | 0));
      if (x1 < x0 || z1 < z0) return;
      for (let z = z0; z <= z1; z++) {
        const row = z * size;
        px32.fill(bgAbgr, row + x0, row + x1 + 1);
      }
    };

    fillMaskedRect(CAVERN_REGION_BOUNDS.minX, size - 1, 0, size - 1);
    for (let i = 0; i < this.undergroundMaskRects.length; i++) {
      const r = this.undergroundMaskRects[i];
      fillMaskedRect(r.minX, r.maxX, r.minZ, r.maxZ);
    }

    ctx.putImageData(new ImageData(copy, size, size), 0, 0);
    return c;
  }

  private ensureBaked(): void {
    const map = this.sourceMap;
    if (!map) return;

    if (!this.metadataBaked) {
      this.rebuildMetadata(map);
      this.renderLandmarkList();
      this.metadataBaked = true;
    }

    if (this.canvasesBaked) return;

    const expectedBytes = this.mapSize * this.mapSize * 4;
    const canUsePrebaked =
      this.prebakedRgba !== null &&
      this.prebakedRgba.length >= PLANES &&
      this.prebakedRgba[0]?.byteLength === expectedBytes &&
      this.prebakedRgba[1]?.byteLength === expectedBytes &&
      this.prebakedRgba[2]?.byteLength === expectedBytes;

    this.planeCanvases = [];
    if (canUsePrebaked && this.prebakedRgba) {
      for (let p = 0; p < PLANES; p++) {
        this.planeCanvases.push(
          this.buildCanvasFromPrebakedRgba(this.prebakedRgba[p], p as Plane, true)
        );
      }
      this.unmaskedCanvas = this.buildCanvasFromPrebakedRgba(this.prebakedRgba[0], 0, false);
    } else {
      for (let p = 0; p < PLANES; p++) {
        this.planeCanvases.push(this.bakePlaneCanvas(map, p as Plane, true));
      }
      this.unmaskedCanvas = this.bakePlaneCanvas(map, 0, false);
    }
    this.canvasesBaked = true;
  }

  setWorldMap(map: WorldMapData, prebakedRgba?: readonly Uint8ClampedArray[]): void {
    this.sourceMap = map;
    this.prebakedRgba = prebakedRgba ?? null;
    this.mapSize = map.size || WORLD_SIZE;
    const wmLang = getLang();
    const wmTitleBase =
      wmLang === 'pt-BR'
        ? 'Mapa-Múndi de Gielinor'
        : wmLang === 'es'
          ? 'Mapa Mundial de Gielinor'
          : 'World Map of Gielinor';
    this.titleEl.textContent = `${wmTitleBase} (${this.mapSize} × ${this.mapSize})`;
    this.metadataBaked = false;
    this.canvasesBaked = false;
    this.planeCanvases = [];
    this.unmaskedCanvas = null;

    // Lazy baking: ONLY bake immediately if the user already has the World Map modal open!
    if (this.visible) {
      this.ensureBaked();
    }
  }

  setPlayerPosition(x: number, z: number): void {
    this.playerX = x;
    this.playerZ = z;
  }

  open(): void {
    this.ensureBaked();
    this.visible = true;
    this.root.classList.remove('hidden');
    if (isMobileMode() && window.innerWidth <= 640 && this.showSidebar) {
      this.showSidebar = false;
      this.sidebarEl.style.display = 'none';
      this.keyToggleBtn?.classList.remove('active');
    }
    if (this.isInsideUndergroundMask(this.playerX, this.playerZ)) {
      this.findMe();
    } else {
      this.selectedAreaId = 'surface';
      this.areaSelect.value = 'surface';
      this.centerX = this.playerX;
      this.centerZ = this.playerZ;
      this.setZoom(this.mapSize >= 1024 ? 1.45 : this.mapSize >= 512 ? 2.2 : 3.0);
    }
    this.startDrawLoop();
  }

  close(): void {
    this.visible = false;
    this.root.classList.add('hidden');
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  isOpen(): boolean {
    return this.visible;
  }

  private startDrawLoop(): void {
    if (this.rafId !== null) return;
    const loop = (now: number) => {
      if (!this.visible) {
        this.rafId = null;
        return;
      }
      this.drawFrame(now / 1000);
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  private drawFrame(timeSec: number): void {
    const rect = this.canvasWrap.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const backingW = Math.max(1, Math.round(w * dpr));
    const backingH = Math.max(1, Math.round(h * dpr));
    if (this.canvas.width !== backingW || this.canvas.height !== backingH) {
      this.canvas.width = backingW;
      this.canvas.height = backingH;
    }

    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;

    const area = this.getSelectedArea();
    const isSurface = !area.bounds;
    ctx.fillStyle =
      isSurface && this.activePlane === 0
        ? (OVERLAY_COLORS[TileOverlay.WATER_OCEAN] ?? '#2E6FA3')
        : '#0B0A08';
    ctx.fillRect(0, 0, w, h);

    const toScreenX = (tx: number) => w / 2 + (tx - this.centerX) * this.zoom;
    const toScreenY = (tz: number) => h / 2 + (tz - this.centerZ) * this.zoom;

    const activeCanvas = isSurface
      ? (this.planeCanvases[this.activePlane] ?? this.planeCanvases[0])
      : this.unmaskedCanvas;

    if (activeCanvas) {
      if (area.bounds) {
        // Clip strictly to the selected underground dungeon bounds!
        ctx.save();
        ctx.beginPath();
        ctx.rect(
          toScreenX(area.bounds.minX),
          toScreenY(area.bounds.minZ),
          (area.bounds.maxX - area.bounds.minX) * this.zoom,
          (area.bounds.maxZ - area.bounds.minZ) * this.zoom
        );
        ctx.clip();
        ctx.drawImage(
          activeCanvas,
          toScreenX(0),
          toScreenY(0),
          this.mapSize * this.zoom,
          this.mapSize * this.zoom
        );
        ctx.restore();
      } else {
        ctx.drawImage(
          activeCanvas,
          toScreenX(0),
          toScreenY(0),
          this.mapSize * this.zoom,
          this.mapSize * this.zoom
        );
      }
    }

    const placedLabels: RectBox[] = [];
    this.hoveredTooltip = null;

    // 1. Authentic Circular OSRS Facility Icons + Hover Hit Testing
    const iconRadius = this.zoom < 0.75 ? 4.5 : this.zoom < 1.1 ? 5.5 : 7;
    for (const f of this.facilityMarkers) {
      if (f.plane !== this.activePlane && f.kind !== 'bank') continue;
      if (isSurface && this.isInsideUndergroundMask(f.x, f.z)) continue;
      if (
        area.bounds &&
        (f.x < area.bounds.minX || f.x > area.bounds.maxX || f.z < area.bounds.minZ || f.z > area.bounds.maxZ)
      ) {
        continue;
      }
      const sx = Math.round(toScreenX(f.x));
      const sy = Math.round(toScreenY(f.z));
      if (sx < -14 || sx > w + 14 || sy < -14 || sy > h + 14) continue;
      drawMapFacilityIcon(ctx, f.kind, sx, sy, iconRadius);

      if (
        this.hoverMouseX >= 0 &&
        Math.hypot(this.hoverMouseX - sx, this.hoverMouseY - sy) <= iconRadius + 3
      ) {
        this.hoveredTooltip = f.tooltip;
      }
    }

    // 2. Quest Stars (All 25 Quests with Completion Status!)
    if (isSurface && this.activePlane === 0) {
      for (const q of this.questStars) {
        if (this.isInsideUndergroundMask(q.x, q.z)) continue;
        const stg = this.questStages[q.questId] ?? 0;
        const done = stg >= q.completeStage;
        if (this.hideCompletedQuests && done) continue;
        const sx = Math.round(toScreenX(q.x));
        const sy = Math.round(toScreenY(q.z));
        if (sx < -16 || sx > w + 16 || sy < -16 || sy > h + 16) continue;
        drawMapFacilityIcon(ctx, 'quest', sx, sy, 7.5);
        if (done) {
          ctx.fillStyle = '#00FF00';
          ctx.fillRect(sx + 4, sy - 7, 4, 4);
        }
        if (
          this.hoverMouseX >= 0 &&
          Math.hypot(this.hoverMouseX - sx, this.hoverMouseY - sy) <= 10
        ) {
          const stTxt = done ? t('wiki.quests.stageDone') : stg > 0 ? `${stg}/${q.completeStage}` : '—';
          const qName = tQuest(q.questId)?.name ?? q.name;
          this.hoveredTooltip = `${t('wiki.quests.colQuest')}: ${qName} (${stTxt})`;
        }
      }
    }

    // 2c. Shortest Path Dotted Cyan GPS Trail across World Map
    if (this.shortestPath.length > 0) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      let started = false;
      let destPt: { x: number; z: number } | null = null;
      for (let i = 0; i < this.shortestPath.length; i++) {
        const pt = this.shortestPath[i];
        if (pt.plane !== this.activePlane) continue;
        if (isSurface && this.isInsideUndergroundMask(pt.x, pt.z)) continue;
        const sx = toScreenX(pt.x + 0.5);
        const sy = toScreenY(pt.z + 0.5);
        if (!started) {
          ctx.moveTo(sx, sy);
          started = true;
        } else {
          ctx.lineTo(sx, sy);
        }
        destPt = { x: sx, z: sy };
      }
      if (started) {
        ctx.strokeStyle = 'rgba(0, 20, 32, 0.85)';
        ctx.lineWidth = Math.max(4, Math.min(6, this.zoom * 1.1));
        ctx.setLineDash([6, 5]);
        ctx.stroke();

        ctx.strokeStyle = this.shortestPathColor;
        ctx.lineWidth = Math.max(2, Math.min(3.5, this.zoom * 0.65));
        ctx.stroke();
      }
      ctx.setLineDash([]);
      if (destPt) {
        const pulse = 5 + Math.sin(timeSec * 6) * 2.5;
        ctx.strokeStyle = '#FFD54F';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(destPt.x, destPt.z, pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = this.shortestPathColor;
        ctx.beginPath();
        ctx.arc(destPt.x, destPt.z, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2d. Quest Helper Pulsing Golden World Map Pin
    if (this.questHelperTarget) {
      const qt = this.questHelperTarget;
      const showQt =
        !isSurface || !this.isInsideUndergroundMask(qt.x, qt.z);
      if (showQt) {
        const qx = Math.round(toScreenX(qt.x + 0.5));
        const qy = Math.round(toScreenY(qt.z + 0.5));
        if (qx >= -20 && qx <= w + 20 && qy >= -20 && qy <= h + 20) {
          ctx.save();
          const pulseR = 6 + Math.sin(timeSec * 6) * 3;
          ctx.strokeStyle = '#FFD848';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(qx, qy, pulseR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#2979FF';
          ctx.strokeStyle = '#000000';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(qx, qy, 4.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          if (
            this.hoverMouseX >= 0 &&
            Math.hypot(this.hoverMouseX - qx, this.hoverMouseY - qy) <= 12
          ) {
            const qPrefix =
              getLang() === 'pt-BR' ? 'Missão' : getLang() === 'es' ? 'Misión' : 'Quest';
            this.hoveredTooltip = `${qPrefix}: ${qt.label}`;
          }
          ctx.restore();
        }
      }
    }

    // 2e. Death's Domain Permanent Landmark Marker (Lumbridge Church Graveyard: 467, 836)
    if (isSurface && this.activePlane === 0) {
      const dx = Math.round(toScreenX(467.5));
      const dy = Math.round(toScreenY(836.5));
      if (dx >= -20 && dx <= w + 20 && dy >= -20 && dy <= h + 20) {
        ctx.save();
        ctx.fillStyle = '#1b1824';
        ctx.strokeStyle = '#78E8FF';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(dx, dy, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(dx, dy - 3.6);
        ctx.lineTo(dx, dy + 3.6);
        ctx.moveTo(dx - 2.8, dy - 0.8);
        ctx.lineTo(dx + 2.8, dy - 0.8);
        ctx.stroke();
        if (
          this.hoverMouseX >= 0 &&
          Math.hypot(this.hoverMouseX - dx, this.hoverMouseY - dy) <= 11
        ) {
          this.hoveredTooltip = `${t('death.deathsDomain')} — Lumbridge Graveyard`;
        }
        ctx.restore();
      }
    }

    // 2f. Active Gravestone Pulsing Marker + Countdown Tooltip
    if (this.activeGravestone) {
      const g = this.activeGravestone;
      const showG = !isSurface || !this.isInsideUndergroundMask(g.x, g.z);
      if (showG) {
        const gx = Math.round(toScreenX(g.x + 0.5));
        const gy = Math.round(toScreenY(g.z + 0.5));
        if (gx >= -24 && gx <= w + 24 && gy >= -24 && gy <= h + 24) {
          const elapsed = Math.floor((Date.now() - this.gravestoneSyncAtMs) / 1000);
          const remStr = formatGravestoneTimer(Math.max(0, g.remainingSeconds - elapsed));
          ctx.save();
          const pulseR = 8 + Math.sin(timeSec * 6) * 3;
          ctx.strokeStyle = '#78E8FF';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(gx, gy, pulseR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#9BA4AD';
          ctx.strokeStyle = '#0E0C09';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(gx, gy - 2, 5, Math.PI, 0);
          ctx.lineTo(gx + 5, gy + 5);
          ctx.lineTo(gx - 5, gy + 5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.strokeStyle = '#78E8FF';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(gx, gy - 4);
          ctx.lineTo(gx, gy + 3);
          ctx.moveTo(gx - 2.6, gy - 1.2);
          ctx.lineTo(gx + 2.6, gy - 1.2);
          ctx.stroke();
          if (
            this.hoverMouseX >= 0 &&
            Math.hypot(this.hoverMouseX - gx, this.hoverMouseY - gy) <= 13
          ) {
            this.hoveredTooltip = `${t('death.gravestoneTitle')} (${remStr}) — ${g.regionName}`;
          }
          ctx.restore();
        }
      }
    }

    // 3. Pulsing "You are here" marker + dark pill badge
    const showPlayerHere =
      (isSurface && !this.isInsideUndergroundMask(this.playerX, this.playerZ)) ||
      (area.bounds &&
        this.playerX >= area.bounds.minX &&
        this.playerX <= area.bounds.maxX &&
        this.playerZ >= area.bounds.minZ &&
        this.playerZ <= area.bounds.maxZ);

    if (showPlayerHere) {
      const px = Math.round(toScreenX(this.playerX));
      const py = Math.round(toScreenY(this.playerZ));
      if (px >= -20 && px <= w + 20 && py >= -20 && py <= h + 20) {
        const pulseR = 7 + Math.sin(timeSec * 7) * 4;
        ctx.strokeStyle = '#FF2020';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(px, py, pulseR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(px, py, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.font = 'bold 11px Verdana, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const label = t('worldmap.youAreHere');
        const tw = ctx.measureText(label).width;
        const clampedPx = Math.max(tw / 2 + 8, Math.min(w - tw / 2 - 8, px));
        const bx = clampedPx - tw / 2 - 5;
        const by = Math.max(8, py - 29);
        const bw = tw + 10;
        const bh = 16;

        ctx.fillStyle = 'rgba(20, 16, 12, 0.92)';
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = '#FF3838';
        ctx.lineWidth = 1;
        ctx.strokeRect(bx, by, bw, bh);
        ctx.fillStyle = '#FFFF00';
        ctx.fillText(label, clampedPx, by + bh / 2);

        placedLabels.push({ x1: bx, y1: by, x2: bx + bw, y2: by + bh });
        placedLabels.push({ x1: px - 10, y1: py - 10, x2: px + 10, y2: py + 10 });
      }
    }

    // 4. Collision-Free Viewport-Clamped 3-Tier Region / City / Landmark Labels
    if (this.showLabels && isSurface && this.activePlane === 0) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const sorted = [...this.landmarks].sort((a, b) => b.priority - a.priority);
      const yOffsets = [0, 15, -15, 28, -28];

      for (const lm of sorted) {
        if (this.zoom < lm.minZoom) continue;
        const rawSx = Math.round(toScreenX(lm.x));
        const baseSy = Math.round(toScreenY(lm.z));
        if (rawSx < -60 || rawSx > w + 60 || baseSy < -24 || baseSy > h + 24) continue;

        ctx.font =
          lm.tier === 'region'
            ? 'bold 13px Georgia, serif'
            : lm.tier === 'city'
              ? 'bold 11px Georgia, serif'
              : 'bold 10px Verdana, sans-serif';
        const tw = ctx.measureText(lm.name).width;
        const th = lm.tier === 'region' ? 16 : lm.tier === 'city' ? 14 : 13;
        // Clamp X cleanly inside viewport so coastal labels never clip off edge!
        const sx = Math.max(Math.ceil(tw / 2) + 8, Math.min(w - Math.ceil(tw / 2) - 8, rawSx));

        let chosenY: number | null = null;
        let chosenBox: RectBox | null = null;
        for (const dy of yOffsets) {
          const sy = Math.max(th / 2 + 6, Math.min(h - th / 2 - 6, baseSy + dy));
          const box: RectBox = {
            x1: sx - tw / 2 - 4,
            y1: sy - th / 2 - 1,
            x2: sx + tw / 2 + 4,
            y2: sy + th / 2 + 1,
          };
          if (!placedLabels.some((p) => boxesOverlap(p, box, 3))) {
            chosenY = sy;
            chosenBox = box;
            break;
          }
        }
        if (chosenY === null || !chosenBox) continue;
        placedLabels.push(chosenBox);

        ctx.fillStyle =
          lm.tier === 'region' ? 'rgba(14, 11, 8, 0.72)' : 'rgba(18, 15, 11, 0.58)';
        ctx.fillRect(
          chosenBox.x1,
          chosenBox.y1,
          chosenBox.x2 - chosenBox.x1,
          chosenBox.y2 - chosenBox.y1
        );

        ctx.fillStyle = '#000000';
        ctx.fillText(lm.name, sx + 1, chosenY + 1);
        ctx.fillStyle =
          lm.tier === 'region' ? '#FFE868' : lm.tier === 'city' ? '#FFF6D6' : '#E6D8B5';
        ctx.fillText(lm.name, sx, chosenY);
      }
    }

    // 5. Clickable Overview Inset Minimap (Bottom-Right — cropped cleanly to 0..815 Overworld!)
    if (this.showOverview && isSurface && this.planeCanvases[0] && w > 360 && h > 260) {
      const ovW = 112;
      const ovH = 140;
      const ovX = w - ovW - 10;
      const ovY = h - ovH - 10;
      const surfaceSpanX = Math.min(this.mapSize, CAVERN_REGION_BOUNDS.minX);
      const scaleSrc = this.planeCanvases[0].width / this.mapSize;

      ctx.fillStyle = '#181410';
      ctx.fillRect(ovX - 2, ovY - 2, ovW + 4, ovH + 4);
      ctx.drawImage(
        this.planeCanvases[0],
        0,
        0,
        surfaceSpanX * scaleSrc,
        this.mapSize * scaleSrc,
        ovX,
        ovY,
        ovW,
        ovH
      );

      // Red viewport rectangle
      const viewTilesW = w / this.zoom;
      const viewTilesH = h / this.zoom;
      const vx = ovX + ((this.centerX - viewTilesW / 2) / surfaceSpanX) * ovW;
      const vy = ovY + ((this.centerZ - viewTilesH / 2) / this.mapSize) * ovH;
      const vw = (viewTilesW / surfaceSpanX) * ovW;
      const vh = (viewTilesH / this.mapSize) * ovH;
      const rx1 = Math.max(ovX, vx);
      const ry1 = Math.max(ovY, vy);
      const rx2 = Math.min(ovX + ovW, vx + vw);
      const ry2 = Math.min(ovY + ovH, vy + vh);
      if (rx2 > rx1 && ry2 > ry1) {
        ctx.strokeStyle = '#FF3030';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(rx1, ry1, rx2 - rx1, ry2 - ry1);
      }

      // Yellow player dot in overview
      const pdx = ovX + (Math.min(surfaceSpanX, this.playerX) / surfaceSpanX) * ovW;
      const pdy = ovY + (this.playerZ / this.mapSize) * ovH;
      ctx.fillStyle = '#FFFF00';
      ctx.fillRect(pdx - 1.5, pdy - 1.5, 3, 3);
      ctx.strokeStyle = '#5c5040';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(ovX - 1, ovY - 1, ovW + 2, ovH + 2);
    }

    // 6. Yellow OSRS Hover Tooltip over Facility Icons / Quest Stars
    if (this.hoveredTooltip && this.hoverMouseX >= 0) {
      ctx.font = 'bold 11px Verdana, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const tw = ctx.measureText(this.hoveredTooltip).width;
      const bw = tw + 12;
      const bh = 20;
      const bx = Math.min(w - bw - 8, Math.max(8, this.hoverMouseX + 12));
      const by = Math.max(8, this.hoverMouseY - 26);
      ctx.fillStyle = '#FFFFA0';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = '#181410';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx, by, bw, bh);
      ctx.fillStyle = '#14110D';
      ctx.fillText(this.hoveredTooltip, bx + 6, by + bh / 2);
    }
  }

  destroy(): void {
    this.unsubLang();
    this.close();
    window.removeEventListener('keydown', this.keyHandler);
    window.removeEventListener('pointermove', this.windowPointerMoveHandler);
    window.removeEventListener('pointerup', this.windowPointerUpHandler);
    window.removeEventListener('pointercancel', this.windowPointerUpHandler);
    window.removeEventListener('blur', this.windowBlurHandler);
    this.root.remove();
  }
}
