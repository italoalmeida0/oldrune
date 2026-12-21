#!/usr/bin/env python3
"""
Gielinor 2007 — HDOS (2008-2010 RS HD) 3D Ground Loot & Hero Equipment .glb Builder
===================================================================================
Run with:
  blender --background --python tools/blender/pack_items.py

Optional studio sheet render (imports all 30 exported .glb files and renders Cycles previews):
  blender --background --python tools/blender/pack_items.py -- --sheet /path/to/sheet.png

Outputs (30 validated HDOS .glb files + manifest.json):
  public/assets/models/items/<id>.glb
  public/assets/models/items/manifest.json

Pipeline (Blender 4.5.9 LTS verified — Board #88):
- BYTE_COLOR CORNER color_srgb vertex colors wired via ShaderNodeVertexColor('Color') -> Principled BSDF Base Color
- Smooth shading + 38-degree EDGE_SPLIT auto-smooth (sharp faceted gems & crystals kept crisp!)
- Multi-slot HDOS PBR materials (metallic gold/weapons/armor, glossy glass/shell, glowing arcane/potion/crystal, matte wood/cloth/leather/bone)
- Every model auto-grounded cleanly flat on glTF y=0 (Blender min_z == 0.0) and scaled naturally ~0.30-0.55m for unmistakable ground loot visibility
"""

import bpy
import bmesh
from mathutils import Vector, Matrix, Euler
import math
import os
import sys
import json
import struct

# ---------------------------------------------------------------------------
# Paths & Constants
# ---------------------------------------------------------------------------
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_DIR = os.path.join(PROJECT_ROOT, "public", "assets", "models", "items")

# Warm HDOS golden sunlight direction in Blender Z-up space
SUN_DIR = Vector((-0.44, 0.38, 0.81)).normalized()


# ---------------------------------------------------------------------------
# Color & Math Utilities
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
HDOS_ITEM_MATS = {
    # key: (mat_name, roughness, metallic, spec_ior, emit_linear_rgb_or_None, emit_strength)
    "metal_gold":    ("HDOS_Item_Gold",          0.20, 0.88, 0.65, None,               0.0),
    "metal_weapon":  ("HDOS_Item_Metal",         0.19, 0.86, 0.65, None,               0.0),
    "metal_iron":    ("HDOS_Item_Iron",          0.32, 0.76, 0.54, None,               0.0),
    "gem_ruby":      ("HDOS_Item_Gem",           0.06, 0.16, 0.98, (0.78, 0.02, 0.06), 0.18),
    "glass":         ("HDOS_Item_Glass",         0.06, 0.08, 0.95, None,               0.0),
    "emit_potion":   ("HDOS_Item_Emit_Potion",   0.16, 0.00, 0.68, (0.04, 0.72, 0.62), 0.78),
    "emit_rune":     ("HDOS_Item_Emit_Rune",     0.22, 0.00, 0.50, (0.08, 0.58, 1.00), 1.05),
    "emit_crystal":  ("HDOS_Item_Emit_Crystal",  0.12, 0.20, 0.88, (0.08, 0.70, 0.92), 0.58),
    "bone":          ("HDOS_Item_Bone",          0.58, 0.00, 0.38, None,               0.0),
    "organic_gloss": ("HDOS_Item_OrganicGloss",  0.34, 0.00, 0.56, None,               0.0),
    "wood":          ("HDOS_Item_Wood",          0.80, 0.00, 0.30, None,               0.0),
    "stone":         ("HDOS_Item_Stone",         0.86, 0.00, 0.28, None,               0.0),
    "leather":       ("HDOS_Item_Leather",       0.74, 0.00, 0.34, None,               0.0),
    "cloth":         ("HDOS_Item_Cloth",         0.90, 0.00, 0.18, None,               0.0),
}


def create_hdos_material(mat_key: str):
    name, rough, metal, spec, emit_rgb, emit_str = HDOS_ITEM_MATS[mat_key]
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
# HDOS Sculpted Ground-Item Mesh Builder
# ---------------------------------------------------------------------------
class PartSpec:
    __slots__ = ("bm", "col_mid", "col_hi", "col_lo", "mat_key", "smooth", "jitter", "ao_z", "unlit")

    def __init__(self, bm, col_mid, col_hi=None, col_lo=None, mat_key="wood", smooth=True, jitter=0.024, ao_z=0.14, unlit=False):
        self.bm = bm
        self.col_mid = col_mid if isinstance(col_mid, tuple) else hex_rgb(col_mid)
        self.col_hi = (col_hi if isinstance(col_hi, tuple) else hex_rgb(col_hi)) if col_hi is not None else scale_rgb(self.col_mid, 1.22)
        self.col_lo = (col_lo if isinstance(col_lo, tuple) else hex_rgb(col_lo)) if col_lo is not None else scale_rgb(self.col_mid, 0.68)
        self.mat_key = mat_key
        self.smooth = smooth
        self.jitter = jitter
        self.ao_z = ao_z
        self.unlit = unlit


class ItemMeshBuilder:
    """Sculpts crisp HDOS ground-loot & hero-equipment geometry with 38-deg auto-smooth crease splits."""

    def __init__(self, name: str, default_mat: str = "wood", split_angle_deg: float = 38.0, auto_center_xy: bool = True):
        self.name = name
        self.default_mat = default_mat
        self.split_angle_deg = split_angle_deg
        self.auto_center_xy = auto_center_xy
        self.parts: list[PartSpec] = []

    def _finish_bm(self, bm, col_mid, col_hi=None, col_lo=None, mat=None, smooth=True, jitter=0.024, ao_z=0.14, unlit=False):
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mk = mat or self.default_mat
        self.parts.append(PartSpec(bm, col_mid, col_hi, col_lo, mk, smooth, jitter, ao_z, unlit))
        return bm

    # --- Primitive: Beveled / Tapered Box ---
    def add_box(
        self,
        center=(0, 0, 0),
        size=(1, 1, 1),
        col="#888888",
        col_hi=None,
        col_lo=None,
        rot=(0, 0, 0),
        bevel=0.0,
        bevel_segs=1,
        taper_x=1.0,
        taper_y=1.0,
        mat=None,
        smooth=True,
        jitter=0.020,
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
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=bevel_segs, affect="EDGES", clamp_overlap=True)
        mat4 = Matrix.Translation(Vector(center)) @ Euler(rot, "XYZ").to_matrix().to_4x4()
        bmesh.ops.transform(bm, matrix=mat4, verts=bm.verts)
        return self._finish_bm(bm, col, col_hi, col_lo, mat=mat, smooth=smooth, jitter=jitter, ao_z=ao_z, unlit=unlit)

    # --- Primitive: Smooth Sculpted Ellipsoid / Blob ---
    def add_ellipsoid(
        self,
        center=(0, 0, 0),
        radii=(0.1, 0.1, 0.1),
        subdiv=2,
        col="#888888",
        col_hi=None,
        col_lo=None,
        rot=(0, 0, 0),
        noise=0.0,
        seed=1,
        flatten_bottom=0.0,
        mat=None,
        smooth=True,
        jitter=0.022,
        ao_z=0.12,
        unlit=False,
    ):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
        rx, ry, rz = radii
        for v in bm.verts:
            p = v.co.copy()
            s = 1.0 + (noise * det_hash(p.x * 2.7, p.y * 2.7, p.z * 2.7, seed) if noise > 0.0 else 0.0)
            x, y, z = p.x * rx * s, p.y * ry * s, p.z * rz * s
            if flatten_bottom > 0.0 and z < 0.0:
                z *= (1.0 - flatten_bottom)
            v.co = Vector((x, y, z))
        mat4 = Matrix.Translation(Vector(center)) @ Euler(rot, "XYZ").to_matrix().to_4x4()
        bmesh.ops.transform(bm, matrix=mat4, verts=bm.verts)
        return self._finish_bm(bm, col, col_hi, col_lo, mat=mat, smooth=smooth, jitter=jitter, ao_z=ao_z, unlit=unlit)

    # --- Primitive: Sculpted Organic Tube / Curve ---
    def add_tube(
        self,
        points,
        radii,
        sides=10,
        col="#888888",
        col_hi=None,
        col_lo=None,
        scale_xy=(1.0, 1.0),
        twist=0.0,
        noise=0.0,
        seed=1,
        cap_start=True,
        cap_end=True,
        flute_amp=0.0,
        flute_freq=5,
        mat=None,
        smooth=True,
        jitter=0.022,
        ao_z=0.12,
        unlit=False,
    ):
        bm = bmesh.new()
        n_pts = len(points)
        pts = [Vector(p) for p in points]
        rings = []
        prev_up = Vector((0, 0, 1))
        for i in range(n_pts):
            if i == 0:
                tangent = (pts[1] - pts[0]).normalized()
            elif i == n_pts - 1:
                tangent = (pts[-1] - pts[-2]).normalized()
            else:
                tangent = (pts[i + 1] - pts[i - 1]).normalized()
            if tangent.length < 1e-6:
                tangent = Vector((0, 0, 1))
            ref = prev_up if i > 0 else (Vector((0, 0, 1)) if abs(tangent.z) < 0.85 else Vector((1, 0, 0)))
            side_u = tangent.cross(ref)
            if side_u.length < 1e-5:
                side_u = tangent.cross(Vector((0, 1, 0)) if abs(tangent.y) < 0.85 else Vector((1, 0, 0)))
            side_u.normalize()
            side_v = side_u.cross(tangent).normalized()
            prev_up = side_v

            r = radii[i]
            ring_verts = []
            ang_off = twist * (i / max(1, n_pts - 1))
            for s in range(sides):
                a = (2.0 * math.pi * s) / sides + ang_off
                rad = r
                if flute_amp > 0.0:
                    rad *= 1.0 + flute_amp * math.sin(a * flute_freq)
                if noise > 0.0 and 0 < i < n_pts - 1:
                    rad *= 1.0 + noise * det_hash(pts[i].x * 11 + s, pts[i].y * 11, pts[i].z * 11, seed)
                pos = pts[i] + (side_u * (math.cos(a) * scale_xy[0]) + side_v * (math.sin(a) * scale_xy[1])) * rad
                ring_verts.append(bm.verts.new(pos))
            rings.append(ring_verts)

        for i in range(n_pts - 1):
            r0, r1 = rings[i], rings[i + 1]
            for s in range(sides):
                sn = (s + 1) % sides
                bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
        if cap_start and len(rings[0]) >= 3:
            bm.faces.new(list(reversed(rings[0])))
        if cap_end and len(rings[-1]) >= 3:
            if radii[-1] > 0.0015:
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
        sides=16,
        scale_xy=(1.0, 1.0),
        col="#888888",
        col_hi=None,
        col_lo=None,
        rot=(0, 0, 0),
        cap_bottom=True,
        cap_top=True,
        mat=None,
        smooth=True,
        jitter=0.018,
        ao_z=0.12,
        phase=0.0,
        unlit=False,
    ):
        bm = bmesh.new()
        rings = []
        for r, z in profile_rz:
            ring = []
            for s in range(sides):
                a = (2.0 * math.pi * s) / sides + phase
                ring.append(bm.verts.new((math.cos(a) * r * scale_xy[0], math.sin(a) * r * scale_xy[1], z)))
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

    # --- Primitive: Extruded 2D Polygon with Optional Bevel & Convex Dome ---
    def add_extruded_poly(
        self,
        pts_2d,
        thickness=0.02,
        center=(0, 0, 0),
        rot=(0, 0, 0),
        bevel=0.0,
        dome_z=0.0,
        col="#888888",
        col_hi=None,
        col_lo=None,
        mat=None,
        smooth=True,
        jitter=0.018,
        ao_z=0.12,
        unlit=False,
    ):
        bm = bmesh.new()
        hz = thickness * 0.5
        bot = [bm.verts.new((x, y, -hz)) for (x, y) in pts_2d]
        top = [bm.verts.new((x, y, hz)) for (x, y) in pts_2d]
        n = len(pts_2d)
        bm.faces.new(list(reversed(bot)))
        bm.faces.new(top)
        for i in range(n):
            ni = (i + 1) % n
            bm.faces.new((bot[i], bot[ni], top[ni], top[i]))
        if bevel > 0.0:
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=1, affect="EDGES", clamp_overlap=True)
        if abs(dome_z) > 1e-5:
            max_r = max(math.hypot(x, y) for (x, y) in pts_2d) or 1.0
            for v in bm.verts:
                rn = min(1.0, math.hypot(v.co.x, v.co.y) / max_r)
                v.co.z += dome_z * (1.0 - rn * rn)
        mat4 = Matrix.Translation(Vector(center)) @ Euler(rot, "XYZ").to_matrix().to_4x4()
        bmesh.ops.transform(bm, matrix=mat4, verts=bm.verts)
        return self._finish_bm(bm, col, col_hi, col_lo, mat=mat, smooth=smooth, jitter=jitter, ao_z=ao_z, unlit=unlit)

    # --- Primitive: Lofted Cross-Section Rings (Blades, Shields, Capes, Feathers) ---
    def add_loft(
        self,
        rings_pts,
        center=(0, 0, 0),
        rot=(0, 0, 0),
        cap_start=True,
        cap_end=True,
        col="#888888",
        col_hi=None,
        col_lo=None,
        mat=None,
        smooth=True,
        jitter=0.016,
        ao_z=0.12,
        unlit=False,
    ):
        bm = bmesh.new()
        rings = [[bm.verts.new(Vector(p)) for p in ring] for ring in rings_pts]
        sides = len(rings[0])
        for i in range(len(rings) - 1):
            r0, r1 = rings[i], rings[i + 1]
            for s in range(sides):
                sn = (s + 1) % sides
                bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
        if cap_start and sides >= 3:
            bm.faces.new(list(reversed(rings[0])))
        if cap_end and sides >= 3:
            bm.faces.new(rings[-1])
        mat4 = Matrix.Translation(Vector(center)) @ Euler(rot, "XYZ").to_matrix().to_4x4()
        bmesh.ops.transform(bm, matrix=mat4, verts=bm.verts)
        return self._finish_bm(bm, col, col_hi, col_lo, mat=mat, smooth=smooth, jitter=jitter, ao_z=ao_z, unlit=unlit)

    # --- Primitive: Thick Curved Sheet / Draped Cloth / Parchment Grid ---
    def add_curved_sheet(
        self,
        eval_fn,
        nu=12,
        nv=10,
        thickness=0.008,
        center=(0, 0, 0),
        rot=(0, 0, 0),
        col="#EFE2BE",
        col_hi=None,
        col_lo=None,
        mat="cloth",
        smooth=True,
        jitter=0.018,
        ao_z=0.12,
        unlit=False,
    ):
        """Builds a solid closed two-sided curved sheet from eval_fn(u, v) -> (x, y, z) in [0..1]x[0..1]."""
        bm = bmesh.new()
        grid = [[Vector(eval_fn(iu / nu, iv / nv)) for iv in range(nv + 1)] for iu in range(nu + 1)]
        top_v = [[None] * (nv + 1) for _ in range(nu + 1)]
        bot_v = [[None] * (nv + 1) for _ in range(nu + 1)]
        ht = thickness * 0.5
        for iu in range(nu + 1):
            for iv in range(nv + 1):
                p = grid[iu][iv]
                du = grid[min(nu, iu + 1)][iv] - grid[max(0, iu - 1)][iv]
                dv = grid[iu][min(nv, iv + 1)] - grid[iu][max(0, iv - 1)]
                n = du.cross(dv)
                if n.length < 1e-6:
                    n = Vector((0, 0, 1))
                else:
                    n.normalize()
                if n.z < 0:
                    n = -n
                top_v[iu][iv] = bm.verts.new(p + n * ht)
                bot_v[iu][iv] = bm.verts.new(p - n * ht)
        for iu in range(nu):
            for iv in range(nv):
                bm.faces.new((top_v[iu][iv], top_v[iu + 1][iv], top_v[iu + 1][iv + 1], top_v[iu][iv + 1]))
                bm.faces.new((bot_v[iu][iv], bot_v[iu][iv + 1], bot_v[iu + 1][iv + 1], bot_v[iu + 1][iv]))
        # Stitch all 4 border rims cleanly
        for iu in range(nu):
            bm.faces.new((bot_v[iu][0], bot_v[iu + 1][0], top_v[iu + 1][0], top_v[iu][0]))
            bm.faces.new((top_v[iu][nv], top_v[iu + 1][nv], bot_v[iu + 1][nv], bot_v[iu][nv]))
        for iv in range(nv):
            bm.faces.new((top_v[0][iv], top_v[0][iv + 1], bot_v[0][iv + 1], bot_v[0][iv]))
            bm.faces.new((bot_v[nu][iv], bot_v[nu][iv + 1], top_v[nu][iv + 1], top_v[nu][iv]))
        mat4 = Matrix.Translation(Vector(center)) @ Euler(rot, "XYZ").to_matrix().to_4x4()
        bmesh.ops.transform(bm, matrix=mat4, verts=bm.verts)
        return self._finish_bm(bm, col, col_hi, col_lo, mat=mat, smooth=smooth, jitter=jitter, ao_z=ao_z, unlit=unlit)

    # --- Global Transform (before auto-grounding) ---
    def transform_all(self, mat4: Matrix):
        for p in self.parts:
            bmesh.ops.transform(p.bm, matrix=mat4, verts=p.bm.verts)

    # --- Finalize into Grounded, Auto-Smoothed, Multi-Slot HDOS Object ---
    def build_object(self):
        # Compute bounds across all parts and auto-ground min_z -> 0.0 (glTF y=0) + center XY
        all_verts = [v for p in self.parts for v in p.bm.verts]
        min_x = min(v.co.x for v in all_verts)
        max_x = max(v.co.x for v in all_verts)
        min_y = min(v.co.y for v in all_verts)
        max_y = max(v.co.y for v in all_verts)
        min_z = min(v.co.z for v in all_verts)
        max_z = max(v.co.z for v in all_verts)

        cx = (min_x + max_x) * 0.5 if self.auto_center_xy else 0.0
        cy = (min_y + max_y) * 0.5 if self.auto_center_xy else 0.0
        shift = Vector((-cx, -cy, -min_z))
        for p in self.parts:
            for v in p.bm.verts:
                v.co += shift

        span_z = max(0.02, max_z - min_z)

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
            f_jit = det_hash(poly.center.x * 9.1, poly.center.y * 9.1, poly.center.z * 9.1, p_idx * 37 + f_idx) * jitter
            for li in poly.loop_indices:
                v = verts[loops[li].vertex_index]
                if unlit:
                    hz = clamp01(v.co.z / span_z)
                    c = lerp_rgb(col_lo, col_hi, 0.35 + 0.65 * hz)
                else:
                    n = v.normal if poly.use_smooth else face_n
                    ndotl = n.dot(SUN_DIR)
                    if ndotl >= 0.0:
                        c = lerp_rgb(col_mid, col_hi, ndotl * 0.65)
                    else:
                        c = lerp_rgb(col_mid, col_lo, (-ndotl) * 0.72)
                    hz = clamp01(v.co.z / span_z)
                    ao_factor = 1.0 - ao_z * (1.0 - hz) + (ao_z * 0.35) * hz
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
# HELPER SUB-BUILDERS (Coins, Bones, Scimitar/Blade Curves, Shield Profiles)
# ===========================================================================
def add_gold_coin(b: ItemMeshBuilder, center, radius=0.056, thickness=0.015, rot=(0, 0, 0), col_mid="#F2B824", col_hi="#FFE87A", col_lo="#A8740C"):
    ht = thickness * 0.5
    bev = thickness * 0.24
    profile = [
        (radius * 0.90, -ht),
        (radius,        -ht + bev),
        (radius,         ht - bev),
        (radius * 0.88,  ht),
    ]
    b.add_lathe(profile, center=center, sides=10, col=col_mid, col_hi=col_hi, col_lo=col_lo, rot=rot, mat="metal_gold", smooth=True, jitter=0.016, ao_z=0.10)


def add_single_bone(b: ItemMeshBuilder, center, length=0.38, radius=0.025, rot=(0, 0, 0), col_mid="#EFEAD8", col_hi="#FFFDF5", col_lo="#B8AE96"):
    """Authentic OSRS bone with tapered curved shaft + sculpted bilobed condyle knobs at both ends."""
    half = length * 0.5
    m4 = Matrix.Translation(Vector(center)) @ Euler(rot, "XYZ").to_matrix().to_4x4()

    def xf(pt):
        return tuple(m4 @ Vector(pt))

    shaft_pts = [
        xf((-half * 0.84, 0.0, 0.002)),
        xf((-half * 0.44, 0.005, 0.006)),
        xf((0.0,          0.008, 0.008)),
        xf(( half * 0.44, 0.005, 0.006)),
        xf(( half * 0.84, 0.0, 0.002)),
    ]
    shaft_rads = [radius * 1.18, radius * 0.88, radius * 0.78, radius * 0.88, radius * 1.18]
    b.add_tube(shaft_pts, shaft_rads, sides=10, col=col_mid, col_hi=col_hi, col_lo=col_lo, mat="bone", smooth=True, jitter=0.018)

    # Bilobed knuckles at both ends
    for sx in (-1.0, 1.0):
        for sy in (-1.0, 1.0):
            p = xf((sx * (half - radius * 0.35), sy * radius * 0.86, 0.004))
            b.add_ellipsoid(
                center=p,
                radii=(radius * 1.24, radius * 1.08, radius * 1.05),
                subdiv=2,
                col=col_mid,
                col_hi=col_hi,
                col_lo=col_lo,
                rot=rot,
                mat="bone",
                smooth=True,
                jitter=0.016,
            )


def shield_kite_outline(half_w=0.175, top_y=0.22, mid_y=0.04, bot_y=-0.24):
    """Classic iconic OSRS kite shield 2D silhouette (CCW)."""
    return [
        (0.0,            bot_y),
        (half_w * 0.55,  bot_y * 0.56),
        (half_w * 0.90,  mid_y - 0.06),
        (half_w,         top_y * 0.48),
        (half_w * 0.94,  top_y * 0.92),
        (half_w * 0.48,  top_y * 1.02),
        (0.0,            top_y * 0.96),
        (-half_w * 0.48, top_y * 1.02),
        (-half_w * 0.94, top_y * 0.92),
        (-half_w,        top_y * 0.48),
        (-half_w * 0.90, mid_y - 0.06),
        (-half_w * 0.55, bot_y * 0.56),
    ]


# ===========================================================================
# GROUP A: 20 LOOT & RESOURCE GROUND DROP MODELS
# ===========================================================================

# 1. coins_pile.glb — Gleaming metallic gold coin mound!
def build_coins_pile():
    b = ItemMeshBuilder("coins_pile", default_mat="metal_gold")
    # 3 central staggered gleaming stacks
    stacks = [
        (0.00,  0.01, 6, 0.056),
        (-0.085, -0.04, 4, 0.054),
        (0.082, -0.035, 3, 0.054),
        (-0.015, 0.095, 3, 0.052),
    ]
    for si, (sx, sy, count, rad) in enumerate(stacks):
        for k in range(count):
            ox = det_hash(sx, k, si, 11) * 0.007
            oy = det_hash(sy, k, si, 23) * 0.007
            tz = det_hash(si, k, 1.0, 31) * 0.05
            add_gold_coin(
                b,
                center=(sx + ox, sy + oy, 0.0075 + k * 0.0145),
                radius=rad,
                thickness=0.015,
                rot=(tz, -tz * 0.7, k * 0.55),
                col_mid="#F2BC26",
                col_hi="#FFF08A",
                col_lo="#A8740B",
            )

    # Ring of scattered flat + leaning coins around the mound
    scatter = [
        ( 0.145,  0.045, 0.008, (0.00,  0.00, 0.3)),
        ( 0.125,  0.110, 0.008, (0.04, -0.03, 1.1)),
        (-0.145,  0.055, 0.008, (0.00,  0.00, 0.8)),
        (-0.120,  0.125, 0.008, (-0.03, 0.02, 2.0)),
        ( 0.015, -0.125, 0.008, (0.00,  0.00, 0.4)),
        ( 0.105, -0.115, 0.008, (0.02,  0.03, 1.6)),
        (-0.110, -0.120, 0.008, (-0.02,-0.02, 2.4)),
        # Leaning coins propped against the stacks for lively treasure sparkle!
        ( 0.058,  0.048, 0.044, (0.48, -0.58, 0.6)),
        (-0.055,  0.045, 0.040, (0.52,  0.50, 1.4)),
        ( 0.012, -0.058, 0.038, (-0.64, 0.12, 0.2)),
        ( 0.128, -0.042, 0.028, (0.18, -0.54, 0.9)),
        (-0.128, -0.022, 0.030, (0.22,  0.52, 2.1)),
    ]
    for x, y, z, rot in scatter:
        add_gold_coin(b, center=(x, y, z), radius=0.052, thickness=0.014, rot=rot, col_mid="#F6C22E", col_hi="#FFF296", col_lo="#AD790E")
    return b


# 2. bones_drop.glb — Classic crossed white OSRS bones!
def build_bones_drop():
    b = ItemMeshBuilder("bones_drop", default_mat="bone")
    add_single_bone(b, center=(0.0, 0.0, 0.032), length=0.44, radius=0.025, rot=(0.0, 0.0, math.radians(28)))
    add_single_bone(b, center=(0.01, -0.01, 0.072), length=0.43, radius=0.024, rot=(math.radians(5), math.radians(-6), math.radians(-32)), col_mid="#F4EFE0", col_hi="#FFFFFF", col_lo="#BDB39B")
    return b


# 3. dragon_bones_drop.glb — Large curved ivory dragon rib/skull bones!
def build_dragon_bones_drop():
    b = ItemMeshBuilder("dragon_bones_drop", default_mat="bone")
    ivory, iv_hi, iv_lo = "#EDE3C8", "#FFF9E8", "#A89878"

    # Thick curved dragon spinal segment base
    b.add_tube(
        [(-0.20, -0.06, 0.045), (-0.08, -0.02, 0.058), (0.06, 0.02, 0.062), (0.19, 0.06, 0.046)],
        [0.036, 0.042, 0.044, 0.034],
        sides=10, col=ivory, col_hi=iv_hi, col_lo=iv_lo, mat="bone",
    )
    # Vertebral dorsal spikes
    for t_pos in [(-0.14, -0.04, 0.075), (-0.02, 0.0, 0.085), (0.10, 0.03, 0.082)]:
        b.add_box(t_pos, (0.030, 0.020, 0.055), col=ivory, col_hi=iv_hi, col_lo=iv_lo, rot=(0.15, 0.1, 0.25), bevel=0.005, taper_x=0.45, taper_y=0.5, mat="bone")

    # 3 dramatic sweeping curved dragon ribs arching gracefully outward & curling inward like a real ribcage!
    rib_specs = [
        (-0.13, -0.03, 0.24, 0.125, 0.024, -0.18),
        (-0.01,  0.00, 0.27, 0.145, 0.026,  0.04),
        ( 0.11,  0.03, 0.22, 0.115, 0.022,  0.22),
    ]
    for rx, ry, reach, arch_h, rad, yaw_splay in rib_specs:
        pts = []
        rads = []
        for i in range(8):
            t = i / 7.0
            # Smooth natural C-arch curving up, sweeping outward in +Y, then curling back down to rest!
            ang = t * math.pi
            px = rx + math.sin(ang) * 0.03 + t * reach * math.sin(yaw_splay)
            py = ry + (0.5 - 0.5 * math.cos(ang)) * reach + 0.025 * math.sin(ang * 2.0)
            pz = 0.042 + math.sin(ang * 0.96) * arch_h - 0.026 * t
            pts.append((px, py, max(0.012, pz)))
            rads.append(rad * (1.0 - 0.65 * t))
        b.add_tube(pts, rads, sides=8, col=ivory, col_hi=iv_hi, col_lo=iv_lo, mat="bone")

    # Sculpted dragon skull resting beside the ribcage
    sc = Vector((-0.11, -0.14, 0.075))
    # Cranium
    b.add_ellipsoid(tuple(sc), (0.095, 0.078, 0.068), subdiv=2, col="#F2E9D0", col_hi=iv_hi, col_lo=iv_lo, rot=(0.1, 0.08, -0.45), mat="bone")
    # Elongated snout + jaw ridge
    b.add_box(tuple(sc + Vector((0.095, -0.055, -0.012))), (0.14, 0.082, 0.062), col="#F0E6CC", col_hi=iv_hi, col_lo=iv_lo, rot=(0.05, 0.14, -0.48), bevel=0.014, taper_x=0.72, taper_y=0.66, mat="bone")
    # Dark recessed eye sockets & nostrils
    for ey in (-1, 1):
        b.add_ellipsoid(tuple(sc + Vector((0.03 + ey * 0.015, -0.015 + ey * 0.045, 0.018))), (0.024, 0.018, 0.020), subdiv=1, col="#2C2620", col_hi="#443C32", col_lo="#161210", mat="stone")
    # Twin dramatic sweeping ivory dragon horns!
    for side in (-1.0, 1.0):
        h_pts = [
            tuple(sc + Vector((-0.03, side * 0.042, 0.045))),
            tuple(sc + Vector((-0.10, side * 0.082, 0.105))),
            tuple(sc + Vector((-0.17, side * 0.105, 0.150))),
            tuple(sc + Vector((-0.21, side * 0.092, 0.182))),
        ]
        b.add_tube(h_pts, [0.026, 0.020, 0.012, 0.003], sides=8, col="#DDD0B0", col_hi="#F8F0DA", col_lo="#8C7B5C", mat="bone")
    # Small fangs along snout
    for fi in range(3):
        fp = sc + Vector((0.09 + fi * 0.026, -0.08 - fi * 0.012, -0.038))
        b.add_tube([tuple(fp), tuple(fp + Vector((0, 0, -0.026)))], [0.008, 0.002], sides=5, col="#FFFDF4", col_hi="#FFFFFF", col_lo="#CFC4A8", mat="bone")
    return b


# 4. logs_drop.glb — Stacked bark-textured wooden logs!
def build_logs_drop():
    b = ItemMeshBuilder("logs_drop", default_mat="wood")
    bark, bark_hi, bark_lo = "#744E2A", "#9E6E40", "#422A14"
    ring_out, ring_hi, ring_lo = "#D8B476", "#F2D49C", "#A07A44"
    heart = "#9E6E3A"

    log_specs = [
        # (center, length, radius, yaw, pitch, seed)
        (( 0.00, -0.072, 0.068), 0.45, 0.066,  0.04, 0.0, 11),
        (( 0.01,  0.072, 0.068), 0.44, 0.065, -0.06, 0.0, 22),
        ((-0.01,  0.000, 0.176), 0.43, 0.062,  0.09, 0.02, 33),
    ]
    for (cx, cy, cz), length, rad, yaw, pitch, seed in log_specs:
        m4 = Matrix.Translation(Vector((cx, cy, cz))) @ Euler((0.0, pitch, yaw), "XYZ").to_matrix().to_4x4()
        hl = length * 0.5
        pts = [tuple(m4 @ Vector((x, 0, 0))) for x in (-hl, -hl * 0.45, 0.0, hl * 0.45, hl)]
        rads = [rad * 0.98, rad * 1.03, rad * 0.99, rad * 1.02, rad * 0.97]
        b.add_tube(pts, rads, sides=12, col=bark, col_hi=bark_hi, col_lo=bark_lo, flute_amp=0.10, flute_freq=7, noise=0.04, seed=seed, cap_start=False, cap_end=False, mat="wood")
        # Warm pale cut-wood end caps + darker heartwood ring on both ends!
        for sx in (-1.0, 1.0):
            end_c = tuple(m4 @ Vector((sx * (hl - 0.002), 0, 0)))
            end_rot = (0.0, math.pi * 0.5 + pitch, yaw)
            b.add_lathe(
                [(rad * 0.94, -0.004), (rad * 0.94, 0.004)],
                center=end_c, sides=12, col=ring_out, col_hi=ring_hi, col_lo=ring_lo, rot=end_rot, mat="wood", jitter=0.018,
            )
            heart_c = tuple(m4 @ Vector((sx * (hl + 0.003), 0, 0)))
            b.add_lathe(
                [(rad * 0.48, -0.003), (rad * 0.48, 0.003)],
                center=heart_c, sides=10, col=heart, col_hi="#BE8E54", col_lo="#6E461E", rot=end_rot, mat="wood", jitter=0.016,
            )
    # Angle bundle slightly so bright cut-wood end-grain rings read unmistakably from 3/4 view!
    b.transform_all(Euler((0.0, 0.0, math.radians(28)), "XYZ").to_matrix().to_4x4())
    return b


# 5. ore_chunk_drop.glb — Faceted rock w/ bright mineral crystal!
def build_ore_chunk_drop():
    b = ItemMeshBuilder("ore_chunk_drop", default_mat="stone")
    # Faceted dark slate host rock (flat-shaded crisp rock facets!)
    b.add_ellipsoid(
        center=(0.0, 0.0, 0.105), radii=(0.185, 0.165, 0.125), subdiv=2,
        col="#545860", col_hi="#787E88", col_lo="#2D3036",
        noise=0.18, seed=41, flatten_bottom=0.35, mat="stone", smooth=False, jitter=0.036,
    )
    b.add_ellipsoid(
        center=(0.09, -0.06, 0.072), radii=(0.115, 0.105, 0.088), subdiv=1,
        col="#4B4F56", col_hi="#6E747E", col_lo="#282B30",
        noise=0.15, seed=53, flatten_bottom=0.30, mat="stone", smooth=False, jitter=0.036,
    )

    # 6 bright faceted hexagonal crystal spires erupting boldly from the rock!
    crystals = [
        # (base, dir, length, radius, mat_key, col_mid, col_hi, col_lo)
        (( 0.01,  0.01, 0.14), ( 0.14,  0.08, 0.98), 0.180, 0.048, "emit_crystal", "#24BCE8", "#B2F4FF", "#0E6A8E"),
        ((-0.07,  0.04, 0.12), (-0.42,  0.22, 0.88), 0.150, 0.038, "emit_crystal", "#32C8F2", "#C4F8FF", "#127498"),
        (( 0.08, -0.05, 0.11), ( 0.44, -0.35, 0.82), 0.135, 0.036, "emit_crystal", "#1EB4E0", "#A8F0FF", "#0C6486"),
        ((-0.03, -0.08, 0.10), (-0.18, -0.52, 0.84), 0.118, 0.030, "emit_crystal", "#3ED2FA", "#D0FAFF", "#167DA4"),
        (( 0.11,  0.06, 0.09), ( 0.62,  0.34, 0.70), 0.102, 0.028, "emit_crystal", "#24BCE8", "#B2F4FF", "#0E6A8E"),
        ((-0.11, -0.02, 0.09), (-0.65, -0.15, 0.74), 0.096, 0.026, "metal_gold",   "#F2BE32", "#FFF094", "#A47210"),
    ]
    for base, dvec, length, rad, mk, cm, ch, cl in crystals:
        n = Vector(dvec).normalized()
        q = Vector((0, 0, 1)).rotation_difference(n)
        profile = [
            (rad * 0.95, 0.0),
            (rad * 1.00, length * 0.68),
            (rad * 0.62, length * 0.86),
            (0.002,      length),
        ]
        b.add_lathe(
            profile, center=base, sides=6,
            col=cm, col_hi=ch, col_lo=cl,
            rot=tuple(q.to_euler("XYZ")),
            cap_top=False, mat=mk, smooth=False, jitter=0.015, ao_z=0.04,
        )
    return b


# 6. bar_ingot_drop.glb — Beveled gleaming trapezoidal metal bar! (Neutral bright steel-silver — gleams solo & tints cleanly!)
def build_bar_ingot_drop():
    b = ItemMeshBuilder("bar_ingot_drop", default_mat="metal_weapon")
    # Classic trapezoidal smelted metal ingot with crisp stepped bevels
    c_mid, c_hi, c_lo = "#D2DCE6", "#FFFFFF", "#7E8996"
    # Base chamfer lip
    b.add_box((0.0, 0.0, 0.012), (0.41, 0.21, 0.024), col=c_mid, col_hi=c_hi, col_lo=c_lo, bevel=0.005, taper_x=0.96, taper_y=0.95, mat="metal_weapon")
    # Main sloped trapezoidal ingot body
    b.add_box((0.0, 0.0, 0.068), (0.39, 0.195, 0.095), col=c_mid, col_hi=c_hi, col_lo=c_lo, bevel=0.012, taper_x=0.76, taper_y=0.68, mat="metal_weapon")
    # Raised outer lip frame on top face creating authentic recessed molten pour depression!
    b.add_box(( 0.00,  0.056, 0.116), (0.285, 0.020, 0.014), col="#DDE6F0", col_hi=c_hi, col_lo="#8E9AA8", bevel=0.004, mat="metal_weapon")
    b.add_box(( 0.00, -0.056, 0.116), (0.285, 0.020, 0.014), col="#DDE6F0", col_hi=c_hi, col_lo="#8E9AA8", bevel=0.004, mat="metal_weapon")
    b.add_box(( 0.134, 0.000, 0.116), (0.022, 0.128, 0.014), col="#DDE6F0", col_hi=c_hi, col_lo="#8E9AA8", bevel=0.004, mat="metal_weapon")
    b.add_box((-0.134, 0.000, 0.116), (0.022, 0.128, 0.014), col="#DDE6F0", col_hi=c_hi, col_lo="#8E9AA8", bevel=0.004, mat="metal_weapon")
    # Small raised anvil/stamp crest in center
    b.add_box((0.0, 0.0, 0.118), (0.065, 0.036, 0.010), col="#E8F0F8", col_hi=c_hi, col_lo="#9AA6B4", bevel=0.003, mat="metal_weapon")
    return b


# 7. rune_stone_drop.glb — Carved flat oval grey runestone w/ glowing center rune!
def build_rune_stone_drop():
    b = ItemMeshBuilder("rune_stone_drop", default_mat="stone")
    # Smooth beveled flat oval OSRS runestone pebble
    profile = [
        (0.155, 0.000),
        (0.178, 0.018),
        (0.180, 0.046),
        (0.166, 0.068),
        (0.140, 0.076),
    ]
    b.add_lathe(
        profile, center=(0, 0, 0), sides=20, scale_xy=(1.0, 0.84),
        col="#9298A2", col_hi="#BDC4CE", col_lo="#545A62",
        mat="stone", smooth=True, jitter=0.022,
    )
    # Recessed darker carved center oval well
    b.add_lathe(
        [(0.112, 0.072), (0.112, 0.078)],
        center=(0, 0, 0), sides=18, scale_xy=(1.0, 0.82),
        col="#585E68", col_hi="#727882", col_lo="#34383F",
        mat="stone", smooth=True, jitter=0.015,
    )
    # Glowing carved arcane rune emblem (saturated electric cyan-blue!)
    em_mid, em_hi, em_lo = "#1CA8FF", "#9EE8FF", "#0A5CB8"
    # Outer glowing arcane ring arc
    arc_pts = []
    for i in range(13):
        a = -0.35 + (i / 12.0) * (math.pi * 1.65)
        arc_pts.append((math.cos(a) * 0.078, math.sin(a) * 0.064, 0.082))
    b.add_tube(arc_pts, [0.011] * len(arc_pts), sides=8, col=em_mid, col_hi=em_hi, col_lo=em_lo, mat="emit_rune", unlit=True)
    # Central vertical rune spire + diagonal wings
    b.add_tube([(0.0, -0.056, 0.082), (0.0, 0.058, 0.082)], [0.012, 0.012], sides=8, col=em_mid, col_hi=em_hi, col_lo=em_lo, mat="emit_rune", unlit=True)
    b.add_tube([(-0.048, 0.012, 0.082), (0.0, 0.044, 0.082), (0.048, 0.012, 0.082)], [0.010, 0.011, 0.010], sides=8, col=em_mid, col_hi=em_hi, col_lo=em_lo, mat="emit_rune", unlit=True)
    b.add_ellipsoid((0.0, -0.014, 0.084), (0.022, 0.022, 0.012), subdiv=1, col="#A8F0FF", col_hi="#FFFFFF", col_lo="#38B8F0", mat="emit_rune", unlit=True)
    return b


# 8. potion_vial_drop.glb — Glass vial w/ cork stopper & glowing liquid!
def build_potion_vial_drop():
    b = ItemMeshBuilder("potion_vial_drop", default_mat="glass")
    # Flat resting glass base rim
    glass_mid, glass_hi, glass_lo = "#CBE8F5", "#F4FCFF", "#7BA8BE"
    b.add_lathe(
        [(0.062, 0.000), (0.078, 0.012), (0.086, 0.028)],
        sides=18, col=glass_mid, col_hi=glass_hi, col_lo=glass_lo, mat="glass",
    )
    # Bulbous glowing mystical emerald-teal potion chamber (vivid liquid level!)
    liq_profile = [
        (0.084, 0.026),
        (0.114, 0.058),
        (0.122, 0.100),
        (0.114, 0.140),
        (0.098, 0.160),
    ]
    b.add_lathe(
        liq_profile, sides=20,
        col="#12CCA8", col_hi="#7CFFE8", col_lo="#086E5C",
        mat="emit_potion", smooth=True, jitter=0.010, ao_z=0.06,
    )
    # Crisp bright liquid meniscus collar ring separating liquid from clear blown-glass shoulder
    b.add_lathe(
        [(0.102, 0.158), (0.106, 0.164), (0.098, 0.170)],
        sides=20, col="#A8FFF0", col_hi="#FFFFFF", col_lo="#34D4B8",
        mat="emit_potion", smooth=True, jitter=0.005,
    )
    # Glossy blown-glass upper shoulder, slender neck & rolled flared lip
    neck_profile = [
        (0.104, 0.162),
        (0.088, 0.184),
        (0.064, 0.205),
        (0.044, 0.228),
        (0.040, 0.268),
        (0.056, 0.284),
        (0.058, 0.296),
        (0.044, 0.302),
        (0.036, 0.292),
    ]
    b.add_lathe(
        neck_profile, sides=18,
        col=glass_mid, col_hi=glass_hi, col_lo=glass_lo,
        mat="glass", smooth=True, jitter=0.010,
    )
    # Glossy glass specular meridian ribs curving along the vial belly (gives crystal-glass shine!)
    for a in (0.4, 2.5, 4.6):
        ca, sa = math.cos(a), math.sin(a)
        rib_pts = [
            (ca * 0.092, sa * 0.092, 0.040),
            (ca * 0.125, sa * 0.125, 0.102),
            (ca * 0.116, sa * 0.116, 0.156),
            (ca * 0.078, sa * 0.078, 0.196),
        ]
        b.add_tube(rib_pts, [0.007, 0.009, 0.008, 0.006], sides=6, col="#E8F8FF", col_hi="#FFFFFF", col_lo="#9CC4D8", mat="glass", jitter=0.006)
    # Tapered warm cork stopper protruding neatly from vial mouth
    cork_profile = [
        (0.034, 0.285),
        (0.040, 0.312),
        (0.043, 0.342),
        (0.038, 0.352),
    ]
    b.add_lathe(
        cork_profile, sides=14,
        col="#BA8850", col_hi="#DFB074", col_lo="#7A522A",
        mat="wood", smooth=True, jitter=0.028,
    )
    return b


# 9. fish_lobster_drop.glb — Curled bright red lobster w/ claws!
def build_fish_lobster_drop():
    b = ItemMeshBuilder("fish_lobster_drop", default_mat="organic_gloss")
    red, r_hi, r_lo = "#DE321C", "#FF6E4C", "#881408"
    dark_red = "#B82212"

    # Carapace thorax (plump domed lobster shell)
    b.add_ellipsoid((0.02, 0.01, 0.068), (0.115, 0.076, 0.056), subdiv=2, col=red, col_hi=r_hi, col_lo=r_lo, rot=(0.0, 0.08, -0.18), mat="organic_gloss")
    # Pointed rostrum head + eyes
    b.add_box((0.128, -0.012, 0.064), (0.062, 0.052, 0.036), col=red, col_hi=r_hi, col_lo=r_lo, rot=(0.0, 0.12, -0.18), bevel=0.008, taper_x=0.45, taper_y=0.42, mat="organic_gloss")
    for sy in (-1, 1):
        b.add_ellipsoid((0.132, -0.012 + sy * 0.028, 0.082), (0.014, 0.014, 0.014), subdiv=1, col="#181618", col_hi="#444248", col_lo="#080808", mat="organic_gloss")

    # 5 curled segmented tail rings curving into classic OSRS C-curl
    tail_segs = [
        ((-0.078,  0.030, 0.060), (0.048, 0.066, 0.048),  0.18),
        ((-0.135,  0.062, 0.052), (0.044, 0.058, 0.043),  0.55),
        ((-0.172,  0.110, 0.044), (0.040, 0.050, 0.037),  1.05),
        ((-0.180,  0.162, 0.036), (0.036, 0.042, 0.031),  1.65),
        ((-0.155,  0.202, 0.028), (0.030, 0.034, 0.024),  2.20),
    ]
    for i, (pos, rads, yaw) in enumerate(tail_segs):
        c = red if i % 2 == 0 else dark_red
        b.add_ellipsoid(pos, rads, subdiv=2, col=c, col_hi=r_hi, col_lo=r_lo, rot=(0.0, 0.0, yaw), mat="organic_gloss")

    # 3-blade fanned tail flippers
    for fan_ang, flen in ((-0.45, 0.068), (0.0, 0.076), (0.45, 0.068)):
        a = 2.52 + fan_ang
        fc = (-0.135 + math.cos(a) * 0.048, 0.215 + math.sin(a) * 0.048, 0.022)
        b.add_ellipsoid(fc, (flen * 0.52, 0.026, 0.011), subdiv=1, col="#EE4A28", col_hi="#FF8A62", col_lo=r_lo, rot=(0.0, 0.0, a), mat="organic_gloss")

    # Two iconic big chunky curved pincer claws reaching forward!
    for side, claw_scale in ((-1.0, 1.08), (1.0, 0.96)):
        arm_pts = [
            (0.08,  side * 0.052, 0.052),
            (0.145, side * 0.105, 0.046),
            (0.200, side * 0.118, 0.042),
        ]
        b.add_tube(arm_pts, [0.022, 0.020, 0.024], sides=8, col=dark_red, col_hi=r_hi, col_lo=r_lo, mat="organic_gloss")
        # Plump palm of claw
        palm_c = (0.242, side * 0.096, 0.044)
        b.add_ellipsoid(palm_c, (0.058 * claw_scale, 0.038 * claw_scale, 0.028 * claw_scale), subdiv=2, col=red, col_hi=r_hi, col_lo=r_lo, rot=(0, 0, -side * 0.45), mat="organic_gloss")
        # Outer pincer jaw + inner pincer thumb (clearly open V-pincer silhouette!)
        b.add_tube(
            [(0.260, side * 0.098, 0.044), (0.312, side * 0.088, 0.040), (0.335, side * 0.052, 0.036)],
            [0.022 * claw_scale, 0.016 * claw_scale, 0.005],
            sides=7, col=red, col_hi=r_hi, col_lo=r_lo, mat="organic_gloss",
        )
        b.add_tube(
            [(0.252, side * 0.068, 0.042), (0.288, side * 0.044, 0.038), (0.310, side * 0.038, 0.034)],
            [0.017 * claw_scale, 0.012 * claw_scale, 0.004],
            sides=7, col="#EE4C2C", col_hi="#FF8C64", col_lo=r_lo, mat="organic_gloss",
        )

    # 6 tucked walking legs along sides
    for side in (-1.0, 1.0):
        for lx in (-0.03, 0.015, 0.055):
            leg_pts = [
                (lx, side * 0.062, 0.040),
                (lx + 0.01, side * 0.115, 0.030),
                (lx + 0.025, side * 0.145, 0.012),
            ]
            b.add_tube(leg_pts, [0.011, 0.008, 0.004], sides=6, col="#C92816", col_hi=r_hi, col_lo=r_lo, mat="organic_gloss")

    # Twin long sweeping antennae feelers
    for side in (-1.0, 1.0):
        ant = [
            (0.142, side * 0.012, 0.072),
            (0.205, side * 0.048, 0.084),
            (0.270, side * 0.125, 0.068),
        ]
        b.add_tube(ant, [0.007, 0.005, 0.002], sides=5, col="#EE5230", col_hi="#FF8E66", col_lo=r_lo, mat="organic_gloss")
    # Scale neatly into 0.50m ground footprint
    b.transform_all(Matrix.Scale(0.90, 4))
    return b


# 10. fish_shrimp_drop.glb — Curved pink-orange shrimp!
def build_fish_shrimp_drop():
    b = ItemMeshBuilder("fish_shrimp_drop", default_mat="organic_gloss")
    coral, c_hi, c_lo = "#EE764A", "#FFB690", "#A64020"
    cream, cr_hi, cr_lo = "#F6BFA0", "#FFE4D0", "#BA7C5C"

    # Tight C-curl plump segmented cooked shrimp body
    n_segs = 8
    for i in range(n_segs):
        t = i / (n_segs - 1)
        ang = -0.55 + t * 3.85
        r_arc = 0.095 - 0.014 * t
        px = math.cos(ang) * r_arc
        py = math.sin(ang) * r_arc
        pz = 0.044 - 0.016 * t
        body_r = (0.054 if i == 0 else (0.050 * (1.0 - 0.56 * t)))
        col = coral if i % 2 == 0 else cream
        chi = c_hi if i % 2 == 0 else cr_hi
        clo = c_lo if i % 2 == 0 else cr_lo
        b.add_ellipsoid(
            (px, py, pz), (body_r * 1.12, body_r * 0.92, body_r * 0.85),
            subdiv=2, col=col, col_hi=chi, col_lo=clo,
            rot=(0.0, 0.0, ang + math.pi * 0.5), mat="organic_gloss",
        )
    # Dark glossy shrimp eyes on head
    for sy in (-1, 1):
        b.add_ellipsoid((0.118, -0.050 + sy * 0.022, 0.056), (0.012, 0.012, 0.012), subdiv=1, col="#18161A", col_hi="#44424A", col_lo="#08080A", mat="organic_gloss")
    # Fanned coral tail fin at the tail tip
    tail_a = -0.55 + 3.85
    tx, ty = math.cos(tail_a) * 0.081, math.sin(tail_a) * 0.081
    for da in (-0.42, 0.0, 0.42):
        fa = tail_a + 1.35 + da
        b.add_ellipsoid(
            (tx + math.cos(fa) * 0.036, ty + math.sin(fa) * 0.036, 0.024),
            (0.036, 0.016, 0.008), subdiv=1, col="#E85A34", col_hi="#FF9874", col_lo=c_lo,
            rot=(0, 0, fa), mat="organic_gloss",
        )
    # Sweeping delicate shrimp feelers
    for side in (-1.0, 1.0):
        f_pts = [
            (0.110, -0.058 + side * 0.016, 0.044),
            (0.158, -0.105 + side * 0.035, 0.034),
            (0.192, -0.130 + side * 0.058, 0.022),
        ]
        b.add_tube(f_pts, [0.006, 0.004, 0.002], sides=5, col="#E46C42", col_hi=c_hi, col_lo=c_lo, mat="organic_gloss")
    return b


# 11. bread_drop.glb — Crusty golden scored bread loaf!
def build_bread_drop():
    b = ItemMeshBuilder("bread_drop", default_mat="cloth")
    crust, cr_hi, cr_lo = "#C88A3E", "#EEB868", "#7E4B18"
    crumb, cb_hi, cb_lo = "#F2DAA4", "#FFF2CF", "#C4A468"

    # Flattened hearth base rim
    b.add_ellipsoid((0.0, 0.0, 0.036), (0.210, 0.125, 0.044), subdiv=2, col="#A66B2A", col_hi="#CC8E44", col_lo="#663B12", flatten_bottom=0.62, mat="cloth", jitter=0.026)
    # Plump domed golden artisan bread loaf body
    b.add_ellipsoid((0.0, 0.0, 0.068), (0.205, 0.122, 0.095), subdiv=3, col=crust, col_hi=cr_hi, col_lo=cr_lo, noise=0.035, seed=71, flatten_bottom=0.42, mat="cloth", jitter=0.028)

    # 3 classic diagonal baker's score slashes exposing pale golden inner crumb + crispy lip edges!
    for sx in (-0.092, 0.0, 0.092):
        # Pale warm crumb strip peeking out of score
        b.add_ellipsoid(
            (sx, 0.0, 0.146), (0.020, 0.088, 0.016), subdiv=2,
            col=crumb, col_hi=cb_hi, col_lo=cb_lo,
            rot=(0.0, 0.0, math.radians(-28)), mat="cloth", jitter=0.018,
        )
        # Crispy toasted crust ears bordering the slash
        for side in (-1.0, 1.0):
            b.add_ellipsoid(
                (sx + side * 0.019, -side * 0.008, 0.144), (0.011, 0.086, 0.013), subdiv=1,
                col="#A66622", col_hi="#D89240", col_lo="#683A0E",
                rot=(0.0, 0.0, math.radians(-28)), mat="cloth",
            )
    return b


# 12. cake_drop.glb — Layered cream-and-cherry cake!
def build_cake_drop():
    b = ItemMeshBuilder("cake_drop", default_mat="cloth")
    sponge, sp_hi, sp_lo = "#E8BC68", "#FFE098", "#B28234"
    jam, jam_hi, jam_lo = "#7C2824", "#A83E38", "#4A1210"
    cream, cm_hi, cm_lo = "#FAF4E4", "#FFFFFF", "#D8CEB8"

    # Bottom golden sponge layer (softly beveled square-rounded classic OSRS cake!)
    b.add_box((0.0, 0.0, 0.036), (0.31, 0.31, 0.072), col=sponge, col_hi=sp_hi, col_lo=sp_lo, bevel=0.022, bevel_segs=2, mat="cloth")
    # Rich chocolate/berry filling middle stripe
    b.add_box((0.0, 0.0, 0.082), (0.316, 0.316, 0.026), col=jam, col_hi=jam_hi, col_lo=jam_lo, bevel=0.008, mat="organic_gloss")
    # Upper golden sponge layer
    b.add_box((0.0, 0.0, 0.126), (0.31, 0.31, 0.068), col=sponge, col_hi=sp_hi, col_lo=sp_lo, bevel=0.022, bevel_segs=2, mat="cloth")
    # Thick billowing cream-white buttercream frosting cap
    b.add_box((0.0, 0.0, 0.166), (0.322, 0.322, 0.034), col=cream, col_hi=cm_hi, col_lo=cm_lo, bevel=0.014, bevel_segs=2, mat="cloth")
    # Scalloped icing drips draping over all 4 edges!
    for side in (-1.0, 1.0):
        for off in (-0.11, -0.036, 0.036, 0.11):
            drip_h = 0.026 + 0.012 * abs(math.sin(off * 24.0 + side))
            b.add_ellipsoid((off, side * 0.158, 0.154 - drip_h * 0.45), (0.024, 0.014, drip_h), subdiv=1, col=cream, col_hi=cm_hi, col_lo=cm_lo, mat="cloth")
            b.add_ellipsoid((side * 0.158, off, 0.154 - drip_h * 0.45), (0.014, 0.024, drip_h), subdiv=1, col=cream, col_hi=cm_hi, col_lo=cm_lo, mat="cloth")

    # 5 glossy crimson cherries perched on cream rosettes (center + 4 corners)!
    cherries = [(0.0, 0.0), (-0.095, -0.095), (0.095, -0.095), (-0.095, 0.095), (0.095, 0.095)]
    for cx, cy in cherries:
        b.add_ellipsoid((cx, cy, 0.184), (0.034, 0.034, 0.016), subdiv=1, col="#FFFDF6", col_hi="#FFFFFF", col_lo="#DCD2BE", mat="cloth")
        b.add_ellipsoid((cx, cy, 0.205), (0.024, 0.024, 0.022), subdiv=2, col="#DE1628", col_hi="#FF6A78", col_lo="#7C0812", mat="organic_gloss")
        # Tiny arched green cherry stem
        b.add_tube([(cx, cy, 0.222), (cx + 0.008, cy + 0.005, 0.242), (cx + 0.018, cy + 0.010, 0.248)], [0.004, 0.003, 0.002], sides=5, col="#4A8A2A", col_hi="#70BA46", col_lo="#285016", mat="wood")
    return b


# 13. gem_cut_drop.glb — Faceted sparkling diamond/ruby gem!
def build_gem_cut_drop():
    b = ItemMeshBuilder("gem_cut_drop", default_mat="gem_ruby", split_angle_deg=15.0)
    # Classic octagonal brilliant-cut OSRS gemstone (razor-crisp flat facets!)
    # Sculpted upright then tilted slightly on a pavilion facet so the sparkling crown faces the camera!
    bm = bmesh.new()
    sides = 8
    r_table = 0.088
    r_girdle = 0.158
    z_table = 0.118
    z_girdle_top = 0.044
    z_girdle_bot = 0.024
    z_culet = -0.105

    v_culet = bm.verts.new((0.0, 0.0, z_culet))
    ring_table = []
    ring_star = []
    ring_gt = []
    ring_gb = []

    for i in range(sides):
        a = (2.0 * math.pi * i) / sides
        am = a + math.pi / sides
        ring_table.append(bm.verts.new((math.cos(a) * r_table, math.sin(a) * r_table, z_table)))
        ring_star.append(bm.verts.new((math.cos(am) * (r_table * 0.52 + r_girdle * 0.48), math.sin(am) * (r_table * 0.52 + r_girdle * 0.48), (z_table + z_girdle_top) * 0.52)))
        ring_gt.append(bm.verts.new((math.cos(a) * r_girdle, math.sin(a) * r_girdle, z_girdle_top)))
        ring_gb.append(bm.verts.new((math.cos(a) * r_girdle, math.sin(a) * r_girdle, z_girdle_bot)))

    # Flat octagonal top table
    bm.faces.new(ring_table)
    for i in range(sides):
        ni = (i + 1) % sides
        # Star & kite crown facets!
        bm.faces.new((ring_table[i], ring_gt[i], ring_star[i]))
        bm.faces.new((ring_table[i], ring_star[i], ring_table[ni]))
        bm.faces.new((ring_table[ni], ring_star[i], ring_gt[ni]))
        bm.faces.new((ring_gt[i], ring_gt[ni], ring_star[i]))
        # Crisp girdle band
        bm.faces.new((ring_gb[i], ring_gb[ni], ring_gt[ni], ring_gt[i]))
        # Pavilion crystal facets tapering to sharp culet
        bm.faces.new((ring_gb[ni], ring_gb[i], v_culet))

    # Tilt gem naturally so it rests on one pavilion facet with sparkling table angled toward the player!
    tilt_mat = Matrix.Scale(1.08, 4) @ Euler((math.radians(34), math.radians(-14), math.radians(18)), "XYZ").to_matrix().to_4x4()
    bmesh.ops.transform(bm, matrix=tilt_mat, verts=bm.verts)
    b._finish_bm(bm, "#B80A24", "#FF4E68", "#42020B", mat="gem_ruby", smooth=False, jitter=0.055, ao_z=0.08)

    # Subtle smaller sparkling diamond-white facet glint resting beside the ruby crown for unmistakable treasure gleam!
    bm2 = bmesh.new()
    bmesh.ops.create_icosphere(bm2, subdivisions=1, radius=0.020)
    for v in bm2.verts:
        v.co.z *= 1.45
    bmesh.ops.transform(bm2, matrix=Matrix.Translation(Vector((0.105, 0.090, -0.022))) @ Euler((0.4, 0.3, 0.6), "XYZ").to_matrix().to_4x4(), verts=bm2.verts)
    b._finish_bm(bm2, "#FFF2F6", "#FFFFFF", "#FFAEBC", mat="gem_ruby", smooth=False, jitter=0.01, ao_z=0.0, unlit=True)
    return b


# 14. cowhide_drop.glb — Folded spotted cowhide leather!
def build_cowhide_drop():
    b = ItemMeshBuilder("cowhide_drop", default_mat="leather")
    hide_mid, hide_hi, hide_lo = "#EDE6D6", "#FFFDF6", "#B8AE9A"
    suede_mid, suede_hi, suede_lo = "#B88856", "#DCAD78", "#7A5430"
    spot_mid, spot_hi, spot_lo = "#342720", "#544238", "#18110E"

    # Lower spread cowhide sheet with organic wavy pelt lobes
    def lower_hide(u, v):
        x = (u - 0.5) * 0.44
        y = (v - 0.5) * 0.38
        ang = math.atan2(y, x)
        lobe = 1.0 + 0.14 * math.cos(4.0 * ang + 0.4) + 0.06 * math.sin(3.0 * ang)
        x *= lobe
        y *= lobe
        z = 0.014 + 0.014 * math.sin(u * math.pi) * math.sin(v * math.pi) + 0.008 * math.sin(u * 9.0 + v * 5.0)
        return (x, y, z)

    b.add_curved_sheet(lower_hide, nu=12, nv=10, thickness=0.014, col=hide_mid, col_hi=hide_hi, col_lo=hide_lo, mat="leather")

    # Folded-over top corner flap showing warm tan suede underside with organic wavy hide edge!
    def folded_flap(u, v):
        x = -0.04 + u * 0.23
        y = -0.14 + v * 0.25
        # Organic curved edge taper instead of a stiff square
        edge_wave = 0.024 * math.sin(v * math.pi * 2.2 + 0.5) * u
        x += edge_wave - 0.028 * ((v - 0.5) ** 2) * u
        arch = math.sin(u * math.pi) * 0.032
        z = 0.038 + arch + 0.016 * (1.0 - u) * math.sin(v * math.pi)
        return (x, y, z)

    b.add_curved_sheet(folded_flap, nu=8, nv=8, thickness=0.012, col=suede_mid, col_hi=suede_hi, col_lo=suede_lo, mat="leather")

    # Fold crease roll along the bend of the cowhide
    b.add_tube(
        [(-0.045, -0.135, 0.040), (-0.038, -0.02, 0.048), (-0.042, 0.105, 0.038)],
        [0.018, 0.022, 0.017], sides=8, col=hide_mid, col_hi=hide_hi, col_lo=hide_lo, mat="leather",
    )

    # 5 unmistakable Holstein dark brown/black cowhide spots across the cream hide!
    spots = [
        ((-0.125,  0.075, 0.028), (0.066, 0.048, 0.011),  0.40),
        ((-0.145, -0.068, 0.026), (0.056, 0.044, 0.010), -0.55),
        (( 0.065,  0.115, 0.026), (0.058, 0.042, 0.010),  0.25),
        ((-0.075,  0.125, 0.025), (0.036, 0.028, 0.009),  0.85),
        (( 0.145, -0.118, 0.024), (0.046, 0.036, 0.009), -0.35),
    ]
    for pos, rads, yaw in spots:
        b.add_ellipsoid(pos, rads, subdiv=2, col=spot_mid, col_hi=spot_hi, col_lo=spot_lo, rot=(0, 0, yaw), noise=0.10, seed=int(abs(pos[0] * 100)) + 7, mat="leather")
    return b


# 15. wool_drop.glb — Fluffy spun white wool bundle!
def build_wool_drop():
    b = ItemMeshBuilder("wool_drop", default_mat="cloth")
    wool, w_hi, w_lo = "#F2EFE6", "#FFFFFF", "#C6BFB0"

    # Clustered soft puffy organic cloud-like wool puffs gathered into a plump sheared fleece bundle
    puffs = [
        (( 0.00,  0.00, 0.105), (0.145, 0.115, 0.098), 11),
        ((-0.11,  0.02, 0.088), (0.095, 0.088, 0.080), 12),
        (( 0.11, -0.02, 0.088), (0.098, 0.086, 0.082), 13),
        ((-0.06, -0.07, 0.076), (0.082, 0.076, 0.070), 14),
        (( 0.07,  0.07, 0.082), (0.084, 0.078, 0.072), 15),
        ((-0.07,  0.08, 0.080), (0.076, 0.072, 0.066), 16),
        (( 0.06, -0.08, 0.075), (0.078, 0.070, 0.065), 17),
        (( 0.01,  0.01, 0.165), (0.092, 0.082, 0.062), 18),
        ((-0.15, -0.03, 0.068), (0.065, 0.062, 0.056), 19),
        (( 0.15,  0.02, 0.068), (0.066, 0.060, 0.056), 20),
    ]
    for pos, rads, seed in puffs:
        b.add_ellipsoid(pos, rads, subdiv=2, col=wool, col_hi=w_hi, col_lo=w_lo, noise=0.09, seed=seed, flatten_bottom=0.22, mat="cloth", jitter=0.016)

    # Twin rustic hemp twine wraps visibly cinching outside the fluffy white wool bundle!
    for tx in (-0.013, 0.013):
        twine_pts = []
        for i in range(19):
            a = (2.0 * math.pi * i) / 18.0
            twine_pts.append((tx, math.cos(a) * 0.138, 0.106 + math.sin(a) * 0.118))
        b.add_tube(twine_pts, [0.011] * len(twine_pts), sides=6, col="#8E6436", col_hi="#BE8C52", col_lo="#54381A", cap_start=False, cap_end=False, mat="wood")
    # Clear knotted twine bow sitting proudly atop the wool bundle
    b.add_ellipsoid((0.0, 0.0, 0.226), (0.020, 0.018, 0.014), subdiv=1, col="#8E6436", col_hi="#BE8C52", col_lo="#54381A", mat="wood")
    for side in (-1.0, 1.0):
        b.add_tube([(0.0, 0.0, 0.228), (side * 0.044, side * 0.024, 0.244), (side * 0.062, -side * 0.012, 0.220)], [0.010, 0.009, 0.005], sides=5, col="#8E6436", col_hi="#BE8C52", col_lo="#54381A", mat="wood")
    return b


# 16. feather_drop.glb — Curved white quill feather!
def build_feather_drop():
    b = ItemMeshBuilder("feather_drop", default_mat="cloth")
    # Gracefully arching ivory rachis quill shaft
    n_pts = 11
    spine = []
    rads = []
    for i in range(n_pts):
        t = i / (n_pts - 1)
        x = -0.22 + t * 0.44
        y = 0.042 * math.sin(t * math.pi * 0.95) - 0.015 * t
        z = 0.012 + 0.058 * math.sin(t * math.pi * 0.85) + 0.018 * (t * t)
        spine.append((x, y, z))
        rads.append(0.009 * (1.0 - 0.68 * t) + 0.002)
    b.add_tube(spine, rads, sides=8, col="#EBE2CC", col_hi="#FFFBF0", col_lo="#B8AA8E", mat="bone")

    # Asymmetric sculpted white feather vanes with 3 authentic crisp barb notches!
    def build_vane(side: float):
        segs = 18
        rings = []
        for i in range(segs + 1):
            t = i / segs
            s_t = 0.22 + t * 0.78  # starts above the bare quill shaft
            x = -0.22 + s_t * 0.44
            y0 = 0.042 * math.sin(s_t * math.pi * 0.95) - 0.015 * s_t
            z0 = 0.012 + 0.058 * math.sin(s_t * math.pi * 0.85) + 0.018 * (s_t * s_t)
            base_w = (0.072 if side > 0 else 0.048) * (math.sin(t * math.pi) ** 0.72)
            # Authentic feather barb V-notches!
            notch = 1.0
            if side > 0:
                if abs(t - 0.36) < 0.045:
                    notch = 0.42
                elif abs(t - 0.68) < 0.040:
                    notch = 0.50
            else:
                if abs(t - 0.52) < 0.042:
                    notch = 0.45
            w = max(0.003, base_w * notch)
            # Gentle concave cup upward across vane width
            y_mid = y0 + side * w * 0.55
            y_out = y0 + side * w
            z_mid = z0 + 0.006 * (w / 0.07)
            z_out = z0 + 0.012 * (w / 0.07)
            th = 0.0045
            rings.append([
                (x, y0,    z0 + th),
                (x, y_mid, z_mid + th * 0.8),
                (x, y_out, z_out),
                (x, y_mid, z_mid - th * 0.8),
                (x, y0,    z0 - th),
            ])
        b.add_loft(rings, col="#F7F5EE", col_hi="#FFFFFF", col_lo="#CFCAC0", mat="cloth", smooth=True, jitter=0.014)

    build_vane(1.0)
    build_vane(-1.0)
    return b


# 17. arrow_bundle_drop.glb — Tied bundle of feathered arrows!
def build_arrow_bundle_drop():
    b = ItemMeshBuilder("arrow_bundle_drop", default_mat="wood")
    shaft_mid, shaft_hi, shaft_lo = "#A87E48", "#D4AA6E", "#6C4C24"
    head_mid, head_hi, head_lo = "#B8C4D0", "#F2F8FF", "#646E7A"
    fletch_r, fletch_rhi, fletch_rlo = "#D82828", "#FF5C5C", "#821212"
    fletch_w, fletch_whi, fletch_wlo = "#F4F0E6", "#FFFFFF", "#C4BEB2"

    # 7 arrows arranged in a classic hexagonal tied bundle resting horizontally
    offsets = [
        ( 0.000,  0.000,  0.00),
        ( 0.022,  0.000,  0.04),
        (-0.022,  0.000, -0.04),
        ( 0.011,  0.020,  0.02),
        (-0.011,  0.020, -0.03),
        ( 0.011, -0.020, -0.02),
        (-0.011, -0.020,  0.03),
    ]
    for idx, (oy, oz, yaw_fan) in enumerate(offsets):
        m4 = Matrix.Translation(Vector((0.0, oy * 1.15, 0.056 + oz * 1.15))) @ Euler((0.0, 0.0, yaw_fan), "XYZ").to_matrix().to_4x4()
        p0 = tuple(m4 @ Vector((-0.22, 0, 0)))
        p1 = tuple(m4 @ Vector(( 0.19, 0, 0)))
        b.add_tube([p0, p1], [0.008, 0.008], sides=7, col=shaft_mid, col_hi=shaft_hi, col_lo=shaft_lo, mat="wood")

        # Barbed steel arrowhead at +X tip
        tip_pts = [
            (-0.012,  0.000),
            ( 0.004,  0.019),
            ( 0.068,  0.000),
            ( 0.004, -0.019),
        ]
        tip_c = tuple(m4 @ Vector((0.185, 0, 0)))
        b.add_extruded_poly(tip_pts, thickness=0.009, center=tip_c, rot=(idx * 0.45, 0.0, yaw_fan), col=head_mid, col_hi=head_hi, col_lo=head_lo, mat="metal_weapon", smooth=False)

        # 3 vibrant crimson & white fletching feathers at -X nock end
        for k in range(3):
            fa = k * (2.0 * math.pi / 3.0) + idx * 0.35
            f_col = (fletch_r, fletch_rhi, fletch_rlo) if k != 2 else (fletch_w, fletch_whi, fletch_wlo)
            vane = [
                (-0.042, 0.006),
                (-0.034, 0.028),
                ( 0.034, 0.022),
                ( 0.045, 0.006),
            ]
            fc = tuple(m4 @ Vector((-0.172, 0, 0)))
            b.add_extruded_poly(vane, thickness=0.004, center=fc, rot=(fa, 0.0, yaw_fan), col=f_col[0], col_hi=f_col[1], col_lo=f_col[2], mat="cloth")

    # Snug leather binding strap + gleaming brass buckle around middle of arrow bundle!
    b.add_lathe(
        [(0.046, -0.026), (0.049, -0.022), (0.049, 0.022), (0.046, 0.026)],
        center=(0.0, 0.0, 0.056), sides=14, rot=(0.0, math.pi * 0.5, 0.0),
        col="#5E381E", col_hi="#8A5632", col_lo="#361E0E", mat="leather",
    )
    b.add_box((0.0, 0.0, 0.104), (0.034, 0.028, 0.012), col="#E4AE28", col_hi="#FFE478", col_lo="#986C10", bevel=0.003, mat="metal_gold")
    return b


# 18. bank_note_drop.glb — Curled cream parchment certificate!
def build_bank_note_drop():
    b = ItemMeshBuilder("bank_note_drop", default_mat="cloth")
    # Gently curled cream-tan OSRS bank note parchment sheet
    def note_surf(u, v):
        x = (u - 0.5) * 0.36
        y = (v - 0.5) * 0.30
        # Classic gentle parchment corner curl at top-right & bottom-left + subtle paper wave
        curl_tr = max(0.0, (u - 0.65) * (v - 0.60)) * 0.24
        curl_bl = max(0.0, (0.35 - u) * (0.40 - v)) * 0.16
        wave = 0.010 * math.sin(u * math.pi * 1.4) * math.cos(v * math.pi)
        z = 0.008 + curl_tr + curl_bl + wave
        return (x, y, z)

    b.add_curved_sheet(note_surf, nu=12, nv=10, thickness=0.009, col="#F2E4C0", col_hi="#FFF8E2", col_lo="#C4AE80", mat="cloth", jitter=0.014)

    # Crisp dark-ink ornamental border frame & certificate script lines resting flush on parchment surface!
    ink, ink_hi, ink_lo = "#4D3B26", "#6E563B", "#2A1E12"
    # Decorative header bar & 4 script lines
    line_specs = [
        ( 0.088, -0.105,  0.105, 0.014),
        ( 0.042, -0.115,  0.095, 0.008),
        ( 0.004, -0.115,  0.110, 0.008),
        (-0.034, -0.115,  0.072, 0.008),
        (-0.072, -0.115,  0.032, 0.008),
    ]
    for ly, x0, x1, w in line_specs:
        pts = []
        for i in range(6):
            t = i / 5.0
            px = x0 + (x1 - x0) * t
            u = clamp01(px / 0.36 + 0.5)
            v = clamp01(ly / 0.30 + 0.5)
            _, _, pz = note_surf(u, v)
            pts.append((px, ly, pz + 0.0055))
        b.add_tube(pts, [w * 0.5] * len(pts), sides=4, col=ink, col_hi=ink_hi, col_lo=ink_lo, mat="cloth")

    # Crimson wax seal stamp + twin ribbon tails in bottom-right corner!
    su, sv = clamp01(0.095 / 0.36 + 0.5), clamp01(-0.078 / 0.30 + 0.5)
    _, _, sz = note_surf(su, sv)
    b.add_lathe(
        [(0.034, 0.0), (0.038, 0.005), (0.036, 0.011), (0.028, 0.014)],
        center=(0.095, -0.078, sz + 0.004), sides=14,
        col="#CC1E28", col_hi="#FF5C66", col_lo="#7A0C12", mat="organic_gloss",
    )
    b.add_lathe(
        [(0.022, 0.013), (0.022, 0.017)],
        center=(0.095, -0.078, sz + 0.004), sides=12,
        col="#E8A828", col_hi="#FFE074", col_lo="#98640E", mat="metal_gold",
    )
    return b


# 19. birds_nest_drop.glb — Woven twig nest w/ speckled eggs!
def build_birds_nest_drop():
    b = ItemMeshBuilder("birds_nest_drop", default_mat="wood")
    twigs = [
        ("#6E4B2A", "#986B40", "#422B16"),
        ("#845C34", "#B2804C", "#52361C"),
        ("#583B20", "#805832", "#34200E"),
    ]
    # Woven organic twig bowl base + rim (20 interlocking curved twigs!)
    b.add_lathe(
        [(0.115, 0.000), (0.155, 0.032), (0.172, 0.076), (0.160, 0.110), (0.132, 0.112), (0.118, 0.068), (0.005, 0.052)],
        sides=16, col="#6A4726", col_hi="#92663C", col_lo="#3E2814", mat="wood", jitter=0.035,
    )
    # Soft warm straw lining inside the bowl
    b.add_ellipsoid((0.0, 0.0, 0.066), (0.116, 0.112, 0.024), subdiv=2, col="#C4A454", col_hi="#E8CA78", col_lo="#886E2E", noise=0.10, seed=81, mat="cloth")

    # 18 braided protruding twigs wrapping around the outer wall & rim
    for i in range(18):
        a0 = (2.0 * math.pi * i) / 18.0
        a1 = a0 + 0.58 + 0.15 * det_hash(i, 1.0, 2.0, 91)
        a2 = a1 + 0.52
        z_lvl = 0.032 + (i % 3) * 0.034 + 0.008 * det_hash(i, 3.0, 4.0, 92)
        r_mid = 0.145 + (i % 3) * 0.015
        pts = [
            (math.cos(a0) * (r_mid + 0.022), math.sin(a0) * (r_mid + 0.022), max(0.012, z_lvl - 0.010)),
            (math.cos(a1) * (r_mid + 0.006), math.sin(a1) * (r_mid + 0.006), z_lvl + 0.012),
            (math.cos(a2) * (r_mid + 0.028), math.sin(a2) * (r_mid + 0.028), z_lvl + 0.020),
        ]
        cm, ch, cl = twigs[i % 3]
        b.add_tube(pts, [0.011, 0.012, 0.007], sides=6, col=cm, col_hi=ch, col_lo=cl, mat="wood")

    # 3 adorable smooth speckled robin's-egg-blue / warm-cream eggs nestled inside!
    eggs = [
        ((-0.044, -0.026, 0.098), (0.046, 0.034, 0.034), (0.18,  0.22,  0.45), "#88D4E2", "#C4F2FA", "#4A90A0"),
        (( 0.046, -0.020, 0.098), (0.046, 0.034, 0.034), (-0.15, 0.18, -0.60), "#92DCE8", "#CCF6FF", "#5096A6"),
        (( 0.000,  0.048, 0.102), (0.047, 0.035, 0.035), (0.24, -0.14,  1.45), "#EFE6CE", "#FFFDF4", "#B8AE94"),
    ]
    for pos, rads, rot, cm, ch, cl in eggs:
        b.add_ellipsoid(pos, rads, subdiv=2, col=cm, col_hi=ch, col_lo=cl, rot=rot, mat="organic_gloss")
        # Tiny brown organic speckles on top of each egg
        for sp in ((-0.012, 0.008, 0.030), (0.014, -0.006, 0.029), (0.002, 0.012, 0.031)):
            b.add_ellipsoid((pos[0] + sp[0], pos[1] + sp[1], pos[2] + sp[2]), (0.006, 0.005, 0.004), subdiv=1, col="#6C4E32", col_hi="#8A6848", col_lo="#3E2A18", mat="organic_gloss")
    return b


# 20. tinderbox_drop.glb — Oak-and-brass tinderbox!
def build_tinderbox_drop():
    b = ItemMeshBuilder("tinderbox_drop", default_mat="wood")
    oak, oak_hi, oak_lo = "#7C522E", "#A87444", "#4A2E16"
    brass, br_hi, br_lo = "#E0AA28", "#FFE278", "#966A10"

    # Main beveled oak box base (hollowed look via dark inner tray)
    b.add_box((0.0, 0.0, 0.062), (0.32, 0.22, 0.124), col=oak, col_hi=oak_hi, col_lo=oak_lo, bevel=0.008, mat="wood")
    # Dark interior charcloth bed inside top of box
    b.add_box((0.0, 0.0, 0.122), (0.275, 0.178, 0.016), col="#302C28", col_hi="#4A443E", col_lo="#181614", mat="cloth")

    # Gleaming brass corner straps & bands wrapping the oak box!
    for sx in (-0.156, 0.156):
        b.add_box((sx, 0.0, 0.062), (0.018, 0.228, 0.126), col=brass, col_hi=br_hi, col_lo=br_lo, bevel=0.003, mat="metal_gold")
    for sy in (-0.106, 0.106):
        b.add_box((0.0, sy, 0.018), (0.328, 0.018, 0.022), col=brass, col_hi=br_hi, col_lo=br_lo, bevel=0.003, mat="metal_gold")
        b.add_box((0.0, sy, 0.114), (0.328, 0.018, 0.020), col=brass, col_hi=br_hi, col_lo=br_lo, bevel=0.003, mat="metal_gold")
    # Front brass clasp latch
    b.add_box((0.0, -0.116, 0.098), (0.056, 0.020, 0.052), col=brass, col_hi=br_hi, col_lo=br_lo, bevel=0.004, mat="metal_gold")

    # Flint rock shard & curved steel C-striker peeking out from inside!
    b.add_ellipsoid((-0.055, -0.015, 0.136), (0.054, 0.042, 0.028), subdiv=1, col="#6C727A", col_hi="#9AA2AC", col_lo="#3B4046", noise=0.16, seed=99, mat="stone", smooth=False)
    striker_pts = [
        (0.025, -0.045, 0.138),
        (0.072, -0.048, 0.140),
        (0.095,  0.000, 0.142),
        (0.072,  0.048, 0.140),
        (0.025,  0.045, 0.138),
    ]
    b.add_tube(striker_pts, [0.010] * 5, sides=6, col="#AAB4C0", col_hi="#E6F0FA", col_lo="#5C646E", mat="metal_iron")

    # Hinged oak lid propped ajar (~24 deg) around rear +Y hinge edge (y = +0.108, z = 0.124)
    hinge = Vector((0.0, 0.108, 0.124))
    lid_rot = Euler((math.radians(24), 0.0, 0.0), "XYZ").to_matrix().to_4x4()
    lid_m = Matrix.Translation(hinge) @ lid_rot

    def lid_pt(local_p):
        return tuple(lid_m @ Vector(local_p))

    b.add_box(lid_pt((0.0, -0.108, 0.018)), (0.326, 0.224, 0.036), col=oak, col_hi=oak_hi, col_lo=oak_lo, rot=(math.radians(24), 0.0, 0.0), bevel=0.008, mat="wood")
    # Brass bands across the lid
    for sx in (-0.115, 0.115):
        b.add_box(lid_pt((sx, -0.108, 0.022)), (0.026, 0.230, 0.036), col=brass, col_hi=br_hi, col_lo=br_lo, rot=(math.radians(24), 0.0, 0.0), bevel=0.003, mat="metal_gold")
    # Rear brass hinges
    for sx in (-0.10, 0.10):
        b.add_lathe([(0.012, -0.020), (0.012, 0.020)], center=(sx, 0.114, 0.124), sides=8, rot=(0, math.pi * 0.5, 0), col=brass, col_hi=br_hi, col_lo=br_lo, mat="metal_gold")
    return b


# ===========================================================================
# GROUP B: 10 HERO GEAR GROUND DROP MODELS
# ===========================================================================

def _build_scimitar_drop(name: str, blade_col, blade_hi, blade_lo, guard_col, guard_hi, guard_lo, guard_mat: str, grip_col, grip_hi, grip_lo, total_len=0.52):
    """Shared sculpted HDOS Scimitar geometry for iconic Dragon & Rune Scimitars."""
    b = ItemMeshBuilder(name, default_mat="metal_weapon")
    s = total_len / 0.52

    # Sweeping curved scimitar blade (lofted 6-point beveled diamond cross-section!)
    # Runs from hilt guard (x = -0.10*s) curving dramatically forward & sideways to hooked clip-point (x = +0.34*s)
    blade_specs = [
        # (x, spine_y, edge_y, half_thick) — iconic bold flared OSRS scimitar curve & hooked clip-point!
        (-0.095,  0.022, -0.026, 0.011),
        (-0.020,  0.020, -0.032, 0.011),
        ( 0.065,  0.010, -0.048, 0.011),
        ( 0.145, -0.006, -0.074, 0.010),
        ( 0.212, -0.030, -0.108, 0.009),
        ( 0.264, -0.056, -0.136, 0.008),  # Iconic broad flared OSRS scimitar belly!
        ( 0.296, -0.068, -0.122, 0.006),  # Sharp hooked clip-point step!
        ( 0.326, -0.088, -0.094, 0.002),  # Razor-sharp curved tip!
    ]
    rings = []
    for bx, sy, ey, ht in blade_specs:
        my = sy * 0.58 + ey * 0.42  # fuller ridge closer to spine
        rings.append([
            (bx * s, sy * s,  ht * 0.65 * s),
            (bx * s, my * s,  ht * s),
            (bx * s, ey * s,  0.0),
            (bx * s, my * s, -ht * s),
            (bx * s, sy * s, -ht * 0.65 * s),
        ])
    b.add_loft(rings, col=blade_col, col_hi=blade_hi, col_lo=blade_lo, mat="metal_weapon", smooth=True, jitter=0.012)

    # Raised bright fuller ridge along the sweeping curve
    fuller_pts = [((bx * s), (sy * 0.64 + ey * 0.36) * s, 0.0085 * s) for bx, sy, ey, _ in blade_specs[:-1]]
    b.add_tube(fuller_pts, [0.0045 * s * (1.0 - 0.55 * i / 6.0) for i in range(len(fuller_pts))], sides=5, col=blade_hi, col_hi="#FFFFFF", col_lo=blade_col, mat="metal_weapon")

    # Ornate swept crossguard + sweeping knuckle-bow guard!
    guard_pts = [
        (-0.100 * s,  0.068 * s, 0.0),
        (-0.095 * s,  0.032 * s, 0.0),
        (-0.095 * s, -0.035 * s, 0.0),
        (-0.115 * s, -0.076 * s, 0.0),
        (-0.165 * s, -0.082 * s, 0.0),
        (-0.215 * s, -0.052 * s, 0.0),
        (-0.226 * s, -0.004 * s, 0.0),
    ]
    guard_rads = [0.012 * s, 0.017 * s, 0.018 * s, 0.014 * s, 0.011 * s, 0.010 * s, 0.011 * s]
    b.add_tube(guard_pts, guard_rads, sides=8, col=guard_col, col_hi=guard_hi, col_lo=guard_lo, mat=guard_mat)
    # Crossguard bolster block
    b.add_box((-0.098 * s, -0.002 * s, 0.0), (0.028 * s, 0.072 * s, 0.032 * s), col=guard_col, col_hi=guard_hi, col_lo=guard_lo, bevel=0.006 * s, mat=guard_mat)

    # Ribbed dark leather hilt grip
    grip_profile = [
        (0.016 * s, -0.218 * s),
        (0.018 * s, -0.190 * s),
        (0.015 * s, -0.175 * s),
        (0.018 * s, -0.155 * s),
        (0.015 * s, -0.138 * s),
        (0.018 * s, -0.112 * s),
    ]
    b.add_lathe(grip_profile, sides=12, rot=(0, math.pi * 0.5, 0), col=grip_col, col_hi=grip_hi, col_lo=grip_lo, mat="leather")

    # Ornate flared pommel
    b.add_ellipsoid((-0.232 * s, 0.0, 0.0), (0.026 * s, 0.026 * s, 0.022 * s), subdiv=2, col=guard_col, col_hi=guard_hi, col_lo=guard_lo, mat=guard_mat)

    # Subtle dynamic cant on ground so the wide curved blade catches golden sunlight cleanly!
    b.transform_all(Euler((math.radians(10), math.radians(-3), math.radians(-18)), "XYZ").to_matrix().to_4x4())
    return b


# 21. dragon_scimitar_drop.glb — Legendary crimson & gold Dragon Scimitar!
def build_dragon_scimitar_drop():
    b = _build_scimitar_drop(
        "dragon_scimitar_drop",
        blade_col="#B81B1E", blade_hi="#FF5256", blade_lo="#620A0C",
        guard_col="#E6B22A", guard_hi="#FFE882", guard_lo="#9A6C0E", guard_mat="metal_gold",
        grip_col="#4E1C16", grip_hi="#7A3228", grip_lo="#280C0A",
        total_len=0.53,
    )
    return b


# 22. dragon_dagger_drop.glb — Iconic crimson & gold Dragon Dagger (dds)!
def build_dragon_dagger_drop():
    b = ItemMeshBuilder("dragon_dagger_drop", default_mat="metal_weapon")
    drg, drg_hi, drg_lo = "#B81B1E", "#FF5458", "#620A0C"
    gld, gld_hi, gld_lo = "#E6B22A", "#FFE882", "#9A6C0E"

    # Classic double-edged diamond-profile curved/leaf Dragon Dagger blade!
    blade_specs = [
        # (x, half_width, half_thick)
        (-0.045, 0.032, 0.011),
        ( 0.015, 0.036, 0.012),
        ( 0.085, 0.032, 0.010),
        ( 0.145, 0.022, 0.008),
        ( 0.195, 0.010, 0.005),
        ( 0.228, 0.001, 0.0015),
    ]
    rings = []
    for bx, hw, ht in blade_specs:
        # Subtle signature gentle S-wiggle of OSRS dragon dagger
        wy = 0.007 * math.sin((bx + 0.045) * 24.0)
        rings.append([
            (bx, wy,       ht),
            (bx, wy + hw,  0.0),
            (bx, wy,      -ht),
            (bx, wy - hw,  0.0),
        ])
    b.add_loft(rings, col=drg, col_hi=drg_hi, col_lo=drg_lo, mat="metal_weapon", smooth=True, jitter=0.012)

    # Swept horned golden crossguard
    q_pts = [
        (-0.018, -0.078, 0.0),
        (-0.045, -0.042, 0.0),
        (-0.052,  0.000, 0.0),
        (-0.045,  0.042, 0.0),
        (-0.018,  0.078, 0.0),
    ]
    b.add_tube(q_pts, [0.007, 0.015, 0.019, 0.015, 0.007], sides=8, col=gld, col_hi=gld_hi, col_lo=gld_lo, mat="metal_gold")
    b.add_box((-0.052, 0.0, 0.0), (0.026, 0.058, 0.030), col=gld, col_hi=gld_hi, col_lo=gld_lo, bevel=0.006, mat="metal_gold")

    # Dark wrapped grip
    b.add_lathe(
        [(0.015, -0.158), (0.018, -0.125), (0.015, -0.105), (0.018, -0.068)],
        sides=12, rot=(0, math.pi * 0.5, 0), col="#4A1A16", col_hi="#742E26", col_lo="#260A08", mat="leather",
    )
    # Ornate faceted golden orb pommel
    b.add_ellipsoid((-0.172, 0.0, 0.0), (0.024, 0.024, 0.022), subdiv=2, col=gld, col_hi=gld_hi, col_lo=gld_lo, mat="metal_gold")
    b.transform_all(Matrix.Scale(1.08, 4) @ Euler((math.radians(8), math.radians(-2), math.radians(-24)), "XYZ").to_matrix().to_4x4())
    return b


# 23. rune_scimitar_drop.glb — Iconic F2P cyan-teal Rune Scimitar!
def build_rune_scimitar_drop():
    return _build_scimitar_drop(
        "rune_scimitar_drop",
        blade_col="#3C94B8", blade_hi="#92E6FF", blade_lo="#1A5068",
        guard_col="#5EB4D6", guard_hi="#B0EEFF", guard_lo="#28647E", guard_mat="metal_weapon",
        grip_col="#543822", grip_hi="#805838", grip_lo="#2C1C10",
        total_len=0.52,
    )


# 24. rune_2h_drop.glb — Massive legendary Rune 2h Sword!
def build_rune_2h_drop():
    b = ItemMeshBuilder("rune_2h_drop", default_mat="metal_weapon")
    rune, r_hi, r_lo = "#3C94B8", "#94E8FF", "#1A5068"
    trim, t_hi, t_lo = "#62BCE0", "#B8F0FF", "#286680"

    # Broad imposing double-edged greatsword blade with deep beveled fuller!
    blade_specs = [
        (-0.085, 0.044, 0.013),
        ( 0.010, 0.042, 0.012),
        ( 0.110, 0.038, 0.011),
        ( 0.210, 0.033, 0.010),
        ( 0.280, 0.025, 0.008),
        ( 0.335, 0.002, 0.002),
    ]
    rings = []
    for bx, hw, ht in blade_specs:
        rings.append([
            (bx,  0.0,       ht * 0.72),  # recessed fuller channel
            (bx,  hw * 0.45, ht),
            (bx,  hw,        0.0),
            (bx,  hw * 0.45,-ht),
            (bx,  0.0,      -ht * 0.72),
            (bx, -hw * 0.45,-ht),
            (bx, -hw,        0.0),
            (bx, -hw * 0.45, ht),
        ])
    b.add_loft(rings, col=rune, col_hi=r_hi, col_lo=r_lo, mat="metal_weapon", smooth=True, jitter=0.010)

    # Wide flared greatsword crossguard!
    cg_pts = [
        (-0.072, -0.112, 0.0),
        (-0.088, -0.068, 0.0),
        (-0.095,  0.000, 0.0),
        (-0.088,  0.068, 0.0),
        (-0.072,  0.112, 0.0),
    ]
    b.add_tube(cg_pts, [0.011, 0.016, 0.020, 0.016, 0.011], sides=8, col=trim, col_hi=t_hi, col_lo=t_lo, mat="metal_weapon")
    b.add_box((-0.095, 0.0, 0.0), (0.030, 0.078, 0.032), col=trim, col_hi=t_hi, col_lo=t_lo, bevel=0.006, mat="metal_weapon")

    # Long two-handed wrapped leather grip + central metallic grip ring
    b.add_lathe(
        [(0.015, -0.228), (0.016, -0.175), (0.015, -0.105)],
        sides=12, rot=(0, math.pi * 0.5, 0), col="#563620", col_hi="#805434", col_lo="#2E1A0E", mat="leather",
    )
    b.add_lathe(
        [(0.020, -0.172), (0.020, -0.156)],
        sides=12, rot=(0, math.pi * 0.5, 0), col=trim, col_hi=t_hi, col_lo=t_lo, mat="metal_weapon",
    )
    # Heavy diamond runite pommel
    b.add_box((-0.242, 0.0, 0.0), (0.040, 0.040, 0.030), col=trim, col_hi=t_hi, col_lo=t_lo, rot=(0, 0, math.pi * 0.25), bevel=0.006, mat="metal_weapon")
    b.transform_all(Matrix.Scale(0.95, 4) @ Euler((math.radians(6), math.radians(-2), math.radians(-20)), "XYZ").to_matrix().to_4x4())
    return b


# 25. rune_kiteshield_drop.glb — Tall sculpted convex Rune Kiteshield!
def build_rune_kiteshield_drop():
    b = ItemMeshBuilder("rune_kiteshield_drop", default_mat="metal_weapon")
    rune, r_hi, r_lo = "#3C94B8", "#94E8FF", "#1A5068"
    rim, rm_hi, rm_lo = "#7CD8F8", "#D0F6FF", "#347A96"

    outline = shield_kite_outline(half_w=0.172, top_y=0.222, mid_y=0.04, bot_y=-0.238)
    # Main sculpted convex runite shield body
    b.add_extruded_poly(outline, thickness=0.028, bevel=0.007, dome_z=0.048, col=rune, col_hi=r_hi, col_lo=r_lo, mat="metal_weapon")

    # Raised gleaming metallic silver-cyan outer border rim wrapping all 12 perimeter segments!
    border_pts = [(x * 0.94, y * 0.94, 0.018 + 0.044 * max(0.0, 1.0 - (math.hypot(x, y) / 0.24) ** 2)) for (x, y) in outline]
    border_pts.append(border_pts[0])
    b.add_tube(border_pts, [0.014] * len(border_pts), sides=8, col=rim, col_hi=rm_hi, col_lo=rm_lo, cap_start=False, cap_end=False, mat="metal_weapon")

    # Iconic raised central vertical ridge + horizontal heraldic cross trim + central boss!
    spine_pts = [(0.0, y, 0.024 + 0.048 * max(0.0, 1.0 - (abs(y) / 0.238) ** 2)) for y in (-0.21, -0.10, 0.0, 0.10, 0.19)]
    b.add_tube(spine_pts, [0.008, 0.012, 0.014, 0.012, 0.009], sides=6, col=rim, col_hi=rm_hi, col_lo=rm_lo, mat="metal_weapon")
    cross_pts = [(x, 0.065, 0.024 + 0.048 * max(0.0, 1.0 - (math.hypot(x, 0.065) / 0.238) ** 2)) for x in (-0.145, -0.07, 0.0, 0.07, 0.145)]
    b.add_tube(cross_pts, [0.008, 0.011, 0.013, 0.011, 0.008], sides=6, col=rim, col_hi=rm_hi, col_lo=rm_lo, mat="metal_weapon")
    b.add_ellipsoid((0.0, 0.065, 0.076), (0.032, 0.032, 0.018), subdiv=2, col="#A6EBFF", col_hi="#FFFFFF", col_lo="#4A9CBE", mat="metal_weapon")

    # Subtle natural resting tilt on ground so shield face sparkles toward camera
    b.transform_all(Euler((math.radians(-8), math.radians(5), math.radians(14)), "XYZ").to_matrix().to_4x4())
    return b


# 26. anti_dragon_shield_drop.glb — Fiery orange-red Dragon Slayer Anti-Dragon Shield!
def build_anti_dragon_shield_drop():
    b = ItemMeshBuilder("anti_dragon_shield_drop", default_mat="metal_weapon")
    fire, f_hi, f_lo = "#DE5818", "#FF923E", "#862606"
    gold, g_hi, g_lo = "#E8B42C", "#FFE884", "#986C0E"
    crim, c_hi, c_lo = "#B81C18", "#F0483C", "#660A08"

    outline = shield_kite_outline(half_w=0.174, top_y=0.220, mid_y=0.04, bot_y=-0.236)
    # Fiery orange armored dragon-scale shield plate
    b.add_extruded_poly(outline, thickness=0.028, bevel=0.007, dome_z=0.050, col=fire, col_hi=f_hi, col_lo=f_lo, mat="metal_weapon")

    # Heavy gleaming golden riveted border trim
    border_pts = [(x * 0.94, y * 0.94, 0.018 + 0.045 * max(0.0, 1.0 - (math.hypot(x, y) / 0.24) ** 2)) for (x, y) in outline]
    border_pts.append(border_pts[0])
    b.add_tube(border_pts, [0.015] * len(border_pts), sides=8, col=gold, col_hi=g_hi, col_lo=g_lo, cap_start=False, cap_end=False, mat="metal_gold")
    for (rx, ry) in outline[::2]:
        rz = 0.026 + 0.045 * max(0.0, 1.0 - (math.hypot(rx, ry) / 0.24) ** 2)
        b.add_ellipsoid((rx * 0.94, ry * 0.94, rz), (0.011, 0.011, 0.009), subdiv=1, col="#FFE478", col_hi="#FFFFFF", col_lo="#A87812", mat="metal_gold")

    # Iconic embossed golden/crimson heraldic DRAGON HEAD & WINGS emblem right in center!
    # Sweeping crimson-gold wings flanking the dragon head
    for side in (-1.0, 1.0):
        wing = [
            (side * 0.018,  0.010),
            (side * 0.112,  0.095),
            (side * 0.125,  0.040),
            (side * 0.096, -0.022),
            (side * 0.052, -0.075),
            (side * 0.016, -0.040),
        ]
        if side < 0:
            wing = list(reversed(wing))
        b.add_extruded_poly(wing, thickness=0.014, center=(0.0, 0.01, 0.068), dome_z=0.012, col=crim, col_hi=c_hi, col_lo=c_lo, mat="metal_weapon")
    # Raised golden dragon skull, snout, horns & fiery crest
    b.add_ellipsoid((0.0, 0.040, 0.078), (0.042, 0.048, 0.022), subdiv=2, col=gold, col_hi=g_hi, col_lo=g_lo, mat="metal_gold")
    b.add_box((0.0, -0.028, 0.074), (0.044, 0.076, 0.022), col=gold, col_hi=g_hi, col_lo=g_lo, bevel=0.005, taper_x=0.65, mat="metal_gold")
    for side in (-1.0, 1.0):
        b.add_tube(
            [(side * 0.024, 0.068, 0.076), (side * 0.056, 0.118, 0.072), (side * 0.076, 0.142, 0.066)],
            [0.012, 0.009, 0.003], sides=6, col=gold, col_hi=g_hi, col_lo=g_lo, mat="metal_gold",
        )
    # Flaming diamond medallion below snout
    b.add_box((0.0, -0.125, 0.062), (0.038, 0.056, 0.016), col="#FFC842", col_hi="#FFF4A8", col_lo="#B86E0C", rot=(0, 0, math.pi * 0.25), bevel=0.003, mat="metal_gold")

    b.transform_all(Euler((math.radians(-8), math.radians(-5), math.radians(-12)), "XYZ").to_matrix().to_4x4())
    return b


# 27. full_helm_drop.glb — Iconic gleaming OSRS Full Helm resting upright on y=0! (Neutral bright polished steel — shines solo & tints cleanly!)
def build_full_helm_drop():
    b = ItemMeshBuilder("full_helm_drop", default_mat="metal_weapon")
    steel, st_hi, st_lo = "#CFD9E5", "#F8FCFF", "#7A8696"
    trim, tr_hi, tr_lo = "#E2EBF5", "#FFFFFF", "#8C98A8"
    dark, dk_hi, dk_lo = "#181C22", "#2C323C", "#0A0C0E"

    # Dark inner shadowed cavity core (visible cleanly through the iconic OSRS T-visor slit!)
    b.add_lathe(
        [(0.112, 0.015), (0.118, 0.140), (0.112, 0.250), (0.075, 0.300)],
        sides=16, col=dark, col_hi=dk_hi, col_lo=dk_lo, mat="stone", jitter=0.005, ao_z=0.0,
    )

    # Flared gorget neck rim resting solidly flat on y=0
    b.add_lathe(
        [(0.168, 0.000), (0.172, 0.022), (0.145, 0.058), (0.138, 0.088)],
        sides=18, scale_xy=(0.96, 1.08), col=steel, col_hi=st_hi, col_lo=st_lo, mat="metal_weapon",
    )

    # Smooth domed upper cranium + rear/side helmet shell
    b.add_lathe(
        [(0.140, 0.085), (0.146, 0.190), (0.142, 0.252), (0.122, 0.305), (0.082, 0.340), (0.025, 0.355)],
        sides=18, scale_xy=(0.95, 1.08), col=steel, col_hi=st_hi, col_lo=st_lo, mat="metal_weapon",
    )

    # Iconic angular OSRS front faceplates flanking the T-visor slit (facing -Y front!)
    # Sculpted brow visor peak overhanging the eyes
    b.add_box((0.0, -0.148, 0.236), (0.215, 0.078, 0.044), col=trim, col_hi=tr_hi, col_lo=tr_lo, rot=(math.radians(-16), 0, 0), bevel=0.009, taper_x=0.86, mat="metal_weapon")

    # Twin angled cheekplates leaving a crisp vertical central nasal slit & horizontal eye slit!
    for side in (-1.0, 1.0):
        b.add_box(
            (side * 0.078, -0.132, 0.122), (0.118, 0.082, 0.142),
            col=steel, col_hi=st_hi, col_lo=st_lo,
            rot=(math.radians(8), math.radians(-side * 8), math.radians(side * 24)),
            bevel=0.010, taper_x=0.88, mat="metal_weapon",
        )
        # Beveled chin/jaw bar meeting toward front
        b.add_box(
            (side * 0.048, -0.156, 0.068), (0.082, 0.044, 0.058),
            col=trim, col_hi=tr_hi, col_lo=tr_lo,
            rot=(math.radians(10), 0.0, math.radians(side * 22)),
            bevel=0.006, mat="metal_weapon",
        )

    # Bold recessed dark T-visor plate sitting flush in front of inner core for razor-sharp contrast!
    b.add_box((0.0, -0.155, 0.200), (0.148, 0.022, 0.028), col=dark, col_hi=dk_hi, col_lo=dk_lo, mat="stone", unlit=True)
    b.add_box((0.0, -0.156, 0.134), (0.032, 0.024, 0.136), col=dark, col_hi=dk_hi, col_lo=dk_lo, mat="stone", unlit=True)

    # Iconic bold central keel crest ridge sweeping from brow over skull crown to back of neck!
    crest_pts = [
        (0.0, -0.168, 0.246),
        (0.0, -0.125, 0.318),
        (0.0, -0.020, 0.366),
        (0.0,  0.105, 0.342),
        (0.0,  0.162, 0.240),
        (0.0,  0.164, 0.105),
    ]
    b.add_tube(crest_pts, [0.014, 0.019, 0.022, 0.020, 0.016, 0.012], sides=6, scale_xy=(0.62, 1.35), col=trim, col_hi=tr_hi, col_lo=tr_lo, mat="metal_weapon")
    return b


# 28. platebody_drop.glb — Sculpted gleaming OSRS Platebody cuirass lying chest-up! (Neutral bright steel — shines solo & tints cleanly!)
def build_platebody_drop():
    b = ItemMeshBuilder("platebody_drop", default_mat="metal_weapon")
    steel, st_hi, st_lo = "#CFD9E5", "#F8FCFF", "#7A8696"
    trim, tr_hi, tr_lo = "#E4EDF6", "#FFFFFF", "#8C98A8"
    dark, dk_hi, dk_lo = "#1C2028", "#303642", "#0E1014"

    # Sculpted domed breastplate cuirass resting flat on its back, chest facing skyward!
    cuirass_outline = [
        ( 0.000, -0.195),  # waist V-point
        ( 0.125, -0.155),
        ( 0.155, -0.025),
        ( 0.175,  0.105),  # broad heroic chest!
        ( 0.120,  0.185),  # shoulder strap
        ( 0.068,  0.160),  # neck cutout right
        ( 0.000,  0.135),  # collar notch
        (-0.068,  0.160),  # neck cutout left
        (-0.120,  0.185),
        (-0.175,  0.105),
        (-0.155, -0.025),
        (-0.125, -0.155),
    ]
    b.add_extruded_poly(cuirass_outline, thickness=0.068, center=(0, 0, 0.068), bevel=0.014, dome_z=0.062, col=steel, col_hi=st_hi, col_lo=st_lo, mat="metal_weapon")

    # Recessed dark interior neck & torso shadow cavity
    b.add_ellipsoid((0.0, 0.150, 0.072), (0.068, 0.044, 0.048), subdiv=1, col=dark, col_hi=dk_hi, col_lo=dk_lo, mat="stone")

    # Crisp central pectoral keel ridge & sculpted chest plates!
    b.add_tube(
        [(0.0, -0.165, 0.128), (0.0, -0.03, 0.154), (0.0, 0.115, 0.145)],
        [0.012, 0.018, 0.014], sides=6, col=trim, col_hi=tr_hi, col_lo=tr_lo, mat="metal_weapon",
    )
    for side in (-1.0, 1.0):
        # Sculpted angular pectoral bevel plates
        b.add_box((side * 0.072, 0.052, 0.132), (0.118, 0.116, 0.034), col=trim, col_hi=tr_hi, col_lo=tr_lo, rot=(math.radians(6), math.radians(side * 16), math.radians(-side * 8)), bevel=0.012, taper_x=0.84, taper_y=0.88, mat="metal_weapon")
        # Sleek sculpted medieval curved layered plate pauldrons (crisp armored plates, NOT round balls!)
        pauldron_main = [
            (side * 0.145,  0.162),
            (side * 0.228,  0.148),
            (side * 0.242,  0.072),
            (side * 0.212,  0.008),
            (side * 0.148,  0.025),
        ]
        if side < 0:
            pauldron_main = list(reversed(pauldron_main))
        b.add_extruded_poly(
            pauldron_main, thickness=0.042, center=(0.0, 0.0, 0.098),
            rot=(0.0, math.radians(side * 16), 0.0), bevel=0.009, dome_z=0.032,
            col=steel, col_hi=st_hi, col_lo=st_lo, mat="metal_weapon",
        )
        # Second stepped lower pauldron lame plate
        pauldron_lame = [
            (side * 0.165,  0.072),
            (side * 0.248,  0.058),
            (side * 0.236, -0.012),
            (side * 0.168, -0.002),
        ]
        if side < 0:
            pauldron_lame = list(reversed(pauldron_lame))
        b.add_extruded_poly(
            pauldron_lame, thickness=0.030, center=(0.0, 0.0, 0.072),
            rot=(0.0, math.radians(side * 22), 0.0), bevel=0.007, dome_z=0.020,
            col=trim, col_hi=tr_hi, col_lo=tr_lo, mat="metal_weapon",
        )
        # Dark recessed armhole opening beneath pauldrons
        b.add_ellipsoid((side * 0.180, 0.036, 0.048), (0.034, 0.044, 0.030), subdiv=1, col=dark, col_hi=dk_hi, col_lo=dk_lo, mat="stone")

    # Raised armored gorget collar rim around neckline
    collar_pts = []
    for i in range(9):
        a = math.radians(-160 + i * 20)
        collar_pts.append((math.cos(a) * 0.082, 0.176 + math.sin(a) * 0.050, 0.128))
    b.add_tube(collar_pts, [0.015] * len(collar_pts), sides=8, col=trim, col_hi=tr_hi, col_lo=tr_lo, mat="metal_weapon")

    # Dark leather waist belt + gleaming gold belt buckle!
    b.add_box((0.0, -0.105, 0.102), (0.285, 0.036, 0.072), col="#4E321C", col_hi="#744E2E", col_lo="#28180C", bevel=0.006, mat="leather")
    b.add_box((0.0, -0.105, 0.142), (0.054, 0.046, 0.018), col="#E6B22A", col_hi="#FFE882", col_lo="#986C0E", bevel=0.004, mat="metal_gold")

    # Layered lower waist tasset plates
    b.add_box((0.0, -0.165, 0.078), (0.245, 0.058, 0.056), col=steel, col_hi=st_hi, col_lo=st_lo, bevel=0.010, taper_x=0.90, mat="metal_weapon")
    b.transform_all(Euler((math.radians(-6), 0.0, math.radians(10)), "XYZ").to_matrix().to_4x4())
    return b


# 29. wizard_hat_drop.glb — Classic pointed blue OSRS Wizard Hat!
def build_wizard_hat_drop():
    b = ItemMeshBuilder("wizard_hat_drop", default_mat="cloth")
    blue, b_hi, b_lo = "#204EA8", "#4E86EB", "#0E265C"
    gold, g_hi, g_lo = "#E8B42A", "#FFE882", "#9A6C0E"

    # Wide gently wavy circular wizard brim resting naturally on y=0!
    bm = bmesh.new()
    sides = 24
    r_in, r_out = 0.095, 0.222
    rings_r = [r_in, (r_in + r_out) * 0.52, r_out]
    top_rings, bot_rings = [], []
    for ri, r in enumerate(rings_r):
        tr, br = [], []
        for s in range(sides):
            a = (2.0 * math.pi * s) / sides
            wave = 0.018 * math.sin(a * 3.0 + 0.5) * (ri / 2.0) + 0.010 * math.cos(a * 2.0) * (ri / 2.0)
            z_base = 0.036 - 0.014 * (ri / 2.0) + wave
            th = 0.014 if ri < 2 else 0.008
            tr.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, z_base + th)))
            br.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, z_base - th)))
        top_rings.append(tr)
        bot_rings.append(br)
    for ri in range(2):
        for s in range(sides):
            sn = (s + 1) % sides
            bm.faces.new((top_rings[ri][s], top_rings[ri + 1][s], top_rings[ri + 1][sn], top_rings[ri][sn]))
            bm.faces.new((bot_rings[ri][s], bot_rings[ri][sn], bot_rings[ri + 1][sn], bot_rings[ri + 1][s]))
    # Outer brim lip & dark inner cap
    for s in range(sides):
        sn = (s + 1) % sides
        bm.faces.new((bot_rings[2][s], bot_rings[2][sn], top_rings[2][sn], top_rings[2][s]))
    bm.faces.new(list(reversed(bot_rings[0])))
    b._finish_bm(bm, blue, b_hi, b_lo, mat="cloth", smooth=True, jitter=0.018)

    # Tall gracefully bent conical wizard crown with classic backward tip droop!
    cone_pts = [
        (0.000,  0.000, 0.038),
        (0.004,  0.006, 0.110),
        (0.012,  0.018, 0.185),
        (0.022,  0.044, 0.258),
        (0.030,  0.088, 0.320),
        (0.036,  0.136, 0.362),
        (0.038,  0.172, 0.352),  # Iconic wizard tip bend!
    ]
    cone_rads = [0.118, 0.098, 0.076, 0.054, 0.034, 0.016, 0.004]
    b.add_tube(cone_pts, cone_rads, sides=16, col=blue, col_hi=b_hi, col_lo=b_lo, noise=0.03, seed=121, mat="cloth")

    # Gleaming gold hatband + square wizard buckle wrapping the crown base!
    b.add_lathe(
        [(0.118, 0.048), (0.123, 0.058), (0.120, 0.082), (0.114, 0.088)],
        sides=20, col=gold, col_hi=g_hi, col_lo=g_lo, mat="metal_gold",
    )
    b.add_box((0.0, -0.122, 0.068), (0.048, 0.018, 0.042), col="#F4C434", col_hi="#FFF098", col_lo="#A47210", bevel=0.004, mat="metal_gold")
    # Tiny golden star accents twinkling on the blue cone
    for sp in [(-0.048, -0.046, 0.168), (0.052, -0.025, 0.218), (0.006, -0.052, 0.258)]:
        b.add_ellipsoid(sp, (0.014, 0.014, 0.014), subdiv=1, col="#FFD858", col_hi="#FFF8B8", col_lo="#B88218", mat="metal_gold")
    return b


# 30. cape_drop.glb — Draped royal crimson OSRS Adventurer's Cape w/ gold clasp!
def build_cape_drop():
    b = ItemMeshBuilder("cape_drop", default_mat="cloth")
    red, r_hi, r_lo = "#BA2026", "#F04C52", "#680C10"
    trim, t_hi, t_lo = "#8E1418", "#C82C32", "#4C080A"
    gold, g_hi, g_lo = "#E6B22A", "#FFE882", "#9A6C0E"

    # Sculpted naturally draped folded cape mantle resting gracefully on y=0!
    def cape_surf(u, v):
        # v=0 is top shoulder neckline (narrower), v=1 is wide flowing scalloped bottom hem
        w = 0.16 + 0.29 * (v ** 0.82)
        x = (u - 0.5) * w + 0.032 * math.sin(v * math.pi)
        y = 0.22 - v * 0.44
        # Realistic undulating fabric folds sweeping down the length of the cape
        folds = 0.036 * math.sin((u - 0.5) * math.pi * 4.2 + v * 1.4) * (0.35 + 0.65 * v)
        shoulder_lift = 0.052 * ((1.0 - v) ** 1.6) * math.sin(u * math.pi)
        hem_curl = 0.016 * (v ** 2.4) * math.cos(u * math.pi * 3.0)
        z = 0.022 + max(-0.012, folds) + shoulder_lift + hem_curl
        return (x, y, z)

    b.add_curved_sheet(cape_surf, nu=16, nv=12, thickness=0.014, col=red, col_hi=r_hi, col_lo=r_lo, mat="cloth", jitter=0.016)

    # Folded upper shoulder yoke draped softly over the neckline
    def yoke_surf(u, v):
        w = 0.16 + 0.11 * v
        x = (u - 0.5) * w
        y = 0.225 - v * 0.125
        arch = 0.044 * math.sin(u * math.pi) * (1.0 - 0.5 * v)
        z = 0.072 + arch + 0.012 * math.sin(u * math.pi * 3.0) * v
        return (x, y, z)

    b.add_curved_sheet(yoke_surf, nu=12, nv=6, thickness=0.014, col=trim, col_hi=t_hi, col_lo=t_lo, mat="cloth", jitter=0.014)

    # Twin gleaming golden clasp medallions + draped gold neck chain at the collar!
    for sx in (-0.062, 0.062):
        b.add_lathe(
            [(0.024, 0.0), (0.026, 0.008), (0.020, 0.014)],
            center=(sx, 0.195, 0.106), sides=12, rot=(math.radians(18), 0, 0),
            col=gold, col_hi=g_hi, col_lo=g_lo, mat="metal_gold",
        )
    chain_pts = [
        (-0.056, 0.195, 0.114),
        (-0.028, 0.172, 0.116),
        ( 0.000, 0.162, 0.118),
        ( 0.028, 0.172, 0.116),
        ( 0.056, 0.195, 0.114),
    ]
    b.add_tube(chain_pts, [0.007] * 5, sides=6, col="#F6C83A", col_hi="#FFF29C", col_lo="#A27210", mat="metal_gold")
    return b


def build_pot_drop():
    """31. Classic OSRS terracotta clay pot (Lumbridge Kitchen / flour pot ground drop, ~0.34m)."""
    b = ItemMeshBuilder("pot_drop", default_mat="stone")
    clay, c_hi, c_lo = "#BA6C44", "#E29266", "#6D3A20"
    rim, r_hi, r_lo = "#C97B50", "#EDA276", "#784226"
    # Hollow wheel-thrown terracotta vessel with rounded belly, collared neck & rolled lip!
    b.add_lathe(
        [
            (0.095, 0.000), (0.145, 0.055), (0.172, 0.140), (0.162, 0.215),
            (0.118, 0.270), (0.142, 0.305), (0.145, 0.335), (0.116, 0.338),
            (0.104, 0.295), (0.125, 0.215), (0.095, 0.065),
        ],
        sides=16, col=clay, col_hi=c_hi, col_lo=c_lo, cap_bottom=True, cap_top=False, mat="stone",
    )
    # Dark interior bottom disc so hollow opening reads with depth
    b.add_lathe([(0.100, 0.080), (0.100, 0.088)], sides=12, col="#361E12", col_hi="#4C2B1B", col_lo="#1C0E08", mat="stone")
    # Decorative raised earthenware belly collar ring
    b.add_lathe([(0.173, 0.145), (0.180, 0.160), (0.173, 0.175)], sides=16, col=rim, col_hi=r_hi, col_lo=r_lo, cap_bottom=False, cap_top=False, mat="stone")
    return b


def build_bucket_drop():
    """32. Classic OSRS oak-stave bucket bound with twin iron hoops & arched wire bail handle (~0.36m)."""
    b = ItemMeshBuilder("bucket_drop", default_mat="wood")
    oak, o_hi, o_lo = "#966A3C", "#BF8D56", "#583B1E"
    iron, i_hi, i_lo = "#484E5A", "#7A8496", "#23272F"
    # Tapered hollow oak stave bucket wall (open top!)
    b.add_lathe(
        [
            (0.115, 0.000), (0.148, 0.160), (0.168, 0.305), (0.146, 0.305),
            (0.128, 0.160), (0.102, 0.025),
        ],
        sides=14, col=oak, col_hi=o_hi, col_lo=o_lo, cap_bottom=True, cap_top=False, mat="wood",
    )
    # Recessed wooden interior floor
    b.add_lathe([(0.106, 0.028), (0.106, 0.036)], sides=12, col="#684826", col_hi="#855C34", col_lo="#3B2714", mat="wood")
    # Twin forged iron binding bands
    b.add_lathe([(0.130, 0.068), (0.136, 0.068), (0.140, 0.098), (0.134, 0.098)], sides=14, col=iron, col_hi=i_hi, col_lo=i_lo, cap_bottom=False, cap_top=False, mat="metal_iron")
    b.add_lathe([(0.156, 0.232), (0.162, 0.232), (0.166, 0.264), (0.160, 0.264)], sides=14, col=iron, col_hi=i_hi, col_lo=i_lo, cap_bottom=False, cap_top=False, mat="metal_iron")
    # Side iron ear lugs + arching curved bail handle leaning slightly sideways!
    for sx in (-0.166, 0.166):
        b.add_box((sx, 0.0, 0.302), (0.024, 0.036, 0.044), col=iron, col_hi=i_hi, col_lo=i_lo, mat="metal_iron")
    bail_pts = []
    for i in range(9):
        t = i / 8.0
        ang = math.pi * t
        bail_pts.append((math.cos(ang) * 0.168, math.sin(ang) * 0.075, 0.305 + math.sin(ang) * 0.145))
    b.add_tube(bail_pts, [0.011] * 9, sides=6, col=iron, col_hi=i_hi, col_lo=i_lo, mat="metal_iron")
    return b


def build_shears_drop():
    """33. Forged iron OSRS sheep shears with U-spring loop handle & twin sharp blades (~0.42m)."""
    b = ItemMeshBuilder("shears_drop", default_mat="metal_iron")
    steel, st_hi, st_lo = "#9AA4B2", "#DAE2EE", "#505764"
    iron, ir_hi, ir_lo = "#484E5A", "#7A8496", "#22262E"
    # Curved U-spring forged iron handle loop resting flat on ground
    loop_pts = [
        (-0.075, -0.042, 0.024), (-0.135, -0.052, 0.026), (-0.185, -0.030, 0.028),
        (-0.202,  0.000, 0.028), (-0.185,  0.030, 0.028), (-0.135,  0.052, 0.026),
        (-0.075,  0.042, 0.024),
    ]
    b.add_tube(loop_pts, [0.016, 0.018, 0.020, 0.022, 0.020, 0.018, 0.016], sides=8, col=iron, col_hi=ir_hi, col_lo=ir_lo, mat="metal_iron")
    # Twin bevelled gleaming steel shear blades angling cleanly forward to crossed points
    for side in (-1, 1):
        pts = [
            (-0.075, side * 0.042, 0.024 + (0.006 if side > 0 else 0.0)),
            ( 0.020, side * 0.024, 0.024 + (0.008 if side > 0 else 0.0)),
            ( 0.145, side * 0.046, 0.024 + (0.008 if side > 0 else 0.0)),
            ( 0.210, side * 0.018, 0.022 + (0.006 if side > 0 else 0.0)),
        ]
        b.add_tube(pts, [0.016, 0.022, 0.018, 0.004], sides=6, scale_xy=(0.45, 1.35), col=steel, col_hi=st_hi, col_lo=st_lo, mat="metal_weapon")
    # Central iron pivot rivet
    b.add_lathe([(0.016, 0.008), (0.016, 0.046)], center=(0.012, 0.0, 0.0), sides=8, col=iron, col_hi=ir_hi, col_lo=ir_lo, mat="metal_iron")
    return b


def build_egg_drop():
    """34. Smooth glossy OSRS farmyard cream-white chicken eggs resting cleanly side-by-side (~0.32m)."""
    b = ItemMeshBuilder("egg_drop", default_mat="organic_gloss")
    shell, sh_hi, sh_lo = "#F4ECE0", "#FFFFFF", "#B8AA98"
    warm, w_hi, w_lo = "#E8D5BC", "#FFF8EE", "#A69076"
    egg_prof = [
        (0.002, 0.000), (0.040, 0.010), (0.072, 0.038), (0.084, 0.082),
        (0.078, 0.132), (0.060, 0.175), (0.032, 0.204), (0.002, 0.214),
    ]
    # Primary upright-tilted ovoid farm egg
    b.add_lathe(
        egg_prof, center=(-0.085, -0.020, 0.0), sides=16, rot=(0.18, 0.14, 0.25),
        col=shell, col_hi=sh_hi, col_lo=sh_lo, mat="organic_gloss",
    )
    # Distinct companion speckled egg resting cleanly beside it on the ground (zero overlap!)
    b.add_lathe(
        egg_prof, center=(0.088, 0.025, 0.078), sides=16, rot=(1.42, 0.12, -0.55),
        col=warm, col_hi=w_hi, col_lo=w_lo, mat="organic_gloss",
    )
    return b


# ===========================================================================
# COMPLETE REGISTRY OF ALL 34 HDOS GROUND LOOT & HERO EQUIPMENT MODELS
# ===========================================================================
ITEM_REGISTRY = [
    # Loot & Resources (24)
    ("coins_pile",              "loot",     False, build_coins_pile),
    ("bones_drop",              "loot",     False, build_bones_drop),
    ("dragon_bones_drop",       "loot",     False, build_dragon_bones_drop),
    ("logs_drop",               "resource", False, build_logs_drop),
    ("ore_chunk_drop",          "resource", False, build_ore_chunk_drop),
    ("bar_ingot_drop",          "resource", True,  build_bar_ingot_drop),
    ("rune_stone_drop",         "magic",    False, build_rune_stone_drop),
    ("potion_vial_drop",        "consumable", False, build_potion_vial_drop),
    ("fish_lobster_drop",       "food",     False, build_fish_lobster_drop),
    ("fish_shrimp_drop",        "food",     False, build_fish_shrimp_drop),
    ("bread_drop",              "food",     False, build_bread_drop),
    ("cake_drop",               "food",     False, build_cake_drop),
    ("gem_cut_drop",            "treasure", False, build_gem_cut_drop),
    ("cowhide_drop",            "resource", False, build_cowhide_drop),
    ("wool_drop",               "resource", False, build_wool_drop),
    ("feather_drop",            "resource", False, build_feather_drop),
    ("arrow_bundle_drop",       "ammo",     False, build_arrow_bundle_drop),
    ("bank_note_drop",          "currency", False, build_bank_note_drop),
    ("birds_nest_drop",         "loot",     False, build_birds_nest_drop),
    ("tinderbox_drop",          "tool",     False, build_tinderbox_drop),
    ("pot_drop",                "tool",     False, build_pot_drop),
    ("bucket_drop",             "tool",     False, build_bucket_drop),
    ("shears_drop",             "tool",     False, build_shears_drop),
    ("egg_drop",                "food",     False, build_egg_drop),
    # Hero Gear Drops (10)
    ("dragon_scimitar_drop",    "hero_weapon", False, build_dragon_scimitar_drop),
    ("dragon_dagger_drop",      "hero_weapon", False, build_dragon_dagger_drop),
    ("rune_scimitar_drop",      "hero_weapon", False, build_rune_scimitar_drop),
    ("rune_2h_drop",            "hero_weapon", False, build_rune_2h_drop),
    ("rune_kiteshield_drop",    "hero_shield", False, build_rune_kiteshield_drop),
    ("anti_dragon_shield_drop", "hero_shield", False, build_anti_dragon_shield_drop),
    ("full_helm_drop",          "hero_armor",  True,  build_full_helm_drop),
    ("platebody_drop",          "hero_armor",  True,  build_platebody_drop),
    ("wizard_hat_drop",         "hero_armor",  False, build_wizard_hat_drop),
    ("cape_drop",               "hero_armor",  False, build_cape_drop),
]


# ---------------------------------------------------------------------------
# Strict Multi-Primitive GLB Binary Validator & Metadata Extractor
# ---------------------------------------------------------------------------
def inspect_glb(path: str):
    with open(path, "rb") as f:
        magic, version, length = struct.unpack("<4sII", f.read(12))
        assert magic == b"glTF" and version == 2, f"Invalid GLB header in {path}"
        chunk_len, chunk_type = struct.unpack("<I4s", f.read(8))
        assert chunk_type == b"JSON", f"Expected JSON chunk in {path}"
        gltf = json.loads(f.read(chunk_len).decode("utf-8"))
        # Read BIN chunk to verify zero NaNs across every float vertex in POSITION & NORMAL!
        bin_len, bin_type = struct.unpack("<I4s", f.read(8))
        assert bin_type == b"BIN\x00", f"Expected BIN chunk in {path}"
        bin_data = f.read(bin_len)

    prims = gltf["meshes"][0]["primitives"]
    assert len(prims) >= 1, f"No primitives in {path}"

    bmin = [1e9, 1e9, 1e9]
    bmax = [-1e9, -1e9, -1e9]
    tri_count = 0
    vert_count = 0

    for prim in prims:
        attrs = prim["attributes"]
        for req in ("POSITION", "NORMAL", "COLOR_0"):
            assert req in attrs, f"Missing attribute {req} in {path}"
        # Exhaustive NaN/Inf scan on raw POSITION and NORMAL float buffers
        for check_attr in ("POSITION", "NORMAL"):
            acc = gltf["accessors"][attrs[check_attr]]
            bv = gltf["bufferViews"][acc["bufferView"]]
            offset = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
            count = acc["count"] * 3
            vals = struct.unpack_from(f"<{count}f", bin_data, offset)
            for fv in vals:
                assert not (math.isnan(fv) or math.isinf(fv)), f"NaN/Inf in {check_attr} of {path}"
        pos_acc = gltf["accessors"][attrs["POSITION"]]
        pmin, pmax = pos_acc["min"], pos_acc["max"]
        for k in range(3):
            if pmin[k] < bmin[k]:
                bmin[k] = pmin[k]
            if pmax[k] > bmax[k]:
                bmax[k] = pmax[k]
        vert_count += pos_acc["count"]
        tri_count += gltf["accessors"][prim["indices"]]["count"] // 3

    bmin = [round(v, 4) for v in bmin]
    bmax = [round(v, 4) for v in bmax]
    size = [round(bmax[i] - bmin[i], 4) for i in range(3)]
    assert abs(bmin[1]) <= 0.002, f"Model {path} is NOT resting cleanly on y=0! boundsMin.y={bmin[1]}"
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
# Studio Contact Sheet Renderer (Imports real exported .glb files & renders Cycles!)
# ---------------------------------------------------------------------------
def render_studio_sheet(out_path: str, subset_indices=None, cols=6, res=(1800, 1500), samples=24):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.resolution_x = res[0]
    scene.render.resolution_y = res[1]
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"

    # Pleasant sunlit HDOS sky backdrop so metallic surfaces reflect warm sky & gleam!
    world = bpy.data.worlds.new("StudioSky")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.36, 0.44, 0.56, 1.0)
    bg.inputs["Strength"].default_value = 1.35

    items_to_show = [ITEM_REGISTRY[i] for i in subset_indices] if subset_indices is not None else ITEM_REGISTRY
    n = len(items_to_show)
    rows = math.ceil(n / cols)
    spacing_x = 0.72
    spacing_y = 0.72

    # Warm stone/grass studio floor grid so every ground item's silhouette & grounding shadow is clear!
    floor_w = cols * spacing_x + 0.8
    floor_h = rows * spacing_y + 0.8
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=(0, 0, -0.001))
    floor = bpy.context.active_object
    floor.scale = (floor_w, floor_h, 1.0)
    fmat = bpy.data.materials.new("StudioFloor")
    fmat.use_nodes = True
    fmat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.20, 0.24, 0.20, 1.0)
    fmat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.85
    floor.data.materials.append(fmat)

    # Subtle stone coaster disc under each item
    pmat = bpy.data.materials.new("PlinthMat")
    pmat.use_nodes = True
    pmat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.32, 0.34, 0.36, 1.0)
    pmat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.72

    for idx, (name, _cat, _tint, _fn) in enumerate(items_to_show):
        r = idx // cols
        c = idx % cols
        gx = (c - (cols - 1) * 0.5) * spacing_x
        gy = ((rows - 1) * 0.5 - r) * spacing_y

        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.29, depth=0.012, location=(gx, gy, -0.006))
        disc = bpy.context.active_object
        disc.data.materials.append(pmat)

        glb_path = os.path.join(OUT_DIR, f"{name}.glb")
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=glb_path)
        imported = [o for o in bpy.data.objects if o not in before]
        for o in imported:
            if o.parent is None:
                o.location = (gx, gy, 0.0)

    # 3-point HDOS sunlight + warm fill + cool rim
    bpy.ops.object.light_add(type="SUN", location=(3, -3, 6))
    sun = bpy.context.active_object
    sun.data.energy = 3.6
    sun.data.color = (1.0, 0.95, 0.86)
    sun.data.angle = math.radians(4.0)
    sun.rotation_euler = (math.radians(42), math.radians(15), math.radians(-35))

    bpy.ops.object.light_add(type="AREA", location=(-3.5, -2.5, 4.0))
    rim = bpy.context.active_object
    rim.data.energy = 85.0
    rim.data.size = 4.0
    rim.data.color = (0.75, 0.88, 1.0)
    rim.rotation_euler = (math.radians(48), 0, math.radians(-50))

    # Elevated isometric 3/4 orthographic studio camera (exact OSRS overhead loot viewing angle!)
    cam_data = bpy.data.cameras.new("StudioCam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = max(cols * spacing_x + 0.35, (rows * spacing_y + 0.35) * (res[0] / res[1]))
    cam = bpy.data.objects.new("StudioCam", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = (0.0, -5.8, 5.4)
    direction = Vector((0.0, 0.0, 0.05)) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    scene.render.filepath = out_path
    bpy.ops.render.render(write_still=True)
    print(f"[STUDIO] Rendered {n} items -> {out_path}")


# ---------------------------------------------------------------------------
# Main Export Loop
# ---------------------------------------------------------------------------
def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    manifest = {
        "version": 1,
        "style": "HDOS_2008_2010_PBR",
        "generator": "tools/blender/pack_items.py (Blender 4.5.9 LTS, 38-deg AutoSmooth + Multi-Slot HDOS PBR)",
        "coordinateSystem": "glTF_Y_UP (1 unit = 1.0m = 1 OSRS tile; resting flat on y=0)",
        "materialPipeline": "HDOS Smooth PBR Vertex-Color (BYTE_COLOR CORNER color_srgb, Metallic/Roughness/Emissive)",
        "count": 0,
        "models": {},
    }

    total_tris = 0
    total_bytes = 0

    for name, category, tintable, builder_fn in ITEM_REGISTRY:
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

        stats = inspect_glb(out_glb)
        total_tris += stats["triangles"]
        total_bytes += stats["bytes"]
        manifest["models"][name] = {
            "file": f"{name}.glb",
            "path": f"/assets/models/items/{name}.glb",
            "category": category,
            "pivot": "ground_center_y0",
            "tintable": tintable,
            **stats,
        }
        print(
            f"[OK] {name:25s} | tris={stats['triangles']:4d} | prims={stats['primitives']} | "
            f"minY={stats['boundsMin'][1]:+.4f} | size={stats['size']} | {stats['bytes']:6d} B"
        )

    manifest["count"] = len(manifest["models"])
    manifest["totalTriangles"] = total_tris
    manifest["totalBytes"] = total_bytes

    manifest_path = os.path.join(OUT_DIR, "manifest.json")
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
    print(
        f"\nSUCCESS: Exported {manifest['count']} HDOS item .glb models "
        f"({total_tris} total tris, {total_bytes / 1024:.1f} KB) -> {manifest_path}"
    )

    # Optional --sheet <path> argument to render studio preview sheets after export
    if "--" in sys.argv:
        extra = sys.argv[sys.argv.index("--") + 1 :]
        if "--sheet" in extra:
            sheet_path = extra[extra.index("--sheet") + 1]
            render_studio_sheet(sheet_path, subset_indices=None, cols=6, res=(1800, 1500), samples=24)
            base, ext = os.path.splitext(sheet_path)
            # Also render close-up zoomed detail sheets for Loot (0..19) and Hero Gear (20..29)!
            render_studio_sheet(f"{base}_loot{ext}", subset_indices=list(range(0, 20)), cols=5, res=(1800, 1440), samples=28)
            render_studio_sheet(f"{base}_hero{ext}", subset_indices=list(range(20, 30)), cols=5, res=(1800, 760), samples=32)


if __name__ == "__main__":
    main()
