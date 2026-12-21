// Mandatory Visual Side-by-Side Region Comparison Renderer (`scripts/render-region-comparison.ts`)
// Renders ANY of the 13 locked reference zones (or custom x1,z1,x2,z2) directly from live buildWorldMap()
// side-by-side with the exact isotropic crop of the reference map (REF_MAP_PATH):
//   LEFT: REFERENCE MAP  |  RIGHT: OUR WORLD MAP (terrain, water, roads, walls, buildings, trees, rocks, NPCs)
//
// Usage:
//   bun run scripts/render-region-comparison.ts z08
//   bun run scripts/render-region-comparison.ts all
//   bun run scripts/render-region-comparison.ts 125 610 340 765 /tmp/custom_compare.png

import { mkdirSync, writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { buildWorldMap } from '../shared/worldMap.js';
import {
  OVERLAY_COLORS,
  TileOverlay,
  TileOverlayId,
  TileUnderlayId,
  UNDERLAY_COLORS,
  WORLD_SIZE,
} from '../shared/types.js';
import { NPC_SPAWNS } from '../shared/npcs.js';
import { REF_OFFSET_X, REF_OFFSET_Z, REF_PX_PER_TILE } from '../shared/refTerrainMask.js';

const REF_MAP_PATH = process.env.REF_MAP_PATH || './tmp/ref-map.png';
const OUT_DIR = '/tmp/osrs-refs/region-compare';

export const COMPARE_ZONES: Record<string, { label: string; x1: number; z1: number; x2: number; z2: number }> = {
  z01: { label: 'Wilderness NW & Frozen Waste', x1: 145, z1: 10, x2: 425, z2: 230 },
  z02: { label: 'Wilderness NE & Daemonheim', x1: 415, z1: 10, x2: 798, z2: 460 },
  z03: { label: 'Mid Wilderness & Volcano', x1: 145, z1: 210, x2: 650, z2: 445 },
  z04: { label: 'Burthorpe & Taverley', x1: 12, z1: 380, x2: 220, z2: 665 },
  z05: { label: 'Ice Mountain, Black Knights & Edgeville', x1: 145, z1: 430, x2: 415, z2: 635 },
  z06: { label: 'GE, Barbarian Village & North Varrock', x1: 275, z1: 470, x2: 595, z2: 645 },
  z07: { label: 'Varrock City, Lumber Yard & Digsite', x1: 400, z1: 480, x2: 710, z2: 725 },
  z08: { label: 'Falador City & White Knights Castle', x1: 125, z1: 610, x2: 340, z2: 765 },
  z09: { label: 'Rimmington, Port Sarim & Mudskipper', x1: 110, z1: 745, x2: 345, z2: 962 },
  z10: { label: 'Draynor Manor, Village & Wizards Tower', x1: 270, z1: 625, x2: 445, z2: 962 },
  z11: { label: 'Lumbridge, Farms & Swamp', x1: 370, z1: 665, x2: 560, z2: 955 },
  z12: { label: 'Al Kharid, Duel Arena, MTA & Abbey', x1: 495, z1: 700, x2: 785, z2: 962 },
  z13: { label: 'Crandor & Musa Point / Karamja', x1: 12, z1: 720, x2: 210, z2: 955 },
  z14: { label: 'Tutorial Island', x1: 685, z1: 938, x2: 790, z2: 1018 },
};

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const UNDERLAY_RGB = new Map<number, [number, number, number]>();
for (const [k, v] of Object.entries(UNDERLAY_COLORS)) {
  UNDERLAY_RGB.set(Number(k), hexToRgb(v));
}
const OVERLAY_RGB = new Map<number, [number, number, number]>();
for (const [k, v] of Object.entries(OVERLAY_COLORS)) {
  OVERLAY_RGB.set(Number(k), hexToRgb(v));
}

function renderZoneRaw(
  map: ReturnType<typeof buildWorldMap>,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  scale: number
): { width: number; height: number; rgb: Uint8Array } {
  const tw = x2 - x1 + 1;
  const th = z2 - z1 + 1;
  const pw = tw * scale;
  const ph = th * scale;
  const rgb = new Uint8Array(pw * ph * 3);

  const setPx = (px: number, py: number, r: number, g: number, b: number) => {
    if (px < 0 || px >= pw || py < 0 || py >= ph) return;
    const o = (py * pw + px) * 3;
    rgb[o] = r;
    rgb[o + 1] = g;
    rgb[o + 2] = b;
  };
  const fillTile = (tx: number, tz: number, r: number, g: number, b: number) => {
    const bx = (tx - x1) * scale;
    const bz = (tz - z1) * scale;
    for (let dy = 0; dy < scale; dy++) {
      for (let dx = 0; dx < scale; dx++) {
        setPx(bx + dx, bz + dy, r, g, b);
      }
    }
  };

  const buildingById = new Map(map.buildings.map((b) => [b.id, b]));
  const buildingRgb = new Map<number, [number, number, number]>();
  for (const b of map.buildings) {
    // Blend roofColor slightly with building floor tone so every building's architectural style reads unmistakably!
    const rc = hexToRgb(b.roofColor || '#7A6855');
    buildingRgb.set(b.id, rc);
  }

  // 1. Base underlays + overlays + authentic architectural building tint (terracotta, slate, thatch, stucco, charcoal!)
  for (let tz = z1; tz <= z2; tz++) {
    for (let tx = x1; tx <= x2; tx++) {
      if (tx < 0 || tx >= WORLD_SIZE || tz < 0 || tz >= WORLD_SIZE) continue;
      const idx = tz * WORLD_SIZE + tx;
      const ov = map.overlays[idx] as TileOverlayId;
      const ul = map.underlays[idx] as TileUnderlayId;
      let col: [number, number, number] =
        ov !== TileOverlay.NONE
          ? [...(OVERLAY_RGB.get(ov) ?? [140, 140, 140])]
          : [...(UNDERLAY_RGB.get(ul) ?? [90, 120, 40])];
      // Soften bright overlays slightly to match natural OSRS world map road contrast
      if (ov === TileOverlay.DIRT_PATH) {
        col = [118, 108, 92];
      } else if (ov === TileOverlay.COBBLESTONE) {
        col = [152, 152, 146];
      }
      const bId = map.buildingIds[idx];
      if (bId > 0) {
        const b = buildingById.get(bId);
        const rc = buildingRgb.get(bId);
        if (b && rc && b.roofStyle !== 'none') {
          // 55% floor + 45% roof tint so interiors & roof material are clearly legible
          col = [
            Math.round(col[0] * 0.52 + rc[0] * 0.48),
            Math.round(col[1] * 0.52 + rc[1] * 0.48),
            Math.round(col[2] * 0.52 + rc[2] * 0.48),
          ];
        } else {
          col = [Math.min(255, col[0] + 16), Math.min(255, col[1] + 14), Math.min(255, col[2] + 10)];
        }
      }
      fillTile(tx, tz, col[0], col[1], col[2]);
    }
  }

  // 2. Trees (rounded canopy clusters!), rocks, ships, docks, water props & furniture
  for (const obj of map.objects) {
    if (obj.plane !== 0) continue;
    if (obj.x + obj.width < x1 || obj.x > x2 || obj.z + obj.depth < z1 || obj.z > z2) continue;
    if (obj.category === 'tree') {
      let c: [number, number, number] = [32, 92, 26];
      let hi: [number, number, number] = [52, 122, 38];
      if (obj.modelId === 'tree_dead' || obj.modelId === 'dead_morytania_tree') {
        c = [68, 52, 34]; hi = [88, 68, 44];
      } else if (obj.modelId === 'tree_snow_pine' || obj.modelId === 'snow_pine') {
        c = [168, 198, 210]; hi = [218, 232, 240];
      } else if (obj.modelId === 'tree_palm' || obj.modelId === 'tree_banana') {
        c = [44, 124, 34]; hi = [72, 152, 46];
      } else if (obj.modelId === 'tree_willow') {
        c = [46, 108, 48]; hi = [68, 134, 62];
      } else if (obj.modelId === 'tree_yew') {
        c = [22, 68, 22]; hi = [36, 92, 32];
      }
      // Draw soft rounded canopy blob with subtle dark shadow edge
      const cx = (obj.x + obj.width * 0.5 - x1) * scale;
      const cz = (obj.z + obj.depth * 0.5 - z1) * scale;
      const rad = Math.max(1.8, (Math.max(obj.width, obj.depth) * scale) * 0.55);
      const rInt = Math.ceil(rad);
      for (let dy = -rInt; dy <= rInt; dy++) {
        for (let dx = -rInt; dx <= rInt; dx++) {
          const d = Math.hypot(dx, dy);
          if (d > rad) continue;
          const col = d > rad * 0.72 ? [c[0] >> 1, c[1] >> 1, c[2] >> 1] : (dx + dy < 0 ? hi : c);
          setPx(Math.round(cx + dx), Math.round(cz + dy), col[0], col[1], col[2]);
        }
      }
      continue;
    }

    let c: [number, number, number] = [148, 122, 86];
    if (obj.modelId === 'sailing_ship') c = [142, 92, 46];
    else if (obj.category === 'rock') c = [116, 112, 104];
    else if (obj.category === 'bank_booth' || obj.category === 'ge_booth') c = [245, 200, 48];
    else if (obj.category === 'altar' || obj.category === 'runecraft_altar') c = [100, 210, 255];
    else if (obj.category === 'fountain' || obj.category === 'well') c = [84, 168, 235];
    else if (obj.category === 'wheat' || obj.category === 'crop_patch') c = [212, 162, 56];
    else if (obj.category === 'wilderness_ditch') c = [48, 42, 38];
    for (let dz = 0; dz < obj.depth; dz++) {
      for (let dx = 0; dx < obj.width; dx++) {
        const bx = (obj.x + dx - x1) * scale;
        const bz = (obj.z + dz - z1) * scale;
        for (let py = 0; py < scale; py++) {
          for (let px = 0; px < scale; px++) {
            setPx(bx + px, bz + py, c[0], c[1], c[2]);
          }
        }
      }
    }
  }

  // 3. Crisp walls, THICK crenellated city ramparts, doors, arches, fences & diagonal octagon chamfers
  for (const w of map.walls) {
    if (w.plane !== 0) continue;
    if (w.x < x1 || w.x > x2 || w.z < z1 || w.z > z2) continue;
    const isDoor = w.kind === 'door_wood' || w.kind === 'gate_wood' || w.kind === 'gate_iron' || w.kind === 'toll_gate';
    const isArch = w.kind === 'wall_archway';
    const isFence = w.kind === 'wall_fence' || w.kind === 'stile';
    const isHedge = w.kind === 'wall_hedge';
    const isThickRampart =
      w.kind === 'wall_battlement' ||
      w.kind === 'wall_castle' ||
      (w.buildingId === 0 && (w.kind === 'wall_falador_white' || w.kind === 'wall_black_knight' || w.kind === 'wall_stone'));
    const [r, g, b] = isDoor
      ? [235, 52, 48]
      : isArch
        ? [255, 212, 68]
        : isFence
          ? [168, 122, 68]
          : isHedge
            ? [24, 96, 36]
            : w.kind === 'wall_black_knight'
              ? [64, 66, 74]
              : w.kind === 'wall_falador_white'
                ? [242, 242, 238]
                : isThickRampart
                  ? [218, 216, 208]
                  : [232, 232, 228];
    const thick = isThickRampart ? 2 : 1;
    const bx = (w.x - x1) * scale;
    const bz = (w.z - z1) * scale;
    if (w.edge === 'N') {
      for (let t = 0; t < thick; t++) for (let i = 0; i < scale; i++) setPx(bx + i, bz + t, r, g, b);
    } else if (w.edge === 'S') {
      for (let t = 0; t < thick; t++) for (let i = 0; i < scale; i++) setPx(bx + i, bz + scale - 1 - t, r, g, b);
    } else if (w.edge === 'W') {
      for (let t = 0; t < thick; t++) for (let i = 0; i < scale; i++) setPx(bx + t, bz + i, r, g, b);
    } else if (w.edge === 'E') {
      for (let t = 0; t < thick; t++) for (let i = 0; i < scale; i++) setPx(bx + scale - 1 - t, bz + i, r, g, b);
    } else if (w.edge === 'NW_DIAG') {
      for (let i = 0; i < scale; i++) {
        setPx(bx + i, bz + scale - 1 - i, r, g, b);
        if (thick > 1) setPx(bx + i, Math.max(0, bz + scale - 2 - i), r, g, b);
      }
    } else if (w.edge === 'NE_DIAG') {
      for (let i = 0; i < scale; i++) {
        setPx(bx + i, bz + i, r, g, b);
        if (thick > 1) setPx(bx + i, Math.min(ph - 1, bz + i + 1), r, g, b);
      }
    }
  }

  // 4. Compact Yellow NPC dots (1-2px so architecture stays crystal clear)
  for (const sp of NPC_SPAWNS) {
    if (sp.plane !== 0) continue;
    if (sp.x < x1 || sp.x > x2 || sp.z < z1 || sp.z > z2) continue;
    const cx = (sp.x - x1) * scale + Math.floor(scale / 2);
    const cz = (sp.z - z1) * scale + Math.floor(scale / 2);
    setPx(cx, cz, 255, 240, 40);
  }

  return { width: pw, height: ph, rgb };
}

function compositeSideBySide(
  zoneKey: string,
  label: string,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  outPath: string,
  map: ReturnType<typeof buildWorldMap>
): void {
  const scale = 3;
  const { width, height, rgb } = renderZoneRaw(map, x1, z1, x2, z2, scale);
  const tmpRaw = `${outPath}.raw`;
  writeFileSync(tmpRaw, rgb);

  const pyScript = `
import sys
from PIL import Image, ImageDraw
raw_path, ref_path, out_path = sys.argv[1], sys.argv[2], sys.argv[3]
w, h = int(sys.argv[4]), int(sys.argv[5])
x1, z1, x2, z2 = int(sys.argv[6]), int(sys.argv[7]), int(sys.argv[8]), int(sys.argv[9])
label = sys.argv[10]
px_per_tile, off_x, off_z = float(sys.argv[11]), float(sys.argv[12]), float(sys.argv[13])

with open(raw_path, 'rb') as f:
    ours = Image.frombytes('RGB', (w, h), f.read())

ref_im = Image.open(ref_path).convert('RGB')
rw, rh = ref_im.size
rx1 = max(0, int(round((x1 - off_x) * px_per_tile)))
ry1 = max(0, int(round((z1 - off_z) * px_per_tile)))
rx2 = min(rw, int(round((x2 + 1 - off_x) * px_per_tile)))
ry2 = min(rh, int(round((z2 + 1 - off_z) * px_per_tile)))
if rx2 > rx1 and ry2 > ry1:
    ref_crop = ref_im.crop((rx1, ry1, rx2, ry2)).resize((w, h), Image.Resampling.NEAREST)
else:
    ref_crop = Image.new('RGB', (w, h), (30, 50, 80))

header_h = 26
gap = 6
canvas = Image.new('RGB', (w * 2 + gap, h + header_h), (18, 18, 22))
canvas.paste(ref_crop, (0, header_h))
canvas.paste(ours, (w + gap, header_h))
draw = ImageDraw.Draw(canvas)
draw.text((8, 6), f"REAL OSRS MAP — {label} (x={x1}..{x2}, z={z1}..{z2})", fill=(255, 225, 90))
draw.text((w + gap + 8, 6), f"OUR BUILD — {label}", fill=(120, 255, 160))
canvas.save(out_path)
`;

  const res = Bun.spawnSync(
    [
      'python3',
      '-c',
      pyScript,
      tmpRaw,
      REF_MAP_PATH,
      outPath,
      String(width),
      String(height),
      String(x1),
      String(z1),
      String(x2),
      String(z2),
      label,
      String(REF_PX_PER_TILE),
      String(REF_OFFSET_X),
      String(REF_OFFSET_Z),
    ],
    { stdout: 'inherit', stderr: 'inherit' }
  );
  try {
    unlinkSync(tmpRaw);
  } catch {
    // ignore
  }
  if (res.exitCode !== 0) {
    throw new Error(`Python composite failed for ${zoneKey} (exit ${res.exitCode})`);
  }
  console.log(`[compare] ${zoneKey} (${label}) -> ${outPath} (${width * 2 + 6}x${height + 26})`);
}

async function main(): Promise<void> {
  mkdirSync(OUT_DIR, { recursive: true });
  const args = process.argv.slice(2);
  const target = args[0] ?? 'z08';
  const map = buildWorldMap();

  if (target === 'all') {
    for (const [k, z] of Object.entries(COMPARE_ZONES)) {
      compositeSideBySide(k, z.label, z.x1, z.z1, z.x2, z.z2, join(OUT_DIR, `${k}_compare.png`), map);
    }
    return;
  }

  if (COMPARE_ZONES[target]) {
    const z = COMPARE_ZONES[target];
    const outPath = args[1] ?? join(OUT_DIR, `${target}_compare.png`);
    compositeSideBySide(target, z.label, z.x1, z.z1, z.x2, z.z2, outPath, map);
    return;
  }

  if (args.length >= 4) {
    const x1 = Number(args[0]);
    const z1 = Number(args[1]);
    const x2 = Number(args[2]);
    const z2 = Number(args[3]);
    const outPath = args[4] ?? join(OUT_DIR, `custom_${x1}_${z1}_${x2}_${z2}.png`);
    compositeSideBySide('custom', `Custom ${x1}..${x2}, ${z1}..${z2}`, x1, z1, x2, z2, outPath, map);
    return;
  }

  console.error('Usage: bun run scripts/render-region-comparison.ts <z01..z14 | all | x1 z1 x2 z2 [out.png]>');
  process.exit(1);
}

main();
