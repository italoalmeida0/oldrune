// Authentic 2007 OSRS Minimap, Compass, 4 Curved Data Orbs, XP Counter/Drops & World Map Globe

import {
  GravestoneSummary,
  HintArrowState,
  OVERLAY_COLORS,
  PLANES,
  Plane,
  TUTORIAL_SPAWN,
  TileOverlay,
  TileOverlayId,
  TileUnderlayId,
  UNDERLAY_COLORS,
  WORLD_SIZE,
} from '../../../shared/types.js';
import { getZoneAt, getTileIndex, WorldMapData } from '../../../shared/worldMap.js';
import { NPC_SPAWNS } from '../../../shared/npcs.js';
import { QUESTS } from '../../../shared/quests.js';
import { SKILL_META, skillIdFromIndex } from '../../../shared/skills.js';
import type { XpDropEvent } from '../../../shared/types.js';
import { getLang, onLangChange, t, tSkill } from '../i18n/index.js';
import {
  type ContextMenuOption,
  type GroundMarkerDef,
  type HoverTargetInfo,
  type MinimapEntitySnapshot,
  type QuestBeaconTarget,
  type TelemetrySnapshot,
} from './hudTypes.js';
import { renderHudIcon } from '../shared/hudSvgIcons.js';
import { drawMapFacilityIcon, MapFacilityKind, spriteAtlas } from './spriteAtlas.js';

export interface MinimapCallbacks {
  onWalkTile: (x: number, z: number) => void;
  onCompassReset: () => void;
  onSetCameraYaw?: (yawRad: number) => void;
  onToggleQuickPrayers: () => void;
  onOpenQuickPrayerSetup?: () => void;
  onToggleRun: () => void;
  onToggleSpec: () => void;
  onCurePoison?: () => void;
  onOpenWorldMap: () => void;
  onOpenAdminPanel?: () => void;
  onOpenContextMenu?: (clientX: number, clientY: number, options: ContextMenuOption[]) => void;
  onHoverChange?: (hover: HoverTargetInfo | null) => void;
  onSfx?: (sound: string) => void;
}

interface BakedFacility {
  kind: MapFacilityKind;
  x: number;
  z: number;
}

const MINIMAP_DIA = 146;
const MINIMAP_HALF = MINIMAP_DIA / 2;
const MINIMAP_MAX_DIST_SQ = (MINIMAP_HALF + 4) * (MINIMAP_HALF + 4);
const PX_PER_TILE = 4; // ~18 tiles radius visible around center
const MAX_MINIMAP_PLAYERS = 96;
const MAX_MINIMAP_NPCS = 64;
const MAX_MINIMAP_GROUND = 48;
const MAX_MINIMAP_PRIORITY_PLAYERS = 64;
const MAX_XP_DROP_NODES = 12;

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

export class MinimapHud {
  readonly root: HTMLDivElement;
  readonly xpTrackerEl: HTMLDivElement;
  readonly xpDropsLayer: HTMLDivElement;
  readonly zoneCaptionEl: HTMLDivElement;
  readonly telemetryEl: HTMLDivElement;
  readonly adminOrbEl: HTMLButtonElement;
  readonly wildernessBadgeEl: HTMLDivElement;
  readonly multiCombatBadgeEl: HTMLDivElement;
  readonly pkSkullBadgeEl: HTMLDivElement;

  private readonly mapCanvas: HTMLCanvasElement;
  private readonly compassCanvas: HTMLCanvasElement;
  private readonly mapCtx: CanvasRenderingContext2D | null;
  private readonly compassCtx: CanvasRenderingContext2D | null;
  private readonly telOnlineValEl: HTMLElement;
  private readonly telFpsValEl: HTMLElement;
  private readonly telTickValEl: HTMLElement;
  private showPerformanceStats = false;
  private readonly wildernessLevelTextEl: HTMLSpanElement;
  private readonly wildernessRangeTextEl: HTMLSpanElement;
  private readonly multiCombatImg: HTMLImageElement;
  private readonly pkSkullImg: HTMLImageElement;

  private readonly hpOrbEl: HTMLDivElement;
  private readonly hpFillEl: HTMLDivElement;
  private readonly hpValEl: HTMLSpanElement;
  private readonly hpIconImg: HTMLImageElement;

  private readonly prayerOrbEl: HTMLDivElement;
  private readonly prayerFillEl: HTMLDivElement;
  private readonly prayerValEl: HTMLSpanElement;
  private readonly prayerIconImg: HTMLImageElement;

  private readonly runOrbEl: HTMLDivElement;
  private readonly runFillEl: HTMLDivElement;
  private readonly runValEl: HTMLSpanElement;
  private readonly runIconImg: HTMLImageElement;

  private readonly specOrbEl: HTMLDivElement;
  private readonly specFillEl: HTMLDivElement;
  private readonly specValEl: HTMLSpanElement;
  private readonly specIconImg: HTMLImageElement;

  private readonly xpOrbEl: HTMLButtonElement;
  private readonly xpIconImg: HTMLImageElement;
  private readonly worldMapIconImg: HTMLImageElement;
  private readonly xpTotalSpan: HTMLSpanElement;
  private readonly xpSessionSpan: HTMLSpanElement;

  private planeCanvases: HTMLCanvasElement[] = [];
  private planeFacilities: BakedFacility[][] = [];
  private mapSize = WORLD_SIZE;
  private bakeScale = 2;

  private snapshot: MinimapEntitySnapshot = {
    selfX: TUTORIAL_SPAWN.x,
    selfZ: TUTORIAL_SPAWN.z,
    plane: 0,
    cameraYawRad: 0,
    players: [],
    npcs: [],
    groundItems: [],
  };
  private smoothPosInitialized = false;
  private walkFlag: { x: number; z: number; plane: Plane } | null = null;
  private hintArrow: HintArrowState | null = null;
  private shortestPath: readonly { x: number; z: number; plane: Plane }[] = [];
  private shortestPathColor = '#00E5FF';
  private groundMarkers: readonly GroundMarkerDef[] = [];
  private questHelperArrow: QuestBeaconTarget | null = null;
  private activeGravestone: GravestoneSummary | null = null;
  private xpTrackerVisible = true;
  private totalXpVal = 0;
  private sessionXpVal = 0;
  private isPoisoned = false;
  private specHasWeapon = false;
  private specWeaponName = '';
  private specEnergyCost = 0;

  private telemetry: TelemetrySnapshot = { onlineCount: 1, fps: 60, tickMs: 0 };
  private lastCompassYaw = Number.NaN;
  private lastDrawnX = Number.NaN;
  private lastDrawnZ = Number.NaN;
  private lastDrawnPlane = -1;
  private lastDrawnYaw = Number.NaN;
  private lastHintPulse = -1;
  private minimapDirty = true;
  private lastWildernessLevel = -1;
  private lastWildernessCombat = -1;
  private lastSkulled = false;
  private lastMultiCombat = false;
  private lastTelZone = '';
  private lastTelPlane = -1;
  private lastTelOnline = -1;
  private lastTelFps = -1;
  private lastTelTick = '';
  private lastFpsDomUpdateMs = 0;
  private unsubLang: () => void;

  constructor(
    minimapAnchor: HTMLElement,
    hudShell: HTMLElement,
    private readonly cb: MinimapCallbacks
  ) {
    this.root = document.createElement('div');
    this.root.className = 'osrs-minimap-frame';

    // 1. Circular Stone Bezel + Minimap Canvas
    const ring = document.createElement('div');
    ring.className = 'osrs-minimap-ring';

    const mmCopy = () => {
      const l = getLang();
      if (l === 'pt-BR') {
        return {
          clickWalk: 'Clique para andar',
          lookNorth: 'Olhar Norte',
          toggleXp: 'Alternar XP e contador',
          totalXp: 'XP Total:',
          hp: 'Pontos de Vida',
          prayerTip: 'Clique para Orações Rápidas (Botão direito para configurar)',
          runTip: 'Clique para alternar Correr / Andar',
          specTip: 'Clique para alternar Ataque Especial',
          multiCombat: 'Zona de Combate Múltiplo',
          pkSkulled: 'Caveira PK — Você perderá todos os itens ao morrer (exceto 1 com Protect Item)',
          online: ' online',
        };
      }
      if (l === 'es') {
        return {
          clickWalk: 'Haz clic para caminar',
          lookNorth: 'Mirar al Norte',
          toggleXp: 'Alternar XP y contador',
          totalXp: 'XP Total:',
          hp: 'Puntos de Vida',
          prayerTip: 'Clic para Oraciones Rápidas (Clic derecho para configurar)',
          runTip: 'Clic para alternar Correr / Caminar',
          specTip: 'Clic para alternar Ataque Especial',
          multiCombat: 'Zona de Combate Múltiple',
          pkSkulled: 'Calavera PK — Perderás todos los objetos al morir (excepto 1 con Protect Item)',
          online: ' en línea',
        };
      }
      return {
        clickWalk: 'Click to walk',
        lookNorth: 'Look North',
        toggleXp: 'Toggle XP Drops & Counter',
        totalXp: 'Total XP:',
        hp: 'Hitpoints',
        prayerTip: 'Click to toggle Quick-Prayers (Right-click to Setup)',
        runTip: 'Click to toggle Run / Walk',
        specTip: 'Click to toggle Special Attack',
        multiCombat: 'Multi-way Combat Zone',
        pkSkulled: 'PK Skulled — You will lose all items on death (except 1 with Protect Item)',
        online: ' online',
      };
    };
    const initCopy = mmCopy();

    this.mapCanvas = document.createElement('canvas');
    this.mapCanvas.width = MINIMAP_DIA;
    this.mapCanvas.height = MINIMAP_DIA;
    this.mapCanvas.className = 'osrs-minimap-canvas osrs-crisp';
    this.mapCanvas.title = initCopy.clickWalk;
    this.mapCanvas.addEventListener('click', (e) => this.handleMinimapClick(e));
    this.mapCtx = this.mapCanvas.getContext('2d');
    ring.appendChild(this.mapCanvas);
    this.root.appendChild(ring);

    // 2. Compass Orb (Top-Left of Minimap Ring)
    const compassBtn = document.createElement('button');
    compassBtn.type = 'button';
    compassBtn.className = 'osrs-compass-orb';
    compassBtn.title = initCopy.lookNorth;
    this.compassCanvas = document.createElement('canvas');
    this.compassCanvas.width = 30;
    this.compassCanvas.height = 30;
    this.compassCanvas.className = 'osrs-crisp';
    this.compassCtx = this.compassCanvas.getContext('2d');
    compassBtn.appendChild(this.compassCanvas);
    compassBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.cb.onCompassReset();
    });
    compassBtn.addEventListener('mouseenter', () =>
      this.cb.onHoverChange?.({ verb: 'Look North', targetKind: 'none', moreOptionsCount: 3 })
    );
    compassBtn.addEventListener('mouseleave', () => this.cb.onHoverChange?.(null));
    compassBtn.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      this.cb.onOpenContextMenu?.(e.clientX, e.clientY, [
        { verb: 'Look North', onSelect: () => this.cb.onCompassReset() },
        { verb: 'Look East', onSelect: () => this.cb.onSetCameraYaw?.(-Math.PI / 2) },
        { verb: 'Look South', onSelect: () => this.cb.onSetCameraYaw?.(Math.PI) },
        { verb: 'Look West', onSelect: () => this.cb.onSetCameraYaw?.(Math.PI / 2) },
      ]);
    });
    this.root.appendChild(compassBtn);

    // 3. XP Counter Orb (Left of Compass)
    this.xpOrbEl = document.createElement('button');
    this.xpOrbEl.type = 'button';
    this.xpOrbEl.className = 'osrs-xp-orb active';
    this.xpOrbEl.title = initCopy.toggleXp;
    this.xpIconImg = document.createElement('img');
    this.xpIconImg.className = 'osrs-crisp';
    this.xpIconImg.style.width = '22px';
    this.xpIconImg.style.height = '22px';
    this.xpOrbEl.appendChild(this.xpIconImg);
    this.xpOrbEl.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.xpTrackerVisible = !this.xpTrackerVisible;
      this.xpOrbEl.classList.toggle('active', this.xpTrackerVisible);
      this.xpTrackerEl.style.display = this.xpTrackerVisible ? 'flex' : 'none';
    });
    this.xpOrbEl.addEventListener('mouseenter', () =>
      this.cb.onHoverChange?.({ verb: this.xpTrackerVisible ? 'Hide' : 'Show', targetName: 'XP drops', targetKind: 'none', moreOptionsCount: 1 })
    );
    this.xpOrbEl.addEventListener('mouseleave', () => this.cb.onHoverChange?.(null));
    this.xpOrbEl.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const lang = getLang();
      const xpDropsLbl = lang === 'pt-BR' ? 'XP flutuante' : lang === 'es' ? 'XP flotante' : 'XP drops';
      const sessXpLbl = lang === 'pt-BR' ? 'XP da Sessão' : lang === 'es' ? 'XP de Sesión' : 'Session XP';
      this.cb.onOpenContextMenu?.(e.clientX, e.clientY, [
        {
          verb: this.xpTrackerVisible ? 'Hide' : 'Show',
          targetName: xpDropsLbl,
          targetKind: 'none',
          onSelect: () => {
            this.xpTrackerVisible = !this.xpTrackerVisible;
            this.xpOrbEl.classList.toggle('active', this.xpTrackerVisible);
            this.xpTrackerEl.style.display = this.xpTrackerVisible ? 'flex' : 'none';
          },
        },
        {
          verb: 'Reset',
          targetName: sessXpLbl,
          targetKind: 'none',
          onSelect: () => {
            this.sessionXpVal = 0;
            this.xpSessionSpan.textContent = '';
          },
        },
      ]);
    });
    this.root.appendChild(this.xpOrbEl);

    // 4. World Map Globe Orb (Bottom-Right)
    const getWorldMapLabel = () => {
      const lang = getLang();
      return lang === 'pt-BR' ? 'Mapa-Múndi' : lang === 'es' ? 'Mapa Mundial' : 'World Map';
    };
    const worldMapBtn = document.createElement('button');
    worldMapBtn.type = 'button';
    worldMapBtn.className = 'osrs-worldmap-orb';
    worldMapBtn.title = `${getWorldMapLabel()} (M)`;
    this.worldMapIconImg = document.createElement('img');
    this.worldMapIconImg.className = 'osrs-crisp';
    this.worldMapIconImg.style.width = '24px';
    this.worldMapIconImg.style.height = '24px';
    worldMapBtn.appendChild(this.worldMapIconImg);
    worldMapBtn.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.cb.onOpenWorldMap();
    });
    worldMapBtn.addEventListener('mouseenter', () =>
      this.cb.onHoverChange?.({ verb: 'Open', targetName: getWorldMapLabel(), targetKind: 'none' })
    );
    worldMapBtn.addEventListener('mouseleave', () => this.cb.onHoverChange?.(null));
    worldMapBtn.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      this.cb.onOpenContextMenu?.(e.clientX, e.clientY, [
        { verb: 'Open', targetName: getWorldMapLabel(), targetKind: 'none', onSelect: () => this.cb.onOpenWorldMap() },
      ]);
    });
    this.root.appendChild(worldMapBtn);

    // 5. Four Curved Data Orbs on Left Arc
    const mkOrb = (
      cls: string,
      fillColor: string,
      title: string,
      onClick?: () => void
    ): { pill: HTMLDivElement; fill: HTMLDivElement; val: HTMLSpanElement; img: HTMLImageElement } => {
      const pill = document.createElement('div');
      pill.className = `osrs-orb-pill ${cls}`;
      pill.title = title;

      const val = document.createElement('span');
      val.className = 'osrs-orb-value';
      val.textContent = '10';

      const circle = document.createElement('div');
      circle.className = 'osrs-orb-circle';

      const fill = document.createElement('div');
      fill.className = 'osrs-orb-fill';
      fill.style.background = fillColor;

      const img = document.createElement('img');
      img.className = 'osrs-orb-icon osrs-crisp';

      circle.appendChild(fill);
      circle.appendChild(img);
      pill.appendChild(val);
      pill.appendChild(circle);

      if (onClick) {
        pill.addEventListener('click', () => {
          this.cb.onSfx?.('ui_click');
          onClick();
        });
      }
      this.root.appendChild(pill);
      return { pill, fill, val, img };
    };

    const hp = mkOrb('orb-hp', '#B81D1D', initCopy.hp, () => {
      if (this.isPoisoned) this.cb.onCurePoison?.();
    });
    this.hpOrbEl = hp.pill;
    this.hpFillEl = hp.fill;
    this.hpValEl = hp.val;
    this.hpIconImg = hp.img;
    this.hpOrbEl.addEventListener('mouseenter', () => {
      if (this.isPoisoned) {
        this.cb.onHoverChange?.({ verb: 'Cure', targetName: 'Poison', targetKind: 'none' });
      }
    });
    this.hpOrbEl.addEventListener('mouseleave', () => this.cb.onHoverChange?.(null));
    this.hpOrbEl.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (this.isPoisoned) {
        const poisonLbl = getLang() === 'pt-BR' ? 'Veneno' : getLang() === 'es' ? 'Veneno' : 'Poison';
        this.cb.onOpenContextMenu?.(e.clientX, e.clientY, [
          { verb: 'Cure', targetName: poisonLbl, targetKind: 'none', onSelect: () => this.cb.onCurePoison?.() },
        ]);
      }
    });

    const prayer = mkOrb('orb-prayer', '#29B8C8', initCopy.prayerTip, () =>
      this.cb.onToggleQuickPrayers()
    );
    this.prayerOrbEl = prayer.pill;
    this.prayerFillEl = prayer.fill;
    this.prayerValEl = prayer.val;
    this.prayerIconImg = prayer.img;
    this.prayerOrbEl.addEventListener('mouseenter', () =>
      this.cb.onHoverChange?.({ verb: 'Activate', targetName: 'Quick-prayers', targetKind: 'none', moreOptionsCount: 1 })
    );
    this.prayerOrbEl.addEventListener('mouseleave', () => this.cb.onHoverChange?.(null));
    this.prayerOrbEl.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const qpLbl =
        getLang() === 'pt-BR' ? 'Orações Rápidas' : getLang() === 'es' ? 'Oraciones Rápidas' : 'Quick-prayers';
      this.cb.onOpenContextMenu?.(e.clientX, e.clientY, [
        { verb: 'Activate', targetName: qpLbl, targetKind: 'none', onSelect: () => this.cb.onToggleQuickPrayers() },
        { verb: 'Setup', targetName: qpLbl, targetKind: 'none', onSelect: () => this.cb.onOpenQuickPrayerSetup?.() },
      ]);
    });

    const run = mkOrb('orb-run', '#C8A828', initCopy.runTip, () =>
      this.cb.onToggleRun()
    );
    this.runOrbEl = run.pill;
    this.runFillEl = run.fill;
    this.runValEl = run.val;
    this.runIconImg = run.img;
    this.runOrbEl.addEventListener('mouseenter', () =>
      this.cb.onHoverChange?.({ verb: 'Toggle', targetName: 'Run', targetKind: 'none' })
    );
    this.runOrbEl.addEventListener('mouseleave', () => this.cb.onHoverChange?.(null));
    this.runOrbEl.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const runLbl = getLang() === 'pt-BR' ? 'Correr' : getLang() === 'es' ? 'Correr' : 'Run';
      this.cb.onOpenContextMenu?.(e.clientX, e.clientY, [
        { verb: 'Toggle', targetName: runLbl, targetKind: 'none', onSelect: () => this.cb.onToggleRun() },
      ]);
    });

    const spec = mkOrb('orb-spec', '#2D9EC4', initCopy.specTip, () =>
      this.cb.onToggleSpec()
    );
    this.specOrbEl = spec.pill;
    this.specFillEl = spec.fill;
    this.specValEl = spec.val;
    this.specIconImg = spec.img;
    this.specOrbEl.classList.add('no-spec');
    this.specOrbEl.addEventListener('mouseenter', () => {
      const specLbl = getLang() === 'en' ? 'Special Attack' : 'Ataque Especial';
      this.cb.onHoverChange?.({
        verb: this.specHasWeapon ? 'Use' : 'Check',
        targetName: this.specHasWeapon
          ? `${this.specWeaponName} (${this.specEnergyCost}%)`
          : specLbl,
        targetKind: 'none',
      });
    });
    this.specOrbEl.addEventListener('mouseleave', () => this.cb.onHoverChange?.(null));
    this.specOrbEl.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const specLbl = getLang() === 'en' ? 'Special Attack' : 'Ataque Especial';
      this.cb.onOpenContextMenu?.(e.clientX, e.clientY, [
        {
          verb: 'Use',
          targetName: this.specHasWeapon
            ? `${this.specWeaponName} (${this.specEnergyCost}%)`
            : specLbl,
          targetKind: 'none',
          onSelect: () => this.cb.onToggleSpec(),
        },
      ]);
    });

    minimapAnchor.appendChild(this.root);

    // 6. Total XP Tracker Pill + Floating XP Drops Layer
    this.xpTrackerEl = document.createElement('div');
    this.xpTrackerEl.className = 'osrs-xp-tracker';
    const xpTotalLabel = document.createElement('span');
    xpTotalLabel.className = 'osrs-p11 osrs-shadow';
    xpTotalLabel.style.color = '#FF981F';
    xpTotalLabel.style.fontWeight = '700';
    xpTotalLabel.textContent = initCopy.totalXp;
    this.xpTotalSpan = document.createElement('span');
    this.xpTotalSpan.className = 'osrs-b12 osrs-shadow';
    this.xpTotalSpan.style.color = '#FFFFFF';
    this.xpTotalSpan.textContent = '1,154';
    this.xpSessionSpan = document.createElement('span');
    this.xpSessionSpan.className = 'osrs-p11 osrs-shadow';
    this.xpSessionSpan.style.color = '#00FF80';
    this.xpSessionSpan.style.marginLeft = '4px';
    this.xpTrackerEl.append(xpTotalLabel, this.xpTotalSpan, this.xpSessionSpan);
    hudShell.appendChild(this.xpTrackerEl);

    this.xpDropsLayer = document.createElement('div');
    this.xpDropsLayer.className = 'osrs-xp-drops-layer';
    hudShell.appendChild(this.xpDropsLayer);

    // 7a. Sleek minimal zone caption under minimap (clean default HUD — e.g. "Lumbridge" or "Lumbridge (F1)")
    this.zoneCaptionEl = document.createElement('div');
    this.zoneCaptionEl.className = 'osrs-zone-caption osrs-p11 osrs-shadow';
    hudShell.appendChild(this.zoneCaptionEl);

    // 7b. Subtle optional performance stats pill (OFF by default — enabled via Settings -> Display -> Show Performance Stats)
    this.telemetryEl = document.createElement('div');
    this.telemetryEl.className = 'osrs-telemetry-pill hidden';
    const fpsWrap = document.createElement('span');
    this.telFpsValEl = document.createElement('strong');
    this.telFpsValEl.className = 'ok';
    fpsWrap.append(this.telFpsValEl, document.createTextNode(' FPS'));
    const sep1 = document.createElement('span');
    sep1.className = 'sep';
    sep1.textContent = '·';
    const tickWrap = document.createElement('span');
    this.telTickValEl = document.createElement('strong');
    this.telTickValEl.className = 'ok';
    tickWrap.appendChild(this.telTickValEl);
    const sep2 = document.createElement('span');
    sep2.className = 'sep';
    sep2.textContent = '·';
    const onlineWrap = document.createElement('span');
    this.telOnlineValEl = document.createElement('strong');
    this.telOnlineValEl.className = 'ok';
    const onlineTextNode = document.createTextNode(initCopy.online);
    onlineWrap.append(this.telOnlineValEl, onlineTextNode);
    this.telemetryEl.append(fpsWrap, sep1, tickWrap, sep2, onlineWrap);
    hudShell.appendChild(this.telemetryEl);

    // 7c. Admin Panel Golden Crown button (visible strictly when server grants isAdmin === true!)
    this.adminOrbEl = document.createElement('button');
    this.adminOrbEl.type = 'button';
    this.adminOrbEl.className = 'osrs-admin-orb osrs-stone-btn hidden';
    this.adminOrbEl.title = t('admin.title');
    this.adminOrbEl.innerHTML = `${renderHudIcon('crown', 13, 'osrs-hud-svg')}<span>Admin</span>`;
    this.adminOrbEl.addEventListener('click', () => {
      this.cb.onSfx?.('ui_click');
      this.cb.onOpenAdminPanel?.();
    });
    hudShell.appendChild(this.adminOrbEl);

    // 8. Classic Wilderness Skull Level Badge + Combat Range + Multi-Combat Crossed Swords + PK Skull!
    this.wildernessBadgeEl = document.createElement('div');
    this.wildernessBadgeEl.className = 'osrs-wilderness-badge hidden';
    const skullSpan = document.createElement('span');
    skullSpan.className = 'osrs-inline-icon-lbl';
    skullSpan.innerHTML = renderHudIcon('skull', 14, 'osrs-hud-svg');
    this.wildernessLevelTextEl = document.createElement('span');
    this.wildernessRangeTextEl = document.createElement('span');
    this.wildernessRangeTextEl.className = 'osrs-wilderness-range';
    this.wildernessBadgeEl.append(skullSpan, this.wildernessLevelTextEl, this.wildernessRangeTextEl);
    hudShell.appendChild(this.wildernessBadgeEl);

    this.multiCombatBadgeEl = document.createElement('div');
    this.multiCombatBadgeEl.className = 'osrs-multicombat-badge hidden';
    this.multiCombatBadgeEl.title = initCopy.multiCombat;
    this.multiCombatImg = document.createElement('img');
    this.multiCombatImg.className = 'osrs-crisp';
    this.multiCombatImg.style.width = '24px';
    this.multiCombatImg.style.height = '24px';
    this.multiCombatBadgeEl.appendChild(this.multiCombatImg);
    hudShell.appendChild(this.multiCombatBadgeEl);

    this.pkSkullBadgeEl = document.createElement('div');
    this.pkSkullBadgeEl.className = 'osrs-pkskull-badge hidden';
    this.pkSkullBadgeEl.title = initCopy.pkSkulled;
    this.pkSkullImg = document.createElement('img');
    this.pkSkullImg.className = 'osrs-crisp';
    this.pkSkullImg.style.width = '22px';
    this.pkSkullImg.style.height = '22px';
    this.pkSkullBadgeEl.appendChild(this.pkSkullImg);
    hudShell.appendChild(this.pkSkullBadgeEl);

    this.refreshIcons();
    spriteAtlas.onReady(() => this.refreshIcons());
    this.unsubLang = onLangChange(() => {
      const c = mmCopy();
      this.mapCanvas.title = c.clickWalk;
      compassBtn.title = c.lookNorth;
      this.xpOrbEl.title = c.toggleXp;
      worldMapBtn.title = `${getWorldMapLabel()} (M)`;
      this.hpOrbEl.title = c.hp;
      this.prayerOrbEl.title = c.prayerTip;
      this.runOrbEl.title = c.runTip;
      this.specOrbEl.title = c.specTip;
      xpTotalLabel.textContent = c.totalXp;
      onlineTextNode.nodeValue = c.online;
      this.multiCombatBadgeEl.title = c.multiCombat;
      this.pkSkullBadgeEl.title = c.pkSkulled;
      this.adminOrbEl.title = t('admin.title');
      if (this.lastWildernessLevel > 0) {
        this.wildernessLevelTextEl.textContent = t('hud.wilderness', {
          lvl: this.lastWildernessLevel,
        });
      }
    });
    this.drawCompass(0);
    this.renderTelemetry(true);
  }

  private refreshIcons(): void {
    this.hpIconImg.src = spriteAtlas.getUiIconUrl('orb_hp');
    this.prayerIconImg.src = spriteAtlas.getUiIconUrl('orb_prayer');
    this.runIconImg.src = spriteAtlas.getUiIconUrl('orb_run');
    this.specIconImg.src = spriteAtlas.getUiIconUrl('orb_spec');
    this.xpIconImg.src = spriteAtlas.getUiIconUrl('orb_xp');
    this.worldMapIconImg.src = spriteAtlas.getUiIconUrl('orb_worldmap');
    this.multiCombatImg.src = spriteAtlas.getUiIconUrl('status_multicombat');
    this.pkSkullImg.src = spriteAtlas.getUiIconUrl('status_pk_skull');
  }

  setWorldMap(map: WorldMapData, prebakedRgba?: readonly Uint8ClampedArray[]): void {
    const size = map.size || WORLD_SIZE;
    const expectedBytes = size * size * 4;
    const canIngestPrebaked =
      Array.isArray(prebakedRgba) &&
      prebakedRgba.length >= PLANES &&
      prebakedRgba[0]?.byteLength === expectedBytes &&
      prebakedRgba[1]?.byteLength === expectedBytes &&
      prebakedRgba[2]?.byteLength === expectedBytes;

    if (canIngestPrebaked && prebakedRgba) {
      this.ingestPrebakedPlanes(map, prebakedRgba);
    } else {
      this.bakeAllPlanes(map);
    }
    this.minimapDirty = true;
    this.renderMinimap();
    this.renderTelemetry();
  }

  private ingestPrebakedPlanes(
    map: WorldMapData,
    prebakedRgba: readonly Uint8ClampedArray[]
  ): void {
    this.planeCanvases = [];
    this.planeFacilities = [];
    this.mapSize = map.size || WORLD_SIZE;
    this.bakeScale = 1;
    const size = this.mapSize;

    // 1. Zero-stall putImageData upload for all 3 planes (<2ms total on main thread!)
    for (let p = 0; p < PLANES; p++) {
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const ctx = c.getContext('2d')!;
      ctx.imageSmoothingEnabled = false;
      const src = prebakedRgba[p];
      const clamped = new Uint8ClampedArray(
        src.buffer as ArrayBuffer,
        src.byteOffset,
        src.byteLength
      );
      ctx.putImageData(new ImageData(clamped, size, size), 0, 0);
      this.planeCanvases.push(c);
      this.planeFacilities.push([]);
    }

    // 2. Single-pass lightweight facility icon index (no canvas draws)
    const seenPerPlane: Set<string>[] = Array.from({ length: PLANES }, () => new Set<string>());
    const addFac = (plane: number, kind: MapFacilityKind, fx: number, fz: number, cellSpan = 8) => {
      if (plane < 0 || plane >= PLANES) return;
      const key = `${kind}:${Math.floor(fx / cellSpan)}:${Math.floor(fz / cellSpan)}`;
      const seen = seenPerPlane[plane];
      if (seen.has(key)) return;
      seen.add(key);
      this.planeFacilities[plane].push({ kind, x: fx, z: fz });
    };

    for (let i = 0; i < map.objects.length; i++) {
      const obj = map.objects[i];
      const p = obj.plane;
      if (p < 0 || p >= PLANES) continue;
      const fx = obj.x + obj.width * 0.5;
      const fz = obj.z + obj.depth * 0.5;
      const cat = String(obj.category);
      const nm = (obj.name || '').toLowerCase();
      const mod = (obj.modelId || '').toLowerCase();

      if (cat === 'stairs' || cat === 'ladder' || cat === 'trapdoor') {
        if (cat === 'trapdoor' || nm.includes('dungeon') || nm.includes('cave') || nm.includes('hole')) {
          addFac(p, 'dungeon', fx, fz, 10);
        }
      } else if (cat === 'rock') {
        addFac(p, 'mining', fx, fz, 18);
      } else if (cat === 'bank_booth' || cat === 'bank_chest') {
        addFac(p, 'bank', fx, fz, 12);
      } else if (cat === 'ge_booth') {
        addFac(p, 'ge', fx, fz, 16);
      } else if (cat === 'altar' || cat === 'godsword_altar') {
        addFac(p, nm.includes('rune') || mod.includes('rune') ? 'rc_altar' : 'altar', fx, fz, 10);
      } else if (cat === 'furnace') {
        addFac(p, 'furnace', fx, fz, 10);
      } else if (cat === 'anvil') {
        addFac(p, 'anvil', fx, fz, 10);
      } else if (cat === 'range' || nm.includes('range') || nm.includes('stove')) {
        addFac(p, 'cooking', fx, fz, 10);
      } else if (cat === 'fishing_spot' || nm.includes('fishing spot')) {
        addFac(p, 'fishing', fx, fz, 14);
      } else if (nm.includes('spinning wheel')) {
        addFac(p, 'spinning', fx, fz, 10);
      } else if (nm.includes('pottery')) {
        addFac(p, 'pottery', fx, fz, 10);
      } else if (nm.includes('windmill') || nm.includes('hopper')) {
        addFac(p, 'windmill', fx, fz, 14);
      } else if (nm.includes('canoe')) {
        addFac(p, 'canoe', fx, fz, 12);
      } else if (nm.includes('mysterious ruins') || nm.includes('runecraft') || cat === 'fairy_ring') {
        addFac(p, 'rc_altar', fx, fz, 12);
      } else if (cat === 'sarcophagus' || cat === 'mole_hill' || cat === 'slayer_pillar') {
        addFac(p, 'dungeon', fx, fz, cat === 'slayer_pillar' ? 16 : 10);
      } else if (cat === 'tzhaar_vent') {
        const isEntrance = nm.includes('entrance') || nm.includes('cave') || nm.includes('exit');
        addFac(p, isEntrance ? 'dungeon' : 'furnace', fx, fz, isEntrance ? 10 : 14);
      } else if (cat === 'barrows_chest') {
        addFac(p, 'ge', fx, fz, 12);
      }
    }

    const questStartNpcIds = new Set(QUESTS.map((q) => q.startNpcId.toLowerCase()));
    for (let i = 0; i < NPC_SPAWNS.length; i++) {
      const npc = NPC_SPAWNS[i];
      const p = npc.plane;
      if (p < 0 || p >= PLANES) continue;
      const type = npc.typeId.toLowerCase();
      const fx = npc.x + 0.5;
      const fz = npc.z + 0.5;
      if (type.includes('tanner') || type.includes('ellis')) addFac(p, 'tanner', fx, fz, 10);
      else if (type.includes('hairdresser')) addFac(p, 'hairdresser', fx, fz, 10);
      else if (type.includes('thessalia') || type.includes('makeover')) addFac(p, 'makeover', fx, fz, 10);
      else if (type.includes('seaman') || type.includes('captain') || type.includes('customs')) addFac(p, 'ship', fx, fz, 12);
      else if (type.includes('shop') || type.includes('store') || type.includes('merchant')) addFac(p, 'shop_general', fx, fz, 12);
      else if (type.includes('magic') && type.includes('shop')) addFac(p, 'shop_magic', fx, fz, 12);
      else if (type.includes('aubury') || type.includes('betty')) addFac(p, 'shop_magic', fx, fz, 12);
      else if (type.includes('sword') || type.includes('horvik') || type.includes('scavvo') || type.includes('lowe')) addFac(p, 'shop_sword', fx, fz, 12);
      else if (type.includes('bartender') || type.includes('barmaid')) addFac(p, 'shop_pub', fx, fz, 12);
      if (questStartNpcIds.has(type)) {
        addFac(p, 'quest', fx, fz, 10);
      }
    }
  }

  private bakeAllPlanes(map: WorldMapData): void {
    this.planeCanvases = [];
    this.planeFacilities = [];
    this.mapSize = map.size || WORLD_SIZE;
    // Use 1px/tile ImageData buffer on >=512 worlds (bakes 1024x1024x3 in <20ms instead of 2s!)
    this.bakeScale = this.mapSize >= 512 ? 1 : 2;
    const scale = this.bakeScale;
    const w = this.mapSize * scale;
    const h = this.mapSize * scale;
    const ulLut = buildAbgrTable(UNDERLAY_COLORS as Record<number, string>, '#4D7A32');
    const ovLut = buildAbgrTable(OVERLAY_COLORS as Record<number, string>, '#787670');
    const oceanAbgr = hexToAbgr32(OVERLAY_COLORS[TileOverlay.WATER_OCEAN] ?? '#2E6FA3');
    const voidAbgr = hexToAbgr32('#000000');

    for (let p = 0; p < PLANES; p++) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d')!;
      ctx.imageSmoothingEnabled = false;

      // Fast Uint32Array ImageData terrain fill
      const imgData = ctx.createImageData(w, h);
      const px32 = new Uint32Array(imgData.data.buffer);
      px32.fill(p === 0 ? oceanAbgr : voidAbgr);

      const planeOffset = getTileIndex(p, 0, 0);
      for (let z = 0; z < this.mapSize; z++) {
        const rowBase = planeOffset + z * this.mapSize;
        for (let x = 0; x < this.mapSize; x++) {
          const idx = rowBase + x;
          const ov = map.overlays[idx] as TileOverlayId;
          const ul = map.underlays[idx] as TileUnderlayId;
          if (p > 0 && ov === TileOverlay.NONE && map.buildingIds[idx] === 0) {
            continue;
          }
          const col32 = ov !== TileOverlay.NONE ? ovLut[ov] : ulLut[ul];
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

      // Thin tile-edge walls (cardinal + NW_DIAG / NE_DIAG chamfers + hedges, low stone, archways, stiles!)
      for (const wall of map.walls) {
        if (wall.plane !== p) continue;
        const kind = String(wall.kind);
        const edge = String(wall.edge);
        const isDoor =
          kind === 'door_wood' ||
          kind === 'gate_wood' ||
          kind === 'gate_iron' ||
          kind === 'toll_gate' ||
          kind === 'portcullis';
        ctx.fillStyle = isDoor
          ? '#FF2424'
          : kind === 'wall_hedge'
            ? '#2A5E1E'
            : kind === 'stile'
              ? '#B0844A'
              : kind === 'wall_fence'
                ? '#C4A876'
                : kind === 'wall_low_stone'
                  ? '#B6B2A8'
                  : kind === 'wall_archway'
                    ? '#D8D2C6'
                    : kind === 'wall_sandstone'
                      ? '#F0DFB8'
                      : kind === 'wall_gothic'
                        ? '#A4A2AC'
                        : '#F0ECE4';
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

      // Deduplicated facility icons for this plane (rendered upright at 60 FPS inside circular minimap!)
      const facs: BakedFacility[] = [];
      const seenFac = new Set<string>();
      const addFac = (kind: MapFacilityKind, fx: number, fz: number, cellSpan = 8) => {
        const key = `${kind}:${Math.floor(fx / cellSpan)}:${Math.floor(fz / cellSpan)}`;
        if (seenFac.has(key)) return;
        seenFac.add(key);
        facs.push({ kind, x: fx, z: fz });
      };

      // Notable objects: leafy tree rosettes, wheat, rocks, stairs, banks, altars, wilderness ditch + facilities!
      for (const obj of map.objects) {
        if (obj.plane !== p) continue;
        const px = obj.x * scale;
        const pz = obj.z * scale;
        const cx = px + (obj.width * scale) / 2;
        const cz = pz + (obj.depth * scale) / 2;
        const fx = obj.x + obj.width * 0.5;
        const fz = obj.z + obj.depth * 0.5;
        const cat = String(obj.category);
        const nm = (obj.name || '').toLowerCase();
        const mod = (obj.modelId || '').toLowerCase();

        if (cat === 'stairs' || cat === 'ladder' || cat === 'trapdoor') {
          ctx.fillStyle = '#FF2828';
          ctx.fillRect(px - 1, pz - 1, Math.max(2, scale + 2), Math.max(2, scale + 2));
          ctx.fillStyle = '#FFE040';
          ctx.fillRect(px, pz, Math.max(1, scale), Math.max(1, scale));
          if (cat === 'trapdoor' || nm.includes('dungeon') || nm.includes('cave') || nm.includes('hole')) {
            addFac('dungeon', fx, fz, 10);
          }
        } else if (cat === 'tree') {
          const r = scale === 1 ? Math.max(1.1, Math.min(2.1, obj.width * 0.6)) : Math.max(2, Math.min(3.4, obj.width * scale * 0.65));
          ctx.fillStyle = '#142B0C';
          ctx.beginPath();
          ctx.arc(cx, cz, r + 0.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = mod.includes('dead')
            ? '#5E5346'
            : mod.includes('snow')
              ? '#D8E6F0'
              : mod.includes('palm') || mod.includes('banana')
                ? '#4CA632'
                : '#2E6E1E';
          ctx.beginPath();
          ctx.arc(cx, cz, r, 0, Math.PI * 2);
          ctx.fill();
          if (!mod.includes('dead') && !mod.includes('snow')) {
            ctx.fillStyle = '#5BB43A';
            ctx.fillRect(Math.round(cx - 0.5), Math.round(cz - 0.5), 1, 1);
          }
        } else if (cat === 'wheat') {
          ctx.fillStyle = '#D9B63E';
          ctx.fillRect(px, pz, scale, scale);
        } else if (cat === 'rock') {
          ctx.fillStyle = '#524F4A';
          ctx.fillRect(px, pz, scale, scale);
          addFac('mining', fx, fz, 18);
        } else if (cat === 'bank_booth' || cat === 'bank_chest') {
          ctx.fillStyle = '#FFD030';
          ctx.fillRect(px, pz, Math.max(1, scale), Math.max(1, scale));
          addFac('bank', fx, fz, 12);
        } else if (cat === 'ge_booth') {
          ctx.fillStyle = '#FFD030';
          ctx.fillRect(px, pz, Math.max(1, scale), Math.max(1, scale));
          addFac('ge', fx, fz, 16);
        } else if (cat === 'altar' || cat === 'godsword_altar') {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(px, pz, Math.max(1, scale), Math.max(1, scale));
          addFac(nm.includes('rune') || mod.includes('rune') ? 'rc_altar' : 'altar', fx, fz, 10);
        } else if (cat === 'furnace') {
          addFac('furnace', fx, fz, 10);
        } else if (cat === 'anvil') {
          addFac('anvil', fx, fz, 10);
        } else if (cat === 'range' || nm.includes('range') || nm.includes('stove')) {
          addFac('cooking', fx, fz, 10);
        } else if (cat === 'fishing_spot' || nm.includes('fishing spot')) {
          addFac('fishing', fx, fz, 14);
        } else if (nm.includes('spinning wheel')) {
          addFac('spinning', fx, fz, 10);
        } else if (nm.includes('pottery')) {
          addFac('pottery', fx, fz, 10);
        } else if (nm.includes('windmill') || nm.includes('hopper')) {
          addFac('windmill', fx, fz, 14);
        } else if (nm.includes('canoe')) {
          addFac('canoe', fx, fz, 12);
        } else if (nm.includes('mysterious ruins') || nm.includes('runecraft') || cat === 'fairy_ring') {
          addFac('rc_altar', fx, fz, 12);
        } else if (cat === 'sarcophagus' || cat === 'mole_hill' || cat === 'slayer_pillar') {
          addFac('dungeon', fx, fz, cat === 'slayer_pillar' ? 16 : 10);
        } else if (cat === 'tzhaar_vent') {
          const isEntrance = nm.includes('entrance') || nm.includes('cave') || nm.includes('exit');
          addFac(isEntrance ? 'dungeon' : 'furnace', fx, fz, isEntrance ? 10 : 14);
        } else if (cat === 'barrows_chest') {
          ctx.fillStyle = '#FFD030';
          ctx.fillRect(px, pz, Math.max(1, scale), Math.max(1, scale));
          addFac('ge', fx, fz, 12);
        } else if (cat === 'wilderness_ditch') {
          ctx.fillStyle = '#E82020';
          ctx.fillRect(px, pz, Math.max(1, obj.width * scale), Math.max(1, scale));
        }
      }

      // Notable NPC facility icons on plane (shops, all dynamic quest starts, tanner, hairdresser, charter ships)
      const questStartNpcIds = new Set(QUESTS.map((q) => q.startNpcId.toLowerCase()));
      for (const npc of NPC_SPAWNS) {
        if (npc.plane !== p) continue;
        const type = npc.typeId.toLowerCase();
        const fx = npc.x + 0.5;
        const fz = npc.z + 0.5;
        if (type.includes('tanner') || type.includes('ellis')) addFac('tanner', fx, fz, 10);
        else if (type.includes('hairdresser')) addFac('hairdresser', fx, fz, 10);
        else if (type.includes('thessalia') || type.includes('makeover')) addFac('makeover', fx, fz, 10);
        else if (type.includes('seaman') || type.includes('captain') || type.includes('customs')) addFac('ship', fx, fz, 12);
        else if (type.includes('shop') || type.includes('store') || type.includes('merchant')) addFac('shop_general', fx, fz, 12);
        else if (type.includes('magic') && type.includes('shop')) addFac('shop_magic', fx, fz, 12);
        else if (type.includes('aubury') || type.includes('betty')) addFac('shop_magic', fx, fz, 12);
        else if (type.includes('sword') || type.includes('horvik') || type.includes('scavvo') || type.includes('lowe')) addFac('shop_sword', fx, fz, 12);
        else if (type.includes('bartender') || type.includes('barmaid')) addFac('shop_pub', fx, fz, 12);
        if (questStartNpcIds.has(type)) {
          addFac('quest', fx, fz, 10);
        }
      }

      this.planeCanvases.push(c);
      this.planeFacilities.push(facs);
    }
  }

  updateVitals(v: {
    hp: number;
    maxHp: number;
    prayer: number;
    maxPrayer: number;
    runEnergy: number; // 0..10000
    specEnergy: number; // 0..100
    runEnabled: boolean;
    specArmed: boolean;
    prayersActive: boolean;
    poisoned?: boolean;
    hasSpecWeapon?: boolean;
    specName?: string;
    specCost?: number;
  }): void {
    const pctColor = (pct: number): string => {
      if (pct >= 0.7) return '#00FF00';
      if (pct >= 0.35) return '#FFFF00';
      return '#FF3030';
    };

    const hpPct = Math.max(0, Math.min(1, v.hp / Math.max(1, v.maxHp)));
    this.isPoisoned = !!v.poisoned;
    this.hpValEl.textContent = `${v.hp}`;
    this.hpValEl.style.color = pctColor(hpPct);
    this.hpFillEl.style.height = `${Math.round(hpPct * 100)}%`;
    this.hpFillEl.style.background = v.poisoned ? '#24A824' : '#B81D1D';
    this.hpOrbEl.classList.toggle('poisoned', this.isPoisoned);
    this.hpOrbEl.title = this.isPoisoned
      ? `${t('hud.hp')}: ${v.hp} / ${v.maxHp} (POISONED)`
      : `${t('hud.hp')}: ${v.hp} / ${v.maxHp}`;

    const prPct = Math.max(0, Math.min(1, v.prayer / Math.max(1, v.maxPrayer)));
    this.prayerValEl.textContent = `${v.prayer}`;
    this.prayerValEl.style.color = pctColor(prPct);
    this.prayerFillEl.style.height = `${Math.round(prPct * 100)}%`;
    this.prayerOrbEl.classList.toggle('active-glow', v.prayersActive);
    this.prayerOrbEl.title = `${t('hud.prayer')}: ${v.prayer} / ${v.maxPrayer}`;

    const runInt = Math.floor(Math.max(0, Math.min(10000, v.runEnergy)) / 100);
    const runPct = runInt / 100;
    this.runValEl.textContent = `${runInt}`;
    this.runValEl.style.color = pctColor(runPct);
    this.runFillEl.style.height = `${runInt}%`;
    this.runFillEl.style.background = v.runEnabled ? '#E8C838' : '#8A7838';
    this.runOrbEl.classList.toggle('run-active', v.runEnabled);
    this.runOrbEl.title = `${t('hud.run')}: ${runInt}%`;

    const specInt = Math.max(0, Math.min(100, Math.round(v.specEnergy)));
    if (v.hasSpecWeapon !== undefined) {
      this.specHasWeapon = v.hasSpecWeapon;
      this.specWeaponName = v.specName ?? '';
      this.specEnergyCost = v.specCost ?? 0;
    }
    const specReady = this.specHasWeapon && specInt >= (this.specEnergyCost || 25);
    this.specValEl.textContent = `${specInt}`;
    this.specValEl.style.color = this.specHasWeapon ? pctColor(specInt / 100) : '#A8A295';
    this.specFillEl.style.height = `${specInt}%`;
    this.specFillEl.style.background = v.specArmed && this.specHasWeapon
      ? '#4EE2FF'
      : specReady
        ? '#2D9EC4'
        : '#3A5E6A';
    this.specOrbEl.classList.toggle('active-glow', v.specArmed && this.specHasWeapon);
    this.specOrbEl.classList.toggle('has-spec', this.specHasWeapon);
    this.specOrbEl.classList.toggle('ready-spec', specReady);
    this.specOrbEl.classList.toggle('no-spec', !this.specHasWeapon);
    const lang = getLang();
    const specTitle = lang === 'en' ? 'Special Attack' : 'Ataque Especial';
    const costLbl = lang === 'pt-BR' ? 'custo' : lang === 'es' ? 'coste' : 'cost';
    const armedTag = lang === 'pt-BR' ? ' [ARMADO]' : lang === 'es' ? ' [ARMADO]' : ' [ARMED]';
    const readyTag = lang === 'pt-BR' ? ' [PRONTO]' : lang === 'es' ? ' [LISTO]' : ' [READY]';
    const noWepTip =
      lang === 'pt-BR'
        ? 'Equipe uma arma com ataque especial para ativar'
        : lang === 'es'
          ? 'Equipa un arma con ataque especial para activar'
          : 'Wield a special attack weapon to activate';
    this.specOrbEl.title = this.specHasWeapon
      ? `${specTitle}: ${specInt}% — ${this.specWeaponName} (${this.specEnergyCost}% ${costLbl})${
          v.specArmed ? armedTag : specReady ? readyTag : ''
        }`
      : `${specTitle}: ${specInt}% (${noWepTip})`;
  }

  setTotalXp(totalXp: number): void {
    this.totalXpVal = Math.max(0, Math.floor(totalXp));
    this.xpTotalSpan.textContent = this.totalXpVal.toLocaleString('en-US');
  }

  pushXpDrops(drops: readonly XpDropEvent[]): void {
    if (!this.xpTrackerVisible || drops.length === 0) return;
    const count = Math.min(drops.length, MAX_XP_DROP_NODES);
    for (let idx = 0; idx < count; idx++) {
      const drop = drops[idx];
      const xpVal = drop.xpTenths / 10;
      if (xpVal <= 0) continue;
      this.sessionXpVal += xpVal;
      this.xpSessionSpan.textContent = `(+${Math.floor(this.sessionXpVal).toLocaleString('en-US')})`;
      while (this.xpDropsLayer.childElementCount >= MAX_XP_DROP_NODES) {
        this.xpDropsLayer.firstElementChild?.remove();
      }
      const skillId = skillIdFromIndex(drop.skillIndex);
      const row = document.createElement('div');
      row.className = 'osrs-xp-drop-item';
      row.style.top = `${idx * 18}px`;
      row.title = `${tSkill(skillId) || SKILL_META[skillId].name}: +${xpVal} XP`;

      const icon = document.createElement('img');
      icon.className = 'osrs-crisp';
      icon.style.width = '16px';
      icon.style.height = '16px';
      icon.src = spriteAtlas.getUiIconUrl(`skill_${skillId}`);

      const txt = document.createElement('span');
      txt.textContent = `+${Number.isInteger(xpVal) ? xpVal : xpVal.toFixed(1)}`;

      row.appendChild(icon);
      row.appendChild(txt);
      this.xpDropsLayer.appendChild(row);
      window.setTimeout(() => row.remove(), 2250);
    }
  }

  setWalkFlag(x: number, z: number, plane: Plane): void {
    this.walkFlag = { x, z, plane };
    this.minimapDirty = true;
    this.renderMinimap();
  }

  clearWalkFlag(): void {
    if (this.walkFlag !== null) {
      this.walkFlag = null;
      this.minimapDirty = true;
    }
  }

  setHintArrow(hint: HintArrowState | null): void {
    this.hintArrow = hint;
    this.minimapDirty = true;
    this.renderMinimap();
  }

  setShortestPath(tiles: readonly { x: number; z: number; plane: Plane }[] | null, color?: string): void {
    this.shortestPath = tiles && tiles.length > 0 ? tiles : [];
    if (color) this.shortestPathColor = color;
    this.minimapDirty = true;
    this.renderMinimap();
  }

  setGroundMarkers(markers: readonly GroundMarkerDef[]): void {
    this.groundMarkers = markers;
    this.minimapDirty = true;
    this.renderMinimap();
  }

  setQuestHelperArrow(target: QuestBeaconTarget | null): void {
    this.questHelperArrow = target;
    this.minimapDirty = true;
    this.renderMinimap();
  }

  setQuestHelperTarget(target: QuestBeaconTarget | null): void {
    this.setQuestHelperArrow(target);
  }

  setGravestone(gravestone: GravestoneSummary | null): void {
    this.activeGravestone = gravestone;
    this.minimapDirty = true;
    this.renderMinimap();
  }

  setFps(fps: number): void {
    this.telemetry.fps = fps;
    this.renderTelemetry(false);
  }

  setTelemetry(t: Partial<TelemetrySnapshot>): void {
    let nonFpsChanged = false;
    if (t.onlineCount !== undefined && t.onlineCount !== this.telemetry.onlineCount) {
      this.telemetry.onlineCount = t.onlineCount;
      nonFpsChanged = true;
    }
    if (t.tickMs !== undefined && t.tickMs !== this.telemetry.tickMs) {
      this.telemetry.tickMs = t.tickMs;
      nonFpsChanged = true;
    }
    if (t.pingMs !== undefined) {
      this.telemetry.pingMs = t.pingMs;
    }
    if (t.fps !== undefined) {
      this.telemetry.fps = t.fps;
    }
    this.renderTelemetry(nonFpsChanged);
  }

  updateEntities(snap: MinimapEntitySnapshot): void {
    // Preserve smooth 60-FPS interpolated selfX/selfZ from updateSmoothCamera() so integer tick
    // frames NEVER snap the minimap forward by 1-3 tiles mid-stride! Only snap on init, plane
    // change, or teleport (>6.5 tiles).
    const jumpDist = Math.hypot(snap.selfX - this.snapshot.selfX, snap.selfZ - this.snapshot.selfZ);
    const shouldSnapPos =
      !this.smoothPosInitialized || snap.plane !== this.snapshot.plane || jumpDist > 6.5;

    if (shouldSnapPos) {
      this.snapshot.selfX = snap.selfX;
      this.snapshot.selfZ = snap.selfZ;
      this.snapshot.plane = snap.plane;
      this.snapshot.cameraYawRad = snap.cameraYawRad;
      if (this.walkFlag && this.walkFlag.plane !== snap.plane) {
        this.walkFlag = null;
      }
    }
    this.snapshot.selfId = snap.selfId;
    this.snapshot.targetPlayerId = snap.targetPlayerId;
    this.snapshot.players = snap.players;
    this.snapshot.npcs = snap.npcs;
    this.snapshot.groundItems = snap.groundItems;
    this.snapshot.friendNames = snap.friendNames;
    if (snap.multiCombat !== undefined) this.setMultiCombat(snap.multiCombat);
    if (snap.skulled !== undefined) this.setPkSkulled(snap.skulled);

    this.minimapDirty = true;
    this.drawCompass(this.snapshot.cameraYawRad);
    this.renderMinimap();
    this.renderTelemetry(true);
  }

  updateSmoothCamera(selfX: number, selfZ: number, plane: Plane, cameraYawRad: number): void {
    // Mutate in-place — ZERO per-frame object allocations at 60 FPS!
    this.smoothPosInitialized = true;
    this.snapshot.selfX = selfX;
    this.snapshot.selfZ = selfZ;
    this.snapshot.plane = plane;
    this.snapshot.cameraYawRad = cameraYawRad;
    let flagCleared = false;
    if (
      this.walkFlag &&
      (this.walkFlag.plane !== plane ||
        (Math.abs(this.walkFlag.x + 0.5 - selfX) <= 0.65 &&
          Math.abs(this.walkFlag.z + 0.5 - selfZ) <= 0.65))
    ) {
      this.walkFlag = null;
      flagCleared = true;
    }
    this.drawCompass(cameraYawRad);

    // Dirty-check: skip redundant 60-FPS minimap canvas redraws when completely stationary!
    const hasActiveHint =
      this.hintArrow !== null &&
      this.hintArrow.type !== 'none' &&
      this.hintArrow.x !== undefined &&
      this.hintArrow.z !== undefined;
    const hintPulse = hasActiveHint ? (Math.floor(performance.now() / 320) & 1) : -1;
    const moved =
      this.minimapDirty ||
      flagCleared ||
      plane !== this.lastDrawnPlane ||
      Math.abs(selfX - this.lastDrawnX) > 0.015 ||
      Math.abs(selfZ - this.lastDrawnZ) > 0.015 ||
      Math.abs(cameraYawRad - this.lastDrawnYaw) > 0.0025 ||
      (hasActiveHint && hintPulse !== this.lastHintPulse);

    if (moved) {
      this.renderMinimap();
    }
  }

  setWildernessLevel(level: number, combatLevel?: number, skulled?: boolean): void {
    const cLvl = combatLevel ?? this.lastWildernessCombat;
    if (level !== this.lastWildernessLevel || cLvl !== this.lastWildernessCombat) {
      this.lastWildernessLevel = level;
      this.lastWildernessCombat = cLvl;
      if (level > 0) {
        this.wildernessLevelTextEl.textContent = t('hud.wilderness', { lvl: level });
        if (cLvl > 0) {
          const minCb = Math.max(3, cLvl - level);
          const maxCb = Math.min(126, cLvl + level);
          this.wildernessRangeTextEl.textContent = `(${minCb}-${maxCb})`;
          this.wildernessRangeTextEl.style.display = 'inline';
        } else {
          this.wildernessRangeTextEl.style.display = 'none';
        }
        this.wildernessBadgeEl.classList.remove('hidden');
      } else {
        this.wildernessBadgeEl.classList.add('hidden');
      }
    }
    if (skulled !== undefined) {
      this.setPkSkulled(skulled);
    }
  }

  setMultiCombat(active: boolean): void {
    if (active === this.lastMultiCombat) return;
    this.lastMultiCombat = active;
    this.multiCombatBadgeEl.classList.toggle('hidden', !active);
  }

  setPkSkulled(skulled: boolean): void {
    if (skulled === this.lastSkulled) return;
    this.lastSkulled = skulled;
    this.pkSkullBadgeEl.classList.toggle('hidden', !skulled);
  }

  setShowPerformanceStats(show: boolean): void {
    this.showPerformanceStats = show;
    this.telemetryEl.classList.toggle('hidden', !show);
    if (show) {
      this.renderTelemetry(true);
    }
  }

  setIsAdmin(isAdmin: boolean): void {
    this.adminOrbEl.classList.toggle('hidden', !isAdmin);
  }

  private renderTelemetry(force = false): void {
    const now = performance.now();
    const shouldRefreshFps = force || now - this.lastFpsDomUpdateMs >= 200;
    if (!force && !shouldRefreshFps) return;

    const zoneName = getZoneAt(Math.round(this.snapshot.selfX), Math.round(this.snapshot.selfZ)).name;
    if (zoneName !== this.lastTelZone || this.snapshot.plane !== this.lastTelPlane) {
      this.lastTelZone = zoneName;
      this.lastTelPlane = this.snapshot.plane;
      this.zoneCaptionEl.textContent =
        this.snapshot.plane > 0 ? `${zoneName} (F${this.snapshot.plane})` : zoneName;
    }

    if (!this.showPerformanceStats) return;

    if (this.telemetry.onlineCount !== this.lastTelOnline) {
      this.lastTelOnline = this.telemetry.onlineCount;
      this.telOnlineValEl.textContent = this.telemetry.onlineCount.toLocaleString('en-US');
    }
    const fpsInt = Math.round(this.telemetry.fps);
    if (shouldRefreshFps && fpsInt !== this.lastTelFps) {
      this.lastFpsDomUpdateMs = now;
      this.lastTelFps = fpsInt;
      this.telFpsValEl.textContent = `${fpsInt}`;
      this.telFpsValEl.className = fpsInt >= 45 ? 'ok' : 'warn';
    } else if (shouldRefreshFps) {
      this.lastFpsDomUpdateMs = now;
    }
    const tickStr = `${this.telemetry.tickMs.toFixed(1)}ms`;
    if (tickStr !== this.lastTelTick) {
      this.lastTelTick = tickStr;
      this.telTickValEl.textContent = tickStr;
      this.telTickValEl.className =
        this.telemetry.tickMs <= 50 ? 'ok' : this.telemetry.tickMs <= 100 ? 'warn' : 'bad';
    }
  }

  private handleMinimapClick(e: MouseEvent): void {
    const rect = this.mapCanvas.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * MINIMAP_DIA - MINIMAP_HALF;
    const sy = ((e.clientY - rect.top) / rect.height) * MINIMAP_DIA - MINIMAP_HALF;
    if (sx * sx + sy * sy > (MINIMAP_HALF - 2) * (MINIMAP_HALF - 2)) return;

    // Undo rotation (+cameraYawRad) via -cameraYawRad to get world pixel delta
    const cos = Math.cos(this.snapshot.cameraYawRad);
    const sin = Math.sin(this.snapshot.cameraYawRad);
    const rx = sx * cos + sy * sin;
    const rz = -sx * sin + sy * cos;

    const tx = Math.max(0, Math.min(this.mapSize - 1, Math.floor(this.snapshot.selfX + rx / PX_PER_TILE)));
    const tz = Math.max(0, Math.min(this.mapSize - 1, Math.floor(this.snapshot.selfZ + rz / PX_PER_TILE)));

    this.walkFlag = { x: tx, z: tz, plane: this.snapshot.plane };
    this.minimapDirty = true;
    this.cb.onSfx?.('ui_click');
    this.cb.onWalkTile(tx, tz);
    this.renderMinimap();
  }

  private drawCompass(yawRad: number): void {
    if (Math.abs(yawRad - this.lastCompassYaw) < 1e-4) return;
    this.lastCompassYaw = yawRad;
    const ctx = this.compassCtx;
    if (!ctx) return;
    const W = 30;
    const H = 30;
    const cx = 15;
    const cy = 15;
    ctx.clearRect(0, 0, W, H);

    // Classic aged parchment dial with dark carved bronze ring
    ctx.fillStyle = '#C9B88E';
    ctx.beginPath();
    ctx.arc(cx, cy, 13.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#5C4A2E';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(yawRad);

    // Four cardinal tick notches (authentic OSRS compass face)
    ctx.fillStyle = '#7A1818';
    ctx.fillRect(-0.5, -13, 1.5, 3);
    ctx.fillStyle = '#5E4B2F';
    ctx.fillRect(-0.5, 10, 1.5, 3);
    ctx.fillRect(10, -0.5, 3, 1.5);
    ctx.fillRect(-13, -0.5, 3, 1.5);

    // Red North half of compass star needle
    ctx.fillStyle = '#CC1A1A';
    ctx.strokeStyle = '#1C140C';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(0, -10.5);
    ctx.lineTo(3.5, 0);
    ctx.lineTo(-3.5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Steel-ivory South half
    ctx.fillStyle = '#E8E4D8';
    ctx.beginPath();
    ctx.moveTo(0, 10.5);
    ctx.lineTo(3.5, 0);
    ctx.lineTo(-3.5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crisp black 'N' with light halo at North edge (always legible!)
    ctx.font = 'bold 8px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#E6D6AE';
    ctx.strokeText('N', 0, -6.5);
    ctx.fillStyle = '#111111';
    ctx.fillText('N', 0, -6.5);

    ctx.restore();

    // Center gold pin
    ctx.fillStyle = '#D9A426';
    ctx.fillRect(cx - 1.5, cy - 1.5, 3, 3);
  }

  private drawMinimapDot(
    ctx: CanvasRenderingContext2D,
    wx: number,
    wz: number,
    selfX: number,
    selfZ: number,
    cosYaw: number,
    sinYaw: number,
    color: string
  ): boolean {
    const dx = (wx + 0.5 - selfX) * PX_PER_TILE;
    const dz = (wz + 0.5 - selfZ) * PX_PER_TILE;
    if (dx * dx + dz * dz > MINIMAP_MAX_DIST_SQ) return false;
    const rx = Math.round(MINIMAP_HALF + dx * cosYaw - dz * sinYaw);
    const rz = Math.round(MINIMAP_HALF + dx * sinYaw + dz * cosYaw);
    ctx.fillStyle = '#000000';
    ctx.fillRect(rx - 1, rz - 1, 4, 4);
    ctx.fillStyle = color;
    ctx.fillRect(rx - 2, rz - 2, 3, 3);
    return true;
  }

  private renderMinimap(): void {
    const ctx = this.mapCtx;
    if (!ctx) return;

    const { selfX, selfZ, plane, cameraYawRad, selfId, targetPlayerId, friendNames } = this.snapshot;
    this.lastDrawnX = selfX;
    this.lastDrawnZ = selfZ;
    this.lastDrawnPlane = plane;
    this.lastDrawnYaw = cameraYawRad;
    this.minimapDirty = false;

    ctx.imageSmoothingEnabled = false;

    ctx.save();
    ctx.clearRect(0, 0, MINIMAP_DIA, MINIMAP_DIA);
    ctx.beginPath();
    ctx.arc(MINIMAP_HALF, MINIMAP_HALF, MINIMAP_HALF - 1, 0, Math.PI * 2);
    ctx.clip();

    ctx.fillStyle =
      plane === 0
        ? OVERLAY_COLORS[TileOverlay.WATER_OCEAN] ?? '#2E6FA3'
        : '#000000';
    ctx.fillRect(0, 0, MINIMAP_DIA, MINIMAP_DIA);

    const planeCanvas = this.planeCanvases[plane];

    // Draw ONLY the cropped ~42x42-tile visible window around the player (590x fewer source pixels than 1024x1024!)
    if (planeCanvas) {
      const marginTiles = 21;
      const srcScale = this.bakeScale;
      const sx0 = Math.max(0, Math.floor(selfX - marginTiles) * srcScale);
      const sz0 = Math.max(0, Math.floor(selfZ - marginTiles) * srcScale);
      const sx1 = Math.min(planeCanvas.width, Math.ceil(selfX + marginTiles) * srcScale);
      const sz1 = Math.min(planeCanvas.height, Math.ceil(selfZ + marginTiles) * srcScale);
      const sw = sx1 - sx0;
      const sh = sz1 - sz0;
      if (sw > 0 && sh > 0) {
        const dx0 = (sx0 / srcScale - selfX) * PX_PER_TILE;
        const dz0 = (sz0 / srcScale - selfZ) * PX_PER_TILE;
        const dw = (sw / srcScale) * PX_PER_TILE;
        const dh = (sh / srcScale) * PX_PER_TILE;
        ctx.save();
        ctx.translate(MINIMAP_HALF, MINIMAP_HALF);
        ctx.rotate(cameraYawRad);
        ctx.drawImage(planeCanvas, sx0, sz0, sw, sh, dx0, dz0, dw, dh);
        ctx.restore();
      }
    }

    const cosYaw = Math.cos(cameraYawRad);
    const sinYaw = Math.sin(cameraYawRad);

    // Upright cached pure-vector facility badges (ZERO save/rotate/restore per icon, ZERO emoji fillText!)
    const facilities = this.planeFacilities[plane];
    if (facilities) {
      const facMaxSq = (MINIMAP_HALF - 3) * (MINIMAP_HALF - 3);
      for (let i = 0; i < facilities.length; i++) {
        const f = facilities[i];
        const rawDx = f.x - selfX;
        if (rawDx > 20 || rawDx < -20) continue;
        const rawDz = f.z - selfZ;
        if (rawDz > 20 || rawDz < -20) continue;
        const dx = rawDx * PX_PER_TILE;
        const dz = rawDz * PX_PER_TILE;
        if (dx * dx + dz * dz > facMaxSq) continue;
        const sx = MINIMAP_HALF + dx * cosYaw - dz * sinYaw;
        const sy = MINIMAP_HALF + dx * sinYaw + dz * cosYaw;
        drawMapFacilityIcon(ctx, f.kind, sx, sy, 5.5);
      }
    }

    // 0a. Ground Markers mini-tiles on Minimap (when enabled)
    if (this.groundMarkers.length > 0) {
      for (let i = 0; i < this.groundMarkers.length; i++) {
        const gm = this.groundMarkers[i];
        if (gm.plane !== plane) continue;
        const dx = (gm.x + 0.5 - selfX) * PX_PER_TILE;
        const dz = (gm.z + 0.5 - selfZ) * PX_PER_TILE;
        if (dx * dx + dz * dz > MINIMAP_MAX_DIST_SQ) continue;
        const sx = Math.round(MINIMAP_HALF + dx * cosYaw - dz * sinYaw);
        const sy = Math.round(MINIMAP_HALF + dx * sinYaw + dz * cosYaw);
        ctx.fillStyle = '#000000';
        ctx.fillRect(sx - 2, sy - 2, 5, 5);
        ctx.fillStyle = gm.color || '#FFD54F';
        ctx.fillRect(sx - 1, sy - 1, 3, 3);
      }
    }

    // 0b. Shortest Path GPS Dotted Trail (on active plane)
    if (this.shortestPath.length > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(0, 24, 38, 0.85)';
      ctx.lineWidth = 3.5;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      let started = false;
      let lastPt: { sx: number; sy: number } | null = null;
      for (let i = 0; i < this.shortestPath.length; i++) {
        const pt = this.shortestPath[i];
        if (pt.plane !== plane) continue;
        const dx = (pt.x + 0.5 - selfX) * PX_PER_TILE;
        const dz = (pt.z + 0.5 - selfZ) * PX_PER_TILE;
        const sx = MINIMAP_HALF + dx * cosYaw - dz * sinYaw;
        const sy = MINIMAP_HALF + dx * sinYaw + dz * cosYaw;
        if (!started) {
          ctx.moveTo(sx, sy);
          started = true;
        } else {
          ctx.lineTo(sx, sy);
        }
        lastPt = { sx, sy };
      }
      if (started) {
        ctx.stroke();
        ctx.strokeStyle = this.shortestPathColor;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.setLineDash([]);
      if (lastPt) {
        const dSq = (lastPt.sx - MINIMAP_HALF) ** 2 + (lastPt.sy - MINIMAP_HALF) ** 2;
        if (dSq <= MINIMAP_MAX_DIST_SQ) {
          ctx.fillStyle = this.shortestPathColor;
          ctx.strokeStyle = '#000000';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(lastPt.sx, lastPt.sy, 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // 1. Ground items (Red, hard-capped for 10k hotspot safety, zero allocs)
    const groundItems = this.snapshot.groundItems;
    let drawn = 0;
    for (let i = 0; i < groundItems.length && drawn < MAX_MINIMAP_GROUND; i++) {
      const g = groundItems[i];
      if (g.plane !== plane) continue;
      if (this.drawMinimapDot(ctx, g.x, g.z, selfX, selfZ, cosYaw, sinYaw, '#FF0000')) drawn++;
    }

    // 2. NPCs (Yellow, hard-capped, zero allocs)
    const npcs = this.snapshot.npcs;
    drawn = 0;
    for (let i = 0; i < npcs.length && drawn < MAX_MINIMAP_NPCS; i++) {
      const n = npcs[i];
      if (n.plane !== plane || n.dead) continue;
      if (this.drawMinimapDot(ctx, n.x, n.z, selfX, selfZ, cosYaw, sinYaw, '#FFFF00')) drawn++;
    }

    // 3a. Other Players (White, hard-capped <= 96; defer friends & target to pass 3b on top!)
    const players = this.snapshot.players;
    const hasFriends = friendNames !== undefined && friendNames.size > 0;
    drawn = 0;
    for (let i = 0; i < players.length && drawn < MAX_MINIMAP_PLAYERS; i++) {
      const p = players[i];
      if (p.plane !== plane || p.dead) continue;
      if (selfId !== undefined && p.id === selfId) continue;
      if (targetPlayerId !== undefined && p.id === targetPlayerId) continue;
      if (hasFriends && p.name && friendNames.has(p.name.toLowerCase())) continue;
      if (this.drawMinimapDot(ctx, p.x, p.z, selfX, selfZ, cosYaw, sinYaw, '#FFFFFF')) drawn++;
    }

    // 3b. Priority overlay pass: Friends (Green) & Combat Target (White) ALWAYS drawn on top!
    if (hasFriends || targetPlayerId !== undefined) {
      let prioDrawn = 0;
      for (let i = 0; i < players.length && prioDrawn < MAX_MINIMAP_PRIORITY_PLAYERS; i++) {
        const p = players[i];
        if (p.plane !== plane || p.dead) continue;
        if (selfId !== undefined && p.id === selfId) continue;
        const isTarget = targetPlayerId !== undefined && p.id === targetPlayerId;
        const isFriend = hasFriends && !!p.name && friendNames.has(p.name.toLowerCase());
        if (!isTarget && !isFriend) continue;
        if (
          this.drawMinimapDot(
            ctx,
            p.x,
            p.z,
            selfX,
            selfZ,
            cosYaw,
            sinYaw,
            isFriend ? '#00FF00' : '#FFFFFF'
          )
        ) {
          prioDrawn++;
        }
      }
    }

    // Red Walking Flag (centered on tile, upright in screen space!)
    if (this.walkFlag && this.walkFlag.plane === plane) {
      const dx = (this.walkFlag.x + 0.5 - selfX) * PX_PER_TILE;
      const dz = (this.walkFlag.z + 0.5 - selfZ) * PX_PER_TILE;
      const fx = Math.round(MINIMAP_HALF + dx * cosYaw - dz * sinYaw);
      const fy = Math.round(MINIMAP_HALF + dx * sinYaw + dz * cosYaw);
      ctx.fillStyle = '#C8C8C8';
      ctx.fillRect(fx, fy - 10, 1, 10);
      ctx.fillStyle = '#E81A1A';
      ctx.beginPath();
      ctx.moveTo(fx + 1, fy - 10);
      ctx.lineTo(fx + 8, fy - 7);
      ctx.lineTo(fx + 1, fy - 4);
      ctx.closePath();
      ctx.fill();
    }

    // Yellow Tutorial Hint Arrow (on target tile or clamped to circular rim, upright!)
    if (
      this.hintArrow &&
      this.hintArrow.type !== 'none' &&
      this.hintArrow.x !== undefined &&
      this.hintArrow.z !== undefined &&
      (this.hintArrow.plane === undefined || this.hintArrow.plane === plane)
    ) {
      const dx = (this.hintArrow.x + 0.5 - selfX) * PX_PER_TILE;
      const dz = (this.hintArrow.z + 0.5 - selfZ) * PX_PER_TILE;
      let hx = dx * cosYaw - dz * sinYaw;
      let hy = dx * sinYaw + dz * cosYaw;
      const dist = Math.hypot(hx, hy);
      const maxR = MINIMAP_HALF - 10;
      if (dist > maxR && dist > 0.01) {
        hx = (hx / dist) * maxR;
        hy = (hy / dist) * maxR;
      }
      const ax = Math.round(MINIMAP_HALF + hx);
      const ay = Math.round(MINIMAP_HALF + hy);
      const pulse = Math.floor(performance.now() / 320) & 1;
      this.lastHintPulse = pulse;
      ctx.fillStyle = pulse === 0 ? '#FFE600' : '#FFAA00';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax - 5, ay - 9);
      ctx.lineTo(ax + 5, ay - 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      this.lastHintPulse = -1;
    }

    // Death's Domain permanent Lumbridge Graveyard indicator on Plane 0
    if (this.snapshot.plane === 0) {
      const ddx = (467.5 - selfX) * PX_PER_TILE;
      const ddz = (836.5 - selfZ) * PX_PER_TILE;
      const drx = ddx * cosYaw - ddz * sinYaw;
      const dry = ddx * sinYaw + ddz * cosYaw;
      if (Math.hypot(drx, dry) <= MINIMAP_HALF - 7) {
        const mx = Math.round(MINIMAP_HALF + drx);
        const my = Math.round(MINIMAP_HALF + dry);
        ctx.fillStyle = '#1b1824';
        ctx.strokeStyle = '#78E8FF';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(mx, my, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#E8F6FF';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(mx, my - 2.3);
        ctx.lineTo(mx, my + 2.3);
        ctx.moveTo(mx - 1.8, my - 0.5);
        ctx.lineTo(mx + 1.8, my - 0.5);
        ctx.stroke();
      }
    }

    // Active Gravestone Pulsing Marker on Minimap (clamped to rim when distant!)
    if (this.activeGravestone) {
      const gdx = (this.activeGravestone.x + 0.5 - selfX) * PX_PER_TILE;
      const gdz = (this.activeGravestone.z + 0.5 - selfZ) * PX_PER_TILE;
      let gx = gdx * cosYaw - gdz * sinYaw;
      let gy = gdx * sinYaw + gdz * cosYaw;
      const gDist = Math.hypot(gx, gy);
      const maxR = MINIMAP_HALF - 9;
      if (gDist > maxR && gDist > 0.01) {
        gx = (gx / gDist) * maxR;
        gy = (gy / gDist) * maxR;
      }
      const ax = Math.round(MINIMAP_HALF + gx);
      const ay = Math.round(MINIMAP_HALF + gy);
      const pulse = Math.floor(performance.now() / 320) & 1;
      ctx.fillStyle = pulse === 0 ? '#78E8FF' : '#FFFFFF';
      ctx.strokeStyle = '#0D1B24';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(ax, ay - 2, 4, Math.PI, 0);
      ctx.lineTo(ax + 4, ay + 4);
      ctx.lineTo(ax - 4, ay + 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#0D1B24';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(ax, ay - 3);
      ctx.lineTo(ax, ay + 2);
      ctx.moveTo(ax - 2, ay - 1);
      ctx.lineTo(ax + 2, ay - 1);
      ctx.stroke();
    }

    // Quest Helper Flashing Arrow + Target Dot on Minimap (clamped to rim when distant!)
    if (this.questHelperArrow) {
      const dx = (this.questHelperArrow.x + 0.5 - selfX) * PX_PER_TILE;
      const dz = (this.questHelperArrow.z + 0.5 - selfZ) * PX_PER_TILE;
      let qx = dx * cosYaw - dz * sinYaw;
      let qy = dx * sinYaw + dz * cosYaw;
      const qDist = Math.hypot(qx, qy);
      const maxR = MINIMAP_HALF - 9;
      const isClamped = qDist > maxR && qDist > 0.01;
      if (isClamped) {
        qx = (qx / qDist) * maxR;
        qy = (qy / qDist) * maxR;
      }
      const ax = Math.round(MINIMAP_HALF + qx);
      const ay = Math.round(MINIMAP_HALF + qy);
      const pulse = Math.floor(performance.now() / 360) & 1;
      const isCyan = this.questHelperArrow.color === 'cyan';
      if (!isClamped) {
        ctx.fillStyle = isCyan ? '#42E8FF' : '#FFD848';
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(ax, ay, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = isCyan
        ? pulse === 0
          ? '#42E8FF'
          : '#FFD848'
        : pulse === 0
          ? '#FFD848'
          : '#66EEFF';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax - 4.5, ay - 8);
      ctx.lineTo(ax + 4.5, ay - 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Self White Dot dead-center
    ctx.fillStyle = '#000000';
    ctx.fillRect(MINIMAP_HALF - 1, MINIMAP_HALF - 1, 4, 4);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(MINIMAP_HALF - 2, MINIMAP_HALF - 2, 3, 3);

    ctx.restore();
  }

  destroy(): void {
    this.unsubLang();
    this.root.remove();
    this.xpTrackerEl.remove();
    this.xpDropsLayer.remove();
    this.zoneCaptionEl.remove();
    this.telemetryEl.remove();
    this.adminOrbEl.remove();
    this.wildernessBadgeEl.remove();
    this.multiCombatBadgeEl.remove();
    this.pkSkullBadgeEl.remove();
  }
}
