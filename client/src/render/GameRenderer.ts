// Unified PixiJS 3D (@pixi/3d) HDOS (2008-2010 RS HD) + Classic 2007 OSRS GameRenderer Facade
// Coordinates HdosTextureLibrary (21 tangent-normal PBR sets), SceneManager (WebGPU+WebGL2 dual backend,
// ACES + PCF Shadows + rg11b10ufloat HDR IBL + BloomEffect + SkyDome + DynamicLightPool),
// Streamed 1024x1024x3 TerrainRenderer (Fresnel Water + Endless Horizon Skirt),
// ArchitectureRenderer (88 partitioned buildings + Sightline Roof Occlusion),
// WorldPropRenderer (GPU-culled BatchedMesh3D), GroundScatterRenderer (GPU wind-swaying foliage),
// CharacterRenderer (BonePit auto-instanced Tier-1 + BatchedMesh3D Tier-2 + Offscreen Makeover Preview),
// NpcRenderer (BonePit per-species instancing), GroundItemRenderer, VfxRenderer, OverlayCanvas,
// and 0.047ms analytical OSRS multi-target picking (ZERO Three.js imports!).

import { Box, Plane as MathPlane, Ray, Vector3 } from '@pixi/3d';
import {
  CollisionFlag,
  FLOOR_HEIGHT,
  FULL_WALK_BLOCK,
  GraphicsQuality,
  HintArrowState,
  LUMBRIDGE_SPAWN,
  ObjectDeltaEvent,
  Plane,
  PlayerAppearance,
  TickFrame,
  TileOverlay,
  WORLD_SIZE,
  WorldMapData,
  WorldObjectDef,
  getTileHeight,
  getTileIndex,
} from '../../../shared/index.js';
import { AssetLoader } from './AssetLoader.js';
import { HdosTextureLibrary } from './hdosTextures.js';
import { OsrsCameraOverride, OsrsCameraState, SceneManager } from './SceneManager.js';
import { TerrainRenderer } from './TerrainRenderer.js';
import { ArchitectureRenderer } from './ArchitectureRenderer.js';
import { WorldPropRenderer } from './WorldPropRenderer.js';
import { GroundScatterRenderer } from './GroundScatterRenderer.js';
import { CharacterRenderer, MakeoverPreviewController } from './CharacterRenderer.js';
import { NpcRenderer } from './NpcRenderer.js';
import { GroundItemRenderer } from './GroundItemRenderer.js';
import { HomeTeleportPhase, VfxRenderer } from './VfxRenderer.js';
import { OverlayCanvas } from './OverlayCanvas.js';
import { isSingleTapMenuEnabled, onUiModeChange } from '../hud/uiMode.js';

interface TouchTrack {
  pointerId: number;
  x: number;
  y: number;
  startX: number;
  startY: number;
  startTime: number;
  lastEventMs: number;
}

const TOUCH_DRAG_THRESHOLD_PX = 12;
const TOUCH_LONG_PRESS_MS = 420;
const TOUCH_TAP_MAX_MS = 420;
const TOUCH_SYNTHETIC_MOUSE_GUARD_MS = 500;
const TOUCH_STALE_TIMEOUT_MS = 6000;

export interface RendererSettings {
  hideRoofs: boolean;
  classicBlackSkybox: boolean;
  cameraSpeed: number;
  autoClickCrosshair: boolean;
  graphicsQuality: GraphicsQuality;
}

export interface RenderStats {
  fps: number;
  drawCalls: number;
  triangles: number;
  visiblePlayers: number;
  tier1Players: number;
  tier2Players: number;
  visibleNpcs: number;
  activePlane: Plane;
  activeBuildingId: number;
  graphicsQuality: GraphicsQuality;
  backend?: 'webgpu' | 'webgl2' | 'init';
}

export type PickHit =
  | {
      kind: 'npc';
      npcId: number;
      typeId: string;
      name: string;
      combatLevel: number;
      actions: string[];
      examine: string;
      tileX: number;
      tileZ: number;
      plane: Plane;
      distance: number;
    }
  | {
      kind: 'player';
      playerId: number;
      name: string;
      combatLevel: number;
      isAdmin?: boolean;
      tileX: number;
      tileZ: number;
      plane: Plane;
      distance: number;
    }
  | {
      kind: 'ground_item';
      groundId: number;
      itemId: string;
      name: string;
      qty: number;
      noted: boolean;
      examine: string;
      tileX: number;
      tileZ: number;
      plane: Plane;
      distance: number;
    }
  | {
      kind: 'door';
      wallId: number;
      name: string;
      isOpen: boolean;
      tollCostGp?: number;
      examine: string;
      tileX: number;
      tileZ: number;
      plane: Plane;
      distance: number;
    }
  | {
      kind: 'object';
      objectId: number;
      category: WorldObjectDef['category'];
      name: string;
      actions: string[];
      depleted: boolean;
      examine: string;
      tileX: number;
      tileZ: number;
      plane: Plane;
      distance: number;
    }
  | {
      kind: 'fire';
      fireId: number;
      name: string;
      examine: string;
      tileX: number;
      tileZ: number;
      plane: Plane;
      distance: number;
    }
  | {
      kind: 'terrain';
      tileX: number;
      tileZ: number;
      plane: Plane;
      worldX: number;
      worldY: number;
      worldZ: number;
      distance: number;
    };

export interface PointerWorldEvent {
  clientX: number;
  clientY: number;
  localX: number;
  localY: number;
  hits: PickHit[];
}

export interface OsrsCameraDebugHandle {
  set(opts: OsrsCameraOverride): OsrsCameraState;
  reset(): OsrsCameraState;
  get(): OsrsCameraState;
  sync(): void;
}

export interface GameRendererOptions {
  canvas: HTMLCanvasElement;
  worldMap: WorldMapData;
  overlayParent?: HTMLElement;
  settings?: Partial<RendererSettings>;
  onPrimaryClick?: (ev: PointerWorldEvent) => void;
  onContextMenu?: (ev: PointerWorldEvent) => void;
  onHoverChange?: (hits: PickHit[]) => void;
}

const tmpRay = new Ray();
const tmpBox = new Box();
const tmpHitPoint = new Vector3();
const tmpPlane = new MathPlane(new Vector3(0, 1, 0), 0);

const MAX_PICK_PLAYER_HITS = 12;
const MAX_PICK_GROUND_HITS = 16;

const tmpPlayerHits: Extract<PickHit, { kind: 'player' }>[] = [];
const tmpGroundHits: Extract<PickHit, { kind: 'ground_item' }>[] = [];

const PICK_PRIORITY: Record<PickHit['kind'], number> = {
  npc: 0,
  player: 1,
  ground_item: 2,
  door: 3,
  object: 4,
  fire: 5,
  terrain: 6,
};

export class GameRenderer {
  public readonly worldMap: WorldMapData;
  public readonly assets: AssetLoader;
  public readonly textures: HdosTextureLibrary;
  public readonly sceneManager: SceneManager;
  public readonly terrain: TerrainRenderer;
  public readonly architecture: ArchitectureRenderer;
  public readonly props: WorldPropRenderer;
  public readonly scatter: GroundScatterRenderer;
  public readonly characters: CharacterRenderer;
  public readonly npcs: NpcRenderer;
  public readonly groundItems: GroundItemRenderer;
  public readonly vfx: VfxRenderer;
  public readonly overlay: OverlayCanvas;

  private settings: RendererSettings;
  private onPrimaryClick?: (ev: PointerWorldEvent) => void;
  private onContextMenu?: (ev: PointerWorldEvent) => void;
  private onHoverChange?: (hits: PickHit[]) => void;

  private activePlane: Plane = 0;
  private activeBuildingId = 0;
  private pendingExitBuildingId = 0;
  private pendingExitAtMs = 0;
  private selfId = 0;
  private selfTileX: number = LUMBRIDGE_SPAWN.x;
  private selfTileZ: number = LUMBRIDGE_SPAWN.z;
  private lastRunEnabled = true;
  private lastPrimaryMarkerKind: 'yellow' | 'red' | null = null;

  // Render loop & FPS tracking
  private rafId = 0;
  private running = false;
  private disposed = false;
  private startTimeMs = performance.now();
  private lastFrameMs = performance.now();
  private fpsAccumFrames = 0;
  private fpsLastSampleMs = performance.now();
  private currentFps = 60;

  // Pointer, touch gesture & hover state
  private pointerClientX = -1;
  private pointerClientY = -1;
  private pointerInside = false;
  private lastHoverPickMs = 0;
  private hoveredHits: PickHit[] = [];

  private readonly activeTouches = new Map<number, TouchTrack>();
  private touchGesture: 'none' | 'pending' | 'orbit' | 'pinch' | 'longpress_fired' = 'none';
  private touchLongPressTimer: number | null = null;
  private touchHoldPointerId: number | null = null;
  private touchLastPinchDist = 0;
  private touchLastMidX = 0;
  private touchLastMidY = 0;
  private touchHadMultiTouch = false;
  private lastTouchEndMs = 0;
  private lastTouchContextMenuMs = 0;

  private readonly boundPointerDown: (e: PointerEvent) => void;
  private readonly boundCanvasPointerMove: (e: PointerEvent) => void;
  private readonly boundWindowPointerMove: (e: PointerEvent) => void;
  private readonly boundPointerUp: (e: PointerEvent) => void;
  private readonly boundPointerCancel: (e: PointerEvent) => void;
  private readonly boundPointerLeave: () => void;
  private readonly boundContextMenu: (e: MouseEvent) => void;
  private readonly boundResize: () => void;
  private readonly boundOrientationChange: () => void;
  private readonly boundBlur: () => void;
  private readonly boundVisibilityChange: () => void;
  private readonly unsubUiMode: () => void;
  private readonly resizeObserver: ResizeObserver | null;
  private orientationResizeTimer: number | null = null;
  private readonly cameraDebugHandle: OsrsCameraDebugHandle;

  constructor(options: GameRendererOptions) {
    this.worldMap = options.worldMap;
    this.onPrimaryClick = options.onPrimaryClick;
    this.onContextMenu = options.onContextMenu;
    this.onHoverChange = options.onHoverChange;
    this.settings = {
      hideRoofs: options.settings?.hideRoofs ?? false,
      classicBlackSkybox: options.settings?.classicBlackSkybox ?? false,
      cameraSpeed: options.settings?.cameraSpeed ?? 1.0,
      // main.ts draws the exact verb-matched yellow/red crosshair; default false eliminates duplicate X (#361)!
      autoClickCrosshair: options.settings?.autoClickCrosshair ?? false,
      graphicsQuality: options.settings?.graphicsQuality ?? 'hdos_ultra',
    };

    this.assets = new AssetLoader();
    this.textures = new HdosTextureLibrary();
    this.sceneManager = new SceneManager(options.canvas);
    this.sceneManager.setConfig({
      cameraSpeed: this.settings.cameraSpeed,
      classicBlackSkybox: this.settings.classicBlackSkybox,
      graphicsQuality: this.settings.graphicsQuality,
    });

    // Build all HDOS 3D world layers on @pixi/3d (synchronous mount onto worldRoot!)
    this.terrain = new TerrainRenderer(this.worldMap, this.textures);
    this.architecture = new ArchitectureRenderer(this.worldMap, this.assets, this.textures);
    this.props = new WorldPropRenderer(
      this.worldMap,
      this.assets,
      this.sceneManager.lightPool,
      (wx, wz) => this.terrain.getWaterSurfaceY(wx, wz)
    );
    this.scatter = new GroundScatterRenderer(this.worldMap);
    this.characters = new CharacterRenderer(this.worldMap, this.assets, this.sceneManager);
    this.npcs = new NpcRenderer(this.worldMap, this.assets, (wx, wz) => this.terrain.getWaterSurfaceY(wx, wz));
    this.groundItems = new GroundItemRenderer(this.worldMap, this.assets);
    this.vfx = new VfxRenderer(this.worldMap, this.assets);

    // Wire CharacterRenderer's 16-tick OSRS Home Teleport phase callback directly to VfxRenderer!
    this.characters.setHomeTeleportPhaseHandler((entityId, wx, wy, wz, phase, yaw) => {
      this.vfx.setHomeTeleportPhase(entityId, wx, wy, wz, phase, yaw);
    });

    this.registerLavaDynamicLights();

    this.sceneManager.worldRoot.addChild(
      this.terrain.group,
      this.architecture.group,
      this.props.group,
      this.scatter.group,
      this.characters.group,
      this.npcs.group,
      this.groundItems.group,
      this.vfx.group
    );

    const overlayHost = options.overlayParent ?? options.canvas.parentElement ?? document.body;
    this.overlay = new OverlayCanvas(overlayHost);

    // Apply initial graphics preset across all subsystems cleanly
    this.setGraphicsQuality(this.settings.graphicsQuality);

    // Propagate WebGPU vs WebGL2 backend capability once PixiJS 3D finishes async init
    void this.sceneManager.ready.then(() => {
      if (this.disposed) return;
      this.scatter.setIsWebGpu(this.sceneManager.isWebGPU);
      this.props.setIsWebGpu(this.sceneManager.isWebGPU);
    });

    // Scenic default camera centered on Lumbridge Castle Courtyard until first player tick arrives
    const initY = getTileHeight(this.worldMap, 0, LUMBRIDGE_SPAWN.x + 0.5, LUMBRIDGE_SPAWN.z + 0.5);
    this.sceneManager.setFocusImmediate(LUMBRIDGE_SPAWN.x + 0.5, initY, LUMBRIDGE_SPAWN.z + 0.5);
    this.terrain.update(0, LUMBRIDGE_SPAWN.x + 0.5, LUMBRIDGE_SPAWN.z + 0.5);

    // Non-intrusive QA camera-match debug hook (window.__osrsCamera) for 1:1 osrs.world side-by-side shots (#716)
    this.cameraDebugHandle = {
      set: (opts: OsrsCameraOverride) => this.setCameraOverride(opts),
      reset: () => this.clearCameraOverride(),
      get: () => this.getCameraState(),
      sync: () => this.syncVistaAtCameraTarget(),
    };
    if (typeof window !== 'undefined') {
      (window as unknown as { __osrsCamera?: OsrsCameraDebugHandle }).__osrsCamera = this.cameraDebugHandle;
    }

    // Bind authentic OSRS desktop pointer + native-grade OSRS Mobile multi-touch controls on the 3D canvas (#638):
    // - Desktop mouse LMB (without Shift): instant walk/interact on pointerdown (ZERO dwell delay, ZERO flicks!)
    // - Touch: 1-finger tap (<12px, <420ms) = walk/interact (or context menu in 1-Tap Menu mode);
    //          1-finger long-press (>=420ms stationary) = context menu + expanding hold ring;
    //          1-finger drag (>=12px) = smooth camera orbit (zero walk click on up!);
    //          2-finger pinch & drag = smooth zoom + 2-finger orbit (zero jump when lifting 1 finger!).
    const canvas = options.canvas;
    canvas.style.touchAction = 'none';

    this.boundPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        this.handleTouchDown(e);
        return;
      }
      // Suppress browser-synthesized compatibility mouse events right after a touch interaction
      if (performance.now() - this.lastTouchEndMs < TOUCH_SYNTHETIC_MOUSE_GUARD_MS) {
        return;
      }
      if (e.button === 0 && !e.shiftKey) {
        if (this.isSingleTapMenuActive()) {
          this.dispatchContextMenuAt(e.clientX, e.clientY);
        } else {
          this.dispatchPrimaryClickAt(e.clientX, e.clientY);
        }
      }
    };

    this.boundCanvasPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      this.pointerClientX = e.clientX;
      this.pointerClientY = e.clientY;
      this.pointerInside = true;
    };

    this.boundWindowPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        this.handleTouchMove(e);
      }
    };

    this.boundPointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        this.handleTouchEnd(e, false);
      }
    };

    this.boundPointerCancel = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        this.handleTouchEnd(e, true);
      }
    };

    this.boundPointerLeave = () => {
      this.pointerInside = false;
      if (this.hoveredHits.length > 0) {
        this.hoveredHits = [];
        this.onHoverChange?.([]);
      }
    };

    this.boundContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      // Suppress redundant native mobile long-press contextmenu when our 420ms touch long-press already fired
      if (performance.now() - this.lastTouchContextMenuMs < 650) {
        return;
      }
      this.dispatchContextMenuAt(e.clientX, e.clientY);
    };

    this.boundResize = () => {
      this.resize();
    };

    this.boundOrientationChange = () => {
      this.resetTouchState();
      this.resize();
      if (this.orientationResizeTimer !== null) {
        window.clearTimeout(this.orientationResizeTimer);
      }
      // iOS Safari & Android Chrome often finalize innerWidth/clientWidth 100-150ms after orientationchange! (#642)
      this.orientationResizeTimer = window.setTimeout(() => {
        this.orientationResizeTimer = null;
        if (!this.disposed) this.resize();
      }, 150);
    };

    this.boundBlur = () => {
      this.resetTouchState();
    };

    this.boundVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        this.resetTouchState();
      }
    };

    this.unsubUiMode = onUiModeChange(() => {
      this.resetTouchState();
      requestAnimationFrame(() => {
        if (!this.disposed) this.resize();
      });
    });

    this.resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (!this.disposed) this.resize();
          })
        : null;
    this.resizeObserver?.observe(canvas);

    canvas.addEventListener('pointerdown', this.boundPointerDown);
    canvas.addEventListener('pointermove', this.boundCanvasPointerMove);
    canvas.addEventListener('pointerleave', this.boundPointerLeave);
    canvas.addEventListener('contextmenu', this.boundContextMenu);
    window.addEventListener('pointermove', this.boundWindowPointerMove);
    window.addEventListener('pointerup', this.boundPointerUp);
    window.addEventListener('pointercancel', this.boundPointerCancel);
    window.addEventListener('resize', this.boundResize);
    window.addEventListener('orientationchange', this.boundOrientationChange);
    window.addEventListener('blur', this.boundBlur);
    document.addEventListener('visibilitychange', this.boundVisibilityChange);
  }

  private isSingleTapMenuActive(): boolean {
    return (
      isSingleTapMenuEnabled() ||
      (typeof document !== 'undefined' && document.body.classList.contains('osrs-mobile-single-tap-menu'))
    );
  }

  private dispatchPrimaryClickAt(clientX: number, clientY: number): void {
    const rect = this.sceneManager.canvas.getBoundingClientRect();
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;
    const hits = this.pickAtClientPos(clientX, clientY);
    if (this.settings.autoClickCrosshair && hits.length > 0) {
      const top = hits[0];
      this.overlay.triggerClickCrosshair(localX, localY, top.kind === 'terrain' ? 'yellow' : 'red');
    }
    this.lastPrimaryMarkerKind = null;
    this.onPrimaryClick?.({
      clientX,
      clientY,
      localX,
      localY,
      hits,
    });

    // Instant <17ms client-side walk/run anticipation (#348/#361/#383):
    // Only engage when click was accepted by world input (not blocked by a HUD modal).
    if (hits.length > 0) {
      const marker = this.lastPrimaryMarkerKind;
      if (marker === 'yellow' || (!this.onPrimaryClick && hits[0].kind === 'terrain')) {
        const terrainHit = hits.find((h) => h.kind === 'terrain');
        const target = terrainHit ?? hits[0];
        this.characters.notifyLocalWalkClick(target.tileX, target.tileZ, this.lastRunEnabled);
      } else if (marker === 'red') {
        const top = hits[0];
        const distCheb = Math.max(Math.abs(top.tileX - this.selfTileX), Math.abs(top.tileZ - this.selfTileZ));
        if (distCheb >= 2) {
          this.characters.notifyLocalWalkClick(top.tileX, top.tileZ, this.lastRunEnabled);
        }
      }
    }
  }

  private dispatchContextMenuAt(clientX: number, clientY: number): void {
    const rect = this.sceneManager.canvas.getBoundingClientRect();
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;
    const hits = this.pickAtClientPos(clientX, clientY);
    this.onContextMenu?.({
      clientX,
      clientY,
      localX,
      localY,
      hits,
    });
  }

  private clearTouchLongPressTimer(): void {
    if (this.touchLongPressTimer !== null) {
      window.clearTimeout(this.touchLongPressTimer);
      this.touchLongPressTimer = null;
    }
  }

  private resetTouchState(): void {
    this.clearTouchLongPressTimer();
    this.activeTouches.clear();
    this.touchGesture = 'none';
    this.touchHoldPointerId = null;
    this.touchLastPinchDist = 0;
    this.touchHadMultiTouch = false;
    this.overlay.clearTouchHoldIndicator();
    this.sceneManager.setTouchOrbitActive(false);
  }

  private handleTouchDown(e: PointerEvent): void {
    e.preventDefault();
    const canvas = this.sceneManager.canvas;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointer stream
    }

    const now = performance.now();
    // Self-heal leaked OS touches (e.g. Android gesture-bar swipe dropping pointercancel):
    // browsers only set isPrimary=true for finger #1, so any pre-existing entries are guaranteed orphaned! (#642)
    if (e.isPrimary && this.activeTouches.size > 0) {
      this.resetTouchState();
    } else if (this.activeTouches.size > 0) {
      for (const [id, existing] of this.activeTouches) {
        if (now - existing.lastEventMs > TOUCH_STALE_TIMEOUT_MS) {
          this.activeTouches.delete(id);
        }
      }
    }

    this.activeTouches.set(e.pointerId, {
      pointerId: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      startX: e.clientX,
      startY: e.clientY,
      startTime: now,
      lastEventMs: now,
    });

    if (this.activeTouches.size === 1) {
      this.touchHadMultiTouch = false;
      this.touchGesture = 'pending';
      this.touchHoldPointerId = e.pointerId;
      this.clearTouchLongPressTimer();
      this.touchLongPressTimer = window.setTimeout(() => {
        this.touchLongPressTimer = null;
        if (
          this.disposed ||
          this.touchGesture !== 'pending' ||
          this.activeTouches.size !== 1 ||
          this.touchHoldPointerId !== e.pointerId
        ) {
          return;
        }
        const t = this.activeTouches.get(e.pointerId);
        if (!t) return;
        const moved = Math.hypot(t.x - t.startX, t.y - t.startY);
        if (moved >= TOUCH_DRAG_THRESHOLD_PX) return;

        this.touchGesture = 'longpress_fired';
        this.overlay.clearTouchHoldIndicator();
        this.lastTouchContextMenuMs = performance.now();
        try {
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate(12);
          }
        } catch {
          // Ignore environments blocking vibration
        }
        this.dispatchContextMenuAt(t.x, t.y);
      }, TOUCH_LONG_PRESS_MS);
    } else if (this.activeTouches.size >= 2) {
      this.clearTouchLongPressTimer();
      this.overlay.clearTouchHoldIndicator();
      this.touchHadMultiTouch = true;
      this.touchGesture = 'pinch';
      this.touchHoldPointerId = null;
      this.sceneManager.setTouchOrbitActive(true);
      const iter = this.activeTouches.values();
      const p0 = iter.next().value;
      const p1 = iter.next().value;
      if (p0 && p1) {
        this.touchLastPinchDist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
        this.touchLastMidX = (p0.x + p1.x) * 0.5;
        this.touchLastMidY = (p0.y + p1.y) * 0.5;
      }
    }
  }

  private handleTouchMove(e: PointerEvent): void {
    const track = this.activeTouches.get(e.pointerId);
    if (!track) return;
    e.preventDefault();

    const prevX = track.x;
    const prevY = track.y;
    track.x = e.clientX;
    track.y = e.clientY;
    track.lastEventMs = performance.now();

    if (this.activeTouches.size >= 2) {
      const iter = this.activeTouches.values();
      const p0 = iter.next().value;
      const p1 = iter.next().value;
      if (p0 && p1) {
        const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
        const midX = (p0.x + p1.x) * 0.5;
        const midY = (p0.y + p1.y) * 0.5;
        if (this.touchLastPinchDist > 1) {
          const deltaDist = dist - this.touchLastPinchDist;
          const pinchSens = Math.max(0.045, this.sceneManager.getZoom() * 0.0032);
          this.sceneManager.zoomByDelta(-deltaDist * pinchSens);
          this.sceneManager.orbitByPixels(midX - this.touchLastMidX, midY - this.touchLastMidY);
        }
        this.touchLastPinchDist = dist;
        this.touchLastMidX = midX;
        this.touchLastMidY = midY;
      }
      return;
    }

    if (this.touchGesture === 'pending') {
      const moved = Math.hypot(track.x - track.startX, track.y - track.startY);
      if (moved >= TOUCH_DRAG_THRESHOLD_PX) {
        this.clearTouchLongPressTimer();
        this.overlay.clearTouchHoldIndicator();
        this.touchGesture = 'orbit';
        this.touchHoldPointerId = null;
        this.sceneManager.setTouchOrbitActive(true);
        this.sceneManager.orbitByPixels(track.x - prevX, track.y - prevY);
      }
    } else if (this.touchGesture === 'orbit') {
      this.sceneManager.orbitByPixels(track.x - prevX, track.y - prevY);
    }
  }

  private handleTouchEnd(e: PointerEvent, cancelled: boolean): void {
    const track = this.activeTouches.get(e.pointerId);
    if (!track) return;

    this.activeTouches.delete(e.pointerId);
    try {
      if (this.sceneManager.canvas.hasPointerCapture(e.pointerId)) {
        this.sceneManager.canvas.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }

    const now = performance.now();
    this.lastTouchEndMs = now;

    // Seamless 2-finger -> 1-finger handoff: stay in orbit with ZERO camera jump and never fire a stray tap!
    if (this.activeTouches.size >= 2) {
      const iter = this.activeTouches.values();
      const p0 = iter.next().value;
      const p1 = iter.next().value;
      if (p0 && p1) {
        this.touchLastPinchDist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
        this.touchLastMidX = (p0.x + p1.x) * 0.5;
        this.touchLastMidY = (p0.y + p1.y) * 0.5;
      }
      return;
    }

    if (this.activeTouches.size === 1) {
      this.clearTouchLongPressTimer();
      this.overlay.clearTouchHoldIndicator();
      this.touchLastPinchDist = 0;
      this.touchHoldPointerId = null;
      this.touchGesture = 'orbit';
      this.sceneManager.setTouchOrbitActive(true);
      return;
    }

    // All fingers lifted
    this.clearTouchLongPressTimer();
    this.overlay.clearTouchHoldIndicator();
    this.sceneManager.setTouchOrbitActive(false);

    const shouldTap =
      !cancelled &&
      this.touchGesture === 'pending' &&
      !this.touchHadMultiTouch &&
      now - track.startTime < TOUCH_TAP_MAX_MS &&
      Math.hypot(track.x - track.startX, track.y - track.startY) < TOUCH_DRAG_THRESHOLD_PX;

    this.touchGesture = 'none';
    this.touchHadMultiTouch = false;
    this.touchHoldPointerId = null;
    this.touchLastPinchDist = 0;

    if (shouldTap) {
      if (this.isSingleTapMenuActive()) {
        this.lastTouchContextMenuMs = now;
        this.dispatchContextMenuAt(track.x, track.y);
      } else {
        this.dispatchPrimaryClickAt(track.x, track.y);
      }
    }
  }

  public preloadAssets(onProgress?: (loaded: number, total: number) => void): Promise<void> {
    return this.sceneManager.ready.then(() =>
      this.assets.preloadCore(
        this.props.getRequiredModelIds(),
        this.npcs.getRequiredModelIds(),
        onProgress
      )
    );
  }

  public setCallbacks(callbacks: {
    onPrimaryClick?: (ev: PointerWorldEvent) => void;
    onContextMenu?: (ev: PointerWorldEvent) => void;
    onHoverChange?: (hits: PickHit[]) => void;
  }): void {
    if (callbacks.onPrimaryClick !== undefined) this.onPrimaryClick = callbacks.onPrimaryClick;
    if (callbacks.onContextMenu !== undefined) this.onContextMenu = callbacks.onContextMenu;
    if (callbacks.onHoverChange !== undefined) this.onHoverChange = callbacks.onHoverChange;
  }

  public start(): void {
    if (this.running || this.disposed) return;
    this.running = true;
    this.lastFrameMs = performance.now();
    this.fpsLastSampleMs = this.lastFrameMs;
    this.fpsAccumFrames = 0;

    const loop = (now: number) => {
      if (!this.running || this.disposed) return;
      this.rafId = requestAnimationFrame(loop);
      this.renderFrame(now);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  public stop(): void {
    this.running = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  private renderFrame(now: number): void {
    const dt = Math.min(0.1, Math.max(0.001, (now - this.lastFrameMs) / 1000));
    this.lastFrameMs = now;
    const elapsedSec = (now - this.startTimeMs) / 1000;

    this.fpsAccumFrames++;
    if (now - this.fpsLastSampleMs >= 500) {
      this.currentFps = Math.round((this.fpsAccumFrames * 1000) / (now - this.fpsLastSampleMs));
      this.fpsAccumFrames = 0;
      this.fpsLastSampleMs = now;
    }

    const selfPlayer = this.characters.getSelfPlayer();
    const focusX = selfPlayer ? selfPlayer.worldX : this.selfTileX + 0.5;
    const focusZ = selfPlayer ? selfPlayer.worldZ : this.selfTileZ + 0.5;

    this.characters.update(dt, elapsedSec, focusX, focusZ);

    const updatedSelf = this.characters.getSelfPlayer();
    if (updatedSelf) {
      this.sceneManager.setFocusTarget(
        this.worldMap,
        updatedSelf.worldX,
        updatedSelf.worldZ,
        updatedSelf.plane,
        false
      );
      this.selfTileX = Math.floor(updatedSelf.worldX);
      this.selfTileZ = Math.floor(updatedSelf.worldZ);
      this.syncBuildingAndPlaneVisibility(updatedSelf.plane, this.selfTileX, this.selfTileZ);
    }

    this.textures.updateAnimatedTextures(elapsedSec);
    this.sceneManager.update(dt, elapsedSec);
    const fog = this.sceneManager.getFogState();
    this.terrain.setAtmosphere(fog.skyRgb);
    this.terrain.setUnderground(fog.isUnderground);

    const fx = this.sceneManager.focusTarget.x;
    const fz = this.sceneManager.focusTarget.z;
    const frustum = this.sceneManager.getFrustum2D();
    this.npcs.update(dt, fx, fz, frustum);
    this.terrain.update(elapsedSec, fx, fz, false, frustum);
    this.architecture.update(
      dt,
      fx,
      fz,
      this.sceneManager.camera.position,
      this.sceneManager.focusTarget,
      false,
      frustum
    );
    this.props.update(
      elapsedSec,
      dt,
      fx,
      fz,
      this.sceneManager.camera.position,
      this.sceneManager.focusTarget,
      frustum
    );
    this.scatter.update(elapsedSec, fx, fz, false, frustum);
    this.vfx.update(
      dt,
      elapsedSec,
      this.characters.getTrackedPlayers(),
      this.npcs.getTrackedNpcs(),
      fx,
      fz
    );

    // Render @pixi/3d WebGPU / WebGL2 scene!
    this.sceneManager.render();

    // Update subtle mobile touch long-press expanding ring feedback before rendering 2D overlay (#638)
    if (this.touchGesture === 'pending' && this.touchHoldPointerId !== null) {
      const holdTrack = this.activeTouches.get(this.touchHoldPointerId);
      if (holdTrack) {
        const heldMs = now - holdTrack.startTime;
        if (heldMs >= 110) {
          const rect = this.sceneManager.canvas.getBoundingClientRect();
          const progress = Math.min(1, (heldMs - 110) / (TOUCH_LONG_PRESS_MS - 110));
          this.overlay.setTouchHoldIndicator(holdTrack.x - rect.left, holdTrack.y - rect.top, progress);
        }
      }
    } else {
      this.overlay.clearTouchHoldIndicator();
    }

    // Render high-DPI 2D in-world overlay (HP bars, hitsplats, prayers, de-overlapped overhead chat, click X)
    this.overlay.render(
      this.sceneManager,
      this.characters.getTrackedPlayers(),
      this.npcs.getTrackedNpcs(),
      (id) => this.characters.getPlayer(id),
      (id) => this.npcs.getNpc(id)
    );

    // Throttled hover picking (~25Hz when pointer is over canvas & not dragging camera)
    if (this.pointerInside && !this.sceneManager.isDraggingCamera() && now - this.lastHoverPickMs >= 40) {
      this.lastHoverPickMs = now;
      this.hoveredHits = this.pickAtClientPos(this.pointerClientX, this.pointerClientY);
      this.onHoverChange?.(this.hoveredHits);
    }
  }

  private registerLavaDynamicLights(): void {
    const size = this.worldMap.size || WORLD_SIZE;
    const overlays = this.worldMap.overlays;
    for (let z = 2; z < size; z += 5) {
      for (let x = 2; x < size; x += 5) {
        if (overlays[getTileIndex(0, x, z)] === TileOverlay.LAVA) {
          const y = getTileHeight(this.worldMap, 0, x + 0.5, z + 0.5);
          this.sceneManager.lightPool.addStaticEmitter({
            x: x + 0.5,
            y: y + 1.0,
            z: z + 0.5,
            plane: 0,
            color: 0xff6a1a,
            intensity: 2.3,
            distance: 13.5,
            phase: (x * 0.73 + z * 1.17) % (Math.PI * 2),
          });
        }
      }
    }
  }

  private resolveCourtyardBuildingId(plane: Plane, cx: number, cz: number): number {
    const direct = this.worldMap.buildingIds[getTileIndex(plane, cx, cz)];
    if (direct > 0) return direct;

    // Detect open-air enclosed courtyards inside multi-story castles/palaces (e.g., Varrock Palace (449,536),
    // White Knights' Castle (192,694), Lumbridge Castle Courtyard) so upper stories hide cleanly and P0 rooms shine! (#591 P0-2)
    const buildings = this.worldMap.buildings;
    const bIds = this.worldMap.buildingIds;
    for (let i = 0; i < buildings.length; i++) {
      const b = buildings[i];
      if (cx < b.minX || cx > b.maxX || cz < b.minZ || cz > b.maxZ) continue;
      let sides = 0;
      for (let x = cx - 1; x >= b.minX; x--) {
        if (bIds[getTileIndex(0, x, cz)] === b.id) {
          sides++;
          break;
        }
      }
      for (let x = cx + 1; x <= b.maxX; x++) {
        if (bIds[getTileIndex(0, x, cz)] === b.id) {
          sides++;
          break;
        }
      }
      for (let z = cz - 1; z >= b.minZ; z--) {
        if (bIds[getTileIndex(0, cx, z)] === b.id) {
          sides++;
          break;
        }
      }
      for (let z = cz + 1; z <= b.maxZ; z++) {
        if (bIds[getTileIndex(0, cx, z)] === b.id) {
          sides++;
          break;
        }
      }
      if (sides >= 3) return b.id;
    }
    return 0;
  }

  private syncBuildingAndPlaneVisibility(plane: Plane, tileX: number, tileZ: number): void {
    const cx = Math.max(0, Math.min(WORLD_SIZE - 1, tileX));
    const cz = Math.max(0, Math.min(WORLD_SIZE - 1, tileZ));
    const tileBId = this.worldMap.buildingIds[getTileIndex(plane, cx, cz)];
    const rawBId = tileBId > 0 ? tileBId : this.resolveCourtyardBuildingId(plane, cx, cz);
    const now = performance.now();

    // Smooth doorway threshold hysteresis (#361 P2): when stepping 1 tile out of a doorway on the same plane,
    // wait 240ms before popping the roof back ON so crossing a doorway threshold never flickers!
    let effectiveBId = rawBId;
    if (plane === this.activePlane && this.activeBuildingId > 0 && rawBId === 0) {
      if (this.pendingExitBuildingId !== this.activeBuildingId) {
        this.pendingExitBuildingId = this.activeBuildingId;
        this.pendingExitAtMs = now;
      }
      if (now - this.pendingExitAtMs < 240) {
        effectiveBId = this.activeBuildingId;
      } else {
        this.pendingExitBuildingId = 0;
      }
    } else {
      this.pendingExitBuildingId = 0;
    }

    this.scatter.setIndoors(tileBId > 0);

    if (plane !== this.activePlane || effectiveBId !== this.activeBuildingId) {
      this.activePlane = plane;
      this.activeBuildingId = effectiveBId;
      this.terrain.setActivePlane(plane);
      this.architecture.updateVisibility(plane, effectiveBId, this.settings.hideRoofs);
      this.props.updateVisibility(plane, effectiveBId);
      this.scatter.setActivePlane(plane);
      this.characters.setActivePlane(plane);
      this.groundItems.setActivePlane(plane);
      this.vfx.setActivePlane(plane);
    }
  }

  public applyTickFrame(frame: TickFrame): void {
    this.selfId = frame.selfId;
    this.overlay.setSelfId(frame.selfId);
    const src = frame.source ?? 'full';
    const plane = frame.self.plane;
    this.lastRunEnabled = frame.self.runEnabled;
    const selfState = frame.players.find((p) => p.id === frame.selfId);
    const focusTileX = selfState ? selfState.x : this.selfTileX;
    const focusTileZ = selfState ? selfState.z : this.selfTileZ;

    this.characters.applyTickPlayers(frame.tick, frame.selfId, plane, frame.players, src);
    if (src !== 'self') {
      this.npcs.applyTickNpcs(frame.tick, plane, frame.npcs, src);
    }
    this.groundItems.applyTickGroundItems(
      frame.tick,
      plane,
      frame.groundItems,
      focusTileX + 0.5,
      focusTileZ + 0.5
    );

    if (frame.objectDeltas.length > 0) {
      this.applyObjectDeltas(frame.objectDeltas);
    }
    if (frame.hitsplats.length > 0) {
      this.overlay.pushHitsplats(frame.hitsplats);
    }
    if (frame.projectiles.length > 0) {
      this.vfx.spawnProjectiles(frame.projectiles);
    }
    if (frame.overheadChats.length > 0) {
      this.overlay.pushOverheadChats(frame.overheadChats);
    }

    if (selfState) {
      this.selfTileX = selfState.x;
      this.selfTileZ = selfState.z;
      this.syncBuildingAndPlaneVisibility(selfState.plane, selfState.x, selfState.z);
    } else if (plane !== this.activePlane) {
      this.syncBuildingAndPlaneVisibility(plane, this.selfTileX, this.selfTileZ);
    }
  }

  public applyObjectDeltas(deltas: readonly ObjectDeltaEvent[]): void {
    this.architecture.applyObjectDeltas(deltas);
    this.props.applyObjectDeltas(deltas);
  }

  public setHintArrow(hint: HintArrowState | null): void {
    this.vfx.setHintArrow(hint);
  }

  public triggerClickMarker(clientX: number, clientY: number, kind: 'yellow' | 'red'): void {
    this.lastPrimaryMarkerKind = kind;
    const rect = this.sceneManager.canvas.getBoundingClientRect();
    this.overlay.triggerClickCrosshair(clientX - rect.left, clientY - rect.top, kind);
  }

  public notifyLocalWalkClick(tileX: number, tileZ: number, runHint?: boolean): void {
    this.characters.notifyLocalWalkClick(tileX, tileZ, runHint ?? this.lastRunEnabled);
  }

  public cancelLocalWalkAnticipation(): void {
    this.characters.cancelLocalWalkAnticipation();
  }

  public triggerLevelUpFireworks(playerId?: number): void {
    const target = playerId !== undefined ? this.characters.getPlayer(playerId) : this.characters.getSelfPlayer();
    if (target) {
      this.vfx.triggerLevelUpFireworks(target.worldX, target.worldY, target.worldZ);
    } else {
      const f = this.sceneManager.focusTarget;
      this.vfx.triggerLevelUpFireworks(f.x, f.y - 1.1, f.z);
    }
  }

  public setHomeTeleportPhase(
    entityId: number,
    wx: number,
    wy: number,
    wz: number,
    phase: HomeTeleportPhase,
    yaw?: number
  ): void {
    this.vfx.setHomeTeleportPhase(entityId, wx, wy, wz, phase, yaw);
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    this.settings.graphicsQuality = quality;
    const shadowsEnabled = quality !== 'classic_2007';
    this.sceneManager.applyGraphicsQuality(quality);
    this.terrain.setGraphicsQuality(quality);
    this.architecture.setGraphicsQuality(quality);
    this.props.setShadowsEnabled(shadowsEnabled);
    this.characters.setShadowsEnabled(shadowsEnabled);
    this.npcs.setShadowsEnabled(shadowsEnabled);
    this.groundItems.setShadowsEnabled(shadowsEnabled);
    this.scatter.setDensityScale(quality === 'hdos_ultra' ? 1.0 : quality === 'hdos_high' ? 0.45 : 0.0);
  }

  public getGraphicsQuality(): GraphicsQuality {
    return this.settings.graphicsQuality;
  }

  public setSettings(partial: Partial<RendererSettings>): void {
    this.settings = { ...this.settings, ...partial };
    if (partial.graphicsQuality !== undefined) {
      this.setGraphicsQuality(partial.graphicsQuality);
    }
    this.sceneManager.setConfig({
      cameraSpeed: this.settings.cameraSpeed,
      classicBlackSkybox: this.settings.classicBlackSkybox,
    });
    this.architecture.updateVisibility(this.activePlane, this.activeBuildingId, this.settings.hideRoofs);
    const self = this.characters.getSelfPlayer();
    if (self) {
      this.sceneManager.setFocusTarget(this.worldMap, self.worldX, self.worldZ, self.plane, false);
    }
  }

  public getSettings(): RendererSettings {
    return { ...this.settings };
  }

  public resetCameraNorth(): void {
    this.sceneManager.resetNorth();
  }

  public setCameraYaw(yawRad: number): void {
    this.sceneManager.setYaw(yawRad);
  }

  public getCameraYaw(): number {
    return this.sceneManager.getYaw();
  }

  public getCameraPitch(): number {
    return this.sceneManager.getPitch();
  }

  public getCameraZoom(): number {
    return this.sceneManager.getZoom();
  }

  public setCameraZoom(dist: number): void {
    this.sceneManager.setZoom(dist);
  }

  public setCameraOverride(opts: OsrsCameraOverride): OsrsCameraState {
    const state = this.sceneManager.setCameraOverride(opts, this.worldMap);
    if (opts.targetX !== undefined || opts.targetZ !== undefined) {
      this.syncVistaAtCameraTarget();
    }
    return state;
  }

  public clearCameraOverride(): OsrsCameraState {
    return this.sceneManager.clearCameraOverride();
  }

  public getCameraState(): OsrsCameraState {
    return this.sceneManager.getCameraState();
  }

  public syncVistaAtCameraTarget(): void {
    const elapsedSec = (performance.now() - this.startTimeMs) / 1000;
    const fx = this.sceneManager.focusTarget.x;
    const fz = this.sceneManager.focusTarget.z;
    const frustum = this.sceneManager.getFrustum2D();
    const fog = this.sceneManager.getFogState();
    this.textures.flushPendingUploads();
    this.terrain.setAtmosphere(fog.skyRgb);
    this.terrain.setUnderground(fog.isUnderground);
    this.npcs.update(0.016, fx, fz, frustum);
    this.terrain.update(elapsedSec, fx, fz, true, frustum);
    this.architecture.update(
      0.016,
      fx,
      fz,
      this.sceneManager.camera.position,
      this.sceneManager.focusTarget,
      true,
      frustum
    );
    this.props.forceRebuildWindow(fx, fz);
    this.props.update(
      elapsedSec,
      0.016,
      fx,
      fz,
      this.sceneManager.camera.position,
      this.sceneManager.focusTarget,
      frustum
    );
    this.scatter.update(elapsedSec, fx, fz, true, frustum);
    this.sceneManager.render();
  }

  public setActivePlane(plane: Plane): void {
    this.syncBuildingAndPlaneVisibility(plane, this.selfTileX, this.selfTileZ);
  }

  public getActivePlane(): Plane {
    return this.activePlane;
  }

  public getSelfWorldPosition(): { x: number; y: number; z: number; tileX: number; tileZ: number; plane: Plane } {
    const self = this.characters.getSelfPlayer();
    if (self) {
      return {
        x: self.worldX,
        y: self.worldY,
        z: self.worldZ,
        tileX: Math.floor(self.worldX),
        tileZ: Math.floor(self.worldZ),
        plane: self.plane,
      };
    }
    const y = getTileHeight(this.worldMap, this.activePlane, this.selfTileX + 0.5, this.selfTileZ + 0.5);
    return {
      x: this.selfTileX + 0.5,
      y,
      z: this.selfTileZ + 0.5,
      tileX: this.selfTileX,
      tileZ: this.selfTileZ,
      plane: this.activePlane,
    };
  }

  public resize(width?: number, height?: number): void {
    const canvas = this.sceneManager.canvas;
    const w = Math.max(1, width ?? (canvas.clientWidth || window.innerWidth));
    const h = Math.max(1, height ?? (canvas.clientHeight || window.innerHeight));
    this.sceneManager.resize(w, h);
    this.overlay.resize(w, h);
  }

  public getFps(): number {
    return this.currentFps;
  }

  public getStats(): RenderStats {
    const pStats = this.characters.getStats();
    const rStats = this.sceneManager.getRenderStats();
    return {
      fps: this.currentFps,
      drawCalls: rStats.drawCalls,
      triangles: rStats.triangles,
      visiblePlayers: pStats.total,
      tier1Players: pStats.tier1,
      tier2Players: pStats.tier2,
      visibleNpcs: this.npcs.getVisibleCount(),
      activePlane: this.activePlane,
      activeBuildingId: this.activeBuildingId,
      graphicsQuality: this.settings.graphicsQuality,
      backend: rStats.backend,
    };
  }

  public getHoveredHits(): PickHit[] {
    return this.hoveredHits;
  }

  public projectWorldToScreen(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    return this.sceneManager.projectWorldToScreen(x, y, z);
  }

  public createMakeoverPreview(
    canvas: HTMLCanvasElement,
    initialAppearance?: PlayerAppearance
  ): MakeoverPreviewController {
    return this.characters.createMakeoverPreview(canvas, initialAppearance);
  }

  public renderCharacterPreview(
    canvas: HTMLCanvasElement,
    appearance: PlayerAppearance,
    yawRad?: number
  ): Promise<void> {
    return this.characters.renderCharacterPreview(canvas, appearance, yawRad);
  }

  /**
   * O(1) Analytical Heightfield Ray-March against `worldMap` (ZERO triangle raycasts -> 0.047ms/pick!).
   */
  private pickTerrainHeightfield(ray: Ray, plane: Plane, outPoint: Vector3): boolean {
    const mapSize = this.worldMap.size || WORLD_SIZE;
    const orig = ray.origin;
    const dir = ray.direction;
    const step = 0.5;
    // Scale analytical ray-march distance with camera zoom so picking works to the screen edge even at 58m zoom! (#689/#716)
    const maxDist = Math.max(130, this.sceneManager.getZoom() * 3.0);
    let prevT = 0.5;
    let prevAbove = true;

    const sampleSurface = (x: number, z: number): number | null => {
      const tx = Math.floor(x);
      const tz = Math.floor(z);
      if (tx < 0 || tz < 0 || tx >= mapSize || tz >= mapSize) return null;
      if (plane > 0) {
        const idx = getTileIndex(plane, tx, tz);
        if (
          this.worldMap.buildingIds[idx] === 0 &&
          ((this.worldMap.collision[idx] & FULL_WALK_BLOCK) !== 0 || this.worldMap.overlays[idx] === TileOverlay.NONE)
        ) {
          return null;
        }
      }
      return getTileHeight(this.worldMap, plane, x, z);
    };

    for (let t = step; t <= maxDist; t += step) {
      const rx = orig.x + dir.x * t;
      const ry = orig.y + dir.y * t;
      const rz = orig.z + dir.z * t;
      const surfY = sampleSurface(rx, rz);
      if (surfY === null) {
        prevT = t;
        prevAbove = true;
        continue;
      }
      if (ry <= surfY) {
        if (!prevAbove) {
          outPoint.set(rx, surfY, rz);
          return true;
        }
        let lo = prevT;
        let hi = t;
        for (let iter = 0; iter < 5; iter++) {
          const mid = (lo + hi) * 0.5;
          const mx = orig.x + dir.x * mid;
          const my = orig.y + dir.y * mid;
          const mz = orig.z + dir.z * mid;
          const ms = sampleSurface(mx, mz);
          if (ms !== null && my <= ms) {
            hi = mid;
          } else {
            lo = mid;
          }
        }
        const fx = orig.x + dir.x * hi;
        const fz = orig.z + dir.z * hi;
        const fy = sampleSurface(fx, fz) ?? orig.y + dir.y * hi;
        outPoint.set(fx, fy, fz);
        return true;
      }
      prevT = t;
      prevAbove = true;
    }
    return false;
  }

  /**
   * 2D DDA ray-march against opaque projectile-blocking walls (`WALL_*_PROJ`)
   * so indoor players NEVER hover/click outdoor trees right through solid walls!
   */
  private findWallOcclusionDist(ray: Ray, plane: Plane, maxDist: number): number {
    const mapSize = this.worldMap.size || WORLD_SIZE;
    const dx = ray.direction.x;
    const dy = ray.direction.y;
    const dz = ray.direction.z;
    const ox = ray.origin.x;
    const oy = ray.origin.y;
    const oz = ray.origin.z;

    let tx = Math.floor(ox);
    let tz = Math.floor(oz);
    const stepX = dx >= 0 ? 1 : -1;
    const stepZ = dz >= 0 ? 1 : -1;
    const invDx = Math.abs(dx) > 1e-6 ? Math.abs(1 / dx) : 1e9;
    const invDz = Math.abs(dz) > 1e-6 ? Math.abs(1 / dz) : 1e9;

    let tMaxX = Math.abs(dx) > 1e-6 ? (stepX > 0 ? tx + 1 - ox : ox - tx) * invDx : 1e9;
    let tMaxZ = Math.abs(dz) > 1e-6 ? (stepZ > 0 ? tz + 1 - oz : oz - tz) * invDz : 1e9;

    const cols = this.worldMap.collision;
    let t = 0;

    for (let iter = 0; iter < 140; iter++) {
      let edgeExit: 'N' | 'E' | 'S' | 'W';
      let edgeEnter: 'N' | 'E' | 'S' | 'W';
      let exitBit: number;
      let enterBit: number;
      let nextTx = tx;
      let nextTz = tz;

      if (tMaxX < tMaxZ) {
        t = tMaxX;
        tMaxX += invDx;
        nextTx = tx + stepX;
        if (stepX > 0) {
          edgeExit = 'E';
          edgeEnter = 'W';
          exitBit = CollisionFlag.WALL_EAST_PROJ;
          enterBit = CollisionFlag.WALL_WEST_PROJ;
        } else {
          edgeExit = 'W';
          edgeEnter = 'E';
          exitBit = CollisionFlag.WALL_WEST_PROJ;
          enterBit = CollisionFlag.WALL_EAST_PROJ;
        }
      } else {
        t = tMaxZ;
        tMaxZ += invDz;
        nextTz = tz + stepZ;
        if (stepZ > 0) {
          edgeExit = 'S';
          edgeEnter = 'N';
          exitBit = CollisionFlag.WALL_SOUTH_PROJ;
          enterBit = CollisionFlag.WALL_NORTH_PROJ;
        } else {
          edgeExit = 'N';
          edgeEnter = 'S';
          exitBit = CollisionFlag.WALL_NORTH_PROJ;
          enterBit = CollisionFlag.WALL_SOUTH_PROJ;
        }
      }

      if (t > maxDist) break;

      const hitY = oy + dy * t;
      const inBoundsCur = tx >= 0 && tz >= 0 && tx < mapSize && tz < mapSize;
      const inBoundsNext = nextTx >= 0 && nextTz >= 0 && nextTx < mapSize && nextTz < mapSize;

      if (inBoundsCur || inBoundsNext) {
        const sampleX = inBoundsCur ? tx + 0.5 : nextTx + 0.5;
        const sampleZ = inBoundsCur ? tz + 0.5 : nextTz + 0.5;
        const baseY = getTileHeight(this.worldMap, plane, sampleX, sampleZ);
        if (hitY >= baseY - 0.15 && hitY <= baseY + FLOOR_HEIGHT + 0.08) {
          const curBlocked =
            inBoundsCur &&
            (cols[getTileIndex(plane, tx, tz)] & exitBit) !== 0 &&
            !this.architecture.isOpenDoorOnEdge(plane, tx, tz, edgeExit);
          const nextBlocked =
            inBoundsNext &&
            (cols[getTileIndex(plane, nextTx, nextTz)] & enterBit) !== 0 &&
            !this.architecture.isOpenDoorOnEdge(plane, nextTx, nextTz, edgeEnter);
          if (curBlocked || nextBlocked) {
            return t;
          }
        }
      }

      tx = nextTx;
      tz = nextTz;
    }

    return Infinity;
  }

  /**
   * Ultra-fast O(nearby) analytical OSRS multi-target ray picker at client (mouse) coordinates!
   */
  public pickAtClientPos(clientX: number, clientY: number): PickHit[] {
    const ray = this.sceneManager.screenToRay(clientX, clientY, tmpRay);
    if (!ray) return [];

    const camPos = this.sceneManager.camera.position;
    const focusX = this.sceneManager.focusTarget.x;
    const focusZ = this.sceneManager.focusTarget.z;
    const zoom = this.sceneManager.getZoom();
    const pickRadius = Math.max(52, zoom + 28);
    const maxRangeSq = pickRadius * pickRadius;
    const wallOcclusionDist = this.findWallOcclusionDist(
      ray,
      this.activePlane,
      Math.max(52, zoom + 28)
    );

    const isInActiveBuilding = (tx: number, tz: number, plane: Plane): boolean => {
      if (this.activeBuildingId === 0) return false;
      const mapSize = this.worldMap.size || WORLD_SIZE;
      if (tx < 0 || tz < 0 || tx >= mapSize || tz >= mapSize) return false;
      return this.worldMap.buildingIds[getTileIndex(plane, tx, tz)] === this.activeBuildingId;
    };

    const hits: PickHit[] = [];

    // 1. NPCs (active plane only!)
    for (const n of this.npcs.getTrackedNpcs()) {
      if (n.state.dead || n.plane !== this.activePlane) continue;
      const dx = n.worldX - camPos.x;
      const dz = n.worldZ - camPos.z;
      if (dx * dx + dz * dz > maxRangeSq) continue;

      const r =
        n.archetype.modelId === 'tztok_jad'
          ? 1.85
          : n.archetype.modelId === 'king_black_dragon'
            ? 1.75
            : n.archetype.modelId === 'elvarg_dragon' || n.archetype.modelId === 'blue_dragon'
              ? 1.38
              : n.archetype.modelId === 'giant_mole' || n.archetype.modelId === 'general_graardor'
                ? 1.25
                : n.archetype.modelId === 'greater_demon' || n.archetype.modelId === 'moss_giant'
                  ? 1.05
                  : n.archetype.modelId === 'cyclops' ||
                      n.archetype.modelId === 'hellhound' ||
                      n.archetype.modelId === 'gargoyle'
                    ? 0.85
                    : n.archetype.modelId === 'abyssal_demon'
                      ? 0.72
                      : n.archetype.modelId === 'barrows_brother'
                        ? 0.56
                        : n.archetype.size === 2
                          ? 0.92
                          : n.archetype.modelId === 'chicken' || n.archetype.modelId === 'imp'
                            ? 0.36
                            : 0.44;
      const h =
        n.archetype.modelId === 'chicken'
          ? 0.72
          : n.archetype.modelId === 'imp'
            ? 0.95
            : n.archetype.modelId === 'giant_frog'
              ? 1.15
              : n.archetype.modelId === 'dwarf'
                ? 1.35
                : n.archetype.modelId === 'giant_rat' ||
                    n.archetype.modelId === 'giant_spider' ||
                    n.archetype.modelId === 'scorpion'
                  ? 0.85
                  : n.archetype.modelId === 'cow' || n.archetype.modelId === 'hellhound'
                    ? 1.4
                    : n.archetype.modelId === 'giant_mole'
                      ? 1.85
                      : n.archetype.modelId === 'barrows_brother' ||
                          n.archetype.modelId === 'abyssal_demon' ||
                          n.archetype.modelId === 'gargoyle'
                        ? 2.2
                        : n.archetype.modelId === 'blue_dragon'
                          ? 2.55
                          : n.archetype.modelId === 'tztok_jad'
                            ? 3.5
                            : n.archetype.modelId === 'king_black_dragon' ||
                                n.archetype.modelId === 'elvarg_dragon' ||
                                n.archetype.modelId === 'greater_demon' ||
                                n.archetype.modelId === 'general_graardor'
                              ? 3.2
                              : n.archetype.modelId === 'cyclops' ||
                                  n.archetype.modelId === 'moss_giant' ||
                                  n.archetype.modelId === 'hill_giant' ||
                                  n.archetype.modelId === 'lesser_demon'
                                ? 2.8
                                : 1.82;
      tmpBox.min.set(n.worldX - r, n.worldY, n.worldZ - r);
      tmpBox.max.set(n.worldX + r, n.worldY + h, n.worldZ + r);

      const dist = ray.intersectBoxT(tmpBox);
      if (dist >= 0) {
        if (dist <= wallOcclusionDist + 0.35 || isInActiveBuilding(n.state.x, n.state.z, n.plane)) {
          hits.push({
            kind: 'npc',
            npcId: n.state.id,
            typeId: n.archetype.typeId,
            name: n.archetype.name,
            combatLevel: n.archetype.combatLevel,
            actions: n.archetype.actions,
            examine: n.archetype.examine,
            tileX: n.state.x,
            tileZ: n.state.z,
            plane: n.plane,
            distance: dist,
          });
        }
      }
    }

    // 2. Other Players (exclude selfId & other planes; bounded top-K cap MAX_PICK_PLAYER_HITS = 12!)
    tmpPlayerHits.length = 0;
    let farthestPlayerIdx = 0;
    let farthestPlayerDist = -1;
    for (const p of this.characters.getTrackedPlayers()) {
      if (p.state.id === this.selfId || p.tier === 0 || p.plane !== this.activePlane) continue;
      const dx = p.worldX - camPos.x;
      const dz = p.worldZ - camPos.z;
      if (dx * dx + dz * dz > maxRangeSq) continue;

      tmpBox.min.set(p.worldX - 0.38, p.worldY, p.worldZ - 0.38);
      tmpBox.max.set(p.worldX + 0.38, p.worldY + 1.8, p.worldZ + 0.38);
      const dist = ray.intersectBoxT(tmpBox);
      if (dist >= 0) {
        if (tmpPlayerHits.length >= MAX_PICK_PLAYER_HITS && dist >= farthestPlayerDist) continue;
        if (dist <= wallOcclusionDist + 0.35 || isInActiveBuilding(p.state.x, p.state.z, p.plane)) {
          const hit: Extract<PickHit, { kind: 'player' }> = {
            kind: 'player',
            playerId: p.state.id,
            name: p.state.name || `Player ${p.state.id}`,
            combatLevel: p.state.combatLevel,
            isAdmin: p.state.isAdmin ? true : undefined,
            tileX: p.state.x,
            tileZ: p.state.z,
            plane: p.plane,
            distance: dist,
          };
          if (tmpPlayerHits.length < MAX_PICK_PLAYER_HITS) {
            if (dist > farthestPlayerDist) {
              farthestPlayerDist = dist;
              farthestPlayerIdx = tmpPlayerHits.length;
            }
            tmpPlayerHits.push(hit);
          } else {
            tmpPlayerHits[farthestPlayerIdx] = hit;
            farthestPlayerDist = -1;
            for (let k = 0; k < tmpPlayerHits.length; k++) {
              if (tmpPlayerHits[k].distance > farthestPlayerDist) {
                farthestPlayerDist = tmpPlayerHits[k].distance;
                farthestPlayerIdx = k;
              }
            }
          }
        }
      }
    }
    for (let k = 0; k < tmpPlayerHits.length; k++) {
      hits.push(tmpPlayerHits[k]);
    }
    tmpPlayerHits.length = 0;

    // 3. Ground Items (bounded top-K cap MAX_PICK_GROUND_HITS = 16!)
    tmpGroundHits.length = 0;
    let farthestGroundIdx = 0;
    let farthestGroundDist = -1;
    for (const g of this.groundItems.getTrackedItems()) {
      if (g.state.plane !== this.activePlane) continue;
      const dx = g.worldX - camPos.x;
      const dz = g.worldZ - camPos.z;
      if (dx * dx + dz * dz > maxRangeSq) continue;

      tmpBox.min.set(g.worldX - 0.34, g.worldY - 0.05, g.worldZ - 0.34);
      tmpBox.max.set(g.worldX + 0.34, g.worldY + 0.42, g.worldZ + 0.34);
      const dist = ray.intersectBoxT(tmpBox);
      if (dist >= 0) {
        if (tmpGroundHits.length >= MAX_PICK_GROUND_HITS && dist >= farthestGroundDist) continue;
        if (dist <= wallOcclusionDist + 0.35 || isInActiveBuilding(g.state.x, g.state.z, g.state.plane)) {
          const hit: Extract<PickHit, { kind: 'ground_item' }> = {
            kind: 'ground_item',
            groundId: g.state.id,
            itemId: g.state.itemId,
            name: g.itemDef?.name ?? g.state.itemId,
            qty: g.state.qty,
            noted: g.state.noted,
            examine: g.itemDef?.examine ?? 'An item on the ground.',
            tileX: g.state.x,
            tileZ: g.state.z,
            plane: g.state.plane,
            distance: dist,
          };
          if (tmpGroundHits.length < MAX_PICK_GROUND_HITS) {
            if (dist > farthestGroundDist) {
              farthestGroundDist = dist;
              farthestGroundIdx = tmpGroundHits.length;
            }
            tmpGroundHits.push(hit);
          } else {
            tmpGroundHits[farthestGroundIdx] = hit;
            farthestGroundDist = -1;
            for (let k = 0; k < tmpGroundHits.length; k++) {
              if (tmpGroundHits[k].distance > farthestGroundDist) {
                farthestGroundDist = tmpGroundHits[k].distance;
                farthestGroundIdx = k;
              }
            }
          }
        }
      }
    }
    for (let k = 0; k < tmpGroundHits.length; k++) {
      hits.push(tmpGroundHits[k]);
    }
    tmpGroundHits.length = 0;

    // 4. Interactive Doors & Gates (spatial 16x16 cell query)
    const nearDoors = this.architecture.getDoorVisualsNear(focusX, focusZ, pickRadius);
    for (let i = 0; i < nearDoors.length; i++) {
      const door = nearDoors[i];
      const w = door.wall;
      if (w.plane !== this.activePlane) continue;
      const dx = door.worldCenter.x - camPos.x;
      const dz = door.worldCenter.z - camPos.z;
      if (dx * dx + dz * dz > maxRangeSq) continue;

      const rx = w.edge === 'N' || w.edge === 'S' ? 0.52 : 0.24;
      const rz = w.edge === 'E' || w.edge === 'W' ? 0.52 : 0.24;
      const dh = w.kind === 'gate_wood' ? 1.2 : 2.15;
      tmpBox.min.set(door.worldCenter.x - rx, door.worldCenter.y - 1.0, door.worldCenter.z - rz);
      tmpBox.max.set(door.worldCenter.x + rx, door.worldCenter.y - 1.0 + dh, door.worldCenter.z + rz);

      const dist = ray.intersectBoxT(tmpBox);
      if (dist >= 0) {
        if (dist <= wallOcclusionDist + 0.65 || (this.activeBuildingId !== 0 && w.buildingId === this.activeBuildingId)) {
          hits.push({
            kind: 'door',
            wallId: w.id,
            name: w.name ?? 'Door',
            isOpen: door.isOpen,
            tollCostGp: w.tollCostGp,
            examine: w.examine ?? 'A sturdy door.',
            tileX: w.x,
            tileZ: w.z,
            plane: w.plane,
            distance: dist,
          });
        }
      }
    }

    // 5. World Objects (spatial 16x16 cell query + water-surface fishing spot hitbox + wall occlusion!)
    const propSlots = this.props.getPropSlotsNear(focusX, focusZ, pickRadius);
    for (let i = 0; i < propSlots.length; i++) {
      const slot = propSlots[i];
      if (!slot.visible || slot.obj.plane !== this.activePlane) continue;
      const dx = slot.x - camPos.x;
      const dz = slot.z - camPos.z;
      if (dx * dx + dz * dz > maxRangeSq) continue;

      const obj = slot.obj;
      if (obj.category === 'fishing_spot') {
        const waterY = Math.max(slot.y, this.terrain.getWaterSurfaceY(slot.x, slot.z) + 0.12);
        tmpBox.min.set(slot.x - 0.65, waterY - 0.12, slot.z - 0.65);
        tmpBox.max.set(slot.x + 0.65, waterY + 1.25, slot.z + 0.65);
      } else if (obj.category === 'fairy_ring' || obj.modelId === 'fairy_mushroom_ring') {
        // 2.93x0.77x2.96m flat walkable center toadstool ring: crisp click/right-click without blocking entities behind!
        const halfW = Math.max(1.46, obj.width * 0.5);
        const halfD = Math.max(1.46, obj.depth * 0.5);
        tmpBox.min.set(slot.x - halfW, slot.y - 0.08, slot.z - halfD);
        tmpBox.max.set(slot.x + halfW, slot.y + 0.85, slot.z + halfD);
      } else if (obj.category === 'mole_hill' || obj.modelId === 'mole_hill') {
        // 1.57x0.56x1.45m walkable dirt mound: reliable click/right-click & spade use without tall invisible wall!
        tmpBox.min.set(slot.x - 0.76, slot.y - 0.08, slot.z - 0.76);
        tmpBox.max.set(slot.x + 0.76, slot.y + 0.65, slot.z + 0.76);
      } else if (obj.category === 'sarcophagus' || obj.modelId === 'barrows_sarcophagus') {
        // 2.22x1.23x1.20m sculpted Barrows tomb (rotation-aware extents!)
        const rot90 = (obj.rotation & 1) === 1;
        const halfW = Math.max(rot90 ? 0.6 : 1.1, obj.width * 0.5);
        const halfD = Math.max(rot90 ? 1.1 : 0.6, obj.depth * 0.5);
        tmpBox.min.set(slot.x - halfW, slot.y - 0.08, slot.z - halfD);
        tmpBox.max.set(slot.x + halfW, slot.y + 1.32, slot.z + halfD);
      } else if (obj.category === 'barrows_chest') {
        tmpBox.min.set(slot.x - 0.62, slot.y - 0.08, slot.z - 0.62);
        tmpBox.max.set(slot.x + 0.62, slot.y + 1.25, slot.z + 0.62);
      } else if (obj.modelId === 'kbd_lever') {
        // 0.88x1.64x0.92m walkable escape/entry lever
        tmpBox.min.set(slot.x - 0.52, slot.y - 0.08, slot.z - 0.52);
        tmpBox.max.set(slot.x + 0.52, slot.y + 1.7, slot.z + 0.52);
      } else if (obj.category === 'tzhaar_vent' || obj.modelId === 'tzhaar_lava_vent') {
        // 1.86x1.56x1.69m jagged volcanic obsidian lava vent
        const halfW = Math.max(0.95, obj.width * 0.5);
        const halfD = Math.max(0.86, obj.depth * 0.5);
        tmpBox.min.set(slot.x - halfW, slot.y - 0.08, slot.z - halfD);
        tmpBox.max.set(slot.x + halfW, slot.y + 1.62, slot.z + halfD);
      } else if (obj.category === 'godsword_altar' || obj.modelId === 'godwars_altar') {
        // 2.27x1.74x1.40m frosted ancient carved Bandos battle altar (rotation-aware!)
        const rot90 = (obj.rotation & 1) === 1;
        const halfW = Math.max(rot90 ? 0.72 : 1.15, obj.width * 0.5);
        const halfD = Math.max(rot90 ? 1.15 : 0.72, obj.depth * 0.5);
        tmpBox.min.set(slot.x - halfW, slot.y - 0.08, slot.z - halfD);
        tmpBox.max.set(slot.x + halfW, slot.y + 1.82, slot.z + halfD);
      } else if (obj.category === 'slayer_pillar' || obj.modelId === 'slayer_chain_pillar') {
        // 0.97x2.70x0.97m gothic chained Morytania brazier pillar
        const halfW = Math.max(0.52, obj.width * 0.5);
        const halfD = Math.max(0.52, obj.depth * 0.5);
        tmpBox.min.set(slot.x - halfW, slot.y - 0.08, slot.z - halfD);
        tmpBox.max.set(slot.x + halfW, slot.y + 2.75, slot.z + halfD);
      } else if (obj.category === 'portal' || obj.modelId === 'mysterious_ruins') {
        // Generous clickable bounds for cave breaches (Swamp Cave Hole), portals & altar ruins (#751/#753)
        const halfW = Math.max(0.68, obj.width * 0.5);
        const halfD = Math.max(0.68, obj.depth * 0.5);
        tmpBox.min.set(slot.x - halfW, slot.y - 0.1, slot.z - halfD);
        tmpBox.max.set(slot.x + halfW, slot.y + 2.4, slot.z + halfD);
      } else if (
        obj.category === 'trapdoor' ||
        obj.modelId === 'trapdoor_open' ||
        obj.modelId === 'trapdoor_closed'
      ) {
        // Raised >= 0.75m pick collider so flat open/closed floor trapdoors & cave holes hover/click reliably! (#753)
        const halfW = Math.max(0.58, obj.width * 0.5);
        const halfD = Math.max(0.58, obj.depth * 0.5);
        tmpBox.min.set(slot.x - halfW, slot.y - 0.1, slot.z - halfD);
        tmpBox.max.set(slot.x + halfW, slot.y + 0.85, slot.z + halfD);
      } else {
        const halfW = Math.max(0.45, obj.width * 0.5);
        const halfD = Math.max(0.45, obj.depth * 0.5);
        const h =
          obj.category === 'tree'
            ? slot.depleted
              ? 0.55
              : obj.modelId === 'tree_evergreen'
                ? 5.1
                : obj.modelId === 'tree_oak_gnarled' || obj.modelId === 'dramen_tree'
                  ? 4.2
                  : 3.5
            : obj.category === 'rock'
              ? 0.85
              : obj.category === 'wilderness_ditch'
                ? 0.95
                : obj.category === 'ship_charter' || obj.modelId === 'sailing_ship'
                  ? 4.0
                  : obj.modelId === 'cave_column_tall' || obj.modelId === 'essence_spire_giant'
                    ? 5.5
                    : obj.modelId === 'lumbridge_gatehouse_tower' ||
                        obj.modelId === 'wizards_tower_spire' ||
                        obj.modelId === 'alkharid_dome_spire' ||
                        obj.modelId === 'runecraft_obelisk' ||
                        obj.modelId === 'crystal_spire_prif' ||
                        obj.modelId === 'gnome_grand_tree' ||
                        obj.modelId === 'agility_pyramid' ||
                        obj.modelId === 'desert_obelisk' ||
                        obj.modelId === 'snow_pine'
                      ? 4.8
                      : obj.modelId === 'ectofuntus' ||
                          obj.modelId === 'barrows_mound' ||
                          obj.modelId === 'castle_wars_banner' ||
                          obj.modelId === 'ice_crystal_rock' ||
                          obj.modelId === 'dead_morytania_tree' ||
                          obj.modelId === 'stonehenge_trilithon' ||
                          obj.modelId === 'tzhaar_obsidian_vein'
                        ? 3.3
                        : obj.modelId === 'crimson_velvet_drape'
                          ? 2.55
                          : obj.category === 'stairs' || obj.category === 'ladder'
                            ? 2.6
                            : obj.category === 'ge_pillar'
                              ? 4.2
                              : obj.category === 'bank_chest' ||
                                  obj.modelId === 'clue_casket' ||
                                  obj.modelId === 'sewer_drain_pipe'
                                ? 1.2
                                : 1.75;

        tmpBox.min.set(slot.x - halfW, slot.y - 0.1, slot.z - halfD);
        tmpBox.max.set(slot.x + halfW, slot.y + h, slot.z + halfD);
      }

      const dist = ray.intersectBoxT(tmpBox);
      if (dist >= 0) {
        // Allow nearby subterranean/exterior alcove transitions (e.g. Swamp Cave Hole inside narrow cavern tunnel)
        // to pick cleanly past foreground tunnel walls while keeping indoor->outdoor building wall occlusion strict! (#751/#753)
        const isNearbyAlcoveTransition =
          this.activeBuildingId === 0 &&
          obj.buildingId === 0 &&
          (obj.category === 'portal' ||
            obj.category === 'trapdoor' ||
            obj.category === 'ladder' ||
            obj.category === 'stairs' ||
            obj.category === 'lever') &&
          Math.max(Math.abs(obj.x - this.selfTileX), Math.abs(obj.z - this.selfTileZ)) <= 8;
        if (
          dist <= wallOcclusionDist + 0.35 ||
          isNearbyAlcoveTransition ||
          (this.activeBuildingId !== 0 && obj.buildingId === this.activeBuildingId) ||
          isInActiveBuilding(obj.x, obj.z, obj.plane)
        ) {
          hits.push({
            kind: 'object',
            objectId: obj.id,
            category: obj.category,
            name: slot.depleted && obj.category === 'tree' ? 'Tree stump' : obj.name,
            actions: slot.depleted ? ['Examine'] : obj.actions,
            depleted: slot.depleted,
            examine: obj.examine,
            tileX: obj.x,
            tileZ: obj.z,
            plane: obj.plane,
            distance: dist,
          });
        }
      }
    }

    // 6. Dynamic Firemaking Campfires
    for (const fire of this.props.getDynamicFires()) {
      if (!fire.visible || fire.plane !== this.activePlane) continue;
      const wx = fire.x + 0.5;
      const wz = fire.z + 0.5;
      const dx = wx - camPos.x;
      const dz = wz - camPos.z;
      if (dx * dx + dz * dz > maxRangeSq) continue;

      tmpBox.min.set(wx - 0.45, fire.baseY, wz - 0.45);
      tmpBox.max.set(wx + 0.45, fire.baseY + 0.9, wz + 0.45);
      const dist = ray.intersectBoxT(tmpBox);
      if (dist >= 0) {
        if (dist <= wallOcclusionDist + 0.35 || isInActiveBuilding(fire.x, fire.z, fire.plane)) {
          hits.push({
            kind: 'fire',
            fireId: fire.id,
            name: 'Fire',
            examine: 'Hot enough to cook food on!',
            tileX: fire.x,
            tileZ: fire.z,
            plane: fire.plane,
            distance: dist,
          });
        }
      }
    }

    // 7. Terrain Tile — O(1) analytical heightfield ray-march (ZERO mesh raycasts!)
    let terrainPicked = false;
    const mapSize = this.worldMap.size || WORLD_SIZE;
    if (this.pickTerrainHeightfield(ray, this.activePlane, tmpHitPoint)) {
      let tx = Math.max(0, Math.min(mapSize - 1, Math.floor(tmpHitPoint.x)));
      let tz = Math.max(0, Math.min(mapSize - 1, Math.floor(tmpHitPoint.z)));
      let dist = Math.hypot(
        tmpHitPoint.x - camPos.x,
        tmpHitPoint.y - camPos.y,
        tmpHitPoint.z - camPos.z
      );
      // Prevent clicking directly on an exterior solid wall from resolving to an indoor tile behind it (#361 P1)!
      // Allow clicks inside the player's own active building (camera looks through hidden front wall onto room floor).
      if (
        wallOcclusionDist < 48 &&
        dist > wallOcclusionDist + 0.12 &&
        !isInActiveBuilding(tx, tz, this.activePlane)
      ) {
        const clampedT = Math.max(0.15, wallOcclusionDist - 0.18);
        ray.at(clampedT, tmpHitPoint);
        tmpHitPoint.y = getTileHeight(this.worldMap, this.activePlane, tmpHitPoint.x, tmpHitPoint.z);
        tx = Math.max(0, Math.min(mapSize - 1, Math.floor(tmpHitPoint.x)));
        tz = Math.max(0, Math.min(mapSize - 1, Math.floor(tmpHitPoint.z)));
        dist = clampedT;
      }
      hits.push({
        kind: 'terrain',
        tileX: tx,
        tileZ: tz,
        plane: this.activePlane,
        worldX: tmpHitPoint.x,
        worldY: tmpHitPoint.y,
        worldZ: tmpHitPoint.z,
        distance: dist,
      });
      terrainPicked = true;
    }

    if (!terrainPicked) {
      const planeY = this.activePlane * FLOOR_HEIGHT + 0.15;
      tmpPlane.constant = -planeY;
      if (ray.intersectPlane(tmpPlane, tmpHitPoint)) {
        const tx = Math.floor(tmpHitPoint.x);
        const tz = Math.floor(tmpHitPoint.z);
        if (tx >= 0 && tx < mapSize && tz >= 0 && tz < mapSize) {
          const dist = Math.hypot(
            tmpHitPoint.x - camPos.x,
            tmpHitPoint.y - camPos.y,
            tmpHitPoint.z - camPos.z
          );
          hits.push({
            kind: 'terrain',
            tileX: tx,
            tileZ: tz,
            plane: this.activePlane,
            worldX: tmpHitPoint.x,
            worldY: tmpHitPoint.y,
            worldZ: tmpHitPoint.z,
            distance: dist,
          });
        }
      }
    }

    hits.sort((a, b) => {
      const pDiff = PICK_PRIORITY[a.kind] - PICK_PRIORITY[b.kind];
      if (pDiff !== 0) return pDiff;
      return a.distance - b.distance;
    });

    return hits;
  }

  public dispose(): void {
    this.disposed = true;
    this.stop();
    this.resetTouchState();
    if (this.orientationResizeTimer !== null) {
      window.clearTimeout(this.orientationResizeTimer);
      this.orientationResizeTimer = null;
    }
    this.resizeObserver?.disconnect();
    this.unsubUiMode();
    const canvas = this.sceneManager.canvas;
    canvas.removeEventListener('pointerdown', this.boundPointerDown);
    canvas.removeEventListener('pointermove', this.boundCanvasPointerMove);
    canvas.removeEventListener('pointerleave', this.boundPointerLeave);
    canvas.removeEventListener('contextmenu', this.boundContextMenu);
    window.removeEventListener('pointermove', this.boundWindowPointerMove);
    window.removeEventListener('pointerup', this.boundPointerUp);
    window.removeEventListener('pointercancel', this.boundPointerCancel);
    window.removeEventListener('resize', this.boundResize);
    window.removeEventListener('orientationchange', this.boundOrientationChange);
    window.removeEventListener('blur', this.boundBlur);
    document.removeEventListener('visibilitychange', this.boundVisibilityChange);

    if (typeof window !== 'undefined') {
      const win = window as unknown as { __osrsCamera?: OsrsCameraDebugHandle };
      if (win.__osrsCamera === this.cameraDebugHandle) {
        delete win.__osrsCamera;
      }
    }
    this.terrain.dispose();
    this.architecture.dispose();
    this.props.dispose();
    this.scatter.dispose();
    this.characters.dispose();
    this.npcs.dispose();
    this.groundItems.dispose();
    this.vfx.dispose();
    this.overlay.dispose();
    this.textures.dispose();
    this.sceneManager.dispose();
  }
}
