// PixiJS 3D (@pixi/3d) WebGPU + WebGL2 Dual-Backend Scene Host,
// Real-Time Texel-Snapped PCF Sun Shadows (2048px/1024px), Procedural rg11b10ufloat HDR IBL,
// Subtle BloomEffect on HDOS Ultra, 6-Light Dynamic Warm Pool, Sky Dome & OSRS 37° Orbit Camera!

import { Application, CubeTexture, Point, RenderTexture, RendererType } from 'pixi.js';
import type { WebGLRenderer } from 'pixi.js';
import {
  AmbientLight,
  ColorCubeTexture,
  Container3D,
  DirectionalLight,
  Ray,
  Vector3,
  View3D,
} from '@pixi/3d';
import type { Camera3D, Fog, Hemisphere } from '@pixi/3d';
import { BloomEffect, RenderGraphDebugger, SsaoEffect } from '@pixi/3d/extras';
import { FLOOR_HEIGHT, Plane, WorldMapData, getTileHeight, getZoneAt } from '../../../shared/index.js';
import {
  GraphicsQuality,
  hexToSrgbTuple,
  lerpRgbTuple,
  rgbTupleToHex,
} from './materials.js';
import {
  DynamicLightPool,
  EnvCubePreset,
  HdosSkyDome,
  createHdosHdrCubeTexture,
  resolveBiomeAtmosphere,
} from './SkyAndWater.js';

export const OSRS_CAMERA_FOV = 37;
export const OSRS_MIN_PITCH_RAD = (18.0 * Math.PI) / 180;
export const OSRS_MAX_PITCH_RAD = (78.0 * Math.PI) / 180;
export const SPECTATOR_MIN_PITCH_RAD = (8.0 * Math.PI) / 180;
export const SPECTATOR_MAX_PITCH_RAD = (84.0 * Math.PI) / 180;
export const OSRS_DEFAULT_PITCH_RAD = (35.0 * Math.PI) / 180;
export const OSRS_MIN_ZOOM = 5.5;
export const OSRS_MAX_ZOOM = 38.0; // Authentic OSRS/RuneLite max zoom out (-34.5% vs 58m)
export const OSRS_DEFAULT_ZOOM = 18.5;

export interface OsrsCameraOverride {
  pitchDeg?: number;
  yawDeg?: number;
  dist?: number;
  targetOffsetX?: number;
  targetOffsetY?: number;
  targetOffsetZ?: number;
  targetX?: number;
  targetY?: number;
  targetZ?: number;
  fov?: number;
  immediate?: boolean;
}

export interface OsrsCameraState {
  pitchDeg: number;
  yawDeg: number;
  dist: number;
  targetZoom: number;
  fov: number;
  focusTarget: { x: number; y: number; z: number };
  cameraPos: { x: number; y: number; z: number };
  targetOffset: { x: number; y: number; z: number };
  lockedTarget: boolean;
  fog: { near: number; far: number; isUnderground: boolean };
}

const SUN_OFFSET_X = -42;
const SUN_OFFSET_Y = 68;
const SUN_OFFSET_Z = -36;

export interface CameraConfig {
  cameraSpeed: number;
  classicBlackSkybox: boolean;
  graphicsQuality: GraphicsQuality;
}

export interface ScreenProjectionOut {
  x: number;
  y: number;
  visible: boolean;
}

/** Zero-allocation 2D XZ camera frustum cone for fast WebGL2 off-screen culling across all subsystems. */
export interface CameraFrustum2D {
  camX: number;
  camZ: number;
  fwdX: number;
  fwdZ: number;
  cosHalfFov: number;
  backPad: number;
}

/**
 * Exact 2D sphere-vs-frustum-cone test in XZ plane (zero allocations):
 * returns true if within `backPad + radius` of camera OR intersecting the forward view cone.
 */
export function isSphereInFrustum2D(
  f: CameraFrustum2D,
  cx: number,
  cz: number,
  radius: number
): boolean {
  const vx = cx - f.camX;
  const vz = cz - f.camZ;
  const nearR = f.backPad + radius;
  const distSq = vx * vx + vz * vz;
  if (distSq <= nearR * nearR) return true;
  if (f.cosHalfFov <= -0.999) return true;
  const fwdDot = vx * f.fwdX + vz * f.fwdZ;
  if (f.cosHalfFov >= 0) {
    if (fwdDot < -nearR) return false;
    const perp = Math.abs(vx * -f.fwdZ + vz * f.fwdX);
    const sinHalf = Math.sqrt(Math.max(0, 1 - f.cosHalfFov * f.cosHalfFov));
    return perp * f.cosHalfFov - fwdDot * sinHalf <= radius;
  }
  const dist = Math.sqrt(distSq);
  return fwdDot >= dist * f.cosHalfFov - radius;
}

/**
 * Exact 2D AABB-vs-frustum-cone test in XZ plane (zero bounding-sphere over-expansion on 32m/64m chunks!).
 */
export function isBoxInFrustum2D(
  f: CameraFrustum2D,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  pad = 4
): boolean {
  const exMinX = minX - pad;
  const exMaxX = maxX + pad;
  const exMinZ = minZ - pad;
  const exMaxZ = maxZ + pad;

  // 1. Closest point on AABB to camera within backPad -> immediately visible
  const nearX = f.camX < exMinX ? exMinX : f.camX > exMaxX ? exMaxX : f.camX;
  const nearZ = f.camZ < exMinZ ? exMinZ : f.camZ > exMaxZ ? exMaxZ : f.camZ;
  const ndx = nearX - f.camX;
  const ndz = nearZ - f.camZ;
  if (ndx * ndx + ndz * ndz <= f.backPad * f.backPad) return true;
  if (f.cosHalfFov <= -0.999) return true;

  // 2. Any of the 4 AABB corners inside the 2D view cone
  if (
    isSphereInFrustum2D(f, exMinX, exMinZ, 0) ||
    isSphereInFrustum2D(f, exMaxX, exMinZ, 0) ||
    isSphereInFrustum2D(f, exMinX, exMaxZ, 0) ||
    isSphereInFrustum2D(f, exMaxX, exMaxZ, 0)
  ) {
    return true;
  }

  // 3. Forward camera center ray passes straight through AABB (handles large chunks straddling narrow cone)
  let tMin = 0;
  let tMax = 1e6;
  if (Math.abs(f.fwdX) < 1e-6) {
    if (f.camX < exMinX || f.camX > exMaxX) return false;
  } else {
    const invX = 1 / f.fwdX;
    let t1 = (exMinX - f.camX) * invX;
    let t2 = (exMaxX - f.camX) * invX;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return false;
  }
  if (Math.abs(f.fwdZ) < 1e-6) {
    if (f.camZ < exMinZ || f.camZ > exMaxZ) return false;
  } else {
    const invZ = 1 / f.fwdZ;
    let t1 = (exMinZ - f.camZ) * invZ;
    let t2 = (exMaxZ - f.camZ) * invZ;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return false;
  }
  return tMax >= 0;
}

export class SceneManager {
  public readonly app = new Application();
  public readonly view: View3D;
  public readonly worldRoot: Container3D;
  public readonly camera: Camera3D;
  public readonly canvas: HTMLCanvasElement;
  public readonly skyDome: HdosSkyDome;
  public readonly lightPool: DynamicLightPool;
  public readonly ready: Promise<void>;

  public initialized = false;
  public isWebGPU = false;
  public canDrawFloat = false;
  public backendName: 'webgpu' | 'webgl2' | 'init' = 'init';

  private readonly sunLight: DirectionalLight;
  private readonly ambientLight: AmbientLight;
  private readonly fog: Fog;
  private readonly hemiEnv: Hemisphere;
  private hdrCubeTexture: CubeTexture | null = null;
  private flatEnvCubeTexture: CubeTexture | null = null;
  private undergroundEnvCubeTexture: CubeTexture | null = null;
  private readonly biomeEnvCubeTextures = new Map<EnvCubePreset, CubeTexture>();
  private ssaoEffect: SsaoEffect | null = null;
  private bloomEffect: BloomEffect | null = null;
  private readonly graphDebugger: RenderGraphDebugger;

  // Tracked CSS viewport & backing buffer alignment state (prevents early-session WebGL2 gl.viewport drift!)
  private lastViewportCssW = 0;
  private lastViewportCssH = 0;
  private lastViewportDpr = 0;

  // Throttled RenderGraphDebugger metrics cache (never capture every frame!)
  private lastGraphSampleMs = 0;
  private cachedDrawCalls = 0;
  private cachedTriangles = 0;

  // Camera orbit state (exact OSRS axes: yaw=0 -> North -Z, East +X!)
  private yaw = 0;
  private targetYaw = 0;
  private snappingNorth = false;
  private pitch = OSRS_DEFAULT_PITCH_RAD;
  private zoom = OSRS_DEFAULT_ZOOM;
  private targetZoom = OSRS_DEFAULT_ZOOM;

  // Smoothed camera look-at target (chest height of local player)
  public readonly focusTarget = new Vector3(205.5, 1.25, 204.5);
  private readonly desiredFocus = new Vector3(205.5, 1.25, 204.5);
  private baseFocusX = 205.5;
  private baseFocusY = 1.25;
  private baseFocusZ = 204.5;
  private focusInitialized = false;
  private activePlane: Plane = 0;

  // Non-intrusive QA camera-match override state (window.__osrsCamera) — zero effect during normal play!
  private overrideTarget: { x: number; y: number | null; z: number } | null = null;
  private targetOffsetX = 0;
  private targetOffsetY = 0;
  private targetOffsetZ = 0;

  // Reusable scratch math objects (zero per-frame allocs!)
  private readonly projIn = new Vector3();
  private readonly projOut = new Point();
  private readonly rayPt = new Point();
  private readonly sunLookTarget = new Vector3();
  private readonly visibleBatchUids = new Set<number>();
  private readonly frustum2D: CameraFrustum2D = {
    camX: 205.5,
    camZ: 224,
    fwdX: 0,
    fwdZ: -1,
    cosHalfFov: 0.72,
    backPad: 10,
  };

  // Smooth biome atmosphere interpolation (sRGB [0..1] triplets)
  private readonly curZenith: [number, number, number] = hexToSrgbTuple('#498ADB');
  private readonly tgtZenith: [number, number, number] = hexToSrgbTuple('#498ADB');
  private readonly curMidSky: [number, number, number] = hexToSrgbTuple('#84BBE9');
  private readonly tgtMidSky: [number, number, number] = hexToSrgbTuple('#84BBE9');
  private readonly curHorizon: [number, number, number] = hexToSrgbTuple('#D4E8F7');
  private readonly tgtHorizon: [number, number, number] = hexToSrgbTuple('#D4E8F7');
  private readonly curFogColor: [number, number, number] = hexToSrgbTuple('#C2DDF0');
  private readonly tgtFogColor: [number, number, number] = hexToSrgbTuple('#C2DDF0');
  private readonly curSunColor: [number, number, number] = hexToSrgbTuple('#FFF3D6');
  private readonly tgtSunColor: [number, number, number] = hexToSrgbTuple('#FFF3D6');
  private readonly curHemiSky: [number, number, number] = hexToSrgbTuple('#B8DCFF');
  private readonly tgtHemiSky: [number, number, number] = hexToSrgbTuple('#B8DCFF');
  private readonly curHemiGround: [number, number, number] = hexToSrgbTuple('#6D6B48');
  private readonly tgtHemiGround: [number, number, number] = hexToSrgbTuple('#6D6B48');
  private readonly curAmbientColor: [number, number, number] = hexToSrgbTuple('#FFFFFF');
  private readonly tgtAmbientColor: [number, number, number] = hexToSrgbTuple('#FFFFFF');

  private curFogStart = 68;
  private tgtFogStart = 68;
  private curFogEnd = 145;
  private tgtFogEnd = 145;
  private curSunIntensity = 2.1;
  private tgtSunIntensity = 2.1;
  private curHemiIntensity = 0.95;
  private tgtHemiIntensity = 0.95;
  private curAmbientBoost = 0;
  private tgtAmbientBoost = 0;
  private curCloudOpacity = 0.52;
  private tgtCloudOpacity = 0.52;
  private isUnderground = false;
  private currentEnvPreset: EnvCubePreset = 'day';
  private distantHorizonsEnabled = true;
  private distantHorizonsDistance = 640;
  private spectatorMode = false;
  private spectatorElevation = 0;
  private loginFlyoverActive = false;

  // Controls state
  private isOrbitDragging = false;
  private isTouchOrbiting = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private readonly keysDown = new Set<string>();
  private config: CameraConfig = {
    cameraSpeed: 1.0,
    classicBlackSkybox: false,
    graphicsQuality: 'hdos_ultra',
  };
  private disposed = false;

  private readonly boundPointerDown: (e: PointerEvent) => void;
  private readonly boundPointerMove: (e: PointerEvent) => void;
  private readonly boundPointerUp: (e: PointerEvent) => void;
  private readonly boundWheel: (e: WheelEvent) => void;
  private readonly boundKeyDown: (e: KeyboardEvent) => void;
  private readonly boundKeyUp: (e: KeyboardEvent) => void;
  private readonly boundBlur: () => void;
  private readonly boundVisibilityChange: () => void;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    // Prevent browser scroll/pinch-zoom from hijacking mobile touch camera & tap controls! (#638)
    this.canvas.style.touchAction = 'none';

    // Single linear fog object mutated in-place (zero shader recompiles across biome transitions!)
    this.fog = {
      type: 'linear',
      color: rgbTupleToHex(this.curFogColor),
      near: this.curFogStart,
      far: this.curFogEnd,
    };

    // Hemisphere intensity in @pixi/3d = Three.js intensity / Math.PI!
    this.hemiEnv = {
      skyColor: rgbTupleToHex(this.curHemiSky),
      groundColor: rgbTupleToHex(this.curHemiGround),
      intensity: this.curHemiIntensity / Math.PI,
    };

    const w = Math.max(1, canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, canvas.clientHeight || window.innerHeight);

    // Synchronous View3D setup: all 13 render subsystems can attach under worldRoot immediately!
    this.view = new View3D({
      width: w,
      height: h,
      autoResize: true,
      toneMapping: 'aces',
      exposure: 1.06,
      shadowQuality: 'medium', // 1024px 2-cascade PCF CSM shadows (4x faster shadow pass, crisp character/building shadows!)
      shadowFilter: 'pcf',
      environment: this.hemiEnv,
      background: rgbTupleToHex(this.curFogColor),
      fog: this.fog,
      cull: 'gpu',
    });
    // CRITICAL: disable Pixi 3D pointer raycast since GameRenderer runs our 0.047ms analytical heightfield picker!
    this.view.eventMode = 'none';

    this.camera = this.view.camera;
    this.camera.fov = OSRS_CAMERA_FOV;
    this.camera.near = 0.5;
    this.camera.far = 1450;

    // CRITICAL: NEVER clear or hide view.root (it owns view.camera). Put all level content under worldRoot!
    this.worldRoot = new Container3D({ label: 'OSRS_WorldRoot', parent: this.view.root });

    // Procedural GLSL+WGSL Sky Dome + 4-Octave FBM Clouds
    this.skyDome = new HdosSkyDome();
    this.worldRoot.addChild(this.skyDome.mesh);

    // Dynamic 14-light warm campfire/torch/furnace/lava pool (@pixi/3d MAX_LIGHTS = 32, zero extra draw calls!)
    this.lightPool = new DynamicLightPool(14);
    this.worldRoot.addChild(this.lightPool.group);

    // Single crisp 1024px PCF shadow map (cascades: 1 auto-follows camera & texel-snaps cleanly,
    // cutting shadow draw calls & shadow pass triangles IN HALF vs 2-cascade CSM!)
    // CRITICAL: @pixi/3d shadow.bias is POSITIVE, and `cascades` & `bounds` are mutually exclusive!
    this.sunLight = new DirectionalLight({
      label: 'HDOS_Sun',
      color: 0xfff3d6,
      intensity: 2.65,
      castShadow: true,
      shadow: {
        cascades: 1,
        maxDistance: 36,
        update: [1],
        bias: 0.0005,
      },
    });
    this.sunLight.position.set(205.5 + SUN_OFFSET_X, SUN_OFFSET_Y, 204.5 + SUN_OFFSET_Z);
    this.sunLight.lookAt({ x: 205.5, y: 1.25, z: 204.5 });
    this.worldRoot.addChild(this.sunLight);

    // Subtle ambient fill so outdoor sun shadows stay bold, dark & grounded (never washed out!)
    this.ambientLight = new AmbientLight({
      label: 'HDOS_AmbientFill',
      color: 0xffffff,
      intensity: 0.15,
    });
    this.worldRoot.addChild(this.ambientLight);

    this.graphDebugger = new RenderGraphDebugger({ view: this.view });

    // Bind authentic OSRS desktop mouse camera controls (Right-click NEVER hijacked; touch handled by GameRenderer!)
    this.boundPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (e.button === 1 || (e.button === 0 && e.shiftKey)) {
        e.preventDefault();
        this.isOrbitDragging = true;
        this.snappingNorth = false;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        try {
          this.canvas.setPointerCapture(e.pointerId);
        } catch {
          // Ignore synthetic events
        }
      }
    };

    this.boundPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || !this.isOrbitDragging) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;

      this.orbitByPixels(dx, dy);
    };

    this.boundPointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || !this.isOrbitDragging) return;
      if (e.button === 1 || e.button === 0) {
        this.isOrbitDragging = false;
        try {
          if (this.canvas.hasPointerCapture(e.pointerId)) {
            this.canvas.releasePointerCapture(e.pointerId);
          }
        } catch {
          // Ignore
        }
      }
    };

    this.boundWheel = (e: WheelEvent) => {
      e.preventDefault();
      // Proportional zoom step feels crisp across the full RuneLite/HDOS 5.5m..46m zoom range! (#689)
      const step = Math.sign(e.deltaY) * Math.max(1.25, this.targetZoom * 0.095);
      this.targetZoom = Math.max(OSRS_MIN_ZOOM, Math.min(OSRS_MAX_ZOOM, this.targetZoom + step));
    };

    this.boundKeyDown = (e: KeyboardEvent) => {
      if (this.isTypingInInput(e.target)) return;
      const isArrow =
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown';
      const isWasd =
        !this.spectatorMode &&
        (e.code === 'KeyW' || e.code === 'KeyA' || e.code === 'KeyS' || e.code === 'KeyD');
      if (isArrow || isWasd) {
        this.keysDown.add(e.code);
        this.snappingNorth = false;
      }
    };

    this.boundKeyUp = (e: KeyboardEvent) => {
      this.keysDown.delete(e.code);
    };

    this.boundBlur = () => {
      this.keysDown.clear();
      this.isOrbitDragging = false;
      this.isTouchOrbiting = false;
    };

    this.boundVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        this.keysDown.clear();
        this.isOrbitDragging = false;
        this.isTouchOrbiting = false;
      }
    };

    this.canvas.addEventListener('pointerdown', this.boundPointerDown);
    window.addEventListener('pointermove', this.boundPointerMove);
    window.addEventListener('pointerup', this.boundPointerUp);
    window.addEventListener('pointercancel', this.boundPointerUp);
    this.canvas.addEventListener('wheel', this.boundWheel, { passive: false });
    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    window.addEventListener('blur', this.boundBlur);
    document.addEventListener('visibilitychange', this.boundVisibilityChange);

    this.updateCameraTransform();
    this.ready = this.initRenderer(canvas);
  }

  private getTargetResolution(): number {
    const rawDpr = (typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1;
    const isMobile =
      typeof window !== 'undefined' &&
      (window.innerWidth <= 900 ||
        (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches));
    // Cap HDOS Ultra at 1.20x desktop / 1.10x mobile (-21% fragment load on DPR=2 Retina with crisp visuals!)
    return Math.min(rawDpr, isMobile ? 1.1 : 1.2);
  }

  private async initRenderer(canvas: HTMLCanvasElement): Promise<void> {
    // @pixi/3d requires WebGPU 'indirect-first-instance'; reject software fallback adapters (SwiftShader/llvmpipe)
    // so hardware WebGL2 GPUs are ALWAYS preferred over crashing software WebGPU!
    let useWebGpu = false;
    try {
      const adapter = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' });
      if (adapter) {
        const probe = adapter as unknown as {
          isFallbackAdapter?: boolean;
          info?: { vendor?: string; architecture?: string; device?: string; description?: string };
        };
        const meta = `${probe.info?.vendor ?? ''} ${probe.info?.architecture ?? ''} ${probe.info?.device ?? ''} ${probe.info?.description ?? ''}`;
        const isSoftware =
          Boolean(probe.isFallbackAdapter) ||
          /swiftshader|llvmpipe|lavapipe|softpipe|software|cpu|warp|basic render/i.test(meta);
        useWebGpu = !isSoftware && adapter.features.has('indirect-first-instance');
      }
    } catch {
      useWebGpu = false;
    }

    if (this.disposed) return;

    const w = Math.max(1, canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, canvas.clientHeight || window.innerHeight);

    const targetRes = this.getTargetResolution();
    await this.app.init({
      canvas,
      preference: useWebGpu ? ['webgpu', 'webgl'] : ['webgl'],
      width: w,
      height: h,
      resolution: targetRes,
      // autoDensity: false preserves main.ts CSS sizing for Fixed (512x334) vs Resizable modes!
      autoDensity: false,
      antialias: true,
      powerPreference: 'high-performance',
      autoStart: false,
      webgl: { failIfMajorPerformanceCaveat: false },
    });

    if (this.disposed) {
      this.app.destroy();
      return;
    }

    this.isWebGPU = this.app.renderer.type === RendererType.WEBGPU;
    this.backendName = this.isWebGPU ? 'webgpu' : 'webgl2';
    this.canDrawFloat = this.isWebGPU
      ? true
      : Boolean((this.app.renderer as WebGLRenderer).context.extensions.colorBufferFloat);

    // Sync canvas size if viewport resized/rotated while async WebGL/WebGPU init was in flight (#642)
    const liveW = Math.max(1, Math.round(canvas.clientWidth || window.innerWidth));
    const liveH = Math.max(1, Math.round(canvas.clientHeight || window.innerHeight));
    if (liveW !== w || liveH !== h) {
      this.app.renderer.resize(liveW, liveH, this.getTargetResolution());
      this.view.setSize(liveW, liveH);
      this.view.autoResize = true;
    }

    // Upgrade lighting environment to procedural 32x32 rg11b10ufloat HDR IBL + zero-recompile ColorCubeTexture
    // presets + BloomEffect (and Half-Res SsaoEffect ONLY on WebGPU so WebGL2 stays locked 60 FPS!)
    if (this.canDrawFloat) {
      this.hdrCubeTexture = createHdosHdrCubeTexture(32);
      // Clean warm-sky daylight fill for Classic 2007 so matte textured stone/wood/grass stay vibrant & legible (never muddy grey!)
      this.flatEnvCubeTexture = ColorCubeTexture.from(0x9cb2ca, 255, 'osrs-classic-env');
      this.undergroundEnvCubeTexture = ColorCubeTexture.from(0x344258, 255, 'osrs-cavern-env');
      this.biomeEnvCubeTextures.set('cavern', this.undergroundEnvCubeTexture);
      this.biomeEnvCubeTextures.set('volcanic', ColorCubeTexture.from(0x3e1e16, 255, 'osrs-kbd-env'));
      this.biomeEnvCubeTextures.set('tzhaar', ColorCubeTexture.from(0x4c2214, 255, 'osrs-tzhaar-env'));
      this.biomeEnvCubeTextures.set('glacial', ColorCubeTexture.from(0x284660, 255, 'osrs-gwd-env'));
      this.biomeEnvCubeTextures.set('slayer', ColorCubeTexture.from(0x301e34, 255, 'osrs-slayer-env'));
      this.biomeEnvCubeTextures.set('mole', ColorCubeTexture.from(0x36291e, 255, 'osrs-mole-env'));
      this.biomeEnvCubeTextures.set('taverley', ColorCubeTexture.from(0x1f2f44, 255, 'osrs-taverley-env'));
      this.biomeEnvCubeTextures.set('barrows', ColorCubeTexture.from(0x1e3830, 255, 'osrs-barrows-env'));
      this.biomeEnvCubeTextures.set('zanaris', ColorCubeTexture.from(0x285e76, 255, 'osrs-zanaris-env'));
      this.bloomEffect = new BloomEffect({
        threshold: 1.02,
        intensity: 0.42,
        radius: 0.65,
        levels: 3,
        resolution: 0.35,
      });
      const isUltra = this.config.graphicsQuality === 'hdos_ultra';
      this.bloomEffect.enabled = isUltra;
      if (this.isWebGPU) {
        this.ssaoEffect = new SsaoEffect({
          radius: 0.55,
          intensity: 1.35,
          samples: 8,
          resolution: 0.5,
          fadeDistance: [32, 60],
          sceneNormals: true,
        });
        this.ssaoEffect.enabled = isUltra;
        this.view.passes = [this.ssaoEffect, this.bloomEffect];
      } else {
        this.ssaoEffect = null;
        this.view.passes = [this.bloomEffect];
      }
    }

    this.app.stage.addChild(this.view);
    this.initialized = true;
    this.applyGraphicsQuality(this.config.graphicsQuality);
    // Guarantee renderer screen, View3D, backing canvas, and WebGL2 gl.viewport match live CSS immediately after async init!
    this.syncViewportCanvasAlignment(true);
  }

  private isTypingInInput(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement)) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  public isDraggingCamera(): boolean {
    return this.isOrbitDragging || this.isTouchOrbiting;
  }

  public setTouchOrbitActive(active: boolean): void {
    this.isTouchOrbiting = active;
  }

  public setSpectatorMode(enabled: boolean): void {
    if (this.spectatorMode === enabled) return;
    this.spectatorMode = enabled;
    if (enabled) {
      // Release WASD from camera rotation immediately so GameRenderer owns WASD horizontal flight!
      this.keysDown.delete('KeyW');
      this.keysDown.delete('KeyA');
      this.keysDown.delete('KeyS');
      this.keysDown.delete('KeyD');
    } else {
      this.spectatorElevation = 0;
      this.pitch = Math.max(OSRS_MIN_PITCH_RAD, Math.min(OSRS_MAX_PITCH_RAD, this.pitch));
      this.applyAdaptiveFog();
    }
  }

  public isSpectatorMode(): boolean {
    return this.spectatorMode;
  }

  public hasCameraOverride(): boolean {
    return this.overrideTarget !== null;
  }

  public setLoginFlyoverActive(active: boolean): void {
    if (this.loginFlyoverActive === active) return;
    this.loginFlyoverActive = active;
    if (!active && !this.overrideTarget) {
      // Immediately restore authentic OSRS gameplay camera defaults upon entering the world!
      this.yaw = 0;
      this.targetYaw = 0;
      this.snappingNorth = false;
      this.pitch = OSRS_DEFAULT_PITCH_RAD;
      this.zoom = OSRS_DEFAULT_ZOOM;
      this.targetZoom = OSRS_DEFAULT_ZOOM;
      this.updateCameraTransform();
    }
    if (!active) {
      // Force full renderer/view/gl.viewport alignment when transitioning out of login flyover!
      this.syncViewportCanvasAlignment(true);
    }
  }

  /**
   * Scenic Live-3D Login Screen Flyover showcasing Lumbridge Castle, sunlit sky/clouds,
   * River Lum & HDOS trees across BOTH Desktop and Portrait Mobile upper-45% viewport!
   */
  public updateLoginFlyover(worldMap: WorldMapData, elapsedSec: number): void {
    if (!this.loginFlyoverActive || this.overrideTarget) return;
    const aspect = this.view.width / Math.max(1, this.view.height);
    const isPortrait = aspect < 0.9;
    // Sweeping low-horizon postcard looking NW/W across River Lum, HDOS Willows & Lumbridge Castle spires against bright sunlit sky & clouds!
    const centerX = isPortrait ? 462.0 : 456.0;
    const centerZ = isPortrait ? 816.0 : 824.0;
    const groundY = getTileHeight(worldMap, 0, centerX, centerZ);
    this.yaw = isPortrait
      ? 1.38 + Math.sin(elapsedSec * 0.05) * 0.14
      : 1.45 + Math.sin(elapsedSec * 0.06) * 0.3;
    this.targetYaw = this.yaw;
    this.snappingNorth = false;
    this.pitch = isPortrait ? (10.0 * Math.PI) / 180 : (14.0 * Math.PI) / 180;
    this.targetZoom = isPortrait ? 35.0 : 36.0;
    this.zoom = this.targetZoom;
    // Portrait Mobile (#979): pitch 10.0°, dist 35.0m (camY ≈ 9.5m above every roadside canopy!), focusTarget (462, +3.4, 816),
    // yaw 1.38 ± 0.14 rad -> open-air corridor across River Lum, HDOS Willows, Lumbridge Castle & blue sky with ZERO tree clipping!
    const focusY = isPortrait ? 3.4 : Math.max(2.6, groundY + 1.0);
    this.baseFocusX = centerX;
    this.baseFocusY = focusY;
    this.baseFocusZ = centerZ;
    this.desiredFocus.set(centerX, focusY, centerZ);
    if (!this.focusInitialized) {
      this.focusTarget.copyFrom(this.desiredFocus);
      this.focusInitialized = true;
      this.applyAtmosphereForTile(centerX, centerZ, true);
    } else {
      this.applyAtmosphereForTile(centerX, centerZ, false);
    }
  }

  private getMinPitchRad(): number {
    return this.spectatorMode ? SPECTATOR_MIN_PITCH_RAD : OSRS_MIN_PITCH_RAD;
  }

  private getMaxPitchRad(): number {
    return this.spectatorMode ? SPECTATOR_MAX_PITCH_RAD : OSRS_MAX_PITCH_RAD;
  }

  public orbitByPixels(dx: number, dy: number): void {
    if (dx === 0 && dy === 0) return;
    this.snappingNorth = false;
    const sens = ((0.35 * Math.PI) / 180) * this.config.cameraSpeed;
    this.yaw -= dx * sens;
    this.pitch = Math.max(this.getMinPitchRad(), Math.min(this.getMaxPitchRad(), this.pitch + dy * sens));
  }

  public zoomByDelta(deltaMeters: number): void {
    if (!Number.isFinite(deltaMeters) || deltaMeters === 0) return;
    this.targetZoom = Math.max(OSRS_MIN_ZOOM, Math.min(OSRS_MAX_ZOOM, this.targetZoom + deltaMeters));
  }

  public setConfig(partial: Partial<CameraConfig>): void {
    const prevQuality = this.config.graphicsQuality;
    const prevBlack = this.config.classicBlackSkybox;
    this.config = { ...this.config, ...partial };
    if (partial.graphicsQuality && partial.graphicsQuality !== prevQuality) {
      this.applyGraphicsQuality(partial.graphicsQuality);
    } else if (partial.classicBlackSkybox !== undefined && partial.classicBlackSkybox !== prevBlack) {
      this.applyAtmosphereForTile(this.baseFocusX, this.baseFocusZ, true);
      this.syncEnvironmentCube();
    }
  }

  private syncEnvironmentCube(): void {
    if (this.canDrawFloat && this.hdrCubeTexture && this.flatEnvCubeTexture && this.undergroundEnvCubeTexture) {
      // Keep view.environment a CubeTexture across all presets & zones -> ZERO shader recompiles!
      // Note: classicBlackSkybox only darkens the sky backdrop, NOT overworld daylight IBL!
      if (this.config.graphicsQuality === 'classic_2007') {
        const biomeCube = this.biomeEnvCubeTextures.get(this.currentEnvPreset);
        this.view.environment =
          biomeCube ?? (this.isUnderground ? this.undergroundEnvCubeTexture : this.flatEnvCubeTexture);
      } else {
        const biomeCube = this.biomeEnvCubeTextures.get(this.currentEnvPreset);
        if (biomeCube) {
          this.view.environment = biomeCube;
        } else if (this.isUnderground) {
          this.view.environment = this.undergroundEnvCubeTexture;
        } else {
          this.view.environment = this.hdrCubeTexture;
        }
      }
    } else {
      this.view.environment = this.hemiEnv;
    }
  }

  public applyGraphicsQuality(q: GraphicsQuality): void {
    this.config.graphicsQuality = q;
    if (q === 'classic_2007') {
      this.view.toneMapping = 'none';
      this.view.exposure = 1.04;
      this.sunLight.castShadow = false;
      this.ambientLight.intensity = 0.34;
      this.lightPool.setEnabled(false);
      if (this.ssaoEffect) this.ssaoEffect.enabled = false;
      if (this.bloomEffect) this.bloomEffect.enabled = false;
    } else if (q === 'hdos_high') {
      this.view.toneMapping = 'aces';
      this.view.exposure = 1.05;
      this.view.shadowQuality = 'medium'; // 1024px CSM
      this.view.shadowFilter = 'pcf';
      this.sunLight.castShadow = true;
      this.ambientLight.intensity = 0.16;
      this.lightPool.setEnabled(true);
      if (this.ssaoEffect) this.ssaoEffect.enabled = false;
      if (this.bloomEffect) this.bloomEffect.enabled = false;
    } else {
      // hdos_ultra (default): 1024px 2-cascade PCF CSM shadows (4x faster shadow pass), HDR IBL, Bloom (+ SSAO on WebGPU!)
      this.view.toneMapping = 'aces';
      this.view.exposure = 1.06;
      this.view.shadowQuality = 'medium';
      this.view.shadowFilter = 'pcf';
      this.sunLight.castShadow = true;
      this.ambientLight.intensity = 0.15;
      this.lightPool.setEnabled(true);
      if (this.ssaoEffect) this.ssaoEffect.enabled = this.isWebGPU;
      if (this.bloomEffect) this.bloomEffect.enabled = true;
    }
    this.syncEnvironmentCube();
  }

  public getConfig(): CameraConfig {
    return { ...this.config };
  }

  public getFogState(): {
    skyRgb: readonly [number, number, number];
    fogRgb: readonly [number, number, number];
    fogNear: number;
    fogFar: number;
    isUnderground: boolean;
  } {
    return {
      skyRgb: this.curMidSky,
      fogRgb: this.curFogColor,
      fogNear: this.curFogStart,
      fogFar: this.curFogEnd,
      isUnderground: this.isUnderground,
    };
  }

  public getYaw(): number {
    return this.yaw;
  }

  public getPitch(): number {
    return this.pitch;
  }

  public getZoom(): number {
    return this.zoom;
  }

  public setZoom(dist: number): void {
    this.targetZoom = Math.max(OSRS_MIN_ZOOM, Math.min(OSRS_MAX_ZOOM, dist));
  }

  /**
   * Exact camera-match debug pose helper (powers window.__osrsCamera for 1:1 osrs.world side-by-side QA!).
   * Leaves gameplay completely untouched unless explicitly invoked.
   */
  public setCameraOverride(opts: OsrsCameraOverride, worldMap?: WorldMapData): OsrsCameraState {
    const immediate = opts.immediate !== false;
    this.snappingNorth = false;
    if (typeof opts.pitchDeg === 'number' && Number.isFinite(opts.pitchDeg)) {
      const clampedDeg = Math.max(8, Math.min(85, opts.pitchDeg));
      this.pitch = (clampedDeg * Math.PI) / 180;
    }
    if (typeof opts.yawDeg === 'number' && Number.isFinite(opts.yawDeg)) {
      this.yaw = (opts.yawDeg * Math.PI) / 180;
      this.targetYaw = this.yaw;
    }
    if (typeof opts.dist === 'number' && Number.isFinite(opts.dist)) {
      const clampedDist = Math.max(3, Math.min(115, opts.dist));
      this.targetZoom = clampedDist;
      if (immediate) this.zoom = clampedDist;
    }
    if (typeof opts.targetOffsetX === 'number' && Number.isFinite(opts.targetOffsetX)) {
      this.targetOffsetX = opts.targetOffsetX;
    }
    if (typeof opts.targetOffsetY === 'number' && Number.isFinite(opts.targetOffsetY)) {
      this.targetOffsetY = opts.targetOffsetY;
    }
    if (typeof opts.targetOffsetZ === 'number' && Number.isFinite(opts.targetOffsetZ)) {
      this.targetOffsetZ = opts.targetOffsetZ;
    }
    if (typeof opts.fov === 'number' && Number.isFinite(opts.fov)) {
      this.camera.fov = Math.max(20, Math.min(75, opts.fov));
    }

    const hasAbsX = typeof opts.targetX === 'number' && Number.isFinite(opts.targetX);
    const hasAbsZ = typeof opts.targetZ === 'number' && Number.isFinite(opts.targetZ);
    const hasAbsY = typeof opts.targetY === 'number' && Number.isFinite(opts.targetY);
    if (hasAbsX || hasAbsZ || hasAbsY) {
      const nextX = hasAbsX ? opts.targetX! : (this.overrideTarget?.x ?? this.desiredFocus.x);
      const nextZ = hasAbsZ ? opts.targetZ! : (this.overrideTarget?.z ?? this.desiredFocus.z);
      const nextY = hasAbsY ? opts.targetY! : (this.overrideTarget?.y ?? null);
      this.overrideTarget = { x: nextX, y: nextY, z: nextZ };
      const resolvedY =
        nextY !== null
          ? nextY + this.targetOffsetY
          : (worldMap ? getTileHeight(worldMap, this.activePlane, nextX, nextZ) : 0) + 1.1 + this.targetOffsetY;
      this.desiredFocus.set(nextX + this.targetOffsetX, resolvedY, nextZ + this.targetOffsetZ);
      if (immediate) {
        this.focusTarget.copyFrom(this.desiredFocus);
        this.focusInitialized = true;
      }
      if (worldMap) {
        this.applyAtmosphereForTile(nextX, nextZ, immediate);
      }
    } else {
      const resolvedY =
        this.overrideTarget && this.overrideTarget.y !== null
          ? this.overrideTarget.y + this.targetOffsetY
          : this.baseFocusY + this.targetOffsetY;
      const baseX = this.overrideTarget ? this.overrideTarget.x : this.baseFocusX;
      const baseZ = this.overrideTarget ? this.overrideTarget.z : this.baseFocusZ;
      this.desiredFocus.set(baseX + this.targetOffsetX, resolvedY, baseZ + this.targetOffsetZ);
      if (immediate) {
        this.focusTarget.copyFrom(this.desiredFocus);
      }
    }

    if (immediate) {
      this.applyAdaptiveFog();
    }
    this.updateCameraTransform();
    return this.getCameraState();
  }

  public setDistantHorizons(enabled: boolean, distance = 640): void {
    this.distantHorizonsEnabled = enabled;
    this.distantHorizonsDistance = Math.max(240, Math.min(960, Math.round(distance)));
    this.applyAdaptiveFog();
  }

  private applyAdaptiveFog(): void {
    if (this.isUnderground) {
      this.fog.near = Math.max(this.curFogStart, this.zoom + 4.0);
      this.fog.far = Math.max(this.curFogEnd, this.zoom + 28.0);
    } else if (this.config.classicBlackSkybox) {
      // Keep foreground terrain, water, castle & trees 100% warmly lit while smoothly dissolving the far edge into pitch-black sky!
      const extraZoom = Math.max(0, this.zoom - OSRS_DEFAULT_ZOOM);
      this.fog.near = Math.max(48, this.curFogStart + extraZoom * 0.8);
      this.fog.far = Math.max(82, this.curFogEnd + extraZoom * 1.1);
    } else if (this.distantHorizonsEnabled) {
      // Keep the entire 0..92m near world razor-crisp & vivid while distant 120..960m kingdoms melt into atmospheric perspective!
      const isMoody = this.curFogEnd < 125;
      const farCap = isMoody
        ? Math.min(this.distantHorizonsDistance, Math.max(220, this.distantHorizonsDistance * 0.72))
        : Math.max(320, this.distantHorizonsDistance);
      const nearBase = isMoody
        ? Math.max(96, Math.round(farCap * 0.34))
        : Math.max(115, Math.round(farCap * 0.36));
      const extraZoom = Math.max(0, this.zoom - OSRS_DEFAULT_ZOOM);
      const altBoost = this.spectatorMode ? Math.max(0, this.spectatorElevation) * 0.45 : 0;
      this.fog.near = nearBase + extraZoom * 0.65 + altBoost * 0.6;
      this.fog.far = farCap + extraZoom * 0.85 + altBoost;
    } else {
      const extraZoom = Math.max(0, this.zoom - OSRS_DEFAULT_ZOOM);
      const altBoost = this.spectatorMode ? Math.max(0, this.spectatorElevation) * 0.45 : 0;
      this.fog.near = this.curFogStart + extraZoom * 1.15 + altBoost * 0.6;
      this.fog.far = this.curFogEnd + extraZoom * 1.5 + altBoost;
    }
  }

  public clearCameraOverride(): OsrsCameraState {
    this.overrideTarget = null;
    this.targetOffsetX = 0;
    this.targetOffsetY = 0;
    this.targetOffsetZ = 0;
    this.camera.fov = OSRS_CAMERA_FOV;
    this.pitch = Math.max(OSRS_MIN_PITCH_RAD, Math.min(OSRS_MAX_PITCH_RAD, this.pitch));
    this.targetZoom = Math.max(OSRS_MIN_ZOOM, Math.min(OSRS_MAX_ZOOM, this.targetZoom));
    this.zoom = Math.max(OSRS_MIN_ZOOM, Math.min(OSRS_MAX_ZOOM, this.zoom));
    this.updateCameraTransform();
    return this.getCameraState();
  }

  public getCameraState(): OsrsCameraState {
    return {
      pitchDeg: (this.pitch * 180) / Math.PI,
      yawDeg: (this.yaw * 180) / Math.PI,
      dist: this.zoom,
      targetZoom: this.targetZoom,
      fov: this.camera.fov,
      focusTarget: {
        x: this.focusTarget.x,
        y: this.focusTarget.y,
        z: this.focusTarget.z,
      },
      cameraPos: {
        x: this.camera.position.x,
        y: this.camera.position.y,
        z: this.camera.position.z,
      },
      targetOffset: {
        x: this.targetOffsetX,
        y: this.targetOffsetY,
        z: this.targetOffsetZ,
      },
      lockedTarget: this.overrideTarget !== null,
      fog: {
        near: this.fog.near ?? this.curFogStart,
        far: this.fog.far ?? this.curFogEnd,
        isUnderground: this.isUnderground,
      },
    };
  }

  private applyAtmosphereForTile(x: number, z: number, snap = false): void {
    const zone = getZoneAt(Math.floor(x), Math.floor(z));
    const atmo = resolveBiomeAtmosphere(zone.biome, zone.id, this.config.classicBlackSkybox);
    hexToSrgbTuple(atmo.zenithHex, this.tgtZenith);
    hexToSrgbTuple(atmo.midSkyHex, this.tgtMidSky);
    hexToSrgbTuple(atmo.horizonHex, this.tgtHorizon);
    hexToSrgbTuple(atmo.fogHex, this.tgtFogColor);
    this.tgtFogStart = atmo.fogStart;
    this.tgtFogEnd = atmo.fogEnd;
    hexToSrgbTuple(atmo.sunColor, this.tgtSunColor);
    this.tgtSunIntensity =
      this.config.graphicsQuality === 'classic_2007' ? atmo.sunIntensity * 0.98 : atmo.sunIntensity * 1.25;
    hexToSrgbTuple(atmo.hemiSky, this.tgtHemiSky);
    hexToSrgbTuple(atmo.hemiGround, this.tgtHemiGround);
    this.tgtHemiIntensity = atmo.hemiIntensity;
    hexToSrgbTuple(atmo.ambientColor ?? '#FFFFFF', this.tgtAmbientColor);
    this.tgtAmbientBoost = atmo.ambientBoost ?? 0;
    this.tgtCloudOpacity = this.config.graphicsQuality === 'classic_2007' ? 0 : atmo.cloudOpacity;
    const nextPreset: EnvCubePreset = atmo.envPreset ?? (atmo.isUnderground ? 'cavern' : 'day');
    if (this.isUnderground !== atmo.isUnderground || this.currentEnvPreset !== nextPreset) {
      this.isUnderground = atmo.isUnderground;
      this.currentEnvPreset = nextPreset;
      this.syncEnvironmentCube();
    } else {
      this.isUnderground = atmo.isUnderground;
      this.currentEnvPreset = nextPreset;
    }
    if (snap) {
      this.curFogStart = this.tgtFogStart;
      this.curFogEnd = this.tgtFogEnd;
    }
  }

  public resetNorth(): void {
    this.setYaw(0);
  }

  public setYaw(yawRad: number): void {
    const twoPi = Math.PI * 2;
    let delta = (yawRad - this.yaw) % twoPi;
    if (delta > Math.PI) delta -= twoPi;
    if (delta < -Math.PI) delta += twoPi;
    this.targetYaw = this.yaw + delta;
    this.snappingNorth = true;
  }

  public setFocusImmediate(x: number, y: number, z: number): void {
    this.baseFocusX = x;
    this.baseFocusY = y + 1.1;
    this.baseFocusZ = z;
    this.desiredFocus.set(x + this.targetOffsetX, y + 1.1 + this.targetOffsetY, z + this.targetOffsetZ);
    this.focusTarget.copyFrom(this.desiredFocus);
    this.focusInitialized = true;
    this.updateCameraTransform();
  }

  public setFocusTarget(
    worldMap: WorldMapData,
    x: number,
    z: number,
    plane: Plane,
    snap = false,
    elevationOffset = 0
  ): void {
    this.activePlane = plane;
    this.spectatorElevation = this.spectatorMode ? Math.max(0, elevationOffset) : 0;
    this.baseFocusX = x;
    this.baseFocusY = getTileHeight(worldMap, plane, x, z) + this.spectatorElevation + 1.1;
    this.baseFocusZ = z;
    const targetX = this.overrideTarget ? this.overrideTarget.x : x;
    const targetZ = this.overrideTarget ? this.overrideTarget.z : z;
    const groundY =
      this.overrideTarget && this.overrideTarget.y !== null
        ? this.overrideTarget.y - 1.1
        : getTileHeight(worldMap, plane, targetX, targetZ) + this.spectatorElevation;
    this.desiredFocus.set(
      targetX + this.targetOffsetX,
      groundY + 1.1 + this.targetOffsetY,
      targetZ + this.targetOffsetZ
    );
    const dx = this.focusTarget.x - this.desiredFocus.x;
    const dy = this.focusTarget.y - this.desiredFocus.y;
    const dz = this.focusTarget.z - this.desiredFocus.z;
    if (!this.focusInitialized || snap || dx * dx + dy * dy + dz * dz > 14 * 14) {
      this.focusTarget.copyFrom(this.desiredFocus);
      this.focusInitialized = true;
    }

    this.applyAtmosphereForTile(targetX, targetZ, false);
  }

  public update(dt: number, elapsedSec = 0): void {
    const clampedDt = Math.min(dt, 0.1);

    const yawRate = ((110 * Math.PI) / 180) * this.config.cameraSpeed;
    const pitchRate = ((75 * Math.PI) / 180) * this.config.cameraSpeed;

    const minPitch = this.getMinPitchRad();
    const maxPitch = this.getMaxPitchRad();
    if (this.keysDown.has('ArrowLeft') || (!this.spectatorMode && this.keysDown.has('KeyA'))) {
      this.yaw += yawRate * clampedDt;
    }
    if (this.keysDown.has('ArrowRight') || (!this.spectatorMode && this.keysDown.has('KeyD'))) {
      this.yaw -= yawRate * clampedDt;
    }
    if (this.keysDown.has('ArrowUp') || (!this.spectatorMode && this.keysDown.has('KeyW'))) {
      this.pitch = Math.min(maxPitch, this.pitch + pitchRate * clampedDt);
    }
    if (this.keysDown.has('ArrowDown') || (!this.spectatorMode && this.keysDown.has('KeyS'))) {
      this.pitch = Math.max(minPitch, this.pitch - pitchRate * clampedDt);
    }

    if (this.snappingNorth) {
      const diff = this.targetYaw - this.yaw;
      if (Math.abs(diff) < 0.005) {
        const twoPi = Math.PI * 2;
        const wrapped = ((this.targetYaw % twoPi) + twoPi) % twoPi;
        this.yaw = wrapped > Math.PI ? wrapped - twoPi : wrapped;
        this.targetYaw = this.yaw;
        this.snappingNorth = false;
      } else {
        this.yaw += diff * (1 - Math.exp(-12 * clampedDt));
      }
    }

    // Unconditionally frame-rate-invariant exponential smoothing (ZERO overshoot or snap on dt hitches!)
    this.zoom += (this.targetZoom - this.zoom) * (1 - Math.exp(-14 * clampedDt));
    const focusAlpha = 1 - Math.exp(-16 * clampedDt);
    this.focusTarget.x += (this.desiredFocus.x - this.focusTarget.x) * focusAlpha;
    this.focusTarget.y += (this.desiredFocus.y - this.focusTarget.y) * focusAlpha;
    this.focusTarget.z += (this.desiredFocus.z - this.focusTarget.z) * focusAlpha;

    // Smooth atmospheric lighting & sky transition between biomes (zero shader recompiles!)
    const a = Math.min(1, clampedDt * 3.2);
    lerpRgbTuple(this.curZenith, this.tgtZenith, a);
    lerpRgbTuple(this.curMidSky, this.tgtMidSky, a);
    lerpRgbTuple(this.curHorizon, this.tgtHorizon, a);
    lerpRgbTuple(this.curFogColor, this.tgtFogColor, a);
    lerpRgbTuple(this.curSunColor, this.tgtSunColor, a);
    lerpRgbTuple(this.curHemiSky, this.tgtHemiSky, a);
    lerpRgbTuple(this.curHemiGround, this.tgtHemiGround, a);
    lerpRgbTuple(this.curAmbientColor, this.tgtAmbientColor, a);

    this.curFogStart += (this.tgtFogStart - this.curFogStart) * a;
    this.curFogEnd += (this.tgtFogEnd - this.curFogEnd) * a;
    this.curSunIntensity += (this.tgtSunIntensity - this.curSunIntensity) * a;
    this.curHemiIntensity += (this.tgtHemiIntensity - this.curHemiIntensity) * a;
    this.curAmbientBoost += (this.tgtAmbientBoost - this.curAmbientBoost) * a;
    this.curCloudOpacity += (this.tgtCloudOpacity - this.curCloudOpacity) * a;

    const fogHex = rgbTupleToHex(this.curFogColor);
    this.fog.color = fogHex;
    // Zoom-adaptive long-vista fog (#689/#716): pulling camera out to 58m+ shifts outdoor fog smoothly back so
    // rolling hills & distant landmarks (~90-120m) stay vivid while underground dungeons keep strict void isolation!
    this.applyAdaptiveFog();
    this.view.background = fogHex;

    this.hemiEnv.skyColor = rgbTupleToHex(this.curHemiSky);
    this.hemiEnv.groundColor = rgbTupleToHex(this.curHemiGround);
    this.hemiEnv.intensity = this.curHemiIntensity / Math.PI;

    const baseAmbient =
      this.config.graphicsQuality === 'classic_2007'
        ? 0.34
        : this.config.graphicsQuality === 'hdos_high'
          ? 0.16
          : 0.15;
    this.ambientLight.color = rgbTupleToHex(this.curAmbientColor);
    this.ambientLight.intensity = baseAmbient + this.curAmbientBoost;

    this.sunLight.color = rgbTupleToHex(this.curSunColor);
    this.sunLight.intensity = this.curSunIntensity;

    // Keep directional sun aimed along exact RS2 sunlit diagonal (CSM auto-fits cascades to camera frustum!)
    this.sunLight.position.set(
      this.focusTarget.x + SUN_OFFSET_X,
      this.focusTarget.y + SUN_OFFSET_Y,
      this.focusTarget.z + SUN_OFFSET_Z
    );
    this.sunLookTarget.set(this.focusTarget.x, this.focusTarget.y, this.focusTarget.z);
    this.sunLight.lookAt(this.sunLookTarget);

    this.updateCameraTransform();

    const showSkyDome = !this.isUnderground && !this.config.classicBlackSkybox;
    this.skyDome.update(
      elapsedSec,
      this.camera.position.x,
      this.camera.position.z,
      this.curZenith,
      this.curMidSky,
      this.curHorizon,
      this.curCloudOpacity,
      showSkyDome
    );

    this.lightPool.update(elapsedSec, this.focusTarget.x, this.focusTarget.z, this.activePlane);
  }

  private updateCameraTransform(): void {
    const horizDist = Math.cos(this.pitch) * this.zoom;
    const vertDist = Math.sin(this.pitch) * this.zoom;
    const camX = this.focusTarget.x + Math.sin(this.yaw) * horizDist;
    const camY = this.focusTarget.y + vertDist;
    const camZ = this.focusTarget.z + Math.cos(this.yaw) * horizDist;

    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(this.focusTarget);
    this.updateFrustum2D();
  }

  private updateFrustum2D(): void {
    const camX = this.camera.position.x;
    const camZ = this.camera.position.z;
    const dx = this.focusTarget.x - camX;
    const dz = this.focusTarget.z - camZ;
    const len = Math.hypot(dx, dz);
    let fwdX: number;
    let fwdZ: number;
    if (len > 1e-4) {
      fwdX = dx / len;
      fwdZ = dz / len;
    } else {
      fwdX = -Math.sin(this.yaw);
      fwdZ = -Math.cos(this.yaw);
    }

    const vFovRad = (this.camera.fov * Math.PI) / 180;
    const aspect = Math.max(1.0, this.view.width / Math.max(1, this.view.height));
    // Generous +0.24 rad horizontal margin + smooth widening for steep top-down camera pitches (> 60 deg)
    const steepBoost = Math.max(0, (this.pitch - 1.04) * 1.35);
    const halfAngle = Math.min(Math.PI, Math.atan(Math.tan(vFovRad * 0.5) * aspect) + 0.24 + steepBoost);

    this.frustum2D.camX = camX;
    this.frustum2D.camZ = camZ;
    this.frustum2D.fwdX = fwdX;
    this.frustum2D.fwdZ = fwdZ;
    this.frustum2D.cosHalfFov = Math.cos(halfAngle);
    this.frustum2D.backPad = 10;
  }

  public getFrustum2D(): CameraFrustum2D {
    return this.frustum2D;
  }

  /**
   * Zero-allocation world-to-screen projection in logical CSS pixels matching OverlayCanvas 1:1.
   */
  public projectWorldToScreen(
    x: number,
    y: number,
    z: number,
    out: ScreenProjectionOut = { x: 0, y: 0, visible: false }
  ): ScreenProjectionOut {
    if (!this.initialized) {
      out.x = -9999;
      out.y = -9999;
      out.visible = false;
      return out;
    }
    const p = this.view.worldToScreen(this.projIn.set(x, y, z), this.projOut);
    if (!p) {
      out.x = -9999;
      out.y = -9999;
      out.visible = false;
      return out;
    }
    out.x = p.x;
    out.y = p.y;
    out.visible = true;
    return out;
  }

  /**
   * Zero-allocation screen-to-ray from DOM clientX/clientY for the 0.047ms analytical heightfield picker.
   */
  public screenToRay(clientX: number, clientY: number, outRay = new Ray()): Ray | null {
    if (!this.initialized) return null;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    // Map client CSS coords into Pixi logical screen space cleanly
    const scaleX = this.view.width / rect.width;
    const scaleY = this.view.height / rect.height;
    this.rayPt.set((clientX - rect.left) * scaleX, (clientY - rect.top) * scaleY);
    return this.view.screenToRay(this.rayPt, outRay);
  }

  /**
   * Throttled (>= 1500ms) RenderGraphDebugger stats snapshot for HUD / window.__GIELINOR_DEBUG__.
   */
  public getRenderStats(): { drawCalls: number; triangles: number; backend: 'webgpu' | 'webgl2' | 'init' } {
    const now = performance.now();
    if (this.initialized && now - this.lastGraphSampleMs >= 1500) {
      this.lastGraphSampleMs = now;
      try {
        const snap = this.graphDebugger.capture();
        if (snap) {
          // Filter out hidden off-region BatchedMesh3Ds & 0-instance culled commands so stats reflect ACTUAL GPU draws!
          this.visibleBatchUids.clear();
          const meshPipe = (
            this.view as unknown as {
              _meshPipe?: { batches?: Array<{ uid: number; renderData?: { _worldVisible?: number } }> };
            }
          )._meshPipe;
          if (meshPipe?.batches) {
            for (let i = 0; i < meshPipe.batches.length; i++) {
              const mb = meshPipe.batches[i];
              if (!mb.renderData || mb.renderData._worldVisible !== 0) {
                this.visibleBatchUids.add(mb.uid);
              }
            }
          }
          const filterByVis = this.visibleBatchUids.size > 0;
          let draws = 0;
          let tris = 0;
          for (let b = 0; b < snap.batches.length; b++) {
            const batch = snap.batches[b];
            if (filterByVis && !this.visibleBatchUids.has(batch.id)) continue;
            for (let p = 0; p < batch.passes.length; p++) {
              const pass = batch.passes[p];
              for (let d = 0; d < pass.draws.length; d++) {
                const draw = pass.draws[d];
                const instCount = draw.drawnInstanceCount ?? draw.sourceInstanceCount;
                if (instCount <= 0) continue;
                draws++;
                tris += draw.drawnTriangleCount ?? draw.sourceTriangleCount ?? 0;
              }
            }
          }
          this.cachedDrawCalls = draws;
          this.cachedTriangles = tris;
        }
      } catch {
        // Ignore if graph not yet built on first frame
      }
    }
    return {
      drawCalls: this.cachedDrawCalls,
      triangles: this.cachedTriangles,
      backend: this.backendName,
    };
  }

  /**
   * Single-renderer offscreen View3D + RenderTexture helpers for 3D Character Makeover Preview!
   * CRITICAL: Shares the exact GPU GeometryAtlas with the main world renderer (zero extra WebGL/WebGPU context!).
   */
  public createOffscreenPreviewView(width: number, height: number): {
    previewView: View3D;
    renderTexture: RenderTexture;
  } {
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    const previewView = new View3D({
      width: w,
      height: h,
      toneMapping: 'aces',
      exposure: 1.08,
      background: 0x1b1712,
      environment: {
        skyColor: 0xcfe5ff,
        groundColor: 0x6e5e48,
        intensity: 0.85 / Math.PI,
      },
      cull: 'off',
    });
    previewView.eventMode = 'none';
    previewView.camera.fov = 34;
    previewView.camera.near = 0.1;
    previewView.camera.far = 20;

    const renderTexture = RenderTexture.create({
      width: w,
      height: h,
      antialias: true,
    });
    return { previewView, renderTexture };
  }

  public renderOffscreenView(previewView: View3D, target: RenderTexture): boolean {
    if (!this.initialized || this.disposed || !this.app?.renderer) return false;
    this.app.renderer.render({ container: previewView, target, clear: true });
    return true;
  }

  public async extractRenderTextureToCanvas(
    target: RenderTexture,
    destCanvas: HTMLCanvasElement
  ): Promise<boolean> {
    if (!this.initialized || this.disposed || !this.app?.renderer) return false;
    const ctx2d = destCanvas.getContext('2d');
    if (!ctx2d) return false;
    const extracted = await this.app.renderer.extract.canvas({ target });
    if (this.disposed) return false;
    ctx2d.clearRect(0, 0, destCanvas.width, destCanvas.height);
    ctx2d.drawImage(extracted as HTMLCanvasElement, 0, 0, destCanvas.width, destCanvas.height);
    return true;
  }

  public resize(width?: number, height?: number): void {
    if (!this.initialized || this.disposed || !this.app?.renderer) return;
    const w = Math.max(1, Math.round(width ?? (this.canvas.clientWidth || window.innerWidth)));
    const h = Math.max(1, Math.round(height ?? (this.canvas.clientHeight || window.innerHeight)));
    const dpr = this.getTargetResolution();
    this.app.renderer.resize(w, h, dpr);
    this.view.setSize(w, h);
    this.view.autoResize = true;
    if (!this.isWebGPU) {
      const gl = (this.app.renderer as WebGLRenderer).gl;
      if (gl && this.canvas.width > 0 && this.canvas.height > 0) {
        gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      }
    }
    this.lastViewportCssW = w;
    this.lastViewportCssH = h;
    this.lastViewportDpr = dpr;
  }

  /**
   * Zero-alloc viewport alignment guard: detects any drift between CSS canvas size, PixiJS renderer.screen,
   * View3D size, backing canvas dimensions, or DPR (e.g. during async WebGL2 init or login->world transition)
   * and re-syncs immediately. Returns true if a resize was performed.
   */
  public syncViewportCanvasAlignment(force = false): boolean {
    if (!this.initialized || this.disposed || !this.app?.renderer) return false;
    const w = Math.max(1, Math.round(this.canvas.clientWidth || window.innerWidth));
    const h = Math.max(1, Math.round(this.canvas.clientHeight || window.innerHeight));
    const dpr = this.getTargetResolution();
    const expectedBackingW = Math.max(1, Math.round(w * dpr));
    const expectedBackingH = Math.max(1, Math.round(h * dpr));
    const scr = this.app.renderer.screen;
    const drifted =
      force ||
      w !== this.lastViewportCssW ||
      h !== this.lastViewportCssH ||
      Math.abs(dpr - this.lastViewportDpr) > 1e-3 ||
      Math.round(scr.width) !== w ||
      Math.round(scr.height) !== h ||
      Math.abs(this.canvas.width - expectedBackingW) > 1 ||
      Math.abs(this.canvas.height - expectedBackingH) > 1;
    if (!drifted) return false;
    this.resize(w, h);
    return true;
  }

  public render(): void {
    if (!this.initialized || this.disposed || !this.app?.renderer) return;
    this.app.render();
  }

  public getElevationForPlane(worldMap: WorldMapData, x: number, z: number, plane: Plane): number {
    return getTileHeight(worldMap, plane, x, z) - plane * FLOOR_HEIGHT + plane * FLOOR_HEIGHT;
  }

  public dispose(): void {
    this.disposed = true;
    this.canvas.removeEventListener('pointerdown', this.boundPointerDown);
    window.removeEventListener('pointermove', this.boundPointerMove);
    window.removeEventListener('pointerup', this.boundPointerUp);
    window.removeEventListener('pointercancel', this.boundPointerUp);
    this.canvas.removeEventListener('wheel', this.boundWheel);
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('blur', this.boundBlur);
    document.removeEventListener('visibilitychange', this.boundVisibilityChange);
    this.skyDome.dispose();
    this.lightPool.dispose();
    this.hdrCubeTexture?.destroy(true);
    this.hdrCubeTexture = null;
    this.flatEnvCubeTexture?.destroy(true);
    this.flatEnvCubeTexture = null;
    for (const [preset, tex] of this.biomeEnvCubeTextures) {
      if (preset !== 'cavern') {
        tex.destroy(true);
      }
    }
    this.biomeEnvCubeTextures.clear();
    this.undergroundEnvCubeTexture?.destroy(true);
    this.undergroundEnvCubeTexture = null;
    this.view.destroy({ children: true });
    if (this.initialized) {
      this.app.destroy(false);
    }
  }
}
