#!/usr/bin/env python3
"""
Gielinor 2007 — HDOS Smooth-Shaded PBR Hero Landmarks Pack (12 Iconic Landmarks)
================================================================================
Run with:
  blender --background --python tools/blender/pack_landmarks.py

Outputs 12 standalone validated HDOS .glb models into public/assets/models/world/
and writes public/assets/models/world/manifest_landmarks.json.
(Strictly does NOT touch build_world_assets.py or any existing 91 model files!)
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


HDOS_MAT_SPECS = {
    "wood":      ("HDOS_Wood",       0.80, 0.00, 0.35, None,               0.0),
    "stone":     ("HDOS_Stone",      0.86, 0.00, 0.30, None,               0.0),
    "foliage":   ("HDOS_Foliage",    0.88, 0.00, 0.18, None,               0.0),
    "iron":      ("HDOS_Metal_Iron", 0.30, 0.76, 0.55, None,               0.0),
    "gold":      ("HDOS_Metal_Gold", 0.24, 0.84, 0.60, None,               0.0),
    "bronze":    ("HDOS_Metal_Bronze", 0.28, 0.80, 0.58, None,             0.0),
    "polished":  ("HDOS_Polished",   0.30, 0.05, 0.60, None,               0.0),
    "emit_fire": ("HDOS_Emit_Fire",  0.45, 0.00, 0.20, (1.00, 0.24, 0.02), 1.50),
    "emit_red":  ("HDOS_Emit_Red",   0.40, 0.00, 0.25, (1.00, 0.06, 0.04), 1.45),
    "emit_gold": ("HDOS_Emit_Gold",  0.40, 0.00, 0.25, (1.00, 0.74, 0.08), 1.25),
    "emit_cyan": ("HDOS_Emit_Cyan",  0.35, 0.00, 0.30, (0.20, 0.78, 1.00), 1.35),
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

    def __init__(self, bm, col_mid, col_hi=None, col_lo=None, mat_key="stone", smooth=True, jitter=0.030, ao_z=0.14, unlit=False):
        self.bm = bm
        self.col_mid = col_mid if isinstance(col_mid, tuple) else hex_rgb(col_mid)
        self.col_hi = (col_hi if isinstance(col_hi, tuple) else hex_rgb(col_hi)) if col_hi is not None else scale_rgb(self.col_mid, 1.18)
        self.col_lo = (col_lo if isinstance(col_lo, tuple) else hex_rgb(col_lo)) if col_lo is not None else scale_rgb(self.col_mid, 0.72)
        self.mat_key = mat_key
        self.smooth = smooth
        self.jitter = jitter
        self.ao_z = ao_z
        self.unlit = unlit


class LandmarkBuilder:
    def __init__(self, name: str, default_mat: str = "stone", split_angle_deg: float = 38.0):
        self.name = name
        self.default_mat = default_mat
        self.split_angle_deg = split_angle_deg
        self.parts: list[PartSpec] = []

    def _finish_bm(self, bm, col_mid, col_hi=None, col_lo=None, mat=None, smooth=True, jitter=0.028, ao_z=0.14, unlit=False):
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        self.parts.append(PartSpec(bm, col_mid, col_hi, col_lo, mat or self.default_mat, smooth, jitter, ao_z, unlit))
        return bm

    def box(self, center=(0, 0, 0), size=(1, 1, 1), col="#8A8882", col_hi=None, col_lo=None, rot=(0, 0, 0), bevel=0.0, taper_x=1.0, taper_y=1.0, mat=None, smooth=True, jitter=0.025, ao_z=0.12, unlit=False):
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

    def lathe(self, profile_rz, center=(0, 0, 0), sides=14, col="#8A8882", col_hi=None, col_lo=None, rot=(0, 0, 0), cap_bottom=True, cap_top=True, mat=None, smooth=True, jitter=0.025, ao_z=0.14, phase=0.0, unlit=False, rib_amp=0.0, rib_freq=8):
        bm = bmesh.new()
        rings = []
        for r, z in profile_rz:
            ring = []
            for s in range(sides):
                a = (2.0 * math.pi * s) / sides + phase
                rr = r * (1.0 + rib_amp * math.cos(a * rib_freq)) if rib_amp > 0 else r
                ring.append(bm.verts.new((math.cos(a) * rr, math.sin(a) * rr, z)))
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

    def tube(self, points, radii, sides=8, col="#7A5632", col_hi=None, col_lo=None, twist=0.0, cap_start=True, cap_end=True, mat=None, smooth=True, jitter=0.025, ao_z=0.12, unlit=False):
        bm = bmesh.new()
        pts = [Vector(p) for p in points]
        rings = []
        prev_u = Vector((1, 0, 0))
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
            ring = [bm.verts.new(pts[i] + (u * math.cos(2 * math.pi * s / sides + ang_off) + v * math.sin(2 * math.pi * s / sides + ang_off)) * r) for s in range(sides)]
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
        return self._finish_bm(bm, col, col_hi, col_lo, mat=mat, smooth=smooth, jitter=jitter, ao_z=ao_z, unlit=unlit)

    def sphere(self, center=(0, 0, 0), rx=0.5, ry=0.5, rz=0.5, subdiv=2, seed=1, col="#8A8882", col_hi=None, col_lo=None, disp=0.0, flat_bottom=False, mat=None, smooth=True, unlit=False):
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
        return self._finish_bm(bm, col, col_hi, col_lo, mat=mat, smooth=smooth, jitter=0.03, ao_z=0.12, unlit=unlit)

    def flame(self, center, radius=0.14, height=0.45, lean=(0.02, 0.02), twist=0.8, col_bot="#FF4810", col_top="#FFF066", mat="emit_fire"):
        pts, rads = [], []
        cx, cy, cz = center
        lx, ly = lean
        for i in range(6):
            t = i / 5.0
            pts.append((cx + lx * math.sin(t * math.pi), cy + ly * t * t, cz + height * t))
            rads.append(radius * (math.sin(t * math.pi * 0.88) * (1.0 - 0.55 * t) + 0.005) if i < 5 else 0.002)
        rads[0] = radius * 0.72
        return self.tube(pts, rads, sides=6, col=col_bot, col_hi=col_top, col_lo=col_bot, twist=twist, mat=mat, smooth=True, jitter=0.02, ao_z=0.0, unlit=True)

    def build_object(self):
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
# ALL 12 ICONIC HDOS HERO LANDMARKS
# ===========================================================================

def build_lumbridge_gatehouse_tower():
    """1. Iconic round crenelated Lumbridge Castle limestone gatehouse turret w/ sculpted ashlar brick courses, corbels & cross arrow slits (3.5m dia x 7.4m tall)."""
    b = LandmarkBuilder("lumbridge_gatehouse_tower", default_mat="stone")
    # Pale cool Lumbridge limestone matching HDOS castle walls seamlessly (21-hdos-lumbridge-castle.png!)
    stone, s_hi, s_lo = "#A4ABB4", "#C8CFD8", "#6C737C"
    mortar, m_hi, m_lo = "#555B64", "#6E7580", "#333840"
    brick_tones = [
        ("#A6ADB6", "#CBD2DC", "#6E757E"),
        ("#99A0A9", "#BEC5CF", "#646B74"),
        ("#B2B9C2", "#D6DDE7", "#777E87"),
        ("#8F969F", "#B3BAC4", "#5D646D"),
    ]

    # Recessed dark mortar inner drum core (stopped below battlement lip Z=6.18 so ZERO coplanar z-fighting!)
    b.lathe(
        [(1.70, 0.0), (1.60, 0.44), (1.45, 0.88), (1.40, 5.92), (1.42, 6.18)],
        sides=16, col=mortar, col_hi=m_hi, col_lo=m_lo
    )

    # Flared ashlar stone foundation plinth (Z: 0.0 -> 0.46m) + mid-tower string course + overhanging parapet band!
    b.lathe([(1.74, 0.0), (1.66, 0.46), (1.52, 0.88)], sides=16, col="#989FA8", col_hi="#BDC4CE", col_lo="#616770")
    b.lathe([(1.52, 3.24), (1.55, 3.34), (1.48, 3.44)], sides=16, col="#B2B9C2", col_hi="#D8DFE8", col_lo="#707780")
    b.lathe([(1.46, 5.90), (1.68, 6.20), (1.70, 6.72), (1.38, 6.72), (1.36, 6.22)], sides=16, col=stone, col_hi=s_hi, col_lo=s_lo)

    # 13 stacked running-bond sculpted ashlar masonry brick courses wrapping the cylindrical shaft (Z: 0.88 -> 5.90m)!
    # Matches the exact brick scale & tone variation of HDOS Lumbridge Castle walls!
    n_blocks = 12
    z_start, z_end = 0.88, 5.88
    n_rows = 13
    row_h = (z_end - z_start) / n_rows
    for row in range(n_rows):
        zc = z_start + (row + 0.5) * row_h
        # Slight upward taper matching the core drum + leave clear string-course band at row 6
        if abs(zc - 3.34) < 0.14:
            continue
        r_drum = 1.445 - 0.04 * (row / n_rows)
        phase = (math.pi / n_blocks) if (row % 2 == 1) else 0.0
        arc_w = (2.0 * math.pi * r_drum / n_blocks) * 0.90  # 10% vertical mortar reveal between bricks!
        for k in range(n_blocks):
            a = (2.0 * math.pi * k) / n_blocks + phase
            tone_idx = (row * 5 + k * 3 + (row ^ k)) % len(brick_tones)
            bm_c, bh_c, bl_c = brick_tones[tone_idx]
            relief = 0.012 if (tone_idx % 2 == 0) else 0.0
            rx = math.cos(a) * (r_drum + relief)
            ry = math.sin(a) * (r_drum + relief)
            b.box(
                (rx, ry, zc), (0.11, arc_w, row_h * 0.86),
                col=bm_c, col_hi=bh_c, col_lo=bl_c, rot=(0, 0, a), bevel=0.0, smooth=False
            )

    # 12 carved stone corbel brackets supporting the overhanging battlement parapet (Z: 5.86 -> 6.22m)!
    for k in range(12):
        a = k * (math.pi / 6.0)
        b.box((math.cos(a) * 1.54, math.sin(a) * 1.54, 6.04), (0.28, 0.18, 0.34), col="#9EA5AE", col_hi="#C4CBD4", col_lo="#646B74", rot=(0, 0, a), bevel=0.02)

    # Recessed dark slate rooftop battlement floor deck + central oak/iron flagpole socket collar!
    b.lathe([(1.38, 6.20), (1.38, 6.26)], sides=16, col="#6E737B", col_hi="#8E959E", col_lo="#464A52")
    b.lathe([(0.24, 6.24), (0.20, 6.56), (0.14, 6.62)], sides=8, col="#4A4F5A", col_hi="#788090", col_lo="#24272E", mat="iron")
    # 8 carved ashlar stone crenelation merlons + pale capstones crowning the turret parapet (Z: 6.70 -> 7.38m)
    for k in range(8):
        a = k * (math.pi * 0.25)
        cx, cy = math.cos(a) * 1.54, math.sin(a) * 1.54
        b.box((cx, cy, 7.02), (0.34, 0.62, 0.62), col="#A6ADB6", col_hi="#CBD2DC", col_lo="#6C737C", rot=(0, 0, a), bevel=0.025)
        b.box((cx, cy, 7.35), (0.38, 0.66, 0.08), col="#BAC1CA", col_hi="#E0E6EE", col_lo="#7C838C", rot=(0, 0, a), bevel=0.015)

    # Iconic Lumbridge Castle carved cross-shaped arrow slits framed in ashlar quoins on 4 sides at both stories!
    for z_slit in (2.15, 4.75):
        for k in range(4):
            a = k * (math.pi * 0.5)
            cx, cy = math.cos(a) * 1.48, math.sin(a) * 1.48
            b.box((cx, cy, z_slit), (0.14, 0.50, 0.98), col="#B8BFC8", col_hi="#DCE3EC", col_lo="#787F88", rot=(0, 0, a), bevel=0.02)
            b.box((math.cos(a) * 1.54, math.sin(a) * 1.54, z_slit), (0.08, 0.11, 0.72), col="#16181E", col_hi="#22252E", col_lo="#08090C", rot=(0, 0, a), unlit=True)
            b.box((math.cos(a) * 1.54, math.sin(a) * 1.54, z_slit + 0.10), (0.08, 0.34, 0.11), col="#16181E", col_hi="#22252E", col_lo="#08090C", rot=(0, 0, a), unlit=True)
    # Royal blue Lumbridge heraldic shield banner mounted on East front (+X)
    b.box((1.58, 0.0, 3.55), (0.08, 0.68, 1.08), col="#2458B5", col_hi="#4A86ED", col_lo="#133473", mat="wood", bevel=0.015)
    b.box((1.62, 0.0, 3.55), (0.04, 0.24, 0.62), col="#E0AB28", col_hi="#FFDB6B", col_lo="#946A0E", mat="gold")
    return b


def build_lumbridge_signpost():
    """2. Iconic 4-way Lumbridge crossroads carved timber signpost (2.45m tall)."""
    b = LandmarkBuilder("lumbridge_signpost", default_mat="wood")
    post, p_hi, p_lo = "#6E4C2B", "#946A40", "#422C17"
    board, b_hi, b_lo = "#966E42", "#BD8E5A", "#5E4224"
    # Cobblestone cairn base ring
    for k in range(6):
        a = k * (math.pi / 3.0)
        b.sphere((math.cos(a) * 0.26, math.sin(a) * 0.26, 0.0), 0.14, 0.12, 0.11, subdiv=1, seed=400 + k, col="#7E7C76", col_hi="#9E9C95", col_lo="#4E4D48", disp=0.14, flat_bottom=True, mat="stone")
    # Chamfered octagonal oak post + iron reinforcing base collar + brass orb cap!
    b.lathe([(0.13, 0.0), (0.11, 0.45), (0.095, 2.28), (0.12, 2.34), (0.07, 2.40)], sides=8, col=post, col_hi=p_hi, col_lo=p_lo)
    b.lathe([(0.125, 0.26), (0.125, 0.36)], sides=8, col="#3E434D", col_hi="#6A7282", col_lo="#1F2228", mat="iron")
    b.sphere((0.0, 0.0, 2.44), 0.075, 0.075, 0.075, subdiv=2, col="#E0AB28", col_hi="#FFDB6B", col_lo="#946A0E", mat="gold")
    # 4 staggered pointed directional road boards (East: Al Kharid, North: Varrock, West: Draynor, South: Swamp)!
    for sz, yaw, length in [(2.16, 0.0, 0.86), (1.94, math.pi * 0.5, 0.82), (1.72, math.pi, 0.84), (1.50, math.pi * 1.5, 0.78)]:
        ca, sa = math.cos(yaw), math.sin(yaw)
        b.box((ca * (length * 0.46), sa * (length * 0.46), sz), (length * 0.76, 0.06, 0.19), col=board, col_hi=b_hi, col_lo=b_lo, rot=(0, 0, yaw), bevel=0.01)
        b.box((ca * (length * 0.90), sa * (length * 0.90), sz), (0.17, 0.056, 0.17), col=board, col_hi=b_hi, col_lo=b_lo, rot=(0, math.pi * 0.25, yaw))
        b.box((ca * 0.14, sa * 0.14, sz), (0.12, 0.072, 0.07), col="#3E434D", col_hi="#6A7282", col_lo="#1F2228", rot=(0, 0, yaw), mat="iron")
    return b


def build_varrock_fountain():
    """3. Ornate bronze-and-marble Varrock Square centerpiece monument fountain (ref-varrock-square.png, 3.6m dia x 3.2m tall)."""
    b = LandmarkBuilder("varrock_fountain", default_mat="stone")
    marble, m_hi, m_lo = "#ABA9A2", "#D4D1C7", "#6E6C66"
    bronze, br_hi, br_lo = "#9E723C", "#D4A462", "#593D1C"
    # Cruciform/octagonal stepped Varrock Square stone courtyard fountain base + sparkling blue water pool!
    b.lathe([(1.82, 0.0), (1.76, 0.18), (1.60, 0.22), (1.62, 0.62), (1.70, 0.70), (1.46, 0.70), (1.42, 0.26)], sides=8, col=marble, col_hi=m_hi, col_lo=m_lo)
    b.lathe([(1.48, 0.50), (1.48, 0.58)], sides=8, col="#3A8EC9", col_hi="#80D4FF", col_lo="#1C5682", mat="polished")
    # 4 corner stone balustrades & plinth pedestals framing the fountain (ref-varrock-square.png!)
    for k in range(4):
        a = k * (math.pi * 0.5) + math.pi * 0.25
        px, py = math.cos(a) * 1.48, math.sin(a) * 1.48
        b.box((px, py, 0.62), (0.44, 0.44, 0.96), col="#9E9C94", col_hi=m_hi, col_lo=m_lo, rot=(0, 0, a), bevel=0.03)
        b.sphere((px, py, 1.18), 0.14, 0.14, 0.16, subdiv=2, col=bronze, col_hi=br_hi, col_lo=br_lo, mat="bronze")
    # Central marble pedestal + wide ornate bronze catch basin + heroic bronze guardian statue!
    b.lathe([(0.68, 0.20), (0.52, 0.52), (0.42, 1.24), (0.56, 1.38)], sides=8, col=marble, col_hi=m_hi, col_lo=m_lo, mat="polished")
    b.lathe([(0.44, 1.32), (0.98, 1.54), (1.04, 1.66), (0.86, 1.66), (0.42, 1.44)], sides=14, col=bronze, col_hi=br_hi, col_lo=br_lo, mat="bronze")
    b.lathe([(0.88, 1.56), (0.88, 1.60)], sides=14, col="#4AA2E0", col_hi="#99E0FF", col_lo="#226496", mat="polished")
    # Sculpted gleaming bronze Varrock hero centerpiece spire/statue (1.60 -> 3.20m)
    b.lathe([(0.34, 1.58), (0.24, 1.95), (0.28, 2.48), (0.18, 2.75), (0.20, 2.94), (0.04, 3.22)], sides=12, col=bronze, col_hi=br_hi, col_lo=br_lo, mat="bronze")
    # 4 gleaming water arcs cascading from upper bronze bowl into lower pool!
    for k in range(4):
        a = k * (math.pi * 0.5)
        ca, sa = math.cos(a), math.sin(a)
        b.tube([(ca * 0.24, sa * 0.24, 2.38), (ca * 0.54, sa * 0.54, 2.15), (ca * 0.68, sa * 0.68, 1.58)], [0.036, 0.044, 0.052], sides=6, col="#80D4FF", col_hi="#E0F8FF", col_lo="#3484C4", mat="polished")
        b.tube([(ca * 0.94, sa * 0.94, 1.58), (ca * 1.16, sa * 1.16, 1.20), (ca * 1.24, sa * 1.24, 0.56)], [0.042, 0.054, 0.068], sides=6, col="#68C4F5", col_hi="#C8F0FF", col_lo="#2B74B0", mat="polished")
    return b


def build_ge_grand_booth_ring():
    """4. Gilded marble Grand Exchange central trading desk centerpiece ring (ref-varrock-ge.png, 4.2m dia x 3.4m tall)."""
    b = LandmarkBuilder("ge_grand_booth_ring", default_mat="polished")
    marble, m_hi, m_lo = "#D9D2C2", "#F5EFE2", "#9E9686"
    obs, ob_hi, ob_lo = "#2E323A", "#4D5360", "#16181D"
    gold, g_hi, g_lo = "#E6B228", "#FFF078", "#996D0E"
    # Iconic central dark-obsidian GE trading pillar rising through center (r=0.72m, 0 -> 3.4m)
    b.lathe([(0.82, 0.0), (0.74, 0.24), (0.70, 2.95), (0.84, 3.16), (0.76, 3.38)], sides=12, col=obs, col_hi=ob_hi, col_lo=ob_lo, mat="stone")
    b.lathe([(0.78, 2.48), (0.82, 2.54), (0.78, 2.60)], sides=12, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    b.lathe([(0.80, 2.86), (0.84, 2.92), (0.80, 2.98)], sides=12, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    # Glowing emerald/gold ticker screen band around the central obsidian pillar!
    for k in range(8):
        a = k * (math.pi * 0.25)
        is_g = (k % 2 == 0)
        b.box((math.cos(a) * 0.74, math.sin(a) * 0.74, 2.72), (0.06, 0.42, 0.14),
              col="#3AE070" if is_g else "#FFBF30", col_hi="#C0FFD4" if is_g else "#FFF296", col_lo="#229E48" if is_g else "#CC8410",
              rot=(0, 0, a), mat="emit_cyan" if is_g else "emit_gold", unlit=True)
    # Iconic octagonal wrap-around gilded cream-marble trading counter desk ring (open hollow clerk ring around central obsidian pillar!)
    b.lathe([(2.10, 0.0), (2.06, 0.14), (1.96, 0.16), (1.98, 0.94), (2.08, 1.02), (2.08, 1.12), (1.42, 1.12), (1.42, 0.0)],
            sides=8, col=marble, col_hi=m_hi, col_lo=m_lo, cap_bottom=False, cap_top=False)
    # Recessed stone clerk floor inside ring at Z=0.06
    b.lathe([(1.48, 0.0), (1.48, 0.06)], sides=8, col="#878680", col_hi="#A6A59E", col_lo="#575651", mat="stone")
    # Gilded gold front cornice rail (hollow open ring!) + 8 marble & gold divider pillars around the ring + 4 open GE ledgers!
    b.lathe([(2.02, 0.92), (2.06, 0.96), (2.02, 1.00)], sides=8, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold", cap_bottom=False, cap_top=False)
    for k in range(8):
        a = k * (math.pi * 0.25) + math.pi * 0.125
        px, py = math.cos(a) * 1.98, math.sin(a) * 1.98
        b.box((px, py, 0.62), (0.22, 0.22, 1.16), col="#C4BCA8", col_hi=m_hi, col_lo=m_lo, rot=(0, 0, a), bevel=0.02)
        b.sphere((px, py, 1.26), 0.08, 0.08, 0.08, subdiv=1, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    for k in range(4):
        a = k * (math.pi * 0.5)
        b.box((math.cos(a) * 1.74, math.sin(a) * 1.74, 1.15), (0.28, 0.38, 0.04), col="#8C2626", col_hi="#B83B3B", col_lo="#521212", rot=(0, 0, a), mat="wood")
        b.box((math.cos(a) * 1.74, math.sin(a) * 1.74, 1.175), (0.24, 0.34, 0.025), col="#F2E8CA", col_hi="#FFFFFF", col_lo="#BFB496", rot=(0, 0, a), mat="wood")
    return b


def build_falador_knight_fountain():
    """5. Sculpted weathered ivory-limestone Falador Park tiered fountain & White Knight statue (3.2m dia x 3.6m tall — zero HDR white washout!)."""
    b = LandmarkBuilder("falador_knight_fountain", default_mat="stone")
    # Toned-down carved Falador limestone w/ deep sculptural shading so it NEVER clips to plastic white under HDR IBL!
    stone, s_hi, s_lo = "#B4B0A4", "#D4CFC2", "#6A675E"
    plinth, p_hi, p_lo = "#9A968B", "#BAB6AA", "#58554D"
    gold, g_hi, g_lo = "#D9A626", "#F7D968", "#8A620E"
    # Stepped carved octagonal Falador basin w/ 4 stone corner coping pilasters
    b.lathe([(1.62, 0.0), (1.56, 0.16), (1.42, 0.20), (1.44, 0.64), (1.54, 0.72), (1.30, 0.72), (1.28, 0.24)], sides=12, col=plinth, col_hi=p_hi, col_lo=p_lo, mat="stone")
    for k in range(4):
        a = k * (math.pi * 0.5)
        b.box((math.cos(a) * 1.48, math.sin(a) * 1.48, 0.44), (0.28, 0.34, 0.76), col=stone, col_hi=s_hi, col_lo=s_lo, rot=(0, 0, a), bevel=0.025, mat="stone")
    b.lathe([(1.32, 0.54), (1.32, 0.62)], sides=12, col="#2A74B8", col_hi="#6CC2F8", col_lo="#144474", mat="polished")
    b.lathe([(0.54, 0.20), (0.42, 0.55), (0.34, 1.12), (0.86, 1.38), (0.92, 1.48), (0.76, 1.48), (0.38, 1.28)], sides=12, col=stone, col_hi=s_hi, col_lo=s_lo, mat="stone")
    b.lathe([(0.78, 1.38), (0.78, 1.42)], sides=12, col="#3484CC", col_hi="#7ED4FF", col_lo="#185088", mat="polished")
    # Heroic sculpted limestone White Knight statue rising from center bowl (1.42 -> 3.60m) w/ dark visor, gold shield cross & halberd!
    b.lathe([(0.38, 1.38), (0.32, 1.72)], sides=8, col=plinth, col_hi=p_hi, col_lo=p_lo, mat="stone")
    for sx in (-0.12, 0.12):
        b.tube([(sx, 0, 1.72), (sx, 0, 2.38)], [0.10, 0.11], sides=8, col=stone, col_hi=s_hi, col_lo=s_lo, mat="stone")
    b.box((0.0, 0.0, 2.62), (0.46, 0.26, 0.50), col=stone, col_hi=s_hi, col_lo=s_lo, taper_x=1.18, bevel=0.04, mat="stone")
    b.box((0.0, 0.0, 2.38), (0.44, 0.28, 0.08), col=plinth, col_hi=p_hi, col_lo=p_lo, mat="stone")
    b.lathe([(0.12, 2.90), (0.15, 3.04), (0.13, 3.18), (0.04, 3.24)], sides=10, col=stone, col_hi=s_hi, col_lo=s_lo, mat="stone")
    b.box((0.0, -0.14, 3.04), (0.14, 0.04, 0.035), col="#24262C", col_hi="#383B44", col_lo="#101216", mat="iron")
    # Royal blue Falador crest plume + kite shield w/ gold cross + gilded Saradomin spear held high!
    b.box((0.0, 0.04, 3.26), (0.07, 0.26, 0.18), col="#2458BA", col_hi="#5490F0", col_lo="#12306E", bevel=0.02, mat="wood")
    b.box((-0.30, -0.14, 2.48), (0.32, 0.08, 0.52), col="#AAA69B", col_hi=s_hi, col_lo=s_lo, taper_x=1.22, rot=(0, 0, 0.25), bevel=0.02, mat="stone")
    b.box((-0.31, -0.185, 2.50), (0.06, 0.03, 0.30), col=gold, col_hi=g_hi, col_lo=g_lo, rot=(0, 0, 0.25), mat="gold")
    b.box((-0.31, -0.185, 2.54), (0.18, 0.03, 0.06), col=gold, col_hi=g_hi, col_lo=g_lo, rot=(0, 0, 0.25), mat="gold")
    b.tube([(0.32, -0.14, 1.74), (0.32, -0.14, 3.48)], [0.032, 0.026], sides=8, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    b.lathe([(0.06, 3.42), (0.01, 3.66)], center=(0.32, -0.14, 0.0), sides=4, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    # 4 delicate crystal water streams!
    for k in range(4):
        a = k * (math.pi * 0.5) + math.pi * 0.25
        ca, sa = math.cos(a), math.sin(a)
        b.tube([(ca * 0.84, sa * 0.84, 1.42), (ca * 1.04, sa * 1.04, 1.08), (ca * 1.10, sa * 1.10, 0.58)], [0.036, 0.048, 0.060], sides=6, col="#5AB4E8", col_hi="#B8ECFF", col_lo="#2268A6", mat="polished")
    return b


def build_falador_party_chest():
    """6. Falador Party Room ornate gilded drop-party chest w/ colorful floating party balloons (1.45m x 0.95m x 2.35m)."""
    b = LandmarkBuilder("falador_party_chest", default_mat="wood")
    mahog, m_hi, m_lo = "#6E3224", "#994A38", "#401A12"
    gold, g_hi, g_lo = "#E6B228", "#FFF078", "#996D0E"
    # Ornate carved royal drop chest with stepped pedestal & vaulted gold-ribbed lid!
    b.box((0.0, 0.0, 0.09), (1.38, 0.86, 0.18), col="#52241A", col_hi=m_hi, col_lo=m_lo, bevel=0.025)
    b.box((0.0, 0.0, 0.44), (1.24, 0.74, 0.58), col=mahog, col_hi=m_hi, col_lo=m_lo, taper_x=1.06, taper_y=1.05, bevel=0.03)
    b.tube([(-0.66, 0.0, 0.72), (0.66, 0.0, 0.72)], [0.38, 0.38], sides=14, col="#7D3B2B", col_hi=m_hi, col_lo=m_lo)
    for sx in (-0.54, -0.18, 0.18, 0.54):
        b.box((sx, 0.0, 0.44), (0.09, 0.80, 0.60), col=gold, col_hi=g_hi, col_lo=g_lo, bevel=0.01, mat="gold")
        b.tube([(sx - 0.045, 0.0, 0.72), (sx + 0.045, 0.0, 0.72)], [0.405, 0.405], sides=14, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    b.box((0.0, -0.40, 0.66), (0.20, 0.08, 0.24), col=gold, col_hi=g_hi, col_lo=g_lo, bevel=0.018, mat="gold")
    # Festive bouquet of 6 glossy colorful Falador Party Room balloons floating above the chest!
    balloons = [
        ((-0.56, 0.10, 1.98), "#E02E2E", "#FF7070", "#8F1414", (-0.52, 0.05, 0.96)),
        ((-0.26, -0.14, 2.24), "#2E74E6", "#78B2FF", "#164094", (-0.36, -0.04, 1.02)),
        ((0.06, 0.14, 2.34), "#F5D428", "#FFF580", "#AD8E0E", (0.0, 0.04, 1.08)),
        ((0.38, -0.10, 2.16), "#34B84A", "#7CF08E", "#1A6E28", (0.34, -0.02, 1.02)),
        ((0.62, 0.12, 1.92), "#A842D9", "#DC8CFF", "#621D87", (0.54, 0.06, 0.94)),
        ((-0.08, -0.26, 1.96), "#F05898", "#FFA0CA", "#9E245A", (-0.12, -0.12, 1.04)),
    ]
    for (bx, by, bz), cm, ch, cl, anchor in balloons:
        b.tube([anchor, ((anchor[0] + bx) * 0.5, (anchor[1] + by) * 0.5, (anchor[2] + bz) * 0.52), (bx, by, bz - 0.24)],
               [0.010, 0.009, 0.009], sides=4, col="#EAE4D6", col_hi="#FFFFFF", col_lo="#ABA496", mat="wood")
        b.sphere((bx, by, bz), 0.20, 0.20, 0.24, subdiv=2, col=cm, col_hi=ch, col_lo=cl, mat="polished")
    return b


def build_alkharid_dome_spire():
    """7. Gleaming metallic-gold onion dome & turquoise finial for Al Kharid Palace (3.6m dia x 4.4m tall)."""
    b = LandmarkBuilder("alkharid_dome_spire", default_mat="stone")
    stucco, st_hi, st_lo = "#EFECE4", "#FFFFFF", "#C4BEB2"
    turq, t_hi, t_lo = "#249494", "#54D4D4", "#145959"
    gold, g_hi, g_lo = "#E6B024", "#FFF078", "#996B0A"
    # Octagonal whitewashed Moorish drum base + turquoise mosaic cornice frieze!
    b.lathe([(1.80, 0.0), (1.76, 0.28), (1.62, 0.34), (1.58, 1.38), (1.70, 1.48), (1.66, 1.62)], sides=12, col=stucco, col_hi=st_hi, col_lo=st_lo)
    b.lathe([(1.64, 1.18), (1.64, 1.40)], sides=12, col=turq, col_hi=t_hi, col_lo=t_lo, mat="polished")
    # 8 recessed Moorish pointed arch panels around the drum
    for k in range(8):
        a = k * (math.pi * 0.25)
        b.box((math.cos(a) * 1.59, math.sin(a) * 1.59, 0.76), (0.12, 0.44, 0.64), col="#2C323B", col_hi="#454E5C", col_lo="#14171C", rot=(0, 0, a), taper_y=0.55)
    # 12 delicate desert crenelation finials ringing the dome gallery
    for k in range(12):
        a = k * (math.pi / 6.0)
        b.box((math.cos(a) * 1.64, math.sin(a) * 1.64, 1.72), (0.18, 0.26, 0.24), col=stucco, col_hi=st_hi, col_lo=st_lo, rot=(0, 0, a), taper_y=0.45, bevel=0.015)
    # Iconic gleaming sculpted ribbed metallic-gold Arabian onion dome (Z: 1.56 -> 3.65m)!
    b.lathe(
        [(1.42, 1.56), (1.68, 1.98), (1.72, 2.38), (1.46, 2.86), (0.94, 3.24), (0.40, 3.52), (0.14, 3.70)],
        sides=20, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold", rib_amp=0.035, rib_freq=10
    )
    # Gleaming turquoise & gold spire finial + crescent crowning the peak (3.68 -> 4.48m)!
    b.lathe([(0.18, 3.68), (0.24, 3.84), (0.14, 3.98), (0.06, 4.18), (0.01, 4.46)], sides=10, col=turq, col_hi=t_hi, col_lo=t_lo, mat="polished")
    b.sphere((0.0, 0.0, 4.12), 0.14, 0.14, 0.14, subdiv=2, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    return b


def build_draynor_manor_fountain():
    """8. Eerie gothic cracked stone fountain w/ dead creeping vines for Draynor Manor (2.6m dia x 2.2m tall)."""
    b = LandmarkBuilder("draynor_manor_fountain", default_mat="stone")
    goth, g_hi, g_lo = "#525660", "#737885", "#2F323A"
    # Weathered dark-slate gothic cracked stone basin (murky mossy swamp-green dry residue inside!)
    b.lathe([(1.32, 0.0), (1.24, 0.18), (1.14, 0.62), (1.22, 0.72), (0.98, 0.72), (0.94, 0.24)], sides=8, col=goth, col_hi=g_hi, col_lo=g_lo)
    b.lathe([(0.96, 0.34), (0.96, 0.38)], sides=8, col="#3B4D32", col_hi="#526B46", col_lo="#222E1C", mat="foliage")
    # Crooked leaning gothic centerpiece obelisk/gargoyle urn (weathered tilt!)
    b.lathe([(0.44, 0.20), (0.34, 0.56), (0.26, 1.10), (0.58, 1.32), (0.50, 1.44), (0.22, 1.40), (0.24, 1.90), (0.08, 2.22)],
            rot=(0.06, -0.05, 0.0), sides=8, col="#5C606B", col_hi=g_hi, col_lo=g_lo)
    # 5 twisted gnarled dead creeping vines crawling up the rim & spire!
    vine_c, vh, vl = "#4A3E34", "#6B5B4E", "#261F1A"
    for k in range(5):
        a = k * (2.0 * math.pi / 5.0) + 0.3
        ca, sa = math.cos(a), math.sin(a)
        b.tube([(ca * 1.24, sa * 1.24, 0.06), (ca * 1.18, sa * 1.18, 0.68), (ca * 0.72, sa * 0.72, 0.86),
                (ca * 0.34, sa * 0.34, 1.38), (ca * 0.18, sa * 0.18, 1.88)],
               [0.055, 0.048, 0.040, 0.032, 0.014], sides=6, col=vine_c, col_hi=vh, col_lo=vl, twist=0.8, mat="wood")
    # Fallen broken stone chunk beside rim
    b.sphere((1.15, -0.58, 0.0), 0.24, 0.18, 0.16, subdiv=1, seed=410, col=goth, col_hi=g_hi, col_lo=g_lo, disp=0.22, flat_bottom=True)
    return b


def build_wizards_tower_spire():
    """9. Soaring royal-blue pointed Wizards' Tower spire w/ floating glowing cyan crystal & orbiting golden rune rings (3.8m dia x 6.2m tall)."""
    b = LandmarkBuilder("wizards_tower_spire", default_mat="stone")
    stone, s_hi, s_lo = "#6E7582", "#949CAE", "#424752"
    blue, b_hi, b_lo = "#244A85", "#4278C4", "#12294D"
    gold, g_hi, g_lo = "#E6B228", "#FFF078", "#996D0E"
    # Octagonal gothic blue-grey stone tower cornice & tall steep conical royal-blue slate roof spire!
    b.lathe([(1.88, 0.0), (1.80, 0.25), (1.72, 1.25), (1.86, 1.42), (1.82, 1.62)], sides=12, col=stone, col_hi=s_hi, col_lo=s_lo)
    b.lathe([(1.92, 1.56), (1.62, 2.28), (1.06, 3.45), (0.48, 4.45), (0.14, 4.92)], sides=12, col=blue, col_hi=b_hi, col_lo=b_lo, mat="polished")
    # 4 gleaming gilded dormer ribs climbing cleanly along outer royal-blue spire slope + golden spire collar
    for k in range(4):
        a = k * (math.pi * 0.5)
        ca, sa = math.cos(a), math.sin(a)
        b.tube([(ca * 1.94, sa * 1.94, 1.60), (ca * 1.64, sa * 1.64, 2.30), (ca * 1.08, sa * 1.08, 3.47), (ca * 0.20, sa * 0.20, 4.88)],
               [0.065, 0.055, 0.045, 0.032], sides=6, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    b.lathe([(0.22, 4.84), (0.28, 4.96), (0.16, 5.06)], sides=10, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    # Floating glowing cyan arcane crystal hovering cleanly above spire (5.30 -> 6.18m)!
    b.lathe([(0.01, 5.26), (0.34, 5.74), (0.01, 6.22)], sides=6, col="#8CE4FF", col_hi="#F0FCFF", col_lo="#2C92D4", mat="emit_cyan", unlit=True)
    # 2 tilted intersecting orbiting golden & glowing cyan rune rings around the crystal!
    n_seg = 20
    for r_ring, tilt, mk, col, ch, cl, ul in [
        (0.74, (0.58, 0.24, 0.0), "gold", gold, g_hi, g_lo, False),
        (0.92, (-0.52, -0.34, 0.6), "emit_cyan", "#66D4FF", "#E6FAFF", "#288CC4", True),
    ]:
        rm = Euler(tilt, "XYZ").to_matrix()
        pts = [Vector((0, 0, 5.74)) + rm @ Vector((math.cos(2 * math.pi * i / n_seg) * r_ring, math.sin(2 * math.pi * i / n_seg) * r_ring, 0.0)) for i in range(n_seg + 1)]
        b.tube(pts, [0.038] * len(pts), sides=6, col=col, col_hi=ch, col_lo=cl, cap_start=False, cap_end=False, mat=mk, unlit=ul)
    return b


def build_chaos_altar_wildy():
    """10. Blackened cracked Wilderness Chaos Temple altar w/ glowing crimson Zamorak runes, skulls & flaming braziers (2.3m x 1.3m x 1.6m)."""
    b = LandmarkBuilder("chaos_altar_wildy", default_mat="stone")
    basalt, b_hi, b_lo = "#343238", "#545059", "#18171B"
    # Stepped cracked blackened volcanic basalt dais & massive altar slab
    b.box((0.0, 0.0, 0.10), (2.28, 1.24, 0.20), col=basalt, col_hi=b_hi, col_lo=b_lo, bevel=0.03)
    b.box((0.0, 0.0, 0.56), (1.76, 0.84, 0.74), col="#2B292E", col_hi=b_hi, col_lo=b_lo, taper_x=0.92, bevel=0.04)
    b.box((0.0, 0.0, 1.00), (1.96, 0.98, 0.16), col=basalt, col_hi=b_hi, col_lo=b_lo, bevel=0.03)
    # Glowing crimson-red Zamorakian chaos rune sigils inlaid on front & top!
    b.box((0.0, -0.45, 0.56), (0.44, 0.06, 0.44), col="#FF2424", col_hi="#FF8A78", col_lo="#A80C0C", rot=(0, 0.785, 0), mat="emit_red", unlit=True)
    b.box((0.0, 0.0, 1.09), (1.28, 0.52, 0.04), col="#E61E1E", col_hi="#FF7866", col_lo="#990A0A", mat="emit_red", unlit=True)
    # Twin eerie bleached skulls w/ recessed dark eye sockets resting on altar corners!
    for sx in (-0.64, 0.64):
        b.sphere((sx, -0.18, 1.22), 0.14, 0.15, 0.14, subdiv=2, col="#DDD6C4", col_hi="#F5F0E4", col_lo="#999282", mat="stone")
        b.box((sx, -0.24, 1.12), (0.14, 0.12, 0.09), col="#CFC8B6", col_hi="#EBE4D4", col_lo="#8C8678")
        for ex in (-0.055, 0.055):
            b.sphere((sx + ex, -0.31, 1.23), 0.035, 0.03, 0.035, subdiv=1, col="#141216", col_hi="#221E26", col_lo="#08060A", unlit=True)
    # Twin wrought-iron chaos braziers on sides blazing with crimson-orange flames!
    for sx in (-1.02, 1.02):
        b.lathe([(0.18, 0.18), (0.10, 0.56), (0.24, 0.96), (0.20, 1.02)], center=(sx, 0.0, 0.0), sides=8, col="#363940", col_hi="#5E6470", col_lo="#181A1E", mat="iron")
        b.flame((sx, 0.0, 0.98), 0.14, 0.52, (0.02, 0.0), 0.8, "#FF2214", "#FFCC44", mat="emit_red")
    return b


def build_volcano_crater_vent():
    """11. Smoking obsidian Karamja Volcano / Wilderness rock vent w/ glowing molten lava core & rising smoke puffs (2.8m dia x 2.1m tall)."""
    b = LandmarkBuilder("volcano_crater_vent", default_mat="stone")
    obs, o_hi, o_lo = "#343034", "#544D54", "#171518"
    # Jagged tapered volcanic basalt crater cone (hollowed caldera top!)
    b.lathe(
        [(1.42, 0.0), (1.26, 0.42), (1.02, 0.96), (0.86, 1.48), (0.64, 1.48), (0.58, 1.04)],
        sides=10, col=obs, col_hi=o_hi, col_lo=o_lo, rib_amp=0.10, rib_freq=5
    )
    # Surrounding jagged volcanic rock crags buttressing the cone
    for k in range(6):
        a = k * (math.pi / 3.0) + 0.2
        b.sphere((math.cos(a) * 1.08, math.sin(a) * 1.08, 0.0), 0.46, 0.38, 0.58 + 0.16 * (k % 2), subdiv=1, seed=500 + k, col="#3E383A", col_hi="#5E5558", col_lo="#1D1A1C", disp=0.22, flat_bottom=True)
    # Glowing molten bubbling lava caldera pool + fiery magma fissure veins spilling down sides!
    b.lathe([(0.66, 1.18), (0.66, 1.32)], sides=10, col="#FF5810", col_hi="#FFF470", col_lo="#C42208", mat="emit_fire", unlit=True)
    b.flame((0.0, 0.0, 1.28), 0.28, 0.72, (0.05, 0.03), 1.0, "#FF4E0E", "#FFF57A", mat="emit_fire")
    for k in range(3):
        a = k * (2.0 * math.pi / 3.0) + 0.5
        ca, sa = math.cos(a), math.sin(a)
        b.tube([(ca * 0.68, sa * 0.68, 1.38), (ca * 0.98, sa * 0.98, 0.84), (ca * 1.24, sa * 1.24, 0.22)], [0.08, 0.11, 0.07], sides=5, col="#FF5810", col_hi="#FFE44A", col_lo="#B82208", mat="emit_fire", unlit=True)
    # Sculpted drifting volcanic ash smoke puffs hovering above crater (Z: 1.95..2.55m)!
    for sx, sy, sz, sr in ((0.08, -0.05, 2.02, 0.36), (-0.18, 0.14, 2.34, 0.30), (0.22, 0.16, 2.52, 0.24)):
        b.sphere((sx, sy, sz), sr, sr * 0.92, sr * 0.76, subdiv=2, seed=520 + int(sz * 10), col="#5A585E", col_hi="#7A7880", col_lo="#343238", disp=0.14)
    return b


def build_runecraft_obelisk():
    """12. Tall ancient rune-carved monolith for Mysterious Ruins & Dark Wizards Stone Circle (1.3m dia x 3.6m tall)."""
    b = LandmarkBuilder("runecraft_obelisk", default_mat="stone")
    stone, s_hi, s_lo = "#7A7B78", "#9EA09B", "#4B4D4A"
    # Stepped mossy circular/octagonal ancient standing-stone dais
    b.lathe([(0.78, 0.0), (0.72, 0.18), (0.60, 0.24), (0.56, 0.42)], sides=8, col="#6C6D6A", col_hi=s_hi, col_lo=s_lo)
    # Tapered carved ancient stone obelisk shaft (0.40 -> 3.05m) + pointed pyramidion peak (3.05 -> 3.62m)!
    b.box((0.0, 0.0, 1.72), (0.68, 0.68, 2.66), col=stone, col_hi=s_hi, col_lo=s_lo, taper_x=0.68, taper_y=0.68, bevel=0.05)
    b.lathe([(0.32, 3.04), (0.01, 3.62)], sides=4, phase=math.pi * 0.25, col="#878884", col_hi="#ADAEA8", col_lo=s_lo)
    # Chiseled glowing cyan vertical rune bands & diamond glyphs on all 4 cardinal faces!
    for k in range(4):
        a = k * (math.pi * 0.5)
        ca, sa = math.cos(a), math.sin(a)
        for rz, r_off in ((1.08, 0.305), (1.76, 0.278), (2.44, 0.252)):
            b.box((ca * r_off, sa * r_off, rz), (0.04, 0.18, 0.18), col="#7CE0FF", col_hi="#F0FCFF", col_lo="#2C8EC4", rot=(0.785 if abs(ca) > 0.5 else 0.0, 0.785 if abs(sa) > 0.5 else 0.0, a), mat="emit_cyan", unlit=True)
    # Subtle hovering glowing cyan runic halo ringing the upper obelisk!
    n_seg = 16
    hpts = [(math.cos(2 * math.pi * i / n_seg) * 0.52, math.sin(2 * math.pi * i / n_seg) * 0.52, 2.94) for i in range(n_seg + 1)]
    b.tube(hpts, [0.026] * len(hpts), sides=6, col="#7CE0FF", col_hi="#F0FCFF", col_lo="#2C8EC4", cap_start=False, cap_end=False, mat="emit_cyan", unlit=True)
    # Lush moss tuft clinging to stone base
    b.sphere((-0.44, 0.36, 0.26), 0.24, 0.20, 0.12, subdiv=2, seed=601, col="#4A7E2E", col_hi="#6EB046", col_lo="#294D18", disp=0.14, mat="foliage")
    return b


LANDMARK_REGISTRY = [
    ("lumbridge_gatehouse_tower", "landmark", "ground_center", build_lumbridge_gatehouse_tower),
    ("lumbridge_signpost",        "landmark", "ground_center", build_lumbridge_signpost),
    ("varrock_fountain",          "landmark", "ground_center", build_varrock_fountain),
    ("ge_grand_booth_ring",       "landmark", "ground_center", build_ge_grand_booth_ring),
    ("falador_knight_fountain",   "landmark", "ground_center", build_falador_knight_fountain),
    ("falador_party_chest",       "landmark", "ground_center_front_posZ", build_falador_party_chest),
    ("alkharid_dome_spire",       "landmark", "ground_center", build_alkharid_dome_spire),
    ("draynor_manor_fountain",    "landmark", "ground_center", build_draynor_manor_fountain),
    ("wizards_tower_spire",       "landmark", "ground_center", build_wizards_tower_spire),
    ("chaos_altar_wildy",         "landmark", "ground_center_front_posZ", build_chaos_altar_wildy),
    ("volcano_crater_vent",       "landmark", "ground_center", build_volcano_crater_vent),
    ("runecraft_obelisk",         "landmark", "ground_center", build_runecraft_obelisk),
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
            assert not (math.isnan(pa["min"][k]) or math.isnan(pa["max"][k]))
            bmin[k] = min(bmin[k], pa["min"][k])
            bmax[k] = max(bmax[k], pa["max"][k])
        verts += pa["count"]
        tris += gltf["accessors"][prim["indices"]]["count"] // 3
    bmin = [round(v, 4) for v in bmin]
    bmax = [round(v, 4) for v in bmax]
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
    os.makedirs(OUT_DIR, exist_ok=True)
    manifest = {
        "version": 1,
        "pack": "hero_landmarks",
        "style": "HDOS_2008_2010_PBR",
        "generator": "tools/blender/pack_landmarks.py (Blender 4.5.9 LTS, 38-deg AutoSmooth + Multi-Slot PBR)",
        "count": 0,
        "models": {},
    }
    total_tris, total_bytes = 0, 0
    for name, cat, pivot, fn in LANDMARK_REGISTRY:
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
        total_tris += stats["triangles"]
        total_bytes += stats["bytes"]
        manifest["models"][name] = {
            "file": f"{name}.glb",
            "path": f"/assets/models/world/{name}.glb",
            "category": cat,
            "pivot": pivot,
            **stats,
        }
        print(f"[OK] {name:26s} | tris={stats['triangles']:4d} | prims={stats['primitives']} | size={stats['size']} | {stats['bytes']:6d} B")

    manifest["count"] = len(manifest["models"])
    manifest["totalTriangles"] = total_tris
    manifest["totalBytes"] = total_bytes
    mpath = os.path.join(OUT_DIR, "manifest_landmarks.json")
    with open(mpath, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
    print(f"\nSUCCESS: Exported {manifest['count']} HDOS Hero Landmarks ({total_tris} tris, {total_bytes / 1024:.1f} KB) -> {mpath}")


if __name__ == "__main__":
    main()
