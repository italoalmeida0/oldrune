// Hand-Authored Region Module [R01]: Tutorial Island (`x: 695..785, z: 952..1012`)
// Organic C-shaped coastal island traced directly off `/tmp/osrs-refs/grid-crops/z14_tutorial_island_grid.png`
// & real 3D OSRS Tutorial Island structure renders (`z14-*.png`).
// Preserves all 9 Stages / 26 Tutorial Island steps, doors, tags & exports `TUTORIAL_ANCHORS`!

import {
  CollisionFlag,
  FULL_WALK_BLOCK,
  Plane,
  TileOverlay,
  TileUnderlay,
  WORLD_SIZE,
  ZoneDef,
} from '../types.js';
import { NpcSpawnDef } from '../npcs.js';
import { RegionModule, TreeSpec, WorldBuilder } from '../worldBuilder.js';

/** Canonical Tutorial Island anchors exported for `shared/quests.ts` & `server/systems/tutorial.ts`. */
export const TUTORIAL_ANCHORS = {
  spawn: { x: 717, z: 968, plane: 0 as Plane },
  guide: { x: 717, z: 966, plane: 0 as Plane },
  guideDoor: { x: 720, z: 968, plane: 0 as Plane },
  survivalExpert: { x: 729, z: 980, plane: 0 as Plane },
  tree: { x: 724, z: 974, plane: 0 as Plane },
  fishingSpot: { x: 733, z: 984, plane: 0 as Plane },
  survivalGate: { x: 720, z: 984, plane: 0 as Plane },
  chef: { x: 712, z: 982, plane: 0 as Plane },
  chefRange: { x: 709, z: 980, plane: 0 as Plane },
  chefEntryDoor: { x: 717, z: 986, plane: 0 as Plane },
  chefSouthDoor: { x: 707, z: 982, plane: 0 as Plane },
  questGuide: { x: 730, z: 966, plane: 0 as Plane },
  questDoor: { x: 728, z: 972, plane: 0 as Plane },
  cavernLadderDown: { x: 733, z: 965, plane: 0 as Plane },
  // Underground Tutorial Cave anchors inside CAVERN_REGION_BOUNDS (`shared/regions/dungeons.ts`)
  miningInstructor: { x: 850, z: 26, plane: 0 as Plane },
  tinRock: { x: 845, z: 30, plane: 0 as Plane },
  copperRock: { x: 854, z: 30, plane: 0 as Plane },
  furnace: { x: 849, z: 36, plane: 0 as Plane },
  anvil: { x: 854, z: 36, plane: 0 as Plane },
  cavernGate: { x: 861, z: 32, plane: 0 as Plane },
  combatInstructor: { x: 868, z: 28, plane: 0 as Plane },
  ratGate: { x: 870, z: 36, plane: 0 as Plane },
  cavernLadderUp: { x: 878, z: 46, plane: 0 as Plane },
  // Surface return inside Tutorial Island Bank Hall
  cavernExitArrival: { x: 747, z: 972, plane: 0 as Plane },
  bankBooth: { x: 747, z: 967, plane: 0 as Plane },
  accountGuideDoor: { x: 752, z: 970, plane: 0 as Plane },
  accountGuide: { x: 756, z: 970, plane: 0 as Plane },
  bankExitDoor: { x: 756, z: 974, plane: 0 as Plane },
  chapelEntryDoor: { x: 752, z: 980, plane: 0 as Plane },
  brotherBrace: { x: 752, z: 984, plane: 0 as Plane },
  chapelExitDoor: { x: 746, z: 986, plane: 0 as Plane },
  magicInstructor: { x: 766, z: 997, plane: 0 as Plane },
  chickenPen: { x: 756, z: 998, plane: 0 as Plane },
} as const;

/** Smooth organic C-shaped coastal island SDF matching `z14_tutorial_island_grid.png`. */
function isMainIslandLand(x: number, z: number): boolean {
  // Composite organic lobes forming Tutorial Island's iconic C-shape with central-south cove & SE headland
  const dx = (x - 739) / 36.5;
  const dz = (z - 984) / 24.5;
  const ang = Math.atan2(dz, dx);
  const wobble =
    0.09 * Math.sin(ang * 3 + 0.6) +
    0.06 * Math.cos(ang * 5 - 0.8) +
    0.04 * Math.sin(ang * 7 + 1.3);
  const baseInside = Math.hypot(dx, dz) <= 1.0 + wobble;

  // Carve authentic coastal inlets so the island is organic (NOT a smooth oval egg!)
  // 1) North-central rocky bay north of Quest House
  const northBay = Math.hypot((x - 736) / 10, (z - 957) / 4.5) < 1.0;
  // 2) Gentle west cove well offshore of Master Chef's Kitchen & north coastal trail
  const westInlet = Math.hypot((x - 696) / 4.5, (z - 975) / 5.0) < 1.0;
  // 3) SW coastal bay south of Master Chef
  const swBay = Math.hypot((x - 703) / 8.5, (z - 1002) / 7.5) < 1.0;
  // 4) South-central lagoon inlet below Survival Pond / Chapel
  const southCove = Math.hypot((x - 738) / 12.5, (z - 1007) / 6.2) < 1.0;
  // 5) East cove between Bank headland & Magic Instructor peninsula
  const eastCove = Math.hypot((x - 774) / 8.5, (z - 982) / 7.5) < 1.0;

  // Add SE Magic Instructor coastal peninsula, SW lobe, West Chef shoreline & NW/NE headlands
  const sePeninsula = Math.hypot((x - 767) / 13.5, (z - 997) / 9.0) <= 1.0;
  const swLobe = Math.hypot((x - 721) / 11.5, (z - 1002) / 7.5) <= 1.0;
  const westChefShore = Math.hypot((x - 709) / 8.0, (z - 982) / 11.5) <= 1.0;
  const nwHeadland = Math.hypot((x - 716) / 14.5, (z - 968) / 9.5) <= 1.0;
  const neBankHill = Math.hypot((x - 753) / 13.0, (z - 970) / 10.0) <= 1.0;

  return (
    ((baseInside && !northBay && !westInlet && !swBay && !southCove && !eastCove) ||
      sePeninsula ||
      swLobe ||
      westChefShore ||
      nwHeadland ||
      neBankHill) &&
    x >= 700 &&
    x <= 779 &&
    z >= 958 &&
    z <= 1008
  );
}

/** Scenic offshore sandbars & rocky islets around Tutorial Island (visible in `z14-*.png`). */
function isOffshoreIslet(x: number, z: number): boolean {
  const islets: readonly [number, number, number, number][] = [
    [699, 960, 2.0, 1.6],
    [720, 956, 2.4, 1.4],
    [773, 968, 2.4, 2.0],
    [777, 981, 2.2, 1.8],
    [703, 998, 2.5, 1.9],
    [744, 1009, 2.4, 1.5],
  ];
  for (const [ix, iz, rx, rz] of islets) {
    if (Math.hypot((x - ix) / rx, (z - iz) / rz) <= 1.0) return true;
  }
  return false;
}

/** Paints a crisp 1- or 2-tile curved Tutorial Island dirt footpath without slab bloat. */
function paintCrispPath(
  wb: WorldBuilder,
  waypoints: readonly [number, number][],
  overlay: number,
  width: 1 | 2 = 2
): void {
  const shift = width === 2 ? 0.5 : 0;
  const rad = width === 1 ? 0.52 : 0.78;
  const ceilR = Math.ceil(rad + 1);
  for (let i = 0; i < waypoints.length - 1; i++) {
    const [x1, z1] = waypoints[i];
    const [x2, z2] = waypoints[i + 1];
    const steps = Math.max(Math.abs(x2 - x1), Math.abs(z2 - z1), 1) * 3;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const cx = x1 + (x2 - x1) * t + shift;
      const cz = z1 + (z2 - z1) * t + shift;
      for (let dz = -ceilR; dz <= ceilR; dz++) {
        for (let dx = -ceilR; dx <= ceilR; dx++) {
          const tx = Math.round(cx + dx);
          const tz = Math.round(cz + dz);
          if (tx < 0 || tz < 0 || tx >= WORLD_SIZE || tz >= WORLD_SIZE) continue;
          if (Math.hypot(tx - cx, tz - cz) > rad) continue;
          const idx = tz * WORLD_SIZE + tx;
          if (wb.collision[idx] & CollisionFlag.WATER) continue;
          if (wb.buildingIds[idx] !== 0) continue;
          wb.overlays[idx] = overlay;
          wb.overlayShapes[idx] = 1;
        }
      }
    }
  }
}

const TUTORIAL_ZONES: readonly ZoneDef[] = [
  {
    id: 'tutorial_island',
    name: 'Tutorial Island',
    minX: 695,
    maxX: 785,
    minZ: 952,
    maxZ: 1012,
    biome: 'island',
    musicTrack: 'newbie_melody',
    skyHex: '#84C0EC',
    fogStart: 58,
    fogEnd: 142,
  },
];

let nextTutSpawnId = 1000;
function tsp(
  typeId: string,
  x: number,
  z: number,
  plane: Plane = 0,
  facing = 0,
  tutorialTag?: string
): NpcSpawnDef {
  return { id: nextTutSpawnId++, typeId, x, z, plane, facing, tutorialTag };
}

const TUTORIAL_NPC_SPAWNS: readonly NpcSpawnDef[] = [
  // Stage 1: Gielinor Guide inside NW Cottage
  tsp('gielinor_guide', TUTORIAL_ANCHORS.guide.x, TUTORIAL_ANCHORS.guide.z, 0, 0, 'stage1'),
  // Stage 2: Survival Expert in central lakeside glade
  tsp('survival_expert', TUTORIAL_ANCHORS.survivalExpert.x, TUTORIAL_ANCHORS.survivalExpert.z, 0, 64, 'stage2'),
  // Stage 3: Master Chef inside L-shaped Kitchen
  tsp('master_chef', TUTORIAL_ANCHORS.chef.x, TUTORIAL_ANCHORS.chef.z, 0, 192, 'stage3'),
  // Stage 4: Quest Guide inside Cream-Plaster L-shaped House
  tsp('quest_guide', TUTORIAL_ANCHORS.questGuide.x, TUTORIAL_ANCHORS.questGuide.z, 0, 0, 'stage4'),
  // Stage 7: Banker & Account Guide inside Clock-Tower Bank
  tsp('banker', 747, 965, 0, 0, 'stage7'),
  tsp('account_guide', TUTORIAL_ANCHORS.accountGuide.x, TUTORIAL_ANCHORS.accountGuide.z, 0, 64, 'stage7'),
  // Stage 8: Brother Brace inside Chapel
  tsp('brother_brace', TUTORIAL_ANCHORS.brotherBrace.x, TUTORIAL_ANCHORS.brotherBrace.z, 0, 64, 'stage8'),
  // Stage 9: Magic Instructor & 3 Chickens in fenced Magic Pen
  tsp('magic_instructor', TUTORIAL_ANCHORS.magicInstructor.x, TUTORIAL_ANCHORS.magicInstructor.z, 0, 64, 'stage9'),
  tsp('chicken', 755, 997, 0, 192, 'tutorial_chicken'),
  tsp('chicken', 757, 998, 0, 192, 'tutorial_chicken'),
  tsp('chicken', 756, 1000, 0, 192, 'tutorial_chicken'),
];

export const tutorialRegion: RegionModule = {
  id: 'tutorial',
  name: 'Tutorial Island',
  bounds: { minX: 695, maxX: 785, minZ: 952, maxZ: 1012 },
  zones: TUTORIAL_ZONES,
  npcSpawns: TUTORIAL_NPC_SPAWNS,

  build(wb: WorldBuilder): void {
    const { minX, maxX, minZ, maxZ } = this.bounds;
    wb.markHandAuthored(minX, minZ, maxX, maxZ);

    // ------------------------------------------------------------------------
    // 1. SCULPT ORGANIC C-SHAPED COASTAL ISLAND + OFFSHORE ISLETS + SHORE SAND
    // ------------------------------------------------------------------------
    for (let z = minZ; z <= maxZ; z++) {
      for (let x = minX; x <= maxX; x++) {
        const idx = z * WORLD_SIZE + x;
        const land = isMainIslandLand(x, z);
        const islet = !land && isOffshoreIslet(x, z);
        if (land || islet) {
          // Check if coastal edge tile (any 4-neighbor is ocean -> warm beach verge!)
          const isCoast =
            land &&
            (!isMainIslandLand(x - 1, z) ||
              !isMainIslandLand(x + 1, z) ||
              !isMainIslandLand(x, z - 1) ||
              !isMainIslandLand(x, z + 1));
          const grassKind =
            isCoast || islet
              ? TileUnderlay.DIRT_EARTH
              : ((x * 3 + z * 5) & 7) < 3
                ? TileUnderlay.GRASS_MEADOW
                : TileUnderlay.GRASS_LUMBRIDGE;
          wb.underlays[idx] = grassKind;
          wb.overlays[idx] = TileOverlay.NONE;
          wb.overlayShapes[idx] = 0;
          wb.collision[idx] &= ~FULL_WALK_BLOCK;
          if (islet) {
            wb.collision[idx] |= CollisionFlag.UNWALKABLE; // Scenic offshore rock/sandbars
          }
        } else {
          wb.underlays[idx] = TileUnderlay.WATER_BED;
          wb.overlays[idx] = TileOverlay.WATER_OCEAN;
          wb.overlayShapes[idx] = 1;
          wb.collision[idx] |= CollisionFlag.WATER;
        }
      }
    }

    // ------------------------------------------------------------------------
    // 2. SURVIVAL EXPERT'S NATURAL FISHING POND + SLEEK WOODEN FOOTBRIDGE
    // ------------------------------------------------------------------------
    wb.setWaterEllipse(735, 988, 4.6, 4.4, TileOverlay.WATER_RIVER, TileUnderlay.GRASS_LUMBRIDGE);
    // Ensure north fishing spot cove `(733, 984)` & `(737, 985)` are smooth pond water directly reachable from dry shore!
    wb.fillRect(0, 733, 984, 734, 985, TileUnderlay.WATER_BED, TileOverlay.WATER_RIVER, true);
    for (let pz = 984; pz <= 985; pz++) {
      for (let px = 733; px <= 734; px++) {
        wb.collision[pz * WORLD_SIZE + px] |= CollisionFlag.WATER;
      }
    }
    // Keep `(737, 984)` & `(732, 984)` convex dry fishing bank tiles well above waterY so boots never dip!
    wb.fillRect(0, 736, 984, 737, 984, TileUnderlay.GRASS_LUMBRIDGE, TileOverlay.NONE, true);
    wb.collision[984 * WORLD_SIZE + 736] &= ~CollisionFlag.WATER;
    wb.collision[984 * WORLD_SIZE + 737] &= ~CollisionFlag.WATER;
    // Sleek 1-tile wooden plank footbridge across the southern cove of Survival Pond
    wb.paintBridge(731, 991, 739, 991, TileOverlay.TIMBER_PLANK, 1);

    // ------------------------------------------------------------------------
    // 2b. WAVE 14 11/10 SMOOTH ROLLING TUTORIAL ISLAND TOPOGRAPHY
    //     Gentle sunlit coastal slopes & scenic hilltop terraces (`maxStep <= 0.45m` everywhere!)
    // ------------------------------------------------------------------------
    // 1) Gentle sunlit coastal island plateau (+0.44m inset from shore w/ 5-tile beach taper -> <=0.34m/tile!)
    wb.sculptPlateau(705, 963, 773, 1003, 0.44, { apron: 5, mode: 'set', falloff: 'smooth' });
    // Gentle sloped southern cove descent toward the moored lagoon skiff (738, 1006)
    wb.sculptValley(738, 1005, 8, 5, 0.18, { flatFloorRatio: 0.25, minFloorY: 0.18, falloff: 'smooth' });
    // Low wave-washed rocky offshore islets (+0.22m sea-stacks — flat tops for coastal boulders!)
    for (const [ix, iz, rx, rz] of [
      [699, 960, 2.8, 2.4],
      [720, 956, 3.2, 2.4],
      [773, 968, 3.2, 2.8],
      [777, 981, 3.0, 2.5],
      [703, 998, 3.2, 2.6],
      [744, 1009, 3.2, 2.4],
    ] as const) {
      wb.sculptHill(ix, iz, rx, rz, 0.22, { mode: 'set', flatTopRatio: 0.55, falloff: 'smooth' });
    }
    // 2) Stage 2 — Survival Expert clearing (+0.67m), recessed Survival Pond (waterY = +0.16m),
    //    island-wide dry coastal rim (>= +0.04m, +0.22m dry above ocean -0.18m so ZERO dry walkable
    //    coastal tiles ever dip below +0.02m!), and extra-raised Survival Pond north fishing bank rim (>= +0.34m)!
    wb.sculptPlateau(723, 976, 742, 994, 0.67, { apron: 5, mode: 'max', falloff: 'smooth' });
    wb.setWaterBasinHeight(729, 983, 741, 994, 0.16);
    wb.setDryBankRim(695, 952, 785, 1012, 0.04);
    wb.setDryBankRim(732, 983, 739, 985, 0.34);
    // 3) Stage 3 — Master Chef west coastal terrace (+0.52m)
    wb.sculptPlateau(707, 978, 718, 990, 0.52, { apron: 4, mode: 'max', falloff: 'smooth' });
    wb.setBuildingTerrace(707, 978, 717, 990, 0.52, 2);
    // 4) Stages 4, 7 & 8 — Quest Guide, Clock-Tower Bank & Brother Brace Chapel gentle eastern ridge (+0.60m)
    wb.sculptPlateau(726, 964, 759, 975, 0.60, { apron: 4, mode: 'max', falloff: 'smooth' });
    wb.sculptPlateau(746, 975, 759, 988, 0.60, { apron: 4, mode: 'max', falloff: 'smooth' });
    wb.setBuildingTerrace(726, 963, 735, 972, 0.60, 2);
    wb.setBuildingTerrace(744, 964, 759, 976, 0.60, 2);
    wb.setBuildingTerrace(746, 980, 757, 988, 0.60, 2);
    // 5) Stage 9 — Magic Instructor SE headland promontory & Chicken Pen (+0.50m)
    wb.sculptPlateau(753, 993, 773, 1001, 0.50, { apron: 4, mode: 'max', falloff: 'smooth' });
    wb.setBuildingTerrace(760, 993, 774, 1001, 0.50, 2);
    wb.setBuildingTerrace(753, 995, 758, 1001, 0.50, 2);
    // 6) Stage 1 — Scenic Gielinor Guide NW hilltop crown (+0.76m) overlooking the whole island smoothly!
    wb.sculptHill(717, 968, 10, 8, 0.76, { mode: 'max', flatTopRatio: 0.48, falloff: 'smooth' });
    wb.setBuildingTerrace(714, 964, 720, 971, 0.76, 2);
    // 7) Gentle scenic SW grassy knoll (+0.56m)
    wb.sculptHill(718, 999, 8, 5, 0.56, { mode: 'max', flatTopRatio: 0.30, falloff: 'smooth' });

    // ------------------------------------------------------------------------
    // 3. CRISP 2-TILE WINDING DIRT TRAILS CONNECTING ALL 9 TUTORIAL STAGES
    // ------------------------------------------------------------------------
    // Stage 1 -> Stage 2 (Gielinor Guide east door -> Survival Clearing)
    paintCrispPath(
      wb,
      [
        [721, 968],
        [726, 970],
        [729, 976],
        [729, 983],
        [722, 984],
      ],
      TileOverlay.DIRT_PATH,
      2
    );
    // Stage 2 -> Stage 3 (West Gate -> Master Chef's East Door)
    paintCrispPath(
      wb,
      [
        [721, 984],
        [718, 986],
      ],
      TileOverlay.DIRT_PATH,
      2
    );
    // Stage 3 -> Stage 4 (Chef's West Door -> North Coastal Trail -> Quest Guide's House!)
    paintCrispPath(
      wb,
      [
        [706, 982],
        [704, 974],
        [705, 965],
        [709, 961],
        [716, 960],
        [724, 961],
        [724, 972],
        [728, 974],
      ],
      TileOverlay.DIRT_PATH,
      2
    );
    // Stage 7 -> Stage 8 -> Stage 9 (Bank South Door -> Brother Brace Chapel -> Magic House)
    paintCrispPath(
      wb,
      [
        [756, 975],
        [755, 978],
        [752, 979],
      ],
      TileOverlay.DIRT_PATH,
      2
    );
    paintCrispPath(
      wb,
      [
        [745, 986],
        [743, 990],
        [749, 993],
        [758, 992],
        [764, 992],
      ],
      TileOverlay.DIRT_PATH,
      2
    );

    // ------------------------------------------------------------------------
    // 4. STAGE 1 — NW COZY 7x8 GIELINOR GUIDE'S HOUSE (`714..720, 964..971`)
    // ------------------------------------------------------------------------
    wb.buildCompositeStructure({
      name: 'Gielinor Guide House',
      wallKind: 'wall_stone',
      buildingStyle: 'medieval_stone',
      roofStyle: 'tile_gable',
      roofColor: '#7A462C',
      wallColor: '#8B8F94',
      floors: [
        {
          plane: 0,
          shapes: [{ minX: 714, maxX: 720, minZ: 964, maxZ: 971 }],
          floorOverlay: TileOverlay.TIMBER_PLANK,
        },
      ],
      doors: [
        {
          plane: 0,
          x: 720,
          z: 968,
          edge: 'E',
          kind: 'door_wood',
          name: 'Door',
          examine: 'Leads out into the Survival Expert clearing.',
          tutorialGateStep: 2,
        },
      ],
      windows: [
        { plane: 0, x: 716, z: 964, edge: 'N' },
        { plane: 0, x: 719, z: 964, edge: 'N' },
        { plane: 0, x: 716, z: 971, edge: 'S' },
        { plane: 0, x: 719, z: 971, edge: 'S' },
        { plane: 0, x: 714, z: 967, edge: 'W' },
      ],
      autoWindows: false,
      props: [
        { modelId: 'rug_woven_oval', name: 'Compass rug', examine: 'Woven compass rose rug.', x: 717, z: 968, solid: false },
        { modelId: 'fireplace', name: 'Hearth', examine: 'A crackling welcome fire.', x: 714, z: 965, rotation: 1 },
        { modelId: 'bookcase', name: 'Bookcase', examine: 'Adventurer guidebooks.', x: 715, z: 964, rotation: 0 },
        { modelId: 'study_desk_scrolls', name: 'Guide desk', examine: 'Maps and parchment scrolls.', x: 719, z: 965, rotation: 2 },
        { modelId: 'chair', name: 'Oak chair', examine: 'A cozy wooden chair.', x: 719, z: 966, rotation: 0 },
        { modelId: 'table', name: 'Map table', examine: 'Unrolled charts of Gielinor.', x: 714, z: 969 },
        { modelId: 'chair', name: 'Reading stool', examine: 'Wooden stool.', x: 715, z: 969 },
        { modelId: 'potted_plant', name: 'Potted fern', examine: 'Brightens the starting room.', x: 714, z: 971 },
        { modelId: 'potted_plant', name: 'Potted palm', examine: 'Lush corner plant.', x: 720, z: 971 },
        { modelId: 'cupboard_wood', name: 'Cupboard', examine: 'Neatly stacked starter supplies.', x: 715, z: 971, rotation: 2 },
        { modelId: 'banner_wall', name: 'Tutorial tapestry', examine: 'Embroidered golden sun crest.', x: 717, z: 964, solid: false },
        { modelId: 'torch_sconce', name: 'Wall sconce', examine: 'Warm flickering torch.', x: 720, z: 965, solid: false },
        { modelId: 'torch_sconce', name: 'Wall sconce', examine: 'Warm flickering torch.', x: 714, z: 967, solid: false },
      ],
    });
    wb.reserveTile(0, TUTORIAL_ANCHORS.spawn.x, TUTORIAL_ANCHORS.spawn.z, 0);
    wb.reserveTile(0, TUTORIAL_ANCHORS.guide.x, TUTORIAL_ANCHORS.guide.z, 0);

    // ------------------------------------------------------------------------
    // 5. STAGE 2 — SURVIVAL EXPERT CLEARING, CHOPPABLE TREES, POND & WEST GATE
    // ------------------------------------------------------------------------
    wb.addProp({
      modelId: 'campfire',
      category: 'campfire',
      name: 'Campfire',
      examine: 'Cook your freshly caught shrimps here.',
      x: 731,
      z: 980,
      solid: true,
      actions: ['Examine'],
    });
    wb.addProp({ modelId: 'barrel', name: 'Supply barrel', examine: 'Survival provisions.', x: 727, z: 979 });
    wb.addProp({ modelId: 'crate', name: 'Supply crate', examine: 'Axes and tinderboxes.', x: 727, z: 981 });
    wb.addProp({ modelId: 'tree_stump', name: 'Tree stump', examine: 'Freshly chopped timber.', x: 733, z: 977 });
    wb.addProp({ modelId: 'signpost', name: 'Tutorial signpost', examine: 'West: Master Chef | South: Fishing Pond.', x: 724, z: 978 });

    // Tutorial choppable trees (`tutorialTag: 'tutorial_tree'`, 2x2 solid — cleanly off-road!)
    for (const [tx, tz] of [
      [724, 974],
      [732, 973],
      [737, 976],
      [724, 987],
    ] as const) {
      wb.addProp({
        modelId: 'tree_regular',
        category: 'tree',
        name: 'Tree',
        examine: 'Chop this tree down with your Bronze Axe.',
        x: tx,
        z: tz,
        solid: true,
        blocksProjectiles: true,
        actions: ['Chop down', 'Examine'],
        resourceType: 'regular',
        tutorialTag: 'tutorial_tree',
      });
    }

    // Shimmering Net Fishing Spots in Survival Pond water (`tutorialTag: 'tutorial_fishing'`, ZERO tall reeds clipping net!)
    wb.addProp({
      modelId: 'fishing_spot',
      category: 'fishing_spot',
      name: 'Fishing spot',
      examine: 'Catch Raw Shrimps with a Small Fishing Net.',
      x: 733,
      z: 984,
      solid: false,
      actions: ['Net', 'Examine'],
      resourceType: 'net',
      tutorialTag: 'tutorial_fishing',
    });
    wb.addProp({
      modelId: 'fishing_spot',
      category: 'fishing_spot',
      name: 'Fishing spot',
      examine: 'Shimmering pond shrimps.',
      x: 737,
      z: 985,
      solid: false,
      actions: ['Net', 'Examine'],
      resourceType: 'net',
      tutorialTag: 'tutorial_fishing',
    });
    // Pond lily pads & cattail reeds (strictly on southern/eastern non-fishing rim z=988..990!)
    wb.addProp({ modelId: 'lily_pad', name: 'Lily pad', examine: 'Floating green lotus pad.', x: 734, z: 988, solid: false });
    wb.addProp({ modelId: 'lily_pad', name: 'Lily pad', examine: 'Floating lotus pad.', x: 736, z: 988, solid: false });
    wb.addProp({ modelId: 'reeds', name: 'Cattail reeds', examine: 'Swaying lakeside reeds.', x: 731, z: 989, solid: false });
    wb.addProp({ modelId: 'reeds', name: 'Cattail reeds', examine: 'Swaying lakeside reeds.', x: 739, z: 989, solid: false });

    // Wooden Split-Rail Fence + West Gate separating Survival Glade from Master Chef's Kitchen
    // Connects cleanly from Gielinor Guide House south wall (`z=972`) all the way to the south ocean shore (`z=1009`)!
    for (let fz = 972; fz <= 1009; fz++) {
      if ((wb.collision[fz * WORLD_SIZE + 720] & CollisionFlag.WATER) !== 0) continue;
      if (wb.buildingIds[fz * WORLD_SIZE + 720] !== 0 || wb.buildingIds[fz * WORLD_SIZE + 719] !== 0) continue;
      const isGate = fz === 984;
      wb.addWall(0, 720, fz, 'W', isGate ? 'gate_wood' : 'wall_fence', 0, {
        interactive: isGate,
        blocksProjectiles: false,
        name: isGate ? 'Gate' : undefined,
        examine: isGate ? "Leads west to the Master Chef's Kitchen." : 'Sturdy wooden split-rail fence.',
        tutorialGateStep: isGate ? 7 : undefined,
      });
    }

    // ------------------------------------------------------------------------
    // 6. STAGE 3 — L-SHAPED MASTER CHEF'S KITCHEN w/ NW CHIMNEY (`707..717, 978..990`)
    // ------------------------------------------------------------------------
    wb.buildCompositeStructure({
      name: "Master Chef's Kitchen",
      wallKind: 'wall_stone',
      buildingStyle: 'medieval_stone',
      roofStyle: 'tile_gable',
      roofColor: '#7A462C',
      wallColor: '#8B8F94',
      floors: [
        {
          plane: 0,
          // Authentic L-shape matching `z14-Tutorial_Island_kitchen.png`:
          // Main west kitchen (707..713, 978..986) + SE dining/entry wing (712..717, 984..990)
          shapes: [
            { minX: 707, maxX: 713, minZ: 978, maxZ: 986 },
            { minX: 712, maxX: 717, minZ: 984, maxZ: 990 },
          ],
          floorOverlay: TileOverlay.CHECKER_MARBLE,
        },
      ],
      roofParts: [
        { minX: 707, maxX: 713, minZ: 978, maxZ: 986, plane: 0, roofStyle: 'tile_gable', ridgeAxis: 'z', roofColor: '#7A462C' },
        { minX: 712, maxX: 717, minZ: 984, maxZ: 990, plane: 0, roofStyle: 'tile_gable', ridgeAxis: 'x', roofColor: '#7A462C' },
      ],
      // Iconic square grey stone chimney flush outside the NW kitchen wall (clear of west-coast path x=706 & kitchen floor!)
      towers: [
        {
          x: 707.5,
          z: 977.4,
          radius: 0.65,
          heightPlanes: 2,
          shape: 'square',
          capStyle: 'battlement',
          wallStyle: 'medieval_stone',
        },
      ],
      doors: [
        {
          plane: 0,
          x: 717,
          z: 986,
          edge: 'E',
          kind: 'door_wood',
          name: 'Door',
          examine: "Enter the Master Chef's Kitchen.",
          tutorialGateStep: 7,
        },
        {
          plane: 0,
          x: 707,
          z: 982,
          edge: 'W',
          kind: 'door_wood',
          name: 'Door',
          examine: "Follow the north road to the Quest Guide's House.",
          tutorialGateStep: 10,
        },
      ],
      windows: [
        { plane: 0, x: 710, z: 978, edge: 'N' },
        { plane: 0, x: 710, z: 986, edge: 'S' },
        { plane: 0, x: 715, z: 990, edge: 'S' },
        { plane: 0, x: 713, z: 981, edge: 'E' },
      ],
      autoWindows: false,
      props: [
        {
          modelId: 'cooking_range',
          category: 'range',
          name: 'Range',
          examine: 'Bake Bread Dough into fresh golden Bread.',
          x: 709,
          z: 980,
          rotation: 0,
          actions: ['Cook', 'Examine'],
          tutorialTag: 'tutorial_range',
        },
        { modelId: 'flour_sacks', name: 'Flour sacks', examine: 'Fine milled wheat flour.', x: 708, z: 985 },
        { modelId: 'barrel', name: 'Water barrel', examine: 'Fresh baking water.', x: 712, z: 979 },
        { modelId: 'crate', name: 'Pantry crate', examine: 'Chef supplies.', x: 713, z: 979 },
        { modelId: 'shop_shelves_stocked', name: 'Kitchen shelves', examine: 'Pots, bowls, and spices.', x: 713, z: 982, rotation: 3 },
        { modelId: 'cupboard_wood', name: 'Larder cupboard', examine: 'Dry baking ingredients.', x: 716, z: 989, rotation: 2 },
        { modelId: 'table', name: 'Baking table', examine: 'Dusted with flour.', x: 714, z: 987 },
        { modelId: 'chair', name: 'Kitchen stool', examine: 'Wooden stool.', x: 713, z: 989 },
        { modelId: 'table', name: 'Dough bench', examine: 'Freshly kneaded bread dough.', x: 708, z: 983 },
        { modelId: 'barrel', name: 'Yeast cask', examine: 'Warm baking starter.', x: 712, z: 986 },
        { modelId: 'rug_woven_oval', name: 'Kitchen mat', examine: 'Warm braided hearth rug.', x: 710, z: 982, solid: false },
        { modelId: 'rug_woven_oval', name: 'Dining mat', examine: 'Checkered kitchen runner.', x: 715, z: 986, solid: false },
        { modelId: 'torch_sconce', name: 'Kitchen sconce', examine: 'Warm iron wall lamp.', x: 707, z: 980, solid: false },
        { modelId: 'torch_sconce', name: 'Door lantern', examine: 'Warm iron lantern.', x: 717, z: 985, solid: false },
        { modelId: 'torch_sconce', name: 'Dining sconce', examine: 'Warm iron lantern.', x: 717, z: 989, solid: false },
      ],
    });
    wb.reserveTile(0, TUTORIAL_ANCHORS.chef.x, TUTORIAL_ANCHORS.chef.z, 0);

    // ------------------------------------------------------------------------
    // 7. STAGE 4 — L-SHAPED 2F CREAM-PLASTER QUEST GUIDE HOUSE (`726..735, 963..972`)
    // ------------------------------------------------------------------------
    wb.buildCompositeStructure({
      name: "Quest Guide's House",
      wallKind: 'wall_tudor',
      buildingStyle: 'tudor',
      roofStyle: 'hip_tile',
      roofColor: '#7A462C',
      wallColor: '#EFECE2',
      floors: [
        {
          plane: 0,
          // Authentic L-shape matching `z14-Quest_house.png`:
          // Main north block (726..735, 963..968) + SW entry wing (726..730, 968..972)
          shapes: [
            { minX: 726, maxX: 735, minZ: 963, maxZ: 968 },
            { minX: 726, maxX: 730, minZ: 968, maxZ: 972 },
          ],
          floorOverlay: TileOverlay.CHECKER_MARBLE,
          floorPatches: [{ minX: 726, maxX: 730, minZ: 968, maxZ: 972, overlay: TileOverlay.TIMBER_PLANK }],
        },
        {
          plane: 1,
          // 2nd floor upper loft over main L-block (`z14-Quest_house.png`)
          shapes: [{ minX: 726, maxX: 735, minZ: 963, maxZ: 968 }],
          floorOverlay: TileOverlay.TIMBER_PLANK,
        },
      ],
      roofParts: [
        { minX: 726, maxX: 735, minZ: 963, maxZ: 968, plane: 1, roofStyle: 'hip_tile', ridgeAxis: 'x', roofColor: '#7A462C' },
        { minX: 726, maxX: 730, minZ: 968, maxZ: 972, plane: 0, roofStyle: 'hip_tile', ridgeAxis: 'z', roofColor: '#7A462C' },
      ],
      doors: [
        {
          plane: 0,
          x: 728,
          z: 972,
          edge: 'S',
          kind: 'door_wood',
          name: 'Door',
          examine: "Enter the Quest Guide's House.",
          tutorialGateStep: 10,
        },
      ],
      windows: [
        { plane: 0, x: 728, z: 963, edge: 'N' },
        { plane: 0, x: 733, z: 963, edge: 'N' },
        { plane: 0, x: 726, z: 970, edge: 'W' },
        { plane: 0, x: 735, z: 966, edge: 'E' },
        { plane: 1, x: 728, z: 963, edge: 'N' },
        { plane: 1, x: 733, z: 963, edge: 'N' },
        { plane: 1, x: 735, z: 966, edge: 'E' },
      ],
      autoWindows: false,
      props: [
        // P0 Study & Underground Cavern Ladder
        { modelId: 'fireplace', name: 'Study hearth', examine: 'A warm brick fireplace.', x: 727, z: 964, rotation: 0 },
        { modelId: 'bookcase', name: 'Quest archives', examine: 'Scrolls of Gielinor quests.', x: 729, z: 963, rotation: 0 },
        { modelId: 'bookcase', name: 'Adventure tomes', examine: 'Tales of dragons and knights.', x: 732, z: 963, rotation: 0 },
        { modelId: 'rug_woven_oval', name: 'Study rug', examine: 'Cozy woven floor rug.', x: 730, z: 966, solid: false },
        { modelId: 'rug_woven_oval', name: 'Entry mat', examine: 'Welcoming blue wool mat.', x: 728, z: 971, solid: false },
        { modelId: 'study_desk_scrolls', name: 'Quest desk', examine: 'Parchments and quest journals.', x: 727, z: 969, rotation: 1 },
        { modelId: 'chair', name: 'Rocking chair', examine: 'Comfortable questing chair.', x: 729, z: 969 },
        { modelId: 'potted_plant', name: 'Potted plant', examine: 'Fresh indoor greenery.', x: 734, z: 968 },
        { modelId: 'cupboard_wood', name: 'Scroll cupboard', examine: 'Rolled quest maps.', x: 732, z: 968 },
        { modelId: 'torch_sconce', name: 'Study sconce', examine: 'Warm flickering wall torch.', x: 726, z: 966, solid: false },
        { modelId: 'torch_sconce', name: 'Study sconce', examine: 'Warm flickering wall torch.', x: 735, z: 965, solid: false },
        {
          modelId: 'ladder',
          category: 'ladder',
          name: 'Ladder',
          examine: 'Climbs down to the Tutorial Island Mining & Combat Cavern.',
          plane: 0,
          x: 733,
          z: 965,
          actions: ['Climb-down', 'Examine'],
          tutorialTag: 'tutorial_ladder_down',
          transition: {
            kind: 'ladder_down',
            fromPlane: 0,
            fromX: 733,
            fromZ: 965,
            downDest: { plane: 0, x: 846, z: 24 },
            tutorialMinStep: 12,
          },
        },
        // Stairs connecting P0 <-> P1 cozy loft
        {
          modelId: 'spiral_stairs',
          category: 'stairs',
          name: 'Staircase',
          examine: 'Climbs up to the Quest Guide loft.',
          plane: 0,
          x: 734,
          z: 964,
          actions: ['Climb-up', 'Examine'],
          transition: { kind: 'stairs_up', fromPlane: 0, fromX: 734, fromZ: 964, upDest: { plane: 1, x: 733, z: 964 } },
        },
        {
          modelId: 'spiral_stairs',
          category: 'stairs',
          name: 'Staircase',
          examine: 'Descends to the Quest Guide study.',
          plane: 1,
          x: 734,
          z: 964,
          actions: ['Climb-down', 'Examine'],
          transition: { kind: 'stairs_down', fromPlane: 1, fromX: 734, fromZ: 964, downDest: { plane: 0, x: 733, z: 964 } },
        },
        // P1 Handcrafted Quest Historian's Loft (rich bedroom & scholar's study; spiral stair landing (733,964) strictly clear!)
        { modelId: 'rug_woven_oval', name: 'Bedroom wool rug', examine: 'Warm hand-knitted wool rug.', plane: 1, x: 728, z: 966, solid: false },
        { modelId: 'rug_woven_oval', name: "Historian's carpet", examine: 'Crimson and gold study carpet.', plane: 1, x: 731, z: 965, solid: false },
        { modelId: 'bed_medieval', name: "Quest Guide's bed", examine: 'Neatly made oak four-poster bed.', plane: 1, x: 727, z: 964, rotation: 0 },
        { modelId: 'candelabra_stand', name: 'Bedside candelabrum', examine: 'Tall brass candelabrum casting warm golden light.', plane: 1, x: 726, z: 963 },
        { modelId: 'wardrobe', name: 'Oak wardrobe', examine: 'Neatly hung travelling cloaks and satchels.', plane: 1, x: 726, z: 967, rotation: 1 },
        { modelId: 'crate', name: 'Relic chest', examine: 'Scrolls, compasses, and quest keepsakes.', plane: 1, x: 727, z: 968 },
        { modelId: 'bookcase', name: 'Ancient quest chronicles', examine: 'Bound records of heroes across Misthalin.', plane: 1, x: 729, z: 963, rotation: 0 },
        { modelId: 'royal_tapestry_banner', name: 'Quest Point tapestry', examine: 'Embroidered sapphire emblem of Gielinor adventurers.', plane: 1, x: 730, z: 963, solid: false },
        { modelId: 'bookcase', name: 'Lore shelves', examine: 'Ancient Misthalin and Asgarnia lore.', plane: 1, x: 731, z: 963, rotation: 0 },
        { modelId: 'study_desk_scrolls', name: "Historian's study desk", examine: 'Quills, inkwells, and parchment quest logs.', plane: 1, x: 730, z: 967, rotation: 0 },
        { modelId: 'chair', name: "Scholar's reading chair", examine: 'Sturdy carved oak reading chair.', plane: 1, x: 730, z: 966, rotation: 2 },
        { modelId: 'table', name: 'Cartography table', examine: 'Unrolled maps of Lumbridge, Varrock, and Falador.', plane: 1, x: 732, z: 968 },
        { modelId: 'chair', name: "Cartographer's stool", examine: 'Turned wooden study chair.', plane: 1, x: 733, z: 968, rotation: 3 },
        { modelId: 'cupboard_wood', name: 'Scroll cabinet', examine: 'Rolled quest charts and wax seals.', plane: 1, x: 735, z: 968, rotation: 3 },
        { modelId: 'candelabra_stand', name: 'Study candelabrum', examine: 'Warm flickering brass candles.', plane: 1, x: 735, z: 967 },
        { modelId: 'potted_plant', name: 'Loft fern', examine: 'Sunlit potted fern.', plane: 1, x: 735, z: 963 },
        { modelId: 'banner_wall', name: "Adventurer's pennant", examine: 'Azure questing banner.', plane: 1, x: 729, z: 968, solid: false },
        { modelId: 'torch_sconce', name: 'Loft sconce', examine: 'Warm flickering wall lamp.', plane: 1, x: 726, z: 965, solid: false },
        { modelId: 'torch_sconce', name: 'Loft sconce', examine: 'Warm flickering wall lamp.', plane: 1, x: 735, z: 965, solid: false },
      ],
    });
    wb.reserveTile(0, TUTORIAL_ANCHORS.questGuide.x, TUTORIAL_ANCHORS.questGuide.z, 0);

    // ------------------------------------------------------------------------
    // 8. STAGE 7 — CLOCK-TOWER MULTI-WING TUTORIAL BANK & ACCOUNT GUIDE OFFICE
    //    (`744..759, 964..976`, matching `z14-Tutorial_Island_bank.png`!)
    // ------------------------------------------------------------------------
    wb.buildCompositeStructure({
      name: 'Tutorial Island Bank',
      wallKind: 'wall_stone',
      buildingStyle: 'medieval_stone',
      roofStyle: 'tile_gable',
      roofColor: '#7A462C',
      wallColor: '#8B8F94',
      floors: [
        {
          plane: 0,
          // Multi-wing footprint: Main Bank Hall (744..752, 964..974) + East Account Guide Office (753..759, 966..974)
          // + SW Covered Porch Entry Wing (744..748, 975..976)
          shapes: [
            { minX: 744, maxX: 752, minZ: 964, maxZ: 974 },
            { minX: 753, maxX: 759, minZ: 966, maxZ: 974 },
            { minX: 744, maxX: 748, minZ: 975, maxZ: 976 },
          ],
          floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
          floorPatches: [
            { minX: 745, maxX: 751, minZ: 968, maxZ: 972, overlay: TileOverlay.BLUE_CARPET },
            { minX: 753, maxX: 758, minZ: 967, maxZ: 973, overlay: TileOverlay.TIMBER_PLANK },
          ],
        },
      ],
      roofParts: [
        { minX: 744, maxX: 752, minZ: 964, maxZ: 974, plane: 0, roofStyle: 'tile_gable', ridgeAxis: 'z', roofColor: '#7A462C' },
        { minX: 753, maxX: 759, minZ: 966, maxZ: 974, plane: 0, roofStyle: 'tile_gable', ridgeAxis: 'x', roofColor: '#7A462C' },
        { minX: 744, maxX: 748, minZ: 975, maxZ: 976, plane: 0, roofStyle: 'tile_gable', ridgeAxis: 'x', roofColor: '#7A462C' },
      ],
      // Iconic 2-story Clock Tower & NW Weathervane Turret placed cleanly on EXTERIOR wall abutments (ZERO blockage inside Bank or Account Office!)
      towers: [
        {
          x: 760.5,
          z: 965.5,
          radius: 0.9,
          heightPlanes: 2,
          shape: 'square',
          capStyle: 'conical_slate',
          wallStyle: 'medieval_stone',
          capColor: '#6E492A',
        },
        {
          x: 743.5,
          z: 963.5,
          radius: 0.9,
          heightPlanes: 2,
          shape: 'square',
          capStyle: 'conical_slate',
          wallStyle: 'medieval_stone',
          capColor: '#6E492A',
        },
      ],
      doors: [
        {
          plane: 0,
          x: 756,
          z: 974,
          edge: 'S',
          kind: 'door_wood',
          name: 'Door',
          examine: 'Leads south toward Brother Brace and the Chapel.',
          tutorialGateStep: 22,
        },
      ],
      openings: [
        { plane: 0, x: 746, z: 976, edge: 'S' },
        { plane: 0, x: 747, z: 976, edge: 'S' },
      ],
      windows: [
        { plane: 0, x: 746, z: 964, edge: 'N' },
        { plane: 0, x: 750, z: 964, edge: 'N' },
        { plane: 0, x: 756, z: 966, edge: 'N' },
        { plane: 0, x: 759, z: 970, edge: 'E' },
        { plane: 0, x: 750, z: 974, edge: 'S' },
      ],
      autoWindows: false,
      partitions: [
        // Solid stone partition separating Main Bank Hall from Account Guide Office
        // Door at (752, 970, E) gated by `tutorialGateStep: 21`!
        {
          plane: 0,
          axis: 'V',
          fixed: 752,
          from: 966,
          to: 974,
          edge: 'E',
          wallKind: 'wall_stone',
          gaps: [{ at: 970, kind: 'open' }],
        },
      ],
      props: [
        // 3 Bank Booths (`tutorialTag: 'tutorial_bank'`)
        {
          modelId: 'bank_booth',
          category: 'bank_booth',
          name: 'Bank booth',
          examine: 'Access your 400-slot Gielinor Bank.',
          x: 746,
          z: 967,
          rotation: 0,
          actions: ['Bank', 'Examine'],
          tutorialTag: 'tutorial_bank',
        },
        {
          modelId: 'bank_booth',
          category: 'bank_booth',
          name: 'Bank booth',
          examine: 'Access your 400-slot Gielinor Bank.',
          x: 747,
          z: 967,
          rotation: 0,
          actions: ['Bank', 'Examine'],
          tutorialTag: 'tutorial_bank',
        },
        {
          modelId: 'bank_booth',
          category: 'bank_booth',
          name: 'Bank booth',
          examine: 'Access your 400-slot Gielinor Bank.',
          x: 748,
          z: 967,
          rotation: 0,
          actions: ['Bank', 'Examine'],
          tutorialTag: 'tutorial_bank',
        },
        // Bank Hall furnishings (rich cozy lobby — zero empty floor void!)
        { modelId: 'grandfather_clock', name: 'Bank clock', examine: 'Chimes on the Gielinor hour.', x: 751, z: 965 },
        { modelId: 'crate', name: 'Poll booth', examine: 'Cast your vote on Gielinor updates!', x: 745, z: 971 },
        { modelId: 'pillar_stone', name: 'Bank pillar', examine: 'Carved ashlar pillar.', x: 745, z: 974 },
        { modelId: 'potted_plant', name: 'Potted plant', examine: 'Welcoming bank foliage.', x: 751, z: 973 },
        { modelId: 'potted_plant', name: 'Corner fern', examine: 'Polished brass planter.', x: 744, z: 965 },
        { modelId: 'potted_plant', name: 'Porch fern', examine: 'Greets arriving visitors.', x: 748, z: 975 },
        { modelId: 'bench', name: 'Porch bench', examine: 'Wait out of the sea breeze.', x: 744, z: 976, rotation: 1 },
        { modelId: 'bench', name: 'Lobby bench', examine: 'Oak banking hall bench.', x: 751, z: 969, rotation: 3 },
        { modelId: 'table', name: 'Teller desk', examine: 'Inkwells and deposit slips.', x: 749, z: 973 },
        { modelId: 'chair', name: 'Teller stool', examine: 'Sturdy wooden stool.', x: 749, z: 974 },
        { modelId: 'bookcase', name: 'Bank ledgers', examine: 'Heavy iron-bound record books.', x: 744, z: 972 },
        { modelId: 'candelabra_stand', name: 'Brass candelabrum', examine: 'Warm golden bank hall candles.', x: 745, z: 969 },
        { modelId: 'candelabra_stand', name: 'Brass candelabrum', examine: 'Warm golden bank hall candles.', x: 750, z: 969 },
        { modelId: 'royal_tapestry_banner', name: 'Royal Bank Tapestry', examine: 'Crimson and navy bank standard.', x: 749, z: 964, solid: false },
        { modelId: 'crate', name: 'Strongboxes', examine: 'Locked golden deposit boxes.', x: 751, z: 967 },
        { modelId: 'rug_woven_oval', name: 'Bank lobby rug', examine: 'Deep sapphire star carpet.', x: 748, z: 970, solid: false },
        { modelId: 'rug_woven_oval', name: 'Vault mat', examine: 'Gold-trimmed entry rug.', x: 748, z: 972, solid: false },
        { modelId: 'banner_wall', name: 'Bank crest', examine: 'Golden coin emblem of the Bank of Gielinor.', x: 747, z: 964, solid: false },
        { modelId: 'torch_sconce', name: 'Bank sconce', examine: 'Warm wall lantern.', x: 744, z: 969, solid: false },
        { modelId: 'torch_sconce', name: 'Bank sconce', examine: 'Warm wall lantern.', x: 752, z: 967, solid: false },
        { modelId: 'torch_sconce', name: 'Office sconce', examine: 'Warm wall lantern.', x: 759, z: 968, solid: false },
        // Account Guide Office furnishings
        { modelId: 'study_desk_scrolls', name: 'Account ledger desk', examine: 'Security scrolls and account records.', x: 757, z: 968, rotation: 2 },
        { modelId: 'bookcase', name: 'Account archives', examine: 'Stronghold & banking manuals.', x: 754, z: 966 },
        { modelId: 'chair', name: 'Office chair', examine: 'Neatly tucked behind the desk.', x: 758, z: 969 },
        { modelId: 'cupboard_wood', name: 'Filing cupboard', examine: 'Player safety pamphlets.', x: 759, z: 972 },
        { modelId: 'table', name: 'Consultation table', examine: 'Account security guides.', x: 754, z: 972 },
        { modelId: 'chair', name: 'Visitor chair', examine: 'Comfortable oak chair.', x: 755, z: 972 },
        { modelId: 'rug_woven_oval', name: 'Office rug', examine: 'Woven wool rug.', x: 756, z: 970, solid: false },
        { modelId: 'potted_plant', name: 'Office fern', examine: 'Potted greenery.', x: 758, z: 973 },
      ],
    });
    // Explicitly place the `tutorialGateStep: 21` interior door between Bank Hall & Account Guide Office!
    wb.addWall(0, 752, 970, 'E', 'door_wood', 0, {
      interactive: true,
      openByDefault: false,
      name: 'Door',
      examine: 'Inspect your Bank before entering the Account Guide office.',
      tutorialGateStep: 21,
    });
    wb.reserveTile(0, TUTORIAL_ANCHORS.cavernExitArrival.x, TUTORIAL_ANCHORS.cavernExitArrival.z, 0);
    wb.reserveTile(0, TUTORIAL_ANCHORS.accountGuide.x, TUTORIAL_ANCHORS.accountGuide.z, 0);

    // ------------------------------------------------------------------------
    // 9. STAGE 8 — COZY WOODEN-ROOFED BROTHER BRACE CHAPEL (`746..757, 980..988`)
    //    Matching `z14-Tutorial_Island_chapel.png`!
    // ------------------------------------------------------------------------
    wb.buildCompositeStructure({
      name: 'Tutorial Chapel',
      wallKind: 'wall_stone',
      buildingStyle: 'medieval_stone',
      roofStyle: 'tile_gable',
      roofColor: '#7A462C',
      wallColor: '#8B8F94',
      floors: [
        {
          plane: 0,
          shapes: [{ minX: 746, maxX: 757, minZ: 980, maxZ: 988 }],
          floorOverlay: TileOverlay.CASTLE_FLAGSTONE,
          floorPatches: [{ minX: 748, maxX: 755, minZ: 984, maxZ: 984, overlay: TileOverlay.RED_CARPET }],
        },
      ],
      roofParts: [
        { minX: 746, maxX: 757, minZ: 980, maxZ: 988, plane: 0, roofStyle: 'tile_gable', ridgeAxis: 'x', roofColor: '#7A462C' },
      ],
      doors: [
        {
          plane: 0,
          x: 752,
          z: 980,
          edge: 'N',
          kind: 'door_wood',
          name: 'Door',
          examine: "Enter Brother Brace's Chapel.",
          tutorialGateStep: 22,
        },
        {
          plane: 0,
          x: 746,
          z: 986,
          edge: 'W',
          kind: 'door_wood',
          name: 'Door',
          examine: "Follow the path south-east to the Magic Instructor's House.",
          tutorialGateStep: 23,
        },
      ],
      windows: [
        { plane: 0, x: 748, z: 980, edge: 'N', stained: true },
        { plane: 0, x: 755, z: 980, edge: 'N', stained: true },
        { plane: 0, x: 748, z: 988, edge: 'S', stained: true },
        { plane: 0, x: 755, z: 988, edge: 'S', stained: true },
        { plane: 0, x: 757, z: 984, edge: 'E', stained: true },
      ],
      autoWindows: false,
      props: [
        {
          modelId: 'church_altar',
          category: 'altar',
          name: 'Altar',
          examine: 'A sacred Saradomin chapel altar.',
          x: 756,
          z: 984,
          rotation: 3,
          actions: ['Pray-at', 'Examine'],
        },
        { modelId: 'pew', name: 'Chapel pew', examine: 'Polished wooden pew.', x: 748, z: 982, rotation: 1 },
        { modelId: 'pew', name: 'Chapel pew', examine: 'Polished wooden pew.', x: 750, z: 982, rotation: 1 },
        { modelId: 'pew', name: 'Chapel pew', examine: 'Polished wooden pew.', x: 752, z: 982, rotation: 1 },
        { modelId: 'pew', name: 'Chapel pew', examine: 'Polished wooden pew.', x: 747, z: 986, rotation: 1 },
        { modelId: 'pew', name: 'Chapel pew', examine: 'Polished wooden pew.', x: 749, z: 986, rotation: 1 },
        { modelId: 'pew', name: 'Chapel pew', examine: 'Polished wooden pew.', x: 752, z: 986, rotation: 1 },
        { modelId: 'study_desk_scrolls', name: 'Chapel lectern', examine: 'Open prayers of Saradomin.', x: 754, z: 981 },
        { modelId: 'bookcase', name: 'Hymnals', examine: 'Sacred Saradomin texts.', x: 747, z: 981 },
        { modelId: 'potted_plant', name: 'Chapel lily', examine: 'Fragrant white blossoms.', x: 756, z: 981 },
        { modelId: 'potted_plant', name: 'Chapel lily', examine: 'Fragrant white blossoms.', x: 756, z: 987 },
        { modelId: 'candelabra_stand', name: 'Sanctuary candelabrum', examine: 'Tall five-branch golden chapel candelabrum.', x: 755, z: 982 },
        { modelId: 'candelabra_stand', name: 'Sanctuary candelabrum', examine: 'Tall five-branch golden chapel candelabrum.', x: 755, z: 986 },
        { modelId: 'rug_woven_oval', name: 'Nave runner', examine: 'Crimson Saradomin carpet.', x: 751, z: 984, solid: false },
        { modelId: 'banner_wall', name: 'Saradomin banner', examine: 'Blue and gold holy tapestry.', x: 757, z: 981, solid: false },
        { modelId: 'banner_wall', name: 'Saradomin banner', examine: 'Blue and gold holy tapestry.', x: 757, z: 987, solid: false },
        { modelId: 'torch_sconce', name: 'Altar candle', examine: 'Golden flickering glow.', x: 757, z: 982, solid: false },
        { modelId: 'torch_sconce', name: 'Altar candle', examine: 'Golden flickering glow.', x: 757, z: 986, solid: false },
        { modelId: 'torch_sconce', name: 'Nave sconce', examine: 'Warm flickering wall torch.', x: 746, z: 982, solid: false },
        { modelId: 'torch_sconce', name: 'Nave sconce', examine: 'Warm flickering wall torch.', x: 746, z: 988, solid: false },
      ],
    });
    wb.reserveTile(0, TUTORIAL_ANCHORS.brotherBrace.x, TUTORIAL_ANCHORS.brotherBrace.z, 0);

    // ------------------------------------------------------------------------
    // 10. STAGE 9 — V-SHAPED MAGIC INSTRUCTOR HOUSE + TWIN OCTAGONAL GAZEBOS + CHICKEN PEN
    //     Matching `z14-Magic_building.png`!
    // ------------------------------------------------------------------------
    wb.buildCompositeStructure({
      name: "Magic Instructor's House",
      wallKind: 'wall_stone',
      buildingStyle: 'medieval_stone',
      roofStyle: 'tile_gable',
      roofColor: '#7A462C',
      wallColor: '#8B8F94',
      floors: [
        {
          plane: 0,
          // V-shaped angled stone gallery: NW wing (760..767, 993..998) + SE wing (766..774, 996..1001)
          shapes: [
            { minX: 760, maxX: 767, minZ: 993, maxZ: 998 },
            { minX: 766, maxX: 774, minZ: 996, maxZ: 1001 },
          ],
          floorOverlay: TileOverlay.TIMBER_PLANK,
          floorPatches: [{ minX: 762, maxX: 771, minZ: 996, maxZ: 998, overlay: TileOverlay.BLUE_CARPET }],
        },
      ],
      roofParts: [
        { minX: 760, maxX: 767, minZ: 993, maxZ: 998, plane: 0, roofStyle: 'tile_gable', ridgeAxis: 'x', roofColor: '#7A462C' },
        { minX: 766, maxX: 774, minZ: 996, maxZ: 1001, plane: 0, roofStyle: 'tile_gable', ridgeAxis: 'x', roofColor: '#7A462C' },
      ],
      // Twin exterior octagonal corner turrets at NW & SE ends of Magic House (strictly outside interior casting gallery!)
      towers: [
        {
          x: 759.5,
          z: 992.5,
          radius: 0.9,
          heightPlanes: 2,
          shape: 'octagon',
          capStyle: 'conical_slate',
          wallStyle: 'medieval_stone',
          capColor: '#6E492A',
        },
        {
          x: 775.5,
          z: 1001.5,
          radius: 0.9,
          heightPlanes: 2,
          shape: 'octagon',
          capStyle: 'conical_slate',
          wallStyle: 'medieval_stone',
          capColor: '#6E492A',
        },
      ],
      doors: [
        {
          plane: 0,
          x: 764,
          z: 993,
          edge: 'N',
          kind: 'door_wood',
          openByDefault: true,
          name: 'Door',
          examine: "Enter the Magic Instructor's House.",
        },
      ],
      openings: [
        // Open West casting veranda facing the Chicken Pen (clear Wind Strike LOS!)
        { plane: 0, x: 760, z: 996, edge: 'W' },
        { plane: 0, x: 760, z: 997, edge: 'W' },
      ],
      windows: [
        { plane: 0, x: 762, z: 993, edge: 'N' },
        { plane: 0, x: 766, z: 993, edge: 'N' },
        { plane: 0, x: 770, z: 996, edge: 'N' },
        { plane: 0, x: 770, z: 1001, edge: 'S' },
        { plane: 0, x: 763, z: 998, edge: 'S' },
      ],
      autoWindows: false,
      props: [
        { modelId: 'study_desk_scrolls', name: 'Rune lectern', examine: 'Charts of Air and Mind runes.', x: 768, z: 997, rotation: 2 },
        { modelId: 'bookcase', name: 'Spellbook shelves', examine: 'Basic elemental magic tomes.', x: 771, z: 997 },
        { modelId: 'bookcase', name: 'Runecraft notes', examine: 'Introduction to Air and Mind runes.', x: 766, z: 994 },
        { modelId: 'study_desk_scrolls', name: 'Spell desk', examine: 'Wind Strike incantation charts.', x: 762, z: 995 },
        { modelId: 'witch_shelf_ingredients', name: 'Rune shelf', examine: 'Piles of Air and Mind runes.', x: 769, z: 996 },
        { modelId: 'cauldron_witch', name: 'Arcane basin', examine: 'Shimmers with blue runic light.', x: 772, z: 1000 },
        { modelId: 'table', name: 'Enchanting table', examine: 'Crystal orbs and glowing quills.', x: 771, z: 1000 },
        { modelId: 'rug_woven_oval', name: 'Starlight rug', examine: 'Embroidered with magic sigils.', x: 765, z: 996, solid: false },
        { modelId: 'chair', name: 'Wizard chair', examine: 'Carved oak study chair.', x: 769, z: 999 },
        { modelId: 'potted_plant', name: 'Arcane fern', examine: 'Thrives near magic energy.', x: 762, z: 994 },
        { modelId: 'potted_plant', name: 'Starlight fern', examine: 'Glowing emerald fronds.', x: 773, z: 997 },
        { modelId: 'torch_sconce', name: 'Wall torch', examine: 'Casts a warm golden glow.', x: 767, z: 994, solid: false },
        { modelId: 'torch_sconce', name: 'Veranda torch', examine: 'Lights the casting alcove.', x: 761, z: 998, solid: false },
        { modelId: 'torch_sconce', name: 'Gallery torch', examine: 'Warm flickering wall torch.', x: 774, z: 998, solid: false },
        { modelId: 'rug_woven_oval', name: 'Rune rug', examine: 'Deep sapphire weave.', x: 770, z: 999, solid: false },
      ],
    });
    wb.reserveTile(0, TUTORIAL_ANCHORS.magicInstructor.x, TUTORIAL_ANCHORS.magicInstructor.z, 0);
    // Collision-seal all 5 exterior Tutorial Island tower abutment footprints so ZERO players/NPCs clip inside them!
    for (const [tx, tz] of [
      [707, 977],
      [743, 963],
      [760, 965], [760, 966],
      [759, 992],
      [775, 1001],
    ] as const) {
      const idx = tz * WORLD_SIZE + tx;
      wb.collision[idx] |= CollisionFlag.OBJECT_SOLID | CollisionFlag.PROJECTILE_BLOCK;
      wb.occupiedPropTiles[idx] = 1;
      wb.reserveTile(0, tx, tz, 0);
    }

    // Fenced Chicken Pen directly west of Magic Instructor's open casting veranda (`753..758, 995..1001`)
    // Low `wall_fence` blocks movement but NEVER blocks projectiles -> Wind Strike works cleanly over the fence!
    wb.addFencePen(753, 995, 758, 1001, {
      kind: 'wall_fence',
      underlay: TileUnderlay.SOIL_FARM,
    });
    wb.addProp({ modelId: 'hay_bale', name: 'Straw pile', examine: 'Chicken bedding.', x: 754, z: 1000 });

    // ------------------------------------------------------------------------
    // 11. HAND-PLACED COASTAL WOODLANDS, FENCES, FLOWERS & SCENIC CLUTTER
    // ------------------------------------------------------------------------
    // Guiding roadside fences around Bank yard & Magic wildflower approach (cleanly outside b4 Bank!)
    wb.buildCityWallPolyline(0, [[741, 977], [749, 977]], 'wall_fence');
    wb.buildCityWallPolyline(0, [[760, 976], [763, 976], [763, 983]], 'wall_fence');

    const islandTrees: readonly TreeSpec[] = [
      // NW headland around Gielinor Guide (clustered cozy woodland clear of west/north trail!)
      { x: 709, z: 966, kind: 'oak' }, { x: 711, z: 963, kind: 'regular' },
      { x: 712, z: 969, kind: 'regular' }, { x: 717, z: 962, kind: 'oak' },
      { x: 722, z: 963, kind: 'regular' }, { x: 710, z: 973, kind: 'regular' },
      { x: 713, z: 974, kind: 'oak' }, { x: 716, z: 974, kind: 'regular' },
      // SW cove south of Chef's Kitchen
      { x: 706, z: 990, kind: 'oak' }, { x: 709, z: 993, kind: 'regular' },
      { x: 712, z: 994, kind: 'regular' }, { x: 717, z: 997, kind: 'regular' },
      { x: 722, z: 999, kind: 'oak' }, { x: 713, z: 1001, kind: 'oak' },
      { x: 718, z: 1003, kind: 'regular' }, { x: 722, z: 1005, kind: 'regular' },
      { x: 725, z: 994, kind: 'oak' },
      // Central ridge between Quest House & Bank
      { x: 738, z: 963, kind: 'regular' }, { x: 740, z: 966, kind: 'regular' },
      { x: 740, z: 970, kind: 'oak' }, { x: 736, z: 973, kind: 'regular' },
      { x: 740, z: 978, kind: 'regular' }, { x: 737, z: 981, kind: 'oak' },
      { x: 728, z: 997, kind: 'regular' }, { x: 733, z: 1001, kind: 'oak' },
      { x: 742, z: 996, kind: 'oak' }, { x: 744, z: 1002, kind: 'regular' },
      // NE & East cliffs around Bank & Chapel
      { x: 762, z: 965, kind: 'oak' }, { x: 765, z: 968, kind: 'regular' },
      { x: 766, z: 971, kind: 'regular' }, { x: 765, z: 978, kind: 'regular' },
      { x: 760, z: 980, kind: 'oak' }, { x: 763, z: 985, kind: 'regular' },
      { x: 766, z: 986, kind: 'oak' },
      // SE Magic Peninsula fringe
      { x: 768, z: 990, kind: 'regular' }, { x: 773, z: 991, kind: 'oak' },
      { x: 775, z: 994, kind: 'oak' }, { x: 776, z: 998, kind: 'regular' },
      { x: 762, z: 1003, kind: 'regular' }, { x: 767, z: 1004, kind: 'oak' },
      { x: 770, z: 1004, kind: 'regular' }, { x: 750, z: 1003, kind: 'regular' },
    ];
    wb.addTreeGrove(islandTrees);

    // Coastal boulders, wildflowers, bees, mushrooms, roadside lamps, hedges, pond life & lush groves!
    const tutNpcBlocked = new Set<number>();
    for (const n of TUTORIAL_NPC_SPAWNS) {
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        tutNpcBlocked.add((n.z + dz) * WORLD_SIZE + (n.x + dx));
      }
    }
    const tutWallNear = new Set<number>();
    for (const w of wb.walls) {
      if (w.plane !== 0) continue;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        tutWallNear.add((w.z + dz) * WORLD_SIZE + (w.x + dx));
      }
    }
    const canPlaceTutOutdoor = (x: number, z: number, solid: boolean, footprint2x2 = false): boolean => {
      const checkTiles: [number, number][] = [];
      if (footprint2x2) {
        for (let dz = -2; dz <= 1; dz++) for (let dx = -1; dx <= 2; dx++) checkTiles.push([x + dx, z + dz]);
      } else if (solid) {
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) checkTiles.push([x + dx, z + dz]);
      } else {
        checkTiles.push([x, z]);
      }
      for (const [cx, cz] of checkTiles) {
        if (cx < minX + 1 || cx > maxX - 1 || cz < minZ + 1 || cz > maxZ - 1) return false;
        const idx = cz * WORLD_SIZE + cx;
        const isCore = footprint2x2
          ? cx >= x && cx <= x + 1 && cz >= z - 1 && cz <= z
          : cx === x && cz === z;
        if (wb.occupiedPropTiles[idx] !== 0) return false;
        if (solid && (wb.collision[idx] & CollisionFlag.OBJECT_SOLID)) return false;
        if (isCore) {
          if (wb.collision[idx] & FULL_WALK_BLOCK) return false;
          if (wb.buildingIds[idx] !== 0 || wb.reservedTiles[idx] !== 0) return false;
          if (solid) {
            if (wb.overlays[idx] !== TileOverlay.NONE) return false;
            if (tutNpcBlocked.has(idx) || tutWallNear.has(idx)) return false;
          } else {
            if (wb.overlays[idx] === TileOverlay.DIRT_PATH || wb.overlays[idx] === TileOverlay.COBBLESTONE) return false;
          }
        } else if (solid) {
          if (wb.buildingIds[idx] !== 0) return false;
          if (wb.overlays[idx] === TileOverlay.DIRT_PATH) return false;
        }
      }
      return true;
    };

    // Scenic Tutorial Island roadside lanterns, fences, benches, carts, barrels & pond life
    const tutDetails: readonly { x: number; z: number; modelId: string; name: string; examine: string; solid?: boolean; rot?: 0 | 1 | 2 | 3 }[] = [
      { x: 722, z: 966, modelId: 'lamp_post', name: 'Trail lantern', examine: 'Lights the trail out of Gielinor Guide House.' },
      { x: 727, z: 976, modelId: 'lamp_post', name: 'Glade lantern', examine: 'Warms the Survival Expert clearing.' },
      { x: 718, z: 989, modelId: 'lamp_post', name: 'Kitchen lantern', examine: 'Glows outside the Master Chef kitchen.' },
      { x: 725, z: 974, modelId: 'lamp_post', name: 'Quest lantern', examine: 'Marks the Quest Guide doorway.' },
      { x: 753, z: 977, modelId: 'lamp_post', name: 'Bank lantern', examine: 'Lights the lane to Brother Brace Chapel.' },
      { x: 745, z: 991, modelId: 'lamp_post', name: 'Chapel lantern', examine: 'Lights the coastal lane toward Magic House.' },
      { x: 760, z: 990, modelId: 'lamp_post', name: 'Arcane lantern', examine: 'Marks the Magic Instructor veranda.' },
      { x: 730, z: 983, modelId: 'fishing_crates', name: 'Shrimp crates', examine: 'Stacked willow fishing baskets.' },
      { x: 741, z: 984, modelId: 'bench', name: 'Lakeside bench', examine: 'Overlooks Survival Pond.' },
      { x: 734, z: 978, modelId: 'axe_in_stump', name: 'Woodcutter stump', examine: 'A bronze hatchet buried in a log.' },
      { x: 718, z: 982, modelId: 'wooden_cart', name: 'Flour cart', examine: 'Fresh grain bags for the Master Chef.' },
      { x: 716, z: 992, modelId: 'hay_bale', name: 'Golden hay bale', examine: 'Warm sun-dried straw.' },
      { x: 714, z: 992, modelId: 'barrel', name: 'Rain barrel', examine: 'Collects island rainwater.' },
      { x: 742, z: 973, modelId: 'hedge', name: 'Trimmed hedge', examine: 'Frames the Tutorial Bank courtyard.' },
      { x: 742, z: 971, modelId: 'hedge', name: 'Trimmed hedge', examine: 'Frames the Tutorial Bank courtyard.' },
      { x: 760, z: 984, modelId: 'flowerbed_ring', name: 'Chapel garden', examine: 'Peaceful blossoms beside the Chapel.' },
      { x: 706, z: 976, modelId: 'signpost', name: 'North trail post', examine: 'Follow north to the Quest Guide House!' },
      { x: 707, z: 993, modelId: 'mossy_boulder_fern', name: 'Mossy coastal boulder', examine: 'Weathered grey sea rock draped in moss and ferns.' },
      { x: 729, z: 1003, modelId: 'cliff_rock_outcrop', name: 'Shore outcrop', examine: 'Salt-sprayed coastal granite.' },
      { x: 756, z: 1002, modelId: 'mossy_boulder_fern', name: 'Headland boulder', examine: 'Mossy granite rock overlooking the south strait.' },
      { x: 774, z: 991, modelId: 'cliff_rock_outcrop', name: 'Cliff boulder', examine: 'Weathered sandstone outcrop.' },
      { x: 712, z: 998, modelId: 'fallen_log', name: 'Mossy fallen log', examine: 'Gnarled coastal oak trunk with shelf fungi.' },
      { x: 746, z: 998, modelId: 'fallen_log', name: 'Timber log', examine: 'Weathered island oak trunk.' },
      { x: 768, z: 974, modelId: 'fern_clump', name: 'Coastal ferns', examine: 'Lush arching green fern fronds.', solid: false },
      { x: 709, z: 976, modelId: 'fern_clump', name: 'Coastal ferns', examine: 'Lush green coastal foliage.', solid: false },
      { x: 719, z: 994, modelId: 'fern_clump', name: 'Meadow ferns', examine: 'Thick woodland fern cluster.', solid: false },
      { x: 739, z: 995, modelId: 'fern_clump', name: 'Lakeside ferns', examine: 'Grows near Survival Pond.', solid: false },
      { x: 764, z: 990, modelId: 'bush_berry', name: 'Wild berry bush', examine: 'Studded with bright island berries and blossoms.', solid: false },
      { x: 717, z: 988, modelId: 'bush_berry', name: 'Coastal berry shrub', examine: 'Lush dark-emerald shrub with crimson berries.', solid: false },
      { x: 733, z: 990, modelId: 'river_cattails', name: 'Pond cattails', examine: 'Mossy cobbles and swaying mahogany cattails.', solid: false },
      { x: 737, z: 990, modelId: 'river_cattails', name: 'Pond cattails', examine: 'Mossy cobbles and swaying mahogany cattails.', solid: false },
      { x: 732, z: 990, modelId: 'river_cattails', name: 'Pond cattails', examine: 'Swaying pond bank sedge.', solid: false },
      { x: 738, z: 990, modelId: 'river_cattails', name: 'Pond cattails', examine: 'Swaying pond bank sedge.', solid: false },
      { x: 722, z: 969, modelId: 'standing_brazier', name: 'Welcome brazier', examine: 'Warm iron brazier greeting new adventurers.' },
    ];
    for (const d of tutDetails) {
      if (canPlaceTutOutdoor(d.x, d.z, d.solid !== false)) {
        wb.addProp({ modelId: d.modelId, name: d.name, examine: d.examine, x: d.x, z: d.z, solid: d.solid ?? true, rotation: d.rot ?? 0 });
      }
    }
    // Continuous connected roadside wooden rails on Tutorial Island (zero gapped hurdles!)
    for (const [fx1, fx2, fz, label] of [
      [747, 750, 995, 'Roadside rail'],
      [721, 724, 992, 'Pond fence'],
    ] as const) {
      let run: number[] = [];
      for (let x = fx1; x <= fx2; x++) {
        const idx = fz * WORLD_SIZE + x;
        const ok =
          wb.occupiedPropTiles[idx] === 0 &&
          wb.buildingIds[idx] === 0 &&
          wb.reservedTiles[idx] === 0 &&
          (wb.collision[idx] & (FULL_WALK_BLOCK | CollisionFlag.OBJECT_SOLID)) === 0 &&
          wb.overlays[idx] === TileOverlay.NONE &&
          !tutNpcBlocked.has(idx);
        if (ok) run.push(x);
      }
      if (run.length >= 3) {
        for (const x of run) {
          wb.addProp({ modelId: 'fence_wood', name: label, examine: 'Connected split-rail wooden fence.', x, z: fz, solid: true });
        }
      }
    }
    // Extra varied multi-species island trees & understory on open coastal margins (strictly 2x2 overlap-free!)
    const extraTutTrees: readonly TreeSpec[] = [
      { x: 702, z: 988, kind: 'regular_v2' }, { x: 705, z: 994, kind: 'oak_gnarled' }, { x: 710, z: 1003, kind: 'birch' },
      { x: 716, z: 1005, kind: 'oak' }, { x: 726, z: 1004, kind: 'regular_v2' }, { x: 730, z: 994, kind: 'birch' },
      { x: 740, z: 1000, kind: 'oak_gnarled' }, { x: 748, z: 999, kind: 'birch' }, { x: 754, z: 1005, kind: 'oak' },
      { x: 764, z: 1005, kind: 'regular_v2' }, { x: 774, z: 1002, kind: 'oak_gnarled' }, { x: 771, z: 988, kind: 'birch' },
      { x: 766, z: 965, kind: 'regular_v2' }, { x: 758, z: 962, kind: 'oak_gnarled' }, { x: 742, z: 962, kind: 'birch' },
      { x: 737, z: 967, kind: 'regular' }, { x: 725, z: 999, kind: 'birch' }, { x: 703, z: 970, kind: 'regular_v2' },
    ];
    for (const t of extraTutTrees) {
      if (canPlaceTutOutdoor(t.x, t.z, true, true)) {
        wb.addTreeGrove([t]);
      }
    }
    // Moored coastal rowboat in the south-central turquoise lagoon (`738, 1006` — pure ocean!)
    if (wb.collision[1006 * WORLD_SIZE + 738] & CollisionFlag.WATER) {
      wb.addProp({ modelId: 'rowboat', name: 'Moored skiff', examine: 'Bobbing gently in the Tutorial Island cove.', x: 738, z: 1006, solid: false });
    }

    for (const [fx, fz] of [
      [721, 965], [721, 971], [756, 991], [760, 991], [763, 991],
      [744, 982], [731, 971], [712, 991], [726, 989], [741, 986],
      [750, 990], [760, 974], [736, 965], [714, 976], [769, 991],
    ] as const) {
      if (canPlaceTutOutdoor(fx, fz, false)) {
        const usePatch = ((fx + fz) & 1) === 0;
        wb.addProp({ modelId: usePatch ? 'wildflower_patch' : 'flowers', name: 'Wildflowers', examine: 'Bright Tutorial Island blossoms.', x: fx, z: fz, solid: false });
      }
    }
    wb.addProp({ modelId: 'bee_swarm_flowers', name: 'Buzzing wildflowers', examine: 'Honeybees dart over coastal flowers.', x: 723, z: 971, solid: false });
    wb.addProp({ modelId: 'bee_swarm_flowers', name: 'Buzzing wildflowers', examine: 'Delicate butterflies and bees.', x: 762, z: 991, solid: false });
    for (const [mx, mz] of [
      [705, 986], [745, 995], [765, 978], [715, 999], [738, 974], [768, 1002],
    ] as const) {
      if (canPlaceTutOutdoor(mx, mz, false)) {
        wb.addProp({ modelId: 'mushroom', name: 'Toadstools', examine: 'Spotted island mushrooms.', x: mx, z: mz, solid: false });
      }
    }
    for (const [bx, bz] of [
      [699, 960], [720, 956], [773, 968], [777, 981], [703, 998], [744, 1009],
    ] as const) {
      wb.addProp({ modelId: 'rock_boulder', name: 'Coastal rocks', examine: 'Wave-washed sea stacks.', x: bx, z: bz, solid: true });
    }
  },
};
