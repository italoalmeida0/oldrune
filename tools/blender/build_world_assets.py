#!/usr/bin/env python3
"""
Gielinor 2007 — HDOS (2008-2010 RS HD) Smooth-Shaded PBR World Prop & Architecture .glb Builder
================================================================================================
Run with:
  blender --background --python tools/blender/build_world_assets.py

HDOS Visual Architecture (Blender 4.5.9 LTS verified):
- Angle-based smooth shading (38 deg EdgeSplit auto-smooth) for silky HDOS organic/curved forms
  and razor-crisp architectural chamfers & bevels!
- Multi-slot HDOS PBR materials preserving BYTE_COLOR CORNER .color_srgb vertex colors:
    * wood      (Roughness 0.80, Metallic 0.00)  - timber, planks, thatch, cloth, burlap
    * stone     (Roughness 0.86, Metallic 0.00)  - ashlar limestone, boulders, brick, clay
    * foliage   (Roughness 0.88, Metallic 0.00)  - vibrant sunlit leaves, grass, wheat, fronds
    * iron      (Roughness 0.30, Metallic 0.76)  - gleaming iron gates, anvil, cannon, lamps, grates
    * gold      (Roughness 0.24, Metallic 0.84)  - gleaming brass bars, gold trim, royal filigree
    * polished  (Roughness 0.34, Metallic 0.05)  - Falador marble statues, fountain water, glass
    * emit_fire / emit_gold / emit_cyan          - hue-accurate emissive flames, lanterns, runes, hint arrow
- Exports ALL 91 validated .glb files (67 upgraded + 24 new landmark/interior props) + manifest.json!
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
FLOOR_HEIGHT = 2.80  # Canonical OSRS 1-plane elevation in meters

# Warm HDOS golden sunlight direction in Blender Z-up space
SUN_DIR = Vector((-0.46, 0.40, 0.79)).normalized()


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
    "wood":      ("HDOS_Wood",        0.80, 0.00, 0.35, None,               0.0),
    "stone":     ("HDOS_Stone",       0.86, 0.00, 0.30, None,               0.0),
    "foliage":   ("HDOS_Foliage",     0.88, 0.00, 0.18, None,               0.0),
    "iron":      ("HDOS_Metal_Iron",  0.30, 0.76, 0.55, None,               0.0),
    "gold":      ("HDOS_Metal_Gold",  0.24, 0.84, 0.60, None,               0.0),
    "polished":  ("HDOS_Polished",    0.34, 0.05, 0.58, None,               0.0),
    "emit_fire": ("HDOS_Emit_Fire",   0.45, 0.00, 0.20, (1.00, 0.24, 0.02), 1.45),
    "emit_gold": ("HDOS_Emit_Gold",   0.40, 0.00, 0.25, (1.00, 0.72, 0.06), 1.25),
    "emit_cyan": ("HDOS_Emit_Cyan",   0.35, 0.00, 0.30, (0.20, 0.74, 1.00), 1.25),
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

    def __init__(self, bm, col_mid, col_hi=None, col_lo=None, mat_key="stone", smooth=True, jitter=0.032, ao_z=0.14, unlit=False):
        self.bm = bm
        self.col_mid = col_mid if isinstance(col_mid, tuple) else hex_rgb(col_mid)
        self.col_hi = (col_hi if isinstance(col_hi, tuple) else hex_rgb(col_hi)) if col_hi is not None else scale_rgb(self.col_mid, 1.18)
        self.col_lo = (col_lo if isinstance(col_lo, tuple) else hex_rgb(col_lo)) if col_lo is not None else scale_rgb(self.col_mid, 0.72)
        self.mat_key = mat_key
        self.smooth = smooth
        self.jitter = jitter
        self.ao_z = ao_z
        self.unlit = unlit


class WorldMeshBuilder:
    """HDOS multi-material smooth-shaded sculpted mesh builder with 38-deg auto-smooth crease splits."""

    def __init__(self, name: str, default_mat: str = "stone", split_angle_deg: float = 38.0):
        self.name = name
        self.default_mat = default_mat
        self.split_angle_deg = split_angle_deg
        self.parts: list[PartSpec] = []

    def _finish_bm(self, bm, col_mid, col_hi=None, col_lo=None, mat=None, smooth=True, jitter=0.032, ao_z=0.14, unlit=False):
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mk = mat or self.default_mat
        self.parts.append(PartSpec(bm, col_mid, col_hi, col_lo, mk, smooth, jitter, ao_z, unlit))
        return bm

    # --- Primitive: Beveled / Tapered Architectural Prism ---
    def add_box(
        self,
        center=(0, 0, 0),
        size=(1, 1, 1),
        col="#7E7C76",
        col_hi=None,
        col_lo=None,
        rot=(0, 0, 0),
        bevel=0.0,
        taper_x=1.0,
        taper_y=1.0,
        mat=None,
        smooth=True,
        jitter=0.028,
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

    # --- Primitive: Sculpted Organic Tube / Branch / Trunk / Rope ---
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
        jitter=0.036,
        ao_z=0.15,
        flute_amp=0.0,
        flute_freq=4,
        unlit=False,
    ):
        bm = bmesh.new()
        n_pts = len(points)
        pts = [Vector(p) for p in points]
        rings = []
        prev_up = Vector((1, 0, 0))
        for i in range(n_pts):
            if i == 0:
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

            r = radii[i]
            ring_verts = []
            ang_off = twist * (i / max(1, n_pts - 1))
            for s in range(sides):
                a = (2.0 * math.pi * s) / sides + ang_off
                rad = r
                if flute_amp > 0.0:
                    rad *= 1.0 + flute_amp * math.sin(a * flute_freq)
                if noise > 0.0 and 0 < i < n_pts - 1:
                    rad *= 1.0 + noise * det_hash(pts[i].x + s, pts[i].y, pts[i].z, seed)
                pos = pts[i] + (side_u * math.cos(a) + side_v * math.sin(a)) * rad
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
            if radii[-1] > 0.002:
                bm.faces.new(rings[-1])
            else:
                tip = bm.verts.new(pts[-1])
                for s in range(sides):
                    sn = (s + 1) % sides
                    bm.faces.new((rings[-1][s], rings[-1][sn], tip))
        return self._finish_bm(bm, col, col_hi, col_lo, mat=mat, smooth=smooth, jitter=jitter, ao_z=ao_z, unlit=unlit)

    # --- Primitive: Lathe / Revolved Profile ---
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
        jitter=0.025,
        ao_z=0.14,
        phase=0.0,
        unlit=False,
    ):
        bm = bmesh.new()
        rings = []
        for r, z in profile_rz:
            ring = []
            for s in range(sides):
                a = (2.0 * math.pi * s) / sides + phase
                ring.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, z)))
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

    # --- Primitive: Smooth HDOS Organic Foliage Crown Lobe ---
    def add_foliage_lobe(
        self,
        center,
        rx,
        ry,
        rz,
        subdiv=2,
        seed=0,
        col_mid="#4A8A2E",
        col_hi="#6EBD44",
        col_lo="#295218",
        disp=0.15,
        flatten_bottom=0.22,
        mat="foliage",
        smooth=True,
    ):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
        cx, cy, cz = center
        for v in bm.verts:
            p = v.co.copy()
            h = det_hash(p.x * 2.1, p.y * 2.1, p.z * 2.1, seed)
            r_scale = 1.0 + disp * h
            x = p.x * rx * r_scale
            y = p.y * ry * r_scale
            z = p.z * rz * r_scale
            if z < 0:
                z *= (1.0 - flatten_bottom)
            v.co = Vector((cx + x, cy + y, cz + z))
        return self._finish_bm(bm, col_mid, col_hi, col_lo, mat=mat, smooth=smooth, jitter=0.042, ao_z=0.16)

    # --- Primitive: Sculpted Boulder / Rock ---
    def add_boulder(
        self,
        center=(0, 0, 0),
        rx=0.46,
        ry=0.44,
        rz=0.42,
        subdiv=2,
        seed=11,
        col_mid="#73716B",
        col_hi="#94928B",
        col_lo="#4D4B46",
        disp=0.17,
        flat_bottom=True,
        mat="stone",
        smooth=True,
    ):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
        cx, cy, cz = center
        for v in bm.verts:
            p = v.co.copy()
            h = det_hash(p.x * 2.9, p.y * 2.5, p.z * 3.1, seed)
            s = 1.0 + disp * h
            x = p.x * rx * s
            y = p.y * ry * s
            z = p.z * rz * s
            if flat_bottom and z < -rz * 0.25:
                z = -rz * 0.28 + (z + rz * 0.25) * 0.12
            v.co = Vector((cx + x, cy + y, cz + z))
        if flat_bottom:
            min_z = min(v.co.z for v in bm.verts)
            dz = cz - min_z
            for v in bm.verts:
                v.co.z += dz
        return self._finish_bm(bm, col_mid, col_hi, col_lo, mat=mat, smooth=smooth, jitter=0.036, ao_z=0.16)

    # --- Primitive: Protruding Metallic/Crystal Ore Nugget ---
    def add_ore_chunk(self, center, normal, sx=0.14, sy=0.11, sz=0.10, seed=1, col_mid="#B86632", col_hi="#DE884E", col_lo="#783E1A", mat="gold"):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0)
        for v in bm.verts:
            h = det_hash(v.co.x * 4.0, v.co.y * 4.0, v.co.z * 4.0, seed)
            s = 1.0 + 0.22 * h
            v.co.x *= sx * s
            v.co.y *= sy * s
            v.co.z *= sz * s
        n = Vector(normal).normalized()
        q = Vector((0, 0, 1)).rotation_difference(n)
        mat4 = Matrix.Translation(Vector(center)) @ q.to_matrix().to_4x4()
        bmesh.ops.transform(bm, matrix=mat4, verts=bm.verts)
        return self._finish_bm(bm, col_mid, col_hi, col_lo, mat=mat, smooth=False, jitter=0.04, ao_z=0.06)

    # --- Primitive: 3D Thick Curved Leaf / Palm / Banana / Fern Frond ---
    def add_frond(
        self,
        origin,
        yaw,
        length=1.4,
        max_width=0.28,
        rise=0.45,
        droop=0.65,
        segs=6,
        thickness=0.028,
        col_mid="#4E9434",
        col_hi="#70BD4E",
        col_lo="#2E5E1E",
        mat="foliage",
    ):
        bm = bmesh.new()
        o = Vector(origin)
        fwd = Vector((math.cos(yaw), math.sin(yaw), 0.0))
        right = Vector((-math.sin(yaw), math.cos(yaw), 0.0))
        up = Vector((0.0, 0.0, 1.0))
        rings = []
        for i in range(segs + 1):
            t = i / segs
            z = rise * math.sin(t * math.pi * 0.85) - droop * (t * t)
            dist = length * t
            w = max_width * (math.sin(t * math.pi) ** 0.68) if i < segs else 0.004
            th = thickness * (1.0 - 0.62 * t)
            c = o + fwd * dist + up * z
            rings.append((
                bm.verts.new(c + up * th),
                bm.verts.new(c + right * w),
                bm.verts.new(c - up * th),
                bm.verts.new(c - right * w),
            ))
        for i in range(segs):
            a, b = rings[i], rings[i + 1]
            for k in range(4):
                kn = (k + 1) % 4
                bm.faces.new((a[k], a[kn], b[kn], b[k]))
        bm.faces.new((rings[0][3], rings[0][2], rings[0][1], rings[0][0]))
        bm.faces.new((rings[-1][0], rings[-1][1], rings[-1][2], rings[-1][3]))
        return self._finish_bm(bm, col_mid, col_hi, col_lo, mat=mat, smooth=True, jitter=0.035, ao_z=0.10)

    # --- Primitive: Medieval Arch (Round or Gothic Pointed) ---
    def add_arch(
        self,
        center=(0, 0, 0),
        span=1.0,
        arch_height=0.55,
        depth=0.22,
        thickness=0.14,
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
            a, b = rings[i], rings[i + 1]
            for k in range(4):
                kn = (k + 1) % 4
                bm.faces.new((a[k], a[kn], b[kn], b[k]))
        bm.faces.new((rings[0][3], rings[0][2], rings[0][1], rings[0][0]))
        bm.faces.new((rings[-1][0], rings[-1][1], rings[-1][2], rings[-1][3]))
        mat4 = Matrix.Translation(Vector(center)) @ Euler(rot, "XYZ").to_matrix().to_4x4()
        bmesh.ops.transform(bm, matrix=mat4, verts=bm.verts)
        return self._finish_bm(bm, col, col_hi, col_lo, mat=mat, smooth=True, jitter=0.03, ao_z=0.10)

    # --- Primitive: Glowing Emissive Twisted Flame Tongue ---
    def add_flame(self, center, radius=0.14, height=0.45, lean=(0.03, 0.02), twist=0.8, col_bot="#FF5510", col_top="#FFF060", sides=6):
        pts, rads = [], []
        segs = 5
        cx, cy, cz = center
        lx, ly = lean
        for i in range(segs + 1):
            t = i / segs
            pts.append((cx + lx * math.sin(t * math.pi), cy + ly * t * t, cz + height * t))
            rads.append(radius * (math.sin(t * math.pi * 0.88) * (1.0 - 0.55 * t) + 0.005) if i < segs else 0.002)
        rads[0] = radius * 0.72
        return self.add_tube(pts, rads, sides=sides, col=col_bot, col_hi=col_top, col_lo=col_bot, twist=twist, cap_end=True, mat="emit_fire", smooth=True, jitter=0.02, ao_z=0.0, unlit=True)

    # --- Finalize into HDOS Smooth Multi-Material Object ---
    def build_object(self):
        all_z = [v.co.z for p in self.parts for v in p.bm.verts]
        min_z = min(all_z) if all_z else 0.0
        max_z = max(all_z) if all_z else 1.0
        span_z = max(0.05, max_z - min_z)

        # Build compact per-model material table (only materials actually referenced!)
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
                        c = lerp_rgb(col_mid, col_lo, (-ndotl) * 0.80)
                    hz = clamp01((v.co.z - min_z) / span_z)
                    ao_factor = 1.0 - ao_z * (1.0 - hz) + (ao_z * 0.38) * hz
                    c = scale_rgb(c, ao_factor + f_jit)
                ca.data[li].color_srgb = (clamp01(c[0]), clamp01(c[1]), clamp01(c[2]), 1.0)

        for mk in ordered_mat_keys:
            mesh.materials.append(create_hdos_material(mk))

        obj = bpy.data.objects.new(self.name, mesh)
        # Apply HDOS 38-degree angle auto-smooth crease splits cleanly!
        mod = obj.modifiers.new("HDOS_AutoSmooth", "EDGE_SPLIT")
        mod.use_edge_angle = True
        mod.split_angle = math.radians(self.split_angle_deg)
        return obj, ordered_mat_keys


# ===========================================================================
# 1. UPGRADED HDOS NATURE MODELS (Trees, Stump, Mining Rocks, Lush Wheat, Foliage)
# ===========================================================================

def build_tree_regular():
    b = WorldMeshBuilder("tree_regular", default_mat="wood")
    bark, bark_hi, bark_lo = "#725030", "#946C44", "#452E18"
    b.add_tube(
        [(0.0, 0.0, 0.0), (0.04, -0.02, 0.68), (-0.03, 0.03, 1.38), (0.02, 0.01, 2.15)],
        [0.36, 0.25, 0.20, 0.14],
        sides=9, col=bark, col_hi=bark_hi, col_lo=bark_lo, twist=0.5, noise=0.07, seed=10, flute_amp=0.08, flute_freq=4
    )
    for k in range(5):
        a = k * (2.0 * math.pi / 5.0) + 0.3
        ca, sa = math.cos(a), math.sin(a)
        b.add_tube([(ca * 0.16, sa * 0.16, 0.50), (ca * 0.38, sa * 0.38, 0.18), (ca * 0.60, sa * 0.60, 0.0)],
                   [0.14, 0.10, 0.04], sides=6, col=bark, col_hi=bark_hi, col_lo=bark_lo, seed=20 + k)
    for i, pts in enumerate([
        [(0.0, 0.0, 1.55), (0.38, 0.24, 2.02), (0.68, 0.38, 2.45)],
        [(0.0, 0.0, 1.65), (-0.38, 0.26, 2.08), (-0.64, 0.44, 2.50)],
        [(0.0, 0.0, 1.52), (0.08, -0.40, 2.00), (0.16, -0.66, 2.40)],
    ]):
        b.add_tube(pts, [0.13, 0.09, 0.05], sides=6, col=bark, col_hi=bark_hi, col_lo=bark_lo, seed=30 + i)

    # Rich sunlit HDOS lush multi-lobed smooth organic crown!
    c_mid, c_hi, c_lo = "#4D8E2E", "#73BD46", "#2B5618"
    b.add_foliage_lobe((0.0, 0.02, 3.04), 1.04, 1.00, 0.90, subdiv=2, seed=101, col_mid=c_mid, col_hi=c_hi, col_lo=c_lo, disp=0.14)
    b.add_foliage_lobe((0.72, 0.36, 2.54), 0.78, 0.72, 0.62, subdiv=2, seed=102, col_mid="#529632", col_hi=c_hi, col_lo=c_lo, disp=0.15)
    b.add_foliage_lobe((-0.68, 0.38, 2.58), 0.76, 0.74, 0.62, subdiv=2, seed=103, col_mid=c_mid, col_hi=c_hi, col_lo=c_lo, disp=0.15)
    b.add_foliage_lobe((0.12, -0.68, 2.50), 0.78, 0.70, 0.62, subdiv=2, seed=104, col_mid=c_mid, col_hi=c_hi, col_lo=c_lo, disp=0.15)
    b.add_foliage_lobe((-0.26, -0.34, 2.94), 0.72, 0.68, 0.60, subdiv=2, seed=105, col_mid="#599E36", col_hi="#80CC52", col_lo=c_lo, disp=0.14)
    return b


def build_tree_oak():
    b = WorldMeshBuilder("tree_oak", default_mat="wood")
    bark, bark_hi, bark_lo = "#7E5D3C", "#A37C52", "#4E3720"
    b.add_tube(
        [(0.0, 0.0, 0.0), (0.06, -0.04, 0.68), (-0.05, 0.05, 1.44), (0.02, -0.02, 2.22)],
        [0.52, 0.38, 0.32, 0.25],
        sides=10, col=bark, col_hi=bark_hi, col_lo=bark_lo, twist=0.70, noise=0.08, seed=201, flute_amp=0.10, flute_freq=5
    )
    for k in range(5):
        a = k * (2.0 * math.pi / 5.0) + 0.2
        ca, sa = math.cos(a), math.sin(a)
        b.add_tube([(ca * 0.24, sa * 0.24, 0.58), (ca * 0.56, sa * 0.56, 0.22), (ca * 0.84, sa * 0.84, 0.0)],
                   [0.20, 0.14, 0.05], sides=6, col=bark, col_hi=bark_hi, col_lo=bark_lo, seed=210 + k)
    for k in range(4):
        a = k * (math.pi * 0.5) + 0.55
        ca, sa = math.cos(a), math.sin(a)
        b.add_tube([(0.0, 0.0, 1.78), (ca * 0.56, sa * 0.56, 2.28), (ca * 1.02, sa * 1.02, 2.72)],
                   [0.19, 0.13, 0.07], sides=6, col=bark, col_hi=bark_hi, col_lo=bark_lo, seed=220 + k)
    c_mid, c_hi, c_lo = "#5E9832", "#84C74A", "#36611A"
    for pos, rx, ry, rz, s in [
        ((0.0, 0.0, 3.44), 1.18, 1.14, 0.86, 301),
        ((0.98, 0.48, 2.90), 0.90, 0.86, 0.66, 302),
        ((-0.94, 0.52, 2.94), 0.90, 0.84, 0.68, 303),
        ((-0.82, -0.68, 2.86), 0.86, 0.82, 0.64, 304),
        ((0.80, -0.72, 2.84), 0.88, 0.82, 0.62, 305),
        ((0.08, 0.94, 3.00), 0.82, 0.76, 0.62, 306),
        ((-0.12, -0.88, 2.98), 0.80, 0.78, 0.60, 307),
    ]:
        b.add_foliage_lobe(pos, rx, ry, rz, subdiv=2, seed=s, col_mid=c_mid, col_hi=c_hi, col_lo=c_lo, disp=0.14)
    return b


def build_tree_willow():
    b = WorldMeshBuilder("tree_willow", default_mat="wood")
    bark, bark_hi, bark_lo = "#695439", "#876E4D", "#403220"
    b.add_tube(
        [(0.0, 0.0, 0.0), (0.14, 0.05, 0.72), (0.28, -0.06, 1.48), (0.16, -0.04, 2.20), (0.04, 0.02, 2.72)],
        [0.44, 0.32, 0.26, 0.21, 0.14],
        sides=9, col=bark, col_hi=bark_hi, col_lo=bark_lo, twist=0.85, noise=0.07, seed=401, flute_amp=0.09, flute_freq=5
    )
    for k in range(5):
        a = k * (2.0 * math.pi / 5.0) + 0.1
        ca, sa = math.cos(a), math.sin(a)
        b.add_tube([(ca * 0.20, sa * 0.20, 0.46), (ca * 0.52, sa * 0.52, 0.14), (ca * 0.78, sa * 0.78, 0.0)],
                   [0.14, 0.09, 0.04], sides=6, col=bark, col_hi=bark_hi, col_lo=bark_lo, seed=410 + k)
    for k in range(5):
        a = k * (2.0 * math.pi / 5.0) + 0.4
        ca, sa = math.cos(a), math.sin(a)
        b.add_tube([(0.10, -0.02, 2.28), (0.10 + ca * 0.66, sa * 0.66, 2.86), (0.10 + ca * 1.18, sa * 1.18, 2.54)],
                   [0.14, 0.09, 0.05], sides=6, col=bark, col_hi=bark_hi, col_lo=bark_lo, seed=420 + k)
    c_mid, c_hi, c_lo = "#629A46", "#86C464", "#3B6328"
    b.add_foliage_lobe((0.08, 0.0, 3.30), 1.26, 1.20, 0.66, subdiv=2, seed=430, col_mid=c_mid, col_hi=c_hi, col_lo=c_lo, disp=0.13)
    b.add_foliage_lobe((0.76, 0.44, 2.98), 0.78, 0.74, 0.48, subdiv=2, seed=431, col_mid=c_mid, col_hi=c_hi, col_lo=c_lo, disp=0.13)
    b.add_foliage_lobe((-0.72, -0.38, 3.02), 0.78, 0.72, 0.48, subdiv=2, seed=432, col_mid=c_mid, col_hi=c_hi, col_lo=c_lo, disp=0.13)
    for k in range(14):
        a = k * (2.0 * math.pi / 14.0) + (0.10 if k % 2 else -0.08)
        r_ring = 1.12 + 0.20 * math.sin(k * 2.3)
        x0, y0 = 0.08 + math.cos(a) * r_ring, math.sin(a) * r_ring
        z_top = 3.10 - 0.14 * (k % 2)
        z_bot = 0.50 + 0.34 * ((k * 7) % 3) / 2.0
        ca, sa = math.cos(a), math.sin(a)
        pts = [
            (x0 * 0.86, y0 * 0.86, z_top),
            (x0 + ca * 0.11, y0 + sa * 0.11, (z_top + z_bot) * 0.58),
            (x0 + ca * 0.18, y0 + sa * 0.18, (z_top + z_bot) * 0.28),
            (x0 + ca * 0.14, y0 + sa * 0.14, z_bot),
        ]
        b.add_tube(pts, [0.16, 0.22, 0.16, 0.03], sides=5, col="#568C3C", col_hi="#7EBA5E", col_lo="#2F5220", twist=0.35, seed=450 + k, mat="foliage", ao_z=0.12)
    return b


def build_tree_yew():
    b = WorldMeshBuilder("tree_yew", default_mat="wood")
    bark, bark_hi, bark_lo = "#52382C", "#755242", "#2E1E16"
    b.add_tube(
        [(0.0, 0.0, 0.0), (-0.06, 0.04, 0.92), (0.05, -0.04, 1.88), (-0.02, 0.02, 2.90), (0.0, 0.0, 3.76)],
        [0.60, 0.45, 0.37, 0.29, 0.16],
        sides=10, col=bark, col_hi=bark_hi, col_lo=bark_lo, twist=0.75, noise=0.06, seed=501, flute_amp=0.12, flute_freq=6
    )
    for k in range(6):
        a = k * (math.pi / 3.0) + 0.25
        ca, sa = math.cos(a), math.sin(a)
        b.add_tube([(ca * 0.28, sa * 0.28, 0.80), (ca * 0.65, sa * 0.65, 0.30), (ca * 0.96, sa * 0.96, 0.0)],
                   [0.22, 0.15, 0.06], sides=6, col=bark, col_hi=bark_hi, col_lo=bark_lo, seed=510 + k)
    for k in range(4):
        a = k * (math.pi * 0.5) + 0.3
        ca, sa = math.cos(a), math.sin(a)
        b.add_tube([(0.0, 0.0, 2.28), (ca * 0.76, sa * 0.76, 2.58), (ca * 1.32, sa * 1.32, 2.75)],
                   [0.19, 0.13, 0.07], sides=6, col=bark, col_hi=bark_hi, col_lo=bark_lo, seed=520 + k)
    c_mid, c_hi, c_lo = "#2B5E2E", "#488C4A", "#163318"
    for k in range(5):
        a = k * (2.0 * math.pi / 5.0)
        b.add_foliage_lobe((math.cos(a) * 1.20, math.sin(a) * 1.20, 2.98), 1.06, 1.00, 0.54, subdiv=2, seed=540 + k, col_mid=c_mid, col_hi=c_hi, col_lo=c_lo, disp=0.13, flatten_bottom=0.35)
    for k in range(4):
        a = k * (math.pi * 0.5) + 0.45
        b.add_foliage_lobe((math.cos(a) * 0.82, math.sin(a) * 0.82, 3.88), 1.02, 0.98, 0.54, subdiv=2, seed=550 + k, col_mid="#316934", col_hi="#509952", col_lo=c_lo, disp=0.13, flatten_bottom=0.30)
    b.add_foliage_lobe((0.0, 0.0, 4.72), 1.14, 1.10, 0.62, subdiv=2, seed=560, col_mid="#367339", col_hi="#58A65A", col_lo=c_lo, disp=0.13, flatten_bottom=0.25)
    return b


def build_tree_dead():
    b = WorldMeshBuilder("tree_dead", default_mat="wood")
    bark, bark_hi, bark_lo = "#61584E", "#807568", "#38322C"
    b.add_tube(
        [(0.0, 0.0, 0.0), (0.08, -0.05, 0.65), (-0.08, 0.06, 1.38), (0.04, 0.02, 2.05), (-0.06, -0.04, 2.68)],
        [0.33, 0.22, 0.16, 0.10, 0.03],
        sides=8, col=bark, col_hi=bark_hi, col_lo=bark_lo, twist=0.9, noise=0.09, seed=601, flute_amp=0.08, flute_freq=4
    )
    for k in range(4):
        a = k * (math.pi * 0.5) + 0.4
        ca, sa = math.cos(a), math.sin(a)
        b.add_tube([(ca * 0.14, sa * 0.14, 0.40), (ca * 0.38, sa * 0.38, 0.14), (ca * 0.58, sa * 0.58, 0.0)],
                   [0.12, 0.08, 0.03], sides=6, col=bark, col_hi=bark_hi, col_lo=bark_lo, seed=610 + k)
    branches = [
        [(0.0, 0.0, 1.35), (0.42, 0.24, 1.75), (0.76, 0.46, 2.38), (0.96, 0.52, 2.78)],
        [(0.42, 0.24, 1.75), (0.68, -0.08, 2.15), (0.88, -0.22, 2.45)],
        [(0.0, 0.0, 1.55), (-0.44, 0.28, 2.02), (-0.78, 0.36, 2.68), (-0.66, 0.48, 3.15)],
        [(-0.44, 0.28, 2.02), (-0.72, -0.05, 2.35), (-0.94, -0.18, 2.68)],
        [(0.0, 0.0, 1.65), (0.14, -0.45, 2.15), (0.28, -0.78, 2.78), (0.18, -0.94, 3.20)],
        [(0.0, 0.0, 2.10), (-0.18, -0.32, 2.62), (-0.34, -0.52, 3.10)],
    ]
    for i, pts in enumerate(branches):
        r0 = 0.10 if i in (0, 2, 4) else 0.07
        rads = [r0 * (1.0 - 0.78 * (j / (len(pts) - 1))) for j in range(len(pts))]
        rads[-1] = 0.015
        b.add_tube(pts, rads, sides=6, col=bark, col_hi=bark_hi, col_lo=bark_lo, seed=620 + i)
    return b


def build_tree_palm():
    b = WorldMeshBuilder("tree_palm", default_mat="wood")
    segs = 12
    for i in range(segs):
        t0, t1 = i / segs, (i + 1) / segs
        x0, y0, z0 = 0.54 * math.sin(t0 * math.pi * 0.75), 0.22 * math.sin(t0 * math.pi * 0.9), 4.38 * t0
        x1, y1, z1 = 0.54 * math.sin(t1 * math.pi * 0.75), 0.22 * math.sin(t1 * math.pi * 0.9), 4.38 * t1
        r_base = 0.28 * (1.0 - 0.46 * t0)
        r_top = 0.28 * (1.0 - 0.46 * t1) * 1.15
        c_mid = "#94704A" if i % 2 == 0 else "#7D5C3B"
        b.add_tube([(x0, y0, z0), (x1, y1, z1)], [r_base, r_top], sides=9, col=c_mid, col_hi="#B58E62", col_lo="#594026", seed=700 + i)
    crown = Vector((0.54 * math.sin(math.pi * 0.75), 0.22 * math.sin(math.pi * 0.9), 4.34))
    for k in range(3):
        a = k * (2.0 * math.pi / 3.0) + 0.5
        cp = crown + Vector((math.cos(a) * 0.19, math.sin(a) * 0.19, -0.15))
        b.add_boulder(cp, 0.11, 0.11, 0.13, subdiv=2, seed=720 + k, col_mid="#664022", col_hi="#8A5A32", col_lo="#3B2310", disp=0.05, flat_bottom=False, mat="wood")
    for k in range(9):
        a = k * (2.0 * math.pi / 9.0) + 0.15
        upper = (k % 2 == 0)
        b.add_frond(
            crown + Vector((0, 0, 0.08 if upper else -0.02)),
            yaw=a, length=1.78 if upper else 1.54, max_width=0.33, rise=0.66 if upper else 0.36, droop=0.84 if upper else 0.96,
            segs=7, thickness=0.032, col_mid="#509434" if upper else "#427E2A", col_hi="#74C44E", col_lo="#2C571B", mat="foliage"
        )
    return b


def build_tree_stump():
    b = WorldMeshBuilder("tree_stump", default_mat="wood")
    bark, bark_hi, bark_lo = "#704E2E", "#916942", "#452E18"
    b.add_lathe([(0.49, 0.0), (0.37, 0.16), (0.32, 0.34), (0.30, 0.46)], sides=12, col=bark, col_hi=bark_hi, col_lo=bark_lo, cap_top=False)
    for k in range(5):
        a = k * (2.0 * math.pi / 5.0) + 0.3
        ca, sa = math.cos(a), math.sin(a)
        b.add_tube([(ca * 0.22, sa * 0.22, 0.26), (ca * 0.45, sa * 0.45, 0.12), (ca * 0.64, sa * 0.64, 0.0)],
                   [0.13, 0.09, 0.04], sides=6, col=bark, col_hi=bark_hi, col_lo=bark_lo, seed=810 + k)
    b.add_lathe([(0.29, 0.455), (0.29, 0.47)], sides=12, col="#D1B682", col_hi="#E8D09E", col_lo="#A18656", jitter=0.02, ao_z=0.04)
    b.add_lathe([(0.20, 0.465), (0.20, 0.478)], sides=12, col="#B89862", col_hi="#D1B27A", col_lo="#8C7042", jitter=0.02, ao_z=0.04)
    b.add_lathe([(0.10, 0.472), (0.10, 0.484)], sides=10, col="#947444", col_hi="#AD8B56", col_lo="#70542C", jitter=0.02, ao_z=0.04)
    b.add_box((0.46, -0.26, 0.03), (0.18, 0.09, 0.04), col="#CCAFA0", rot=(0.1, 0.2, 0.6), bevel=0.008)
    return b


# --- HDOS Mining Rocks (Gleaming Metallic Ore Veins!) ---
ORE_SPECS = {
    "rock_empty":        None,
    "rock_clay":         ("#A67D52", "#C4996B", "#705030", 11, "stone"),
    "rock_copper":       ("#C46C34", "#EB9254", "#7D401A", 12, "gold"),
    "rock_tin":          ("#C2C0B8", "#E6E4DC", "#807E76", 13, "iron"),
    "rock_iron":         ("#6B4E3E", "#916D58", "#3E2B20", 14, "iron"),
    "rock_coal":         ("#242328", "#424048", "#100F12", 15, "stone"),
    "rock_silver":       ("#E0EAF4", "#FFFFFF", "#98A6B5", 16, "gold"),
    "rock_gold":         ("#E6AF26", "#FFDB66", "#996D0E", 17, "gold"),
    "rock_mithril":      ("#424A8C", "#7480D4", "#222754", 18, "iron"),
    "rock_adamant":      ("#3F8056", "#6AC088", "#1E4A2E", 19, "iron"),
    "rock_runite":       ("#3E95B8", "#74D4F5", "#1E5670", 20, "iron"),
    "rock_rune_essence": ("#DCE4F0", "#F8FCFF", "#88A8C4", 21, "polished"),
}

def build_rock(name: str):
    b = WorldMeshBuilder(name, default_mat="stone", split_angle_deg=34.0)
    spec = ORE_SPECS[name]
    if spec is None:
        b.add_boulder((0.0, 0.0, 0.0), 0.46, 0.44, 0.56, subdiv=2, seed=901, col_mid="#66645E", col_hi="#82807A", col_lo="#44423E", disp=0.16)
        b.add_boulder((0.20, -0.14, 0.0), 0.27, 0.25, 0.34, subdiv=1, seed=902, col_mid="#5E5C57", col_hi="#787670", col_lo="#3F3D39", disp=0.14)
        return b

    col_mid, col_hi, col_lo, seed, vein_mat = spec
    if name == "rock_rune_essence":
        main_bm = b.add_boulder((0.0, 0.0, 0.0), 0.46, 0.44, 0.62, subdiv=2, seed=950, col_mid="#BCC6D4", col_hi="#E6EFFC", col_lo="#737E8F", disp=0.16, mat="polished")
    else:
        stone_mid = "#73716B" if name != "rock_coal" else "#615F5A"
        main_bm = b.add_boulder((0.0, 0.0, 0.0), 0.47, 0.45, 0.56, subdiv=2, seed=910 + seed, col_mid=stone_mid, col_hi="#92908A", col_lo="#4C4A45", disp=0.16)
        b.add_boulder((0.22, -0.15, 0.0), 0.28, 0.25, 0.34, subdiv=1, seed=930 + seed, col_mid="#686660", col_hi="#84827B", col_lo="#44423E", disp=0.14)

    target_dirs = [
        Vector((0.05, 0.05, 1.0)).normalized(),
        Vector((0.82, 0.42, 0.52)).normalized(),
        Vector((-0.82, 0.38, 0.54)).normalized(),
        Vector((0.28, -0.88, 0.48)).normalized(),
        Vector((-0.70, -0.64, 0.48)).normalized(),
        Vector((0.76, -0.52, 0.34)).normalized(),
    ]
    boulder_center = Vector((0.0, 0.0, 0.24))
    used_faces = set()
    for idx, tdir in enumerate(target_dirs):
        best_f, best_dot = None, -2.0
        for fi, f in enumerate(main_bm.faces):
            if fi in used_faces:
                continue
            fc = f.calc_center_median()
            if fc.z < 0.20:
                continue
            d = (fc - boulder_center).normalized().dot(tdir)
            if d > best_dot:
                best_dot, best_f = d, (fi, fc, f.normal.copy())
        if best_f is not None:
            fi, fc, fn = best_f
            used_faces.add(fi)
            pos = fc + fn * 0.025
            sx = 0.165 if idx == 0 else 0.145
            sy = 0.135 if idx == 0 else 0.12
            sz = 0.105 if idx == 0 else 0.095
            b.add_ore_chunk(pos, fn, sx, sy, sz, seed=seed * 20 + idx, col_mid=col_mid, col_hi=col_hi, col_lo=col_lo, mat=vein_mat)
    return b


def build_bush():
    b = WorldMeshBuilder("bush", default_mat="foliage")
    c_mid, c_hi, c_lo = "#3D7B28", "#5CAB3E", "#214A14"
    b.add_foliage_lobe((0.0, 0.0, 0.36), 0.48, 0.46, 0.38, subdiv=2, seed=1001, col_mid=c_mid, col_hi=c_hi, col_lo=c_lo, disp=0.16)
    b.add_foliage_lobe((0.28, 0.15, 0.28), 0.32, 0.30, 0.27, subdiv=2, seed=1002, col_mid="#44852D", col_hi=c_hi, col_lo=c_lo, disp=0.15)
    b.add_foliage_lobe((-0.26, -0.15, 0.29), 0.34, 0.30, 0.28, subdiv=2, seed=1003, col_mid=c_mid, col_hi=c_hi, col_lo=c_lo, disp=0.15)
    b.add_foliage_lobe((-0.14, 0.28, 0.27), 0.30, 0.28, 0.26, subdiv=2, seed=1004, col_mid="#356E22", col_hi=c_hi, col_lo=c_lo, disp=0.15)
    # 6 bright Cadava berries clearly resting on the outer foliage surface!
    for i, bp in enumerate([(0.44, 0.14, 0.48), (-0.38, 0.24, 0.44), (0.08, -0.44, 0.42), (-0.14, -0.26, 0.66), (0.24, 0.34, 0.52), (-0.28, -0.34, 0.38)]):
        b.add_boulder(bp, 0.056, 0.056, 0.056, subdiv=1, seed=1020 + i, col_mid="#DE2626", col_hi="#FF6262", col_lo="#821212", disp=0.04, flat_bottom=False, mat="polished")
    return b


def build_wheat():
    """HDOS OVERHAUL: Lush, full, dense 1x1m golden sea of grain (26 gracefully arching sunlit wheat stalks — ZERO chunky base cones!)."""
    b = WorldMeshBuilder("wheat", default_mat="foliage")
    rng = random.Random(1108)
    # 26 densely distributed gracefully swaying golden-yellow wheat stalks filling the entire 1x1m tile!
    for i in range(26):
        ang = i * 2.39996
        rad = 0.06 + 0.42 * math.sqrt((i + 0.5) / 26.0)
        sx, sy = math.cos(ang) * rad, math.sin(ang) * rad
        sway_a = ang + rng.uniform(-0.35, 0.35)
        dx, dy = math.cos(sway_a) * 0.14, math.sin(sway_a) * 0.14
        h = 0.88 + rng.uniform(0.0, 0.30)
        p0 = (sx, sy, 0.0)
        p1 = (sx + dx * 0.45, sy + dy * 0.45, h * 0.54)
        p2 = (sx + dx, sy + dy, h)
        b.add_tube([p0, p1, p2], [0.026, 0.020, 0.014], sides=4, col="#DEB842", col_hi="#F7DC72", col_lo="#A68222", seed=1110 + i, mat="foliage", ao_z=0.14)
        # Plump sunlit nodding cream-gold wheat ear at tip!
        p3 = (sx + dx * 1.45, sy + dy * 1.45, h + 0.06)
        p4 = (sx + dx * 1.75, sy + dy * 1.75, h - 0.06)
        b.add_tube([p2, p3, p4], [0.025, 0.056, 0.012], sides=4, col="#F0CC52", col_hi="#FFF48A", col_lo="#BD9428", seed=1140 + i, mat="foliage", ao_z=0.04)
    return b


def build_reeds():
    b = WorldMeshBuilder("reeds", default_mat="foliage")
    rng = random.Random(1201)
    for i in range(12):
        ang = i * 2.39996
        rad = 0.05 + 0.30 * math.sqrt(i / 12.0)
        x0, y0 = math.cos(ang) * rad, math.sin(ang) * rad
        lx, ly = math.cos(ang) * 0.15, math.sin(ang) * 0.15
        h = 0.82 + rng.uniform(0.0, 0.40)
        b.add_tube([(x0, y0, 0.0), (x0 + lx * 0.5, y0 + ly * 0.5, h * 0.6), (x0 + lx, y0 + ly, h)],
                   [0.026, 0.020, 0.010], sides=5, col="#508234", col_hi="#74B04C", col_lo="#2F521C", seed=1210 + i, mat="foliage")
        if i % 2 == 0:
            cx, cy, cz = x0 + lx * 0.85, y0 + ly * 0.85, h * 0.82
            b.add_tube([(cx, cy, cz - 0.10), (cx + lx * 0.12, cy + ly * 0.12, cz + 0.10)],
                       [0.045, 0.043], sides=7, col="#614026", col_hi="#805636", col_lo="#382312", seed=1230 + i, mat="wood")
    return b


def build_flowers():
    b = WorldMeshBuilder("flowers", default_mat="foliage")
    palette = [
        ("#E03636", "#FF6666", "#8F1A1A"),
        ("#F5D42A", "#FFF478", "#B09412"),
        ("#3B7CE6", "#70A8FF", "#1E468F"),
        ("#F2EFE6", "#FFFFFF", "#B8B2A4"),
        ("#C94EC9", "#EB82EB", "#7E267E"),
    ]
    spots = [(0.0, 0.0, 0.25), (0.24, 0.16, 0.21), (-0.22, 0.18, 0.23), (0.18, -0.22, 0.20), (-0.20, -0.18, 0.22), (0.04, 0.28, 0.19)]
    for i, (x, y, h) in enumerate(spots):
        b.add_tube([(x, y, 0.0), (x + 0.02, y - 0.01, h)], [0.020, 0.014], sides=5, col="#45852C", col_hi="#68B044", col_lo="#264E16", seed=1300 + i)
        b.add_frond((x, y, 0.04), yaw=i * 1.1, length=0.17, max_width=0.048, rise=0.06, droop=0.04, segs=3, thickness=0.012, col_mid="#4B8E30", col_hi="#6EB548", col_lo="#2C561A")
        cm, ch, cl = palette[i % len(palette)]
        for p in range(5):
            a = p * (2.0 * math.pi / 5.0) + i * 0.4
            px, py = x + 0.02 + math.cos(a) * 0.055, y - 0.01 + math.sin(a) * 0.055
            b.add_box((px, py, h + 0.01), (0.065, 0.042, 0.022), col=cm, col_hi=ch, col_lo=cl, rot=(0.2, 0.0, a))
        b.add_box((x + 0.02, y - 0.01, h + 0.026), (0.048, 0.048, 0.028), col="#F5CC26", col_hi="#FFF070", col_lo="#A8840E")
    return b


def build_mushroom():
    b = WorldMeshBuilder("mushroom", default_mat="foliage")
    for idx, (p0, p1, sr, cr, ch, cap_col) in enumerate([
        ((0.0, 0.0, 0.0), (0.03, 0.02, 0.34), 0.065, 0.24, 0.16, "#C23028"),
        ((0.24, -0.12, 0.0), (0.30, -0.15, 0.24), 0.048, 0.16, 0.12, "#CF3C32"),
        ((-0.20, 0.14, 0.0), (-0.26, 0.18, 0.20), 0.042, 0.14, 0.10, "#B52C24"),
    ]):
        b.add_tube([p0, ((p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5, p1[2] * 0.55), p1],
                   [sr * 1.15, sr * 0.85, sr * 0.72], sides=8, col="#E6DFCE", col_hi="#FAF6EC", col_lo="#ABA392", seed=1400 + idx, mat="wood")
        b.add_lathe([(sr * 0.65, 0.0), (cr, 0.02), (cr * 0.85, ch * 0.55), (cr * 0.40, ch * 0.92), (0.02, ch)],
                    center=(p1[0], p1[1], p1[2] - 0.03), sides=12, col=cap_col, col_hi="#E8564A", col_lo="#781A14", mat="polished")
        for s in range(4):
            a = s * (math.pi * 0.5) + idx * 0.6
            sx, sy, sz = p1[0] + math.cos(a) * cr * 0.55, p1[1] + math.sin(a) * cr * 0.55, p1[2] + ch * 0.55
            b.add_box((sx, sy, sz), (0.045, 0.045, 0.024), col="#F5EFE2", col_hi="#FFFFFF", col_lo="#CFC8B8", rot=(0.4 * math.sin(a), -0.4 * math.cos(a), a), mat="wood")
    return b


def build_cactus():
    b = WorldMeshBuilder("cactus", default_mat="foliage")
    c_mid, c_hi, c_lo = "#488438", "#68AD50", "#2A541F"
    b.add_tube([(0.0, 0.0, 0.0), (0.02, 0.0, 0.55), (-0.02, 0.01, 1.15), (0.0, 0.0, 1.68), (0.0, 0.0, 1.78)],
               [0.20, 0.19, 0.18, 0.15, 0.06], sides=10, col=c_mid, col_hi=c_hi, col_lo=c_lo, flute_amp=0.14, flute_freq=5, seed=1501)
    b.add_tube([(0.12, 0.0, 0.72), (0.42, 0.02, 0.78), (0.48, 0.02, 1.05), (0.46, 0.02, 1.42), (0.46, 0.02, 1.48)],
               [0.13, 0.12, 0.12, 0.11, 0.04], sides=8, col=c_mid, col_hi=c_hi, col_lo=c_lo, flute_amp=0.12, flute_freq=4, seed=1502)
    b.add_tube([(-0.12, 0.0, 0.96), (-0.38, -0.02, 1.02), (-0.42, -0.02, 1.32), (-0.40, -0.02, 1.56), (-0.40, -0.02, 1.62)],
               [0.12, 0.11, 0.11, 0.10, 0.04], sides=8, col=c_mid, col_hi=c_hi, col_lo=c_lo, flute_amp=0.12, flute_freq=4, seed=1503)
    b.add_boulder((0.0, 0.0, 1.82), 0.08, 0.08, 0.07, subdiv=1, seed=1510, col_mid="#F05E82", col_hi="#FF96B0", col_lo="#A62E4E", disp=0.10, flat_bottom=False)
    return b


def build_log_balance():
    b = WorldMeshBuilder("log_balance", default_mat="wood")
    bark, bark_hi, bark_lo = "#704E2E", "#916B44", "#452E18"
    b.add_tube([(-1.60, 0.0, 0.36), (-0.80, 0.03, 0.38), (0.0, -0.02, 0.37), (0.80, 0.02, 0.38), (1.60, 0.0, 0.36)],
               [0.21, 0.19, 0.18, 0.19, 0.20], sides=10, col=bark, col_hi=bark_hi, col_lo=bark_lo, twist=0.5, noise=0.05, seed=1601, flute_amp=0.06, flute_freq=5)
    for sx in (-1.60, 1.60):
        b.add_lathe([(0.16, 0.0), (0.16, 0.02)], center=(sx, 0.0, 0.36), rot=(0, math.pi * 0.5, 0), sides=10, col="#CCB07A", col_hi="#E6CC96", col_lo="#947848")
    for sx in (-1.30, 1.30):
        for side in (-1, 1):
            b.add_tube([(sx, side * 0.26, 0.0), (sx, -side * 0.06, 0.42)], [0.06, 0.045], sides=6, col="#573B20", col_hi="#755230", col_lo="#332110", seed=1610)
    b.add_foliage_lobe((-0.45, 0.08, 0.53), 0.26, 0.14, 0.07, subdiv=1, seed=1620, col_mid="#4E8232", col_hi="#6EA848", col_lo="#2F541D", disp=0.12)
    b.add_foliage_lobe((0.62, -0.06, 0.53), 0.22, 0.13, 0.06, subdiv=1, seed=1621, col_mid="#4E8232", col_hi="#6EA848", col_lo="#2F541D", disp=0.12)
    b.add_tube([(0.25, 0.12, 0.40), (0.38, 0.32, 0.54)], [0.055, 0.022], sides=6, col=bark, col_hi=bark_hi, col_lo=bark_lo, seed=1625)
    return b


# ===========================================================================
# 2. UPGRADED HDOS MULTI-PLANE ARCHITECTURE, DOORS, GATES & LANDMARKS
# ===========================================================================

def build_spiral_stairs():
    """HDOS OVERHAUL (#151): Chunky carved limestone spiral staircase (2.80m exact rise) — solid ashlar steps around stone newel + outer parapet!"""
    b = WorldMeshBuilder("spiral_stairs", default_mat="stone")
    stone, stone_hi, stone_lo = "#8E8C85", "#ABA9A0", "#5C5A54"
    # Sturdy sculpted octagonal limestone newel pillar (r=0.34m, 0.0 -> 3.05m) with base plinth & top cap
    b.add_lathe([(0.44, 0.0), (0.38, 0.18), (0.34, 0.24), (0.33, FLOOR_HEIGHT), (0.40, FLOOR_HEIGHT + 0.12), (0.34, FLOOR_HEIGHT + 0.24)],
                sides=8, col=stone, col_hi=stone_hi, col_lo=stone_lo)

    # 12 chunky solid overlapping carved stone wedge steps rising cleanly 0.0 -> 2.80m across 270 deg!
    n_steps = 12
    step_h = FLOOR_HEIGHT / n_steps
    total_ang = math.radians(270.0)
    r_inner = 0.28
    r_outer = 0.96
    rail_pts = []
    for i in range(n_steps):
        z_bot = max(0.0, i * step_h - 0.12)  # thick solid stone underside!
        z_top = (i + 1) * step_h
        a0 = (i / n_steps) * total_ang
        a1 = ((i + 1) / n_steps) * total_ang + 0.08
        bm = bmesh.new()
        v00 = bm.verts.new((math.cos(a0) * r_inner, math.sin(a0) * r_inner, z_bot))
        v01 = bm.verts.new((math.cos(a0) * r_outer, math.sin(a0) * r_outer, z_bot))
        v02 = bm.verts.new((math.cos(a1) * r_outer, math.sin(a1) * r_outer, z_bot))
        v03 = bm.verts.new((math.cos(a1) * r_inner, math.sin(a1) * r_inner, z_bot))
        v10 = bm.verts.new((math.cos(a0) * r_inner, math.sin(a0) * r_inner, z_top))
        v11 = bm.verts.new((math.cos(a0) * r_outer, math.sin(a0) * r_outer, z_top))
        v12 = bm.verts.new((math.cos(a1) * r_outer, math.sin(a1) * r_outer, z_top))
        v13 = bm.verts.new((math.cos(a1) * r_inner, math.sin(a1) * r_inner, z_top))
        bm.faces.new((v10, v11, v12, v13))
        bm.faces.new((v03, v02, v01, v00))
        bm.faces.new((v00, v01, v11, v10))
        bm.faces.new((v01, v02, v12, v11))
        bm.faces.new((v02, v03, v13, v12))
        bm.faces.new((v03, v00, v10, v13))
        step_col = "#9A9890" if i % 2 == 0 else "#8C8A82"
        b._finish_bm(bm, step_col, "#B8B5AC", "#5E5C56", mat="stone", smooth=False, jitter=0.022, ao_z=0.10)

        # Low carved stone outer curb block + sturdy gleaming wrought-iron handrail balusters!
        am = (a0 + a1) * 0.5
        px, py = math.cos(am) * (r_outer - 0.07), math.sin(am) * (r_outer - 0.07)
        b.add_box((px, py, z_top + 0.12), (0.14, 0.24, 0.24), col="#828078", col_hi=stone_hi, col_lo=stone_lo, rot=(0, 0, am), bevel=0.015)
        rail_pts.append((px, py, z_top + 0.74))
        if i % 2 == 0 or i == n_steps - 1:
            b.add_box((px, py, z_top + 0.44), (0.055, 0.055, 0.62), col="#464B54", col_hi="#707885", col_lo="#22252A", rot=(0, 0, am), mat="iron")

    b.add_tube(rail_pts, [0.044] * len(rail_pts), sides=8, col="#4A505A", col_hi="#78808F", col_lo="#25282E", mat="iron", ao_z=0.05)
    return b


def build_ladder():
    b = WorldMeshBuilder("ladder", default_mat="wood")
    wood, wood_hi, wood_lo = "#7A5532", "#9E7245", "#4D331B"
    half_w = 0.28
    for sx in (-half_w, half_w):
        b.add_box((sx, 0.0, FLOOR_HEIGHT * 0.5), (0.088, 0.098, FLOOR_HEIGHT), col=wood, col_hi=wood_hi, col_lo=wood_lo, bevel=0.016)
    n_rungs = 9
    for i in range(n_rungs):
        z = 0.26 + i * ((FLOOR_HEIGHT - 0.52) / (n_rungs - 1))
        b.add_tube([(-half_w - 0.02, 0.0, z), (half_w + 0.02, 0.0, z)], [0.036, 0.036], sides=8, col="#8F663C", col_hi="#B58654", col_lo="#5C3E22")
        for sx in (-half_w - 0.045, half_w + 0.045):
            b.add_box((sx, 0.0, z), (0.022, 0.044, 0.044), col="#42474F", col_hi="#6A717E", col_lo="#22252A", mat="iron")
    return b


def build_trapdoor_closed():
    b = WorldMeshBuilder("trapdoor_closed", default_mat="wood")
    b.add_box((0.0, 0.0, 0.03), (1.02, 1.02, 0.06), col="#787670", col_hi="#96948C", col_lo="#4E4C47", bevel=0.016, mat="stone")
    for i in range(5):
        py = -0.34 + i * 0.17
        col = "#7A5532" if i % 2 == 0 else "#6B492A"
        b.add_box((0.0, py, 0.08), (0.86, 0.155, 0.055), col=col, col_hi="#9C6E42", col_lo="#4A3019", bevel=0.010)
    for px in (-0.28, 0.28):
        b.add_box((px, 0.0, 0.112), (0.08, 0.84, 0.022), col="#42474F", col_hi="#6A717E", col_lo="#202328", mat="iron")
        b.add_box((px, -0.42, 0.115), (0.12, 0.06, 0.04), col="#363A42", col_hi="#5E6570", col_lo="#181A1E", mat="iron")
    b.add_box((0.0, 0.30, 0.12), (0.14, 0.14, 0.03), col="#4A505A", col_hi="#78808E", col_lo="#24272D", bevel=0.01, mat="iron")
    return b


def build_trapdoor_open():
    b = WorldMeshBuilder("trapdoor_open", default_mat="wood")
    b.add_box((0.0, 0.0, 0.018), (0.84, 0.84, 0.036), col="#121114", col_hi="#1E1C22", col_lo="#080709", mat="stone", unlit=True)
    for pos, sz in [((0, -0.46, 0.04), (1.02, 0.12, 0.08)), ((0, 0.46, 0.04), (1.02, 0.12, 0.08)), ((-0.46, 0, 0.04), (0.12, 0.82, 0.08)), ((0.46, 0, 0.04), (0.12, 0.82, 0.08))]:
        b.add_box(pos, sz, col="#787670", col_hi="#96948C", col_lo="#4E4C47", bevel=0.016, mat="stone")
    for sx in (-0.22, 0.22):
        b.add_box((sx, 0.26, 0.12), (0.06, 0.06, 0.22), col="#73502E", col_hi="#946A40", col_lo="#472E18")
    b.add_tube([(-0.22, 0.26, 0.14), (0.22, 0.26, 0.14)], [0.026, 0.026], sides=7, col="#8C643C", col_hi="#B08250", col_lo="#573B20")
    tilt = math.radians(-102.0)
    hinge_y, hinge_z = -0.42, 0.08
    for i in range(5):
        local_y = 0.08 + i * 0.17
        dy, dz = math.cos(tilt) * local_y, -math.sin(tilt) * local_y
        col = "#7A5532" if i % 2 == 0 else "#6B492A"
        b.add_box((0.0, hinge_y + dy, hinge_z + dz), (0.84, 0.155, 0.055), col=col, col_hi="#9C6E42", col_lo="#4A3019", rot=(tilt, 0, 0), bevel=0.008)
    for px in (-0.28, 0.28):
        dy, dz = math.cos(tilt) * 0.42, -math.sin(tilt) * 0.42
        b.add_box((px, hinge_y + dy, hinge_z + dz), (0.08, 0.82, 0.024), col="#42474F", col_hi="#6A717E", col_lo="#202328", rot=(tilt, 0, 0), mat="iron")
    return b


def build_door_wood():
    """Thin 0.14m medieval plank door pivoted cleanly at hinge edge (0,0,0) extending +X (0..0.88m)."""
    b = WorldMeshBuilder("door_wood", default_mat="wood")
    w, h = 0.88, 2.08
    pw = w / 5.0
    for i in range(5):
        px = (i + 0.5) * pw
        col = "#7D5632" if i % 2 == 0 else "#6E4B2A"
        b.add_box((px, 0.0, h * 0.5), (pw - 0.008, 0.095, h), col=col, col_hi="#A17446", col_lo="#4D321B", bevel=0.010)
    for rz in (0.28, 1.04, 1.80):
        b.add_box((w * 0.5, 0.0, rz), (w - 0.04, 0.138, 0.14), col="#5E3E22", col_hi="#7D5632", col_lo="#3B2512", bevel=0.010)
    for hz in (0.42, 1.66):
        b.add_box((0.26, 0.0, hz), (0.52, 0.144, 0.075), col="#42474F", col_hi="#6A717E", col_lo="#202328", bevel=0.006, mat="iron")
        b.add_tube([(0.0, 0.0, hz - 0.07), (0.0, 0.0, hz + 0.07)], [0.032, 0.032], sides=8, col="#363A42", col_hi="#5E6570", col_lo="#181A1E", mat="iron")
    b.add_box((w - 0.12, 0.0, 0.98), (0.09, 0.140, 0.15), col="#42474F", col_hi="#6A717E", col_lo="#202328", mat="iron")
    for sy in (-0.068, 0.068):
        b.add_box((w - 0.12, sy, 0.92), (0.09, 0.024, 0.09), col="#C99D38", col_hi="#F0CA60", col_lo="#826118", mat="gold")
    return b


def build_gate_wood():
    b = WorldMeshBuilder("gate_wood", default_mat="wood")
    w, h = 0.96, 1.15
    wood, wood_hi, wood_lo = "#856039", "#A87C4C", "#543A20"
    b.add_box((0.05, 0.0, h * 0.5), (0.09, 0.10, h), col=wood, col_hi=wood_hi, col_lo=wood_lo, bevel=0.012)
    b.add_box((w - 0.05, 0.0, h * 0.5), (0.09, 0.10, h), col=wood, col_hi=wood_hi, col_lo=wood_lo, bevel=0.012)
    for rz in (0.24, 0.62, 1.00):
        b.add_box((w * 0.5, 0.0, rz), (w - 0.04, 0.075, 0.10), col="#755230", col_hi=wood_hi, col_lo=wood_lo, bevel=0.008)
    b.add_box((w * 0.5, 0.0, 0.62), (0.98, 0.068, 0.085), col="#6E4C2B", col_hi="#8F673E", col_lo=wood_lo, rot=(0.0, -0.72, 0.0), bevel=0.008)
    for px in (0.28, 0.48, 0.68):
        b.add_box((px, 0.0, 0.60), (0.07, 0.055, 0.96), col=wood, col_hi=wood_hi, col_lo=wood_lo, taper_x=0.6, bevel=0.006)
    for hz in (0.24, 1.00):
        b.add_box((0.12, 0.0, hz), (0.24, 0.115, 0.055), col="#42474F", col_hi="#6A717E", col_lo="#202328", mat="iron")
    return b


def build_gate_iron():
    b = WorldMeshBuilder("gate_iron", default_mat="iron")
    w, h = 0.96, 2.04
    iron, iron_hi, iron_lo = "#3A3E47", "#646B7A", "#1C1E24"
    b.add_box((0.04, 0.0, h * 0.5), (0.075, 0.085, h), col=iron, col_hi=iron_hi, col_lo=iron_lo, bevel=0.008)
    b.add_box((w - 0.04, 0.0, h * 0.5), (0.075, 0.085, h), col=iron, col_hi=iron_hi, col_lo=iron_lo, bevel=0.008)
    for rz in (0.18, 1.02, 1.84):
        b.add_box((w * 0.5, 0.0, rz), (w, 0.072, 0.075), col=iron, col_hi=iron_hi, col_lo=iron_lo, bevel=0.006)
    for i in range(5):
        px = 0.18 + i * 0.15
        bar_h = 1.98 + 0.14 * math.sin((i + 1) / 6.0 * math.pi)
        b.add_box((px, 0.0, bar_h * 0.5), (0.036, 0.036, bar_h), col=iron, col_hi=iron_hi, col_lo=iron_lo)
        b.add_lathe([(0.018, 0.0), (0.044, 0.06), (0.004, 0.18)], center=(px, 0.0, bar_h), sides=4, col="#525866", col_hi="#808899", col_lo="#24272E")
    b.add_box((w - 0.10, 0.0, 1.02), (0.14, 0.10, 0.18), col="#464C57", col_hi="#6E7685", col_lo="#22252C", bevel=0.01)
    return b


def build_portcullis():
    b = WorldMeshBuilder("portcullis", default_mat="wood")
    oak, oak_hi, oak_lo = "#523924", "#735336", "#302014"
    iron, iron_hi, iron_lo = "#383C45", "#606775", "#1A1C22"
    w, h = 2.20, 2.55
    for i in range(7):
        px = -w * 0.5 + 0.14 + i * ((w - 0.28) / 6.0)
        b.add_box((px, 0.0, h * 0.5 + 0.12), (0.11, 0.14, h - 0.24), col=oak, col_hi=oak_hi, col_lo=oak_lo, bevel=0.012)
        b.add_lathe([(0.005, 0.0), (0.072, 0.24), (0.065, 0.34)], center=(px, 0.0, 0.0), sides=4, col=iron, col_hi=iron_hi, col_lo=iron_lo, phase=math.pi * 0.25, mat="iron")
    for rz in (0.42, 0.96, 1.50, 2.04, 2.48):
        b.add_box((0.0, 0.0, rz), (w, 0.16, 0.12), col=oak, col_hi=oak_hi, col_lo=oak_lo)
        for i in range(7):
            px = -w * 0.5 + 0.14 + i * ((w - 0.28) / 6.0)
            b.add_box((px, 0.0, rz), (0.14, 0.175, 0.14), col=iron, col_hi=iron_hi, col_lo=iron_lo, mat="iron")
    return b


def build_castle_fountain():
    """HDOS weathered ashlar grey castle limestone 3-tier fountain w/ corner stone pilasters, bronze spout & deep azure water."""
    b = WorldMeshBuilder("castle_fountain", default_mat="stone")
    stone, stone_hi, stone_lo = "#82848A", "#A6AAB2", "#4B4E54"
    trim, tr_hi, tr_lo = "#6E7076", "#90949C", "#3D4046"
    b.add_lathe(
        [(1.26, 0.0), (1.22, 0.14), (1.10, 0.18), (1.12, 0.60), (1.20, 0.68), (1.18, 0.76), (0.96, 0.76), (0.94, 0.28)],
        sides=8, col=stone, col_hi=stone_hi, col_lo=stone_lo
    )
    # 8 carved stone basin corner buttresses + mossy base stones so it matches medieval masonry!
    for k in range(8):
        a = k * (math.pi * 0.25)
        b.add_box((math.cos(a) * 1.15, math.sin(a) * 1.15, 0.44), (0.18, 0.20, 0.66), col=trim, col_hi=tr_hi, col_lo=tr_lo, rot=(0, 0, a), bevel=0.02)
    b.add_lathe([(0.98, 0.54), (0.98, 0.62)], sides=12, col="#256CA8", col_hi="#60B2EB", col_lo="#123C66", mat="polished", ao_z=0.03)
    b.add_lathe(
        [(0.42, 0.24), (0.31, 0.56), (0.24, 0.98), (0.60, 1.20), (0.66, 1.30), (0.54, 1.30), (0.45, 1.18), (0.18, 1.16), (0.14, 1.60), (0.22, 1.70), (0.09, 1.92)],
        sides=8, col="#87898F", col_hi="#ACB0B8", col_lo="#505258"
    )
    b.add_lathe([(0.16, 1.62), (0.16, 1.74)], sides=8, col="#9A723A", col_hi="#CFA25C", col_lo="#523A18", mat="iron")
    b.add_lathe([(0.54, 1.22), (0.54, 1.26)], sides=12, col="#3080C2", col_hi="#78CAFA", col_lo="#164A7A", mat="polished", ao_z=0.02)
    for k in range(4):
        a = k * (math.pi * 0.5) + math.pi * 0.25
        ca, sa = math.cos(a), math.sin(a)
        b.add_tube([(ca * 0.12, sa * 0.12, 1.68), (ca * 0.32, sa * 0.32, 1.54), (ca * 0.44, sa * 0.44, 1.26)],
                   [0.034, 0.044, 0.052], sides=6, col="#64B8EB", col_hi="#C2EEFF", col_lo="#256BA8", mat="polished", ao_z=0.02)
        b.add_tube([(ca * 0.58, sa * 0.58, 1.24), (ca * 0.74, sa * 0.74, 0.98), (ca * 0.80, sa * 0.80, 0.60)],
                   [0.040, 0.052, 0.066], sides=6, col="#52A8E0", col_hi="#B4E4FF", col_lo="#1E5F9A", mat="polished", ao_z=0.02)
    return b


def build_windmill_sails():
    """HDOS OVERHAUL (ref-lumbridge-mill.png): Authentic OPEN-LATTICE wooden oak frames + draped cream canvas cloth centered at (0,0,0)!"""
    b = WorldMeshBuilder("windmill_sails", default_mat="wood")
    wood, wood_hi, wood_lo = "#73502E", "#996E42", "#472F19"
    cloth, cloth_hi, cloth_lo = "#EAE3CE", "#FFFBF0", "#BFB69F"
    # Central iron-banded oak windshaft hub centered cleanly at (0,0,0)
    b.add_lathe([(0.30, -0.24), (0.36, -0.14), (0.36, 0.18), (0.26, 0.24), (0.24, 0.65)],
                rot=(math.pi * 0.5, 0, 0), sides=12, col=wood, col_hi=wood_hi, col_lo=wood_lo)
    b.add_lathe([(0.38, -0.12), (0.38, 0.12)], rot=(math.pi * 0.5, 0, 0), sides=12, col="#40454E", col_hi="#6A717E", col_lo="#1F2228", mat="iron")

    blade_len = 3.55
    for k in range(4):
        ang = k * (math.pi * 0.5)
        rot_mat = Matrix.Rotation(ang, 4, "Y")

        def blade_box(lx, ly, lz, sx, sy, sz, col, hi, lo, pitch=0.0):
            bm = bmesh.new()
            bmesh.ops.create_cube(bm, size=1.0)
            for v in bm.verts:
                v.co.x *= sx
                v.co.y *= sy
                v.co.z *= sz
            local_m = Matrix.Translation((lx, ly, lz)) @ Matrix.Rotation(pitch, 4, "Z")
            bmesh.ops.transform(bm, matrix=rot_mat @ local_m, verts=bm.verts)
            b._finish_bm(bm, col, hi, lo, mat="wood", smooth=True, jitter=0.022, ao_z=0.04)

        # Heavy main central oak stock spar radiating along +Z
        blade_box(0.0, 0.0, blade_len * 0.5, 0.15, 0.15, blade_len, "#5E3F22", wood_hi, wood_lo)
        # Open rectangular 3-column wooden lattice frame (matched directly to ref-lumbridge-mill.png!)
        for lx in (-0.36, 0.36, 0.72):
            blade_box(lx, -0.02, 2.08, 0.055, 0.055, 2.86, wood, wood_hi, wood_lo)
        # 8 crisp transverse wooden lattice rungs creating open see-through grid bays!
        for r in range(8):
            rz = 0.68 + r * 0.40
            blade_box(0.18, -0.02, rz, 1.12, 0.055, 0.055, "#805934", wood_hi, wood_lo)
        # Draped sunlit cream sail canvas across the outer lattice panel (leaving inner lattice visibly open!)
        blade_box(0.46, -0.065, 2.08, 0.52, 0.025, 2.68, cloth, cloth_hi, cloth_lo, pitch=0.14)
    return b


def build_ge_pillar():
    b = WorldMeshBuilder("ge_pillar", default_mat="stone")
    marble, m_hi, m_lo = "#D4CFC2", "#F0ECE0", "#969184"
    gold, g_hi, g_lo = "#E0AB28", "#FFDB6B", "#946A0E"
    blue, b_hi, b_lo = "#30588C", "#5084C4", "#1B3659"
    b.add_lathe(
        [(0.84, 0.0), (0.80, 0.24), (0.68, 0.30), (0.64, 0.72), (0.72, 0.80), (0.54, 0.88),
         (0.50, 2.35), (0.62, 2.48), (0.66, 2.95), (0.58, 3.06), (0.68, 3.22), (0.62, 3.45)],
        sides=12, col=marble, col_hi=m_hi, col_lo=m_lo, mat="polished"
    )
    for z, r in ((0.80, 0.74), (2.48, 0.70), (3.04, 0.72)):
        b.add_lathe([(r - 0.06, z - 0.06), (r, z), (r - 0.06, z + 0.06)], sides=12, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    b.add_lathe([(0.68, 2.54), (0.68, 2.96)], sides=12, col="#222730", col_hi="#38404E", col_lo="#12151A", mat="iron")
    for k in range(8):
        a = k * (math.pi * 0.25) + math.pi * 0.125
        px, py = math.cos(a) * 0.66, math.sin(a) * 0.66
        is_g = (k % 2 == 0)
        b.add_box((px, py, 2.75), (0.04, 0.34, 0.10), col="#38E068" if is_g else "#FFBF30", col_hi="#B8FFD0" if is_g else "#FFF08A", col_lo="#24A848" if is_g else "#D98A14", rot=(0, 0, a), mat="emit_cyan" if is_g else "emit_gold", unlit=True)
    b.add_lathe([(0.66, 3.44), (0.62, 3.68), (0.44, 3.98), (0.20, 4.18), (0.06, 4.24)], sides=12, col=blue, col_hi=b_hi, col_lo=b_lo, mat="polished")
    b.add_lathe([(0.10, 4.20), (0.14, 4.32), (0.06, 4.42), (0.01, 4.62)], sides=8, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    return b


def build_ge_booth():
    b = WorldMeshBuilder("ge_booth", default_mat="polished")
    marble, m_hi, m_lo = "#CFCAC0", "#EDE8DC", "#8F8A7E"
    mahog, mah_hi, mah_lo = "#663E26", "#8C5838", "#3E2414"
    gold, g_hi, g_lo = "#E0AB28", "#FFDB6B", "#946A0E"
    b.add_box((0.0, 0.0, 0.08), (1.42, 0.86, 0.16), col=marble, col_hi=m_hi, col_lo=m_lo, bevel=0.018)
    b.add_box((0.0, 0.0, 0.56), (1.30, 0.76, 0.82), col=mahog, col_hi=mah_hi, col_lo=mah_lo, bevel=0.016, mat="wood")
    for sx in (-0.64, 0.64):
        b.add_box((sx, 0.0, 0.56), (0.16, 0.84, 0.84), col=marble, col_hi=m_hi, col_lo=m_lo, bevel=0.016)
    b.add_box((0.0, 0.0, 1.02), (1.46, 0.92, 0.11), col=marble, col_hi=m_hi, col_lo=m_lo, bevel=0.018)
    b.add_box((0.0, -0.40, 0.56), (0.98, 0.05, 0.58), col="#4D2E1C", col_hi="#6B4228", col_lo="#2E1A0E", mat="wood")
    b.add_box((0.0, -0.42, 0.84), (1.06, 0.06, 0.05), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    for sx in (-0.52, -0.26, 0.26, 0.52):
        b.add_box((sx, -0.32, 1.24), (0.036, 0.036, 0.36), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    b.add_box((0.0, -0.32, 1.42), (1.16, 0.05, 0.05), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    b.add_box((-0.24, 0.06, 1.095), (0.32, 0.24, 0.04), col="#752A24", col_hi="#993B32", col_lo="#4A1712", rot=(0, 0, 0.14), mat="wood")
    b.add_box((-0.24, 0.06, 1.118), (0.28, 0.21, 0.025), col="#EDE2C4", col_hi="#FFF8E2", col_lo="#BDB090", rot=(0, 0, 0.14), mat="wood")
    b.add_lathe([(0.09, 0.0), (0.03, 0.06), (0.025, 0.26)], center=(0.34, 0.05, 1.07), sides=8, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    b.add_box((0.34, 0.05, 1.32), (0.26, 0.025, 0.025), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    return b


def build_air_altar():
    b = WorldMeshBuilder("air_altar", default_mat="stone")
    stone, st_hi, st_lo = "#82817B", "#A3A29A", "#575651"
    b.add_lathe([(1.12, 0.0), (1.06, 0.16), (0.88, 0.18), (0.82, 0.34)], sides=12, col=stone, col_hi=st_hi, col_lo=st_lo)
    b.add_box((0.0, 0.0, 0.84), (1.16, 0.86, 1.00), col="#8E8D86", col_hi="#ADACA4", col_lo="#5C5B56", taper_x=0.82, taper_y=0.80, bevel=0.06)
    b.add_lathe([(0.34, 1.33), (0.34, 1.37)], sides=10, col="#9CD8F2", col_hi="#E6F8FF", col_lo="#4E9CC4", mat="emit_cyan", unlit=True)
    b.add_box((0.0, -0.40, 0.86), (0.34, 0.05, 0.34), col="#9CD8F2", col_hi="#E6F8FF", col_lo="#4E9CC4", rot=(0, 0.785, 0), mat="emit_cyan", unlit=True)
    b.add_lathe([(0.01, 1.56), (0.24, 1.84), (0.01, 2.12)], sides=8, col="#BCE8FF", col_hi="#F5FCFF", col_lo="#5CA6D4", mat="emit_cyan", unlit=True)
    for k in range(4):
        a = k * (math.pi * 0.5) + math.pi * 0.25
        b.add_box((math.cos(a) * 0.82, math.sin(a) * 0.82, 0.44), (0.24, 0.24, 0.48), col=stone, col_hi=st_hi, col_lo=st_lo, rot=(0, 0, a), taper_x=0.72, taper_y=0.72, bevel=0.03)
    return b


def build_mysterious_ruins():
    b = WorldMeshBuilder("mysterious_ruins", default_mat="stone")
    stone, st_hi, st_lo = "#7E7D77", "#9E9D96", "#54534E"
    b.add_lathe([(1.55, 0.0), (1.42, 0.12)], sides=12, col="#6E6D68", col_hi="#8A8982", col_lo="#4A4945")
    b.add_box((-1.08, 0.0, 1.18), (0.58, 0.52, 2.25), col=stone, col_hi=st_hi, col_lo=st_lo, rot=(0.02, 0.04, 0.08), taper_x=0.82, taper_y=0.84, bevel=0.07)
    b.add_box((1.08, 0.0, 1.16), (0.60, 0.50, 2.22), col=stone, col_hi=st_hi, col_lo=st_lo, rot=(-0.02, -0.05, -0.06), taper_x=0.84, taper_y=0.82, bevel=0.07)
    b.add_box((0.0, 0.0, 2.42), (3.10, 0.62, 0.48), col="#878680", col_hi="#A6A59E", col_lo="#575651", rot=(0.0, 0.02, 0.0), taper_x=0.92, bevel=0.08)
    b.add_box((0.0, -0.30, 2.42), (0.28, 0.04, 0.24), col="#8BC8E8", col_hi="#D8F2FF", col_lo="#4A88B0", rot=(0, 0.785, 0), mat="emit_cyan", unlit=True)
    b.add_foliage_lobe((-0.95, 0.18, 2.66), 0.34, 0.24, 0.12, subdiv=1, seed=1701, col_mid="#4A7A30", col_hi="#68A146", col_lo="#2B4C1B", disp=0.14)
    b.add_foliage_lobe((0.88, -0.14, 2.64), 0.28, 0.22, 0.10, subdiv=1, seed=1702, col_mid="#4A7A30", col_hi="#68A146", col_lo="#2B4C1B", disp=0.14)
    return b


def build_stained_window():
    b = WorldMeshBuilder("stained_window", default_mat="stone")
    stone, st_hi, st_lo = "#82817A", "#A3A29A", "#575650"
    b.add_box((0.0, 0.0, 0.09), (1.18, 0.22, 0.18), col=stone, col_hi=st_hi, col_lo=st_lo, bevel=0.02)
    b.add_box((-0.51, 0.0, 0.88), (0.14, 0.18, 1.48), col=stone, col_hi=st_hi, col_lo=st_lo, bevel=0.015)
    b.add_box((0.51, 0.0, 0.88), (0.14, 0.18, 1.48), col=stone, col_hi=st_hi, col_lo=st_lo, bevel=0.015)
    b.add_arch(center=(0.0, 0.0, 1.56), span=0.92, arch_height=0.58, depth=0.18, thickness=0.13, segs=10, pointed=True, col=stone, col_hi=st_hi, col_lo=st_lo)
    b.add_box((0.0, 0.0, 1.05), (0.045, 0.09, 1.82), col="#2B2D32", col_hi="#454850", col_lo="#16171A", mat="iron")
    for rz in (0.64, 1.12, 1.56):
        b.add_box((0.0, 0.0, rz), (0.90, 0.09, 0.045), col="#2B2D32", col_hi="#454850", col_lo="#16171A", mat="iron")
    for pos, sz, cm, ch, cl in [
        ((-0.24, 0.0, 0.40), (0.40, 0.05, 0.42), "#2C64C4", "#5490F0", "#1A3E82"),
        ((0.24, 0.0, 0.40),  (0.40, 0.05, 0.42), "#C93232", "#F05B5B", "#821A1A"),
        ((-0.24, 0.0, 0.88), (0.40, 0.05, 0.42), "#E3B430", "#FFE066", "#9E7814"),
        ((0.24, 0.0, 0.88),  (0.40, 0.05, 0.42), "#328C48", "#5CC274", "#1C572B"),
        ((-0.24, 0.0, 1.34), (0.40, 0.05, 0.40), "#C93232", "#F05B5B", "#821A1A"),
        ((0.24, 0.0, 1.34),  (0.40, 0.05, 0.40), "#2C64C4", "#5490F0", "#1A3E82"),
        ((0.0, 0.0, 1.80),   (0.42, 0.05, 0.42), "#E3B430", "#FFF07A", "#A87E14"),
    ]:
        rot = (0, 0.785, 0) if pos[2] > 1.7 else (0, 0, 0)
        b.add_box(pos, sz, col=cm, col_hi=ch, col_lo=cl, rot=rot, mat="polished", unlit=True)
    return b


def build_rowboat():
    b = WorldMeshBuilder("rowboat", default_mat="wood")
    hull, hull_hi, hull_lo = "#825A34", "#A67648", "#52361B"
    stations = [(-1.26, 0.36, 0.46, 0.06, 0.56), (-0.80, 0.48, 0.58, 0.02, 0.54), (-0.15, 0.50, 0.60, 0.00, 0.52),
                (0.55, 0.38, 0.50, 0.03, 0.56), (1.05, 0.16, 0.28, 0.10, 0.62), (1.32, 0.02, 0.04, 0.22, 0.68)]
    for side in (-1, 1):
        bm = bmesh.new()
        rings = []
        for x, wb, wt, zb, zt in stations:
            in_off = 0.065
            rings.append((
                bm.verts.new((x, side * max(0.01, wb), zb)),
                bm.verts.new((x, side * max(0.01, wt), zt)),
                bm.verts.new((x, side * max(0.005, wt - in_off), zt)),
                bm.verts.new((x, side * max(0.005, wb - in_off), zb + 0.06)),
            ))
        for i in range(len(rings) - 1):
            a, r1 = rings[i], rings[i + 1]
            for k in range(4):
                kn = (k + 1) % 4
                bm.faces.new((a[k], a[kn], r1[kn], r1[k]))
        bm.faces.new((rings[0][3], rings[0][2], rings[0][1], rings[0][0]))
        bm.faces.new((rings[-1][0], rings[-1][1], rings[-1][2], rings[-1][3]))
        b._finish_bm(bm, hull, hull_hi, hull_lo, mat="wood", smooth=True, jitter=0.03, ao_z=0.14)
    b.add_box((-0.24, 0.0, 0.065), (1.78, 0.72, 0.07), col="#684626", col_hi="#855C34", col_lo="#402914", taper_x=0.88, taper_y=0.86)
    b.add_box((-1.25, 0.0, 0.30), (0.08, 0.86, 0.48), col="#704B28", col_hi=hull_hi, col_lo=hull_lo, taper_y=1.08)
    for bx in (-0.65, 0.18):
        b.add_box((bx, 0.0, 0.36), (0.28, 0.96, 0.06), col="#91683E", col_hi="#B58654", col_lo="#5C3E22", bevel=0.01)
    for side in (-1, 1):
        b.add_tube([(-0.92, side * 0.34, 0.56), (0.48, side * 0.44, 0.58)], [0.026, 0.022], sides=6, col="#9E7448", col_hi="#C29460", col_lo="#634626")
        b.add_box((-1.08, side * 0.32, 0.56), (0.42, 0.13, 0.028), col="#A67A4C", col_hi="#CCA068", col_lo="#6B4B2A", rot=(0, 0, side * 0.06), bevel=0.006)
    return b


def build_toll_gate():
    """HDOS OVERHAUL (#151): Clean unified 2-tile-wide Al Kharid sandstone & turquoise toll archway (2.2m span x 3.4m tall)."""
    b = WorldMeshBuilder("toll_gate", default_mat="stone")
    sand, s_hi, s_lo = "#DEC086", "#F5DCAA", "#A68750"
    turq, t_hi, t_lo = "#2A9494", "#4EC7C7", "#185C5C"
    wood, w_hi, w_lo = "#73502E", "#996E42", "#472F19"
    # Twin desert sandstone towers framing a clean 2-tile (~2.0m) road passage!
    for sx in (-1.08, 1.08):
        b.add_box((sx, 0.0, 0.18), (0.58, 0.58, 0.36), col="#CFAF74", col_hi=s_hi, col_lo=s_lo, bevel=0.03)
        b.add_box((sx, 0.0, 1.65), (0.50, 0.50, 2.65), col=sand, col_hi=s_hi, col_lo=s_lo, taper_x=0.88, taper_y=0.88, bevel=0.03)
        b.add_box((sx, 0.0, 2.74), (0.50, 0.50, 0.18), col=turq, col_hi=t_hi, col_lo=t_lo, bevel=0.01, mat="polished")
        for cx in (-0.17, 0.17):
            for cy in (-0.17, 0.17):
                b.add_box((sx + cx, cy, 3.12), (0.15, 0.15, 0.26), col=sand, col_hi=s_hi, col_lo=s_lo, bevel=0.015)
    b.add_box((0.0, 0.0, 2.74), (1.84, 0.26, 0.24), col=wood, col_hi=w_hi, col_lo=w_lo, bevel=0.02, mat="wood")
    b.add_box((0.0, 0.0, 3.04), (1.06, 0.14, 0.36), col=sand, col_hi=s_hi, col_lo=s_lo, bevel=0.02)
    b.add_box((0.0, -0.075, 3.04), (0.86, 0.03, 0.20), col=turq, col_hi=t_hi, col_lo=t_lo, mat="polished")
    b.add_lathe([(0.13, 0.0), (0.13, 0.04)], center=(0.0, -0.10, 3.04), rot=(math.pi * 0.5, 0, 0), sides=10, col="#EBB92E", col_hi="#FFE46B", col_lo="#9E740E", mat="gold")
    for rz in (0.44, 0.96):
        b.add_box((0.0, 0.0, rz), (1.72, 0.10, 0.12), col=wood, col_hi=w_hi, col_lo=w_lo, bevel=0.01, mat="wood")
    for px in (-0.64, -0.32, 0.0, 0.32, 0.64):
        b.add_box((px, 0.0, 0.72), (0.055, 0.065, 1.04), col="#424750", col_hi="#6A7180", col_lo="#202328", mat="iron")
    return b


# ===========================================================================
# 3. UPGRADED HDOS INTERACTIVE STATIONS & VILLAGE PROPS
# ===========================================================================

def build_furnace():
    b = WorldMeshBuilder("furnace", default_mat="stone")
    stone, st_hi, st_lo = "#75736D", "#94928B", "#4C4A45"
    brick, br_hi, br_lo = "#91523C", "#B86E54", "#5E3020"
    b.add_box((0.0, 0.0, 0.34), (1.64, 1.54, 0.68), col=stone, col_hi=st_hi, col_lo=st_lo, bevel=0.05)
    b.add_lathe([(0.74, 0.64), (0.72, 1.05), (0.52, 1.46), (0.34, 1.66), (0.30, 2.18), (0.38, 2.26), (0.28, 2.28)],
                sides=12, col=brick, col_hi=br_hi, col_lo=br_lo)
    b.add_lathe([(0.40, 2.14), (0.40, 2.31), (0.28, 2.31), (0.28, 2.22)], sides=12, col="#3F3E3C", col_hi="#5C5A57", col_lo="#22211F")
    b.add_arch(center=(0.0, -0.66, 0.62), span=0.68, arch_height=0.44, depth=0.34, thickness=0.14, segs=10, col=stone, col_hi=st_hi, col_lo=st_lo)
    b.add_box((0.0, -0.58, 0.72), (0.58, 0.36, 0.42), col="#FF5E14", col_hi="#FFE048", col_lo="#C2240A", mat="emit_fire", unlit=True)
    b.add_flame((-0.12, -0.64, 0.66), 0.11, 0.34, (0.02, -0.02), 0.6, "#FF5510", "#FFF066")
    b.add_flame((0.10, -0.62, 0.66), 0.10, 0.30, (-0.02, -0.02), -0.5, "#FF6A14", "#FFE852")
    for gx in (-0.22, -0.07, 0.08, 0.22):
        b.add_box((gx, -0.78, 0.80), (0.032, 0.032, 0.48), col="#363A42", col_hi="#5E6570", col_lo="#1A1C20", mat="iron")
    b.add_box((0.92, -0.08, 0.44), (0.42, 0.48, 0.24), col="#75502E", col_hi="#996B40", col_lo="#4A3018", rot=(0.0, -0.22, 0.0), bevel=0.02, mat="wood")
    b.add_box((0.96, -0.08, 0.56), (0.34, 0.36, 0.14), col="#91683E", col_hi="#B58654", col_lo="#5C3E22", rot=(0.0, -0.34, 0.0), bevel=0.015, mat="wood")
    return b


def build_anvil():
    b = WorldMeshBuilder("anvil", default_mat="iron")
    iron, i_hi, i_lo = "#525862", "#828B9C", "#2B2E34"
    b.add_lathe([(0.34, 0.0), (0.29, 0.18), (0.27, 0.48)], sides=12, col="#755230", col_hi="#996E42", col_lo="#4A311A", mat="wood")
    b.add_lathe([(0.295, 0.36), (0.295, 0.42)], sides=12, col="#3E434D", col_hi="#666E7C", col_lo="#1F2228", mat="iron")
    b.add_box((0.0, 0.0, 0.54), (0.54, 0.34, 0.12), col=iron, col_hi=i_hi, col_lo=i_lo, taper_x=0.80, taper_y=0.76, bevel=0.02)
    b.add_box((0.0, 0.0, 0.68), (0.36, 0.22, 0.20), col=iron, col_hi=i_hi, col_lo=i_lo, taper_x=1.08, taper_y=1.10, bevel=0.02)
    b.add_box((-0.08, 0.0, 0.83), (0.58, 0.30, 0.14), col="#626975", col_hi="#929CAD", col_lo="#343840", bevel=0.02)
    b.add_tube([(0.18, 0.0, 0.83), (0.36, 0.0, 0.84), (0.54, 0.0, 0.85)], [0.12, 0.072, 0.015], sides=10, col="#626975", col_hi="#929CAD", col_lo="#343840")
    b.add_box((-0.26, 0.0, 0.895), (0.06, 0.06, 0.02), col="#16181C", col_hi="#22252B", col_lo="#0C0D0F")
    return b


def build_cooking_range():
    b = WorldMeshBuilder("cooking_range", default_mat="iron")
    iron, i_hi, i_lo = "#42464F", "#686E7C", "#22252A"
    for fx in (-0.60, 0.60):
        for fy in (-0.36, 0.36):
            b.add_box((fx, fy, 0.08), (0.14, 0.14, 0.16), col=iron, col_hi=i_hi, col_lo=i_lo, taper_x=0.8, taper_y=0.8)
    b.add_box((0.0, 0.0, 0.56), (1.36, 0.86, 0.82), col=iron, col_hi=i_hi, col_lo=i_lo, bevel=0.03)
    b.add_box((0.0, 0.0, 1.00), (1.46, 0.94, 0.09), col="#505561", col_hi="#7A8291", col_lo="#292C33", bevel=0.018)
    b.add_box((-0.34, -0.43, 0.60), (0.48, 0.06, 0.40), col="#FF5E14", col_hi="#FFE048", col_lo="#C2240A", mat="emit_fire", unlit=True)
    for gx in (-0.48, -0.34, -0.20):
        b.add_box((gx, -0.455, 0.60), (0.03, 0.03, 0.42), col="#2C3038", col_hi="#4E5461", col_lo="#14161A")
    b.add_box((0.34, -0.435, 0.58), (0.48, 0.06, 0.44), col="#525763", col_hi="#757C8C", col_lo="#2B2E35", bevel=0.012)
    b.add_box((0.50, -0.48, 0.58), (0.04, 0.06, 0.12), col="#D9A836", col_hi="#F7D86B", col_lo="#8F6A18", mat="gold")
    b.add_lathe([(0.12, 1.02), (0.11, 1.92), (0.15, 1.98)], center=(0.44, 0.24, 0.0), sides=10, col=iron, col_hi=i_hi, col_lo=i_lo)
    b.add_lathe([(0.22, 1.04), (0.22, 1.07)], center=(0.30, -0.04, 0.0), sides=10, col="#26292E", col_hi="#40454F", col_lo="#141518")
    b.add_lathe([(0.18, 1.04), (0.26, 1.16), (0.24, 1.34), (0.27, 1.38), (0.21, 1.38)], center=(-0.28, -0.02, 0.0), sides=12, col="#343840", col_hi="#575E6B", col_lo="#181A1E")
    b.add_lathe([(0.21, 1.32), (0.21, 1.35)], center=(-0.28, -0.02, 0.0), sides=12, col="#B56E32", col_hi="#E0944A", col_lo="#73421A", mat="polished")
    b.add_tube([(-0.24, -0.02, 1.28), (-0.10, -0.10, 1.62)], [0.024, 0.018], sides=6, col="#91663C", col_hi="#B58654", col_lo="#5C3E22", mat="wood")
    return b


def build_spinning_wheel():
    b = WorldMeshBuilder("spinning_wheel", default_mat="wood")
    wood, w_hi, w_lo = "#7D5734", "#A3764A", "#4E341D"
    b.add_box((0.0, 0.0, 0.44), (0.98, 0.36, 0.08), col=wood, col_hi=w_hi, col_lo=w_lo, rot=(0, -0.12, 0), bevel=0.014)
    for p0, p1 in [((-0.38, -0.12, 0.42), (-0.48, -0.22, 0.0)), ((-0.38, 0.12, 0.42), (-0.48, 0.22, 0.0)), ((0.36, 0.0, 0.48), (0.48, 0.0, 0.0))]:
        b.add_tube([p0, p1], [0.044, 0.032], sides=8, col="#684627", col_hi=w_hi, col_lo=w_lo)
    b.add_box((-0.05, 0.0, 0.11), (0.52, 0.14, 0.04), col="#8F663C", col_hi="#B58454", col_lo=w_lo, rot=(0, 0.18, 0), bevel=0.008)
    wc = Vector((-0.20, 0.0, 0.86))
    for sy in (-0.11, 0.11):
        b.add_box((wc.x, sy, 0.66), (0.07, 0.055, 0.50), col=wood, col_hi=w_hi, col_lo=w_lo, bevel=0.008)
    n_rim, r_wheel = 16, 0.35
    rim_pts = [(wc.x + math.cos(2 * math.pi * i / n_rim) * r_wheel, 0.0, wc.z + math.sin(2 * math.pi * i / n_rim) * r_wheel) for i in range(n_rim + 1)]
    b.add_tube(rim_pts, [0.038] * len(rim_pts), sides=8, col="#8F663C", col_hi="#B58654", col_lo="#573B20", cap_start=False, cap_end=False)
    b.add_tube([(wc.x, -0.15, wc.z), (wc.x, 0.15, wc.z)], [0.055, 0.055], sides=8, col="#5C3E22", col_hi=w_hi, col_lo=w_lo)
    for k in range(8):
        a = k * (math.pi * 0.25)
        b.add_tube([(wc.x, 0.0, wc.z), (wc.x + math.cos(a) * r_wheel, 0.0, wc.z + math.sin(a) * r_wheel)], [0.022, 0.016], sides=6, col=wood, col_hi=w_hi, col_lo=w_lo)
    b.add_box((0.36, 0.0, 0.64), (0.14, 0.18, 0.34), col=wood, col_hi=w_hi, col_lo=w_lo, bevel=0.01)
    b.add_tube([(0.24, 0.0, 0.78), (0.50, 0.0, 0.78)], [0.030, 0.024], sides=8, col="#545A66", col_hi="#808899", col_lo="#282B33", mat="iron")
    b.add_tube([(0.34, 0.08, 0.76), (0.44, 0.12, 1.12)], [0.022, 0.014], sides=6, col=wood, col_hi=w_hi, col_lo=w_lo)
    b.add_foliage_lobe((0.44, 0.12, 1.12), 0.13, 0.12, 0.16, subdiv=2, seed=1801, col_mid="#F2EDE2", col_hi="#FFFFFF", col_lo="#C7C0B2", disp=0.11, mat="wood")
    return b


def build_bank_booth():
    """HDOS OVERHAUL (frame-hdos-water-castle.png): Carved dark-oak counter desk, framed teller partition window w/ brass bars!"""
    b = WorldMeshBuilder("bank_booth", default_mat="wood")
    oak, o_hi, o_lo = "#6E4B2C", "#946A40", "#452D18"
    dark_oak, do_hi, do_lo = "#57391F", "#7A5230", "#362210"
    gold, g_hi, g_lo = "#D9A836", "#F7D86B", "#8F6A18"
    # Flush 1.00m wide bank counter so adjacent booths join seamlessly with ZERO gaps!
    b.add_box((0.0, 0.0, 0.09), (1.02, 0.94, 0.18), col="#7E7C76", col_hi="#9C9A93", col_lo="#54524D", bevel=0.012, mat="stone")
    b.add_box((0.0, 0.0, 0.56), (1.00, 0.86, 0.78), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.015)
    # Recessed carved front & side desk panels
    b.add_box((0.0, -0.44, 0.56), (0.78, 0.05, 0.54), col=dark_oak, col_hi=do_hi, col_lo=do_lo, bevel=0.01)
    # Warm polished countertop slab
    b.add_box((0.0, 0.0, 0.99), (1.04, 0.98, 0.09), col="#8C643C", col_hi="#B08250", col_lo="#573B20", bevel=0.016)
    # Framed HDOS oak security partition window (vertical stiles + carved top cornice)
    for sx in (-0.45, 0.45):
        b.add_box((sx, -0.34, 1.58), (0.12, 0.14, 1.10), col=dark_oak, col_hi=do_hi, col_lo=do_lo, bevel=0.012)
    b.add_box((0.0, -0.34, 2.13), (1.04, 0.20, 0.16), col=dark_oak, col_hi=do_hi, col_lo=do_lo, bevel=0.016)
    # Gleaming metallic brass security grille bars + teller pass-through arch!
    for i in range(5):
        bx = -0.32 + i * 0.16
        is_c = (i == 2)
        bh = 0.72 if is_c else 1.00
        bz = 1.69 if is_c else 1.54
        b.add_tube([(bx, -0.34, bz - bh * 0.5), (bx, -0.34, bz + bh * 0.5)], [0.020, 0.020], sides=8, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    b.add_box((0.0, -0.34, 1.33), (0.86, 0.04, 0.045), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    # Small open bank ledger on counter
    b.add_box((0.20, 0.12, 1.055), (0.26, 0.20, 0.035), col="#E8DEC0", col_hi="#FFF9E6", col_lo="#B8AC8C", rot=(0, 0, -0.18))
    return b


def build_bank_chest():
    b = WorldMeshBuilder("bank_chest", default_mat="wood")
    oak, o_hi, o_lo = "#704A28", "#96663B", "#452C16"
    gold, g_hi, g_lo = "#D9A836", "#F7D86B", "#8F6A18"
    b.add_box((0.0, 0.0, 0.24), (0.92, 0.58, 0.48), col=oak, col_hi=o_hi, col_lo=o_lo, taper_x=1.04, taper_y=1.04, bevel=0.022)
    b.add_tube([(-0.47, 0.0, 0.48), (0.47, 0.0, 0.48)], [0.29, 0.29], sides=12, col="#7D542E", col_hi=o_hi, col_lo=o_lo)
    for sx in (-0.38, 0.0, 0.38):
        is_g = (sx == 0.0)
        mk = "gold" if is_g else "iron"
        c, ch, cl = (gold, g_hi, g_lo) if is_g else ("#4A505A", "#78808F", "#24272E")
        b.add_box((sx, 0.0, 0.24), (0.09, 0.62, 0.50), col=c, col_hi=ch, col_lo=cl, bevel=0.008, mat=mk)
        b.add_tube([(sx - 0.045, 0.0, 0.48), (sx + 0.045, 0.0, 0.48)], [0.31, 0.31], sides=12, col=c, col_hi=ch, col_lo=cl, mat=mk)
    b.add_box((0.0, -0.31, 0.44), (0.14, 0.06, 0.18), col=gold, col_hi=g_hi, col_lo=g_lo, bevel=0.01, mat="gold")
    return b


def build_church_altar():
    b = WorldMeshBuilder("church_altar", default_mat="stone")
    stone, s_hi, s_lo = "#8C8A83", "#ADA9A0", "#5C5A55"
    blue, b_hi, b_lo = "#2458A6", "#427EE0", "#15366B"
    gold, g_hi, g_lo = "#E0AB28", "#FFDB6B", "#946A0E"
    b.add_box((0.0, 0.0, 0.10), (1.92, 0.96, 0.20), col=stone, col_hi=s_hi, col_lo=s_lo, bevel=0.025)
    b.add_box((0.0, 0.0, 0.58), (1.72, 0.78, 0.78), col=stone, col_hi=s_hi, col_lo=s_lo, bevel=0.025)
    b.add_box((0.0, 0.0, 1.02), (1.86, 0.90, 0.12), col="#96948D", col_hi="#B8B5AC", col_lo=s_lo, bevel=0.02)
    b.add_box((0.0, 0.0, 1.095), (1.56, 0.92, 0.04), col=blue, col_hi=b_hi, col_lo=b_lo, bevel=0.01, mat="wood")
    b.add_box((0.0, -0.45, 0.68), (1.16, 0.05, 0.80), col=blue, col_hi=b_hi, col_lo=b_lo, bevel=0.01, mat="wood")
    b.add_box((0.0, -0.46, 0.30), (1.18, 0.055, 0.06), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    b.add_box((0.0, -0.48, 0.68), (0.09, 0.03, 0.42), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    b.add_box((0.0, -0.48, 0.68), (0.34, 0.03, 0.09), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    for cx in (-0.68, 0.68):
        b.add_lathe([(0.09, 0.0), (0.035, 0.06), (0.03, 0.20), (0.07, 0.23)], center=(cx, 0.0, 1.09), sides=10, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
        b.add_lathe([(0.032, 0.23), (0.028, 0.44)], center=(cx, 0.0, 1.09), sides=10, col="#F5EFE2", col_hi="#FFFFFF", col_lo="#C7C0B0", mat="wood")
        b.add_flame((cx, 0.0, 1.53), 0.032, 0.11, (0.0, 0.0), 0.3, "#FF8818", "#FFF578", sides=5)
    return b


def _build_market_stall_frame(name: str, stripe_a: str, stripe_b: str):
    b = WorldMeshBuilder(name, default_mat="wood")
    wood, w_hi, w_lo = "#73502E", "#996E42", "#472F19"
    b.add_box((0.0, 0.0, 0.42), (1.72, 0.96, 0.84), col="#634325", col_hi=w_hi, col_lo=w_lo, bevel=0.015)
    b.add_box((0.0, 0.0, 0.88), (1.84, 1.08, 0.09), col=wood, col_hi=w_hi, col_lo=w_lo, bevel=0.015)
    for sx in (-0.84, 0.84):
        b.add_box((sx, -0.46, 1.00), (0.10, 0.10, 2.00), col=wood, col_hi=w_hi, col_lo=w_lo, bevel=0.01)
        b.add_box((sx, 0.46, 1.14), (0.10, 0.10, 2.28), col=wood, col_hi=w_hi, col_lo=w_lo, bevel=0.01)
    n_stripes = 5
    sw = 1.96 / n_stripes
    for i in range(n_stripes):
        px = -0.98 + (i + 0.5) * sw
        col = stripe_a if i % 2 == 0 else stripe_b
        b.add_box((px, 0.0, 2.12), (sw - 0.004, 1.28, 0.06), col=col, rot=(-0.22, 0.0, 0.0), bevel=0.006)
        b.add_box((px, -0.61, 1.90), (sw - 0.004, 0.045, 0.20), col=col)
    return b


def build_market_stall_bakery():
    b = _build_market_stall_frame("market_stall_bakery", "#CC2B2B", "#F2EFE6")
    for bx in (-0.56, -0.32):
        b.add_boulder((bx, -0.14, 0.92), 0.11, 0.16, 0.09, subdiv=2, seed=1901, col_mid="#D49442", col_hi="#F2BA66", col_lo="#8F5D22", disp=0.06, mat="wood")
    for cx, cy in ((0.06, -0.12), (0.48, -0.16), (0.28, 0.18)):
        b.add_lathe([(0.15, 0.0), (0.15, 0.12)], center=(cx, cy, 0.92), sides=10, col="#DE9E54", col_hi="#F7C478", col_lo="#996A2E")
        b.add_lathe([(0.155, 0.10), (0.155, 0.14)], center=(cx, cy, 0.92), sides=10, col="#F7F3EA", col_hi="#FFFFFF", col_lo="#D1CABE")
        b.add_boulder((cx, cy, 1.07), 0.036, 0.036, 0.036, subdiv=1, seed=1910, col_mid="#DC2424", col_hi="#FF5C5C", col_lo="#8A1212", disp=0.03, flat_bottom=False, mat="polished")
    b.add_box((-0.44, 0.20, 0.98), (0.28, 0.22, 0.11), col="#613A22", col_hi="#855234", col_lo="#382012", bevel=0.015)
    return b


def build_market_stall_silk():
    b = _build_market_stall_frame("market_stall_silk", "#285EB0", "#F2EFE6")
    for pos, cm, ch, cl in [
        ((-0.52, -0.05, 1.02), "#C42A3B", "#EB4E60", "#7A1622"),
        ((-0.24, -0.02, 1.02), "#E6B228", "#FFDB66", "#997210"),
        ((0.06, -0.06, 1.02),  "#2D9454", "#50C47C", "#185930"),
        ((0.36, -0.04, 1.02),  "#9152C2", "#BD80EB", "#582E7A"),
        ((0.60, 0.02, 1.02),   "#2D91A8", "#58C2DA", "#195666"),
        ((-0.36, 0.04, 1.18),  "#EDE4CE", "#FFFFFF", "#B5AB96"),
        ((0.22, 0.04, 1.18),   "#D44C2A", "#F57452", "#872C16"),
    ]:
        b.add_lathe([(0.105, -0.28), (0.105, 0.28)], center=pos, rot=(math.pi * 0.5, 0, 0.12), sides=10, col=cm, col_hi=ch, col_lo=cl)
    return b


def build_market_stall_tea():
    b = _build_market_stall_frame("market_stall_tea", "#2F7D3B", "#F2EFE6")
    b.add_box((-0.48, 0.04, 1.08), (0.44, 0.40, 0.30), col="#825B34", col_hi="#A67848", col_lo="#52361B", bevel=0.015)
    for tx, ty in ((0.06, -0.06), (0.44, 0.10)):
        b.add_lathe([(0.09, 0.0), (0.14, 0.09), (0.10, 0.18), (0.04, 0.23)], center=(tx, ty, 0.92), sides=10, col="#CC8252", col_hi="#F0A674", col_lo="#87502E", mat="polished")
    for cx, cy in ((0.32, -0.20), (0.52, -0.18), (0.66, -0.14), (0.14, 0.22)):
        b.add_lathe([(0.055, 0.0), (0.070, 0.09), (0.065, 0.10)], center=(cx, cy, 0.92), sides=9, col="#EDE6D8", col_hi="#FFFFFF", col_lo="#B8B0A2", mat="polished")
        b.add_lathe([(0.056, 0.08), (0.056, 0.092)], center=(cx, cy, 0.92), sides=9, col="#704826", col_hi="#946236", col_lo="#452A14", mat="polished")
    return b


def build_campfire():
    b = WorldMeshBuilder("campfire", default_mat="wood")
    for k in range(8):
        a = k * (math.pi * 0.25)
        b.add_boulder((math.cos(a) * 0.38, math.sin(a) * 0.38, 0.0), 0.12, 0.10, 0.09, subdiv=1, seed=2000 + k, col_mid="#73716B", col_hi="#92908A", col_lo="#4A4843", disp=0.14, mat="stone")
    b.add_lathe([(0.30, 0.01), (0.26, 0.07), (0.08, 0.10)], sides=10, col="#D43610", col_hi="#FF8028", col_lo="#731806", mat="emit_fire", unlit=True)
    for k in range(5):
        a = k * (2.0 * math.pi / 5.0) + 0.2
        ca, sa = math.cos(a), math.sin(a)
        b.add_tube([(ca * 0.36, sa * 0.36, 0.05), (-ca * 0.18, -sa * 0.18, 0.22)], [0.062, 0.052], sides=7, col="#593B22", col_hi="#7A5230", col_lo="#2B1B0F", seed=2020 + k)
    b.add_flame((0.0, 0.0, 0.12), 0.22, 0.66, (0.04, 0.03), 1.1, "#FF5210", "#FFE84A", sides=7)
    b.add_flame((0.10, -0.08, 0.10), 0.14, 0.45, (0.06, -0.05), -0.9, "#FF440E", "#FFC828", sides=6)
    b.add_flame((-0.11, 0.07, 0.10), 0.13, 0.42, (-0.05, 0.04), 0.8, "#FF5C14", "#FFD838", sides=6)
    b.add_flame((0.0, 0.0, 0.15), 0.11, 0.38, (0.01, -0.01), -0.6, "#FFB820", "#FFF896", sides=6)
    return b


def build_tombstone():
    b = WorldMeshBuilder("tombstone", default_mat="stone")
    stone, s_hi, s_lo = "#7E7D76", "#9E9D95", "#52514C"
    b.add_box((0.0, 0.0, 0.09), (0.72, 0.34, 0.18), col="#686760", col_hi="#85847C", col_lo="#45443F", bevel=0.025)
    tilt = (0.04, 0.08, 0.05)
    b.add_box((0.0, 0.0, 0.54), (0.56, 0.18, 0.74), col=stone, col_hi=s_hi, col_lo=s_lo, rot=tilt, taper_x=0.92, bevel=0.032)
    b.add_box((-0.03, 0.02, 0.94), (0.44, 0.17, 0.22), col=stone, col_hi=s_hi, col_lo=s_lo, rot=tilt, taper_x=0.58, bevel=0.032)
    b.add_box((0.0, -0.095, 0.64), (0.06, 0.025, 0.30), col="#4E4D48", col_hi="#63625C", col_lo="#33322E", rot=tilt)
    b.add_box((0.0, -0.095, 0.70), (0.22, 0.025, 0.06), col="#4E4D48", col_hi="#63625C", col_lo="#33322E", rot=tilt)
    return b


def build_crate():
    b = WorldMeshBuilder("crate", default_mat="wood")
    slat, sl_hi, sl_lo = "#8C643C", "#B08252", "#593C20"
    frame, fr_hi, fr_lo = "#684727", "#8A623A", "#402A15"
    b.add_box((0.0, 0.0, 0.39), (0.70, 0.70, 0.70), col=slat, col_hi=sl_hi, col_lo=sl_lo, bevel=0.01)
    e = 0.35
    for sx in (-e, e):
        for sy in (-e, e):
            b.add_box((sx, sy, 0.39), (0.09, 0.09, 0.78), col=frame, col_hi=fr_hi, col_lo=fr_lo, bevel=0.01)
    for sz in (0.045, 0.735):
        for s in (-e, e):
            b.add_box((0.0, s, sz), (0.78, 0.09, 0.09), col=frame, col_hi=fr_hi, col_lo=fr_lo, bevel=0.01)
            b.add_box((s, 0.0, sz), (0.09, 0.78, 0.09), col=frame, col_hi=fr_hi, col_lo=fr_lo, bevel=0.01)
    for sy in (-0.365, 0.365):
        b.add_box((0.0, sy, 0.39), (0.86, 0.045, 0.09), col="#73502E", col_hi=fr_hi, col_lo=fr_lo, rot=(0.0, 0.785, 0.0), bevel=0.006)
    for sx in (-0.365, 0.365):
        b.add_box((sx, 0.0, 0.39), (0.045, 0.86, 0.09), col="#73502E", col_hi=fr_hi, col_lo=fr_lo, rot=(0.785, 0.0, 0.0), bevel=0.006)
    return b


def build_barrel():
    b = WorldMeshBuilder("barrel", default_mat="wood")
    oak, o_hi, o_lo = "#7D5732", "#A37648", "#4D331B"
    b.add_lathe([(0.24, 0.0), (0.29, 0.18), (0.315, 0.425), (0.29, 0.67), (0.24, 0.85), (0.21, 0.85), (0.20, 0.80)],
                sides=14, col=oak, col_hi=o_hi, col_lo=o_lo)
    for z, r in ((0.14, 0.292), (0.425, 0.326), (0.71, 0.292)):
        b.add_lathe([(r, z - 0.032), (r, z + 0.032)], sides=14, col="#424750", col_hi="#6C7484", col_lo="#202328", mat="iron")
    return b


def build_table():
    b = WorldMeshBuilder("table", default_mat="wood")
    oak, o_hi, o_lo = "#7E5834", "#A37648", "#4D331B"
    for i in range(3):
        py = -0.27 + i * 0.27
        b.add_box((0.0, py, 0.74), (1.50, 0.26, 0.08), col="#855E38" if i == 1 else oak, col_hi=o_hi, col_lo=o_lo, bevel=0.014)
    b.add_box((0.0, 0.0, 0.64), (1.32, 0.68, 0.12), col="#634325", col_hi=o_hi, col_lo=o_lo)
    for sx in (-0.62, 0.62):
        for sy in (-0.30, 0.30):
            b.add_box((sx, sy, 0.34), (0.10, 0.10, 0.68), col="#6B4928", col_hi=o_hi, col_lo=o_lo, taper_x=1.15, taper_y=1.15, bevel=0.014)
        b.add_box((sx, 0.0, 0.20), (0.07, 0.60, 0.07), col="#5E3E22", col_hi=o_hi, col_lo=o_lo)
    b.add_box((0.0, 0.0, 0.20), (1.24, 0.08, 0.07), col="#5E3E22", col_hi=o_hi, col_lo=o_lo)
    return b


def build_bench():
    b = WorldMeshBuilder("bench", default_mat="wood")
    oak, o_hi, o_lo = "#73502E", "#996E42", "#472F19"
    b.add_box((0.0, -0.02, 0.44), (1.60, 0.40, 0.065), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.014)
    b.add_box((0.0, 0.20, 0.72), (1.60, 0.06, 0.28), col="#7E5834", col_hi=o_hi, col_lo=o_lo, rot=(-0.14, 0, 0), bevel=0.014)
    for sx in (-0.70, 0.70):
        b.add_box((sx, 0.0, 0.22), (0.09, 0.44, 0.44), col="#5E3E22", col_hi=o_hi, col_lo=o_lo, taper_y=0.86, bevel=0.012)
        b.add_box((sx, 0.18, 0.62), (0.08, 0.09, 0.46), col="#5E3E22", col_hi=o_hi, col_lo=o_lo, rot=(-0.12, 0, 0), bevel=0.01)
    b.add_box((0.0, 0.0, 0.18), (1.40, 0.06, 0.08), col="#57391F", col_hi=o_hi, col_lo=o_lo)
    return b


def build_signpost():
    b = WorldMeshBuilder("signpost", default_mat="wood")
    post, p_hi, p_lo = "#6E4C2B", "#91683F", "#422C17"
    board, b_hi, b_lo = "#946C42", "#B88C5A", "#5E4224"
    for k in range(5):
        a = k * (2.0 * math.pi / 5.0)
        b.add_boulder((math.cos(a) * 0.20, math.sin(a) * 0.20, 0.0), 0.10, 0.09, 0.08, subdiv=1, seed=2100 + k, col_mid="#75736D", col_hi="#94928B", col_lo="#4D4C47", disp=0.14, mat="stone")
    b.add_box((0.0, 0.0, 1.06), (0.14, 0.14, 2.12), col=post, col_hi=p_hi, col_lo=p_lo, taper_x=0.82, taper_y=0.82, bevel=0.02)
    b.add_box((0.0, 0.0, 2.15), (0.17, 0.17, 0.08), col=post, col_hi=p_hi, col_lo=p_lo, taper_x=0.5, taper_y=0.5)
    for sz, yaw, length in [(1.90, 0.0, 0.72), (1.66, math.pi * 0.92, 0.68), (1.42, math.pi * 0.45, 0.64)]:
        ca, sa = math.cos(yaw), math.sin(yaw)
        b.add_box((ca * (length * 0.45), sa * (length * 0.45), sz), (length * 0.78, 0.055, 0.18), col=board, col_hi=b_hi, col_lo=b_lo, rot=(0, 0, yaw), bevel=0.008)
        b.add_box((ca * (length * 0.90), sa * (length * 0.90), sz), (0.16, 0.052, 0.16), col=board, col_hi=b_hi, col_lo=b_lo, rot=(0, math.pi * 0.25, yaw))
    return b


def build_lamp_post():
    b = WorldMeshBuilder("lamp_post", default_mat="iron")
    iron, i_hi, i_lo = "#3A3F4A", "#666E80", "#1B1E24"
    b.add_lathe([(0.24, 0.0), (0.20, 0.16), (0.14, 0.38), (0.10, 0.56), (0.065, 2.38), (0.11, 2.46), (0.04, 2.58)], sides=10, col=iron, col_hi=i_hi, col_lo=i_lo)
    b.add_tube([(0.0, 0.0, 2.34), (0.24, 0.0, 2.44), (0.46, 0.0, 2.38)], [0.036, 0.030, 0.026], sides=7, col=iron, col_hi=i_hi, col_lo=i_lo)
    b.add_tube([(0.06, 0.0, 2.02), (0.22, 0.0, 2.18), (0.34, 0.0, 2.38)], [0.024, 0.022, 0.020], sides=6, col=iron, col_hi=i_hi, col_lo=i_lo)
    lx = 0.44
    b.add_lathe([(0.04, 2.34), (0.17, 2.22), (0.14, 2.18)], center=(lx, 0.0, 0.0), sides=4, phase=math.pi * 0.25, col=iron, col_hi=i_hi, col_lo=i_lo)
    b.add_box((lx, 0.0, 2.02), (0.20, 0.20, 0.30), col="#FFD040", col_hi="#FFF8A6", col_lo="#E68214", taper_x=1.18, taper_y=1.18, mat="emit_gold", unlit=True)
    for cx in (-0.11, 0.11):
        for cy in (-0.11, 0.11):
            b.add_box((lx + cx, cy, 2.02), (0.026, 0.026, 0.34), col=iron, col_hi=i_hi, col_lo=i_lo)
    b.add_lathe([(0.13, 1.88), (0.03, 1.78)], center=(lx, 0.0, 0.0), sides=4, phase=math.pi * 0.25, col=iron, col_hi=i_hi, col_lo=i_lo)
    return b


def build_hint_arrow():
    b = WorldMeshBuilder("hint_arrow", default_mat="emit_gold")
    gold_mid, gold_hi, gold_lo = "#FFE400", "#FFF875", "#CC8E00"
    bm = bmesh.new()
    tip = bm.verts.new((0.0, 0.0, 0.0))
    v_r = bm.verts.new((0.28, 0.0, 0.42))
    v_f = bm.verts.new((0.0, -0.14, 0.42))
    v_l = bm.verts.new((-0.28, 0.0, 0.42))
    v_b = bm.verts.new((0.0, 0.14, 0.42))
    bm.faces.new((tip, v_r, v_f)); bm.faces.new((tip, v_f, v_l)); bm.faces.new((tip, v_l, v_b)); bm.faces.new((tip, v_b, v_r)); bm.faces.new((v_r, v_b, v_l, v_f))
    b._finish_bm(bm, gold_mid, gold_hi, gold_lo, mat="emit_gold", smooth=False, jitter=0.0, ao_z=0.0, unlit=True)
    b.add_box((0.0, 0.0, 0.61), (0.20, 0.14, 0.42), col=gold_mid, col_hi=gold_hi, col_lo=gold_lo, bevel=0.025, mat="emit_gold", unlit=True)
    return b


def build_coffin():
    """Sculpted medieval gothic stone & iron-bound sarcophagus coffin w/ stepped plinth, carved relief & raised cross."""
    b = WorldMeshBuilder("coffin", default_mat="stone")
    stone, s_hi, s_lo = "#707278", "#969AA2", "#3E4046"
    plinth, p_hi, p_lo = "#57595F", "#787C84", "#2E3035"
    iron, i_hi, i_lo = "#3A3E48", "#687080", "#1A1C22"
    # Stepped gothic stone tomb plinth base
    b.add_box((0.0, 0.0, 0.07), (2.06, 0.92, 0.14), col=plinth, col_hi=p_hi, col_lo=p_lo, bevel=0.025)
    # Tapered hexagonal stone coffin body
    pts_2d = [(-0.92, -0.22), (-0.30, -0.38), (0.88, -0.20), (0.88, 0.20), (-0.30, 0.38), (-0.92, 0.22)]
    bm = bmesh.new()
    bot = [bm.verts.new((x, y, 0.14)) for x, y in pts_2d]
    mid = [bm.verts.new((x * 1.03, y * 1.03, 0.56)) for x, y in pts_2d]
    bm.faces.new(list(reversed(bot))); bm.faces.new(mid)
    for i in range(len(pts_2d)):
        j = (i + 1) % len(pts_2d)
        bm.faces.new((bot[i], bot[j], mid[j], mid[i]))
    b._finish_bm(bm, stone, s_hi, s_lo, mat="stone", smooth=False, jitter=0.03, ao_z=0.14)
    # Overhanging chamfered stone lid slab
    bm2 = bmesh.new()
    lbot = [bm2.verts.new((x * 1.07, y * 1.07, 0.56)) for x, y in pts_2d]
    lmid = [bm2.verts.new((x * 1.07, y * 1.07, 0.65)) for x, y in pts_2d]
    ltop = [bm2.verts.new((x * 0.84, y * 0.80, 0.76)) for x, y in pts_2d]
    bm2.faces.new(list(reversed(lbot))); bm2.faces.new(ltop)
    for i in range(len(pts_2d)):
        j = (i + 1) % len(pts_2d)
        bm2.faces.new((lbot[i], lbot[j], lmid[j], lmid[i]))
        bm2.faces.new((lmid[i], lmid[j], ltop[j], ltop[i]))
    b._finish_bm(bm2, "#7C7E84", "#A4A8B0", "#46484E", mat="stone", smooth=False, jitter=0.025, ao_z=0.10)
    # Ornate forged iron straps + carved raised Saradomin cross emblem on lid
    for sx in (-0.56, 0.08, 0.56):
        w = 0.68 if abs(sx) < 0.35 else 0.50
        b.add_box((sx, 0.0, 0.62), (0.07, w, 0.14), col=iron, col_hi=i_hi, col_lo=i_lo, bevel=0.01, mat="iron")
    b.add_box((-0.06, 0.0, 0.78), (0.72, 0.10, 0.05), col="#9A9CA2", col_hi="#C2C6CE", col_lo="#585A60", bevel=0.01)
    b.add_box((-0.24, 0.0, 0.78), (0.10, 0.38, 0.05), col="#9A9CA2", col_hi="#C2C6CE", col_lo="#585A60", bevel=0.01)
    # 4 iron side carrying rings
    for sx in (-0.34, 0.38):
        for sy in (-0.36, 0.36):
            b.add_boulder((sx, sy, 0.38), 0.05, 0.035, 0.055, subdiv=1, seed=1901, col_mid=iron, col_hi=i_hi, col_lo=i_lo, disp=0.0, flat_bottom=False, mat="iron")
    return b


def build_flour_bin():
    b = WorldMeshBuilder("flour_bin", default_mat="wood")
    wood, w_hi, w_lo = "#7E5A34", "#A37648", "#4D331B"
    b.add_lathe([(0.54, 0.0), (0.58, 0.54), (0.50, 0.54), (0.48, 0.24)], sides=12, col=wood, col_hi=w_hi, col_lo=w_lo)
    b.add_lathe([(0.48, 0.34), (0.34, 0.56), (0.14, 0.70), (0.01, 0.76)], sides=12, col="#F5F0E6", col_hi="#FFFFFF", col_lo="#CFC8BA")
    b.add_box((0.0, 0.0, 1.72), (0.32, 0.32, 1.88), col="#684727", col_hi=w_hi, col_lo=w_lo, taper_x=1.22, taper_y=1.22, bevel=0.016)
    for sx in (-0.42, 0.42):
        b.add_tube([(sx, 0.0, 0.44), (sx * 0.40, 0.0, 1.15)], [0.05, 0.045], sides=6, col="#5E3E22", col_hi=w_hi, col_lo=w_lo)
    return b


def build_grain_hopper():
    b = WorldMeshBuilder("grain_hopper", default_mat="wood")
    wood, w_hi, w_lo = "#7E5A34", "#A37648", "#4D331B"
    for k in range(4):
        a = k * (math.pi * 0.5) + math.pi * 0.25
        b.add_box((math.cos(a) * 0.44, math.sin(a) * 0.44, 0.52), (0.10, 0.10, 1.04), col="#5E3E22", col_hi=w_hi, col_lo=w_lo, bevel=0.012)
    b.add_lathe([(0.20, 0.34), (0.58, 1.12), (0.64, 1.24), (0.54, 1.24), (0.18, 0.44)], sides=4, phase=math.pi * 0.25, col=wood, col_hi=w_hi, col_lo=w_lo)
    b.add_lathe([(0.44, 1.02), (0.24, 1.18), (0.02, 1.24)], sides=10, col="#E0BD46", col_hi="#FAF078", col_lo="#997C20", mat="foliage")
    b.add_box((0.62, 0.0, 0.82), (0.14, 0.14, 0.22), col="#464B54", col_hi="#707885", col_lo="#22252A", mat="iron")
    b.add_tube([(0.66, 0.0, 0.86), (0.88, -0.06, 1.28)], [0.028, 0.024], sides=6, col="#525864", col_hi="#7D8696", col_lo="#262930", mat="iron")
    b.add_boulder((0.88, -0.06, 1.30), 0.055, 0.055, 0.055, subdiv=1, seed=2201, col_mid="#C92A2A", col_hi="#F55B5B", col_lo="#7A1414", disp=0.04, flat_bottom=False, mat="polished")
    return b


def build_fence_wood():
    b = WorldMeshBuilder("fence_wood", default_mat="wood")
    wood, w_hi, w_lo = "#7E5834", "#A37648", "#4D331B"
    for px in (-0.46, 0.46):
        b.add_box((px, 0.0, 0.52), (0.10, 0.10, 1.04), col="#6B4928", col_hi=w_hi, col_lo=w_lo, taper_x=0.85, taper_y=0.85, bevel=0.014)
    for rz in (0.34, 0.78):
        b.add_box((0.0, 0.0, rz), (1.02, 0.065, 0.10), col=wood, col_hi=w_hi, col_lo=w_lo, bevel=0.008)
    return b


def build_fishing_spot():
    b = WorldMeshBuilder("fishing_spot", default_mat="polished")
    for r, w, z, col in ((0.38, 0.045, 0.04, "#D2F2FF"), (0.22, 0.038, 0.05, "#ECF9FF")):
        segs = 14
        pts = [(math.cos(2 * math.pi * i / segs) * r, math.sin(2 * math.pi * i / segs) * r, z) for i in range(segs + 1)]
        b.add_tube(pts, [w * 0.5] * len(pts), sides=5, col=col, col_hi="#FFFFFF", col_lo="#78CAEE", cap_start=False, cap_end=False, ao_z=0.0)
    b.add_box((0.0, 0.0, 0.09), (0.16, 0.04, 0.12), col="#88BAD1", col_hi="#CFF0FF", col_lo="#4A7A96", rot=(0, 0.3, 0.4), taper_x=0.4)
    return b


# ===========================================================================
# 4. ALL 24 NEW HDOS LANDMARK & INTERIOR MODELS (512x512x3 10-Region World!)
# ===========================================================================

def build_sailing_ship():
    """Port Sarim & Karamja full medieval wooden sailing ship (ref-port-sarim.png): curved hull, twin masts, yardarms, billowing cream sails, rigging & helm!"""
    b = WorldMeshBuilder("sailing_ship", default_mat="wood")
    hull, h_hi, h_lo = "#9E784E", "#C49C6E", "#63482B"
    dark_w, dw_hi, dw_lo = "#6E4E2E", "#916B44", "#402B16"
    sail, s_hi, s_lo = "#EDE6D2", "#FFFDF5", "#BEB59E"

    # Curved multi-station medieval galleon hull (~7.4m long along X, 2.7m wide, 1.9m gunwale height!)
    stations = [
        (-3.55, 0.85, 1.15, 0.15, 1.95),  # High raised stern poop transom
        (-2.35, 1.05, 1.32, 0.02, 1.85),  # Poop deck front
        (-1.10, 1.12, 1.38, 0.00, 1.38),  # Midship waist
        (0.80,  1.06, 1.32, 0.02, 1.42),  # Fore waist
        (2.25,  0.65, 0.96, 0.14, 1.72),  # Forecastle curve
        (3.40,  0.14, 0.32, 0.42, 1.92),  # Narrow prow
        (3.85,  0.03, 0.06, 0.72, 2.02),  # Sharp prow cutwater
    ]
    for side in (-1, 1):
        bm = bmesh.new()
        rings = []
        for x, wb, wt, zb, zt in stations:
            in_t = 0.15
            rings.append((
                bm.verts.new((x, side * max(0.02, wb), zb)),
                bm.verts.new((x, side * max(0.02, wt), zt)),
                bm.verts.new((x, side * max(0.01, wt - in_t), zt)),
                bm.verts.new((x, side * max(0.01, wb - in_t), zb + 0.16)),
            ))
        for i in range(len(rings) - 1):
            a, r1 = rings[i], rings[i + 1]
            for k in range(4):
                kn = (k + 1) % 4
                bm.faces.new((a[k], a[kn], r1[kn], r1[k]))
        bm.faces.new((rings[0][3], rings[0][2], rings[0][1], rings[0][0]))
        bm.faces.new((rings[-1][0], rings[-1][1], rings[-1][2], rings[-1][3]))
        b._finish_bm(bm, hull, h_hi, h_lo, mat="wood", smooth=True, jitter=0.03, ao_z=0.14)

    # Stern transom wall, plank main deck, raised stern poop deck & wooden gunwale railing stanchions
    b.add_box((-3.52, 0.0, 1.04), (0.18, 2.18, 1.78), col=dark_w, col_hi=dw_hi, col_lo=dw_lo, taper_y=1.08, bevel=0.03)
    b.add_box((-0.20, 0.0, 0.96), (5.30, 2.10, 0.14), col="#A88256", col_hi="#CCAA7C", col_lo="#6E5030", taper_x=0.92, taper_y=0.92)
    b.add_box((-2.85, 0.0, 1.54), (1.35, 2.14, 0.14), col="#9C754A", col_hi=h_hi, col_lo=h_lo, bevel=0.02)
    # Teal-glass circular portholes along hull sides (ref-port-sarim.png!)
    for side in (-1, 1):
        for px in (-2.0, -0.6, 0.8, 1.9):
            b.add_lathe([(0.20, 0.0), (0.20, 0.08)], center=(px, side * 1.24, 0.88), rot=(math.pi * 0.5, 0, 0), sides=10, col=dark_w, col_hi=dw_hi, col_lo=dw_lo)
            b.add_lathe([(0.14, 0.0), (0.14, 0.10)], center=(px, side * 1.26, 0.88), rot=(math.pi * 0.5, 0, 0), sides=10, col="#4096A8", col_hi="#84DCEB", col_lo="#1F5666", mat="polished")
    # Iconic long angled bowsprit spar jutting forward (+X)!
    b.add_tube([(3.15, 0.0, 1.62), (5.55, 0.0, 2.48)], [0.15, 0.055], sides=8, col=dark_w, col_hi=dw_hi, col_lo=dw_lo)
    # Furled/billowing jib stay sail on bowsprit
    b.add_tube([(5.30, 0.0, 2.42), (3.45, 0.0, 3.60), (1.65, 0.0, 4.82)], [0.06, 0.16, 0.05], sides=7, col=sail, col_hi=s_hi, col_lo=s_lo)

    # Twin tall wooden masts (mainmast at x=-0.55, foremast at x=1.55) + yardarms + billowing furled cream sails!
    for mx, mh, yw in ((-0.55, 6.25, 2.85), (1.55, 5.15, 2.30)):
        b.add_tube([(mx, 0.0, 0.92), (mx, 0.0, mh)], [0.17, 0.085], sides=10, col=dark_w, col_hi=dw_hi, col_lo=dw_lo)
        # Crow's nest wooden ring platform
        b.add_lathe([(0.44, mh - 1.35), (0.48, mh - 1.05), (0.40, mh - 1.05)], center=(mx, 0.0, 0.0), sides=10, col=hull, col_hi=h_hi, col_lo=h_lo)
        # Upper & lower horizontal yardarms + sculpted billowing cream canvas sails!
        for yz, sw, sh in ((mh - 1.55, yw, 1.48), (mh - 3.35, yw * 1.12, 1.42)):
            b.add_tube([(mx, -sw * 0.5, yz), (mx, sw * 0.5, yz)], [0.072, 0.072], sides=8, col=dark_w, col_hi=dw_hi, col_lo=dw_lo)
            # Gently curved billowing 3D canvas sail hanging beneath yardarm!
            bm = bmesh.new()
            s_rings = []
            for j in range(5):
                t = j / 4.0
                sz = yz - 0.08 - t * sh
                bulge = 0.42 * math.sin(t * math.pi)
                s_rings.append((
                    bm.verts.new((mx + bulge, -sw * 0.46, sz)),
                    bm.verts.new((mx + bulge, sw * 0.46, sz)),
                    bm.verts.new((mx + bulge - 0.06, sw * 0.46, sz)),
                    bm.verts.new((mx + bulge - 0.06, -sw * 0.46, sz)),
                ))
            for j in range(4):
                a, r1 = s_rings[j], s_rings[j + 1]
                for k in range(4):
                    kn = (k + 1) % 4
                    bm.faces.new((a[k], a[kn], r1[kn], r1[k]))
            bm.faces.new((s_rings[0][3], s_rings[0][2], s_rings[0][1], s_rings[0][0]))
            bm.faces.new((s_rings[-1][0], s_rings[-1][1], s_rings[-1][2], s_rings[-1][3]))
            b._finish_bm(bm, sail, s_hi, s_lo, mat="wood", smooth=True, jitter=0.018, ao_z=0.06)
        # Diagonal taut rigging stays to gunwales
        for side in (-1, 1):
            b.add_tube([(mx, 0.0, mh - 0.55), (mx - 0.25, side * 1.24, 1.42)], [0.025, 0.025], sides=5, col="#6E5A3E", col_hi="#917854", col_lo="#423422")

    # Captain's spoked wooden ship wheel on poop deck + crimson/white stern pennant!
    b.add_box((-2.55, 0.0, 1.88), (0.14, 0.20, 0.56), col=dark_w, col_hi=dw_hi, col_lo=dw_lo)
    n_r = 10
    wpts = [(-2.45, math.cos(2 * math.pi * i / n_r) * 0.34, 2.08 + math.sin(2 * math.pi * i / n_r) * 0.34) for i in range(n_r + 1)]
    b.add_tube(wpts, [0.036] * len(wpts), sides=6, col="#8A5E34", col_hi="#B07D4A", col_lo="#54361A", cap_start=False, cap_end=False)
    b.add_box((-0.95, 0.0, 6.08), (0.82, 0.04, 0.28), col="#C92A2A", col_hi="#F05252", col_lo="#7D1414")
    return b


def build_tree_banana():
    """Karamja lush tropical banana tree (ref-karamja.png): golden-olive ringed trunk, broad turquoise-green paddle fronds & hanging yellow banana bunches!"""
    b = WorldMeshBuilder("tree_banana", default_mat="foliage")
    # Curved golden-yellow-green segmented banana pseudostem (2.6m to crown)
    segs = 8
    for i in range(segs):
        t0, t1 = i / segs, (i + 1) / segs
        x0, y0, z0 = 0.24 * math.sin(t0 * math.pi * 0.85), 0.10 * math.sin(t0 * math.pi), 2.55 * t0
        x1, y1, z1 = 0.24 * math.sin(t1 * math.pi * 0.85), 0.10 * math.sin(t1 * math.pi), 2.55 * t1
        rb = 0.25 * (1.0 - 0.38 * t0)
        rt = 0.25 * (1.0 - 0.38 * t1) * 1.14
        c = "#CCB836" if i % 2 == 0 else "#B8A22A"
        b.add_tube([(x0, y0, z0), (x1, y1, z1)], [rb, rt], sides=9, col=c, col_hi="#EBDA5A", col_lo="#827018", mat="wood", seed=2300 + i)
    crown = Vector((0.24 * math.sin(math.pi * 0.85), 0.0, 2.52))
    # 6 broad wide arching bright turquoise-emerald tropical paddle banana leaves!
    for k in range(6):
        a = k * (math.pi / 3.0) + 0.2
        b.add_frond(
            crown + Vector((0, 0, 0.08 if k % 2 == 0 else -0.02)),
            yaw=a, length=1.45 if k % 2 == 0 else 1.28, max_width=0.42, rise=0.52 if k % 2 == 0 else 0.28, droop=0.78 if k % 2 == 0 else 0.92,
            segs=7, thickness=0.036, col_mid="#3DC27E" if k % 2 == 0 else "#2FA86B", col_hi="#6AE8A4", col_lo="#1D7046", mat="foliage"
        )
    # 3 vibrant sunlit bright-yellow hanging banana bunches clearly visible right under crown (ref-karamja.png)!
    for k in range(3):
        a = k * (2.0 * math.pi / 3.0) + 0.7
        bx, by = crown.x + math.cos(a) * 0.32, crown.y + math.sin(a) * 0.32
        for j in range(5):
            ja = a + (j - 2.0) * 0.22
            ca, sa = math.cos(ja), math.sin(ja)
            b.add_tube(
                [(bx, by, crown.z - 0.14), (bx + ca * 0.18, by + sa * 0.18, crown.z - 0.42), (bx + ca * 0.12, by + sa * 0.12, crown.z - 0.68)],
                [0.055, 0.075, 0.032], sides=6, col="#FFE224", col_hi="#FFF982", col_lo="#C79C08", mat="polished"
            )
    return b


def build_goblin_hut():
    """Classic ruined crooked Lumbridge Goblin timber-and-thatch hut w/ warm glowing hearth inside (frame-goblins-02.png)."""
    b = WorldMeshBuilder("goblin_hut", default_mat="wood")
    plank, p_hi, p_lo = "#694A2C", "#8C663F", "#3D2915"
    thatch, t_hi, t_lo = "#9E8D4F", "#C2B06A", "#63572C"
    stone, s_hi, s_lo = "#72706A", "#918F88", "#4A4843"
    # Weathered mossy cobblestone perimeter foundation (3.2m x 2.8m)
    b.add_box((0.0, 0.0, 0.18), (3.16, 2.76, 0.36), col=stone, col_hi=s_hi, col_lo=s_lo, bevel=0.04, mat="stone")
    # Crooked rustic plank walls (leaving wide open front doorway on -Y and broken wall gap on side!)
    b.add_box((0.0, 1.24, 1.02), (3.00, 0.18, 1.56), col=plank, col_hi=p_hi, col_lo=p_lo, rot=(0.04, 0.02, 0), bevel=0.02)
    b.add_box((-1.44, 0.0, 1.02), (0.18, 2.52, 1.56), col=plank, col_hi=p_hi, col_lo=p_lo, rot=(0, -0.05, 0), bevel=0.02)
    b.add_box((1.44, 0.35, 0.96), (0.18, 1.82, 1.44), col=plank, col_hi=p_hi, col_lo=p_lo, rot=(0, 0.04, 0), bevel=0.02)
    # Front wall flanking crooked doorway
    b.add_box((-0.96, -1.24, 1.00), (0.98, 0.18, 1.52), col=plank, col_hi=p_hi, col_lo=p_lo, bevel=0.02)
    b.add_box((0.96, -1.24, 1.00), (0.98, 0.18, 1.52), col=plank, col_hi=p_hi, col_lo=p_lo, bevel=0.02)
    b.add_box((0.0, -1.24, 1.66), (1.16, 0.20, 0.24), col="#52371E", col_hi=p_hi, col_lo=p_lo, rot=(0, 0.05, 0), bevel=0.02)
    # Corner crooked log posts
    for cx in (-1.46, 1.46):
        for cy in (-1.26, 1.26):
            b.add_tube([(cx, cy, 0.0), (cx * 0.98, cy * 0.98, 1.82)], [0.12, 0.10], sides=7, col="#52381F", col_hi=p_hi, col_lo=p_lo)
    # Sagging pitched weathered thatched gable roof (with rustic exposed wooden gable rafters & moss patch!)
    b.add_box((-0.86, 0.0, 2.16), (1.96, 3.16, 0.20), col=thatch, col_hi=t_hi, col_lo=t_lo, rot=(0.02, -0.44, 0.0), bevel=0.03)
    b.add_box((0.86, 0.0, 2.16), (1.96, 3.16, 0.20), col=thatch, col_hi=t_hi, col_lo=t_lo, rot=(-0.02, 0.44, 0.0), bevel=0.03)
    b.add_box((0.0, 0.0, 2.58), (0.28, 3.24, 0.22), col="#7D6E3B", col_hi=t_hi, col_lo=t_lo, bevel=0.03)
    b.add_foliage_lobe((-0.65, -0.55, 2.28), 0.48, 0.56, 0.14, subdiv=1, seed=2350, col_mid="#4B7A2C", col_hi="#6EA844", col_lo="#2C4E19", disp=0.14)
    # Warm glowing Goblin hearth campfire clearly peeking out through the open doorway!
    b.add_lathe([(0.36, 0.36), (0.26, 0.44)], center=(0.0, -0.48, 0.0), sides=8, col="#D43610", col_hi="#FF8028", col_lo="#731806", mat="emit_fire", unlit=True)
    b.add_flame((0.0, -0.48, 0.40), 0.26, 0.82, (0.04, -0.04), 0.9, "#FF5510", "#FFF066")
    return b


def build_wilderness_ditch():
    """Charred volcanic rock-lined Wilderness border ditch segment (3.0m wide x 1.8m deep)."""
    b = WorldMeshBuilder("wilderness_ditch", default_mat="stone")
    # Dark scorched trench liner plate
    b.add_box((0.0, 0.0, 0.03), (2.96, 1.48, 0.06), col="#262324", col_hi="#3B3738", col_lo="#121012")
    # Jagged charred volcanic boulders lining North & South ditch ridges
    rng = random.Random(2401)
    for side_y in (-0.68, 0.68):
        for i in range(6):
            bx = -1.25 + i * 0.50 + rng.uniform(-0.08, 0.08)
            by = side_y + rng.uniform(-0.08, 0.08)
            rz = 0.24 + rng.uniform(0.0, 0.16)
            b.add_boulder((bx, by, 0.0), 0.28, 0.22, rz, subdiv=1, seed=2410 + i * 3 + (1 if side_y > 0 else 0),
                          col_mid="#4A4644", col_hi="#66605E", col_lo="#262322", disp=0.22)
    # 3 charred jagged warning stakes angled out of the ditch edge
    for sx, tilt in ((-1.10, 0.25), (0.0, -0.18), (1.12, 0.22)):
        b.add_tube([(sx, -0.62, 0.0), (sx + tilt * 0.2, -0.74, 0.72)], [0.065, 0.014], sides=6, col="#3B322C", col_hi="#574A42", col_lo="#1F1A17", mat="wood")
    # Subtle glowing fissure cracks inside the volcanic trench
    b.add_box((-0.55, 0.05, 0.065), (0.58, 0.10, 0.03), col="#E64410", col_hi="#FFA828", col_lo="#8F1E06", rot=(0, 0, 0.18), mat="emit_fire", unlit=True)
    b.add_box((0.62, -0.06, 0.065), (0.48, 0.09, 0.03), col="#E64410", col_hi="#FFA828", col_lo="#8F1E06", rot=(0, 0, -0.22), mat="emit_fire", unlit=True)
    return b


def build_bookcase():
    """Tall carved honey-oak bookcase packed with colorful leather-bound books (ref-tutorial-island.png)."""
    b = WorldMeshBuilder("bookcase", default_mat="wood")
    oak, o_hi, o_lo = "#7D5632", "#A6784A", "#4A311A"
    # Outer oak cabinet carcass (1.16m wide x 0.42m deep x 2.04m tall)
    b.add_box((0.0, 0.18, 1.02), (1.12, 0.06, 2.00), col="#593B20", col_hi=o_hi, col_lo=o_lo)
    for sx in (-0.54, 0.54):
        b.add_box((sx, 0.0, 1.02), (0.08, 0.40, 2.02), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.012)
    b.add_box((0.0, 0.0, 0.08), (1.18, 0.44, 0.16), col="#634325", col_hi=o_hi, col_lo=o_lo, bevel=0.015)
    b.add_box((0.0, 0.0, 2.02), (1.22, 0.46, 0.10), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.016)
    # 4 shelves densely stocked with colorful medieval leather-bound tomes!
    book_cols = [
        ("#A82626", "#D94444", "#631212"),  # Crimson
        ("#244E96", "#4278D4", "#122B59"),  # Royal Blue
        ("#2E7538", "#4EA65A", "#18451E"),  # Emerald
        ("#C48A28", "#EBB64E", "#7A5212"),  # Ochre Gold
        ("#6E2E7A", "#9E4EAE", "#3E1647"),  # Plum
        ("#D4C4A0", "#F2E6C4", "#8F8060"),  # Parchment
        ("#593A22", "#825838", "#301E10"),  # Leather Brown
    ]
    rng = random.Random(2501)
    for row, sz in enumerate((0.18, 0.64, 1.10, 1.56)):
        b.add_box((0.0, 0.0, sz), (1.06, 0.38, 0.055), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.006)
        bx = -0.45
        idx = row * 9
        while bx < 0.42:
            bw = rng.uniform(0.062, 0.095)
            bh = rng.uniform(0.26, 0.35)
            bd = rng.uniform(0.22, 0.28)
            cm, ch, cl = book_cols[idx % len(book_cols)]
            tilt = rng.uniform(-0.14, 0.14) if (bx > 0.30 and row % 2 == 0) else 0.0
            b.add_box((bx + bw * 0.5, -0.02, sz + 0.03 + bh * 0.5), (bw - 0.008, bd, bh), col=cm, col_hi=ch, col_lo=cl, rot=(0, tilt, 0))
            bx += bw + 0.006
            idx += 1
    return b


def build_chair():
    """Carved wooden medieval chair (frame-hdos-water-castle.png)."""
    b = WorldMeshBuilder("chair", default_mat="wood")
    oak, o_hi, o_lo = "#7E5834", "#A6784A", "#4D331B"
    b.add_box((0.0, 0.0, 0.46), (0.50, 0.48, 0.06), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.012)
    for sx in (-0.21, 0.21):
        b.add_box((sx, -0.20, 0.23), (0.065, 0.065, 0.46), col="#684627", col_hi=o_hi, col_lo=o_lo, taper_x=1.1, taper_y=1.1, bevel=0.008)
        b.add_box((sx, 0.21, 0.50), (0.068, 0.068, 1.00), col="#684627", col_hi=o_hi, col_lo=o_lo, bevel=0.010)
        b.add_box((sx, 0.0, 0.18), (0.045, 0.40, 0.045), col="#5E3E22", col_hi=o_hi, col_lo=o_lo)
    b.add_box((0.0, -0.20, 0.18), (0.42, 0.045, 0.045), col="#5E3E22", col_hi=o_hi, col_lo=o_lo)
    for rz in (0.64, 0.80, 0.94):
        b.add_box((0.0, 0.21, rz), (0.42, 0.045, 0.085), col="#8A623A", col_hi=o_hi, col_lo=o_lo, bevel=0.008)
    return b


def build_throne():
    """Ornate Duke Horacio / Royal Palace gilded crimson-and-gold medieval throne (1.05m x 0.85m x 1.88m)."""
    b = WorldMeshBuilder("throne", default_mat="wood")
    oak, o_hi, o_lo = "#5E3B20", "#825632", "#382210"
    gold, g_hi, g_lo = "#E0AB28", "#FFDB6B", "#946A0E"
    crim, c_hi, c_lo = "#9E1E26", "#CF3A44", "#5C0E14"
    # Stepped royal plinth + carved seat base
    b.add_box((0.0, 0.0, 0.09), (1.06, 0.88, 0.18), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.02)
    b.add_box((0.0, 0.0, 0.36), (0.86, 0.72, 0.38), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.02)
    # Plush crimson velvet seat cushion
    b.add_box((0.0, -0.02, 0.58), (0.72, 0.62, 0.12), col=crim, col_hi=c_hi, col_lo=c_lo, bevel=0.03)
    # Carved armrests w/ gilded lions-head caps
    for sx in (-0.42, 0.42):
        b.add_box((sx, 0.0, 0.76), (0.13, 0.70, 0.30), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.016)
        b.add_box((sx, -0.34, 0.88), (0.14, 0.14, 0.12), col=gold, col_hi=g_hi, col_lo=g_lo, bevel=0.02, mat="gold")
    # Towering gothic royal backrest + crimson velvet back panel + gilded crown spires!
    b.add_box((0.0, 0.32, 1.18), (0.90, 0.14, 1.24), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.024)
    b.add_box((0.0, 0.25, 1.16), (0.68, 0.08, 1.02), col=crim, col_hi=c_hi, col_lo=c_lo, bevel=0.02)
    # Gold border inlay & 3 gothic royal spires on top!
    b.add_box((0.0, 0.24, 1.72), (0.86, 0.10, 0.10), col=gold, col_hi=g_hi, col_lo=g_lo, bevel=0.015, mat="gold")
    for sx, h_s in ((-0.38, 0.24), (0.0, 0.38), (0.38, 0.24)):
        b.add_lathe([(0.09, 0.0), (0.06, h_s * 0.6), (0.01, h_s)], center=(sx, 0.32, 1.76), sides=8, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    return b


def build_fireplace():
    """Carved medieval stone hearth & mantelpiece with glowing embers & burning logs (frame-tutorial-01.png)."""
    b = WorldMeshBuilder("fireplace", default_mat="stone")
    stone, s_hi, s_lo = "#87857E", "#A6A49C", "#595752"
    # Wide stone hearth slab
    b.add_box((0.0, -0.06, 0.07), (1.62, 0.86, 0.14), col="#787670", col_hi=s_hi, col_lo=s_lo, bevel=0.02)
    # Twin carved stone side jambs + rear fireback
    for sx in (-0.60, 0.60):
        b.add_box((sx, 0.0, 0.62), (0.34, 0.68, 1.00), col=stone, col_hi=s_hi, col_lo=s_lo, bevel=0.025)
    b.add_box((0.0, 0.26, 0.62), (0.94, 0.18, 1.00), col="#423F3C", col_hi="#5C5854", col_lo="#242220")
    # Heavy beveled oak mantel beam + tapered stone chimney breast
    b.add_box((0.0, -0.04, 1.18), (1.66, 0.78, 0.18), col="#6E4B2C", col_hi="#91663E", col_lo="#452D18", bevel=0.024, mat="wood")
    b.add_box((0.0, 0.06, 1.76), (1.30, 0.56, 1.00), col=stone, col_hi=s_hi, col_lo=s_lo, taper_x=0.72, taper_y=0.74, bevel=0.03)
    # Wrought-iron fireplace andirons + crossed burning logs + glowing emissive hearth fire!
    for ix in (-0.28, 0.28):
        b.add_box((ix, -0.14, 0.22), (0.05, 0.36, 0.10), col="#383C44", col_hi="#5E6572", col_lo="#1A1C20", mat="iron")
    for a in (-0.35, 0.35):
        b.add_tube([(-0.34, -0.02, 0.22), (0.34, 0.06 * math.sin(a), 0.24)], [0.06, 0.055], sides=7, col="#4A301B", col_hi="#6E492B", col_lo="#24150A", mat="wood")
    b.add_lathe([(0.34, 0.14), (0.28, 0.22), (0.10, 0.26)], center=(0.0, 0.0, 0.0), sides=8, col="#D93610", col_hi="#FF8028", col_lo="#731806", mat="emit_fire", unlit=True)
    b.add_flame((0.0, -0.02, 0.22), 0.20, 0.62, (0.03, -0.02), 0.8, "#FF5210", "#FFE84A", sides=6)
    b.add_flame((-0.18, 0.0, 0.22), 0.12, 0.40, (-0.04, 0.0), -0.7, "#FF440E", "#FFC828", sides=5)
    b.add_flame((0.18, 0.0, 0.22), 0.13, 0.42, (0.04, 0.0), 0.7, "#FF5E14", "#FFD838", sides=5)
    return b


def build_potted_plant():
    """Sculpted pale ceramic/terracotta urn pot with tall radiating lush green fronds (ref-tutorial-island.png)."""
    b = WorldMeshBuilder("potted_plant", default_mat="foliage")
    # Sculpted curved cream-terracotta urn pot
    b.add_lathe(
        [(0.18, 0.0), (0.26, 0.22), (0.24, 0.44), (0.28, 0.50), (0.24, 0.52), (0.20, 0.42)],
        sides=12, col="#D9CEB8", col_hi="#F5EDE0", col_lo="#9E9480", mat="polished"
    )
    b.add_lathe([(0.20, 0.42), (0.20, 0.46)], sides=10, col="#4A3522", col_hi="#63482E", col_lo="#2B1E12", mat="stone")
    # 7 tall graceful radiating lush green fern/palm leaves!
    for k in range(7):
        a = k * (2.0 * math.pi / 7.0) + 0.2
        tall = (k % 2 == 0)
        b.add_tube([(0, 0, 0.44), (math.cos(a) * 0.16, math.sin(a) * 0.16, 0.96 if tall else 0.78)], [0.024, 0.015], sides=5, col="#42822C", col_hi="#64AD44", col_lo="#244C16")
        b.add_frond(
            (math.cos(a) * 0.14, math.sin(a) * 0.14, 0.92 if tall else 0.76),
            yaw=a, length=0.52 if tall else 0.44, max_width=0.14, rise=0.26 if tall else 0.16, droop=0.28,
            segs=5, thickness=0.018, col_mid="#4C9632", col_hi="#74C450", col_lo="#2A581B"
        )
    return b


def build_pew():
    """Carved dark-oak Lumbridge Church bench pew (1.95m long x 0.62m deep x 0.98m tall)."""
    b = WorldMeshBuilder("pew", default_mat="wood")
    oak, o_hi, o_lo = "#634224", "#8A5E36", "#3D2714"
    # Seat plank + crimson velvet runner cushion
    b.add_box((0.0, -0.02, 0.45), (1.92, 0.44, 0.07), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.012)
    b.add_box((0.0, -0.02, 0.495), (1.76, 0.36, 0.035), col="#8C1E26", col_hi="#B8323B", col_lo="#520D12", bevel=0.01)
    # High paneled gothic backrest + top cap rail
    b.add_box((0.0, 0.22, 0.72), (1.92, 0.07, 0.52), col="#593B20", col_hi=o_hi, col_lo=o_lo, rot=(-0.08, 0, 0), bevel=0.012)
    b.add_box((0.0, 0.24, 0.98), (1.96, 0.10, 0.065), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.012)
    # Carved cathedral side end-cheeks with pointed finial tops + kneeling rail
    for sx in (-0.94, 0.94):
        b.add_box((sx, 0.02, 0.48), (0.09, 0.56, 0.96), col=oak, col_hi=o_hi, col_lo=o_lo, taper_y=0.72, bevel=0.016)
        b.add_lathe([(0.06, 0.94), (0.07, 1.02), (0.01, 1.12)], center=(sx, 0.22, 0.0), sides=6, col=oak, col_hi=o_hi, col_lo=o_lo)
    b.add_box((0.0, -0.22, 0.14), (1.84, 0.12, 0.05), col="#52361D", col_hi=o_hi, col_lo=o_lo, bevel=0.008)
    return b


def build_pillar_stone():
    """Fluted octagonal medieval castle/bank stone column with stepped plinth & gold-trimmed capital (2.62m height — cleanly clears 2.80m P1 floor slab!)."""
    b = WorldMeshBuilder("pillar_stone", default_mat="stone")
    stone, s_hi, s_lo = "#9E9C94", "#BEBDB4", "#6B6963"
    gold, g_hi, g_lo = "#E0AB28", "#FFDB6B", "#946A0E"
    b.add_box((0.0, 0.0, 0.10), (0.72, 0.72, 0.20), col="#8C8A83", col_hi=s_hi, col_lo=s_lo, bevel=0.025)
    b.add_lathe([(0.34, 0.18), (0.28, 0.32), (0.26, 2.22), (0.34, 2.36), (0.38, 2.46)], sides=12, col=stone, col_hi=s_hi, col_lo=s_lo)
    b.add_lathe([(0.32, 0.28), (0.32, 0.34)], sides=12, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    b.add_lathe([(0.35, 2.32), (0.35, 2.39)], sides=12, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    b.add_box((0.0, 0.0, 2.53), (0.74, 0.74, 0.18), col="#8C8A83", col_hi=s_hi, col_lo=s_lo, bevel=0.025)
    return b


def build_banner_wall():
    """Heraldic hanging royal-blue & gold wall tapestry banner (ref-lumbridge-castle.png)."""
    b = WorldMeshBuilder("banner_wall", default_mat="wood")
    blue, b_hi, b_lo = "#2458B5", "#4A86ED", "#133473"
    gold, g_hi, g_lo = "#E0AB28", "#FFDB6B", "#946A0E"
    # Iron/gold wall mounting crossbar with spear finials (sits cleanly near Y=0 so it mounts flat on walls!)
    b.add_tube([(-0.48, 0.0, 1.56), (0.48, 0.0, 1.56)], [0.026, 0.026], sides=8, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    for sx in (-0.50, 0.50):
        b.add_boulder((sx, 0.0, 1.56), 0.055, 0.055, 0.055, subdiv=1, seed=2600, col_mid=gold, col_hi=g_hi, col_lo=g_lo, disp=0.04, flat_bottom=False, mat="gold")
    # Hanging notched pennant tapestry cloth
    bm = bmesh.new()
    pts_2d = [(-0.38, 1.54), (0.38, 1.54), (0.38, 0.36), (0.0, 0.04), (-0.38, 0.36)]
    front = [bm.verts.new((x, -0.028, z)) for x, z in pts_2d]
    back = [bm.verts.new((x, 0.028, z)) for x, z in pts_2d]
    bm.faces.new(front); bm.faces.new(list(reversed(back)))
    for i in range(5):
        j = (i + 1) % 5
        bm.faces.new((front[i], back[i], back[j], front[j]))
    b._finish_bm(bm, blue, b_hi, b_lo, mat="wood", smooth=False, jitter=0.02, ao_z=0.08)
    # Bold white & gold heraldic chevron crest on both sides
    b.add_box((-0.14, 0.0, 0.90), (0.34, 0.072, 0.11), col="#F2EFE6", col_hi="#FFFFFF", col_lo="#C7C2B6", rot=(0, 0.58, 0))
    b.add_box((0.14, 0.0, 0.90), (0.34, 0.072, 0.11), col="#F2EFE6", col_hi="#FFFFFF", col_lo="#C7C2B6", rot=(0, -0.58, 0))
    b.add_box((0.0, 0.0, 1.24), (0.20, 0.074, 0.20), col=gold, col_hi=g_hi, col_lo=g_lo, rot=(0, 0.785, 0), mat="gold")
    return b


def build_castle_tower_flag():
    """Tall 3.80m flagpole flying a waving royal-blue & white forked heraldic pennant (ref-lumbridge-castle.png)."""
    b = WorldMeshBuilder("castle_tower_flag", default_mat="wood")
    # Stepped stone mount + tall tapered oak flagpole + golden crown orb finial
    b.add_lathe([(0.24, 0.0), (0.20, 0.16), (0.14, 0.26)], sides=8, col="#7E7D76", col_hi="#9E9D95", col_lo="#52514C", mat="stone")
    b.add_tube([(0.0, 0.0, 0.18), (0.0, 0.0, 3.68)], [0.068, 0.044], sides=8, col="#6E4B2B", col_hi="#91683E", col_lo="#422C17")
    b.add_boulder((0.0, 0.0, 3.76), 0.10, 0.10, 0.10, subdiv=2, seed=2701, col_mid="#E6B228", col_hi="#FFF078", col_lo="#996D0E", disp=0.03, flat_bottom=False, mat="gold")
    # Rippling 3D forked royal-blue & white Lumbridge/Falador castle pennant extending +X!
    blue, b_hi, b_lo = "#2458B5", "#4E8CF2", "#133473"
    segs = 6
    bm = bmesh.new()
    rings = []
    for i in range(segs + 1):
        t = i / segs
        x = 0.04 + t * 1.48
        y = 0.14 * math.sin(t * math.pi * 2.1)
        z_top = 3.58 - 0.14 * t
        z_bot = 2.86 + 0.18 * t
        rings.append((
            bm.verts.new((x, y - 0.025, z_top)),
            bm.verts.new((x, y - 0.025, z_bot)),
            bm.verts.new((x, y + 0.025, z_bot)),
            bm.verts.new((x, y + 0.025, z_top)),
        ))
    for i in range(segs):
        a, r1 = rings[i], rings[i + 1]
        for k in range(4):
            kn = (k + 1) % 4
            bm.faces.new((a[k], a[kn], r1[kn], r1[k]))
    bm.faces.new((rings[0][3], rings[0][2], rings[0][1], rings[0][0]))
    bm.faces.new((rings[-1][0], rings[-1][1], rings[-1][2], rings[-1][3]))
    b._finish_bm(bm, blue, b_hi, b_lo, mat="wood", smooth=True, jitter=0.02, ao_z=0.04)
    # Crisp white stripe emblem along center of pennant
    b.add_box((0.52, 0.06, 3.22), (0.84, 0.075, 0.18), col="#F5F2EB", col_hi="#FFFFFF", col_lo="#C7C2B6", rot=(0, 0.06, 0.10))
    return b


def build_torch_sconce():
    """Wall-mounted wrought-iron torch bracket with glowing orange flame (ref-tutorial-island.png)."""
    b = WorldMeshBuilder("torch_sconce", default_mat="iron")
    iron, i_hi, i_lo = "#3A3F4A", "#687082", "#1B1E24"
    # Backplate + curved wall iron bracket + ring collar
    b.add_box((0.0, 0.0, 0.28), (0.14, 0.04, 0.42), col=iron, col_hi=i_hi, col_lo=i_lo, bevel=0.01)
    b.add_tube([(0.0, 0.0, 0.24), (0.0, -0.18, 0.26), (0.0, -0.24, 0.34)], [0.026, 0.024, 0.024], sides=6, col=iron, col_hi=i_hi, col_lo=i_lo)
    # Angled wooden torch shaft + iron brazier cup + radiant emissive orange-gold flame!
    b.add_tube([(0.0, -0.18, 0.14), (0.0, -0.28, 0.56)], [0.036, 0.054], sides=8, col="#6E4A2A", col_hi="#94683E", col_lo="#422A15", mat="wood")
    b.add_lathe([(0.055, 0.52), (0.095, 0.62), (0.078, 0.64)], center=(0.0, -0.29, 0.0), sides=8, col=iron, col_hi=i_hi, col_lo=i_lo)
    b.add_flame((0.0, -0.29, 0.60), 0.088, 0.32, (0.015, -0.02), 0.7, "#FF5810", "#FFF470", sides=6)
    return b


def build_hay_bale():
    """Golden twine-tied rectangular stacked hay bales (frame-lumbridge-04.png)."""
    b = WorldMeshBuilder("hay_bale", default_mat="foliage")
    hay, h_hi, h_lo = "#DFBD4A", "#F7DC72", "#9C7E24"
    twine, tw_hi, tw_lo = "#6E4E2B", "#8F6A3E", "#402C16"

    def one_bale(cx, cy, cz, yaw=0.0):
        b.add_box((cx, cy, cz), (0.94, 0.52, 0.44), col=hay, col_hi=h_hi, col_lo=h_lo, rot=(0, 0, yaw), bevel=0.055, mat="foliage")
        ca, sa = math.cos(yaw), math.sin(yaw)
        for off in (-0.24, 0.24):
            b.add_box((cx + ca * off, cy + sa * off, cz), (0.042, 0.54, 0.46), col=twine, col_hi=tw_hi, col_lo=tw_lo, rot=(0, 0, yaw), mat="wood")

    one_bale(-0.14, -0.24, 0.22, 0.08)
    one_bale(0.14, 0.24, 0.22, -0.10)
    one_bale(0.0, 0.0, 0.64, 0.48)
    return b


def build_flour_sacks():
    """Trio of plump tied burlap flour/grain sacks, one brimming with snowy white flour (frame-lumbridge-04.png)."""
    b = WorldMeshBuilder("flour_sacks", default_mat="wood")
    burlap, b_hi, b_lo = "#C9B68E", "#E8D8B2", "#8C7B5A"
    rope, r_hi, r_lo = "#6E4E2C", "#8F6A3E", "#402C16"
    # Tall plump upright open flour sack brimming with snowy white flour!
    b.add_lathe([(0.24, 0.0), (0.31, 0.18), (0.29, 0.46), (0.21, 0.62), (0.27, 0.72), (0.20, 0.72)], center=(-0.22, -0.10, 0.0), sides=12, col=burlap, col_hi=b_hi, col_lo=b_lo)
    b.add_lathe([(0.21, 0.59), (0.21, 0.64)], center=(-0.22, -0.10, 0.0), sides=12, col=rope, col_hi=r_hi, col_lo=r_lo)
    b.add_boulder((-0.22, -0.10, 0.62), 0.20, 0.20, 0.14, subdiv=2, seed=2801, col_mid="#F5F2EA", col_hi="#FFFFFF", col_lo="#CFCBC0", disp=0.06, flat_bottom=False, mat="wood")
    # Tied leaning sack beside it
    b.add_lathe([(0.22, 0.0), (0.28, 0.18), (0.25, 0.44), (0.11, 0.58), (0.18, 0.70)], center=(0.24, 0.06, 0.0), rot=(0.14, -0.16, 0.4), sides=12, col="#BDA982", col_hi=b_hi, col_lo=b_lo)
    b.add_lathe([(0.125, 0.56), (0.125, 0.60)], center=(0.24, 0.06, 0.0), rot=(0.14, -0.16, 0.4), sides=10, col=rope, col_hi=r_hi, col_lo=r_lo)
    # Plump horizontal grain sack resting in front
    b.add_lathe([(0.10, -0.34), (0.23, -0.20), (0.24, 0.14), (0.18, 0.30), (0.08, 0.36)], center=(0.12, -0.32, 0.21), rot=(0, math.pi * 0.5, 0.35), sides=12, col="#C4B088", col_hi=b_hi, col_lo=b_lo)
    return b


def build_wooden_cart():
    """2-wheeled medieval farm handcart laden with cargo crates & golden hay (frame-lumbridge-04.png)."""
    b = WorldMeshBuilder("wooden_cart", default_mat="wood")
    oak, o_hi, o_lo = "#7E5834", "#A6784A", "#4D331B"
    # Slatted wooden cart bed (1.28m long x 0.90m wide) resting at Z=0.46m
    b.add_box((-0.12, 0.0, 0.46), (1.28, 0.88, 0.08), col="#6E4B2B", col_hi=o_hi, col_lo=o_lo, bevel=0.012)
    # Slatted side walls & tailgate
    for sy in (-0.43, 0.43):
        b.add_box((-0.12, sy, 0.68), (1.30, 0.06, 0.38), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.01)
    for sx in (-0.75, 0.50):
        b.add_box((sx, 0.0, 0.68), (0.06, 0.88, 0.38), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.01)
    # Twin forward wooden pulling shafts (+X) + wooden prop legs
    for sy in (-0.34, 0.34):
        b.add_tube([(0.48, sy, 0.45), (1.32, sy * 0.85, 0.40)], [0.044, 0.038], sides=7, col="#6B4828", col_hi=o_hi, col_lo=o_lo)
        b.add_box((0.46, sy, 0.22), (0.06, 0.06, 0.44), col="#5C3D20", col_hi=o_hi, col_lo=o_lo)
    # Twin tall 8-spoked wooden wheels with gleaming iron tire rims!
    wx, wz, wr = -0.14, 0.44, 0.44
    b.add_tube([(wx, -0.58, wz), (wx, 0.58, wz)], [0.055, 0.055], sides=8, col="#52361D", col_hi=o_hi, col_lo=o_lo)
    for sy in (-0.54, 0.54):
        n_r = 14
        rpts = [(wx + math.cos(2 * math.pi * i / n_r) * wr, sy, wz + math.sin(2 * math.pi * i / n_r) * wr) for i in range(n_r + 1)]
        b.add_tube(rpts, [0.042] * len(rpts), sides=6, col="#75502E", col_hi=o_hi, col_lo=o_lo, cap_start=False, cap_end=False)
        ipts = [(wx + math.cos(2 * math.pi * i / n_r) * (wr + 0.02), sy, wz + math.sin(2 * math.pi * i / n_r) * (wr + 0.02)) for i in range(n_r + 1)]
        b.add_tube(ipts, [0.020] * len(ipts), sides=5, col="#424750", col_hi="#6E7685", col_lo="#202328", cap_start=False, cap_end=False, mat="iron")
        for k in range(8):
            a = k * (math.pi * 0.25)
            b.add_tube([(wx, sy, wz), (wx + math.cos(a) * wr, sy, wz + math.sin(a) * wr)], [0.024, 0.020], sides=5, col=oak, col_hi=o_hi, col_lo=o_lo)
    # Cargo load inside cart: wooden crate + golden hay bale + flour sack!
    b.add_box((-0.38, -0.12, 0.74), (0.48, 0.48, 0.48), col="#8A623A", col_hi="#B08250", col_lo="#573B20", rot=(0, 0, 0.12), bevel=0.02)
    b.add_box((0.14, 0.08, 0.72), (0.56, 0.52, 0.42), col="#DFBD4A", col_hi="#F7DC72", col_lo="#9C7E24", rot=(0, 0, -0.08), bevel=0.04, mat="foliage")
    return b


def build_well():
    """Carved stone village well with timber A-frame shingled roof, windlass roller & hanging oak bucket (ref-edgeville.png)."""
    b = WorldMeshBuilder("well", default_mat="stone")
    stone, s_hi, s_lo = "#87857E", "#A8A69E", "#595752"
    wood, w_hi, w_lo = "#73502E", "#996E42", "#472F19"
    # Circular beveled fieldstone well curb (hollow interior showing deep sparkling water!)
    b.add_lathe([(0.80, 0.0), (0.76, 0.14), (0.72, 0.74), (0.78, 0.84), (0.56, 0.84), (0.54, 0.30)], sides=14, col=stone, col_hi=s_hi, col_lo=s_lo)
    b.add_lathe([(0.56, 0.44), (0.56, 0.48)], sides=14, col="#2A6EA8", col_hi="#5CB4F0", col_lo="#163F66", mat="polished")
    # Twin sturdy oak posts rising to roof eaves
    for sx in (-0.64, 0.64):
        b.add_box((sx, 0.0, 1.38), (0.13, 0.13, 1.30), col=wood, col_hi=w_hi, col_lo=w_lo, bevel=0.015, mat="wood")
    # Steep shingled wooden gable canopy roof!
    b.add_box((0.0, -0.44, 2.16), (1.72, 1.08, 0.12), col="#7D4934", col_hi="#A66449", col_lo="#4F2B1E", rot=(0.56, 0, 0), bevel=0.018, mat="stone")
    b.add_box((0.0, 0.44, 2.16), (1.72, 1.08, 0.12), col="#7D4934", col_hi="#A66449", col_lo="#4F2B1E", rot=(-0.56, 0, 0), bevel=0.018, mat="stone")
    b.add_box((0.0, 0.0, 2.48), (1.78, 0.18, 0.14), col="#5E3826", col_hi="#804E36", col_lo="#3B2116", bevel=0.02, mat="wood")
    # Windlass axle roller + iron crank handle + rope + hanging wooden bucket!
    b.add_tube([(-0.68, 0.0, 1.56), (0.68, 0.0, 1.56)], [0.068, 0.068], sides=10, col="#876038", col_hi="#AD7E4E", col_lo="#54381E", mat="wood")
    b.add_tube([(0.68, 0.0, 1.56), (0.86, 0.0, 1.56), (0.86, 0.0, 1.36), (0.98, 0.0, 1.36)], [0.024]*4, sides=6, col="#424750", col_hi="#6E7685", col_lo="#202328", mat="iron")
    b.add_tube([(0.0, 0.0, 1.54), (0.0, 0.0, 1.08)], [0.020, 0.020], sides=5, col="#C9B486", col_hi="#E8D6A8", col_lo="#8C7B56", mat="wood")
    b.add_lathe([(0.14, 0.84), (0.18, 1.12), (0.15, 1.12)], sides=10, col="#7A522C", col_hi="#A17242", col_lo="#4A3018", mat="wood")
    return b


def build_hedge():
    """Sculpted lush multi-tufted trimmed garden topiary hedge for Falador Park, Draynor Manor & GE (1.12m x 0.90m x 1.12m)."""
    b = WorldMeshBuilder("hedge", default_mat="foliage")
    c_mid, c_hi, c_lo = "#3B7D28", "#62B542", "#1F4A14"
    # Softly beveled trimmed core hedge block wrapped in lush overlapping rounded leafy clusters!
    b.add_box((0.0, 0.0, 0.52), (0.98, 0.78, 1.00), col=c_mid, col_hi=c_hi, col_lo=c_lo, bevel=0.16, mat="foliage")
    rng = random.Random(2901)
    for ox in (-0.34, 0.0, 0.34):
        for oy in (-0.24, 0.24):
            b.add_foliage_lobe((ox, oy, 0.90), 0.32, 0.28, 0.24, subdiv=2, seed=2910 + int((ox + 2) * 19 + (oy + 1) * 13),
                               col_mid="#448C2E" if rng.random() > 0.4 else c_mid, col_hi="#6EC44C", col_lo=c_lo, disp=0.12)
            b.add_foliage_lobe((ox, oy * 1.18, 0.44), 0.30, 0.24, 0.30, subdiv=1, seed=2950 + int((ox + 2) * 17 + (oy + 1) * 11),
                               col_mid=c_mid, col_hi=c_hi, col_lo=c_lo, disp=0.12)
    return b


def build_flowerbed_ring():
    """Circular Falador Park white-limestone-rimmed colorful flower planter (ref-falador-park.png)."""
    b = WorldMeshBuilder("flowerbed_ring", default_mat="stone")
    # Ring of 12 gleaming beveled pale-white Falador limestone curb bricks (dia 1.85m)
    for k in range(12):
        a = k * (math.pi / 6.0)
        b.add_box((math.cos(a) * 0.84, math.sin(a) * 0.84, 0.14), (0.24, 0.42, 0.28),
                  col="#E2DFD4" if k % 2 == 0 else "#D6D2C6", col_hi="#FAF8F0", col_lo="#A8A498", rot=(0, 0, a), bevel=0.025, mat="stone")
    # Rich mounded dark garden loam soil inside planter
    b.add_lathe([(0.76, 0.04), (0.72, 0.20), (0.36, 0.28), (0.02, 0.30)], sides=12, col="#5C442B", col_hi="#7A5B3C", col_lo="#382818", mat="stone")
    # Bursting bouquet of colorful Falador Park blooms (blue, crimson, gold, orange, lavender)!
    bloom_cols = [("#3678E6", "#70ACFF", "#1A428C"), ("#DE3030", "#FF6666", "#871414"),
                  ("#F5D428", "#FFF478", "#AD8E0E"), ("#EB781E", "#FFAD58", "#94420A"), ("#B84CE0", "#E08AFF", "#6E228C")]
    for i in range(10):
        ang = i * 2.39996
        rad = 0.12 + 0.48 * math.sqrt(i / 10.0)
        fx, fy = math.cos(ang) * rad, math.sin(ang) * rad
        fh = 0.44 + 0.12 * (i % 3)
        b.add_tube([(fx, fy, 0.20), (fx * 1.06, fy * 1.06, fh)], [0.024, 0.016], sides=5, col="#40802A", col_hi="#64AD44", col_lo="#224A14", mat="foliage")
        b.add_frond((fx, fy, 0.26), yaw=ang, length=0.22, max_width=0.065, rise=0.08, droop=0.06, segs=3, thickness=0.014, col_mid="#4B8E30", col_hi="#6EB548", col_lo="#29521A")
        cm, ch, cl = bloom_cols[i % len(bloom_cols)]
        b.add_boulder((fx * 1.06, fy * 1.06, fh + 0.04), 0.10, 0.10, 0.075, subdiv=1, seed=3000 + i, col_mid=cm, col_hi=ch, col_lo=cl, disp=0.14, flat_bottom=False, mat="foliage")
    return b


def build_rock_boulder():
    """Smooth-sculpted mossy natural Gielinor landscape boulder (frame-goblins-02.png)."""
    b = WorldMeshBuilder("rock_boulder", default_mat="stone")
    b.add_boulder((0.0, 0.0, 0.0), 0.68, 0.58, 0.64, subdiv=2, seed=3101, col_mid="#7A7872", col_hi="#9C9A93", col_lo="#4D4C47", disp=0.16)
    b.add_boulder((0.42, -0.26, 0.0), 0.34, 0.30, 0.36, subdiv=2, seed=3102, col_mid="#6E6C66", col_hi="#8C8A83", col_lo="#45443F", disp=0.15)
    b.add_boulder((-0.44, 0.24, 0.0), 0.28, 0.26, 0.26, subdiv=1, seed=3103, col_mid="#73716B", col_hi="#92908A", col_lo="#4A4843", disp=0.15)
    # Soft sunlit green moss patches clinging to upper stone shoulders
    b.add_foliage_lobe((-0.14, 0.14, 0.72), 0.30, 0.24, 0.10, subdiv=2, seed=3110, col_mid="#4E8232", col_hi="#72B04C", col_lo="#2E521C", disp=0.12)
    b.add_foliage_lobe((0.26, -0.14, 0.44), 0.22, 0.18, 0.08, subdiv=1, seed=3111, col_mid="#487A2E", col_hi="#6AA646", col_lo="#2A4C19", disp=0.12)
    return b


def build_cannon():
    """Iconic Lumbridge Castle / Falador cast-iron medieval cannon on spoked oak carriage + cannonball stack (ref-lumbridge-castle.png)."""
    b = WorldMeshBuilder("cannon", default_mat="iron")
    iron, i_hi, i_lo = "#3E434D", "#6C7485", "#1C1F24"
    oak, o_hi, o_lo = "#6E4B2B", "#946A40", "#422C17"
    # Heavy stepped oak naval/rampart carriage cheeks
    for sy in (-0.26, 0.26):
        b.add_box((-0.12, sy, 0.44), (1.06, 0.12, 0.34), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.015, mat="wood")
    b.add_box((-0.10, 0.0, 0.30), (0.98, 0.56, 0.12), col="#5E3E22", col_hi=o_hi, col_lo=o_lo, bevel=0.012, mat="wood")
    # 4 sturdy spoked oak carriage wheels with iron tires!
    for wx, wr in ((-0.44, 0.24), (0.28, 0.30)):
        b.add_tube([(wx, -0.44, wr), (wx, 0.44, wr)], [0.048, 0.048], sides=8, col="#52361D", col_hi=o_hi, col_lo=o_lo, mat="wood")
        for sy in (-0.39, 0.39):
            b.add_lathe([(wr, -0.045), (wr, 0.045)], center=(wx, sy, wr), rot=(math.pi * 0.5, 0, 0), sides=12, col=oak, col_hi=o_hi, col_lo=o_lo, mat="wood")
            b.add_lathe([(wr + 0.02, -0.03), (wr + 0.02, 0.03)], center=(wx, sy, wr), rot=(math.pi * 0.5, 0, 0), sides=12, col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron")
            b.add_lathe([(0.09, -0.06), (0.09, 0.06)], center=(wx, sy, wr), rot=(math.pi * 0.5, 0, 0), sides=8, col="#D9A836", col_hi="#F7D86B", col_lo="#8F6A18", mat="gold")
    # Gleaming smooth-lathed tapered cast-iron cannon barrel (tilted up 10 deg toward +X!) with reinforcing rings & cascabel knob!
    b.add_lathe(
        [(0.06, -0.78), (0.11, -0.70), (0.07, -0.62), (0.23, -0.58), (0.21, -0.15), (0.23, -0.12),
         (0.18, -0.08), (0.15, 0.48), (0.19, 0.56), (0.16, 0.62), (0.11, 0.62), (0.10, 0.46)],
        center=(0.08, 0.0, 0.68), rot=(0, math.radians(80.0), 0), sides=16, col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron"
    )
    # Neat pyramid stack of black iron cannonballs next to carriage!
    for cx, cy, cz in ((-0.52, -0.52, 0.09), (-0.34, -0.52, 0.09), (-0.43, -0.36, 0.09), (-0.43, -0.47, 0.23)):
        b.add_boulder((cx, cy, cz), 0.09, 0.09, 0.09, subdiv=2, seed=3200, col_mid="#2B2E34", col_hi="#545A66", col_lo="#121418", disp=0.02, flat_bottom=False, mat="iron")
    return b


def build_statue_knight():
    """Sculpted weathered limestone/marble Knight Statue on stepped stone pedestal w/ rich shading contrast (2.35m tall)."""
    b = WorldMeshBuilder("statue_knight", default_mat="stone")
    # Toned-down carved medieval limestone with deep sculptural shadow contrast (never clips to flat white under HDOS ACES!)
    stone, s_hi, s_lo = "#9E9D97", "#C2C0B8", "#585854"
    plinth, p_hi, p_lo = "#7D7D78", "#9D9C96", "#444542"
    cloak, c_hi, c_lo = "#878680", "#ABA9A1", "#4A4A46"
    gold, g_hi, g_lo = "#D4A22E", "#F5D464", "#825E12"
    # Stepped weathered stone plinth (0.0 -> 0.72m) w/ recessed bronze inscription plaque on front (-Y -> +Z)
    b.add_box((0.0, 0.0, 0.10), (0.94, 0.94, 0.20), col=plinth, col_hi=p_hi, col_lo=p_lo, bevel=0.025, mat="stone")
    b.add_box((0.0, 0.0, 0.42), (0.72, 0.72, 0.48), col="#8A8A85", col_hi="#AEAEA8", col_lo=p_lo, taper_x=0.92, taper_y=0.92, bevel=0.025, mat="stone")
    b.add_box((0.0, -0.36, 0.42), (0.44, 0.04, 0.24), col="#6E5230", col_hi="#9E7848", col_lo="#3B2914", bevel=0.008, mat="iron")
    b.add_box((0.0, 0.0, 0.70), (0.82, 0.82, 0.10), col=stone, col_hi=s_hi, col_lo=s_lo, bevel=0.02, mat="stone")
    # Heroic sculpted limestone armored knight standing tall (0.74 -> 2.35m)!
    for sx in (-0.13, 0.13):
        b.add_tube([(sx, 0.0, 0.74), (sx, 0.0, 1.44)], [0.11, 0.125], sides=8, col=stone, col_hi=s_hi, col_lo=s_lo)
    # Sculpted armored cuirass torso + waist belt + broad pauldrons + draped stone cloak
    b.add_box((0.0, 0.0, 1.66), (0.48, 0.26, 0.50), col=stone, col_hi=s_hi, col_lo=s_lo, taper_x=1.18, bevel=0.04)
    b.add_box((0.0, 0.0, 1.42), (0.46, 0.28, 0.08), col=plinth, col_hi=p_hi, col_lo=p_lo, bevel=0.015)
    for sx in (-0.30, 0.30):
        b.add_boulder((sx, 0.0, 1.84), 0.14, 0.13, 0.13, subdiv=2, seed=3301, col_mid=stone, col_hi=s_hi, col_lo=s_lo, disp=0.03, flat_bottom=False)
    b.add_box((0.0, 0.18, 1.38), (0.46, 0.08, 0.92), col=cloak, col_hi=c_hi, col_lo=c_lo, rot=(0.14, 0, 0), taper_x=0.80, bevel=0.02)
    # Crested limestone great-helm head w/ dark carved visor slit!
    b.add_lathe([(0.12, 1.94), (0.15, 2.08), (0.13, 2.22), (0.04, 2.28)], sides=10, col=stone, col_hi=s_hi, col_lo=s_lo)
    b.add_box((0.0, -0.14, 2.10), (0.14, 0.04, 0.035), col="#23252A", col_hi="#383B42", col_lo="#101215", mat="iron")
    b.add_box((0.0, 0.04, 2.24), (0.06, 0.24, 0.16), col="#B2B0A8", col_hi=s_hi, col_lo=s_lo, bevel=0.015)
    # Left arm bearing sculpted kite shield w/ gilded emblem + right arm holding tall upright greatsword!
    b.add_tube([(-0.30, 0.0, 1.80), (-0.34, -0.14, 1.48)], [0.085, 0.075], sides=8, col=stone, col_hi=s_hi, col_lo=s_lo)
    b.add_box((-0.34, -0.22, 1.36), (0.34, 0.08, 0.56), col="#AAA8A0", col_hi=s_hi, col_lo=s_lo, taper_x=1.25, rot=(0, 0, 0.22), bevel=0.02)
    b.add_box((-0.35, -0.265, 1.38), (0.07, 0.03, 0.34), col=gold, col_hi=g_hi, col_lo=g_lo, rot=(0, 0, 0.22), mat="gold")
    b.add_box((-0.35, -0.265, 1.42), (0.20, 0.03, 0.07), col=gold, col_hi=g_hi, col_lo=g_lo, rot=(0, 0, 0.22), mat="gold")
    b.add_tube([(0.30, 0.0, 1.80), (0.28, -0.16, 1.50)], [0.085, 0.075], sides=8, col=stone, col_hi=s_hi, col_lo=s_lo)
    # Tall carved greatsword planted vertically beside knight's right boot w/ gilded hilt!
    b.add_box((0.28, -0.22, 1.24), (0.09, 0.045, 0.98), col="#AEACA4", col_hi="#D2D0C8", col_lo="#62625E", bevel=0.01)
    b.add_box((0.28, -0.22, 1.58), (0.28, 0.06, 0.06), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    b.add_boulder((0.28, -0.22, 1.76), 0.045, 0.045, 0.045, subdiv=1, seed=3302, col_mid=gold, col_hi=g_hi, col_lo=g_lo, disp=0.0, flat_bottom=False, mat="gold")
    return b


def build_wood_trough():
    """Medieval oak farm water/feed trough for Lumbridge Cows & Sheep (1.65m x 0.68m x 0.56m)."""
    b = WorldMeshBuilder("wood_trough", default_mat="wood")
    oak, o_hi, o_lo = "#785330", "#9E7244", "#4A311A"
    # Slanted trapezoidal oak trough walls (hollow interior filled with clear water!)
    b.add_box((0.0, 0.0, 0.20), (1.52, 0.44, 0.07), col="#5E3E22", col_hi=o_hi, col_lo=o_lo)
    for sy, tilt in ((-0.26, -0.24), (0.26, 0.24)):
        b.add_box((0.0, sy, 0.38), (1.62, 0.07, 0.36), col=oak, col_hi=o_hi, col_lo=o_lo, rot=(tilt, 0, 0), bevel=0.012)
    for sx in (-0.78, 0.78):
        b.add_box((sx, 0.0, 0.38), (0.07, 0.62, 0.36), col=oak, col_hi=o_hi, col_lo=o_lo, taper_y=1.18, bevel=0.012)
    # X-crossed oak support legs + iron corner straps
    for sx in (-0.54, 0.54):
        b.add_box((sx, 0.0, 0.20), (0.08, 0.66, 0.08), col="#593B20", col_hi=o_hi, col_lo=o_lo, rot=(0.68, 0, 0))
        b.add_box((sx, 0.0, 0.20), (0.08, 0.66, 0.08), col="#593B20", col_hi=o_hi, col_lo=o_lo, rot=(-0.68, 0, 0))
        b.add_box((sx, 0.0, 0.42), (0.05, 0.64, 0.05), col="#424750", col_hi="#6E7685", col_lo="#202328", mat="iron")
    # Sparkling blue drinking water surface inside trough!
    b.add_box((0.0, 0.0, 0.44), (1.48, 0.50, 0.05), col="#3684C4", col_hi="#78CCF5", col_lo="#1D507D", mat="polished")
    return b


# ===========================================================================
# COMPLETE REGISTRY OF ALL 91 HDOS WORLD ASSETS (67 Upgraded + 24 New!)
# ===========================================================================
ASSET_REGISTRY = [
    # Nature & Resources (27)
    ("tree_regular", "nature", "ground_center", build_tree_regular),
    ("tree_oak", "nature", "ground_center", build_tree_oak),
    ("tree_willow", "nature", "ground_center", build_tree_willow),
    ("tree_yew", "nature", "ground_center", build_tree_yew),
    ("tree_dead", "nature", "ground_center", build_tree_dead),
    ("tree_palm", "nature", "ground_center", build_tree_palm),
    ("tree_banana", "nature", "ground_center", build_tree_banana),
    ("tree_stump", "nature", "ground_center", build_tree_stump),
    ("rock_empty", "mining", "ground_center", lambda: build_rock("rock_empty")),
    ("rock_clay", "mining", "ground_center", lambda: build_rock("rock_clay")),
    ("rock_copper", "mining", "ground_center", lambda: build_rock("rock_copper")),
    ("rock_tin", "mining", "ground_center", lambda: build_rock("rock_tin")),
    ("rock_iron", "mining", "ground_center", lambda: build_rock("rock_iron")),
    ("rock_coal", "mining", "ground_center", lambda: build_rock("rock_coal")),
    ("rock_silver", "mining", "ground_center", lambda: build_rock("rock_silver")),
    ("rock_gold", "mining", "ground_center", lambda: build_rock("rock_gold")),
    ("rock_mithril", "mining", "ground_center", lambda: build_rock("rock_mithril")),
    ("rock_adamant", "mining", "ground_center", lambda: build_rock("rock_adamant")),
    ("rock_runite", "mining", "ground_center", lambda: build_rock("rock_runite")),
    ("rock_rune_essence", "mining", "ground_center", lambda: build_rock("rock_rune_essence")),
    ("rock_boulder", "nature", "ground_center", build_rock_boulder),
    ("bush", "nature", "ground_center", build_bush),
    ("hedge", "nature", "ground_center", build_hedge),
    ("flowerbed_ring", "nature", "ground_center", build_flowerbed_ring),
    ("wheat", "nature", "ground_center", build_wheat),
    ("reeds", "nature", "ground_center", build_reeds),
    ("flowers", "nature", "ground_center", build_flowers),
    ("mushroom", "nature", "ground_center", build_mushroom),
    ("cactus", "nature", "ground_center", build_cactus),
    ("log_balance", "agility", "ground_center_x_aligned", build_log_balance),

    # Multi-Plane Architecture, Doors & Barriers (11)
    ("spiral_stairs", "architecture", "ground_center_2.80m_rise", build_spiral_stairs),
    ("ladder", "architecture", "ground_center_2.80m_rise", build_ladder),
    ("trapdoor_closed", "architecture", "ground_center", build_trapdoor_closed),
    ("trapdoor_open", "architecture", "ground_center", build_trapdoor_open),
    ("door_wood", "door", "hinge_origin_extends_posX_0.14m_thick", build_door_wood),
    ("gate_wood", "door", "hinge_origin_extends_posX", build_gate_wood),
    ("gate_iron", "door", "hinge_origin_extends_posX", build_gate_iron),
    ("portcullis", "architecture", "ground_center", build_portcullis),
    ("pillar_stone", "architecture", "ground_center_2.80m_height", build_pillar_stone),
    ("fence_wood", "architecture", "ground_center_x_aligned", build_fence_wood),
    ("wilderness_ditch", "architecture", "ground_center_x_aligned", build_wilderness_ditch),

    # Landmarks & Structures (16)
    ("castle_fountain", "landmark", "ground_center", build_castle_fountain),
    ("windmill_sails", "landmark", "axle_origin_center_rotZ", build_windmill_sails),
    ("ge_pillar", "landmark", "ground_center", build_ge_pillar),
    ("ge_booth", "landmark", "ground_center", build_ge_booth),
    ("air_altar", "landmark", "ground_center", build_air_altar),
    ("mysterious_ruins", "landmark", "ground_center", build_mysterious_ruins),
    ("stained_window", "architecture", "ground_center", build_stained_window),
    ("rowboat", "landmark", "ground_center", build_rowboat),
    ("sailing_ship", "landmark", "waterline_center_x_aligned", build_sailing_ship),
    ("goblin_hut", "landmark", "ground_center_front_posZ", build_goblin_hut),
    ("toll_gate", "landmark", "ground_center_2tile_span", build_toll_gate),
    ("well", "landmark", "ground_center", build_well),
    ("cannon", "landmark", "ground_center_aim_posX", build_cannon),
    ("statue_knight", "landmark", "ground_center_front_posZ", build_statue_knight),
    ("banner_wall", "architecture", "wall_mount_origin", build_banner_wall),
    ("castle_tower_flag", "landmark", "ground_center", build_castle_tower_flag),

    # Interactive Stations, Interiors & Village Life Props (34)
    ("furnace", "station", "ground_center_front_posZ", build_furnace),
    ("anvil", "station", "ground_center", build_anvil),
    ("cooking_range", "station", "ground_center_front_posZ", build_cooking_range),
    ("spinning_wheel", "station", "ground_center", build_spinning_wheel),
    ("bank_booth", "station", "ground_center_front_posZ", build_bank_booth),
    ("bank_chest", "station", "ground_center_front_posZ", build_bank_chest),
    ("church_altar", "station", "ground_center_front_posZ", build_church_altar),
    ("market_stall_bakery", "station", "ground_center_front_posZ", build_market_stall_bakery),
    ("market_stall_silk", "station", "ground_center_front_posZ", build_market_stall_silk),
    ("market_stall_tea", "station", "ground_center_front_posZ", build_market_stall_tea),
    ("campfire", "station", "ground_center", build_campfire),
    ("fireplace", "interior", "ground_center_front_posZ", build_fireplace),
    ("bookcase", "interior", "ground_center_front_posZ", build_bookcase),
    ("chair", "interior", "ground_center_front_posZ", build_chair),
    ("throne", "interior", "ground_center_front_posZ", build_throne),
    ("pew", "interior", "ground_center_front_posZ", build_pew),
    ("potted_plant", "interior", "ground_center", build_potted_plant),
    ("torch_sconce", "interior", "wall_mount_origin", build_torch_sconce),
    ("tombstone", "prop", "ground_center", build_tombstone),
    ("coffin", "prop", "ground_center", build_coffin),
    ("crate", "prop", "ground_center", build_crate),
    ("barrel", "prop", "ground_center", build_barrel),
    ("table", "prop", "ground_center", build_table),
    ("bench", "prop", "ground_center", build_bench),
    ("hay_bale", "prop", "ground_center", build_hay_bale),
    ("flour_sacks", "prop", "ground_center", build_flour_sacks),
    ("wooden_cart", "prop", "ground_center_x_aligned", build_wooden_cart),
    ("wood_trough", "prop", "ground_center_x_aligned", build_wood_trough),
    ("signpost", "prop", "ground_center", build_signpost),
    ("lamp_post", "prop", "ground_center", build_lamp_post),
    ("flour_bin", "station", "ground_center", build_flour_bin),
    ("grain_hopper", "station", "ground_center", build_grain_hopper),
    ("hint_arrow", "fx", "bottom_tip_origin", build_hint_arrow),
    ("fishing_spot", "fx", "water_surface_origin", build_fishing_spot),
]


# ---------------------------------------------------------------------------
# Multi-Primitive GLB Binary Validator & Metadata Extractor
# ---------------------------------------------------------------------------
def inspect_glb(path: str):
    with open(path, "rb") as f:
        magic, version, length = struct.unpack("<4sII", f.read(12))
        assert magic == b"glTF" and version == 2, f"Invalid GLB header in {path}"
        chunk_len, chunk_type = struct.unpack("<I4s", f.read(8))
        assert chunk_type == b"JSON", f"Expected JSON chunk in {path}"
        gltf = json.loads(f.read(chunk_len).decode("utf-8"))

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
        "style": "HDOS_2008_2010_PBR",
        "generator": "tools/blender/build_world_assets.py (Blender 4.5.9 LTS, 38-deg AutoSmooth + Multi-Slot PBR)",
        "coordinateSystem": "glTF_Y_UP (1 unit = 1.0m = 1 OSRS tile; 1 plane = 2.80m)",
        "materialPipeline": "HDOS Smooth PBR Vertex-Color (BYTE_COLOR CORNER color_srgb, Roughness 0.24-0.88, Metallic 0.0-0.84, hue-accurate Emission)",
        "count": 0,
        "models": {},
    }

    total_tris = 0
    total_bytes = 0

    for name, category, pivot, builder_fn in ASSET_REGISTRY:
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
            "path": f"/assets/models/world/{name}.glb",
            "category": category,
            "pivot": pivot,
            **stats,
        }
        print(
            f"[OK] {name:22s} | tris={stats['triangles']:4d} | prims={stats['primitives']} | size={stats['size']} | {stats['bytes']:6d} B"
        )

    manifest["count"] = len(manifest["models"])
    manifest["totalTriangles"] = total_tris
    manifest["totalBytes"] = total_bytes

    manifest_path = os.path.join(OUT_DIR, "manifest.json")
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
    print(f"\nSUCCESS: Exported {manifest['count']} HDOS world .glb models ({total_tris} total tris, {total_bytes / 1024:.1f} KB) -> {manifest_path}")


if __name__ == "__main__":
    main()
