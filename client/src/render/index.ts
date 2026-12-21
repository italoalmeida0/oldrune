// Barrel exports for PixiJS 3D (@pixi/3d) HDOS (2008-2010 RS HD) + Classic 2007 OSRS 3D Engine (`client/src/render/`)

export { GameRenderer } from './GameRenderer.js';
export type {
  GameRendererOptions,
  GroundMarkerDef,
  OsrsCameraDebugHandle,
  PickHit,
  PointerWorldEvent,
  QuestBeaconTarget,
  RenderStats,
  RendererSettings,
  RuneLitePluginSettings,
  ShortestPathOptions,
} from './GameRenderer.js';
export { ShortestPathFinder } from './ShortestPathFinder.js';

export { SceneManager } from './SceneManager.js';
export type { CameraConfig, OsrsCameraOverride, OsrsCameraState, ScreenProjectionOut } from './SceneManager.js';

export { HdosTextureLibrary } from './hdosTextures.js';
export type { HdosPbrTextureSet, HdosTextureId } from './hdosTextures.js';

export {
  DynamicLightPool,
  HdosSkyDome,
  classicWaterBit,
  createClassicWaterMaterial,
  createEndlessHorizonSkirt,
  createHdosHdrCubeTexture,
  createHdosWaterShaderMaterial,
  hdosSkyDomeBit,
  hdosWaterBit,
  resolveBiomeAtmosphere,
} from './SkyAndWater.js';
export type {
  BiomeAtmosphere,
  ClassicWaterMaterialHandle,
  HdosWaterShaderHandle,
  WarmLightEmitter,
} from './SkyAndWater.js';

export { AssetLoader, extractSourceParts } from './AssetLoader.js';
export type {
  EquipmentMeshAsset,
  ExtractedMeshPart,
  HumanBaseAsset,
  NpcModelAsset,
  WorldModelAsset,
} from './AssetLoader.js';

export { TerrainRenderer } from './TerrainRenderer.js';
export { ArchitectureRenderer } from './ArchitectureRenderer.js';
export type { InteractiveDoorVisual } from './ArchitectureRenderer.js';
export { WorldPropRenderer } from './WorldPropRenderer.js';
export { GroundScatterRenderer } from './GroundScatterRenderer.js';
export { CharacterRenderer, osrsFacingToYaw } from './CharacterRenderer.js';
export type {
  HomeTeleportPhase,
  HomeTeleportPhaseCallback,
  MakeoverPreviewController,
  TrackedPlayerVisual,
} from './CharacterRenderer.js';
export { NpcRenderer } from './NpcRenderer.js';
export type { TrackedNpcVisual } from './NpcRenderer.js';
export { GroundItemRenderer } from './GroundItemRenderer.js';
export type { TrackedGroundItemVisual } from './GroundItemRenderer.js';
export { VfxRenderer } from './VfxRenderer.js';
export type { ActionVfxKind } from './VfxRenderer.js';
export { OverlayCanvas } from './OverlayCanvas.js';

export {
  ClipCrossFader,
  OSRS_SOCKET_NAMES,
  applyVerticalGradientToBuffers,
  buffersToGeometry3D,
  createBoneSocketRig,
  createHdosPbrMaterial,
  createPrimitiveBuffers,
  createUnlitMaterial,
  extractRawBuffers,
  getBlobShadowResources,
  getSoftParticleTexture,
  hexToLinearTuple,
  hexToRgbNumber,
  hexToSrgbTuple,
  lerpRgbTuple,
  mergeRawBuffers,
  multiplyBuffersColor,
  normalizeGltfMaterial,
  osrsFoliageSwayBit,
  osrsInstanceTintBit,
  osrsPropInstanceTintBit,
  rgbTupleToHex,
  syncBoneSockets,
  transformRawBuffers,
} from './materials.js';
export type {
  BoneSocketRig,
  GraphicsQuality,
  OsrsSocketName,
  RawMeshBuffers,
} from './materials.js';
