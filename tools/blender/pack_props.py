#!/usr/bin/env python3
"""
Gielinor 2007 — HDOS (2008-2010 RS HD) Interior & Town Prop Pack .glb Builder (24 Models)
=========================================================================================
Run with:
  blender --background --python tools/blender/pack_props.py

STRICT OWNERSHIP:
  - tools/blender/pack_props.py
  - public/assets/models/world/manifest_props.json
  - 24 unique interior & town prop .glb files inside public/assets/models/world/

HDOS Visual Pipeline (Blender 4.5.9 LTS verified):
  - Smooth shading + 38 deg EDGE_SPLIT auto-smooth for sculpted organic/curved silhouettes
    and crisp chamfered medieval timber/stone edges.
  - Multi-slot HDOS PBR materials preserving BYTE_COLOR CORNER .color_srgb vertex colors:
      * wood         (Roughness 0.80, Metallic 0.00)  - oak, pine, leather, cloth, burlap, rope
      * stone        (Roughness 0.86, Metallic 0.00)  - weathered granite, clay, terracotta brick
      * foliage      (Roughness 0.88, Metallic 0.00)  - straw, hay, skep coils, moss
      * iron         (Roughness 0.30, Metallic 0.76)  - wrought iron, cauldron, anchor, pewter
      * steel        (Roughness 0.22, Metallic 0.86)  - gleaming plate armor, swords, spears
      * gold         (Roughness 0.24, Metallic 0.84)  - brass handles, taps, pendulum, rivets, trim
      * polished     (Roughness 0.34, Metallic 0.05)  - wet clay/fish, bananas, ceramic, glass, foam
      * emit_fire    (Roughness 0.45, Metallic 0.00, Emit warm orange-red)
      * emit_gold    (Roughness 0.40, Metallic 0.00, Emit candle flame gold)
      * emit_cyan    (Roughness 0.35, Metallic 0.00, Emit arcane orb cyan)
      * emit_emerald (Roughness 0.30, Metallic 0.00, Emit Aggie's bubbling emerald brew)
  - Strict ground pivot at glTF y=0 (Blender z=0), front facing glTF +Z (Blender -Y).
"""

import bpy
import bmesh
from mathutils import Vector, Matrix, Euler
import math
import os
import json
import struct
import random

# ---------------------------------------------------------------------------
# Paths & Constants
# ---------------------------------------------------------------------------
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_DIR = os.path.join(PROJECT_ROOT, "public", "assets", "models", "world")
MANIFEST_PATH = os.path.join(OUT_DIR, "manifest_props.json")

# Warm HDOS golden sunlight direction in Blender Z-up space
SUN_DIR = Vector((-0.46, -0.40, 0.79)).normalized()


# ---------------------------------------------------------------------------
# Color Utilities (sRGB hex <-> float tuples)
# ---------------------------------------------------------------------------
def hex_rgb(h: str):
    h = h.lstrip("#")
    return (int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0)


def clamp01(x: float) -> float:
    return 0.0 if x < 0.0 else (1.0 if x > 1.0 else x)


def scale_rgb(rgb, factor: float):
    return (clamp01(rgb[0] * factor), clamp01(rgb[1] * factor), clamp01(rgb[2] * factor))


def lerp_rgb(a, b, t: float):
    t = clamp01(t)
    return (
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
    )


def det_hash(x: float, y: float, z: float, seed: int = 0) -> float:
    v = math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + seed * 19.19) * 43758.5453
    return (v - math.floor(v)) * 2.0 - 1.0


# ---------------------------------------------------------------------------
# HDOS Multi-Slot PBR Material Library (Blender 4.5.9 LTS Verified)
# ---------------------------------------------------------------------------
HDOS_MAT_SPECS = {
    # key: (mat_name, roughness, metallic, specular_ior, emit_linear_rgb_or_None, emit_strength)
    "wood":         ("HDOS_Wood",          0.80, 0.00, 0.35, None,               0.0),
    "stone":        ("HDOS_Stone",         0.86, 0.00, 0.30, None,               0.0),
    "foliage":      ("HDOS_Foliage",       0.88, 0.00, 0.18, None,               0.0),
    "iron":         ("HDOS_Metal_Iron",    0.30, 0.76, 0.55, None,               0.0),
    "steel":        ("HDOS_Metal_Steel",   0.22, 0.86, 0.62, None,               0.0),
    "gold":         ("HDOS_Metal_Gold",    0.24, 0.84, 0.60, None,               0.0),
    "polished":     ("HDOS_Polished",      0.34, 0.05, 0.58, None,               0.0),
    "emit_fire":    ("HDOS_Emit_Fire",     0.45, 0.00, 0.20, (1.00, 0.24, 0.02), 1.45),
    "emit_gold":    ("HDOS_Emit_Gold",     0.40, 0.00, 0.25, (1.00, 0.72, 0.06), 1.30),
    "emit_cyan":    ("HDOS_Emit_Cyan",     0.35, 0.00, 0.30, (0.04, 0.62, 1.00), 1.35),
    "emit_emerald": ("HDOS_Emit_Emerald",  0.30, 0.00, 0.35, (0.03, 0.84, 0.14), 1.45),
}


def create_hdos_material(mat_key: str):
    name, rough, metal, spec, emit_rgb, emit_str = HDOS_MAT_SPECS[mat_key]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    vcol = nt.nodes.new("ShaderNodeVertexColor")
    vcol.layer_name = "Color"
    nt.links.new(vcol.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    bsdf.inputs["Specular IOR Level"].default_value = spec
    if emit_rgb is not None and emit_str > 0.0:
        bsdf.inputs["Emission Color"].default_value = (emit_rgb[0], emit_rgb[1], emit_rgb[2], 1.0)
        bsdf.inputs["Emission Strength"].default_value = emit_str
    return mat


# ---------------------------------------------------------------------------
# HDOS Sculpted Low-Poly Mesh Builder
# ---------------------------------------------------------------------------
class PartSpec:
    __slots__ = ("bm", "col_mid", "col_hi", "col_lo", "mat_key", "smooth", "jitter", "ao_z", "unlit")

    def __init__(self, bm, col_mid, col_hi=None, col_lo=None, mat_key="wood", smooth=True, jitter=0.030, ao_z=0.14, unlit=False):
        self.bm = bm
        self.col_mid = col_mid if isinstance(col_mid, tuple) else hex_rgb(col_mid)
        self.col_hi = (col_hi if isinstance(col_hi, tuple) else hex_rgb(col_hi)) if col_hi is not None else scale_rgb(self.col_mid, 1.20)
        self.col_lo = (col_lo if isinstance(col_lo, tuple) else hex_rgb(col_lo)) if col_lo is not None else scale_rgb(self.col_mid, 0.70)
        self.mat_key = mat_key
        self.smooth = smooth
        self.jitter = jitter
        self.ao_z = ao_z
        self.unlit = unlit


class PropBuilder:
    """HDOS multi-material smooth-shaded sculpted prop builder with 38-deg auto-smooth & exact ground pivot."""

    def __init__(self, name: str, default_mat: str = "wood", split_angle_deg: float = 38.0, snap_to_ground: bool = True):
        self.name = name
        self.default_mat = default_mat
        self.split_angle_deg = split_angle_deg
        self.snap_to_ground = snap_to_ground
        self.parts: list[PartSpec] = []

    def _finish_bm(self, bm, col_mid, col_hi=None, col_lo=None, mat=None, smooth=True, jitter=0.030, ao_z=0.14, unlit=False):
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mk = mat or self.default_mat
        self.parts.append(PartSpec(bm, col_mid, col_hi, col_lo, mk, smooth, jitter, ao_z, unlit))
        return bm

    # --- Primitive: Beveled / Tapered Architectural Box ---
    def add_box(
        self,
        center=(0, 0, 0),
        size=(1, 1, 1),
        col="#7E5834",
        col_hi=None,
        col_lo=None,
        rot=(0, 0, 0),
        bevel=0.0,
        taper_x=1.0,
        taper_y=1.0,
        mat=None,
        smooth=True,
        jitter=0.026,
        ao_z=0.12,
        unlit=False,
    ):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        sx, sy, sz = size
        for v in bm.verts:
            top_f = 1.0 if v.co.z > 0 else 0.0
            v.co.x *= sx * (taper_x if top_f > 0.5 else 1.0)
            v.co.y *= sy * (taper_y if top_f > 0.5 else 1.0)
            v.co.z *= sz
        if bevel > 0.0:
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=1, affect="EDGES", clamp_overlap=True)
        mat4 = Matrix.Translation(Vector(center)) @ Euler(rot, "XYZ").to_matrix().to_4x4()
        bmesh.ops.transform(bm, matrix=mat4, verts=bm.verts)
        return self._finish_bm(bm, col, col_hi, col_lo, mat=mat, smooth=smooth, jitter=jitter, ao_z=ao_z, unlit=unlit)

    # --- Primitive: Sculpted Tube / Rope / Pole / Limb / Banana / Arm ---
    def add_tube(
        self,
        points,
        radii,
        sides=8,
        col="#6E4E2E",
        col_hi=None,
        col_lo=None,
        twist=0.0,
        noise=0.0,
        seed=1,
        cap_start=True,
        cap_end=True,
        mat=None,
        smooth=True,
        jitter=0.030,
        ao_z=0.14,
        flute_amp=0.0,
        flute_freq=4,
        unlit=False,
        closed_loop=False,
    ):
        bm = bmesh.new()
        pts = [Vector(p) for p in points]
        n_pts = len(pts)
        rings = []
        prev_up = Vector((1, 0, 0))
        for i in range(n_pts):
            if closed_loop:
                tangent = (pts[(i + 1) % n_pts] - pts[(i - 1) % n_pts]).normalized()
            elif i == 0:
                tangent = (pts[1] - pts[0]).normalized()
            elif i == n_pts - 1:
                tangent = (pts[-1] - pts[-2]).normalized()
            else:
                tangent = (pts[i + 1] - pts[i - 1]).normalized()
            if tangent.length < 1e-6:
                tangent = Vector((0, 0, 1))
            ref = prev_up if i > 0 else (Vector((1, 0, 0)) if abs(tangent.x) < 0.85 else Vector((0, 1, 0)))
            side_u = tangent.cross(ref)
            if side_u.length < 1e-5:
                side_u = tangent.cross(Vector((0, 1, 0)) if abs(tangent.y) < 0.85 else Vector((0, 0, 1)))
            side_u.normalize()
            side_v = side_u.cross(tangent).normalized()
            prev_up = side_v

            r = radii[i] if isinstance(radii, (list, tuple)) else radii
            ring_verts = []
            ang_off = twist * (i / max(1, n_pts - 1))
            for s in range(sides):
                a = (2.0 * math.pi * s) / sides + ang_off
                rad = r
                if flute_amp > 0.0:
                    rad *= 1.0 + flute_amp * math.sin(a * flute_freq)
                if noise > 0.0 and (closed_loop or 0 < i < n_pts - 1):
                    rad *= 1.0 + noise * det_hash(pts[i].x + s, pts[i].y, pts[i].z, seed)
                pos = pts[i] + (side_u * math.cos(a) + side_v * math.sin(a)) * rad
                ring_verts.append(bm.verts.new(pos))
            rings.append(ring_verts)

        seg_count = n_pts if closed_loop else (n_pts - 1)
        for i in range(seg_count):
            r0 = rings[i]
            r1 = rings[(i + 1) % n_pts]
            for s in range(sides):
                sn = (s + 1) % sides
                bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
        if not closed_loop:
            if cap_start and len(rings[0]) >= 3:
                bm.faces.new(list(reversed(rings[0])))
            if cap_end and len(rings[-1]) >= 3:
                end_r = radii[-1] if isinstance(radii, (list, tuple)) else radii
                if end_r > 0.002:
                    bm.faces.new(rings[-1])
                else:
                    tip = bm.verts.new(pts[-1])
                    for s in range(sides):
                        sn = (s + 1) % sides
                        bm.faces.new((rings[-1][s], rings[-1][sn], tip))
        return self._finish_bm(bm, col, col_hi, col_lo, mat=mat, smooth=smooth, jitter=jitter, ao_z=ao_z, unlit=unlit)

    # --- Primitive: Revolved Lathe Profile ---
    def add_lathe(
        self,
        profile_rz,
        center=(0, 0, 0),
        sides=12,
        col="#82807A",
        col_hi=None,
        col_lo=None,
        rot=(0, 0, 0),
        cap_bottom=True,
        cap_top=True,
        mat=None,
        smooth=True,
        jitter=0.024,
        ao_z=0.14,
        phase=0.0,
        unlit=False,
        scale_xy=(1.0, 1.0),
    ):
        bm = bmesh.new()
        rings = []
        sx, sy = scale_xy
        for r, z in profile_rz:
            ring = []
            for s in range(sides):
                a = (2.0 * math.pi * s) / sides + phase
                ring.append(bm.verts.new((math.cos(a) * r * sx, math.sin(a) * r * sy, z)))
            rings.append(ring)
        for i in range(len(rings) - 1):
            r0, r1 = rings[i], rings[i + 1]
            for s in range(sides):
                sn = (s + 1) % sides
                bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
        if cap_bottom and profile_rz[0][0] > 1e-4:
            bm.faces.new(list(reversed(rings[0])))
        if cap_top and profile_rz[-1][0] > 1e-4:
            bm.faces.new(rings[-1])
        mat4 = Matrix.Translation(Vector(center)) @ Euler(rot, "XYZ").to_matrix().to_4x4()
        bmesh.ops.transform(bm, matrix=mat4, verts=bm.verts)
        return self._finish_bm(bm, col, col_hi, col_lo, mat=mat, smooth=smooth, jitter=jitter, ao_z=ao_z, unlit=unlit)

    # --- Primitive: Sculpted Organic Sphere / Pillow / Bread / Bubble / Rock ---
    def add_blob(
        self,
        center=(0, 0, 0),
        rx=0.25,
        ry=0.25,
        rz=0.25,
        subdiv=2,
        seed=11,
        col="#82807A",
        col_hi=None,
        col_lo=None,
        disp=0.08,
        flat_bottom=False,
        rot=(0, 0, 0),
        mat=None,
        smooth=True,
        jitter=0.030,
        ao_z=0.14,
        unlit=False,
    ):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
        for v in bm.verts:
            p = v.co.copy()
            h = det_hash(p.x * 2.7, p.y * 2.5, p.z * 3.1, seed) if disp > 0.0 else 0.0
            s = 1.0 + disp * h
            x = p.x * rx * s
            y = p.y * ry * s
            z = p.z * rz * s
            if flat_bottom and z < -rz * 0.28:
                z = -rz * 0.30 + (z + rz * 0.28) * 0.10
            v.co = Vector((x, y, z))
        mat4 = Matrix.Translation(Vector(center)) @ Euler(rot, "XYZ").to_matrix().to_4x4()
        bmesh.ops.transform(bm, matrix=mat4, verts=bm.verts)
        if flat_bottom:
            min_z = min(v.co.z for v in bm.verts)
            dz = center[2] - min_z
            for v in bm.verts:
                v.co.z += dz
        return self._finish_bm(bm, col, col_hi, col_lo, mat=mat, smooth=smooth, jitter=jitter, ao_z=ao_z, unlit=unlit)

    # --- Primitive: Extruded 2D Polygon (for Shield, Wings, Plumes, Scrolls, Pediments) ---
    def add_extrude_2d(
        self,
        pts_2d,
        depth=0.06,
        plane="XZ",
        center=(0, 0, 0),
        rot=(0, 0, 0),
        col="#7E5834",
        col_hi=None,
        col_lo=None,
        mat=None,
        smooth=False,
        jitter=0.022,
        ao_z=0.10,
        unlit=False,
    ):
        bm = bmesh.new()
        hd = depth * 0.5
        if plane == "XZ":
            f_verts = [bm.verts.new((u, -hd, v)) for u, v in pts_2d]
            b_verts = [bm.verts.new((u, hd, v)) for u, v in pts_2d]
        elif plane == "XY":
            f_verts = [bm.verts.new((u, v, -hd)) for u, v in pts_2d]
            b_verts = [bm.verts.new((u, v, hd)) for u, v in pts_2d]
        else:  # YZ
            f_verts = [bm.verts.new((-hd, u, v)) for u, v in pts_2d]
            b_verts = [bm.verts.new((hd, u, v)) for u, v in pts_2d]
        bm.faces.new(f_verts)
        bm.faces.new(list(reversed(b_verts)))
        n = len(pts_2d)
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((f_verts[i], b_verts[i], b_verts[j], f_verts[j]))
        mat4 = Matrix.Translation(Vector(center)) @ Euler(rot, "XYZ").to_matrix().to_4x4()
        bmesh.ops.transform(bm, matrix=mat4, verts=bm.verts)
        return self._finish_bm(bm, col, col_hi, col_lo, mat=mat, smooth=smooth, jitter=jitter, ao_z=ao_z, unlit=unlit)

    # --- Primitive: Medieval Arch (Round or Gothic Pointed) ---
    def add_arch(
        self,
        center=(0, 0, 0),
        span=0.6,
        arch_height=0.45,
        depth=0.14,
        thickness=0.08,
        segs=10,
        pointed=False,
        col="#828078",
        col_hi=None,
        col_lo=None,
        rot=(0, 0, 0),
        mat="stone",
    ):
        bm = bmesh.new()
        half_s = span * 0.5
        rings = []
        for i in range(segs + 1):
            t = i / segs
            a = math.pi * (1.0 - t)
            x = math.cos(a) * half_s
            if pointed:
                z = arch_height * (1.0 - abs(2.0 * t - 1.0) ** 1.55)
                nx = -0.65 if t < 0.5 else (0.65 if t > 0.5 else 0.0)
                nz = 0.76 if t != 0.5 else 1.0
            else:
                z = math.sin(a) * arch_height
                nx = math.cos(a)
                nz = max(0.15, math.sin(a))
            nlen = math.hypot(nx, nz) or 1.0
            nx /= nlen
            nz /= nlen
            ox, oz = x + nx * thickness, z + nz * thickness
            hy = depth * 0.5
            rings.append((
                bm.verts.new((x, -hy, z)),
                bm.verts.new((ox, -hy, oz)),
                bm.verts.new((ox, hy, oz)),
                bm.verts.new((x, hy, z)),
            ))
        for i in range(segs):
            a, r1 = rings[i], rings[i + 1]
            for k in range(4):
                kn = (k + 1) % 4
                bm.faces.new((a[k], a[kn], r1[kn], r1[k]))
        bm.faces.new((rings[0][3], rings[0][2], rings[0][1], rings[0][0]))
        bm.faces.new((rings[-1][0], rings[-1][1], rings[-1][2], rings[-1][3]))
        mat4 = Matrix.Translation(Vector(center)) @ Euler(rot, "XYZ").to_matrix().to_4x4()
        bmesh.ops.transform(bm, matrix=mat4, verts=bm.verts)
        return self._finish_bm(bm, col, col_hi, col_lo, mat=mat, smooth=True, jitter=0.025, ao_z=0.10)

    # --- Primitive: Emissive Flame Tongue ---
    def add_flame(self, center, radius=0.08, height=0.25, lean=(0.01, -0.01), twist=0.8, col_bot="#FF5510", col_top="#FFF060", sides=6, mat="emit_fire"):
        pts, rads = [], []
        segs = 5
        cx, cy, cz = center
        lx, ly = lean
        for i in range(segs + 1):
            t = i / segs
            pts.append((cx + lx * math.sin(t * math.pi), cy + ly * t * t, cz + height * t))
            rads.append(radius * (math.sin(t * math.pi * 0.88) * (1.0 - 0.55 * t) + 0.003) if i < segs else 0.001)
        rads[0] = radius * 0.68
        return self.add_tube(pts, rads, sides=sides, col=col_bot, col_hi=col_top, col_lo=col_bot, twist=twist, cap_end=True, mat=mat, smooth=True, jitter=0.015, ao_z=0.0, unlit=True)

    # --- Helper: Reusable Tavern Tankard / Ale Mug ---
    def add_mug(self, center, scale=1.0, yaw=0.0, foam=True):
        cx, cy, cz = center
        ca, sa = math.cos(yaw), math.sin(yaw)
        oak, o_hi, o_lo = "#7D542E", "#A67648", "#4A3018"
        iron, i_hi, i_lo = "#444A54", "#707888", "#1E2126"
        # Tapered oak mug body + iron rim bands
        self.add_lathe(
            [(0.068 * scale, 0.0), (0.064 * scale, 0.08 * scale), (0.056 * scale, 0.165 * scale), (0.048 * scale, 0.165 * scale), (0.048 * scale, 0.135 * scale)],
            center=(cx, cy, cz), sides=10, col=oak, col_hi=o_hi, col_lo=o_lo, mat="wood"
        )
        for zh, r in ((0.032, 0.069), (0.138, 0.060)):
            self.add_lathe([(r * scale, zh * scale - 0.010 * scale), (r * scale, zh * scale + 0.010 * scale)],
                           center=(cx, cy, cz), sides=10, col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron")
        # Curved mug handle
        hpts = [
            (cx + ca * 0.054 * scale, cy + sa * 0.054 * scale, cz + 0.132 * scale),
            (cx + ca * 0.104 * scale, cy + sa * 0.104 * scale, cz + 0.116 * scale),
            (cx + ca * 0.106 * scale, cy + sa * 0.106 * scale, cz + 0.056 * scale),
            (cx + ca * 0.062 * scale, cy + sa * 0.062 * scale, cz + 0.036 * scale),
        ]
        self.add_tube(hpts, [0.014 * scale] * 4, sides=6, col="#684525", col_hi=o_hi, col_lo=o_lo, mat="wood")
        if foam:
            self.add_blob((cx, cy, cz + 0.168 * scale), 0.056 * scale, 0.056 * scale, 0.032 * scale,
                          subdiv=2, seed=int(cx * 100 + cy * 37) + 7, col="#F7F1DC", col_hi="#FFFFFF", col_lo="#D9CEB0", disp=0.14, mat="polished")

    # --- Helper: Reusable Wax Candle + Brass Holder + Glowing Flame ---
    def add_candle(self, center, height=0.22, radius=0.028):
        cx, cy, cz = center
        gold, g_hi, g_lo = "#E0AB28", "#FFDF70", "#8F670D"
        # Dish + stem holder
        self.add_lathe([(0.075, 0.0), (0.088, 0.018), (0.042, 0.024), (0.034, 0.055)],
                       center=(cx, cy, cz), sides=10, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
        # Cream beeswax pillar
        self.add_lathe([(radius, 0.038), (radius * 0.96, 0.038 + height * 0.7), (radius * 0.88, 0.038 + height)],
                       center=(cx, cy, cz), sides=8, col="#F2E7CA", col_hi="#FFFDF2", col_lo="#C4B692", mat="polished")
        # Glowing golden-orange flame
        self.add_flame((cx, cy, cz + 0.038 + height), radius * 0.72, 0.095, (0.004, -0.004), 0.5, "#FF7A14", "#FFF896", sides=5, mat="emit_gold")

    # --- Finalize into HDOS Smooth Multi-Material Object ---
    def build_object(self):
        all_z = [v.co.z for p in self.parts for v in p.bm.verts]
        min_z = min(all_z) if all_z else 0.0
        if self.snap_to_ground and abs(min_z) > 1e-6:
            shift = Vector((0.0, 0.0, -min_z))
            for part in self.parts:
                for v in part.bm.verts:
                    v.co += shift
            all_z = [z - min_z for z in all_z]
            min_z = 0.0

        max_z = max(all_z) if all_z else 1.0
        span_z = max(0.05, max_z - min_z)

        mat_key_to_idx: dict[str, int] = {}
        ordered_mat_keys: list[str] = []
        for part in self.parts:
            if part.mat_key not in mat_key_to_idx:
                mat_key_to_idx[part.mat_key] = len(ordered_mat_keys)
                ordered_mat_keys.append(part.mat_key)

        merged_bm = bmesh.new()
        face_meta = []

        for p_idx, part in enumerate(self.parts):
            vert_map = {}
            for v in part.bm.verts:
                vert_map[v.index] = merged_bm.verts.new(v.co)
            part.bm.verts.ensure_lookup_table()
            m_idx = mat_key_to_idx[part.mat_key]
            for f_idx, f in enumerate(part.bm.faces):
                try:
                    nf = merged_bm.faces.new([vert_map[v.index] for v in f.verts])
                    nf.smooth = part.smooth
                    nf.material_index = m_idx
                    face_meta.append((part.col_mid, part.col_hi, part.col_lo, part.jitter, part.ao_z, part.unlit, p_idx, f_idx))
                except ValueError:
                    pass
            part.bm.free()

        mesh = bpy.data.meshes.new(self.name)
        merged_bm.to_mesh(mesh)
        merged_bm.free()
        mesh.update()

        ca = mesh.color_attributes.new(name="Color", type="BYTE_COLOR", domain="CORNER")
        verts = mesh.vertices
        loops = mesh.loops

        for poly_idx, poly in enumerate(mesh.polygons):
            col_mid, col_hi, col_lo, jitter, ao_z, unlit, p_idx, f_idx = face_meta[poly_idx]
            face_n = poly.normal
            f_jit = det_hash(poly.center.x * 5.3, poly.center.y * 5.3, poly.center.z * 5.3, p_idx * 31 + f_idx) * jitter
            for li in poly.loop_indices:
                v = verts[loops[li].vertex_index]
                if unlit:
                    hz = clamp01((v.co.z - min_z) / span_z)
                    c = lerp_rgb(col_lo, col_hi, 0.35 + 0.65 * hz)
                else:
                    n = v.normal if poly.use_smooth else face_n
                    ndotl = n.dot(SUN_DIR)
                    if ndotl >= 0.0:
                        c = lerp_rgb(col_mid, col_hi, ndotl * 0.68)
                    else:
                        c = lerp_rgb(col_mid, col_lo, (-ndotl) * 0.78)
                    hz = clamp01((v.co.z - min_z) / span_z)
                    ao_factor = 1.0 - ao_z * (1.0 - hz) + (ao_z * 0.38) * hz
                    c = scale_rgb(c, ao_factor + f_jit)
                ca.data[li].color_srgb = (clamp01(c[0]), clamp01(c[1]), clamp01(c[2]), 1.0)

        for mk in ordered_mat_keys:
            mesh.materials.append(create_hdos_material(mk))

        obj = bpy.data.objects.new(self.name, mesh)
        mod = obj.modifiers.new("HDOS_AutoSmooth", "EDGE_SPLIT")
        mod.use_edge_angle = True
        mod.split_angle = math.radians(self.split_angle_deg)
        return obj, ordered_mat_keys


# ===========================================================================
# 1-6. TAVERN & MEDIEVAL INTERIOR FURNITURE
# ===========================================================================

def build_bar_counter():
    """1. Blue Moon Inn / Rusty Anchor oak tavern bar counter w/ beer keg, brass rail, candle & foamy mugs."""
    b = PropBuilder("bar_counter", default_mat="wood")
    oak, o_hi, o_lo = "#734D2A", "#9E6E42", "#422914"
    dark, d_hi, d_lo = "#52351C", "#78512E", "#2E1C0D"
    top_w, tw_hi, tw_lo = "#8D6238", "#BA8956", "#57391E"
    gold, g_hi, g_lo = "#E0AB28", "#FFDF70", "#8F670D"
    iron, i_hi, i_lo = "#3E434D", "#6C7585", "#1C1F24"

    # Base plinth + recessed oak bar body (front faces -Y = glTF +Z)
    b.add_box((0.0, 0.0, 0.06), (1.96, 0.72, 0.12), col=dark, col_hi=d_hi, col_lo=d_lo, bevel=0.014)
    b.add_box((0.0, 0.03, 0.52), (1.88, 0.62, 0.84), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.015)

    # 3 carved recessed tavern front panels + 4 vertical corner/divider pilasters
    for px in (-0.90, -0.30, 0.30, 0.90):
        b.add_box((px, -0.29, 0.52), (0.11, 0.08, 0.82), col=dark, col_hi=d_hi, col_lo=d_lo, bevel=0.012)
    for cx in (-0.60, 0.0, 0.60):
        b.add_box((cx, -0.30, 0.52), (0.44, 0.05, 0.58), col="#634122", col_hi=o_hi, col_lo=d_lo, bevel=0.012)
        b.add_box((cx, -0.32, 0.52), (0.34, 0.03, 0.46), col=top_w, col_hi=tw_hi, col_lo=o_lo, bevel=0.008)

    # Gleaming brass customer footrail + 3 floor brackets along front (-Y)
    b.add_tube([(-0.92, -0.43, 0.15), (0.92, -0.43, 0.15)], [0.024, 0.024], sides=8, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    for bx in (-0.74, 0.0, 0.74):
        b.add_tube([(bx, -0.30, 0.15), (bx, -0.43, 0.15), (bx, -0.43, 0.0)], [0.018, 0.018, 0.022], sides=6, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")

    # Thick beveled honey-oak bartop slab with customer overhang + back lip
    b.add_box((0.0, -0.02, 0.96), (2.06, 0.86, 0.09), col=top_w, col_hi=tw_hi, col_lo=tw_lo, bevel=0.020)
    b.add_box((0.0, 0.36, 1.02), (1.96, 0.06, 0.06), col=dark, col_hi=d_hi, col_lo=d_lo, bevel=0.008)

    # Horizontal counter ale keg resting on carved wooden cradle at left end (x=-0.62)
    for dy in (-0.12, 0.12):
        b.add_box((-0.62, 0.06 + dy, 1.05), (0.36, 0.05, 0.09), col=dark, col_hi=d_hi, col_lo=d_lo, bevel=0.008)
    b.add_lathe(
        [(0.145, -0.22), (0.185, -0.11), (0.198, 0.0), (0.185, 0.11), (0.145, 0.22)],
        center=(-0.62, 0.06, 1.24), rot=(math.pi * 0.5, 0.0, 0.0), sides=14, col=oak, col_hi=o_hi, col_lo=o_lo
    )
    for oy, rr in ((-0.15, 0.178), (0.0, 0.204), (0.15, 0.178)):
        b.add_lathe([(rr, -0.018), (rr, 0.018)], center=(-0.62, 0.06 + oy, 1.24), rot=(math.pi * 0.5, 0.0, 0.0),
                    sides=14, col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron")
    # Brass spigot pouring toward customer side
    b.add_tube([(-0.62, -0.15, 1.18), (-0.62, -0.25, 1.18), (-0.62, -0.25, 1.12)], [0.018, 0.016, 0.013],
               sides=7, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    b.add_box((-0.62, -0.22, 1.22), (0.07, 0.018, 0.018), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")

    # Foamy tavern mugs + stoneware jug + glowing tavern candle on counter!
    b.add_mug((-0.62, -0.26, 1.005), scale=0.95, yaw=0.4, foam=True)
    b.add_mug((0.12, -0.12, 1.005), scale=1.05, yaw=-0.6, foam=True)
    b.add_mug((0.32, -0.02, 1.005), scale=1.00, yaw=2.2, foam=True)
    b.add_mug((0.68, -0.16, 1.005), scale=0.95, yaw=-1.4, foam=True)
    # Glazed brown stoneware ale pitcher
    b.add_lathe([(0.065, 0.0), (0.095, 0.09), (0.085, 0.18), (0.048, 0.24), (0.060, 0.28), (0.046, 0.28)],
                center=(0.56, 0.14, 1.005), sides=12, col="#A66538", col_hi="#D48B56", col_lo="#63381B", mat="polished")
    b.add_candle((-0.14, 0.12, 1.005), height=0.18, radius=0.026)
    return b


def build_beer_keg():
    """2. Iron-banded oak ale barrel resting horizontally on notched oak stillage stand w/ brass tap & catch mug."""
    b = PropBuilder("beer_keg", default_mat="wood")
    oak, o_hi, o_lo = "#7D542E", "#A87748", "#4A2F18"
    stand, s_hi, s_lo = "#5C3C20", "#825832", "#362110"
    iron, i_hi, i_lo = "#3E434D", "#6C7585", "#1C1F24"
    gold, g_hi, g_lo = "#E0AB28", "#FFDF70", "#8F670D"

    # Sturdy notched wooden barrel cradle stand (4 stout legs + curved saddle cradles + low mug shelf)
    for sx in (-0.30, 0.30):
        for sy in (-0.28, 0.28):
            b.add_box((sx, sy, 0.24), (0.09, 0.09, 0.48), col=stand, col_hi=s_hi, col_lo=s_lo, bevel=0.012)
        b.add_box((sx, 0.0, 0.22), (0.07, 0.62, 0.08), col=stand, col_hi=s_hi, col_lo=s_lo, bevel=0.008)
    for sy in (-0.26, 0.26):
        b.add_box((0.0, sy, 0.32), (0.64, 0.08, 0.14), col=stand, col_hi=s_hi, col_lo=s_lo, bevel=0.010)
        # Angled cradle chocks cradling barrel belly
        for sx, rot_y in ((-0.24, 0.42), (0.24, -0.42)):
            b.add_box((sx, sy, 0.43), (0.18, 0.08, 0.10), col=stand, col_hi=s_hi, col_lo=s_lo, rot=(0.0, rot_y, 0.0), bevel=0.008)
    # Front drip shelf for catch-mug
    b.add_box((0.0, -0.34, 0.12), (0.48, 0.28, 0.05), col="#694626", col_hi=s_hi, col_lo=s_lo, bevel=0.008)

    # Plump horizontal coopered oak ale keg (axis along Y, front tap head at -Y)
    cz = 0.68
    b.add_lathe(
        [(0.23, -0.44), (0.26, -0.44), (0.31, -0.30), (0.35, -0.12), (0.36, 0.0),
         (0.35, 0.12), (0.31, 0.30), (0.26, 0.44), (0.23, 0.44), (0.22, 0.38)],
        center=(0.0, 0.02, cz), rot=(math.pi * 0.5, 0.0, 0.0), sides=16, col=oak, col_hi=o_hi, col_lo=o_lo
    )
    # Recessed front & rear wooden barrel heads
    for hy in (-0.38, 0.40):
        b.add_lathe([(0.24, -0.02), (0.24, 0.02)], center=(0.0, hy, cz), rot=(math.pi * 0.5, 0.0, 0.0),
                    sides=14, col="#6B4624", col_hi=o_hi, col_lo=o_lo)
    # 4 gleaming iron barrel hoops
    for hy, rr in ((-0.35, 0.298), (-0.14, 0.356), (0.18, 0.356), (0.38, 0.298)):
        b.add_lathe([(rr, -0.024), (rr, 0.024)], center=(0.0, hy, cz), rot=(math.pi * 0.5, 0.0, 0.0),
                    sides=16, col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron")
    # Wooden top bung stopper
    b.add_lathe([(0.042, 0.0), (0.048, 0.045)], center=(0.0, 0.02, cz + 0.355), sides=8, col="#9C7044", col_hi=o_hi, col_lo=o_lo)

    # Prominent brass tap spigot + T-valve on front barrel head (-Y)
    b.add_lathe([(0.045, 0.0), (0.032, 0.035)], center=(0.0, -0.41, cz - 0.12), rot=(math.pi * 0.5, 0.0, 0.0),
                sides=8, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    b.add_tube([(0.0, -0.39, cz - 0.12), (0.0, -0.54, cz - 0.12), (0.0, -0.54, cz - 0.20)],
               [0.024, 0.020, 0.015], sides=8, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    b.add_tube([(0.0, -0.49, cz - 0.10), (0.0, -0.49, cz - 0.04)], [0.012, 0.012], sides=6, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    b.add_box((0.0, -0.49, cz - 0.035), (0.095, 0.022, 0.022), col=gold, col_hi=g_hi, col_lo=g_lo, bevel=0.004, mat="gold")

    # Frothy wooden mug sitting right on the front drip shelf below the tap
    b.add_mug((0.0, -0.39, 0.145), scale=1.08, yaw=0.35, foam=True)
    return b


def build_dining_table_feast():
    """3. Medieval oak banquet table w/ crimson runner, pewter plates, crusty bread loaf, roast, candle & tankards."""
    b = PropBuilder("dining_table_feast", default_mat="wood")
    oak, o_hi, o_lo = "#7A532F", "#A67648", "#472E17"
    dark, d_hi, d_lo = "#593B1F", "#805832", "#331F0E"
    pewter, p_hi, p_lo = "#8D96A3", "#C5CEDB", "#4B525C"
    gold, g_hi, g_lo = "#E0AB28", "#FFDF70", "#8F670D"

    # Thick 3-plank oak banquet tabletop (1.88m x 0.94m at z=0.75m)
    for i in range(3):
        py = -0.30 + i * 0.30
        b.add_box((0.0, py, 0.74), (1.88, 0.295, 0.075), col="#845C36" if i == 1 else oak, col_hi=o_hi, col_lo=o_lo, bevel=0.014)
    b.add_box((0.0, 0.0, 0.65), (1.66, 0.74, 0.11), col=dark, col_hi=d_hi, col_lo=d_lo, bevel=0.01)

    # Heavy carved trestle legs + arched floor feet + pegged central stretcher beam
    for sx in (-0.70, 0.70):
        b.add_box((sx, 0.0, 0.06), (0.16, 0.80, 0.12), col=dark, col_hi=d_hi, col_lo=d_lo, taper_y=0.82, bevel=0.016)
        b.add_lathe([(0.08, 0.10), (0.11, 0.26), (0.075, 0.38), (0.11, 0.50), (0.08, 0.64)],
                    center=(sx, -0.22, 0.0), sides=8, col=oak, col_hi=o_hi, col_lo=o_lo)
        b.add_lathe([(0.08, 0.10), (0.11, 0.26), (0.075, 0.38), (0.11, 0.50), (0.08, 0.64)],
                    center=(sx, 0.22, 0.0), sides=8, col=oak, col_hi=o_hi, col_lo=o_lo)
    b.add_box((0.0, 0.0, 0.24), (1.56, 0.09, 0.09), col=dark, col_hi=d_hi, col_lo=d_lo, bevel=0.01)

    # Royal crimson embroidered linen table runner draped across table length & overhanging both ends
    b.add_box((0.0, 0.0, 0.785), (1.92, 0.34, 0.018), col="#961D26", col_hi="#CC3540", col_lo="#570D12", bevel=0.006)
    for sx in (-0.95, 0.95):
        b.add_box((sx, 0.0, 0.64), (0.022, 0.34, 0.30), col="#8A1A22", col_hi="#C2303B", col_lo="#520B10", bevel=0.005)
        b.add_box((sx, 0.0, 0.50), (0.026, 0.34, 0.03), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")

    tz = 0.785
    # 4 turned pewter feast plates placed neatly along both long sides
    for px, py in ((-0.54, -0.30), (0.48, -0.30), (-0.54, 0.30), (0.48, 0.30)):
        b.add_lathe([(0.10, 0.0), (0.145, 0.024), (0.132, 0.028), (0.088, 0.008)],
                    center=(px, py, tz), sides=12, col=pewter, col_hi=p_hi, col_lo=p_lo, mat="iron")
    # Wooden trencher board + plump crusty scored golden-brown bread loaf + sliced loaf + yellow cheese wedge!
    b.add_box((-0.56, 0.02, tz + 0.015), (0.42, 0.28, 0.024), col="#9E7446", col_hi="#C49A68", col_lo="#664827", bevel=0.006)
    b.add_blob((-0.60, 0.04, tz + 0.08), 0.14, 0.095, 0.072, subdiv=2, seed=101,
               col="#C98A3A", col_hi="#F0B862", col_lo="#7D4F18", disp=0.06, flat_bottom=False, mat="wood")
    # Golden cheese wedge + bright red apples beside bread
    b.add_extrude_2d([(-0.08, -0.06), (0.09, -0.02), (-0.05, 0.08)], depth=0.075, plane="XY",
                     center=(-0.42, -0.04, tz + 0.065), col="#F0C438", col_hi="#FFE878", col_lo="#B08414", mat="polished")
    for ax, ay in ((-0.44, 0.09), (-0.37, 0.06)):
        b.add_blob((ax, ay, tz + 0.055), 0.036, 0.036, 0.034, subdiv=2, seed=109, col="#C92424", col_hi="#F5564E", col_lo="#751010", disp=0.04, mat="polished")

    # Central oval pewter roast platter w/ golden-brown roasted bird/feast haunch!
    b.add_lathe([(0.17, 0.0), (0.21, 0.026), (0.19, 0.028), (0.14, 0.008)],
                center=(0.14, 0.02, tz), sides=14, scale_xy=(1.25, 0.85), col=pewter, col_hi=p_hi, col_lo=p_lo, mat="iron")
    b.add_blob((0.14, 0.02, tz + 0.095), 0.145, 0.095, 0.078, subdiv=2, seed=115,
               col="#A85A24", col_hi="#D98340", col_lo="#63300E", disp=0.07, mat="polished")
    for ly in (-0.065, 0.065):
        b.add_tube([(0.20, 0.02 + ly, tz + 0.09), (0.31, 0.02 + ly * 1.3, tz + 0.125)], [0.034, 0.014],
                   sides=6, col="#F0EAD6", col_hi="#FFFFFF", col_lo="#B8AF96", mat="polished")

    # Tall gleaming brass feast candelabrum + 2 frothy ale tankards + stoneware wine jug
    b.add_candle((-0.14, 0.0, tz), height=0.24, radius=0.028)
    b.add_mug((0.68, -0.18, tz), scale=1.02, yaw=-0.8, foam=True)
    b.add_mug((-0.24, -0.28, tz), scale=0.96, yaw=0.9, foam=True)
    b.add_lathe([(0.055, 0.0), (0.088, 0.09), (0.076, 0.19), (0.036, 0.25), (0.046, 0.29)],
                center=(0.64, 0.14, tz), sides=10, col="#7A4C2C", col_hi="#A66D44", col_lo="#452714", mat="polished")
    return b


def build_bed_medieval():
    """4. Carved oak medieval bed frame w/ plump mattress, crimson/royal-blue wool blanket & twin pillows."""
    b = PropBuilder("bed_medieval", default_mat="wood")
    oak, o_hi, o_lo = "#734D2A", "#9E6E42", "#422914"
    dark, d_hi, d_lo = "#57381D", "#7A522E", "#301D0D"
    gold, g_hi, g_lo = "#E0AB28", "#FFDF70", "#8F670D"

    # 4 carved corner bedposts (taller headboard posts at +Y, lower footboard posts at -Y) w/ turned finials
    for sx in (-0.58, 0.58):
        # Headboard posts (+Y = back, front faces -Y)
        b.add_box((sx, 0.96, 0.62), (0.11, 0.11, 1.24), col=dark, col_hi=d_hi, col_lo=d_lo, bevel=0.015)
        b.add_lathe([(0.055, 1.24), (0.072, 1.30), (0.045, 1.37), (0.008, 1.41)], center=(sx, 0.96, 0.0), sides=10, col=oak, col_hi=o_hi, col_lo=o_lo)
        # Footboard posts (-Y = front)
        b.add_box((sx, -0.96, 0.44), (0.11, 0.11, 0.88), col=dark, col_hi=d_hi, col_lo=d_lo, bevel=0.015)
        b.add_lathe([(0.055, 0.88), (0.068, 0.94), (0.042, 1.00), (0.008, 1.04)], center=(sx, -0.96, 0.0), sides=10, col=oak, col_hi=o_hi, col_lo=o_lo)
        # Side frame rails
        b.add_box((sx, 0.0, 0.34), (0.08, 1.92, 0.18), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.012)

    # Arched carved paneled headboard (+Y) & footboard (-Y)
    b.add_box((0.0, 0.96, 0.72), (1.14, 0.08, 0.92), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.016)
    b.add_arch((0.0, 0.96, 1.14), span=0.92, arch_height=0.22, depth=0.09, thickness=0.08, segs=10, col=dark, col_hi=d_hi, col_lo=d_lo, mat="wood")
    for px in (-0.28, 0.28):
        b.add_box((px, 0.92, 0.84), (0.38, 0.03, 0.46), col="#8A5F38", col_hi=o_hi, col_lo=o_lo, bevel=0.008)
    b.add_box((0.0, -0.96, 0.54), (1.14, 0.08, 0.56), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.016)
    b.add_box((0.0, 0.0, 0.32), (1.12, 1.88, 0.08), col=dark, col_hi=d_hi, col_lo=d_lo)

    # Plump cream linen mattress
    b.add_box((0.0, 0.0, 0.47), (1.08, 1.84, 0.24), col="#E6DEC8", col_hi="#FAF6EB", col_lo="#B0A68C", bevel=0.055)

    # Folded crisp linen sheet top edge
    b.add_box((0.0, 0.30, 0.59), (1.12, 0.26, 0.075), col="#F0EBDC", col_hi="#FFFFFF", col_lo="#C2BAA6", bevel=0.028)

    # Lush crimson medieval wool blanket draping over the mattress
    b.add_box((0.0, -0.22, 0.55), (1.15, 1.32, 0.19), col="#9E1E28", col_hi="#D13844", col_lo="#5C0D14", bevel=0.045)
    # Royal-blue folded throw blanket across the foot of the bed w/ gold woven trim!
    b.add_box((0.0, -0.60, 0.57), (1.18, 0.46, 0.20), col="#214E99", col_hi="#457CE0", col_lo="#112A59", bevel=0.042)
    b.add_box((0.0, -0.40, 0.655), (1.16, 0.055, 0.03), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")

    # Twin plump feathered pillows propped cozily against the headboard
    for px, yaw in ((-0.26, 0.08), (0.26, -0.07)):
        b.add_blob((px, 0.68, 0.66), 0.24, 0.16, 0.11, subdiv=2, seed=200 + int(px * 10),
                   col="#F2ECD8", col_hi="#FFFFFF", col_lo="#BEB59E", disp=0.06, rot=(-0.38, 0.0, yaw), mat="wood")
    return b


def build_wardrobe():
    """5. Tall paneled medieval oak wardrobe/armoire w/ lower drawer, wrought-iron hinges & gleaming brass handles."""
    b = PropBuilder("wardrobe", default_mat="wood")
    oak, o_hi, o_lo = "#734D2A", "#9E6E42", "#422914"
    dark, d_hi, d_lo = "#52351C", "#78512E", "#2C1B0C"
    panel, p_hi, p_lo = "#855B34", "#B07F50", "#52351C"
    gold, g_hi, g_lo = "#E0AB28", "#FFDF70", "#8F670D"
    iron, i_hi, i_lo = "#3A3F48", "#656E7D", "#1B1E24"

    # 4 turned bun feet + stepped plinth base
    for sx in (-0.50, 0.50):
        for sy in (-0.22, 0.22):
            b.add_lathe([(0.055, 0.0), (0.075, 0.05), (0.062, 0.11)], center=(sx, sy, 0.0), sides=10, col=dark, col_hi=d_hi, col_lo=d_lo)
    b.add_box((0.0, 0.0, 0.15), (1.18, 0.58, 0.10), col=dark, col_hi=d_hi, col_lo=d_lo, bevel=0.016)

    # Main tall oak cabinet carcass (0.20m -> 2.04m)
    b.add_box((0.0, 0.02, 1.12), (1.12, 0.52, 1.84), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.015)

    # Lower linen drawer facade + twin gleaming brass ring pulls
    b.add_box((0.0, -0.255, 0.36), (1.02, 0.045, 0.28), col=panel, col_hi=p_hi, col_lo=p_lo, bevel=0.010)
    b.add_box((0.0, -0.255, 0.53), (1.14, 0.06, 0.05), col=dark, col_hi=d_hi, col_lo=d_lo, bevel=0.008)
    for hx in (-0.28, 0.28):
        b.add_lathe([(0.036, 0.0), (0.030, 0.024)], center=(hx, -0.28, 0.36), rot=(math.pi * 0.5, 0.0, 0.0),
                    sides=8, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
        b.add_blob((hx, -0.305, 0.345), 0.024, 0.014, 0.024, subdiv=1, seed=301, col=gold, col_hi=g_hi, col_lo=g_lo, disp=0.02, mat="gold")

    # Twin cathedral-paneled oak wardrobe doors + center mullion + carved recessed panels
    for side in (-1, 1):
        dx = side * 0.265
        b.add_box((dx, -0.255, 1.29), (0.50, 0.045, 1.44), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.010)
        # Upper & lower inset beveled panels on each door
        b.add_box((dx, -0.278, 1.62), (0.34, 0.025, 0.56), col=panel, col_hi=p_hi, col_lo=p_lo, bevel=0.010)
        b.add_box((dx, -0.278, 0.94), (0.34, 0.025, 0.54), col=panel, col_hi=p_hi, col_lo=p_lo, bevel=0.010)
        # Decorative wrought-iron strap hinges along outer door edges
        for hz in (0.76, 1.80):
            b.add_box((side * 0.44, -0.282, hz), (0.16, 0.022, 0.048), col=iron, col_hi=i_hi, col_lo=i_lo, bevel=0.004, mat="iron")
            b.add_lathe([(0.020, -0.04), (0.020, 0.04)], center=(side * 0.525, -0.272, hz), sides=8, col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron")
        # Ornate gleaming brass vertical door handles & backplates near center seam!
        hx = side * 0.068
        b.add_box((hx, -0.282, 1.24), (0.042, 0.018, 0.16), col=gold, col_hi=g_hi, col_lo=g_lo, bevel=0.005, mat="gold")
        b.add_tube([(hx, -0.285, 1.29), (hx, -0.335, 1.28), (hx, -0.335, 1.20), (hx, -0.285, 1.19)],
                   [0.012, 0.014, 0.014, 0.012], sides=7, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")

    # Central vertical seam strip & stepped projecting carved crown cornice
    b.add_box((0.0, -0.275, 1.29), (0.042, 0.03, 1.46), col=dark, col_hi=d_hi, col_lo=d_lo, bevel=0.006)
    b.add_box((0.0, 0.0, 2.07), (1.20, 0.60, 0.08), col=dark, col_hi=d_hi, col_lo=d_lo, bevel=0.016)
    b.add_box((0.0, -0.01, 2.15), (1.26, 0.64, 0.08), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.018)
    return b


def build_grandfather_clock():
    """6. Tall ornate Draynor Manor gothic mahogany pendulum clock w/ brass dial, hands, pendulum & 3 finials."""
    b = PropBuilder("grandfather_clock", default_mat="wood")
    mahog, m_hi, m_lo = "#4D281D", "#784232", "#26110B"
    trim, t_hi, t_lo = "#381C14", "#5C3022", "#1C0C08"
    gold, g_hi, g_lo = "#E0AB28", "#FFDF70", "#8F670D"
    iron, i_hi, i_lo = "#252830", "#4A5060", "#0E1014"

    # Stepped gothic base cabinet on flared corner feet (0.0 -> 0.56m)
    b.add_box((0.0, 0.0, 0.06), (0.70, 0.48, 0.12), col=trim, col_hi=t_hi, col_lo=t_lo, taper_x=0.94, taper_y=0.94, bevel=0.016)
    b.add_box((0.0, 0.0, 0.32), (0.62, 0.42, 0.42), col=mahog, col_hi=m_hi, col_lo=m_lo, bevel=0.014)
    b.add_box((0.0, -0.21, 0.32), (0.44, 0.03, 0.28), col="#633527", col_hi=m_hi, col_lo=m_lo, bevel=0.008)
    b.add_box((0.0, 0.0, 0.55), (0.66, 0.45, 0.07), col=trim, col_hi=t_hi, col_lo=t_lo, bevel=0.014)

    # Slender gothic waist trunk (0.58 -> 1.60m) with recessed dark interior framing visible brass pendulum & weights!
    b.add_box((0.0, 0.08, 1.09), (0.46, 0.22, 1.02), col="#24130E", col_hi="#3D221A", col_lo="#100805")
    for sx in (-0.21, 0.21):
        b.add_box((sx, -0.02, 1.09), (0.09, 0.36, 1.02), col=mahog, col_hi=m_hi, col_lo=m_lo, bevel=0.012)
    b.add_box((0.0, -0.17, 0.64), (0.46, 0.05, 0.12), col=mahog, col_hi=m_hi, col_lo=m_lo, bevel=0.008)
    b.add_box((0.0, -0.17, 1.54), (0.46, 0.05, 0.12), col=mahog, col_hi=m_hi, col_lo=m_lo, bevel=0.008)
    # Gothic pointed window arch trim around pendulum window
    b.add_arch((0.0, -0.18, 1.32), span=0.30, arch_height=0.18, depth=0.05, thickness=0.04, segs=8, pointed=True,
               col=trim, col_hi=t_hi, col_lo=t_lo, mat="wood")
    # Gleaming brass pendulum rod & bob (slightly swung to the right for life!) + twin brass weights
    b.add_tube([(0.0, -0.06, 1.52), (0.055, -0.06, 0.84)], [0.009, 0.009], sides=6, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    b.add_lathe([(0.075, -0.018), (0.082, 0.0), (0.075, 0.018)], center=(0.06, -0.06, 0.82), rot=(math.pi * 0.5, 0.0, 0.0),
                sides=14, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    for wx, wz in ((-0.10, 1.18), (0.10, 1.05)):
        b.add_tube([(wx, -0.08, 1.52), (wx, -0.08, wz + 0.10)], [0.005, 0.005], sides=5, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
        b.add_lathe([(0.028, 0.0), (0.028, 0.16)], center=(wx, -0.08, wz - 0.06), sides=8, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")

    # Ornate wider gothic clock hood (1.60 -> 2.16m) w/ twin fluted colonnettes
    b.add_box((0.0, 0.0, 1.62), (0.64, 0.44, 0.07), col=trim, col_hi=t_hi, col_lo=t_lo, bevel=0.014)
    b.add_box((0.0, 0.02, 1.88), (0.58, 0.40, 0.48), col=mahog, col_hi=m_hi, col_lo=m_lo, bevel=0.015)
    for sx in (-0.27, 0.27):
        b.add_lathe([(0.044, 1.64), (0.032, 1.68), (0.030, 2.08), (0.044, 2.12)], center=(sx, -0.18, 0.0),
                    sides=10, col=trim, col_hi=t_hi, col_lo=t_lo)

    # Large luminous cream clock dial + gleaming brass bezel + 12 dark numerals/ticks + gothic iron hands!
    dial_y = -0.195
    dial_z = 1.87
    b.add_lathe([(0.205, -0.016), (0.205, 0.016)], center=(0.0, dial_y, dial_z), rot=(math.pi * 0.5, 0.0, 0.0),
                sides=18, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    b.add_lathe([(0.175, -0.018), (0.175, 0.018)], center=(0.0, dial_y - 0.005, dial_z), rot=(math.pi * 0.5, 0.0, 0.0),
                sides=18, col="#F5EED8", col_hi="#FFFFFF", col_lo="#C9C0A6", mat="polished")
    for k in range(12):
        a = k * (2.0 * math.pi / 12.0)
        tx = math.sin(a) * 0.145
        tz = dial_z + math.cos(a) * 0.145
        b.add_box((tx, dial_y - 0.022, tz), (0.012, 0.010, 0.026 if k % 3 == 0 else 0.018),
                  col=iron, col_hi=i_hi, col_lo=i_lo, rot=(0.0, a, 0.0), mat="iron")
    # Hour hand (10 o'clock) & minute hand (2 o'clock) + brass center cap
    b.add_box((-0.038, dial_y - 0.026, dial_z + 0.022), (0.014, 0.010, 0.095), col=iron, col_hi=i_hi, col_lo=i_lo, rot=(0.0, -1.05, 0.0), mat="iron")
    b.add_box((0.044, dial_y - 0.028, dial_z + 0.036), (0.010, 0.010, 0.132), col=iron, col_hi=i_hi, col_lo=i_lo, rot=(0.0, 0.85, 0.0), mat="iron")
    b.add_blob((0.0, dial_y - 0.032, dial_z), 0.018, 0.014, 0.018, subdiv=1, seed=401, col=gold, col_hi=g_hi, col_lo=g_lo, disp=0.0, mat="gold")

    # Gothic steep crown cornice + pointed pediment + 3 gleaming brass finials (2.12 -> 2.40m)
    b.add_box((0.0, 0.0, 2.13), (0.68, 0.46, 0.07), col=trim, col_hi=t_hi, col_lo=t_lo, bevel=0.015)
    b.add_arch((0.0, -0.02, 2.15), span=0.56, arch_height=0.18, depth=0.36, thickness=0.06, segs=8, pointed=True,
               col=mahog, col_hi=m_hi, col_lo=m_lo, mat="wood")
    for fx, fz, fh in ((-0.28, 2.16, 0.15), (0.0, 2.32, 0.18), (0.28, 2.16, 0.15)):
        b.add_lathe([(0.034, 0.0), (0.022, fh * 0.35), (0.038, fh * 0.62), (0.008, fh)],
                    center=(fx, -0.06, fz), sides=8, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    return b


# ===========================================================================
# 7-10. ARMORY & ARTISAN STATIONS
# ===========================================================================

def build_weapon_rack():
    """7. Heavy oak guardroom weapon rack stocked w/ steel longswords, curved scimitar, halberds & heraldic kite shields."""
    b = PropBuilder("weapon_rack", default_mat="wood")
    oak, o_hi, o_lo = "#734D2A", "#9E6E42", "#422914"
    dark, d_hi, d_lo = "#52351C", "#78512E", "#2C1B0C"
    steel, s_hi, s_lo = "#B8C4D4", "#EEF4FC", "#687382"
    iron, i_hi, i_lo = "#4A505C", "#7A8394", "#22262C"
    gold, g_hi, g_lo = "#E0AB28", "#FFDF70", "#8F670D"

    # Sturdy A-frame trestle oak rack (1.56m wide x 0.62m deep x 1.54m tall frame)
    for sx in (-0.72, 0.72):
        b.add_box((sx, 0.0, 0.06), (0.11, 0.64, 0.12), col=dark, col_hi=d_hi, col_lo=d_lo, bevel=0.014)
        b.add_box((sx, 0.12, 0.80), (0.09, 0.10, 1.44), col=oak, col_hi=o_hi, col_lo=o_lo, rot=(-0.10, 0.0, 0.0), bevel=0.012)
        b.add_box((sx, -0.14, 0.56), (0.08, 0.08, 1.04), col=oak, col_hi=o_hi, col_lo=o_lo, rot=(0.24, 0.0, 0.0), bevel=0.010)
    # Bottom weapon trough + mid notched rail + top crest rail
    b.add_box((0.0, -0.12, 0.22), (1.46, 0.24, 0.07), col=dark, col_hi=d_hi, col_lo=d_lo, bevel=0.01)
    b.add_box((0.0, -0.22, 0.27), (1.46, 0.04, 0.08), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.008)
    b.add_box((0.0, 0.06, 0.96), (1.48, 0.10, 0.08), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.010)
    b.add_box((0.0, 0.16, 1.46), (1.54, 0.09, 0.09), col=dark, col_hi=d_hi, col_lo=d_lo, bevel=0.012)

    # Helper for upright gleaming steel medieval longsword leaning cleanly in rack
    def add_sword(x_pos, lean_y=-0.12):
        # Tapered double-edged blade (pointing up) — chunky HDOS readable blade width
        b.add_box((x_pos, -0.02, 0.96), (0.095, 0.024, 0.90), col=steel, col_hi=s_hi, col_lo=s_lo,
                  taper_x=0.20, rot=(lean_y, 0.0, 0.0), bevel=0.005, mat="steel")
        # Gold crossguard + wrapped leather grip + gold pommel
        b.add_box((x_pos, -0.07, 0.52), (0.28, 0.038, 0.042), col=gold, col_hi=g_hi, col_lo=g_lo, rot=(lean_y, 0.0, 0.0), bevel=0.006, mat="gold")
        b.add_tube([(x_pos, -0.075, 0.50), (x_pos, -0.095, 0.29)], [0.024, 0.022], sides=8, col="#5C311B", col_hi="#8A4E2F", col_lo="#2E160A", mat="wood")
        b.add_blob((x_pos, -0.098, 0.27), 0.036, 0.030, 0.036, subdiv=1, seed=501, col=gold, col_hi=g_hi, col_lo=g_lo, disp=0.02, mat="gold")

    add_sword(-0.46)
    add_sword(-0.18)

    # Iconic curved OSRS steel scimitar at x=0.08!
    scim_pts = [
        (0.08, -0.06, 0.52),
        (0.09, -0.04, 0.80),
        (0.13, -0.01, 1.08),
        (0.20, 0.02, 1.32),
        (0.13, 0.03, 1.40),
    ]
    b.add_tube(scim_pts, [0.038, 0.046, 0.052, 0.040, 0.006], sides=6, col=steel, col_hi=s_hi, col_lo=s_lo, mat="steel")
    b.add_box((0.08, -0.065, 0.50), (0.18, 0.034, 0.036), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    b.add_tube([(0.08, -0.068, 0.48), (0.08, -0.088, 0.29)], [0.024, 0.022], sides=8, col="#4A2715", col_hi="#784226", col_lo="#261208", mat="wood")

    # Twin tall guard spears / halberds on the right side (rising to 1.80m!)
    for sx, is_halberd in ((0.36, False), (0.56, True)):
        b.add_tube([(sx, -0.10, 0.24), (sx, 0.08, 1.56)], [0.025, 0.023], sides=8, col="#876038", col_hi="#B38452", col_lo="#52371D", mat="wood")
        # Gleaming leaf spearhead
        b.add_box((sx, 0.10, 1.68), (0.085, 0.024, 0.28), col=steel, col_hi=s_hi, col_lo=s_lo, taper_x=0.08, rot=(-0.12, 0.0, 0.0), bevel=0.004, mat="steel")
        if is_halberd:
            # Halberd crescent axe blade
            b.add_extrude_2d([(0.01, -0.11), (0.20, -0.15), (0.23, 0.0), (0.19, 0.13), (0.01, 0.09)],
                             depth=0.022, plane="XZ", center=(sx, 0.09, 1.48), col=iron, col_hi=i_hi, col_lo=i_lo, mat="steel")

    # Two colorful heraldic kite shields mounted cleanly flanking the outer rack posts (so ALL 5 weapons stay 100% visible!)
    kite_pts = [(-0.19, 0.24), (0.19, 0.24), (0.21, 0.04), (0.11, -0.15), (0.0, -0.28), (-0.11, -0.15), (-0.21, 0.04)]
    # Left shield: Falador white-and-blue kite shield leaning on far-left post
    b.add_extrude_2d(kite_pts, depth=0.046, plane="XZ", center=(-0.66, -0.24, 0.64), rot=(0.22, 0.0, 0.34),
                     col="#E8EDF5", col_hi="#FFFFFF", col_lo="#A2AEBF", mat="steel")
    b.add_box((-0.67, -0.27, 0.66), (0.070, 0.02, 0.40), col="#2155B0", col_hi="#4A86ED", col_lo="#12326E", rot=(0.22, 0.0, 0.34), mat="polished")
    b.add_box((-0.67, -0.27, 0.72), (0.31, 0.02, 0.070), col="#2155B0", col_hi="#4A86ED", col_lo="#12326E", rot=(0.22, 0.0, 0.34), mat="polished")
    # Right shield: Crimson-and-gold Varrock shield mounted on far-right post
    b.add_extrude_2d(kite_pts, depth=0.046, plane="XZ", center=(0.66, -0.24, 0.64), rot=(0.22, 0.0, -0.34),
                     col="#9E1E26", col_hi="#D43944", col_lo="#5C0E14", mat="wood")
    b.add_box((0.67, -0.27, 0.66), (0.075, 0.024, 0.38), col=gold, col_hi=g_hi, col_lo=g_lo, rot=(0.22, 0.0, -0.34), mat="gold")
    b.add_box((0.67, -0.27, 0.72), (0.30, 0.024, 0.075), col=gold, col_hi=g_hi, col_lo=g_lo, rot=(0.22, 0.0, -0.34), mat="gold")
    return b


def build_armor_stand():
    """8. Carved oak armory display stand showcasing gleaming White Knight / Steel plate armor, pauldrons & crested full helm."""
    b = PropBuilder("armor_stand", default_mat="steel")
    oak, o_hi, o_lo = "#734D2A", "#9E6E42", "#422914"
    plate, p_hi, p_lo = "#CFD7E2", "#F7FAFF", "#7B8594"
    dark_st, ds_hi, ds_lo = "#525B69", "#838FA3", "#282D36"
    gold, g_hi, g_lo = "#E0AB28", "#FFDF70", "#8F670D"
    crim, c_hi, c_lo = "#B8222B", "#EB4954", "#690E14"

    # Stepped octagonal oak pedestal + sturdy central vertical armor tree & shoulder bar
    b.add_lathe([(0.44, 0.0), (0.42, 0.10), (0.34, 0.14), (0.32, 0.22)], sides=8, col=oak, col_hi=o_hi, col_lo=o_lo, mat="wood")
    b.add_tube([(0.0, 0.0, 0.18), (0.0, 0.0, 1.72)], [0.068, 0.052], sides=10, col="#5C3C20", col_hi=o_hi, col_lo=o_lo, mat="wood")
    b.add_tube([(-0.46, 0.0, 1.42), (0.46, 0.0, 1.42)], [0.044, 0.044], sides=8, col=oak, col_hi=o_hi, col_lo=o_lo, mat="wood")

    # Hanging armored platelegs / greaves & articulated tasset skirt (0.24 -> 0.96m)
    for sx in (-0.15, 0.15):
        b.add_lathe([(0.092, 0.24), (0.105, 0.54), (0.118, 0.78), (0.122, 0.94)], center=(sx, 0.0, 0.0),
                    sides=10, col=plate, col_hi=p_hi, col_lo=p_lo, mat="steel")
        # Sculpted knee cop + gold trim band
        b.add_blob((sx, -0.10, 0.56), 0.075, 0.055, 0.065, subdiv=2, seed=601, col=plate, col_hi=p_hi, col_lo=p_lo, disp=0.02, mat="steel")
        b.add_lathe([(0.125, 0.91), (0.125, 0.95)], center=(sx, 0.0, 0.0), sides=10, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    # Armored waist fauld & leather sword belt w/ gleaming brass buckle
    b.add_lathe([(0.24, 0.86), (0.21, 0.98)], scale_xy=(1.12, 0.78), sides=12, col=plate, col_hi=p_hi, col_lo=p_lo, mat="steel")
    b.add_lathe([(0.222, 0.97), (0.222, 1.04)], scale_xy=(1.12, 0.78), sides=12, col="#59321A", col_hi="#854E2B", col_lo="#2E180B", mat="wood")
    b.add_box((0.0, -0.18, 1.005), (0.10, 0.04, 0.085), col=gold, col_hi=g_hi, col_lo=g_lo, bevel=0.008, mat="gold")

    # Gleaming sculpted medieval plate cuirass breastplate (1.02 -> 1.50m)
    b.add_lathe(
        [(0.20, 1.02), (0.25, 1.18), (0.28, 1.36), (0.24, 1.48), (0.14, 1.52)],
        scale_xy=(1.08, 0.74), sides=14, col=plate, col_hi=p_hi, col_lo=p_lo, mat="steel"
    )
    # Raised golden heraldic V-chevron & gorget collar trim on breastplate!
    b.add_box((-0.075, -0.205, 1.30), (0.16, 0.032, 0.042), col=gold, col_hi=g_hi, col_lo=g_lo, rot=(0.0, 0.52, 0.0), mat="gold")
    b.add_box((0.075, -0.205, 1.30), (0.16, 0.032, 0.042), col=gold, col_hi=g_hi, col_lo=g_lo, rot=(0.0, -0.52, 0.0), mat="gold")
    b.add_lathe([(0.155, 1.49), (0.145, 1.54)], sides=12, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")

    # Layered domed steel shoulder pauldrons + hanging vambrace arm guards
    for side in (-1, 1):
        b.add_blob((side * 0.34, 0.0, 1.42), 0.15, 0.14, 0.13, subdiv=2, seed=610 + side,
                   col=plate, col_hi=p_hi, col_lo=p_lo, disp=0.02, mat="steel")
        b.add_box((side * 0.37, 0.0, 1.33), (0.12, 0.24, 0.032), col=gold, col_hi=g_hi, col_lo=g_lo, rot=(0.0, side * 0.35, 0.0), mat="gold")
        b.add_lathe([(0.068, 1.00), (0.082, 1.32)], center=(side * 0.37, 0.0, 0.0), sides=10, col=plate, col_hi=p_hi, col_lo=p_lo, mat="steel")

    # Iconic knight's full helm w/ dark T-visor slit, gold brow trim & sweeping crimson horsehair plume!
    b.add_lathe([(0.135, 1.56), (0.162, 1.68), (0.158, 1.79), (0.115, 1.86), (0.02, 1.89)],
                sides=14, col=plate, col_hi=p_hi, col_lo=p_lo, mat="steel")
    b.add_box((0.0, -0.155, 1.72), (0.18, 0.035, 0.032), col=dark_st, col_hi=ds_hi, col_lo=ds_lo, mat="iron")
    b.add_box((0.0, -0.158, 1.66), (0.032, 0.035, 0.12), col=dark_st, col_hi=ds_hi, col_lo=ds_lo, mat="iron")
    b.add_lathe([(0.166, 1.75), (0.166, 1.78)], sides=14, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    # Flowing sculpted crimson knight plume crest arching back from helmet crown!
    plume_pts = [(0.0, -0.02, 1.88), (0.0, 0.08, 1.98), (0.0, 0.22, 1.94), (0.0, 0.30, 1.78), (0.0, 0.28, 1.62)]
    b.add_tube(plume_pts, [0.036, 0.062, 0.068, 0.048, 0.015], sides=8, col=crim, col_hi=c_hi, col_lo=c_lo, mat="wood")
    return b


def build_pottery_wheel():
    """9. Barbarian Village wooden potter's kick-wheel w/ lower flywheel, seat bench, water bowl & freshly thrown wet clay pot."""
    b = PropBuilder("pottery_wheel", default_mat="wood")
    oak, o_hi, o_lo = "#7D5631", "#A8794B", "#4C321A"
    dark, d_hi, d_lo = "#5C3D20", "#825932", "#362210"
    iron, i_hi, i_lo = "#424752", "#6E7788", "#1E2126"
    clay, c_hi, c_lo = "#A86642", "#D98E64", "#693A20"

    # Sturdy 4-post wooden potter's table frame around the wheel (0.0 -> 0.78m)
    wx = 0.16
    for dx in (-0.34, 0.34):
        for dy in (-0.34, 0.34):
            b.add_box((wx + dx, dy, 0.39), (0.075, 0.075, 0.78), col=dark, col_hi=d_hi, col_lo=d_lo, bevel=0.010)
    # Perimeter splash rails & lower stretchers
    for dy in (-0.34, 0.34):
        b.add_box((wx, dy, 0.16), (0.68, 0.06, 0.06), col=dark, col_hi=d_hi, col_lo=d_lo)
        b.add_box((wx, dy, 0.76), (0.76, 0.07, 0.10), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.010)
    for dx in (-0.34, 0.34):
        b.add_box((wx + dx, 0.0, 0.16), (0.06, 0.68, 0.06), col=dark, col_hi=d_hi, col_lo=d_lo)
        b.add_box((wx + dx, 0.0, 0.76), (0.07, 0.76, 0.10), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.010)
    # Recessed splash pan table deck & side tool shelf
    b.add_box((wx, 0.0, 0.70), (0.68, 0.68, 0.05), col="#694626", col_hi=o_hi, col_lo=o_lo)

    # Attached wooden potter's stool bench on the left (-X)
    b.add_box((-0.38, 0.0, 0.50), (0.34, 0.56, 0.065), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.012)
    for sy in (-0.22, 0.22):
        b.add_box((-0.48, sy, 0.25), (0.075, 0.075, 0.50), col=dark, col_hi=d_hi, col_lo=d_lo, bevel=0.010)
        b.add_box((-0.32, sy, 0.26), (0.34, 0.055, 0.055), col=dark, col_hi=d_hi, col_lo=d_lo)

    # Vertical forged iron drive shaft + heavy lower wooden/stone kick-flywheel (z=0.22m) + upper wheelhead (z=0.78m)!
    b.add_tube([(wx, 0.0, 0.02), (wx, 0.0, 0.80)], [0.036, 0.032], sides=10, col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron")
    b.add_lathe([(0.34, 0.17), (0.35, 0.21), (0.34, 0.26)], center=(wx, 0.0, 0.0), sides=16, col="#8A877F", col_hi="#AEABA2", col_lo="#575550", mat="stone")
    b.add_lathe([(0.36, 0.19), (0.36, 0.24)], center=(wx, 0.0, 0.0), sides=16, col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron")
    b.add_lathe([(0.24, 0.75), (0.25, 0.80), (0.23, 0.81)], center=(wx, 0.0, 0.0), sides=16, col="#9E7448", col_hi="#C79968", col_lo="#694827", mat="wood")

    # Freshly thrown wet gleaming terracotta clay pot right in the center of the wheelhead!
    b.add_lathe(
        [(0.095, 0.0), (0.148, 0.10), (0.135, 0.20), (0.078, 0.26), (0.105, 0.31), (0.088, 0.32), (0.068, 0.25)],
        center=(wx, 0.0, 0.81), sides=16, col=clay, col_hi=c_hi, col_lo=c_lo, mat="polished"
    )
    # Wooden water slip bowl + raw clay lump resting on front corner of frame
    b.add_lathe([(0.065, 0.0), (0.095, 0.075), (0.082, 0.080), (0.058, 0.02)],
                center=(wx + 0.24, -0.24, 0.73), sides=12, col=oak, col_hi=o_hi, col_lo=o_lo)
    b.add_lathe([(0.078, 0.055), (0.078, 0.065)], center=(wx + 0.24, -0.24, 0.73), sides=10, col="#4A88AD", col_hi="#8ACBF0", col_lo="#25506E", mat="polished")
    b.add_blob((wx + 0.24, 0.22, 0.79), 0.085, 0.075, 0.065, subdiv=2, seed=702, col="#8A7C70", col_hi="#B0A092", col_lo="#574D45", disp=0.14, mat="stone")
    return b


def build_pottery_oven():
    """10. Domed clay beehive pottery kiln w/ arched firing mouth, glowing embers, firing clay pots & smoke flue."""
    b = PropBuilder("pottery_oven", default_mat="stone")
    clay, c_hi, c_lo = "#B56A42", "#DE8E62", "#733D22"
    brick, br_hi, br_lo = "#9E5233", "#C7714C", "#5E2B18"
    stone, s_hi, s_lo = "#7D7A72", "#A3A096", "#4D4B46"
    iron, i_hi, i_lo = "#3B404A", "#687082", "#1B1E24"

    # Raised cobblestone plinth base (0.0 -> 0.26m)
    b.add_lathe([(0.68, 0.0), (0.66, 0.22), (0.69, 0.26), (0.64, 0.28)], sides=14, col=stone, col_hi=s_hi, col_lo=s_lo)
    # Chunky smooth-lathed baked terracotta beehive kiln dome (0.26 -> 1.44m)
    b.add_lathe(
        [(0.62, 0.26), (0.64, 0.56), (0.58, 0.90), (0.44, 1.18), (0.26, 1.36), (0.19, 1.44),
         (0.21, 1.66), (0.16, 1.68), (0.14, 1.48)],
        sides=16, col=clay, col_hi=c_hi, col_lo=c_lo
    )
    # Dark soot ring at chimney top + 2 wrought-iron reinforcement kiln bands
    b.add_lathe([(0.20, 1.62), (0.215, 1.68), (0.15, 1.68)], sides=14, col="#363432", col_hi="#524F4C", col_lo="#1A1918")
    for hz, rr in ((0.64, 0.642), (1.02, 0.532)):
        b.add_lathe([(rr, hz - 0.028), (rr, hz + 0.028)], sides=16, col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron")

    # Prominent arched brick kiln firing mouth facing front (-Y)
    b.add_box((-0.29, -0.56, 0.52), (0.14, 0.30, 0.48), col=brick, col_hi=br_hi, col_lo=br_lo, bevel=0.015)
    b.add_box((0.29, -0.56, 0.52), (0.14, 0.30, 0.48), col=brick, col_hi=br_hi, col_lo=br_lo, bevel=0.015)
    b.add_arch((0.0, -0.56, 0.70), span=0.48, arch_height=0.32, depth=0.32, thickness=0.12, segs=10,
               col=brick, col_hi=br_hi, col_lo=br_lo, mat="stone")
    # Extended front hearth apron shelf
    b.add_box((0.0, -0.64, 0.24), (0.76, 0.36, 0.14), col=stone, col_hi=s_hi, col_lo=s_lo, bevel=0.02)

    # Dark kiln chamber recess + rich glowing orange-red embers & tall kiln flames clearly visible inside!
    b.add_box((0.0, -0.44, 0.62), (0.48, 0.12, 0.62), col="#21120E", col_hi="#381E17", col_lo="#0C0604")
    b.add_lathe([(0.26, 0.31), (0.22, 0.38), (0.10, 0.42)], center=(0.0, -0.54, 0.0), sides=10,
                col="#D92808", col_hi="#FF7414", col_lo="#731002", mat="emit_fire", unlit=True)
    b.add_flame((-0.11, -0.53, 0.36), 0.085, 0.36, (0.02, -0.02), 0.7, "#FF3E0A", "#FFD638", sides=5)
    b.add_flame((0.02, -0.51, 0.38), 0.100, 0.44, (-0.01, -0.02), -0.5, "#FF3208", "#FFEA52", sides=6)
    b.add_flame((0.12, -0.53, 0.36), 0.078, 0.32, (-0.02, -0.01), 0.6, "#FF4A0E", "#FFC828", sides=5)
    # Finished baked terracotta pot & jug grounded firmly on the floor right beside the oven!
    b.add_lathe([(0.075, 0.0), (0.115, 0.10), (0.070, 0.22), (0.092, 0.27)],
                center=(0.64, -0.48, 0.0), sides=12, col="#C96B3A", col_hi="#F09460", col_lo="#7D3B1A", mat="polished")
    b.add_lathe([(0.058, 0.0), (0.088, 0.08), (0.048, 0.18), (0.064, 0.22)],
                center=(0.78, -0.32, 0.0), sides=10, col="#B55B30", col_hi="#DE8252", col_lo="#6E3014", mat="polished")

    # Swung-open heavy iron kiln damper door hinged on the left jamb
    b.add_box((-0.47, -0.74, 0.58), (0.34, 0.036, 0.46), col=iron, col_hi=i_hi, col_lo=i_lo, rot=(0.0, 0.0, 0.72), bevel=0.008, mat="iron")
    return b


# ===========================================================================
# 11-15. HANGING MEDIEVAL SHOP SIGNS (Grounded Oak Post + Iron Bracket + Double-Sided 3D Signboard!)
# ===========================================================================

def _build_shop_sign_base(name: str, board_col: str, board_hi: str, board_lo: str, post_col: str = "#6B4828"):
    """Shared HDOS grounded shop-sign post + scrolled wrought-iron cantilever bracket + hanging double-sided framed plaque."""
    b = PropBuilder(name, default_mat="wood")
    post_hi = scale_rgb(hex_rgb(post_col), 1.26)
    post_lo = scale_rgb(hex_rgb(post_col), 0.62)
    iron, i_hi, i_lo = "#3A3F4A", "#687082", "#1B1E24"
    gold, g_hi, g_lo = "#E0AB28", "#FFDF70", "#8F670D"

    px = -0.40  # Post sits cleanly on left side, sign hangs prominently over center/right (+X)!
    # Stone cobble collar base grounded at z=0
    b.add_lathe([(0.20, 0.0), (0.18, 0.14), (0.13, 0.22)], center=(px, 0.0, 0.0), sides=8,
                col="#7D7B74", col_hi="#A3A198", col_lo="#4D4C47", mat="stone")
    # Tall chamfered oak timber sign post (0.12 -> 2.22m) + peaked iron rain cap
    b.add_box((px, 0.0, 1.15), (0.15, 0.15, 2.08), col=post_col, col_hi=post_hi, col_lo=post_lo, taper_x=0.88, taper_y=0.88, bevel=0.018)
    b.add_lathe([(0.12, 2.18), (0.04, 2.30)], center=(px, 0.0, 0.0), sides=4, phase=math.pi * 0.25, col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron")
    # Iron mounting collar straps around post
    for cz in (1.68, 2.08):
        b.add_box((px, 0.0, cz), (0.17, 0.17, 0.06), col=iron, col_hi=i_hi, col_lo=i_lo, bevel=0.008, mat="iron")

    # Ornate wrought-iron cantilever hanging bracket extending toward +X with diagonal S-scroll brace & spear tip!
    b.add_tube([(px + 0.06, 0.0, 2.08), (0.50, 0.0, 2.08)], [0.026, 0.022], sides=8, col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron")
    b.add_box((0.54, 0.0, 2.08), (0.11, 0.036, 0.075), col=iron, col_hi=i_hi, col_lo=i_lo, rot=(0.0, 0.785, 0.0), mat="iron")
    b.add_tube([(px + 0.06, 0.0, 1.68), (px + 0.24, 0.0, 1.88), (0.12, 0.0, 2.06)], [0.020, 0.018, 0.018],
               sides=7, col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron")
    # Decorative wrought-iron scroll ring tucked inside the bracket corner
    scroll_pts = [(px + 0.24 + math.cos(a) * 0.08, 0.0, 1.98 + math.sin(a) * 0.08) for a in [i * math.pi * 0.25 for i in range(8)]]
    b.add_tube(scroll_pts, 0.013, sides=6, col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron", closed_loop=True)

    # Twin iron hanging rings / chains suspending the framed signboard (center x=0.14, z=1.58)
    sx_c, sz_c = 0.14, 1.56
    for hx in (sx_c - 0.22, sx_c + 0.22):
        b.add_tube([(hx, 0.0, 2.08), (hx, 0.0, 1.90)], [0.015, 0.015], sides=6, col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron")
        b.add_blob((hx, 0.0, 1.98), 0.026, 0.020, 0.032, subdiv=1, seed=801, col=gold, col_hi=g_hi, col_lo=g_lo, disp=0.0, mat="gold")

    # Framed double-sided wooden signboard plaque (0.68m wide x 0.62m tall x 0.06m thick)
    b.add_box((sx_c, 0.0, sz_c), (0.68, 0.060, 0.62), col=board_col, col_hi=board_hi, col_lo=board_lo, bevel=0.010)
    # Dark oak outer picture frame rails + gleaming brass corner studs
    for fz in (sz_c - 0.30, sz_c + 0.30):
        b.add_box((sx_c, 0.0, fz), (0.74, 0.082, 0.055), col="#4D3219", col_hi="#734D2A", col_lo="#291A0C", bevel=0.008)
    for fx in (sx_c - 0.34, sx_c + 0.34):
        b.add_box((fx, 0.0, sz_c), (0.055, 0.082, 0.64), col="#4D3219", col_hi="#734D2A", col_lo="#291A0C", bevel=0.008)
        for fz in (sz_c - 0.29, sz_c + 0.29):
            b.add_blob((fx, -0.044, fz), 0.018, 0.012, 0.018, subdiv=1, seed=805, col=gold, col_hi=g_hi, col_lo=g_lo, disp=0.0, mat="gold")
            b.add_blob((fx, 0.044, fz), 0.018, 0.012, 0.018, subdiv=1, seed=806, col=gold, col_hi=g_hi, col_lo=g_lo, disp=0.0, mat="gold")

    return b, sx_c, sz_c


def build_shop_sign_sword():
    """11. Hanging wrought-iron bracket w/ crimson painted wooden Sword Shop signboard (3D steel broadsword emblem on both faces)."""
    b, sx, sz = _build_shop_sign_base("shop_sign_sword", "#8F2026", "#BD3840", "#520E12")
    steel, s_hi, s_lo = "#C5D0DE", "#F7FAFF", "#727D8C"
    gold, g_hi, g_lo = "#E6B228", "#FFE678", "#946B0E"
    for side in (-1, 1):
        ey = side * 0.042
        # Diagonal gleaming steel broadsword sculpted in crisp 3D relief!
        b.add_box((sx + 0.05, ey, sz + 0.05), (0.072, 0.028, 0.36), col=steel, col_hi=s_hi, col_lo=s_lo,
                  taper_x=0.20, rot=(0.0, 0.72, 0.0), bevel=0.005, mat="steel")
        b.add_box((sx - 0.07, ey, sz - 0.07), (0.20, 0.032, 0.036), col=gold, col_hi=g_hi, col_lo=g_lo,
                  rot=(0.0, 0.72, 0.0), bevel=0.005, mat="gold")
        b.add_box((sx - 0.13, ey, sz - 0.13), (0.036, 0.030, 0.13), col="#593218", col_hi="#854E2A", col_lo="#2E180A",
                  rot=(0.0, 0.72, 0.0), mat="wood")
        b.add_blob((sx - 0.18, ey, sz - 0.18), 0.032, 0.022, 0.032, subdiv=1, seed=811, col=gold, col_hi=g_hi, col_lo=g_lo, disp=0.0, mat="gold")
    return b


def build_shop_sign_staff():
    """12. Hanging wrought-iron bracket w/ indigo Zaff's Arcane Staff Shop signboard (glowing cyan orb staff on both faces)."""
    b, sx, sz = _build_shop_sign_base("shop_sign_staff", "#263675", "#435CB0", "#131C42")
    gold, g_hi, g_lo = "#E6B228", "#FFE678", "#946B0E"
    for side in (-1, 1):
        ey = side * 0.042
        # Diagonal gnarled wooden battlestaff shaft + golden crescent cradle
        b.add_tube([(sx - 0.18, ey, sz - 0.20), (sx + 0.10, ey, sz + 0.10)], [0.022, 0.026],
                   sides=7, col="#875C34", col_hi="#B58350", col_lo="#4D3219", mat="wood")
        b.add_arch((sx + 0.13, ey, sz + 0.12), span=0.14, arch_height=0.08, depth=0.032, thickness=0.024, segs=6,
                   rot=(0.0, -2.35, 0.0), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
        # Luminous glowing cyan arcane orb floating inside the staff cradle!
        b.add_blob((sx + 0.13, ey, sz + 0.14), 0.068, 0.036, 0.068, subdiv=2, seed=821,
                   col="#0AA8FF", col_hi="#6BE4FF", col_lo="#06568F", disp=0.02, mat="emit_cyan", unlit=True)
        # Twin small golden arcane star diamonds
        for dx, dz in ((-0.14, 0.14), (0.16, -0.14)):
            b.add_box((sx + dx, ey, sz + dz), (0.055, 0.020, 0.055), col=gold, col_hi=g_hi, col_lo=g_lo,
                      rot=(0.0, 0.785, 0.0), mat="gold")
    return b


def build_shop_sign_shield():
    """13. Hanging wrought-iron bracket w/ royal-blue Falador Shield Shop signboard (white/gold kite shield on both faces)."""
    b, sx, sz = _build_shop_sign_base("shop_sign_shield", "#215099", "#427AD4", "#112B57", post_col="#8A8882")
    gold, g_hi, g_lo = "#E6B228", "#FFE678", "#946B0E"
    kite_pts = [(-0.17, 0.20), (0.17, 0.20), (0.18, 0.02), (0.10, -0.12), (0.0, -0.22), (-0.10, -0.12), (-0.18, 0.02)]
    for side in (-1, 1):
        ey = side * 0.044
        b.add_extrude_2d(kite_pts, depth=0.028, plane="XZ", center=(sx, ey, sz + 0.01),
                         col="#ECF0F5", col_hi="#FFFFFF", col_lo="#A8B4C4", mat="steel")
        b.add_box((sx, ey + side * 0.012, sz + 0.01), (0.052, 0.016, 0.34), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
        b.add_box((sx, ey + side * 0.012, sz + 0.05), (0.28, 0.016, 0.052), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
        b.add_blob((sx, ey + side * 0.018, sz + 0.05), 0.036, 0.016, 0.036, subdiv=1, seed=831, col=gold, col_hi=g_hi, col_lo=g_lo, disp=0.0, mat="gold")
    return b


def build_shop_sign_inn():
    """14. Hanging wrought-iron bracket w/ Blue Moon Inn / Rusty Anchor mug signboard (frothy tankard + golden moon on both faces)."""
    b, sx, sz = _build_shop_sign_base("shop_sign_inn", "#1D4D66", "#357899", "#0E2B3B")
    oak, o_hi, o_lo = "#9E6B38", "#CC9458", "#613E1C"
    iron, i_hi, i_lo = "#4A505C", "#788294", "#242830"
    gold, g_hi, g_lo = "#E6B228", "#FFE678", "#946B0E"
    for side in (-1, 1):
        ey = side * 0.042
        # Chunky wooden tavern beer tankard silhouette in crisp relief
        b.add_box((sx - 0.03, ey, sz - 0.04), (0.20, 0.034, 0.25), col=oak, col_hi=o_hi, col_lo=o_lo, taper_x=0.88, bevel=0.008)
        for rz in (sz - 0.12, sz + 0.03):
            b.add_box((sx - 0.03, ey + side * 0.008, rz), (0.21, 0.024, 0.032), col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron")
        # Curved mug handle
        b.add_tube([(sx + 0.06, ey, sz + 0.04), (sx + 0.15, ey, sz + 0.01), (sx + 0.15, ey, sz - 0.09), (sx + 0.07, ey, sz - 0.12)],
                   [0.018] * 4, sides=6, col=oak, col_hi=o_hi, col_lo=o_lo, mat="wood")
        # Billowing white-cream ale foam overflowing top!
        for fx, fz, fr in ((-0.08, 0.11, 0.055), (-0.01, 0.13, 0.065), (0.06, 0.10, 0.050)):
            b.add_blob((sx + fx, ey + side * 0.006, sz + fz), fr, 0.026, fr * 0.85, subdiv=2, seed=841,
                       col="#FAF4E0", col_hi="#FFFFFF", col_lo="#D6CBAE", disp=0.08, mat="polished")
        # Golden Blue Moon accent in upper corner
        b.add_blob((sx + 0.17, ey + side * 0.006, sz + 0.16), 0.045, 0.016, 0.045, subdiv=1, seed=845,
                   col=gold, col_hi=g_hi, col_lo=g_lo, disp=0.0, mat="gold")
    return b


def build_shop_sign_general():
    """15. Hanging wrought-iron bracket w/ forest-green General Store signboard (classic OSRS terracotta pot + gold coins)."""
    b, sx, sz = _build_shop_sign_base("shop_sign_general", "#2C6334", "#4A9454", "#183B1D")
    pot, p_hi, p_lo = "#C97A4A", "#F0A472", "#824926"
    gold, g_hi, g_lo = "#E6B228", "#FFE678", "#946B0E"
    for side in (-1, 1):
        ey = side * 0.042
        # Classic OSRS General Store terracotta pot profile in 3D relief
        b.add_blob((sx - 0.04, ey, sz - 0.04), 0.145, 0.032, 0.145, subdiv=2, seed=851, col=pot, col_hi=p_hi, col_lo=p_lo, disp=0.02, mat="polished")
        b.add_box((sx - 0.04, ey, sz + 0.11), (0.14, 0.042, 0.065), col=pot, col_hi=p_hi, col_lo=p_lo, bevel=0.008, mat="polished")
        b.add_box((sx - 0.04, ey, sz + 0.155), (0.19, 0.048, 0.045), col="#D98B5B", col_hi=p_hi, col_lo=p_lo, bevel=0.008, mat="polished")
        # 3 gleaming gold coins tucked beside the pot!
        for cx, cz in ((0.14, -0.14), (0.19, -0.09), (0.13, -0.06)):
            b.add_lathe([(0.044, -0.014), (0.044, 0.014)], center=(sx + cx, ey + side * 0.008, sz + cz),
                        rot=(math.pi * 0.5, 0.0, 0.0), sides=10, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    return b


# ===========================================================================
# 16-19. PORT SARIM DOCKS & KARAMJA HARBOR PROPS
# ===========================================================================

def build_dock_bollard():
    """16. Port Sarim weathered driftwood mooring bollard w/ iron cross-pin & coiled hemp hawser rope."""
    b = PropBuilder("dock_bollard", default_mat="wood")
    drift, d_hi, d_lo = "#6E553C", "#967656", "#3D2D1E"
    iron, i_hi, i_lo = "#3D424A", "#68707D", "#1C1E24"
    rope, r_hi, r_lo = "#BA9B68", "#E3C794", "#78603A"

    # Heavy weathered octagonal harbor timber piling (0.0 -> 0.90m)
    b.add_lathe(
        [(0.23, 0.0), (0.21, 0.20), (0.195, 0.78), (0.175, 0.86), (0.10, 0.90), (0.02, 0.91)],
        sides=10, col=drift, col_hi=d_hi, col_lo=d_lo
    )
    # Iron reinforcing collar ring + heavy horizontal iron mooring cross-pin driven through upper post
    b.add_lathe([(0.206, 0.72), (0.206, 0.78)], sides=10, col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron")
    b.add_tube([(-0.34, 0.0, 0.68), (0.34, 0.0, 0.68)], [0.038, 0.038], sides=8, col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron")

    # 4 thick natural hemp hawser rope turns coiled tightly around bollard waist (z=0.22..0.54m)
    wrap_pts = []
    segs = 36
    for i in range(segs + 1):
        t = i / segs
        ang = t * math.pi * 2.0 * 3.25
        rad = 0.236 + 0.012 * math.sin(t * math.pi)
        z = 0.22 + t * 0.30
        wrap_pts.append((math.cos(ang) * rad, math.sin(ang) * rad, z))
    b.add_tube(wrap_pts, [0.036] * len(wrap_pts), sides=7, col=rope, col_hi=r_hi, col_lo=r_lo, noise=0.05, seed=901)

    # Trailing loose rope neatly spiraled onto the wooden pier planks beside the bollard!
    coil_pts = [(0.23, 0.04, 0.22), (0.29, -0.08, 0.08)]
    for i in range(28):
        t = i / 27.0
        ang = t * math.pi * 2.0 * 2.2
        rad = 0.11 + t * 0.16
        coil_pts.append((0.20 + math.cos(ang) * rad, -0.24 + math.sin(ang) * rad, 0.036 + 0.012 * (1.0 - t)))
    b.add_tube(coil_pts, [0.034] * len(coil_pts), sides=7, col="#B0905D", col_hi=r_hi, col_lo=r_lo, noise=0.04, seed=902)
    return b


def build_anchor_iron():
    """17. Heavy rusted wrought-iron Admiralty ship anchor propped dramatically on pier w/ oak stock & chain links."""
    b = PropBuilder("anchor_iron", default_mat="iron")
    iron, i_hi, i_lo = "#4A4340", "#7D7068", "#211E1C"
    rust, ru_hi, ru_lo = "#7A4C36", "#AD7052", "#402418"
    oak, o_hi, o_lo = "#6E4A29", "#96693E", "#3D2815"

    # Heavy Admiralty anchor propped upright at a heroic 42-deg angle resting on its crown + lower oak stock tip!
    # Massive forged iron central shank (from bottom-right crown to raised upper-left stock)
    b.add_tube([(0.44, 0.0, 0.14), (-0.42, 0.0, 0.76)], [0.105, 0.072], sides=8, col=iron, col_hi=i_hi, col_lo=i_lo)
    # Heavy rounded crown boss at bottom (+X)
    b.add_blob((0.50, 0.0, 0.12), 0.12, 0.12, 0.11, subdiv=2, seed=911, col=rust, col_hi=ru_hi, col_lo=ru_lo, disp=0.06, mat="iron")

    # Broad sweeping curved twin crescent arms + chunky barbed triangular flukes/palms!
    for side in (-1, 1):
        arm_pts = [
            (0.46, 0.0, 0.14),
            (0.40, side * 0.28, 0.24),
            (0.20, side * 0.50, 0.38),
            (-0.04, side * 0.56, 0.52),
        ]
        b.add_tube(arm_pts, [0.088, 0.078, 0.066, 0.050], sides=8, col=iron, col_hi=i_hi, col_lo=i_lo)
        # Bold oversized barbed nautical fluke/palm clearly readable from high OSRS camera!
        b.add_extrude_2d(
            [(-0.18, 0.0), (0.14, 0.16), (0.06, 0.0), (0.14, -0.16)],
            depth=0.055, plane="XY", center=(-0.06, side * 0.56, 0.54),
            rot=(side * 0.28, -0.52, side * 0.32), col=rust, col_hi=ru_hi, col_lo=ru_lo, mat="iron"
        )

    # Heavy bolted oak cross-stock perpendicular to upper shank (angled so one end props firmly on pier!)
    b.add_box((-0.34, 0.0, 0.68), (0.16, 0.16, 0.94), col=oak, col_hi=o_hi, col_lo=o_lo,
              taper_x=0.84, taper_y=0.84, rot=(0.28, 0.44, 0.0), bevel=0.018, mat="wood")
    for dz in (-0.28, 0.28):
        b.add_box((-0.34 + dz * 0.40, -dz * 0.24, 0.68 + dz * 0.85), (0.18, 0.18, 0.055), col=iron, col_hi=i_hi, col_lo=i_lo,
                  rot=(0.28, 0.44, 0.0), mat="iron")

    # Large forged shackle ring at top + 6 tightly interlocking iron anchor chain links trailing cleanly to pier!
    shackle_c = Vector((-0.52, 0.0, 0.82))
    ring_pts = [(shackle_c.x + math.cos(a) * 0.13, shackle_c.y + math.sin(a) * 0.13, shackle_c.z + math.cos(a) * 0.04)
                for a in [i * math.pi * 0.2 for i in range(10)]]
    b.add_tube(ring_pts, 0.028, sides=7, col=iron, col_hi=i_hi, col_lo=i_lo, closed_loop=True)
    # Continuous interlocking chain path from shackle ring down to pier floor & resting along planks
    chain_path = [
        Vector((-0.58, -0.06, 0.72)),
        Vector((-0.62, -0.13, 0.59)),
        Vector((-0.65, -0.21, 0.45)),
        Vector((-0.67, -0.29, 0.31)),
        Vector((-0.68, -0.38, 0.18)),
        Vector((-0.64, -0.49, 0.09)),
        Vector((-0.54, -0.59, 0.07)),
    ]
    for k in range(len(chain_path) - 1):
        p0, p1 = chain_path[k], chain_path[k + 1]
        mid = (p0 + p1) * 0.5
        seg = p1 - p0
        half_len = seg.length * 0.68  # Overlap slightly so adjacent orthogonal links interlock tightly!
        t_dir = seg.normalized()
        up_ref = Vector((0, 0, 1)) if abs(t_dir.z) < 0.85 else Vector((1, 0, 0))
        u_dir = t_dir.cross(up_ref).normalized()
        v_dir = u_dir.cross(t_dir).normalized()
        lat = u_dir if (k % 2 == 0) else v_dir
        c_pts = []
        for i in range(12):
            a = i * (2.0 * math.pi / 12.0)
            pt = mid + t_dir * (math.cos(a) * half_len) + lat * (math.sin(a) * 0.056)
            c_pts.append((pt.x, pt.y, pt.z))
        b.add_tube(c_pts, 0.022, sides=6, col=rust if k % 2 else iron, col_hi=i_hi, col_lo=i_lo, closed_loop=True)
    return b


def build_fishing_crates():
    """18. Cluster of open slatted Port Sarim wooden fish crates overflowing w/ gleaming blue fish & draped rope net."""
    b = PropBuilder("fishing_crates", default_mat="wood")
    slat, sl_hi, sl_lo = "#87633E", "#B08558", "#543B20"
    frame, fr_hi, fr_lo = "#634628", "#8A653E", "#3B2814"
    net_c, n_hi, n_lo = "#9E8B64", "#C9B68B", "#63553A"

    def add_open_crate(cx, cy, cz, w, d, h, yaw=0.0):
        ca, sa = math.cos(yaw), math.sin(yaw)

        def xf(lx, ly, lz):
            return (cx + lx * ca - ly * sa, cy + lx * sa + ly * ca, cz + lz)

        # Bottom floor plank
        b.add_box(xf(0.0, 0.0, 0.04), (w - 0.04, d - 0.04, 0.05), col=frame, col_hi=fr_hi, col_lo=fr_lo, rot=(0, 0, yaw))
        # 4 corner posts
        for sx in (-w * 0.46, w * 0.46):
            for sy in (-d * 0.46, d * 0.46):
                b.add_box(xf(sx, sy, h * 0.5), (0.075, 0.075, h), col=frame, col_hi=fr_hi, col_lo=fr_lo, rot=(0, 0, yaw), bevel=0.008)
        # 3 horizontal slatted planks per wall with crisp visible gaps!
        for row in range(3):
            rz = 0.11 + row * ((h - 0.18) / 2.0)
            for sy in (-d * 0.47, d * 0.47):
                b.add_box(xf(0.0, sy, rz), (w, 0.036, 0.11), col=slat, col_hi=sl_hi, col_lo=sl_lo, rot=(0, 0, yaw), bevel=0.006)
            for sx in (-w * 0.47, w * 0.47):
                b.add_box(xf(sx, 0.0, rz), (0.036, d, 0.11), col=slat, col_hi=sl_hi, col_lo=sl_lo, rot=(0, 0, yaw), bevel=0.006)
        # Packed ice/fish bed inside crate
        b.add_box(xf(0.0, 0.0, h * 0.66), (w - 0.10, d - 0.10, h * 0.34), col="#42627A", col_hi="#6A94B5", col_lo="#223645", rot=(0, 0, yaw), mat="polished")

    def add_fish(pos, rot_xyz, scale=1.0, blue_variant=0):
        cols = [
            ("#3278B8", "#78C2FA", "#18416B"),
            ("#288A9E", "#6BD4E8", "#124A57"),
            ("#4E7CA8", "#9EC8ED", "#244361"),
        ]
        cm, ch, cl = cols[blue_variant % len(cols)]
        # Sleek sculpted glistening wet fish body + forked tail fin!
        b.add_blob(pos, 0.16 * scale, 0.048 * scale, 0.068 * scale, subdiv=2, seed=920 + blue_variant,
                   col=cm, col_hi=ch, col_lo=cl, disp=0.04, rot=rot_xyz, mat="polished")
        m3 = Euler(rot_xyz, "XYZ").to_matrix()
        tail_off = m3 @ Vector((-0.18 * scale, 0.0, 0.0))
        b.add_extrude_2d([(-0.07 * scale, -0.07 * scale), (0.04 * scale, 0.0), (-0.07 * scale, 0.07 * scale)],
                         depth=0.018 * scale, plane="XZ", center=(pos[0] + tail_off.x, pos[1] + tail_off.y, pos[2] + tail_off.z),
                         rot=rot_xyz, col=ch, col_hi="#C7ECFF", col_lo=cl, mat="polished")

    # Main large slatted fish crate + companion angled crate
    add_open_crate(-0.20, 0.04, 0.0, 0.78, 0.62, 0.56, yaw=0.08)
    add_open_crate(0.42, -0.14, 0.0, 0.56, 0.52, 0.44, yaw=-0.38)

    # Overflowing glistening blue fish heaped generously inside & spilling over both crates!
    fish_specs = [
        ((-0.34, 0.10, 0.56), (0.2, 0.35, 0.4), 1.10, 0),
        ((-0.12, 0.14, 0.60), (-0.1, -0.25, 1.2), 1.15, 1),
        ((-0.24, -0.06, 0.62), (0.3, 0.15, -0.6), 1.05, 2),
        ((-0.02, -0.08, 0.58), (-0.2, 0.45, 0.9), 1.12, 0),
        ((-0.40, -0.10, 0.55), (0.15, -0.35, 2.2), 1.00, 1),
        ((-0.16, 0.02, 0.66), (0.0, 0.20, 0.1), 1.18, 0),
        ((0.38, -0.10, 0.44), (0.2, -0.30, 0.8), 1.00, 1),
        ((0.48, -0.20, 0.48), (-0.25, 0.35, -0.5), 1.05, 0),
        ((0.32, -0.22, 0.46), (0.1, 0.45, 2.1), 0.96, 2),
        ((-0.08, -0.46, 0.058), (0.0, 0.0, 0.55), 1.05, 0),  # Fresh fish spilled cleanly on pier!
    ]
    for pos, rxyz, sc, bv in fish_specs:
        add_fish(pos, rxyz, sc, bv)

    # Draped woven sea-rope fishing net hanging over front-left corner of main crate + wooden cork floats!
    net_grid = [
        [(-0.56, -0.10, 0.58), (-0.42, -0.24, 0.58), (-0.26, -0.27, 0.58)],
        [(-0.62, -0.14, 0.36), (-0.46, -0.31, 0.34), (-0.28, -0.34, 0.36)],
        [(-0.66, -0.18, 0.10), (-0.48, -0.36, 0.06), (-0.30, -0.38, 0.12)],
    ]
    for row in net_grid:
        b.add_tube(row, [0.015] * len(row), sides=5, col=net_c, col_hi=n_hi, col_lo=n_lo)
    for col_i in range(3):
        b.add_tube([net_grid[r][col_i] for r in range(3)], [0.015] * 3, sides=5, col=net_c, col_hi=n_hi, col_lo=n_lo)
    for cf in ((-0.62, -0.15, 0.24), (-0.47, -0.34, 0.18), (-0.30, -0.36, 0.26)):
        b.add_blob(cf, 0.036, 0.026, 0.026, subdiv=1, seed=931, col="#C98A42", col_hi="#F0B56E", col_lo="#7D501E", disp=0.04, mat="wood")
    return b


def build_banana_crate():
    """19. Karamja Luthas's wooden export crate overflowing w/ bright sunlit yellow bananas & propped crate lid."""
    b = PropBuilder("banana_crate", default_mat="wood")
    slat, sl_hi, sl_lo = "#946A3E", "#BD8E5A", "#5C3F20"
    frame, fr_hi, fr_lo = "#6E4B28", "#966A3E", "#422B14"

    # Open-top Karamja slatted export crate (0.82m x 0.78m x 0.64m)
    w, d, h = 0.80, 0.76, 0.62
    b.add_box((0.0, 0.0, 0.04), (w - 0.04, d - 0.04, 0.05), col=frame, col_hi=fr_hi, col_lo=fr_lo)
    for sx in (-w * 0.46, w * 0.46):
        for sy in (-d * 0.46, d * 0.46):
            b.add_box((sx, sy, h * 0.5), (0.08, 0.08, h), col=frame, col_hi=fr_hi, col_lo=fr_lo, bevel=0.01)
    for row in range(3):
        rz = 0.11 + row * 0.20
        for sy in (-d * 0.47, d * 0.47):
            b.add_box((0.0, sy, rz), (w, 0.038, 0.13), col=slat, col_hi=sl_hi, col_lo=sl_lo, bevel=0.007)
        for sx in (-w * 0.47, w * 0.47):
            b.add_box((sx, 0.0, rz), (0.038, d, 0.13), col=slat, col_hi=sl_hi, col_lo=sl_lo, bevel=0.007)
    # Interior warm straw packing bed
    b.add_box((0.0, 0.0, 0.44), (w - 0.10, d - 0.10, 0.18), col="#D4B248", col_hi="#F5DC78", col_lo="#8C7122", mat="foliage")

    # Propped wooden crate lid leaning at a jaunty angle against the right side (+X)!
    b.add_box((0.52, -0.02, 0.32), (0.042, 0.72, 0.72), col=slat, col_hi=sl_hi, col_lo=sl_lo, rot=(0.0, -0.32, 0.12), bevel=0.008)
    b.add_box((0.54, -0.02, 0.32), (0.052, 0.68, 0.08), col=frame, col_hi=fr_hi, col_lo=fr_lo, rot=(0.0, -0.32, 0.12))

    # Helper for iconic sculpted curved bright-yellow Karamja banana w/ green stem & dark brown tip!
    def add_banana(origin, yaw=0.0, pitch=0.0, roll=0.0, scale=1.0):
        m = Euler((pitch, roll, yaw), "XYZ").to_matrix()
        o = Vector(origin)
        raw_pts = [
            Vector((-0.14, 0.0, -0.02)),
            Vector((-0.07, 0.035, 0.035)),
            Vector((0.02, 0.045, 0.052)),
            Vector((0.11, 0.020, 0.024)),
            Vector((0.16, -0.015, -0.022)),
        ]
        pts = [o + (m @ (p * scale)) for p in raw_pts]
        b.add_tube(pts, [0.018 * scale, 0.038 * scale, 0.042 * scale, 0.032 * scale, 0.010 * scale],
                   sides=5, col="#FFC810", col_hi="#FFF058", col_lo="#B87E04", mat="polished")
        # Tiny green stem & brown tip
        b.add_blob(pts[0], 0.016 * scale, 0.016 * scale, 0.016 * scale, subdiv=1, seed=941, col="#64992E", col_hi="#8EC94B", col_lo="#3B5E18", disp=0.0, mat="foliage")
        b.add_blob(pts[-1], 0.012 * scale, 0.012 * scale, 0.012 * scale, subdiv=1, seed=942, col="#4A3218", col_hi="#6E4D28", col_lo="#24160A", disp=0.0, mat="wood")

    # Generous overflowing mound of ~18 bright yellow Karamja bananas heaped above crate rim!
    rng = random.Random(1907)
    for ring_r, z_lvl, count in ((0.22, 0.60, 8), (0.14, 0.71, 6), (0.05, 0.80, 4)):
        for k in range(count):
            ang = k * (2.0 * math.pi / count) + z_lvl * 3.1
            bx = math.cos(ang) * ring_r + rng.uniform(-0.03, 0.03)
            by = math.sin(ang) * ring_r + rng.uniform(-0.03, 0.03)
            add_banana((bx, by, z_lvl), yaw=ang + rng.uniform(-0.6, 0.6), pitch=rng.uniform(-0.35, 0.35),
                       roll=rng.uniform(-0.4, 0.4), scale=rng.uniform(0.95, 1.18))
    # 3 loose bananas spilled right beside the crate front-left corner
    add_banana((-0.44, -0.42, 0.045), yaw=0.4, pitch=0.1, roll=0.1, scale=1.08)
    add_banana((-0.34, -0.48, 0.045), yaw=1.1, pitch=-0.05, roll=0.2, scale=1.02)
    add_banana((-0.48, -0.32, 0.055), yaw=-0.6, pitch=0.12, roll=-0.1, scale=1.05)
    return b


# ===========================================================================
# 20-24. DRAYNOR WITCH, LUMBRIDGE FARM, BLACKSMITH & GOTHIC GRAVEYARD PROPS
# ===========================================================================

def build_cauldron_witch():
    """20. Aggie's black iron tripod cauldron over glowing hearth embers w/ luminous emerald bubbling brew & stirring ladle."""
    b = PropBuilder("cauldron_witch", default_mat="iron")
    iron, i_hi, i_lo = "#2E323A", "#565E6E", "#121418"
    stone, s_hi, s_lo = "#73706A", "#96938B", "#474540"
    em_mid, em_hi, em_lo = "#0AD434", "#5EFF78", "#046E1A"

    # Ring of rough hearth stones + split firewood logs + radiant glowing red-orange embers underneath!
    for k in range(9):
        a = k * (2.0 * math.pi / 9.0)
        b.add_blob((math.cos(a) * 0.48, math.sin(a) * 0.48, 0.0), 0.14, 0.12, 0.10, subdiv=1, seed=1000 + k,
                   col=stone, col_hi=s_hi, col_lo=s_lo, disp=0.18, flat_bottom=True, mat="stone")
    for k in range(4):
        a = k * (math.pi * 0.5) + 0.35
        ca, sa = math.cos(a), math.sin(a)
        b.add_tube([(ca * 0.44, sa * 0.44, 0.05), (-ca * 0.24, -sa * 0.24, 0.14)], [0.055, 0.045], sides=6,
                   col="#4A2E1A", col_hi="#6E462A", col_lo="#211208", mat="wood")
    b.add_lathe([(0.34, 0.02), (0.28, 0.08), (0.12, 0.12)], sides=10,
                col="#E63C10", col_hi="#FF9624", col_lo="#8A1A06", mat="emit_fire", unlit=True)
    for fx, fy in ((-0.16, -0.14), (0.16, -0.10), (0.0, 0.18)):
        b.add_flame((fx, fy, 0.09), 0.075, 0.24, (fx * 0.12, fy * 0.12), 0.7, "#FF5210", "#FFE854", sides=5)

    # Heavy pot-bellied wrought-iron witch's cauldron on 3 stubby splayed tripod legs
    for k in range(3):
        a = k * (2.0 * math.pi / 3.0) + 0.4
        ca, sa = math.cos(a), math.sin(a)
        b.add_tube([(ca * 0.28, sa * 0.28, 0.28), (ca * 0.34, sa * 0.34, 0.0)], [0.058, 0.042], sides=7, col=iron, col_hi=i_hi, col_lo=i_lo)
    b.add_lathe(
        [(0.06, 0.18), (0.28, 0.22), (0.43, 0.38), (0.45, 0.56), (0.39, 0.72), (0.36, 0.78),
         (0.42, 0.83), (0.40, 0.86), (0.33, 0.82), (0.32, 0.72)],
        sides=16, col=iron, col_hi=i_hi, col_lo=i_lo
    )
    # Twin forged side iron bail ring handles
    for side in (-1, 1):
        b.add_box((side * 0.43, 0.0, 0.66), (0.06, 0.06, 0.08), col=iron, col_hi=i_hi, col_lo=i_lo)
        h_pts = [(side * (0.45 + 0.04 * math.sin(a)), math.cos(a) * 0.09, 0.58 + math.sin(a) * 0.08) for a in [i * math.pi * 0.25 for i in range(8)]]
        b.add_tube(h_pts, 0.018, sides=6, col=iron, col_hi=i_hi, col_lo=i_lo, closed_loop=True)

    # Vivid glowing emerald witch potion surface + 7 rising effervescent glowing emerald bubbles!
    b.add_lathe([(0.34, 0.76), (0.32, 0.785)], sides=14, col=em_mid, col_hi=em_hi, col_lo=em_lo, mat="emit_emerald", unlit=True)
    for bx, by, bz, br, s in [
        (-0.14, -0.08, 0.81, 0.075, 1020),
        (0.12, 0.06, 0.82, 0.068, 1021),
        (0.02, -0.16, 0.80, 0.052, 1022),
        (-0.08, 0.14, 0.81, 0.060, 1023),
        (0.18, -0.10, 0.80, 0.046, 1024),
        (-0.02, 0.02, 0.88, 0.056, 1025),
        (0.09, -0.04, 0.94, 0.042, 1026),
    ]:
        b.add_blob((bx, by, bz), br, br, br * 0.92, subdiv=2, seed=s, col=em_mid, col_hi=em_hi, col_lo=em_lo, disp=0.05, mat="emit_emerald", unlit=True)

    # Gnarled wooden witch's stirring ladle resting diagonally out of the bubbling emerald brew!
    b.add_tube([(0.05, -0.02, 0.72), (0.22, 0.08, 0.96), (0.36, 0.14, 1.18)], [0.024, 0.022, 0.026],
               sides=7, col="#6E4A28", col_hi="#94683E", col_lo="#3D2712", noise=0.06, seed=1030, mat="wood")
    return b


def build_scarecrow():
    """21. Lumbridge wheat farm straw-stuffed scarecrow w/ patched burlap tunic, bursting straw cuffs & floppy farmer hat."""
    b = PropBuilder("scarecrow", default_mat="wood")
    wood, w_hi, w_lo = "#6E4B2A", "#946A3E", "#402A15"
    straw, st_hi, st_lo = "#E5C24A", "#FFF085", "#9E7E22"
    tunic, tu_hi, tu_lo = "#486E32", "#6E9E4E", "#29421B"
    hat, ha_hi, ha_lo = "#573C24", "#7D5938", "#301F12"

    # Small soil mound & scattered farm wheat tufts at base (z=0)
    b.add_blob((0.0, 0.0, 0.0), 0.34, 0.32, 0.12, subdiv=2, seed=1101, col="#6E5236", col_hi="#8F6E4A", col_lo="#422E1C", disp=0.14, flat_bottom=True, mat="stone")
    # Crooked oak mounting stake (0.0 -> 1.65m) + slightly tilted horizontal arm crossbar
    b.add_tube([(0.0, 0.0, 0.02), (0.03, -0.02, 0.82), (-0.02, 0.01, 1.64)], [0.055, 0.048, 0.042], sides=8, col=wood, col_hi=w_hi, col_lo=w_lo)
    b.add_tube([(-0.66, 0.0, 1.38), (0.0, 0.0, 1.42), (0.68, 0.02, 1.34)], [0.034, 0.042, 0.032], sides=7, col=wood, col_hi=w_hi, col_lo=w_lo)

    # Stuffed forest-green farm tunic torso + colorful ochre cloth patch + thick hemp rope belt
    b.add_lathe(
        [(0.28, 0.80), (0.24, 0.98), (0.19, 1.06), (0.26, 1.24), (0.28, 1.44), (0.14, 1.54)],
        scale_xy=(1.08, 0.78), sides=12, col=tunic, col_hi=tu_hi, col_lo=tu_lo
    )
    b.add_box((-0.11, -0.19, 1.24), (0.14, 0.035, 0.14), col="#BA8A38", col_hi="#E6B458", col_lo="#78541C", rot=(0.0, 0.0, 0.14), bevel=0.006)
    b.add_lathe([(0.205, 1.02), (0.215, 1.06), (0.205, 1.10)], scale_xy=(1.08, 0.78), sides=12, col="#B89964", col_hi="#E0C38E", col_lo="#755E3A")
    # Outstretched baggy tunic sleeves draping along the crossbar
    b.add_tube([(-0.22, 0.0, 1.40), (-0.54, 0.0, 1.36)], [0.115, 0.088], sides=8, col=tunic, col_hi=tu_hi, col_lo=tu_lo)
    b.add_tube([(0.22, 0.0, 1.40), (0.56, 0.02, 1.33)], [0.115, 0.088], sides=8, col=tunic, col_hi=tu_hi, col_lo=tu_lo)

    # Bursting golden straw tufts sticking out of sleeve cuffs, tunic hem & collar!
    for side in (-1, 1):
        base_x = side * 0.56
        base_z = 1.35 if side < 0 else 1.33
        for k in range(6):
            a = k * (math.pi / 3.0)
            b.add_tube(
                [(base_x, 0.0, base_z), (base_x + side * 0.18, math.cos(a) * 0.09, base_z + math.sin(a) * 0.08 - 0.04)],
                [0.022, 0.006], sides=5, col=straw, col_hi=st_hi, col_lo=st_lo, mat="foliage"
            )
    for k in range(10):
        a = k * (2.0 * math.pi / 10.0)
        b.add_tube(
            [(math.cos(a) * 0.22, math.sin(a) * 0.16, 0.84), (math.cos(a) * 0.28, math.sin(a) * 0.21, 0.62)],
            [0.026, 0.007], sides=5, col=straw, col_hi=st_hi, col_lo=st_lo, mat="foliage"
        )

    # Plump burlap sack head (jauntily tilted!) w/ stitched charcoal button eyes & crooked grin
    b.add_blob((0.0, 0.0, 1.68), 0.175, 0.165, 0.185, subdiv=2, seed=1110,
               col="#C9B284", col_hi="#EDE0BC", col_lo="#877450", disp=0.07, rot=(0.05, 0.14, -0.08), mat="wood")
    for ex in (-0.065, 0.065):
        b.add_blob((ex, -0.155, 1.71), 0.024, 0.016, 0.024, subdiv=1, seed=1115, col="#222020", col_hi="#454242", col_lo="#0C0B0B", disp=0.0, mat="stone")
    b.add_box((0.0, -0.158, 1.63), (0.11, 0.022, 0.022), col="#262220", col_hi="#47403C", col_lo="#0E0C0B", rot=(0.0, 0.12, 0.0), mat="stone")

    # Iconic tilted broad-brimmed floppy brown farmer's hat w/ crimson ribbon band!
    hat_rot = (-0.14, 0.18, 0.10)
    b.add_lathe(
        [(0.34, 0.0), (0.28, 0.045), (0.18, 0.065), (0.16, 0.22), (0.10, 0.30), (0.02, 0.34)],
        center=(0.02, 0.01, 1.80), rot=hat_rot, sides=14, col=hat, col_hi=ha_hi, col_lo=ha_lo
    )
    b.add_lathe([(0.178, 0.068), (0.174, 0.115)], center=(0.02, 0.01, 1.80), rot=hat_rot, sides=14,
                col="#B02428", col_hi="#E0464B", col_lo="#691114")
    return b


def build_beehive():
    """22. Classic medieval woven coiled-straw skep beehive on rustic 4-legged oak garden stand w/ perched bees."""
    b = PropBuilder("beehive", default_mat="foliage")
    oak, o_hi, o_lo = "#785330", "#A37548", "#472E18"
    dark, d_hi, d_lo = "#593B1F", "#805832", "#331F0E"
    straw1, s1_hi, s1_lo = "#DFBD4A", "#FAEA84", "#997B20"
    straw2, s2_hi, s2_lo = "#CCA83B", "#EDCE64", "#876A1A"

    # Rustic 4-legged splayed oak garden stand (0.0 -> 0.46m) + thick circular hive landing board
    for k in range(4):
        a = k * (math.pi * 0.5) + math.pi * 0.25
        ca, sa = math.cos(a), math.sin(a)
        b.add_tube([(ca * 0.32, sa * 0.32, 0.0), (ca * 0.24, sa * 0.24, 0.46)], [0.044, 0.040], sides=7, col=dark, col_hi=d_hi, col_lo=d_lo, mat="wood")
    b.add_box((0.0, 0.0, 0.18), (0.50, 0.055, 0.055), col=dark, col_hi=d_hi, col_lo=d_lo, mat="wood")
    b.add_box((0.0, 0.0, 0.18), (0.055, 0.50, 0.055), col=dark, col_hi=d_hi, col_lo=d_lo, mat="wood")
    b.add_lathe([(0.39, 0.44), (0.40, 0.49), (0.38, 0.50)], sides=14, col=oak, col_hi=o_hi, col_lo=o_lo, mat="wood")
    # Projecting wooden bee landing ledge on front (-Y)
    b.add_box((0.0, -0.37, 0.47), (0.28, 0.16, 0.045), col="#8A6138", col_hi=o_hi, col_lo=o_lo, bevel=0.008, mat="wood")

    # 10 stacked coiled golden woven-straw skep dome rings (0.50 -> 1.16m)
    coil_specs = [
        (0.535, 0.310, 0.044),
        (0.605, 0.328, 0.044),
        (0.675, 0.332, 0.043),
        (0.745, 0.320, 0.042),
        (0.812, 0.296, 0.041),
        (0.876, 0.260, 0.040),
        (0.936, 0.214, 0.039),
        (0.992, 0.162, 0.038),
        (1.044, 0.105, 0.036),
        (1.092, 0.052, 0.034),
    ]
    for idx, (cz, rad, tube_r) in enumerate(coil_specs):
        pts = [(math.cos(i * math.pi / 6.0) * rad, math.sin(i * math.pi / 6.0) * rad, cz) for i in range(12)]
        c_m, c_h, c_l = (straw1, s1_hi, s1_lo) if (idx % 2 == 0) else (straw2, s2_hi, s2_lo)
        b.add_tube(pts, tube_r, sides=6, col=c_m, col_hi=c_h, col_lo=c_l, noise=0.05, seed=1200 + idx, mat="foliage", closed_loop=True)
    # Knotted woven straw top finial cap
    b.add_lathe([(0.055, 1.10), (0.042, 1.17), (0.012, 1.20)], sides=8, col=straw2, col_hi=s2_hi, col_lo=s2_lo, mat="foliage")

    # Dark arched bee entrance notch at bottom front (-Y) + glossy golden honey drip!
    b.add_box((0.0, -0.325, 0.56), (0.14, 0.08, 0.12), col="#21170E", col_hi="#38281A", col_lo="#0C0805", bevel=0.025, mat="wood")
    b.add_blob((0.05, -0.365, 0.505), 0.038, 0.028, 0.018, subdiv=1, seed=1220, col="#F5B418", col_hi="#FFE86B", col_lo="#A86E06", disp=0.08, mat="polished")

    # 3 charming plump striped golden-and-black honeybees perched right on the landing board & skep arch!
    for bx, by, bz, yaw in ((-0.07, -0.40, 0.51, 0.3), (0.08, -0.42, 0.51, -0.4), (0.0, -0.355, 0.65, 0.1)):
        b.add_blob((bx, by, bz), 0.020, 0.032, 0.018, subdiv=1, seed=1230, col="#FFD426", col_hi="#FFF580", col_lo="#B88808", disp=0.0, rot=(0, 0, yaw), mat="polished")
        b.add_box((bx, by, bz), (0.044, 0.014, 0.036), col="#1F1D1B", col_hi="#3B3835", col_lo="#0A0908", rot=(0, 0, yaw), mat="wood")
        for ws in (-1, 1):
            b.add_box((bx + ws * 0.024, by + 0.005, bz + 0.016), (0.028, 0.016, 0.005), col="#EAF4FA", col_hi="#FFFFFF", col_lo="#B8CDD9", rot=(0.2, ws * 0.4, yaw), mat="polished")
    return b


def build_forge_bellows():
    """23. Heavy medieval leather-and-oak blacksmith forge bellows on timber stand w/ brass rivets, rocking lever & iron blast nozzle."""
    b = PropBuilder("forge_bellows", default_mat="wood")
    oak, o_hi, o_lo = "#734D2A", "#9E6E42", "#422914"
    dark, d_hi, d_lo = "#52351C", "#78512E", "#2C1B0C"
    leather, l_hi, l_lo = "#6E3A22", "#995738", "#3D1D0F"
    iron, i_hi, i_lo = "#3E434D", "#6C7585", "#1C1F24"
    gold, g_hi, g_lo = "#E0AB28", "#FFDF70", "#8F670D"

    # Sturdy timber A-frame forge trestle stand supporting the bellows horizontally (0.0 -> 0.56m)
    for sx in (-0.36, 0.36):
        b.add_box((sx, 0.08, 0.05), (0.10, 0.78, 0.10), col=dark, col_hi=d_hi, col_lo=d_lo, bevel=0.012)
        b.add_box((sx, -0.14, 0.32), (0.09, 0.09, 0.50), col=oak, col_hi=o_hi, col_lo=o_lo, rot=(0.20, 0.0, 0.0), bevel=0.010)
        b.add_box((sx, 0.30, 0.32), (0.09, 0.09, 0.50), col=oak, col_hi=o_hi, col_lo=o_lo, rot=(-0.20, 0.0, 0.0), bevel=0.010)
    b.add_box((0.0, 0.08, 0.50), (0.82, 0.10, 0.09), col=dark, col_hi=d_hi, col_lo=d_lo, bevel=0.010)
    # Taller rear rocker stanchion post on right side + overhead rocking pump pole & wooden pull handle!
    b.add_box((0.36, 0.24, 0.62), (0.09, 0.09, 1.06), col=dark, col_hi=d_hi, col_lo=d_lo, bevel=0.010)
    b.add_tube([(0.0, 0.24, 0.96), (0.36, 0.24, 1.08), (0.64, 0.24, 1.02)], [0.028, 0.032, 0.026], sides=7, col=oak, col_hi=o_hi, col_lo=o_lo)
    b.add_tube([(0.62, 0.24, 1.02), (0.62, 0.24, 0.64)], [0.012, 0.012], sides=6, col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron")
    b.add_lathe([(0.024, 0.54), (0.036, 0.60), (0.026, 0.68)], center=(0.62, 0.24, 0.0), sides=8, col="#8A5E34", col_hi=o_hi, col_lo=o_lo)
    b.add_tube([(0.0, 0.24, 0.96), (0.0, 0.24, 0.80)], [0.016, 0.016], sides=6, col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron")

    # Iconic pear-shaped bellows boards (top tilted open +14 deg toward rear +Y, bottom flat at z=0.52m, tapering to front -Y nozzle!)
    pear_pts = [
        (-0.08, -0.44), (0.08, -0.44), (0.28, -0.10), (0.36, 0.18),
        (0.28, 0.44), (0.10, 0.54), (-0.10, 0.54), (-0.28, 0.44),
        (-0.36, 0.18), (-0.28, -0.10),
    ]
    # Bottom oak paddle board (z=0.52)
    b.add_extrude_2d(pear_pts, depth=0.06, plane="XY", center=(0.0, 0.02, 0.52), col=oak, col_hi=o_hi, col_lo=o_lo)
    # 3 deeply pleated chestnut-brown accordion leather fold layers sandwiched cleanly between boards!
    for k in range(3):
        t = (k + 0.5) / 3.0
        sc = 0.90 if (k % 2 == 0) else 0.78
        l_pts = [(px * sc, py * sc) for px, py in pear_pts]
        tilt = 0.22 * t
        lz = 0.56 + 0.18 * t
        b.add_extrude_2d(l_pts, depth=0.075, plane="XY", center=(0.0, 0.02, lz), rot=(tilt, 0.0, 0.0),
                         col=leather, col_hi=l_hi, col_lo=l_lo, smooth=True, mat="wood")
    # Top tilted oak paddle board studded around perimeter with gleaming brass upholstery rivets!
    b.add_extrude_2d(pear_pts, depth=0.06, plane="XY", center=(0.0, 0.02, 0.76), rot=(0.26, 0.0, 0.0), col=oak, col_hi=o_hi, col_lo=o_lo)
    m_top = Euler((0.26, 0.0, 0.0), "XYZ").to_matrix()
    for px, py in pear_pts:
        rp = Vector((0.0, 0.02, 0.76)) + (m_top @ Vector((px * 0.88, py * 0.88, 0.036)))
        b.add_blob(rp, 0.020, 0.020, 0.015, subdiv=1, seed=1301, col=gold, col_hi=g_hi, col_lo=g_lo, disp=0.0, mat="gold")

    # Tapered riveted wrought-iron blast nozzle pipe jutting forward toward -Y!
    b.add_lathe([(0.095, 0.0), (0.070, 0.14), (0.044, 0.44), (0.036, 0.46)],
                center=(0.0, -0.40, 0.56), rot=(math.pi * 0.5, 0.0, 0.0), sides=12, col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron")
    b.add_lathe([(0.105, -0.02), (0.105, 0.04)], center=(0.0, -0.40, 0.56), rot=(math.pi * 0.5, 0.0, 0.0),
                sides=12, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    return b


def build_gravestone_angel():
    """24. Carved weathered gothic winged angel graveyard monument for Lumbridge & Draynor cemeteries (2.18m tall)."""
    b = PropBuilder("gravestone_angel", default_mat="stone")
    gran, g_hi, g_lo = "#7D7C76", "#A6A59C", "#484742"
    pale, p_hi, p_lo = "#9E9C94", "#CCCAC0", "#5C5B55"
    moss, m_hi, m_lo = "#4A7830", "#70A64A", "#2B4A1B"

    # Two-tier stepped weathered granite monument plinth (0.0 -> 0.44m) w/ moss patches
    b.add_box((0.0, 0.0, 0.10), (0.98, 0.74, 0.20), col="#6E6D68", col_hi=g_hi, col_lo=g_lo, bevel=0.026)
    b.add_box((0.0, 0.0, 0.30), (0.78, 0.58, 0.22), col=gran, col_hi=g_hi, col_lo=g_lo, taper_x=0.94, taper_y=0.94, bevel=0.024)
    # Soft sunlit graveyard moss patches clinging to plinth corners
    b.add_blob((-0.36, -0.26, 0.22), 0.14, 0.10, 0.045, subdiv=2, seed=1401, col=moss, col_hi=m_hi, col_lo=m_lo, disp=0.18, mat="foliage")
    b.add_blob((0.32, 0.22, 0.22), 0.12, 0.10, 0.04, subdiv=1, seed=1402, col=moss, col_hi=m_hi, col_lo=m_lo, disp=0.18, mat="foliage")

    # Carved gothic pedestal altar block w/ recessed dark-stone inscription plaque & cornice (0.41 -> 1.06m)
    b.add_box((0.0, 0.0, 0.70), (0.60, 0.44, 0.58), col=gran, col_hi=g_hi, col_lo=g_lo, bevel=0.020)
    b.add_box((0.0, -0.225, 0.70), (0.40, 0.025, 0.38), col="#595853", col_hi="#787670", col_lo="#33322F", bevel=0.008)
    # Carved cross relief inside inscription plaque
    b.add_box((0.0, -0.24, 0.70), (0.045, 0.018, 0.24), col=pale, col_hi=p_hi, col_lo=p_lo)
    b.add_box((0.0, -0.24, 0.75), (0.16, 0.018, 0.045), col=pale, col_hi=p_hi, col_lo=p_lo)
    b.add_box((0.0, 0.0, 1.02), (0.68, 0.50, 0.09), col=pale, col_hi=p_hi, col_lo=p_lo, bevel=0.020)

    # Sculpted draped stone angel figure standing on pedestal (1.06 -> 2.04m)
    b.add_lathe(
        [(0.23, 1.06), (0.20, 1.24), (0.17, 1.44), (0.19, 1.62), (0.16, 1.74), (0.10, 1.79)],
        scale_xy=(1.04, 0.84), sides=12, col=pale, col_hi=p_hi, col_lo=p_lo
    )
    # Vertical draped stone robe folds around skirt
    for k in range(6):
        a = k * (math.pi / 3.0) + 0.25
        ca, sa = math.cos(a), math.sin(a)
        b.add_tube([(ca * 0.21, sa * 0.17, 1.08), (ca * 0.15, sa * 0.13, 1.56)], [0.036, 0.024], sides=6, col=gran, col_hi=p_hi, col_lo=g_lo)
    # Bowed praying arms & clasped hands
    for side in (-1, 1):
        b.add_tube([(side * 0.18, 0.0, 1.68), (side * 0.14, -0.14, 1.54), (side * 0.04, -0.18, 1.60)],
                   [0.056, 0.048, 0.042], sides=7, col=pale, col_hi=p_hi, col_lo=p_lo)
    # Draped hood & bowed serene stone head + carved stone halo ring!
    b.add_blob((0.0, -0.02, 1.88), 0.105, 0.112, 0.125, subdiv=2, seed=1410, col=pale, col_hi=p_hi, col_lo=p_lo, disp=0.03, rot=(0.22, 0.0, 0.0))
    b.add_arch((0.0, 0.02, 1.82), span=0.22, arch_height=0.18, depth=0.14, thickness=0.042, segs=8, col=gran, col_hi=p_hi, col_lo=g_lo, mat="stone")
    halo_pts = [(math.cos(a) * 0.15, 0.08, 1.98 + math.sin(a) * 0.15) for a in [i * math.pi / 6.0 for i in range(12)]]
    b.add_tube(halo_pts, 0.018, sides=6, col=pale, col_hi=p_hi, col_lo=p_lo, closed_loop=True)

    # Two sweeping layered feathered gothic stone angel wings soaring up to 2.18m!
    wing_outer = [
        (0.06, 0.0),
        (0.18, 0.34),
        (0.40, 0.56),
        (0.55, 0.48),
        (0.52, 0.24),
        (0.42, -0.04),
        (0.28, -0.28),
        (0.14, -0.34),
        (0.06, -0.16),
    ]
    wing_inner = [
        (0.08, 0.02),
        (0.18, 0.26),
        (0.36, 0.40),
        (0.44, 0.22),
        (0.32, -0.10),
        (0.16, -0.20),
    ]
    for side in (-1, 1):
        wo = [(side * x, z) for x, z in wing_outer]
        wi = [(side * x, z) for x, z in wing_inner]
        if side < 0:
            wo.reverse()
            wi.reverse()
        b.add_extrude_2d(wo, depth=0.068, plane="XZ", center=(0.0, 0.16, 1.64), rot=(0.08, 0.0, side * -0.26),
                         col=pale, col_hi=p_hi, col_lo=p_lo, smooth=True, mat="stone")
        b.add_extrude_2d(wi, depth=0.044, plane="XZ", center=(0.0, 0.12, 1.62), rot=(0.08, 0.0, side * -0.26),
                         col="#B8B6AE", col_hi="#DEDCD2", col_lo=g_lo, smooth=True, mat="stone")
    return b


# ===========================================================================
# COMPLETE REGISTRY OF ALL 24 NEW HDOS INTERIOR & TOWN PROP MODELS
# ===========================================================================
PROP_REGISTRY = [
    ("bar_counter",        "interior", "ground_center_front_posZ", build_bar_counter),
    ("beer_keg",           "prop",     "ground_center_front_posZ", build_beer_keg),
    ("dining_table_feast", "interior", "ground_center",            build_dining_table_feast),
    ("bed_medieval",       "interior", "ground_center_front_posZ", build_bed_medieval),
    ("wardrobe",           "interior", "ground_center_front_posZ", build_wardrobe),
    ("grandfather_clock",  "interior", "ground_center_front_posZ", build_grandfather_clock),
    ("weapon_rack",        "interior", "ground_center_front_posZ", build_weapon_rack),
    ("armor_stand",        "interior", "ground_center_front_posZ", build_armor_stand),
    ("pottery_wheel",      "station",  "ground_center",            build_pottery_wheel),
    ("pottery_oven",       "station",  "ground_center_front_posZ", build_pottery_oven),
    ("shop_sign_sword",    "prop",     "ground_center_front_posZ", build_shop_sign_sword),
    ("shop_sign_staff",    "prop",     "ground_center_front_posZ", build_shop_sign_staff),
    ("shop_sign_shield",   "prop",     "ground_center_front_posZ", build_shop_sign_shield),
    ("shop_sign_inn",      "prop",     "ground_center_front_posZ", build_shop_sign_inn),
    ("shop_sign_general",  "prop",     "ground_center_front_posZ", build_shop_sign_general),
    ("dock_bollard",       "prop",     "ground_center",            build_dock_bollard),
    ("anchor_iron",        "prop",     "ground_center",            build_anchor_iron),
    ("fishing_crates",     "prop",     "ground_center",            build_fishing_crates),
    ("banana_crate",       "prop",     "ground_center",            build_banana_crate),
    ("cauldron_witch",     "station",  "ground_center",            build_cauldron_witch),
    ("scarecrow",          "prop",     "ground_center_front_posZ", build_scarecrow),
    ("beehive",            "prop",     "ground_center",            build_beehive),
    ("forge_bellows",      "prop",     "ground_center_front_posZ", build_forge_bellows),
    ("gravestone_angel",   "prop",     "ground_center_front_posZ", build_gravestone_angel),
]


# ---------------------------------------------------------------------------
# Strict GLB Binary Validator (Checks EVERY float in POSITION & NORMAL for NaN/Inf!)
# ---------------------------------------------------------------------------
def inspect_and_validate_glb(path: str):
    with open(path, "rb") as f:
        data = f.read()

    magic, version, length = struct.unpack_from("<4sII", data, 0)
    assert magic == b"glTF" and version == 2, f"Invalid GLB header in {path}"
    assert length == len(data), f"GLB length mismatch in {path}"

    json_len, json_type = struct.unpack_from("<I4s", data, 12)
    assert json_type == b"JSON", f"Expected JSON chunk in {path}"
    gltf = json.loads(data[20:20 + json_len].decode("utf-8"))

    bin_off = 20 + json_len
    bin_len, bin_type = struct.unpack_from("<I4s", data, bin_off)
    assert bin_type == b"BIN\x00", f"Expected BIN chunk in {path}"
    bin_blob = data[bin_off + 8:bin_off + 8 + bin_len]

    prims = gltf["meshes"][0]["primitives"]
    assert len(prims) >= 1, f"No primitives in {path}"

    bmin = [1e9, 1e9, 1e9]
    bmax = [-1e9, -1e9, -1e9]
    tri_count = 0
    vert_count = 0
    nan_count = 0

    for prim in prims:
        attrs = prim["attributes"]
        for req in ("POSITION", "NORMAL", "COLOR_0"):
            assert req in attrs, f"Missing attribute {req} in {path}"

        # Deep binary scan of every float in POSITION and NORMAL accessors
        for attr_name in ("POSITION", "NORMAL"):
            acc = gltf["accessors"][attrs[attr_name]]
            bv = gltf["bufferViews"][acc["bufferView"]]
            stride = bv.get("byteStride", 12)
            base = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
            for i in range(acc["count"]):
                fx, fy, fz = struct.unpack_from("<fff", bin_blob, base + i * stride)
                if math.isnan(fx) or math.isnan(fy) or math.isnan(fz) or math.isinf(fx) or math.isinf(fy) or math.isinf(fz):
                    nan_count += 1

        pos_acc = gltf["accessors"][attrs["POSITION"]]
        pmin, pmax = pos_acc["min"], pos_acc["max"]
        for k in range(3):
            assert not (math.isnan(pmin[k]) or math.isinf(pmin[k])), f"NaN/Inf min in {path}"
            assert not (math.isnan(pmax[k]) or math.isinf(pmax[k])), f"NaN/Inf max in {path}"
            if pmin[k] < bmin[k]:
                bmin[k] = pmin[k]
            if pmax[k] > bmax[k]:
                bmax[k] = pmax[k]
        vert_count += pos_acc["count"]
        tri_count += gltf["accessors"][prim["indices"]]["count"] // 3

    assert nan_count == 0, f"Found {nan_count} NaN/Inf floats in {path}"
    assert abs(bmin[1]) <= 0.005, f"Pivot not grounded at y=0 in {path}: boundsMin[1]={bmin[1]}"

    bmin = [round(v, 4) for v in bmin]
    bmax = [round(v, 4) for v in bmax]
    size = [round(bmax[i] - bmin[i], 4) for i in range(3)]
    mat_names = [m.get("name", "?") for m in gltf.get("materials", [])]

    return {
        "boundsMin": bmin,
        "boundsMax": bmax,
        "size": size,
        "triangles": tri_count,
        "vertices": vert_count,
        "primitives": len(prims),
        "materials": mat_names,
        "bytes": os.path.getsize(path),
    }


# ---------------------------------------------------------------------------
# Main Export Loop
# ---------------------------------------------------------------------------
def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    manifest = {
        "version": 2,
        "pack": "props",
        "style": "HDOS_2008_2010_PBR",
        "generator": "tools/blender/pack_props.py (Blender 4.5.9 LTS, 38-deg AutoSmooth + Multi-Slot PBR)",
        "coordinateSystem": "glTF_Y_UP (1 unit = 1.0m = 1 OSRS tile; 1 plane = 2.80m)",
        "materialPipeline": "HDOS Smooth PBR Vertex-Color (BYTE_COLOR CORNER color_srgb, Roughness 0.22-0.88, Metallic 0.0-0.86, hue-accurate Emission)",
        "count": 0,
        "models": {},
    }

    total_tris = 0
    total_bytes = 0

    for name, category, pivot, builder_fn in PROP_REGISTRY:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        builder = builder_fn()
        obj, mat_keys = builder.build_object()
        bpy.context.scene.collection.objects.link(obj)
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)

        out_glb = os.path.join(OUT_DIR, f"{name}.glb")
        bpy.ops.export_scene.gltf(
            filepath=out_glb,
            export_format="GLB",
            export_yup=True,
            export_apply=True,
            export_materials="EXPORT",
            export_vertex_color="MATERIAL",
            export_all_vertex_colors=False,
            export_normals=True,
            export_texcoords=False,
            export_skins=False,
            export_animations=False,
            export_lights=False,
            export_cameras=False,
        )

        stats = inspect_and_validate_glb(out_glb)
        total_tris += stats["triangles"]
        total_bytes += stats["bytes"]
        manifest["models"][name] = {
            "file": f"{name}.glb",
            "path": f"/assets/models/world/{name}.glb",
            "category": category,
            "pivot": pivot,
            **stats,
        }
        print(
            f"[OK] {name:22s} | tris={stats['triangles']:4d} | prims={stats['primitives']} "
            f"| minY={stats['boundsMin'][1]:+.4f} | size={stats['size']} | {stats['bytes']:6d} B"
        )

    manifest["count"] = len(manifest["models"])
    manifest["totalTriangles"] = total_tris
    manifest["totalBytes"] = total_bytes

    with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
    print(
        f"\nSUCCESS: Exported & validated {manifest['count']} HDOS prop .glb models "
        f"({total_tris} total tris, {total_bytes / 1024:.1f} KB, 0 NaNs, all pivots y=0) -> {MANIFEST_PATH}"
    )


if __name__ == "__main__":
    main()
