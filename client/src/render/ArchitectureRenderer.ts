// PixiJS 3D (@pixi/3d) HDOS PBR Thin Tile-Edge Architecture, Multi-Plane Interior Floors,
// Hinged Swinging Multi-Part Doors/Gates + Proud Dark-Oak Door Frames, Scalloped/Thatch/Slate Roofs,
// Castle Corner Turrets, Arched Bridge Parapets, Per-Building Interior Roof Hiding & Camera-Sightline Roof Occlusion!

import { Box, Container3D, Geometry3D, Mesh3D, Quaternion, Ray, Vector3 } from '@pixi/3d';
import {
  BridgeSpanDef,
  BuildingMeta,
  BuildingRoofPart,
  BuildingTowerDef,
  CollisionFlag,
  OVERLAY_COLORS,
  ObjectDeltaEvent,
  ObjectDeltaState,
  Plane,
  TileOverlay,
  TileOverlayId,
  TileUnderlay,
  WallEdgeDef,
  WallEdgeKind,
  WorldMapData,
  getTileHeight,
  getTileIndex,
  getZoneAt,
} from '../../../shared/index.js';
import { AssetLoader, WorldModelAsset } from './AssetLoader.js';
import { HdosTextureId, HdosTextureLibrary } from './hdosTextures.js';
import { GraphicsQuality, hexToLinearTuple } from './materials.js';

const WALL_THICKNESS = 0.14;
const WALL_HEIGHT = 2.66;
const DOOR_HEIGHT = 2.08;

interface GeometryBuilder {
  positions: number[];
  normals: number[];
  uvs: number[];
  /** 4-float LINEAR RGBA per vertex */
  colors: number[];
}

function createBuilder(): GeometryBuilder {
  return { positions: [], normals: [], uvs: [], colors: [] };
}

const tmpLin: [number, number, number] = [1, 1, 1];
const tmpRay = new Ray();
const tmpRayDir = new Vector3();
const tmpPartPos = new Vector3();
const tmpPartRot = new Quaternion();
const tmpPartScl = new Vector3();

function pushBox(
  b: GeometryBuilder,
  cx: number,
  cy: number,
  cz: number,
  sx: number,
  sy: number,
  sz: number,
  rotY: number,
  hex: string,
  shadeMult = 1.0,
  uvScale = 0.48
): void {
  hexToLinearTuple(hex, tmpLin);
  const cos = Math.cos(rotY);
  const sin = Math.sin(rotY);
  const hx = sx * 0.5;
  const hy = sy * 0.5;
  const hz = sz * 0.5;

  const faces: {
    n: [number, number, number];
    verts: [[number, number, number], [number, number, number], [number, number, number], [number, number, number]];
    uvs: [[number, number], [number, number], [number, number], [number, number]];
    lift: number;
  }[] = [
    {
      n: [0, 0, 1],
      verts: [[-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]],
      uvs: [[0, 0], [sx * uvScale, 0], [sx * uvScale, sy * uvScale], [0, sy * uvScale]],
      lift: 1.0,
    },
    {
      n: [0, 0, -1],
      verts: [[hx, -hy, -hz], [-hx, -hy, -hz], [-hx, hy, -hz], [hx, hy, -hz]],
      uvs: [[0, 0], [sx * uvScale, 0], [sx * uvScale, sy * uvScale], [0, sy * uvScale]],
      lift: 0.94,
    },
    {
      n: [1, 0, 0],
      verts: [[hx, -hy, hz], [hx, -hy, -hz], [hx, hy, -hz], [hx, hy, hz]],
      uvs: [[0, 0], [sz * uvScale, 0], [sz * uvScale, sy * uvScale], [0, sy * uvScale]],
      lift: 0.97,
    },
    {
      n: [-1, 0, 0],
      verts: [[-hx, -hy, -hz], [-hx, -hy, hz], [-hx, hy, hz], [-hx, hy, -hz]],
      uvs: [[0, 0], [sz * uvScale, 0], [sz * uvScale, sy * uvScale], [0, sy * uvScale]],
      lift: 0.95,
    },
    {
      n: [0, 1, 0],
      verts: [[-hx, hy, hz], [hx, hy, hz], [hx, hy, -hz], [-hx, hy, -hz]],
      uvs: [[0, 0], [sx * uvScale, 0], [sx * uvScale, sz * uvScale], [0, sz * uvScale]],
      lift: 1.06,
    },
    {
      n: [0, -1, 0],
      verts: [[-hx, -hy, -hz], [hx, -hy, -hz], [hx, -hy, hz], [-hx, -hy, hz]],
      uvs: [[0, 0], [sx * uvScale, 0], [sx * uvScale, sz * uvScale], [0, sz * uvScale]],
      lift: 0.78,
    },
  ];

  const indices = [0, 1, 2, 0, 2, 3];

  for (let f = 0; f < faces.length; f++) {
    const face = faces[f];
    const nx = face.n[0] * cos + face.n[2] * sin;
    const ny = face.n[1];
    const nz = -face.n[0] * sin + face.n[2] * cos;

    for (let k = 0; k < 6; k++) {
      const vi = indices[k];
      const v = face.verts[vi];
      const uv = face.uvs[vi];
      const vx = v[0] * cos + v[2] * sin + cx;
      const vy = v[1] + cy;
      const vz = -v[0] * sin + v[2] * cos + cz;
      const vGrad = v[1] > 0 ? 1.03 : 0.93;
      const m = face.lift * vGrad * shadeMult;
      b.positions.push(vx, vy, vz);
      b.normals.push(nx, ny, nz);
      b.uvs.push(uv[0], uv[1]);
      b.colors.push(
        Math.min(1, tmpLin[0] * m),
        Math.min(1, tmpLin[1] * m),
        Math.min(1, tmpLin[2] * m),
        1
      );
    }
  }
}

function pushTriUV(
  b: GeometryBuilder,
  p0: [number, number, number],
  p1: [number, number, number],
  p2: [number, number, number],
  uv0: [number, number],
  uv1: [number, number],
  uv2: [number, number],
  hex: string,
  shadeMult = 1.0
): void {
  hexToLinearTuple(hex, tmpLin);
  const ux = p1[0] - p0[0];
  const uy = p1[1] - p0[1];
  const uz = p1[2] - p0[2];
  const vx = p2[0] - p0[0];
  const vy = p2[1] - p0[1];
  const vz = p2[2] - p0[2];
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz) || 1;
  nx /= len;
  ny /= len;
  nz /= len;

  const r = Math.min(1, tmpLin[0] * shadeMult);
  const g = Math.min(1, tmpLin[1] * shadeMult);
  const bl = Math.min(1, tmpLin[2] * shadeMult);

  b.positions.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
  b.normals.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
  b.uvs.push(uv0[0], uv0[1], uv1[0], uv1[1], uv2[0], uv2[1]);
  b.colors.push(r, g, bl, 1, r, g, bl, 1, r, g, bl, 1);
}

function finalizeBuilder(b: GeometryBuilder): Geometry3D | null {
  const vertCount = b.positions.length / 3;
  if (vertCount === 0) return null;
  const indices = vertCount > 65535 ? new Uint32Array(vertCount) : new Uint16Array(vertCount);
  for (let i = 0; i < vertCount; i++) indices[i] = i;
  return new Geometry3D({
    positions: new Float32Array(b.positions),
    normals: new Float32Array(b.normals),
    uvs: new Float32Array(b.uvs),
    colors: new Float32Array(b.colors),
    indices,
  });
}

function wallKindToTexId(kind: WallEdgeKind, building?: BuildingMeta): HdosTextureId {
  if (kind === 'wall_falador_white') return 'stone_white_falador';
  if (kind === 'wall_alkharid_whitewash' || kind === 'wall_sandstone') return 'stucco_desert';
  if (kind === 'wall_tudor') return 'tudor_plaster';
  if (kind === 'wall_palisade') return 'timber_palisade';
  if (kind === 'wall_log_horizontal') return 'wall_log_horizontal';
  if (kind === 'wall_black_knight') return 'wall_black_knight';
  if (kind === 'wall_hedge') return 'hedge_boxwood';
  if (kind === 'wall_gothic') return 'stone_gothic';
  if (kind === 'wall_cavern') return 'cavern_rock';
  if (kind === 'wall_fence' || kind === 'stile') return 'floor_plank';
  if (kind === 'wall_low_stone') {
    const s = building?.buildingStyle;
    if (s === 'falador_white') return 'stone_white_falador';
    if (s === 'alkharid_whitewash') return 'stucco_desert';
    if (s === 'black_knight') return 'wall_black_knight';
    return 'stone_cottage';
  }
  if (kind === 'wall_iron_bars' || kind === 'portcullis') return 'stone_gothic';

  const style = building?.buildingStyle;
  if (style === 'falador_white') return 'stone_white_falador';
  if (style === 'alkharid_whitewash') return 'stucco_desert';
  if (style === 'black_knight') return 'wall_black_knight';
  if (style === 'log_cabin') return 'wall_log_horizontal';
  if (style === 'gothic' || style === 'wilderness_ruin') return 'stone_gothic';
  if (style === 'barbarian_timber') return 'timber_palisade';
  if (style === 'tudor' && kind !== 'wall_stone') return 'tudor_plaster';
  return 'stone_castle';
}

function buildingStyleToWallTex(style?: string): HdosTextureId {
  if (style === 'falador_white') return 'stone_white_falador';
  if (style === 'alkharid_whitewash') return 'stucco_desert';
  if (style === 'black_knight') return 'wall_black_knight';
  if (style === 'log_cabin' || style === 'rimmington_log') return 'wall_log_horizontal';
  if (style === 'barbarian_timber') return 'timber_palisade';
  if (style === 'gothic' || style === 'wilderness_ruin') return 'stone_gothic';
  if (style === 'tudor') return 'tudor_plaster';
  return 'stone_castle';
}

function floorOverlayToTexId(ov: TileOverlayId): { texId: HdosTextureId; whiteTint: boolean } {
  switch (ov) {
    case TileOverlay.TIMBER_PLANK:
    case TileOverlay.DOCK_WOOD:
      return { texId: 'floor_plank', whiteTint: true };
    case TileOverlay.CHECKER_MARBLE:
      return { texId: 'floor_checker', whiteTint: true };
    case TileOverlay.RED_CARPET:
      return { texId: 'carpet_red', whiteTint: true };
    case TileOverlay.BLUE_CARPET:
      return { texId: 'carpet_blue', whiteTint: true };
    case TileOverlay.WHITE_LIMESTONE:
      return { texId: 'stone_white_falador', whiteTint: true };
    case TileOverlay.SANDSTONE_TILE:
      return { texId: 'stucco_desert', whiteTint: false };
    default:
      return { texId: 'floor_flagstone', whiteTint: true };
  }
}

function populateAssetIntoContainer(
  parent: Container3D,
  asset: WorldModelAsset,
  castShadow: boolean,
  receiveShadow: boolean
): Mesh3D[] {
  const out: Mesh3D[] = [];
  for (let i = 0; i < asset.parts.length; i++) {
    const part = asset.parts[i];
    const m = new Mesh3D({
      label: `${asset.id}_p${i}`,
      geometry: part.geometry,
      material: part.material,
      castShadow,
      receiveShadow,
    });
    part.localMatrix.decompose(tmpPartPos, tmpPartRot, tmpPartScl);
    m.position.copyFrom(tmpPartPos);
    m.quaternion.copyFrom(tmpPartRot);
    m.scale.copyFrom(tmpPartScl);
    parent.addChild(m);
    out.push(m);
  }
  return out;
}

export interface InteractiveDoorVisual {
  wall: WallEdgeDef;
  pivot: Container3D;
  leafGroup: Container3D;
  leafMeshes: Mesh3D[];
  modelId: string;
  closedYaw: number;
  openYaw: number;
  currentYaw: number;
  targetYaw: number;
  isOpen: boolean;
  worldCenter: Vector3;
}

interface BuildingLayerGroup {
  building: BuildingMeta;
  centerX: number;
  centerZ: number;
  radius: number;
  roofBounds: Box | null;
  planeGroups: [Container3D, Container3D, Container3D];
  roofGroup: Container3D;
  shadowMeshes: Mesh3D[];
  lastShadowActive: boolean;
}

interface ExteriorWallChunk {
  mesh: Mesh3D;
  plane: Plane;
  centerX: number;
  centerZ: number;
  radius: number;
}

interface TollArchVisual {
  container: Container3D;
  meshes: Mesh3D[];
  plane: Plane;
}

export class ArchitectureRenderer {
  public readonly group = new Container3D({ label: 'HDOS_Architecture' });
  private readonly worldMap: WorldMapData;
  private readonly assets: AssetLoader;
  private readonly textures: HdosTextureLibrary;

  private readonly buildings = new Map<number, BuildingLayerGroup>();
  private readonly exteriorPlaneGroups: [Container3D, Container3D, Container3D];
  private readonly exteriorWallChunks: ExteriorWallChunk[] = [];
  private readonly doorsById = new Map<number, InteractiveDoorVisual>();
  private readonly doorsByCell = new Map<number, InteractiveDoorVisual[]>();
  private readonly doorsByEdgeKey = new Map<string, InteractiveDoorVisual>();
  private readonly tollArches: TollArchVisual[] = [];
  private readonly allPbrMeshes: { mesh: Mesh3D; texId: HdosTextureId; doubleSided: boolean }[] = [];

  private activePlane: Plane = 0;
  private activeBuildingId = 0;
  private hideAllRoofs = false;
  private graphicsQuality: GraphicsQuality = 'hdos_ultra';
  private unsubAssets: (() => void) | null = null;

  constructor(worldMap: WorldMapData, assets: AssetLoader, textures: HdosTextureLibrary) {
    this.worldMap = worldMap;
    this.assets = assets;
    this.textures = textures;

    this.exteriorPlaneGroups = [
      new Container3D({ label: 'ExtWalls_P0' }),
      new Container3D({ label: 'ExtWalls_P1' }),
      new Container3D({ label: 'ExtWalls_P2' }),
    ];
    this.group.addChild(this.exteriorPlaneGroups[0], this.exteriorPlaneGroups[1], this.exteriorPlaneGroups[2]);

    this.initBuildingGroups();
    this.buildUpperInteriorFloors();
    this.buildAllWallsAndDoors();
    this.buildCastleTowersAndBridgeParapets();
    this.buildAllRoofs();

    this.unsubAssets = this.assets.onWorldModelLoaded((modelId, asset) => {
      this.onWorldModelLoaded(modelId, asset);
    });

    this.updateVisibility(0, 0, false);
  }

  public setGraphicsQuality(q: GraphicsQuality): void {
    if (this.graphicsQuality === q) return;
    this.graphicsQuality = q;
    const isClassic = q === 'classic_2007';
    for (let i = 0; i < this.allPbrMeshes.length; i++) {
      const entry = this.allPbrMeshes[i];
      entry.mesh.material = isClassic
        ? this.textures.getClassicMatteMaterial(entry.doubleSided)
        : this.textures.getPbrMaterial(entry.texId, { vertexColors: true, doubleSided: entry.doubleSided });
      // Reset castShadow to false; update() enables SHADOW pass ONLY for nearby architecture <= 42m!
      entry.mesh.castShadow = false;
      entry.mesh.receiveShadow = !isClassic;
    }
    for (const door of this.doorsById.values()) {
      for (let i = 0; i < door.leafMeshes.length; i++) {
        door.leafMeshes[i].castShadow = false;
        door.leafMeshes[i].receiveShadow = !isClassic;
      }
    }
    for (const layer of this.buildings.values()) {
      layer.lastShadowActive = false;
    }
  }

  private registerMesh(mesh: Mesh3D, texId: HdosTextureId, doubleSided = false): void {
    const isClassic = this.graphicsQuality === 'classic_2007';
    // Keep distant buildings/walls out of the SHADOW pass until update() brings them within 42m!
    mesh.castShadow = false;
    mesh.receiveShadow = !isClassic;
    this.allPbrMeshes.push({ mesh, texId, doubleSided });
  }

  private initBuildingGroups(): void {
    for (const meta of this.worldMap.buildings) {
      const planeGroups: [Container3D, Container3D, Container3D] = [
        new Container3D({ label: `Bldg_${meta.id}_P0` }),
        new Container3D({ label: `Bldg_${meta.id}_P1` }),
        new Container3D({ label: `Bldg_${meta.id}_P2` }),
      ];
      const roofGroup = new Container3D({ label: `Bldg_${meta.id}_Roof` });
      this.group.addChild(planeGroups[0], planeGroups[1], planeGroups[2], roofGroup);

      const cx = (meta.minX + meta.maxX + 1) * 0.5;
      const cz = (meta.minZ + meta.maxZ + 1) * 0.5;
      const rad = Math.hypot((meta.maxX - meta.minX + 1) * 0.5, (meta.maxZ - meta.minZ + 1) * 0.5);
      this.buildings.set(meta.id, {
        building: meta,
        centerX: cx,
        centerZ: cz,
        radius: rad,
        roofBounds: null,
        planeGroups,
        roofGroup,
        shadowMeshes: [],
        lastShadowActive: false,
      });
    }
  }

  private buildUpperInteriorFloors(): void {
    for (const [bId, layer] of this.buildings) {
      const meta = layer.building;
      const bCenterZone = getZoneAt(
        Math.floor((meta.minX + meta.maxX) * 0.5),
        Math.floor((meta.minZ + meta.maxZ) * 0.5)
      );
      const isDarkFortress =
        meta.buildingStyle === 'black_knight' ||
        meta.buildingStyle === 'wilderness_ruin' ||
        bCenterZone.biome === 'wilderness';
      const isGothicDark = meta.buildingStyle === 'gothic';
      for (let p = 1 as Plane; p <= meta.maxPlane; p = (p + 1) as Plane) {
        const byTex = new Map<HdosTextureId, GeometryBuilder>();
        const getB = (tid: HdosTextureId) => {
          let b = byTex.get(tid);
          if (!b) {
            b = createBuilder();
            byTex.set(tid, b);
          }
          return b;
        };

        for (let z = meta.minZ; z <= meta.maxZ; z++) {
          for (let x = meta.minX; x <= meta.maxX; x++) {
            const idx = getTileIndex(p, x, z);
            if (this.worldMap.buildingIds[idx] !== bId) continue;
            const ov = this.worldMap.overlays[idx] as TileOverlayId;
            const { texId, whiteTint } = floorOverlayToTexId(ov);
            let hex = whiteTint ? '#FFFFFF' : OVERLAY_COLORS[ov] ?? '#8A8B86';
            // Dark fortresses & Wilderness castles use weathered charcoal stone upper decks instead of stark snow-white! (#748/#750/#752)
            if (texId === 'floor_flagstone') {
              if (isDarkFortress) {
                hex = '#4A4D56';
              } else if (isGothicDark) {
                hex = '#6E727C';
              }
            }
            const topY = getTileHeight(this.worldMap, p, x + 0.5, z + 0.5);
            const slabThick = 0.14;
            const jitter = 1 + (((x * 31 + z * 17) & 7) - 3.5) * 0.008;
            pushBox(
              getB(texId),
              x + 0.5,
              topY - slabThick * 0.5,
              z + 0.5,
              1.0,
              slabThick,
              1.0,
              0,
              hex,
              jitter,
              0.5
            );
          }
        }

        for (const [texId, builder] of byTex) {
          const geo = finalizeBuilder(builder);
          if (!geo) continue;
          const mat = this.textures.getPbrMaterial(texId, { vertexColors: true, doubleSided: false });
          const mesh = new Mesh3D({
            label: `Bldg_${bId}_Floor_P${p}_${texId}`,
            geometry: geo,
            material: mat,
          });
          this.registerMesh(mesh, texId, false);
          layer.planeGroups[p].addChild(mesh);
        }
      }
    }
  }

  private getWallTransform(wall: WallEdgeDef): {
    cx: number;
    cz: number;
    hingeX: number;
    hingeZ: number;
    rotY: number;
    baseY: number;
    spanLen: number;
  } {
    const x = wall.x;
    const z = wall.z;
    const edge = wall.edge as string;
    let cx = x + 0.5;
    let cz = z + 0.5;
    let hingeX = x;
    let hingeZ = z;
    let rotY = 0;
    let spanLen = 1.0;

    if (edge === 'N') {
      cx = x + 0.5;
      cz = z;
      hingeX = x + 0.04;
      hingeZ = z;
      rotY = 0;
    } else if (edge === 'S') {
      cx = x + 0.5;
      cz = z + 1;
      hingeX = x + 0.04;
      hingeZ = z + 1;
      rotY = 0;
    } else if (edge === 'W') {
      cx = x;
      cz = z + 0.5;
      hingeX = x;
      hingeZ = z + 0.04;
      rotY = -Math.PI * 0.5;
    } else if (edge === 'NW_DIAG') {
      // 45-degree chamfer wall from SW corner (x, z+1) to NE corner (x+1, z) for octagonal towers!
      cx = x + 0.5;
      cz = z + 0.5;
      hingeX = x;
      hingeZ = z + 1;
      rotY = Math.PI * 0.25;
      spanLen = Math.SQRT2;
    } else if (edge === 'NE_DIAG') {
      // 45-degree chamfer wall from NW corner (x, z) to SE corner (x+1, z+1) for octagonal towers!
      cx = x + 0.5;
      cz = z + 0.5;
      hingeX = x;
      hingeZ = z;
      rotY = -Math.PI * 0.25;
      spanLen = Math.SQRT2;
    } else {
      cx = x + 1;
      cz = z + 0.5;
      hingeX = x + 1;
      hingeZ = z + 0.04;
      rotY = -Math.PI * 0.5;
    }

    const baseY = getTileHeight(this.worldMap, wall.plane, cx, cz);
    return { cx, cz, hingeX, hingeZ, rotY, baseY, spanLen };
  }

  private computeWallSkirtDepth(
    wall: WallEdgeDef,
    cx: number,
    cz: number,
    baseY: number,
    rotY: number,
    spanLen: number
  ): number {
    if (wall.plane !== 0) return 0;
    const halfSpan = spanLen * 0.5;
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    const p1x = cx - halfSpan * cos;
    const p1z = cz + halfSpan * sin;
    const p2x = cx + halfSpan * cos;
    const p2z = cz - halfSpan * sin;
    const perpX = sin * 0.65;
    const perpZ = cos * 0.65;
    let minY = baseY;
    const h0 = getTileHeight(this.worldMap, 0, p1x, p1z);
    if (h0 < minY) minY = h0;
    const h1 = getTileHeight(this.worldMap, 0, p2x, p2z);
    if (h1 < minY) minY = h1;
    const h2 = getTileHeight(this.worldMap, 0, cx + perpX, cz + perpZ);
    if (h2 < minY) minY = h2;
    const h3 = getTileHeight(this.worldMap, 0, cx - perpX, cz - perpZ);
    if (h3 < minY) minY = h3;
    const h4 = getTileHeight(this.worldMap, 0, p1x + perpX, p1z + perpZ);
    if (h4 < minY) minY = h4;
    const h5 = getTileHeight(this.worldMap, 0, p1x - perpX, p1z - perpZ);
    if (h5 < minY) minY = h5;
    const h6 = getTileHeight(this.worldMap, 0, p2x + perpX, p2z + perpZ);
    if (h6 < minY) minY = h6;
    const h7 = getTileHeight(this.worldMap, 0, p2x - perpX, p2z - perpZ);
    if (h7 < minY) minY = h7;
    const minEmbed = wall.buildingId > 0 ? 0.38 : 0.22;
    return Math.min(2.8, Math.max(minEmbed, Math.max(0, baseY - minY) + 0.48));
  }

  private computeRingSkirtDepth(cx: number, cz: number, baseY: number, sampleRadius: number, minEmbed = 0.55): number {
    let minY = baseY;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const h = getTileHeight(this.worldMap, 0, cx + Math.cos(a) * sampleRadius, cz + Math.sin(a) * sampleRadius);
      if (h < minY) minY = h;
    }
    return Math.min(3.6, Math.max(minEmbed, Math.max(0, baseY - minY) + 0.65));
  }

  private emitStaticWallSegment(
    getBucket: (texId: HdosTextureId) => GeometryBuilder,
    wall: WallEdgeDef,
    cx: number,
    baseY: number,
    cz: number,
    rotY: number,
    spanLen = 1.0
  ): void {
    const skirt = this.computeWallSkirtDepth(wall, cx, cz, baseY, rotY, spanLen);
    let kind: WallEdgeKind = wall.kind;
    const bldg = wall.buildingId > 0 ? this.buildings.get(wall.buildingId)?.building : undefined;
    // Exterior-only glowing windows (#591 P1-2): never emit outdoor glowing windows on interior room dividing walls!
    if (kind === 'wall_window' || kind === 'wall_stained_window') {
      const size = this.worldMap.size;
      const bIds = this.worldMap.buildingIds;
      const ax = Math.max(0, Math.min(size - 1, wall.x));
      const az = Math.max(0, Math.min(size - 1, wall.z));
      let bx = ax;
      let bz = az;
      if (wall.edge === 'N') bz = Math.max(0, az - 1);
      else if (wall.edge === 'S') bz = Math.min(size - 1, az + 1);
      else if (wall.edge === 'W') bx = Math.max(0, ax - 1);
      else if (wall.edge === 'E') bx = Math.min(size - 1, ax + 1);
      const bA = bIds[getTileIndex(wall.plane, ax, az)];
      const bB = bIds[getTileIndex(wall.plane, bx, bz)];
      const overhangsInterior = wall.plane > 0 && bA > 0 && bB === 0 && bIds[getTileIndex(0, bx, bz)] > 0;
      if ((bA > 0 && bB > 0) || overhangsInterior) {
        const s = bldg?.buildingStyle;
        kind =
          s === 'falador_white'
            ? 'wall_falador_white'
            : s === 'alkharid_whitewash'
              ? 'wall_alkharid_whitewash'
              : s === 'black_knight'
                ? 'wall_black_knight'
                : s === 'gothic' || s === 'wilderness_ruin'
                  ? 'wall_gothic'
                  : s === 'tudor'
                    ? 'wall_tudor'
                    : s === 'log_cabin'
                      ? 'wall_log_horizontal'
                      : 'wall_stone';
      }
    }
    const shade = 0.96 + (((wall.x * 13 + wall.z * 29) & 7) / 7) * 0.07;
    const mainTex = wallKindToTexId(kind, bldg);

    if (
      kind === 'wall_stone' ||
      kind === 'wall_castle' ||
      kind === 'wall_falador_white' ||
      kind === 'wall_alkharid_whitewash' ||
      kind === 'wall_sandstone' ||
      kind === 'wall_gothic' ||
      kind === 'wall_black_knight' ||
      kind === 'wall_cavern' ||
      kind === 'wall_palisade' ||
      kind === 'wall_log_horizontal'
    ) {
      const b = getBucket(mainTex);
      const tint = kind === 'wall_sandstone' ? '#EADBB6' : '#FFFFFF';
      const plinthTint =
        kind === 'wall_falador_white'
          ? '#ECE6D6'
          : kind === 'wall_black_knight'
            ? '#464A52'
            : kind === 'wall_cavern'
              ? '#8C8882'
              : '#C8C5BC';
      if (skirt > 0) {
        // Solid Plane-0 masonry foundation skirt anchors hillside/terraced walls deeply into sloped earth! (#716)
        pushBox(b, cx, baseY - skirt * 0.5 + 0.02, cz, spanLen + 0.04, skirt + 0.04, WALL_THICKNESS + 0.075, rotY, plinthTint, shade * 0.88, 0.5);
      }
      pushBox(b, cx, baseY + 0.2, cz, spanLen + 0.02, 0.4, WALL_THICKNESS + 0.045, rotY, plinthTint, shade, 0.5);
      pushBox(b, cx, baseY + 1.48, cz, spanLen, WALL_HEIGHT - 0.5, WALL_THICKNESS, rotY, tint, shade, 0.5);
      pushBox(b, cx, baseY + WALL_HEIGHT - 0.06, cz, spanLen + 0.03, 0.14, WALL_THICKNESS + 0.055, rotY, plinthTint, shade * 1.04, 0.5);
      // Architectural rhythmic stone pilasters/buttresses every 3 tiles along exterior stone/castle/fortress runs!
      if (
        (kind === 'wall_stone' ||
          kind === 'wall_castle' ||
          kind === 'wall_falador_white' ||
          kind === 'wall_gothic' ||
          kind === 'wall_black_knight') &&
        ((wall.x + wall.z) % 3 === 0)
      ) {
        pushBox(b, cx, baseY + (WALL_HEIGHT - skirt) * 0.5, cz, 0.22, WALL_HEIGHT + skirt + 0.02, WALL_THICKNESS + 0.09, rotY, plinthTint, shade * 0.96, 0.48);
      }
      return;
    }

    if (kind === 'wall_tudor') {
      const stoneB = getBucket('stone_cottage');
      const tudorB = getBucket('tudor_plaster');
      const woodB = getBucket('floor_plank');
      const cos = Math.cos(rotY);
      const sin = Math.sin(rotY);
      // Stone foundation plinth (+ subterranean cellar underpinning on slopes!) + cream wattle-and-daub plaster body
      const plinthH = 0.58 + skirt;
      pushBox(stoneB, cx, baseY + 0.58 - plinthH * 0.5, cz, spanLen + 0.03, plinthH, WALL_THICKNESS + 0.055, rotY, '#FFFFFF', shade * (skirt > 0.45 ? 0.94 : 1.0), 0.55);
      pushBox(tudorB, cx, baseY + 1.62, cz, spanLen, WALL_HEIGHT - 0.58, WALL_THICKNESS, rotY, '#FFFFFF', shade, 0.52);
      // 3D half-timber oak beams (sill, mid-rail, top eave beam & twin vertical studs projecting proud!)
      const beamT = WALL_THICKNESS + 0.055;
      pushBox(woodB, cx, baseY + 0.61, cz, spanLen + 0.02, 0.09, beamT, rotY, '#5A3E24', shade, 0.6);
      pushBox(woodB, cx, baseY + 1.62, cz, spanLen + 0.02, 0.08, beamT, rotY, '#5A3E24', shade, 0.6);
      pushBox(woodB, cx, baseY + WALL_HEIGHT - 0.07, cz, spanLen + 0.03, 0.12, beamT + 0.02, rotY, '#4F351E', shade, 0.6);
      const halfS = spanLen * 0.45;
      pushBox(woodB, cx - halfS * cos, baseY + 1.64, cz + halfS * sin, 0.1, WALL_HEIGHT - 0.58, beamT, rotY, '#5A3E24', shade, 0.6);
      pushBox(woodB, cx + halfS * cos, baseY + 1.64, cz - halfS * sin, 0.1, WALL_HEIGHT - 0.58, beamT, rotY, '#5A3E24', shade, 0.6);
      return;
    }

    if (kind === 'wall_archway') {
      // Iconic open stone/stucco archway (single-tile or merged 2..5-tile grand open archways with outer piers only!)
      const wallB = getBucket(mainTex);
      const cos = Math.cos(rotY);
      const sin = Math.sin(rotY);
      const halfSpan = spanLen * 0.5;
      const isWide = spanLen >= 1.9;
      const pierW = spanLen >= 4.5 ? 0.3 : spanLen >= 2.9 ? 0.26 : isWide ? 0.24 : Math.min(0.22, spanLen * 0.2);
      const archTint = mainTex === 'stucco_desert' ? '#FAF4E6' : '#FFFFFF';
      const trimTint = mainTex === 'stucco_desert' ? '#EFE5CE' : '#DDD9CE';
      // Twin outer piers ONLY (anchored cleanly into sloped ground while keeping entire interior span wide open!)
      const pierH = WALL_HEIGHT + skirt;
      const pierCY = baseY + WALL_HEIGHT - pierH * 0.5;
      const pierOff = halfSpan - pierW * 0.5;
      pushBox(wallB, cx - pierOff * cos, pierCY, cz + pierOff * sin, pierW, pierH, WALL_THICKNESS + 0.07, rotY, archTint, shade, 0.5);
      pushBox(wallB, cx + pierOff * cos, pierCY, cz - pierOff * sin, pierW, pierH, WALL_THICKNESS + 0.07, rotY, archTint, shade, 0.5);
      // Continuous overhead stone lintel + subtle cornice cap (spacious 2.22m clearance on wide 2..5-tile portals!)
      const archClearH = isWide ? 2.22 : DOOR_HEIGHT;
      const lintelH = WALL_HEIGHT - archClearH;
      pushBox(wallB, cx, baseY + archClearH + lintelH * 0.5, cz, spanLen + 0.03, lintelH, WALL_THICKNESS + 0.05, rotY, archTint, shade * 1.03, 0.5);
      pushBox(wallB, cx, baseY + WALL_HEIGHT - 0.05, cz, spanLen + 0.06, 0.12, WALL_THICKNESS + 0.09, rotY, trimTint, shade * 1.05, 0.5);
      // Stepped corner haunch spandrels tucked high in the upper corners (>= 1.88m clear above floor!)
      const haunchW = isWide ? Math.min(0.32, (spanLen - pierW * 2) * 0.14) : 0.18;
      const haunchOff = halfSpan - pierW - haunchW * 0.5;
      pushBox(wallB, cx - haunchOff * cos, baseY + archClearH - 0.11, cz + haunchOff * sin, haunchW, 0.22, WALL_THICKNESS + 0.03, rotY, archTint, shade * 0.96, 0.5);
      pushBox(wallB, cx + haunchOff * cos, baseY + archClearH - 0.11, cz - haunchOff * sin, haunchW, 0.22, WALL_THICKNESS + 0.03, rotY, archTint, shade * 0.96, 0.5);
      if (isWide) {
        // Subtle second arch corbel step + pier base plinths & capitals for grand 2..5-tile portals
        const corbelW = haunchW * 0.58;
        const corbelOff = halfSpan - pierW - corbelW * 0.5;
        pushBox(wallB, cx - corbelOff * cos, baseY + archClearH - 0.27, cz + corbelOff * sin, corbelW, 0.14, WALL_THICKNESS + 0.02, rotY, trimTint, shade * 0.94, 0.5);
        pushBox(wallB, cx + corbelOff * cos, baseY + archClearH - 0.27, cz - corbelOff * sin, corbelW, 0.14, WALL_THICKNESS + 0.02, rotY, trimTint, shade * 0.94, 0.5);
        pushBox(wallB, cx - pierOff * cos, baseY + 0.16, cz + pierOff * sin, pierW + 0.05, 0.32, WALL_THICKNESS + 0.11, rotY, trimTint, shade * 0.95, 0.5);
        pushBox(wallB, cx + pierOff * cos, baseY + 0.16, cz - pierOff * sin, pierW + 0.05, 0.32, WALL_THICKNESS + 0.11, rotY, trimTint, shade * 0.95, 0.5);
        pushBox(wallB, cx - pierOff * cos, baseY + archClearH - 0.02, cz + pierOff * sin, pierW + 0.06, 0.12, WALL_THICKNESS + 0.12, rotY, trimTint, shade * 1.04, 0.5);
        pushBox(wallB, cx + pierOff * cos, baseY + archClearH - 0.02, cz - pierOff * sin, pierW + 0.06, 0.12, WALL_THICKNESS + 0.12, rotY, trimTint, shade * 1.04, 0.5);
      }
      return;
    }

    if (kind === 'wall_hedge') {
      // Lush trimmed boxwood hedge (Falador Park, Varrock Palace Garden, Lumbridge Gardens!)
      const b = getBucket('hedge_boxwood');
      const hedgeSkirt = Math.min(skirt, 1.6);
      const bodyH = 1.24 + hedgeSkirt;
      pushBox(b, cx, baseY + 1.24 - bodyH * 0.5, cz, spanLen + 0.04, bodyH, 0.44, rotY, '#FFFFFF', shade, 0.72);
      pushBox(b, cx, baseY + 1.32, cz, spanLen + 0.02, 0.18, 0.34, rotY, '#E8F4D8', shade * 1.04, 0.72);
      return;
    }

    if (kind === 'wall_low_stone') {
      // Authentic waist-high graveyard / roadside / farm drystone wall; blackened weathered charcoal in Wilderness ruins (#688)!
      const isWildyRuin =
        wall.buildingId === 0 && getZoneAt(wall.x, wall.z).biome === 'wilderness';
      const b = getBucket(isWildyRuin ? 'stone_gothic' : mainTex);
      const wallTint = isWildyRuin ? '#58565E' : '#FFFFFF';
      const capTint = isWildyRuin ? '#48464E' : '#E4E0D4';
      const bodyH = 0.96 + skirt;
      pushBox(b, cx, baseY + 0.96 - bodyH * 0.5, cz, spanLen + 0.02, bodyH, 0.26, rotY, wallTint, shade, 0.58);
      pushBox(b, cx, baseY + 1.01, cz, spanLen + 0.04, 0.12, 0.31, rotY, capTint, shade * 1.04, 0.58);
      return;
    }

    if (kind === 'stile') {
      // Authentic climbable OSRS wooden farm stile (cross-bar + step plank!)
      const b = getBucket('floor_plank');
      const cos = Math.cos(rotY);
      const sin = Math.sin(rotY);
      const postH = 1.1 + skirt;
      const postCY = baseY + 1.1 - postH * 0.5;
      pushBox(b, cx - 0.44 * cos, postCY, cz + 0.44 * sin, 0.11, postH, 0.11, rotY, '#C6A072', shade, 0.6);
      pushBox(b, cx + 0.44 * cos, postCY, cz - 0.44 * sin, 0.11, postH, 0.11, rotY, '#C6A072', shade, 0.6);
      pushBox(b, cx, baseY + 0.82, cz, spanLen, 0.11, 0.08, rotY, '#E2BE8C', shade, 0.6);
      pushBox(b, cx, baseY + 0.46, cz, spanLen, 0.1, 0.08, rotY, '#D6B07E', shade, 0.6);
      // Perpendicular climb step plank jutting across both sides of the fence
      pushBox(b, cx, baseY + 0.48, cz, 0.26, 0.08, 0.72, rotY, '#E8C696', shade * 1.04, 0.6);
      return;
    }

    if (kind === 'wall_window' || kind === 'wall_stained_window') {
      // Evil fortresses & Wilderness ruins NEVER have cozy glowing yellow cottage windows — use dark stone arrow-slits! (#688/#690)
      const isEvilFortress =
        kind === 'wall_window' &&
        (bldg?.buildingStyle === 'black_knight' ||
          bldg?.buildingStyle === 'wilderness_ruin' ||
          getZoneAt(wall.x, wall.z).biome === 'wilderness');
      if (isEvilFortress) {
        const wallB = getBucket(mainTex);
        const slitB = getBucket('stone_gothic');
        const cos = Math.cos(rotY);
        const sin = Math.sin(rotY);
        const plinthTint = bldg?.buildingStyle === 'black_knight' ? '#464A52' : '#5A5860';
        if (skirt > 0) {
          pushBox(wallB, cx, baseY - skirt * 0.5 + 0.02, cz, spanLen + 0.04, skirt + 0.04, WALL_THICKNESS + 0.075, rotY, plinthTint, shade * 0.88, 0.5);
        }
        pushBox(wallB, cx, baseY + 0.2, cz, spanLen + 0.02, 0.4, WALL_THICKNESS + 0.045, rotY, plinthTint, shade, 0.5);
        pushBox(wallB, cx, baseY + 0.72, cz, spanLen, 0.64, WALL_THICKNESS, rotY, '#FFFFFF', shade, 0.5);
        pushBox(wallB, cx, baseY + 2.27, cz, spanLen, WALL_HEIGHT - 1.88, WALL_THICKNESS, rotY, '#FFFFFF', shade, 0.5);
        const slitW = 0.13;
        const sideW = Math.max(0.32, (spanLen - slitW) * 0.5);
        const sideOff = slitW * 0.5 + sideW * 0.5;
        pushBox(wallB, cx - sideOff * cos, baseY + 1.46, cz + sideOff * sin, sideW, 0.84, WALL_THICKNESS, rotY, '#FFFFFF', shade, 0.5);
        pushBox(wallB, cx + sideOff * cos, baseY + 1.46, cz - sideOff * sin, sideW, 0.84, WALL_THICKNESS, rotY, '#FFFFFF', shade, 0.5);
        // Dark recessed gothic arrow-slit backing (ZERO cozy yellow cottage glow!)
        pushBox(slitB, cx, baseY + 1.46, cz, slitW + 0.02, 0.84, 0.04, rotY, '#141218', 0.9, 0.5);
        pushBox(wallB, cx, baseY + WALL_HEIGHT - 0.06, cz, spanLen + 0.03, 0.14, WALL_THICKNESS + 0.055, rotY, plinthTint, shade * 1.04, 0.5);
        return;
      }

      const wallB = getBucket(mainTex);
      const trimB = getBucket('floor_plank');
      const glassB = getBucket('floor_checker');
      const cos = Math.cos(rotY);
      const sin = Math.sin(rotY);

      if (skirt > 0) {
        const skirtTex: HdosTextureId = bldg?.buildingStyle === 'tudor' ? 'stone_cottage' : mainTex;
        pushBox(getBucket(skirtTex), cx, baseY - skirt * 0.5 + 0.02, cz, spanLen + 0.03, skirt + 0.04, WALL_THICKNESS + 0.065, rotY, '#C8C5BC', shade * 0.9, 0.5);
      }
      pushBox(wallB, cx, baseY + 0.51, cz, spanLen, 1.02, WALL_THICKNESS, rotY, '#FFFFFF', shade, 0.5);
      pushBox(wallB, cx, baseY + 2.29, cz, spanLen, WALL_HEIGHT - 1.92, WALL_THICKNESS, rotY, '#FFFFFF', shade, 0.5);
      const sideW = Math.max(0.24, (spanLen - 0.52) * 0.5);
      const sideOff = 0.26 + sideW * 0.5;
      pushBox(wallB, cx - sideOff * cos, baseY + 1.47, cz + sideOff * sin, sideW, 0.9, WALL_THICKNESS, rotY, '#FFFFFF', shade, 0.5);
      pushBox(wallB, cx + sideOff * cos, baseY + 1.47, cz - sideOff * sin, sideW, 0.9, WALL_THICKNESS, rotY, '#FFFFFF', shade, 0.5);
      // Projecting carved stone sill + upper stone lintel + deep dark-wood recessed casing!
      pushBox(wallB, cx, baseY + 1.0, cz, 0.7, 0.1, WALL_THICKNESS + 0.09, rotY, '#DDD8CC', shade * 1.04, 0.5);
      pushBox(wallB, cx, baseY + 1.95, cz, 0.7, 0.1, WALL_THICKNESS + 0.08, rotY, '#D2CDC0', shade * 0.98, 0.5);
      pushBox(trimB, cx - 0.27 * cos, baseY + 1.47, cz + 0.27 * sin, 0.06, 0.9, WALL_THICKNESS + 0.05, rotY, '#523820', 1.0, 0.5);
      pushBox(trimB, cx + 0.27 * cos, baseY + 1.47, cz - 0.27 * sin, 0.06, 0.9, WALL_THICKNESS + 0.05, rotY, '#523820', 1.0, 0.5);

      if (kind === 'wall_stained_window') {
        pushBox(glassB, cx - 0.13 * cos, baseY + 1.28, cz + 0.13 * sin, 0.24, 0.42, 0.04, rotY, '#E84242', 1.38, 0.2);
        pushBox(glassB, cx + 0.13 * cos, baseY + 1.28, cz - 0.13 * sin, 0.24, 0.42, 0.04, rotY, '#3B7CF0', 1.38, 0.2);
        pushBox(glassB, cx, baseY + 1.68, cz, 0.48, 0.4, 0.04, rotY, '#FFCF48', 1.42, 0.2);
        pushBox(trimB, cx, baseY + 1.47, cz, 0.04, 0.88, 0.07, rotY, '#2C2824', 1.0, 0.5);
        pushBox(trimB, cx, baseY + 1.48, cz, 0.52, 0.04, 0.07, rotY, '#2C2824', 1.0, 0.5);
      } else {
        // Warm candlelit golden-amber backlit glass pane so cottages, taverns & castles feel alive!
        pushBox(glassB, cx, baseY + 1.47, cz, 0.52, 0.86, 0.04, rotY, '#F5CA6E', 1.38, 0.2);
        pushBox(trimB, cx, baseY + 1.47, cz, 0.05, 0.88, 0.08, rotY, '#4F351E', 1.0, 0.5);
        pushBox(trimB, cx, baseY + 1.47, cz, 0.54, 0.05, 0.08, rotY, '#4F351E', 1.0, 0.5);
      }
      return;
    }

    if (kind === 'wall_fence') {
      const b = getBucket('floor_plank');
      const cos = Math.cos(rotY);
      const sin = Math.sin(rotY);
      const postH = 1.04 + skirt;
      const postCY = baseY + 1.04 - postH * 0.5;
      pushBox(b, cx - 0.42 * cos, postCY, cz + 0.42 * sin, 0.1, postH, 0.1, rotY, '#D8BA92', shade, 0.6);
      pushBox(b, cx + 0.42 * cos, postCY, cz - 0.42 * sin, 0.1, postH, 0.1, rotY, '#D8BA92', shade, 0.6);
      pushBox(b, cx, baseY + 0.36, cz, 1.02, 0.1, 0.06, rotY, '#F0D4AA', shade, 0.6);
      pushBox(b, cx, baseY + 0.78, cz, 1.02, 0.1, 0.06, rotY, '#F0D4AA', shade, 0.6);
      return;
    }

    if (kind === 'wall_iron_bars' || kind === 'portcullis') {
      const b = getBucket('stone_gothic');
      const h = kind === 'portcullis' ? 2.55 : 1.75;
      const cos = Math.cos(rotY);
      const sin = Math.sin(rotY);
      if (skirt > 0) {
        pushBox(b, cx, baseY - skirt * 0.5 + 0.06, cz, 1.04, skirt + 0.12, 0.18, rotY, '#42464E', 0.92, 0.5);
      }
      pushBox(b, cx, baseY + 0.12, cz, 1.02, 0.08, 0.08, rotY, '#4A4E56', 1.0, 0.5);
      pushBox(b, cx, baseY + h - 0.06, cz, 1.02, 0.1, 0.08, rotY, '#4A4E56', 1.0, 0.5);
      for (const offset of [-0.4, -0.2, 0, 0.2, 0.4]) {
        pushBox(b, cx + offset * cos, baseY + h * 0.5, cz - offset * sin, 0.055, h, 0.055, rotY, '#666C76', 1.0, 0.5);
      }
      return;
    }

    if (kind === 'wall_battlement') {
      const b = getBucket(mainTex);
      const cos = Math.cos(rotY);
      const sin = Math.sin(rotY);
      const bodyH = 0.98 + skirt;
      pushBox(b, cx, baseY + 0.98 - bodyH * 0.5, cz, 1.02, bodyH, WALL_THICKNESS + 0.08, rotY, '#FFFFFF', shade, 0.5);
      // Embed merlon 4cm into top of parapet curb so zero seam ever opens!
      pushBox(b, cx - 0.24 * cos, baseY + 1.2, cz + 0.24 * sin, 0.48, 0.52, WALL_THICKNESS + 0.1, rotY, '#FFFFFF', shade * 1.04, 0.5);
      return;
    }

    if (kind === 'door_wood') {
      const wallB = getBucket(mainTex);
      const jambB = getBucket('floor_plank');
      const cos = Math.cos(rotY);
      const sin = Math.sin(rotY);
      if (skirt > 0) {
        // Solid stone threshold foundation beneath elevated hillside doorways (zero floating door gaps!)
        pushBox(wallB, cx, baseY - skirt * 0.5 + 0.01, cz, 1.04, skirt + 0.02, WALL_THICKNESS + 0.14, rotY, '#C4C0B6', shade * 0.9, 0.5);
      }
      pushBox(wallB, cx, baseY + DOOR_HEIGHT + (WALL_HEIGHT - DOOR_HEIGHT) * 0.5, cz, 1.02, WALL_HEIGHT - DOOR_HEIGHT, WALL_THICKNESS + 0.01, rotY, '#FFFFFF', shade, 0.5);
      // Proud dark-oak door frame jambs + lintel so closed Tudor & stone doors read crisply!
      const jambH = DOOR_HEIGHT + skirt;
      const jambCY = baseY + DOOR_HEIGHT - jambH * 0.5;
      pushBox(jambB, cx - 0.46 * cos, jambCY, cz + 0.46 * sin, 0.11, jambH, WALL_THICKNESS + 0.08, rotY, '#6B4828', 0.96, 0.6);
      pushBox(jambB, cx + 0.46 * cos, jambCY, cz - 0.46 * sin, 0.11, jambH, WALL_THICKNESS + 0.08, rotY, '#6B4828', 0.96, 0.6);
      pushBox(jambB, cx, baseY + DOOR_HEIGHT + 0.04, cz, 1.02, 0.1, WALL_THICKNESS + 0.09, rotY, '#6B4828', 0.94, 0.6);
    }
  }

  private buildAllWallsAndDoors(): void {
    const buckets = new Map<
      string,
      { buildingId: number; plane: Plane; texId: HdosTextureId; builder: GeometryBuilder }
    >();

    const getBucketForWall = (buildingId: number, plane: Plane, x: number, z: number) => (texId: HdosTextureId) => {
      const key =
        buildingId > 0
          ? `b:${buildingId}:${plane}:${texId}`
          : `e:${plane}:${Math.floor(x / 64)}:${Math.floor(z / 64)}:${texId}`;
      let entry = buckets.get(key);
      if (!entry) {
        entry = { buildingId, plane, texId, builder: createBuilder() };
        buckets.set(key, entry);
      }
      return entry.builder;
    };

    const placedTollCenters = new Set<string>();
    const isClassic = this.graphicsQuality === 'classic_2007';
    const worldCols = this.worldMap.collision;
    const mapSize = this.worldMap.size;
    // Track orthogonal wall corners on buildings to emit dressed stone quoins / corner timber posts!
    const bldgCornerFlags = new Map<
      string,
      { buildingId: number; plane: Plane; vx: number; vz: number; hasH: boolean; hasV: boolean; texId: HdosTextureId; isWood: boolean }
    >();
    // Track exterior Plane-0 masonry wall edges (bitmask: 1=N, 2=S, 4=W, 8=E) to cap hollow carved dungeon rock massifs!
    const extWallMask = new Uint8Array(mapSize * mapSize);
    const dungeonSeedTiles: number[] = [];
    const dungeonSeedTex = new Map<number, HdosTextureId>();
    // Collect orthogonal wall_archway tiles so contiguous 2..5-tile runs merge into ONE wide open archway! (#826)
    const archwayGroups = new Map<
      string,
      { isH: boolean; lineCoord: number; walls: WallEdgeDef[] }
    >();

    for (const wall of this.worldMap.walls) {
      // Belt-and-suspenders guard: NEVER emit exterior non-building wall stubs submerged directly in WATER!
      if (
        wall.buildingId === 0 &&
        wall.plane === 0 &&
        wall.x >= 0 &&
        wall.z >= 0 &&
        wall.x < mapSize &&
        wall.z < mapSize &&
        (worldCols[wall.z * mapSize + wall.x] & CollisionFlag.WATER) !== 0 &&
        wall.kind !== 'wall_fence' &&
        wall.kind !== 'gate_wood' &&
        wall.kind !== 'gate_iron' &&
        wall.kind !== 'toll_gate'
      ) {
        continue;
      }
      if (
        wall.buildingId === 0 &&
        wall.plane === 0 &&
        wall.x >= 0 &&
        wall.z >= 0 &&
        wall.x < mapSize &&
        wall.z < mapSize &&
        (wall.edge === 'N' || wall.edge === 'S' || wall.edge === 'E' || wall.edge === 'W') &&
        (wall.kind === 'wall_stone' ||
          wall.kind === 'wall_cavern' ||
          wall.kind === 'wall_castle' ||
          wall.kind === 'wall_gothic' ||
          wall.kind === 'wall_black_knight' ||
          wall.kind === 'wall_sandstone')
      ) {
        const ti = wall.z * mapSize + wall.x;
        const capTex = wallKindToTexId(wall.kind);
        if (wall.edge === 'N') {
          extWallMask[ti] |= 1;
          if (wall.z > 0) extWallMask[(wall.z - 1) * mapSize + wall.x] |= 2;
        } else if (wall.edge === 'S') {
          extWallMask[ti] |= 2;
          if (wall.z + 1 < mapSize) extWallMask[(wall.z + 1) * mapSize + wall.x] |= 1;
        } else if (wall.edge === 'W') {
          extWallMask[ti] |= 4;
          if (wall.x > 0) extWallMask[wall.z * mapSize + (wall.x - 1)] |= 8;
        } else if (wall.edge === 'E') {
          extWallMask[ti] |= 8;
          if (wall.x + 1 < mapSize) extWallMask[wall.z * mapSize + (wall.x + 1)] |= 4;
        }
        if (
          this.worldMap.underlays[ti] === TileUnderlay.VOID_BLACK &&
          (worldCols[ti] & CollisionFlag.UNWALKABLE) !== 0 &&
          this.worldMap.buildingIds[ti] === 0 &&
          !dungeonSeedTex.has(ti)
        ) {
          dungeonSeedTiles.push(ti);
          dungeonSeedTex.set(ti, capTex);
        }
      }
      const { cx, cz, hingeX, hingeZ, rotY, baseY, spanLen } = this.getWallTransform(wall);

      if (
        wall.buildingId > 0 &&
        (wall.edge === 'N' || wall.edge === 'S' || wall.edge === 'E' || wall.edge === 'W') &&
        wall.kind !== 'wall_fence' &&
        wall.kind !== 'wall_hedge' &&
        wall.kind !== 'wall_low_stone' &&
        wall.kind !== 'stile' &&
        wall.kind !== 'wall_battlement'
      ) {
        const isH = wall.edge === 'N' || wall.edge === 'S';
        const pA: [number, number] =
          wall.edge === 'N'
            ? [wall.x, wall.z]
            : wall.edge === 'S'
              ? [wall.x, wall.z + 1]
              : wall.edge === 'W'
                ? [wall.x, wall.z]
                : [wall.x + 1, wall.z];
        const pB: [number, number] = isH ? [pA[0] + 1, pA[1]] : [pA[0], pA[1] + 1];
        const bMeta = this.buildings.get(wall.buildingId)?.building;
        const isWood = wall.kind === 'wall_tudor' || wall.kind === 'wall_log_horizontal' || wall.kind === 'wall_palisade';
        const cTex: HdosTextureId = isWood ? 'floor_plank' : wallKindToTexId(wall.kind, bMeta);
        for (const [vx, vz] of [pA, pB]) {
          const ck = `${wall.buildingId}:${wall.plane}:${vx}:${vz}`;
          let rec = bldgCornerFlags.get(ck);
          if (!rec) {
            rec = { buildingId: wall.buildingId, plane: wall.plane, vx, vz, hasH: false, hasV: false, texId: cTex, isWood };
            bldgCornerFlags.set(ck, rec);
          }
          if (isH) rec.hasH = true;
          else rec.hasV = true;
        }
      }

      const isInteractiveLeaf =
        wall.kind === 'door_wood' ||
        wall.kind === 'gate_wood' ||
        wall.kind === 'gate_iron' ||
        wall.kind === 'toll_gate';

      if (isInteractiveLeaf) {
        if (wall.kind === 'door_wood') {
          this.emitStaticWallSegment(
            getBucketForWall(wall.buildingId, wall.plane, wall.x, wall.z),
            wall,
            cx,
            baseY,
            cz,
            rotY,
            spanLen
          );
        }

        const modelId =
          wall.kind === 'gate_iron'
            ? 'gate_iron'
            : wall.kind === 'gate_wood' || wall.kind === 'toll_gate'
              ? 'gate_wood'
              : 'door_wood';

        const modelAsset = this.assets.getWorldModelSync(modelId);
        const pivot = new Container3D({ label: `DoorPivot_${wall.id}` });
        pivot.position.set(hingeX, baseY, hingeZ);
        const closedYaw = rotY;
        const openYaw = rotY + Math.PI * 0.5;
        const isOpen = Boolean(wall.openByDefault);
        const initYaw = isOpen ? openYaw : closedYaw;
        pivot.rotation.y = initYaw;

        const leafGroup = new Container3D({ label: `DoorLeaf_${wall.id}`, parent: pivot });
        const leafMeshes = populateAssetIntoContainer(leafGroup, modelAsset, !isClassic, !isClassic);

        const parentGroup =
          wall.buildingId > 0
            ? this.buildings.get(wall.buildingId)?.planeGroups[wall.plane] ?? this.exteriorPlaneGroups[wall.plane]
            : this.exteriorPlaneGroups[wall.plane];
        parentGroup.addChild(pivot);

        const doorVis: InteractiveDoorVisual = {
          wall,
          pivot,
          leafGroup,
          leafMeshes,
          modelId,
          closedYaw,
          openYaw,
          currentYaw: initYaw,
          targetYaw: initYaw,
          isOpen,
          worldCenter: new Vector3(cx, baseY + 1.0, cz),
        };
        this.doorsById.set(wall.id, doorVis);

        const cellKey = ((wall.z >> 4) << 10) | (wall.x >> 4);
        let cellArr = this.doorsByCell.get(cellKey);
        if (!cellArr) {
          cellArr = [];
          this.doorsByCell.set(cellKey, cellArr);
        }
        cellArr.push(doorVis);
        this.doorsByEdgeKey.set(`${wall.plane}:${wall.x}:${wall.z}:${wall.edge}`, doorVis);

        if (wall.kind === 'toll_gate') {
          const clusterKey = `${Math.floor(wall.x / 4)}:${Math.floor(wall.z / 4)}`;
          if (!placedTollCenters.has(clusterKey)) {
            placedTollCenters.add(clusterKey);
            const archAsset = this.assets.getWorldModelSync('toll_gate');
            const archContainer = new Container3D({ label: 'AlKharid_TollArch' });
            archContainer.position.set(wall.x + 1, baseY, wall.z + 1.0);
            archContainer.rotation.y = Math.PI * 0.5;
            const archMeshes = populateAssetIntoContainer(archContainer, archAsset, !isClassic, !isClassic);
            this.exteriorPlaneGroups[wall.plane].addChild(archContainer);
            this.tollArches.push({ container: archContainer, meshes: archMeshes, plane: wall.plane });
          }
        }
      } else if (
        wall.kind === 'wall_archway' &&
        (wall.edge === 'N' || wall.edge === 'S' || wall.edge === 'E' || wall.edge === 'W')
      ) {
        const isH = wall.edge === 'N' || wall.edge === 'S';
        const lineCoord =
          wall.edge === 'N'
            ? wall.z
            : wall.edge === 'S'
              ? wall.z + 1
              : wall.edge === 'W'
                ? wall.x
                : wall.x + 1;
        const ak = `${wall.buildingId}:${wall.plane}:${isH ? 'H' : 'V'}:${lineCoord}`;
        let group = archwayGroups.get(ak);
        if (!group) {
          group = { isH, lineCoord, walls: [] };
          archwayGroups.set(ak, group);
        }
        group.walls.push(wall);
      } else {
        this.emitStaticWallSegment(
          getBucketForWall(wall.buildingId, wall.plane, wall.x, wall.z),
          wall,
          cx,
          baseY,
          cz,
          rotY,
          spanLen
        );
      }
    }

    // Merge contiguous runs of 2..5 wall_archway tiles sharing edge orientation & plane into ONE wide open arch! (#826)
    for (const group of archwayGroups.values()) {
      const { isH, lineCoord, walls } = group;
      walls.sort((a, b) => (isH ? a.x - b.x : a.z - b.z));
      // Deduplicate any coincident shared-edge entries (e.g. (x,z):S and (x,z+1):N)
      const uniqueWalls: WallEdgeDef[] = [];
      for (let i = 0; i < walls.length; i++) {
        const cur = walls[i];
        if (uniqueWalls.length > 0) {
          const prev = uniqueWalls[uniqueWalls.length - 1];
          const prevAlong = isH ? prev.x : prev.z;
          const curAlong = isH ? cur.x : cur.z;
          if (curAlong === prevAlong) continue;
        }
        uniqueWalls.push(cur);
      }

      let i = 0;
      while (i < uniqueWalls.length) {
        const first = uniqueWalls[i];
        const firstAlong = isH ? first.x : first.z;
        const firstCx = isH ? first.x + 0.5 : lineCoord;
        const firstCz = isH ? lineCoord : first.z + 0.5;
        const startY = getTileHeight(this.worldMap, first.plane, firstCx, firstCz);
        let maxRunY = startY;
        let j = i + 1;
        while (j < uniqueWalls.length && j - i < 5) {
          const prev = uniqueWalls[j - 1];
          const cur = uniqueWalls[j];
          const prevAlong = isH ? prev.x : prev.z;
          const curAlong = isH ? cur.x : cur.z;
          if (curAlong !== prevAlong + 1) break;
          const curCx = isH ? cur.x + 0.5 : lineCoord;
          const curCz = isH ? lineCoord : cur.z + 0.5;
          const curY = getTileHeight(this.worldMap, cur.plane, curCx, curCz);
          if (Math.abs(curY - startY) > 0.45) break;
          if (curY > maxRunY) maxRunY = curY;
          j++;
        }

        const runLen = j - i;
        const last = uniqueWalls[j - 1];
        const lastAlong = isH ? last.x : last.z;
        const midCoord = (firstAlong + lastAlong + 1) * 0.5;
        const mergedCx = isH ? midCoord : lineCoord;
        const mergedCz = isH ? lineCoord : midCoord;
        const mergedRotY = isH ? 0 : -Math.PI * 0.5;
        const midY = getTileHeight(this.worldMap, first.plane, mergedCx, mergedCz);
        const mergedBaseY = Math.max(midY, maxRunY);
        const midWall = uniqueWalls[i + (runLen >> 1)];

        this.emitStaticWallSegment(
          getBucketForWall(midWall.buildingId, midWall.plane, midWall.x, midWall.z),
          midWall,
          mergedCx,
          mergedBaseY,
          mergedCz,
          mergedRotY,
          runLen
        );
        i = j;
      }
    }

    // Emit crisp architectural corner pilasters / stone quoins / oak posts at every orthogonal building corner!
    for (const c of bldgCornerFlags.values()) {
      if (!c.hasH || !c.hasV) continue;
      const b = getBucketForWall(c.buildingId, c.plane, c.vx, c.vz)(c.texId);
      const by = getTileHeight(this.worldMap, c.plane, c.vx, c.vz);
      const cSkirt = c.plane === 0 ? this.computeRingSkirtDepth(c.vx, c.vz, by, 0.7, 0.38) : 0;
      const col = c.isWood ? '#4E341D' : '#DAD6CC';
      const w = c.isWood ? 0.22 : 0.26;
      const quoinH = WALL_HEIGHT + 0.04 + cSkirt;
      pushBox(b, c.vx, by + WALL_HEIGHT + 0.02 - quoinH * 0.5, c.vz, w, quoinH, w, 0, col, 1.0, 0.5);
    }

    // Cap sealed carved subterranean dungeon rock-massif wall enclosures with solid dark carved stone slabs (#591 P1-2)!
    if (dungeonSeedTiles.length > 0) {
      const visited = new Uint8Array(mapSize * mapSize);
      const queue: number[] = [];
      const underlays = this.worldMap.underlays;
      const bIds = this.worldMap.buildingIds;
      for (let s = 0; s < dungeonSeedTiles.length; s++) {
        const start = dungeonSeedTiles[s];
        if (visited[start]) continue;
        visited[start] = 1;
        queue.length = 0;
        queue.push(start);
        let head = 0;
        let touchesBorder = false;
        let overflow = false;
        const capTex = dungeonSeedTex.get(start) ?? 'cavern_rock';

        while (head < queue.length) {
          const cur = queue[head++];
          const cx = cur % mapSize;
          const cz = (cur - cx) / mapSize;
          if (cx <= 0 || cz <= 0 || cx >= mapSize - 1 || cz >= mapSize - 1) {
            touchesBorder = true;
          }
          if (queue.length > 420) {
            overflow = true;
            break;
          }
          const mask = extWallMask[cur];
          // Expand into adjacent unwalkable VOID_BLACK tiles ONLY when NOT separated by an exterior wall edge!
          if ((mask & 1) === 0 && cz > 0) {
            const ni = cur - mapSize;
            if (!visited[ni] && underlays[ni] === TileUnderlay.VOID_BLACK && (worldCols[ni] & CollisionFlag.UNWALKABLE) !== 0 && bIds[ni] === 0) {
              visited[ni] = 1;
              queue.push(ni);
            }
          }
          if ((mask & 2) === 0 && cz + 1 < mapSize) {
            const ni = cur + mapSize;
            if (!visited[ni] && underlays[ni] === TileUnderlay.VOID_BLACK && (worldCols[ni] & CollisionFlag.UNWALKABLE) !== 0 && bIds[ni] === 0) {
              visited[ni] = 1;
              queue.push(ni);
            }
          }
          if ((mask & 4) === 0 && cx > 0) {
            const ni = cur - 1;
            if (!visited[ni] && underlays[ni] === TileUnderlay.VOID_BLACK && (worldCols[ni] & CollisionFlag.UNWALKABLE) !== 0 && bIds[ni] === 0) {
              visited[ni] = 1;
              queue.push(ni);
            }
          }
          if ((mask & 8) === 0 && cx + 1 < mapSize) {
            const ni = cur + 1;
            if (!visited[ni] && underlays[ni] === TileUnderlay.VOID_BLACK && (worldCols[ni] & CollisionFlag.UNWALKABLE) !== 0 && bIds[ni] === 0) {
              visited[ni] = 1;
              queue.push(ni);
            }
          }
        }

        if (touchesBorder || overflow || queue.length < 2) continue;
        // Solid carved stone cap flush atop WALL_HEIGHT (merged into existing 64x64 spatial wall chunks -> 0 extra draw calls!)
        const capTint = capTex === 'cavern_rock' ? '#666A74' : capTex === 'stucco_desert' ? '#9C8C70' : '#585D66';
        for (let k = 0; k < queue.length; k++) {
          const ti = queue[k];
          const tx = ti % mapSize;
          const tz = (ti - tx) / mapSize;
          const by = getTileHeight(this.worldMap, 0, tx + 0.5, tz + 0.5);
          const jitter = 0.94 + (((tx * 19 + tz * 31) & 7) / 7) * 0.1;
          pushBox(
            getBucketForWall(0, 0, tx, tz)(capTex),
            tx + 0.5,
            by + WALL_HEIGHT - 0.06,
            tz + 0.5,
            1.02,
            0.14,
            1.02,
            0,
            capTint,
            jitter,
            0.48
          );
        }
      }
    }

    for (const [key, entry] of buckets) {
      const geo = finalizeBuilder(entry.builder);
      if (!geo) continue;
      const mat = this.textures.getPbrMaterial(entry.texId, { vertexColors: true, doubleSided: false });
      const mesh = new Mesh3D({ label: `Walls_${key}`, geometry: geo, material: mat });
      this.registerMesh(mesh, entry.texId, false);
      if (entry.buildingId > 0) {
        const layer = this.buildings.get(entry.buildingId);
        if (layer) {
          layer.planeGroups[entry.plane].addChild(mesh);
          layer.shadowMeshes.push(mesh);
        }
      } else {
        this.exteriorPlaneGroups[entry.plane].addChild(mesh);
        const bb = geo.bounds3D;
        const cx = bb && !bb.isEmpty() ? (bb.min.x + bb.max.x) * 0.5 : 128;
        const cz = bb && !bb.isEmpty() ? (bb.min.z + bb.max.z) * 0.5 : 128;
        const rad = bb && !bb.isEmpty() ? Math.hypot((bb.max.x - bb.min.x) * 0.5, (bb.max.z - bb.min.z) * 0.5) : 32;
        this.exteriorWallChunks.push({
          mesh,
          plane: entry.plane,
          centerX: cx,
          centerZ: cz,
          radius: rad,
        });
      }
    }
  }

  private emitOctagonalDisk(
    b: GeometryBuilder,
    cx: number,
    y: number,
    cz: number,
    radius: number,
    hex: string,
    facingUp = true,
    shadeMult = 0.92
  ): void {
    const sides = 8;
    const uvScale = 0.48;
    const center: [number, number, number] = [cx, y, cz];
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2 + Math.PI / 8;
      const a1 = ((i + 1) / sides) * Math.PI * 2 + Math.PI / 8;
      const c0 = Math.cos(a0) * radius;
      const s0 = Math.sin(a0) * radius;
      const c1 = Math.cos(a1) * radius;
      const s1 = Math.sin(a1) * radius;
      const p0: [number, number, number] = [cx + c0, y, cz + s0];
      const p1: [number, number, number] = [cx + c1, y, cz + s1];
      const uv0: [number, number] = [c0 * uvScale, s0 * uvScale];
      const uv1: [number, number] = [c1 * uvScale, s1 * uvScale];
      if (facingUp) {
        // Verified CCW right-handed +Y upward normal: (p1 - center) x (p0 - center) = +Y!
        pushTriUV(b, center, p1, p0, [0, 0], uv1, uv0, hex, shadeMult);
      } else {
        // Downward -Y underside cap for projecting machicolation collars!
        pushTriUV(b, center, p0, p1, [0, 0], uv0, uv1, hex, shadeMult * 0.78);
      }
    }
  }

  private emitOctagonalPrism(
    b: GeometryBuilder,
    cx: number,
    baseY: number,
    cz: number,
    radius: number,
    height: number,
    hex: string,
    capTop = true,
    capBottom = false,
    topHex = '#B8BAC0'
  ): void {
    const sides = 8;
    const segW = ((2 * Math.PI * radius) / sides) * 0.5;
    const vH = height * 0.5;
    const yTop = baseY + height;
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2 + Math.PI / 8;
      const a1 = ((i + 1) / sides) * Math.PI * 2 + Math.PI / 8;
      const x0 = cx + Math.cos(a0) * radius;
      const z0 = cz + Math.sin(a0) * radius;
      const x1 = cx + Math.cos(a1) * radius;
      const z1 = cz + Math.sin(a1) * radius;
      const shade = 0.92 + 0.12 * Math.sin(a0 + 0.6);
      pushTriUV(b, [x1, baseY, z1], [x0, baseY, z0], [x0, yTop, z0], [0, vH], [segW, vH], [segW, 0], hex, shade);
      pushTriUV(b, [x1, baseY, z1], [x0, yTop, z0], [x1, yTop, z1], [0, vH], [segW, 0], [0, 0], hex, shade);
    }
    if (capTop) {
      this.emitOctagonalDisk(b, cx, yTop, cz, radius, topHex, true, 0.94);
    }
    if (capBottom) {
      this.emitOctagonalDisk(b, cx, baseY, cz, radius, hex, false, 0.85);
    }
  }

  private emitDomeRoof(
    b: GeometryBuilder,
    cx: number,
    baseY: number,
    cz: number,
    radius: number,
    height: number,
    hex: string,
    finialHex = '#F0C038'
  ): void {
    const sides = 10;
    const rings = 4;
    for (let r = 0; r < rings; r++) {
      const t0 = r / rings;
      const t1 = (r + 1) / rings;
      const phi0 = t0 * Math.PI * 0.5;
      const phi1 = t1 * Math.PI * 0.5;
      // Subtle Moorish onion swell near bottom ring
      const swell0 = r === 1 ? 1.05 : 1.0;
      const swell1 = r + 1 === 1 ? 1.05 : 1.0;
      const r0 = Math.cos(phi0) * radius * swell0;
      const r1 = Math.cos(phi1) * radius * swell1;
      const y0 = baseY + Math.sin(phi0) * height;
      const y1 = baseY + Math.sin(phi1) * height;

      for (let i = 0; i < sides; i++) {
        const a0 = (i / sides) * Math.PI * 2;
        const a1 = ((i + 1) / sides) * Math.PI * 2;
        const c0 = Math.cos(a0);
        const s0 = Math.sin(a0);
        const c1 = Math.cos(a1);
        const s1 = Math.sin(a1);
        const shade = 0.92 + 0.14 * Math.sin(a0 + 0.8) + t0 * 0.08;
        const p00: [number, number, number] = [cx + c0 * r0, y0, cz + s0 * r0];
        const p10: [number, number, number] = [cx + c1 * r0, y0, cz + s1 * r0];
        const p01: [number, number, number] = [cx + c0 * r1, y1, cz + s0 * r1];
        const p11: [number, number, number] = [cx + c1 * r1, y1, cz + s1 * r1];
        pushTriUV(b, p10, p00, p01, [0, t0], [1, t0], [1, t1], hex, shade);
        if (r1 > 0.01) {
          pushTriUV(b, p10, p01, p11, [0, t0], [1, t1], [0, t1], hex, shade);
        }
      }
    }
    // Gilded finial spire at dome apex
    pushBox(b, cx, baseY + height + 0.38, cz, 0.18, 0.76, 0.18, 0, finialHex, 1.18, 0.5);
  }

  private emitHipRoof(
    roofB: GeometryBuilder,
    x0: number,
    x1: number,
    z0: number,
    z1: number,
    eaveY: number,
    ridgeH: number,
    roofTint: string,
    eaveOverhang: number,
    ridgeAxis?: 'x' | 'z'
  ): void {
    const ox0 = x0 - eaveOverhang;
    const ox1 = x1 + eaveOverhang;
    const oz0 = z0 - eaveOverhang;
    const oz1 = z1 + eaveOverhang;
    const ow = ox1 - ox0;
    const od = oz1 - oz0;
    const peakY = eaveY + ridgeH;
    const uvScale = 0.52;
    const runAlongX = ridgeAxis ? ridgeAxis === 'x' : ow >= od;

    if (runAlongX) {
      const midZ = (oz0 + oz1) * 0.5;
      const inset = Math.min(ow * 0.48, od * 0.5);
      const rx0 = ox0 + inset;
      const rx1 = ox1 - inset;
      const slopeLen = Math.hypot(od * 0.5, ridgeH) * uvScale;
      const uW = ow * uvScale;
      const uR = Math.max(0.01, (rx1 - rx0) * uvScale);
      const uIn = inset * uvScale;
      const uD = od * uvScale;

      // North & South trapezoidal slopes
      pushTriUV(roofB, [ox0, eaveY, oz0], [rx0, peakY, midZ], [ox1, eaveY, oz0], [0, slopeLen], [uIn, 0], [uW, slopeLen], roofTint, 1.04);
      pushTriUV(roofB, [ox1, eaveY, oz0], [rx0, peakY, midZ], [rx1, peakY, midZ], [uW, slopeLen], [uIn, 0], [uIn + uR, 0], roofTint, 1.04);
      pushTriUV(roofB, [ox0, eaveY, oz1], [ox1, eaveY, oz1], [rx0, peakY, midZ], [0, slopeLen], [uW, slopeLen], [uIn, 0], roofTint, 0.94);
      pushTriUV(roofB, [ox1, eaveY, oz1], [rx1, peakY, midZ], [rx0, peakY, midZ], [uW, slopeLen], [uIn + uR, 0], [uIn, 0], roofTint, 0.94);
      // West & East hip end triangles
      pushTriUV(roofB, [ox0, eaveY, oz1], [rx0, peakY, midZ], [ox0, eaveY, oz0], [0, slopeLen], [uD * 0.5, 0], [uD, slopeLen], roofTint, 0.98);
      pushTriUV(roofB, [ox1, eaveY, oz0], [rx1, peakY, midZ], [ox1, eaveY, oz1], [0, slopeLen], [uD * 0.5, 0], [uD, slopeLen], roofTint, 0.96);
    } else {
      const midX = (ox0 + ox1) * 0.5;
      const inset = Math.min(od * 0.48, ow * 0.5);
      const rz0 = oz0 + inset;
      const rz1 = oz1 - inset;
      const slopeLen = Math.hypot(ow * 0.5, ridgeH) * uvScale;
      const uD = od * uvScale;
      const uR = Math.max(0.01, (rz1 - rz0) * uvScale);
      const uIn = inset * uvScale;
      const uW = ow * uvScale;

      // West & East trapezoidal slopes
      pushTriUV(roofB, [ox0, eaveY, oz0], [ox0, eaveY, oz1], [midX, peakY, rz0], [0, slopeLen], [uD, slopeLen], [uIn, 0], roofTint, 1.04);
      pushTriUV(roofB, [ox0, eaveY, oz1], [midX, peakY, rz1], [midX, peakY, rz0], [uD, slopeLen], [uIn + uR, 0], [uIn, 0], roofTint, 1.04);
      pushTriUV(roofB, [ox1, eaveY, oz0], [midX, peakY, rz0], [ox1, eaveY, oz1], [0, slopeLen], [uIn, 0], [uD, slopeLen], roofTint, 0.94);
      pushTriUV(roofB, [ox1, eaveY, oz1], [midX, peakY, rz0], [midX, peakY, rz1], [uD, slopeLen], [uIn, 0], [uIn + uR, 0], roofTint, 0.94);
      // North & South hip end triangles
      pushTriUV(roofB, [ox0, eaveY, oz0], [midX, peakY, rz0], [ox1, eaveY, oz0], [0, slopeLen], [uW * 0.5, 0], [uW, slopeLen], roofTint, 0.99);
      pushTriUV(roofB, [ox1, eaveY, oz1], [midX, peakY, rz1], [ox0, eaveY, oz1], [0, slopeLen], [uW * 0.5, 0], [uW, slopeLen], roofTint, 0.95);
    }
  }

  private buildCastleTowersAndBridgeParapets(): void {
    for (const layer of this.buildings.values()) {
      const m = layer.building;
      const hasExplicitTowers = m.towers !== undefined;

      if (hasExplicitTowers) {
        const towers: readonly BuildingTowerDef[] = m.towers!;
        if (towers.length === 0) continue;

        const byTex = new Map<HdosTextureId, GeometryBuilder>();
        const getTB = (tid: HdosTextureId) => {
          let b = byTex.get(tid);
          if (!b) {
            b = createBuilder();
            byTex.set(tid, b);
          }
          return b;
        };

        for (let tIdx = 0; tIdx < towers.length; tIdx++) {
          const t = towers[tIdx];
          const wallTex = buildingStyleToWallTex(t.wallStyle ?? m.buildingStyle);
          const wallB = getTB(wallTex);
          const baseY = getTileHeight(this.worldMap, 0, t.x, t.z);
          const towerSkirt = this.computeRingSkirtDepth(t.x, t.z, baseY, t.radius + 0.85, 0.55);
          const totalH = Math.max(2.2, t.heightPlanes * 2.8);
          const topY = baseY + totalH;
          const shaftBaseY = baseY - towerSkirt;
          const shaftH = totalH + towerSkirt;

          if (t.shape === 'octagon') {
            // Solid closed octagonal masonry shaft anchored deeply into hills + solid capped cornice collar (#666/#716)
            this.emitOctagonalPrism(wallB, t.x, shaftBaseY, t.z, t.radius, shaftH, '#FFFFFF', true, false, '#A4A7AE');
            this.emitOctagonalPrism(wallB, t.x, topY - 0.04, t.z, t.radius + 0.16, 0.42, '#EAE6DC', true, true, '#B4B7BE');
          } else {
            const side = t.radius * 2;
            pushBox(wallB, t.x, shaftBaseY + shaftH * 0.5, t.z, side, shaftH, side, 0, '#FFFFFF', 1.0, 0.42);
            pushBox(wallB, t.x, topY + 0.17, t.z, side + 0.3, 0.42, side + 0.3, 0, '#EAE6DC', 1.02, 0.42);
          }

          const collarTopY = topY + 0.38;
          if (t.capStyle === 'battlement') {
            if (t.shape === 'octagon') {
              // Darkened stone watchtower roof floor slab cleanly seated atop solid capped cornice
              const collarR = t.radius + 0.16;
              this.emitOctagonalDisk(wallB, t.x, collarTopY + 0.015, t.z, collarR * 0.84, '#7E828A', true, 0.92);
              // Tangential crenellation merlons centered cleanly along each flat octagon face, embedded 6cm into solid collar!
              const rFace = collarR * Math.cos(Math.PI / 8);
              const faceEdgeLen = 2 * collarR * Math.sin(Math.PI / 8);
              const perFace = faceEdgeLen > 2.2 ? 2 : 1;
              const segW = faceEdgeLen / perFace;
              const merlonW = Math.min(0.95, Math.max(0.36, segW * 0.58));
              const merlonD = 0.28;
              const merlonH = 0.52;
              const rMerlon = rFace - merlonD * 0.5 + 0.01;
              for (let k = 0; k < 8; k++) {
                const aMid = ((k + 0.5) / 8) * Math.PI * 2 + Math.PI / 8;
                const nx = Math.cos(aMid);
                const nz = Math.sin(aMid);
                const tx = -nz;
                const tz = nx;
                const rotY = Math.PI * 0.5 - aMid;
                for (let j = 0; j < perFace; j++) {
                  const tangentOff = perFace === 1 ? 0 : (j - 0.5) * segW;
                  const mx = t.x + nx * rMerlon + tx * tangentOff;
                  const mz = t.z + nz * rMerlon + tz * tangentOff;
                  pushBox(wallB, mx, collarTopY + merlonH * 0.5 - 0.06, mz, merlonW, merlonH, merlonD, rotY, '#FFFFFF', 1.04, 0.45);
                }
              }
            } else {
              const halfCollar = t.radius + 0.15;
              const merlonSize = Math.min(0.56, Math.max(0.4, t.radius * 0.36));
              const off = Math.max(0.35, halfCollar - merlonSize * 0.5);
              // Embedded 6cm solidly into collar top (collarTopY = topY + 0.38, bottom = topY + 0.32 -> ZERO floating gap!)
              const merlonY = collarTopY + 0.24 - 0.06;
              for (const ox of [-off, off]) {
                for (const oz of [-off, off]) {
                  pushBox(wallB, t.x + ox, merlonY, t.z + oz, merlonSize, 0.48, merlonSize, 0, '#FFFFFF', 1.04, 0.45);
                }
              }
              // Add mid-edge merlons on wider square castle towers for authentic medieval crenellation rhythm
              if (t.radius >= 1.45) {
                pushBox(wallB, t.x, merlonY, t.z - off, merlonSize, 0.48, merlonSize * 0.85, 0, '#FFFFFF', 1.04, 0.45);
                pushBox(wallB, t.x, merlonY, t.z + off, merlonSize, 0.48, merlonSize * 0.85, 0, '#FFFFFF', 1.04, 0.45);
                pushBox(wallB, t.x - off, merlonY, t.z, merlonSize * 0.85, 0.48, merlonSize, 0, '#FFFFFF', 1.04, 0.45);
                pushBox(wallB, t.x + off, merlonY, t.z, merlonSize * 0.85, 0.48, merlonSize, 0, '#FFFFFF', 1.04, 0.45);
              }
            }
          } else if (t.capStyle === 'conical_slate' || t.capStyle === 'conical_shingle') {
            const capTex: HdosTextureId = t.capStyle === 'conical_slate' ? 'roof_slate' : 'roof_thatch';
            const capTint = t.capColor ?? (t.capStyle === 'conical_slate' ? '#8CB4E0' : '#FFFFFF');
            this.emitConicalSpire(getTB(capTex), t.x, collarTopY - 0.08, t.z, t.radius + 0.35, Math.max(2.0, t.radius * 1.45), t.shape === 'octagon' ? 8 : 10, capTint);
          } else if (t.capStyle === 'dome_teal' || t.capStyle === 'dome_gold') {
            const domeTint = t.capColor ?? (t.capStyle === 'dome_teal' ? '#2B9494' : '#E2B23A');
            this.emitDomeRoof(getTB('roof_slate'), t.x, collarTopY - 0.1, t.z, t.radius * 0.96, Math.max(1.5, t.radius * 1.05), domeTint);
          }
        }

        for (const [texId, builder] of byTex) {
          const geo = finalizeBuilder(builder);
          if (!geo) continue;
          const isRoofCap = texId === 'roof_slate' || texId === 'roof_thatch';
          const mat = this.textures.getPbrMaterial(texId, { vertexColors: true, doubleSided: isRoofCap });
          const mesh = new Mesh3D({ label: `Tower_${m.id}_${texId}`, geometry: geo, material: mat });
          this.registerMesh(mesh, texId, isRoofCap);
          layer.planeGroups[0].addChild(mesh);
          layer.shadowMeshes.push(mesh);
        }
        continue;
      }

      // Legacy fallback for buildings without explicit `towers` array (removed per-region in Wave 2!)
      const isCastle =
        m.roofStyle === 'battlement' &&
        (m.name.includes('Castle') || m.name.includes('Palace') || m.name.includes('Fortress'));
      if (!isCastle) continue;

      const texId = buildingStyleToWallTex(m.buildingStyle);
      const b = createBuilder();
      const baseY = getTileHeight(this.worldMap, 0, m.minX + 0.5, m.minZ + 0.5);
      const totalH = (m.maxPlane + 1) * 2.8 + 0.5;
      const corners: [number, number][] = [
        [m.minX, m.minZ],
        [m.maxX + 1, m.minZ],
        [m.minX, m.maxZ + 1],
        [m.maxX + 1, m.maxZ + 1],
      ];

      for (const [tx, tz] of corners) {
        const legSkirt = this.computeRingSkirtDepth(tx, tz, baseY, 1.5, 0.55);
        const legH = totalH + legSkirt;
        pushBox(b, tx, baseY - legSkirt + legH * 0.5, tz, 2.2, legH, 2.2, 0, '#FFFFFF', 1.0, 0.42);
        pushBox(b, tx, baseY + totalH + 0.21, tz, 2.5, 0.5, 2.5, 0, '#EAE8E0', 1.02, 0.42);
        const mY = baseY + totalH + 0.64;
        for (const ox of [-0.95, 0.95]) {
          for (const oz of [-0.95, 0.95]) {
            pushBox(b, tx + ox, mY, tz + oz, 0.55, 0.48, 0.55, 0, '#FFFFFF', 1.04, 0.42);
          }
        }
        pushBox(b, tx, mY, tz - 0.95, 0.52, 0.48, 0.42, 0, '#FFFFFF', 1.04, 0.42);
        pushBox(b, tx, mY, tz + 0.95, 0.52, 0.48, 0.42, 0, '#FFFFFF', 1.04, 0.42);
        pushBox(b, tx - 0.95, mY, tz, 0.42, 0.48, 0.52, 0, '#FFFFFF', 1.04, 0.42);
        pushBox(b, tx + 0.95, mY, tz, 0.42, 0.48, 0.52, 0, '#FFFFFF', 1.04, 0.42);
      }

      const geo = finalizeBuilder(b);
      if (geo) {
        const mat = this.textures.getPbrMaterial(texId, { vertexColors: true, doubleSided: false });
        const mesh = new Mesh3D({ label: `CastleTurrets_${m.id}`, geometry: geo, material: mat });
        this.registerMesh(mesh, texId, false);
        layer.planeGroups[0].addChild(mesh);
        layer.shadowMeshes.push(mesh);
      }
    }

    // Build genuine 3D sculpted arched stone & timber bridges from canonical WorldMapData.bridges!
    // Replaces the legacy per-tile cobble parapet hack that created 1x1 brick stubs inside rivers (#555/#563)!
    this.buildArchedBridges();
  }

  private buildArchedBridges(): void {
    const bridges: readonly BridgeSpanDef[] = this.worldMap.bridges;
    if (!bridges || bridges.length === 0) return;

    const stoneDeckChunks = new Map<string, GeometryBuilder>();
    const stoneTrimChunks = new Map<string, GeometryBuilder>();
    const woodChunks = new Map<string, GeometryBuilder>();
    const getChunk = (mapRef: Map<string, GeometryBuilder>, x: number, z: number) => {
      const key = `${Math.floor(x / 64)}:${Math.floor(z / 64)}`;
      let b = mapRef.get(key);
      if (!b) {
        b = createBuilder();
        mapRef.set(key, b);
      }
      return b;
    };

    const pushSlopedQuad = (
      b: GeometryBuilder,
      p00: [number, number, number],
      p10: [number, number, number],
      p11: [number, number, number],
      p01: [number, number, number],
      uLen: number,
      vLen: number,
      hex: string,
      shade: number
    ) => {
      pushTriUV(b, p00, p01, p10, [0, 0], [0, vLen], [uLen, 0], hex, shade);
      pushTriUV(b, p10, p01, p11, [uLen, 0], [0, vLen], [uLen, vLen], hex, shade);
    };

    for (let i = 0; i < bridges.length; i++) {
      const sp = bridges[i];
      const alongX = sp.axis === 'x';
      const spanLen = alongX ? sp.maxX - sp.minX + 1 : sp.maxZ - sp.minZ + 1;
      const spanW = alongX ? sp.maxZ - sp.minZ + 1 : sp.maxX - sp.minX + 1;
      if (spanLen < 2 || spanW < 1) continue;

      const isWood = sp.style === 'wood';
      const isWhite = sp.style === 'white_stone';
      const isSand = sp.style === 'sandstone';
      const trimTint = isWhite ? '#F2EFE6' : isSand ? '#EBD8AE' : '#DCD8CE';
      const deckTint = isWhite ? '#EAE6DC' : isSand ? '#DFC696' : '#CFCBC2';

      const midX = (sp.minX + sp.maxX + 1) * 0.5;
      const midZ = (sp.minZ + sp.maxZ + 1) * 0.5;
      const deckB = getChunk(isWood ? woodChunks : stoneDeckChunks, midX, midZ);
      const trimB = getChunk(isWood ? woodChunks : stoneTrimChunks, midX, midZ);

      const tStart = alongX ? sp.minX : sp.minZ;
      const tEnd = alongX ? sp.maxX : sp.maxZ;
      const wMin = alongX ? sp.minZ : sp.minX;
      const wMax = alongX ? sp.maxZ + 1 : sp.maxX + 1;
      const wCenter = (wMin + wMax) * 0.5;
      const deckWidth = wMax - wMin;
      const deckThick = isWood ? 0.24 : 0.36;

      // 1. Silky curved parabolic bridge deck (follows exact synced getTileHeight!) + side stringers + parapets/railings
      for (let t = tStart; t <= tEnd; t++) {
        const y0 = alongX
          ? getTileHeight(this.worldMap, 0, t, wCenter)
          : getTileHeight(this.worldMap, 0, wCenter, t);
        const y1 = alongX
          ? getTileHeight(this.worldMap, 0, t + 1, wCenter)
          : getTileHeight(this.worldMap, 0, wCenter, t + 1);
        const yMid = (y0 + y1) * 0.5;
        const cx = alongX ? t + 0.5 : wCenter;
        const cz = alongX ? wCenter : t + 0.5;
        const shade = 0.96 + ((t & 3) * 0.02);

        // Smooth sloped top walking deck & underside soffit (zero stair seams across the parabolic arch!)
        const w0 = wMin - 0.06;
        const w1 = wMax + 0.06;
        const top0 = y0 - 0.005;
        const top1 = y1 - 0.005;
        const bot0 = y0 - deckThick;
        const bot1 = y1 - deckThick;
        if (alongX) {
          pushSlopedQuad(
            deckB,
            [t, top0, w0],
            [t + 1, top1, w0],
            [t + 1, top1, w1],
            [t, top0, w1],
            0.55,
            deckWidth * 0.55,
            isWood ? '#D4AC7C' : deckTint,
            shade
          );
          pushSlopedQuad(
            trimB,
            [t, bot0, w1],
            [t + 1, bot1, w1],
            [t + 1, bot1, w0],
            [t, bot0, w0],
            0.5,
            deckWidth * 0.5,
            isWood ? '#6A4C2C' : '#969288',
            0.78
          );
        } else {
          // Top walkable deck face for N_S bridges (CCW +Y upward!)
          pushSlopedQuad(
            deckB,
            [w0, top0, t],
            [w1, top0, t],
            [w1, top1, t + 1],
            [w0, top1, t + 1],
            deckWidth * 0.55,
            0.55,
            isWood ? '#D4AC7C' : deckTint,
            shade
          );
          // Underside soffit face for N_S bridges (-Y downward!)
          pushSlopedQuad(
            trimB,
            [w1, bot0, t],
            [w0, bot0, t],
            [w0, bot1, t + 1],
            [w1, bot1, t + 1],
            deckWidth * 0.5,
            0.5,
            isWood ? '#6A4C2C' : '#969288',
            0.78
          );
        }

        const segLen = 1.04;
        // Side curb stringers, arch ribs & railings/parapets (skip duplicate stone parapets if region placed wall_low_stone!)
        for (const side of [-1, 1]) {
          const sx = alongX ? cx : wCenter + side * (deckWidth * 0.5 + 0.07);
          const sz = alongX ? wCenter + side * (deckWidth * 0.5 + 0.07) : cz;
          pushBox(
            trimB,
            sx,
            yMid - deckThick * 0.54,
            sz,
            alongX ? segLen : 0.24,
            deckThick + 0.16,
            alongX ? 0.24 : segLen,
            0,
            isWood ? '#7E5A36' : trimTint,
            0.92,
            0.5
          );

          if (sp.hasWalls) continue;

          if (isWood) {
            pushBox(
              trimB,
              sx,
              yMid + 0.44,
              sz,
              alongX ? segLen : 0.11,
              0.1,
              alongX ? 0.11 : segLen,
              0,
              '#B88E5C',
              1.0,
              0.55
            );
            pushBox(
              trimB,
              sx,
              yMid + 0.82,
              sz,
              alongX ? segLen : 0.13,
              0.11,
              alongX ? 0.13 : segLen,
              0,
              '#CFA572',
              1.04,
              0.55
            );
            pushBox(
              trimB,
              alongX ? t + 0.06 : sx,
              yMid + 0.46,
              alongX ? sz : t + 0.06,
              0.15,
              0.98,
              0.15,
              0,
              '#8A623A',
              0.96,
              0.55
            );
          } else {
            pushBox(
              trimB,
              sx,
              yMid + 0.36,
              sz,
              alongX ? segLen : 0.24,
              0.74,
              alongX ? 0.24 : segLen,
              0,
              trimTint,
              shade,
              0.52
            );
            pushBox(
              trimB,
              sx,
              yMid + 0.78,
              sz,
              alongX ? segLen + 0.02 : 0.32,
              0.12,
              alongX ? 0.32 : segLen + 0.02,
              0,
              '#EFECE4',
              1.05,
              0.52
            );
          }
        }
      }

      // 2. Corner entrance piers (newels) & riverbed support pilings descending cleanly into the sunken riverbed!
      const pierStep = Math.max(2, Math.min(4, Math.ceil(spanLen / 3)));
      const pierPositions: number[] = [tStart];
      for (let p = tStart + pierStep; p < tEnd; p += pierStep) {
        pierPositions.push(p + 0.5);
      }
      pierPositions.push(tEnd + 1);

      for (let pi = 0; pi < pierPositions.length; pi++) {
        const pt = pierPositions[pi];
        const isEnd = pi === 0 || pi === pierPositions.length - 1;
        const yPier = alongX
          ? getTileHeight(this.worldMap, 0, Math.min(sp.maxX + 0.99, Math.max(sp.minX, pt)), wCenter)
          : getTileHeight(this.worldMap, 0, wCenter, Math.min(sp.maxZ + 0.99, Math.max(sp.minZ, pt)));

        for (const side of [-1, 1]) {
          const px = alongX ? pt : wCenter + side * (deckWidth * 0.5 + 0.09);
          const pz = alongX ? wCenter + side * (deckWidth * 0.5 + 0.09) : pt;

          const pilingTop = yPier - 0.16;
          const localBedY = getTileHeight(this.worldMap, 0, px, pz);
          const pilingBot = Math.min(yPier - 2.6, localBedY - 1.2);
          const pilingH = Math.max(0.8, pilingTop - pilingBot);
          const pilingW = isWood ? 0.28 : 0.56;
          pushBox(
            trimB,
            px,
            pilingBot + pilingH * 0.5,
            pz,
            pilingW,
            pilingH,
            pilingW,
            0,
            isWood ? '#6A4C2C' : '#9E9A90',
            0.85,
            0.48
          );

          if (!sp.hasWalls && (isEnd || !isWood)) {
            const postH = isEnd ? (isWood ? 1.12 : 1.08) : 0.9;
            const postW = isWood ? 0.2 : isEnd ? 0.44 : 0.34;
            pushBox(
              trimB,
              px,
              yPier + postH * 0.5 - 0.06,
              pz,
              postW,
              postH,
              postW,
              0,
              isWood ? '#7E5934' : trimTint,
              1.02,
              0.5
            );
            if (!isWood) {
              pushBox(
                trimB,
                px,
                yPier + postH,
                pz,
                postW + 0.1,
                0.14,
                postW + 0.1,
                0,
                '#EFECE4',
                1.08,
                0.5
              );
            }
          }
        }
      }
    }

    const flushBridgeChunks = (mapRef: Map<string, GeometryBuilder>, texId: HdosTextureId, labelPrefix: string) => {
      for (const [k, b] of mapRef) {
        const geo = finalizeBuilder(b);
        if (!geo) continue;
        const mat = this.textures.getPbrMaterial(texId, { vertexColors: true, doubleSided: false });
        const mesh = new Mesh3D({ label: `${labelPrefix}_${texId}_${k}`, geometry: geo, material: mat });
        this.registerMesh(mesh, texId, false);
        this.exteriorPlaneGroups[0].addChild(mesh);
        const bb = geo.bounds3D;
        const cx = bb && !bb.isEmpty() ? (bb.min.x + bb.max.x) * 0.5 : 128;
        const cz = bb && !bb.isEmpty() ? (bb.min.z + bb.max.z) * 0.5 : 128;
        const rad = bb && !bb.isEmpty() ? Math.hypot((bb.max.x - bb.min.x) * 0.5, (bb.max.z - bb.min.z) * 0.5) : 32;
        this.exteriorWallChunks.push({
          mesh,
          plane: 0,
          centerX: cx,
          centerZ: cz,
          radius: rad,
        });
      }
    };
    flushBridgeChunks(stoneDeckChunks, 'road_cobble', 'ArchedBridgeDeck');
    flushBridgeChunks(stoneTrimChunks, 'stone_castle', 'ArchedBridgeStone');
    flushBridgeChunks(woodChunks, 'floor_plank', 'ArchedBridgeWood');
  }

  private onWorldModelLoaded(modelId: string, asset: WorldModelAsset): void {
    const allowShadows = this.graphicsQuality !== 'classic_2007';
    for (const door of this.doorsById.values()) {
      if (door.modelId !== modelId) continue;
      for (let i = 0; i < door.leafMeshes.length; i++) {
        door.leafGroup.removeChild(door.leafMeshes[i]);
        door.leafMeshes[i].destroy();
      }
      door.leafMeshes = populateAssetIntoContainer(door.leafGroup, asset, allowShadows, allowShadows);
    }
    if (modelId === 'toll_gate') {
      for (let t = 0; t < this.tollArches.length; t++) {
        const arch = this.tollArches[t];
        for (let i = 0; i < arch.meshes.length; i++) {
          arch.container.removeChild(arch.meshes[i]);
          arch.meshes[i].destroy();
        }
        arch.meshes = populateAssetIntoContainer(arch.container, asset, allowShadows, allowShadows);
      }
    }
  }

  private roofStyleToTexId(style: string, buildingStyle: string): HdosTextureId {
    if (style === 'tile_gable' || style === 'hip_tile') return 'roof_clay_tile';
    if (style === 'thatch_gable' || style === 'conical_shingle') return 'roof_thatch';
    if (style === 'flat_sandstone') return 'stucco_desert';
    if (style === 'battlement') return buildingStyleToWallTex(buildingStyle);
    return 'roof_slate';
  }

  private buildAllRoofs(): void {
    for (const layer of this.buildings.values()) {
      const m = layer.building;
      const parts: readonly BuildingRoofPart[] =
        m.roofParts && m.roofParts.length > 0
          ? m.roofParts
          : m.roofStyle === 'none'
            ? []
            : [
                {
                  minX: m.minX,
                  maxX: m.maxX,
                  minZ: m.minZ,
                  maxZ: m.maxZ,
                  plane: m.maxPlane,
                  roofStyle: m.roofStyle,
                  roofColor: m.roofColor,
                },
              ];
      if (parts.length === 0) continue;

      const byTex = new Map<HdosTextureId, GeometryBuilder>();
      const getRB = (tid: HdosTextureId) => {
        let b = byTex.get(tid);
        if (!b) {
          b = createBuilder();
          byTex.set(tid, b);
        }
        return b;
      };
      const gableTex = buildingStyleToWallTex(m.buildingStyle);

      for (let pIdx = 0; pIdx < parts.length; pIdx++) {
        const part = parts[pIdx];
        const style = part.roofStyle;
        if (style === 'none') continue;

        const x0 = part.minX;
        const x1 = part.maxX + 1;
        const z0 = part.minZ;
        const z1 = part.maxZ + 1;
        const cx = (x0 + x1) * 0.5;
        const cz = (z0 + z1) * 0.5;
        const w = x1 - x0;
        const d = z1 - z0;
        const wingPlane = part.plane ?? m.maxPlane;
        const eaveY = getTileHeight(this.worldMap, wingPlane, cx, cz) + WALL_HEIGHT;
        const partColor = (part.roofColor ?? m.roofColor ?? '#FFFFFF').toUpperCase();
        const roofTex = this.roofStyleToTexId(style, m.buildingStyle);
        const roofB = getRB(roofTex);
        const gableB = getRB(gableTex);
        const overhang = part.overhang ?? 0.36;

        if (style === 'battlement') {
          if (!m.roofParts && m.maxPlane === 2) {
            const bx0 = m.minX + Math.min(4.5, w * 0.2);
            const bx1 = Math.min(x1 - 1.5, bx0 + 9.0);
            const bz0 = m.minZ + 0.5;
            const bz1 = Math.min(z1 - 1.5, bz0 + 7.0);
            if (bx1 - bx0 >= 3 && bz1 - bz0 >= 3) {
              this.emitGableRoof(roofB, gableB, bx0, bx1, bz0, bz1, eaveY - 0.1, 1.45, '#FFFFFF', '#E6E2D8', 0.25, part.ridgeAxis);
            }
          } else {
            const isDarkRoof =
              m.buildingStyle === 'black_knight' ||
              m.buildingStyle === 'wilderness_ruin' ||
              getZoneAt(Math.floor(cx), Math.floor(cz)).biome === 'wilderness';
            const deckHex = isDarkRoof ? '#7E828C' : '#FFFFFF';
            const merlonHex = isDarkRoof ? '#9296A0' : '#FFFFFF';
            pushBox(roofB, cx, eaveY + 0.08, cz, w + 0.16, 0.18, d + 0.16, 0, deckHex, 0.96, 0.45);
            const stepsX = Math.max(2, Math.floor(w / 1.6));
            for (let i = 0; i < stepsX; i++) {
              const mx = x0 + ((i + 0.5) / stepsX) * w;
              pushBox(roofB, mx, eaveY + 0.38, z0 + 0.1, 0.65, 0.54, 0.22, 0, merlonHex, 1.0, 0.5);
              pushBox(roofB, mx, eaveY + 0.38, z1 - 0.1, 0.65, 0.54, 0.22, 0, merlonHex, 1.0, 0.5);
            }
            const stepsZ = Math.max(2, Math.floor(d / 1.6));
            for (let i = 0; i < stepsZ; i++) {
              const mz = z0 + ((i + 0.5) / stepsZ) * d;
              pushBox(roofB, x0 + 0.1, eaveY + 0.38, mz, 0.22, 0.54, 0.65, 0, merlonHex, 1.0, 0.5);
              pushBox(roofB, x1 - 0.1, eaveY + 0.38, mz, 0.22, 0.54, 0.65, 0, merlonHex, 1.0, 0.5);
            }
          }
        } else if (style === 'flat_sandstone') {
          pushBox(roofB, cx, eaveY + 0.08, cz, w + 0.16, 0.18, d + 0.16, 0, '#FFFFFF', 1.0, 0.42);
          pushBox(roofB, cx, eaveY + 0.34, z0 + 0.1, w + 0.2, 0.4, 0.2, 0, '#FFFFFF', 1.02, 0.45);
          pushBox(roofB, cx, eaveY + 0.34, z1 - 0.1, w + 0.2, 0.4, 0.2, 0, '#FFFFFF', 0.98, 0.45);
          pushBox(roofB, x0 + 0.1, eaveY + 0.34, cz, 0.2, 0.4, d + 0.2, 0, '#FFFFFF', 1.0, 0.45);
          pushBox(roofB, x1 - 0.1, eaveY + 0.34, cz, 0.2, 0.4, d + 0.2, 0, '#FFFFFF', 0.96, 0.45);
          if (!m.roofParts && (partColor === '#2A8787' || m.name.includes('Palace'))) {
            this.emitDomeRoof(getRB('roof_slate'), cx, eaveY + 0.18, cz, Math.min(w, d) * 0.28, 2.2, '#2B9494');
          }
        } else if (style === 'dome_teal' || style === 'dome_gold') {
          const baseB = getRB('stucco_desert');
          pushBox(baseB, cx, eaveY + 0.08, cz, w + 0.12, 0.16, d + 0.12, 0, '#FFFFFF', 1.0, 0.45);
          const domeColor = style === 'dome_teal' ? '#2B9494' : '#E2B23A';
          this.emitDomeRoof(getRB('roof_slate'), cx, eaveY + 0.16, cz, Math.min(w, d) * 0.46, Math.max(1.8, Math.min(w, d) * 0.48), domeColor);
        } else if (style === 'octagonal_conical' || style === 'conical_slate' || style === 'conical_shingle') {
          const isOct = style === 'octagonal_conical';
          const radius = isOct ? Math.min(w, d) * 0.56 + overhang : Math.hypot(w * 0.5, d * 0.5) * 0.9;
          const height = Math.max(2.6, Math.min(5.2, Math.min(w, d) * 0.48));
          const tint =
            style === 'conical_shingle'
              ? '#FFFFFF'
              : partColor !== '#FFFFFF' && partColor !== '#8B5A2B'
                ? partColor
                : '#8CB4E0';
          this.emitConicalSpire(roofB, cx, eaveY - 0.04, cz, radius, height, isOct ? 8 : 10, tint);
        } else if (style === 'hip_tile' || style === 'hip_slate') {
          const ridgeH = Math.max(1.4, Math.min(4.0, Math.min(w, d) * 0.34));
          const roofTint = style === 'hip_slate' && partColor === '#295BA8' ? '#78A8F0' : '#FFFFFF';
          this.emitHipRoof(roofB, x0, x1, z0, z1, eaveY, ridgeH, roofTint, overhang, part.ridgeAxis);
        } else {
          const pitchMult = style === 'gothic_steep' ? 0.42 : 0.3;
          const ridgeH = Math.max(1.5, Math.min(4.4, Math.min(w, d) * pitchMult));
          const roofTint =
            style === 'gothic_steep'
              ? '#707480'
              : partColor === '#295BA8'
                ? '#78A8F0'
                : '#FFFFFF';
          this.emitGableRoof(roofB, gableB, x0, x1, z0, z1, eaveY, ridgeH, roofTint, '#FFFFFF', overhang, part.ridgeAxis);
        }
      }

      const roofBounds = new Box();
      for (const [texId, builder] of byTex) {
        const geo = finalizeBuilder(builder);
        if (!geo) continue;
        const mat = this.textures.getPbrMaterial(texId, { vertexColors: true, doubleSided: true });
        const mesh = new Mesh3D({ label: `Roof_${m.id}_${texId}`, geometry: geo, material: mat });
        this.registerMesh(mesh, texId, true);
        layer.roofGroup.addChild(mesh);
        layer.shadowMeshes.push(mesh);
        if (geo.bounds3D && !geo.bounds3D.isEmpty()) {
          roofBounds.union(geo.bounds3D);
        }
      }

      if (!roofBounds.isEmpty()) {
        roofBounds.min.x -= 0.05;
        roofBounds.min.y -= 0.1;
        roofBounds.min.z -= 0.05;
        roofBounds.max.x += 0.05;
        roofBounds.max.y += 0.1;
        roofBounds.max.z += 0.05;
        layer.roofBounds = roofBounds;
      }
    }
  }

  private emitGableRoof(
    roofB: GeometryBuilder,
    gableB: GeometryBuilder,
    x0: number,
    x1: number,
    z0: number,
    z1: number,
    eaveY: number,
    ridgeH: number,
    roofTint: string,
    gableTint: string,
    eaveOverhang: number,
    ridgeAxis?: 'x' | 'z'
  ): void {
    const w = x1 - x0;
    const d = z1 - z0;
    const ox0 = x0 - eaveOverhang;
    const ox1 = x1 + eaveOverhang;
    const oz0 = z0 - eaveOverhang;
    const oz1 = z1 + eaveOverhang;
    const peakY = eaveY + ridgeH;
    const uvScale = 0.52;
    const runAlongX = ridgeAxis ? ridgeAxis === 'x' : w >= d;

    if (runAlongX) {
      const midZ = (z0 + z1) * 0.5;
      const slopeLen = Math.hypot(d * 0.5 + eaveOverhang, ridgeH);
      const uLen = (ox1 - ox0) * uvScale;
      const vLen = slopeLen * uvScale;

      pushTriUV(roofB, [ox0, eaveY, oz0], [ox0, peakY, midZ], [ox1, eaveY, oz0], [0, vLen], [0, 0], [uLen, vLen], roofTint, 1.04);
      pushTriUV(roofB, [ox1, eaveY, oz0], [ox0, peakY, midZ], [ox1, peakY, midZ], [uLen, vLen], [0, 0], [uLen, 0], roofTint, 1.04);
      pushTriUV(roofB, [ox0, eaveY, oz1], [ox1, eaveY, oz1], [ox0, peakY, midZ], [0, vLen], [uLen, vLen], [0, 0], roofTint, 0.94);
      pushTriUV(roofB, [ox1, eaveY, oz1], [ox1, peakY, midZ], [ox0, peakY, midZ], [uLen, vLen], [uLen, 0], [0, 0], roofTint, 0.94);

      const gH = ridgeH * uvScale;
      const gW = d * uvScale;
      pushTriUV(gableB, [x0 + 0.03, eaveY, z1 - 0.02], [x0 + 0.03, eaveY, z0 + 0.02], [x0 + 0.03, peakY - 0.03, midZ], [0, 0], [gW, 0], [gW * 0.5, gH], gableTint, 0.97);
      pushTriUV(gableB, [x1 - 0.03, eaveY, z0 + 0.02], [x1 - 0.03, eaveY, z1 - 0.02], [x1 - 0.03, peakY - 0.03, midZ], [0, 0], [gW, 0], [gW * 0.5, gH], gableTint, 0.95);
      pushBox(roofB, (ox0 + ox1) * 0.5, peakY + 0.09, midZ, ox1 - ox0 + 0.08, 0.14, 0.18, 0, roofTint, 0.85, 0.5);
      // Crisp dark-timber eave fascia boards under both roof overhangs!
      pushBox(roofB, (ox0 + ox1) * 0.5, eaveY - 0.06, oz0 + 0.04, ox1 - ox0, 0.13, 0.08, 0, '#4E3620', 0.9, 0.5);
      pushBox(roofB, (ox0 + ox1) * 0.5, eaveY - 0.06, oz1 - 0.04, ox1 - ox0, 0.13, 0.08, 0, '#4E3620', 0.85, 0.5);
    } else {
      const midX = (x0 + x1) * 0.5;
      const slopeLen = Math.hypot(w * 0.5 + eaveOverhang, ridgeH);
      const uLen = (oz1 - oz0) * uvScale;
      const vLen = slopeLen * uvScale;

      pushTriUV(roofB, [ox0, eaveY, oz0], [ox0, eaveY, oz1], [midX, peakY, oz0], [0, vLen], [uLen, vLen], [0, 0], roofTint, 1.04);
      pushTriUV(roofB, [ox0, eaveY, oz1], [midX, peakY, oz1], [midX, peakY, oz0], [uLen, vLen], [uLen, 0], [0, 0], roofTint, 1.04);
      pushTriUV(roofB, [ox1, eaveY, oz0], [midX, peakY, oz0], [ox1, eaveY, oz1], [0, vLen], [0, 0], [uLen, vLen], roofTint, 0.94);
      pushTriUV(roofB, [ox1, eaveY, oz1], [midX, peakY, oz0], [midX, peakY, oz1], [uLen, vLen], [0, 0], [uLen, 0], roofTint, 0.94);

      const gH = ridgeH * uvScale;
      const gW = w * uvScale;
      pushTriUV(gableB, [x0 + 0.02, eaveY, z0 + 0.03], [x1 - 0.02, eaveY, z0 + 0.03], [midX, peakY - 0.03, z0 + 0.03], [0, 0], [gW, 0], [gW * 0.5, gH], gableTint, 0.97);
      pushTriUV(gableB, [x1 - 0.02, eaveY, z1 - 0.03], [x0 + 0.02, eaveY, z1 - 0.03], [midX, peakY - 0.03, z1 - 0.03], [0, 0], [gW, 0], [gW * 0.5, gH], gableTint, 0.95);
      pushBox(roofB, midX, peakY + 0.09, (oz0 + oz1) * 0.5, 0.18, 0.14, oz1 - oz0 + 0.08, 0, roofTint, 0.85, 0.5);
      pushBox(roofB, ox0 + 0.04, eaveY - 0.06, (oz0 + oz1) * 0.5, 0.08, 0.13, oz1 - oz0, 0, '#4E3620', 0.9, 0.5);
      pushBox(roofB, ox1 - 0.04, eaveY - 0.06, (oz0 + oz1) * 0.5, 0.08, 0.13, oz1 - oz0, 0, '#4E3620', 0.85, 0.5);
    }
  }

  private emitConicalSpire(
    b: GeometryBuilder,
    cx: number,
    baseY: number,
    cz: number,
    radius: number,
    height: number,
    sides: number,
    hex: string
  ): void {
    const apex: [number, number, number] = [cx, baseY + height, cz];
    const slopeLen = Math.hypot(radius, height) * 0.55;
    const segW = ((2 * Math.PI * radius) / sides) * 0.55;
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2;
      const a1 = ((i + 1) / sides) * Math.PI * 2;
      const p0: [number, number, number] = [cx + Math.cos(a0) * radius, baseY, cz + Math.sin(a0) * radius];
      const p1: [number, number, number] = [cx + Math.cos(a1) * radius, baseY, cz + Math.sin(a1) * radius];
      const shade = 0.92 + 0.14 * Math.sin(a0 + 0.8);
      pushTriUV(b, p1, p0, apex, [0, slopeLen], [segW, slopeLen], [segW * 0.5, 0], hex, shade);
    }
  }

  public applyObjectDeltas(deltas: readonly ObjectDeltaEvent[]): void {
    for (let i = 0; i < deltas.length; i++) {
      const d = deltas[i];
      const door = this.doorsById.get(d.objectId);
      if (!door) continue;
      if (d.state === ObjectDeltaState.OPEN) {
        door.isOpen = true;
        door.targetYaw = door.openYaw;
      } else if (d.state === ObjectDeltaState.CLOSED || d.state === ObjectDeltaState.NORMAL) {
        door.isOpen = false;
        door.targetYaw = door.closedYaw;
      }
    }
  }

  public updateVisibility(activePlane: Plane, activeBuildingId: number, hideAllRoofs: boolean): void {
    this.activePlane = activePlane;
    this.activeBuildingId = activeBuildingId;
    this.hideAllRoofs = hideAllRoofs;

    this.exteriorPlaneGroups[0].visible = true;
    this.exteriorPlaneGroups[1].visible = true;
    this.exteriorPlaneGroups[2].visible = activePlane >= 2;

    for (const [bId, layer] of this.buildings) {
      const isInside = activeBuildingId !== 0 && bId === activeBuildingId;
      layer.roofGroup.visible = !hideAllRoofs && !isInside;
      for (let p = 0; p < 3; p++) {
        layer.planeGroups[p].visible = isInside ? p <= activePlane : true;
      }
    }
  }

  public update(
    dt: number,
    focusX?: number,
    focusZ?: number,
    cameraPos?: Vector3,
    focusPoint?: Vector3
  ): void {
    const rate = 1 - Math.exp(-15 * Math.min(dt, 0.1));
    const cullDist = 132;
    const hasFocus = focusX !== undefined && focusZ !== undefined;
    const allowShadows = this.graphicsQuality !== 'classic_2007';

    for (const door of this.doorsById.values()) {
      const diff = door.targetYaw - door.currentYaw;
      if (Math.abs(diff) > 0.002) {
        door.currentYaw += diff * rate;
        door.pivot.rotation.y = door.currentYaw;
      } else if (door.currentYaw !== door.targetYaw) {
        door.currentYaw = door.targetYaw;
        door.pivot.rotation.y = door.currentYaw;
      }
      if (hasFocus) {
        const dx = door.worldCenter.x - focusX;
        const dz = door.worldCenter.z - focusZ;
        const dSq = dx * dx + dz * dz;
        const doorVis = dSq <= cullDist * cullDist;
        door.pivot.visible = doorVis;
        const wantDoorShadow = doorVis && allowShadows && dSq <= 42 * 42;
        for (let i = 0; i < door.leafMeshes.length; i++) {
          door.leafMeshes[i].castShadow = wantDoorShadow;
        }
      }
    }

    if (hasFocus) {
      for (let i = 0; i < this.exteriorWallChunks.length; i++) {
        const ch = this.exteriorWallChunks[i];
        const dx = ch.centerX - focusX;
        const dz = ch.centerZ - focusZ;
        const dSq = dx * dx + dz * dz;
        const visLim = cullDist + ch.radius;
        const vis = dSq <= visLim * visLim;
        ch.mesh.visible = vis;
        const shLim = 42 + ch.radius;
        ch.mesh.castShadow = vis && allowShadows && dSq <= shLim * shLim;
      }

      let checkSightline = false;
      let camToPlayerDist = 0;
      if (cameraPos && focusPoint) {
        tmpRayDir.set(
          focusPoint.x - cameraPos.x,
          focusPoint.y - cameraPos.y,
          focusPoint.z - cameraPos.z
        );
        camToPlayerDist = Math.hypot(tmpRayDir.x, tmpRayDir.y, tmpRayDir.z);
        if (camToPlayerDist > 0.5) {
          tmpRayDir.x /= camToPlayerDist;
          tmpRayDir.y /= camToPlayerDist;
          tmpRayDir.z /= camToPlayerDist;
          tmpRay.set(cameraPos, tmpRayDir);
          checkSightline = true;
        }
      }

      for (const [bId, layer] of this.buildings) {
        const dx = layer.centerX - focusX;
        const dz = layer.centerZ - focusZ;
        const dSq = dx * dx + dz * dz;
        const visLim = cullDist + layer.radius;
        const inRange = dSq <= visLim * visLim;
        const isInside = this.activeBuildingId !== 0 && bId === this.activeBuildingId;

        const shLim = 42 + layer.radius;
        const wantShadow = allowShadows && inRange && dSq <= shLim * shLim;
        if (wantShadow !== layer.lastShadowActive) {
          layer.lastShadowActive = wantShadow;
          for (let i = 0; i < layer.shadowMeshes.length; i++) {
            layer.shadowMeshes[i].castShadow = wantShadow;
          }
        }

        let occludesCamera = false;
        if (inRange && !this.hideAllRoofs && !isInside && checkSightline && layer.roofBounds) {
          if (layer.roofBounds.containsPoint(cameraPos!)) {
            occludesCamera = true;
          } else {
            const hitT = tmpRay.intersectBoxT(layer.roofBounds);
            if (hitT >= 0 && hitT < camToPlayerDist - 0.35) {
              occludesCamera = true;
            }
          }
        }

        layer.roofGroup.visible = inRange && !this.hideAllRoofs && !isInside && !occludesCamera;
        for (let p = 0; p < 3; p++) {
          layer.planeGroups[p].visible = inRange && (isInside || occludesCamera ? p <= this.activePlane : true);
        }
      }
    }
  }

  public isDoorOpen(wallId: number): boolean {
    return this.doorsById.get(wallId)?.isOpen ?? false;
  }

  public getDoorVisuals(): IterableIterator<InteractiveDoorVisual> {
    return this.doorsById.values();
  }

  public getDoorVisualsNear(
    x: number,
    z: number,
    radius: number,
    out: InteractiveDoorVisual[] = []
  ): InteractiveDoorVisual[] {
    out.length = 0;
    const minCX = Math.max(0, Math.floor((x - radius) / 16));
    const maxCX = Math.floor((x + radius) / 16);
    const minCZ = Math.max(0, Math.floor((z - radius) / 16));
    const maxCZ = Math.floor((z + radius) / 16);
    for (let cz = minCZ; cz <= maxCZ; cz++) {
      for (let cx = minCX; cx <= maxCX; cx++) {
        const list = this.doorsByCell.get((cz << 10) | cx);
        if (!list) continue;
        for (let i = 0; i < list.length; i++) out.push(list[i]);
      }
    }
    return out;
  }

  public isOpenDoorOnEdge(plane: Plane, x: number, z: number, edge: 'N' | 'E' | 'S' | 'W'): boolean {
    const door = this.doorsByEdgeKey.get(`${plane}:${x}:${z}:${edge}`);
    return door ? door.isOpen : false;
  }

  public dispose(): void {
    this.unsubAssets?.();
    for (let i = 0; i < this.allPbrMeshes.length; i++) {
      this.allPbrMeshes[i].mesh.destroy({ geometry: true });
    }
    this.allPbrMeshes.length = 0;
    this.group.destroy({ children: true });
  }
}
