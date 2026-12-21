#!/usr/bin/env python3
"""
Gielinor 2007 — Authentic 3D-to-2D Orthographic OSRS Item Icon & UI Pixel-Art Atlas Baker
=========================================================================================
Run with:
  blender --background --python tools/blender/render_icons.py

Outputs:
  - public/assets/icons/items_atlas.png  (36x32 crisp 1px-outlined 3D-to-2D item icons)
  - public/assets/icons/items_atlas.json (UV/pixel frame map matching ALL 321 shared/items.ts IDs + coin stacks + bank_note_bg)
  - public/assets/icons/ui_atlas.png     (28x28 crisp pixel-art icons for 23 skills, 19 prayers, 19 spells, 14 stone tabs, 10 orbs/hitsplats)
  - public/assets/icons/ui_atlas.json    (frame map & category index)
"""

import bpy
import bmesh
from mathutils import Vector, Matrix, Euler
import numpy as np
import math
import os
import sys
import json
import struct
import zlib

# ---------------------------------------------------------------------------
# Paths & Constants
# ---------------------------------------------------------------------------
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_DIR = os.path.join(PROJECT_ROOT, "public", "assets", "icons")

ITEM_W, ITEM_H = 36, 32
UI_SIZE = 28


# ---------------------------------------------------------------------------
# Pure-Python PNG Writer (Zero External Deps inside Blender Python)
# ---------------------------------------------------------------------------
def write_png(path: str, img_rgba: np.ndarray):
    h, w, _ = img_rgba.shape
    raw = b"".join(b"\x00" + img_rgba[y].tobytes() for y in range(h))

    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 6)) + chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)


def hex_rgb(h: str):
    h = h.lstrip("#")
    return (int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0)


def hex_u8(h: str):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def clamp01(x: float) -> float:
    return 0.0 if x < 0.0 else (1.0 if x > 1.0 else x)


def scale_rgb(c, f: float):
    return (clamp01(c[0] * f), clamp01(c[1] * f), clamp01(c[2] * f))


def lerp_rgb(a, b, t: float):
    t = clamp01(t)
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)


# ---------------------------------------------------------------------------
# Canonical OSRS Color Palettes (Exact hexes from OSRS_VISUAL_HUD_SPEC.md)
# ---------------------------------------------------------------------------
METAL_PALETTES = {
    # tier: (mid, hi, lo, trim)
    "bronze":   ("#9C6833", "#D49A58", "#593716", "#42270F"),
    "iron":     ("#686E75", "#9BA3AD", "#3A3E44", "#4D5259"),
    "steel":    ("#9AA5B2", "#D8E2ED", "#5B6470", "#76818F"),
    "black":    ("#27292E", "#4E525C", "#111214", "#666C78"),
    "mithril":  ("#444D8A", "#7A86CC", "#23284F", "#5D68B0"),
    "adamant":  ("#3D7A54", "#6AB886", "#1E452C", "#4E9468"),
    "rune":     ("#3C8CAE", "#74CBEB", "#1E526B", "#54AACC"),
    "dragon":   ("#A62222", "#E34444", "#590E0E", "#E6B42E"),
    "gold":     ("#E0AB28", "#FFDB6B", "#946A0E", "#C48E18"),
    "silver":   ("#C4CCD4", "#EDF4FA", "#7D858E", "#A0AAB2"),
}

WOOD_PALETTES = {
    "regular":  ("#7A5633", "#A1764A", "#4A311A"),
    "oak":      ("#9E7742", "#C79E62", "#634620"),
    "willow":   ("#6B6644", "#918B60", "#423F28"),
    "maple":    ("#9E4D28", "#C96E42", "#612A12"),
    "yew":      ("#543A2C", "#7A5642", "#301E15"),
    "magic":    ("#2E6BA8", "#66B4F0", "#193D66"),
}

GEM_PALETTES = {
    "sapphire": ("#2466E0", "#6EA8FF", "#113282"),
    "emerald":  ("#22A848", "#6EE88E", "#105E26"),
    "ruby":     ("#D4222E", "#FF6B75", "#780E16"),
    "diamond":  ("#DCE8F2", "#FFFFFF", "#8FA3B8"),
}

POTION_COLORS = {
    "attack_potion":  ("#38C8E0", "#8AE8F8", "#1A7D94"),
    "strength_potion":("#E6CE32", "#FFF07A", "#9E8812"),
    "defence_potion": ("#42B854", "#86E896", "#206E2C"),
    "super_attack":   ("#468EF5", "#94C4FF", "#2050A3"),
    "super_strength": ("#EAE6DA", "#FFFFFF", "#A8A294"),
    "super_defence":  ("#E89624", "#FFCA6E", "#995A0C"),
    "prayer_potion":  ("#48D9A0", "#9AF5D0", "#22855E"),
    "energy_potion":  ("#D94292", "#FA8AC6", "#871E56"),
    "super_energy":   ("#D848B8", "#FF98EA", "#841E72"),
    "antifire_potion":("#9830CE", "#D882FF", "#561480"),
    "saradomin_brew": ("#E8C638", "#FFF58A", "#9E7E10"),
    "super_restore":  ("#DC487C", "#FF92B8", "#841C44"),
}

# Stage 4 Trimmed / God Armor palettes: (mid, hi, lo, trim_accent, crest_kind)
SPECIAL_ARMOR_PALETTES = {
    "black_t":    ("#27292E", "#4E525C", "#111214", "#D8DCE6", None),
    "black_g":    ("#27292E", "#4E525C", "#111214", "#F2BE2C", None),
    "adamant_t":  ("#3D7A54", "#6AB886", "#1E452C", "#A4ECC0", None),
    "adamant_g":  ("#3D7A54", "#6AB886", "#1E452C", "#F2BE2C", None),
    "rune_t":     ("#3C8CAE", "#74CBEB", "#1E526B", "#B8F0FF", None),
    "rune_g":     ("#3C8CAE", "#74CBEB", "#1E526B", "#F2BE2C", None),
    "saradomin":  ("#D4E2F2", "#FFFFFF", "#8CA2BD", "#1C58D6", "sara"),
    "zamorak":    ("#34363E", "#5A5E6C", "#18191E", "#D91E26", "zamo"),
    "guthix":     ("#2C6E44", "#58B478", "#143D22", "#B8F2C6", "guth"),
}

# Canonical 23 OSRS Skillcapes: id -> (body_mid, trim_col, emblem_col)
SKILLCAPE_PALETTES = {
    "attack_cape":       ("#991E1E", "#E8C428", "#F5E270"),
    "strength_cape":     ("#247A3C", "#C42222", "#E84848"),
    "defence_cape":      ("#5C94D8", "#F0F4FA", "#DCE8F8"),
    "hitpoints_cape":    ("#E8E4DC", "#C82020", "#E63838"),
    "ranged_cape":       ("#2F6E32", "#C42622", "#8A5E34"),
    "prayer_cape":       ("#ECEAE2", "#E8B828", "#FFE670"),
    "magic_cape":        ("#2448AD", "#E8ECF4", "#70C8FF"),
    "cooking_cape":      ("#5E2A7C", "#C42228", "#F2EEE4"),
    "woodcutting_cape":  ("#6E4E2E", "#2C8238", "#58B860"),
    "fletching_cape":    ("#1B6B6B", "#E8C428", "#E6DEC8"),
    "fishing_cape":      ("#4288C0", "#E8C428", "#8CE0FF"),
    "firemaking_cape":   ("#D8641C", "#F2CE2C", "#FFF066"),
    "crafting_cape":     ("#8F6940", "#54381E", "#E8D09C"),
    "smithing_cape":     ("#5A5E66", "#D9A426", "#98A0AC"),
    "mining_cape":       ("#646E7A", "#5AC4E8", "#A8B4C2"),
    "herblore_cape":     ("#207C38", "#E8C428", "#6CE07A"),
    "agility_cape":      ("#2A3B7E", "#D02424", "#F2C430"),
    "thieving_cape":     ("#4E264C", "#18161C", "#C488C4"),
    "slayer_cape":       ("#201F24", "#C82020", "#DCD8CE"),
    "farming_cape":      ("#448E30", "#E8C428", "#9AE85C"),
    "runecraft_cape":    ("#D8C89E", "#E0AA24", "#3E98E8"),
    "hunter_cape":       ("#7C6646", "#42321E", "#B89A6C"),
    "construction_cape": ("#C8A874", "#7A522C", "#F0DCA8"),
}


# ---------------------------------------------------------------------------
# Lightweight 3D Sculpted Item Mesh Builder (Blender bmesh)
# ---------------------------------------------------------------------------
class ItemMesh:
    """Sculpts authentic low-poly 3D OSRS item geometry in Blender bmesh and exports triangle arrays."""

    def __init__(self):
        self.tris_pos = []   # list of (v0, v1, v2) Vector
        self.tris_nrm = []   # list of face normal Vector
        self.tris_col = []   # list of (c0, c1, c2) RGB tuples in [0..1]

    def _emit_bm(self, bm, col_mid, col_hi=None, col_lo=None, unlit=False):
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bmesh.ops.triangulate(bm, faces=bm.faces)
        cm = col_mid if isinstance(col_mid, tuple) else hex_rgb(col_mid)
        ch = (col_hi if isinstance(col_hi, tuple) else hex_rgb(col_hi)) if col_hi else scale_rgb(cm, 1.24)
        cl = (col_lo if isinstance(col_lo, tuple) else hex_rgb(col_lo)) if col_lo else scale_rgb(cm, 0.66)

        for f in bm.faces:
            vs = [v.co.copy() for v in f.verts]
            if len(vs) != 3:
                continue
            n = f.normal.copy()
            if n.length < 1e-6:
                continue
            self.tris_pos.append((vs[0], vs[1], vs[2]))
            self.tris_nrm.append((n, unlit))
            self.tris_col.append((cm, ch, cl))
        bm.free()

    def box(self, center=(0, 0, 0), size=(1, 1, 1), col="#888888", hi=None, lo=None, rot=(0, 0, 0), taper_x=1.0, taper_y=1.0, unlit=False):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        sx, sy, sz = size
        for v in bm.verts:
            tf = 1.0 if v.co.z > 0 else 0.0
            v.co.x *= sx * (taper_x if tf else 1.0)
            v.co.y *= sy * (taper_y if tf else 1.0)
            v.co.z *= sz
        mat = Matrix.Translation(Vector(center)) @ Euler(rot, "XYZ").to_matrix().to_4x4()
        bmesh.ops.transform(bm, matrix=mat, verts=bm.verts)
        self._emit_bm(bm, col, hi, lo, unlit=unlit)

    def tube(self, pts, rads, sides=6, col="#888888", hi=None, lo=None, cap_start=True, cap_end=True, unlit=False, scale_xy=(1.0, 1.0)):
        bm = bmesh.new()
        pvecs = [Vector(p) for p in pts]
        rings = []
        prev_u = Vector((1, 0, 0))
        for i in range(len(pvecs)):
            if i == 0:
                t = (pvecs[1] - pvecs[0]).normalized()
            elif i == len(pvecs) - 1:
                t = (pvecs[-1] - pvecs[-2]).normalized()
            else:
                t = (pvecs[i + 1] - pvecs[i - 1]).normalized()
            if t.length < 1e-6:
                t = Vector((0, 0, 1))
            ref = prev_u if i > 0 else (Vector((1, 0, 0)) if abs(t.x) < 0.85 else Vector((0, 1, 0)))
            u = t.cross(ref)
            if u.length < 1e-5:
                u = t.cross(Vector((0, 1, 0)) if abs(t.y) < 0.85 else Vector((0, 0, 1)))
            u.normalize()
            v = u.cross(t).normalized()
            prev_u = v
            r = rads[i]
            ring = []
            for s in range(sides):
                a = 2.0 * math.pi * s / sides
                pos = pvecs[i] + u * (math.cos(a) * r * scale_xy[0]) + v * (math.sin(a) * r * scale_xy[1])
                ring.append(bm.verts.new(pos))
            rings.append(ring)
        for i in range(len(rings) - 1):
            r0, r1 = rings[i], rings[i + 1]
            for s in range(sides):
                sn = (s + 1) % sides
                bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
        if cap_start:
            bm.faces.new(list(reversed(rings[0])))
        if cap_end:
            bm.faces.new(rings[-1])
        self._emit_bm(bm, col, hi, lo, unlit=unlit)

    def lathe(self, profile_rz, center=(0, 0, 0), sides=8, col="#888888", hi=None, lo=None, rot=(0, 0, 0), cap_bot=True, cap_top=True, unlit=False, phase=0.0):
        bm = bmesh.new()
        rings = []
        for r, z in profile_rz:
            ring = []
            for s in range(sides):
                a = 2.0 * math.pi * s / sides + phase
                ring.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, z)))
            rings.append(ring)
        for i in range(len(rings) - 1):
            r0, r1 = rings[i], rings[i + 1]
            for s in range(sides):
                sn = (s + 1) % sides
                bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
        if cap_bot and profile_rz[0][0] > 1e-4:
            bm.faces.new(list(reversed(rings[0])))
        if cap_top and profile_rz[-1][0] > 1e-4:
            bm.faces.new(rings[-1])
        mat = Matrix.Translation(Vector(center)) @ Euler(rot, "XYZ").to_matrix().to_4x4()
        bmesh.ops.transform(bm, matrix=mat, verts=bm.verts)
        self._emit_bm(bm, col, hi, lo, unlit=unlit)

    def sphere(self, center=(0, 0, 0), r=(1, 1, 1), subdiv=1, col="#888888", hi=None, lo=None, jitter=0.0, seed=1, rot=(0, 0, 0), unlit=False):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
        rx, ry, rz = r if isinstance(r, tuple) else (r, r, r)
        for v in bm.verts:
            if jitter > 0:
                h = math.sin(v.co.x * 13.7 + v.co.y * 41.3 + v.co.z * 27.1 + seed * 7.3) * 43758.5
                s = 1.0 + jitter * ((h - math.floor(h)) * 2.0 - 1.0)
            else:
                s = 1.0
            v.co.x *= rx * s
            v.co.y *= ry * s
            v.co.z *= rz * s
        mat = Matrix.Translation(Vector(center)) @ Euler(rot, "XYZ").to_matrix().to_4x4()
        bmesh.ops.transform(bm, matrix=mat, verts=bm.verts)
        self._emit_bm(bm, col, hi, lo, unlit=unlit)

    def prism_2d(self, pts_xy, thickness=0.14, center=(0, 0, 0), col="#888888", hi=None, lo=None, rot=(0, 0, 0), ridge=0.0, unlit=False):
        """Extrudes a 2D polygon in XZ plane with thickness along Y (optional raised central ridge for blades/shields!)."""
        bm = bmesh.new()
        hy = thickness * 0.5
        front = [bm.verts.new((x, -hy, z)) for x, z in pts_xy]
        back = [bm.verts.new((x, hy, z)) for x, z in pts_xy]
        n = len(pts_xy)
        if ridge > 0.0:
            cx = sum(x for x, _ in pts_xy) / n
            cz = sum(z for _, z in pts_xy) / n
            cf = bm.verts.new((cx, -hy - ridge, cz))
            cb = bm.verts.new((cx, hy + ridge, cz))
            for i in range(n):
                j = (i + 1) % n
                bm.faces.new((front[i], front[j], cf))
                bm.faces.new((back[j], back[i], cb))
        else:
            bm.faces.new(front)
            bm.faces.new(list(reversed(back)))
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((front[i], back[i], back[j], front[j]))
        mat = Matrix.Translation(Vector(center)) @ Euler(rot, "XYZ").to_matrix().to_4x4()
        bmesh.ops.transform(bm, matrix=mat, verts=bm.verts)
        self._emit_bm(bm, col, hi, lo, unlit=unlit)


# ---------------------------------------------------------------------------
# Fast Vectorized 3D-to-2D Software Orthographic Rasterizer + 1px OSRS Outline
# ---------------------------------------------------------------------------
def rasterize_item_icon(mesh: ItemMesh, angles=(25.0, 18.0, 0.0), pad=2.2) -> np.ndarray:
    """
    Renders a Blender 3D ItemMesh via crisp orthographic projection (2x supersampled internal shading,
    sharp binary silhouette alpha) -> 36x32 RGBA with iconic 1px #000000 OSRS pixel outline & drop shadow!
    """
    yaw_deg, pitch_deg, roll_deg = angles
    ss = 2
    W, H = ITEM_W * ss, ITEM_H * ss
    rgba_hi = np.zeros((H, W, 4), dtype=np.float32)
    zbuf = np.full((H, W), -1e9, dtype=np.float32)

    if not mesh.tris_pos:
        return np.zeros((ITEM_H, ITEM_W, 4), dtype=np.uint8)

    # Pack triangles into numpy arrays (Blender Z-up -> screen X-right, Y-up, Z-depth)
    n_tris = len(mesh.tris_pos)
    verts = np.empty((n_tris, 3, 3), dtype=np.float32)
    norms = np.empty((n_tris, 3), dtype=np.float32)
    unlit_flags = np.empty(n_tris, dtype=bool)
    cols_mid = np.empty((n_tris, 3), dtype=np.float32)
    cols_hi = np.empty((n_tris, 3), dtype=np.float32)
    cols_lo = np.empty((n_tris, 3), dtype=np.float32)

    for i in range(n_tris):
        v0, v1, v2 = mesh.tris_pos[i]
        # Map Blender (x, y, z) -> Y-up camera space (x, z, -y)
        verts[i, 0] = (v0.x, v0.z, -v0.y)
        verts[i, 1] = (v1.x, v1.z, -v1.y)
        verts[i, 2] = (v2.x, v2.z, -v2.y)
        n, ul = mesh.tris_nrm[i]
        norms[i] = (n.x, n.z, -n.y)
        unlit_flags[i] = ul
        cm, ch, cl = mesh.tris_col[i]
        cols_mid[i], cols_hi[i], cols_lo[i] = cm, ch, cl

    # Camera rotation: roll -> yaw -> pitch
    yr, pr, rr = math.radians(yaw_deg), math.radians(pitch_deg), math.radians(roll_deg)
    cy, sy = math.cos(yr), math.sin(yr)
    cp, sp = math.cos(pr), math.sin(pr)
    cr, sr = math.cos(rr), math.sin(rr)
    Rz = np.array([[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]], dtype=np.float32)
    Ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]], dtype=np.float32)
    Rx = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]], dtype=np.float32)
    R = Rz @ Rx @ Ry

    v_flat = verts.reshape(-1, 3)
    center = (v_flat.min(axis=0) + v_flat.max(axis=0)) * 0.5
    v_rot = ((v_flat - center) @ R.T).reshape(n_tris, 3, 3)
    n_rot = norms @ R.T

    # Auto-fit tightly into safe inner box (leaving room for 1px black outline + 1px shadow!)
    min_x, max_x = float(v_rot[:, :, 0].min()), float(v_rot[:, :, 0].max())
    min_y, max_y = float(v_rot[:, :, 1].min()), float(v_rot[:, :, 1].max())
    span_x = max(max_x - min_x, 1e-4)
    span_y = max(max_y - min_y, 1e-4)
    avail_w = (ITEM_W - pad * 2.0) * ss
    avail_h = (ITEM_H - pad * 2.0) * ss
    scale = min(avail_w / span_x, avail_h / span_y)
    cx = (min_x + max_x) * 0.5
    cy_v = (min_y + max_y) * 0.5

    sx = (v_rot[:, :, 0] - cx) * scale + (W * 0.5) - 0.5
    sy_scr = (H * 0.5) - (v_rot[:, :, 1] - cy_v) * scale - 0.5
    sz = v_rot[:, :, 2]

    # Classic OSRS bright top-left key light for rich vivid inventory icon contrast!
    light_dir = np.array([-0.46, 0.68, 0.57], dtype=np.float32)
    light_dir /= np.linalg.norm(light_dir)

    for i in range(n_tris):
        x0, y0, z0 = float(sx[i, 0]), float(sy_scr[i, 0]), float(sz[i, 0])
        x1, y1, z1 = float(sx[i, 1]), float(sy_scr[i, 1]), float(sz[i, 1])
        x2, y2, z2 = float(sx[i, 2]), float(sy_scr[i, 2]), float(sz[i, 2])
        area = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0)
        if abs(area) < 1e-5:
            continue
        # Two-sided safe shading for tiny icons (flip normal if back-facing)
        n = n_rot[i]
        if area > 0:
            n = -n

        minx = max(0, int(math.floor(min(x0, x1, x2))))
        maxx = min(W - 1, int(math.ceil(max(x0, x1, x2))))
        miny = max(0, int(math.floor(min(y0, y1, y2))))
        maxy = min(H - 1, int(math.ceil(max(y0, y1, y2))))
        if minx > maxx or miny > maxy:
            continue

        if unlit_flags[i]:
            fc = cols_mid[i]
        else:
            ndotl = float(np.dot(n, light_dir))
            if ndotl >= 0.0:
                t = min(1.0, ndotl * 0.92)
                fc = cols_mid[i] * (1.0 - t) + cols_hi[i] * t
            else:
                t = min(1.0, (-ndotl) * 0.85)
                fc = cols_mid[i] * (1.0 - t) + cols_lo[i] * t
            # Crisp OSRS contrast boost
            fc = np.clip(fc * 1.06, 0.0, 1.0)

        xs = np.arange(minx, maxx + 1, dtype=np.float32) + 0.5
        ys = np.arange(miny, maxy + 1, dtype=np.float32) + 0.5
        gx, gy = np.meshgrid(xs, ys)
        w0 = ((x1 - gx) * (y2 - gy) - (y1 - gy) * (x2 - gx)) / area
        w1 = ((x2 - gx) * (y0 - gy) - (y2 - gy) * (x0 - gx)) / area
        w2 = 1.0 - w0 - w1
        mask = (w0 >= -1e-4) & (w1 >= -1e-4) & (w2 >= -1e-4)
        if not np.any(mask):
            continue
        zi = w0 * z0 + w1 * z1 + w2 * z2
        sub_z = zbuf[miny:maxy + 1, minx:maxx + 1]
        hit = mask & (zi > sub_z)
        if np.any(hit):
            sub_z[hit] = zi[hit]
            sub_c = rgba_hi[miny:maxy + 1, minx:maxx + 1]
            sub_c[hit, 0] = fc[0]
            sub_c[hit, 1] = fc[1]
            sub_c[hit, 2] = fc[2]
            sub_c[hit, 3] = 1.0

    # Crisp 2x2 downsample: sharp binary alpha (>= 0.25 coverage preserves thin bows/spears/arrows!)
    blocks = rgba_hi.reshape(ITEM_H, ss, ITEM_W, ss, 4)
    cov = blocks[:, :, :, :, 3].mean(axis=(1, 3))
    opaque = cov >= 0.25
    # Average ONLY opaque subpixels so zero black fringe bleeds in!
    a_sum = np.maximum(blocks[:, :, :, :, 3].sum(axis=(1, 3)), 1e-6)
    rgb = (blocks[:, :, :, :, :3] * blocks[:, :, :, :, 3:4]).sum(axis=(1, 3)) / a_sum[:, :, None]

    out = np.zeros((ITEM_H, ITEM_W, 4), dtype=np.uint8)
    out[opaque, :3] = np.clip(rgb[opaque] * 255.0 + 0.5, 0, 255).astype(np.uint8)
    out[opaque, 3] = 255

    return add_osrs_outline(out)


def add_osrs_outline(img: np.ndarray, add_shadow: bool = True) -> np.ndarray:
    """Adds iconic OSRS crisp 1px #000000 4-connected silhouette outline + subtle bottom-right drop shadow."""
    h, w, _ = img.shape
    opaque = img[:, :, 3] > 128
    dilated = np.zeros_like(opaque)
    dilated[:-1, :] |= opaque[1:, :]
    dilated[1:, :] |= opaque[:-1, :]
    dilated[:, :-1] |= opaque[:, 1:]
    dilated[:, 1:] |= opaque[:, :-1]
    border = dilated & (~opaque)

    res = img.copy()
    res[border, 0] = 0
    res[border, 1] = 0
    res[border, 2] = 0
    res[border, 3] = 255

    if add_shadow:
        filled = opaque | border
        shadow = np.zeros_like(opaque)
        shadow[1:, 1:] = filled[:-1, :-1]
        shadow &= (~filled)
        res[shadow, 0] = 0
        res[shadow, 1] = 0
        res[shadow, 2] = 0
        res[shadow, 3] = 95
    return res


# ===========================================================================
# PART 1: SCULPTED 3D BLENDER ITEM MESH GENERATORS (ALL 340+ OSRS ITEMS!)
# ===========================================================================

def item_dagger(tier: str):
    m = ItemMesh()
    cm, ch, cl, ct = METAL_PALETTES[tier]
    # Tapered diamond dagger blade
    m.prism_2d([(0.0, 0.85), (0.14, 0.28), (0.11, -0.05), (-0.11, -0.05), (-0.14, 0.28)], thickness=0.06, ridge=0.055, col=cm, hi=ch, lo=cl)
    # Crossguard + leather grip + pommel
    m.box((0.0, 0.0, -0.07), (0.44, 0.12, 0.09), col=ct if tier == "dragon" else cl, hi=ch, lo=cl)
    m.tube([(0.0, 0.0, -0.10), (0.0, 0.0, -0.44)], [0.068, 0.062], sides=6, col="#664222", hi="#8C5D32", lo="#3B230F")
    m.sphere((0.0, 0.0, -0.49), (0.09, 0.09, 0.09), col=ct if tier == "dragon" else cm, hi=ch, lo=cl)
    return m, (18, 14, -44)


def item_sword(tier: str):
    m = ItemMesh()
    cm, ch, cl, ct = METAL_PALETTES[tier]
    m.prism_2d([(0.0, 1.15), (0.13, 0.82), (0.14, -0.18), (-0.14, -0.18), (-0.13, 0.82)], thickness=0.055, ridge=0.055, col=cm, hi=ch, lo=cl)
    m.box((0.0, 0.0, -0.22), (0.52, 0.12, 0.10), col=ct if tier == "dragon" else cl, hi=ch, lo=cl)
    m.tube([(0.0, 0.0, -0.24), (0.0, 0.0, -0.66)], [0.068, 0.064], sides=6, col="#664222", hi="#8C5D32", lo="#3B230F")
    m.sphere((0.0, 0.0, -0.72), (0.10, 0.10, 0.10), col=ct if tier == "dragon" else cm, hi=ch, lo=cl)
    return m, (20, 14, -44)


def item_longsword(tier: str):
    m = ItemMesh()
    cm, ch, cl, ct = METAL_PALETTES[tier]
    m.prism_2d([(0.0, 1.48), (0.11, 1.12), (0.13, -0.26), (-0.13, -0.26), (-0.11, 1.12)], thickness=0.05, ridge=0.05, col=cm, hi=ch, lo=cl)
    # Angled winged medieval crossguard
    m.box((-0.18, 0.0, -0.28), (0.34, 0.11, 0.09), col=ct if tier == "dragon" else cm, hi=ch, lo=cl, rot=(0, 0.22, 0))
    m.box((0.18, 0.0, -0.28), (0.34, 0.11, 0.09), col=ct if tier == "dragon" else cm, hi=ch, lo=cl, rot=(0, -0.22, 0))
    m.tube([(0.0, 0.0, -0.30), (0.0, 0.0, -0.78)], [0.065, 0.062], sides=6, col="#5C3A1E", hi="#855630", lo="#331E0C")
    m.sphere((0.0, 0.0, -0.84), (0.10, 0.10, 0.10), col=ct if tier == "dragon" else cm, hi=ch, lo=cl)
    return m, (20, 14, -45)


def item_scimitar(tier: str):
    """ICONIC OSRS sweeping curved scimitar widening dramatically near crescent tip!"""
    m = ItemMesh()
    cm, ch, cl, ct = METAL_PALETTES[tier]
    # Sweeping curved scimitar blade polygon (narrow at hilt, flaring wide at upper crescent!)
    blade = [
        (-0.07, -0.25), (0.09, -0.25),
        (0.18, 0.12), (0.28, 0.52), (0.32, 0.92),
        (0.12, 1.24),  # sharp sweeping crescent tip
        (-0.16, 1.02), (-0.06, 0.65), (-0.05, 0.22),
    ]
    m.prism_2d(blade, thickness=0.055, ridge=0.055, col=cm, hi=ch, lo=cl)
    # S-curved knuckle guard + curved hilt
    guard_col = ct if tier == "dragon" else "#D9A426" if tier in ("rune", "adamant") else cl
    m.box((0.04, 0.0, -0.28), (0.44, 0.12, 0.09), col=guard_col, hi=ch, lo=cl)
    m.tube([(-0.18, 0.0, -0.28), (-0.24, 0.0, -0.50), (-0.12, 0.0, -0.68)], [0.036, 0.034, 0.036], sides=5, col=guard_col, hi=ch, lo=cl)
    m.tube([(0.0, 0.0, -0.30), (-0.05, 0.0, -0.68)], [0.065, 0.060], sides=6, col="#5E3A1E", hi="#875630", lo="#331E0C")
    m.sphere((-0.07, 0.0, -0.73), (0.09, 0.09, 0.09), col=guard_col, hi=ch, lo=cl)
    return m, (18, 14, -40)


def item_2h_sword(tier: str):
    m = ItemMesh()
    cm, ch, cl, ct = METAL_PALETTES[tier]
    # Massive towering broadsword blade + oversized crossguard + long 2H hilt
    m.prism_2d([(0.0, 1.65), (0.21, 1.25), (0.22, -0.22), (-0.22, -0.22), (-0.21, 1.25)], thickness=0.075, ridge=0.065, col=cm, hi=ch, lo=cl)
    m.box((0.0, 0.0, -0.25), (0.82, 0.16, 0.13), col=ct if tier == "dragon" else cl, hi=ch, lo=cl)
    m.tube([(0.0, 0.0, -0.28), (0.0, 0.0, -1.04)], [0.078, 0.072], sides=6, col="#5C3A1E", hi="#825630", lo="#331E0C")
    m.sphere((0.0, 0.0, -1.12), (0.13, 0.13, 0.13), col=cm, hi=ch, lo=cl)
    return m, (18, 12, -45)


def item_mace(tier: str):
    m = ItemMesh()
    cm, ch, cl, ct = METAL_PALETTES[tier]
    m.tube([(0.0, 0.0, -0.78), (0.0, 0.0, 0.56)], [0.068, 0.065], sides=6, col="#6E4928", hi="#94663B", lo="#402812")
    m.sphere((0.0, 0.0, 0.68), (0.28, 0.28, 0.30), col=cm, hi=ch, lo=cl)
    # 6 protruding medieval mace flanges / spikes
    for k in range(6):
        a = k * (math.pi / 3.0)
        m.box((math.cos(a) * 0.28, math.sin(a) * 0.28, 0.68), (0.16, 0.09, 0.24), col=ch, hi=ch, lo=cl, rot=(0, 0, a))
    m.lathe([(0.12, 0.94), (0.01, 1.18)], sides=5, col=cm, hi=ch, lo=cl)
    return m, (22, 16, -42)


def item_battleaxe(tier: str):
    m = ItemMesh()
    cm, ch, cl, ct = METAL_PALETTES[tier]
    m.tube([(0.0, 0.0, -0.88), (0.0, 0.0, 0.78)], [0.072, 0.068], sides=6, col="#6E4928", hi="#96683D", lo="#402812")
    # Double-bearded curved crescent axe blades on both sides!
    for side in (-1, 1):
        blade = [
            (side * 0.06, 0.42), (side * 0.44, 0.22), (side * 0.58, 0.46),
            (side * 0.58, 0.76), (side * 0.42, 0.96), (side * 0.06, 0.76)
        ]
        m.prism_2d(blade, thickness=0.065, ridge=0.045, col=cm, hi=ch, lo=cl)
    m.lathe([(0.10, 0.76), (0.01, 1.04)], sides=4, col=cm, hi=ch, lo=cl)
    return m, (20, 14, -40)


def item_axe(tier: str):
    m = ItemMesh()
    cm, ch, cl, ct = METAL_PALETTES[tier]
    m.tube([(0.0, 0.0, -0.85), (0.0, 0.0, 0.74)], [0.072, 0.070], sides=6, col="#785230", hi="#A17244", lo="#452C16")
    # Single classic OSRS hatchet chopping blade projecting +X
    blade = [(-0.14, 0.48), (0.50, 0.28), (0.56, 0.56), (0.48, 0.84), (-0.14, 0.74)]
    m.prism_2d(blade, thickness=0.09, ridge=0.05, col=cm, hi=ch, lo=cl)
    return m, (20, 14, -40)


def item_pickaxe(tier: str):
    m = ItemMesh()
    cm, ch, cl, ct = METAL_PALETTES[tier]
    m.tube([(0.0, 0.0, -0.88), (0.0, 0.0, 0.72)], [0.068, 0.068], sides=6, col="#785230", hi="#A17244", lo="#452C16")
    # Curved symmetrical double-pointed metallic pickaxe head
    pts = [(-0.68, 0.0, 0.36), (-0.36, 0.0, 0.64), (0.0, 0.0, 0.72), (0.36, 0.0, 0.64), (0.68, 0.0, 0.36)]
    rads = [0.025, 0.095, 0.135, 0.095, 0.025]
    m.tube(pts, rads, sides=5, col=cm, hi=ch, lo=cl)
    return m, (20, 14, -40)


def item_spear(tier: str):
    m = ItemMesh()
    cm, ch, cl, ct = METAL_PALETTES[tier]
    m.tube([(0.0, 0.0, -1.15), (0.0, 0.0, 0.68)], [0.056, 0.052], sides=6, col="#785230", hi="#A17244", lo="#452C16")
    m.prism_2d([(0.0, 1.25), (0.17, 0.82), (0.08, 0.62), (-0.08, 0.62), (-0.17, 0.82)], thickness=0.055, ridge=0.05, col=cm, hi=ch, lo=cl)
    return m, (18, 14, -46)


def item_arrowtips(tier: str):
    m = ItemMesh()
    cm, ch, cl, ct = METAL_PALETTES[tier]
    # Iconic cluster of 3 barbed metal arrowheads!
    for ox, oz, rot in ((-0.28, -0.10, -0.25), (0.04, 0.14, 0.05), (0.32, -0.14, 0.28)):
        m.prism_2d([(0.0, 0.38), (0.20, -0.22), (0.0, -0.10), (-0.20, -0.22)], thickness=0.07, ridge=0.045, center=(ox, 0, oz), rot=(0, rot, 0), col=cm, hi=ch, lo=cl)
    return m, (14, 18, -20)


def item_arrow(tier: str = None, has_head=True, has_feathers=True):
    m = ItemMesh()
    # Pair of crisp OSRS arrows bundled side by side for bold readability at 36x32!
    for off in (-0.12, 0.12):
        m.tube([(off, 0.0, -0.82), (off, 0.0, 0.64)], [0.042, 0.040], sides=5, col="#876038", hi="#AD7F4F", lo="#54381E")
        if has_head and tier:
            cm, ch, cl, _ = METAL_PALETTES[tier]
            m.prism_2d([(off, 1.02), (off + 0.14, 0.56), (off, 0.65), (off - 0.14, 0.56)], thickness=0.05, ridge=0.04, col=cm, hi=ch, lo=cl)
        if has_feathers:
            f_col = "#E8E4DA" if tier != "rune" else "#D93232"
            m.prism_2d([(off - 0.02, -0.45), (off - 0.18, -0.62), (off - 0.16, -0.88), (off - 0.02, -0.78)], thickness=0.03, col=f_col, hi="#FFFFFF", lo="#A6A096")
            m.prism_2d([(off + 0.02, -0.45), (off + 0.18, -0.62), (off + 0.16, -0.88), (off + 0.02, -0.78)], thickness=0.03, col="#D43030", hi="#F55B5B", lo="#871818")
    return m, (18, 16, -44)


def item_med_helm(tier: str, horned=False):
    m = ItemMesh()
    cm, ch, cl, ct = METAL_PALETTES[tier]
    # Open-face domed medieval helm with brow rim, cheek plates & nasal bar
    m.lathe([(0.44, -0.05), (0.46, 0.12), (0.42, 0.34), (0.28, 0.52), (0.04, 0.58)], sides=10, col=cm, hi=ch, lo=cl, cap_bot=False)
    m.lathe([(0.49, -0.06), (0.49, 0.06)], sides=10, col=ct if tier == "dragon" else cl, hi=ch, lo=cl)
    # Cheek guards & nasal bar
    m.box((-0.34, -0.10, -0.22), (0.14, 0.28, 0.34), col=cm, hi=ch, lo=cl)
    m.box((0.34, -0.10, -0.22), (0.14, 0.28, 0.34), col=cm, hi=ch, lo=cl)
    m.box((0.0, -0.44, -0.14), (0.09, 0.08, 0.28), col=ch, hi=ch, lo=cl)
    # Dark interior hollow
    m.lathe([(0.36, -0.24), (0.36, 0.05)], sides=8, col="#18171A", hi="#242228", lo="#0A090C", unlit=True)
    if horned:
        # Iconic Dragon Med Helm twin curved horns!
        for s in (-1, 1):
            m.tube([(s * 0.36, 0.0, 0.24), (s * 0.62, -0.08, 0.44), (s * 0.72, -0.16, 0.74)], [0.10, 0.075, 0.02], sides=6, col="#E0D8C4", hi="#FFFFFF", lo="#968E7A")
    return m, (32, 18, 0)


def item_full_helm(tier: str, special: str = None):
    m = ItemMesh()
    if special:
        cm, ch, cl, acc, crest = SPECIAL_ARMOR_PALETTES[special]
        acc_hi = scale_rgb(hex_rgb(acc), 1.24)
        acc_lo = scale_rgb(hex_rgb(acc), 0.72)
    else:
        cm, ch, cl, ct = METAL_PALETTES[tier]
        acc, crest = None, None
    # Iconic enclosed OSRS great-helm with central vertical crest & dark T-visor slit!
    m.lathe([(0.40, -0.42), (0.44, -0.10), (0.45, 0.24), (0.32, 0.48), (0.06, 0.56)], sides=8, col=cm, hi=ch, lo=cl)
    # Raised top crest ridge (vivid trim/god accent on (t)/(g)/God helms!)
    if acc:
        m.box((0.0, 0.0, 0.40), (0.14, 0.76, 0.30), col=acc, hi=acc_hi, lo=acc_lo)
        m.lathe([(0.44, -0.42), (0.45, -0.30)], sides=8, col=acc, hi=acc_hi, lo=acc_lo)
        m.box((0.0, -0.42, 0.16), (0.52, 0.06, 0.07), col=acc, hi=acc_hi, lo=acc_lo)
    else:
        m.box((0.0, 0.0, 0.38), (0.11, 0.72, 0.28), col=ch, hi=ch, lo=cl)
    # Iconic crisp black T-shaped visor slit on front (-Y)!
    m.box((0.0, -0.45, 0.06), (0.48, 0.08, 0.10), col="#101014", hi="#18181E", lo="#060608", unlit=True)
    m.box((0.0, -0.45, -0.14), (0.12, 0.08, 0.34), col="#101014", hi="#18181E", lo="#060608", unlit=True)
    return m, (32, 18, 0)


def item_sq_shield(tier: str):
    m = ItemMesh()
    cm, ch, cl, ct = METAL_PALETTES[tier]
    pts = [(-0.48, 0.50), (0.48, 0.50), (0.46, -0.26), (0.28, -0.48), (-0.28, -0.48), (-0.46, -0.26)]
    m.prism_2d(pts, thickness=0.10, col=cl, hi=cm, lo=cl)
    inner = [(x * 0.84, z * 0.84) for x, z in pts]
    m.prism_2d(inner, thickness=0.13, col=cm, hi=ch, lo=cl)
    m.sphere((0.0, -0.10, 0.04), (0.20, 0.11, 0.20), col=ch, hi=ch, lo=cm)
    return m, (28, 16, 0)


def item_kiteshield(tier: str, anti_dragon=False, special: str = None):
    m = ItemMesh()
    acc, crest = None, None
    if anti_dragon:
        cm, ch, cl, ct = "#D94418", "#FF7D38", "#801C08", "#3B3E46"
    elif special:
        cm, ch, cl, acc, crest = SPECIAL_ARMOR_PALETTES[special]
        ct = acc
    else:
        cm, ch, cl, ct = METAL_PALETTES[tier]
    pts = [(-0.46, 0.62), (0.0, 0.68), (0.46, 0.62), (0.44, 0.02), (0.28, -0.42), (0.0, -0.74), (-0.28, -0.42), (-0.44, 0.02)]
    rim_hi = scale_rgb(hex_rgb(acc), 1.24) if acc else ch
    rim_lo = scale_rgb(hex_rgb(acc), 0.72) if acc else cl
    m.prism_2d(pts, thickness=0.11, col=acc if acc else (ct if anti_dragon else ch), hi=rim_hi, lo=rim_lo)
    inner = [(x * 0.84, z * 0.86) for x, z in pts]
    m.prism_2d(inner, thickness=0.13, ridge=0.10, col=cm, hi=ch, lo=cl)
    if anti_dragon:
        # Bright golden flame crest in center of Anti-Dragon Shield!
        m.prism_2d([(0.0, 0.34), (0.18, -0.02), (0.08, -0.28), (-0.08, -0.28), (-0.18, -0.02)], thickness=0.16, col="#F5C428", hi="#FFF07A", lo="#B87A0E")
    elif crest == "sara":
        # Royal blue Saradomin star-cross!
        m.box((0.0, -0.14, 0.04), (0.13, 0.08, 0.72), col=acc, hi=rim_hi, lo=rim_lo, unlit=True)
        m.box((0.0, -0.14, 0.14), (0.48, 0.08, 0.13), col=acc, hi=rim_hi, lo=rim_lo, unlit=True)
    elif crest == "zamo":
        # Fierce crimson Zamorak diamond & horns!
        m.box((0.0, -0.14, 0.04), (0.28, 0.08, 0.28), col=acc, hi=rim_hi, lo=rim_lo, rot=(0, 0.785, 0), unlit=True)
        m.box((0.0, -0.14, 0.30), (0.44, 0.08, 0.10), col=acc, hi=rim_hi, lo=rim_lo, unlit=True)
    elif crest == "guth":
        # Iconic emerald-jade Guthix balance rune!
        m.box((0.0, -0.14, 0.04), (0.14, 0.08, 0.70), col=acc, hi=rim_hi, lo=rim_lo, unlit=True)
        m.sphere((0.0, -0.15, 0.12), (0.22, 0.07, 0.22), col=acc, hi=rim_hi, lo=rim_lo, unlit=True)
    elif acc:
        # Crisp vertical trim stripe down center of (t) & (g) kiteshields!
        m.box((0.0, -0.14, 0.02), (0.12, 0.08, 0.88), col=acc, hi=rim_hi, lo=rim_lo)
    return m, (30, 18, 0)


def item_wooden_shield():
    m = ItemMesh()
    # Classic round vertical oak plank shield w/ iron central boss
    m.lathe([(0.56, -0.06), (0.56, 0.06)], rot=(math.pi * 0.5, 0, 0), sides=10, col="#7A522C", hi="#A17040", lo="#4A3018")
    for px in (-0.24, 0.0, 0.24):
        m.box((px, -0.065, 0.0), (0.03, 0.02, 0.96), col="#4A3018", hi="#5E3D20", lo="#2B1A0C")
    m.sphere((0.0, -0.08, 0.0), (0.20, 0.11, 0.20), col="#686E75", hi="#9BA3AD", lo="#3A3E44")
    return m, (28, 16, 0)


def item_platebody(tier: str, special: str = None):
    m = ItemMesh()
    if special:
        cm, ch, cl, acc, crest = SPECIAL_ARMOR_PALETTES[special]
        acc_hi = scale_rgb(hex_rgb(acc), 1.24)
        acc_lo = scale_rgb(hex_rgb(acc), 0.72)
        ct = acc
    else:
        cm, ch, cl, ct = METAL_PALETTES[tier]
        acc, crest = None, None
    # Broad armored torso cuirass with angled shoulder pauldrons & central chest keel!
    m.box((0.0, 0.0, 0.02), (0.76, 0.36, 0.88), col=cm, hi=ch, lo=cl, taper_x=1.18, taper_y=1.10)
    # Central chest vertical ridge keel (highlighted w/ trim/god accent!)
    if acc:
        m.box((0.0, -0.21, 0.06), (0.20, 0.10, 0.80), col=acc, hi=acc_hi, lo=acc_lo)
        if crest:
            m.box((0.0, -0.22, 0.16), (0.50, 0.09, 0.14), col=acc, hi=acc_hi, lo=acc_lo)
    else:
        m.box((0.0, -0.20, 0.06), (0.16, 0.10, 0.78), col=ch, hi=ch, lo=cm)
    # Bulky protruding shoulder pauldrons & upper arm brassards
    for s in (-1, 1):
        m.sphere((s * 0.50, 0.0, 0.36), (0.24, 0.22, 0.22), col=acc if acc else ch, hi=acc_hi if acc else ch, lo=acc_lo if acc else cl)
        m.tube([(s * 0.50, 0.0, 0.32), (s * 0.58, 0.0, -0.14)], [0.16, 0.13], sides=6, col=cm, hi=ch, lo=cl)
    # Waist belt trim
    m.box((0.0, 0.0, -0.36), (0.80, 0.42, 0.14), col=acc if acc else ct, hi=acc_hi if acc else cm, lo=acc_lo if acc else cl)
    return m, (26, 18, 0)


def item_chainbody(tier: str):
    m = ItemMesh()
    cm, ch, cl, ct = METAL_PALETTES[tier]
    # Fitted mail tunic with alternating subtle light/dark mail checker ribs & short sleeves!
    m.box((0.0, 0.0, 0.0), (0.68, 0.32, 0.86), col=cm, hi=ch, lo=cl, taper_x=1.08)
    for row in range(4):
        rz = -0.28 + row * 0.19
        for col_i in range(3):
            rx = -0.20 + col_i * 0.20
            c = ch if (row + col_i) % 2 == 0 else cl
            m.box((rx, -0.17, rz), (0.16, 0.04, 0.13), col=c, hi=ch, lo=cl)
    for s in (-1, 1):
        m.tube([(s * 0.36, 0.0, 0.30), (s * 0.58, 0.0, 0.06)], [0.16, 0.13], sides=6, col=cm, hi=ch, lo=cl)
    return m, (26, 18, 0)


def item_platelegs(tier: str, special: str = None):
    m = ItemMesh()
    if special:
        cm, ch, cl, acc, _ = SPECIAL_ARMOR_PALETTES[special]
        acc_hi = scale_rgb(hex_rgb(acc), 1.24)
        acc_lo = scale_rgb(hex_rgb(acc), 0.72)
    else:
        cm, ch, cl, ct = METAL_PALETTES[tier]
        acc = None
    m.box((0.0, 0.0, 0.44), (0.72, 0.32, 0.24), col=acc if acc else cm, hi=acc_hi if acc else ch, lo=acc_lo if acc else cl)
    for s in (-1, 1):
        m.tube([(s * 0.22, 0.0, 0.38), (s * 0.24, 0.0, -0.56)], [0.19, 0.14], sides=6, col=cm, hi=ch, lo=cl)
        # Iconic protruding diamond knee cops (trimmed in gold/god accent on special platelegs!)
        m.box((s * 0.23, -0.17, -0.06), (0.20, 0.13, 0.20), col=acc if acc else ch, hi=acc_hi if acc else ch, lo=acc_lo if acc else cl, rot=(0, 0.785, 0))
        if acc:
            m.box((s * 0.24, -0.14, -0.48), (0.28, 0.14, 0.12), col=acc, hi=acc_hi, lo=acc_lo)
    return m, (28, 18, 0)


def item_plateskirt(tier: str):
    m = ItemMesh()
    cm, ch, cl, ct = METAL_PALETTES[tier]
    m.lathe([(0.52, -0.48), (0.44, -0.02), (0.34, 0.44)], sides=8, col=cm, hi=ch, lo=cl)
    m.lathe([(0.36, 0.36), (0.36, 0.48)], sides=8, col=ct, hi=ch, lo=cl)
    return m, (26, 20, 0)


def item_bow(wood: str, is_long=False, strung: bool = True):
    m = ItemMesh()
    cm, ch, cl = WOOD_PALETTES[wood]
    h = 1.25 if is_long else 0.96
    curve = 0.34 if is_long else 0.42
    pts = [
        (0.0, 0.0, -h),
        (curve * 0.65, 0.0, -h * 0.65),
        (curve, 0.0, -h * 0.22),
        (curve * 1.04, 0.0, 0.0),
        (curve, 0.0, h * 0.22),
        (curve * 0.65, 0.0, h * 0.65),
        (0.0, 0.0, h),
    ]
    rads = [0.035, 0.058, 0.072, 0.080, 0.072, 0.058, 0.035]
    m.tube(pts, rads, sides=6, col=cm, hi=ch, lo=cl)
    # Leather center grip (+ crisp pale bowstring when strung!)
    m.box((curve * 1.04, 0.0, 0.0), (0.11, 0.12, 0.26), col="#4A2E16", hi="#6E4724", lo="#2B1A0B")
    if strung:
        m.tube([(0.0, 0.0, -h * 0.96), (0.0, 0.0, h * 0.96)], [0.024, 0.024], sides=4, col="#E6E0CE", hi="#FFFFFF", lo="#B5AE9B", unlit=True)
    if wood == "magic":
        # Glowing cyan runes/sparkles on Magic Bows!
        for z in (-0.42, 0.42):
            m.sphere((curve * 0.95, -0.06, z), (0.07, 0.07, 0.07), col="#7CE8FF", hi="#FFFFFF", lo="#2E98D4", unlit=True)
    return m, (16, 12, -32)


def item_staff(element: str = None, battlestaff: bool = False):
    m = ItemMesh()
    shaft_col = ("#5C3B1E", "#8A5D34", "#331D0C") if battlestaff else ("#6E4928", "#96683C", "#3E2712")
    rad_bot, rad_top = (0.082, 0.080) if battlestaff else (0.064, 0.062)
    m.tube([(0.0, 0.0, -1.12), (0.0, 0.0, 0.72)], [rad_bot, rad_top], sides=6, col=shaft_col[0], hi=shaft_col[1], lo=shaft_col[2])
    if battlestaff:
        # Gilded ornate battlestaff rings & pommel cap!
        for z_ring in (-1.06, -0.35, 0.22, 0.64):
            m.lathe([(0.105, z_ring - 0.045), (0.105, z_ring + 0.045)], sides=8, col="#E0AB28", hi="#FFF07A", lo="#8F650C")
    if element:
        orb_cols = {
            "air":   ("#E4EEF5", "#FFFFFF", "#9BB2C4"),
            "water": ("#2482E0", "#7AC4FF", "#114887"),
            "earth": ("#598532", "#8EC456", "#3E301C"),
            "fire":  ("#F25216", "#FFD848", "#A62008"),
            "lava":  ("#FF5A14", "#FFEE58", "#9E1806"),
            "mud":   ("#4E7E62", "#78B89A", "#4A3A20"),
        }
        ocm, och, ocl = orb_cols[element]
        # Curved cradling prongs + glowing faceted elemental orb!
        prong_col = ("#E0AB28", "#FFF07A", "#8F650C") if battlestaff else ("#5C3B1E", "#825630", "#36200E")
        for k in range(4):
            a = k * (math.pi * 0.5) + 0.4
            ca, sa = math.cos(a), math.sin(a)
            spread = 0.30 if battlestaff else 0.24
            m.tube([(0, 0, 0.64), (ca * spread, sa * spread, 0.84), (ca * (spread * 0.78), sa * (spread * 0.78), 1.12)], [0.048, 0.042, 0.030], sides=4, col=prong_col[0], hi=prong_col[1], lo=prong_col[2])
        orb_r = 0.26 if battlestaff else 0.21
        m.sphere((0.0, 0.0, 0.96), (orb_r, orb_r, orb_r), col=ocm, hi=och, lo=ocl, unlit=(element in ("lava", "fire")))
        if element == "lava":
            m.sphere((0.0, -0.10, 0.98), (0.14, 0.14, 0.14), col="#FFF052", hi="#FFFFFF", lo="#FF8818", unlit=True)
        elif element == "mud":
            m.sphere((-0.10, -0.08, 1.00), (0.15, 0.14, 0.15), col="#2A88E0", hi="#7CD2FF", lo="#12488C")
            m.sphere((0.10, -0.08, 0.90), (0.14, 0.14, 0.14), col="#7A562C", hi="#A67A44", lo="#422B12")
    else:
        m.sphere((0.0, 0.0, 0.78), (0.10, 0.10, 0.12), col="#825832", hi="#AB7849", lo="#4A3018")
    return m, (20, 14, -44)


def item_logs(wood: str):
    m = ItemMesh()
    cm, ch, cl = WOOD_PALETTES[wood]
    # Iconic OSRS stacked 3-log bundle showing bark & pale wood-ring end caps!
    positions = [(-0.24, -0.14), (0.24, -0.14), (0.0, 0.20)]
    for ox, oz in positions:
        m.lathe([(0.22, -0.58), (0.21, 0.58)], center=(ox, 0.0, oz), rot=(math.pi * 0.5, 0, 0.08), sides=7, col=cm, hi=ch, lo=cl)
        end_c = ("#9CE8FF", "#FFFFFF", "#4AA4D8") if wood == "magic" else ("#D4BA88", "#F0DCA8", "#9E8254")
        m.lathe([(0.16, -0.60), (0.16, -0.57)], center=(ox, 0.0, oz), rot=(math.pi * 0.5, 0, 0.08), sides=7, col=end_c[0], hi=end_c[1], lo=end_c[2])
    if wood == "magic":
        # Shimmering OSRS Magic Log cyan-white stardust sparkles!
        for sx, sy, sz in ((-0.32, -0.26, 0.26), (0.30, -0.20, 0.34), (0.02, -0.34, -0.12), (-0.12, -0.24, 0.46)):
            m.sphere((sx, sy, sz), (0.075, 0.075, 0.075), col="#9CEEFF", hi="#FFFFFF", lo="#48B4F0", unlit=True)
    return m, (36, 26, 0)


def item_ore(kind: str):
    m = ItemMesh()
    ore_map = {
        "rune_essence":    ("#CFD6E0", "#F5FAFF", "#8294A8", "#88B8D8"),
        "clay":            ("#A67C52", "#CC9E70", "#6E4D2E", "#8A623B"),
        "copper_ore":      ("#B86632", "#E89254", "#733A16", "#66645E"),
        "tin_ore":         ("#BFC4C9", "#EBF0F5", "#7A8087", "#66645E"),
        "iron_ore":        ("#5E4536", "#8A6854", "#36251B", "#4F4D49"),
        "silver_ore":      ("#D6E0EB", "#FFFFFF", "#8C98A6", "#6B6A66"),
        "coal":            ("#26252B", "#474550", "#100F12", "#1A191E"),
        "gold_ore":        ("#E0AA24", "#FFE066", "#8F650C", "#6E6C66"),
        "mithril_ore":     ("#3F4885", "#7682CF", "#20254D", "#5E5D58"),
        "adamantite_ore":  ("#3B7852", "#68BA86", "#1D452B", "#5E5D58"),
        "runite_ore":      ("#3A8CAE", "#74CFF0", "#1C526B", "#5E5D58"),
    }
    cm, ch, cl, base = ore_map[kind]
    if kind in ("coal", "clay", "rune_essence"):
        m.sphere((0, 0, 0), (0.56, 0.48, 0.44), subdiv=1, col=cm, hi=ch, lo=cl, jitter=0.22, seed=len(kind) * 7)
        m.sphere((0.28, -0.18, -0.10), (0.28, 0.25, 0.24), subdiv=1, col=cm, hi=ch, lo=cl, jitter=0.18, seed=len(kind) * 13)
    else:
        # Chunky jagged ore stone with big rich metallic mineral veins!
        m.sphere((0, 0, 0), (0.52, 0.46, 0.42), subdiv=1, col=base, hi="#8C8A82", lo="#3E3D38", jitter=0.22, seed=len(kind) * 11)
        for ox, oy, oz, r in ((0.0, -0.22, 0.24, 0.24), (0.30, -0.16, 0.02, 0.21), (-0.28, -0.14, 0.06, 0.20), (0.04, 0.14, 0.26, 0.19)):
            m.sphere((ox, oy, oz), (r, r * 0.9, r * 0.85), subdiv=1, col=cm, hi=ch, lo=cl, jitter=0.15, seed=int((ox + 2) * 31))
    return m, (32, 26, 0)


def item_bar(tier: str):
    m = ItemMesh()
    cm, ch, cl, _ = METAL_PALETTES[tier]
    # Classic beveled trapezoidal OSRS metal ingot bar!
    m.box((0.0, 0.0, 0.0), (1.05, 0.56, 0.34), col=cm, hi=ch, lo=cl, taper_x=0.78, taper_y=0.72)
    return m, (36, 30, 0)


def item_gem(gem: str, cut=True):
    m = ItemMesh()
    cm, ch, cl = GEM_PALETTES[gem]
    if cut:
        # Brilliant faceted oval/octagonal cut gemstone!
        m.lathe([(0.02, -0.34), (0.48, 0.0), (0.44, 0.12), (0.28, 0.26)], sides=8, col=cm, hi=ch, lo=cl)
    else:
        # Rough chunky uncut crystalline stone!
        m.sphere((0, 0, 0), (0.44, 0.38, 0.52), subdiv=1, col=cm, hi=ch, lo=cl, jitter=0.24, seed=len(gem) * 19)
    return m, (24, 34, 0)


def item_potion(kind: str, doses: int):
    m = ItemMesh()
    cm, ch, cl = POTION_COLORS[kind]
    # Clear glass flask neck + cork stopper + rounded bulb containing exact dose level (1..4)!
    glass_c = "#BDD6E6"
    # Liquid fill proportional to doses (1..4)
    fill_h = 0.14 + doses * 0.14  # -0.45 .. +0.25
    liq_top = -0.45 + fill_h
    m.lathe([(0.18, -0.46), (0.40, -0.26), (0.38, min(0.06, liq_top)), (0.30 if doses >= 3 else 0.38, liq_top)], sides=10, col=cm, hi=ch, lo=cl)
    # Upper glass shoulder & slender vial neck
    m.lathe([(0.34, max(-0.02, liq_top)), (0.14, 0.26), (0.14, 0.54), (0.20, 0.58)], sides=10, col=glass_c, hi="#EEF8FF", lo="#7D9BB0")
    # Brown cork stopper
    m.lathe([(0.12, 0.56), (0.14, 0.72)], sides=8, col="#8C623B", hi="#B58454", lo="#54381E")
    return m, (24, 18, 0)


def item_vial():
    m = ItemMesh()
    m.lathe([(0.18, -0.46), (0.38, -0.22), (0.34, 0.08), (0.14, 0.28), (0.14, 0.54), (0.20, 0.58)], sides=10, col="#BDD6E6", hi="#F2FAFF", lo="#7A97AD")
    return m, (24, 18, 0)


def item_rune(kind: str):
    """Iconic flat round OSRS runestone with raised 3D colored elemental/catalytic glyph on top!"""
    m = ItemMesh()
    # Flat smooth beveled grey stone disc
    m.lathe([(0.52, -0.14), (0.58, 0.0), (0.52, 0.14)], sides=10, col="#9A9C9E", hi="#C7CACD", lo="#5D6064")
    # Distinct 3D colored glyph carved on top (Z = +0.16..0.24)
    if kind == "air_rune":
        # Bright white swirling wind curls
        m.tube([(-0.28, -0.14, 0.18), (0.0, -0.24, 0.18), (0.26, -0.06, 0.18), (0.05, 0.18, 0.18), (-0.22, 0.12, 0.18)], [0.065]*5, sides=5, col="#FFFFFF", hi="#FFFFFF", lo="#CBE0F0", unlit=True)
    elif kind == "water_rune":
        # Vibrant blue water droplet
        m.prism_2d([(0.0, 0.34), (0.24, -0.06), (0.16, -0.30), (-0.16, -0.30), (-0.24, -0.06)], thickness=0.09, center=(0, 0, 0.18), rot=(math.pi * 0.5, 0, 0), col="#1E7AE6", hi="#70C2FF", lo="#104A94", unlit=True)
    elif kind == "earth_rune":
        # Rich earthy brown + green mountain peak
        m.prism_2d([(0.0, 0.32), (0.34, -0.24), (-0.34, -0.24)], thickness=0.09, center=(0, 0, 0.18), rot=(math.pi * 0.5, 0, 0), col="#7A5228", hi="#A8743E", lo="#4A3016", unlit=True)
        m.box((0.0, 0.10, 0.22), (0.26, 0.14, 0.06), col="#3D8A34", hi="#64BD58", lo="#22541C", unlit=True)
    elif kind == "fire_rune":
        # Blazing crimson-orange flame tongue
        m.prism_2d([(0.0, 0.36), (0.26, 0.0), (0.18, -0.28), (-0.18, -0.28), (-0.26, 0.0)], thickness=0.09, center=(0, 0, 0.18), rot=(math.pi * 0.5, 0, 0), col="#E63A14", hi="#FF8830", lo="#991A06", unlit=True)
        m.sphere((0.0, -0.06, 0.22), (0.12, 0.14, 0.06), col="#FFE038", hi="#FFF896", lo="#E89E14", unlit=True)
    elif kind == "mind_rune":
        # Bright orange stylized mind head/circle
        m.sphere((0.0, 0.04, 0.19), (0.24, 0.24, 0.07), col="#E8841C", hi="#FFB652", lo="#9C4E08", unlit=True)
        m.box((0.0, -0.20, 0.19), (0.16, 0.16, 0.07), col="#E8841C", hi="#FFB652", lo="#9C4E08", unlit=True)
    elif kind == "body_rune":
        # Royal blue armored torso icon
        m.box((0.0, 0.02, 0.19), (0.36, 0.36, 0.07), col="#2458C4", hi="#5C94FF", lo="#123278", unlit=True)
        m.box((-0.24, 0.10, 0.19), (0.14, 0.18, 0.07), col="#2458C4", hi="#5C94FF", lo="#123278", unlit=True)
        m.box((0.24, 0.10, 0.19), (0.14, 0.18, 0.07), col="#2458C4", hi="#5C94FF", lo="#123278", unlit=True)
    elif kind == "cosmic_rune":
        # Bright yellow crescent moon & star
        m.tube([(-0.18, 0.24, 0.19), (0.12, 0.18, 0.19), (0.18, -0.06, 0.19), (-0.08, -0.24, 0.19)], [0.075]*4, sides=5, col="#F5D028", hi="#FFF480", lo="#B58E0C", unlit=True)
        m.sphere((-0.18, -0.04, 0.20), (0.09, 0.09, 0.06), col="#FFF480", hi="#FFFFFF", lo="#D4A618", unlit=True)
    elif kind == "chaos_rune":
        # Fierce orange-yellow chaos eyes & jagged mask
        m.sphere((0.0, 0.0, 0.18), (0.28, 0.26, 0.06), col="#E87418", hi="#FFB242", lo="#9C4208", unlit=True)
        m.sphere((-0.11, 0.08, 0.23), (0.07, 0.07, 0.05), col="#FFF048", hi="#FFFFFF", lo="#D4A210", unlit=True)
        m.sphere((0.11, 0.08, 0.23), (0.07, 0.07, 0.05), col="#FFF048", hi="#FFFFFF", lo="#D4A210", unlit=True)
    elif kind == "nature_rune":
        # Iconic vibrant emerald green oak tree!
        m.box((0.0, -0.18, 0.19), (0.12, 0.22, 0.07), col="#6E4926", hi="#96683A", lo="#3E2712", unlit=True)
        m.sphere((0.0, 0.10, 0.20), (0.28, 0.24, 0.08), col="#24A63B", hi="#66E67A", lo="#126120", unlit=True)
    elif kind == "law_rune":
        # Crisp royal blue justice scales!
        m.box((0.0, 0.0, 0.19), (0.08, 0.44, 0.07), col="#1E5AE0", hi="#6AA2FF", lo="#10348C", unlit=True)
        m.box((0.0, 0.16, 0.19), (0.48, 0.08, 0.07), col="#1E5AE0", hi="#6AA2FF", lo="#10348C", unlit=True)
        m.sphere((-0.22, -0.04, 0.19), (0.11, 0.10, 0.07), col="#4E88FF", hi="#99C2FF", lo="#163E9E", unlit=True)
        m.sphere((0.22, -0.04, 0.19), (0.11, 0.10, 0.07), col="#4E88FF", hi="#99C2FF", lo="#163E9E", unlit=True)
    elif kind == "death_rune":
        # Eerie crisp white skull on dark eye sockets!
        m.sphere((0.0, 0.06, 0.19), (0.26, 0.26, 0.07), col="#F5F2EB", hi="#FFFFFF", lo="#B5B0A4", unlit=True)
        m.box((0.0, -0.18, 0.19), (0.20, 0.14, 0.07), col="#F5F2EB", hi="#FFFFFF", lo="#B5B0A4", unlit=True)
        m.sphere((-0.10, 0.08, 0.24), (0.06, 0.06, 0.05), col="#141418", hi="#1E1E24", lo="#060608", unlit=True)
        m.sphere((0.10, 0.08, 0.24), (0.06, 0.06, 0.05), col="#141418", hi="#1E1E24", lo="#060608", unlit=True)
    return m, (12, 56, 0)


def item_coins(stack: int):
    """Dynamic OSRS coin stack meshes (1, 2, 3, 4, 5, 25, 100, 250, 1000, 10000)!"""
    m = ItemMesh()
    cm, ch, cl, _ = METAL_PALETTES["gold"]

    def add_coin(x, y, z, tilt=(0, 0, 0)):
        m.lathe([(0.24, -0.05), (0.24, 0.05)], center=(x, y, z), rot=tilt, sides=10, col=cm, hi=ch, lo=cl)

    if stack <= 1:
        add_coin(0, 0, 0, (0.35, 0.15, 0))
    elif stack == 2:
        add_coin(-0.14, 0.06, 0.0, (0.2, 0.1, 0))
        add_coin(0.14, -0.06, 0.10, (0.3, -0.1, 0))
    elif stack == 3:
        add_coin(-0.18, 0.08, 0.0)
        add_coin(0.16, 0.04, 0.0)
        add_coin(0.0, -0.06, 0.12, (0.2, 0.0, 0))
    elif stack == 4:
        for i in range(3):
            add_coin(-0.12, 0.04, i * 0.10)
        add_coin(0.22, -0.10, 0.02, (0.3, 0.1, 0))
    elif stack <= 5:
        for i in range(4):
            add_coin(-0.10, 0.04, i * 0.10)
        add_coin(0.24, -0.12, 0.0)
        add_coin(0.24, -0.12, 0.10)
    elif stack <= 25:
        for i in range(5):
            add_coin(-0.20, 0.08, i * 0.095)
        for i in range(4):
            add_coin(0.20, 0.06, i * 0.095)
        for i in range(3):
            add_coin(0.0, -0.18, i * 0.095)
    elif stack <= 250:
        for cx, cy, h in ((-0.26, 0.14, 6), (0.24, 0.12, 5), (0.0, 0.24, 7), (-0.12, -0.18, 4), (0.22, -0.16, 3)):
            for i in range(h):
                add_coin(cx, cy, i * 0.09)
    else:
        # Overflowing glittering golden treasure mountain (1000 / 10000+)!
        m.lathe([(0.68, 0.0), (0.58, 0.22), (0.36, 0.44), (0.12, 0.56)], sides=10, col=cm, hi=ch, lo=cl)
        for cx, cy, z in ((-0.42, -0.22, 0.08), (0.44, -0.16, 0.06), (0.0, -0.38, 0.08), (-0.20, 0.18, 0.34), (0.22, 0.10, 0.32), (0.0, 0.0, 0.52)):
            add_coin(cx, cy, z, (0.25, 0.15, 0))
    return m, (24, 34, 0)


def item_fish(kind: str):
    """Distinct sculpted 3D fish silhouettes for Shrimp, Anchovies, Sardine, Herring, Trout, Salmon, Tuna, Lobster, Swordfish, Shark!"""
    m = ItemMesh()
    if "shrimps" in kind:
        col = ("#C4A6A6", "#E6CCCC", "#826868") if "raw" in kind else (("#242224", "#423E42", "#0E0D0E") if "burnt" in kind else ("#F07846", "#FFA678", "#A8441E"))
        # Curled C-shaped prawn + tail fan
        pts = [(0.36, 0.0, 0.30), (0.12, 0.0, 0.44), (-0.24, 0.0, 0.30), (-0.36, 0.0, -0.06), (-0.18, 0.0, -0.36), (0.12, 0.0, -0.38)]
        rads = [0.06, 0.13, 0.16, 0.14, 0.10, 0.05]
        m.tube(pts, rads, sides=6, col=col[0], hi=col[1], lo=col[2])
        return m, (18, 16, 0)

    if "lobster" in kind:
        col = ("#9C7448", "#C49866", "#5E4222") if "raw" in kind else (("#242224", "#423E42", "#0E0D0E") if "burnt" in kind else ("#E03224", "#FF6654", "#8A160E"))
        # Iconic big clawed crustacean!
        m.tube([(0.0, 0.0, -0.58), (0.0, 0.0, -0.18), (0.0, 0.0, 0.24)], [0.12, 0.24, 0.22], sides=7, col=col[0], hi=col[1], lo=col[2])
        # Tail fan
        m.prism_2d([(0.0, -0.52), (0.26, -0.78), (-0.26, -0.78)], thickness=0.07, col=col[0], hi=col[1], lo=col[2])
        # Twin huge arched lobster pincers!
        for s in (-1, 1):
            m.tube([(s * 0.16, 0.0, 0.22), (s * 0.38, 0.0, 0.44), (s * 0.28, 0.0, 0.68)], [0.07, 0.13, 0.10], sides=6, col=col[0], hi=col[1], lo=col[2])
        return m, (16, 26, -24)

    if "swordfish" in kind:
        col = ("#5A82B0", "#8CB8E6", "#2E4B70") if "raw" in kind else ("#B88454", "#E0AA74", "#734D28")
        # Iconic long needle-billed swordfish!
        m.tube([(-0.78, 0.0, 0.0), (-0.34, 0.0, 0.02), (0.16, 0.0, 0.02), (0.58, 0.0, 0.02), (1.18, 0.0, 0.04)],
               [0.05, 0.18, 0.24, 0.14, 0.022], sides=7, col=col[0], hi=col[1], lo=col[2])
        m.prism_2d([(-0.68, 0.0), (-0.98, 0.34), (-0.84, 0.0), (-0.98, -0.34)], thickness=0.05, col=col[0], hi=col[1], lo=col[2])
        m.prism_2d([(0.06, 0.20), (-0.22, 0.46), (-0.24, 0.16)], thickness=0.05, col=col[1], hi=col[1], lo=col[2])
        return m, (18, 16, -28)

    if "shark" in kind:
        col = ("#6A8AA8", "#A4C6E6", "#364E68") if "raw" in kind else ("#A48C74", "#D8BE9E", "#5E4C3C")
        m.tube([(-0.82, 0.0, 0.0), (-0.32, 0.0, 0.02), (0.24, 0.0, 0.04), (0.76, 0.0, 0.0)], [0.06, 0.20, 0.28, 0.08], sides=7, col=col[0], hi=col[1], lo=col[2])
        # Iconic tall dorsal fin + crescent tail + dark eye
        m.prism_2d([(0.16, 0.24), (-0.08, 0.58), (-0.20, 0.22)], thickness=0.06, col=col[0], hi=col[1], lo=col[2])
        m.prism_2d([(-0.74, 0.0), (-1.06, 0.40), (-0.88, 0.0), (-1.02, -0.30)], thickness=0.05, col=col[0], hi=col[1], lo=col[2])
        m.sphere((0.52, -0.14, 0.08), (0.05, 0.05, 0.05), col="#141418", hi="#222228", lo="#060608", unlit=True)
        return m, (18, 16, -26)

    if "anchovies" in kind:
        col = ("#7898B8", "#B0D2F2", "#425B75") if "raw" in kind else (("#242224", "#423E42", "#0E0D0E") if "burnt" in kind else ("#B88248", "#E0AA6E", "#734B22"))
        for oz in (-0.22, 0.22):
            m.tube([(-0.52, 0, oz), (0.0, 0, oz), (0.48, 0, oz)], [0.04, 0.13, 0.05], sides=6, col=col[0], hi=col[1], lo=col[2])
            m.prism_2d([(-0.46, oz), (-0.66, oz + 0.14), (-0.66, oz - 0.14)], thickness=0.04, col=col[0], hi=col[1], lo=col[2])
        return m, (18, 16, -26)

    # Generic sculpted fish species with distinct silhouettes & colors (sardine, herring, trout, salmon, tuna)
    fish_cols = {
        "raw_sardine":  ("#6E8EB0", "#A6C8EB", "#3B526B", 0.20),
        "sardine":      ("#B88854", "#E0B078", "#734F28", 0.20),
        "raw_herring":  ("#5E9696", "#96CFCB", "#345E5E", 0.24),
        "herring":      ("#C48A4E", "#EBBA78", "#7A4F22", 0.24),
        "raw_trout":    ("#8A7B68", "#B8A68E", "#524638", 0.26),
        "trout":        ("#C98E5C", "#F0BA88", "#80522C", 0.26),
        "raw_salmon":   ("#D48882", "#FABBB6", "#8A4A44", 0.28),
        "salmon":       ("#E8744A", "#FFA682", "#993D1E", 0.28),
        "raw_tuna":     ("#4A6E9E", "#7EA8DE", "#243D61", 0.34),
        "tuna":         ("#C4845E", "#EBB088", "#7A4A2E", 0.34),
    }
    cm, ch, cl, girth = fish_cols[kind]
    m.tube([(-0.62, 0, 0), (-0.18, 0, 0.02), (0.24, 0, 0.02), (0.66, 0, 0)], [0.05, girth * 0.85, girth, 0.07], sides=7, col=cm, hi=ch, lo=cl)
    m.prism_2d([(-0.54, 0.0), (-0.86, 0.28), (-0.72, 0.0), (-0.86, -0.28)], thickness=0.05, col=cm, hi=ch, lo=cl)
    m.prism_2d([(0.12, girth * 0.85), (-0.16, girth * 1.45), (-0.22, girth * 0.72)], thickness=0.05, col=ch, hi=ch, lo=cl)
    m.sphere((0.46, -girth * 0.45, 0.06), (0.055, 0.055, 0.055), col="#141418", hi="#222228", lo="#060608", unlit=True)
    return m, (18, 16, -28)


def item_food_or_drink(kind: str):
    m = ItemMesh()
    if kind in ("raw_beef", "raw_rat_meat", "cooked_meat", "burnt_meat"):
        c = {"raw_beef": ("#C93838", "#F26B6B", "#7A1818"),
             "raw_rat_meat": ("#BD5A5A", "#E68A8A", "#752E2E"),
             "cooked_meat": ("#8C4A22", "#BD6C38", "#4D250E"),
             "burnt_meat": ("#242224", "#423E42", "#0E0D0E")}[kind]
        m.prism_2d([(-0.52, -0.18), (0.44, -0.28), (0.58, 0.14), (0.12, 0.36), (-0.48, 0.24)], thickness=0.22, col=c[0], hi=c[1], lo=c[2])
        if kind != "burnt_meat":
            m.sphere((-0.14, -0.11, 0.04), (0.14, 0.08, 0.10), col="#EFEAE0", hi="#FFFFFF", lo="#B5B0A4")
        return m, (24, 34, 0)

    if kind in ("raw_chicken", "cooked_chicken"):
        c = ("#E8B8A8", "#FFDCD0", "#AD7E70") if kind == "raw_chicken" else ("#B86B2E", "#E6954E", "#733D14")
        m.sphere((0.0, 0.0, 0.0), (0.48, 0.36, 0.34), col=c[0], hi=c[1], lo=c[2])
        for sy in (-0.24, 0.24):
            m.tube([(-0.18, sy, -0.06), (-0.54, sy * 1.1, 0.16)], [0.14, 0.07], sides=6, col=c[0], hi=c[1], lo=c[2])
            m.sphere((-0.58, sy * 1.1, 0.19), (0.07, 0.07, 0.07), col="#EFEAE0", hi="#FFFFFF", lo="#B5B0A4")
        return m, (32, 26, 0)

    if kind in ("bread", "burnt_bread", "bread_dough"):
        c = {"bread": ("#C98C3E", "#F0B660", "#7D4F1A"),
             "burnt_bread": ("#242224", "#423E42", "#0E0D0E"),
             "bread_dough": ("#EBE2C8", "#FFF9E8", "#B5AB90")}[kind]
        m.sphere((0.0, 0.0, 0.0), (0.62, 0.38, 0.32), col=c[0], hi=c[1], lo=c[2], jitter=0.06 if kind == "bread_dough" else 0.0)
        if kind == "bread":
            for sx in (-0.24, 0.0, 0.24):
                m.box((sx, 0.0, 0.28), (0.08, 0.44, 0.06), col="#9C6424", hi="#BA7D34", lo="#633D12", rot=(0, 0, 0.35))
        return m, (28, 30, 0)

    if kind in ("cake", "cake_2_3", "slice_of_cake", "chocolate_slice"):
        if kind in ("slice_of_cake", "chocolate_slice"):
            top_c = ("#5C361E", "#855232", "#331B0C") if kind == "chocolate_slice" else ("#F5F0E6", "#FFFFFF", "#C4BEB0")
            m.prism_2d([(-0.46, -0.22), (0.48, -0.22), (0.48, 0.14), (-0.46, 0.14)], thickness=0.38, col="#D9A458", hi="#F7C97E", lo="#8F652A")
            m.prism_2d([(-0.48, 0.12), (0.50, 0.12), (0.50, 0.26), (-0.48, 0.26)], thickness=0.40, col=top_c[0], hi=top_c[1], lo=top_c[2])
            if kind == "slice_of_cake":
                m.sphere((0.18, 0.0, 0.32), (0.10, 0.10, 0.10), col="#D92424", hi="#FF5E5E", lo="#821010")
            return m, (32, 26, 0)
    if kind == "cake_2_3":
        # Cake with an unmistakable 1/3 wedge bitten out!
        pts = [(0.0, 0.0)]
        for i in range(9):
            a = math.radians(30 + i * (250.0 / 8.0))
            pts.append((math.cos(a) * 0.54, math.sin(a) * 0.54))
        # Rotate XZ prism to lie flat in XY!
        m.prism_2d(pts, thickness=0.34, center=(0, 0, -0.04), rot=(math.pi * 0.5, 0, 0), col="#D69E52", hi="#F5C478", lo="#8F6328")
        m.prism_2d(pts, thickness=0.12, center=(0, 0, 0.19), rot=(math.pi * 0.5, 0, 0), col="#F5F0E6", hi="#FFFFFF", lo="#C7C0B2")
        m.sphere((-0.14, 0.08, 0.28), (0.10, 0.10, 0.10), col="#D92222", hi="#FF5C5C", lo="#821010")
        return m, (28, 38, 0)
    if kind == "cake":
        m.lathe([(0.54, -0.22), (0.54, 0.16)], sides=10, col="#D69E52", hi="#F5C478", lo="#8F6328")
        m.lathe([(0.56, 0.14), (0.56, 0.26)], sides=10, col="#F5F0E6", hi="#FFFFFF", lo="#C7C0B2")
        m.sphere((0.0, 0.0, 0.32), (0.11, 0.11, 0.11), col="#D92222", hi="#FF5C5C", lo="#821010")
        return m, (28, 38, 0)

    if kind == "beer":
        # Wooden frothy beer tankard overflowing with cream foam!
        m.lathe([(0.34, -0.44), (0.38, 0.34)], sides=10, col="#875D34", hi="#B07E4A", lo="#4F341A")
        m.lathe([(0.39, -0.24), (0.39, -0.14)], sides=10, col="#4A4F57", hi="#707785", lo="#26292E")
        m.lathe([(0.40, 0.18), (0.40, 0.26)], sides=10, col="#4A4F57", hi="#707785", lo="#26292E")
        m.sphere((0.0, 0.0, 0.38), (0.36, 0.36, 0.18), col="#FAF4E0", hi="#FFFFFF", lo="#CFC6AD")
        m.tube([(0.36, 0, 0.20), (0.58, 0, 0.14), (0.58, 0, -0.20), (0.34, 0, -0.26)], [0.065]*4, sides=5, col="#754F2C", hi="#9E6E40", lo="#452C16")
        return m, (28, 22, 0)

    if kind == "cup_of_tea":
        m.lathe([(0.28, -0.32), (0.40, 0.26), (0.34, 0.26)], sides=10, col="#E6DFD2", hi="#FFFFFF", lo="#A8A092")
        m.lathe([(0.33, 0.16), (0.33, 0.22)], sides=10, col="#7A4C24", hi="#A66B36", lo="#472A12")
        m.tube([(0.36, 0, 0.14), (0.56, 0, 0.08), (0.54, 0, -0.14), (0.32, 0, -0.18)], [0.055]*4, sides=5, col="#E6DFD2", hi="#FFFFFF", lo="#A8A092")
        return m, (28, 28, 0)

    if kind == "jug_of_wine":
        m.lathe([(0.24, -0.48), (0.44, -0.12), (0.40, 0.18), (0.18, 0.34), (0.18, 0.52), (0.24, 0.56)], sides=10, col="#B87A4E", hi="#E09E6E", lo="#754728")
        m.lathe([(0.16, 0.54), (0.16, 0.64)], sides=8, col="#8C1E2E", hi="#BD384B", lo="#520D18")
        m.tube([(0.20, 0, 0.44), (0.52, 0, 0.36), (0.54, 0, 0.04), (0.40, 0, -0.06)], [0.06]*4, sides=5, col="#A66A40", hi="#CC8B5C", lo="#663E20")
        return m, (28, 20, 0)

    if kind == "egg":
        m.sphere((0, 0, 0), (0.38, 0.38, 0.50), subdiv=1, col="#F5EFE2", hi="#FFFFFF", lo="#C4BCB0")
        return m, (24, 22, 0)

    if kind == "wheat":
        for ox, rot in ((-0.16, -0.22), (0.0, 0.0), (0.16, 0.22)):
            m.tube([(ox * 0.4, 0, -0.58), (ox, 0, 0.18)], [0.055, 0.045], sides=5, col="#C9A83A", hi="#F0D05C", lo="#82681A")
            m.sphere((ox * 1.15, 0, 0.38), (0.12, 0.10, 0.26), col="#E0BE44", hi="#FFF078", lo="#997A1E", rot=(0, rot, 0))
        m.lathe([(0.20, -0.18), (0.20, -0.06)], sides=8, col="#9E622E", hi="#C47E40", lo="#5E3614")
        return m, (20, 18, -20)
    return m, (28, 22, 0)


def item_tool_or_container(kind: str):
    m = ItemMesh()
    if kind == "tinderbox":
        m.box((0, 0, -0.06), (0.86, 0.58, 0.42), col="#7A522C", hi="#A17040", lo="#4A3018")
        m.box((0, 0.04, 0.20), (0.90, 0.62, 0.14), col="#614020", hi="#875C32", lo="#3B2410", rot=(-0.22, 0, 0))
        m.sphere((0.0, -0.08, 0.16), (0.16, 0.14, 0.14), col="#FF7E1C", hi="#FFF066", lo="#B8300A", unlit=True)
        return m, (34, 28, 0)
    if kind == "hammer":
        m.tube([(0, 0, -0.78), (0, 0, 0.54)], [0.075, 0.072], sides=6, col="#7A522C", hi="#A17040", lo="#4A3018")
        m.lathe([(0.20, -0.44), (0.22, 0.0), (0.20, 0.44)], center=(0, 0, 0.58), rot=(0, math.pi * 0.5, 0), sides=8, col="#686E75", hi="#9BA3AD", lo="#3A3E44")
        return m, (22, 16, -40)
    if kind == "chisel":
        m.tube([(0, 0, -0.72), (0, 0, -0.08)], [0.10, 0.085], sides=6, col="#7A522C", hi="#A17040", lo="#4A3018")
        m.prism_2d([(-0.08, -0.08), (0.08, -0.08), (0.13, 0.78), (-0.13, 0.78)], thickness=0.06, col="#9AA5B2", hi="#DCE6F0", lo="#5B6470")
        return m, (20, 14, -44)
    if kind == "knife":
        m.tube([(0, 0, -0.68), (0, 0, -0.14)], [0.085, 0.08], sides=6, col="#6E4928", hi="#96683C", lo="#402812")
        m.prism_2d([(-0.09, -0.14), (0.10, -0.14), (0.16, 0.44), (0.0, 0.80), (-0.10, 0.36)], thickness=0.055, ridge=0.04, col="#9AA5B2", hi="#DCE6F0", lo="#5B6470")
        return m, (18, 14, -44)
    if kind == "needle":
        m.tube([(0, 0, -0.82), (0, 0, 0.82)], [0.02, 0.065], sides=6, col="#C4CCD4", hi="#FFFFFF", lo="#757E87")
        m.box((0, -0.06, 0.62), (0.04, 0.05, 0.16), col="#18181E", hi="#24242C", lo="#0A0A0E", unlit=True)
        return m, (18, 14, -46)
    if kind == "thread":
        # Wooden bobbin spool wound with cream thread!
        m.lathe([(0.34, -0.44), (0.34, -0.32), (0.28, -0.30), (0.28, 0.30), (0.34, 0.32), (0.34, 0.44)], sides=10, col="#7A522C", hi="#A17040", lo="#4A3018")
        m.lathe([(0.31, -0.28), (0.33, 0.0), (0.31, 0.28)], sides=10, col="#F2ECE0", hi="#FFFFFF", lo="#BDB6A8")
        return m, (28, 22, -16)
    if kind == "shears":
        # Classic U-shaped spring steel sheep shears!
        m.tube([(-0.18, 0, 0.0), (-0.28, 0, -0.52), (0.0, 0, -0.74), (0.28, 0, -0.52), (0.18, 0, 0.0)], [0.065]*5, sides=6, col="#8A929C", hi="#C4CCD4", lo="#4A5058")
        m.prism_2d([(-0.14, 0.0), (-0.30, 0.14), (0.10, 0.78), (0.06, 0.04)], thickness=0.055, col="#B4BDC7", hi="#E8F0F8", lo="#6A727A")
        m.prism_2d([(0.14, 0.0), (0.30, 0.14), (-0.10, 0.78), (-0.06, 0.04)], thickness=0.055, col="#9AA5B2", hi="#DCE6F0", lo="#58606A")
        return m, (22, 16, -24)
    if kind == "small_fishing_net":
        # Looped tan netting mesh on wooden hoop!
        pts = [(math.cos(2 * math.pi * i / 12) * 0.48, 0, math.sin(2 * math.pi * i / 12) * 0.48 + 0.18) for i in range(13)]
        m.tube(pts, [0.055]*13, sides=5, col="#78522E", hi="#A17244", lo="#452C16")
        m.tube([(0, 0, -0.30), (0, 0, -0.82)], [0.065, 0.060], sides=6, col="#78522E", hi="#A17244", lo="#452C16")
        for off in (-0.24, 0.0, 0.24):
            m.box((off, 0.04, 0.18), (0.04, 0.04, 0.84), col="#C9B282", hi="#E8D4A4", lo="#8A764E")
            m.box((0.0, 0.04, 0.18 + off), (0.84, 0.04, 0.04), col="#C9B282", hi="#E8D4A4", lo="#8A764E")
        return m, (22, 16, -34)
    if kind in ("fishing_rod", "fly_fishing_rod"):
        m.tube([(-0.62, 0, -0.78), (-0.10, 0, -0.05), (0.38, 0, 0.56), (0.68, 0, 0.78)], [0.065, 0.052, 0.038, 0.025], sides=6, col="#875E36", hi="#B07E4E", lo="#4F341A")
        # Hanging fishing line + red/white bobber (or bright feather fly lure!)
        m.tube([(0.68, 0, 0.76), (0.68, 0, -0.22)], [0.018, 0.018], sides=4, col="#E6ECEF", hi="#FFFFFF", lo="#A0AAB2", unlit=True)
        if kind == "fishing_rod":
            m.sphere((0.68, 0, -0.26), (0.12, 0.12, 0.16), col="#D92828", hi="#FF6262", lo="#821212")
            m.sphere((0.68, 0, -0.34), (0.11, 0.11, 0.10), col="#F5F2EB", hi="#FFFFFF", lo="#B5B0A4")
        else:
            m.sphere((0.68, 0, -0.28), (0.14, 0.10, 0.16), col="#42C8E8", hi="#99F0FF", lo="#1E7A99")
            m.sphere((0.62, 0, -0.20), (0.10, 0.08, 0.12), col="#F2D028", hi="#FFF480", lo="#A88810")
        return m, (12, 10, 0)
    if kind == "lobster_pot":
        # Domed woven wooden wicker cage trap!
        m.lathe([(0.54, -0.32), (0.58, 0.06), (0.38, 0.38), (0.16, 0.42)], sides=8, col="#8A6438", hi="#B58852", lo="#52381C")
        for z in (-0.22, 0.06, 0.30):
            m.lathe([(0.58 if z < 0.2 else 0.42, z - 0.04), (0.58 if z < 0.2 else 0.42, z + 0.04)], sides=8, col="#5E4020", hi="#825C32", lo="#36220E")
        m.lathe([(0.18, 0.38), (0.18, 0.46)], sides=8, col="#1E1812", hi="#2E261E", lo="#0E0B08", unlit=True)
        return m, (28, 30, 0)
    if kind == "harpoon":
        m.tube([(0, 0, -1.02), (0, 0, 0.56)], [0.06, 0.056], sides=6, col="#785230", hi="#A17244", lo="#452C16")
        m.prism_2d([(0.0, 1.12), (0.28, 0.48), (0.08, 0.62), (0.08, 0.44), (-0.08, 0.44), (-0.08, 0.62), (-0.28, 0.48)], thickness=0.06, ridge=0.04, col="#9AA5B2", hi="#DCE6F0", lo="#5B6470")
        return m, (18, 14, -44)
    if kind in ("pot", "pot_of_flour"):
        m.lathe([(0.28, -0.44), (0.46, -0.06), (0.42, 0.24), (0.32, 0.38), (0.38, 0.46), (0.28, 0.46)], sides=10, col="#B8764A", hi="#E09C6C", lo="#754524")
        if kind == "pot_of_flour":
            m.sphere((0, 0, 0.44), (0.32, 0.32, 0.20), col="#F5F2EB", hi="#FFFFFF", lo="#C7C2B6")
        return m, (26, 26, 0)
    if kind in ("bucket", "bucket_of_water", "bucket_of_milk"):
        m.lathe([(0.34, -0.44), (0.44, 0.36), (0.38, 0.36)], sides=10, col="#7A522C", hi="#A17242", lo="#4A3018")
        m.lathe([(0.44, 0.16), (0.44, 0.25)], sides=10, col="#4A4F57", hi="#707785", lo="#26292E")
        m.lathe([(0.38, -0.26), (0.38, -0.18)], sides=10, col="#4A4F57", hi="#707785", lo="#26292E")
        # Arched iron bail handle
        m.tube([(-0.42, 0, 0.30), (-0.28, 0, 0.62), (0.0, 0, 0.72), (0.28, 0, 0.62), (0.42, 0, 0.30)], [0.042]*5, sides=5, col="#525761", hi="#7D8594", lo="#2A2D33")
        if kind == "bucket_of_water":
            m.lathe([(0.38, 0.24), (0.38, 0.34)], sides=10, col="#2484EB", hi="#78D2FF", lo="#12488C")
        elif kind == "bucket_of_milk":
            m.lathe([(0.38, 0.24), (0.38, 0.34)], sides=10, col="#FAF8F2", hi="#FFFFFF", lo="#DBD6CC")
        return m, (28, 42, 0)
    if kind == "cake_tin":
        m.lathe([(0.52, -0.16), (0.56, 0.14), (0.48, 0.14), (0.46, -0.06)], sides=10, col="#9AA4AE", hi="#D8E2EB", lo="#5A636E")
        return m, (26, 36, 0)
    return m, (26, 22, 0)


def item_clothing_and_misc(kind: str):
    m = ItemMesh()
    # Leather & Green/Blue/Red D'hide
    if "leather" in kind or "dhide" in kind:
        if "green_dhide" in kind:
            cm, ch, cl, trim_c = "#267036", "#4BB05E", "#13421E", "#122E18"
        elif "blue_dhide" in kind:
            cm, ch, cl, trim_c = "#205AA8", "#5094EB", "#102E61", "#122444"
        elif "red_dhide" in kind:
            cm, ch, cl, trim_c = "#9E2024", "#DF4C50", "#540E10", "#3A0A0C"
        elif "black_dhide" in kind:
            cm, ch, cl, trim_c = "#282A32", "#565B6A", "#101116", "#464B58"
        elif "hardleather" in kind or kind == "hard_leather":
            cm, ch, cl, trim_c = "#5E3C20", "#875934", "#36200E", "#3B2412"
        else:
            cm, ch, cl, trim_c = "#855A32", "#B07C4A", "#4F331A", "#3B2412"
        if kind in ("leather", "hard_leather"):
            m.prism_2d([(-0.48, -0.34), (0.42, -0.44), (0.54, 0.28), (-0.12, 0.44), (-0.54, 0.16)], thickness=0.14, col=cm, hi=ch, lo=cl)
            return m, (24, 34, 0)
        if "gloves" in kind or "vamb" in kind:
            for s in (-1, 1):
                m.box((s * 0.28, 0, -0.06), (0.28, 0.18, 0.52), col=cm, hi=ch, lo=cl, rot=(0, s * 0.15, 0))
                m.box((s * 0.12, 0, 0.04), (0.14, 0.14, 0.22), col=ch, hi=ch, lo=cl, rot=(0, -s * 0.4, 0))
            return m, (20, 22, 0)
        if "boots" in kind:
            for s in (-1, 1):
                m.box((s * 0.28, 0.04, 0.08), (0.24, 0.24, 0.58), col=cm, hi=ch, lo=cl)
                m.box((s * 0.28, -0.14, -0.18), (0.26, 0.42, 0.20), col=cm, hi=ch, lo=cl)
            return m, (30, 18, 0)
        if "cowl" in kind:
            m.lathe([(0.44, -0.36), (0.46, 0.16), (0.34, 0.46), (0.08, 0.56)], sides=8, col=cm, hi=ch, lo=cl)
            m.box((0.0, -0.38, -0.04), (0.36, 0.18, 0.36), col="#1E1814", hi="#2E2620", lo="#0E0B09", unlit=True)
            return m, (32, 18, 0)
        if "body" in kind:
            m.box((0, 0, 0), (0.72, 0.34, 0.88), col=cm, hi=ch, lo=cl, taper_x=1.12)
            for s in (-1, 1):
                m.tube([(s * 0.38, 0, 0.30), (s * 0.58, 0, -0.06)], [0.16, 0.12], sides=6, col=cm, hi=ch, lo=cl)
            m.box((0, -0.18, 0.02), (0.14, 0.06, 0.84), col=trim_c, hi=ch, lo=cl)
            return m, (26, 18, 0)
        if "chaps" in kind:
            m.box((0, 0, 0.44), (0.68, 0.28, 0.18), col="#4A3018", hi=ch, lo=cl)
            for s in (-1, 1):
                m.tube([(s * 0.22, 0, 0.38), (s * 0.24, 0, -0.56)], [0.18, 0.13], sides=6, col=cm, hi=ch, lo=cl)
            return m, (28, 18, 0)

    # Wizard Hats, Robes, Monk Robes, Chef's Hat
    if kind in ("wizard_hat", "black_wizard_hat"):
        c = ("#224B9C", "#4278D9", "#122959") if kind == "wizard_hat" else ("#24232C", "#444252", "#100F14")
        m.lathe([(0.66, -0.24), (0.66, -0.16), (0.34, -0.12)], sides=10, col=c[0], hi=c[1], lo=c[2])
        m.tube([(0, 0, -0.16), (0.04, 0.04, 0.20), (-0.16, 0.16, 0.66)], [0.34, 0.20, 0.03], sides=8, col=c[0], hi=c[1], lo=c[2])
        return m, (28, 18, 0)
    if kind in ("wizard_robe_top", "black_wizard_robe", "monks_robe_top"):
        c = {"wizard_robe_top": ("#224B9C", "#4278D9", "#122959", "#D9A426"),
             "black_wizard_robe": ("#24232C", "#444252", "#100F14", "#8C1E28"),
             "monks_robe_top": ("#805E3B", "#AD8458", "#4D3620", "#D6C49C")}[kind]
        m.box((0, 0, 0.0), (0.72, 0.34, 0.92), col=c[0], hi=c[1], lo=c[2], taper_x=0.92)
        for s in (-1, 1):
            m.tube([(s * 0.36, 0, 0.32), (s * 0.64, 0, -0.12)], [0.15, 0.21], sides=6, col=c[0], hi=c[1], lo=c[2])
        m.box((0, 0, -0.28), (0.76, 0.38, 0.11), col=c[3], hi=c[3], lo=c[2])
        return m, (24, 18, 0)
    if kind in ("wizard_robe_bottom", "monks_robe_bottom"):
        c = ("#224B9C", "#4278D9", "#122959") if "wizard" in kind else ("#805E3B", "#AD8458", "#4D3620")
        m.lathe([(0.54, -0.52), (0.44, 0.02), (0.34, 0.46)], sides=10, col=c[0], hi=c[1], lo=c[2])
        return m, (24, 18, 0)
    if kind == "chefs_hat":
        m.lathe([(0.34, -0.36), (0.36, -0.02)], sides=10, col="#DCD7CC", hi="#F2EFE6", lo="#A39E92")
        m.lathe([(0.37, -0.04), (0.37, 0.02)], sides=10, col="#BDB8AC", hi="#D4CFC2", lo="#8A857A")
        for k in range(5):
            a = k * (2.0 * math.pi / 5.0)
            m.sphere((math.cos(a) * 0.24, math.sin(a) * 0.24, 0.22), (0.24, 0.24, 0.26), col="#F5F2EB", hi="#FFFFFF", lo="#C7C2B6")
        m.sphere((0, 0, 0.36), (0.28, 0.28, 0.22), col="#FAF8F2", hi="#FFFFFF", lo="#CCC7BA")
        return m, (24, 24, 0)


    # Amulets, Rings, Capes
    if kind.startswith("amulet_"):
        gem_c = {
            "amulet_of_accuracy":   ("#E8B828", "#FFF07A", "#9E720C"),
            "amulet_of_magic":      ("#2466E0", "#74B2FF", "#113282"),
            "amulet_of_strength":   ("#D9222E", "#FF6B75", "#780E16"),
            "amulet_of_power":      ("#E0EEF8", "#FFFFFF", "#8FA8BF"),
            "amulet_of_ghostspeak": ("#D4D2BE", "#FAFAF0", "#8A8876"),
            "amulet_of_glory":      ("#9C3CE0", "#E49CFF", "#56168A"),
            "amulet_of_defence":    ("#22A848", "#74F094", "#0E5C24"),
        }[kind]
        chain_c = ("#D4D2BE", "#FAFAF0", "#8A8876") if "ghost" in kind else ("#E0AA24", "#FFDB6B", "#946A0E")
        pts = [(math.cos(a) * 0.38, 0, math.sin(a) * 0.44 + 0.14) for a in [math.pi * 0.15 + i * math.pi * 1.7 / 10 for i in range(11)]]
        m.tube(pts, [0.042]*len(pts), sides=5, col=chain_c[0], hi=chain_c[1], lo=chain_c[2])
        m.sphere((0, -0.04, -0.36), (0.22, 0.13, 0.28), col=gem_c[0], hi=gem_c[1], lo=gem_c[2])
        if kind == "amulet_of_glory":
            # Ornate golden bezel setting cradling the purple dragonstone!
            m.box((0, -0.02, -0.36), (0.28, 0.10, 0.32), col="#E8B828", hi="#FFF07A", lo="#94680C", rot=(0, 0.785, 0))
        return m, (16, 16, 0)

    if kind in ("gold_ring", "sapphire_ring", "emerald_ring", "ruby_ring", "diamond_ring", "ring_of_wealth", "ring_of_recoil", "ring_of_life"):
        pts = [(math.cos(2 * math.pi * i / 12) * 0.38, math.sin(2 * math.pi * i / 12) * 0.38, 0.0) for i in range(13)]
        m.tube(pts, [0.095]*13, sides=6, col="#E0AA24", hi="#FFDB6B", lo="#946A0E", cap_start=False, cap_end=False)
        ring_gems = {
            "sapphire_ring":  ("#2466E0", "#74B2FF", "#113282", False),
            "emerald_ring":   ("#22A848", "#74F094", "#105E26", False),
            "ruby_ring":      ("#DC2230", "#FF727C", "#780E16", False),
            "diamond_ring":   ("#E4F2FC", "#FFFFFF", "#94AAC2", False),
            "ring_of_wealth": ("#A43CE8", "#E6A0FF", "#58168C", True),
            "ring_of_recoil": ("#3A88FF", "#B0D8FF", "#1444A6", True),
            "ring_of_life":   ("#D8FAFF", "#FFFFFF", "#6CC2E0", True),
        }
        if kind in ring_gems:
            gm, gh, gl, glow = ring_gems[kind]
            m.sphere((0, -0.40, 0.09), (0.18, 0.18, 0.18), col=gm, hi=gh, lo=gl, unlit=glow)
            if glow:
                # Enchanted gold prong bezel halo
                m.box((0, -0.40, 0.09), (0.26, 0.09, 0.26), col="#F5CE3A", hi="#FFF699", lo="#9E700C", rot=(0, 0.785, 0))
        return m, (20, 44, 0)

    if kind in ("red_cape", "blue_cape", "black_cape"):
        c = {"red_cape": ("#B82424", "#EB4B4B", "#6E1010"),
             "blue_cape": ("#224EA6", "#467EE6", "#112A61"),
             "black_cape": ("#24252B", "#474A54", "#101014")}[kind]
        m.prism_2d([(-0.28, 0.64), (0.28, 0.64), (0.50, -0.58), (0.0, -0.66), (-0.50, -0.58)], thickness=0.10, ridge=0.06, col=c[0], hi=c[1], lo=c[2])
        m.box((0, -0.06, 0.60), (0.56, 0.14, 0.14), col="#E0AA24", hi="#FFDB6B", lo="#946A0E")
        return m, (24, 16, 0)

    # Bones, Ashes, Bird's Nest, Mark of Grace, Feather, Bait, Silk, Limpwurt, Wool, Cowhide
    # Bones (crossed pair), Big Bones (3 piled thick bones), Dragon Bones (massive curved jagged rib/femur!)
    if kind == "bones":
        c = ("#EFEAE0", "#FFFFFF", "#B5AEA0")
        for ang in (0.48, -0.48):
            ca, sa = math.cos(ang), math.sin(ang)
            m.tube([(-ca * 0.56, 0, -sa * 0.56), (ca * 0.56, 0, sa * 0.56)], [0.085, 0.085], sides=6, col=c[0], hi=c[1], lo=c[2])
            for sign in (-1, 1):
                ex, ez = sign * ca * 0.56, sign * sa * 0.56
                m.sphere((ex - sa * 0.08, 0, ez + ca * 0.08), (0.105, 0.10, 0.105), col=c[0], hi=c[1], lo=c[2])
                m.sphere((ex + sa * 0.08, 0, ez - ca * 0.08), (0.105, 0.10, 0.105), col=c[0], hi=c[1], lo=c[2])
        return m, (18, 22, 0)
    if kind == "big_bones":
        c = ("#F2ECE0", "#FFFFFF", "#B8B09E")
        for ox, oz, ang in ((-0.12, -0.14, 0.25), (0.10, 0.12, -0.25), (0.0, 0.0, 0.90)):
            ca, sa = math.cos(ang), math.sin(ang)
            m.tube([(ox - ca * 0.58, 0, oz - sa * 0.58), (ox + ca * 0.58, 0, oz + sa * 0.58)], [0.12, 0.12], sides=6, col=c[0], hi=c[1], lo=c[2])
            for sign in (-1, 1):
                ex, ez = ox + sign * ca * 0.58, oz + sign * sa * 0.58
                m.sphere((ex - sa * 0.10, 0, ez + ca * 0.10), (0.14, 0.12, 0.14), col=c[0], hi=c[1], lo=c[2])
                m.sphere((ex + sa * 0.10, 0, ez - ca * 0.10), (0.14, 0.12, 0.14), col=c[0], hi=c[1], lo=c[2])
        return m, (20, 26, 0)
    if kind == "dragon_bones":
        # Massive curved ivory dragon rib-cage & thick spine bone (unmistakable!)
        c = ("#E8DFC5", "#FFF9E8", "#A69B7E")
        m.tube([(-0.66, 0, -0.34), (-0.18, 0, 0.08), (0.34, 0, 0.22), (0.72, 0, -0.06)], [0.16, 0.18, 0.16, 0.10], sides=6, col=c[0], hi=c[1], lo=c[2])
        for ox, oz in ((-0.34, -0.04), (0.06, 0.16), (0.42, 0.12)):
            m.tube([(ox, 0, oz), (ox - 0.14, -0.12, oz + 0.42)], [0.09, 0.04], sides=5, col=c[0], hi=c[1], lo=c[2])
            m.tube([(ox, 0, oz), (ox + 0.10, 0.08, oz - 0.36)], [0.085, 0.04], sides=5, col=c[0], hi=c[1], lo=c[2])
        return m, (24, 24, 0)


    if kind == "ashes":
        m.lathe([(0.56, -0.22), (0.40, 0.04), (0.16, 0.24), (0.02, 0.30)], sides=9, col="#7A7C80", hi="#B0B4BA", lo="#424447")
        return m, (24, 34, 0)

    if kind in ("birds_nest", "bird_nest"):
        m.lathe([(0.44, -0.22), (0.56, 0.08), (0.46, 0.22), (0.36, 0.04)], sides=9, col="#7A542C", hi="#A67642", lo="#4A3016")
        for ox, oy in ((-0.12, -0.06), (0.12, 0.04), (0.0, 0.12)):
            m.sphere((ox, oy, 0.14), (0.14, 0.12, 0.16), col="#98D8F0", hi="#DCF5FF", lo="#5498B8")
        return m, (24, 34, 0)

    if kind == "mark_of_grace":
        # Iconic radiant golden winged Agility token!
        m.lathe([(0.34, -0.07), (0.34, 0.07)], rot=(math.pi * 0.5, 0, 0), sides=10, col="#E6B224", hi="#FFF078", lo="#996D0C")
        for s in (-1, 1):
            m.prism_2d([(s * 0.26, 0.04), (s * 0.72, 0.36), (s * 0.64, -0.04), (s * 0.26, -0.18)], thickness=0.06, col="#FAF2DC", hi="#FFFFFF", lo="#BDB49B")
        return m, (20, 16, 0)

    if kind == "feather":
        m.tube([(-0.48, 0, -0.58), (0.0, 0, 0.0), (0.42, 0, 0.62)], [0.038, 0.032, 0.022], sides=5, col="#D6CFC0", hi="#FFFFFF", lo="#948E80")
        m.prism_2d([(-0.18, -0.22), (0.34, 0.66), (0.52, 0.52), (0.18, -0.12)], thickness=0.04, col="#F5F2EB", hi="#FFFFFF", lo="#C4BEB0")
        m.prism_2d([(-0.22, -0.14), (0.28, 0.68), (0.02, 0.42), (-0.28, 0.06)], thickness=0.04, col="#E8E4DA", hi="#FFFFFF", lo="#B5B0A4")
        return m, (16, 14, 0)

    if kind == "fishing_bait":
        m.tube([(-0.42, -0.10, -0.16), (-0.10, 0.16, 0.14), (0.24, -0.12, 0.22), (0.44, 0.14, -0.12)], [0.11, 0.13, 0.12, 0.09], sides=6, col="#C97E78", hi="#F2AAA4", lo="#824640")
        return m, (24, 34, 0)

    if kind == "silk":
        m.box((0, 0, 0), (0.86, 0.56, 0.24), col="#E0DFD8", hi="#FFFFFF", lo="#A6A8B0", rot=(0, 0, 0.2))
        m.box((0, 0, 0.14), (0.74, 0.48, 0.16), col="#C7D6E6", hi="#F2F8FF", lo="#869BB0", rot=(0, 0, 0.2))
        return m, (30, 32, 0)

    if kind == "limpwurt_root":
        m.sphere((0, 0, -0.12), (0.34, 0.30, 0.42), subdiv=1, col="#E6DEC8", hi="#FFF9E8", lo="#A69B80", jitter=0.18, seed=71)
        for ox in (-0.16, 0.14):
            m.tube([(ox, 0, -0.44), (ox * 1.4, 0, -0.74)], [0.07, 0.02], sides=5, col="#D4C9B0", hi="#F2E9D0", lo="#8C8068")
        for ox, rot in ((-0.16, -0.4), (0.0, 0.0), (0.16, 0.4)):
            m.prism_2d([(ox, 0.22), (ox + rot * 0.4, 0.66), (ox + 0.14, 0.38)], thickness=0.05, col="#3D8A34", hi="#68C45C", lo="#20541A")
        return m, (24, 22, 0)

    if kind == "wool":
        for p in ((0, 0, 0), (0.26, 0.08, 0.10), (-0.26, -0.06, 0.08), (0.06, -0.22, -0.10), (-0.12, 0.22, -0.08)):
            m.sphere(p, (0.28, 0.26, 0.26), col="#EFECE2", hi="#FFFFFF", lo="#C2BCB0")
        return m, (24, 24, 0)


    if kind == "ball_of_wool":
        m.sphere((0, 0, 0), (0.46, 0.46, 0.46), subdiv=1, col="#EDE8DC", hi="#FFFFFF", lo="#BDB7A8")
        # Wrapped diagonal yarn strand grooves for unmistakable yarn ball texture!
        for tilt in ((0.6, 0.3, 0.0), (-0.5, 0.6, 0.4)):
            pts = [(math.cos(2 * math.pi * i / 12) * 0.47, math.sin(2 * math.pi * i / 12) * 0.47, 0.0) for i in range(13)]
            rm = Euler(tilt, "XYZ").to_matrix()
            rpts = [rm @ Vector(p) for p in pts]
            m.tube(rpts, [0.055]*13, sides=4, col="#D6CFC0", hi="#F7F4EC", lo="#9E988A", cap_start=False, cap_end=False)
        m.tube([(0.34, -0.26, -0.26), (0.68, -0.16, -0.44)], [0.06, 0.045], sides=5, col="#E6E0D0", hi="#FFFFFF", lo="#ABA496")
        return m, (24, 24, 0)


    if kind == "cowhide":
        m.prism_2d([(-0.56, -0.44), (0.56, -0.44), (0.46, 0.0), (0.60, 0.44), (-0.60, 0.44), (-0.46, 0.0)], thickness=0.10, col="#E6E0D2", hi="#FFFFFF", lo="#ABA496")
        m.sphere((-0.18, -0.08, 0.14), (0.22, 0.07, 0.18), col="#5E3C20", hi="#825632", lo="#36200E")
        m.sphere((0.24, -0.08, -0.14), (0.20, 0.07, 0.18), col="#5E3C20", hi="#825632", lo="#36200E")
        return m, (24, 34, 0)

    # Quest Items!
    if "goblin_mail" in kind:
        c = {"goblin_mail": ("#754F2E", "#9E6E42", "#472E18"),
             "orange_goblin_mail": ("#DE6E18", "#FFA048", "#8F4008"),
             "blue_goblin_mail": ("#245EC4", "#5894F5", "#123478")}[kind]
        m.box((0, 0, 0.02), (0.78, 0.34, 0.78), col=c[0], hi=c[1], lo=c[2], taper_x=1.20)
        for s in (-1, 1):
            m.box((s * 0.54, 0, 0.24), (0.28, 0.28, 0.32), col=c[0], hi=c[1], lo=c[2])
        m.box((0, -0.18, -0.10), (0.66, 0.06, 0.12), col="#4A3018", hi="#6E4926", lo="#2B1A0C")
        return m, (24, 18, 0)

    if kind.endswith("_dye"):
        c = {"red_dye": ("#D92424", "#FF6262", "#821010"),
             "yellow_dye": ("#E8CE24", "#FFF478", "#9E880C"),
             "orange_dye": ("#EB7818", "#FFAD52", "#994408"),
             "blue_dye": ("#2460D9", "#6BA2FF", "#123482")}[kind]
        m.lathe([(0.32, -0.42), (0.44, -0.14), (0.40, 0.14), (0.16, 0.34), (0.16, 0.52)], sides=10, col=c[0], hi=c[1], lo=c[2])
        m.lathe([(0.14, 0.50), (0.16, 0.64)], sides=8, col="#8C623B", hi="#B58454", lo="#54381E")
        return m, (24, 20, 0)

    if kind == "muddy_skull":
        m.sphere((0, 0, 0.14), (0.42, 0.44, 0.40), col="#B5A482", hi="#DED0B0", lo="#75664B")
        m.box((0, -0.12, -0.26), (0.44, 0.34, 0.30), col="#A69474", hi="#CFC09E", lo="#6B5C42")
        for sx in (-0.16, 0.16):
            m.sphere((sx, -0.38, 0.08), (0.11, 0.08, 0.11), col="#181410", hi="#26201A", lo="#0A0806", unlit=True)
        return m, (26, 18, 0)

    if kind == "air_talisman":
        m.lathe([(0.52, -0.10), (0.52, 0.10)], rot=(math.pi * 0.5, 0, 0), sides=10, col="#C4D0DA", hi="#F2FAFF", lo="#758492")
        m.lathe([(0.30, -0.14), (0.30, 0.14)], rot=(math.pi * 0.5, 0, 0), sides=8, col="#6AC4F0", hi="#D0F2FF", lo="#2E82B5", unlit=True)
        return m, (22, 18, 0)

    if kind == "research_package":
        m.box((0, 0, 0), (0.86, 0.64, 0.44), col="#B8945E", hi="#DEC08A", lo="#7A5E36")
        m.box((0, 0, 0), (0.90, 0.10, 0.48), col="#EFE4C8", hi="#FFFFFF", lo="#B8AB8C")
        m.box((0, 0, 0), (0.10, 0.68, 0.48), col="#EFE4C8", hi="#FFFFFF", lo="#B8AB8C")
        m.sphere((0, 0, 0.25), (0.13, 0.13, 0.06), col="#CC2424", hi="#F55B5B", lo="#7A1010")
        return m, (34, 30, 0)

    if kind == "research_notes":
        m.box((0, 0, 0), (0.76, 0.08, 0.92), col="#EAE0C0", hi="#FFF9E6", lo="#B5AA8C")
        for rz in (0.24, 0.04, -0.16):
            m.box((0, -0.05, rz), (0.52, 0.03, 0.06), col="#4A3C2A", hi="#66543E", lo="#2B2218")
        return m, (22, 16, -12)

    if kind == "garlic":
        for k in range(5):
            a = k * (2.0 * math.pi / 5.0)
            m.sphere((math.cos(a) * 0.18, math.sin(a) * 0.18, -0.06), (0.24, 0.24, 0.34), col="#F2EDE2", hi="#FFFFFF", lo="#C2BBB0")
        m.tube([(0, 0, 0.22), (0.04, 0, 0.56)], [0.10, 0.04], sides=6, col="#8CB860", hi="#BEE68E", lo="#4E752E")
        return m, (24, 24, 0)


    if kind == "stake":
        m.tube([(0, 0, -0.82), (0, 0, 0.28), (0, 0, 0.88)], [0.11, 0.11, 0.015], sides=6, col="#8A5E34", hi="#B5824E", lo="#523418")
        return m, (20, 14, -44)

    return m, (24, 24, 0)



# ===========================================================================
# STAGE 4 EXPANSION SCULPTED 3D ITEM MESH BUILDERS (155 NEW F2P ITEMS!)
# ===========================================================================

def item_stage4_mystic_and_cosmetics(kind: str):
    """Sculpted Mystic Robes (Blue & Dark), Trimmed Monk Robes, and Beginner Clue Cosmetics!"""
    m = ItemMesh()
    if kind.startswith("mystic_"):
        dark = kind.endswith("_dark")
        cm, ch, cl = ("#251C22", "#4B3A45", "#100B0E") if dark else ("#2464CC", "#5EA2FF", "#123478")
        tr, tr_hi, tr_lo = ("#D42028", "#FF666C", "#780C12") if dark else ("#EBB828", "#FFF27A", "#966A0C")
        if "hat" in kind:
            m.lathe([(0.68, -0.24), (0.68, -0.15), (0.34, -0.11)], sides=10, col=cm, hi=ch, lo=cl)
            m.lathe([(0.38, -0.14), (0.38, -0.02)], sides=10, col=tr, hi=tr_hi, lo=tr_lo)
            m.tube([(0, 0, -0.14), (0.04, 0.04, 0.22), (-0.18, 0.16, 0.68)], [0.34, 0.20, 0.03], sides=8, col=cm, hi=ch, lo=cl)
            m.sphere((-0.18, 0.16, 0.70), (0.09, 0.09, 0.09), col=tr, hi=tr_hi, lo=tr_lo)
            return m, (28, 18, 0)
        if "robe_top" in kind:
            m.box((0, 0, 0.0), (0.74, 0.34, 0.92), col=cm, hi=ch, lo=cl, taper_x=0.96)
            for s in (-1, 1):
                m.tube([(s * 0.36, 0, 0.32), (s * 0.64, 0, -0.12)], [0.16, 0.22], sides=6, col=cm, hi=ch, lo=cl)
                m.box((s * 0.62, 0, -0.12), (0.20, 0.26, 0.10), col=tr, hi=tr_hi, lo=tr_lo)
            m.box((0, -0.18, 0.04), (0.14, 0.06, 0.84), col=tr, hi=tr_hi, lo=tr_lo)
            m.box((0, 0, -0.30), (0.78, 0.38, 0.12), col=tr, hi=tr_hi, lo=tr_lo)
            return m, (24, 18, 0)
        if "robe_bottom" in kind:
            m.lathe([(0.54, -0.52), (0.44, 0.02), (0.34, 0.46)], sides=10, col=cm, hi=ch, lo=cl)
            m.lathe([(0.56, -0.52), (0.55, -0.38)], sides=10, col=tr, hi=tr_hi, lo=tr_lo)
            m.lathe([(0.36, 0.36), (0.36, 0.48)], sides=10, col=tr, hi=tr_hi, lo=tr_lo)
            return m, (24, 18, 0)
        if "gloves" in kind:
            for s in (-1, 1):
                m.box((s * 0.28, 0, -0.06), (0.28, 0.18, 0.52), col=cm, hi=ch, lo=cl, rot=(0, s * 0.15, 0))
                m.box((s * 0.29, 0, -0.28), (0.30, 0.22, 0.11), col=tr, hi=tr_hi, lo=tr_lo, rot=(0, s * 0.15, 0))
            return m, (20, 22, 0)
        if "boots" in kind:
            for s in (-1, 1):
                m.box((s * 0.28, 0.04, 0.08), (0.24, 0.24, 0.58), col=cm, hi=ch, lo=cl)
                m.box((s * 0.28, 0.04, 0.32), (0.28, 0.28, 0.10), col=tr, hi=tr_hi, lo=tr_lo)
                m.box((s * 0.28, -0.14, -0.18), (0.26, 0.42, 0.20), col=cm, hi=ch, lo=cl)
            return m, (30, 18, 0)

    if kind == "monk_robe_top_t":
        cm, ch, cl = "#8A643A", "#B58A56", "#4F361C"
        m.box((0, 0, 0.0), (0.72, 0.34, 0.92), col=cm, hi=ch, lo=cl, taper_x=0.92)
        for s in (-1, 1):
            m.tube([(s * 0.36, 0, 0.32), (s * 0.64, 0, -0.12)], [0.15, 0.21], sides=6, col=cm, hi=ch, lo=cl)
            m.box((s * 0.62, 0, -0.12), (0.18, 0.24, 0.09), col="#F0C02A", hi="#FFF480", lo="#966A0C")
        m.box((0, -0.18, 0.04), (0.14, 0.06, 0.84), col="#F0C02A", hi="#FFF480", lo="#966A0C")
        m.box((0, 0, -0.28), (0.78, 0.38, 0.12), col="#F0C02A", hi="#FFF480", lo="#966A0C")
        return m, (24, 18, 0)
    if kind == "monk_robe_bottom_t":
        cm, ch, cl = "#8A643A", "#B58A56", "#4F361C"
        m.lathe([(0.54, -0.52), (0.44, 0.02), (0.34, 0.46)], sides=10, col=cm, hi=ch, lo=cl)
        m.lathe([(0.56, -0.52), (0.55, -0.38)], sides=10, col="#F0C02A", hi="#FFF480", lo="#966A0C")
        return m, (24, 18, 0)

    if kind == "mole_slippers":
        # Adorable chunky fuzzy brown-grey Giant Mole slippers w/ bright pink noses!
        for s in (-1, 1):
            m.sphere((s * 0.30, 0.0, -0.04), (0.24, 0.42, 0.24), col="#9A887A", hi="#C4B4A6", lo="#5E5046")
            m.sphere((s * 0.30, -0.40, -0.02), (0.14, 0.12, 0.12), col="#F0889C", hi="#FFC0CC", lo="#A84A5E")
            m.sphere((s * 0.30 - 0.08, -0.28, 0.12), (0.045, 0.045, 0.045), col="#121216", hi="#202026", lo="#060608", unlit=True)
            m.sphere((s * 0.30 + 0.08, -0.28, 0.12), (0.045, 0.045, 0.045), col="#121216", hi="#202026", lo="#060608", unlit=True)
        return m, (28, 22, 0)
    if kind == "demon_feet":
        # Fierce bright crimson-red clawed demon boots!
        for s in (-1, 1):
            m.box((s * 0.30, 0.04, 0.06), (0.24, 0.26, 0.44), col="#A81E22", hi="#E04448", lo="#5C0C0E")
            m.box((s * 0.30, -0.16, -0.12), (0.26, 0.38, 0.22), col="#A81E22", hi="#E04448", lo="#5C0C0E")
            for cx in (-0.08, 0.0, 0.08):
                m.tube([(s * 0.30 + cx, -0.34, -0.16), (s * 0.30 + cx, -0.52, -0.20)], [0.045, 0.01], sides=5, col="#E8DFC8", hi="#FFFFFF", lo="#9E9680")
        return m, (28, 22, 0)
    if kind == "shoulder_parrot":
        # Vibrant tropical green, red & yellow pirate shoulder parrot!
        m.sphere((0.0, 0.0, 0.08), (0.28, 0.24, 0.38), col="#2AA844", hi="#66E67A", lo="#125C20")
        m.sphere((0.02, -0.06, 0.46), (0.22, 0.22, 0.22), col="#D92424", hi="#FF6262", lo="#821010")
        # Curved yellow beak + bright wing + long red/blue tail feathers!
        m.tube([(0.02, -0.24, 0.46), (0.02, -0.44, 0.38)], [0.09, 0.02], sides=5, col="#F2CE28", hi="#FFF680", lo="#A6820C")
        m.prism_2d([(0.20, 0.22), (0.42, -0.18), (0.14, -0.28)], thickness=0.14, col="#F0C628", hi="#FFF278", lo="#9E740C")
        m.prism_2d([(-0.14, -0.24), (0.12, -0.24), (0.0, -0.82)], thickness=0.08, col="#2264D4", hi="#66A6FF", lo="#10347A")
        m.sphere((0.12, -0.22, 0.52), (0.05, 0.05, 0.05), col="#121216", hi="#222228", lo="#060608", unlit=True)
        return m, (34, 16, 0)
    if kind == "sandwich_lady_hat":
        # Classic cream pleated frilly Sandwich Lady bonnet!
        m.lathe([(0.54, -0.22), (0.60, -0.06), (0.48, 0.18), (0.28, 0.32)], sides=10, col="#F5EFE0", hi="#FFFFFF", lo="#C4BCB0")
        m.lathe([(0.56, -0.20), (0.56, -0.08)], sides=10, col="#D6A844", hi="#F5CE72", lo="#8F6A1E")
        return m, (24, 24, 0)
    return m, (24, 24, 0)


def item_stage4_weapons_and_keys(kind: str):
    """Silverlight, Hill Giant Club, Bryophyta's Staff & Essence, Giant Key, Mossy Key, Spade, Clue Scroll, Reward Casket!"""
    m = ItemMesh()
    if kind == "silverlight":
        # Legendary gleaming silver Demon Slayer longsword w/ ornate curved gold/black crossguard & sapphire pommel!
        m.prism_2d([(0.0, 1.48), (0.12, 1.12), (0.14, -0.24), (-0.14, -0.24), (-0.12, 1.12)], thickness=0.055, ridge=0.055, col="#DCE6F2", hi="#FFFFFF", lo="#8A98A8")
        m.box((-0.20, 0.0, -0.26), (0.36, 0.13, 0.11), col="#EAB828", hi="#FFF07A", lo="#8F680C", rot=(0, 0.28, 0))
        m.box((0.20, 0.0, -0.26), (0.36, 0.13, 0.11), col="#EAB828", hi="#FFF07A", lo="#8F680C", rot=(0, -0.28, 0))
        m.tube([(0.0, 0.0, -0.28), (0.0, 0.0, -0.78)], [0.070, 0.064], sides=6, col="#22242C", hi="#444858", lo="#101216")
        m.sphere((0.0, 0.0, -0.84), (0.12, 0.12, 0.12), col="#2A78F0", hi="#88C8FF", lo="#123E8C")
        return m, (20, 14, -44)

    if kind == "hill_giant_club":
        # Massive brutal knotted Obor club studded w/ iron straps & jagged boulders!
        m.tube([(0.0, 0.0, -0.96), (0.0, 0.0, -0.10), (0.02, 0.0, 0.68), (0.0, 0.0, 0.94)], [0.09, 0.13, 0.30, 0.22], sides=7, col="#7A5A3A", hi="#A67C52", lo="#45301C")
        for z_band, r_band in ((0.22, 0.22), (0.58, 0.31)):
            m.lathe([(r_band, z_band - 0.05), (r_band, z_band + 0.05)], sides=8, col="#4A4E58", hi="#788090", lo="#22252C")
        for ox, oy, oz in ((0.26, -0.12, 0.50), (-0.28, -0.10, 0.68), (0.06, -0.26, 0.78)):
            m.sphere((ox, oy, oz), (0.13, 0.12, 0.12), col="#8A8882", hi="#BAB8B0", lo="#504E4A", jitter=0.18, seed=42)
        return m, (20, 14, -42)

    if kind == "bryophytas_staff":
        # Twisted living emerald-oak gnarled staff entwined w/ vines & glowing green nature core!
        m.tube([(0.0, 0.0, -1.12), (-0.06, 0.0, -0.35), (0.08, 0.0, 0.30), (0.0, 0.0, 0.78)], [0.072, 0.080, 0.078, 0.070], sides=6, col="#5C4428", hi="#84643B", lo="#332414")
        # Twin gnarled leafy forks cradling a radiant emerald crystal!
        for s in (-1, 1):
            m.tube([(0.0, 0.0, 0.72), (s * 0.28, 0.0, 0.96), (s * 0.14, 0.0, 1.24)], [0.055, 0.048, 0.032], sides=5, col="#3A8A36", hi="#6EE05E", lo="#1B4D1A")
        m.sphere((0.0, 0.0, 1.00), (0.22, 0.20, 0.24), col="#38EB64", hi="#B8FFC8", lo="#168A32", unlit=True)
        for lz in (-0.42, 0.05, 0.48):
            m.sphere((0.12 if lz > 0 else -0.12, -0.06, lz), (0.13, 0.09, 0.10), col="#3AA83C", hi="#74E66C", lo="#1A5C1C")
        return m, (20, 14, -44)

    if kind == "bryophytas_essence":
        # Glowing faceted emerald nature crystal essence wrapped in bright forest leaves!
        m.lathe([(0.02, -0.58), (0.36, -0.10), (0.38, 0.12), (0.02, 0.62)], sides=6, col="#36DC5C", hi="#B4FFC4", lo="#147A2C", unlit=True)
        for k in range(4):
            a = k * (math.pi * 0.5) + 0.4
            m.prism_2d([(math.cos(a) * 0.18, -0.22), (math.cos(a) * 0.56, 0.08), (math.cos(a) * 0.26, 0.34)], thickness=0.07, col="#2C8232", hi="#64C466", lo="#144718")
        return m, (24, 22, 0)

    if kind in ("giant_key", "mossy_key", "silverlight_key_prysin", "silverlight_key_rovin", "silverlight_key_traiborn"):
        cols = {
            "giant_key":               ("#9C8862", "#D0BC90", "#5C4E34", None),
            "mossy_key":               ("#6E747C", "#A0A8B2", "#3B4046", ("#38A842", "#78E878", "#185E20")),
            "silverlight_key_prysin":  ("#D2DAE2", "#FFFFFF", "#828C98", ("#E8B828", "#FFF07A", "#946A0C")),
            "silverlight_key_rovin":   ("#C0C8D2", "#F2F8FF", "#6C7480", ("#C42828", "#FF6A6A", "#6E1010")),
            "silverlight_key_traiborn":("#C8D4E4", "#FFFFFF", "#707E92", ("#2A78F0", "#84C4FF", "#123C8C")),
        }[kind]
        cm, ch, cl, acc = cols
        # Ornate ring bow + cylindrical key shaft + twin carved bit teeth!
        pts = [(math.cos(2 * math.pi * i / 12) * 0.28, 0, math.sin(2 * math.pi * i / 12) * 0.28 + 0.48) for i in range(13)]
        m.tube(pts, [0.085]*13, sides=6, col=acc[0] if acc and "silverlight" in kind else cm, hi=acc[1] if acc and "silverlight" in kind else ch, lo=acc[2] if acc and "silverlight" in kind else cl, cap_start=False, cap_end=False)
        m.tube([(0, 0, 0.22), (0, 0, -0.78)], [0.08, 0.075], sides=6, col=cm, hi=ch, lo=cl)
        m.box((0.20, 0, -0.44), (0.34, 0.09, 0.14), col=cm, hi=ch, lo=cl)
        m.box((0.18, 0, -0.68), (0.30, 0.09, 0.16), col=cm, hi=ch, lo=cl)
        if kind == "mossy_key" and acc:
            for ox, oz in ((-0.16, 0.42), (0.14, 0.12), (-0.06, -0.32), (0.20, -0.58)):
                m.sphere((ox, -0.06, oz), (0.14, 0.12, 0.12), col=acc[0], hi=acc[1], lo=acc[2])
        return m, (20, 14, -40)

    if kind == "spade":
        # Classic OSRS wooden T-handle digging spade w/ wide bevelled steel blade!
        m.box((0.0, 0.0, 0.96), (0.48, 0.11, 0.11), col="#7A522C", hi="#A67444", lo="#452C14")
        m.tube([(0.0, 0.0, 0.94), (0.0, 0.0, -0.18)], [0.065, 0.065], sides=6, col="#7A522C", hi="#A67444", lo="#452C14")
        m.prism_2d([(-0.32, -0.16), (0.32, -0.16), (0.30, -0.68), (0.0, -0.96), (-0.30, -0.68)], thickness=0.06, ridge=0.04, col="#9AA4B0", hi="#DAE4EE", lo="#545C66")
        return m, (18, 14, -42)

    if kind == "clue_scroll_beginner":
        # Rolled warm Treasure Trail parchment scroll bound w/ crimson ribbon & red wax seal!
        m.lathe([(0.24, -0.66), (0.24, 0.66)], rot=(0, math.pi * 0.5, 0.42), sides=10, col="#E8D4A4", hi="#FFF6DC", lo="#A69062")
        m.lathe([(0.26, -0.12), (0.26, 0.12)], rot=(0, math.pi * 0.5, 0.42), sides=10, col="#C82224", hi="#F55458", lo="#780E10")
        m.sphere((0.0, -0.25, 0.02), (0.15, 0.08, 0.15), col="#DC2026", hi="#FF686E", lo="#7E0C10")
        return m, (20, 18, -22)

    if kind == "reward_casket_beginner":
        # Ornate gilded mahogany Treasure Trail reward chest bursting w/ golden glint!
        m.box((0, 0, -0.14), (0.86, 0.58, 0.44), col="#6E2E18", hi="#9C4828", lo="#3B160A")
        m.box((0, 0, 0.18), (0.88, 0.60, 0.24), col="#6E2E18", hi="#9C4828", lo="#3B160A", taper_y=0.72)
        for sx in (-0.36, 0.36):
            m.box((sx, 0, 0.02), (0.11, 0.62, 0.68), col="#EDBA2A", hi="#FFF07A", lo="#966A0C")
        m.box((0, 0, 0.06), (0.90, 0.62, 0.09), col="#EDBA2A", hi="#FFF07A", lo="#966A0C")
        m.box((0, -0.32, 0.02), (0.18, 0.07, 0.20), col="#FFE052", hi="#FFFFFF", lo="#B07A10")
        return m, (32, 26, 0)
    return m, (24, 24, 0)


def item_stage4_capes(kind: str):
    """Team Capes, Mage Arena God Capes, and ALL 23 OSRS Skillcapes w/ authentic shoulder trim & emblems!"""
    m = ItemMesh()
    if kind in SKILLCAPE_PALETTES:
        cm, trim, emb = SKILLCAPE_PALETTES[kind]
        ch = scale_rgb(hex_rgb(cm), 1.24)
        cl = scale_rgb(hex_rgb(cm), 0.66)
        tr_hi = scale_rgb(hex_rgb(trim), 1.22)
        tr_lo = scale_rgb(hex_rgb(trim), 0.68)
        # Classic OSRS Skillcape silhouette: wide shoulders, tapered heraldic drape, twin vertical trim stripes + central skill emblem!
        m.prism_2d([(-0.34, 0.66), (0.34, 0.66), (0.50, -0.60), (0.0, -0.68), (-0.50, -0.60)], thickness=0.10, ridge=0.05, col=cm, hi=ch, lo=cl)
        # Signature Skillcape twin vertical trim bands + shoulder pauldrons!
        for s in (-1, 1):
            m.box((s * 0.28, -0.06, 0.04), (0.13, 0.09, 1.22), col=trim, hi=tr_hi, lo=tr_lo, rot=(0, s * 0.09, 0))
            m.sphere((s * 0.36, -0.02, 0.58), (0.16, 0.14, 0.13), col=trim, hi=tr_hi, lo=tr_lo)
        # Central skill crest badge!
        m.sphere((0.0, -0.09, 0.06), (0.20, 0.07, 0.22), col=emb, hi=scale_rgb(hex_rgb(emb), 1.25), lo=scale_rgb(hex_rgb(emb), 0.70), unlit=True)
        return m, (24, 16, 0)

    if kind.startswith("team_cape_"):
        cols = {
            "team_cape_blue":  ("#225EC4", "#5898FF", "#103275", "#F0D030"),
            "team_cape_red":   ("#C42224", "#F55E60", "#6E1012", "#F0D030"),
            "team_cape_green": ("#268E3C", "#5CE074", "#124D1E", "#F0D030"),
        }[kind]
        m.prism_2d([(-0.30, 0.64), (0.30, 0.64), (0.52, -0.58), (0.0, -0.66), (-0.52, -0.58)], thickness=0.10, ridge=0.05, col=cols[0], hi=cols[1], lo=cols[2])
        m.box((0, -0.07, 0.58), (0.58, 0.13, 0.14), col=cols[3], hi="#FFF68A", lo="#9E720C")
        m.box((0, -0.09, 0.08), (0.54, 0.07, 0.14), col=cols[3], hi="#FFF68A", lo="#9E720C", unlit=True)
        return m, (24, 16, 0)

    if kind.startswith("god_cape_"):
        cols = {
            "god_cape_saradomin": ("#1C54C8", "#5894FF", "#0E2B6E", "#FFFFFF", "sara"),
            "god_cape_zamorak":   ("#B81A20", "#F04C52", "#620A0E", "#1A181E", "zamo"),
            "god_cape_guthix":    ("#22803C", "#5AE078", "#0E451E", "#D8FCE0", "guth"),
        }[kind]
        m.prism_2d([(-0.30, 0.66), (0.30, 0.66), (0.52, -0.60), (0.0, -0.68), (-0.52, -0.60)], thickness=0.10, ridge=0.06, col=cols[0], hi=cols[1], lo=cols[2])
        m.box((0, -0.07, 0.60), (0.58, 0.14, 0.14), col="#EAB828", hi="#FFF27A", lo="#94680C")
        if cols[4] == "sara":
            m.box((0, -0.10, 0.06), (0.12, 0.06, 0.58), col=cols[3], hi="#FFFFFF", lo="#B5C4D8", unlit=True)
            m.box((0, -0.10, 0.16), (0.42, 0.06, 0.12), col=cols[3], hi="#FFFFFF", lo="#B5C4D8", unlit=True)
        elif cols[4] == "zamo":
            m.box((0, -0.10, 0.06), (0.28, 0.06, 0.28), col=cols[3], hi="#3A3842", lo="#0A0A0E", rot=(0, 0.785, 0), unlit=True)
            m.box((0, -0.10, 0.30), (0.40, 0.06, 0.10), col=cols[3], hi="#3A3842", lo="#0A0A0E", unlit=True)
        else:
            m.sphere((0, -0.10, 0.08), (0.22, 0.06, 0.26), col=cols[3], hi="#FFFFFF", lo="#84C494", unlit=True)
        return m, (24, 16, 0)
    return m, (24, 16, 0)


def item_stage4_food_and_produce(kind: str):
    """Pies, Pizzas (whole & half), Stew, Curry, Banana, Karamjan Rum, Cabbage, Onion!"""
    m = ItemMesh()
    if kind in ("meat_pie", "half_meat_pie", "apple_pie", "half_apple_pie"):
        is_half = kind.startswith("half_")
        is_meat = "meat" in kind
        fill = ("#7A3E1C", "#A85B30", "#45200C") if is_meat else ("#E0B052", "#FFE28A", "#9E7222")
        crust = ("#C88C42", "#F0B86A", "#7E501C")
        if is_half:
            pts = [(-0.56, 0.0), (0.56, 0.0)]
            for i in range(1, 8):
                a = math.pi * (i / 8.0)
                pts.append((math.cos(a) * 0.56, math.sin(a) * 0.56))
            m.prism_2d(pts, thickness=0.22, center=(0, 0, -0.06), rot=(math.pi * 0.5, 0, 0), col="#B89870", hi="#DEC09A", lo="#755A3C")
            inner = [(x * 0.84, z * 0.84) for x, z in pts]
            m.prism_2d(inner, thickness=0.14, center=(0, 0, 0.08), rot=(math.pi * 0.5, 0, 0), col=fill[0], hi=fill[1], lo=fill[2])
            # Golden crimped crust rim along outer arc
            m.prism_2d(pts, thickness=0.08, center=(0, 0, 0.05), rot=(math.pi * 0.5, 0, 0), col=crust[0], hi=crust[1], lo=crust[2])
            return m, (24, 42, 0)
        else:
            m.lathe([(0.46, -0.18), (0.58, 0.06), (0.54, 0.14)], sides=12, col="#B89870", hi="#DEC09A", lo="#755A3C")
            m.lathe([(0.52, 0.08), (0.48, 0.18)], sides=12, col=crust[0], hi=crust[1], lo=crust[2])
            m.lathe([(0.40, 0.12), (0.40, 0.21)], sides=10, col=fill[0], hi=fill[1], lo=fill[2])
            if not is_meat:
                # Golden lattice crust strips across apple pie!
                for off in (-0.16, 0.16):
                    m.box((off, 0.0, 0.22), (0.09, 0.72, 0.05), col=crust[0], hi=crust[1], lo=crust[2])
                    m.box((0.0, off, 0.22), (0.72, 0.09, 0.05), col=crust[0], hi=crust[1], lo=crust[2])
            return m, (24, 42, 0)

    if kind in ("plain_pizza", "half_plain_pizza", "anchovy_pizza", "half_anchovy_pizza"):
        is_half = kind.startswith("half_")
        has_anchovy = "anchovy" in kind
        if is_half:
            pts = [(-0.58, 0.0), (0.58, 0.0)]
            for i in range(1, 8):
                a = math.pi * (i / 8.0)
                pts.append((math.cos(a) * 0.58, math.sin(a) * 0.58))
            m.prism_2d(pts, thickness=0.14, center=(0, 0, -0.02), rot=(math.pi * 0.5, 0, 0), col="#D49444", hi="#F5BC6C", lo="#8A581C")
            inner = [(x * 0.86, z * 0.86) for x, z in pts]
            m.prism_2d(inner, thickness=0.10, center=(0, 0, 0.06), rot=(math.pi * 0.5, 0, 0), col="#DC3A22", hi="#FF6E50", lo="#8C1E0E")
            cheese = [(x * 0.74, z * 0.74) for x, z in pts]
            m.prism_2d(cheese, thickness=0.07, center=(0, 0, 0.10), rot=(math.pi * 0.5, 0, 0), col="#F2CE44", hi="#FFF694", lo="#B58E16")
            if has_anchovy:
                for ax, ay, rotz in ((-0.22, -0.18, 0.4), (0.04, -0.32, -0.3), (0.24, -0.18, 0.8)):
                    m.box((ax, ay, 0.15), (0.22, 0.07, 0.05), col="#545A66", hi="#8892A4", lo="#262A32", rot=(0, 0, rotz))
            return m, (22, 46, 0)
        else:
            m.lathe([(0.58, -0.08), (0.60, 0.06)], sides=12, col="#D49444", hi="#F5BC6C", lo="#8A581C")
            m.lathe([(0.50, 0.04), (0.50, 0.11)], sides=12, col="#DC3A22", hi="#FF6E50", lo="#8C1E0E")
            m.lathe([(0.44, 0.08), (0.44, 0.14)], sides=12, col="#F2CE44", hi="#FFF694", lo="#B58E16")
            if has_anchovy:
                for k in range(5):
                    a = k * (2.0 * math.pi / 5.0)
                    m.box((math.cos(a) * 0.24, math.sin(a) * 0.24, 0.16), (0.22, 0.07, 0.05), col="#545A66", hi="#8892A4", lo="#262A32", rot=(0, 0, a + 0.6))
            return m, (22, 46, 0)

    if kind in ("stew", "curry"):
        liq = ("#6E3E1E", "#9C5A30", "#3D1E0C") if kind == "stew" else ("#D4701C", "#FFA042", "#823D0A")
        m.lathe([(0.30, -0.32), (0.52, -0.06), (0.56, 0.22), (0.48, 0.22)], sides=10, col="#A6744C", hi="#CE9A6E", lo="#664226")
        m.lathe([(0.48, 0.12), (0.48, 0.20)], sides=10, col=liq[0], hi=liq[1], lo=liq[2])
        # Chunky stew/curry garnishes floating on top!
        for ox, oy, col in ((-0.16, -0.10, "#E07E24"), (0.18, 0.08, "#4A9E34"), (0.04, -0.18, "#C44624")):
            m.sphere((ox, oy, 0.22), (0.10, 0.09, 0.07), col=col, hi=col, lo=liq[2])
        return m, (26, 38, 0)

    if kind == "banana":
        # Iconic bright yellow curved Karamja banana w/ brown tips!
        pts = [(-0.56, 0.0, 0.26), (-0.28, 0.0, -0.12), (0.08, 0.0, -0.22), (0.42, 0.0, -0.02), (0.60, 0.0, 0.34)]
        rads = [0.05, 0.16, 0.18, 0.15, 0.06]
        m.tube(pts, rads, sides=7, col="#F0D428", hi="#FFF682", lo="#A88A0C")
        m.sphere((-0.58, 0.0, 0.28), (0.065, 0.065, 0.065), col="#5E3A1C", hi="#85542B", lo="#331E0C")
        m.sphere((0.62, 0.0, 0.36), (0.075, 0.075, 0.075), col="#5E3A1C", hi="#85542B", lo="#331E0C")
        return m, (18, 16, -12)

    if kind == "karamjan_rum":
        # Squat green-amber pirate rum bottle w/ cream label & red seal!
        m.lathe([(0.34, -0.52), (0.38, 0.08), (0.16, 0.34), (0.16, 0.58), (0.21, 0.62)], sides=10, col="#8C361C", hi="#C85834", lo="#4A1A0B")
        m.lathe([(0.39, -0.22), (0.39, 0.04)], sides=10, col="#EFE4C4", hi="#FFFFFF", lo="#B5A684")
        m.lathe([(0.13, 0.58), (0.15, 0.72)], sides=8, col="#D42828", hi="#FF6666", lo="#7A1010")
        return m, (24, 18, 0)

    if kind == "cabbage":
        # Iconic round multi-leafed green OSRS cabbage!
        m.sphere((0, 0, 0), (0.46, 0.46, 0.44), subdiv=1, col="#529C38", hi="#8AE066", lo="#285C1A")
        for k in range(5):
            a = k * (2.0 * math.pi / 5.0)
            m.sphere((math.cos(a) * 0.24, math.sin(a) * 0.24, 0.08), (0.28, 0.24, 0.34), col="#64B844", hi="#A6F57C", lo="#2E6B1E", rot=(0.25, 0.0, a))
        return m, (24, 24, 0)

    if kind == "onion":
        # Papery golden-tan onion bulb w/ tiny green sprout!
        m.lathe([(0.12, -0.44), (0.44, -0.18), (0.46, 0.08), (0.28, 0.34), (0.10, 0.46)], sides=10, col="#D6B26C", hi="#FCE09E", lo="#8E6C34")
        m.tube([(0, 0, 0.42), (0.08, 0, 0.68)], [0.07, 0.03], sides=5, col="#68A83C", hi="#A0E06C", lo="#38661C")
        return m, (24, 22, 0)
    return m, (24, 24, 0)


def item_stage4_talismans_and_quests(kind: str):
    """Water/Earth/Fire/Body Talismans + ALL 19 new Classic F2P Quest Items!"""
    m = ItemMesh()
    if kind.endswith("_talisman"):
        t_cols = {
            "mind_talisman":  ("#EB8A1C", "#FFE478", "#8F4A08"),
            "water_talisman": ("#2482E6", "#7CE0FF", "#10448C"),
            "earth_talisman": ("#7A562C", "#42B84A", "#422B12"),
            "fire_talisman":  ("#F04814", "#FFE048", "#8C1806"),
            "body_talisman":  ("#4868D4", "#98B8FF", "#1E3282"),
        }[kind]
        m.lathe([(0.52, -0.10), (0.52, 0.10)], rot=(math.pi * 0.5, 0, 0), sides=10, col="#B4AE9E", hi="#E6E0CE", lo="#6E6A5E")
        m.lathe([(0.30, -0.14), (0.30, 0.14)], rot=(math.pi * 0.5, 0, 0), sides=8, col=t_cols[0], hi=t_cols[1], lo=t_cols[2], unlit=True)
        return m, (22, 18, 0)

    if kind.endswith("_bead"):
        b_cols = {
            "red_bead":    ("#DC2428", "#FF767A", "#7A0E10"),
            "yellow_bead": ("#F0CE24", "#FFF888", "#9E7E0A"),
            "black_bead":  ("#24242C", "#545666", "#0A0A0E"),
            "white_bead":  ("#F2F4FA", "#FFFFFF", "#B0B8C8"),
        }[kind]
        m.sphere((0, 0, 0), (0.44, 0.44, 0.44), subdiv=2, col=b_cols[0], hi=b_cols[1], lo=b_cols[2])
        # Glossy bead hole highlight
        m.lathe([(0.12, -0.46), (0.12, 0.46)], sides=8, col="#141418" if kind != "black_bead" else "#6E7280", hi="#282830", lo="#060608", unlit=True)
        return m, (26, 30, 0)

    if kind.startswith("crandor_map"):
        if kind == "crandor_map":
            # Full assembled Crandor Island nautical map w/ blue sea, volcano island & red X!
            m.box((0, 0, 0), (0.94, 0.08, 0.84), col="#E4CE98", hi="#FFF6D8", lo="#A69060")
            m.box((0, -0.05, 0), (0.76, 0.03, 0.66), col="#4888C4", hi="#7AB8F0", lo="#245282", unlit=True)
            m.sphere((0.04, -0.07, 0.02), (0.26, 0.04, 0.22), col="#786A54", hi="#A69478", lo="#453C2E")
            m.box((0.08, -0.09, 0.04), (0.24, 0.03, 0.07), col="#E02024", hi="#FF6266", lo="#8A0E10", rot=(0, 0.785, 0), unlit=True)
            m.box((0.08, -0.09, 0.04), (0.24, 0.03, 0.07), col="#E02024", hi="#FF6266", lo="#8A0E10", rot=(0, -0.785, 0), unlit=True)
            return m, (18, 16, -8)
        else:
            # 3 distinct torn map thirds (Melzar, Oracle/Thalzar, Wormbrain/Lozar)!
            shapes = {
                "crandor_map_melzar":  [(-0.46, 0.42), (0.36, 0.44), (0.18, 0.02), (0.40, -0.34), (-0.42, -0.26)],
                "crandor_map_thalzar": [(-0.34, 0.44), (0.46, 0.36), (0.42, -0.38), (-0.22, -0.42), (-0.44, 0.04)],
                "crandor_map_lozar":   [(-0.44, 0.28), (0.12, 0.44), (0.46, 0.14), (0.32, -0.44), (-0.38, -0.42)],
            }[kind]
            m.prism_2d(shapes, thickness=0.07, col="#DFC892", hi="#FFF4D0", lo="#9E8858")
            m.box((0.0, -0.05, 0.04), (0.32, 0.03, 0.07), col="#C82626", hi="#FF6464", lo="#781010", rot=(0, 0.4, 0), unlit=True)
            return m, (18, 16, -12)

    if kind == "plank":
        m.box((0, 0, 0), (1.18, 0.42, 0.16), col="#B07E46", hi="#DCA668", lo="#6B4822")
        m.box((0.58, 0, 0), (0.04, 0.40, 0.14), col="#D6B27C", hi="#F5D8A4", lo="#947448")
        return m, (28, 30, -24)

    if kind == "steel_nails":
        for ox, oy, oz, rot in ((-0.26, 0, -0.10, -0.4), (0.0, -0.06, 0.04, 0.1), (0.26, 0.06, -0.06, 0.55), (-0.08, 0.14, -0.16, -0.8)):
            m.tube([(ox, oy, oz + 0.36), (ox, oy, oz - 0.38)], [0.055, 0.014], sides=5, col="#9AA5B2", hi="#DFE8F2", lo="#545E6A")
            m.lathe([(0.12, oz + 0.34), (0.12, oz + 0.42)], center=(ox, oy, 0), sides=7, col="#B4BFC9", hi="#FFFFFF", lo="#646E78")
        return m, (22, 26, -24)

    if kind == "oil_can":
        # Classic antique tin/brass Ernest the Chicken oil can w/ long tapering spout & loop handle!
        m.lathe([(0.38, -0.44), (0.36, 0.02), (0.14, 0.24)], sides=10, col="#A6987C", hi="#D8CAA8", lo="#625844")
        m.tube([(0.0, 0.0, 0.20), (0.18, 0.0, 0.52), (0.48, 0.0, 0.78)], [0.09, 0.055, 0.022], sides=6, col="#C4A656", hi="#F2D888", lo="#786228")
        m.tube([(-0.34, 0, -0.04), (-0.58, 0, -0.10), (-0.56, 0, -0.34), (-0.36, 0, -0.38)], [0.055]*4, sides=5, col="#8A7E64", hi="#B5A88C", lo="#504836")
        return m, (24, 18, 0)

    if kind == "rubber_tube":
        # Coiled dark-charcoal flexible rubber hose!
        pts = []
        for i in range(18):
            t = i / 17.0
            a = t * math.pi * 3.4
            r = 0.26 + 0.22 * t
            pts.append((math.cos(a) * r, math.sin(a) * r, -0.14 + 0.28 * t))
        m.tube(pts, [0.095]*18, sides=6, col="#3A3C42", hi="#646874", lo="#18191D")
        return m, (22, 46, 0)

    if kind == "pressure_gauge":
        # Shiny brass round pressure dial w/ crisp white clock face on front (-Y), red needle & brass fitting stem!
        m.lathe([(0.44, -0.12), (0.44, 0.12)], center=(0, 0, 0.16), rot=(math.pi * 0.5, 0, 0), sides=12, col="#D4A638", hi="#FFE47C", lo="#826012")
        m.lathe([(0.34, 0.06), (0.34, 0.15)], center=(0, 0, 0.16), rot=(math.pi * 0.5, 0, 0), sides=12, col="#F5F2EA", hi="#FFFFFF", lo="#C4BEB0", unlit=True)
        m.box((0.08, -0.18, 0.22), (0.28, 0.04, 0.06), col="#D92024", hi="#FF6266", lo="#7A0C10", rot=(0, 0.55, 0), unlit=True)
        m.tube([(0, 0, -0.26), (0, 0, -0.68)], [0.10, 0.10], sides=8, col="#C49830", hi="#F2CE68", lo="#785810")
        return m, (22, 16, 0)

    if kind in ("fish_food", "poisoned_fish_food"):
        poison = kind == "poisoned_fish_food"
        cm, ch, cl = ("#589832", "#94E65C", "#2A5414") if poison else ("#C4A268", "#ECD094", "#7E6236")
        m.box((0, 0, 0), (0.68, 0.44, 0.82), col=cm, hi=ch, lo=cl)
        m.box((0, -0.24, 0.04), (0.44, 0.04, 0.34), col="#24D444" if poison else "#2A78D4", hi="#88FF9A" if poison else "#7AC4FF", lo="#106620" if poison else "#14427A", unlit=True)
        if poison:
            m.sphere((0, 0, 0.46), (0.24, 0.18, 0.14), col="#58F040", hi="#B8FF98", lo="#228816", unlit=True)
        return m, (30, 22, 0)

    if kind == "cadava_berries":
        # Clustered sprig of royal-purple Cadava berries w/ dark green leaves!
        for ox, oy, oz in ((0, -0.10, -0.10), (-0.22, 0, 0.04), (0.22, 0, 0.04), (-0.12, -0.06, 0.22), (0.14, 0.06, 0.20), (0, 0.06, -0.28)):
            m.sphere((ox, oy, oz), (0.18, 0.18, 0.18), col="#682278", hi="#B254C8", lo="#320E3C")
        m.prism_2d([(0, 0.32), (0.42, 0.56), (0.22, 0.20)], thickness=0.06, col="#2E7A2C", hi="#5CC256", lo="#164216")
        m.prism_2d([(0, 0.32), (-0.42, 0.56), (-0.22, 0.20)], thickness=0.06, col="#2E7A2C", hi="#5CC256", lo="#164216")
        return m, (24, 24, 0)

    if kind == "cadava_potion":
        m.lathe([(0.18, -0.46), (0.40, -0.24), (0.36, 0.14), (0.28, 0.22)], sides=10, col="#7E2A96", hi="#CA68E8", lo="#401250")
        m.lathe([(0.32, 0.18), (0.14, 0.32), (0.14, 0.54), (0.20, 0.58)], sides=10, col="#BDD6E6", hi="#EEF8FF", lo="#7D9BB0")
        m.lathe([(0.12, 0.56), (0.14, 0.72)], sides=8, col="#8C623B", hi="#B58454", lo="#54381E")
        return m, (24, 18, 0)

    if kind == "juliets_message":
        # Folded cream parchment love letter sealed w/ vivid crimson heart wax seal!
        m.box((0, 0, 0), (0.94, 0.10, 0.66), col="#F2E8CC", hi="#FFFFFF", lo="#B8AC8C")
        m.prism_2d([(-0.46, 0.32), (0.46, 0.32), (0.0, -0.02)], thickness=0.04, center=(0, -0.06, 0), col="#E4D6B2", hi="#FAF2DC", lo="#A89A76")
        m.sphere((0, -0.09, -0.02), (0.16, 0.06, 0.16), col="#DC2028", hi="#FF6870", lo="#7E0C12", unlit=True)
        return m, (20, 18, -12)

    return m, (24, 24, 0)

# ===========================================================================
# WAVE 2A — FULL 100% OSRS F2P EXPANSION SCULPTED 3D ITEM ICONS (+215 ITEMS!)
# ===========================================================================

def item_warhammer(tier: str):
    m = ItemMesh()
    cm, ch, cl, ct = METAL_PALETTES[tier]
    # Long wooden shaft + massive heavy flat-faced medieval warhammer head w/ rear spike!
    m.tube([(0, 0, -1.04), (0, 0, 0.72)], [0.068, 0.068], sides=6, col="#78502C", hi="#A67444", lo="#452B14")
    m.box((-0.14, 0, 0.54), (0.62, 0.34, 0.38), col=cm, hi=ch, lo=cl)
    m.box((0.28, 0, 0.54), (0.36, 0.16, 0.22), col=ch, hi=ch, lo=cl, taper_x=0.30, rot=(0, 0, 0))
    m.lathe([(0.12, 0.72), (0.01, 0.94)], sides=5, col=cm, hi=ch, lo=cl)
    return m, (20, 16, -42)


def item_nails_tier(tier: str):
    m = ItemMesh()
    cm, ch, cl, _ = METAL_PALETTES[tier]
    for ox, oy, oz, rot in ((-0.26, 0, -0.10, -0.4), (0.0, -0.06, 0.04, 0.1), (0.26, 0.06, -0.06, 0.55), (-0.08, 0.14, -0.16, -0.8)):
        m.tube([(ox, oy, oz + 0.36), (ox, oy, oz - 0.38)], [0.055, 0.014], sides=5, col=cm, hi=ch, lo=cl)
        m.lathe([(0.12, oz + 0.34), (0.12, oz + 0.42)], center=(ox, oy, 0), sides=7, col=ch, hi=ch, lo=cl)
    return m, (22, 26, -24)


def item_tiara(kind: str):
    m = ItemMesh()
    el_cols = {
        "silver_tiara": ("#D4DCE4", "#FFFFFF", "#8C96A2", None),
        "air_tiara":    ("#E8F2FC", "#FFFFFF", "#A0B8CE", "#FFFFFF"),
        "mind_tiara":   ("#D8DCE4", "#FFFFFF", "#8890A0", "#F59A24"),
        "water_tiara":  ("#C4DCF0", "#FFFFFF", "#7094B8", "#2486F0"),
        "earth_tiara":  ("#C8B8A0", "#F0E2CC", "#7E6E58", "#48A83C"),
        "fire_tiara":   ("#E0C4BC", "#FFF0EA", "#946E64", "#F54614"),
        "body_tiara":   ("#C2CCE4", "#EEF4FF", "#6E7CA0", "#3868E8"),
    }[kind]
    cm, ch, cl, gem = el_cols
    pts = [(math.cos(a) * 0.48, math.sin(a) * 0.44, 0.0) for a in [math.pi * (-0.15) + i * (math.pi * 1.30 / 12.0) for i in range(13)]]
    m.tube(pts, [0.07 + 0.05 * math.sin(math.pi * i / 12.0) for i in range(13)], sides=6, col=cm, hi=ch, lo=cl)
    # Raised central tiara crown crest!
    m.prism_2d([(-0.22, -0.02), (0.0, 0.38), (0.22, -0.02)], thickness=0.10, center=(0, -0.44, 0.08), col=cm, hi=ch, lo=cl)
    if gem:
        m.sphere((0, -0.48, 0.16), (0.14, 0.10, 0.15), col=gem, hi="#FFFFFF", lo=cl, unlit=True)
    return m, (22, 24, 0)


def item_f2p_weapons_gear(kind: str):
    m = ItemMesh()
    if kind == "steel_studs":
        for ox, oy, oz in ((-0.26, -0.10, 0.0), (0.24, -0.08, 0.04), (0.0, 0.22, 0.08), (0.04, -0.24, -0.06)):
            m.lathe([(0.16, oz), (0.14, oz + 0.08), (0.03, oz + 0.22)], center=(ox, oy, 0), sides=6, col="#9AA5B2", hi="#E4EEF8", lo="#545E6A")
        return m, (24, 34, 0)

    if kind == "magic_staff":
        m.tube([(0, 0, -1.10), (0, 0, 0.78)], [0.068, 0.066], sides=6, col="#5C3D7A", hi="#9268BC", lo="#321E48")
        m.sphere((0, 0, 0.88), (0.19, 0.19, 0.22), col="#9A4CF2", hi="#E8B8FF", lo="#521A94", unlit=True)
        return m, (20, 14, -44)

    if kind == "training_sword":
        m.prism_2d([(0.0, 1.12), (0.13, 0.80), (0.14, -0.18), (-0.14, -0.18), (-0.13, 0.80)], thickness=0.06, ridge=0.04, col="#A67A44", hi="#D4A66C", lo="#62421E")
        m.box((0, 0, -0.22), (0.50, 0.12, 0.10), col="#7A522C", hi="#A67444", lo="#452C14")
        m.tube([(0, 0, -0.24), (0, 0, -0.66)], [0.068, 0.064], sides=6, col="#5A381C", hi="#82542E", lo="#301C0C")
        return m, (20, 14, -44)

    if kind == "training_shield":
        m.lathe([(0.56, -0.06), (0.56, 0.06)], rot=(math.pi * 0.5, 0, 0), sides=10, col="#9E7442", hi="#CC9E66", lo="#5E401E")
        m.lathe([(0.34, -0.08), (0.34, 0.08)], rot=(math.pi * 0.5, 0, 0), sides=10, col="#245EC4", hi="#5C98FF", lo="#102E6E")
        m.sphere((0, -0.09, 0), (0.16, 0.10, 0.16), col="#E0B028", hi="#FFF07A", lo="#8F680C")
        return m, (28, 16, 0)

    if kind == "training_bow":
        return item_bow("regular", is_long=False)

    if kind == "training_arrows":
        return item_arrow("bronze", has_head=True, has_feathers=True)

    if kind == "blurite_ore":
        m.sphere((0, 0, 0), (0.52, 0.46, 0.42), subdiv=1, col="#5C6470", hi="#8892A2", lo="#323842", jitter=0.22, seed=88)
        for ox, oy, oz, r in ((0.0, -0.22, 0.24, 0.25), (0.30, -0.16, 0.02, 0.22), (-0.28, -0.14, 0.06, 0.21)):
            m.sphere((ox, oy, oz), (r, r * 0.9, r * 0.85), subdiv=1, col="#64B0F8", hi="#C8EEFF", lo="#2866B0", jitter=0.14, seed=91)
        return m, (32, 26, 0)

    if kind == "blurite_bar":
        m.box((0, 0, 0), (1.05, 0.56, 0.34), col="#5CA6F0", hi="#BAE4FF", lo="#2662A8", taper_x=0.78, taper_y=0.72)
        return m, (36, 30, 0)

    if kind == "blurite_sword":
        m.prism_2d([(0.0, 1.48), (0.14, 1.08), (0.15, -0.24), (-0.15, -0.24), (-0.14, 1.08)], thickness=0.055, ridge=0.055, col="#66B2F8", hi="#CCF0FF", lo="#2866B0")
        m.box((0, 0, -0.26), (0.64, 0.13, 0.11), col="#D8E4F0", hi="#FFFFFF", lo="#8292A4")
        m.tube([(0, 0, -0.28), (0, 0, -0.78)], [0.068, 0.064], sides=6, col="#2A4678", hi="#567CC0", lo="#142240")
        m.sphere((0, 0, -0.84), (0.11, 0.11, 0.11), col="#66B2F8", hi="#CCF0FF", lo="#2866B0")
        return m, (20, 14, -44)

    if kind == "barronite_deposit":
        m.sphere((0, 0, 0), (0.54, 0.48, 0.44), subdiv=1, col="#4A4456", hi="#746C86", lo="#24202C", jitter=0.22, seed=103)
        for ox, oy, oz, r in ((0.0, -0.22, 0.24, 0.24), (0.28, -0.14, 0.0, 0.20), (-0.26, -0.12, 0.08, 0.20)):
            m.sphere((ox, oy, oz), (r, r * 0.9, r * 0.85), subdiv=1, col="#9A68E8", hi="#E6C6FF", lo="#4E2694", jitter=0.14, seed=107)
        return m, (32, 26, 0)

    if kind == "barronite_shards":
        for ox, oz, rot in ((-0.26, -0.06, -0.35), (0.0, 0.08, 0.08), (0.28, -0.04, 0.42)):
            m.lathe([(0.02, -0.36), (0.18, 0.0), (0.02, 0.42)], center=(ox, 0, oz), rot=(0, rot, 0), sides=5, col="#9E6CF0", hi="#E8CCFF", lo="#5428A0", unlit=True)
        return m, (20, 18, 0)

    if kind == "barronite_head":
        m.sphere((0, 0, 0), (0.38, 0.36, 0.42), col="#8A5CE0", hi="#DFC2FF", lo="#48248E")
        for k in range(6):
            a = k * (math.pi / 3.0)
            m.box((math.cos(a) * 0.34, math.sin(a) * 0.34, 0), (0.18, 0.10, 0.32), col="#C4A8F8", hi="#F2E4FF", lo="#5E36A8", rot=(0, 0, a))
        return m, (24, 20, 0)

    if kind == "barronite_handle":
        m.tube([(0, 0, -0.86), (0, 0, 0.86)], [0.095, 0.095], sides=6, col="#6C5C8A", hi="#A694C8", lo="#382E4D")
        for z in (-0.72, 0.0, 0.72):
            m.lathe([(0.12, z - 0.06), (0.12, z + 0.06)], sides=8, col="#B49AE8", hi="#EAE0FF", lo="#664E98")
        return m, (20, 14, -44)

    if kind == "barronite_guard":
        m.lathe([(0.44, -0.14), (0.34, 0.0), (0.44, 0.14)], sides=8, col="#B298E8", hi="#ECE0FF", lo="#624A94")
        m.sphere((0, 0, 0), (0.24, 0.24, 0.22), col="#7C4ED4", hi="#C8A6FF", lo="#40207E")
        return m, (24, 28, 0)

    if kind == "barronite_mace":
        m.tube([(0, 0, -0.92), (0, 0, 0.56)], [0.072, 0.070], sides=6, col="#645680", hi="#9A88BC", lo="#342C46")
        m.lathe([(0.24, 0.36), (0.18, 0.46)], sides=8, col="#B8A0EE", hi="#EFE6FF", lo="#6A549E")
        m.sphere((0, 0, 0.72), (0.30, 0.30, 0.32), col="#8A5CE0", hi="#DFC2FF", lo="#48248E")
        for k in range(6):
            a = k * (math.pi / 3.0)
            m.box((math.cos(a) * 0.28, math.sin(a) * 0.28, 0.72), (0.16, 0.09, 0.26), col="#D4BAFF", hi="#FFFFFF", lo="#5C36A6", rot=(0, 0, a))
        return m, (22, 16, -42)

    if kind in ("rune_scimitar_guthix", "rune_scimitar_saradomin", "rune_scimitar_zamorak"):
        m_sc, ang = item_scimitar("rune")
        acc = {"rune_scimitar_guthix": ("#24B44C", "#78FF96", "#105E24"),
               "rune_scimitar_saradomin": ("#DCE8F8", "#FFFFFF", "#245ED8"),
               "rune_scimitar_zamorak": ("#D82028", "#FF686E", "#6E0C10")}[kind]
        m_sc.box((0.06, -0.07, 0.42), (0.14, 0.05, 0.72), col=acc[0], hi=acc[1], lo=acc[2], rot=(0, -0.14, 0), unlit=True)
        m_sc.box((0.04, 0.0, -0.28), (0.50, 0.14, 0.12), col=acc[0], hi=acc[1], lo=acc[2])
        return m_sc, ang

    if kind == "phoenix_crossbow":
        m.tube([(0, 0, -0.78), (0, 0, 0.62)], [0.09, 0.08], sides=6, col="#8A3E24", hi="#C46240", lo="#4A1E10")
        m.tube([(-0.68, 0, 0.18), (-0.34, 0, 0.48), (0.0, 0, 0.56), (0.34, 0, 0.48), (0.68, 0, 0.18)], [0.05, 0.075, 0.085, 0.075, 0.05], sides=6, col="#9AA4B0", hi="#DDE6F0", lo="#525A66")
        m.tube([(-0.66, 0, 0.18), (0.0, 0, 0.02), (0.66, 0, 0.18)], [0.024]*3, sides=4, col="#EFE8D4", hi="#FFFFFF", lo="#B5AE98", unlit=True)
        return m, (20, 22, -32)

    if kind in ("fancy_boots", "fighting_boots", "frog_slippers", "bear_feet"):
        if kind == "fancy_boots":
            for s in (-1, 1):
                m.box((s * 0.28, 0.04, 0.22), (0.24, 0.24, 0.24), col="#F2CE24", hi="#FFF682", lo="#A6840C")
                m.box((s * 0.28, 0.04, 0.00), (0.24, 0.24, 0.24), col="#E0388C", hi="#FF82C2", lo="#8A1852")
                m.box((s * 0.28, -0.14, -0.18), (0.26, 0.44, 0.20), col="#2AC8E0", hi="#88F2FF", lo="#127488")
        elif kind == "fighting_boots":
            for s in (-1, 1):
                m.box((s * 0.28, 0.04, 0.08), (0.26, 0.26, 0.58), col="#24949C", hi="#64DCE6", lo="#104E54")
                m.box((s * 0.28, -0.14, -0.18), (0.28, 0.44, 0.22), col="#24949C", hi="#64DCE6", lo="#104E54")
                m.box((s * 0.28, 0.04, 0.34), (0.30, 0.30, 0.09), col="#C4CCD4", hi="#FFFFFF", lo="#707882")
                m.lathe([(0.06, -0.22), (0.01, -0.44)], center=(s * 0.28, -0.34, 0.0), rot=(math.pi * 0.5, 0, 0), sides=5, col="#D0D8E2", hi="#FFFFFF", lo="#78808A")
        elif kind == "frog_slippers":
            for s in (-1, 1):
                m.sphere((s * 0.30, 0.0, -0.04), (0.24, 0.42, 0.22), col="#42A838", hi="#82E66E", lo="#1E5C18")
                for ex in (-0.09, 0.09):
                    m.sphere((s * 0.30 + ex, -0.24, 0.16), (0.09, 0.09, 0.09), col="#F4F6F0", hi="#FFFFFF", lo="#B8C0B4")
                    m.sphere((s * 0.30 + ex, -0.31, 0.17), (0.045, 0.045, 0.045), col="#121216", hi="#222228", lo="#060608", unlit=True)
        else:  # bear_feet
            for s in (-1, 1):
                m.box((s * 0.30, 0.02, 0.06), (0.26, 0.28, 0.42), col="#744E2C", hi="#A07044", lo="#402814")
                m.sphere((s * 0.30, -0.16, -0.12), (0.22, 0.28, 0.18), col="#744E2C", hi="#A07044", lo="#402814")
                for cx in (-0.08, 0.0, 0.08):
                    m.tube([(s * 0.30 + cx, -0.36, -0.16), (s * 0.30 + cx, -0.50, -0.20)], [0.04, 0.01], sides=4, col="#E8DFC8", hi="#FFFFFF", lo="#9E9680")
        return m, (28, 22, 0)

    if kind in ("right_skull_half", "left_skull_half", "strange_skull", "top_of_sceptre", "bottom_of_sceptre", "runed_sceptre", "skull_sceptre", "skull_sceptre_i"):
        bone = ("#DFD9C6", "#FFFFFF", "#948C78")
        rod = ("#7E7A72", "#ABA69C", "#484540")
        if kind in ("right_skull_half", "left_skull_half"):
            sx = 0.12 if "right" in kind else -0.12
            m.sphere((sx, 0, 0.10), (0.26, 0.36, 0.38), col=bone[0], hi=bone[1], lo=bone[2])
            m.sphere((sx * 1.4, -0.32, 0.08), (0.10, 0.08, 0.10), col="#141418", hi="#222228", lo="#060608", unlit=True)
            return m, (26, 18, 0)
        if kind == "strange_skull":
            m.sphere((0, 0, 0.14), (0.42, 0.42, 0.40), col=bone[0], hi=bone[1], lo=bone[2])
            m.box((0, -0.12, -0.24), (0.42, 0.34, 0.28), col=bone[0], hi=bone[1], lo=bone[2])
            for sx in (-0.15, 0.15):
                m.sphere((sx, -0.38, 0.08), (0.11, 0.08, 0.11), col="#141418", hi="#222228", lo="#060608", unlit=True)
            return m, (26, 18, 0)
        if kind in ("top_of_sceptre", "bottom_of_sceptre", "runed_sceptre"):
            z0, z1 = (-0.20, 0.72) if kind == "top_of_sceptre" else ((-0.78, 0.18) if kind == "bottom_of_sceptre" else (-0.88, 0.78))
            m.tube([(0, 0, z0), (0, 0, z1)], [0.09, 0.09], sides=6, col=rod[0], hi=rod[1], lo=rod[2])
            if kind != "bottom_of_sceptre":
                m.lathe([(0.22, z1 - 0.16), (0.16, z1)], sides=8, col="#D4A62C", hi="#FFE47C", lo="#82600E")
            return m, (20, 14, -44)
        # Complete Skull Sceptre & Imbued (i)!
        imbued = kind == "skull_sceptre_i"
        m.tube([(0, 0, -1.04), (0, 0, 0.54)], [0.075, 0.072], sides=6, col="#5A8C96" if imbued else rod[0], hi="#A4EEF8" if imbued else rod[1], lo="#2A4C54" if imbued else rod[2])
        m.lathe([(0.20, 0.46), (0.14, 0.56)], sides=8, col="#50D8E8" if imbued else "#D4A62C", hi="#C8FAFF" if imbued else "#FFE47C", lo="#207C8C" if imbued else "#82600E")
        m.sphere((0, 0, 0.84), (0.28, 0.28, 0.28), col="#C8F4FA" if imbued else bone[0], hi="#FFFFFF", lo="#6AA8B8" if imbued else bone[2])
        for sx in (-0.11, 0.11):
            m.sphere((sx, -0.25, 0.84), (0.075, 0.06, 0.075), col="#30F0FF" if imbued else "#141418", hi="#FFFFFF" if imbued else "#222228", lo="#1088A8" if imbued else "#060608", unlit=True)
        return m, (20, 14, -42)
    return m, (24, 24, 0)


def item_f2p_keys_and_utility(kind: str):
    m = ItemMesh()
    key_cols = {
        "brass_key":        ("#D4A236", "#FFE07A", "#825E12"),
        "dusty_key":        ("#8E8678", "#BEB6A6", "#524C42"),
        "maze_key":         ("#BC8B46", "#E8BC76", "#704E20"),
        "red_key":          ("#D42626", "#FF6E6E", "#7A0E0E"),
        "orange_key":       ("#E67A1A", "#FFB258", "#8F4408"),
        "yellow_key":       ("#EDD024", "#FFF888", "#9A800A"),
        "blue_key":         ("#2868D8", "#74AEFF", "#12347A"),
        "magenta_key":      ("#C834B8", "#FF86F2", "#721668"),
        "green_key":        ("#2AA848", "#74F08E", "#125A22"),
        "weapon_store_key": ("#BFA054", "#F0D284", "#725B28"),
        "bronze_key":       ("#B87434", "#E6A260", "#6B3E14"),
        "chest_key":        ("#CE9E3C", "#FCE07E", "#7E5A14"),
        "manor_key":        ("#A0988C", "#D4CCC0", "#5C564E"),
        "ruby_key":         ("#D42636", "#FF7280", "#7A0E18"),
        "emerald_key":      ("#2AA856", "#78F09C", "#125E2C"),
        "sapphire_key":     ("#3276E4", "#82B8FF", "#143A88"),
        "barrel_key":       ("#8E6E48", "#BE9A70", "#503B22"),
    }
    if kind in key_cols:
        cm, ch, cl = key_cols[kind]
        pts = [(math.cos(2 * math.pi * i / 12) * 0.28, 0, math.sin(2 * math.pi * i / 12) * 0.28 + 0.48) for i in range(13)]
        m.tube(pts, [0.085]*13, sides=6, col=cm, hi=ch, lo=cl, cap_start=False, cap_end=False)
        m.tube([(0, 0, 0.22), (0, 0, -0.78)], [0.08, 0.075], sides=6, col=cm, hi=ch, lo=cl)
        m.box((0.20, 0, -0.44), (0.34, 0.09, 0.14), col=cm, hi=ch, lo=cl)
        m.box((0.18, 0, -0.68), (0.30, 0.09, 0.16), col=cm, hi=ch, lo=cl)
        return m, (20, 14, -40)

    if kind in ("chronicle", "shield_of_arrav_book"):
        col = ("#744224", "#A4643B", "#3E200E") if kind == "chronicle" else ("#8C4828", "#BA6A42", "#4E2410")
        m.box((0, 0, 0), (0.76, 0.24, 0.96), col=col[0], hi=col[1], lo=col[2])
        m.box((0.36, 0, 0), (0.08, 0.18, 0.88), col="#EFE6CC", hi="#FFFFFF", lo="#B8AC8C")
        if kind == "chronicle":
            m.sphere((0, -0.14, 0.06), (0.20, 0.06, 0.20), col="#EAB828", hi="#FFF27A", lo="#94680C")
        else:
            m.box((0, -0.14, 0.06), (0.36, 0.05, 0.44), col="#D8AC38", hi="#FFE47C", lo="#8A6414")
        return m, (28, 20, 0)

    if kind == "teleport_card":
        m.box((0, 0, 0), (0.72, 0.08, 0.96), col="#EDE0B8", hi="#FFFFFF", lo="#B4A276")
        m.sphere((0, -0.06, 0.04), (0.24, 0.04, 0.24), col="#2874E6", hi="#84C8FF", lo="#123C8C", unlit=True)
        return m, (22, 16, -12)

    if kind in ("explorers_ring_1", "ring_of_forging"):
        pts = [(math.cos(2 * math.pi * i / 12) * 0.38, math.sin(2 * math.pi * i / 12) * 0.38, 0.0) for i in range(13)]
        m.tube(pts, [0.095]*13, sides=6, col="#E0AA24", hi="#FFDB6B", lo="#946A0E", cap_start=False, cap_end=False)
        gm, gh, gl = ("#5CE052", "#B8FFA8", "#1E8420") if kind == "explorers_ring_1" else ("#E03030", "#FF8484", "#821010")
        m.sphere((0, -0.40, 0.09), (0.18, 0.18, 0.18), col=gm, hi=gh, lo=gl, unlit=True)
        return m, (20, 44, 0)

    if kind == "strange_device":
        m.sphere((0, 0, 0), (0.44, 0.44, 0.44), subdiv=2, col="#789CC4", hi="#C0E2FF", lo="#3E5C82")
        m.lathe([(0.48, -0.07), (0.48, 0.07)], sides=12, col="#E0B028", hi="#FFF07A", lo="#8F680C")
        m.sphere((0, -0.42, 0.04), (0.16, 0.08, 0.16), col="#4CE4FF", hi="#FFFFFF", lo="#1688B8", unlit=True)
        return m, (24, 24, 0)
    return m, (24, 24, 0)


def item_f2p_food_containers(kind: str):
    m = ItemMesh()
    if kind in ("jug", "jug_of_water", "unfermented_wine", "jug_of_bad_wine", "wine_of_zamorak"):
        jug_c = ("#9A383E", "#CA5C62", "#58181E") if kind == "wine_of_zamorak" else ("#B87A4E", "#E09E6E", "#754728")
        m.lathe([(0.24, -0.48), (0.44, -0.12), (0.40, 0.18), (0.18, 0.34), (0.18, 0.52), (0.24, 0.56)], sides=10, col=jug_c[0], hi=jug_c[1], lo=jug_c[2])
        m.tube([(0.20, 0, 0.44), (0.52, 0, 0.36), (0.54, 0, 0.04), (0.40, 0, -0.06)], [0.06]*4, sides=5, col=jug_c[0], hi=jug_c[1], lo=jug_c[2])
        top_liq = {"jug_of_water": ("#2C8CEB", "#86D8FF", "#124A8C"),
                   "unfermented_wine": ("#9842C0", "#DA8AFF", "#501C6E"),
                   "jug_of_bad_wine": ("#6E5466", "#9E7E94", "#3C2B38"),
                   "wine_of_zamorak": ("#C81840", "#FF6488", "#6C081E")}.get(kind)
        if top_liq:
            m.lathe([(0.17, 0.52), (0.17, 0.62)], sides=8, col=top_liq[0], hi=top_liq[1], lo=top_liq[2])
        return m, (28, 20, 0)

    if kind in ("bowl", "bowl_of_water", "uncooked_stew", "unfired_bowl"):
        col = ("#9C8266", "#C8AC8E", "#5E4C3A") if kind == "unfired_bowl" else ("#A87246", "#D2986A", "#684222")
        m.lathe([(0.30, -0.30), (0.52, -0.04), (0.56, 0.22), (0.48, 0.22), (0.44, 0.02)], sides=10, col=col[0], hi=col[1], lo=col[2], cap_top=False)
        m.lathe([(0.44, 0.02), (0.44, 0.05)], sides=10, col=col[2], hi=col[0], lo=col[2])
        if kind == "bowl_of_water":
            m.lathe([(0.49, 0.14), (0.49, 0.22)], sides=10, col="#2E8EEB", hi="#88DCFF", lo="#124C8C")
        elif kind == "uncooked_stew":
            m.lathe([(0.49, 0.14), (0.49, 0.21)], sides=10, col="#7E5834", hi="#AE8256", lo="#442C14")
            m.sphere((-0.14, -0.06, 0.23), (0.12, 0.10, 0.08), col="#C83C3C", hi="#F27272", lo="#7A1C1C")
            m.sphere((0.16, 0.06, 0.23), (0.11, 0.09, 0.07), col="#489E34", hi="#84DE68", lo="#205414")
        return m, (26, 38, 0)

    if kind == "vial_of_water":
        m.lathe([(0.18, -0.46), (0.40, -0.24), (0.36, 0.12), (0.28, 0.20)], sides=10, col="#3696F0", hi="#90E0FF", lo="#145294")
        m.lathe([(0.32, 0.16), (0.14, 0.30), (0.14, 0.54), (0.20, 0.58)], sides=10, col="#BDD6E6", hi="#EEF8FF", lo="#7D9BB0")
        return m, (24, 18, 0)

    if kind in ("pie_dish", "unfired_pie_dish", "pie_shell", "pizza_base", "pastry_dough"):
        if kind == "pastry_dough":
            m.sphere((0, 0, 0), (0.52, 0.44, 0.32), col="#EBDAB6", hi="#FFF8E2", lo="#B09E7A", jitter=0.10, seed=66)
            return m, (26, 32, 0)
        if kind == "pizza_base":
            m.lathe([(0.58, -0.08), (0.58, 0.06)], sides=12, col="#EEDAA6", hi="#FFF8DC", lo="#B49C68")
            return m, (22, 46, 0)
        col = ("#9C8266", "#C8AC8E", "#5E4C3A") if kind == "unfired_pie_dish" else ("#B88454", "#E2AE7C", "#724C28")
        m.lathe([(0.44, -0.18), (0.58, 0.08), (0.50, 0.08), (0.40, -0.08)], sides=12, col=col[0], hi=col[1], lo=col[2])
        if kind == "pie_shell":
            m.lathe([(0.48, 0.04), (0.48, 0.12)], sides=12, col="#E8D29E", hi="#FFF6D4", lo="#AA9260")
        return m, (24, 42, 0)

    if kind in ("beer_glass", "empty_cup", "asgarnian_ale", "wizards_mind_bomb", "dwarven_stout"):
        if kind == "empty_cup":
            m.lathe([(0.28, -0.32), (0.40, 0.26), (0.34, 0.26)], sides=10, col="#E6DFD2", hi="#FFFFFF", lo="#A8A092")
            m.tube([(0.36, 0, 0.14), (0.56, 0, 0.08), (0.54, 0, -0.14), (0.32, 0, -0.18)], [0.055]*4, sides=5, col="#E6DFD2", hi="#FFFFFF", lo="#A8A092")
            return m, (28, 28, 0)
        if kind == "beer_glass":
            m.lathe([(0.30, -0.44), (0.38, 0.36), (0.32, 0.36)], sides=10, col="#CBE0EC", hi="#FFFFFF", lo="#8CA4B4")
            return m, (26, 22, 0)
        liq = {"asgarnian_ale": ("#D49428", "#FFCC66", "#82560E"),
               "wizards_mind_bomb": ("#3CA4F0", "#9CE4FF", "#165C9E"),
               "dwarven_stout": ("#4A301C", "#785032", "#24140A")}[kind]
        m.lathe([(0.32, -0.44), (0.38, 0.32)], sides=10, col=liq[0], hi=liq[1], lo=liq[2])
        m.sphere((0, 0, 0.36), (0.36, 0.36, 0.18), col="#FAF4E0" if kind != "wizards_mind_bomb" else "#C8F0FF", hi="#FFFFFF", lo="#C4BEB0")
        m.tube([(0.36, 0, 0.18), (0.56, 0, 0.12), (0.56, 0, -0.20), (0.34, 0, -0.26)], [0.06]*4, sides=5, col="#CBE0EC", hi="#FFFFFF", lo="#8CA4B4")
        return m, (28, 22, 0)

    if kind in ("raw_pike", "pike", "burnt_fish", "raw_guppy", "guppy", "raw_cavefish", "cavefish", "raw_tetra", "tetra", "raw_catfish", "catfish"):
        fcols = {
            "raw_pike": ("#528876", "#86C2AE", "#284E42"), "pike": ("#A47A4E", "#D6A874", "#624424"),
            "burnt_fish": ("#242224", "#444044", "#0E0D0E"),
            "raw_guppy": ("#5CB4D8", "#9AE8FF", "#286C8C"), "guppy": ("#94C8DA", "#CEF4FF", "#507E90"),
            "raw_cavefish": ("#7298B8", "#A8CEEE", "#3A546E"), "cavefish": ("#9EB8CE", "#D4EAFF", "#5E7488"),
            "raw_tetra": ("#4AC8AE", "#90FFE8", "#1E7866"), "tetra": ("#7AD6C0", "#C0FFF0", "#3E8876"),
            "raw_catfish": ("#687492", "#9AA8CA", "#363E52"), "catfish": ("#909EB8", "#C4D2EC", "#525E74"),
        }[kind]
        m.tube([(-0.66, 0, 0), (-0.18, 0, 0.02), (0.26, 0, 0.02), (0.68, 0, 0)], [0.05, 0.22, 0.26, 0.07], sides=7, col=fcols[0], hi=fcols[1], lo=fcols[2])
        m.prism_2d([(-0.56, 0.0), (-0.88, 0.28), (-0.74, 0.0), (-0.88, -0.28)], thickness=0.05, col=fcols[0], hi=fcols[1], lo=fcols[2])
        m.prism_2d([(0.12, 0.22), (-0.16, 0.44), (-0.22, 0.18)], thickness=0.05, col=fcols[1], hi=fcols[1], lo=fcols[2])
        if kind != "burnt_fish":
            m.sphere((0.48, -0.14, 0.06), (0.05, 0.05, 0.05), col="#141418", hi="#222228", lo="#060608", unlit=True)
        return m, (18, 16, -28)

    if kind in ("redberry_pie", "half_redberry_pie", "uncooked_berry_pie", "uncooked_meat_pie", "uncooked_apple_pie"):
        is_half = kind == "half_redberry_pie"
        fill = {"redberry_pie": ("#B81E2E", "#F04A5C", "#680C16"), "half_redberry_pie": ("#B81E2E", "#F04A5C", "#680C16"),
                "uncooked_berry_pie": ("#CC3444", "#FF7282", "#7A1620"),
                "uncooked_meat_pie": ("#9E5838", "#CC7E5A", "#5C2E1A"),
                "uncooked_apple_pie": ("#9EB846", "#D2EA74", "#5C7020")}[kind]
        crust = ("#E8D6A4", "#FFF8DC", "#AE9A6A") if kind.startswith("uncooked_") else ("#C88C42", "#F0B86A", "#7E501C")
        if is_half:
            pts = [(-0.56, 0.0), (0.56, 0.0)] + [(math.cos(math.pi * i / 8.0) * 0.56, math.sin(math.pi * i / 8.0) * 0.56) for i in range(1, 8)]
            m.prism_2d(pts, thickness=0.22, center=(0, 0, -0.06), rot=(math.pi * 0.5, 0, 0), col="#B89870", hi="#DEC09A", lo="#755A3C")
            m.prism_2d([(x * 0.84, z * 0.84) for x, z in pts], thickness=0.14, center=(0, 0, 0.08), rot=(math.pi * 0.5, 0, 0), col=fill[0], hi=fill[1], lo=fill[2])
            m.prism_2d(pts, thickness=0.08, center=(0, 0, 0.05), rot=(math.pi * 0.5, 0, 0), col=crust[0], hi=crust[1], lo=crust[2])
        else:
            m.lathe([(0.46, -0.18), (0.58, 0.06), (0.54, 0.14)], sides=12, col="#B89870", hi="#DEC09A", lo="#755A3C")
            m.lathe([(0.52, 0.08), (0.48, 0.18)], sides=12, col=crust[0], hi=crust[1], lo=crust[2])
            m.lathe([(0.40, 0.12), (0.40, 0.21)], sides=10, col=fill[0], hi=fill[1], lo=fill[2])
        return m, (24, 42, 0)

    if kind in ("incomplete_pizza", "uncooked_pizza", "meat_pizza", "half_meat_pizza"):
        is_half = kind == "half_meat_pizza"
        crust = ("#EBD8A4", "#FFF8DC", "#AE9A68") if kind in ("incomplete_pizza", "uncooked_pizza") else ("#D49444", "#F5BC6C", "#8A581C")
        if is_half:
            pts = [(-0.58, 0.0), (0.58, 0.0)] + [(math.cos(math.pi * i / 8.0) * 0.58, math.sin(math.pi * i / 8.0) * 0.58) for i in range(1, 8)]
            m.prism_2d(pts, thickness=0.14, center=(0, 0, -0.02), rot=(math.pi * 0.5, 0, 0), col=crust[0], hi=crust[1], lo=crust[2])
            m.prism_2d([(x * 0.86, z * 0.86) for x, z in pts], thickness=0.10, center=(0, 0, 0.06), rot=(math.pi * 0.5, 0, 0), col="#DC3A22", hi="#FF6E50", lo="#8C1E0E")
            m.prism_2d([(x * 0.74, z * 0.74) for x, z in pts], thickness=0.07, center=(0, 0, 0.10), rot=(math.pi * 0.5, 0, 0), col="#F2CE44", hi="#FFF694", lo="#B58E16")
            for mx, my in ((-0.20, -0.18), (0.04, -0.30), (0.22, -0.16)):
                m.sphere((mx, my, 0.16), (0.10, 0.09, 0.06), col="#8A4420", hi="#B86438", lo="#4C220C")
        else:
            m.lathe([(0.58, -0.08), (0.60, 0.06)], sides=12, col=crust[0], hi=crust[1], lo=crust[2])
            m.lathe([(0.50, 0.04), (0.50, 0.11)], sides=12, col="#DC3A22", hi="#FF6E50", lo="#8C1E0E")
            if kind != "incomplete_pizza":
                m.lathe([(0.44, 0.08), (0.44, 0.14)], sides=12, col="#F5DC68" if kind == "uncooked_pizza" else "#F2CE44", hi="#FFF8A6", lo="#B58E16")
            if kind == "meat_pizza":
                for k in range(5):
                    a = k * (2.0 * math.pi / 5.0)
                    m.sphere((math.cos(a) * 0.24, math.sin(a) * 0.24, 0.16), (0.10, 0.09, 0.06), col="#8A4420", hi="#B86438", lo="#4C220C")
        return m, (22, 46, 0)

    if kind in ("uncooked_cake", "chocolate_cake", "chocolate_cake_2_3"):
        if kind == "uncooked_cake":
            m.lathe([(0.54, -0.22), (0.56, 0.18)], sides=10, col="#9AA4AE", hi="#D8E2EB", lo="#5A636E")
            m.lathe([(0.48, 0.12), (0.48, 0.22)], sides=10, col="#F2E2AC", hi="#FFF8D8", lo="#B8A46C")
        elif kind == "chocolate_cake":
            m.lathe([(0.54, -0.22), (0.54, 0.16)], sides=10, col="#68381E", hi="#965632", lo="#381C0C")
            m.lathe([(0.56, 0.14), (0.56, 0.28)], sides=10, col="#4A2612", hi="#703C20", lo="#241006")
        else:
            pts = [(0.0, 0.0)] + [(math.cos(math.radians(30 + i * 250.0 / 8.0)) * 0.54, math.sin(math.radians(30 + i * 250.0 / 8.0)) * 0.54) for i in range(9)]
            m.prism_2d(pts, thickness=0.34, center=(0, 0, -0.04), rot=(math.pi * 0.5, 0, 0), col="#68381E", hi="#965632", lo="#381C0C")
            m.prism_2d(pts, thickness=0.12, center=(0, 0, 0.19), rot=(math.pi * 0.5, 0, 0), col="#4A2612", hi="#703C20", lo="#241006")
        return m, (28, 38, 0)

    if kind in ("redberries", "grapes", "red_spiders_eggs"):
        c = {"redberries": ("#CC2028", "#FF666E", "#750C12"),
             "grapes": ("#7838A8", "#BA74EC", "#3E185C"),
             "red_spiders_eggs": ("#D83828", "#FF8070", "#7E160E")}[kind]
        for ox, oy, oz in ((0, -0.10, -0.10), (-0.22, 0, 0.06), (0.22, 0, 0.06), (-0.10, -0.06, 0.24), (0.14, 0.06, 0.22), (0, 0.06, -0.26)):
            m.sphere((ox, oy, oz), (0.18, 0.18, 0.18), col=c[0], hi=c[1], lo=c[2])
        if kind != "red_spiders_eggs":
            m.prism_2d([(0, 0.30), (0.40, 0.54), (0.20, 0.20)], thickness=0.06, col="#3A8C32", hi="#70D064", lo="#1C4E18")
        return m, (24, 24, 0)

    if kind in ("cooking_apple", "tomato", "potato", "draynor_cabbage"):
        if kind == "draynor_cabbage":
            return item_stage4_food_and_produce("cabbage")
        c = {"cooking_apple": ("#7EC23A", "#B8F66E", "#427018"),
             "tomato": ("#D82C22", "#FF6E64", "#82120C"),
             "potato": ("#BA925C", "#E4BE86", "#74542C")}[kind]
        r = (0.48, 0.38, 0.36) if kind == "potato" else (0.44, 0.44, 0.42)
        m.sphere((0, 0, 0), r, subdiv=2, col=c[0], hi=c[1], lo=c[2], jitter=0.10 if kind == "potato" else 0.0, seed=77)
        if kind != "potato":
            m.tube([(0, 0, 0.36), (0.08, 0, 0.62)], [0.055, 0.03], sides=5, col="#5C3A1E" if kind == "cooking_apple" else "#388A2C", hi="#885C34", lo="#301C0C")
        return m, (24, 22, 0)

    if kind == "cheese":
        # Classic golden triangular wedge of cheese!
        m.prism_2d([(-0.56, -0.34), (0.56, -0.18), (-0.42, 0.44)], thickness=0.36, center=(0, 0, 0), rot=(math.pi * 0.5, 0, 0), col="#F2CC3A", hi="#FFF68C", lo="#A88212")
        return m, (28, 32, 0)

    if kind in ("chocolate_bar", "chocolate_dust"):
        if kind == "chocolate_bar":
            m.box((0, 0, 0), (0.96, 0.52, 0.18), col="#5C321A", hi="#8A502E", lo="#2E160A")
            for sx in (-0.28, 0.0, 0.28):
                for sy in (-0.12, 0.12):
                    m.box((sx, sy, 0.11), (0.22, 0.18, 0.05), col="#6E3E22", hi="#9C5C38", lo="#381C0C")
        else:
            m.lathe([(0.54, -0.22), (0.38, 0.06), (0.14, 0.24), (0.02, 0.30)], sides=9, col="#6E3F22", hi="#9E623C", lo="#3B1E0E")
        return m, (28, 34, 0)

    if kind in ("kebab", "spinach_roll", "steak_sandwich"):
        if kind == "kebab":
            # Iconic warm flatbread pita wrap overflowing w/ grilled meat & crisp green lettuce!
            m.lathe([(0.16, -0.56), (0.34, 0.06), (0.36, 0.34)], sides=10, col="#DFBA78", hi="#FFE4A8", lo="#96743E")
            m.sphere((0, 0, 0.34), (0.30, 0.30, 0.22), col="#8A4420", hi="#BC6438", lo="#4C220C")
            m.sphere((-0.14, -0.14, 0.38), (0.16, 0.14, 0.12), col="#42A634", hi="#80E46C", lo="#1E5C16")
            return m, (24, 22, -26)
        if kind == "spinach_roll":
            m.lathe([(0.24, -0.54), (0.24, 0.54)], rot=(0, math.pi * 0.5, 0.3), sides=10, col="#C99244", hi="#F2C06E", lo="#82581E")
            m.lathe([(0.18, -0.56), (0.18, 0.56)], rot=(0, math.pi * 0.5, 0.3), sides=10, col="#388C30", hi="#6ED062", lo="#1A4E16")
            return m, (24, 26, -18)
        # steak_sandwich
        m.box((0, 0, -0.16), (0.94, 0.56, 0.16), col="#D49A48", hi="#F8C676", lo="#8A5C20")
        m.box((0, 0, 0.0), (0.88, 0.52, 0.16), col="#8C4222", hi="#BC623A", lo="#4E200E")
        m.box((0, 0, 0.16), (0.94, 0.56, 0.16), col="#D49A48", hi="#F8C676", lo="#8A5C20")
        return m, (28, 28, 0)
    return m, (24, 24, 0)


def item_f2p_crafting_jewellery(kind: str):
    m = ItemMesh()
    if kind in ("soft_clay", "limestone"):
        c = ("#A68868", "#D4B692", "#644E38") if kind == "soft_clay" else ("#DDD6C4", "#FFFFFF", "#9E9682")
        m.sphere((0, 0, 0), (0.54, 0.46, 0.42), subdiv=1, col=c[0], hi=c[1], lo=c[2], jitter=0.22, seed=112)
        return m, (30, 26, 0)

    if kind == "unfired_pot":
        m.lathe([(0.28, -0.44), (0.46, -0.06), (0.42, 0.24), (0.32, 0.38), (0.38, 0.46), (0.28, 0.46)], sides=10, col="#9C8266", hi="#C8AC8E", lo="#5E4C3A")
        return m, (26, 26, 0)

    if kind.endswith("_mould"):
        c = ("#7A5A5A", "#A88080", "#463030") if kind == "unholy_mould" else ("#968674", "#C2B29E", "#5A4E40")
        m.box((0, 0, 0), (0.92, 0.72, 0.22), col=c[0], hi=c[1], lo=c[2])
        # Recessed dark cast silhouette matching the mould type!
        if kind == "ring_mould":
            m.lathe([(0.24, 0.08), (0.24, 0.14)], sides=10, col="#362E28", hi="#4A4038", lo="#1E1814")
        elif kind == "tiara_mould":
            m.box((0, 0, 0.12), (0.64, 0.24, 0.05), col="#362E28", hi="#4A4038", lo="#1E1814")
        else:
            m.sphere((0, 0, 0.11), (0.26, 0.26, 0.05), col="#362E28", hi="#4A4038", lo="#1E1814")
        return m, (28, 38, 0)

    # Necklaces, Unstrung Amulets (u), Strung Amulets, Holy/Unholy Symbols!
    gem_cols = {
        "gold":     ("#E8B828", "#FFF27A", "#966A0C"),
        "sapphire": ("#286CE6", "#78BAFF", "#123482"),
        "emerald":  ("#22AA4E", "#74F298", "#0E5E28"),
        "ruby":     ("#DA2432", "#FF727E", "#780E16"),
        "diamond":  ("#E4F2FC", "#FFFFFF", "#94AAC2"),
    }
    for gk, gc in gem_cols.items():
        if kind == f"{gk}_necklace":
            pts = [(math.cos(a) * 0.42, 0, math.sin(a) * 0.44 + 0.10) for a in [math.pi * 0.10 + i * math.pi * 1.8 / 12 for i in range(13)]]
            m.tube(pts, [0.075]*13, sides=6, col="#E4B228", hi="#FFF07A", lo="#94680C")
            m.sphere((0, -0.06, -0.34), (0.18, 0.12, 0.18), col=gc[0], hi=gc[1], lo=gc[2])
            for sx in (-0.24, 0.24):
                m.sphere((sx, -0.05, -0.24), (0.11, 0.09, 0.11), col=gc[0], hi=gc[1], lo=gc[2])
            return m, (16, 16, 0)
        if kind == f"{gk}_amulet_u":
            # Unstrung amulet pendant ONLY (no string/chain!)
            m.box((0, 0, 0), (0.48, 0.16, 0.56), col="#E4B228", hi="#FFF07A", lo="#94680C", rot=(0, 0.785, 0))
            m.sphere((0, -0.09, 0), (0.22, 0.12, 0.26), col=gc[0], hi=gc[1], lo=gc[2])
            return m, (20, 18, 0)
        if kind == f"{gk}_amulet":
            pts = [(math.cos(a) * 0.38, 0, math.sin(a) * 0.44 + 0.14) for a in [math.pi * 0.15 + i * math.pi * 1.7 / 10 for i in range(11)]]
            m.tube(pts, [0.045]*11, sides=5, col="#ECE4D0", hi="#FFFFFF", lo="#B4AC96")
            m.box((0, -0.02, -0.34), (0.34, 0.11, 0.38), col="#E4B228", hi="#FFF07A", lo="#94680C", rot=(0, 0.785, 0))
            m.sphere((0, -0.07, -0.34), (0.18, 0.11, 0.22), col=gc[0], hi=gc[1], lo=gc[2])
            return m, (16, 16, 0)

    if kind == "amulet_of_defence_t":
        pts = [(math.cos(a) * 0.38, 0, math.sin(a) * 0.44 + 0.14) for a in [math.pi * 0.15 + i * math.pi * 1.7 / 10 for i in range(11)]]
        m.tube(pts, [0.052]*11, sides=5, col="#F0C22C", hi="#FFF688", lo="#966C0C")
        m.box((0, -0.02, -0.34), (0.38, 0.11, 0.42), col="#F0C22C", hi="#FFF688", lo="#966C0C", rot=(0, 0.785, 0))
        m.sphere((0, -0.08, -0.34), (0.20, 0.12, 0.24), col="#30D462", hi="#98FFB8", lo="#12722E")
        return m, (16, 16, 0)

    if kind in ("unstrung_symbol", "unblessed_symbol", "holy_symbol", "unstrung_emblem", "unholy_symbol"):
        is_unholy = "unholy" in kind or "emblem" in kind
        is_strung = kind in ("unblessed_symbol", "holy_symbol", "unholy_symbol")
        c = ("#C42828", "#FF6C6C", "#6E1010") if is_unholy else (("#EEF4FC", "#FFFFFF", "#9EB0C4") if kind == "holy_symbol" else ("#CFD8E0", "#F4FAFF", "#808A94"))
        if is_strung:
            pts = [(math.cos(a) * 0.38, 0, math.sin(a) * 0.44 + 0.14) for a in [math.pi * 0.15 + i * math.pi * 1.7 / 10 for i in range(11)]]
            m.tube(pts, [0.042]*11, sides=5, col="#ECE4D0", hi="#FFFFFF", lo="#B4AC96")
        cz = -0.32 if is_strung else 0.0
        sc = 0.78 if is_strung else 1.15
        if is_unholy:
            m.box((0, -0.04, cz), (0.34 * sc, 0.10, 0.34 * sc), col=c[0], hi=c[1], lo=c[2], rot=(0, 0.785, 0))
            m.box((0, -0.04, cz + 0.24 * sc), (0.48 * sc, 0.10, 0.12 * sc), col=c[0], hi=c[1], lo=c[2])
        else:
            m.box((0, -0.04, cz), (0.14 * sc, 0.10, 0.56 * sc), col=c[0], hi=c[1], lo=c[2])
            m.box((0, -0.04, cz), (0.48 * sc, 0.10, 0.14 * sc), col=c[0], hi=c[1], lo=c[2])
            if kind == "holy_symbol":
                m.sphere((0, -0.08, cz), (0.12, 0.08, 0.12), col="#FFE866", hi="#FFFFFF", lo="#B88814", unlit=True)
        return m, (16, 16, 0)
    return m, (24, 24, 0)


def item_f2p_outfits_resources_quests(kind: str):
    m = ItemMesh()
    # Dyes & Basic Resources
    if kind in ("green_dye", "purple_dye"):
        c = ("#2AA844", "#72F088", "#125A20") if kind == "green_dye" else ("#8432C8", "#CC78FF", "#461472")
        m.lathe([(0.32, -0.42), (0.44, -0.14), (0.40, 0.14), (0.16, 0.34), (0.16, 0.52)], sides=10, col=c[0], hi=c[1], lo=c[2])
        m.lathe([(0.14, 0.50), (0.16, 0.64)], sides=8, col="#8C623B", hi="#B58454", lo="#54381E")
        return m, (24, 20, 0)

    if kind == "woad_leaf":
        m.prism_2d([(0.0, 0.62), (0.38, 0.14), (0.28, -0.42), (0.0, -0.58), (-0.28, -0.42), (-0.38, 0.14)], thickness=0.07, ridge=0.04, col="#4074B0", hi="#78B2F0", lo="#1E406C")
        return m, (20, 22, -24)

    if kind == "rope":
        pts = [(math.cos(i * math.pi * 3.4 / 17.0) * (0.24 + 0.24 * i / 17.0), math.sin(i * math.pi * 3.4 / 17.0) * (0.24 + 0.24 * i / 17.0), -0.14 + 0.28 * i / 17.0) for i in range(18)]
        m.tube(pts, [0.10]*18, sides=6, col="#C29C60", hi="#EECA8C", lo="#7A5C30")
        return m, (22, 44, 0)

    if kind == "unicorn_horn":
        m.tube([(0, 0, -0.78), (0.04, 0, 0.0), (0, 0, 0.86)], [0.20, 0.12, 0.015], sides=7, col="#EFE8D6", hi="#FFFFFF", lo="#B4AA92")
        return m, (20, 14, -44)

    if kind == "bear_fur":
        m.prism_2d([(-0.56, -0.44), (0.56, -0.44), (0.46, 0.0), (0.60, 0.44), (-0.60, 0.44), (-0.46, 0.0)], thickness=0.14, col="#6E4A2A", hi="#9A6C42", lo="#3B2412")
        return m, (24, 34, 0)

    # Clothing, Studded Leather, Aprons, Skirts, Robes, Capes, Shaman Mask
    if kind == "coif":
        m.lathe([(0.44, -0.36), (0.46, 0.16), (0.34, 0.46), (0.08, 0.56)], sides=8, col="#7A522C", hi="#A67646", lo="#442A14")
        m.box((0.0, -0.38, -0.04), (0.34, 0.18, 0.34), col="#1E1814", hi="#2E2620", lo="#0E0B09", unlit=True)
        return m, (32, 18, 0)

    if kind in ("studded_body", "studded_chaps"):
        cm, ch, cl = "#603E22", "#8C5E36", "#36200E"
        if kind == "studded_body":
            m.box((0, 0, 0), (0.72, 0.34, 0.88), col=cm, hi=ch, lo=cl, taper_x=1.12)
            for s in (-1, 1):
                m.tube([(s * 0.38, 0, 0.30), (s * 0.58, 0, -0.06)], [0.16, 0.12], sides=6, col=cm, hi=ch, lo=cl)
            for sx in (-0.22, 0.0, 0.22):
                for sz in (-0.20, 0.06, 0.28):
                    m.sphere((sx, -0.19, sz), (0.06, 0.05, 0.06), col="#D0DAE4", hi="#FFFFFF", lo="#78828E")
            return m, (26, 18, 0)
        m.box((0, 0, 0.44), (0.68, 0.28, 0.18), col="#4A3018", hi=ch, lo=cl)
        for s in (-1, 1):
            m.tube([(s * 0.22, 0, 0.38), (s * 0.24, 0, -0.56)], [0.18, 0.13], sides=6, col=cm, hi=ch, lo=cl)
            for sz in (-0.30, -0.04, 0.20):
                m.sphere((s * 0.23, -0.17, sz), (0.06, 0.05, 0.06), col="#D0DAE4", hi="#FFFFFF", lo="#78828E")
        return m, (28, 18, 0)

    if kind in ("white_apron", "brown_apron"):
        c = ("#F2EEE4", "#FFFFFF", "#B8B2A4") if kind == "white_apron" else ("#7A5434", "#A6764C", "#452C16")
        m.box((0, 0, -0.12), (0.68, 0.12, 0.86), col=c[0], hi=c[1], lo=c[2])
        m.box((0, 0, 0.36), (0.42, 0.12, 0.36), col=c[0], hi=c[1], lo=c[2])
        m.box((0, 0, 0.20), (0.86, 0.14, 0.09), col=c[2], hi=c[0], lo=c[2])
        return m, (22, 16, 0)

    if kind in ("pink_skirt", "blue_skirt", "black_skirt", "zamorak_monk_bottom", "shade_robe_bottom", "sandwich_lady_bottom"):
        sc = {"pink_skirt": ("#EA78AA", "#FFB4D6", "#9E3E6A"), "blue_skirt": ("#2E5CA8", "#6294E6", "#163266"),
              "black_skirt": ("#26262C", "#4A4A56", "#101014"), "zamorak_monk_bottom": ("#941C24", "#CE424C", "#4E0C10"),
              "shade_robe_bottom": ("#383844", "#646478", "#1A1A22"), "sandwich_lady_bottom": ("#6E503C", "#9A745A", "#3E2A1E")}[kind]
        m.lathe([(0.54, -0.52), (0.44, 0.02), (0.34, 0.46)], sides=10, col=sc[0], hi=sc[1], lo=sc[2])
        return m, (24, 18, 0)

    if kind in ("zamorak_monk_top", "shade_robe_top", "sandwich_lady_top"):
        tc = {"zamorak_monk_top": ("#941C24", "#CE424C", "#4E0C10", "#221E22"),
              "shade_robe_top": ("#383844", "#646478", "#1A1A22", "#6A6A7E"),
              "sandwich_lady_top": ("#E4CA82", "#FFF2B4", "#9E8446", "#F5EFE0")}[kind]
        m.box((0, 0, 0), (0.72, 0.34, 0.92), col=tc[0], hi=tc[1], lo=tc[2], taper_x=0.94)
        for s in (-1, 1):
            m.tube([(s * 0.36, 0, 0.32), (s * 0.62, 0, -0.10)], [0.15, 0.20], sides=6, col=tc[0], hi=tc[1], lo=tc[2])
        m.box((0, 0, -0.28), (0.76, 0.38, 0.12), col=tc[3], hi=tc[3], lo=tc[2])
        return m, (24, 18, 0)

    if kind == "shaman_mask":
        m.box((0, 0, 0), (0.64, 0.28, 0.86), col="#6E8E4A", hi="#A0C872", lo="#3A5024", taper_x=0.82)
        for sx in (-0.16, 0.16):
            m.sphere((sx, -0.16, 0.16), (0.11, 0.06, 0.10), col="#F5D228", hi="#FFF888", lo="#9E7C0C", unlit=True)
        for ox in (-0.24, 0.0, 0.24):
            m.prism_2d([(ox - 0.08, 0.42), (ox, 0.78), (ox + 0.08, 0.42)], thickness=0.06, col="#CC3428", hi="#FF7064", lo="#75160E")
        return m, (22, 16, 0)

    if kind in ("green_cape", "yellow_cape", "orange_cape", "purple_cape", "jester_cape"):
        cc = {"green_cape": ("#288E3C", "#5CE074", "#124E1E"), "yellow_cape": ("#E6C628", "#FFF680", "#967C0C"),
              "orange_cape": ("#E2741E", "#FFB058", "#8C400A"), "purple_cape": ("#7C34BC", "#BA74F2", "#42166E"),
              "jester_cape": ("#DC2C46", "#FF7088", "#7E1224")}[kind]
        m.prism_2d([(-0.28, 0.64), (0.28, 0.64), (0.50, -0.58), (0.0, -0.66), (-0.50, -0.58)], thickness=0.10, ridge=0.06, col=cc[0], hi=cc[1], lo=cc[2])
        m.box((0, -0.06, 0.60), (0.56, 0.14, 0.14), col="#E0AA24", hi="#FFDB6B", lo="#946A0E")
        if kind == "jester_cape":
            m.box((0, -0.09, 0.08), (0.64, 0.06, 0.16), col="#F2CE28", hi="#FFF682", lo="#9E7A0C", unlit=True)
            m.box((0, -0.09, -0.26), (0.76, 0.06, 0.16), col="#2868D8", hi="#74B0FF", lo="#12347A", unlit=True)
        return m, (24, 16, 0)

    # All 10 New F2P Quest Uniques!
    if kind == "elvargs_head":
        # Fierce emerald-green horned Green Dragon head trophy!
        m.sphere((0, 0.08, 0.06), (0.38, 0.44, 0.36), col="#2A8436", hi="#5CC866", lo="#12481A")
        m.box((0, -0.34, -0.04), (0.32, 0.48, 0.24), col="#2A8436", hi="#5CC866", lo="#12481A", taper_x=0.72)
        for sx in (-0.22, 0.22):
            m.tube([(sx, 0.14, 0.28), (sx * 1.6, 0.36, 0.62)], [0.09, 0.02], sides=5, col="#E4DAC2", hi="#FFFFFF", lo="#968C74")
            m.sphere((sx * 0.85, -0.24, 0.14), (0.08, 0.07, 0.08), col="#FF3820", hi="#FFE050", lo="#9E1408", unlit=True)
        return m, (34, 16, 0)

    if kind in ("arrav_shield_left", "arrav_shield_right"):
        is_l = kind.endswith("_left")
        pts = [(-0.46, 0.62), (0.0, 0.68), (0.0, -0.74), (-0.28, -0.42), (-0.44, 0.02)] if is_l else [(0.0, 0.68), (0.46, 0.62), (0.44, 0.02), (0.28, -0.42), (0.0, -0.74)]
        m.prism_2d(pts, thickness=0.12, col="#D4A638", hi="#FFE27C", lo="#7E5C14")
        return m, (26, 16, 0)

    if kind in ("arrav_cert_left", "arrav_cert_right", "arrav_certificate", "intel_report", "pirate_message", "treasure_scroll"):
        if kind in ("arrav_cert_left", "arrav_cert_right"):
            pts = [(-0.46, 0.46), (0.06, 0.46), (-0.06, 0.04), (0.08, -0.46), (-0.46, -0.46)] if kind.endswith("_left") else [(-0.06, 0.46), (0.46, 0.46), (0.46, -0.46), (-0.08, -0.46), (0.06, 0.04)]
            m.prism_2d(pts, thickness=0.07, col="#EFE2BC", hi="#FFFFFF", lo="#B4A478")
        else:
            m.box((0, 0, 0), (0.82, 0.08, 0.96), col="#EFE2BC", hi="#FFFFFF", lo="#B4A478")
            for rz in (0.22, 0.02, -0.18):
                m.box((0, -0.05, rz), (0.54, 0.03, 0.06), col="#544432", hi="#746048", lo="#2E2418")
            if kind in ("arrav_certificate", "treasure_scroll"):
                m.sphere((0.18, -0.07, -0.26), (0.14, 0.06, 0.14), col="#D82226", hi="#FF686E", lo="#7A0E10", unlit=True)
        return m, (20, 16, -10)

    if kind == "soft_clay_imprint":
        m.sphere((0, 0, 0), (0.52, 0.44, 0.24), col="#A88A6A", hi="#D8B894", lo="#644E38")
        m.box((0, 0, 0.20), (0.58, 0.14, 0.08), col="#483A2C", hi="#645240", lo="#241C14")
        return m, (24, 38, 0)

    if kind == "skin_paste":
        m.lathe([(0.32, -0.36), (0.40, 0.16), (0.34, 0.24)], sides=10, col="#E8D8C4", hi="#FFFFFF", lo="#AA9884")
        m.lathe([(0.34, 0.18), (0.34, 0.28)], sides=10, col="#E4B48C", hi="#FFE0BE", lo="#A47450")
        return m, (26, 28, 0)

    if kind in ("wig", "blonde_wig"):
        c = ("#EED24C", "#FFF896", "#A48418") if kind == "blonde_wig" else ("#D4D0C8", "#FFFFFF", "#8E8A82")
        m.sphere((0, 0, 0.14), (0.44, 0.42, 0.38), subdiv=2, col=c[0], hi=c[1], lo=c[2], jitter=0.14, seed=141)
        for sx in (-0.34, 0.34):
            m.tube([(sx, 0, 0.12), (sx * 1.15, 0, -0.36)], [0.16, 0.13], sides=6, col=c[0], hi=c[1], lo=c[2])
        return m, (26, 18, 0)

    if kind == "eye_of_newt":
        m.lathe([(0.30, -0.40), (0.38, -0.10), (0.36, 0.24), (0.20, 0.38), (0.22, 0.46)], sides=10, col="#B4D4E2", hi="#EEFAFF", lo="#6E8E9E")
        m.lathe([(0.16, 0.44), (0.18, 0.56)], sides=8, col="#8C623B", hi="#B58454", lo="#54381E")
        # Staring bright golden-yellow newt eyeball visible cleanly through front glass!
        m.sphere((0, -0.26, -0.02), (0.22, 0.18, 0.22), col="#F0D42C", hi="#FFF894", lo="#A4860E", unlit=True)
        m.sphere((0, -0.42, -0.02), (0.09, 0.06, 0.14), col="#121418", hi="#22262E", lo="#040507", unlit=True)
        return m, (24, 18, 0)

    if kind == "rats_tail":
        pts = [(-0.56, 0, -0.34), (-0.18, 0, 0.14), (0.22, 0, -0.08), (0.58, 0, 0.38)]
        m.tube(pts, [0.10, 0.08, 0.055, 0.022], sides=6, col="#9A827C", hi="#CCAFA8", lo="#5A4844")
        return m, (18, 16, 0)

    if kind == "sword_portrait":
        m.box((0, 0, 0), (0.86, 0.10, 1.02), col="#C49432", hi="#F4CA64", lo="#745414")
        m.box((0, -0.06, 0), (0.68, 0.04, 0.84), col="#3E4A62", hi="#647698", lo="#202634")
        m.box((0, -0.09, 0.04), (0.10, 0.04, 0.62), col="#74C4FF", hi="#E0F8FF", lo="#286EB0", rot=(0, 0.35, 0), unlit=True)
        return m, (24, 16, 0)

    if kind == "hand_mirror":
        m.tube([(0, 0, -0.82), (0, 0, -0.18)], [0.08, 0.08], sides=6, col="#C4CCD4", hi="#FFFFFF", lo="#78808A")
        m.lathe([(0.44, -0.08), (0.44, 0.08)], center=(0, 0, 0.24), rot=(math.pi * 0.5, 0, 0), sides=12, col="#C4CCD4", hi="#FFFFFF", lo="#78808A")
        m.lathe([(0.34, 0.04), (0.34, 0.10)], center=(0, 0, 0.24), rot=(math.pi * 0.5, 0, 0), sides=12, col="#C8EEFF", hi="#FFFFFF", lo="#74B4D8", unlit=True)
        return m, (20, 16, -24)

    if kind == "killers_knife":
        m.tube([(0, 0, -0.68), (0, 0, -0.14)], [0.085, 0.08], sides=6, col="#2A2628", hi="#4E484C", lo="#121012")
        m.prism_2d([(-0.09, -0.14), (0.10, -0.14), (0.16, 0.44), (0.0, 0.80), (-0.10, 0.36)], thickness=0.055, ridge=0.04, col="#A6AEB8", hi="#E6EEF6", lo="#5E6670")
        m.sphere((0.02, -0.08, 0.56), (0.11, 0.05, 0.18), col="#C41C20", hi="#FF5458", lo="#6E0A0C", unlit=True)
        return m, (18, 14, -44)

    if kind == "ogre_artefact":
        m.lathe([(0.34, -0.46), (0.38, 0.02), (0.28, 0.38), (0.12, 0.56)], sides=8, col="#788E52", hi="#A6C278", lo="#44522C")
        for sx in (-0.12, 0.12):
            m.sphere((sx, -0.28, 0.20), (0.07, 0.06, 0.07), col="#E8C628", hi="#FFF47A", lo="#94720C")
        return m, (26, 18, 0)

    if kind == "clockwork_doll":
        m.box((0, 0, -0.06), (0.42, 0.26, 0.50), col="#A67A48", hi="#D4A66E", lo="#624424")
        m.sphere((0, 0, 0.36), (0.22, 0.22, 0.22), col="#E0BA8A", hi="#FFE4BE", lo="#9E7C52")
        m.box((0, 0.22, 0.02), (0.32, 0.08, 0.16), col="#E5B628", hi="#FFF07A", lo="#91680C")
        return m, (32, 18, 0)

    if kind == "corsair_telescope":
        m.lathe([(0.10, -0.78), (0.14, -0.18), (0.20, 0.42), (0.24, 0.72)], sides=10, col="#C49A3E", hi="#F5D276", lo="#785A18")
        m.lathe([(0.20, 0.70), (0.20, 0.78)], sides=10, col="#78CCF8", hi="#E0F8FF", lo="#2E74B0", unlit=True)
        return m, (20, 16, -44)

    if kind == "ancient_casket":
        m.box((0, 0, -0.14), (0.86, 0.58, 0.44), col="#8A6434", hi="#BA8C50", lo="#4E3618")
        m.box((0, 0, 0.18), (0.88, 0.60, 0.24), col="#8A6434", hi="#BA8C50", lo="#4E3618", taper_y=0.72)
        for sx in (-0.36, 0.36):
            m.box((sx, 0, 0.02), (0.11, 0.62, 0.68), col="#C89E3A", hi="#F8D674", lo="#7A5A16")
        return m, (32, 26, 0)

    if kind == "mysterious_orb":
        m.sphere((0, 0, 0), (0.48, 0.48, 0.48), subdiv=2, col="#4C9AE8", hi="#B4E4FF", lo="#1E5294", unlit=True)
        return m, (24, 24, 0)

    if kind == "antique_lamp_300":
        # Iconic golden Genie XP lamp!
        m.lathe([(0.16, -0.34), (0.40, -0.10), (0.34, 0.14), (0.12, 0.28), (0.16, 0.38)], sides=10, col="#E6B628", hi="#FFF27A", lo="#91680C")
        m.tube([(0.32, 0, 0.0), (0.72, 0, 0.26)], [0.11, 0.04], sides=6, col="#E6B628", hi="#FFF27A", lo="#91680C")
        m.tube([(-0.34, 0, 0.08), (-0.56, 0, 0.02), (-0.52, 0, -0.20), (-0.28, 0, -0.22)], [0.055]*4, sides=5, col="#E6B628", hi="#FFF27A", lo="#91680C")
        return m, (20, 18, 0)

    if kind in ("mind_core", "body_core", "chaos_core"):
        cc = {"mind_core": ("#F08C24", "#FFE278", "#9A4A0A"),
              "body_core": ("#3E68D8", "#98C4FF", "#1A3282"),
              "chaos_core": ("#D83824", "#FF8C70", "#7E160C")}[kind]
        m.lathe([(0.02, -0.52), (0.44, 0.0), (0.02, 0.52)], sides=6, col=cc[0], hi=cc[1], lo=cc[2], unlit=True)
        m.lathe([(0.50, -0.07), (0.50, 0.07)], sides=8, col="#6A6E7A", hi="#9AA0B0", lo="#383A42")
        return m, (22, 24, 0)
    return m, (24, 24, 0)


# ---------------------------------------------------------------------------
# Wave 4 — Iconic Free Member Bonus Expansion Meshes (+97 Items -> 809/809!)
# ---------------------------------------------------------------------------
def item_defender(tier: str):
    """Iconic OSRS off-hand Warriors' Guild parrying dagger (Bronze -> Dragon Defender)!"""
    m = ItemMesh()
    cm, ch, cl, ct = METAL_PALETTES[tier]
    guard_c = "#E6B42E" if tier == "dragon" else cm
    # Tapered short parrying blade w/ central fuller ridge
    m.prism_2d([(0.0, 0.96), (0.13, 0.62), (0.18, -0.12), (-0.18, -0.12), (-0.13, 0.62)], thickness=0.06, ridge=0.055, col=cm, hi=ch, lo=cl)
    # Iconic wide winged parrying basket-knuckle guard!
    m.prism_2d([(-0.46, 0.08), (-0.34, -0.18), (0.34, -0.18), (0.46, 0.08), (0.32, 0.02), (0.20, -0.08), (-0.20, -0.08), (-0.32, 0.02)], thickness=0.09, col=guard_c, hi=ch, lo=cl)
    # Sweeping knuckle-bow cage curving from guard tip to pommel
    m.tube([(-0.36, 0.0, -0.14), (-0.34, 0.0, -0.44), (-0.06, 0.0, -0.58)], [0.048, 0.045, 0.045], sides=5, col=guard_c, hi=ch, lo=cl)
    m.tube([(0.0, 0.0, -0.16), (0.0, 0.0, -0.54)], [0.065, 0.060], sides=6, col="#5C3A1E", hi="#885832", lo="#301C0C")
    m.sphere((0.0, 0.0, -0.60), (0.09, 0.09, 0.09), col=guard_c, hi=ch, lo=cl)
    return m, (20, 14, -40)


def item_barrows_piece(brother: str, slot: str):
    """Distinct sculpted 3D icons for ALL 24 pieces across ALL 6 Barrows Brothers!"""
    m = ItemMesh()
    BARROWS_PAL = {
        "dharok": ("#5C5044", "#8A7A68", "#2E2720", "#8A6A46"),
        "ahrim":  ("#564B42", "#847668", "#2A241F", "#38343E"),
        "karil":  ("#403834", "#6C605A", "#1C1816", "#888078"),
        "verac":  ("#6E6552", "#A2967C", "#383228", "#4A665E"),
        "guthan": ("#526450", "#829A7E", "#283226", "#786A4C"),
        "torag":  ("#565B66", "#8890A0", "#2A2D34", "#3E424C"),
    }
    cm, ch, cl, trim = BARROWS_PAL[brother]

    if slot == "head":
        if brother == "ahrim":
            # Draped pointed Ahrim's battle-mage hood w/ shadowy interior
            m.lathe([(0.48, -0.42), (0.50, 0.14), (0.34, 0.50), (0.06, 0.68)], sides=8, col=cm, hi=ch, lo=cl)
            m.box((0.0, -0.42, -0.02), (0.36, 0.18, 0.42), col="#121014", hi="#221E26", lo="#060508", unlit=True)
            m.lathe([(0.54, -0.44), (0.54, -0.34)], sides=8, col=trim, hi=ch, lo=cl)
            return m, (30, 16, 0)
        if brother == "karil":
            # Studded charcoal Karil's Coif w/ riveted brow band
            m.lathe([(0.44, -0.38), (0.46, 0.16), (0.34, 0.48), (0.08, 0.58)], sides=8, col=cm, hi=ch, lo=cl)
            m.box((0.0, -0.38, -0.04), (0.34, 0.18, 0.34), col="#161414", hi="#242020", lo="#080707", unlit=True)
            for sx in (-0.22, 0.0, 0.22):
                m.sphere((sx, -0.40, 0.24), (0.055, 0.05, 0.055), col=trim, hi="#C6C0B6", lo=cl)
            return m, (30, 18, 0)
        # Heavy armored Barrows Helms (Dharok, Verac, Guthan, Torag — each w/ iconic crest/horns!)
        m.lathe([(0.44, -0.40), (0.46, 0.16), (0.36, 0.44), (0.10, 0.56)], sides=8, col=cm, hi=ch, lo=cl)
        m.box((0.0, -0.42, 0.02), (0.42, 0.10, 0.10), col="#121418", hi="#242830", lo="#050608", unlit=True)
        m.box((0.0, -0.42, -0.14), (0.10, 0.10, 0.30), col="#121418", hi="#242830", lo="#050608", unlit=True)
        if brother == "dharok":
            # Twin bold angled Dharok crest-horns + spiked brow bar
            for s in (-1, 1):
                m.tube([(s * 0.36, 0.0, 0.22), (s * 0.62, -0.04, 0.44), (s * 0.54, -0.06, 0.68)], [0.10, 0.07, 0.02], sides=6, col="#B4A894", hi="#E8DFCE", lo="#645A4A")
            m.box((0.0, 0.0, 0.56), (0.12, 0.54, 0.16), col=trim, hi=ch, lo=cl)
        elif brother == "verac":
            # Iconic tall twin curving brass-plume wings crowning Verac's helm!
            for s in (-1, 1):
                m.prism_2d([(s * 0.16, 0.38), (s * 0.58, 0.72), (s * 0.44, 0.86), (s * 0.08, 0.54)], thickness=0.07, col=trim, hi="#86B4A6", lo="#263B34")
            m.box((0.0, -0.02, 0.66), (0.10, 0.14, 0.32), col="#D8C288", hi="#FFF0B8", lo="#8A7646")
        elif brother == "guthan":
            # Wide sweeping iconic bull-horns of Guthan's Helm!
            for s in (-1, 1):
                m.tube([(s * 0.38, 0.0, 0.18), (s * 0.78, -0.04, 0.26), (s * 0.84, -0.08, 0.62)], [0.11, 0.085, 0.025], sides=6, col="#C8BEAA", hi="#F5EFE0", lo="#766E5E")
        elif brother == "torag":
            # Heavy flat-crowned Torag's Helm w/ twin downward iron cheek-tusks!
            m.box((0.0, 0.0, 0.48), (0.58, 0.54, 0.14), col=trim, hi=ch, lo=cl)
            for s in (-1, 1):
                m.tube([(s * 0.38, -0.14, -0.04), (s * 0.58, -0.22, -0.34)], [0.09, 0.025], sides=5, col=ch, hi="#B8C2D4", lo=cl)
        return m, (30, 18, 0)

    if slot == "body":
        if brother == "verac":
            # Iconic asymmetrical Verac's Brassard (diagonal strapped right pauldron + bare left chest!)
            m.box((0.18, 0, 0.04), (0.48, 0.36, 0.84), col=cm, hi=ch, lo=cl, taper_x=1.08)
            m.sphere((0.46, 0, 0.34), (0.28, 0.26, 0.26), col=cm, hi=ch, lo=cl)
            m.box((0.0, -0.19, 0.04), (0.82, 0.09, 0.16), col="#5A3C22", hi="#865C38", lo="#2E1C0E", rot=(0, 0.72, 0))
            m.box((-0.14, 0, -0.32), (0.64, 0.34, 0.18), col=trim, hi="#78A496", lo="#263B34")
            return m, (24, 18, 0)
        if brother == "ahrim":
            # Draped layered Ahrim's Robetop w/ armored dark shoulder mantle
            m.box((0, 0, 0), (0.72, 0.34, 0.94), col=cm, hi=ch, lo=cl, taper_x=0.94)
            m.box((0, 0, 0.32), (0.86, 0.40, 0.24), col=trim, hi=ch, lo=cl)
            for s in (-1, 1):
                m.tube([(s * 0.36, 0, 0.30), (s * 0.62, 0, -0.12)], [0.16, 0.21], sides=6, col=cm, hi=ch, lo=cl)
            m.box((0, -0.18, -0.26), (0.74, 0.06, 0.12), col="#8A7652", hi="#B8A074", lo=cl)
            return m, (24, 18, 0)
        if brother == "karil":
            # Spiked studded charcoal Karil's Leathertop w/ diagonal iron strap
            m.box((0, 0, 0), (0.72, 0.34, 0.88), col=cm, hi=ch, lo=cl, taper_x=1.12)
            for s in (-1, 1):
                m.tube([(s * 0.38, 0, 0.30), (s * 0.58, 0, -0.06)], [0.16, 0.12], sides=6, col=cm, hi=ch, lo=cl)
            m.box((0, -0.19, 0.02), (0.78, 0.07, 0.11), col=trim, hi="#C2BCB2", lo=cl, rot=(0, -0.68, 0))
            for sx in (-0.22, 0.22):
                for sz in (-0.20, 0.16):
                    m.sphere((sx, -0.19, sz), (0.055, 0.05, 0.055), col=trim, hi="#D6D0C4", lo=cl)
            return m, (26, 18, 0)
        # Heavy Platebodies (Dharok spiked shoulder, Guthan broad cuirass, Torag boxy fortress plate)
        w_body = 0.80 if brother == "guthan" else 0.74
        m.box((0, 0, 0.0), (w_body, 0.42 if brother == "guthan" else 0.36, 0.90), col=cm, hi=ch, lo=cl, taper_x=1.14 if brother != "guthan" else 0.96)
        for s in (-1, 1):
            m.sphere((s * 0.44, 0, 0.32), (0.24, 0.24, 0.24), col=cm, hi=ch, lo=cl)
            m.tube([(s * 0.44, 0, 0.26), (s * 0.60, 0, -0.12)], [0.16, 0.13], sides=6, col=cm, hi=ch, lo=cl)
        if brother == "dharok":
            # Signature huge Dharok right-shoulder spikes!
            for ox, oz in ((0.44, 0.62), (0.64, 0.44), (-0.44, 0.56)):
                m.tube([(ox * 0.78, 0, oz - 0.18), (ox, 0, oz)], [0.08, 0.018], sides=5, col="#D4C6AE", hi="#FFF6E4", lo="#6A5E4C")
        elif brother == "guthan":
            m.box((0, -0.22, -0.06), (0.68, 0.07, 0.14), col=trim, hi="#B4A078", lo=cl)
        elif brother == "torag":
            m.box((0, -0.19, 0.10), (0.52, 0.08, 0.46), col=trim, hi=ch, lo=cl)
        return m, (26, 18, 0)

    if slot == "legs":
        if brother in ("ahrim", "karil", "verac", "guthan"):
            # Draped / plated / chain Barrows battle-skirts
            m.lathe([(0.54, -0.54), (0.46, 0.0), (0.36, 0.46)], sides=10, col=cm, hi=ch, lo=cl)
            m.lathe([(0.38, 0.38), (0.38, 0.48)], sides=10, col=trim, hi=ch, lo=cl)
            if brother in ("verac", "guthan"):
                for sx in (-0.28, 0.0, 0.28):
                    m.box((sx, -0.44, -0.12), (0.14, 0.06, 0.68), col=trim, hi=ch, lo=cl)
            return m, (26, 18, 0)
        # Heavy Platelegs (Dharok, Torag)
        m.box((0, 0, 0.44), (0.72, 0.32, 0.22), col=trim, hi=ch, lo=cl)
        for s in (-1, 1):
            m.tube([(s * 0.23, 0, 0.38), (s * 0.25, 0, -0.58)], [0.20, 0.15], sides=6, col=cm, hi=ch, lo=cl)
            m.sphere((s * 0.24, -0.16, -0.06), (0.13, 0.10, 0.12), col=ch, hi=ch, lo=cl)
        return m, (28, 18, 0)

    # Iconic Barrows Weapons (6 unforgettable silhouettes!)
    if brother == "dharok":
        # Massive double-crescent Dharok's Greataxe!
        m.tube([(0, 0, -0.92), (0, 0, 0.86)], [0.068, 0.068], sides=6, col="#4A3420", hi="#745434", lo="#24160A")
        for s in (-1, 1):
            pts = [(s * 0.06, 0.24), (s * 0.56, 0.02), (s * 0.66, 0.42), (s * 0.54, 0.86), (s * 0.06, 0.66)]
            m.prism_2d(pts, thickness=0.075, ridge=0.06, col=cm, hi=ch, lo=cl)
        m.prism_2d([(0, 1.06), (0.10, 0.78), (-0.10, 0.78)], thickness=0.06, col=ch, hi="#B8AA96", lo=cl)
        return m, (18, 14, -38)
    if brother == "ahrim":
        # Ancient notched circular hoop Ahrim's Staff w/ dark violet core
        m.tube([(0, 0, -0.94), (0, 0, 0.46)], [0.068, 0.062], sides=6, col=cm, hi=ch, lo=cl)
        ring = [(math.cos(2 * math.pi * i / 12) * 0.28, 0.0, 0.68 + math.sin(2 * math.pi * i / 12) * 0.32) for i in range(13)]
        m.tube(ring, [0.06] * 13, sides=6, col=cm, hi=ch, lo=cl, cap_start=False, cap_end=False)
        m.sphere((0, 0, 0.68), (0.16, 0.16, 0.16), col="#7438B8", hi="#C48AFF", lo="#381466", unlit=True)
        return m, (18, 14, -40)
    if brother == "karil":
        # Iconic repeating Karil's Crossbow w/ dark steel prod & top bolt-rack magazine!
        m.box((0, 0, -0.06), (0.20, 0.20, 1.08), col=cm, hi=ch, lo=cl)
        m.tube([(-0.68, 0, 0.14), (-0.34, 0, 0.44), (0.0, 0, 0.48), (0.34, 0, 0.44), (0.68, 0, 0.14)], [0.065, 0.08, 0.09, 0.08, 0.065], sides=6, col="#686C74", hi="#A0A8B4", lo="#303238")
        m.tube([(-0.64, 0, 0.14), (0.0, 0, -0.08), (0.64, 0, 0.14)], [0.025] * 3, sides=4, col="#D8D2C0", hi="#FFFFFF", lo="#968E7A")
        m.box((0, -0.16, 0.16), (0.18, 0.18, 0.34), col="#5A4E40", hi="#887862", lo="#2E261E")
        return m, (24, 24, -36)
    if brother == "verac":
        # Iconic spiked iron ball-and-chain Verac's Flail!
        m.tube([(-0.52, 0, -0.66), (0.12, 0, 0.42)], [0.065, 0.060], sides=6, col="#5C3E22", hi="#885E36", lo="#2E1C0E")
        m.tube([(0.12, 0, 0.42), (0.34, 0, 0.46), (0.48, 0, 0.18), (0.42, 0, -0.14)], [0.045] * 4, sides=5, col="#7A8088", hi="#B4BCC6", lo="#3A3E44")
        m.sphere((0.40, 0, -0.26), (0.26, 0.26, 0.26), col=cm, hi=ch, lo=cl)
        for dx, dz in ((0.28, 0), (-0.28, 0), (0, 0.28), (0, -0.28), (0.20, 0.20), (-0.20, -0.20)):
            m.tube([(0.40, 0, -0.26), (0.40 + dx * 1.25, 0, -0.26 + dz * 1.25)], [0.065, 0.014], sides=4, col=ch, hi="#DED4BA", lo=cl)
        return m, (18, 14, 0)
    if brother == "guthan":
        # Iconic long Guthan's Warspear w/ broad leaf spearhead & crossbar lugs!
        m.tube([(0, 0, -0.96), (0, 0, 0.48)], [0.06, 0.06], sides=6, col="#54422C", hi="#826846", lo="#281E12")
        m.prism_2d([(0.0, 1.06), (0.20, 0.64), (0.14, 0.34), (-0.14, 0.34), (-0.20, 0.64)], thickness=0.06, ridge=0.055, col=cm, hi=ch, lo=cl)
        m.box((0, 0, 0.34), (0.42, 0.10, 0.08), col=trim, hi="#B8A878", lo=cl)
        return m, (18, 14, -44)
    # Torag's Hammers — iconic crossed pair of heavy twin-headed warhammers!
    for s, ang in ((-1, 0.56), (1, -0.56)):
        ca, sa = math.cos(ang), math.sin(ang)
        hx, hz = s * 0.28, 0.42
        m.tube([(-s * 0.42, s * 0.05, -0.62), (hx, s * 0.05, hz)], [0.058, 0.058], sides=6, col="#563A20", hi="#825A34", lo="#2A1A0C")
        m.box((hx, s * 0.05, hz), (0.54, 0.22, 0.24), col=cm, hi=ch, lo=cl, rot=(0, ang, 0))
    return m, (20, 14, 0)


def item_wave4_bonus(kind: str):
    """Bespoke iconic 3D meshes for ALL remaining Wave 4 Free Member Bonus items!"""
    m = ItemMesh()
    dm, dh, dl, dt = METAL_PALETTES["dragon"]

    # 1. Bespoke Dragon Iconics (DDS p++, Winged Dragon Full Helm, Dragon Boots, Visage, DFS!)
    if kind == "dragon_dagger_p":
        # Iconic curved wavy crimson Dragon Dagger coated w/ vivid venomous lime-green (p++) poison!
        m.prism_2d([(0.0, 0.92), (0.16, 0.54), (0.10, 0.22), (0.16, -0.06), (-0.14, -0.06), (-0.10, 0.26), (-0.15, 0.58)], thickness=0.06, ridge=0.055, col=dm, hi=dh, lo=dl)
        # Bright glowing emerald-lime poison coating upper blade!
        m.prism_2d([(0.0, 0.94), (0.16, 0.54), (0.04, 0.34), (-0.14, 0.58)], thickness=0.085, ridge=0.04, col="#22C838", hi="#96FF8E", lo="#10721C", unlit=True)
        m.box((0.0, 0.0, -0.08), (0.48, 0.12, 0.10), col=dt, hi="#FFE478", lo="#946A0E")
        m.tube([(0.0, 0.0, -0.10), (0.0, 0.0, -0.46)], [0.07, 0.064], sides=6, col="#4A2A14", hi="#784824", lo="#241208")
        m.sphere((0.0, 0.0, -0.52), (0.095, 0.095, 0.095), col=dt, hi="#FFE478", lo="#946A0E")
        return m, (18, 14, -44)

    if kind == "dragon_full_helm":
        # Iconic winged crimson-and-gold Dragon Full Helm!
        m.lathe([(0.44, -0.38), (0.46, 0.16), (0.36, 0.44), (0.10, 0.56)], sides=8, col=dm, hi=dh, lo=dl)
        m.box((0.0, -0.42, 0.02), (0.44, 0.10, 0.10), col="#121014", hi="#221E26", lo="#040406", unlit=True)
        m.box((0.0, -0.42, -0.14), (0.10, 0.10, 0.28), col="#121014", hi="#221E26", lo="#040406", unlit=True)
        m.box((0.0, 0.0, 0.56), (0.12, 0.56, 0.16), col=dt, hi="#FFF080", lo="#8E640C")
        for s in (-1, 1):
            m.prism_2d([(s * 0.34, 0.16), (s * 0.80, 0.56), (s * 0.66, 0.78), (s * 0.28, 0.42)], thickness=0.075, col=dm, hi=dh, lo=dl)
            m.tube([(s * 0.36, -0.02, 0.20), (s * 0.76, -0.04, 0.62)], [0.065, 0.02], sides=5, col=dt, hi="#FFF080", lo="#8E640C")
        return m, (30, 18, 0)

    if kind == "dragon_boots":
        for s in (-1, 1):
            m.box((s * 0.28, 0.04, 0.08), (0.26, 0.26, 0.62), col=dm, hi=dh, lo=dl)
            m.box((s * 0.28, -0.15, -0.20), (0.28, 0.44, 0.22), col=dm, hi=dh, lo=dl)
            m.box((s * 0.28, 0.04, 0.36), (0.30, 0.30, 0.10), col=dt, hi="#FFF080", lo="#8E640C")
            m.prism_2d([(s * 0.28, 0.36), (s * 0.46, 0.56), (s * 0.18, 0.44)], thickness=0.06, col=dh, hi=dh, lo=dl)
        return m, (30, 18, 0)

    if kind == "draconic_visage":
        # Fierce obsidian-black sculpted horned dragon skull medallion w/ glowing magma eyes!
        m.sphere((0, 0.06, 0.04), (0.42, 0.36, 0.42), col="#2C262E", hi="#564C5C", lo="#121014")
        m.box((0, -0.28, -0.10), (0.34, 0.36, 0.26), col="#2C262E", hi="#564C5C", lo="#121014", taper_x=0.72)
        for s in (-1, 1):
            m.tube([(s * 0.24, 0.06, 0.26), (s * 0.56, 0.22, 0.68)], [0.11, 0.025], sides=5, col="#5C4E4A", hi="#9A8882", lo="#28201E")
            m.sphere((s * 0.18, -0.24, 0.12), (0.09, 0.08, 0.09), col="#FF5218", hi="#FFF066", lo="#A41E04", unlit=True)
        m.box((0, -0.34, -0.18), (0.22, 0.10, 0.08), col="#FF5218", hi="#FFF066", lo="#A41E04", unlit=True)
        return m, (24, 16, 0)

    if kind == "dragonfire_shield":
        # Iconic heavy black-iron & crimson Dragonfire Shield w/ blazing 3D dragon head boss!
        m.prism_2d([(-0.56, 0.62), (0.56, 0.62), (0.52, -0.36), (0.0, -0.78), (-0.52, -0.36)], thickness=0.14, ridge=0.05, col="#34323A", hi="#5E5B68", lo="#141318")
        m.prism_2d([(-0.48, 0.54), (0.48, 0.54), (0.44, -0.30), (0.0, -0.66), (-0.44, -0.30)], thickness=0.17, col=dm, hi=dh, lo=dl)
        # Raised 3D dragon-head visage breathing blazing orange-gold fire at shield center!
        m.sphere((0, -0.18, 0.06), (0.28, 0.22, 0.28), col="#26242C", hi="#4E4A58", lo="#0E0D12")
        for s in (-1, 1):
            m.tube([(s * 0.16, -0.16, 0.22), (s * 0.42, -0.18, 0.52)], [0.075, 0.02], sides=5, col="#8A7E74", hi="#C8BCB0", lo="#3E3630")
            m.sphere((s * 0.12, -0.34, 0.12), (0.07, 0.06, 0.07), col="#FF5618", hi="#FFF466", lo="#9E1A04", unlit=True)
        m.sphere((0, -0.34, -0.10), (0.14, 0.08, 0.10), col="#FF5618", hi="#FFF466", lo="#9E1A04", unlit=True)
        return m, (24, 16, 0)

    # 2. Iconic Endgame Weapons, Capes, Fury & Dagannoth Rings!
    if kind == "abyssal_whip":
        # Unmistakable S-curved segmented crimson-and-bone spine Abyssal Whip!
        whip_pts = [
            (-0.54, 0.0, -0.58), (-0.28, 0.0, -0.34), (-0.06, 0.0, 0.02),
            (0.24, 0.0, 0.36), (0.56, 0.0, 0.42), (0.64, 0.0, 0.12),
            (0.38, 0.0, -0.14), (0.20, 0.0, -0.44), (0.48, 0.0, -0.54),
        ]
        rads = [0.09, 0.085, 0.08, 0.072, 0.062, 0.052, 0.044, 0.036, 0.024]
        m.tube(whip_pts, rads, sides=7, col="#A61824", hi="#EC4252", lo="#540A10")
        # Bone-white ribbed spine vertebrae spikes along the whip curve!
        for px, _, pz in whip_pts[1:-1]:
            m.sphere((px, -0.05, pz + 0.05), (0.065, 0.065, 0.065), col="#ECE2D0", hi="#FFFFFF", lo="#9A8E7A")
        # Dark obsidian-iron grip handle
        m.tube([(-0.70, 0.0, -0.74), (-0.48, 0.0, -0.52)], [0.095, 0.095], sides=6, col="#2A262E", hi="#544E5C", lo="#100E12")
        return m, (16, 14, 0)

    if kind == "granite_maul":
        # Colossal pale speckled grey granite hammer block on stout iron-bound haft!
        m.tube([(0, 0, -0.88), (0, 0, 0.46)], [0.075, 0.075], sides=6, col="#5C442C", hi="#8A6844", lo="#302214")
        m.box((0, 0, 0.42), (0.94, 0.46, 0.48), col="#8A8680", hi="#C2BEB6", lo="#4A4844")
        m.box((0, 0, 0.42), (0.24, 0.50, 0.52), col="#4C4E54", hi="#7C808A", lo="#24262A")
        return m, (24, 18, -38)

    if kind == "rune_crossbow":
        rm, rh, rl, _ = METAL_PALETTES["rune"]
        m.box((0, 0, -0.10), (0.18, 0.18, 1.06), col="#6E4A28", hi="#9E6E40", lo="#3A2412")
        m.tube([(-0.66, 0, 0.16), (-0.34, 0, 0.44), (0.0, 0, 0.48), (0.34, 0, 0.44), (0.66, 0, 0.16)], [0.065, 0.08, 0.09, 0.08, 0.065], sides=6, col=rm, hi=rh, lo=rl)
        m.tube([(-0.64, 0, 0.16), (0.0, 0, -0.08), (0.64, 0, 0.16)], [0.025] * 3, sides=4, col="#E4DEC8", hi="#FFFFFF", lo="#9A927E")
        return m, (24, 24, -36)

    if kind == "diamond_bolts_e":
        for ox, oz in ((-0.16, 0.08), (0.16, -0.08)):
            m.tube([(ox, 0, oz - 0.52), (ox, 0, oz + 0.34)], [0.055, 0.055], sides=6, col="#68727C", hi="#A0ACB8", lo="#343A40")
            m.prism_2d([(ox, oz + 0.62), (ox + 0.14, oz + 0.34), (ox, oz + 0.24), (ox - 0.14, oz + 0.34)], thickness=0.09, col="#CBEFFF", hi="#FFFFFF", lo="#58A8D8", unlit=True)
            m.prism_2d([(ox - 0.14, oz - 0.34), (ox + 0.14, oz - 0.34), (ox + 0.16, oz - 0.56), (ox - 0.16, oz - 0.56)], thickness=0.04, col="#F2EFE6", hi="#FFFFFF", lo="#B4AEA0")
        return m, (18, 16, -42)

    if kind == "bolt_rack":
        m.box((0, 0, -0.10), (0.76, 0.30, 0.64), col="#5E5648", hi="#8C826E", lo="#2E2A22")
        for ox in (-0.24, -0.12, 0.0, 0.12, 0.24):
            m.tube([(ox, 0, 0.20), (ox, 0, 0.44)], [0.045, 0.045], sides=5, col="#868C94", hi="#C0C8D2", lo="#44484E")
            m.prism_2d([(ox, 0.58), (ox + 0.055, 0.42), (ox - 0.055, 0.42)], thickness=0.05, col="#B4BCC6", hi="#FFFFFF", lo="#58606A")
        return m, (26, 20, 0)

    if kind == "ancient_staff":
        # Dark violet-charcoal Zarosian Ancient Staff crowned w/ iconic purple-gold Zaros sigil!
        m.tube([(0, 0, -0.96), (0, 0, 0.48)], [0.065, 0.060], sides=6, col="#362646", hi="#62467E", lo="#181022")
        m.box((0, 0, 0.62), (0.52, 0.10, 0.10), col="#D8A828", hi="#FFF078", lo="#8A620C")
        m.box((0, 0, 0.68), (0.10, 0.10, 0.52), col="#D8A828", hi="#FFF078", lo="#8A620C")
        m.sphere((0, 0, 0.64), (0.18, 0.14, 0.20), col="#9A48EE", hi="#DFB0FF", lo="#4E188C", unlit=True)
        return m, (18, 14, -40)

    if kind == "ibans_staff":
        # Dark blood-crimson Iban's Staff crowned w/ black iron flame-horns & blazing ember orb!
        m.tube([(0, 0, -0.96), (0, 0, 0.48)], [0.068, 0.062], sides=6, col="#6C1A1C", hi="#A63236", lo="#340A0C")
        for s in (-1, 1):
            m.tube([(0, 0, 0.44), (s * 0.26, 0, 0.64), (s * 0.16, 0, 0.94)], [0.065, 0.055, 0.025], sides=5, col="#2A282E", hi="#56525E", lo="#100F12")
        m.sphere((0, 0, 0.66), (0.18, 0.18, 0.20), col="#FF4A14", hi="#FFF266", lo="#A21A04", unlit=True)
        return m, (18, 14, -40)

    if kind == "fire_cape":
        # THE ICONIC OSRS FIRE CAPE — jagged obsidian-and-molten-lava blazing silhouette!
        m.prism_2d([(-0.30, 0.66), (0.30, 0.66), (0.54, -0.54), (0.22, -0.68), (0.0, -0.58), (-0.22, -0.68), (-0.54, -0.54)], thickness=0.10, ridge=0.06, col="#D8380E", hi="#FF721C", lo="#781404", unlit=True)
        # Swirling glowing yellow-gold molten lava veins across the front face!
        m.tube([(-0.22, -0.09, 0.42), (0.14, -0.09, 0.20), (-0.26, -0.09, -0.06), (0.24, -0.09, -0.32), (-0.12, -0.09, -0.52)], [0.09, 0.095, 0.09, 0.085, 0.07], sides=5, col="#FFB81C", hi="#FFF886", lo="#E05C0A", unlit=True)
        # Charred volcanic crust pockets contrasting the magma
        for ox, oz in ((0.20, 0.42), (-0.24, 0.14), (0.24, -0.08), (-0.26, -0.34)):
            m.sphere((ox, -0.10, oz), (0.12, 0.04, 0.10), col="#3E160A", hi="#662410", lo="#1E0804")
        m.box((0, -0.06, 0.62), (0.60, 0.14, 0.14), col="#2A1E1E", hi="#523E3E", lo="#120C0C")
        return m, (24, 16, 0)

    if kind == "obsidian_cape":
        m.prism_2d([(-0.28, 0.64), (0.28, 0.64), (0.52, -0.56), (0.20, -0.66), (0.0, -0.58), (-0.20, -0.66), (-0.52, -0.56)], thickness=0.10, ridge=0.06, col="#26202A", hi="#52465C", lo="#0E0B10")
        m.box((0, -0.06, 0.60), (0.56, 0.14, 0.14), col="#8A241E", hi="#CC4238", lo="#440E0C")
        m.box((0, -0.09, -0.54), (0.86, 0.05, 0.10), col="#6E1E1A", hi="#A8322C", lo="#340B09")
        return m, (24, 16, 0)

    if kind == "amulet_of_fury":
        # Iconic blood-orange beaded Fury chain + faceted black-onyx octagonal pendant w/ fiery bezel!
        pts = [(math.sin(t) * 0.42, 0.0, math.cos(t) * 0.42 + 0.10) for t in [i * (2 * math.pi / 12) for i in range(13)]]
        m.tube(pts, [0.07] * 13, sides=6, col="#D84E1E", hi="#FF9448", lo="#7A2208", cap_start=False, cap_end=False)
        m.lathe([(0.24, -0.08), (0.24, 0.08)], center=(0, -0.04, -0.36), rot=(math.pi * 0.5, 0, 0), sides=8, col="#F29422", hi="#FFE874", lo="#944408")
        m.sphere((0, -0.08, -0.36), (0.16, 0.10, 0.18), col="#1D1922", hi="#4E4658", lo="#060508")
        return m, (16, 16, 0)

    if kind in ("berserker_ring", "archers_ring", "seers_ring"):
        rc = {
            "berserker_ring": ("#5A2624", "#984642", "#2A0E0C", "#E02626", "#FF7878", "#7C0C0C"),
            "archers_ring":   ("#52685A", "#86A690", "#26342C", "#24B848", "#84FF9E", "#0E6422"),
            "seers_ring":     ("#4C5A76", "#8298C0", "#222A3A", "#2C78F2", "#94CCFF", "#103E94"),
        }[kind]
        pts = [(math.cos(2 * math.pi * i / 12) * 0.38, math.sin(2 * math.pi * i / 12) * 0.38, 0.0) for i in range(13)]
        m.tube(pts, [0.11] * 13, sides=6, col=rc[0], hi=rc[1], lo=rc[2], cap_start=False, cap_end=False)
        m.box((0, -0.40, 0.08), (0.30, 0.14, 0.28), col=rc[1], hi="#E0DCD4", lo=rc[2])
        m.sphere((0, -0.44, 0.10), (0.17, 0.16, 0.17), col=rc[3], hi=rc[4], lo=rc[5], unlit=True)
        return m, (20, 44, 0)

    # 3. Blue / Red / Black Dragonhides & Tanned Leathers
    if kind in ("blue_dragonhide", "blue_dragon_leather", "red_dragonhide", "red_dragon_leather", "black_dragonhide", "black_dragon_leather"):
        pal = {
            "blue":  ("#2258A4", "#5496EB", "#102C5C"),
            "red":   ("#9E2226", "#E05256", "#540E10"),
            "black": ("#2C2E36", "#5C6272", "#121318"),
        }[kind.split("_")[0]]
        if kind.endswith("_dragonhide"):
            # Rugged folded raw dragonhide pelt w/ distinctive dorsal scale ridges
            m.prism_2d([(-0.56, -0.34), (0.48, -0.42), (0.58, 0.24), (0.14, 0.48), (-0.42, 0.34), (-0.60, 0.02)], thickness=0.18, col=pal[0], hi=pal[1], lo=pal[2])
            for ox in (-0.22, 0.04, 0.28):
                m.box((ox, -0.10, 0.08), (0.14, 0.10, 0.22), col=pal[2], hi=pal[1], lo=pal[2], rot=(0, 0.3, 0))
            return m, (24, 34, 0)
        # Smooth curved tanned dragon leather hide sheet (organic notched hide silhouette, authentic hue!)
        tan_col = {
            "blue":  ("#2A68C2", "#68AEFF", "#143874"),
            "red":   ("#BA2E32", "#F2666A", "#681416"),
            "black": ("#30333C", "#545A68", "#14161B"),
        }[kind.split("_")[0]]
        m.prism_2d([(-0.52, -0.36), (-0.18, -0.26), (0.18, -0.26), (0.52, -0.36), (0.44, 0.0), (0.54, 0.34), (0.16, 0.26), (-0.16, 0.26), (-0.54, 0.34), (-0.44, 0.0)], thickness=0.11, col=tan_col[0], hi=tan_col[1], lo=tan_col[2])
        return m, (22, 32, 0)

    # 4. Manta Rays (Raw vs Cooked)
    if kind in ("raw_manta_ray", "manta_ray"):
        mc = ("#4C627E", "#84A4C8", "#243244") if kind == "raw_manta_ray" else ("#7A685C", "#B49C8A", "#42362E")
        # Iconic wide diamond-winged Manta Ray w/ twin head horns & long whip tail!
        m.prism_2d([(0.0, 0.42), (0.82, -0.04), (0.14, -0.46), (-0.14, -0.46), (-0.82, -0.04)], thickness=0.12, ridge=0.06, col=mc[0], hi=mc[1], lo=mc[2])
        for s in (-1, 1):
            m.tube([(s * 0.12, 0, 0.34), (s * 0.24, 0, 0.56)], [0.065, 0.03], sides=5, col=mc[0], hi=mc[1], lo=mc[2])
        m.tube([(0.0, 0, -0.40), (0.08, 0, -0.78), (-0.06, 0, -1.04)], [0.055, 0.032, 0.015], sides=5, col=mc[2], hi=mc[0], lo=mc[2])
        return m, (18, 30, -24)

    # 5. Herblore Herbs & Secondaries (Guam, Ranarr, Irit, Kwuarm, Cadantine, Snape Grass, White Berries)
    if kind in ("guam_leaf", "ranarr_weed", "irit_leaf", "kwuarm", "cadantine"):
        hc = {
            "guam_leaf":   ("#46A438", "#84E272", "#22581A"),
            "ranarr_weed": ("#229446", "#64DA84", "#0E5022"),
            "irit_leaf":   ("#5AB44C", "#9CE88A", "#2C6424"),
            "kwuarm":      ("#48882C", "#82C45E", "#224614"),
            "cadantine":   ("#2C8A62", "#68CC9E", "#144A34"),
        }[kind]
        m.tube([(-0.34, 0, -0.56), (-0.06, 0, -0.06), (0.28, 0, 0.54)], [0.055, 0.05, 0.035], sides=5, col=hc[2], hi=hc[0], lo=hc[2])
        # 5 lush fanned herb leaves sprouting along the stem!
        for ox, oz, ang, sc in [(-0.26, -0.14, 0.65, 0.30), (0.18, -0.22, -0.70, 0.30), (-0.16, 0.22, 0.50, 0.34), (0.28, 0.14, -0.55, 0.32), (0.30, 0.56, -0.15, 0.26)]:
            m.sphere((ox, 0, oz), (sc, 0.09, sc * 0.55), col=hc[0], hi=hc[1], lo=hc[2], rot=(0, ang, 0))
        return m, (18, 20, 0)

    if kind == "snape_grass":
        # Lush bundle of tall lime-green Snape Grass blades!
        m.lathe([(0.20, -0.44), (0.16, -0.22)], sides=8, col="#8A7648", hi="#C0A870", lo="#4E4022")
        for ox, tx, h in [(-0.14, -0.44, 0.52), (-0.06, -0.20, 0.66), (0.0, 0.02, 0.72), (0.06, 0.24, 0.64), (0.14, 0.46, 0.50)]:
            m.tube([(ox, 0, -0.34), (tx * 0.6, 0, 0.18), (tx, 0, h)], [0.06, 0.048, 0.015], sides=5, col="#6AC448", hi="#B4FA8E", lo="#326C20")
        return m, (20, 18, 0)

    if kind == "white_berries":
        for ox, oz in ((-0.26, -0.18), (0.26, -0.18), (0.0, 0.24)):
            m.sphere((ox, 0.08, oz), (0.24, 0.08, 0.16), col="#2C7834", hi="#56B45E", lo="#144018")
        for bx, by, bz in ((0.0, -0.06, 0.06), (-0.22, -0.06, -0.04), (0.22, -0.06, -0.04), (-0.11, -0.10, -0.24), (0.11, -0.10, -0.24), (0.0, -0.10, 0.26)):
            m.sphere((bx, by, bz), (0.15, 0.15, 0.15), col="#ECEFF4", hi="#FFFFFF", lo="#A8B0BC")
        return m, (22, 22, 0)

    # 6. Giant Mole Drops, KBD 3-Head Trophy, Warrior Token & Dramen!
    if kind == "mole_claw":
        # Iconic pale curved Giant Mole talon w/ dusty pink knuckle base!
        m.sphere((-0.34, 0, -0.26), (0.24, 0.22, 0.22), col="#B87E78", hi="#E6AEAA", lo="#724844")
        m.tube([(-0.26, 0, -0.22), (0.06, 0, 0.04), (0.42, 0, 0.10), (0.64, 0, -0.14)], [0.18, 0.14, 0.085, 0.02], sides=7, col="#D4C6AE", hi="#FFF6E2", lo="#8A7E68")
        return m, (20, 18, 0)

    if kind == "mole_skin":
        # Folded fuzzy dark-taupe Giant Mole fur pelt
        m.prism_2d([(-0.54, -0.34), (0.46, -0.40), (0.56, 0.26), (-0.10, 0.44), (-0.56, 0.18)], thickness=0.22, col="#7A6C5E", hi="#AD9C8A", lo="#423830")
        m.sphere((0.04, -0.12, 0.02), (0.34, 0.10, 0.24), col="#8E7E6E", hi="#C0AE9C", lo="#52483E")
        return m, (24, 34, 0)

    if kind == "kbd_heads":
        # EPIC 3-HEADED KING BLACK DRAGON TROPHY!!
        for ox, oz, yaw in ((-0.40, -0.02, 0.45), (0.0, 0.16, 0.0), (0.40, -0.02, -0.45)):
            m.tube([(0.0, 0.12, -0.44), (ox, 0.04, oz)], [0.11, 0.13], sides=6, col="#221E24", hi="#4A4452", lo="#0C0A0E")
            m.sphere((ox, -0.04, oz + 0.08), (0.22, 0.24, 0.20), col="#262228", hi="#524A58", lo="#0E0C10")
            m.box((ox, -0.24, oz + 0.02), (0.16, 0.22, 0.12), col="#262228", hi="#524A58", lo="#0E0C10", rot=(0, 0, yaw))
            for s in (-1, 1):
                m.tube([(ox + s * 0.10, 0.02, oz + 0.20), (ox + s * 0.20, 0.12, oz + 0.44)], [0.055, 0.015], sides=4, col="#9A8E80", hi="#DDD2C2", lo="#4C443C")
                m.sphere((ox + s * 0.09, -0.20, oz + 0.10), (0.05, 0.05, 0.05), col="#FF3818", hi="#FFE458", lo="#9A1404", unlit=True)
        return m, (22, 16, 0)

    if kind == "warrior_guild_token":
        m.lathe([(0.48, -0.08), (0.48, 0.08)], rot=(math.pi * 0.5, 0, 0), sides=12, col="#E0AE26", hi="#FFF078", lo="#8E640C")
        m.prism_2d([(0.0, 0.34), (0.09, 0.14), (0.08, -0.18), (-0.08, -0.18), (-0.09, 0.14)], thickness=0.06, center=(0, -0.10, 0), col="#B8C4D0", hi="#FFFFFF", lo="#5E6874")
        m.box((0, -0.10, -0.16), (0.28, 0.06, 0.06), col="#B8C4D0", hi="#FFFFFF", lo="#5E6874")
        return m, (20, 18, 0)

    if kind == "dramen_branch":
        # Crooked pale ivory-silver Dramen Branch w/ tiny silver-mint leaf bud!
        m.tube([(-0.58, 0, -0.34), (-0.12, 0, -0.04), (0.24, 0, 0.16), (0.58, 0, 0.42)], [0.09, 0.085, 0.07, 0.04], sides=6, col="#DCD6C6", hi="#FFFFFF", lo="#8E8878")
        m.tube([(-0.12, 0, -0.04), (-0.34, 0, 0.34)], [0.065, 0.03], sides=5, col="#DCD6C6", hi="#FFFFFF", lo="#8E8878")
        m.sphere((-0.34, 0, 0.38), (0.16, 0.12, 0.14), col="#74CCA4", hi="#C0FFE4", lo="#36785A")
        return m, (20, 16, 0)

    if kind == "dramen_staff":
        # Iconic tall pale silver-ivory Dramen Staff w/ carved fairy spiral crown!
        m.tube([(0, 0, -0.96), (0, 0, 0.88)], [0.072, 0.068], sides=7, col="#E2DCCE", hi="#FFFFFF", lo="#948E7E")
        m.tube([(0, 0, 0.56), (0.14, 0, 0.74), (-0.06, 0, 0.94)], [0.06, 0.052, 0.038], sides=6, col="#E2DCCE", hi="#FFFFFF", lo="#948E7E")
        m.sphere((0.02, 0, 0.78), (0.14, 0.14, 0.14), col="#6EEFFF", hi="#D8FFFF", lo="#2894B4", unlit=True)
        return m, (18, 14, -40)

    # 7. Druidic Ritual Meats (Raw Bear Meat + 4 Sapphire-Enchanted Cauldron of Thunder Meats!)
    if kind in ("raw_bear_meat", "raw_bear_meat_enchanted", "raw_beef_enchanted", "raw_rat_meat_enchanted"):
        if kind == "raw_bear_meat":
            c = ("#A83028", "#DF6058", "#5E1410")
            m.prism_2d([(-0.56, -0.22), (0.48, -0.32), (0.62, 0.18), (0.10, 0.42), (-0.52, 0.28)], thickness=0.26, col=c[0], hi=c[1], lo=c[2])
            m.sphere((-0.14, -0.14, 0.04), (0.16, 0.09, 0.12), col="#F4EFE6", hi="#FFFFFF", lo="#B4AEA0")
            return m, (24, 34, 0)
        # Radiant 3D-shaded sapphire-blue enchanted meats glowing from Cauldron of Thunder!
        c = ("#3478EC", "#9ED6FF", "#163A8C")
        if kind == "raw_bear_meat_enchanted":
            m.prism_2d([(-0.56, -0.22), (0.48, -0.32), (0.62, 0.18), (0.10, 0.42), (-0.52, 0.28)], thickness=0.28, col=c[0], hi=c[1], lo=c[2])
            m.sphere((-0.14, -0.14, 0.05), (0.16, 0.10, 0.12), col="#DCEEFF", hi="#FFFFFF", lo="#7EB8E8")
        elif kind == "raw_beef_enchanted":
            m.prism_2d([(-0.52, -0.18), (0.44, -0.28), (0.58, 0.14), (0.12, 0.36), (-0.48, 0.24)], thickness=0.22, col=c[0], hi=c[1], lo=c[2])
            m.sphere((-0.14, -0.11, 0.04), (0.14, 0.08, 0.10), col="#DCEEFF", hi="#FFFFFF", lo="#7EB8E8")
        else:
            # Compact enchanted rat meat cut
            m.prism_2d([(-0.44, -0.16), (0.38, -0.22), (0.46, 0.14), (0.04, 0.30), (-0.42, 0.20)], thickness=0.18, col="#4A86F2", hi="#AEE0FF", lo="#1C469C")
            m.sphere((-0.08, -0.09, 0.03), (0.11, 0.07, 0.09), col="#DCEEFF", hi="#FFFFFF", lo="#7EB8E8")
        # Tiny bright arcane sparkle star crowning the enchanted meat
        m.sphere((0.30, -0.14, 0.24), (0.08, 0.08, 0.08), col="#D8F8FF", hi="#FFFFFF", lo="#72C8FF", unlit=True)
        return m, (24, 34, 0)

    if kind == "raw_chicken_enchanted":
        c = ("#3C80EE", "#A4D8FF", "#184296")
        m.sphere((0.0, 0.0, 0.0), (0.48, 0.36, 0.34), col=c[0], hi=c[1], lo=c[2])
        for sy in (-0.24, 0.24):
            m.tube([(-0.18, sy, -0.06), (-0.54, sy * 1.1, 0.16)], [0.14, 0.07], sides=6, col=c[0], hi=c[1], lo=c[2])
            m.sphere((-0.58, sy * 1.1, 0.19), (0.07, 0.07, 0.07), col="#E0F4FF", hi="#FFFFFF", lo="#84C0F0")
        m.sphere((0.26, -0.22, 0.24), (0.08, 0.08, 0.08), col="#D8F8FF", hi="#FFFFFF", lo="#72C8FF", unlit=True)
        return m, (32, 26, 0)

    return m, (24, 24, 0)


# ---------------------------------------------------------------------------
# Wave 6 — Ultimate Free Endgame Expansion (+45 Items -> 854/854 Parity!)
# ---------------------------------------------------------------------------
def item_godsword(god: str = None, blade: bool = True, hilt: bool = True):
    """Iconic OSRS Godswords (AGS/BGS/SGS/ZGS), standalone Godsword Blade, and all 4 God Hilts!"""
    m = ItemMesh()
    GOD_PAL = {
        "armadyl":   ("#E4ECF6", "#FFFFFF", "#8E9EB4", "#E6BC36", "#5CC8FF"),
        "bandos":    ("#9E926E", "#D6CAA4", "#544C34", "#548244", "#F2C438"),
        "saradomin": ("#3878E0", "#8CC4FF", "#183C88", "#E8BE30", "#9CEEFF"),
        "zamorak":   ("#A81C22", "#EC4850", "#520A0E", "#343238", "#FF4824"),
    }
    if blade:
        # Colossal notched silver-steel Godsword greatsword blade w/ flared upper edges!
        z_shift = 0.0 if hilt else -0.34
        pts = [
            (0.0, 1.54 + z_shift), (0.14, 1.24 + z_shift), (0.20, 0.96 + z_shift),
            (0.14, 0.80 + z_shift), (0.18, 0.56 + z_shift), (0.14, -0.22 + z_shift),
            (-0.14, -0.22 + z_shift), (-0.18, 0.56 + z_shift), (-0.14, 0.80 + z_shift),
            (-0.20, 0.96 + z_shift), (-0.14, 1.24 + z_shift),
        ]
        m.prism_2d(pts, thickness=0.06, ridge=0.06, col="#C4CCD6", hi="#FFFFFF", lo="#687280")
        if not hilt:
            # Bare forged steel tang at bottom of unattached Godsword Blade
            m.box((0.0, 0.0, -0.44 + z_shift), (0.09, 0.06, 0.44), col="#868E98", hi="#C0C8D4", lo="#444850")
    if hilt and god:
        gm, gh, gl, acc, gem = GOD_PAL[god]
        z0 = -0.24 if blade else 0.14
        # Iconic god-themed ornate crossguard!
        if god == "armadyl":
            for s in (-1, 1):
                m.prism_2d([(0.0, z0 + 0.06), (s * 0.56, z0 + 0.28), (s * 0.44, z0 - 0.08), (0.0, z0 - 0.12)], thickness=0.10, col=gm, hi=gh, lo=gl)
        elif god == "bandos":
            for s in (-1, 1):
                m.tube([(0.0, 0.0, z0), (s * 0.34, 0.0, z0 + 0.04), (s * 0.52, 0.0, z0 + 0.26)], [0.10, 0.085, 0.03], sides=5, col=gm, hi=gh, lo=gl)
        elif god == "saradomin":
            m.box((0.0, 0.0, z0), (0.86, 0.11, 0.14), col=gm, hi=gh, lo=gl)
            for s in (-1, 1):
                m.prism_2d([(s * 0.18, z0 + 0.04), (s * 0.54, z0 + 0.22), (s * 0.46, z0 - 0.08), (s * 0.16, z0 - 0.08)], thickness=0.09, col=acc, hi="#FFF284", lo="#8E640C")
        else:  # zamorak
            for s in (-1, 1):
                m.prism_2d([(0.0, z0 + 0.04), (s * 0.54, z0 - 0.22), (s * 0.48, z0 + 0.18), (0.0, z0 - 0.10)], thickness=0.10, col=gm, hi=gh, lo=gl)
        # Radiant god emblem gem at crossguard heart + wrapped hilt grip + ornate pommel!
        m.sphere((0.0, -0.06, z0), (0.14, 0.11, 0.14), col=gem, hi="#FFFFFF", lo=gl, unlit=True)
        m.tube([(0.0, 0.0, z0 - 0.06), (0.0, 0.0, z0 - 0.62)], [0.075, 0.070], sides=6, col="#3E2A1E", hi="#6A4834", lo="#1C120C")
        m.sphere((0.0, 0.0, z0 - 0.68), (0.13, 0.13, 0.13), col=acc, hi="#FFF080", lo=gl)
    return m, (18, 14, -44 if blade else -36)


def item_wave6_endgame(kind: str):
    """Bespoke 3D icons for Bandos, Dragon Claws, Dark Bow, Slayer, TzHaar Obsidian, Fletching & Herblore!"""
    m = ItemMesh()
    dm, dh, dl, dt = METAL_PALETTES["dragon"]

    # 1. Bandos Armour (Chestplate, Tassets, Boots)
    if kind == "bandos_chestplate":
        # Iconic asymmetrical Bandos Chestplate w/ colossal horned pale-olive right pauldron & leather war straps!
        bm, bh, bl = "#6D6C5B", "#A2A08A", "#38372D"
        m.box((0.0, 0.0, -0.02), (0.74, 0.36, 0.88), col=bm, hi=bh, lo=bl, taper_x=1.08)
        m.sphere((0.46, 0.0, 0.34), (0.30, 0.28, 0.28), col=bm, hi=bh, lo=bl)
        for ox, oz in ((0.44, 0.68), (0.68, 0.48)):
            m.tube([(ox * 0.78, 0, oz - 0.18), (ox, 0, oz)], [0.085, 0.02], sides=5, col="#DDD2BC", hi="#FFFFFF", lo="#8A806C")
        m.box((0.0, -0.20, 0.04), (0.78, 0.07, 0.15), col="#5A3C22", hi="#885E38", lo="#2E1C0E", rot=(0, 0.68, 0))
        m.box((-0.44, 0.0, 0.16), (0.24, 0.26, 0.44), col="#544E3E", hi=bh, lo=bl)
        return m, (24, 18, 0)

    if kind == "bandos_tassets":
        bm, bh, bl = "#6D6C5B", "#A2A08A", "#38372D"
        m.box((0.0, 0.0, 0.40), (0.76, 0.34, 0.22), col="#5C3E22", hi="#8A6038", lo="#2E1C0E")
        m.lathe([(0.54, -0.44), (0.46, 0.02), (0.38, 0.36)], sides=8, col=bm, hi=bh, lo=bl)
        for sx in (-0.28, 0.0, 0.28):
            m.box((sx, -0.42, -0.04), (0.17, 0.08, 0.66), col="#868472", hi="#BCB9A2", lo=bl)
        return m, (26, 18, 0)

    if kind == "bandos_boots":
        bm, bh, bl = "#6D6C5B", "#A2A08A", "#38372D"
        for s in (-1, 1):
            m.box((s * 0.28, 0.04, 0.08), (0.26, 0.26, 0.60), col=bm, hi=bh, lo=bl)
            m.box((s * 0.28, -0.15, -0.18), (0.28, 0.44, 0.22), col=bm, hi=bh, lo=bl)
            m.box((s * 0.28, 0.04, 0.34), (0.30, 0.30, 0.11), col="#8E7442", hi="#C8A866", lo="#4A3A1C")
            m.tube([(s * 0.38, -0.22, -0.18), (s * 0.46, -0.42, -0.12)], [0.06, 0.015], sides=4, col="#DDD2BC", hi="#FFFFFF", lo="#8A806C")
        return m, (30, 18, 0)

    # 2. Dragon Claws, Dark Bow, Dragon Arrows, Rune Boots, Abyssal Tentacle, Whip Vine
    if kind == "dragon_claws":
        # ICONIC twin-gauntlet 3-pronged crimson Dragon Claws!
        for s, ox, oz in ((-1, -0.24, 0.10), (1, 0.24, -0.10)):
            m.box((ox, 0.0, oz - 0.24), (0.38, 0.20, 0.26), col=dm, hi=dh, lo=dl, rot=(0, s * 0.18, 0))
            m.box((ox, 0.0, oz - 0.38), (0.40, 0.22, 0.10), col=dt, hi="#FFF080", lo="#8E640C", rot=(0, s * 0.18, 0))
            for k in (-1, 0, 1):
                bx = ox + k * 0.12
                m.prism_2d([(bx - 0.04, oz - 0.12), (bx + 0.04, oz - 0.12), (bx + 0.08, oz + 0.34), (bx + 0.02, oz + 0.62 - abs(k) * 0.08), (bx - 0.05, oz + 0.26)], thickness=0.05, col=dm, hi=dh, lo=dl)
        return m, (20, 16, -24)

    if kind == "dark_bow":
        # Sleek midnight-obsidian recurve Dark Bow w/ crimson-violet energy tips & dark string!
        pts = [
            (-0.10, 0.0, -1.16), (0.28, 0.0, -0.78), (0.44, 0.0, -0.26),
            (0.38, 0.0, 0.0), (0.44, 0.0, 0.26), (0.28, 0.0, 0.78), (-0.10, 0.0, 1.16),
        ]
        rads = [0.05, 0.075, 0.088, 0.095, 0.088, 0.075, 0.05]
        m.tube(pts, rads, sides=6, col="#2C1A2A", hi="#644064", lo="#100810")
        m.tube([(-0.08, 0.0, -1.12), (-0.08, 0.0, 1.12)], [0.026, 0.026], sides=4, col="#D64A6C", hi="#FFA2B8", lo="#781A32", unlit=True)
        for z in (-1.14, 1.14):
            m.sphere((-0.10, 0.0, z), (0.09, 0.09, 0.09), col="#DC2E48", hi="#FF8AA0", lo="#741020", unlit=True)
        return m, (16, 12, -32)

    if kind == "dragon_arrows":
        for ox, oz in ((-0.15, 0.08), (0.15, -0.08)):
            m.tube([(ox, 0, oz - 0.68), (ox, 0, oz + 0.44)], [0.045, 0.045], sides=5, col="#5C3E22", hi="#8C6238", lo="#2E1C0E")
            m.prism_2d([(ox, oz + 0.76), (ox + 0.14, oz + 0.42), (ox, oz + 0.34), (ox - 0.14, oz + 0.42)], thickness=0.07, col=dm, hi=dh, lo=dl)
            m.prism_2d([(ox - 0.15, oz - 0.42), (ox + 0.15, oz - 0.42), (ox + 0.17, oz - 0.70), (ox - 0.17, oz - 0.70)], thickness=0.04, col="#E6B628", hi="#FFF482", lo="#946A0C")
        return m, (18, 16, -42)

    if kind == "rune_boots":
        rm, rh, rl, _ = METAL_PALETTES["rune"]
        for s in (-1, 1):
            m.box((s * 0.28, 0.04, 0.08), (0.25, 0.25, 0.58), col=rm, hi=rh, lo=rl)
            m.box((s * 0.28, -0.15, -0.18), (0.27, 0.42, 0.21), col=rm, hi=rh, lo=rl)
            m.box((s * 0.28, 0.04, 0.34), (0.29, 0.29, 0.09), col=rh, hi="#BCEEFF", lo=rl)
        return m, (30, 18, 0)

    if kind == "abyssal_tentacle":
        # Iconic bioluminescent deep-violet Kraken-wrapped Abyssal Tentacle Whip!
        pts = [
            (-0.54, 0.0, -0.58), (-0.28, 0.0, -0.34), (-0.06, 0.0, 0.02),
            (0.24, 0.0, 0.36), (0.56, 0.0, 0.42), (0.64, 0.0, 0.12),
            (0.38, 0.0, -0.14), (0.20, 0.0, -0.44), (0.48, 0.0, -0.54),
        ]
        rads = [0.095, 0.09, 0.085, 0.076, 0.065, 0.055, 0.046, 0.036, 0.024]
        m.tube(pts, rads, sides=7, col="#5C2076", hi="#A854D0", lo="#280A38")
        for px, _, pz in pts[1:-1]:
            m.sphere((px, -0.06, pz + 0.05), (0.068, 0.068, 0.068), col="#4CE0EE", hi="#C8FFFF", lo="#167C8E", unlit=True)
        m.tube([(-0.70, 0.0, -0.74), (-0.48, 0.0, -0.52)], [0.095, 0.095], sides=6, col="#221E2A", hi="#4C445C", lo="#0C0A10")
        return m, (16, 14, 0)

    if kind == "whip_vine":
        pts = [
            (-0.46, 0.0, -0.34), (-0.48, 0.0, 0.18), (-0.12, 0.0, 0.48),
            (0.36, 0.0, 0.34), (0.48, 0.0, -0.14), (0.14, 0.0, -0.44), (-0.16, 0.0, -0.14), (0.12, 0.0, 0.14),
        ]
        m.tube(pts, [0.09, 0.085, 0.08, 0.075, 0.07, 0.06, 0.05, 0.035], sides=6, col="#6E2888", hi="#BC6AE0", lo="#321042")
        for px, _, pz in pts[::2]:
            m.sphere((px, -0.06, pz), (0.06, 0.06, 0.06), col="#56E4F0", hi="#D4FFFF", lo="#1A7E8C", unlit=True)
        return m, (18, 22, 0)

    # 3. Slayer & TzHaar Obsidian Gear
    if kind == "slayer_helmet":
        # ICONIC OSRS SLAYER HELMET — dark gunmetal horned skull-visor + glowing turquoise eyes!
        m.lathe([(0.44, -0.40), (0.48, 0.16), (0.36, 0.46), (0.10, 0.58)], sides=8, col="#565E68", hi="#8C96A4", lo="#282C32")
        m.box((0.0, -0.42, -0.14), (0.44, 0.16, 0.34), col="#2C3036", hi="#525864", lo="#121418")
        for s in (-1, 1):
            # Glowing iconic turquoise Slayer visor eyes!
            m.sphere((s * 0.16, -0.45, 0.08), (0.10, 0.07, 0.08), col="#28DCE8", hi="#B4FFFF", lo="#107884", unlit=True)
            # Twin rugged dark iron horns sweeping up from temples!
            m.tube([(s * 0.38, 0.0, 0.18), (s * 0.68, -0.06, 0.44), (s * 0.56, -0.08, 0.72)], [0.10, 0.07, 0.02], sides=5, col="#8E867C", hi="#D0C6B8", lo="#443E38")
        m.box((0.0, -0.44, 0.34), (0.14, 0.12, 0.34), col="#3A3E46", hi="#6C7280", lo="#181A1F")
        return m, (28, 18, 0)

    if kind == "black_mask":
        # Haunted dark-charcoal Cave Horror tribal skull mask w/ glaring pale eyes & curved tusks!
        m.box((0.0, 0.0, 0.02), (0.64, 0.28, 0.86), col="#2B262C", hi="#584E5A", lo="#100E12", taper_x=0.84)
        for s in (-1, 1):
            m.sphere((s * 0.16, -0.16, 0.16), (0.10, 0.06, 0.10), col="#D8E8EE", hi="#FFFFFF", lo="#788890", unlit=True)
            m.tube([(s * 0.22, -0.14, -0.22), (s * 0.44, -0.22, -0.04)], [0.065, 0.018], sides=5, col="#DDD4C0", hi="#FFFFFF", lo="#8A806C")
        return m, (22, 16, 0)

    if kind == "enchanted_gem":
        m.lathe([(0.44, -0.10), (0.44, 0.10)], rot=(math.pi * 0.5, 0, 0), sides=8, col="#B4BCC6", hi="#FFFFFF", lo="#5E6670")
        m.sphere((0.0, -0.05, 0.0), (0.34, 0.18, 0.42), subdiv=1, col="#2CD2E2", hi="#C0FFFF", lo="#107284", unlit=True)
        return m, (20, 18, 0)

    if kind == "slayer_ring":
        pts = [(math.cos(2 * math.pi * i / 12) * 0.38, math.sin(2 * math.pi * i / 12) * 0.38, 0.0) for i in range(13)]
        m.tube(pts, [0.10] * 13, sides=6, col="#363A42", hi="#6A7282", lo="#14161A", cap_start=False, cap_end=False)
        m.sphere((0, -0.40, 0.09), (0.18, 0.17, 0.18), col="#2ED268", hi="#A8FFC0", lo="#127034", unlit=True)
        return m, (20, 44, 0)

    if kind == "broad_arrows":
        for ox, oz in ((-0.15, 0.08), (0.15, -0.08)):
            m.tube([(ox, 0, oz - 0.68), (ox, 0, oz + 0.40)], [0.048, 0.048], sides=5, col="#6C5236", hi="#9A7852", lo="#382818")
            m.box((ox, 0, oz + 0.54), (0.24, 0.09, 0.24), col="#A8B4C0", hi="#EFF6FF", lo="#545E68", rot=(0, 0.785, 0))
            m.prism_2d([(ox - 0.15, oz - 0.42), (ox + 0.15, oz - 0.42), (ox + 0.17, oz - 0.70), (ox - 0.17, oz - 0.70)], thickness=0.04, col="#4A525C", hi="#7E8A98", lo="#22262C")
        return m, (18, 16, -42)

    if kind == "tokkul":
        # Stack of jagged volcanic obsidian-crimson & glowing magma TzHaar Tokkul shards!
        for ox, oy, oz in ((-0.18, 0.06, -0.14), (0.22, -0.04, -0.12), (0.0, 0.0, 0.16)):
            m.prism_2d([(ox - 0.28, oz - 0.18), (ox + 0.24, oz - 0.22), (ox + 0.30, oz + 0.14), (ox - 0.06, oz + 0.26), (ox - 0.30, oz + 0.08)], thickness=0.12, center=(0, oy, 0), col="#341E22", hi="#6C3E46", lo="#140A0C")
            m.sphere((ox, oy - 0.08, oz), (0.10, 0.05, 0.10), col="#FF5218", hi="#FFF066", lo="#A21A04", unlit=True)
        return m, (22, 26, 0)

    if kind == "toktz_ket_xil":
        # Iconic jagged black-obsidian TzHaar Shield w/ blazing crimson magma ridges proud on front face!
        m.prism_2d([(-0.58, 0.54), (0.0, 0.74), (0.58, 0.54), (0.50, -0.34), (0.0, -0.80), (-0.50, -0.34)], thickness=0.14, col="#261A1E", hi="#5C404A", lo="#0E080A")
        for sx, sz in ((-0.62, 0.34), (0.62, 0.34), (-0.56, -0.22), (0.56, -0.22)):
            m.prism_2d([(sx * 0.78, sz + 0.14), (sx * 1.18, sz), (sx * 0.78, sz - 0.14)], thickness=0.08, col="#36242A", hi="#6C4854", lo="#120A0C")
        m.prism_2d([(-0.22, 0.44), (0.22, 0.44), (0.30, 0.0), (0.0, -0.52), (-0.30, 0.0)], thickness=0.08, center=(0, -0.10, 0), col="#E02818", hi="#FF8838", lo="#780C06", unlit=True)
        m.sphere((0.0, -0.14, 0.04), (0.14, 0.08, 0.16), col="#FFB028", hi="#FFF682", lo="#C4380C", unlit=True)
        return m, (24, 16, 0)

    if kind == "tzhaar_ket_om":
        # Colossal jagged volcanic obsidian-ring TzHaar Maul w/ bold blazing crimson magma core!
        m.tube([(0, 0, -0.94), (0, 0, 0.38)], [0.08, 0.075], sides=6, col="#362428", hi="#6C4852", lo="#160E10")
        m.lathe([(0.46, -0.14), (0.52, 0.0), (0.46, 0.14)], center=(0, 0, 0.44), rot=(math.pi * 0.5, 0, 0), sides=8, col="#281A1E", hi="#5C404A", lo="#0E080A")
        for ang in (0.0, math.pi * 0.5, math.pi, -math.pi * 0.5):
            ca, sa = math.cos(ang), math.sin(ang)
            m.tube([(ca * 0.42, 0, 0.44 + sa * 0.42), (ca * 0.68, 0, 0.44 + sa * 0.68)], [0.11, 0.025], sides=4, col="#36242A", hi="#6C4854", lo="#120A0C")
        m.sphere((0, -0.10, 0.44), (0.26, 0.22, 0.26), col="#E63218", hi="#FFA238", lo="#7C1206", unlit=True)
        m.sphere((0, -0.26, 0.44), (0.12, 0.08, 0.12), col="#FFD038", hi="#FFF890", lo="#C4480C", unlit=True)
        return m, (22, 18, -36)

    if kind == "obsidian_platebody":
        m.box((0, 0, 0), (0.76, 0.38, 0.90), col="#2A1D22", hi="#5C424C", lo="#100A0C", taper_x=1.14)
        for s in (-1, 1):
            m.sphere((s * 0.46, 0, 0.34), (0.24, 0.24, 0.24), col="#2A1D22", hi="#5C424C", lo="#100A0C")
            m.tube([(s * 0.46, 0, 0.28), (s * 0.60, 0, -0.12)], [0.16, 0.13], sides=6, col="#2A1D22", hi="#5C424C", lo="#100A0C")
        # Glowing obsidian-crimson magma chest chevron!
        m.prism_2d([(-0.26, 0.24), (0.0, -0.18), (0.26, 0.24), (0.14, 0.24), (0.0, 0.0), (-0.14, 0.24)], thickness=0.06, center=(0, -0.20, 0), col="#DC2818", hi="#FF7838", lo="#780E06", unlit=True)
        return m, (26, 18, 0)

    if kind == "obsidian_platelegs":
        m.box((0, 0, 0.44), (0.72, 0.32, 0.22), col="#DC2818", hi="#FF7838", lo="#780E06")
        for s in (-1, 1):
            m.tube([(s * 0.23, 0, 0.38), (s * 0.25, 0, -0.58)], [0.20, 0.15], sides=6, col="#2A1D22", hi="#5C424C", lo="#100A0C")
            m.box((s * 0.24, -0.17, -0.06), (0.18, 0.10, 0.18), col="#DC2818", hi="#FF7838", lo="#780E06", rot=(0, 0.785, 0))
        return m, (28, 18, 0)

    if kind == "onyx":
        # Glossy faceted jet-black Onyx gemstone w/ crisp violet-silver cut facet shine!
        m.lathe([(0.02, -0.56), (0.38, -0.20), (0.44, 0.08), (0.30, 0.44), (0.02, 0.56)], sides=8, col="#241C28", hi="#6A5878", lo="#0A070C")
        m.sphere((-0.14, -0.24, 0.22), (0.11, 0.08, 0.14), col="#9A88B4", hi="#FFFFFF", lo="#4A3E5C", unlit=True)
        return m, (24, 32, 0)

    # 4. Fletching & Herblore Materials (Flax, Bow String, Lantadyme, Dragon Scale Dust)
    if kind == "flax":
        # Iconic pale periwinkle-blue Flowering Flax stalks!
        for ox, tx, h in [(-0.14, -0.34, 0.46), (0.0, 0.02, 0.62), (0.14, 0.34, 0.48)]:
            m.tube([(ox, 0, -0.56), (tx * 0.5, 0, 0.04), (tx, 0, h)], [0.048, 0.04, 0.03], sides=5, col="#4A8A3C", hi="#7CC868", lo="#244E1C")
            m.sphere((tx, -0.04, h + 0.06), (0.18, 0.12, 0.16), col="#7EA4EE", hi="#D8E8FF", lo="#3E62B0")
            m.sphere((tx, -0.12, h + 0.06), (0.07, 0.05, 0.07), col="#FFF080", hi="#FFFFFF", lo="#C49A18", unlit=True)
        return m, (20, 18, 0)

    if kind == "bow_string":
        # Coiled creamy-ivory spun Bow String loop!
        pts = [(math.cos(2 * math.pi * i / 16) * 0.42, math.sin(2 * math.pi * i / 16) * 0.16, math.sin(2 * math.pi * i / 16) * 0.46) for i in range(17)]
        m.tube(pts, [0.065] * 17, sides=6, col="#EFE8D4", hi="#FFFFFF", lo="#ABA28C", cap_start=False, cap_end=False)
        pts2 = [(math.cos(2 * math.pi * i / 16) * 0.30, -0.08, math.sin(2 * math.pi * i / 16) * 0.34) for i in range(17)]
        m.tube(pts2, [0.055] * 17, sides=6, col="#E2D8C0", hi="#FFFFFF", lo="#9E947E", cap_start=False, cap_end=False)
        return m, (22, 22, 0)

    if kind == "lantadyme":
        # Distinct cool ocean-teal-blue-green Lantadyme herb sprig!
        hc = ("#3284A6", "#7AD2F4", "#16465C")
        m.tube([(-0.34, 0, -0.56), (-0.06, 0, -0.06), (0.28, 0, 0.54)], [0.055, 0.05, 0.035], sides=5, col=hc[2], hi=hc[0], lo=hc[2])
        for ox, oz, ang, sc in [(-0.26, -0.14, 0.65, 0.30), (0.18, -0.22, -0.70, 0.30), (-0.16, 0.22, 0.50, 0.34), (0.28, 0.14, -0.55, 0.32), (0.30, 0.56, -0.15, 0.26)]:
            m.sphere((ox, 0, oz), (sc, 0.09, sc * 0.55), col=hc[0], hi=hc[1], lo=hc[2], rot=(0, ang, 0))
        return m, (18, 20, 0)

    if kind == "dragon_scale_dust":
        # Sparkling sapphire-blue powdered Blue Dragon Scale Dust mound!
        m.lathe([(0.56, -0.22), (0.42, 0.04), (0.18, 0.26), (0.02, 0.32)], sides=10, col="#3680DE", hi="#96CEFF", lo="#164288")
        for sx, sy, sz in ((-0.20, -0.22, 0.04), (0.22, -0.18, 0.02), (0.0, -0.16, 0.22)):
            m.sphere((sx, sy, sz), (0.075, 0.075, 0.075), col="#B8ECFF", hi="#FFFFFF", lo="#4EA4E8", unlit=True)
        return m, (24, 34, 0)

    return m, (24, 24, 0)


def render_bank_note_bg() -> np.ndarray:
    """Authentic 36x32 tilted curled OSRS Bank Note parchment backdrop with 1px black outline!"""
    img = np.zeros((ITEM_H, ITEM_W, 4), dtype=np.uint8)
    # Draw crisp tilted parchment rectangle (slight perspective fold at bottom!)
    for y in range(3, ITEM_H - 3):
        t = (y - 3) / (ITEM_H - 7)
        x_left = int(round(5 - 2.0 * t))
        x_right = int(round(32 - 2.0 * t))
        for x in range(max(2, x_left), min(ITEM_W - 2, x_right)):
            # Bottom curled parchment shadow band
            if y >= ITEM_H - 7:
                c = hex_u8("#B59E70")
            elif y <= 5 or x <= x_left + 1:
                c = hex_u8("#EFE2BE")
            else:
                # Subtle parchment texture & iconic horizontal text squiggles
                c = hex_u8("#DECBA0")
                if y in (8, 12, 16, 20) and x_left + 3 <= x <= x_right - 4 and ((x + y) % 5 != 0):
                    c = hex_u8("#A38E66")
            img[y, x, :3] = c
            img[y, x, 3] = 255
    return add_osrs_outline(img, add_shadow=True)


# ---------------------------------------------------------------------------
# Master Item Router covering ALL 321 shared/items.ts IDs + Coin Stacks + Notes
# ---------------------------------------------------------------------------
def build_all_item_specs():
    specs = []  # list of (item_id, renderer_fn -> 36x32 RGBA)

    def reg(item_id, builder_fn):
        specs.append((item_id, builder_fn))

    # 1. Dynamic Coins & Bank Note BG (authentic progressive coin pile visual scale!)
    reg("coins", lambda: rasterize_item_icon(*item_coins(100), pad=2.4))
    coin_pads = {1: 8.0, 2: 6.0, 3: 5.0, 4: 4.4, 5: 3.8, 25: 3.0, 100: 2.5, 250: 2.3, 1000: 2.0, 10000: 1.8}
    for amt in (1, 2, 3, 4, 5, 25, 100, 250, 1000, 10000):
        reg(f"coins_{amt}", (lambda a, p: lambda: rasterize_item_icon(*item_coins(a), pad=p))(amt, coin_pads[amt]))
    reg("bank_note_bg", render_bank_note_bg)

    # 2. All Tiered Metal Equipment (Bronze, Iron, Steel, Black, Mithril, Adamant, Rune)
    for tier in ("bronze", "iron", "steel", "black", "mithril", "adamant", "rune"):
        reg(f"{tier}_dagger",      (lambda t: lambda: rasterize_item_icon(*item_dagger(t)))(tier))
        reg(f"{tier}_axe",         (lambda t: lambda: rasterize_item_icon(*item_axe(t)))(tier))
        reg(f"{tier}_pickaxe",     (lambda t: lambda: rasterize_item_icon(*item_pickaxe(t)))(tier))
        reg(f"{tier}_mace",        (lambda t: lambda: rasterize_item_icon(*item_mace(t)))(tier))
        reg(f"{tier}_sword",       (lambda t: lambda: rasterize_item_icon(*item_sword(t)))(tier))
        reg(f"{tier}_scimitar",    (lambda t: lambda: rasterize_item_icon(*item_scimitar(t)))(tier))
        reg(f"{tier}_longsword",   (lambda t: lambda: rasterize_item_icon(*item_longsword(t)))(tier))
        reg(f"{tier}_battleaxe",   (lambda t: lambda: rasterize_item_icon(*item_battleaxe(t)))(tier))
        reg(f"{tier}_2h_sword",    (lambda t: lambda: rasterize_item_icon(*item_2h_sword(t)))(tier))
        reg(f"{tier}_arrowtips",   (lambda t: lambda: rasterize_item_icon(*item_arrowtips(t)))(tier))
        reg(f"{tier}_med_helm",    (lambda t: lambda: rasterize_item_icon(*item_med_helm(t)))(tier))
        reg(f"{tier}_full_helm",   (lambda t: lambda: rasterize_item_icon(*item_full_helm(t)))(tier))
        reg(f"{tier}_sq_shield",   (lambda t: lambda: rasterize_item_icon(*item_sq_shield(t)))(tier))
        reg(f"{tier}_kiteshield",  (lambda t: lambda: rasterize_item_icon(*item_kiteshield(t)))(tier))
        reg(f"{tier}_chainbody",   (lambda t: lambda: rasterize_item_icon(*item_chainbody(t)))(tier))
        reg(f"{tier}_platelegs",   (lambda t: lambda: rasterize_item_icon(*item_platelegs(t)))(tier))
        reg(f"{tier}_plateskirt",  (lambda t: lambda: rasterize_item_icon(*item_plateskirt(t)))(tier))
        reg(f"{tier}_platebody",   (lambda t: lambda: rasterize_item_icon(*item_platebody(t)))(tier))

    # 3. Dragon & Special Weapons/Shields
    reg("bronze_spear",        lambda: rasterize_item_icon(*item_spear("bronze")))
    reg("wooden_shield",       lambda: rasterize_item_icon(*item_wooden_shield()))
    reg("anti_dragon_shield",  lambda: rasterize_item_icon(*item_kiteshield("dragon", anti_dragon=True)))
    reg("dragon_dagger",       lambda: rasterize_item_icon(*item_dagger("dragon")))
    reg("dragon_scimitar",     lambda: rasterize_item_icon(*item_scimitar("dragon")))
    reg("dragon_med_helm",     lambda: rasterize_item_icon(*item_med_helm("dragon", horned=True)))

    # 4. Bows & Arrows
    for bow_id, wood, is_l in (
        ("shortbow", "regular", False), ("oak_shortbow", "oak", False), ("willow_shortbow", "willow", False),
        ("maple_shortbow", "maple", False), ("magic_shortbow", "magic", False),
        ("longbow", "regular", True), ("oak_longbow", "oak", True), ("willow_longbow", "willow", True),
    ):
        reg(bow_id, (lambda w, l: lambda: rasterize_item_icon(*item_bow(w, l)))(wood, is_l))
    reg("arrow_shaft",    lambda: rasterize_item_icon(*item_arrow(None, has_head=False, has_feathers=False)))
    reg("headless_arrow", lambda: rasterize_item_icon(*item_arrow(None, has_head=False, has_feathers=True)))
    for tier in ("bronze", "iron", "steel", "mithril", "adamant", "rune"):
        reg(f"{tier}_arrow", (lambda t: lambda: rasterize_item_icon(*item_arrow(t, True, True)))(tier))

    # 5. Elemental Staves
    reg("wooden_staff",   lambda: rasterize_item_icon(*item_staff(None)))
    for el in ("air", "water", "earth", "fire"):
        reg(f"staff_of_{el}", (lambda e: lambda: rasterize_item_icon(*item_staff(e)))(el))

    # 6. Logs, Ores, Bars, Gems
    for log_id, w in (("logs", "regular"), ("oak_logs", "oak"), ("willow_logs", "willow"), ("yew_logs", "yew")):
        reg(log_id, (lambda wk: lambda: rasterize_item_icon(*item_logs(wk)))(w))
    for ore_id in ("rune_essence", "clay", "copper_ore", "tin_ore", "iron_ore", "silver_ore", "coal", "gold_ore", "mithril_ore", "adamantite_ore", "runite_ore"):
        reg(ore_id, (lambda o: lambda: rasterize_item_icon(*item_ore(o)))(ore_id))
    for bar_id, tier in (
        ("bronze_bar", "bronze"), ("iron_bar", "iron"), ("silver_bar", "silver"), ("steel_bar", "steel"),
        ("gold_bar", "gold"), ("mithril_bar", "mithril"), ("adamantite_bar", "adamant"), ("runite_bar", "rune"),
    ):
        reg(bar_id, (lambda t: lambda: rasterize_item_icon(*item_bar(t)))(tier))
    for g in ("sapphire", "emerald", "ruby", "diamond"):
        reg(f"uncut_{g}", (lambda gm: lambda: rasterize_item_icon(*item_gem(gm, False)))(g))
        reg(g,            (lambda gm: lambda: rasterize_item_icon(*item_gem(gm, True)))(g))

    # 7. Runes (all 11!)
    for r_id in ("air_rune", "water_rune", "earth_rune", "fire_rune", "mind_rune", "body_rune", "cosmic_rune", "chaos_rune", "nature_rune", "law_rune", "death_rune"):
        reg(r_id, (lambda r: lambda: rasterize_item_icon(*item_rune(r)))(r_id))

    # 8. Potions (all 8 types x 4 doses + empty vial)
    reg("vial", lambda: rasterize_item_icon(*item_vial()))
    for pk in POTION_COLORS:
        for d in (4, 3, 2, 1):
            reg(f"{pk}_{d}", (lambda k, ds: lambda: rasterize_item_icon(*item_potion(k, ds)))(pk, d))

    # 9. Fish (raw, cooked, burnt)
    for f_id in (
        "raw_shrimps", "shrimps", "burnt_shrimps",
        "raw_anchovies", "anchovies", "burnt_anchovies",
        "raw_sardine", "sardine", "raw_herring", "herring",
        "raw_trout", "trout", "raw_salmon", "salmon",
        "raw_tuna", "tuna", "raw_lobster", "lobster", "burnt_lobster",
        "raw_swordfish", "swordfish", "shark",
    ):
        reg(f_id, (lambda fk: lambda: rasterize_item_icon(*item_fish(fk)))(f_id))

    # 10. Food, Drinks & Farming Ingredients
    for fd in (
        "raw_chicken", "cooked_chicken", "raw_beef", "raw_rat_meat", "cooked_meat", "burnt_meat",
        "bread", "burnt_bread", "bread_dough", "cake", "cake_2_3", "slice_of_cake", "chocolate_slice",
        "beer", "cup_of_tea", "jug_of_wine", "wheat", "egg",
    ):
        reg(fd, (lambda k: lambda: rasterize_item_icon(*item_food_or_drink(k)))(fd))

    # 11. Tools & Containers
    for tl in (
        "tinderbox", "hammer", "chisel", "knife", "needle", "thread", "shears",
        "small_fishing_net", "fishing_rod", "fly_fishing_rod", "lobster_pot", "harpoon",
        "pot", "pot_of_flour", "bucket", "bucket_of_water", "bucket_of_milk", "cake_tin",
    ):
        reg(tl, (lambda k: lambda: rasterize_item_icon(*item_tool_or_container(k)))(tl))

    # 12. Armor/Robes/Jewelry/Capes/Quest/Misc
    for misc in (
        "leather_gloves", "leather_boots", "leather_cowl", "leather_vambraces", "leather_body", "leather_chaps",
        "hardleather_body", "green_dhide_vambs", "green_dhide_chaps", "green_dhide_body",
        "blue_dhide_vambs", "blue_dhide_chaps", "blue_dhide_body",
        "red_dhide_vambs", "red_dhide_chaps", "red_dhide_body",
        "wizard_hat", "wizard_robe_top", "wizard_robe_bottom", "black_wizard_hat", "black_wizard_robe",
        "monks_robe_top", "monks_robe_bottom", "chefs_hat",
        "amulet_of_accuracy", "amulet_of_magic", "amulet_of_strength", "amulet_of_power", "amulet_of_ghostspeak",
        "amulet_of_glory", "amulet_of_defence",
        "gold_ring", "sapphire_ring", "emerald_ring", "ruby_ring", "diamond_ring",
        "ring_of_wealth", "ring_of_recoil", "ring_of_life",
        "red_cape", "blue_cape", "black_cape",
        "bones", "big_bones", "dragon_bones", "ashes", "birds_nest", "bird_nest", "mark_of_grace",
        "feather", "fishing_bait", "silk", "limpwurt_root",
        "wool", "ball_of_wool", "cowhide", "leather", "hard_leather",
        "goblin_mail", "orange_goblin_mail", "blue_goblin_mail",
        "red_dye", "yellow_dye", "orange_dye", "blue_dye",
        "muddy_skull", "air_talisman", "research_package", "research_notes", "garlic", "stake",
    ):
        reg(misc, (lambda k: lambda: rasterize_item_icon(*item_clothing_and_misc(k)))(misc))

    # 13. Stage 4 Trimmed (t)/(g) & God Armor Sets (36 items!)
    for sp_key in ("black_t", "black_g", "adamant_t", "adamant_g", "rune_t", "rune_g"):
        tier, suf = sp_key.split("_")
        reg(f"{tier}_full_helm_{suf}",  (lambda t, s: lambda: rasterize_item_icon(*item_full_helm(t, special=s)))(tier, sp_key))
        reg(f"{tier}_platebody_{suf}",  (lambda t, s: lambda: rasterize_item_icon(*item_platebody(t, special=s)))(tier, sp_key))
        reg(f"{tier}_platelegs_{suf}",  (lambda t, s: lambda: rasterize_item_icon(*item_platelegs(t, special=s)))(tier, sp_key))
        reg(f"{tier}_kiteshield_{suf}", (lambda t, s: lambda: rasterize_item_icon(*item_kiteshield(t, special=s)))(tier, sp_key))
    for god in ("saradomin", "zamorak", "guthix"):
        reg(f"{god}_full_helm",  (lambda g: lambda: rasterize_item_icon(*item_full_helm("rune", special=g)))(god))
        reg(f"{god}_platebody",  (lambda g: lambda: rasterize_item_icon(*item_platebody("rune", special=g)))(god))
        reg(f"{god}_platelegs",  (lambda g: lambda: rasterize_item_icon(*item_platelegs("rune", special=g)))(god))
        reg(f"{god}_kiteshield", (lambda g: lambda: rasterize_item_icon(*item_kiteshield("rune", special=g)))(god))

    # 14. Stage 4 Mystic Robes, Trimmed Monk Robes & Clue Cosmetics (14 items)
    for mc in (
        "mystic_hat", "mystic_robe_top", "mystic_robe_bottom", "mystic_gloves", "mystic_boots",
        "mystic_hat_dark", "mystic_robe_top_dark", "mystic_robe_bottom_dark",
        "monk_robe_top_t", "monk_robe_bottom_t",
        "mole_slippers", "shoulder_parrot", "demon_feet", "sandwich_lady_hat",
    ):
        reg(mc, (lambda k: lambda: rasterize_item_icon(*item_stage4_mystic_and_cosmetics(k)))(mc))

    # 15. Stage 4 Elemental & Combo Battlestaves (6 items)
    for el in ("air", "water", "earth", "fire", "lava", "mud"):
        reg(f"{el}_battlestaff", (lambda e: lambda: rasterize_item_icon(*item_staff(e, battlestaff=True)))(el))

    # 16. Stage 4 Unique Weapons, Boss Drops, Keys, Spade, Clue Scroll & Reward Casket (12 items)
    for wk in (
        "silverlight", "hill_giant_club", "bryophytas_staff", "bryophytas_essence",
        "giant_key", "mossy_key", "spade", "clue_scroll_beginner", "reward_casket_beginner",
        "silverlight_key_prysin", "silverlight_key_rovin", "silverlight_key_traiborn",
    ):
        reg(wk, (lambda k: lambda: rasterize_item_icon(*item_stage4_weapons_and_keys(k)))(wk))

    # 17. Stage 4 Team Capes, God Capes & ALL 23 Skillcapes (29 items)
    for cp in (
        "team_cape_blue", "team_cape_red", "team_cape_green",
        "god_cape_saradomin", "god_cape_zamorak", "god_cape_guthix",
        *SKILLCAPE_PALETTES.keys(),
    ):
        reg(cp, (lambda k: lambda: rasterize_item_icon(*item_stage4_capes(k)))(cp))

    # 18. Stage 4 Pies, Pizzas, Stew, Curry, Produce & Rum (14 items)
    for fd4 in (
        "half_meat_pie", "meat_pie", "half_apple_pie", "apple_pie",
        "half_plain_pizza", "plain_pizza", "half_anchovy_pizza", "anchovy_pizza",
        "stew", "curry", "banana", "karamjan_rum", "cabbage", "onion",
    ):
        reg(fd4, (lambda k: lambda: rasterize_item_icon(*item_stage4_food_and_produce(k)))(fd4))

    # 19. Stage 4 Talismans & All New Quest Items (22 items)
    for tq in (
        "water_talisman", "earth_talisman", "fire_talisman", "body_talisman",
        "red_bead", "yellow_bead", "black_bead", "white_bead",
        "crandor_map_melzar", "crandor_map_thalzar", "crandor_map_lozar", "crandor_map",
        "plank", "steel_nails", "oil_can", "rubber_tube", "pressure_gauge",
        "fish_food", "poisoned_fish_food", "cadava_berries", "cadava_potion", "juliets_message",
    ):
        reg(tq, (lambda k: lambda: rasterize_item_icon(*item_stage4_talismans_and_quests(k)))(tq))

    # 20. Wave 2A — ALL +215 Remaining 100% OSRS F2P Expansion Items (IDs 501..736 -> 712/712 Parity!)
    reg("mind_talisman", lambda: rasterize_item_icon(*item_stage4_talismans_and_quests("mind_talisman")))
    for ti in ("silver_tiara", "air_tiara", "mind_tiara", "water_tiara", "earth_tiara", "fire_tiara", "body_tiara"):
        reg(ti, (lambda k: lambda: rasterize_item_icon(*item_tiara(k)))(ti))
    for tier in ("bronze", "iron", "steel", "black", "mithril", "adamant", "rune"):
        reg(f"{tier}_warhammer", (lambda t: lambda: rasterize_item_icon(*item_warhammer(t)))(tier))
    for tier in ("bronze", "iron", "mithril", "adamant", "rune"):
        reg(f"{tier}_nails", (lambda t: lambda: rasterize_item_icon(*item_nails_tier(t)))(tier))
    reg("maple_longbow", lambda: rasterize_item_icon(*item_bow("maple", True)))
    reg("maple_logs", lambda: rasterize_item_icon(*item_logs("maple")))

    for wg in (
        "steel_studs", "magic_staff", "training_sword", "training_shield", "training_bow", "training_arrows",
        "blurite_ore", "blurite_bar", "blurite_sword",
        "barronite_deposit", "barronite_shards", "barronite_head", "barronite_handle", "barronite_guard", "barronite_mace",
        "rune_scimitar_guthix", "rune_scimitar_saradomin", "rune_scimitar_zamorak", "phoenix_crossbow",
        "fancy_boots", "fighting_boots", "frog_slippers", "bear_feet",
        "right_skull_half", "left_skull_half", "strange_skull",
        "top_of_sceptre", "bottom_of_sceptre", "runed_sceptre", "skull_sceptre", "skull_sceptre_i",
    ):
        reg(wg, (lambda k: lambda: rasterize_item_icon(*item_f2p_weapons_gear(k)))(wg))

    for ku in (
        "brass_key", "dusty_key", "maze_key", "red_key", "orange_key", "yellow_key", "blue_key", "magenta_key", "green_key",
        "weapon_store_key", "bronze_key", "chest_key", "manor_key", "ruby_key", "emerald_key", "sapphire_key", "barrel_key",
        "chronicle", "shield_of_arrav_book", "teleport_card", "explorers_ring_1", "ring_of_forging", "strange_device",
    ):
        reg(ku, (lambda k: lambda: rasterize_item_icon(*item_f2p_keys_and_utility(k)))(ku))

    for fc in (
        "jug", "jug_of_water", "unfermented_wine", "jug_of_bad_wine", "wine_of_zamorak",
        "bowl", "bowl_of_water", "uncooked_stew", "unfired_bowl", "vial_of_water",
        "pie_dish", "unfired_pie_dish", "pie_shell", "pizza_base", "pastry_dough",
        "beer_glass", "empty_cup", "asgarnian_ale", "wizards_mind_bomb", "dwarven_stout",
        "raw_pike", "pike", "burnt_fish", "raw_guppy", "guppy", "raw_cavefish", "cavefish",
        "raw_tetra", "tetra", "raw_catfish", "catfish",
        "redberry_pie", "half_redberry_pie", "uncooked_berry_pie", "uncooked_meat_pie", "uncooked_apple_pie",
        "incomplete_pizza", "uncooked_pizza", "meat_pizza", "half_meat_pizza",
        "uncooked_cake", "chocolate_cake", "chocolate_cake_2_3",
        "redberries", "grapes", "red_spiders_eggs", "cooking_apple", "tomato", "potato", "draynor_cabbage",
        "cheese", "chocolate_bar", "chocolate_dust", "kebab", "spinach_roll", "steak_sandwich",
    ):
        reg(fc, (lambda k: lambda: rasterize_item_icon(*item_f2p_food_containers(k)))(fc))

    for cj in (
        "soft_clay", "limestone", "unfired_pot",
        "tiara_mould", "ring_mould", "necklace_mould", "amulet_mould", "holy_mould", "unholy_mould",
        "gold_necklace", "gold_amulet_u", "gold_amulet",
        "sapphire_necklace", "sapphire_amulet_u", "sapphire_amulet",
        "emerald_necklace", "emerald_amulet_u", "emerald_amulet",
        "ruby_necklace", "ruby_amulet_u", "ruby_amulet",
        "diamond_necklace", "diamond_amulet_u", "diamond_amulet",
        "amulet_of_defence_t",
        "unstrung_symbol", "unblessed_symbol", "holy_symbol", "unstrung_emblem", "unholy_symbol",
    ):
        reg(cj, (lambda k: lambda: rasterize_item_icon(*item_f2p_crafting_jewellery(k)))(cj))

    for orq in (
        "green_dye", "purple_dye", "woad_leaf", "rope", "unicorn_horn", "bear_fur",
        "coif", "studded_body", "studded_chaps", "white_apron", "brown_apron",
        "pink_skirt", "blue_skirt", "black_skirt",
        "zamorak_monk_top", "zamorak_monk_bottom", "shade_robe_top", "shade_robe_bottom",
        "sandwich_lady_top", "sandwich_lady_bottom", "shaman_mask",
        "green_cape", "yellow_cape", "orange_cape", "purple_cape", "jester_cape",
        "elvargs_head", "arrav_shield_left", "arrav_shield_right",
        "arrav_cert_left", "arrav_cert_right", "arrav_certificate", "intel_report", "pirate_message", "treasure_scroll",
        "soft_clay_imprint", "skin_paste", "wig", "blonde_wig", "eye_of_newt", "rats_tail",
        "sword_portrait", "hand_mirror", "killers_knife", "ogre_artefact", "clockwork_doll",
        "corsair_telescope", "ancient_casket", "mysterious_orb", "antique_lamp_300",
        "mind_core", "body_core", "chaos_core",
    ):
        reg(orq, (lambda k: lambda: rasterize_item_icon(*item_f2p_outfits_resources_quests(k)))(orq))

    # 21. Wave 4 — Iconic Free Member Bonus Expansion (+97 items -> 809/809 Parity!)
    # (saradomin_brew_1..4 & super_restore_1..4 already registered above via POTION_COLORS!)
    reg("dragon_longsword",  lambda: rasterize_item_icon(*item_longsword("dragon")))
    reg("dragon_battleaxe",  lambda: rasterize_item_icon(*item_battleaxe("dragon")))
    reg("dragon_2h_sword",   lambda: rasterize_item_icon(*item_2h_sword("dragon")))
    reg("dragon_mace",       lambda: rasterize_item_icon(*item_mace("dragon")))
    reg("dragon_chainbody",  lambda: rasterize_item_icon(*item_chainbody("dragon")))
    reg("dragon_platelegs",  lambda: rasterize_item_icon(*item_platelegs("dragon")))
    reg("dragon_plateskirt", lambda: rasterize_item_icon(*item_plateskirt("dragon")))
    reg("dragon_sq_shield",  lambda: rasterize_item_icon(*item_sq_shield("dragon")))
    reg("dragon_pickaxe",    lambda: rasterize_item_icon(*item_pickaxe("dragon")))
    for tier in ("bronze", "iron", "steel", "black", "mithril", "adamant", "rune", "dragon"):
        reg(f"{tier}_defender", (lambda t: lambda: rasterize_item_icon(*item_defender(t)))(tier))
    for b_id, bro, sl in (
        ("dharoks_helm", "dharok", "head"), ("dharoks_platebody", "dharok", "body"), ("dharoks_platelegs", "dharok", "legs"), ("dharoks_greataxe", "dharok", "weapon"),
        ("ahrims_hood", "ahrim", "head"), ("ahrims_robetop", "ahrim", "body"), ("ahrims_robeskirt", "ahrim", "legs"), ("ahrims_staff", "ahrim", "weapon"),
        ("karils_coif", "karil", "head"), ("karils_leathertop", "karil", "body"), ("karils_leatherskirt", "karil", "legs"), ("karils_crossbow", "karil", "weapon"),
        ("veracs_helm", "verac", "head"), ("veracs_brassard", "verac", "body"), ("veracs_plateskirt", "verac", "legs"), ("veracs_flail", "verac", "weapon"),
        ("guthans_helm", "guthan", "head"), ("guthans_platebody", "guthan", "body"), ("guthans_chainskirt", "guthan", "legs"), ("guthans_warspear", "guthan", "weapon"),
        ("torags_helm", "torag", "head"), ("torags_platebody", "torag", "body"), ("torags_platelegs", "torag", "legs"), ("torags_hammers", "torag", "weapon"),
    ):
        reg(b_id, (lambda br, s: lambda: rasterize_item_icon(*item_barrows_piece(br, s)))(bro, sl))
    for bd in ("black_dhide_vambs", "black_dhide_chaps", "black_dhide_body"):
        reg(bd, (lambda k: lambda: rasterize_item_icon(*item_clothing_and_misc(k)))(bd))
    reg("raw_shark", lambda: rasterize_item_icon(*item_fish("raw_shark")))
    for w4 in (
        "dragon_dagger_p", "dragon_full_helm", "dragon_boots", "draconic_visage", "dragonfire_shield",
        "abyssal_whip", "granite_maul", "rune_crossbow", "diamond_bolts_e", "bolt_rack",
        "ancient_staff", "ibans_staff", "fire_cape", "obsidian_cape", "amulet_of_fury",
        "berserker_ring", "archers_ring", "seers_ring",
        "blue_dragonhide", "blue_dragon_leather", "red_dragonhide", "red_dragon_leather",
        "black_dragonhide", "black_dragon_leather",
        "raw_manta_ray", "manta_ray",
        "guam_leaf", "ranarr_weed", "snape_grass", "irit_leaf", "kwuarm", "cadantine", "white_berries",
        "mole_claw", "mole_skin", "kbd_heads", "warrior_guild_token", "dramen_branch", "dramen_staff",
        "raw_bear_meat", "raw_bear_meat_enchanted", "raw_beef_enchanted", "raw_chicken_enchanted", "raw_rat_meat_enchanted",
    ):
        reg(w4, (lambda k: lambda: rasterize_item_icon(*item_wave4_bonus(k)))(w4))

    # 22. Wave 6 — Ultimate Free Endgame Expansion (+45 items -> 854/854 Parity!)
    for god in ("armadyl", "bandos", "saradomin", "zamorak"):
        reg(f"{god}_godsword", (lambda g: lambda: rasterize_item_icon(*item_godsword(g, True, True)))(god))
        reg(f"{god}_hilt",     (lambda g: lambda: rasterize_item_icon(*item_godsword(g, False, True)))(god))
    reg("godsword_blade", lambda: rasterize_item_icon(*item_godsword(None, True, False)))
    reg("yew_shortbow",   lambda: rasterize_item_icon(*item_bow("yew", False, True)))
    reg("yew_longbow",    lambda: rasterize_item_icon(*item_bow("yew", True, True)))
    reg("magic_longbow",  lambda: rasterize_item_icon(*item_bow("magic", True, True)))
    for ub_id, wood, is_l in (
        ("shortbow_u", "regular", False), ("oak_shortbow_u", "oak", False),
        ("willow_shortbow_u", "willow", False), ("maple_shortbow_u", "maple", False),
        ("yew_shortbow_u", "yew", False), ("magic_shortbow_u", "magic", False),
        ("yew_longbow_u", "yew", True), ("magic_longbow_u", "magic", True),
    ):
        reg(ub_id, (lambda w, l: lambda: rasterize_item_icon(*item_bow(w, l, False)))(wood, is_l))
    reg("magic_logs", lambda: rasterize_item_icon(*item_logs("magic")))
    for w6 in (
        "bandos_chestplate", "bandos_tassets", "bandos_boots",
        "dragon_claws", "dark_bow", "dragon_arrows", "rune_boots", "abyssal_tentacle", "whip_vine",
        "slayer_helmet", "black_mask", "enchanted_gem", "slayer_ring", "broad_arrows",
        "tokkul", "toktz_ket_xil", "tzhaar_ket_om", "obsidian_platebody", "obsidian_platelegs", "onyx",
        "flax", "bow_string", "lantadyme", "dragon_scale_dust",
    ):
        reg(w6, (lambda k: lambda: rasterize_item_icon(*item_wave6_endgame(k)))(w6))

    return specs


# ===========================================================================
# PART 2: RAZOR-SHARP 28x28 PIXEL-ART UI ATLAS (Skills, Prayers, Spells, Tabs, Orbs)
# ===========================================================================

class PixelCanvas:
    """Crisp integer pixel-art canvas (28x28) for authentic 2007 OSRS HUD icons."""

    def __init__(self, size=UI_SIZE):
        self.s = size
        self.img = np.zeros((size, size, 4), dtype=np.uint8)

    def px(self, x: int, y: int, col):
        if 0 <= x < self.s and 0 <= y < self.s:
            rgb = hex_u8(col) if isinstance(col, str) else col
            self.img[y, x, 0] = rgb[0]
            self.img[y, x, 1] = rgb[1]
            self.img[y, x, 2] = rgb[2]
            self.img[y, x, 3] = 255

    def rect(self, x0, y0, x1, y1, col):
        for y in range(int(y0), int(y1) + 1):
            for x in range(int(x0), int(x1) + 1):
                self.px(x, y, col)

    def circle(self, cx, cy, r, col, hollow=False):
        r2 = r * r
        ri2 = max(0, (r - 1.4) ** 2)
        for y in range(int(cy - r - 1), int(cy + r + 2)):
            for x in range(int(cx - r - 1), int(cx + r + 2)):
                d2 = (x - cx) ** 2 + (y - cy) ** 2
                if d2 <= r2 and (not hollow or d2 >= ri2):
                    self.px(x, y, col)

    def ellipse(self, cx, cy, rx, ry, col):
        for y in range(int(cy - ry - 1), int(cy + ry + 2)):
            for x in range(int(cx - rx - 1), int(cx + rx + 2)):
                if ((x - cx) / max(0.5, rx)) ** 2 + ((y - cy) / max(0.5, ry)) ** 2 <= 1.0:
                    self.px(x, y, col)

    def line(self, x0, y0, x1, y1, col, thick=1):
        steps = max(abs(x1 - x0), abs(y1 - y0), 1) * 2
        for i in range(int(steps) + 1):
            t = i / steps
            x = int(round(x0 + (x1 - x0) * t))
            y = int(round(y0 + (y1 - y0) * t))
            if thick <= 1:
                self.px(x, y, col)
            else:
                self.rect(x - thick // 2, y - thick // 2, x + (thick - 1) // 2, y + (thick - 1) // 2, col)

    def poly(self, pts, col):
        ys = [p[1] for p in pts]
        xs = [p[0] for p in pts]
        minx, maxx = max(0, int(min(xs))), min(self.s - 1, int(max(xs)))
        miny, maxy = max(0, int(min(ys))), min(self.s - 1, int(max(ys)))
        n = len(pts)
        for y in range(miny, maxy + 1):
            for x in range(minx, maxx + 1):
                inside = False
                j = n - 1
                for i in range(n):
                    xi, yi = pts[i]
                    xj, yj = pts[j]
                    if ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / ((yj - yi) or 1e-6) + xi):
                        inside = not inside
                    j = i
                if inside:
                    self.px(x, y, col)

    def star(self, cx, cy, r_out, r_in, points, col, rot_deg=-90):
        pts = []
        for i in range(points * 2):
            a = math.radians(rot_deg + i * (180.0 / points))
            r = r_out if i % 2 == 0 else r_in
            pts.append((cx + math.cos(a) * r, cy + math.sin(a) * r))
        self.poly(pts, col)

    def sword(self, x0, y0, x1, y1, blade_c="#D8E2ED", hilt_c="#D9A426"):
        self.line(x0, y0, x1, y1, blade_c, thick=2)
        dx, dy = x1 - x0, y1 - y0
        l = math.hypot(dx, dy) or 1.0
        ux, uy = dx / l, dy / l
        px, py = -uy, ux
        gx, gy = x0 + ux * 5, y0 + uy * 5
        self.line(gx - px * 4, gy - py * 4, gx + px * 4, gy + py * 4, hilt_c, thick=2)
        self.line(x0, y0, gx, gy, "#7A522C", thick=2)

    def shield_shape(self, cx, cy, w, h, col, trim="#D8E2ED"):
        pts = [(cx - w, cy - h), (cx + w, cy - h), (cx + w, cy + 1), (cx, cy + h + 2), (cx - w, cy + 1)]
        self.poly(pts, trim)
        pts_in = [(cx - w + 2, cy - h + 2), (cx + w - 2, cy - h + 2), (cx + w - 2, cy), (cx, cy + h), (cx - w + 2, cy)]
        self.poly(pts_in, col)

    def heart(self, cx, cy, r, col, hi="#FF8888"):
        self.circle(cx - r * 0.48, cy - r * 0.25, r * 0.58, col)
        self.circle(cx + r * 0.48, cy - r * 0.25, r * 0.58, col)
        self.poly([(cx - r * 1.0, cy - r * 0.1), (cx + r * 1.0, cy - r * 0.1), (cx, cy + r * 1.05)], col)
        self.rect(cx - r * 0.55, cy - r * 0.55, cx - r * 0.25, cy - r * 0.25, hi)

    def skull(self, cx, cy, col="#EFECE2"):
        self.circle(cx, cy - 2, 7, col)
        self.rect(cx - 4, cy + 3, cx + 4, cy + 8, col)
        self.rect(cx - 4, cy - 3, cx - 2, cy - 1, "#18181E")
        self.rect(cx + 2, cy - 3, cx + 4, cy - 1, "#18181E")
        self.px(cx, cy + 2, "#18181E")
        for tx in (-2, 0, 2):
            self.px(cx + tx, cy + 7, "#6E6A60")

    def finish(self, outline=True):
        return add_osrs_outline(self.img, add_shadow=True) if outline else self.img


def draw_skill_icon(skill_id: str) -> np.ndarray:
    c = PixelCanvas()
    if skill_id == "attack":
        c.sword(6, 22, 22, 5, "#D8E4F0", "#E8B828")
        c.line(8, 20, 21, 7, "#FFFFFF", 1)
    elif skill_id == "hitpoints":
        c.heart(14, 14, 9.2, "#D62424", "#FF8A8A")
    elif skill_id == "mining":
        c.line(7, 22, 20, 9, "#8A5E34", 2)
        c.line(10, 6, 22, 18, "#6BC2E3", 3)
        c.line(10, 6, 14, 6, "#C4F0FF", 2)
        c.line(22, 18, 22, 14, "#C4F0FF", 2)
    elif skill_id == "strength":
        # Iconic OSRS clenched crimson/tan bicep fist!
        c.circle(11, 17, 6.2, "#D99E76")
        c.circle(17, 13, 5.5, "#C7885E")
        c.rect(14, 6, 21, 12, "#E3AA82")
        c.line(15, 8, 20, 8, "#A66A42", 1)
        c.line(8, 17, 13, 14, "#F2C4A0", 2)
    elif skill_id == "agility":
        # Classic OSRS cyan/blue running sprinter figure!
        c.circle(16, 6, 3.0, "#4CB8F0")
        c.line(15, 9, 13, 16, "#4CB8F0", 2)
        c.line(15, 11, 21, 13, "#8AE0FF", 2)
        c.line(14, 11, 8, 13, "#2E84B8", 2)
        c.line(13, 16, 19, 22, "#4CB8F0", 2)
        c.line(13, 16, 7, 21, "#2E84B8", 2)
    elif skill_id == "smithing":
        # Iconic OSRS blacksmith anvil!
        c.rect(7, 18, 21, 22, "#5E646E")
        c.rect(10, 14, 18, 19, "#474C54")
        c.poly([(5, 9), (22, 9), (23, 13), (18, 15), (9, 15), (7, 12)], "#7A828E")
        c.line(6, 10, 21, 10, "#C4CCD6", 1)
    elif skill_id == "defence":
        c.shield_shape(14, 14, 8, 9, "#3C8CAE", "#C7D8E6")
        c.line(14, 6, 14, 21, "#7CE0FF", 2)
    elif skill_id == "herblore":
        # Iconic lush green Guam herb leaf!
        c.line(14, 22, 14, 11, "#2A6E24", 2)
        c.ellipse(14, 10, 4, 6, "#3BB838")
        c.ellipse(9, 14, 4, 3, "#2E962C")
        c.ellipse(19, 14, 4, 3, "#4AD446")
        c.line(14, 6, 14, 15, "#8BF086", 1)
    elif skill_id == "fishing":
        # Iconic OSRS cyan-blue leaping fish!
        c.ellipse(15, 14, 8, 5, "#4296D6")
        c.poly([(7, 14), (3, 9), (4, 19)], "#2C6FA8")
        c.ellipse(16, 12, 5, 2, "#8CD2FF")
        c.px(19, 13, "#101014")
    elif skill_id == "ranged":
        # Iconic OSRS wooden bow + golden arrow!
        c.line(8, 6, 8, 22, "#E8E2D0", 1)
        c.line(8, 6, 17, 14, "#966434", 2)
        c.line(17, 14, 8, 22, "#966434", 2)
        c.line(5, 14, 22, 14, "#D9A426", 2)
        c.poly([(23, 14), (18, 10), (18, 18)], "#D8E4F0")
    elif skill_id == "thieving":
        # Iconic purple/black bandit highwayman mask!
        c.ellipse(14, 14, 10, 5.5, "#6E2A8A")
        c.ellipse(14, 13, 9, 4.5, "#8C3CB0")
        c.ellipse(10, 14, 2.5, 1.8, "#141018")
        c.ellipse(18, 14, 2.5, 1.8, "#141018")
    elif skill_id == "cooking":
        # Iconic OSRS bubbling cooking cauldron / iron pot!
        c.ellipse(14, 17, 8, 6, "#3C4048")
        c.rect(7, 11, 21, 13, "#5E6470")
        c.ellipse(14, 11, 6, 2, "#E07824")
        c.line(11, 8, 11, 5, "#D8E0E8", 1)
        c.line(16, 8, 16, 5, "#D8E0E8", 1)
    elif skill_id == "prayer":
        # Iconic radiant white-gold 8-point prayer star!
        c.star(14, 14, 10.5, 4.5, 8, "#FFF4A8")
        c.star(14, 14, 7.5, 3.0, 4, "#FFFFFF")
    elif skill_id == "crafting":
        # Iconic crossed chisel & hammer!
        c.line(6, 21, 21, 6, "#9E6E3E", 2)
        c.rect(17, 5, 22, 10, "#B8C4D0")
        c.line(6, 7, 21, 22, "#8A5E34", 2)
        c.line(17, 18, 22, 22, "#D8E4F0", 2)
    elif skill_id == "firemaking":
        # Iconic blazing orange-gold OSRS fire!
        c.poly([(14, 4), (21, 14), (19, 22), (9, 22), (7, 14)], "#E63E12")
        c.poly([(14, 8), (19, 16), (17, 22), (11, 22), (9, 16)], "#FF941A")
        c.poly([(14, 13), (17, 19), (14, 22), (11, 19)], "#FFF466")
    elif skill_id == "magic":
        # Iconic blue wizard hat!
        c.ellipse(14, 20, 10, 3, "#2454B0")
        c.poly([(7, 20), (21, 20), (15, 5), (10, 8)], "#2E6AE0")
        c.line(13, 8, 11, 18, "#6BA8FF", 1)
        c.px(15, 13, "#FFE848")
        c.px(12, 16, "#FFE848")
    elif skill_id == "fletching":
        # Iconic winged white arrow!
        c.line(6, 22, 22, 6, "#A67642", 2)
        c.poly([(23, 5), (17, 6), (22, 11)], "#D8E4F0")
        c.poly([(5, 23), (5, 17), (11, 23)], "#F5F2EB")
        c.line(7, 21, 9, 19, "#D92828", 2)
    elif skill_id == "woodcutting":
        # Iconic lush OSRS tree!
        c.rect(12, 16, 16, 23, "#7A522C")
        c.circle(14, 11, 6.5, "#327A24")
        c.circle(10, 13, 4.5, "#3D8F2C")
        c.circle(18, 13, 4.5, "#28661C")
        c.circle(13, 9, 3.5, "#59B842")
    elif skill_id == "runecrafting":
        # Iconic runestone with glowing cyan rune glyph!
        c.circle(14, 14, 9.5, "#9A9FA6")
        c.circle(14, 13, 8.2, "#C4CAD2")
        c.line(11, 10, 17, 10, "#2490E0", 2)
        c.line(14, 9, 14, 19, "#2490E0", 2)
        c.line(10, 17, 18, 17, "#66CCFF", 2)
    elif skill_id == "slayer":
        # Iconic pierced skull with sword!
        c.skull(14, 14, "#E6E0D0")
        c.line(6, 21, 22, 6, "#C93232", 2)
    elif skill_id == "farming":
        # Iconic OSRS watering can!
        c.rect(10, 12, 20, 21, "#3A8844")
        c.rect(11, 13, 19, 16, "#58B564")
        c.line(10, 18, 5, 11, "#3A8844", 2)
        c.circle(5, 10, 2.2, "#78D984")
        c.line(14, 12, 19, 8, "#286630", 2)
    elif skill_id == "construction":
        # Iconic wooden plank & saw!
        c.poly([(5, 16), (22, 10), (23, 15), (6, 21)], "#B88A52")
        c.line(7, 10, 21, 21, "#C4CCD4", 2)
        c.rect(5, 8, 9, 13, "#7A4A24")
    elif skill_id == "hunter":
        # Iconic brown animal paw print!
        c.ellipse(14, 17, 5, 4.5, "#8C623B")
        for tx, ty in ((8, 11), (12, 8), (16, 8), (20, 11)):
            c.circle(tx, ty, 2.2, "#A6764A")
    return c.finish()


def draw_prayer_icon(prayer_id: str) -> np.ndarray:
    c = PixelCanvas()
    # Defense skins (Thick / Rock / Steel)
    if prayer_id == "thick_skin":
        c.shield_shape(14, 14, 8, 9, "#A6764E", "#E0B286")
    elif prayer_id == "rock_skin":
        c.shield_shape(14, 14, 8, 9, "#7D7B75", "#B8B5AC")
        c.line(10, 12, 16, 17, "#4A4843", 1)
    elif prayer_id == "steel_skin":
        c.shield_shape(14, 14, 8, 9, "#A8B4C2", "#EDF5FC")
        c.line(14, 6, 14, 21, "#FFFFFF", 2)
    # Strength prayers
    elif prayer_id == "burst_of_strength":
        c.circle(11, 17, 5.5, "#D97236")
        c.circle(16, 13, 5.0, "#C45E24")
        c.rect(13, 6, 20, 12, "#F29C5E")
        c.line(14, 8, 19, 8, "#A64B18", 1)
    elif prayer_id == "superhuman_strength":
        c.star(14, 14, 10, 5, 6, "#E8541E")
        c.circle(14, 14, 5, "#FFD24A")
    elif prayer_id == "ultimate_strength":
        c.star(14, 14, 10.5, 5, 8, "#FF3A1A")
        c.circle(14, 14, 5.5, "#FFF466")
    # Attack reflexes
    elif prayer_id == "clarity_of_thought":
        c.sword(7, 21, 21, 7, "#B8D4F0", "#D9A426")
    elif prayer_id == "improved_reflexes":
        c.sword(7, 21, 21, 7, "#7CC4FF", "#F5CE52")
        c.star(19, 9, 4.5, 2, 4, "#FFFFFF")
    elif prayer_id == "incredible_reflexes":
        c.sword(6, 22, 22, 6, "#FFFFFF", "#FFE048")
        c.star(18, 10, 6, 2.5, 4, "#66E8FF")
    # Ranged eyes (Sharp / Hawk)
    elif prayer_id == "sharp_eye":
        c.ellipse(14, 14, 9.5, 5.5, "#F2EFE6")
        c.circle(14, 14, 4, "#2A943E")
        c.circle(14, 14, 1.8, "#101014")
    elif prayer_id == "hawk_eye":
        c.ellipse(14, 14, 10, 6, "#FFF2B8")
        c.circle(14, 14, 4.5, "#E8A81C")
        c.circle(14, 14, 2, "#101014")
        c.line(5, 9, 23, 9, "#C97C18", 2)
    # Magic will / lore
    elif prayer_id == "mystic_will":
        c.ellipse(14, 20, 9, 3, "#2A64C4")
        c.poly([(8, 20), (20, 20), (14, 6)], "#4A8CF5")
        c.px(14, 14, "#FFF066")
    elif prayer_id == "mystic_lore":
        c.ellipse(14, 20, 9, 3, "#5432B8")
        c.poly([(8, 20), (20, 20), (14, 5)], "#865CF5")
        c.star(14, 13, 4.5, 2, 4, "#FFF466")
    # Utility prayers
    elif prayer_id == "rapid_restore":
        c.circle(14, 14, 8.5, "#42A8E0", hollow=True)
        c.poly([(14, 5), (19, 10), (14, 10)], "#7CE0FF")
        c.poly([(14, 23), (9, 18), (14, 18)], "#7CE0FF")
    elif prayer_id == "rapid_heal":
        c.heart(14, 14, 8.5, "#D92828", "#FF9999")
        c.line(14, 9, 14, 17, "#FFFFFF", 2)
        c.line(10, 13, 18, 13, "#FFFFFF", 2)
    elif prayer_id == "protect_item":
        # Golden haloed pouch / ring
        c.circle(14, 14, 8.5, "#FFE048", hollow=True)
        c.ellipse(14, 15, 5.5, 6, "#C48A38")
        c.rect(11, 8, 17, 11, "#E8B828")
    # Iconic 3 Overhead Protection Prayers!
    elif prayer_id == "protect_from_magic":
        c.circle(14, 14, 10.5, "#4EC4FF", hollow=True)
        c.ellipse(14, 19, 7.5, 2.5, "#2658C4")
        c.poly([(9, 19), (19, 19), (14, 6)], "#4A8CFF")
        c.star(14, 13, 3.5, 1.5, 4, "#FFF478")
    elif prayer_id == "protect_from_missiles":
        c.circle(14, 14, 10.5, "#4EC4FF", hollow=True)
        c.line(7, 20, 20, 7, "#D9A426", 2)
        c.poly([(21, 6), (15, 7), (20, 12)], "#FFFFFF")
        c.poly([(6, 21), (6, 16), (11, 21)], "#E03838")
    elif prayer_id == "protect_from_melee":
        c.circle(14, 14, 10.5, "#4EC4FF", hollow=True)
        c.sword(7, 21, 21, 7, "#E8F0F8", "#E8B828")
        c.sword(21, 21, 7, 7, "#C7D4E0", "#E8B828")
    return c.finish()


def draw_spell_icon(spell_id: str) -> np.ndarray:
    c = PixelCanvas()
    # Teleports (iconic blue square badge with bold golden letter H/V/L/F!)
    if spell_id.endswith("_teleport"):
        bg = "#2B6EC4" if spell_id == "home_teleport" else "#2A54A8"
        c.rect(4, 4, 23, 23, "#66B4FF")
        c.rect(6, 6, 21, 21, bg)
        letter = {"home_teleport": "H", "varrock_teleport": "V", "lumbridge_teleport": "L", "falador_teleport": "F"}[spell_id]
        col = "#FFE848"
        if letter == "H":
            c.rect(9, 8, 11, 19, col); c.rect(17, 8, 19, 19, col); c.rect(10, 13, 18, 15, col)
        elif letter == "V":
            c.line(9, 8, 14, 19, col, 2); c.line(19, 8, 14, 19, col, 2)
        elif letter == "L":
            c.rect(10, 8, 12, 19, col); c.rect(10, 17, 19, 19, col)
        elif letter == "F":
            c.rect(10, 8, 12, 19, col); c.rect(10, 8, 19, 10, col); c.rect(10, 13, 17, 15, col)
        return c.finish()

    # Elemental Strike & Bolt projectiles
    elem_cols = {
        "wind":  ("#DCE8F2", "#FFFFFF", "#8AA8C4"),
        "water": ("#2482E6", "#78CCFF", "#10468C"),
        "earth": ("#855E34", "#C49258", "#4D3218"),
        "fire":  ("#EB4414", "#FFE048", "#991A06"),
    }
    for el, (cm, ch, cl) in elem_cols.items():
        if spell_id == f"{el}_strike":
            c.circle(16, 12, 6.5, cm)
            c.circle(17, 11, 3.8, ch)
            c.line(6, 21, 13, 15, cl, 2)
            c.line(8, 22, 15, 16, ch, 1)
            return c.finish()
        if spell_id == f"{el}_bolt":
            # Larger crackling double-ring Bolt orb!
            c.star(15, 13, 9.5, 5.5, 8, cl)
            c.circle(15, 13, 6.2, cm)
            c.circle(16, 12, 3.2, ch)
            c.line(5, 22, 12, 16, ch, 2)
            return c.finish()

    if spell_id == "confuse":
        c.circle(14, 14, 8.5, "#8C3AC4")
        c.circle(14, 14, 5.5, "#D682FF", hollow=True)
        c.circle(14, 14, 2.2, "#FFFFFF")
    elif spell_id == "weaken":
        c.circle(14, 14, 8.5, "#A82C6E")
        c.line(9, 10, 19, 18, "#FFA0D0", 2)
        c.poly([(14, 21), (9, 15), (19, 15)], "#FFE0F0")
    elif spell_id == "bind":
        # Green coiled vine snare!
        c.circle(14, 14, 9, "#2A8C3C", hollow=True)
        c.circle(14, 14, 5.5, "#64D978", hollow=True)
        c.line(7, 14, 21, 14, "#38B04C", 2)
        c.line(14, 7, 14, 21, "#38B04C", 2)
    elif spell_id == "low_alchemy":
        c.circle(14, 15, 7.5, "#C99624")
        c.circle(14, 15, 5, "#FFE052")
        c.star(19, 8, 4, 1.5, 4, "#FFFFFF")
    elif spell_id == "high_alchemy":
        c.star(14, 14, 10.5, 6, 8, "#FFE038")
        c.circle(14, 14, 6.5, "#E0A41C")
        c.circle(14, 14, 4, "#FFF88A")
    elif spell_id == "crumble_undead":
        c.skull(14, 14, "#E8DEC0")
        c.line(7, 7, 21, 21, "#66E8FF", 2)
        c.line(21, 7, 7, 21, "#66E8FF", 2)
    elif spell_id == "superheat_item":
        # Glowing orange heated ingot bar!
        c.poly([(6, 17), (12, 10), (22, 12), (17, 20)], "#FF6814")
        c.poly([(9, 16), (13, 12), (19, 13), (16, 18)], "#FFF066")
        c.star(14, 7, 4, 1.5, 4, "#FFD838")
    return c.finish()


def draw_tab_icon(tab_id: str) -> np.ndarray:
    c = PixelCanvas()
    if tab_id == "combat":
        c.sword(6, 22, 22, 6, "#DCE6F0", "#E0AA24")
        c.sword(22, 22, 6, 6, "#B8C4D0", "#E0AA24")
    elif tab_id == "skills":
        # Classic OSRS 3-bar stats graph (green, yellow, red)!
        c.rect(5, 16, 9, 22, "#38C444")
        c.rect(12, 11, 16, 22, "#F0D028")
        c.rect(19, 6, 23, 22, "#E03228")
        c.rect(4, 22, 24, 23, "#C4B490")
    elif tab_id == "quests":
        # Iconic OSRS blue quest compass/star!
        c.star(14, 14, 10.5, 4.2, 4, "#2D78F0")
        c.star(14, 14, 7.2, 2.8, 4, "#7CC4FF", rot_deg=-45)
        c.circle(14, 14, 2.5, "#FFFFFF")
    elif tab_id == "inventory":
        # Iconic brown adventurer leather backpack!
        c.rect(7, 9, 21, 22, "#8A5A2E")
        c.rect(8, 8, 20, 14, "#A6703E")
        c.line(10, 8, 10, 5, "#6E4420", 2)
        c.line(18, 8, 18, 5, "#6E4420", 2)
        c.line(10, 5, 18, 5, "#6E4420", 2)
        c.rect(12, 13, 16, 16, "#E6B828")
    elif tab_id == "equipment":
        # Armored medieval knight torso!
        c.circle(14, 7, 3.2, "#B8C4D0")
        c.poly([(7, 11), (21, 11), (19, 22), (9, 22)], "#9AA6B4")
        c.line(14, 11, 14, 22, "#DCE6F0", 2)
        c.rect(6, 11, 9, 17, "#7A8694")
        c.rect(19, 11, 22, 17, "#7A8694")
    elif tab_id == "prayer":
        c.star(14, 14, 10.5, 4.0, 8, "#E8F4FF")
        c.star(14, 14, 6.5, 2.5, 4, "#FFFFFF")
    elif tab_id == "magic":
        # Blue arcane spellbook with gold star!
        c.rect(6, 5, 21, 22, "#2454B0")
        c.rect(8, 6, 20, 21, "#3874E0")
        c.rect(6, 5, 8, 22, "#163475")
        c.star(14, 13, 4.5, 2, 4, "#FFE848")
    elif tab_id == "clan":
        # Twin yellow/green smiling clan faces!
        c.circle(10, 12, 5.5, "#F0D028")
        c.px(8, 11, "#181818"); c.px(12, 11, "#181818"); c.line(8, 14, 12, 14, "#181818")
        c.circle(18, 16, 5.5, "#42C448")
        c.px(16, 15, "#181818"); c.px(20, 15, "#181818"); c.line(16, 18, 20, 18, "#181818")
    elif tab_id == "friends":
        # Classic yellow smiling face!
        c.circle(14, 14, 8.5, "#F2D42E")
        c.rect(10, 10, 11, 12, "#181818")
        c.rect(17, 10, 18, 12, "#181818")
        c.line(10, 17, 12, 19, "#181818"); c.line(12, 19, 16, 19, "#181818"); c.line(16, 19, 18, 17, "#181818")
    elif tab_id == "account":
        # Golden account crown / badge
        c.poly([(5, 19), (5, 9), (10, 14), (14, 7), (18, 14), (23, 9), (23, 19)], "#E8B828")
        c.rect(5, 19, 23, 21, "#B88414")
        c.px(14, 14, "#D92828")
    elif tab_id == "logout":
        # Bright red exit door with crisp white arrow!
        c.rect(6, 5, 18, 22, "#B82424")
        c.rect(8, 7, 16, 20, "#D93838")
        c.line(12, 14, 23, 14, "#FFFFFF", 2)
        c.poly([(24, 14), (19, 10), (19, 18)], "#FFFFFF")
    elif tab_id == "settings":
        # Crossed steel wrenches!
        c.line(7, 21, 21, 7, "#B0BAC4", 3)
        c.circle(20, 8, 4, "#D8E2ED", hollow=True)
        c.circle(8, 20, 4, "#D8E2ED", hollow=True)
    elif tab_id == "emotes":
        # Iconic yellow/white joyful jumping emote figure!
        c.circle(14, 6, 3, "#F5E88A")
        c.line(14, 9, 14, 17, "#F5E88A", 2)
        c.line(14, 11, 7, 7, "#F5E88A", 2)
        c.line(14, 11, 21, 7, "#F5E88A", 2)
        c.line(14, 17, 9, 23, "#F5E88A", 2)
        c.line(14, 17, 19, 23, "#F5E88A", 2)
    elif tab_id == "music":
        # Twin connected musical eighth notes!
        c.circle(9, 19, 3.2, "#42D468")
        c.circle(19, 17, 3.2, "#42D468")
        c.rect(11, 7, 12, 19, "#6AF08C")
        c.rect(21, 5, 22, 17, "#6AF08C")
        c.line(11, 7, 22, 5, "#6AF08C", 3)
    return c.finish()


def draw_orb_icon(orb_id: str) -> np.ndarray:
    c = PixelCanvas()
    if orb_id == "orb_hp":
        c.heart(14, 14, 8.8, "#E02828", "#FF9999")
    elif orb_id == "orb_prayer":
        c.star(14, 14, 9.5, 3.8, 8, "#8AEFFF")
        c.star(14, 14, 6.0, 2.2, 4, "#FFFFFF")
    elif orb_id == "orb_run":
        # Classic OSRS curved running boot with speed trails!
        c.poly([(11, 6), (17, 6), (17, 16), (23, 17), (23, 21), (10, 21)], "#E8C838")
        c.rect(12, 7, 16, 15, "#FFE45E")
        c.rect(10, 20, 23, 21, "#9E7A14")
        c.line(4, 10, 9, 10, "#FFF4A0", 1)
        c.line(3, 14, 8, 14, "#FFF4A0", 1)
        c.line(5, 18, 8, 18, "#FFF4A0", 1)
    elif orb_id == "orb_spec":
        c.sword(6, 22, 22, 6, "#66E8FF", "#FFE048")
        c.sword(22, 22, 6, 6, "#FFFFFF", "#FFE048")
    elif orb_id == "orb_xp":
        # Crisp XP badge!
        c.circle(14, 14, 10.5, "#5A5246")
        c.circle(14, 14, 9.0, "#3A332B")
        # X
        c.line(7, 10, 13, 18, "#66E866", 2)
        c.line(13, 10, 7, 18, "#66E866", 2)
        # P
        c.rect(16, 10, 17, 18, "#F2E6C4")
        c.rect(16, 10, 21, 14, "#F2E6C4")
        c.rect(18, 11, 19, 13, "#3A332B")
    elif orb_id == "orb_worldmap":
        # Blue & green Gielinor world globe!
        c.circle(14, 14, 10.5, "#2474C4")
        c.ellipse(11, 11, 4.5, 4, "#3AA644")
        c.ellipse(18, 16, 4, 3.5, "#42B84C")
        c.ellipse(16, 8, 3, 2, "#C9B068")
        c.circle(14, 14, 10.5, "#D9A426", hollow=True)
    elif orb_id == "orb_compass_n":
        # Red North compass needle + crisp N!
        c.circle(14, 14, 10.5, "#C9B992")
        c.circle(14, 14, 10.5, "#7A6A4E", hollow=True)
        c.poly([(14, 4), (18, 14), (10, 14)], "#D92424")
        c.poly([(14, 24), (18, 14), (10, 14)], "#E8E4DA")
        c.circle(14, 14, 2, "#D9A426")
    elif orb_id == "hitsplat_red":
        c.star(14, 14, 11.5, 7.5, 10, "#B81D1D")
        c.circle(14, 14, 7.5, "#CC2424")
    elif orb_id == "hitsplat_blue":
        c.star(14, 14, 11.5, 7.5, 10, "#1D56B8")
        c.circle(14, 14, 7.5, "#286CE0")
    elif orb_id == "hitsplat_green":
        c.star(14, 14, 11.5, 7.5, 10, "#248A24")
        c.circle(14, 14, 7.5, "#32A832")
    return c.finish()


# ===========================================================================
# Main Atlas Packing & Export
# ===========================================================================
def pack_atlas(sprites: list[tuple[str, np.ndarray]], cell_w: int, cell_h: int, cols: int, out_png: str, out_json: str, extra_meta=None):
    n = len(sprites)
    rows = math.ceil(n / cols)
    atlas = np.zeros((rows * cell_h, cols * cell_w, 4), dtype=np.uint8)
    frames = {}
    for idx, (key, img) in enumerate(sprites):
        r, c = divmod(idx, cols)
        x, y = c * cell_w, r * cell_h
        atlas[y:y + cell_h, x:x + cell_w] = img
        frames[key] = {"x": x, "y": y, "w": cell_w, "h": cell_h}

    write_png(out_png, atlas)
    meta = {
        "image": os.path.basename(out_png),
        "width": cols * cell_w,
        "height": rows * cell_h,
        "cellWidth": cell_w,
        "cellHeight": cell_h,
        "count": n,
        "frames": frames,
    }
    if extra_meta:
        meta.update(extra_meta)
    with open(out_json, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)
    print(f"[OK] Packed {n} sprites ({cols * cell_w}x{rows * cell_h}) -> {out_png} + {out_json}")


def main():
    os.makedirs(OUT_DIR, exist_ok=True)

    # --- 1. Render & Pack ALL 3D-to-2D Item Icons ---
    item_specs = build_all_item_specs()
    item_sprites = []
    for item_id, fn in item_specs:
        img = fn()
        # Sanity verify non-empty sprite!
        assert int((img[:, :, 3] > 0).sum()) >= 20, f"Sprite {item_id} rendered nearly blank!"
        item_sprites.append((item_id, img))

    pack_atlas(
        item_sprites,
        ITEM_W,
        ITEM_H,
        cols=20,
        out_png=os.path.join(OUT_DIR, "items_atlas.png"),
        out_json=os.path.join(OUT_DIR, "items_atlas.json"),
        extra_meta={
            "description": "Gielinor 2007 3D-to-2D Orthographic OSRS Item Sprite Atlas (36x32, 1px #000000 outline + drop shadow)",
            "coinStacks": [1, 2, 3, 4, 5, 25, 100, 250, 1000, 10000],
            "bankNoteTemplate": "bank_note_bg",
        },
    )

    # --- 2. Render & Pack ALL UI Pixel-Art Icons (skip when --items-only is passed) ---
    if "--items-only" in sys.argv:
        return
    skill_ids = [
        "attack", "hitpoints", "mining", "strength", "agility", "smithing",
        "defence", "herblore", "fishing", "ranged", "thieving", "cooking",
        "prayer", "crafting", "firemaking", "magic", "fletching", "woodcutting",
        "runecrafting", "slayer", "farming", "construction", "hunter",
    ]
    prayer_ids = [
        "thick_skin", "burst_of_strength", "clarity_of_thought", "sharp_eye", "mystic_will",
        "rock_skin", "superhuman_strength", "improved_reflexes", "rapid_restore", "rapid_heal",
        "protect_item", "hawk_eye", "mystic_lore", "steel_skin", "ultimate_strength",
        "incredible_reflexes", "protect_from_magic", "protect_from_missiles", "protect_from_melee",
    ]
    spell_ids = [
        "home_teleport", "wind_strike", "confuse", "water_strike", "earth_strike",
        "weaken", "fire_strike", "wind_bolt", "bind", "low_alchemy",
        "water_bolt", "varrock_teleport", "earth_bolt", "lumbridge_teleport", "fire_bolt",
        "falador_teleport", "crumble_undead", "superheat_item", "high_alchemy",
    ]
    tab_ids = [
        "combat", "skills", "quests", "inventory", "equipment", "prayer", "magic",
        "clan", "friends", "account", "logout", "settings", "emotes", "music",
    ]
    orb_ids = [
        "orb_hp", "orb_prayer", "orb_run", "orb_spec", "orb_xp", "orb_worldmap", "orb_compass_n",
        "hitsplat_red", "hitsplat_blue", "hitsplat_green",
    ]

    ui_sprites = []
    for s in skill_ids:
        ui_sprites.append((f"skill_{s}", draw_skill_icon(s)))
    for p in prayer_ids:
        ui_sprites.append((f"prayer_{p}", draw_prayer_icon(p)))
    for sp in spell_ids:
        ui_sprites.append((f"spell_{sp}", draw_spell_icon(sp)))
    for t in tab_ids:
        ui_sprites.append((f"tab_{t}", draw_tab_icon(t)))
    for o in orb_ids:
        ui_sprites.append((o, draw_orb_icon(o)))

    pack_atlas(
        ui_sprites,
        UI_SIZE,
        UI_SIZE,
        cols=10,
        out_png=os.path.join(OUT_DIR, "ui_atlas.png"),
        out_json=os.path.join(OUT_DIR, "ui_atlas.json"),
        extra_meta={
            "description": "Gielinor 2007 Crisp 28x28 Pixel-Art OSRS UI Atlas (23 Skills, 19 Prayers, 19 Spells, 14 Stone Tabs, 7 Orbs + 3 Hitsplats)",
            "categories": {
                "skills": [f"skill_{s}" for s in skill_ids],
                "prayers": [f"prayer_{p}" for p in prayer_ids],
                "spells": [f"spell_{sp}" for sp in spell_ids],
                "tabs": [f"tab_{t}" for t in tab_ids],
                "orbs": orb_ids,
            },
        },
    )


if __name__ == "__main__":
    main()
