#!/usr/bin/env python3
"""
Gielinor 2007 — Wave 1 Authentic OSRS F2P Structures, Interiors, Quests & Ambient Pack (47 HDOS PBR Models)
===========================================================================================================
Run with:
  blender --background --python tools/blender/pack_f2p_structures.py

Outputs 47 standalone validated HDOS .glb models into public/assets/models/world/
and writes public/assets/models/world/manifest_f2p.json.
"""

import bpy
import bmesh
from mathutils import Vector, Matrix, Euler
import math
import os
import json
import struct

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_DIR = os.path.join(PROJECT_ROOT, "public", "assets", "models", "world")
SUN_DIR = Vector((-0.46, 0.40, 0.79)).normalized()


def hex_rgb(h: str):
    h = h.lstrip("#")
    return (int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0)


def clamp01(x: float) -> float:
    return 0.0 if x < 0.0 else (1.0 if x > 1.0 else x)


def scale_rgb(rgb, f: float):
    return (clamp01(rgb[0] * f), clamp01(rgb[1] * f), clamp01(rgb[2] * f))


def lerp_rgb(a, b, t: float):
    t = clamp01(t)
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)


def det_hash(x: float, y: float, z: float, seed: int = 0) -> float:
    v = math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + seed * 19.19) * 43758.5453
    return (v - math.floor(v)) * 2.0 - 1.0


# Multi-slot HDOS PBR palette (strictly hue-safe linear emissives — NEVER solid white washout!)
HDOS_MAT_SPECS = {
    "wood":        ("HDOS_Wood",         0.80, 0.00, 0.35, None,               0.0),
    "stone":       ("HDOS_Stone",        0.86, 0.00, 0.30, None,               0.0),
    "foliage":     ("HDOS_Foliage",      0.88, 0.00, 0.18, None,               0.0),
    "iron":        ("HDOS_Metal_Iron",   0.30, 0.76, 0.55, None,               0.0),
    "gold":        ("HDOS_Metal_Gold",   0.24, 0.84, 0.60, None,               0.0),
    "bronze":      ("HDOS_Metal_Bronze", 0.28, 0.80, 0.58, None,               0.0),
    "polished":    ("HDOS_Polished",     0.28, 0.06, 0.62, None,               0.0),
    "crystal":     ("HDOS_Crystal",      0.14, 0.10, 0.85, None,               0.0),
    "emit_fire":   ("HDOS_Emit_Fire",    0.40, 0.00, 0.20, (1.00, 0.28, 0.02), 1.50),
    "emit_red":    ("HDOS_Emit_Red",     0.38, 0.00, 0.25, (1.00, 0.08, 0.06), 1.40),
    "emit_gold":   ("HDOS_Emit_Gold",    0.36, 0.00, 0.25, (1.00, 0.72, 0.08), 1.35),
    "emit_cyan":   ("HDOS_Emit_Cyan",    0.32, 0.00, 0.30, (0.16, 0.78, 1.00), 1.40),
    "emit_green":  ("HDOS_Emit_Green",   0.32, 0.00, 0.30, (0.18, 0.94, 0.34), 1.45),
    "emit_purple": ("HDOS_Emit_Purple",  0.30, 0.00, 0.35, (0.68, 0.22, 1.00), 1.45),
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


class PartSpec:
    __slots__ = ("bm", "col_mid", "col_hi", "col_lo", "mat_key", "smooth", "jitter", "ao_z", "unlit")

    def __init__(self, bm, col_mid, col_hi=None, col_lo=None, mat_key="stone", smooth=True, jitter=0.028, ao_z=0.14, unlit=False):
        self.bm = bm
        self.col_mid = col_mid if isinstance(col_mid, tuple) else hex_rgb(col_mid)
        self.col_hi = (col_hi if isinstance(col_hi, tuple) else hex_rgb(col_hi)) if col_hi is not None else scale_rgb(self.col_mid, 1.18)
        self.col_lo = (col_lo if isinstance(col_lo, tuple) else hex_rgb(col_lo)) if col_lo is not None else scale_rgb(self.col_mid, 0.70)
        self.mat_key = mat_key
        self.smooth = smooth
        self.jitter = jitter
        self.ao_z = ao_z
        self.unlit = unlit


class F2PBuilder:
    def __init__(self, name: str, default_mat: str = "stone", split_angle_deg: float = 38.0):
        self.name = name
        self.default_mat = default_mat
        self.split_angle_deg = split_angle_deg
        self.parts: list[PartSpec] = []

    def _finish_bm(self, bm, col_mid, col_hi=None, col_lo=None, mat=None, smooth=True, jitter=0.026, ao_z=0.14, unlit=False):
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        self.parts.append(PartSpec(bm, col_mid, col_hi, col_lo, mat or self.default_mat, smooth, jitter, ao_z, unlit))
        return bm

    def box(self, center=(0, 0, 0), size=(1, 1, 1), col="#8A8882", col_hi=None, col_lo=None, rot=(0, 0, 0), bevel=0.0, taper_x=1.0, taper_y=1.0, mat=None, smooth=True, jitter=0.024, ao_z=0.12, unlit=False):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        sx, sy, sz = size
        for v in bm.verts:
            tf = 1.0 if v.co.z > 0 else 0.0
            v.co.x *= sx * (taper_x if tf else 1.0)
            v.co.y *= sy * (taper_y if tf else 1.0)
            v.co.z *= sz
        if bevel > 0.0:
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=1, affect="EDGES", clamp_overlap=True)
        mat4 = Matrix.Translation(Vector(center)) @ Euler(rot, "XYZ").to_matrix().to_4x4()
        bmesh.ops.transform(bm, matrix=mat4, verts=bm.verts)
        return self._finish_bm(bm, col, col_hi, col_lo, mat=mat, smooth=smooth, jitter=jitter, ao_z=ao_z, unlit=unlit)

    def lathe(self, profile_rz, center=(0, 0, 0), sides=12, col="#8A8882", col_hi=None, col_lo=None, rot=(0, 0, 0), cap_bottom=True, cap_top=True, mat=None, smooth=True, jitter=0.024, ao_z=0.14, phase=0.0, unlit=False, rib_amp=0.0, rib_freq=8, scale_xy=(1.0, 1.0)):
        bm = bmesh.new()
        rings = []
        sx, sy = scale_xy
        for r, z in profile_rz:
            ring = []
            for s in range(sides):
                a = (2.0 * math.pi * s) / sides + phase
                rr = r * (1.0 + rib_amp * math.cos(a * rib_freq)) if rib_amp > 0 else r
                ring.append(bm.verts.new((math.cos(a) * rr * sx, math.sin(a) * rr * sy, z)))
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

    def tube(self, points, radii, sides=8, col="#7A5632", col_hi=None, col_lo=None, twist=0.0, cap_start=True, cap_end=True, mat=None, smooth=True, jitter=0.024, ao_z=0.12, unlit=False, scale_uv=(1.0, 1.0)):
        bm = bmesh.new()
        pts = [Vector(p) for p in points]
        rings = []
        prev_u = Vector((1, 0, 0))
        su, sv = scale_uv
        for i in range(len(pts)):
            if i == 0:
                t = (pts[1] - pts[0]).normalized()
            elif i == len(pts) - 1:
                t = (pts[-1] - pts[-2]).normalized()
            else:
                t = (pts[i + 1] - pts[i - 1]).normalized()
            if t.length < 1e-6:
                t = Vector((0, 0, 1))
            ref = prev_u if i > 0 else (Vector((1, 0, 0)) if abs(t.x) < 0.85 else Vector((0, 1, 0)))
            u = t.cross(ref)
            if u.length < 1e-5:
                u = t.cross(Vector((0, 1, 0)) if abs(t.y) < 0.85 else Vector((0, 0, 1)))
            u.normalize()
            v = u.cross(t).normalized()
            prev_u = v
            r = radii[i]
            ang_off = twist * (i / max(1, len(pts) - 1))
            ring = [bm.verts.new(pts[i] + (u * math.cos(2 * math.pi * s / sides + ang_off) * su + v * math.sin(2 * math.pi * s / sides + ang_off) * sv) * r) for s in range(sides)]
            rings.append(ring)
        for i in range(len(rings) - 1):
            r0, r1 = rings[i], rings[i + 1]
            for s in range(sides):
                sn = (s + 1) % sides
                bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
        if cap_start and radii[0] > 1e-4:
            bm.faces.new(list(reversed(rings[0])))
        if cap_end and radii[-1] > 1e-4:
            bm.faces.new(rings[-1])
        return self._finish_bm(bm, col, col_hi, col_lo, mat=mat, smooth=smooth, jitter=jitter, ao_z=ao_z, unlit=unlit)

    def sphere(self, center=(0, 0, 0), rx=0.5, ry=0.5, rz=0.5, subdiv=2, seed=1, col="#8A8882", col_hi=None, col_lo=None, disp=0.0, flat_bottom=False, mat=None, smooth=True, unlit=False, ao_z=0.12):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
        cx, cy, cz = center
        for v in bm.verts:
            s = 1.0 + disp * det_hash(v.co.x * 2.9, v.co.y * 2.5, v.co.z * 3.1, seed) if disp > 0 else 1.0
            x, y, z = v.co.x * rx * s, v.co.y * ry * s, v.co.z * rz * s
            if flat_bottom and z < -rz * 0.25:
                z = -rz * 0.28 + (z + rz * 0.25) * 0.12
            v.co = Vector((cx + x, cy + y, cz + z))
        if flat_bottom:
            min_z = min(v.co.z for v in bm.verts)
            for v in bm.verts:
                v.co.z += (cz - min_z)
        return self._finish_bm(bm, col, col_hi, col_lo, mat=mat, smooth=smooth, jitter=0.028, ao_z=ao_z, unlit=unlit)

    def crystal(self, base=(0, 0, 0), radius=0.22, height=0.95, sides=6, rot=(0, 0, 0), col="#9A5AF5", col_hi="#E8CCFF", col_lo="#4A1A8C", mat="emit_purple", unlit=False):
        bm = bmesh.new()
        rings = []
        for r, z in [(radius * 1.05, 0.0), (radius * 0.92, height * 0.45), (radius * 0.72, height * 0.78)]:
            rings.append([bm.verts.new((math.cos(2 * math.pi * s / sides) * r, math.sin(2 * math.pi * s / sides) * r, z)) for s in range(sides)])
        for i in range(len(rings) - 1):
            r0, r1 = rings[i], rings[i + 1]
            for s in range(sides):
                sn = (s + 1) % sides
                bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
        bm.faces.new(list(reversed(rings[0])))
        tip = bm.verts.new((0.0, 0.0, height))
        for s in range(sides):
            bm.faces.new((rings[-1][s], rings[-1][(s + 1) % sides], tip))
        mat4 = Matrix.Translation(Vector(base)) @ Euler(rot, "XYZ").to_matrix().to_4x4()
        bmesh.ops.transform(bm, matrix=mat4, verts=bm.verts)
        return self._finish_bm(bm, col, col_hi, col_lo, mat=mat, smooth=False, jitter=0.03, ao_z=0.10, unlit=unlit)

    def build_object(self):
        # Guarantee exact ground grounding (boundsMin.y == 0.0000 in glTF!)
        all_z = [v.co.z for p in self.parts for v in p.bm.verts]
        min_z_raw = min(all_z) if all_z else 0.0
        if abs(min_z_raw) > 1e-6:
            shift = Vector((0.0, 0.0, -min_z_raw))
            for p in self.parts:
                for v in p.bm.verts:
                    v.co += shift

        all_z = [v.co.z for p in self.parts for v in p.bm.verts]
        min_z, max_z = (min(all_z), max(all_z)) if all_z else (0.0, 1.0)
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
            vert_map = {v.index: merged_bm.verts.new(v.co) for v in part.bm.verts}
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
        verts, loops = mesh.vertices, mesh.loops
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
                    c = lerp_rgb(col_mid, col_hi, ndotl * 0.68) if ndotl >= 0.0 else lerp_rgb(col_mid, col_lo, (-ndotl) * 0.80)
                    hz = clamp01((v.co.z - min_z) / span_z)
                    c = scale_rgb(c, 1.0 - ao_z * (1.0 - hz) + (ao_z * 0.38) * hz + f_jit)
                ca.data[li].color_srgb = (clamp01(c[0]), clamp01(c[1]), clamp01(c[2]), 1.0)

        for mk in ordered_mat_keys:
            mesh.materials.append(create_hdos_material(mk))

        obj = bpy.data.objects.new(self.name, mesh)
        mod = obj.modifiers.new("HDOS_AutoSmooth", "EDGE_SPLIT")
        mod.use_edge_angle = True
        mod.split_angle = math.radians(self.split_angle_deg)
        return obj, ordered_mat_keys


# ===========================================================================
# GROUP 1: COFFIN OPEN + 4 AUTHENTIC TOWN HERALDIC BANNERS (5 MODELS)
# ===========================================================================

def build_coffin_open():
    """1. Open stone sarcophagus w/ slid-aside lid revealing dark crimson velvet lining & aged bones."""
    b = F2PBuilder("coffin_open", default_mat="stone")
    stone, s_hi, s_lo = "#707278", "#969AA2", "#3E4046"
    plinth, p_hi, p_lo = "#57595F", "#787C84", "#2E3035"
    # Stepped plinth + hollow rectangular stone coffin walls
    b.box((0.0, 0.0, 0.07), (2.06, 0.96, 0.14), col=plinth, col_hi=p_hi, col_lo=p_lo, bevel=0.02)
    b.box((0.0, 0.0, 0.18), (1.84, 0.72, 0.08), col="#5A141A", col_hi="#802028", col_lo="#2E080C", mat="wood")
    b.box((0.0, -0.34, 0.36), (1.92, 0.12, 0.44), col=stone, col_hi=s_hi, col_lo=s_lo, bevel=0.015)
    b.box((0.0,  0.34, 0.36), (1.92, 0.12, 0.44), col=stone, col_hi=s_hi, col_lo=s_lo, bevel=0.015)
    b.box((-0.90, 0.0, 0.36), (0.12, 0.72, 0.44), col=stone, col_hi=s_hi, col_lo=s_lo, bevel=0.015)
    b.box(( 0.90, 0.0, 0.36), (0.12, 0.72, 0.44), col=stone, col_hi=s_hi, col_lo=s_lo, bevel=0.015)
    # Aged ivory skull & crossed rib bones resting inside!
    b.sphere((-0.56, 0.0, 0.30), 0.14, 0.12, 0.12, subdiv=1, col="#DDD5C2", col_hi="#FAF4E6", col_lo="#948B76")
    for ox in (-0.20, 0.02, 0.24):
        b.tube([(ox, -0.18, 0.25), (ox + 0.06, 0.18, 0.25)], [0.032, 0.032], sides=5, col="#D6CEBA", col_hi="#F5EFE0", col_lo="#8E8572")
    # Slid-askew heavy carved stone coffin lid propped diagonally across back edge!
    b.box((0.12, 0.44, 0.62), (1.86, 0.74, 0.12), col="#7C7E84", col_hi="#A4A8B0", col_lo="#46484E", rot=(0.14, 0.04, 0.26), bevel=0.02)
    b.box((0.04, 0.46, 0.69), (0.64, 0.10, 0.04), col="#9A9CA2", col_hi="#C2C6CE", col_lo="#585A60", rot=(0.14, 0.04, 0.26))
    return b


def _build_town_banner(name: str, cloth_mid, cloth_hi, cloth_lo, trim_col, trim_hi, trim_lo, emblem: str, pole_mat="wood"):
    """Helper for authentic standing OSRS town heraldic standards (ZERO Castle Wars PvP confusion!)."""
    b = F2PBuilder(name, default_mat="stone")
    stone, s_hi, s_lo = "#878A90", "#B0B4BC", "#505358"
    gold, g_hi, g_lo = "#E5B62C", "#FFE47A", "#91680E"
    # Carved octagonal stone pedestal base + iron collar + tall wooden/gilded standard pole
    b.lathe([(0.44, 0.0), (0.38, 0.20), (0.28, 0.28), (0.24, 0.46)], sides=8, col=stone, col_hi=s_hi, col_lo=s_lo, mat="stone")
    b.lathe([(0.12, 0.44), (0.10, 0.62)], sides=8, col="#444852", col_hi="#747B8A", col_lo="#202228", mat="iron")
    pole_c = ("#6E4A28", "#996A3E", "#3B2412") if pole_mat == "wood" else (gold, g_hi, g_lo)
    b.lathe([(0.055, 0.48), (0.045, 3.25)], sides=8, col=pole_c[0], col_hi=pole_c[1], col_lo=pole_c[2], mat=pole_mat)
    # Gilded spear-orb crown finial + horizontal banner crossbar
    b.sphere((0.0, 0.0, 3.30), 0.10, 0.10, 0.10, subdiv=2, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    b.lathe([(0.07, 3.38), (0.01, 3.68)], sides=6, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    b.box((0.0, 0.0, 2.94), (1.06, 0.06, 0.07), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    for sx in (-0.56, 0.56):
        b.sphere((sx, 0.0, 2.94), 0.055, 0.055, 0.055, subdiv=1, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    # Rich draped heraldic pennant hanging slightly forward of pole (-Y = front)
    b.box((0.0, -0.05, 2.02), (0.86, 0.05, 1.76), col=cloth_mid, col_hi=cloth_hi, col_lo=cloth_lo, bevel=0.01, mat="wood")
    # Tapered bottom heraldic point + gold fringe trim
    b.box((0.0, -0.05, 1.02), (0.86, 0.048, 0.28), col=cloth_mid, col_hi=cloth_hi, col_lo=cloth_lo, taper_x=0.18, rot=(math.pi, 0, 0), mat="wood")
    b.box((0.0, -0.05, 2.86), (0.88, 0.062, 0.10), col=trim_col, col_hi=trim_hi, col_lo=trim_lo, mat="gold")
    for sx in (-0.42, 0.42):
        b.box((sx, -0.05, 2.02), (0.06, 0.06, 1.74), col=trim_col, col_hi=trim_hi, col_lo=trim_lo, mat="gold")
    # Town-specific front & back heraldic crest!
    for yf in (-0.085, -0.015):
        if emblem == "lumbridge":
            # Lumbridge golden castle-tower & vertical bar crest
            b.box((0.0, yf, 2.04), (0.28, 0.03, 0.56), col=trim_col, col_hi=trim_hi, col_lo=trim_lo, mat="gold")
            for cx in (-0.12, 0.0, 0.12):
                b.box((cx, yf, 2.36), (0.07, 0.03, 0.12), col=trim_col, col_hi=trim_hi, col_lo=trim_lo, mat="gold")
        elif emblem == "varrock":
            # Varrock golden royal crown + crimson diamond crest
            b.box((0.0, yf, 1.98), (0.44, 0.03, 0.22), col=trim_col, col_hi=trim_hi, col_lo=trim_lo, mat="gold")
            for cx in (-0.16, 0.0, 0.16):
                b.box((cx, yf, 2.18), (0.10, 0.03, 0.20), col=trim_col, col_hi=trim_hi, col_lo=trim_lo, taper_x=0.25, mat="gold")
        elif emblem == "falador":
            # Falador White Knights' four-pointed blue/gold star shield emblem
            b.box((0.0, yf, 2.06), (0.14, 0.03, 0.64), col=trim_col, col_hi=trim_hi, col_lo=trim_lo, mat="polished")
            b.box((0.0, yf, 2.06), (0.52, 0.03, 0.14), col=trim_col, col_hi=trim_hi, col_lo=trim_lo, mat="polished")
            b.box((0.0, yf, 2.06), (0.28, 0.035, 0.28), col=gold, col_hi=g_hi, col_lo=g_lo, rot=(0, math.pi * 0.25, 0), mat="gold")
        elif emblem == "alkharid":
            # Al Kharid turquoise-and-gold desert crescent & sun star
            b.sphere((0.0, yf, 2.06), 0.26, 0.03, 0.26, subdiv=2, col=trim_col, col_hi=trim_hi, col_lo=trim_lo, mat="polished")
            b.sphere((0.08, yf - 0.01, 2.10), 0.18, 0.03, 0.18, subdiv=1, col=cloth_mid, col_hi=cloth_hi, col_lo=cloth_lo, mat="wood")
    return b


def build_banner_lumbridge():
    return _build_town_banner("banner_lumbridge", "#1F54B8", "#4E88F2", "#102D6E", "#E6B628", "#FFE680", "#946A0C", "lumbridge")


def build_banner_varrock():
    return _build_town_banner("banner_varrock", "#A61D26", "#DB444E", "#590C12", "#E8BA2A", "#FFE680", "#946A0C", "varrock")


def build_banner_falador():
    return _build_town_banner("banner_falador", "#C8C6BE", "#EBE9E0", "#84827B", "#2258C2", "#5892F8", "#102E70", "falador")


def build_banner_alkharid():
    return _build_town_banner("banner_alkharid", "#D49E38", "#F7CC68", "#845C18", "#1F9A9E", "#5EE2E8", "#0E5458", "alkharid", pole_mat="gold")


# ===========================================================================
# GROUP 2: 5 DISTINCT ELEMENTAL RUNECRAFTING ALTARS (5 MODELS)
# ===========================================================================

def _build_rc_altar(name: str, base_c, base_hi, base_lo, emit_mat, glow_c, glow_hi, glow_lo, sigil: str):
    b = F2PBuilder(name, default_mat="stone")
    # Stepped carved ancient runic altar dais + monolithic carved altar slab
    b.lathe([(1.24, 0.0), (1.18, 0.22), (1.02, 0.28), (0.96, 0.48)], sides=8, col=base_c, col_hi=base_hi, col_lo=base_lo, mat="stone")
    b.box((0.0, 0.0, 0.96), (1.44, 1.04, 0.96), col=base_c, col_hi=base_hi, col_lo=base_lo, taper_x=0.88, taper_y=0.88, bevel=0.05, mat="stone")
    # 4 corner carved runic standing stones hugging the altar corners
    for sx in (-0.64, 0.64):
        for sy in (-0.46, 0.46):
            b.box((sx, sy, 0.76), (0.24, 0.24, 1.12), col=base_lo, col_hi=base_c, col_lo=scale_rgb(hex_rgb(base_lo), 0.72), taper_x=0.72, taper_y=0.72, bevel=0.02)
    # Recessed glowing elemental sigil plate on top + levitating elemental core above altar!
    b.box((0.0, 0.0, 1.46), (0.92, 0.62, 0.06), col=glow_c, col_hi=glow_hi, col_lo=glow_lo, mat=emit_mat, unlit=True)
    if sigil == "mind":
        # Hovering glowing amber mind orb + orbiting ring
        b.sphere((0.0, 0.0, 1.98), 0.30, 0.30, 0.34, subdiv=2, col=glow_c, col_hi=glow_hi, col_lo=glow_lo, mat=emit_mat, unlit=True)
        ring = [(math.cos(2 * math.pi * i / 16) * 0.52, math.sin(2 * math.pi * i / 16) * 0.52, 1.98 + math.sin(4 * math.pi * i / 16) * 0.08) for i in range(17)]
        b.tube(ring, [0.035] * 17, sides=5, col=glow_c, col_hi=glow_hi, col_lo=glow_lo, cap_start=False, cap_end=False, mat=emit_mat, unlit=True)
    elif sigil == "water":
        # Floating sculpted glowing blue water droplet crystal + rippling basin rim
        b.lathe([(0.02, 1.62), (0.28, 1.84), (0.30, 2.00), (0.16, 2.26), (0.01, 2.46)], sides=10, col=glow_c, col_hi=glow_hi, col_lo=glow_lo, mat=emit_mat, unlit=True)
    elif sigil == "earth":
        # Craggy jagged emerald-glowing earth monolith peaks bursting upward!
        b.crystal((0.0, 0.0, 1.46), radius=0.28, height=1.02, sides=6, col=glow_c, col_hi=glow_hi, col_lo=glow_lo, mat=emit_mat, unlit=True)
        b.crystal((-0.34, 0.08, 1.44), radius=0.16, height=0.62, sides=5, rot=(0.12, -0.26, 0.4), col=glow_c, col_hi=glow_hi, col_lo=glow_lo, mat=emit_mat, unlit=True)
        b.crystal((0.34, -0.06, 1.44), radius=0.16, height=0.58, sides=5, rot=(-0.10, 0.28, -0.3), col=glow_c, col_hi=glow_hi, col_lo=glow_lo, mat=emit_mat, unlit=True)
    elif sigil == "fire":
        # Blazing sculpted 3-tongue fiery flame core hovering above charred volcanic stone!
        for ox, oy, h, r in [(0.0, 0.0, 1.04, 0.24), (-0.22, 0.06, 0.70, 0.14), (0.22, -0.06, 0.72, 0.14)]:
            pts = [(ox, oy, 1.48), (ox * 0.7, oy * 0.7, 1.48 + h * 0.55), (ox * 0.3, oy * 0.3, 1.48 + h)]
            b.tube(pts, [r, r * 0.65, 0.01], sides=6, col=glow_c, col_hi=glow_hi, col_lo=glow_lo, mat=emit_mat, unlit=True)
    elif sigil == "body":
        # Floating glowing arcane cobalt armored torso/breastplate sigil!
        b.box((0.0, 0.0, 1.98), (0.50, 0.22, 0.54), col=glow_c, col_hi=glow_hi, col_lo=glow_lo, taper_x=1.22, bevel=0.03, mat=emit_mat, unlit=True)
        for sx in (-0.34, 0.34):
            b.box((sx, 0.0, 2.12), (0.22, 0.20, 0.24), col=glow_c, col_hi=glow_hi, col_lo=glow_lo, mat=emit_mat, unlit=True)
    return b


def build_altar_mind():
    return _build_rc_altar("altar_mind", "#7E7A72", "#A4A096", "#4A4842", "emit_gold", "#F59C20", "#FFE680", "#A6540A", "mind")


def build_altar_water():
    return _build_rc_altar("altar_water", "#6E7B8A", "#98A8BA", "#3E4854", "emit_cyan", "#2E98F5", "#B0EEFF", "#12529C", "water")


def build_altar_earth():
    return _build_rc_altar("altar_earth", "#766A58", "#9E8E78", "#443C30", "emit_green", "#36C850", "#A6FFA8", "#166E24", "earth")


def build_altar_fire():
    return _build_rc_altar("altar_fire", "#443E3E", "#685E5E", "#221E1E", "emit_fire", "#FF5414", "#FFF060", "#A81E06", "fire")


def build_altar_body():
    return _build_rc_altar("altar_body", "#666C7A", "#8E96A8", "#3A3E48", "emit_cyan", "#3C78F5", "#9EC8FF", "#163894", "body")


# ===========================================================================
# GROUP 3: 14 ICONIC ARCHITECTURAL HERO PIECES
# ===========================================================================

def build_castle_gatehouse_arch():
    """11. Stately medieval crenellated stone gatehouse arch w/ wide 4.06m clear opening & raised iron portcullis (5.7m wide x 4.7m tall)."""
    b = F2PBuilder("castle_gatehouse_arch", default_mat="stone")
    stone, s_hi, s_lo = "#969CA4", "#BAC0CA", "#5B6068"
    dark, d_hi, d_lo = "#787D86", "#9EA4AE", "#464A52"
    iron, i_hi, i_lo = "#383C44", "#666E7C", "#181A1F"
    # Twin sturdy stone gate piers @ sx=±2.45 (inner plinth faces ±2.03 -> 4.06m clear pedestrian opening!)
    for sx in (-2.45, 2.45):
        b.box((sx, 0.0, 2.02), (0.76, 1.18, 4.04), col=stone, col_hi=s_hi, col_lo=s_lo, bevel=0.03)
        b.box((sx, 0.0, 0.18), (0.84, 1.30, 0.36), col=dark, col_hi=d_hi, col_lo=d_lo, bevel=0.025)
        # Subtle front & back vertical pilasters framing each pier (flush in X so opening stays 4.06m wide!)
        for sy in (-0.58, 0.58):
            b.box((sx, sy, 1.80), (0.44, 0.14, 3.20), col=dark, col_hi=d_hi, col_lo=d_lo, bevel=0.02)
    # Upper crenellated stone gatehouse bridge lintel + clean stepped medieval stone corbel brackets (clear >= 2.55m walk height!)
    b.box((0.0, 0.0, 3.74), (5.68, 1.24, 0.92), col=stone, col_hi=s_hi, col_lo=s_lo, bevel=0.03)
    for sx in (-1.94, 1.94):
        b.box((sx, 0.0, 3.16), (0.50, 1.12, 0.26), col=dark, col_hi=d_hi, col_lo=d_lo, bevel=0.02)
    for sx in (-2.04, 2.04):
        b.box((sx, 0.0, 2.94), (0.30, 1.06, 0.22), col=dark, col_hi=d_hi, col_lo=d_lo, bevel=0.02)
    # 7 crenellated parapet merlons crowning the wide gatehouse top (Z=4.20 -> 4.74m)
    for mx in (-2.46, -1.64, -0.82, 0.0, 0.82, 1.64, 2.46):
        b.box((mx, 0.0, 4.46), (0.52, 1.28, 0.54), col="#A4AAB2", col_hi="#CBD1DA", col_lo=s_lo, bevel=0.025)
    # Raised forged iron portcullis spanning full 4.0m archway cleanly beneath lintel (bottom teeth @ Z=2.56m!)
    b.box((0.0, 0.0, 3.16), (4.04, 0.12, 0.14), col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron")
    for i in range(10):
        px = -1.71 + i * 0.38
        b.box((px, 0.0, 2.94), (0.08, 0.08, 0.46), col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron")
        b.lathe([(0.055, 2.71), (0.008, 2.55)], center=(px, 0.0, 0.0), sides=4, col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron")
    return b


def build_ge_pavilion_canopy():
    """12. Authentic OSRS Grand Exchange open-air octagonal dark charcoal-stone colonnade w/ 8 broad cream-limestone arches, flush charcoal spandrels & crimson-gold trade banners (ref-varrock-ge.png, 5.8m dia x 4.0m tall)."""
    b = F2PBuilder("ge_pavilion_canopy", default_mat="stone")
    charc, ch_hi, ch_lo = "#3E4146", "#5E6269", "#232529"
    cream, cr_hi, cr_lo = "#DED9CC", "#F5F1E6", "#9A9486"
    crimson, cm_hi, cm_lo = "#9E1B22", "#D43840", "#540B10"
    gold, g_hi, g_lo = "#E0B028", "#FFE278", "#8F670C"
    R = 2.68
    # 8 stout octagonal dark charcoal-stone corner columns on cream limestone bases (cleanly framing 2.1m ge_grand_booth_ring!)
    for k in range(8):
        a = k * (math.pi * 0.25) + math.pi * 0.125
        cx, cy = math.cos(a) * R, math.sin(a) * R
        b.lathe([(0.32, 0.0), (0.30, 0.26)], center=(cx, cy, 0.0), sides=8, col=cream, col_hi=cr_hi, col_lo=cr_lo)
        b.lathe([(0.25, 0.24), (0.24, 3.68), (0.29, 3.84)], center=(cx, cy, 0.0), sides=8, col=charc, col_hi=ch_hi, col_lo=ch_lo)
        b.lathe([(0.25, 3.84), (0.20, 3.98)], center=(cx, cy, 0.0), sides=8, col="#313438", col_hi=ch_hi, col_lo=ch_lo)
        # Hanging crimson-and-gold GE trade pennant mounted on outer face of alternating columns!
        if k % 2 == 0:
            ca, sa = math.cos(a), math.sin(a)
            bx, by = ca * (R + 0.30), sa * (R + 0.30)
            b.box((bx, by, 2.98), (0.14, 0.44, 0.05), col=gold, col_hi=g_hi, col_lo=g_lo, rot=(0, 0, a), mat="gold")
            b.box((bx, by, 2.48), (0.05, 0.36, 0.94), col=crimson, col_hi=cm_hi, col_lo=cm_lo, rot=(0, 0, a), mat="wood")
            b.box((ca * (R + 0.33), sa * (R + 0.33), 2.52), (0.03, 0.16, 0.16), col=gold, col_hi=g_hi, col_lo=g_lo, rot=(0, math.pi * 0.25, a), mat="gold")
    # 8 broad cream-limestone semicircular arches + flush recessed charcoal masonry spandrels + proud cream keystones (OPEN-AIR center — ZERO blue dome!)
    for k in range(8):
        a0 = k * (math.pi * 0.25) + math.pi * 0.125
        a1 = (k + 1) * (math.pi * 0.25) + math.pi * 0.125
        amid = 0.5 * (a0 + a1)
        p0 = Vector((math.cos(a0) * R, math.sin(a0) * R, 0.0))
        p1 = Vector((math.cos(a1) * R, math.sin(a1) * R, 0.0))
        mid = (p0 + p1) * 0.5
        span = (p1 - p0).length
        # Continuous dark charcoal stone masonry spandrel following exact arch crown curve up to coping!
        n_sp = 10
        seg_w = (span * 0.88) / n_sp + 0.02
        for i in range(n_sp):
            t_c = (i + 0.5) / n_sp
            pos = p0.lerp(p1, 0.06 + 0.88 * t_c)
            z_bot = 2.42 + math.sin(t_c * math.pi) * 0.94 + 0.04
            z_top = 3.80
            h_seg = max(0.28, z_top - z_bot)
            b.box((pos.x, pos.y, z_bot + h_seg * 0.5), (0.28, seg_w, h_seg), col=charc, col_hi=ch_hi, col_lo=ch_lo, rot=(0, 0, amid))
        # Crisp dark chamfered top coping ledge crowning the octagonal wall
        b.box((mid.x, mid.y, 3.84), (0.38, span + 0.06, 0.10), col="#313438", col_hi=ch_hi, col_lo=ch_lo, rot=(0, 0, amid))
        # Sweeping cream-limestone semicircular arch inner band (proud 0.37m vs 0.28m recessed spandrel!)
        arch_pts = []
        for i in range(11):
            t = i / 10.0
            pos = p0.lerp(p1, 0.08 + 0.84 * t)
            z_arch = 2.42 + math.sin(t * math.pi) * 0.94
            arch_pts.append((pos.x, pos.y, z_arch))
        b.tube(arch_pts, [0.185] * 11, sides=8, col=cream, col_hi=cr_hi, col_lo=cr_lo)
        # Proud central cream-limestone trapezoidal keystone block bridging the arch crown!
        b.box((mid.x, mid.y, 3.54), (0.42, 0.34, 0.54), col=cream, col_hi=cr_hi, col_lo=cr_lo, taper_y=1.18, rot=(0, 0, amid), bevel=0.02)
    return b


def build_ge_arch_gate():
    """13. Authentic OSRS Grand Exchange wide 5-tile charcoal-stone entrance arch w/ 4.10m clear opening, sweeping cream-limestone arch & trade banners (5.7m wide x 4.1m tall)."""
    b = F2PBuilder("ge_arch_gate", default_mat="stone")
    charc, ch_hi, ch_lo = "#3E4146", "#5E6269", "#232529"
    cream, cr_hi, cr_lo = "#DED9CC", "#F5F1E6", "#9A9486"
    crimson, cm_hi, cm_lo = "#9E1B22", "#D43840", "#540B10"
    gold, g_hi, g_lo = "#E0B028", "#FFE278", "#8F670C"
    # Twin octagonal dark charcoal stone corner piers @ sx=±2.45 (ties flush into 5-tile GE wall gap, >=4.08m clear opening!)
    for sx in (-2.45, 2.45):
        b.lathe([(0.42, 0.0), (0.40, 0.24)], center=(sx, 0.0, 0.0), sides=8, col=cream, col_hi=cr_hi, col_lo=cr_lo)
        b.lathe([(0.36, 0.22), (0.35, 3.80), (0.40, 3.96)], center=(sx, 0.0, 0.0), sides=8, col=charc, col_hi=ch_hi, col_lo=ch_lo)
        b.lathe([(0.40, 1.98), (0.40, 2.14)], center=(sx, 0.0, 0.0), sides=8, col=cream, col_hi=cr_hi, col_lo=cr_lo)
        b.lathe([(0.34, 3.96), (0.28, 4.10)], center=(sx, 0.0, 0.0), sides=8, col="#313438", col_hi=ch_hi, col_lo=ch_lo)
        # Hanging crimson-and-gold Grand Exchange trade banners on outer & inner faces of each pier!
        for sy, fy in ((-0.42, -0.46), (0.42, 0.46)):
            b.box((sx, sy, 3.06), (0.50, 0.08, 0.06), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
            b.box((sx, sy, 2.46), (0.42, 0.05, 1.14), col=crimson, col_hi=cm_hi, col_lo=cm_lo, mat="wood")
            b.box((sx, fy, 2.54), (0.18, 0.03, 0.18), col=gold, col_hi=g_hi, col_lo=g_lo, rot=(0, math.pi * 0.25, 0), mat="gold")
    # Continuous airtight dark charcoal masonry spandrel following exact arch curve up to coping (Y=0.40 recessed behind Y=0.54 cream arch!)
    n_sp = 18
    x_min, x_max = -2.28, 2.28
    seg_w = (x_max - x_min) / n_sp + 0.025
    for i in range(n_sp):
        xc = x_min + (i + 0.5) * (x_max - x_min) / n_sp
        u = min(1.0, abs(xc) / 2.22)
        z_curve = 2.06 + math.sqrt(max(0.0, 1.0 - u * u)) * 1.38
        z_bot = z_curve + 0.06
        z_top = 3.92
        h_seg = max(0.32, z_top - z_bot)
        b.box((xc, 0.0, z_bot + h_seg * 0.5), (seg_w, 0.40, h_seg), col=charc, col_hi=ch_hi, col_lo=ch_lo)
    # Crisp dark charcoal chamfered top coping ledge spanning full 5.20m gateway
    b.box((0.0, 0.0, 3.97), (5.20, 0.56, 0.12), col="#313438", col_hi=ch_hi, col_lo=ch_lo)
    # Proud, unbroken sweeping cream-limestone elliptical arch spanning 4.44m center-to-center!
    arch_pts = [
        (math.cos(math.pi * (1.0 - i / 18.0)) * 2.22, 0.0, 2.06 + math.sin(math.pi * (1.0 - i / 18.0)) * 1.38)
        for i in range(19)
    ]
    b.tube(arch_pts, [0.27] * 19, sides=8, col=cream, col_hi=cr_hi, col_lo=cr_lo)
    # Proud tapered cream-limestone classical keystone crowning the wide arch!
    b.box((0.0, 0.0, 3.60), (0.48, 0.62, 0.68), col=cream, col_hi=cr_hi, col_lo=cr_lo, taper_x=1.22, bevel=0.025)
    return b


def build_spirit_tree():
    """14. Iconic ancient gnarled Spirit Tree w/ glowing golden-emerald eyes, beard-roots & lush canopy (NE Grand Exchange)."""
    b = F2PBuilder("spirit_tree", default_mat="wood")
    bark, bk_hi, bk_lo = "#6A4E32", "#94704A", "#3B2816"
    leaf, l_hi, l_lo = "#348436", "#64C25C", "#184A1C"
    glow, gl_hi, gl_lo = "#8CFF5A", "#E4FFB8", "#36A822"
    # 6 twisting living root tendrils gripping ground
    for k in range(6):
        a = k * (math.pi / 3.0) + 0.2
        ca, sa = math.cos(a), math.sin(a)
        b.tube([(ca * 0.58, sa * 0.58, 1.05), (ca * 1.15, sa * 1.15, 0.42), (ca * 1.62, sa * 1.62, 0.06)], [0.30, 0.22, 0.08], sides=6, col=bark, col_hi=bk_hi, col_lo=bk_lo, mat="wood")
    # Mighty ancient gnarled trunk w/ expressive Spirit Tree face on front (-Y -> +Z)!
    b.lathe([(1.06, 0.0), (0.88, 1.10), (0.82, 2.55), (1.02, 3.55)], sides=10, col=bark, col_hi=bk_hi, col_lo=bk_lo, rib_amp=0.09, rib_freq=5, mat="wood")
    # Glowing Spirit Tree eyes, gnarled brow ridge, nose & cascading mossy bark beard!
    for sx in (-0.28, 0.28):
        b.sphere((sx, -0.82, 2.22), 0.13, 0.09, 0.10, subdiv=1, col=glow, col_hi=gl_hi, col_lo=gl_lo, mat="emit_green", unlit=True)
        b.box((sx, -0.86, 2.40), (0.30, 0.16, 0.12), col=bark, col_hi=bk_hi, col_lo=bk_lo, rot=(0, -sx * 0.45, 0), mat="wood")
    b.tube([(0.0, -0.84, 2.18), (0.0, -1.04, 1.88), (0.0, -0.92, 1.72)], [0.12, 0.11, 0.09], sides=6, col=bark, col_hi=bk_hi, col_lo=bk_lo, mat="wood")
    b.box((0.0, -0.84, 1.54), (0.38, 0.14, 0.18), col="#1E140A", col_hi="#2E2012", col_lo="#0C0804", unlit=True)
    for bx in (-0.24, 0.0, 0.24):
        b.tube([(bx, -0.82, 1.44), (bx * 1.2, -0.96, 0.86), (bx * 0.9, -0.88, 0.36)], [0.11, 0.08, 0.03], sides=5, col="#6C8C5A", col_hi="#98BC82", col_lo="#3B5230", mat="foliage")
    # 5 thick outstretched boughs + rich multi-clustered emerald-gold Spirit canopy!
    for k in range(5):
        a = k * (2.0 * math.pi / 5.0)
        ca, sa = math.cos(a), math.sin(a)
        b.tube([(ca * 0.56, sa * 0.56, 3.15), (ca * 1.44, sa * 1.44, 3.85)], [0.24, 0.14], sides=6, col=bark, col_hi=bk_hi, col_lo=bk_lo, mat="wood")
        b.sphere((ca * 1.38, sa * 1.38, 4.25), 1.08, 1.04, 0.82, subdiv=2, seed=210 + k, col=leaf, col_hi=l_hi, col_lo=l_lo, disp=0.14, mat="foliage")
    b.sphere((0.0, 0.0, 4.95), 1.48, 1.48, 1.02, subdiv=2, seed=220, col="#449A3E", col_hi="#78D466", col_lo=l_lo, disp=0.14, mat="foliage")
    return b


def build_church_belltower():
    """15. Medieval stone church belfry steeple w/ arched bell chamber, hanging bronze bell & red clay spire (2.6m x 6.8m)."""
    b = F2PBuilder("church_belltower", default_mat="stone")
    stone, s_hi, s_lo = "#94979E", "#B8BCC4", "#585B62"
    clay, c_hi, c_lo = "#A84A34", "#D46E54", "#632618"
    bronze, br_hi, br_lo = "#9E7238", "#D4A45E", "#593C1A"
    # Solid lower stone tower shaft (Z: 0 -> 3.6m) w/ corner stone pilasters
    b.box((0.0, 0.0, 1.80), (2.16, 2.16, 3.60), col=stone, col_hi=s_hi, col_lo=s_lo, bevel=0.04)
    for sx in (-1.04, 1.04):
        for sy in (-1.04, 1.04):
            b.box((sx, sy, 1.80), (0.34, 0.34, 3.62), col="#82868D", col_hi=s_hi, col_lo=s_lo, bevel=0.02)
    # Recessed gothic arched lancet windows on 4 lower faces
    for k in range(4):
        a = k * (math.pi * 0.5)
        b.box((math.cos(a) * 1.08, math.sin(a) * 1.08, 2.20), (0.08, 0.54, 1.18), col="#2458A8", col_hi="#5898E8", col_lo="#122B5C", rot=(0, 0, a), mat="polished")
    # Open 4-pillar belfry chamber (Z: 3.60 -> 4.95m) housing gleaming bronze church bell!
    b.box((0.0, 0.0, 3.68), (2.34, 2.34, 0.18), col="#A4A8B0", col_hi="#CBD0DA", col_lo=s_lo, bevel=0.02)
    for sx in (-0.86, 0.86):
        for sy in (-0.86, 0.86):
            b.box((sx, sy, 4.30), (0.34, 0.34, 1.16), col=stone, col_hi=s_hi, col_lo=s_lo, bevel=0.02)
    b.box((0.0, 0.0, 4.86), (1.76, 0.14, 0.14), col="#634224", col_hi="#8C6038", col_lo="#382210", mat="wood")
    b.lathe([(0.44, 3.96), (0.38, 4.10), (0.28, 4.46), (0.20, 4.66), (0.06, 4.82)], sides=12, col=bronze, col_hi=br_hi, col_lo=br_lo, mat="bronze")
    # Steep red clay tile pyramidal belfry spire + gilded Saradomin weathercross!
    b.lathe([(1.64, 4.90), (0.98, 5.75), (0.04, 6.72)], sides=4, phase=math.pi * 0.25, col=clay, col_hi=c_hi, col_lo=c_lo, smooth=False)
    b.box((0.0, 0.0, 6.96), (0.06, 0.06, 0.56), col="#E5B62C", col_hi="#FFE47A", col_lo="#8F680C", mat="gold")
    b.box((0.0, 0.0, 7.04), (0.36, 0.06, 0.06), col="#E5B62C", col_hi="#FFE47A", col_lo="#8F680C", mat="gold")
    return b


def build_alkharid_archway():
    """16. Ornate wide whitewashed Al Kharid Moorish horseshoe sandstone archway w/ 3.46m clear opening & turquoise faience trim (4.9m x 4.2m)."""
    b = F2PBuilder("alkharid_archway", default_mat="stone")
    stucco, st_hi, st_lo = "#DFD5BF", "#F5EFE0", "#9E927C"
    turq, tq_hi, tq_lo = "#20989C", "#5CE0E6", "#0E5256"
    gold, g_hi, g_lo = "#E5B62C", "#FFE47A", "#91680C"
    # Twin stepped whitewash piers @ sx=±2.10 (inner faces ±1.73 -> 3.46m clear pedestrian opening!)
    for sx in (-2.10, 2.10):
        b.box((sx, 0.0, 1.76), (0.68, 0.90, 3.52), col=stucco, col_hi=st_hi, col_lo=st_lo, bevel=0.03)
        b.box((sx, 0.0, 0.24), (0.74, 0.96, 0.14), col=turq, col_hi=tq_hi, col_lo=tq_lo, mat="polished")
    # Upper whitewashed lintel + wide Moorish arch curve + turquoise cornice & 7 desert crenel merlons!
    b.box((0.0, 0.0, 3.46), (4.88, 0.92, 0.62), col=stucco, col_hi=st_hi, col_lo=st_lo, bevel=0.03)
    b.box((0.0, 0.0, 3.80), (4.96, 0.98, 0.12), col=turq, col_hi=tq_hi, col_lo=tq_lo, mat="polished")
    arch_pts = [(math.cos(math.pi * (1.0 - i / 12.0)) * 1.82, 0.0, 2.34 + math.sin(math.pi * (1.0 - i / 12.0)) * 1.04) for i in range(13)]
    b.tube(arch_pts, [0.22] * 13, sides=8, col=stucco, col_hi=st_hi, col_lo=st_lo)
    for mx in (-2.10, -1.40, -0.70, 0.0, 0.70, 1.40, 2.10):
        b.box((mx, 0.0, 4.02), (0.34, 0.34, 0.34), col=stucco, col_hi=st_hi, col_lo=st_lo, taper_x=0.35, taper_y=0.35)
    b.sphere((0.0, 0.0, 4.26), 0.12, 0.12, 0.15, subdiv=1, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    return b


def build_bazaar_tent_striped():
    """17. Vibrant terracotta-and-cream striped Al Kharid merchant bazaar shade canopy w/ rolled rugs & amphorae (3.4m x 2.6m)."""
    b = F2PBuilder("bazaar_tent_striped", default_mat="wood")
    pole, p_hi, p_lo = "#78522E", "#A47646", "#452D16"
    red, r_hi, r_lo = "#B83C26", "#E6644A", "#6E1E10"
    cream, cr_hi, cr_lo = "#E8DEC4", "#FFF8E6", "#A89C80"
    # 4 corner wooden tent poles w/ brass finials
    for sx in (-1.45, 1.45):
        for sy in (-1.15, 1.15):
            b.tube([(sx, sy, 0.0), (sx, sy, 2.38)], [0.065, 0.055], sides=6, col=pole, col_hi=p_hi, col_lo=p_lo, mat="wood")
            b.sphere((sx, sy, 2.44), 0.075, 0.075, 0.075, subdiv=1, col="#E5B62C", col_hi="#FFE47A", col_lo="#8F680C", mat="gold")
    # Sloped striped desert awning roof panels (alternating terracotta & cream strips!)
    for idx in range(7):
        ox = -1.32 + idx * 0.44
        c = (red, r_hi, r_lo) if idx % 2 == 0 else (cream, cr_hi, cr_lo)
        b.box((ox, 0.0, 2.36), (0.45, 2.52, 0.08), col=c[0], col_hi=c[1], col_lo=c[2], rot=(-0.10, 0.0, 0.0), mat="wood")
        b.box((ox, -1.24, 2.12), (0.43, 0.05, 0.24), col=c[0], col_hi=c[1], col_lo=c[2], mat="wood")
    # Ground bazaar merchant goods: woven carpet spread + rolled spice rugs + clay amphora jars!
    b.box((0.0, 0.0, 0.02), (2.40, 1.80, 0.04), col="#9A2432", col_hi="#C94252", col_lo="#54101A", mat="wood")
    for idx, (rx, c_rug) in enumerate([(-0.92, "#24768A"), (-0.70, "#D49E30")]):
        b.lathe([(0.12, 0.0), (0.12, 1.02)], center=(rx, 0.52, 0.12), rot=(0.0, math.pi * 0.5, 0.25), sides=8, col=c_rug, mat="wood")
    for ax, ay, h in [(0.92, 0.52, 0.62), (1.14, 0.22, 0.48)]:
        b.lathe([(0.14, 0.0), (0.24, h * 0.45), (0.12, h * 0.82), (0.16, h)], center=(ax, ay, 0.0), sides=10, col="#C47846", col_hi="#EB9E68", col_lo="#7A4422", mat="stone")
    return b


def build_duel_arena_bleachers():
    """18. Tiered carved sandstone Duel Arena spectator stands w/ sunshade banner poles (4.2m wide x 2.6m tall)."""
    b = F2PBuilder("duel_arena_bleachers", default_mat="stone")
    sand, s_hi, s_lo = "#D4AE70", "#F0CE96", "#8A6836"
    trim, t_hi, t_lo = "#BC9254", "#DEC086", "#745428"
    # 4 ascending stepped sandstone spectator seating tiers facing front (-Y -> +Z)
    for tier in range(4):
        z_h = 0.44 + tier * 0.42
        y_pos = -0.82 + tier * 0.56
        b.box((0.0, y_pos, z_h * 0.5), (4.00, 0.58, z_h), col=sand if tier % 2 == 0 else trim, col_hi=s_hi, col_lo=s_lo, bevel=0.025)
    # Heavy rear sandstone balustrade wall + side end-walls + 3 gilded desert banner poles!
    b.box((0.0, 1.18, 1.12), (4.16, 0.28, 2.24), col=trim, col_hi=t_hi, col_lo=t_lo, bevel=0.03)
    for sx in (-2.04, 2.04):
        b.box((sx, 0.16, 0.92), (0.24, 2.28, 1.84), col=trim, col_hi=t_hi, col_lo=t_lo, bevel=0.025)
    for px in (-1.65, 0.0, 1.65):
        b.tube([(px, 1.18, 2.20), (px, 1.18, 3.25)], [0.05, 0.04], sides=6, col="#78522E", col_hi="#A67646", col_lo="#422A14", mat="wood")
        b.box((px, 1.04, 2.86), (0.48, 0.04, 0.58), col="#C43824" if px != 0 else "#20989C", mat="wood")
    return b


def build_stone_wall_low():
    """19. Weathered mossy drystone low roadside/graveyard wall segment (1.20m wide x 0.92m tall)."""
    b = F2PBuilder("stone_wall_low", default_mat="stone")
    stone, s_hi, s_lo = "#7E807C", "#A4A6A0", "#4A4C48"
    # Stacked irregular coursed drystone wall blocks w/ coping stones & mossy corner tufts
    b.box((0.0, 0.0, 0.42), (1.16, 0.34, 0.84), col="#5A5C58", col_hi="#7A7C78", col_lo="#343632")
    for row in range(3):
        zc = 0.14 + row * 0.25
        xs = (-0.38, 0.0, 0.38) if row % 2 == 0 else (-0.44, -0.14, 0.18, 0.44)
        for idx, bx in enumerate(xs):
            w = 0.36 if row % 2 == 0 else 0.28
            c = stone if (row + idx) % 2 == 0 else "#8B8D88"
            b.box((bx, 0.0, zc), (w, 0.40, 0.22), col=c, col_hi=s_hi, col_lo=s_lo, bevel=0.02)
    # Bevelled top coping stones + moss cluster
    for cx in (-0.38, 0.0, 0.38):
        b.box((cx, 0.0, 0.88), (0.38, 0.44, 0.11), col="#92948E", col_hi="#B8BAB2", col_lo=s_lo, bevel=0.02)
    b.sphere((0.32, -0.16, 0.92), 0.14, 0.10, 0.07, subdiv=1, seed=91, col="#4A7A36", col_hi="#76B458", col_lo="#244218", disp=0.14, mat="foliage")
    return b


def build_stile_wood():
    """20. Authentic climbable OSRS wooden farm fence stile w/ double crossing step planks (1.10m wide x 1.05m tall)."""
    b = F2PBuilder("stile_wood", default_mat="wood")
    oak, o_hi, o_lo = "#7E5834", "#A87A4C", "#483018"
    step, st_hi, st_lo = "#966E44", "#C29460", "#5C4024"
    # Twin sturdy oak fence posts + horizontal cross rails
    for sx in (-0.48, 0.48):
        b.box((sx, 0.0, 0.54), (0.14, 0.14, 1.08), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.015)
    b.box((0.0, 0.0, 0.42), (0.98, 0.08, 0.11), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.01)
    b.box((0.0, 0.0, 0.80), (0.98, 0.08, 0.11), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.01)
    # Iconic crossing step-over stile planks perpendicular to the fence!
    b.box((0.0, 0.0, 0.50), (0.28, 1.12, 0.07), col=step, col_hi=st_hi, col_lo=st_lo, bevel=0.01)
    for sy in (-0.48, 0.48):
        b.box((0.0, sy, 0.25), (0.24, 0.10, 0.50), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.01)
    return b


def build_canoe_station():
    """21. River Lum wooden dugout canoe shaping trestle w/ half-carved log, axe & paddle (2.6m x 1.2m)."""
    b = F2PBuilder("canoe_station", default_mat="wood")
    bark, bk_hi, bk_lo = "#6A482A", "#946A42", "#3B2412"
    carved, cv_hi, cv_lo = "#B88C54", "#E2B87E", "#75542A"
    # Twin sawhorse timber trestles supporting a thick dugout canoe log
    for sx in (-0.82, 0.82):
        b.box((sx, 0.0, 0.44), (0.16, 0.92, 0.14), col=bark, col_hi=bk_hi, col_lo=bk_lo, bevel=0.015)
        for sy in (-0.34, 0.34):
            b.tube([(sx, sy, 0.44), (sx, sy * 1.22, 0.0)], [0.065, 0.060], sides=6, col=bark, col_hi=bk_hi, col_lo=bk_lo)
    # Sculpted dugout canoe hull log resting cleanly on the trestles (tapered bow & stern + hollowed seat!)
    b.lathe(
        [(0.04, -1.32), (0.26, -0.96), (0.36, -0.40), (0.36, 0.40), (0.26, 0.96), (0.04, 1.32)],
        center=(0.0, 0.0, 0.72), rot=(0.0, math.pi * 0.5, 0.0), sides=10, col=bark, col_hi=bk_hi, col_lo=bk_lo
    )
    b.box((0.0, 0.0, 0.94), (1.76, 0.42, 0.22), col=carved, col_hi=cv_hi, col_lo=cv_lo, bevel=0.02)
    b.box((0.0, 0.0, 1.02), (1.52, 0.28, 0.10), col="#5A3C20", col_hi="#7A5430", col_lo="#2E1C0C")
    # Carved wooden canoe paddle leaning against the side!
    b.tube([(0.24, -0.58, 0.04), (0.48, -0.34, 1.18)], [0.032, 0.028], sides=6, col=carved, col_hi=cv_hi, col_lo=cv_lo)
    b.box((0.20, -0.62, 0.20), (0.18, 0.04, 0.36), col=carved, col_hi=cv_hi, col_lo=cv_lo, rot=(-0.22, 0.20, 0.0))
    return b


def build_barber_pole():
    """22. Classic red-and-white spiraled Falador Hairdresser barber pole w/ gleaming brass orb finial (2.2m tall)."""
    b = F2PBuilder("barber_pole", default_mat="stone")
    gold, g_hi, g_lo = "#E5B62C", "#FFE47A", "#91680E"
    # Stepped timber & brass pedestal
    b.lathe([(0.24, 0.0), (0.20, 0.26), (0.16, 0.36)], sides=10, col="#5C3D22", col_hi="#855A34", col_lo="#332010", mat="wood")
    b.lathe([(0.17, 0.34), (0.17, 0.44)], sides=10, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    # Glossy white cylinder shaft wrapped w/ twin spiraling crimson & blue barber ribbons!
    b.lathe([(0.125, 0.42), (0.125, 1.94)], sides=12, col="#EAE6DC", col_hi="#FFFFFF", col_lo="#B0ACA2", mat="polished")
    for phase, c_mid, c_hi, c_lo in [(0.0, "#CC2026", "#FF5C62", "#750C10"), (math.pi, "#225AC4", "#5C98FF", "#102E6E")]:
        pts = [(math.cos(phase + i * 0.55) * 0.132, math.sin(phase + i * 0.55) * 0.132, 0.48 + i * 0.095) for i in range(16)]
        b.tube(pts, [0.036] * 16, sides=6, col=c_mid, col_hi=c_hi, col_lo=c_lo, mat="polished")
    b.lathe([(0.17, 1.92), (0.17, 2.02)], sides=10, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    b.sphere((0.0, 0.0, 2.16), 0.13, 0.13, 0.13, subdiv=2, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    return b


def build_jackal_statue():
    """23. Weathered carved sandstone Egyptian-style Anubis/Jackal guardian statue (Al Kharid / Desert, 2.4m tall)."""
    b = F2PBuilder("jackal_statue", default_mat="stone")
    sand, s_hi, s_lo = "#C8A062", "#E8C688", "#7E5E2E"
    gold, g_hi, g_lo = "#E5B428", "#FFE278", "#91680C"
    turq, tq_hi, tq_lo = "#1F969A", "#5ADCE2", "#0E5256"
    # Stepped sandstone tomb plinth w/ turquoise frieze
    b.box((0.0, 0.0, 0.14), (1.10, 1.10, 0.28), col=sand, col_hi=s_hi, col_lo=s_lo, bevel=0.025)
    b.box((0.0, 0.0, 0.48), (0.86, 0.86, 0.44), col="#BA9052", col_hi=s_hi, col_lo=s_lo, taper_x=0.90, taper_y=0.90, bevel=0.02)
    b.box((0.0, 0.0, 0.72), (0.90, 0.90, 0.08), col=turq, col_hi=tq_hi, col_lo=tq_lo, mat="polished")
    # Seated/standing regal jackal-headed desert guardian torso, gilded collar & upright pointed jackal ears!
    b.box((0.0, 0.0, 1.26), (0.48, 0.42, 1.02), col=sand, col_hi=s_hi, col_lo=s_lo, taper_x=0.86, bevel=0.04)
    b.lathe([(0.32, 1.66), (0.34, 1.78), (0.24, 1.84)], sides=10, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    # Sculpted jackal head + protruding snout facing -Y (+Z front) + twin tall pointed jackal ears!
    b.sphere((0.0, 0.0, 2.00), 0.18, 0.20, 0.19, subdiv=2, col="#36322E", col_hi="#58524C", col_lo="#181614", mat="polished")
    b.box((0.0, -0.24, 1.96), (0.14, 0.30, 0.13), col="#36322E", col_hi="#58524C", col_lo="#181614", taper_x=0.65, bevel=0.02, mat="polished")
    for sx in (-0.11, 0.11):
        b.box((sx, 0.02, 2.30), (0.07, 0.08, 0.34), col="#36322E", col_hi="#58524C", col_lo="#181614", taper_x=0.25, taper_y=0.40, mat="polished")
    # Carved sandstone right arm gripping the tall gilded ceremonial desert scepter staff!
    b.tube([(0.22, -0.02, 1.56), (0.34, -0.18, 1.44)], [0.09, 0.075], sides=6, col=sand, col_hi=s_hi, col_lo=s_lo, mat="stone")
    b.tube([(-0.22, -0.02, 1.56), (-0.28, -0.14, 1.24)], [0.09, 0.075], sides=6, col=sand, col_hi=s_hi, col_lo=s_lo, mat="stone")
    b.tube([(0.34, -0.18, 0.76), (0.34, -0.18, 2.28)], [0.032, 0.028], sides=6, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    b.lathe([(0.07, 2.24), (0.07, 2.34), (0.02, 2.46)], center=(0.34, -0.18, 0.0), sides=6, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    return b


def build_axe_in_stump():
    """24. Chopped oak tree stump w/ gleaming forged woodcutting axe embedded diagonally in the wood rings!"""
    b = F2PBuilder("axe_in_stump", default_mat="wood")
    bark, bk_hi, bk_lo = "#6A482A", "#926840", "#3B2412"
    ring, r_hi, r_lo = "#D4B278", "#F4D8A0", "#947444"
    steel, st_hi, st_lo = "#929CA8", "#D0DAE6", "#4E5662"
    # Flared rooted oak stump + pale inner wood ring top
    b.lathe([(0.54, 0.0), (0.42, 0.24), (0.36, 0.64), (0.38, 0.68)], sides=10, col=bark, col_hi=bk_hi, col_lo=bk_lo, rib_amp=0.10, rib_freq=5)
    b.lathe([(0.34, 0.66), (0.34, 0.70)], sides=10, col=ring, col_hi=r_hi, col_lo=r_lo)
    # Gleaming forged axe blade bitten diagonally into top of stump + angled hickory handle!
    b.box((0.02, 0.0, 0.78), (0.28, 0.05, 0.24), col=steel, col_hi=st_hi, col_lo=st_lo, rot=(0.0, -0.32, 0.25), taper_x=1.25, mat="iron")
    b.tube([(-0.04, 0.0, 0.80), (-0.42, -0.10, 1.38)], [0.042, 0.036], sides=6, col="#8A5E34", col_hi="#B88450", col_lo="#4F341A")
    return b


# ===========================================================================
# GROUP 4: 12 COZY SHOP/HOUSE INTERIOR & TOWN CLUTTER PROPS (ALL < 2.5m TALL!)
# ===========================================================================

def build_shop_counter_wood():
    """25. Cozy medieval oak shopkeeper counter w/ brass weighing scales, cash box & rolled parchment ledger (1.8m x 0.9m)."""
    b = F2PBuilder("shop_counter_wood", default_mat="wood")
    oak, o_hi, o_lo = "#7A522E", "#A47446", "#462C16"
    top, t_hi, t_lo = "#966A3E", "#C2905A", "#583B1E"
    gold, g_hi, g_lo = "#E2B228", "#FFE278", "#8F670C"
    # Panelled oak counter base + overhanging polished timber counter slab
    b.box((0.0, 0.0, 0.44), (1.76, 0.72, 0.88), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.02)
    b.box((0.0, 0.0, 0.91), (1.88, 0.84, 0.09), col=top, col_hi=t_hi, col_lo=t_lo, bevel=0.02)
    for sx in (-0.54, 0.0, 0.54):
        b.box((sx, -0.37, 0.44), (0.42, 0.04, 0.64), col="#664222", col_hi=o_hi, col_lo=o_lo, bevel=0.01)
    # Brass balance scales on left + iron-bound shop cash box + open parchment ledger on right!
    b.lathe([(0.12, 0.95), (0.04, 1.00), (0.025, 1.38)], center=(-0.56, 0.0, 0.0), sides=8, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    b.box((-0.56, 0.0, 1.34), (0.38, 0.03, 0.03), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    for px in (-0.72, -0.40):
        b.lathe([(0.09, 1.12), (0.11, 1.16)], center=(px, 0.0, 0.0), sides=8, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    b.box((0.06, 0.04, 1.04), (0.36, 0.24, 0.18), col="#464A54", col_hi="#747B8A", col_lo="#202228", bevel=0.015, mat="iron")
    b.box((0.56, -0.02, 0.97), (0.36, 0.28, 0.03), col="#EDE2C2", col_hi="#FFF8E6", col_lo="#B0A27E")
    return b


def build_shop_shelves_stocked():
    """26. Tall medieval shop shelving stocked w/ colorful potion bottles, clay pots, cloth bolts & bread (1.6m x 2.1m)."""
    b = F2PBuilder("shop_shelves_stocked", default_mat="wood")
    oak, o_hi, o_lo = "#724C2A", "#9B6D40", "#402814"
    # Backboard, side stiles, crown cornice & 4 shelves (2.12m tall < 2.8m!)
    b.box((0.0, 0.20, 1.05), (1.58, 0.06, 2.10), col="#5A3A1E", col_hi=o_hi, col_lo=o_lo)
    for sx in (-0.77, 0.77):
        b.box((sx, 0.0, 1.05), (0.08, 0.46, 2.10), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.015)
    for sz in (0.12, 0.64, 1.16, 1.66, 2.08):
        b.box((0.0, 0.0, sz), (1.62, 0.48, 0.07), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.01)
    # Row 1 (bottom): crates & stacked linen bolts
    b.box((-0.44, -0.02, 0.34), (0.44, 0.34, 0.36), col="#966E40", col_hi="#C0945E", col_lo="#583E20", bevel=0.015)
    for idx, c in enumerate(["#C43232", "#265EC4", "#E6D8B4"]):
        b.box((0.10 + idx * 0.22, -0.02, 0.30), (0.18, 0.34, 0.28), col=c, bevel=0.01)
    # Row 2: Terracotta clay pots & wooden bowls
    for px in (-0.50, -0.14, 0.22, 0.54):
        b.lathe([(0.09, 0.67), (0.14, 0.80), (0.10, 0.94), (0.12, 0.98)], center=(px, -0.02, 0.0), sides=8, col="#B86E44", col_hi="#DE9466", col_lo="#6E3C20", mat="stone")
    # Row 3: Colorful apothecary bottles & jars
    for idx, c in enumerate(["#28A848", "#3478E0", "#D83038", "#E6B828", "#9436C8"]):
        bx = -0.52 + idx * 0.26
        b.lathe([(0.08, 1.19), (0.09, 1.36), (0.04, 1.48)], center=(bx, -0.02, 0.0), sides=8, col=c, mat="polished")
    # Row 4 (top): Golden bread loaves & brass goblets
    for lx in (-0.42, -0.02):
        b.sphere((lx, -0.02, 1.78), 0.16, 0.11, 0.09, subdiv=1, col="#C98C3E", col_hi="#F0B866", col_lo="#7D4F1A")
    for gx in (0.34, 0.54):
        b.lathe([(0.06, 1.69), (0.025, 1.78), (0.08, 1.92)], center=(gx, -0.02, 0.0), sides=8, col="#E2B228", col_hi="#FFE278", col_lo="#8F670C", mat="gold")
    return b


def build_cupboard_wood():
    """27. Tall medieval oak cottage/castle cupboard w/ double panelled doors & brass handles (Sir Vyvin's Cupboard!, 2.15m tall)."""
    b = F2PBuilder("cupboard_wood", default_mat="wood")
    oak, o_hi, o_lo = "#744E2A", "#9E7042", "#422A14"
    panel, p_hi, p_lo = "#5E3D20", "#865A34", "#341F0E"
    gold, g_hi, g_lo = "#E0B028", "#FFE078", "#8C650C"
    b.box((0.0, 0.0, 0.08), (1.18, 0.64, 0.16), col=panel, col_hi=p_hi, col_lo=p_lo, bevel=0.02)
    b.box((0.0, 0.0, 1.08), (1.10, 0.56, 1.88), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.025)
    b.box((0.0, 0.0, 2.07), (1.22, 0.66, 0.14), col=panel, col_hi=p_hi, col_lo=p_lo, bevel=0.025)
    # Recessed twin cupboard door panels + brass pull handles on front (-Y -> +Z)
    for sx in (-0.26, 0.26):
        b.box((sx, -0.285, 1.48), (0.42, 0.04, 0.66), col=panel, col_hi=p_hi, col_lo=p_lo, bevel=0.01)
        b.box((sx, -0.285, 0.66), (0.42, 0.04, 0.66), col=panel, col_hi=p_hi, col_lo=p_lo, bevel=0.01)
        b.sphere((sx * 0.28, -0.32, 1.10), 0.04, 0.04, 0.04, subdiv=1, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    return b


def build_study_desk_scrolls():
    """28. Carved scholar/wizard writing desk w/ unrolled parchment scrolls, stacked tomes, inkwell & lit candle (1.5m x 1.3m)."""
    b = F2PBuilder("study_desk_scrolls", default_mat="wood")
    oak, o_hi, o_lo = "#6E4826", "#96683C", "#3D2612"
    # Desk legs, drawers & wide polished writing top
    for sx in (-0.64, 0.64):
        b.box((sx, 0.0, 0.42), (0.24, 0.72, 0.84), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.02)
    b.box((0.0, 0.0, 0.86), (1.54, 0.84, 0.09), col="#855A32", col_hi="#AE7C4C", col_lo=o_lo, bevel=0.02)
    # Unrolled cream parchment scroll + feather quill + stacked leather spellbooks + glowing wax candle!
    b.box((-0.06, -0.04, 0.92), (0.58, 0.42, 0.025), col="#EFE4C4", col_hi="#FFFFFF", col_lo="#B8AA86")
    for sx in (-0.34, 0.22):
        b.lathe([(0.04, -0.22), (0.04, 0.22)], center=(sx, -0.04, 0.94), rot=(math.pi * 0.5, 0, 0), sides=8, col="#DFD0A4", col_hi="#FFF6DC", col_lo="#9E8E64")
    # Inkwell + angled white quill feather
    b.lathe([(0.055, 0.90), (0.05, 1.00), (0.03, 1.04)], center=(0.34, -0.14, 0.0), sides=8, col="#22242C", col_hi="#484E5E", col_lo="#0E1014", mat="polished")
    b.tube([(0.34, -0.14, 1.02), (0.48, -0.22, 1.32)], [0.015, 0.032], sides=5, col="#F5F2EA", col_hi="#FFFFFF", col_lo="#BEB8AC")
    # Stacked crimson & navy leather tomes on left
    b.box((-0.56, 0.10, 0.95), (0.30, 0.24, 0.09), col="#8A1E24", col_hi="#BC3840", col_lo="#4D0E12", rot=(0, 0, 0.14))
    b.box((-0.54, 0.10, 1.03), (0.28, 0.22, 0.08), col="#204894", col_hi="#4678CE", col_lo="#102652", rot=(0, 0, -0.18))
    # Brass candlestick + warm glowing flame!
    b.lathe([(0.08, 0.90), (0.03, 0.96), (0.03, 1.12)], center=(0.56, 0.18, 0.0), sides=8, col="#E2B228", col_hi="#FFE278", col_lo="#8F670C", mat="gold")
    b.lathe([(0.032, 1.10), (0.032, 1.28)], center=(0.56, 0.18, 0.0), sides=8, col="#F4EDE0", col_hi="#FFFFFF", col_lo="#BFB6A4")
    b.sphere((0.56, 0.18, 1.34), 0.04, 0.04, 0.075, subdiv=1, col="#FF8A18", col_hi="#FFF478", col_lo="#C83808", mat="emit_fire", unlit=True)
    return b


def build_rug_woven_oval():
    """29. Flat braided crimson-and-gold medieval oval cottage floor rug (2.2m x 1.5m x 0.04m)."""
    b = F2PBuilder("rug_woven_oval", default_mat="wood")
    b.lathe([(1.12, 0.0), (1.12, 0.025)], sides=20, scale_xy=(1.0, 0.68), col="#C49630", col_hi="#E8BE54", col_lo="#7A5A16")
    b.lathe([(0.96, 0.02), (0.96, 0.038)], sides=20, scale_xy=(1.0, 0.68), col="#8C1E26", col_hi="#B83640", col_lo="#4E0E14")
    b.lathe([(0.64, 0.03), (0.64, 0.046)], sides=18, scale_xy=(1.0, 0.68), col="#D4A63A", col_hi="#F5CE68", col_lo="#88641C")
    b.lathe([(0.44, 0.038), (0.44, 0.052)], sides=16, scale_xy=(1.0, 0.68), col="#6E1820", col_hi="#9A2A34", col_lo="#3B0B10")
    return b


def build_archery_target():
    """30. Wooden tripod stand holding concentric straw & red/blue/gold painted archery target w/ embedded arrows (1.65m tall)."""
    b = F2PBuilder("archery_target", default_mat="wood")
    oak, o_hi, o_lo = "#78522E", "#A47446", "#452C14"
    # Wooden tripod A-frame legs
    b.tube([(-0.46, -0.18, 0.0), (0.0, 0.02, 1.52)], [0.055, 0.045], sides=6, col=oak, col_hi=o_hi, col_lo=o_lo)
    b.tube([( 0.46, -0.18, 0.0), (0.0, 0.02, 1.52)], [0.055, 0.045], sides=6, col=oak, col_hi=o_hi, col_lo=o_lo)
    b.tube([( 0.0,  0.64, 0.0), (0.0, 0.02, 1.52)], [0.055, 0.045], sides=6, col=oak, col_hi=o_hi, col_lo=o_lo)
    # Thick woven straw target boss disc + painted bullseye rings facing -Y (+Z front)!
    tilt = (math.pi * 0.5 - 0.14, 0.0, 0.0)
    b.lathe([(0.56, -0.14), (0.56, 0.12)], center=(0.0, -0.06, 0.96), rot=tilt, sides=16, col="#C9A858", col_hi="#EED082", col_lo="#82682E")
    for r, z_off, col in [(0.48, 0.135, "#EFECE4"), (0.36, 0.145, "#245EC4"), (0.24, 0.155, "#CC2226"), (0.12, 0.165, "#F2C624")]:
        b.lathe([(r, 0.11), (r, z_off)], center=(0.0, -0.06, 0.96), rot=tilt, sides=16, col=col)
    # 2 embedded wooden arrows w/ white fletchings sticking cleanly out of the bullseye!
    for (ax, az, yaw) in [(0.04, 0.98, 0.12), (-0.18, 0.84, -0.18)]:
        b.tube([(ax, -0.20, az), (ax + yaw * 0.4, -0.66, az + 0.06)], [0.016, 0.016], sides=5, col="#8A5E34", col_hi="#B88450", col_lo="#4F341A")
        b.box((ax + yaw * 0.36, -0.60, az + 0.05), (0.09, 0.12, 0.04), col="#F2EFE8", col_hi="#FFFFFF", col_lo="#B8B2A6")
    return b


def build_combat_dummy():
    """31. Medieval melee training dummy stuffed w/ bound straw, leather tunic & iron bucket helm (1.85m tall)."""
    b = F2PBuilder("combat_dummy", default_mat="wood")
    oak, o_hi, o_lo = "#78522E", "#A47446", "#452C14"
    straw, st_hi, st_lo = "#D4B25C", "#F6D888", "#8A6E2E"
    # Heavy cross-timber base & central upright post + cross-arm pole
    b.box((0.0, 0.0, 0.06), (0.96, 0.18, 0.12), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.015)
    b.box((0.0, 0.0, 0.06), (0.18, 0.96, 0.12), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.015)
    b.tube([(0.0, 0.0, 0.08), (0.0, 0.0, 1.56)], [0.075, 0.065], sides=8, col=oak, col_hi=o_hi, col_lo=o_lo)
    b.tube([(-0.62, 0.0, 1.24), (0.62, 0.0, 1.24)], [0.055, 0.055], sides=6, col=oak, col_hi=o_hi, col_lo=o_lo)
    # Stuffed burlap/straw torso wrapped in stitched leather belt & battered iron pot-helm!
    b.lathe([(0.24, 0.62), (0.30, 1.02), (0.28, 1.42), (0.16, 1.50)], sides=10, col=straw, col_hi=st_hi, col_lo=st_lo)
    b.lathe([(0.32, 0.88), (0.32, 0.98)], sides=10, col="#5C381C", col_hi="#85542E", col_lo="#301C0C")
    b.lathe([(0.30, 1.18), (0.30, 1.28)], sides=10, col="#5C381C", col_hi="#85542E", col_lo="#301C0C")
    b.sphere((0.0, 0.0, 1.66), 0.18, 0.18, 0.20, subdiv=2, col=straw, col_hi=st_hi, col_lo=st_lo)
    b.lathe([(0.21, 1.66), (0.20, 1.88), (0.16, 1.92)], sides=10, col="#5C626E", col_hi="#8C94A4", col_lo="#2E323A", mat="iron")
    return b


def build_stocks_pillory():
    """32. Medieval oak village pillory stocks w/ iron hinge straps & neck/wrist cutouts (1.6m wide x 1.5m tall)."""
    b = F2PBuilder("stocks_pillory", default_mat="wood")
    oak, o_hi, o_lo = "#744E2A", "#9E7042", "#422A14"
    iron, i_hi, i_lo = "#3E424C", "#6E7686", "#1C1E24"
    # Stepped wooden pillory platform + twin heavy upright beams
    b.box((0.0, 0.0, 0.07), (1.68, 0.92, 0.14), col="#634224", col_hi=o_hi, col_lo=o_lo, bevel=0.02)
    for sx in (-0.68, 0.68):
        b.box((sx, 0.0, 0.78), (0.16, 0.18, 1.42), col=oak, col_hi=o_hi, col_lo=o_lo, bevel=0.015)
        b.tube([(sx, 0.0, 0.52), (sx, 0.36, 0.14)], [0.055, 0.055], sides=6, col=oak, col_hi=o_hi, col_lo=o_lo)
        b.tube([(sx, 0.0, 0.52), (sx, -0.36, 0.14)], [0.055, 0.055], sides=6, col=oak, col_hi=o_hi, col_lo=o_lo)
    # Split upper & lower notched pillory boards + dark circular cutouts + forged iron clasp!
    b.box((0.0, 0.0, 1.04), (1.36, 0.12, 0.22), col="#8A6038", col_hi="#B58454", col_lo=o_lo, bevel=0.01)
    b.box((0.0, 0.0, 1.32), (1.36, 0.12, 0.22), col="#8A6038", col_hi="#B58454", col_lo=o_lo, bevel=0.01)
    for hx, r in [(0.0, 0.11), (-0.38, 0.07), (0.38, 0.07)]:
        b.lathe([(r, -0.07), (r, 0.07)], center=(hx, 0.0, 1.18), rot=(math.pi * 0.5, 0, 0), sides=10, col="#1E1812", col_hi="#2C241B", col_lo="#0C0906", unlit=True)
    b.box((0.64, -0.08, 1.18), (0.14, 0.06, 0.34), col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron")
    return b


def build_cabbage_patch():
    """33. Lush cluster of 4 round leafy green OSRS cabbages growing in tilled dark farm soil (1.15m x 1.15m)."""
    b = F2PBuilder("cabbage_patch", default_mat="foliage")
    soil, so_hi, so_lo = "#5A422B", "#7A5C3E", "#332416"
    b.lathe([(0.62, 0.0), (0.58, 0.08), (0.48, 0.12)], sides=10, col=soil, col_hi=so_hi, col_lo=so_lo, rib_amp=0.08, rib_freq=5, mat="stone")
    for idx, (cx, cy, r) in enumerate([(-0.24, -0.20, 0.22), (0.24, -0.18, 0.21), (-0.18, 0.24, 0.20), (0.22, 0.22, 0.22)]):
        b.sphere((cx, cy, 0.10), r, r, r * 0.92, subdiv=2, seed=410 + idx, col="#56A238", col_hi="#8EE664", col_lo="#285C18", disp=0.10, flat_bottom=True, mat="foliage")
        for k in range(4):
            a = k * (math.pi * 0.5) + idx * 0.6
            b.sphere((cx + math.cos(a) * r * 0.68, cy + math.sin(a) * r * 0.68, 0.16), r * 0.55, r * 0.42, r * 0.36, subdiv=1, seed=420 + k, col="#3F8428", col_hi="#6CC44A", col_lo="#1D4712", mat="foliage")
    return b


def build_onion_patch():
    """34. Cluster of sprouting green onion shoots & golden onion bulbs peeking from tilled soil (1.05m x 1.05m)."""
    b = F2PBuilder("onion_patch", default_mat="foliage")
    b.lathe([(0.56, 0.0), (0.52, 0.07), (0.42, 0.11)], sides=10, col="#5A422B", col_hi="#7A5C3E", col_lo="#332416", rib_amp=0.08, rib_freq=5, mat="stone")
    for idx, (ox, oy) in enumerate([(-0.22, -0.18), (0.20, -0.20), (-0.16, 0.22), (0.22, 0.18), (0.0, 0.0)]):
        b.sphere((ox, oy, 0.09), 0.14, 0.14, 0.12, subdiv=1, seed=450 + idx, col="#D6B26C", col_hi="#FCE09E", col_lo="#8C6A32", flat_bottom=True, mat="wood")
        for k in range(3):
            a = k * (2.0 * math.pi / 3.0) + idx
            ca, sa = math.cos(a), math.sin(a)
            b.tube([(ox, oy, 0.16), (ox + ca * 0.08, oy + sa * 0.08, 0.44), (ox + ca * 0.16, oy + sa * 0.16, 0.58)], [0.036, 0.024, 0.008], sides=5, col="#4A9834", col_hi="#80D85E", col_lo="#225216", mat="foliage")
    return b


def build_potato_patch():
    """35. Bushy leafy green potato plants w/ tiny white/yellow blossoms growing in raised tilled furrow rows (1.15m x 1.15m)."""
    b = F2PBuilder("potato_patch", default_mat="foliage")
    for sy in (-0.28, 0.28):
        b.box((0.0, sy, 0.07), (1.08, 0.36, 0.14), col="#5A422B", col_hi="#7A5C3E", col_lo="#332416", taper_y=0.72, bevel=0.03, mat="stone")
        for sx in (-0.32, 0.02, 0.34):
            b.sphere((sx, sy, 0.14), 0.22, 0.20, 0.22, subdiv=2, seed=int((sx + 2) * 50 + (sy + 2) * 10), col="#3E822C", col_hi="#6EC052", col_lo="#1D4814", disp=0.18, flat_bottom=True, mat="foliage")
            b.sphere((sx + 0.06, sy - 0.04, 0.36), 0.05, 0.05, 0.04, subdiv=1, col="#F5F0D8", col_hi="#FFFFFF", col_lo="#C4BEA4", mat="foliage")
    return b


def build_mining_cart_rails():
    """36. Iron-banded wooden Dwarven Mine ore cart heaped w/ gleaming coal & iron ore on timber-tie steel rails (2.1m x 1.2m)."""
    b = F2PBuilder("mining_cart_rails", default_mat="wood")
    oak, o_hi, o_lo = "#744E2A", "#9E7042", "#422A14"
    iron, i_hi, i_lo = "#464C58", "#7A8496", "#20232A"
    # Timber sleepers + twin steel rails resting cleanly on ground (Z: 0 -> 0.08m)
    for rx in (-0.88, -0.44, 0.0, 0.44, 0.88):
        b.box((rx, 0.0, 0.03), (0.14, 1.12, 0.06), col="#5A3C20", col_hi=o_hi, col_lo=o_lo)
    for ry in (-0.38, 0.38):
        b.box((0.0, ry, 0.075), (2.06, 0.06, 0.05), col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron")
    # 4 flanged iron mine-cart wheels + flared trapezoidal oak hopper w/ iron rim straps!
    for wx in (-0.42, 0.42):
        for wy in (-0.38, 0.38):
            b.lathe([(0.16, -0.04), (0.16, 0.04)], center=(wx, wy, 0.24), rot=(math.pi * 0.5, 0, 0), sides=10, col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron")
    b.box((0.0, 0.0, 0.62), (1.18, 0.72, 0.62), col=oak, col_hi=o_hi, col_lo=o_lo, taper_x=1.22, taper_y=1.22, bevel=0.02)
    b.box((0.0, 0.0, 0.90), (1.46, 0.90, 0.07), col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron")
    # Heaped jagged coal & iron ore chunks overflowing the cart!
    for idx, (ox, oy, oz, c) in enumerate([
        (0.0, 0.0, 0.98, "#2C2B32"), (-0.34, 0.12, 0.94, "#684B3B"), (0.36, -0.10, 0.94, "#3A3A44"),
        (-0.14, -0.18, 0.96, "#88644E"), (0.20, 0.18, 0.95, "#24242A"),
    ]):
        b.sphere((ox, oy, oz), 0.24, 0.20, 0.18, subdiv=1, seed=520 + idx, col=c, disp=0.20, mat="stone", smooth=False)
    return b


# ===========================================================================
# GROUP 5: 8 F2P QUEST & DUNGEON INTERACTABLES (ALL < 2.5m TALL!)
# ===========================================================================

def build_drain_grate():
    """37. Recessed stone-ringed heavy iron street drain grate (Varrock Palace Demon Slayer!, 0.95m x 0.95m x 0.12m)."""
    b = F2PBuilder("drain_grate", default_mat="stone")
    iron, i_hi, i_lo = "#3A3E48", "#687082", "#181A20"
    b.box((0.0, 0.0, 0.05), (0.94, 0.94, 0.10), col="#7D8086", col_hi="#A2A6AE", col_lo="#484A50", bevel=0.02)
    b.box((0.0, 0.0, 0.07), (0.68, 0.68, 0.08), col="#0E1014", col_hi="#181C22", col_lo="#040507", unlit=True)
    # 6 heavy forged iron drain bars + outer iron frame
    for bx in (-0.28, -0.17, -0.06, 0.06, 0.17, 0.28):
        b.box((bx, 0.0, 0.105), (0.045, 0.70, 0.045), col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron")
    for by in (-0.34, 0.34):
        b.box((0.0, by, 0.105), (0.72, 0.05, 0.05), col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron")
    return b


def build_wall_lever():
    """38. Heavy forged iron mechanical switch pedestal w/ wooden-grip pull lever (Ernest the Chicken Draynor basement!)."""
    b = F2PBuilder("wall_lever", default_mat="stone")
    iron, i_hi, i_lo = "#424652", "#747B8E", "#1E2026"
    # Stone floor/wall mounting plinth + iron ratchet gear housing + angled pull lever w/ red-painted handle!
    b.box((0.0, 0.0, 0.28), (0.56, 0.44, 0.56), col="#6E7078", col_hi="#9498A2", col_lo="#3E4046", bevel=0.025)
    b.box((0.0, 0.0, 0.64), (0.42, 0.28, 0.24), col=iron, col_hi=i_hi, col_lo=i_lo, bevel=0.02, mat="iron")
    b.box((0.0, 0.0, 0.76), (0.08, 0.24, 0.04), col="#121418", col_hi="#1E2026", col_lo="#060709", unlit=True)
    b.tube([(0.0, 0.0, 0.66), (0.0, -0.34, 1.30)], [0.036, 0.032], sides=6, col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron")
    b.sphere((0.0, -0.36, 1.34), 0.095, 0.095, 0.095, subdiv=2, col="#C42828", col_hi="#F55C5C", col_lo="#6E1010", mat="polished")
    return b


def build_stronghold_gate():
    """39. Eerie twin-pillar Stronghold of Security vault archway w/ glowing skull keystone & barred double gates (2.4m tall)."""
    b = F2PBuilder("stronghold_gate", default_mat="stone")
    dark, d_hi, d_lo = "#4A4C54", "#707480", "#24262C"
    iron, i_hi, i_lo = "#363A44", "#646C7C", "#16181E"
    for sx in (-0.98, 0.98):
        b.box((sx, 0.0, 1.15), (0.46, 0.48, 2.30), col=dark, col_hi=d_hi, col_lo=d_lo, bevel=0.03)
    b.box((0.0, 0.0, 2.26), (2.46, 0.54, 0.36), col=dark, col_hi=d_hi, col_lo=d_lo, bevel=0.03)
    # Carved ivory skull keystone w/ glowing emerald/cyan security eyes!
    b.sphere((0.0, -0.26, 2.28), 0.22, 0.16, 0.24, subdiv=2, col="#CFC8B6", col_hi="#F2ECE0", col_lo="#847D6E")
    for ex in (-0.08, 0.08):
        b.sphere((ex, -0.40, 2.30), 0.045, 0.04, 0.045, subdiv=1, col="#40F068", col_hi="#B8FFC8", col_lo="#168830", mat="emit_green", unlit=True)
    # Iron barred vault doors
    for bx in (-0.64, -0.38, -0.12, 0.12, 0.38, 0.64):
        b.box((bx, 0.0, 1.04), (0.06, 0.06, 2.04), col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron")
    for bz in (0.36, 1.04, 1.72):
        b.box((0.0, 0.0, bz), (1.56, 0.08, 0.08), col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron")
    return b


def build_stronghold_chest():
    """40. Massive iron-and-gold bound Stronghold of Security floor reward treasure chest (1.35m x 0.95m)."""
    b = F2PBuilder("stronghold_chest", default_mat="wood")
    wood, w_hi, w_lo = "#483222", "#6E4E36", "#24180E"
    iron, i_hi, i_lo = "#3A3E48", "#687082", "#181A20"
    gold, g_hi, g_lo = "#E6B628", "#FFE680", "#91680C"
    b.box((0.0, 0.0, 0.07), (1.36, 0.88, 0.14), col="#5A5C64", col_hi="#80848E", col_lo="#303238", bevel=0.02, mat="stone")
    b.box((0.0, 0.0, 0.42), (1.22, 0.76, 0.56), col=wood, col_hi=w_hi, col_lo=w_lo, bevel=0.02)
    b.box((0.0, 0.0, 0.80), (1.24, 0.78, 0.24), col=wood, col_hi=w_hi, col_lo=w_lo, taper_y=0.68, bevel=0.025)
    for sx in (-0.56, -0.24, 0.24, 0.56):
        b.box((sx, 0.0, 0.54), (0.08, 0.80, 0.80), col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron")
    # Glowing golden security seal crest on front
    b.box((0.0, -0.40, 0.64), (0.28, 0.06, 0.30), col=gold, col_hi=g_hi, col_lo=g_lo, bevel=0.015, mat="gold")
    b.sphere((0.0, -0.44, 0.64), 0.08, 0.04, 0.08, subdiv=1, col="#FFE052", col_hi="#FFF8B0", col_lo="#C4840C", mat="emit_gold", unlit=True)
    return b


def build_witch_shelf_ingredients():
    """41. Crooked gothic alchemy shelf packed w/ glowing eye-of-newt jars, purple potions & skull (Witch's Potion!, 2.05m tall)."""
    b = F2PBuilder("witch_shelf_ingredients", default_mat="wood")
    wood, w_hi, w_lo = "#483226", "#6C4C3A", "#241812"
    b.box((0.0, 0.18, 1.00), (1.36, 0.06, 2.00), col="#36241B", col_hi=w_hi, col_lo=w_lo)
    for sx in (-0.66, 0.66):
        b.box((sx, 0.0, 1.00), (0.08, 0.42, 2.00), col=wood, col_hi=w_hi, col_lo=w_lo, bevel=0.01)
    for sz in (0.14, 0.72, 1.32, 1.94):
        b.box((0.0, 0.0, sz), (1.38, 0.44, 0.06), col=wood, col_hi=w_hi, col_lo=w_lo)
    # Glowing eerie alchemy potion flasks (green & purple!)
    for bx, mat_k, c in [(-0.40, "emit_green", "#42F068"), (-0.12, "emit_purple", "#A842F5"), (0.22, "emit_green", "#36DC58"), (0.46, "emit_purple", "#9836E8")]:
        b.lathe([(0.09, 0.75), (0.11, 0.90), (0.04, 1.06)], center=(bx, -0.02, 0.0), sides=8, col=c, mat=mat_k, unlit=True)
    # Skull + eye-of-newt jar + stacked black grimoires on upper shelf!
    b.sphere((-0.36, -0.02, 1.48), 0.14, 0.14, 0.14, subdiv=1, col="#DCD4C0", col_hi="#FAF4E6", col_lo="#948B76", mat="stone")
    b.lathe([(0.11, 1.35), (0.11, 1.62)], center=(0.04, -0.02, 0.0), sides=8, col="#84C8D8", col_hi="#D4F8FF", col_lo="#427C8C", mat="polished")
    b.sphere((0.04, -0.02, 1.48), 0.065, 0.065, 0.065, subdiv=1, col="#FFE852", col_hi="#FFFFFF", col_lo="#C88A10", mat="emit_gold", unlit=True)
    b.box((0.42, -0.02, 1.46), (0.26, 0.24, 0.24), col="#261C2C", col_hi="#4A3856", col_lo="#120C14")
    return b


def build_prison_cell_bars():
    """42. Forged wrought-iron jail cell barred wall panel w/ heavy central lockbox (Port Sarim / Draynor / Prince Ali, 2.0m x 2.4m)."""
    b = F2PBuilder("prison_cell_bars", default_mat="iron")
    iron, i_hi, i_lo = "#3A3E48", "#6C7486", "#181A20"
    # Top, bottom & mid steel header rails
    for bz in (0.06, 1.22, 2.38):
        b.box((0.0, 0.0, bz), (2.02, 0.10, 0.10), col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron")
    # 9 vertical wrought-iron prison bars
    for i in range(9):
        bx = -0.92 + i * 0.23
        b.box((bx, 0.0, 1.22), (0.055, 0.055, 2.36), col=iron, col_hi=i_hi, col_lo=i_lo, mat="iron")
    # Heavy iron padlock plate in center
    b.box((0.12, -0.06, 1.22), (0.22, 0.08, 0.26), col="#2C3038", col_hi="#586070", col_lo="#121418", bevel=0.015, mat="iron")
    b.box((0.12, -0.105, 1.20), (0.04, 0.02, 0.09), col="#0A0B0E", col_hi="#14161C", col_lo="#040506", unlit=True)
    return b


def build_pirate_chest_buried():
    """43. Half-unearthed iron-bound pirate treasure chest nestled in freshly dug dirt mound (Pirate's Treasure Falador Park!)."""
    b = F2PBuilder("pirate_chest_buried", default_mat="wood")
    soil, so_hi, so_lo = "#5C4228", "#82603C", "#342212"
    wood, w_hi, w_lo = "#6A3E20", "#965C34", "#3A200E"
    gold, g_hi, g_lo = "#E5B428", "#FFE278", "#91680C"
    # Freshly excavated earthen mound ring surrounding the half-buried chest
    b.lathe([(0.92, 0.0), (0.84, 0.18), (0.64, 0.34), (0.36, 0.24)], sides=12, col=soil, col_hi=so_hi, col_lo=so_lo, rib_amp=0.14, rib_freq=6, mat="stone")
    # Tilted weathered pirate treasure chest emerging from the soil at an angle!
    rot_c = (0.18, -0.22, 0.30)
    b.box((0.0, 0.0, 0.38), (0.94, 0.62, 0.44), col=wood, col_hi=w_hi, col_lo=w_lo, rot=rot_c, bevel=0.02)
    b.box((0.0, 0.0, 0.64), (0.96, 0.64, 0.20), col=wood, col_hi=w_hi, col_lo=w_lo, rot=rot_c, taper_y=0.68, bevel=0.02)
    b.box((0.0, -0.28, 0.56), (0.18, 0.08, 0.20), col=gold, col_hi=g_hi, col_lo=g_lo, rot=rot_c, mat="gold")
    for ox, oy in [(-0.48, -0.42), (0.52, -0.28), (0.14, -0.58)]:
        b.sphere((ox, oy, 0.0), 0.11, 0.09, 0.07, subdiv=1, seed=610, col=soil, col_hi=so_hi, col_lo=so_lo, flat_bottom=True, mat="stone")
    return b


def build_barronite_rock():
    """44. Craggy dark volcanic Camdozaal rock vein studded w/ shimmering violet-lavender Barronite crystals (Below Ice Mountain!)."""
    b = F2PBuilder("barronite_rock", default_mat="stone")
    rock, r_hi, r_lo = "#484652", "#6E6A7C", "#24222A"
    # Jagged low-poly dark cavern boulder base
    b.sphere((0.0, 0.0, 0.0), 0.68, 0.64, 0.54, subdiv=2, seed=777, col=rock, col_hi=r_hi, col_lo=r_lo, disp=0.22, flat_bottom=True, mat="stone", smooth=False)
    # Protruding glowing violet-lavender Barronite crystal clusters bursting out!
    for pos, rad, h, rot in [
        ((0.0, 0.0, 0.56),    0.18, 0.72, (0.08, -0.10, 0.2)),
        ((-0.28, -0.18, 0.42), 0.14, 0.54, (-0.36, -0.28, 0.6)),
        ((0.30, -0.12, 0.44),  0.14, 0.52, (-0.28, 0.34, 1.1)),
        ((0.06, 0.28, 0.46),   0.13, 0.48, (0.38, 0.12, -0.5)),
    ]:
        b.crystal(pos, radius=rad, height=h, sides=6, rot=rot, col="#A858F8", col_hi="#F0CCFF", col_lo="#581EA8", mat="emit_purple", unlit=True)
    return b


# ===========================================================================
# GROUP 6: 3 AMBIENT NATURE & WILDLIFE PROPS
# ===========================================================================

def build_lily_pad():
    """45. Cluster of flat notched emerald lily pads w/ blooming pale pink water-lily lotus flower (ponds & Lumbridge Swamp!)."""
    b = F2PBuilder("lily_pad", default_mat="foliage")
    pad1, p1_hi, p1_lo = "#2E8434", "#5CC25A", "#164A1A"
    pad2, p2_hi, p2_lo = "#3A983C", "#70D866", "#1C5820"
    for cx, cy, r, c in [(0.0, 0.0, 0.42, (pad1, p1_hi, p1_lo)), (-0.42, 0.24, 0.28, (pad2, p2_hi, p2_lo)), (0.36, -0.26, 0.26, (pad2, p2_hi, p2_lo))]:
        b.lathe([(r, 0.0), (r, 0.032)], center=(cx, cy, 0.0), sides=12, col=c[0], col_hi=c[1], col_lo=c[2], mat="foliage")
    # Blooming pale-pink lotus petals crowning the main lily pad!
    for k in range(6):
        a = k * (math.pi / 3.0)
        b.box((math.cos(a) * 0.10, math.sin(a) * 0.10, 0.09), (0.14, 0.07, 0.08), col="#F4A8C0", col_hi="#FFE0EC", col_lo="#B86480", rot=(0.0, -0.45, a), mat="foliage")
    b.sphere((0.0, 0.0, 0.10), 0.07, 0.07, 0.06, subdiv=1, col="#F5D232", col_hi="#FFF688", col_lo="#B08A10", mat="foliage")
    return b


def build_bee_swarm_flowers():
    """46. Sunlit wildflower clover tuft w/ hovering golden-and-black bumblebees suspended gently above the blossoms!"""
    b = F2PBuilder("bee_swarm_flowers", default_mat="foliage")
    # Lush clover leaf cluster + 5 vibrant meadow blossoms
    b.sphere((0.0, 0.0, 0.0), 0.44, 0.42, 0.16, subdiv=1, seed=810, col="#36842C", col_hi="#62BE52", col_lo="#1B4A14", disp=0.14, flat_bottom=True, mat="foliage")
    for idx, (fx, fy, fc) in enumerate([(-0.22, -0.14, "#F5D428"), (0.20, -0.16, "#E8649C"), (0.0, 0.20, "#F5F2EA"), (-0.18, 0.18, "#6AB4F5"), (0.24, 0.14, "#F5D428")]):
        b.tube([(fx, fy, 0.08), (fx, fy, 0.34)], [0.022, 0.018], sides=4, col="#2E7424", col_hi="#54AE44", col_lo="#163E12", mat="foliage")
        b.sphere((fx, fy, 0.37), 0.085, 0.085, 0.055, subdiv=1, col=fc, mat="foliage")
    # 3 charming hovering yellow-and-black striped round bumblebees w/ crisp pale wings buzzing above the flowers!
    for bx, by, bz, yaw in [(-0.18, -0.06, 0.72, 0.4), (0.22, 0.10, 0.86, -0.8), (0.02, -0.18, 0.96, 1.2)]:
        b.sphere((bx, by, bz), 0.072, 0.048, 0.048, subdiv=1, col="#F5CE24", col_hi="#FFF682", col_lo="#A8820C", mat="foliage")
        b.lathe([(0.050, -0.016), (0.050, 0.016)], center=(bx, by, bz), rot=(0.0, math.pi * 0.5, yaw), sides=8, col="#18181C", col_hi="#2C2C34", col_lo="#08080A", mat="wood")
        for s in (-1, 1):
            b.box((bx, by + s * 0.045, bz + 0.045), (0.05, 0.075, 0.012), col="#E8F4FF", col_hi="#FFFFFF", col_lo="#B0C4D8", rot=(s * 0.35, 0, yaw), mat="polished")
    return b


def build_mole_hill():
    """47. Freshly dug conical dark-earth Falador Park Giant Mole mound w/ dark burrow entrance & scattered clods (1.35m)."""
    b = F2PBuilder("mole_hill", default_mat="stone")
    soil, so_hi, so_lo = "#5A4228", "#7E5E3C", "#302214"
    b.lathe([(0.70, 0.0), (0.62, 0.18), (0.44, 0.42), (0.28, 0.56), (0.22, 0.52)], sides=12, col=soil, col_hi=so_hi, col_lo=so_lo, rib_amp=0.12, rib_freq=6, mat="stone")
    b.lathe([(0.22, 0.48), (0.22, 0.54)], sides=10, col="#120E0A", col_hi="#1E1812", col_lo="#060402", unlit=True)
    for k in range(6):
        a = k * (math.pi / 3.0) + 0.3
        b.sphere((math.cos(a) * 0.64, math.sin(a) * 0.64, 0.0), 0.14, 0.11, 0.09, subdiv=1, seed=860 + k, col=soil, col_hi=so_hi, col_lo=so_lo, disp=0.16, flat_bottom=True, mat="stone")
    return b


# ===========================================================================
# GROUP 7: WAVE 4 ICONIC BONUS HERO PROPS (4 MODELS)
# ===========================================================================

def build_barrows_sarcophagus():
    """48. Ancient Morytania Barrows Brother carved granite sarcophagus w/ glowing spectral seam, skull pilasters & stone effigy lid (2.2m x 1.2m x 1.15m)."""
    b = F2PBuilder("barrows_sarcophagus", default_mat="stone")
    gran, gr_hi, gr_lo = "#52575C", "#747B82", "#2C3034"
    dark, dk_hi, dk_lo = "#3B4044", "#585E64", "#1D2024"
    moss, ms_hi, ms_lo = "#485E4B", "#6A866E", "#263628"
    ecto, ec_hi, ec_lo = "#3CE88A", "#A8FFCC", "#168046"
    iron, ir_hi, ir_lo = "#3A3E46", "#6A7280", "#181A1F"
    # Stepped 2-tier weathered granite crypt plinth
    b.box((0.0, 0.0, 0.09), (2.22, 1.20, 0.18), col=dark, col_hi=dk_hi, col_lo=dk_lo, bevel=0.025)
    b.box((0.0, 0.0, 0.23), (2.06, 1.06, 0.12), col=gran, col_hi=gr_hi, col_lo=gr_lo, bevel=0.02)
    # Heavy tapered granite tomb body w/ carved recessed gothic side panels & mossy base patina
    b.box((0.0, 0.0, 0.56), (1.92, 0.92, 0.56), col=gran, col_hi=gr_hi, col_lo=gr_lo, taper_x=1.04, taper_y=1.04, bevel=0.025)
    for sy in (-0.47, 0.47):
        for ox in (-0.54, 0.0, 0.54):
            b.box((ox, sy, 0.55), (0.34, 0.06, 0.38), col=dark, col_hi=dk_hi, col_lo=dk_lo)
    # 4 corner pilasters crowned w/ carved stone skull bosses
    for sx in (-0.93, 0.93):
        for sy in (-0.45, 0.45):
            b.box((sx, sy, 0.56), (0.18, 0.18, 0.62), col=moss, col_hi=ms_hi, col_lo=ms_lo, bevel=0.015)
            b.sphere((sx, sy, 0.90), 0.095, 0.095, 0.085, subdiv=1, col="#9CA09C", col_hi="#C8CCC6", col_lo="#525652")
    # Eerie glowing spectral Barrows ecto-green mist seam peeking beneath the heavy stone lid!
    b.box((0.0, 0.0, 0.85), (1.88, 0.88, 0.055), col=ecto, col_hi=ec_hi, col_lo=ec_lo, mat="emit_green", unlit=True)
    # Heavy stepped & pitched granite sarcophagus lid (slightly shifted ajar for Barrows dread!)
    b.box((0.02, 0.01, 0.96), (2.04, 1.04, 0.16), col="#60666C", col_hi="#868E96", col_lo=dk_lo, bevel=0.025)
    b.box((0.02, 0.01, 1.07), (1.82, 0.82, 0.10), col=gran, col_hi=gr_hi, col_lo=gr_lo, taper_x=0.88, taper_y=0.76, bevel=0.02)
    # Sculpted stone warrior-sword & Barrows helm effigy relief along the lid crest
    b.box((0.04, 0.01, 1.14), (1.28, 0.14, 0.06), col="#7C8288", col_hi="#A6AEB6", col_lo="#44484E", bevel=0.01)
    b.box((-0.34, 0.01, 1.14), (0.14, 0.46, 0.06), col="#7C8288", col_hi="#A6AEB6", col_lo="#44484E", bevel=0.01)
    b.sphere((-0.64, 0.01, 1.14), 0.14, 0.16, 0.09, subdiv=1, col="#848A90", col_hi="#B0B8C0", col_lo="#4A4E54")
    # Forged iron pull rings on head & foot ends
    for sx in (-1.01, 1.01):
        b.box((sx, 0.0, 0.56), (0.06, 0.18, 0.18), col=iron, col_hi=ir_hi, col_lo=ir_lo, mat="iron")
    return b


def build_dramen_tree():
    """49. Iconic Entrana / Zanaris pale silver-white gnarled Dramen Tree w/ twisting roots & ethereal silver-mint foliage (3.1m x 3.9m)."""
    b = F2PBuilder("dramen_tree", default_mat="wood")
    bark, bk_hi, bk_lo = "#CBC7BC", "#EFECE2", "#78746A"
    moss, ms_hi, ms_lo = "#487458", "#72AA84", "#24402E"
    leaf, l_hi, l_lo = "#6EB496", "#ADEED2", "#346652"
    glow, gl_hi, gl_lo = "#7EF6FF", "#D8FFFF", "#2CA4BC"
    # Mossy turf root mound at ground
    b.lathe([(0.96, 0.0), (0.82, 0.12), (0.56, 0.22)], sides=10, col=moss, col_hi=ms_hi, col_lo=ms_lo, mat="foliage")
    # 5 twisting pale silver-ivory root tendrils gripping the mound
    for k in range(5):
        a = k * (2.0 * math.pi / 5.0) + 0.18
        ca, sa = math.cos(a), math.sin(a)
        b.tube(
            [(ca * 0.24, sa * 0.24, 0.88), (ca * 0.64, sa * 0.64, 0.36), (ca * 1.08, sa * 1.08, 0.05)],
            [0.20, 0.14, 0.055], sides=6, col=bark, col_hi=bk_hi, col_lo=bk_lo, mat="wood",
        )
    # Dramatically twisting gnarled pale Dramen trunk (S-curve silver birch silhouette!)
    trunk_pts = [(0.0, 0.0, 0.08), (0.08, -0.06, 0.82), (-0.10, 0.08, 1.66), (0.04, 0.04, 2.48)]
    b.tube(trunk_pts, [0.46, 0.36, 0.30, 0.24], sides=9, col=bark, col_hi=bk_hi, col_lo=bk_lo, mat="wood")
    # 4 crooked outstretched pale boughs + ethereal silver-mint canopy clouds + tiny glowing moonlit blossoms!
    boughs = [
        (0.35,  1.22, 3.06, 0.86, 0.60, 910),
        (1.85,  1.15, 3.20, 0.82, 0.56, 911),
        (3.45,  1.26, 2.94, 0.88, 0.58, 912),
        (5.00,  1.12, 3.12, 0.80, 0.56, 913),
    ]
    for ang, dist, zh, rx, rz, sd in boughs:
        ca, sa = math.cos(ang), math.sin(ang)
        b.tube(
            [(0.04, 0.04, 2.24), (ca * dist * 0.55, sa * dist * 0.55, zh - 0.34), (ca * dist, sa * dist, zh)],
            [0.18, 0.12, 0.07], sides=6, col=bark, col_hi=bk_hi, col_lo=bk_lo, mat="wood",
        )
        # Organic upward-forking pale Dramen sub-branch supporting secondary foliage puff
        sub_a = ang + 0.52
        b.tube(
            [(ca * dist * 0.52, sa * dist * 0.52, zh - 0.34), (math.cos(sub_a) * (dist * 0.96), math.sin(sub_a) * (dist * 0.96), zh - 0.14)],
            [0.08, 0.045], sides=5, col=bark, col_hi=bk_hi, col_lo=bk_lo, mat="wood",
        )
        b.sphere((ca * dist, sa * dist, zh + 0.24), rx, rx * 0.94, rz, subdiv=2, seed=sd, col=leaf, col_hi=l_hi, col_lo=l_lo, disp=0.14, mat="foliage")
        b.sphere((math.cos(sub_a) * (dist * 0.95), math.sin(sub_a) * (dist * 0.95), zh + 0.04), 0.54, 0.52, 0.42, subdiv=2, seed=sd + 20, col="#5EA486", col_hi=l_hi, col_lo=l_lo, disp=0.12, mat="foliage")
        # Glowing pale-cyan moonlit spirit blossom orb tucked cleanly on outer canopy rim
        b.sphere((ca * (dist + 0.32), sa * (dist + 0.32), zh + 0.16), 0.085, 0.085, 0.085, subdiv=1, col=glow, col_hi=gl_hi, col_lo=gl_lo, mat="emit_cyan", unlit=True)
    # High crowning ethereal silver-mint Dramen canopy cloud
    b.sphere((0.0, 0.0, 3.48), 1.10, 1.06, 0.68, subdiv=2, seed=915, col="#7EC4A6", col_hi="#C0F8E0", col_lo=l_lo, disp=0.14, mat="foliage")
    b.sphere((0.18, -0.14, 3.98), 0.085, 0.085, 0.085, subdiv=1, col=glow, col_hi=gl_hi, col_lo=gl_lo, mat="emit_cyan", unlit=True)
    return b


def build_kbd_lever():
    """50. Wilderness Lava Maze / KBD Lair dark basalt pedestal + chained forged-iron lever crowned w/ glowing dragon-fire pommel (0.86m x 1.56m)."""
    b = F2PBuilder("kbd_lever", default_mat="stone")
    basalt, bs_hi, bs_lo = "#2E2B32", "#4E4954", "#151318"
    iron, ir_hi, ir_lo = "#3A3E46", "#6C7484", "#181A1F"
    gold, g_hi, g_lo = "#E0A824", "#FFE270", "#8A5E0A"
    fire, f_hi, f_lo = "#FF4C14", "#FFF066", "#A61804"
    # Heavy octagonal charred volcanic basalt plinth w/ bolted iron collar
    b.lathe([(0.44, 0.0), (0.42, 0.16), (0.34, 0.24), (0.30, 0.78), (0.36, 0.86)], sides=8, col=basalt, col_hi=bs_hi, col_lo=bs_lo, mat="stone")
    b.lathe([(0.38, 0.84), (0.38, 0.92)], sides=8, col=iron, col_hi=ir_hi, col_lo=ir_lo, mat="iron")
    # Forged iron shield bezel framing 3 glowing molten dragon-claw rune slashes on front (-Y) face!
    b.box((0.0, -0.31, 0.54), (0.32, 0.05, 0.36), col=iron, col_hi=ir_hi, col_lo=ir_lo, bevel=0.012, mat="iron")
    for ox, zh in ((-0.085, 0.20), (0.0, 0.26), (0.085, 0.20)):
        b.box((ox, -0.34, 0.54), (0.042, 0.03, zh), col=fire, col_hi=f_hi, col_lo=f_lo, rot=(0.0, 0.12, 0.0), mat="emit_fire", unlit=True)
    # 8 corner iron rivet studs around pedestal base
    for k in range(8):
        a = k * (math.pi * 0.25)
        b.sphere((math.cos(a) * 0.37, math.sin(a) * 0.37, 0.20), 0.055, 0.055, 0.042, subdiv=1, col=iron, col_hi=ir_hi, col_lo=ir_lo, mat="iron")
    # Forged-iron slotted fulcrum cradle cheeks + horizontal gilded axle pin
    for sx in (-0.11, 0.11):
        b.box((sx, 0.0, 1.02), (0.06, 0.34, 0.24), col=iron, col_hi=ir_hi, col_lo=ir_lo, bevel=0.01, mat="iron")
    b.tube([(-0.18, 0.0, 1.04), (0.18, 0.0, 1.04)], [0.042, 0.042], sides=8, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    # Angled heavy iron pull lever shaft leaning invitingly forward (-Y) w/ crimson grip + clawed dragon-fire orb pommel!
    shaft = [(0.0, 0.0, 1.00), (0.0, -0.24, 1.38), (0.0, -0.34, 1.50)]
    b.tube(shaft, [0.036, 0.032, 0.028], sides=8, col=iron, col_hi=ir_hi, col_lo=ir_lo, mat="iron")
    b.tube([(0.0, -0.14, 1.22), (0.0, -0.26, 1.40)], [0.048, 0.046], sides=8, col="#8A1C1C", col_hi="#C43434", col_lo="#480A0A", mat="wood")
    # Molten dragon-eye glowing pommel orb hugged boldly by 4 golden dragon claws!
    b.sphere((0.0, -0.36, 1.55), 0.092, 0.092, 0.092, subdiv=2, col=fire, col_hi=f_hi, col_lo=f_lo, mat="emit_fire", unlit=True)
    for k in range(4):
        a = k * (math.pi * 0.5) + 0.4
        b.tube(
            [(0.0, -0.32, 1.45), (math.cos(a) * 0.11, -0.36 + math.sin(a) * 0.11, 1.55), (math.cos(a) * 0.08, -0.36 + math.sin(a) * 0.08, 1.63)],
            [0.028, 0.022, 0.010], sides=5, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold",
        )
    return b


def build_fairy_mushroom_ring():
    """51. Iconic Zanaris moonlit Fairy Ring: walkable lush ring surrounded by 10 sculpted spotted toadstools & glowing cyan-violet fairy mist (2.75m dia)."""
    b = F2PBuilder("fairy_mushroom_ring", default_mat="foliage")
    turf, tf_hi, tf_lo = "#2E6A4C", "#4FA678", "#183C2A"
    stem, st_hi, st_lo = "#E8E2D0", "#FFFBF0", "#A69E8A"
    cyan, cy_hi, cy_lo = "#4AE8FF", "#C4FCFF", "#1694B8"
    viol, vi_hi, vi_lo = "#B866FF", "#F0CEFF", "#6A24A8"
    # Low walkable moonlit mossy turf center disc (flat Z=0.025 so players stand cleanly inside!)
    b.lathe([(1.12, 0.0), (1.06, 0.026)], sides=16, col=turf, col_hi=tf_hi, col_lo=tf_lo, mat="foliage")
    # Luminous arcane cyan fairy-ring rune circle outlining the inner clearing!
    ring_pts = [(math.cos(2.0 * math.pi * i / 20) * 0.94, math.sin(2.0 * math.pi * i / 20) * 0.94, 0.042) for i in range(21)]
    b.tube(ring_pts, [0.028] * 21, sides=6, col=cyan, col_hi=cy_hi, col_lo=cy_lo, cap_start=False, cap_end=False, mat="emit_cyan", unlit=True)
    # 10 sculpted organic OSRS fairy toadstools circling the perimeter (alternating crimson-magenta & royal-violet spotted caps!)
    cap_palettes = [
        ("#C82A58", "#F75A88", "#741230"),
        ("#8438C8", "#BC74F8", "#481878"),
        ("#D43448", "#FF687A", "#7A1624"),
        ("#4C48D4", "#8684FF", "#26227A"),
    ]
    for k in range(10):
        a = k * (2.0 * math.pi / 10.0) + 0.14
        r_ring = 1.16 + (0.06 if k % 2 == 0 else -0.04)
        mx, my = math.cos(a) * r_ring, math.sin(a) * r_ring
        h = 0.34 + (k % 3) * 0.09
        cap_r = 0.21 + (k % 3) * 0.045
        lean_x = math.cos(a) * 0.05
        lean_y = math.sin(a) * 0.05
        # Curved organic ivory mushroom stem
        b.tube(
            [(mx, my, 0.0), (mx + lean_x * 0.5, my + lean_y * 0.5, h * 0.52), (mx + lean_x, my + lean_y, h)],
            [cap_r * 0.34, cap_r * 0.26, cap_r * 0.22], sides=7, col=stem, col_hi=st_hi, col_lo=st_lo, mat="wood",
        )
        # Wide sculpted domed toadstool cap w/ gills lip
        cm, chi, clo = cap_palettes[k % len(cap_palettes)]
        cx, cy = mx + lean_x, my + lean_y
        b.lathe(
            [(cap_r * 0.22, h - 0.02), (cap_r * 1.00, h), (cap_r * 0.92, h + cap_r * 0.36), (cap_r * 0.56, h + cap_r * 0.64), (0.01, h + cap_r * 0.74)],
            center=(cx, cy, 0.0), sides=10, col=cm, col_hi=chi, col_lo=clo, mat="polished",
        )
        # Crisp cream polka-dot toadstool spots sitting proudly on top of the domed cap!
        b.sphere((cx, cy, h + cap_r * 0.72), 0.052, 0.052, 0.028, subdiv=1, col="#FAF6EC", col_hi="#FFFFFF", col_lo="#C2BCA8", mat="wood")
        for s_idx in range(4):
            sa = a + s_idx * (math.pi * 0.5) + 0.35
            sr = cap_r * 0.58
            b.sphere((cx + math.cos(sa) * sr, cy + math.sin(sa) * sr, h + cap_r * 0.56), 0.046, 0.046, 0.032, subdiv=1, col="#FAF6EC", col_hi="#FFFFFF", col_lo="#C2BCA8", mat="wood")
        # Companion baby toadstool tucked beside alternating big mushrooms
        if k % 2 == 0:
            ba = a + 0.22
            bx, by = math.cos(ba) * (r_ring + 0.14), math.sin(ba) * (r_ring + 0.14)
            b.tube([(bx, by, 0.0), (bx, by, 0.17)], [0.042, 0.032], sides=5, col=stem, col_hi=st_hi, col_lo=st_lo, mat="wood")
            b.lathe([(0.03, 0.16), (0.11, 0.17), (0.08, 0.23), (0.01, 0.26)], center=(bx, by, 0.0), sides=8, col=cm, col_hi=chi, col_lo=clo, mat="polished")
    # 6 floating luminous fairy-dust sparkle orbs hovering gently around the toadstool crown!
    for k in range(6):
        a = k * (math.pi / 3.0) + 0.4
        r_orb = 0.88 + (k % 2) * 0.24
        z_orb = 0.34 + (k % 3) * 0.14
        if k % 2 == 0:
            b.sphere((math.cos(a) * r_orb, math.sin(a) * r_orb, z_orb), 0.048, 0.048, 0.048, subdiv=1, col=cyan, col_hi=cy_hi, col_lo=cy_lo, mat="emit_cyan", unlit=True)
        else:
            b.sphere((math.cos(a) * r_orb, math.sin(a) * r_orb, z_orb), 0.044, 0.044, 0.044, subdiv=1, col=viol, col_hi=vi_hi, col_lo=vi_lo, mat="emit_purple", unlit=True)
    return b


# ===========================================================================
# GROUP 8: WAVE 6 ULTIMATE ENDGAME HERO PROPS (3 MODELS)
# ===========================================================================

def build_tzhaar_lava_vent():
    """52. Jagged TzHaar volcanic obsidian fumarole vent w/ glowing magma veins & erupting molten core (1.6m x 1.5m)."""
    b = F2PBuilder("tzhaar_lava_vent", default_mat="stone")
    obs, ob_hi, ob_lo = "#242026", "#4A424E", "#0E0C10"
    lava, lv_hi, lv_lo = "#E83808", "#FF9A20", "#8C1204"
    magma, mg_hi, mg_lo = "#D41E0A", "#FF6820", "#680A04"
    # Ribbed volcanic obsidian caldera cone w/ hollow upper crater rim
    b.lathe(
        [(0.78, 0.0), (0.72, 0.24), (0.58, 0.58), (0.48, 0.94), (0.44, 1.12), (0.34, 1.06), (0.30, 0.88)],
        sides=10, col=obs, col_hi=ob_hi, col_lo=ob_lo, rib_amp=0.14, rib_freq=5, mat="stone",
    )
    # 6 jagged tilted volcanic obsidian shards jutting outward around the caldera flanks!
    for k in range(6):
        a = k * (math.pi / 3.0) + 0.25
        ca, sa = math.cos(a), math.sin(a)
        h_shard = 0.86 + (k % 2) * 0.34
        b.crystal(
            (ca * 0.56, sa * 0.56, 0.04), radius=0.22, height=h_shard, sides=5,
            rot=(sa * 0.36, -ca * 0.36, a), col=obs, col_hi=ob_hi, col_lo=ob_lo, mat="polished",
        )
    # 4 glowing molten magma fissure veins trickling cleanly down outer obsidian grooves
    for k in range(4):
        a = k * (math.pi * 0.5) + 0.52
        ca, sa = math.cos(a), math.sin(a)
        b.tube(
            [(ca * 0.42, sa * 0.42, 1.04), (ca * 0.56, sa * 0.56, 0.60), (ca * 0.72, sa * 0.72, 0.16)],
            [0.055, 0.065, 0.042], sides=5, col=magma, col_hi=mg_hi, col_lo=mg_lo, mat="emit_red", unlit=True,
        )
    # Blazing recessed magma pool inside the crater + 3 stylized erupting molten flame plumes!
    b.lathe([(0.34, 0.86), (0.36, 0.98), (0.28, 1.04)], sides=10, col=lava, col_hi=lv_hi, col_lo=lv_lo, mat="emit_fire", unlit=True)
    for ox, oy, h, r in [(0.0, 0.0, 0.56, 0.18), (-0.14, 0.08, 0.38, 0.11), (0.14, -0.08, 0.42, 0.12)]:
        b.tube([(ox, oy, 0.96), (ox * 0.6, oy * 0.6, 0.96 + h * 0.55), (ox * 0.2, oy * 0.2, 0.96 + h)], [r, r * 0.62, 0.01], sides=6, col=lava, col_hi=lv_hi, col_lo=lv_lo, mat="emit_fire", unlit=True)
    return b


def build_godwars_altar():
    """53. Frosted ancient God Wars / Bandos carved stone battle altar w/ ice caps, iron war-pillars & glowing golden-cyan war sigil (2.05m x 1.38m x 1.72m)."""
    b = F2PBuilder("godwars_altar", default_mat="stone")
    stone, st_hi, st_lo = "#6A7684", "#98A8B8", "#38404A"
    dark, dk_hi, dk_lo = "#4A5460", "#707E8E", "#242A32"
    frost, fr_hi, fr_lo = "#D4E8F6", "#FFFFFF", "#8EAECC"
    iron, ir_hi, ir_lo = "#3A3E48", "#6C7484", "#181A20"
    gold, g_hi, g_lo = "#F2BC28", "#FFF284", "#9E6E0A"
    cyan, cy_hi, cy_lo = "#4CE4FF", "#CCFCFF", "#1686B0"
    # Stepped 2-tier frosted glacial stone plinth
    b.box((0.0, 0.0, 0.10), (2.06, 1.38, 0.20), col=dark, col_hi=dk_hi, col_lo=dk_lo, bevel=0.025)
    b.box((0.0, 0.0, 0.25), (1.84, 1.18, 0.12), col=stone, col_hi=st_hi, col_lo=st_lo, bevel=0.02)
    # Massive carved glacial battle-altar monolith body + upper cornice slab
    b.box((0.0, 0.0, 0.68), (1.58, 0.90, 0.76), col=stone, col_hi=st_hi, col_lo=st_lo, taper_x=0.94, taper_y=0.92, bevel=0.03)
    b.box((0.0, 0.0, 1.09), (1.76, 1.06, 0.12), col=dark, col_hi=dk_hi, col_lo=dk_lo, bevel=0.02)
    # 4 heavy forged-iron war-totem corner bollards + frost snowdrifts clinging to plinth & slab!
    for sx in (-0.82, 0.82):
        for sy in (-0.48, 0.48):
            b.box((sx, sy, 0.66), (0.20, 0.20, 0.84), col=iron, col_hi=ir_hi, col_lo=ir_lo, bevel=0.015, mat="iron")
            b.crystal((sx, sy, 1.08), radius=0.085, height=0.20, sides=5, col=frost, col_hi=fr_hi, col_lo=fr_lo, mat="crystal")
        b.sphere((sx * 1.10, -0.52, 0.06), 0.26, 0.22, 0.12, subdiv=1, seed=940, col=frost, col_hi=fr_hi, col_lo=fr_lo, flat_bottom=True, mat="polished")
    # Frost patches dusting outer corners of altar top
    for sx in (-0.64, 0.64):
        b.box((sx, 0.0, 1.16), (0.32, 0.78, 0.045), col=frost, col_hi=fr_hi, col_lo=fr_lo, bevel=0.01, mat="polished")
    # Carved crossed-godsword relief emblem on front (-Y) face of battle altar!
    for ang in (0.48, -0.48):
        b.box((0.0, -0.46, 0.68), (0.10, 0.05, 0.62), col=gold, col_hi=g_hi, col_lo=g_lo, rot=(0.0, ang, 0.0), mat="gold")
    b.sphere((0.0, -0.48, 0.68), 0.11, 0.06, 0.11, subdiv=1, col=cyan, col_hi=cy_hi, col_lo=cy_lo, mat="emit_cyan", unlit=True)
    # Recessed glowing golden-cyan God Wars war sigil plate + levitating war-crystal obelisk above altar!
    b.lathe([(0.44, 1.14), (0.42, 1.19)], sides=8, col=gold, col_hi=g_hi, col_lo=g_lo, mat="emit_gold", unlit=True)
    b.lathe([(0.28, 1.18), (0.26, 1.22)], sides=8, col=cyan, col_hi=cy_hi, col_lo=cy_lo, mat="emit_cyan", unlit=True)
    # Floating faceted golden-framed cyan God Wars crystal crowning the altar!
    b.lathe([(0.01, 1.30), (0.18, 1.50), (0.01, 1.74)], sides=6, col=cyan, col_hi=cy_hi, col_lo=cy_lo, mat="emit_cyan", unlit=True)
    ring = [(math.cos(2.0 * math.pi * i / 12) * 0.30, math.sin(2.0 * math.pi * i / 12) * 0.30, 1.50 + math.sin(4.0 * math.pi * i / 12) * 0.05) for i in range(13)]
    b.tube(ring, [0.03] * 13, sides=5, col=gold, col_hi=g_hi, col_lo=g_lo, cap_start=False, cap_end=False, mat="emit_gold", unlit=True)
    return b


def build_slayer_chain_pillar():
    """54. Gothic Morytania Slayer Tower dark-slate pillar wrapped in forged iron chains & crowned w/ blazing crimson slayer brazier (0.96m x 2.66m)."""
    b = F2PBuilder("slayer_chain_pillar", default_mat="stone")
    slate, sl_hi, sl_lo = "#3E424A", "#626874", "#1E2026"
    dark, dk_hi, dk_lo = "#2E3038", "#4E525E", "#14161A"
    iron, ir_hi, ir_lo = "#343840", "#687080", "#14161A"
    crim, cr_hi, cr_lo = "#D4121A", "#FF3038", "#74060A"
    ember, em_hi, em_lo = "#E83E0E", "#FF7E1E", "#8A1404"
    # Stepped gothic dark-slate pedestal base + fluted octagonal column shaft + capital (Z=0 -> 2.18m)
    b.lathe([(0.48, 0.0), (0.46, 0.16), (0.38, 0.26), (0.32, 0.36)], sides=8, col=dark, col_hi=dk_hi, col_lo=dk_lo, mat="stone")
    b.lathe([(0.29, 0.34), (0.27, 1.98), (0.36, 2.12), (0.40, 2.20)], sides=8, col=slate, col_hi=sl_hi, col_lo=sl_lo, rib_amp=0.06, rib_freq=8, mat="stone")
    # Heavy forged-iron shackle collars & bold spiraling iron chain wrapping tightly up the shaft!
    for cz in (0.58, 1.78):
        b.lathe([(0.33, cz - 0.05), (0.33, cz + 0.05)], sides=8, col=iron, col_hi=ir_hi, col_lo=ir_lo, mat="iron")
    chain_pts = []
    for i in range(25):
        t = i / 24.0
        ang = t * (math.pi * 4.5)
        r = 0.325
        z = 0.56 + t * 1.24
        chain_pts.append((math.cos(ang) * r, math.sin(ang) * r, z))
    b.tube(chain_pts, [0.036] * 25, sides=6, col=iron, col_hi=ir_hi, col_lo=ir_lo, mat="iron")
    # 2 heavy hanging loose iron chain loops w/ dangling manacle shackles on opposite sides!
    for s_ang in (0.0, math.pi):
        ca, sa = math.cos(s_ang), math.sin(s_ang)
        b.tube(
            [(ca * 0.33, sa * 0.33, 1.76), (ca * 0.44, sa * 0.44, 1.32), (ca * 0.36, sa * 0.36, 0.94)],
            [0.032, 0.032, 0.036], sides=5, col=iron, col_hi=ir_hi, col_lo=ir_lo, mat="iron",
        )
        b.sphere((ca * 0.36, sa * 0.36, 0.90), 0.07, 0.07, 0.07, subdiv=1, col=iron, col_hi=ir_hi, col_lo=ir_lo, mat="iron")
    # Crowning spiked wrought-iron Gothic Slayer Brazier bowl (Z=2.18 -> 2.42m)!
    b.lathe([(0.24, 2.18), (0.42, 2.34), (0.44, 2.42), (0.34, 2.42), (0.30, 2.32)], sides=8, col=iron, col_hi=ir_hi, col_lo=ir_lo, mat="iron")
    for k in range(8):
        a = k * (math.pi * 0.25)
        ca, sa = math.cos(a), math.sin(a)
        b.tube([(ca * 0.40, sa * 0.40, 2.38), (ca * 0.48, sa * 0.48, 2.54)], [0.032, 0.008], sides=4, col=iron, col_hi=ir_hi, col_lo=ir_lo, mat="iron")
    # Blazing crimson-scarlet Slayer flame core crowned w/ glowing inner ember heart!
    b.lathe([(0.30, 2.32), (0.28, 2.40), (0.14, 2.44)], sides=8, col=ember, col_hi=em_hi, col_lo=em_lo, mat="emit_fire", unlit=True)
    for ox, oy, h, r in [(0.0, 0.0, 0.36, 0.14), (-0.10, 0.06, 0.24, 0.085), (0.10, -0.06, 0.26, 0.085)]:
        b.tube([(ox, oy, 2.34), (ox * 0.6, oy * 0.6, 2.34 + h * 0.55), (ox * 0.2, oy * 0.2, 2.34 + h)], [r, r * 0.6, 0.01], sides=6, col=crim, col_hi=cr_hi, col_lo=cr_lo, mat="emit_red", unlit=True)
    return b


# ===========================================================================
# GROUP 9: WAVE 7 HDOS 3D DUNGEON, INTERIOR & OVERWORLD SCENERY PACK (15 MODELS)
# ===========================================================================

def build_standing_brazier():
    """55. Grounded medieval wrought-iron 3-legged standing fire brazier w/ blazing coals & warm flames (0.86m x 1.34m)."""
    b = F2PBuilder("standing_brazier", default_mat="iron")
    iron, ir_hi, ir_lo = "#343840", "#687080", "#14161A"
    coal, co_hi, co_lo = "#D82E0A", "#FF8424", "#6A0E04"
    flame, fl_hi, fl_lo = "#F25812", "#FFA828", "#9E1E04"
    # 3 gracefully splayed forged-iron claw legs gripping ground + structural brace ring
    for k in range(3):
        a = k * (2.0 * math.pi / 3.0) + 0.3
        ca, sa = math.cos(a), math.sin(a)
        b.tube([(ca * 0.42, sa * 0.42, 0.03), (ca * 0.28, sa * 0.28, 0.44), (ca * 0.22, sa * 0.22, 0.82)], [0.048, 0.042, 0.038], sides=6, col=iron, col_hi=ir_hi, col_lo=ir_lo, mat="iron")
        b.sphere((ca * 0.42, sa * 0.42, 0.04), 0.065, 0.065, 0.045, subdiv=1, col=iron, col_hi=ir_hi, col_lo=ir_lo, mat="iron")
    ring_pts = [(math.cos(2 * math.pi * i / 12) * 0.28, math.sin(2 * math.pi * i / 12) * 0.28, 0.44) for i in range(13)]
    b.tube(ring_pts, [0.028] * 13, sides=5, col=iron, col_hi=ir_hi, col_lo=ir_lo, cap_start=False, cap_end=False, mat="iron")
    # Deep riveted iron fire bowl w/ scalloped gothic rim spikes
    b.lathe([(0.16, 0.74), (0.36, 0.88), (0.42, 1.02), (0.34, 1.02), (0.28, 0.90)], sides=10, col=iron, col_hi=ir_hi, col_lo=ir_lo, mat="iron")
    for k in range(6):
        a = k * (math.pi / 3.0)
        b.tube([(math.cos(a) * 0.39, math.sin(a) * 0.39, 1.00), (math.cos(a) * 0.44, math.sin(a) * 0.44, 1.12)], [0.026, 0.008], sides=4, col=iron, col_hi=ir_hi, col_lo=ir_lo, mat="iron")
    # Glowing ember coal bed + multi-tongue blazing fire core!
    b.lathe([(0.30, 0.90), (0.28, 0.99), (0.14, 1.04)], sides=10, col=coal, col_hi=co_hi, col_lo=co_lo, mat="emit_red", unlit=True)
    for ox, oy, h, r in [(0.0, 0.0, 0.40, 0.14), (-0.11, 0.06, 0.26, 0.085), (0.11, -0.05, 0.28, 0.09), (0.02, 0.10, 0.22, 0.075)]:
        b.tube([(ox, oy, 0.96), (ox * 0.55, oy * 0.55, 0.96 + h * 0.55), (ox * 0.2, oy * 0.2, 0.96 + h)], [r, r * 0.58, 0.01], sides=6, col=flame, col_hi=fl_hi, col_lo=fl_lo, mat="emit_fire", unlit=True)
    return b


def build_bone_pile():
    """56. Atmospheric dungeon pile of aged ivory skulls, ribcage & crisscrossed femurs on dusty ash mound (1.14m x 0.44m)."""
    b = F2PBuilder("bone_pile", default_mat="stone")
    bone, bn_hi, bn_lo = "#DFD6C0", "#FAF4E4", "#8E846E"
    dust, ds_hi, ds_lo = "#48443E", "#6C665E", "#24221E"
    b.lathe([(0.58, 0.0), (0.48, 0.07), (0.24, 0.12)], sides=10, col=dust, col_hi=ds_hi, col_lo=ds_lo, mat="stone")
    # 6 crisscrossed long femur/tibia bones w/ rounded joint knobs
    bones = [
        ((-0.44, -0.18, 0.07), (0.36, 0.24, 0.12), 0.042),
        ((-0.32, 0.28, 0.08), (0.42, -0.20, 0.10), 0.040),
        ((-0.18, -0.36, 0.06), (0.24, 0.34, 0.15), 0.038),
        ((-0.48, 0.06, 0.06), (0.12, 0.10, 0.18), 0.036),
        ((-0.08, 0.20, 0.12), (0.46, 0.08, 0.07), 0.036),
    ]
    for p0, p1, r in bones:
        b.tube([p0, p1], [r, r], sides=6, col=bone, col_hi=bn_hi, col_lo=bn_lo)
        b.sphere(p0, r * 1.45, r * 1.35, r * 1.35, subdiv=1, col=bone, col_hi=bn_hi, col_lo=bn_lo)
        b.sphere(p1, r * 1.45, r * 1.35, r * 1.35, subdiv=1, col=bone, col_hi=bn_hi, col_lo=bn_lo)
    # 3 curved arched rib bones
    for ox in (-0.16, -0.02, 0.12):
        b.tube([(ox, -0.22, 0.08), (ox + 0.04, -0.04, 0.24), (ox + 0.06, 0.18, 0.10)], [0.024, 0.026, 0.022], sides=5, col=bone, col_hi=bn_hi, col_lo=bn_lo)
    # 2 weathered human skulls perched atop the bone pile w/ recessed dark eye sockets!
    for sx, sy, sz, yaw in ((0.16, -0.12, 0.24, -0.45), (-0.28, 0.08, 0.19, 0.72)):
        ca, sa = math.cos(yaw), math.sin(yaw)
        b.sphere((sx, sy, sz), 0.145, 0.155, 0.135, subdiv=2, col=bone, col_hi=bn_hi, col_lo=bn_lo)
        b.box((sx + sa * 0.09, sy - ca * 0.09, sz - 0.06), (0.13, 0.12, 0.10), col=bone, col_hi=bn_hi, col_lo=bn_lo, rot=(0, 0, yaw))
        for es in (-0.05, 0.05):
            ex = sx + ca * es + sa * 0.13
            ey = sy + sa * es - ca * 0.13
            b.sphere((ex, ey, sz + 0.01), 0.036, 0.036, 0.036, subdiv=1, col="#161414", col_hi="#242020", col_lo="#080606", unlit=True)
    return b


def build_dungeon_rubble():
    """57. Fallen medieval ashlar masonry blocks, cracked broken column drum & gravel rubble (1.44m x 0.64m)."""
    b = F2PBuilder("dungeon_rubble", default_mat="stone")
    st, st_hi, st_lo = "#747980", "#A2A8B2", "#3E4248"
    dk, dk_hi, dk_lo = "#5A5E66", "#848A94", "#2E3036"
    moss, ms_hi, ms_lo = "#486446", "#72986E", "#243624"
    # Cracked fallen fluted stone column drum tilted in rubble
    b.lathe([(0.24, -0.34), (0.23, 0.34)], center=(-0.22, -0.06, 0.24), rot=(0.24, 1.42, 0.42), sides=8, col=st, col_hi=st_hi, col_lo=st_lo, rib_amp=0.06, rib_freq=8)
    # 5 tumbled beveled ashlar blocks + mossy gravel talus
    blocks = [
        ((0.28, 0.14, 0.22), (0.52, 0.38, 0.36), (0.12, -0.18, 0.55), st, st_hi, st_lo),
        ((0.12, -0.26, 0.16), (0.44, 0.34, 0.28), (-0.10, 0.22, -0.35), dk, dk_hi, dk_lo),
        ((-0.34, 0.28, 0.18), (0.46, 0.32, 0.30), (0.08, 0.14, 0.92), dk, dk_hi, dk_lo),
        ((0.46, -0.18, 0.10), (0.34, 0.28, 0.18), (0.04, -0.08, 0.25), st, st_hi, st_lo),
        ((0.18, 0.18, 0.42), (0.36, 0.26, 0.18), (-0.18, 0.14, 1.15), moss, ms_hi, ms_lo),
    ]
    for pos, sz, rot, c, chi, clo in blocks:
        b.box(pos, sz, col=c, col_hi=chi, col_lo=clo, rot=rot, bevel=0.025)
    for k in range(6):
        a = k * (math.pi / 3.0) + 0.2
        b.sphere((math.cos(a) * 0.58, math.sin(a) * 0.50, 0.0), 0.15, 0.13, 0.10, subdiv=1, seed=960 + k, col=dk, col_hi=dk_hi, col_lo=dk_lo, disp=0.18, flat_bottom=True)
    return b


def build_stalagmite_cluster():
    """58. Multi-tiered sculpted cavern limestone stalagmites w/ readable warm-grey rock highlights (1.20m x 1.62m)."""
    b = F2PBuilder("stalagmite_cluster", default_mat="stone")
    lime, lm_hi, lm_lo = "#7E7A72", "#B2ACA0", "#44413C"
    base, bs_hi, bs_lo = "#66635C", "#949086", "#34322E"
    b.lathe([(0.60, 0.0), (0.50, 0.14), (0.36, 0.24)], sides=10, col=base, col_hi=bs_hi, col_lo=bs_lo, rib_amp=0.10, rib_freq=5)
    spires = [
        ((0.0, 0.0, 0.0),    [(0.34, 0.0), (0.28, 0.45), (0.20, 0.96), (0.11, 1.38), (0.02, 1.62)], lime, lm_hi, lm_lo),
        ((-0.32, 0.16, 0.0), [(0.24, 0.0), (0.18, 0.36), (0.10, 0.82), (0.02, 1.08)], base, bs_hi, bs_lo),
        ((0.30, -0.14, 0.0), [(0.22, 0.0), (0.16, 0.32), (0.09, 0.68), (0.02, 0.92)], lime, lm_hi, lm_lo),
        ((0.20, 0.28, 0.0),  [(0.18, 0.0), (0.12, 0.26), (0.02, 0.62)], base, bs_hi, bs_lo),
        ((-0.24, -0.26, 0.0),[(0.17, 0.0), (0.11, 0.22), (0.02, 0.52)], lime, lm_hi, lm_lo),
    ]
    for ctr, prof, c, chi, clo in spires:
        b.lathe(prof, center=ctr, sides=7, col=c, col_hi=chi, col_lo=clo, rib_amp=0.11, rib_freq=5)
    return b


def build_wooden_barricade():
    """59. Medieval defensive crossed sharpened-stake wooden barricade lashed w/ hemp rope (1.88m x 0.88m x 1.16m)."""
    b = F2PBuilder("wooden_barricade", default_mat="wood")
    wood, wd_hi, wd_lo = "#76502C", "#A47244", "#3E2612"
    tip, tp_hi, tp_lo = "#B89460", "#E4C48E", "#725632"
    rope, rp_hi, rp_lo = "#C8B282", "#EFE0B4", "#7C6A46"
    # Horizontal heavy oak crossbar beam
    b.tube([(-0.92, 0.0, 0.54), (0.92, 0.0, 0.54)], [0.095, 0.095], sides=7, col=wood, col_hi=wd_hi, col_lo=wd_lo, mat="wood")
    # 4 pairs of crossed sharpened defensive stakes lashed along the beam!
    for sx in (-0.66, -0.22, 0.22, 0.66):
        for dy, tilt in ((-1, 1), (1, -1)):
            p0 = (sx, dy * 0.42, 0.02)
            p1 = (sx, -dy * 0.30, 0.96)
            p2 = (sx, -dy * 0.38, 1.16)
            b.tube([p0, p1], [0.075, 0.068], sides=6, col=wood, col_hi=wd_hi, col_lo=wd_lo, mat="wood")
            b.tube([p1, p2], [0.068, 0.010], sides=6, col=tip, col_hi=tp_hi, col_lo=tp_lo, mat="wood")
        # Thick hemp rope lashing knot binding every stake crossing
        b.sphere((sx, 0.0, 0.54), 0.135, 0.15, 0.145, subdiv=1, col=rope, col_hi=rp_hi, col_lo=rp_lo, mat="wood")
    return b


def build_bed_wood():
    """60. Cozy medieval carved oak wooden bed w/ straw mattress, folded crimson quilt & linen pillow (1.18m x 2.08m x 1.04m)."""
    b = F2PBuilder("bed_wood", default_mat="wood")
    oak, ok_hi, ok_lo = "#78502A", "#A87442", "#402812"
    quilt, qu_hi, qu_lo = "#9E242C", "#D44852", "#540E14"
    linen, ln_hi, ln_lo = "#EAE2CE", "#FFFFFF", "#A69E8A"
    # 4 sturdy corner bedposts w/ spherical finial knobs (headboard taller at +Y!)
    for sx in (-0.54, 0.54):
        b.box((sx, 0.98, 0.52), (0.11, 0.11, 1.04), col=oak, col_hi=ok_hi, col_lo=ok_lo, bevel=0.01)
        b.sphere((sx, 0.98, 1.06), 0.075, 0.075, 0.075, subdiv=1, col=oak, col_hi=ok_hi, col_lo=ok_lo)
        b.box((sx, -0.98, 0.38), (0.11, 0.11, 0.76), col=oak, col_hi=ok_hi, col_lo=ok_lo, bevel=0.01)
        b.sphere((sx, -0.98, 0.78), 0.07, 0.07, 0.07, subdiv=1, col=oak, col_hi=ok_hi, col_lo=ok_lo)
    # Carved oak headboard, footboard & bedframe rails
    b.box((0.0, 0.98, 0.66), (1.08, 0.08, 0.62), col=oak, col_hi=ok_hi, col_lo=ok_lo, bevel=0.015)
    b.box((0.0, -0.98, 0.44), (1.08, 0.08, 0.36), col=oak, col_hi=ok_hi, col_lo=ok_lo, bevel=0.015)
    b.box((0.0, 0.0, 0.30), (1.14, 1.98, 0.18), col=oak, col_hi=ok_hi, col_lo=ok_lo, bevel=0.015)
    # Plump linen sheet mattress + folded crimson wool quilt + cream pillow!
    b.box((0.0, 0.0, 0.46), (1.04, 1.88, 0.22), col=linen, col_hi=ln_hi, col_lo=ln_lo, bevel=0.03)
    b.box((0.0, -0.24, 0.50), (1.08, 1.40, 0.20), col=quilt, col_hi=qu_hi, col_lo=qu_lo, bevel=0.03)
    b.box((0.0, 0.44, 0.58), (1.06, 0.18, 0.09), col="#C89C3C", col_hi="#F6CE6E", col_lo="#7A5A1A", bevel=0.02)
    b.sphere((0.0, 0.72, 0.64), 0.40, 0.22, 0.12, subdiv=2, col=linen, col_hi=ln_hi, col_lo=ln_lo)
    return b


def build_candelabra_stand():
    """61. Tall ornate gilded-brass 5-branch medieval standing floor candelabrum w/ glowing warm candles (0.72m x 1.66m)."""
    b = F2PBuilder("candelabra_stand", default_mat="gold")
    brass, br_hi, br_lo = "#D8A62E", "#FFE480", "#825C10"
    wax, wx_hi, wx_lo = "#F2ECD8", "#FFFFFF", "#B8B09C"
    flame, fl_hi, fl_lo = "#FFA824", "#FFF694", "#D86208"
    # Stepped octagonal turned brass pedestal base + fluted central shaft
    b.lathe([(0.34, 0.0), (0.30, 0.10), (0.18, 0.20), (0.10, 0.34), (0.055, 0.68), (0.09, 0.78), (0.05, 1.18), (0.08, 1.30)], sides=10, col=brass, col_hi=br_hi, col_lo=br_lo, mat="gold")
    # Center crown bobeche cup + tall center wax candle + flame
    b.lathe([(0.05, 1.30), (0.11, 1.36), (0.09, 1.39)], sides=8, col=brass, col_hi=br_hi, col_lo=br_lo, mat="gold")
    b.lathe([(0.042, 1.36), (0.038, 1.56)], sides=8, col=wax, col_hi=wx_hi, col_lo=wx_lo, mat="wood")
    b.lathe([(0.015, 1.56), (0.042, 1.61), (0.008, 1.69)], sides=6, col=flame, col_hi=fl_hi, col_lo=fl_lo, mat="emit_gold", unlit=True)
    # 4 gracefully curved brass candle arms radiating around crown!
    for k in range(4):
        a = k * (math.pi * 0.5) + math.pi * 0.25
        ca, sa = math.cos(a), math.sin(a)
        b.tube([(ca * 0.05, sa * 0.05, 1.16), (ca * 0.20, sa * 0.20, 1.12), (ca * 0.30, sa * 0.30, 1.28)], [0.026, 0.024, 0.022], sides=6, col=brass, col_hi=br_hi, col_lo=br_lo, mat="gold")
        cx, cy = ca * 0.30, sa * 0.30
        b.lathe([(0.04, 1.26), (0.09, 1.31)], center=(cx, cy, 0.0), sides=8, col=brass, col_hi=br_hi, col_lo=br_lo, mat="gold")
        b.lathe([(0.036, 1.30), (0.034, 1.48)], center=(cx, cy, 0.0), sides=8, col=wax, col_hi=wx_hi, col_lo=wx_lo, mat="wood")
        b.lathe([(0.012, 1.48), (0.036, 1.53), (0.006, 1.60)], center=(cx, cy, 0.0), sides=6, col=flame, col_hi=fl_hi, col_lo=fl_lo, mat="emit_gold", unlit=True)
    return b


def build_dungeon_iron_cage():
    """62. Medieval forged-iron dungeon prisoner cage / gibbet w/ iron bars, chain crown & weathered skull inside (1.36m x 2.10m)."""
    b = F2PBuilder("dungeon_iron_cage", default_mat="iron")
    iron, ir_hi, ir_lo = "#383C44", "#6C7484", "#16181D"
    rust, rs_hi, rs_lo = "#5C4438", "#8A6856", "#2E2018"
    bone, bn_hi, bn_lo = "#DDD4BE", "#FAF4E4", "#8E846E"
    # Heavy bolted octagonal iron floor platform + upper rim + domed iron cage crown
    b.lathe([(0.68, 0.0), (0.68, 0.12)], sides=8, col=iron, col_hi=ir_hi, col_lo=ir_lo, mat="iron")
    b.lathe([(0.68, 1.66), (0.68, 1.76)], sides=8, col=iron, col_hi=ir_hi, col_lo=ir_lo, mat="iron")
    b.lathe([(0.64, 1.76), (0.36, 1.98), (0.14, 2.06)], sides=8, col=rust, col_hi=rs_hi, col_lo=rs_lo, mat="iron")
    b.lathe([(0.06, 2.04), (0.06, 2.16)], sides=6, col=iron, col_hi=ir_hi, col_lo=ir_lo, mat="iron")
    # 12 vertical forged iron cage bars + mid security band
    for k in range(12):
        a = k * (2.0 * math.pi / 12.0)
        b.tube([(math.cos(a) * 0.60, math.sin(a) * 0.60, 0.10), (math.cos(a) * 0.60, math.sin(a) * 0.60, 1.70)], [0.028, 0.028], sides=5, col=iron, col_hi=ir_hi, col_lo=ir_lo, mat="iron")
    mid_ring = [(math.cos(2 * math.pi * i / 16) * 0.61, math.sin(2 * math.pi * i / 16) * 0.61, 0.92) for i in range(17)]
    b.tube(mid_ring, [0.032] * 17, sides=5, col=rust, col_hi=rs_hi, col_lo=rs_lo, cap_start=False, cap_end=False, mat="iron")
    # Weathered prisoner skull & shackles resting cleanly on cage grate floor
    b.sphere((0.12, -0.10, 0.24), 0.14, 0.14, 0.13, subdiv=1, col=bone, col_hi=bn_hi, col_lo=bn_lo, mat="stone")
    b.tube([(-0.28, 0.12, 0.16), (0.24, 0.18, 0.16)], [0.035, 0.035], sides=5, col=bone, col_hi=bn_hi, col_lo=bn_lo, mat="stone")
    return b


def build_royal_tapestry_banner():
    """63. Grand medieval royal wall tapestry w/ gilded hanging rod, crimson-navy velvet drape & golden crest (1.32m x 2.18m)."""
    b = F2PBuilder("royal_tapestry_banner", default_mat="wood")
    crim, cr_hi, cr_lo = "#9E1C26", "#D6404C", "#540B10"
    navy, nv_hi, nv_lo = "#1E3670", "#3E62B0", "#0E1A3A"
    gold, g_hi, g_lo = "#E2B22C", "#FFE680", "#8E660C"
    # Decorative gilded horizontal wall hanging bar w/ spear finials (mounted near back Y=+0.08, hangs facing -Y!)
    b.box((0.0, 0.0, 2.04), (1.32, 0.07, 0.07), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    for sx in (-0.70, 0.70):
        b.sphere((sx, 0.0, 2.04), 0.065, 0.065, 0.065, subdiv=1, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    # Plush crimson outer tapestry body + royal navy center panel + gold brocade borders!
    b.box((0.0, 0.0, 1.06), (1.14, 0.055, 1.92), col=crim, col_hi=cr_hi, col_lo=cr_lo, bevel=0.01, mat="wood")
    b.box((0.0, -0.02, 1.08), (0.72, 0.035, 1.56), col=navy, col_hi=nv_hi, col_lo=nv_lo, mat="wood")
    for sx in (-0.54, 0.54):
        b.box((sx, -0.01, 1.06), (0.07, 0.065, 1.90), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    b.box((0.0, -0.01, 0.06), (1.16, 0.065, 0.12), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    # Bold gilded royal crown-and-shield emblem woven on front face!
    b.box((0.0, -0.045, 1.12), (0.42, 0.03, 0.48), col=gold, col_hi=g_hi, col_lo=g_lo, taper_x=0.72, rot=(math.pi, 0, 0), mat="gold")
    b.box((0.0, -0.05, 1.50), (0.38, 0.03, 0.16), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    for cx in (-0.14, 0.0, 0.14):
        b.box((cx, -0.05, 1.64), (0.08, 0.03, 0.14), col=gold, col_hi=g_hi, col_lo=g_lo, taper_x=0.2, mat="gold")
    return b


def build_tree_evergreen():
    """64. Iconic northern OSRS tall layered dark-spruce Evergreen Conifer Tree (2.7m x 5.2m)."""
    b = F2PBuilder("tree_evergreen", default_mat="foliage")
    bark, bk_hi, bk_lo = "#5C3C24", "#865A38", "#2E1C0E"
    pine, pn_hi, pn_lo = "#245E34", "#489C5C", "#11301A"
    pine2, p2_hi, p2_lo = "#1E522E", "#3E8C52", "#0E2816"
    # Flared pine trunk w/ exposed woodland roots
    b.lathe([(0.44, 0.0), (0.32, 0.42), (0.26, 1.25), (0.18, 2.60)], sides=8, col=bark, col_hi=bk_hi, col_lo=bk_lo, rib_amp=0.08, rib_freq=5, mat="wood")
    for k in range(4):
        a = k * (math.pi * 0.5) + 0.35
        b.tube([(math.cos(a) * 0.18, math.sin(a) * 0.18, 0.42), (math.cos(a) * 0.56, math.sin(a) * 0.56, 0.04)], [0.12, 0.045], sides=5, col=bark, col_hi=bk_hi, col_lo=bk_lo, mat="wood")
    # 4 scalloped overlapping dark-spruce conifer tiers tapering to a proud pine spire!
    tiers = [
        (1.06, 2.38, 1.38, 0.40, pine,  pn_hi, pn_lo, 9),
        (2.04, 3.36, 1.12, 0.32, pine2, p2_hi, p2_lo, 9),
        (2.96, 4.24, 0.84, 0.24, pine,  pn_hi, pn_lo, 8),
        (3.84, 5.18, 0.54, 0.02, pine2, p2_hi, p2_lo, 7),
    ]
    for z0, z1, r0, r1, c, chi, clo, sds in tiers:
        zm = z0 + (z1 - z0) * 0.22
        b.lathe([(r0 * 0.55, z0 + 0.06), (r0, z0), (r0 * 0.88, zm), (r1, z1)], sides=sds, col=c, col_hi=chi, col_lo=clo, rib_amp=0.14, rib_freq=sds, mat="foliage")
    return b


def build_fern_clump():
    """65. Lush arching multi-frond forest floor fern cluster (1.24m x 0.62m — organic curved blades, ZERO spikes!)."""
    b = F2PBuilder("fern_clump", default_mat="foliage")
    fern, fn_hi, fn_lo = "#2E802E", "#64C858", "#154416"
    core, cr_hi, cr_lo = "#3A5A28", "#628E44", "#1C2E14"
    b.sphere((0.0, 0.0, 0.0), 0.24, 0.24, 0.16, subdiv=1, col=core, col_hi=cr_hi, col_lo=cr_lo, flat_bottom=True, mat="foliage")
    # 9 gracefully arching curved tapering fern fronds radiating outward
    for k in range(9):
        a = k * (2.0 * math.pi / 9.0) + (k % 2) * 0.14
        ca, sa = math.cos(a), math.sin(a)
        reach = 0.56 + (k % 3) * 0.08
        peak_z = 0.44 + (k % 3) * 0.09
        pts = [
            (ca * 0.06, sa * 0.06, 0.08),
            (ca * reach * 0.42, sa * reach * 0.42, peak_z * 0.92),
            (ca * reach * 0.78, sa * reach * 0.78, peak_z),
            (ca * reach, sa * reach, peak_z * 0.56),
        ]
        b.tube(pts, [0.065, 0.095, 0.072, 0.015], sides=5, col=fern, col_hi=fn_hi, col_lo=fn_lo, mat="foliage")
    return b


def build_fallen_log():
    """66. Mossy gnarled fallen oak log w/ snapped wood-ring ends, broken stub & golden shelf mushrooms (2.18m x 0.64m)."""
    b = F2PBuilder("fallen_log", default_mat="wood")
    bark, bk_hi, bk_lo = "#644426", "#90663C", "#34200E"
    heart, ht_hi, ht_lo = "#C8A66E", "#F0D29A", "#7E623A"
    moss, ms_hi, ms_lo = "#3A7E34", "#6EC25E", "#1C461A"
    fung, fg_hi, fg_lo = "#D89432", "#FFCA68", "#845014"
    # Main horizontal ribbed oak log resting solidly on ground (Z=0..0.54)
    b.lathe([(0.28, -1.04), (0.30, -0.30), (0.27, 0.46), (0.24, 1.04)], center=(0.0, 0.0, 0.27), rot=(0.0, math.pi * 0.5, 0.08), sides=9, col=bark, col_hi=bk_hi, col_lo=bk_lo, rib_amp=0.09, rib_freq=6, mat="wood")
    # Pale wood-ring heartwood end caps
    for sx in (-1.05, 1.05):
        b.lathe([(0.20, -0.02), (0.20, 0.02)], center=(sx, sx * 0.08, 0.27), rot=(0.0, math.pi * 0.5, 0.08), sides=8, col=heart, col_hi=ht_hi, col_lo=ht_lo, mat="wood")
    # Broken stub branch + lush top velvet moss patches + 3 golden shelf fungi!
    b.tube([(-0.34, 0.04, 0.42), (-0.54, 0.26, 0.66)], [0.11, 0.06], sides=6, col=bark, col_hi=bk_hi, col_lo=bk_lo, mat="wood")
    for ox, oy, rx in ((-0.42, 0.02, 0.34), (0.22, -0.04, 0.38)):
        b.sphere((ox, oy, 0.50), rx, 0.20, 0.09, subdiv=1, col=moss, col_hi=ms_hi, col_lo=ms_lo, mat="foliage")
    for fx, fy, fz, r in ((-0.12, -0.28, 0.32, 0.12), (0.04, -0.27, 0.24, 0.095), (0.48, -0.26, 0.30, 0.11)):
        b.sphere((fx, fy, fz), r, r * 0.85, 0.036, subdiv=1, col=fung, col_hi=fg_hi, col_lo=fg_lo, mat="foliage")
    return b


def build_stone_ruin_arch():
    """67. Crumbling mossy medieval stone ruin archway w/ broken gothic voussoirs & fallen blocks (2.92m x 2.74m)."""
    b = F2PBuilder("stone_ruin_arch", default_mat="stone")
    st, st_hi, st_lo = "#84888E", "#B2B7BF", "#4C5056"
    dk, dk_hi, dk_lo = "#6A6E76", "#969BA4", "#3A3D42"
    moss, ms_hi, ms_lo = "#3E7438", "#6EB262", "#1E401C"
    # Left tall weathered pier supporting a dramatic broken half-arch reaching across!
    b.box((-1.18, 0.0, 0.14), (0.76, 0.84, 0.28), col=dk, col_hi=dk_hi, col_lo=dk_lo, bevel=0.025)
    b.box((-1.18, 0.0, 1.12), (0.62, 0.66, 1.72), col=st, col_hi=st_hi, col_lo=st_lo, bevel=0.025)
    b.box((-1.18, 0.0, 2.04), (0.72, 0.76, 0.18), col=dk, col_hi=dk_hi, col_lo=dk_lo, bevel=0.02)
    # Broken dramatic jagged half-arch curving cleanly from left pier past center!
    arch_pts = [(-1.02, 0.0, 2.02), (-0.78, 0.0, 2.40), (-0.36, 0.0, 2.60), (0.08, 0.0, 2.58)]
    b.tube(arch_pts, [0.24, 0.22, 0.20, 0.16], sides=6, col=st, col_hi=st_hi, col_lo=st_lo)
    # Right shorter crumbled pier w/ jagged stepped broken top
    b.box((1.18, 0.0, 0.14), (0.76, 0.84, 0.28), col=dk, col_hi=dk_hi, col_lo=dk_lo, bevel=0.025)
    b.box((1.18, 0.0, 0.86), (0.62, 0.66, 1.22), col=st, col_hi=st_hi, col_lo=st_lo, bevel=0.025)
    b.box((1.30, 0.04, 1.62), (0.34, 0.44, 0.36), col=dk, col_hi=dk_hi, col_lo=dk_lo, rot=(0.04, 0.12, 0.08), bevel=0.02)
    # Creeping emerald ivy/moss cushions + tumbled fallen arch stones at right base!
    b.sphere((-1.16, -0.32, 1.98), 0.34, 0.16, 0.24, subdiv=1, col=moss, col_hi=ms_hi, col_lo=ms_lo, mat="foliage")
    b.sphere((1.12, 0.0, 1.48), 0.32, 0.28, 0.16, subdiv=1, col=moss, col_hi=ms_hi, col_lo=ms_lo, mat="foliage")
    b.box((0.56, 0.24, 0.16), (0.44, 0.34, 0.28), col=dk, col_hi=dk_hi, col_lo=dk_lo, rot=(0.12, -0.18, 0.45), bevel=0.02)
    b.box((-0.64, -0.26, 0.12), (0.36, 0.30, 0.22), col=st, col_hi=st_hi, col_lo=st_lo, rot=(-0.08, 0.14, -0.35), bevel=0.02)
    return b


def build_cliff_rock_outcrop():
    """68. Multi-tiered craggy moss-capped rocky hillside/coastal boulder outcrop (2.36m x 1.92m x 1.48m)."""
    b = F2PBuilder("cliff_rock_outcrop", default_mat="stone")
    st, st_hi, st_lo = "#7A7D82", "#A8ACB4", "#46484E"
    dk, dk_hi, dk_lo = "#62656A", "#8E929A", "#36383C"
    moss, ms_hi, ms_lo = "#3D7E34", "#6EC45C", "#1E461A"
    # 3 interlocking faceted craggy hillside rock boulders climbing naturally to 1.48m
    b.sphere((-0.18, 0.06, 0.0), 0.94, 0.78, 1.38, subdiv=2, seed=980, col=st, col_hi=st_hi, col_lo=st_lo, disp=0.18, flat_bottom=True)
    b.sphere((0.56, -0.18, 0.0), 0.70, 0.62, 0.96, subdiv=2, seed=981, col=dk, col_hi=dk_hi, col_lo=dk_lo, disp=0.18, flat_bottom=True)
    b.sphere((-0.68, -0.32, 0.0), 0.56, 0.50, 0.68, subdiv=1, seed=982, col=dk, col_hi=dk_hi, col_lo=dk_lo, disp=0.16, flat_bottom=True)
    b.sphere((0.18, 0.48, 0.0), 0.52, 0.46, 0.60, subdiv=1, seed=983, col=st, col_hi=st_hi, col_lo=st_lo, disp=0.16, flat_bottom=True)
    # Lush emerald turf/moss caps crowning upper craggy cliff ledges (cleanly proud of displaced rock!)
    b.sphere((-0.18, 0.06, 1.48), 0.72, 0.58, 0.24, subdiv=2, seed=985, col=moss, col_hi=ms_hi, col_lo=ms_lo, disp=0.10, mat="foliage")
    b.sphere((0.56, -0.18, 1.04), 0.52, 0.44, 0.18, subdiv=2, seed=986, col=moss, col_hi=ms_hi, col_lo=ms_lo, disp=0.10, mat="foliage")
    return b


def build_river_cattails():
    """69. Lush dry-bank river cattail reed cluster w/ curved sedge leaves, mahogany cattail heads & wet cobble stones (1.12m x 1.32m)."""
    b = F2PBuilder("river_cattails", default_mat="foliage")
    stalk, st_hi, st_lo = "#34762C", "#62B850", "#184014"
    head, hd_hi, hd_lo = "#5A3018", "#8C522E", "#2C160A"
    stone, sn_hi, sn_lo = "#70767C", "#9EA6AE", "#3E4246"
    # 3 smooth mossy riverbank cobble stones anchoring the clump cleanly on dry bank
    for sx, sy, rx, ry, rz in ((-0.26, -0.14, 0.24, 0.20, 0.14), (0.24, 0.12, 0.22, 0.18, 0.12), (0.04, -0.24, 0.18, 0.16, 0.10)):
        b.sphere((sx, sy, 0.0), rx, ry, rz, subdiv=1, col=stone, col_hi=sn_hi, col_lo=sn_lo, flat_bottom=True, mat="stone")
    # 7 tall gently leaning cattail stalks topped w/ plump velvety dark-brown cattail heads!
    stalks = [
        (-0.18, -0.06, 1.18, -0.10, -0.04),
        (0.02,   0.04, 1.30,  0.04,  0.08),
        (0.20,  -0.08, 1.12,  0.14, -0.06),
        (-0.08,  0.20, 1.06, -0.06,  0.12),
        (0.16,   0.18, 0.96,  0.12,  0.10),
        (-0.28,  0.12, 0.92, -0.16,  0.08),
        (0.06,  -0.18, 1.04,  0.06, -0.12),
    ]
    for bx, by, h, lx, ly in stalks:
        b.tube([(bx, by, 0.0), (bx + lx * 0.5, by + ly * 0.5, h * 0.55), (bx + lx, by + ly, h)], [0.028, 0.022, 0.014], sides=5, col=stalk, col_hi=st_hi, col_lo=st_lo, mat="foliage")
        # Plump mahogany cattail seed cylinder near stalk crown
        cx, cy = bx + lx * 0.82, by + ly * 0.82
        b.lathe([(0.025, h * 0.66), (0.052, h * 0.70), (0.052, h * 0.88), (0.022, h * 0.92)], center=(cx, cy, 0.0), sides=7, col=head, col_hi=hd_hi, col_lo=hd_lo, mat="wood")
    # 8 gracefully arching curved marsh sedge blades fanning low around base
    for k in range(8):
        a = k * (math.pi * 0.25) + 0.2
        ca, sa = math.cos(a), math.sin(a)
        b.tube([(ca * 0.08, sa * 0.08, 0.02), (ca * 0.30, sa * 0.30, 0.44), (ca * 0.52, sa * 0.52, 0.28)], [0.036, 0.028, 0.008], sides=4, col="#408C34", col_hi="#78D064", col_lo=st_lo, mat="foliage")
    return b


# ===========================================================================
# GROUP 10: WAVE 7B BOTANICAL VARIATION PACK (6 MODELS — KILLS REPETITION!)
# ===========================================================================

def build_tree_regular_v2():
    """70. Asymmetric forked twin-trunk woodland tree w/ wide organic layered spring-emerald crown (3.4m x 4.6m)."""
    b = F2PBuilder("tree_regular_v2", default_mat="foliage")
    bark, bk_hi, bk_lo = "#6A4B2C", "#966E44", "#3A2614"
    leaf1, l1_hi, l1_lo = "#3A8830", "#72CE5A", "#1A4616"
    leaf2, l2_hi, l2_lo = "#4FA038", "#8CE46A", "#24581A"
    # Flared organic woodland roots
    for k in range(5):
        a = k * (2.0 * math.pi / 5.0) + 0.35
        ca, sa = math.cos(a), math.sin(a)
        b.tube([(ca * 0.20, sa * 0.20, 0.62), (ca * 0.78, sa * 0.78, 0.04)], [0.16, 0.05], sides=5, col=bark, col_hi=bk_hi, col_lo=bk_lo, mat="wood")
    # Curved lower trunk forking into asymmetric tall right & leaning left twin trunks!
    b.tube([(0.0, 0.0, 0.0), (0.08, -0.05, 0.78), (0.04, 0.04, 1.52)], [0.36, 0.29, 0.25], sides=8, col=bark, col_hi=bk_hi, col_lo=bk_lo, mat="wood")
    # Tall right-back primary fork
    b.tube([(0.04, 0.04, 1.44), (0.36, 0.22, 2.38), (0.52, 0.30, 3.24)], [0.21, 0.15, 0.09], sides=7, col=bark, col_hi=bk_hi, col_lo=bk_lo, mat="wood")
    # Wider leaning left-front twin fork + side bough
    b.tube([(0.02, 0.02, 1.46), (-0.48, -0.26, 2.18), (-0.88, -0.44, 2.74)], [0.18, 0.13, 0.08], sides=6, col=bark, col_hi=bk_hi, col_lo=bk_lo, mat="wood")
    b.tube([(0.24, 0.14, 2.10), (0.86, -0.34, 2.78)], [0.11, 0.06], sides=5, col=bark, col_hi=bk_hi, col_lo=bk_lo, mat="wood")
    b.tube([(-0.34, -0.18, 1.98), (-0.28, 0.62, 2.86)], [0.10, 0.055], sides=5, col=bark, col_hi=bk_hi, col_lo=bk_lo, mat="wood")
    # 6 lush multi-tone asymmetric layered woodland foliage lobes!
    canopies = [
        ((0.46,  0.26, 3.74), 1.12, 1.06, 0.84, leaf2, l2_hi, l2_lo, 1001),
        ((-0.94, -0.46, 3.04), 0.96, 0.92, 0.72, leaf1, l1_hi, l1_lo, 1002),
        ((0.92, -0.38, 3.02), 0.86, 0.82, 0.66, leaf1, l1_hi, l1_lo, 1003),
        ((-0.26,  0.70, 3.20), 0.88, 0.84, 0.68, leaf2, l2_hi, l2_lo, 1004),
        ((-0.18, -0.16, 3.48), 0.94, 0.88, 0.74, leaf2, l2_hi, l2_lo, 1005),
        ((0.18,  0.04, 4.18), 0.76, 0.72, 0.56, leaf2, l2_hi, l2_lo, 1006),
    ]
    for ctr, rx, ry, rz, c, chi, clo, sd in canopies:
        b.sphere(ctr, rx, ry, rz, subdiv=2, seed=sd, col=c, col_hi=chi, col_lo=clo, disp=0.14, mat="foliage")
    return b


def build_tree_oak_gnarled():
    """71. Ancient spreading gnarled oak w/ massive flared roots & rich multi-tiered emerald-olive crown (4.4m x 4.9m)."""
    b = F2PBuilder("tree_oak_gnarled", default_mat="foliage")
    bark, bk_hi, bk_lo = "#5A3D22", "#845E38", "#2C1B0D"
    oak1, o1_hi, o1_lo = "#347A2A", "#68BA4E", "#173E14"
    oak2, o2_hi, o2_lo = "#528E2E", "#8ED258", "#244A14"
    # 6 heavy gnarled surface roots flaring boldly across ground (R=1.38m!)
    for k in range(6):
        a = k * (math.pi / 3.0) + 0.18
        ca, sa = math.cos(a), math.sin(a)
        b.tube(
            [(ca * 0.42, sa * 0.42, 0.96), (ca * 0.96, sa * 0.96, 0.34), (ca * 1.40, sa * 1.40, 0.04)],
            [0.26, 0.18, 0.06], sides=6, col=bark, col_hi=bk_hi, col_lo=bk_lo, mat="wood",
        )
    # Thick ribbed ancient trunk w/ flared crown collar
    b.lathe([(0.72, 0.0), (0.58, 0.88), (0.52, 1.85), (0.64, 2.52)], sides=9, col=bark, col_hi=bk_hi, col_lo=bk_lo, rib_amp=0.10, rib_freq=6, mat="wood")
    # 5 heavy crooked spreading oak boughs + grand 7-lobe umbrella canopy!
    for k in range(5):
        a = k * (2.0 * math.pi / 5.0) + 0.42
        ca, sa = math.cos(a), math.sin(a)
        dist = 1.42 + (k % 2) * 0.24
        zh = 3.08 + (k % 3) * 0.24
        b.tube(
            [(ca * 0.36, sa * 0.36, 2.28), (ca * dist * 0.62, sa * dist * 0.62, zh - 0.36), (ca * dist, sa * dist, zh)],
            [0.24, 0.17, 0.10], sides=6, col=bark, col_hi=bk_hi, col_lo=bk_lo, mat="wood",
        )
        c, chi, clo = (oak2, o2_hi, o2_lo) if k % 2 == 0 else (oak1, o1_hi, o1_lo)
        b.sphere((ca * dist, sa * dist, zh + 0.34), 1.06, 1.02, 0.76, subdiv=2, seed=1020 + k, col=c, col_hi=chi, col_lo=clo, disp=0.15, mat="foliage")
    # Broad tiered central ancient oak dome
    b.sphere((0.0, 0.0, 3.84), 1.46, 1.40, 0.94, subdiv=2, seed=1030, col=oak1, col_hi=o1_hi, col_lo=o1_lo, disp=0.15, mat="foliage")
    b.sphere((0.24, -0.18, 4.38), 0.98, 0.94, 0.62, subdiv=2, seed=1031, col=oak2, col_hi=o2_hi, col_lo=o2_lo, disp=0.14, mat="foliage")
    return b


def build_tree_birch():
    """72. Distinct pale silver-white bark Birch tree w/ charcoal bark rings & sunlit golden-lime foliage (2.8m x 4.8m)."""
    b = F2PBuilder("tree_birch", default_mat="foliage")
    birch, br_hi, br_lo = "#DDDAD0", "#F9F7F0", "#908C82"
    band, bd_hi, bd_lo = "#343230", "#585450", "#161514"
    leaf1, l1_hi, l1_lo = "#76BE38", "#BAF46A", "#386E18"
    leaf2, l2_hi, l2_lo = "#9AC836", "#DEFA74", "#4E7818"
    # Slender gracefully S-curved pale silver-white birch trunk w/ flared roots
    for k in range(4):
        a = k * (math.pi * 0.5) + 0.5
        b.tube([(math.cos(a) * 0.14, math.sin(a) * 0.14, 0.36), (math.cos(a) * 0.46, math.sin(a) * 0.46, 0.03)], [0.09, 0.035], sides=5, col=birch, col_hi=br_hi, col_lo=br_lo, mat="wood")
    b.tube([(0.0, 0.0, 0.0), (0.08, -0.05, 0.95), (-0.06, 0.06, 1.98), (0.04, 0.02, 2.95)], [0.24, 0.19, 0.15, 0.10], sides=8, col=birch, col_hi=br_hi, col_lo=br_lo, mat="wood")
    # Crisp signature horizontal dark charcoal birch bark lenticel bands!
    for bz, bx, by, br in ((0.46, 0.04, -0.02, 0.225), (0.98, 0.08, -0.05, 0.198), (1.48, 0.01, 0.01, 0.175), (2.06, -0.05, 0.05, 0.152), (2.54, 0.00, 0.04, 0.130)):
        b.lathe([(br, bz - 0.035), (br, bz + 0.035)], center=(bx, by, 0.0), sides=8, col=band, col_hi=bd_hi, col_lo=bd_lo, mat="wood")
    # Delicate high pale birch forks + 6 airy sunlit golden-lime foliage puffs!
    forks = [
        ((-0.04, 0.04, 2.22), (-0.72, 0.36, 3.36), 0.80, 0.72, leaf1, l1_hi, l1_lo, 1041),
        ((0.02,  0.02, 2.42), (0.76, -0.28, 3.48), 0.78, 0.70, leaf2, l2_hi, l2_lo, 1042),
        ((0.02,  0.02, 2.58), (0.28,  0.66, 3.62), 0.74, 0.68, leaf1, l1_hi, l1_lo, 1043),
        ((0.00,  0.00, 2.38), (-0.36, -0.64, 3.24), 0.72, 0.66, leaf2, l2_hi, l2_lo, 1044),
    ]
    for p0, p1, rx, rz, c, chi, clo, sd in forks:
        b.tube([p0, p1], [0.085, 0.04], sides=5, col=birch, col_hi=br_hi, col_lo=br_lo, mat="wood")
        b.sphere((p1[0], p1[1], p1[2] + 0.22), rx, rx * 0.94, rz, subdiv=2, seed=sd, col=c, col_hi=chi, col_lo=clo, disp=0.14, mat="foliage")
    b.sphere((0.04, 0.02, 4.08), 0.96, 0.92, 0.76, subdiv=2, seed=1045, col=leaf2, col_hi=l2_hi, col_lo=l2_lo, disp=0.14, mat="foliage")
    b.sphere((-0.12, 0.08, 4.54), 0.60, 0.58, 0.46, subdiv=2, seed=1046, col=leaf1, col_hi=l1_hi, col_lo=l1_lo, disp=0.12, mat="foliage")
    return b


def build_bush_berry():
    """73. Lush multi-lobed dark-emerald woodland berry bush dotted w/ bright crimson berries & tiny cream blossoms (1.48m x 0.96m)."""
    b = F2PBuilder("bush_berry", default_mat="foliage")
    leaf1, l1_hi, l1_lo = "#246E2C", "#4EB856", "#103614"
    leaf2, l2_hi, l2_lo = "#328434", "#66D064", "#16441A"
    berry, by_hi, by_lo = "#DC2230", "#FF6C76", "#780C14"
    bloom, bl_hi, bl_lo = "#FAF4DC", "#FFFFFF", "#C0B89E"
    # Woody inner twig base + 5 lush irregular displaced foliage lobes!
    b.lathe([(0.22, 0.0), (0.18, 0.28)], sides=6, col="#5C3E24", col_hi="#865C38", col_lo="#2E1E10", mat="wood")
    lobes = [
        ((0.0,   0.0,  0.46), 0.54, 0.50, 0.44, leaf1, l1_hi, l1_lo, 1060),
        ((-0.38, -0.14, 0.34), 0.42, 0.38, 0.34, leaf2, l2_hi, l2_lo, 1061),
        ((0.38,  0.16, 0.36), 0.44, 0.40, 0.35, leaf2, l2_hi, l2_lo, 1062),
        ((-0.14,  0.38, 0.32), 0.38, 0.36, 0.32, leaf1, l1_hi, l1_lo, 1063),
        ((0.20, -0.34, 0.30), 0.36, 0.36, 0.30, leaf1, l1_hi, l1_lo, 1064),
    ]
    for ctr, rx, ry, rz, c, chi, clo, sd in lobes:
        b.sphere(ctr, rx, ry, rz, subdiv=2, seed=sd, col=c, col_hi=chi, col_lo=clo, disp=0.14, flat_bottom=(ctr[2] < 0.35), mat="foliage")
    # 16 vivid ruby berry clusters + 8 delicate cream blossoms sitting proudly on outer bush surface!
    berries = [
        (-0.56, -0.34, 0.42), (-0.68, -0.02, 0.48), (-0.22, -0.54, 0.50), (0.18, -0.60, 0.38),
        (0.52, -0.32, 0.44), (0.72, 0.16, 0.46), (0.36, 0.56, 0.48), (-0.12, 0.64, 0.44),
        (-0.44, 0.42, 0.52), (0.04, -0.24, 0.90), (0.32, 0.14, 0.80), (-0.28, 0.06, 0.84),
        (-0.34, -0.46, 0.36), (0.46, 0.38, 0.56), (-0.54, 0.20, 0.38), (0.20, -0.44, 0.66),
    ]
    for bx, by, bz in berries:
        b.sphere((bx, by, bz), 0.068, 0.068, 0.068, subdiv=1, col=berry, col_hi=by_hi, col_lo=by_lo, mat="polished")
    for wx, wy, wz in (
        (-0.46, -0.26, 0.68), (0.44, -0.14, 0.70), (0.10, 0.48, 0.72), (-0.08, -0.48, 0.72),
        (0.60, 0.32, 0.56), (-0.36, 0.52, 0.54), (0.12, 0.08, 0.92), (-0.60, -0.18, 0.56),
    ):
        b.sphere((wx, wy, wz), 0.075, 0.075, 0.042, subdiv=1, col=bloom, col_hi=bl_hi, col_lo=bl_lo, mat="foliage")
    return b


def build_wildflower_patch():
    """74. Sculpted natural 3D meadow cluster of daisies, buttercups, violet/blue wildflowers & curved leafy stems (1.28m x 0.56m)."""
    b = F2PBuilder("wildflower_patch", default_mat="foliage")
    stem, st_hi, st_lo = "#347E2C", "#66C658", "#184214"
    leaf, lf_hi, lf_lo = "#2E7428", "#5EB650", "#143A12"
    # Curved lush basal meadow leaves fanning gently across 2 organic sub-clumps
    for cx, cy in ((-0.22, -0.06), (0.24, 0.08)):
        for k in range(6):
            a = k * (math.pi / 3.0) + 0.2
            ca, sa = math.cos(a), math.sin(a)
            b.tube([(cx + ca * 0.04, cy + sa * 0.04, 0.02), (cx + ca * 0.22, cy + sa * 0.22, 0.16), (cx + ca * 0.38, cy + sa * 0.38, 0.08)], [0.042, 0.036, 0.010], sides=4, col=leaf, col_hi=lf_hi, col_lo=lf_lo, mat="foliage")
    # 11 slender arching flower stems crowned w/ distinct sculpted meadow blooms (white daisies, gold buttercups, sky-blue & lavender)!
    blooms = [
        (-0.34, -0.16, 0.44, -0.08, -0.05, "#F8F6EE", "#FFFFFF", "#C4BFA8", "#F2C424"),
        (-0.14,  0.14, 0.52, -0.04,  0.06, "#F5CA28", "#FFF888", "#A88010", "#D47A14"),
        (-0.26,  0.22, 0.38, -0.09,  0.07, "#589EF2", "#B2D8FF", "#285EA4", "#FFF078"),
        (-0.04, -0.22, 0.42,  0.02, -0.08, "#B468E8", "#EBB8FF", "#682C96", "#FFF078"),
        ( 0.16, -0.14, 0.54,  0.06, -0.05, "#F8F6EE", "#FFFFFF", "#C4BFA8", "#F2C424"),
        ( 0.34,  0.04, 0.46,  0.10,  0.02, "#589EF2", "#B2D8FF", "#285EA4", "#FFF078"),
        ( 0.22,  0.26, 0.48,  0.07,  0.08, "#F5CA28", "#FFF888", "#A88010", "#D47A14"),
        ( 0.42,  0.20, 0.36,  0.10,  0.06, "#F8F6EE", "#FFFFFF", "#C4BFA8", "#F2C424"),
        ( 0.06,  0.04, 0.40,  0.02,  0.02, "#EA6C94", "#FFB8D0", "#962C50", "#FFF078"),
        (-0.42,  0.04, 0.36, -0.10,  0.02, "#F5CA28", "#FFF888", "#A88010", "#D47A14"),
        ( 0.36, -0.24, 0.38,  0.09, -0.08, "#B468E8", "#EBB8FF", "#682C96", "#FFF078"),
    ]
    for bx, by, h, lx, ly, pm, phi, plo, ctr_c in blooms:
        b.tube([(bx, by, 0.0), (bx + lx * 0.5, by + ly * 0.5, h * 0.55), (bx + lx, by + ly, h)], [0.022, 0.018, 0.014], sides=5, col=stem, col_hi=st_hi, col_lo=st_lo, mat="foliage")
        fx, fy = bx + lx, by + ly
        b.lathe([(0.02, h - 0.01), (0.115, h + 0.02), (0.09, h + 0.045), (0.03, h + 0.025)], center=(fx, fy, 0.0), sides=7, col=pm, col_hi=phi, col_lo=plo, mat="foliage")
        b.sphere((fx, fy, h + 0.045), 0.042, 0.042, 0.032, subdiv=1, col=ctr_c, col_hi="#FFFFFF", col_lo=ctr_c, mat="foliage")
    return b


def build_mossy_boulder_fern():
    """75. Weathered mossy granite boulder cradled w/ lush arching forest ferns & red-capped woodland toadstools (1.82m x 1.04m)."""
    b = F2PBuilder("mossy_boulder_fern", default_mat="stone")
    st, st_hi, st_lo = "#787B82", "#A8ACB4", "#44464C"
    dk, dk_hi, dk_lo = "#60636A", "#8C9098", "#34363C"
    moss, ms_hi, ms_lo = "#387E32", "#6ECA5E", "#1A4618"
    fern, fn_hi, fn_lo = "#2E8630", "#68D25E", "#144816"
    # Rounded weathered granite boulder + flanking companion stone
    b.sphere((-0.12, 0.04, 0.0), 0.72, 0.62, 0.80, subdiv=2, seed=1085, col=st, col_hi=st_hi, col_lo=st_lo, disp=0.12, flat_bottom=True)
    b.sphere((0.50, -0.20, 0.0), 0.44, 0.38, 0.48, subdiv=1, seed=1086, col=dk, col_hi=dk_hi, col_lo=dk_lo, disp=0.12, flat_bottom=True)
    # Lush plush emerald moss cushions crowning both boulder shoulders visibly from every angle!
    b.sphere((-0.14, 0.04, 0.78), 0.62, 0.52, 0.22, subdiv=2, seed=1087, col=moss, col_hi=ms_hi, col_lo=ms_lo, disp=0.08, mat="foliage")
    b.sphere((0.48, -0.18, 0.46), 0.34, 0.28, 0.14, subdiv=1, seed=1088, col=moss, col_hi=ms_hi, col_lo=ms_lo, mat="foliage")
    # 7 gracefully arching curved forest fern fronds fanning proudly outward around the boulder!
    fern_angles = (-2.65, -2.05, -1.45, -0.65, 0.35, 1.35, 2.25)
    for idx, a in enumerate(fern_angles):
        ca, sa = math.cos(a), math.sin(a)
        bx, by = ca * 0.56, sa * 0.50
        reach = 0.56 + (idx % 2) * 0.10
        pk_z = 0.48 + (idx % 3) * 0.08
        b.tube(
            [(bx, by, 0.04), (bx + ca * reach * 0.42, by + sa * reach * 0.42, pk_z * 0.92), (bx + ca * reach * 0.78, by + sa * reach * 0.78, pk_z), (bx + ca * reach, by + sa * reach, pk_z * 0.48)],
            [0.06, 0.088, 0.068, 0.014], sides=5, col=fern, col_hi=fn_hi, col_lo=fn_lo, mat="foliage",
        )
    # 3 charming red-capped spotted woodland toadstools nestled beside the rock base!
    for mx, my, h, cr in ((0.22, -0.60, 0.25, 0.135), (0.44, -0.52, 0.18, 0.10), (-0.52, -0.50, 0.21, 0.115)):
        b.tube([(mx, my, 0.0), (mx, my, h)], [cr * 0.34, cr * 0.26], sides=6, col="#EAE4D2", col_hi="#FFFFFF", col_lo="#A8A08C", mat="wood")
        b.lathe([(cr * 0.25, h - 0.01), (cr, h), (cr * 0.82, h + cr * 0.46), (0.01, h + cr * 0.72)], center=(mx, my, 0.0), sides=8, col="#CC3026", col_hi="#FF6A5E", col_lo="#76140E", mat="polished")
        b.sphere((mx, my, h + cr * 0.70), cr * 0.26, cr * 0.26, cr * 0.14, subdiv=1, col="#FAF6EA", col_hi="#FFFFFF", col_lo="#C0B8A4", mat="wood")
    return b


# ===========================================================================
# GROUP 11: WAVE 10 1:1 UNDERGROUND / SUBSOLO ICONIC PROPS (6 MODELS)
# ===========================================================================

def build_cave_column_tall():
    """76. Authentic OSRS floor-to-ceiling natural cavern stalagmite-stalactite limestone column (1.6m x 5.4m)."""
    b = F2PBuilder("cave_column_tall", default_mat="stone")
    rock, rk_hi, rk_lo = "#7E6B50", "#AE9774", "#443828"
    dark, dk_hi, dk_lo = "#64543E", "#907B5E", "#32291C"
    # Organic ribbed hourglass stalagmite-meets-stalactite profile (wide flared root -> slender waist -> flared ceiling capital!)
    b.lathe(
        [
            (0.82, 0.0), (0.72, 0.42), (0.56, 1.08), (0.42, 1.92),
            (0.35, 2.75), (0.40, 3.60), (0.54, 4.45), (0.74, 5.10), (0.80, 5.40),
        ],
        sides=10, col=rock, col_hi=rk_hi, col_lo=rk_lo, rib_amp=0.14, rib_freq=6, mat="stone",
    )
    # 4 natural stalagmite root buttresses + rock clods hugging the cavern floor
    for k in range(4):
        a = k * (math.pi * 0.5) + 0.35
        ca, sa = math.cos(a), math.sin(a)
        b.lathe(
            [(0.26, 0.0), (0.18, 0.52), (0.04, 1.18)],
            center=(ca * 0.52, sa * 0.52, 0.0), sides=6, col=dark, col_hi=dk_hi, col_lo=dk_lo, rib_amp=0.10, rib_freq=5,
        )
    return b


def build_sewer_drain_pipe():
    """77. Authentic OSRS protruding cylindrical stone sewer drain pipe w/ iron bars & mossy culvert cradle (1.10m x 1.16m x 1.12m)."""
    b = F2PBuilder("sewer_drain_pipe", default_mat="stone")
    st, st_hi, st_lo = "#76797A", "#A4A8AA", "#3E4042"
    dk, dk_hi, dk_lo = "#5A5D5E", "#868A8C", "#2C2E30"
    moss, ms_hi, ms_lo = "#446B3E", "#70A466", "#20381C"
    iron, ir_hi, ir_lo = "#343840", "#646C7A", "#14161A"
    # Damp mossy rectangular stone culvert mount plinth resting solidly on floor (Z=0..0.28m)
    b.box((0.0, 0.10, 0.14), (1.06, 0.96, 0.28), col=dk, col_hi=dk_hi, col_lo=dk_lo, bevel=0.025)
    # Heavy stone backing wall flange collar (at +Y = wall side)
    b.lathe([(0.58, -0.10), (0.58, 0.10)], center=(0.0, 0.44, 0.62), rot=(math.pi * 0.5, 0, 0), sides=12, col=dk, col_hi=dk_hi, col_lo=dk_lo)
    # Protruding horizontal hollow cylindrical stone sewer barrel extending toward -Y (front)!
    b.lathe([(0.48, -0.54), (0.48, 0.44), (0.37, 0.44), (0.37, -0.48)], center=(0.0, 0.0, 0.62), rot=(math.pi * 0.5, 0, 0), sides=12, col=st, col_hi=st_hi, col_lo=st_lo)
    # Flared stone lip ring at the front mouth (-Y)
    b.lathe([(0.53, -0.56), (0.53, -0.42), (0.38, -0.42), (0.38, -0.56)], center=(0.0, 0.0, 0.62), rot=(math.pi * 0.5, 0, 0), sides=12, col="#84888A", col_hi="#B2B7BA", col_lo=st_lo)
    # Pitch-dark recessed sewer tunnel throat inside the pipe mouth
    b.lathe([(0.37, -0.40), (0.37, -0.34)], center=(0.0, 0.0, 0.62), rot=(math.pi * 0.5, 0, 0), sides=12, col="#0F1114", col_hi="#1A1D22", col_lo="#050608", unlit=True)
    # 3 rusted forged-iron vertical grate bars guarding the pipe opening
    for ox in (-0.18, 0.0, 0.18):
        b.tube([(ox, -0.46, 0.28), (ox, -0.46, 0.96)], [0.026, 0.026], sides=5, col=iron, col_hi=ir_hi, col_lo=ir_lo, mat="iron")
    b.tube([(-0.34, -0.46, 0.62), (0.34, -0.46, 0.62)], [0.024, 0.024], sides=5, col=iron, col_hi=ir_hi, col_lo=ir_lo, mat="iron")
    # Wet mossy sludge patches clinging along lower culvert lip
    for ox in (-0.28, 0.18):
        b.sphere((ox, -0.46, 0.20), 0.18, 0.12, 0.09, subdiv=1, col=moss, col_hi=ms_hi, col_lo=ms_lo, mat="foliage")
    return b


def build_crimson_velvet_drape():
    """78. Tall floor-to-ceiling pleated vivid crimson velvet vampire-crypt wall drape w/ gold sash (1.28m x 0.24m x 2.58m)."""
    b = F2PBuilder("crimson_velvet_drape", default_mat="wood")
    crim, cr_hi, cr_lo = "#B81420", "#F23B48", "#5A060C"
    deep, dp_hi, dp_lo = "#8E0E18", "#C82834", "#400408"
    gold, g_hi, g_lo = "#E4B428", "#FFE680", "#8E660A"
    iron, ir_hi, ir_lo = "#30343C", "#606876", "#121418"
    # Wrought-iron gothic wall hanging rod w/ spear-point finials at top (Z=2.50m)
    b.tube([(-0.62, 0.0, 2.50), (0.62, 0.0, 2.50)], [0.036, 0.036], sides=8, col=iron, col_hi=ir_hi, col_lo=ir_lo, mat="iron")
    for sx in (-0.66, 0.66):
        b.sphere((sx, 0.0, 2.50), 0.062, 0.062, 0.062, subdiv=1, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    # 5 sculpted undulating vertical crimson velvet curtain pleats sweeping down to ground (Z=0 -> 2.48m)!
    for k in range(5):
        px = -0.44 + k * 0.22
        pinch = px * 0.68
        c, chi, clo = (crim, cr_hi, cr_lo) if k % 2 == 0 else (deep, dp_hi, dp_lo)
        pts = [
            (px, -0.02, 2.48),
            (px * 0.88, -0.05 + (k % 2) * 0.03, 1.78),
            (pinch, -0.03, 1.06),
            (px * 0.94, -0.06 + (k % 2) * 0.03, 0.42),
            (px * 1.04, -0.05, 0.02),
        ]
        b.tube(pts, [0.115, 0.110, 0.088, 0.115, 0.125], sides=7, col=c, col_hi=chi, col_lo=clo, mat="wood")
    # Ornate golden velvet tie-back sash cord & twin hanging gold tassels at mid-waist (Z=1.06m)!
    b.box((0.0, -0.03, 1.06), (0.76, 0.16, 0.11), col=gold, col_hi=g_hi, col_lo=g_lo, bevel=0.02, mat="gold")
    for sx in (-0.32, 0.32):
        b.tube([(sx, -0.09, 1.02), (sx * 1.08, -0.10, 0.68)], [0.026, 0.044], sides=6, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    # Rich gold fringe hem along bottom edge
    b.box((0.0, -0.04, 0.045), (1.10, 0.16, 0.09), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    return b


def build_stonehenge_trilithon():
    """79. Iconic prehistoric OSRS Runecrafting Altar 3-stone rough-hewn grey Stonehenge Trilithon arch (2.82m x 0.96m x 3.24m)."""
    b = F2PBuilder("stonehenge_trilithon", default_mat="stone")
    st, st_hi, st_lo = "#7C8086", "#AAB0B8", "#44474C"
    dk, dk_hi, dk_lo = "#64686E", "#90969E", "#34363A"
    moss, ms_hi, ms_lo = "#42763A", "#70B462", "#1E401A"
    # Twin massive rough-hewn slightly inward-leaning megalith upright monoliths (clear 1.38m walkthrough!)
    for s in (-1, 1):
        b.box((s * 0.96, 0.0, 1.32), (0.72, 0.78, 2.66), col=st, col_hi=st_hi, col_lo=st_lo, rot=(0.0, s * 0.045, s * 0.03), taper_x=0.86, taper_y=0.90, bevel=0.07)
        # Weathered protruding stone shoulder chips & grounding base boulders
        b.sphere((s * 1.08, 0.06, 0.0), 0.42, 0.46, 0.36, subdiv=1, seed=1110 + s, col=dk, col_hi=dk_hi, col_lo=dk_lo, disp=0.14, flat_bottom=True)
    # Massive chunky horizontal rough-hewn stone lintel slab crowning the two monoliths (Z=2.56 -> 3.24m)!
    b.box((0.0, 0.0, 2.90), (2.82, 0.92, 0.68), col="#868A90", col_hi="#B6BCC4", col_lo=dk_lo, taper_x=0.94, taper_y=0.92, bevel=0.08)
    # Subtle moss tufts clinging to lintel seam & weathered stone joints
    b.sphere((-0.82, -0.34, 2.56), 0.30, 0.16, 0.18, subdiv=1, col=moss, col_hi=ms_hi, col_lo=ms_lo, mat="foliage")
    b.sphere((0.64, 0.32, 3.20), 0.42, 0.24, 0.12, subdiv=1, col=moss, col_hi=ms_hi, col_lo=ms_lo, mat="foliage")
    return b


def build_tzhaar_obsidian_vein():
    """80. Towering jagged pitch-black volcanic TzHaar obsidian crag formation laced w/ proud glowing crimson magma veins (2.6m x 2.9m)."""
    b = F2PBuilder("tzhaar_obsidian_vein", default_mat="stone")
    obs, ob_hi, ob_lo = "#1D1920", "#443C4E", "#09070B"
    crim, cr_hi, cr_lo = "#E81C0E", "#FF6824", "#7C0A04"
    mag, mg_hi, mg_lo = "#FF6A14", "#FFD242", "#B42404"
    # Cluster of 5 sharp interlocking volcanic obsidian basalt crag monoliths!
    b.crystal((0.0, 0.0, 0.0), radius=0.82, height=2.76, sides=6, rot=(0.06, -0.05, 0.2), col=obs, col_hi=ob_hi, col_lo=ob_lo, mat="polished")
    b.crystal((-0.66, 0.26, 0.0), radius=0.58, height=1.96, sides=5, rot=(0.14, -0.22, 0.8), col=obs, col_hi=ob_hi, col_lo=ob_lo, mat="stone")
    b.crystal((0.68, -0.20, 0.0), radius=0.56, height=1.82, sides=5, rot=(-0.12, 0.24, -0.5), col=obs, col_hi=ob_hi, col_lo=ob_lo, mat="polished")
    b.crystal((0.20, 0.62, 0.0), radius=0.46, height=1.34, sides=5, rot=(-0.22, 0.06, 1.4), col=obs, col_hi=ob_hi, col_lo=ob_lo, mat="stone")
    b.crystal((-0.24, -0.58, 0.0), radius=0.48, height=1.24, sides=5, rot=(0.24, -0.08, -1.1), col=obs, col_hi=ob_hi, col_lo=ob_lo, mat="stone")
    # 6 bold proud glowing molten crimson-magma fissure veins wrapping OUTSIDE the obsidian facets (360° visible!)
    veins = [
        [(-0.08, -0.94, 0.12), (0.14, -0.78, 0.78), (0.24, -0.68, 1.44), (0.04, -0.46, 2.08), (-0.04, -0.22, 2.48)],
        [(0.14, -0.78, 0.78), (0.64, -0.62, 1.06), (0.86, -0.32, 1.48)],
        [(-0.18, -0.76, 0.68), (-0.68, -0.28, 1.08), (-0.82, 0.14, 1.56)],
        [(0.96, -0.14, 0.14), (0.78, 0.26, 0.88), (0.52, 0.44, 1.54), (0.20, 0.28, 2.22)],
        [(-0.92, 0.22, 0.14), (-0.72, 0.56, 0.86), (-0.42, 0.56, 1.62), (-0.12, 0.32, 2.26)],
        [(0.10, 0.90, 0.14), (-0.14, 0.76, 0.82), (0.08, 0.54, 1.58), (0.02, 0.28, 2.30)],
    ]
    for pts in veins:
        b.tube(pts, [max(0.042, 0.082 - i * 0.010) for i in range(len(pts))], sides=5, col=crim, col_hi=cr_hi, col_lo=cr_lo, mat="emit_red", unlit=True)
    # Bright golden-orange molten magma heart nodes glowing at key fissure junctions!
    for hx, hy, hz in ((0.14, -0.78, 0.78), (0.24, -0.68, 1.44), (-0.68, -0.28, 1.08), (0.78, 0.26, 0.88), (-0.72, 0.56, 0.86), (-0.14, 0.76, 0.82)):
        b.sphere((hx, hy, hz), 0.11, 0.11, 0.13, subdiv=1, col=mag, col_hi=mg_hi, col_lo=mg_lo, mat="emit_fire", unlit=True)
    return b


def build_essence_spire_giant():
    """81. Iconic 5.8m Rune Essence Mine giant spiraling silvery-grey stone spire curving to a twisted peak (3.4m x 5.8m)."""
    b = F2PBuilder("essence_spire_giant", default_mat="stone")
    ess, es_hi, es_lo = "#9EA3AC", "#E2E6F0", "#565B64"
    dk, dk_hi, dk_lo = "#7D828C", "#B4BAC6", "#42464E"
    cyan, cy_hi, cy_lo = "#74D8FF", "#E2FAFF", "#2882B4"
    # Broad craggy grey-white essence mountain skirt anchored cleanly at Z=0
    b.lathe([(1.68, 0.0), (1.52, 0.52), (1.28, 1.18), (0.98, 1.92)], sides=10, col=dk, col_hi=dk_hi, col_lo=dk_lo, rib_amp=0.14, rib_freq=6, mat="stone")
    # Iconic spiraling twisted horn-tipped Rune Essence spire curving dramatically upward to 5.8m!
    spire_pts = []
    spire_rads = []
    for i in range(13):
        t = i / 12.0
        z = 0.25 + t * 5.55
        ang = t * math.pi * 1.45
        sway = (t ** 1.7) * 0.62
        spire_pts.append((math.cos(ang) * sway, math.sin(ang) * sway, z))
        spire_rads.append(max(0.04, 1.18 * ((1.0 - t) ** 1.15) + 0.05))
    b.tube(spire_pts, spire_rads, sides=9, col=ess, col_hi=es_hi, col_lo=es_lo, mat="stone")
    # 5 faceted essence crystal outcrop shoulders jutting around the lower mountain skirt
    for k in range(5):
        a = k * (2.0 * math.pi / 5.0) + 0.3
        ca, sa = math.cos(a), math.sin(a)
        b.crystal((ca * 1.18, sa * 1.18, 0.0), radius=0.46, height=1.35 + (k % 2) * 0.45, sides=6, rot=(sa * 0.22, -ca * 0.22, a), col=ess, col_hi=es_hi, col_lo=es_lo, mat="polished")
    # Luminous arcane pale-cyan rune essence energy vein spiraling gracefully up the giant monolith!
    vein_pts = []
    for i in range(15):
        t = i / 14.0
        z = 0.45 + t * 4.55
        ang = t * math.pi * 2.6 + 0.4
        r = max(0.16, 1.16 * ((1.0 - t * 0.85) ** 1.1) + 0.08)
        cx = math.cos(t * math.pi * 1.45) * ((t ** 1.7) * 0.62)
        cy = math.sin(t * math.pi * 1.45) * ((t ** 1.7) * 0.62)
        vein_pts.append((cx + math.cos(ang) * r, cy + math.sin(ang) * r, z))
    b.tube(vein_pts, [0.065 * (1.0 - 0.55 * (i / 14.0)) for i in range(15)], sides=5, col=cyan, col_hi=cy_hi, col_lo=cy_lo, mat="emit_cyan", unlit=True)
    return b


# ===========================================================================
# COMPLETE REGISTRY OF ALL 81 AUTHENTIC F2P + WAVE 4/6/7/10 HDOS WORLD MODELS
# ===========================================================================
F2P_REGISTRY = [
    # Coffin Open + 4 Authentic Town Heraldic Banners (5)
    ("coffin_open",             "prop",         "ground_center",            build_coffin_open),
    ("banner_lumbridge",        "architecture", "ground_center_front_posZ", build_banner_lumbridge),
    ("banner_varrock",          "architecture", "ground_center_front_posZ", build_banner_varrock),
    ("banner_falador",          "architecture", "ground_center_front_posZ", build_banner_falador),
    ("banner_alkharid",         "architecture", "ground_center_front_posZ", build_banner_alkharid),
    # 5 Distinct Elemental Runecrafting Altars (5)
    ("altar_mind",              "station",      "ground_center",            build_altar_mind),
    ("altar_water",             "station",      "ground_center",            build_altar_water),
    ("altar_earth",             "station",      "ground_center",            build_altar_earth),
    ("altar_fire",              "station",      "ground_center",            build_altar_fire),
    ("altar_body",              "station",      "ground_center",            build_altar_body),
    # 14 Iconic Architectural Hero Pieces (14)
    ("castle_gatehouse_arch",   "architecture", "ground_center_front_posZ", build_castle_gatehouse_arch),
    ("ge_pavilion_canopy",      "landmark",     "ground_center",            build_ge_pavilion_canopy),
    ("ge_arch_gate",            "architecture", "ground_center_front_posZ", build_ge_arch_gate),
    ("spirit_tree",             "landmark",     "ground_center_front_posZ", build_spirit_tree),
    ("church_belltower",        "landmark",     "ground_center",            build_church_belltower),
    ("alkharid_archway",        "architecture", "ground_center_front_posZ", build_alkharid_archway),
    ("bazaar_tent_striped",     "architecture", "ground_center_front_posZ", build_bazaar_tent_striped),
    ("duel_arena_bleachers",    "architecture", "ground_center_front_posZ", build_duel_arena_bleachers),
    ("stone_wall_low",          "architecture", "ground_center",            build_stone_wall_low),
    ("stile_wood",              "architecture", "ground_center",            build_stile_wood),
    ("canoe_station",           "station",      "ground_center",            build_canoe_station),
    ("barber_pole",             "prop",         "ground_center",            build_barber_pole),
    ("jackal_statue",           "landmark",     "ground_center_front_posZ", build_jackal_statue),
    ("axe_in_stump",            "prop",         "ground_center",            build_axe_in_stump),
    # 12 Cozy Shop/House Interior & Town Clutter Props (12)
    ("shop_counter_wood",       "interior",     "ground_center_front_posZ", build_shop_counter_wood),
    ("shop_shelves_stocked",    "interior",     "ground_center_front_posZ", build_shop_shelves_stocked),
    ("cupboard_wood",           "interior",     "ground_center_front_posZ", build_cupboard_wood),
    ("study_desk_scrolls",      "interior",     "ground_center_front_posZ", build_study_desk_scrolls),
    ("rug_woven_oval",          "interior",     "ground_center",            build_rug_woven_oval),
    ("archery_target",          "prop",         "ground_center_front_posZ", build_archery_target),
    ("combat_dummy",            "prop",         "ground_center_front_posZ", build_combat_dummy),
    ("stocks_pillory",          "prop",         "ground_center_front_posZ", build_stocks_pillory),
    ("cabbage_patch",           "nature",       "ground_center",            build_cabbage_patch),
    ("onion_patch",             "nature",       "ground_center",            build_onion_patch),
    ("potato_patch",            "nature",       "ground_center",            build_potato_patch),
    ("mining_cart_rails",       "prop",         "ground_center",            build_mining_cart_rails),
    # 8 F2P Quest & Dungeon Interactables (8)
    ("drain_grate",             "quest",        "ground_center",            build_drain_grate),
    ("wall_lever",              "quest",        "ground_center_front_posZ", build_wall_lever),
    ("stronghold_gate",         "architecture", "ground_center_front_posZ", build_stronghold_gate),
    ("stronghold_chest",        "quest",        "ground_center_front_posZ", build_stronghold_chest),
    ("witch_shelf_ingredients", "interior",     "ground_center_front_posZ", build_witch_shelf_ingredients),
    ("prison_cell_bars",        "architecture", "ground_center_front_posZ", build_prison_cell_bars),
    ("pirate_chest_buried",     "quest",        "ground_center_front_posZ", build_pirate_chest_buried),
    ("barronite_rock",          "mining",       "ground_center",            build_barronite_rock),
    # 3 Ambient Nature & Wildlife Props (3)
    ("lily_pad",                "nature",       "ground_center",            build_lily_pad),
    ("bee_swarm_flowers",       "nature",       "ground_center",            build_bee_swarm_flowers),
    ("mole_hill",               "nature",       "ground_center",            build_mole_hill),
    # 4 Wave 4 Iconic Bonus Hero Props (4)
    ("barrows_sarcophagus",     "quest",        "ground_center",            build_barrows_sarcophagus),
    ("dramen_tree",             "nature",       "ground_center",            build_dramen_tree),
    ("kbd_lever",               "quest",        "ground_center_front_posZ", build_kbd_lever),
    ("fairy_mushroom_ring",     "landmark",     "ground_center",            build_fairy_mushroom_ring),
    # 3 Wave 6 Ultimate Endgame Hero Props (3)
    ("tzhaar_lava_vent",        "landmark",     "ground_center",            build_tzhaar_lava_vent),
    ("godwars_altar",           "station",      "ground_center_front_posZ", build_godwars_altar),
    ("slayer_chain_pillar",     "architecture", "ground_center",            build_slayer_chain_pillar),
    # 15 Wave 7 HDOS Dungeon, Interior & Overworld Scenery Pack (15)
    ("standing_brazier",        "prop",         "ground_center",            build_standing_brazier),
    ("bone_pile",               "prop",         "ground_center",            build_bone_pile),
    ("dungeon_rubble",          "prop",         "ground_center",            build_dungeon_rubble),
    ("stalagmite_cluster",      "nature",       "ground_center",            build_stalagmite_cluster),
    ("wooden_barricade",        "prop",         "ground_center_front_posZ", build_wooden_barricade),
    ("bed_wood",                "interior",     "ground_center_front_posZ", build_bed_wood),
    ("candelabra_stand",        "interior",     "ground_center",            build_candelabra_stand),
    ("dungeon_iron_cage",       "prop",         "ground_center",            build_dungeon_iron_cage),
    ("royal_tapestry_banner",   "interior",     "ground_center_front_posZ", build_royal_tapestry_banner),
    ("tree_evergreen",          "nature",       "ground_center",            build_tree_evergreen),
    ("fern_clump",              "nature",       "ground_center",            build_fern_clump),
    ("fallen_log",              "nature",       "ground_center",            build_fallen_log),
    ("stone_ruin_arch",         "architecture", "ground_center_front_posZ", build_stone_ruin_arch),
    ("cliff_rock_outcrop",      "nature",       "ground_center",            build_cliff_rock_outcrop),
    ("river_cattails",          "nature",       "ground_center",            build_river_cattails),
    # 6 Wave 7B Botanical Variation Pack (6 — kills tree & foliage repetition!)
    ("tree_regular_v2",         "nature",       "ground_center",            build_tree_regular_v2),
    ("tree_oak_gnarled",        "nature",       "ground_center",            build_tree_oak_gnarled),
    ("tree_birch",              "nature",       "ground_center",            build_tree_birch),
    ("bush_berry",              "nature",       "ground_center",            build_bush_berry),
    ("wildflower_patch",        "nature",       "ground_center",            build_wildflower_patch),
    ("mossy_boulder_fern",      "nature",       "ground_center",            build_mossy_boulder_fern),
    # 6 Wave 10 1:1 Underground / Subsolo Iconic Props (6)
    ("cave_column_tall",        "architecture", "ground_center",            build_cave_column_tall),
    ("sewer_drain_pipe",        "architecture", "ground_center_front_posZ", build_sewer_drain_pipe),
    ("crimson_velvet_drape",    "interior",     "ground_center_front_posZ", build_crimson_velvet_drape),
    ("stonehenge_trilithon",    "landmark",     "ground_center_front_posZ", build_stonehenge_trilithon),
    ("tzhaar_obsidian_vein",    "landmark",     "ground_center",            build_tzhaar_obsidian_vein),
    ("essence_spire_giant",     "landmark",     "ground_center",            build_essence_spire_giant),
]


def inspect_glb(path: str):
    with open(path, "rb") as f:
        magic, version, _ = struct.unpack("<4sII", f.read(12))
        assert magic == b"glTF" and version == 2, f"Invalid GLB header in {path}"
        chunk_len, chunk_type = struct.unpack("<I4s", f.read(8))
        assert chunk_type == b"JSON"
        gltf = json.loads(f.read(chunk_len).decode("utf-8"))

    prims = gltf["meshes"][0]["primitives"]
    assert len(prims) >= 1
    bmin, bmax = [1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]
    tris, verts = 0, 0
    for prim in prims:
        attrs = prim["attributes"]
        for req in ("POSITION", "NORMAL", "COLOR_0"):
            assert req in attrs, f"Missing {req} in {path}"
        pa = gltf["accessors"][attrs["POSITION"]]
        for k in range(3):
            assert not (math.isnan(pa["min"][k]) or math.isnan(pa["max"][k])), f"NaN in {path}"
            bmin[k] = min(bmin[k], pa["min"][k])
            bmax[k] = max(bmax[k], pa["max"][k])
        verts += pa["count"]
        tris += gltf["accessors"][prim["indices"]]["count"] // 3
    for mat in gltf.get("materials", []):
        ef = mat.get("emissiveFactor")
        if ef is not None:
            assert not (ef[0] > 0.99 and ef[1] > 0.99 and ef[2] > 0.99), f"Solid white emissive in {path}: {mat}"
    bmin = [round(v, 4) for v in bmin]
    bmax = [round(v, 4) for v in bmax]
    assert abs(bmin[1]) <= 0.001, f"Non-zero ground pivot minY={bmin[1]} in {path}"
    return {
        "boundsMin": bmin,
        "boundsMax": bmax,
        "size": [round(bmax[i] - bmin[i], 4) for i in range(3)],
        "triangles": tris,
        "vertices": verts,
        "primitives": len(prims),
        "materials": [m.get("name", "?") for m in gltf.get("materials", [])],
        "bytes": os.path.getsize(path),
    }


def main():
    import sys
    only_set = None
    for arg in sys.argv:
        if arg.startswith("--only="):
            only_set = {s.strip() for s in arg.split("=", 1)[1].split(",") if s.strip()}

    os.makedirs(OUT_DIR, exist_ok=True)
    mpath = os.path.join(OUT_DIR, "manifest_f2p.json")
    if only_set and os.path.exists(mpath):
        with open(mpath, "r", encoding="utf-8") as f:
            manifest = json.load(f)
    else:
        manifest = {
            "version": 1,
            "pack": "wave1_f2p_structures_interiors_quests",
            "style": "HDOS_2008_2010_PBR",
            "generator": "tools/blender/pack_f2p_structures.py (Blender 4.5.9 LTS, 38-deg AutoSmooth + Multi-Slot PBR)",
            "count": 0,
            "models": {},
        }

    for name, cat, pivot, fn in F2P_REGISTRY:
        if only_set is not None and name not in only_set:
            continue
        bpy.ops.wm.read_factory_settings(use_empty=True)
        obj, _ = fn().build_object()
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
        manifest["models"][name] = {
            "file": f"{name}.glb",
            "path": f"/assets/models/world/{name}.glb",
            "category": cat,
            "pivot": pivot,
            **stats,
        }
        print(f"[OK] {name:25s} | tris={stats['triangles']:4d} | prims={stats['primitives']} | size={stats['size']} | {stats['bytes']:6d} B")

    total_tris = sum(m["triangles"] for m in manifest["models"].values())
    total_bytes = sum(m["bytes"] for m in manifest["models"].values())
    manifest["count"] = len(manifest["models"])
    manifest["totalTriangles"] = total_tris
    manifest["totalBytes"] = total_bytes
    with open(mpath, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
    print(f"\nSUCCESS: Updated manifest ({manifest['count']} Wave-1 F2P HDOS models, {total_tris} tris, {total_bytes / 1024:.1f} KB) -> {mpath}")


if __name__ == "__main__":
    main()
