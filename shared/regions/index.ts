// Master Registry of All 11 Hand-Authored 1:1.02 Isotropic OSRS F2P Region Modules (`shared/regions/index.ts`)
// Aggregates every RegionModule, ZoneDef, AgilityObstacleDef, NpcSpawnDef, and canonical Anchor/Portal export!

import type { ZoneDef } from '../types.js';
import type { NpcSpawnDef } from '../npcs.js';
import type { AgilityObstacleDef } from '../worldMap.js';
import type { RegionModule } from '../worldBuilder.js';

import { TUTORIAL_ANCHORS, tutorialRegion } from './tutorial.js';
import { LUMBRIDGE_ANCHORS, lumbridgeRegion } from './lumbridge.js';
import { DRAYNOR_ANCHORS, draynorRegion } from './draynor.js';
import {
  FALADOR_ANCHORS,
  FALADOR_MOLE_HILLS,
  FALADOR_WILDLIFE_ANCHORS,
  faladorRegion,
  isFaladorMoleHill,
} from './falador.js';
import {
  ASGARNIA_SOUTH_ANCHORS,
  ASGARNIA_SOUTH_WILDLIFE_ANCHORS,
  asgarniaSouthRegion,
} from './asgarnia_south.js';
import { VARROCK_ANCHORS, varrockRegion } from './varrock.js';
import { BARBARIAN_EDGEVILLE_ANCHORS, barbarianEdgevilleRegion } from './barbarian_edgeville.js';
import { AL_KHARID_PORTALS, alKharidRegion } from './al_kharid.js';
import { KARAMJA_CRANDOR_CORSAIR_PORTALS, karamjaCrandorCorsairRegion } from './karamja_crandor_corsair.js';
import { WILDERNESS_PORTALS, wildernessRegion } from './wilderness.js';
import { ALTAR_PORTALS, DUNGEON_PORTALS, dungeonsRegion } from './dungeons.js';

export {
  TUTORIAL_ANCHORS,
  tutorialRegion,
  LUMBRIDGE_ANCHORS,
  lumbridgeRegion,
  DRAYNOR_ANCHORS,
  draynorRegion,
  FALADOR_ANCHORS,
  FALADOR_MOLE_HILLS,
  FALADOR_WILDLIFE_ANCHORS,
  faladorRegion,
  isFaladorMoleHill,
  ASGARNIA_SOUTH_ANCHORS,
  ASGARNIA_SOUTH_WILDLIFE_ANCHORS,
  asgarniaSouthRegion,
  VARROCK_ANCHORS,
  varrockRegion,
  BARBARIAN_EDGEVILLE_ANCHORS,
  barbarianEdgevilleRegion,
  AL_KHARID_PORTALS,
  alKharidRegion,
  KARAMJA_CRANDOR_CORSAIR_PORTALS,
  karamjaCrandorCorsairRegion,
  WILDERNESS_PORTALS,
  wildernessRegion,
  DUNGEON_PORTALS,
  ALTAR_PORTALS,
  dungeonsRegion,
};

/** Ordered deterministic list of all 11 hand-authored F2P region modules (dungeons last inside void cavern strip). */
export const ALL_REGION_MODULES: readonly RegionModule[] = [
  tutorialRegion,
  lumbridgeRegion,
  draynorRegion,
  faladorRegion,
  asgarniaSouthRegion,
  varrockRegion,
  barbarianEdgevilleRegion,
  alKharidRegion,
  karamjaCrandorCorsairRegion,
  wildernessRegion,
  dungeonsRegion,
];

/** All hand-authored Agility obstacles aggregated across regions (Lumbridge River + Draynor Rooftop). */
export const ALL_REGION_AGILITY_OBSTACLES: readonly AgilityObstacleDef[] = ALL_REGION_MODULES.flatMap(
  (r) => r.agilityObstacles ?? []
);

/**
 * All zones ordered most-specific first (dungeons & altars first, then islands, towns, wilderness,
 * and finally temperate mainland fallback).
 */
export const ALL_REGION_ZONES: readonly ZoneDef[] = [
  ...(dungeonsRegion.zones ?? []),
  ...(tutorialRegion.zones ?? []),
  ...(karamjaCrandorCorsairRegion.zones ?? []),
  ...(faladorRegion.zones ?? []),
  ...(asgarniaSouthRegion.zones ?? []),
  ...(draynorRegion.zones ?? []),
  ...(lumbridgeRegion.zones ?? []),
  ...(alKharidRegion.zones ?? []),
  ...(varrockRegion.zones ?? []),
  ...(barbarianEdgevilleRegion.zones ?? []),
  ...(wildernessRegion.zones ?? []),
  // Fallback outer temperate Misthalin/Ocean catch-all
  {
    id: 'lumbridge',
    name: 'Gielinor',
    minX: 0,
    maxX: 1023,
    minZ: 0,
    maxZ: 1023,
    biome: 'temperate',
    musicTrack: 'harmony',
    skyHex: '#86BFE9',
    fogStart: 58,
    fogEnd: 144,
  },
];

/**
 * Unified, sequentially-ID'd NPC spawn list across ALL 11 hand-authored regions
 * (plus Falador duck pond/moat & Port Sarim/Mudskipper seagull wildlife anchors!).
 */
function buildAllRegionNpcSpawns(): NpcSpawnDef[] {
  const out: NpcSpawnDef[] = [];
  const seenWildlife = new Set<string>();
  let nextId = 1;
  for (const reg of ALL_REGION_MODULES) {
    for (const sp of reg.npcSpawns ?? []) {
      out.push({ ...sp, id: nextId++ });
      seenWildlife.add(`${sp.typeId}:${sp.plane}:${sp.x}:${sp.z}`);
    }
  }
  for (const w of FALADOR_WILDLIFE_ANCHORS) {
    const key = `${w.kind}:${w.plane}:${w.x}:${w.z}`;
    if (seenWildlife.has(key)) continue;
    seenWildlife.add(key);
    out.push({ id: nextId++, typeId: w.kind, x: w.x, z: w.z, plane: w.plane, facing: 0 });
  }
  for (const w of ASGARNIA_SOUTH_WILDLIFE_ANCHORS) {
    const key = `${w.kind}:${w.plane}:${w.x}:${w.z}`;
    if (seenWildlife.has(key)) continue;
    seenWildlife.add(key);
    out.push({ id: nextId++, typeId: w.kind, x: w.x, z: w.z, plane: w.plane, facing: 0 });
  }
  return out;
}

export const ALL_REGION_NPC_SPAWNS: readonly NpcSpawnDef[] = buildAllRegionNpcSpawns();
