import { describe, expect, it } from 'vitest';
import {
  AL_KHARID_SPAWN,
  BARBARIAN_SPAWN,
  CollisionFlag,
  DRAYNOR_SPAWN,
  DUNGEON_PORTALS,
  EDGEVILLE_SPAWN,
  FALADOR_SPAWN,
  KARAMJA_DOCK,
  LUMBRIDGE_SPAWN,
  PLANE_TILE_COUNT,
  PORT_SARIM_DOCK,
  RIMMINGTON_SPAWN,
  TUTORIAL_SPAWN,
  VARROCK_SPAWN,
  WORLD_SIZE,
  buildWorldMap,
} from '../shared/index.js';
import {
  findNearestDryWalkableOnMap,
  isDryWalkableTileOnMap,
  sanitizeC2SMessage,
} from '../server/GameWorld.js';

const map = buildWorldMap();

function chebyshevDist(ax: number, az: number, bx: number, bz: number): number {
  return Math.max(Math.abs(ax - bx), Math.abs(az - bz));
}

describe('Wave 16 — Admin Spectator Mode Safe Direct-Underneath Landing', () => {
  it('Varrock Square (planes 0, 1, 2) lands directly underneath in Varrock (NEVER Lumbridge)', () => {
    for (const plane of [0, 1, 2] as const) {
      const land = findNearestDryWalkableOnMap(map, plane, VARROCK_SPAWN.x, VARROCK_SPAWN.z);
      expect(land.plane).toBe(0);
      expect(chebyshevDist(land.x, land.z, VARROCK_SPAWN.x, VARROCK_SPAWN.z)).toBeLessThanOrEqual(2);
      expect(isDryWalkableTileOnMap(map, land.plane, land.x, land.z)).toBe(true);
      expect(chebyshevDist(land.x, land.z, LUMBRIDGE_SPAWN.x, LUMBRIDGE_SPAWN.z)).toBeGreaterThan(100);
    }
  });

  it('Falador Square (planes 0 and 2) lands directly underneath in Falador', () => {
    for (const plane of [0, 2] as const) {
      const land = findNearestDryWalkableOnMap(map, plane, FALADOR_SPAWN.x, FALADOR_SPAWN.z);
      expect(land.plane).toBe(0);
      expect(chebyshevDist(land.x, land.z, FALADOR_SPAWN.x, FALADOR_SPAWN.z)).toBeLessThanOrEqual(2);
      expect(isDryWalkableTileOnMap(map, land.plane, land.x, land.z)).toBe(true);
    }
  });

  it('All major cities (Draynor, Al Kharid, Edgeville, Barbarian, Port Sarim, Rimmington, Karamja, Tutorial, Lumbridge) land directly underneath', () => {
    const cities = [
      { name: 'Lumbridge', pos: LUMBRIDGE_SPAWN },
      { name: 'Draynor Village', pos: DRAYNOR_SPAWN },
      { name: 'Al Kharid', pos: AL_KHARID_SPAWN },
      { name: 'Edgeville', pos: EDGEVILLE_SPAWN },
      { name: 'Barbarian Village', pos: BARBARIAN_SPAWN },
      { name: 'Port Sarim', pos: PORT_SARIM_DOCK },
      { name: 'Rimmington', pos: RIMMINGTON_SPAWN },
      { name: 'Karamja', pos: KARAMJA_DOCK },
      { name: 'Tutorial Island', pos: TUTORIAL_SPAWN },
    ];
    for (const { pos } of cities) {
      expect(isDryWalkableTileOnMap(map, pos.plane, pos.x, pos.z)).toBe(true);
      const land = findNearestDryWalkableOnMap(map, pos.plane, pos.x, pos.z);
      expect(land.plane).toBe(0);
      expect(chebyshevDist(land.x, land.z, pos.x, pos.z)).toBeLessThanOrEqual(2);
      expect(isDryWalkableTileOnMap(map, land.plane, land.x, land.z)).toBe(true);
    }
  });

  it('Lumbridge Castle 2F (plane 1) lands cleanly on 2F (plane 1) instead of dropping through the floor', () => {
    const castle2f = { plane: 1 as const, x: 444, z: 825 };
    expect(isDryWalkableTileOnMap(map, castle2f.plane, castle2f.x, castle2f.z)).toBe(true);
    const land = findNearestDryWalkableOnMap(map, castle2f.plane, castle2f.x, castle2f.z);
    expect(land.plane).toBe(1);
    expect(chebyshevDist(land.x, land.z, castle2f.x, castle2f.z)).toBeLessThanOrEqual(1);
  });

  it('Lumbridge Bridge lands directly on the bridge (plane 0, dist <= 1)', () => {
    const bridge = { plane: 0 as const, x: 467, z: 804 };
    expect(map.bridgeTiles[bridge.z * WORLD_SIZE + bridge.x]).toBeGreaterThan(0);
    expect(isDryWalkableTileOnMap(map, bridge.plane, bridge.x, bridge.z)).toBe(true);
    const land = findNearestDryWalkableOnMap(map, bridge.plane, bridge.x, bridge.z);
    expect(land.plane).toBe(0);
    expect(chebyshevDist(land.x, land.z, bridge.x, bridge.z)).toBeLessThanOrEqual(1);
  });

  it('Middle of River Lum and Port Sarim / Karamja Ocean land on nearest dry shore (NOT Lumbridge spawn)', () => {
    // 1) Port Sarim / Karamja coastal ocean — far from Lumbridge
    const ocean = { plane: 0 as const, x: 255, z: 865 };
    expect(isDryWalkableTileOnMap(map, ocean.plane, ocean.x, ocean.z)).toBe(false);
    const oceanLand = findNearestDryWalkableOnMap(map, ocean.plane, ocean.x, ocean.z);
    expect(oceanLand.plane).toBe(0);
    expect(isDryWalkableTileOnMap(map, oceanLand.plane, oceanLand.x, oceanLand.z)).toBe(true);
    expect(chebyshevDist(oceanLand.x, oceanLand.z, ocean.x, ocean.z)).toBeLessThanOrEqual(20);
    expect(chebyshevDist(oceanLand.x, oceanLand.z, LUMBRIDGE_SPAWN.x, LUMBRIDGE_SPAWN.z)).toBeGreaterThan(100);

    // 2) Find an authentic River Lum water tile north of Lumbridge Bridge and verify dry shore snap
    let riverX = -1;
    let riverZ = -1;
    for (let z = 770; z <= 795 && riverX < 0; z++) {
      for (let x = 455; x <= 480; x++) {
        const idx = z * WORLD_SIZE + x;
        if ((map.collision[idx] & CollisionFlag.WATER) !== 0 && map.bridgeTiles[idx] === 0) {
          riverX = x;
          riverZ = z;
          break;
        }
      }
    }
    expect(riverX).toBeGreaterThan(0);
    expect(isDryWalkableTileOnMap(map, 0, riverX, riverZ)).toBe(false);
    const riverLand = findNearestDryWalkableOnMap(map, 0, riverX, riverZ);
    expect(riverLand.plane).toBe(0);
    expect(isDryWalkableTileOnMap(map, riverLand.plane, riverLand.x, riverLand.z)).toBe(true);
    expect(chebyshevDist(riverLand.x, riverLand.z, riverX, riverZ)).toBeLessThanOrEqual(12);
    expect(map.collision[riverLand.plane * PLANE_TILE_COUNT + riverLand.z * WORLD_SIZE + riverLand.x] & CollisionFlag.WATER).toBe(0);
  });

  it('Underground dungeon (x >= 816) lands directly underneath inside the dungeon', () => {
    const cave = DUNGEON_PORTALS.tutorialCave.entry;
    expect(cave.x).toBeGreaterThanOrEqual(816);
    expect(isDryWalkableTileOnMap(map, cave.plane, cave.x, cave.z)).toBe(true);
    const land = findNearestDryWalkableOnMap(map, cave.plane, cave.x, cave.z);
    expect(land.plane).toBe(cave.plane);
    expect(land.x).toBeGreaterThanOrEqual(816);
    expect(chebyshevDist(land.x, land.z, cave.x, cave.z)).toBeLessThanOrEqual(1);
  });

  it('sanitizeC2SMessage preserves optional finite landing coordinates on toggle_spectator', () => {
    const clean = sanitizeC2SMessage({
      t: 'toggle_spectator',
      enabled: false,
      x: 448.4,
      z: 589.2,
      plane: 2,
    });
    expect(clean).toEqual({
      t: 'toggle_spectator',
      enabled: false,
      x: 448.4,
      z: 589.2,
      plane: 2,
    });

    // Rejects invalid plane or non-boolean enabled cleanly
    expect(sanitizeC2SMessage({ t: 'toggle_spectator', enabled: false, plane: 9 })).toBeNull();
    expect(sanitizeC2SMessage({ t: 'toggle_spectator', enabled: 'no' })).toBeNull();
  });
});
