#!/usr/bin/env python3
"""
Gielinor 2007 — HDOS Smooth-Shaded PBR Stage 4 Kingdom Landmarks Pack (12 Landmarks)
====================================================================================
Run with:
  blender --background --python tools/blender/pack_world_kingdoms.py

Outputs 12 standalone validated HDOS .glb models into public/assets/models/world/
and writes public/assets/models/world/manifest_kingdoms.json.
(Strictly does NOT touch build_world_assets.py, pack_landmarks.py, dist/, or any existing .glb files!)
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


# Multi-slot HDOS PBR palette (strictly hue-safe linear emissives, ZERO white washout!)
HDOS_MAT_SPECS = {
    "wood":       ("HDOS_Wood",         0.80, 0.00, 0.35, None,               0.0),
    "stone":      ("HDOS_Stone",        0.86, 0.00, 0.30, None,               0.0),
    "foliage":    ("HDOS_Foliage",      0.88, 0.00, 0.18, None,               0.0),
    "snow":       ("HDOS_Snow",         0.62, 0.00, 0.48, None,               0.0),
    "iron":       ("HDOS_Metal_Iron",   0.30, 0.76, 0.55, None,               0.0),
    "gold":       ("HDOS_Metal_Gold",   0.24, 0.84, 0.60, None,               0.0),
    "bronze":     ("HDOS_Metal_Bronze", 0.28, 0.80, 0.58, None,               0.0),
    "polished":   ("HDOS_Polished",     0.28, 0.06, 0.65, None,               0.0),
    "crystal":    ("HDOS_Crystal",      0.14, 0.10, 0.85, None,               0.0),
    "emit_cyan":  ("HDOS_Emit_Cyan",    0.32, 0.00, 0.30, (0.16, 0.82, 1.00), 1.45),
    "emit_green": ("HDOS_Emit_Green",   0.30, 0.00, 0.30, (0.18, 0.96, 0.34), 1.60),
    "emit_gold":  ("HDOS_Emit_Gold",    0.35, 0.00, 0.25, (1.00, 0.76, 0.10), 1.45),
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


class KingdomBuilder:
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

    def lathe(self, profile_rz, center=(0, 0, 0), sides=12, col="#8A8882", col_hi=None, col_lo=None, rot=(0, 0, 0), cap_bottom=True, cap_top=True, mat=None, smooth=True, jitter=0.025, ao_z=0.14, phase=0.0, unlit=False, rib_amp=0.0, rib_freq=8, scale_xy=(1.0, 1.0)):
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

    def tube(self, points, radii, sides=8, col="#7A5632", col_hi=None, col_lo=None, twist=0.0, cap_start=True, cap_end=True, mat=None, smooth=True, jitter=0.025, ao_z=0.12, unlit=False, scale_uv=(1.0, 1.0)):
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
        return self._finish_bm(bm, col, col_hi, col_lo, mat=mat, smooth=smooth, jitter=0.03, ao_z=ao_z, unlit=unlit)

    def crystal_shard(self, base=(0, 0, 0), radius=0.35, height=1.8, sides=6, rot=(0, 0, 0), col="#6ED0FA", col_hi="#E6FAFF", col_lo="#246EB0", mat="crystal", unlit=False):
        """Sharp faceted hexagonal crystal column terminating in an asymmetric pointed prism."""
        bm = bmesh.new()
        rings = []
        profile = [
            (radius * 1.04, 0.0),
            (radius * 0.96, height * 0.42),
            (radius * 0.80, height * 0.78),
        ]
        for r, z in profile:
            ring = []
            for s in range(sides):
                a = (2.0 * math.pi * s) / sides
                ring.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, z)))
            rings.append(ring)
        for i in range(len(rings) - 1):
            r0, r1 = rings[i], rings[i + 1]
            for s in range(sides):
                sn = (s + 1) % sides
                bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
        bm.faces.new(list(reversed(rings[0])))
        tip = bm.verts.new((radius * 0.04, -radius * 0.03, height))
        top_ring = rings[-1]
        for s in range(sides):
            sn = (s + 1) % sides
            bm.faces.new((top_ring[s], top_ring[sn], tip))
        mat4 = Matrix.Translation(Vector(base)) @ Euler(rot, "XYZ").to_matrix().to_4x4()
        bmesh.ops.transform(bm, matrix=mat4, verts=bm.verts)
        return self._finish_bm(bm, col, col_hi, col_lo, mat=mat, smooth=False, jitter=0.035, ao_z=0.14, unlit=unlit)

    def frond(self, origin, yaw, pitch_start, length, width, arch_drop=0.45, segments=6, col="#2E8C3A", col_hi="#6ED452", col_lo="#164E1E", mat="foliage"):
        """Sculpted arching V-profile tropical fern frond blade with tapered serrated-feel contour."""
        bm = bmesh.new()
        ox, oy, oz = origin
        ca, sa = math.cos(yaw), math.sin(yaw)
        right = Vector((-sa, ca, 0.0))
        fwd = Vector((ca, sa, 0.0))
        up = Vector((0.0, 0.0, 1.0))

        triples = []
        for i in range(segments + 1):
            t = i / float(segments)
            dist = length * t
            z_off = math.sin(pitch_start) * dist - arch_drop * (t * t) * length
            xy_dist = math.cos(pitch_start) * dist
            center = Vector((ox, oy, oz)) + fwd * xy_dist + up * z_off
            # Tapered fern leaf envelope (narrow base, broad lush midsection, pointed tip)
            w_env = math.sin(math.pow(t, 0.72) * math.pi) * (1.0 - 0.12 * t)
            if i == 0:
                w_env = 0.14
            elif i == segments:
                w_env = 0.02
            w = width * 0.5 * w_env
            v_droop = -0.05 * w_env  # Slight upward V-fold / arch thickness
            vc_top = bm.verts.new(center + up * (0.03 * (1.0 - t) + 0.01))
            vl = bm.verts.new(center - right * w + up * v_droop)
            vr = bm.verts.new(center + right * w + up * v_droop)
            vc_bot = bm.verts.new(center - up * (0.025 * (1.0 - t) + 0.008))
            triples.append((vc_top, vl, vr, vc_bot))

        for i in range(segments):
            t0, l0, r0, b0 = triples[i]
            t1, l1, r1, b1 = triples[i + 1]
            # Top V-blade (left & right facets)
            bm.faces.new((t0, t1, l1, l0))
            bm.faces.new((t0, r0, r1, t1))
            # Underside thickness so never invisible from below
            bm.faces.new((b0, l0, l1, b1))
            bm.faces.new((b0, b1, r1, r0))

        # Cap base & tip cleanly
        t0, l0, r0, b0 = triples[0]
        bm.faces.new((t0, l0, b0, r0))
        tn, ln, rn, bn = triples[-1]
        bm.faces.new((tn, rn, bn, ln))
        return self._finish_bm(bm, col, col_hi, col_lo, mat=mat, smooth=True, jitter=0.032, ao_z=0.14)

    def build_object(self):
        # Snap entire model cleanly to Z >= 0 so boundsMin.y == 0.0000 in glTF!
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
# ALL 12 ICONIC HDOS STAGE 4 KINGDOM LANDMARKS
# ===========================================================================

def build_snow_pine():
    """1. Tall frosted boreal evergreen pine laden w/ sculpted arctic snowdrifts (Trollheim / White Wolf Mountain / Ice Plateau)."""
    b = KingdomBuilder("snow_pine", default_mat="foliage")
    bark, bk_hi, bk_lo = "#5C4028", "#7C5A3B", "#332113"
    pine, p_hi, p_lo = "#1F4F35", "#357550", "#0E291A"
    snow, sn_hi, sn_lo = "#E8F4FF", "#FFFFFF", "#B2CBE6"

    # Snowdrift mound + 4 gnarled roots gripping the frozen earth
    b.lathe([(0.72, 0.0), (0.66, 0.14), (0.34, 0.28)], sides=10, col=snow, col_hi=sn_hi, col_lo=sn_lo, mat="snow", rib_amp=0.10, rib_freq=5)
    for k in range(4):
        a = k * (math.pi * 0.5) + 0.35
        ca, sa = math.cos(a), math.sin(a)
        b.tube(
            [(ca * 0.14, sa * 0.14, 0.42), (ca * 0.38, sa * 0.38, 0.18), (ca * 0.58, sa * 0.58, 0.04)],
            [0.12, 0.085, 0.04], sides=6, col=bark, col_hi=bk_hi, col_lo=bk_lo, mat="wood"
        )
    # Tapered slightly crooked alpine timber trunk
    b.tube(
        [(0.0, 0.0, 0.0), (0.03, -0.02, 1.35), (-0.02, 0.03, 2.90), (0.0, 0.0, 4.55)],
        [0.24, 0.19, 0.13, 0.05], sides=8, col=bark, col_hi=bk_hi, col_lo=bk_lo, mat="wood"
    )

    # 5 stacked scalloped evergreen bough tiers, each topped w/ sculpted snowdrifts leaving rich dark pine needles visible underneath!
    tiers = [
        (0.96, 1.46, 0.96, 0.00),
        (1.84, 1.24, 0.90, 0.42),
        (2.68, 1.00, 0.84, 0.88),
        (3.44, 0.75, 0.76, 0.24),
        (4.10, 0.48, 0.68, 0.65),
    ]
    for idx, (z0, rad, h, phase) in enumerate(tiers):
        # Rich deep boreal pine bough skirt (prominent dark green scalloped foliage!)
        b.lathe(
            [
                (rad * 0.24, z0 - 0.14),
                (rad * 1.00, z0),
                (rad * 0.84, z0 + h * 0.38),
                (rad * 0.40, z0 + h * 0.84),
                (rad * 0.10, z0 + h),
            ],
            sides=14, col=pine, col_hi=p_hi, col_lo=p_lo, phase=phase, rib_amp=0.15, rib_freq=7, mat="foliage"
        )
        # Sparkling snow cap resting cleanly on the upper 60% of each bough slope so lush pine boughs show beneath!
        b.lathe(
            [
                (rad * 0.80, z0 + h * 0.34),
                (rad * 0.84, z0 + h * 0.42),
                (rad * 0.60, z0 + h * 0.66),
                (rad * 0.30, z0 + h * 0.92),
                (0.04 if idx == len(tiers) - 1 else rad * 0.14, z0 + h + 0.07),
            ],
            sides=14, col=snow, col_hi=sn_hi, col_lo=sn_lo, phase=phase, rib_amp=0.16, rib_freq=7, mat="snow"
        )
    # Frosted pine leader crown spire
    b.lathe([(0.24, 4.65), (0.14, 4.96), (0.02, 5.26)], sides=8, col=snow, col_hi=sn_hi, col_lo=sn_lo, mat="snow")
    return b


def build_crystal_spire_prif():
    """2. Soaring pearlescent white-and-cyan elven crystal tower spire w/ glowing cyan prism (Prifddinas / Tirannwn)."""
    b = KingdomBuilder("crystal_spire_prif", default_mat="polished")
    pearl, pr_hi, pr_lo = "#E4EDF6", "#FFFFFF", "#9EB4CC"
    gold, g_hi, g_lo = "#E5B842", "#FFE68A", "#997014"
    crys, cr_hi, cr_lo = "#8EE4FF", "#EBFCFF", "#3A9BC4"
    glow, gl_hi, gl_lo = "#48D8FF", "#D8FCFF", "#1698D4"

    # Stepped hexagonal elven marble plinth + gilded filigree collars
    b.lathe(
        [(1.68, 0.0), (1.62, 0.24), (1.42, 0.30), (1.36, 0.64), (1.16, 0.78), (1.06, 1.15)],
        sides=6, col=pearl, col_hi=pr_hi, col_lo=pr_lo, mat="polished"
    )
    b.lathe([(1.44, 0.24), (1.44, 0.32)], sides=6, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    b.lathe([(1.18, 0.72), (1.18, 0.82)], sides=6, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")

    # 6 glowing cyan runic crystal inlays around the plinth
    for k in range(6):
        a = k * (math.pi / 3.0) + math.pi / 6.0
        b.box(
            (math.cos(a) * 1.24, math.sin(a) * 1.24, 0.48),
            (0.08, 0.24, 0.24), col=glow, col_hi=gl_hi, col_lo=gl_lo,
            rot=(0.0, 0.0, a), mat="emit_cyan", unlit=True
        )

    # Central fluted crystalline core shaft rising to a floating pedestal
    b.lathe(
        [
            (0.86, 1.05), (0.76, 2.20), (0.64, 3.60), (0.50, 4.75),
            (0.62, 4.95), (0.42, 5.20), (0.14, 5.32),
        ],
        sides=6, col=crys, col_hi=cr_hi, col_lo=cr_lo, mat="crystal", smooth=False
    )
    # 6 graceful sweeping elven pearl-white arched petal ribs embracing the crystal spire!
    for k in range(6):
        a = k * (math.pi / 3.0)
        ca, sa = math.cos(a), math.sin(a)
        # Inner sweeping buttress rib
        b.tube(
            [
                (ca * 1.44, sa * 1.44, 0.30),
                (ca * 1.22, sa * 1.22, 1.45),
                (ca * 0.94, sa * 0.94, 3.10),
                (ca * 0.76, sa * 0.76, 4.65),
                (ca * 0.92, sa * 0.92, 5.75),
                (ca * 0.56, sa * 0.56, 6.75),
                (ca * 0.14, sa * 0.14, 7.38),
            ],
            [0.18, 0.15, 0.12, 0.10, 0.09, 0.07, 0.025],
            sides=6, col=pearl, col_hi=pr_hi, col_lo=pr_lo, mat="polished"
        )
        # Delicate gold accent crest midway up each rib
        b.sphere((ca * 0.94, sa * 0.94, 3.10), 0.10, 0.10, 0.16, subdiv=1, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")

    # Floating multifaceted glowing cyan Prifddinas heart prism suspended at Z=5.55..6.85m!
    b.lathe(
        [(0.02, 5.45), (0.34, 5.95), (0.40, 6.22), (0.32, 6.50), (0.02, 6.95)],
        sides=6, col=glow, col_hi=gl_hi, col_lo=gl_lo, mat="emit_cyan", smooth=False, unlit=True
    )
    # Gilded elven halo ring orbiting the crystal prism
    ring_pts = [(math.cos(2 * math.pi * i / 20) * 0.64, math.sin(2 * math.pi * i / 20) * 0.64, 6.20 + math.sin(2 * math.pi * i / 20) * 0.14) for i in range(21)]
    b.tube(ring_pts, [0.032] * 21, sides=6, col=gold, col_hi=g_hi, col_lo=g_lo, cap_start=False, cap_end=False, mat="gold")
    # Graceful soaring twin crown finial tips (7.65m peak)
    b.crystal_shard((0.0, 0.0, 7.10), radius=0.14, height=0.58, sides=6, col=glow, col_hi=gl_hi, col_lo=gl_lo, mat="emit_cyan", unlit=True)
    return b


def build_ectofuntus():
    """3. Port Phasmatys tiered dark stone shrine w/ bubbling neon-green ectoplasm vat & ghostly pillars."""
    b = KingdomBuilder("ectofuntus", default_mat="stone")
    slate, s_hi, s_lo = "#4A5058", "#6C7480", "#262A30"
    dark, d_hi, d_lo = "#343940", "#4E5660", "#1A1D22"
    ecto, e_hi, e_lo = "#38F564", "#B8FFC8", "#109E32"
    bone, bn_hi, bn_lo = "#CFC8B6", "#EDE8DA", "#8A8270"

    # 3 tiered octagonal haunted gothic shrine steps
    b.lathe(
        [
            (1.74, 0.0), (1.70, 0.22), (1.52, 0.26), (1.48, 0.48),
            (1.28, 0.52), (1.24, 0.74), (1.22, 0.76),
        ],
        sides=8, col=slate, col_hi=s_hi, col_lo=s_lo, mat="stone"
    )
    # Central deep octagonal stone Ectofuntus vat wall (open hollow top!)
    b.lathe(
        [
            (1.06, 0.70), (1.14, 1.38), (1.22, 1.50), (1.02, 1.54),
            (0.96, 1.48), (0.94, 1.12),
        ],
        sides=8, col=dark, col_hi=d_hi, col_lo=d_lo, cap_bottom=False, cap_top=False, mat="stone"
    )
    # Glowing bubbling neon-green ectoplasm pool filling the vat!
    b.lathe([(0.98, 1.32), (0.98, 1.40)], sides=10, col=ecto, col_hi=e_hi, col_lo=e_lo, mat="emit_green", unlit=True)
    # Bubbling ectoplasm spheres across the surface
    for bx, by, bz, br in [
        (0.0, 0.0, 1.46, 0.24), (0.38, 0.26, 1.43, 0.14), (-0.42, 0.18, 1.42, 0.16),
        (0.22, -0.44, 1.42, 0.13), (-0.28, -0.34, 1.44, 0.11), (0.52, -0.10, 1.41, 0.09),
    ]:
        b.sphere((bx, by, bz), br, br, br * 0.85, subdiv=2, col=ecto, col_hi=e_hi, col_lo=e_lo, mat="emit_green", unlit=True)

    # Eerie twisting ghostly ectoplasm column rising out of the shrine vat!
    swirl_pts, swirl_r = [], []
    for i in range(10):
        t = i / 9.0
        ang = t * math.pi * 2.4
        rad_off = 0.22 * math.sin(t * math.pi)
        swirl_pts.append((math.cos(ang) * rad_off, math.sin(ang) * rad_off, 1.45 + t * 2.15))
        swirl_r.append(0.26 * (1.0 - 0.65 * t) + 0.06 * math.sin(t * math.pi * 2.0))
    b.tube(swirl_pts, swirl_r, sides=8, col=ecto, col_hi=e_hi, col_lo=e_lo, twist=1.5, mat="emit_green", unlit=True)

    # 4 tall haunted corner stone shrine obelisk-pillars w/ eerie green ghostly braziers!
    for k in range(4):
        a = k * (math.pi * 0.5) + math.pi * 0.25
        px, py = math.cos(a) * 1.42, math.sin(a) * 1.42
        b.lathe(
            [(0.28, 0.22), (0.24, 0.55), (0.20, 2.28), (0.28, 2.46), (0.22, 2.58)],
            center=(px, py, 0.0), sides=6, col=slate, col_hi=s_hi, col_lo=s_lo, mat="stone"
        )
        # Glowing green ghostly brazier orb atop each corner pillar
        b.sphere((px, py, 2.74), 0.17, 0.17, 0.24, subdiv=2, col=ecto, col_hi=e_hi, col_lo=e_lo, mat="emit_green", unlit=True)
        # Arching carved stone rib bridging pillar inward to vat rim
        b.tube(
            [(px * 0.96, py * 0.96, 1.85), (px * 0.84, py * 0.84, 1.98), (px * 0.72, py * 0.72, 1.50)],
            [0.08, 0.075, 0.08], sides=6, col=dark, col_hi=d_hi, col_lo=d_lo, mat="stone"
        )

    # Front bone-meal offering basin & skull accents on the South/Front (-Y -> +Z) step
    b.box((0.0, -1.36, 0.66), (0.64, 0.34, 0.24), col=slate, col_hi=s_hi, col_lo=s_lo, bevel=0.02)
    b.sphere((0.0, -1.36, 0.80), 0.22, 0.12, 0.07, subdiv=1, col=bone, col_hi=bn_hi, col_lo=bn_lo, mat="stone")
    return b


def build_barrows_mound():
    """4. Grassy-mossy Morytania Barrows burial mound w/ dark recessed stone crypt arch & weathered rune stones."""
    b = KingdomBuilder("barrows_mound", default_mat="foliage")
    turf, t_hi, t_lo = "#4A593A", "#687D52", "#293320"
    earth, e_hi, e_lo = "#4F4438", "#6E5E4E", "#2C261F"
    stone, s_hi, s_lo = "#676C73", "#8D939C", "#3A3E44"

    # Sculpted organic mossy burial hillock (elliptical dome grounded cleanly at Z=0)
    b.lathe(
        [
            (2.28, 0.0), (2.22, 0.32), (1.96, 0.88), (1.52, 1.48),
            (0.92, 1.94), (0.36, 2.16), (0.04, 2.22),
        ],
        sides=14, col=turf, col_hi=t_hi, col_lo=t_lo, mat="foliage",
        rib_amp=0.055, rib_freq=5, scale_xy=(1.04, 0.96)
    )
    # Dark soil skirt ring around base of mound
    b.lathe(
        [(2.34, 0.0), (2.26, 0.26), (2.10, 0.36)],
        sides=14, col=earth, col_hi=e_hi, col_lo=e_lo, mat="stone",
        rib_amp=0.06, rib_freq=6, scale_xy=(1.04, 0.96)
    )

    # Recessed dark gothic stone crypt archway embedded into the front (-Y -> +Z in glTF) face!
    # Left & right heavy carved stone entrance jambs
    b.box((-0.62, -1.90, 0.72), (0.34, 0.56, 1.44), col=stone, col_hi=s_hi, col_lo=s_lo, bevel=0.03, mat="stone")
    b.box((0.62, -1.90, 0.72), (0.34, 0.56, 1.44), col=stone, col_hi=s_hi, col_lo=s_lo, bevel=0.03, mat="stone")
    # Heavy pitched keystone lintel & gable pediment
    b.box((0.0, -1.92, 1.50), (1.68, 0.62, 0.32), col="#747A82", col_hi="#9AA2AC", col_lo=s_lo, bevel=0.03, mat="stone")
    b.box((0.0, -1.90, 1.72), (1.16, 0.50, 0.22), col=stone, col_hi=s_hi, col_lo=s_lo, taper_x=0.65, bevel=0.02, mat="stone")
    # Deep pitch-black crypt doorway opening + stone threshold step
    b.box((0.0, -1.98, 0.68), (0.92, 0.26, 1.28), col="#0A0C10", col_hi="#141820", col_lo="#040507", mat="stone", unlit=True)
    b.box((0.0, -2.20, 0.08), (1.42, 0.44, 0.16), col=stone, col_hi=s_hi, col_lo=s_lo, bevel=0.02, mat="stone")

    # Weathered leaning Barrows standing rune stones flanking cleanly outside the mound rim!
    rune_stones = [
        (-1.68, -1.78, 0.0, 0.36, 0.20, 1.38, (0.06, -0.14, 0.36)),
        (1.68, -1.74, 0.0, 0.34, 0.20, 1.28, (0.05, 0.15, -0.34)),
        (-2.22, 0.36, 0.0, 0.36, 0.22, 1.36, (-0.08, -0.14, 1.35)),
        (2.18, 0.44, 0.0, 0.34, 0.22, 1.24, (-0.06, 0.12, -1.28)),
    ]
    for rx, ry, rz, sx, sy, sz, rot in rune_stones:
        b.box((rx, ry, rz + sz * 0.48), (sx, sy, sz), col=stone, col_hi=s_hi, col_lo=s_lo, rot=rot, taper_x=0.72, taper_y=0.78, bevel=0.025, mat="stone")
        # Faint ghostly green carved Barrows rune line on the outward face of each monolith
        out_dir = Vector((rx, ry, 0.0)).normalized()
        b.box((rx + out_dir.x * (sy * 0.56), ry + out_dir.y * (sy * 0.56), rz + sz * 0.58), (0.06, 0.06, sz * 0.36), col="#3AD96A", col_hi="#92FFB2", col_lo="#187834", rot=rot, mat="emit_green", unlit=True)

    # Mossy crag rocks jutting from mound shoulders for authentic weathered hillock texture
    for mx, my, mz, r0, sd in [(-1.35, -0.55, 1.05, 0.36, 511), (1.42, -0.42, 0.98, 0.34, 512), (-0.85, 1.22, 1.38, 0.32, 513), (0.95, 1.08, 1.32, 0.30, 514)]:
        b.sphere((mx, my, mz), r0, r0 * 0.82, r0 * 0.62, subdiv=1, seed=sd, col=stone, col_hi=s_hi, col_lo=s_lo, disp=0.18, mat="stone", smooth=False)

    # Ancient Barrows Brother monolith headstone atop the mound summit!
    b.box((0.0, 0.12, 2.48), (0.64, 0.22, 0.78), col=stone, col_hi=s_hi, col_lo=s_lo, rot=(-0.08, 0.0, 0.0), taper_x=0.82, bevel=0.03, mat="stone")
    return b


def build_agility_pyramid():
    """5. Stepped golden sandstone Kharidian Desert Agility Pyramid w/ terraced ledges & gleaming apex capstone."""
    b = KingdomBuilder("agility_pyramid", default_mat="stone")
    sand, s_hi, s_lo = "#D9B06C", "#F5D494", "#8F6A34"
    trim, tr_hi, tr_lo = "#C49652", "#E6BC78", "#7A5726"
    gold, g_hi, g_lo = "#EDB82B", "#FFE47A", "#966A0C"

    # 6 dramatic stepped sandstone pyramid tiers (4.8m base -> 4.55m apex!)
    tiers = [
        (4.80, 0.00, 0.68),
        (4.06, 0.68, 0.68),
        (3.32, 1.36, 0.68),
        (2.58, 2.04, 0.68),
        (1.84, 2.72, 0.66),
        (1.16, 3.38, 0.52),
    ]
    for idx, (w, z0, h) in enumerate(tiers):
        c = sand if idx % 2 == 0 else trim
        b.box((0.0, 0.0, z0 + h * 0.5), (w, w, h), col=c, col_hi=s_hi, col_lo=s_lo, taper_x=0.94, taper_y=0.94, bevel=0.03, mat="stone")
        # Raised stone agility ledge coping on alternating sides
        ledge_side = idx % 4
        ang = ledge_side * (math.pi * 0.5)
        ca, sa = math.cos(ang), math.sin(ang)
        lx, ly = ca * (w * 0.48), sa * (w * 0.48)
        if idx < 5:
            # Stepped climbing stair blocks climbing up each terrace!
            for st in range(3):
                frac = (st - 1) * 0.24
                sx_pos = lx - sa * (w * frac)
                sy_pos = ly + ca * (w * frac)
                sh = (st + 1) * (h * 0.30)
                b.box((sx_pos, sy_pos, z0 + sh * 0.5), (0.34, 0.34, sh), col="#E0BA78", col_hi=s_hi, col_lo=s_lo, bevel=0.015, mat="stone")

    # 4 corner desert sandstone pilasters reinforcing the lower base
    for sx in (-2.26, 2.26):
        for sy in (-2.26, 2.26):
            b.box((sx, sy, 0.46), (0.56, 0.56, 0.92), col=trim, col_hi=tr_hi, col_lo=tr_lo, taper_x=0.82, taper_y=0.82, bevel=0.025, mat="stone")

    # Recessed dark desert temple entrance portal at front base (-Y -> +Z)
    b.box((0.0, -2.38, 0.34), (0.86, 0.16, 0.68), col="#B88B48", col_hi=s_hi, col_lo=tr_lo, bevel=0.02, mat="stone")
    b.box((0.0, -2.42, 0.30), (0.54, 0.12, 0.58), col="#21160B", col_hi="#362412", col_lo="#0E0904", mat="stone", unlit=True)

    # Gleaming metallic golden Agility Pyramid top capstone (Z=3.90 -> 4.62m) + golden sun glow band!
    b.box((0.0, 0.0, 3.94), (1.04, 1.04, 0.10), col="#FFDA55", col_hi="#FFF4AA", col_lo="#CC8C10", mat="emit_gold", unlit=True)
    b.lathe(
        [(0.72, 3.98), (0.42, 4.30), (0.02, 4.66)],
        sides=4, phase=math.pi * 0.25, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold", smooth=False
    )
    return b


def build_gnome_grand_tree():
    """6. Massive towering Tree Gnome Stronghold Grand Tree w/ buttress roots, upper wooden walkway ring & giant crown."""
    b = KingdomBuilder("gnome_grand_tree", default_mat="wood")
    bark, bk_hi, bk_lo = "#6B492A", "#8F653E", "#3B2614"
    plank, pl_hi, pl_lo = "#9E7344", "#C7965E", "#5E4122"
    leaf, lf_hi, lf_lo = "#35802E", "#5EB54C", "#1B4717"
    leaf2, lf2_hi, lf2_lo = "#439434", "#74CC58", "#22571C"

    # 6 massive sprawling buttress roots gripping the Stronghold earth
    for k in range(6):
        a = k * (math.pi / 3.0) + 0.22
        ca, sa = math.cos(a), math.sin(a)
        b.tube(
            [
                (ca * 0.80, sa * 0.80, 1.55),
                (ca * 1.38, sa * 1.38, 0.65),
                (ca * 2.02, sa * 2.02, 0.18),
                (ca * 2.38, sa * 2.38, 0.06),
            ],
            [0.42, 0.34, 0.22, 0.10], sides=7, col=bark, col_hi=bk_hi, col_lo=bk_lo, mat="wood"
        )

    # Mighty fluted ancient Grand Tree trunk (Z=0 -> 5.2m)
    b.lathe(
        [
            (1.36, 0.0), (1.18, 0.90), (1.02, 2.20), (0.98, 3.60),
            (1.12, 4.65), (1.28, 5.25),
        ],
        sides=12, col=bark, col_hi=bk_hi, col_lo=bk_lo, mat="wood", rib_amp=0.075, rib_freq=6
    )

    # Arched Gnome Stronghold entrance doorway carved into front trunk (-Y -> +Z) w/ warm glowing lantern!
    b.box((0.0, -1.10, 0.82), (0.92, 0.36, 1.48), col=plank, col_hi=pl_hi, col_lo=pl_lo, bevel=0.03, mat="wood")
    b.box((0.0, -1.18, 0.72), (0.62, 0.28, 1.24), col="#1C140C", col_hi="#2E2014", col_lo="#0C0804", mat="wood", unlit=True)
    b.sphere((0.0, -1.30, 1.46), 0.10, 0.10, 0.12, subdiv=1, col="#FFD454", col_hi="#FFF4AA", col_lo="#CC8410", mat="emit_gold", unlit=True)

    # Iconic upper wooden Gnome walkway deck ring encircling the trunk at Z=3.30m!
    b.lathe(
        [(1.86, 3.16), (1.86, 3.34), (1.00, 3.34), (1.00, 3.16)],
        sides=12, col=plank, col_hi=pl_hi, col_lo=pl_lo, cap_bottom=False, cap_top=False, mat="wood"
    )
    # 6 diagonal timber support braces + 12 wooden railing posts & top handrail ring
    for k in range(6):
        a = k * (math.pi / 3.0)
        ca, sa = math.cos(a), math.sin(a)
        b.tube(
            [(ca * 1.00, sa * 1.00, 2.22), (ca * 1.72, sa * 1.72, 3.18)],
            [0.09, 0.08], sides=6, col=bark, col_hi=bk_hi, col_lo=bk_lo, mat="wood"
        )
    rail_pts = []
    for k in range(12):
        a = k * (math.pi / 6.0)
        ca, sa = math.cos(a), math.sin(a)
        b.box((ca * 1.80, sa * 1.80, 3.64), (0.09, 0.09, 0.62), col=plank, col_hi=pl_hi, col_lo=pl_lo, rot=(0, 0, a), mat="wood")
        rail_pts.append((ca * 1.80, sa * 1.80, 3.92))
    rail_pts.append(rail_pts[0])
    b.tube(rail_pts, [0.055] * len(rail_pts), sides=6, col=plank, col_hi=pl_hi, col_lo=pl_lo, cap_start=False, cap_end=False, mat="wood")

    # 6 thick gnarled boughs fanning out beneath the canopy
    for k in range(6):
        a = k * (math.pi / 3.0) + 0.35
        ca, sa = math.cos(a), math.sin(a)
        b.tube(
            [(ca * 0.72, sa * 0.72, 4.65), (ca * 1.56, sa * 1.56, 5.25), (ca * 2.15, sa * 2.15, 5.65)],
            [0.30, 0.22, 0.14], sides=6, col=bark, col_hi=bk_hi, col_lo=bk_lo, mat="wood"
        )

    # Massive sprawling multi-clustered Grand Tree canopy (5.6m span, Z=5.1..7.8m)!
    crown_clusters = [
        (0.0, 0.0, 6.75, 1.75, 1.75, 1.15, 101, leaf2, lf2_hi, lf2_lo),
        (0.0, 0.0, 5.85, 2.25, 2.25, 1.00, 102, leaf, lf_hi, lf_lo),
    ]
    for k in range(7):
        a = k * (2.0 * math.pi / 7.0)
        r = 1.68 if k % 2 == 0 else 1.52
        z = 5.75 if k % 2 == 0 else 6.18
        c_set = (leaf2, lf2_hi, lf2_lo) if k % 2 == 0 else (leaf, lf_hi, lf_lo)
        crown_clusters.append((math.cos(a) * r, math.sin(a) * r, z, 1.18, 1.14, 0.86, 110 + k, *c_set))
    for cx, cy, cz, rx, ry, rz, seed, cm, ch, cl in crown_clusters:
        b.sphere((cx, cy, cz), rx, ry, rz, subdiv=2, seed=seed, col=cm, col_hi=ch, col_lo=cl, disp=0.14, mat="foliage")
    return b


def build_castle_wars_banner():
    """7. Ornate Saradomin blue-gold & Zamorak crimson-black crossed tournament banner standard."""
    b = KingdomBuilder("castle_wars_banner", default_mat="stone")
    stone, s_hi, s_lo = "#878B94", "#B0B5C0", "#52555E"
    iron, ir_hi, ir_lo = "#484E5A", "#7A8496", "#23272E"
    gold, g_hi, g_lo = "#E8B830", "#FFE580", "#966B0E"
    sara, sa_hi, sa_lo = "#1C56C4", "#4A8BFF", "#0E2D6E"
    zamo, za_hi, za_lo = "#B01A24", "#E63E4A", "#5E0A10"
    dark, dk_hi, dk_lo = "#242228", "#3D3A44", "#100F14"

    # Stepped octagonal tournament plinth + iron socket collar
    b.lathe([(0.64, 0.0), (0.58, 0.24), (0.44, 0.30), (0.40, 0.56), (0.46, 0.62)], sides=8, col=stone, col_hi=s_hi, col_lo=s_lo, mat="stone")
    b.lathe([(0.20, 0.58), (0.18, 0.82)], sides=8, col=iron, col_hi=ir_hi, col_lo=ir_lo, mat="iron")

    # Central tall gilded tournament standard shaft crowned w/ golden orb & spear finial
    b.lathe([(0.065, 0.58), (0.055, 3.45)], sides=8, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    b.sphere((0.0, 0.0, 3.50), 0.11, 0.11, 0.11, subdiv=2, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    b.lathe([(0.08, 3.58), (0.04, 3.74), (0.008, 3.92)], sides=6, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")

    # Crossed twin tournament lances (left = Saradomin, right = Zamorak)
    for side in (-1, 1):
        tilt = side * 0.28
        p_bot = (-side * 0.32, 0.0, 0.64)
        p_mid = (0.0, 0.0, 1.72)
        p_top = (side * 0.68, 0.0, 3.58)
        b.tube([p_bot, p_mid, p_top], [0.045, 0.045, 0.038], sides=6, col=iron, col_hi=ir_hi, col_lo=ir_lo, mat="iron")
        # Spearhead tip
        b.lathe([(0.06, 0.0), (0.09, 0.10), (0.01, 0.32)], center=p_top, sides=4, rot=(0.0, tilt, 0.0), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
        # Horizontal banner crossbar near upper shaft
        bx = side * 0.56
        bz = 3.12
        b.box((bx, 0.0, bz), (0.76, 0.06, 0.06), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
        b.sphere((bx - 0.40, 0.0, bz), 0.05, 0.05, 0.05, subdiv=1, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
        b.sphere((bx + 0.40, 0.0, bz), 0.05, 0.05, 0.05, subdiv=1, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")

        # Hanging draped heraldic tournament pennant (Saradomin on -X, Zamorak on +X)
        if side < 0:
            # Saradomin blue banner w/ gold border & golden Saradomin star emblem
            b.box((bx, 0.0, 2.38), (0.64, 0.05, 1.40), col=sara, col_hi=sa_hi, col_lo=sa_lo, mat="wood", bevel=0.008)
            # Swallowtail pointed tips at bottom
            b.box((bx - 0.19, 0.0, 1.56), (0.24, 0.048, 0.30), col=sara, col_hi=sa_hi, col_lo=sa_lo, taper_x=0.25, rot=(math.pi, 0, 0), mat="wood")
            b.box((bx + 0.19, 0.0, 1.56), (0.24, 0.048, 0.30), col=sara, col_hi=sa_hi, col_lo=sa_lo, taper_x=0.25, rot=(math.pi, 0, 0), mat="wood")
            # Gold trim edges + golden Saradomin star cross
            b.box((bx, 0.0, 3.04), (0.66, 0.06, 0.08), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
            b.box((bx, -0.032, 2.42), (0.12, 0.025, 0.56), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
            b.box((bx, -0.032, 2.48), (0.42, 0.025, 0.12), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
            b.box((bx, 0.032, 2.42), (0.12, 0.025, 0.56), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
            b.box((bx, 0.032, 2.48), (0.42, 0.025, 0.12), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
        else:
            # Zamorak crimson banner w/ dark iron trim & black Zamorak emblem
            b.box((bx, 0.0, 2.38), (0.64, 0.05, 1.40), col=zamo, col_hi=za_hi, col_lo=za_lo, mat="wood", bevel=0.008)
            b.box((bx - 0.19, 0.0, 1.56), (0.24, 0.048, 0.30), col=zamo, col_hi=za_hi, col_lo=za_lo, taper_x=0.25, rot=(math.pi, 0, 0), mat="wood")
            b.box((bx + 0.19, 0.0, 1.56), (0.24, 0.048, 0.30), col=zamo, col_hi=za_hi, col_lo=za_lo, taper_x=0.25, rot=(math.pi, 0, 0), mat="wood")
            b.box((bx, 0.0, 3.04), (0.66, 0.06, 0.08), col=dark, col_hi=dk_hi, col_lo=dk_lo, mat="iron")
            # Zamorak diagonal diamond/chevron crest on front & back
            for y_face in (-0.032, 0.032):
                b.box((bx, y_face, 2.44), (0.28, 0.025, 0.28), col=dark, col_hi=dk_hi, col_lo=dk_lo, rot=(0, math.pi * 0.25, 0), mat="iron")
                b.box((bx, y_face, 2.66), (0.40, 0.025, 0.09), col=dark, col_hi=dk_hi, col_lo=dk_lo, mat="iron")
                b.box((bx, y_face, 2.18), (0.10, 0.025, 0.28), col=dark, col_hi=dk_hi, col_lo=dk_lo, mat="iron")

    # Central dual-faction Castle Wars tournament crest shield at the crossing point!
    b.box((-0.14, -0.08, 1.72), (0.28, 0.08, 0.56), col=sara, col_hi=sa_hi, col_lo=sa_lo, bevel=0.015, mat="iron")
    b.box((0.14, -0.08, 1.72), (0.28, 0.08, 0.56), col=zamo, col_hi=za_hi, col_lo=za_lo, bevel=0.015, mat="iron")
    b.box((0.0, -0.10, 1.72), (0.06, 0.06, 0.58), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    return b


def build_desert_obelisk():
    """8. Carved sandstone Kharidian Desert hieroglyph obelisk w/ turquoise faience bands & gilded pyramidion cap."""
    b = KingdomBuilder("desert_obelisk", default_mat="stone")
    sand, s_hi, s_lo = "#D9B06C", "#F4D396", "#8F6A32"
    carve, c_hi, c_lo = "#B88A48", "#D9AC68", "#6E4D20"
    turq, tq_hi, tq_lo = "#249A9E", "#5EE0E6", "#11585C"
    gold, g_hi, g_lo = "#EBB82C", "#FFE47A", "#946A0E"

    # Stepped square sandstone pedestal + turquoise faience collar band
    b.box((0.0, 0.0, 0.16), (1.56, 1.56, 0.32), col=sand, col_hi=s_hi, col_lo=s_lo, bevel=0.03, mat="stone")
    b.box((0.0, 0.0, 0.44), (1.22, 1.22, 0.28), col=carve, col_hi=c_hi, col_lo=c_lo, bevel=0.025, mat="stone")
    b.box((0.0, 0.0, 0.62), (1.16, 1.16, 0.10), col=turq, col_hi=tq_hi, col_lo=tq_lo, bevel=0.015, mat="polished")

    # Tall tapered 4-sided carved sandstone obelisk shaft (Z=0.66 -> 3.88m)
    b.box((0.0, 0.0, 2.27), (0.92, 0.92, 3.22), col=sand, col_hi=s_hi, col_lo=s_lo, taper_x=0.62, taper_y=0.62, bevel=0.025, mat="stone")

    # Carved sandstone hieroglyph cartouches & turquoise/gold inlaid sun glyphs on all 4 faces!
    for k in range(4):
        a = k * (math.pi * 0.5)
        ca, sa = math.cos(a), math.sin(a)
        for z_glyph, g_w, g_h, kind in [
            (1.25, 0.34, 0.24, "carve"),
            (1.88, 0.28, 0.28, "turq"),
            (2.50, 0.26, 0.22, "carve"),
            (3.12, 0.22, 0.22, "gold"),
        ]:
            t_z = (z_glyph - 0.66) / 3.22
            half_w = 0.46 * (1.0 - 0.38 * t_z)
            gx, gy = ca * (half_w + 0.015), sa * (half_w + 0.015)
            if kind == "turq":
                b.box((gx, gy, z_glyph), (0.05, g_w, g_h), col=turq, col_hi=tq_hi, col_lo=tq_lo, rot=(0, 0, a), mat="polished")
            elif kind == "gold":
                b.box((gx, gy, z_glyph), (0.05, g_w, g_h), col=gold, col_hi=g_hi, col_lo=g_lo, rot=(0, 0, a), mat="gold")
            else:
                b.box((gx, gy, z_glyph), (0.05, g_w, g_h), col=carve, col_hi=c_hi, col_lo=c_lo, rot=(0, 0, a), bevel=0.008, mat="stone")

    # Gilded collar & gleaming metallic gold pyramidion capstone (Z=3.86 -> 4.62m)
    b.box((0.0, 0.0, 3.88), (0.64, 0.64, 0.08), col=turq, col_hi=tq_hi, col_lo=tq_lo, mat="polished")
    b.lathe(
        [(0.42, 3.92), (0.24, 4.26), (0.01, 4.62)],
        sides=4, phase=math.pi * 0.25, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold", smooth=False
    )
    return b


def build_dead_morytania_tree():
    """9. Twisted gnarled dark-purple/grey haunted Morytania bog tree w/ eerie hanging pale swamp moss."""
    b = KingdomBuilder("dead_morytania_tree", default_mat="wood")
    bark, bk_hi, bk_lo = "#483E4F", "#695C73", "#241E29"
    moss, ms_hi, ms_lo = "#798C70", "#A0B596", "#424F3C"

    # 5 grasping crooked claw-like bog roots gripping the swamp earth
    for k in range(5):
        a = k * (2.0 * math.pi / 5.0) + 0.25
        ca, sa = math.cos(a), math.sin(a)
        b.tube(
            [
                (ca * 0.22, sa * 0.22, 0.72),
                (ca * 0.68, sa * 0.68, 0.34),
                (ca * 1.12, sa * 1.12, 0.10),
                (ca * 1.38, sa * 1.38, 0.03),
            ],
            [0.20, 0.14, 0.085, 0.035], sides=6, col=bark, col_hi=bk_hi, col_lo=bk_lo, mat="wood"
        )

    # Deeply twisted leaning haunted knotty trunk
    b.tube(
        [
            (0.0, 0.0, 0.0),
            (0.10, -0.06, 0.95),
            (-0.08, 0.12, 1.95),
            (0.12, 0.04, 2.85),
            (0.04, -0.04, 3.45),
        ],
        [0.42, 0.34, 0.28, 0.22, 0.15], sides=8, twist=1.35, col=bark, col_hi=bk_hi, col_lo=bk_lo, mat="wood"
    )

    # 5 dramatic forked twisted skeletal boughs clawing into the Morytania fog + draped swamp moss curtains!
    branches = [
        (
            [(0.06, 0.04, 2.55), (0.72, 0.45, 3.15), (1.35, 0.75, 3.72), (1.68, 0.95, 4.35)],
            [0.16, 0.11, 0.065, 0.02],
            [(1.05, 0.60, 3.40), (1.42, 0.80, 3.78)],
        ),
        (
            [(0.02, 0.06, 2.75), (-0.68, 0.52, 3.35), (-1.28, 0.88, 3.92), (-1.52, 1.05, 4.55)],
            [0.15, 0.10, 0.06, 0.02],
            [(-0.98, 0.70, 3.60), (-1.34, 0.94, 4.02)],
        ),
        (
            [(0.04, -0.04, 2.90), (0.48, -0.78, 3.48), (0.85, -1.32, 4.05), (1.02, -1.55, 4.65)],
            [0.14, 0.095, 0.055, 0.018],
            [(0.68, -1.06, 3.75)],
        ),
        (
            [(-0.02, -0.02, 2.40), (-0.76, -0.62, 2.95), (-1.38, -0.92, 3.35), (-1.62, -1.08, 3.85)],
            [0.14, 0.095, 0.055, 0.018],
            [(-1.08, -0.78, 3.16), (-1.45, -0.96, 3.45)],
        ),
        (
            [(0.04, -0.02, 3.35), (-0.12, 0.14, 4.05), (0.10, -0.08, 4.58), (0.04, 0.02, 4.92)],
            [0.13, 0.085, 0.048, 0.016],
            [(-0.08, 0.10, 4.18)],
        ),
    ]
    for pts, rads, moss_anchors in branches:
        b.tube(pts, rads, sides=6, twist=0.6, col=bark, col_hi=bk_hi, col_lo=bk_lo, mat="wood")
        # Secondary gnarled twig offshoot on mid-branch
        p1, p2 = Vector(pts[1]), Vector(pts[2])
        twig_tip = p1 + (p2 - p1) * 0.7 + Vector((0.0, 0.0, 0.58))
        b.tube([p1, (p1 + twig_tip) * 0.5 + Vector((0.08, -0.06, 0.05)), twig_tip], [rads[1] * 0.65, rads[2] * 0.6, 0.015], sides=5, col=bark, col_hi=bk_hi, col_lo=bk_lo, mat="wood")
        # Hanging ghostly pale Morytania swamp moss strands draping down!
        for idx_m, (mx, my, mz) in enumerate(moss_anchors):
            drop = 0.78 + 0.22 * (idx_m % 2)
            b.tube(
                [
                    (mx, my, mz),
                    (mx + 0.04, my - 0.03, mz - drop * 0.45),
                    (mx - 0.03, my + 0.02, mz - drop),
                ],
                [0.09, 0.065, 0.018], sides=5, col=moss, col_hi=ms_hi, col_lo=ms_lo, mat="foliage"
            )
    return b


def build_jungle_fern_giant():
    """10. Lush sprawling tropical Karamja / Ape Atoll multi-frond giant jungle fern w/ curled fiddleheads."""
    b = KingdomBuilder("jungle_fern_giant", default_mat="foliage")
    stump, st_hi, st_lo = "#523B26", "#735438", "#2B1E12"
    fern1, f1_hi, f1_lo = "#257D32", "#52B848", "#11421A"
    fern2, f2_hi, f2_lo = "#3AA338", "#7BE058", "#1C5C1E"
    rock, rk_hi, rk_lo = "#5A5852", "#7D7A72", "#34332F"

    # Dark jungle humus stones & compact fibrous fern rosette base (low & tucked under lush foliage!)
    for k in range(5):
        a = k * (2.0 * math.pi / 5.0) + 0.4
        b.sphere((math.cos(a) * 0.30, math.sin(a) * 0.30, 0.0), 0.18, 0.15, 0.11, subdiv=1, seed=700 + k, col=rock, col_hi=rk_hi, col_lo=rk_lo, disp=0.14, flat_bottom=True, mat="stone")
    b.lathe(
        [(0.30, 0.0), (0.24, 0.18), (0.18, 0.36), (0.20, 0.44), (0.12, 0.48)],
        sides=10, col=stump, col_hi=st_hi, col_lo=st_lo, mat="wood", rib_amp=0.10, rib_freq=5
    )

    # Outer sprawling tier: 8 huge sweeping tropical fronds cascading down near the jungle floor (~3.1m dia!)
    for k in range(8):
        yaw = k * (2.0 * math.pi / 8.0) + 0.15
        pitch = 0.58 + 0.06 * math.sin(k * 2.1)
        length = 1.68 + 0.14 * math.cos(k * 1.7)
        b.frond((0.0, 0.0, 0.32), yaw, pitch, length, width=0.64, arch_drop=0.42, segments=7, col=fern1, col_hi=f1_hi, col_lo=f1_lo, mat="foliage")

    # Mid lush tier: 6 bright arching emerald fronds (~2.4m dia!)
    for k in range(6):
        yaw = k * (2.0 * math.pi / 6.0) + 0.48
        pitch = 0.94 + 0.06 * math.cos(k * 2.3)
        length = 1.46 + 0.10 * math.sin(k * 1.9)
        b.frond((0.0, 0.0, 0.40), yaw, pitch, length, width=0.52, arch_drop=0.34, segments=6, col=fern2, col_hi=f2_hi, col_lo=f2_lo, mat="foliage")

    # 3 spiral uncurling lime-green tropical fiddlehead shoots emerging in the center!
    for k in range(3):
        a = k * (2.0 * math.pi / 3.0)
        ca, sa = math.cos(a), math.sin(a)
        b.tube(
            [
                (ca * 0.06, sa * 0.06, 0.44),
                (ca * 0.14, sa * 0.14, 0.84),
                (ca * 0.22, sa * 0.22, 1.04),
                (ca * 0.15, sa * 0.15, 1.12),
            ],
            [0.044, 0.036, 0.032, 0.024], sides=6, col="#6EE04C", col_hi="#B4FF82", col_lo="#2B7A22", mat="foliage"
        )
    return b


def build_ice_crystal_rock():
    """11. Jagged glacial-blue crystalline ice monolith spire cluster (Asgarnian Ice Dungeon & Ice Plateau)."""
    b = KingdomBuilder("ice_crystal_rock", default_mat="crystal", split_angle_deg=25.0)
    slate, sl_hi, sl_lo = "#48566B", "#6D819E", "#242D3B"
    snow, sn_hi, sn_lo = "#E4F2FF", "#FFFFFF", "#A8C6E6"
    ice1, i1_hi, i1_lo = "#62C8FA", "#E0F8FF", "#1F6EB0"
    ice2, i2_hi, i2_lo = "#8CE0FF", "#F5FDFF", "#2D8AD4"
    glow, gl_hi, gl_lo = "#3CD6FF", "#D0FAFF", "#1290D0"

    # Permafrost dark blue-slate boulder base skirt + snowdrift patches
    for k in range(6):
        a = k * (math.pi / 3.0) + 0.18
        r = 0.72 if k % 2 == 0 else 0.62
        b.sphere((math.cos(a) * r, math.sin(a) * r, 0.0), 0.44, 0.38, 0.34, subdiv=1, seed=800 + k, col=slate, col_hi=sl_hi, col_lo=sl_lo, disp=0.18, flat_bottom=True, mat="stone", smooth=False)
    b.lathe([(1.12, 0.0), (0.98, 0.22), (0.64, 0.36)], sides=10, col=snow, col_hi=sn_hi, col_lo=sn_lo, mat="snow", rib_amp=0.12, rib_freq=5)

    # Central towering faceted glacial crystal monolith spire (3.5m tall!)
    b.crystal_shard((0.0, 0.0, 0.16), radius=0.48, height=3.36, sides=6, rot=(0.04, -0.05, 0.20), col=ice1, col_hi=i1_hi, col_lo=i1_lo, mat="crystal")
    # Inner glowing cyan frozen heart core crystal gleaming beside the main spire!
    b.crystal_shard((0.20, -0.18, 0.24), radius=0.22, height=1.78, sides=6, rot=(-0.18, 0.16, 0.60), col=glow, col_hi=gl_hi, col_lo=gl_lo, mat="emit_cyan", unlit=True)

    # 5 dramatic outward-splayed hexagonal secondary glacial crystal shards!
    shards = [
        ((-0.44, -0.26, 0.14), 0.34, 2.38, (-0.28, -0.34, 0.40), ice2, i2_hi, i2_lo),
        ((0.46, 0.24, 0.14),   0.32, 2.22, (0.26, 0.36, 1.10),   ice1, i1_hi, i1_lo),
        ((-0.26, 0.50, 0.12),  0.28, 1.96, (0.38, -0.22, 0.85),  ice2, i2_hi, i2_lo),
        ((0.36, -0.46, 0.12),  0.26, 1.72, (-0.42, 0.26, 1.45),  ice1, i1_hi, i1_lo),
        ((-0.64, 0.14, 0.08),  0.22, 1.32, (0.12, -0.52, 0.25),  ice2, i2_hi, i2_lo),
    ]
    for pos, rad, h, rot, cm, ch, cl in shards:
        b.crystal_shard(pos, radius=rad, height=h, sides=6, rot=rot, col=cm, col_hi=ch, col_lo=cl, mat="crystal")
    return b


def build_clue_casket():
    """12. Ornate gilded mahogany Treasure Trail reward chest slightly ajar & bursting w/ golden gleam & jewels."""
    b = KingdomBuilder("clue_casket", default_mat="wood")
    mahog, m_hi, m_lo = "#632816", "#8F3E24", "#331208"
    gold, g_hi, g_lo = "#EDBA2B", "#FFE680", "#996C0C"
    glow, gl_hi, gl_lo = "#FFD848", "#FFF7B2", "#D48A0A"

    # Stepped gilded mahogany base molding + rich chest box body
    b.box((0.0, 0.0, 0.06), (1.22, 0.82, 0.12), col=mahog, col_hi=m_hi, col_lo=m_lo, bevel=0.02, mat="wood")
    b.box((0.0, 0.0, 0.34), (1.12, 0.74, 0.48), col=mahog, col_hi=m_hi, col_lo=m_lo, bevel=0.02, mat="wood")

    # Ornate metallic gold corner pillars, double vertical binding straps, bottom/rim trim!
    b.box((0.0, 0.0, 0.12), (1.18, 0.78, 0.055), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    b.box((0.0, 0.0, 0.56), (1.16, 0.78, 0.055), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    for sx in (-0.28, 0.28):
        b.box((sx, 0.0, 0.34), (0.07, 0.77, 0.48), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    for sx in (-0.54, 0.54):
        for sy in (-0.35, 0.35):
            b.box((sx, sy, 0.34), (0.075, 0.075, 0.50), col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")
    # Front ornate gilded Treasure Trail lockplate & keyhole (-Y -> +Z front)
    b.box((0.0, -0.39, 0.46), (0.20, 0.05, 0.22), col=gold, col_hi=g_hi, col_lo=g_lo, bevel=0.015, mat="gold")
    b.box((0.0, -0.415, 0.44), (0.04, 0.02, 0.09), col="#1A120A", col_hi="#2B1E10", col_lo="#0A0704", mat="wood", unlit=True)
    # Side brass carrying rings mounted on rich mahogany side panels
    for sx in (-0.58, 0.58):
        b.sphere((sx, 0.0, 0.35), 0.045, 0.085, 0.085, subdiv=1, col=gold, col_hi=g_hi, col_lo=g_lo, mat="gold")

    # Heaped overflowing mound of gleaming gold coins & radiant treasure glow inside the open casket!
    b.sphere((0.0, -0.02, 0.55), 0.46, 0.28, 0.16, subdiv=2, seed=901, col=gold, col_hi=g_hi, col_lo=g_lo, disp=0.08, mat="gold")
    b.sphere((0.0, -0.04, 0.61), 0.38, 0.22, 0.10, subdiv=2, seed=902, col=glow, col_hi=gl_hi, col_lo=gl_lo, disp=0.05, mat="emit_gold", unlit=True)
    # Sparkling faceted ruby, emerald & sapphire gems peeking from the treasure hoard!
    gems = [
        (-0.22, -0.14, 0.66, "#E62238", "#FF8A98", "#8A0A18"),
        (0.18, -0.16, 0.67, "#24D458", "#9EFFBA", "#0E7A2C"),
        (0.02, -0.20, 0.66, "#2E84FF", "#9EC8FF", "#104296"),
    ]
    for gx, gy, gz, gm, gh, gl in gems:
        b.sphere((gx, gy, gz), 0.075, 0.075, 0.065, subdiv=1, col=gm, col_hi=gh, col_lo=gl, mat="crystal", smooth=False)

    # Hinged curved barrel-vaulted gilded mahogany lid swung UPWARD ajar (-34 deg around +X hinge at +Y back!)
    hinge = Vector((0.0, 0.36, 0.58))
    tilt_x = math.radians(-34.0)
    rot_m = Euler((tilt_x, 0.0, 0.0), "XYZ").to_matrix().to_4x4()

    def add_lid_part(local_pos, size, col, col_hi, col_lo, mat, bevel=0.015, taper_y=1.0):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        sx, sy, sz = size
        for v in bm.verts:
            tf = 1.0 if v.co.z > 0 else 0.0
            v.co.x *= sx
            v.co.y *= sy * (taper_y if tf else 1.0)
            v.co.z *= sz
        if bevel > 0:
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=1, affect="EDGES", clamp_overlap=True)
        m4 = Matrix.Translation(hinge) @ rot_m @ Matrix.Translation(Vector(local_pos))
        bmesh.ops.transform(bm, matrix=m4, verts=bm.verts)
        b._finish_bm(bm, col, col_hi, col_lo, mat=mat, smooth=True)

    # Main vaulted lid lower rim + upper tapered crown + crisp mahogany side panels w/ gold straps
    add_lid_part((0.0, -0.36, 0.08), (1.14, 0.76, 0.16), mahog, m_hi, m_lo, "wood", bevel=0.02, taper_y=0.86)
    add_lid_part((0.0, -0.36, 0.21), (1.12, 0.64, 0.14), mahog, m_hi, m_lo, "wood", bevel=0.025, taper_y=0.58)
    for sx in (-0.53, -0.28, 0.28, 0.53):
        add_lid_part((sx, -0.36, 0.14), (0.068, 0.78, 0.29), gold, g_hi, g_lo, "gold", bevel=0.01, taper_y=0.62)
    add_lid_part((0.0, -0.74, 0.03), (1.16, 0.04, 0.06), gold, g_hi, g_lo, "gold", bevel=0.008)

    # Radiant rising golden treasure sparkle beams bursting cleanly out of the open front gap!
    for sx, sy, sz, h, rot in [
        (-0.26, -0.30, 0.66, 0.30, (0.45, -0.24, 0.0)),
        (0.0,   -0.34, 0.68, 0.38, (0.52, 0.0, 0.2)),
        (0.26,  -0.30, 0.66, 0.28, (0.45, 0.24, 0.4)),
    ]:
        b.crystal_shard((sx, sy, sz), radius=0.042, height=h, sides=4, rot=rot, col=glow, col_hi=gl_hi, col_lo=gl_lo, mat="emit_gold", unlit=True)
    return b


KINGDOM_REGISTRY = [
    ("snow_pine",           "nature",   "ground_center",            build_snow_pine),
    ("crystal_spire_prif",  "landmark", "ground_center",            build_crystal_spire_prif),
    ("ectofuntus",          "landmark", "ground_center_front_posZ", build_ectofuntus),
    ("barrows_mound",       "landmark", "ground_center_front_posZ", build_barrows_mound),
    ("agility_pyramid",     "landmark", "ground_center_front_posZ", build_agility_pyramid),
    ("gnome_grand_tree",    "landmark", "ground_center_front_posZ", build_gnome_grand_tree),
    ("castle_wars_banner",  "landmark", "ground_center_front_posZ", build_castle_wars_banner),
    ("desert_obelisk",      "landmark", "ground_center",            build_desert_obelisk),
    ("dead_morytania_tree", "nature",   "ground_center",            build_dead_morytania_tree),
    ("jungle_fern_giant",   "nature",   "ground_center",            build_jungle_fern_giant),
    ("ice_crystal_rock",    "nature",   "ground_center",            build_ice_crystal_rock),
    ("clue_casket",         "landmark", "ground_center_front_posZ", build_clue_casket),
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
            assert not (math.isnan(pa["min"][k]) or math.isnan(pa["max"][k])), f"NaN bounds in {path}"
            bmin[k] = min(bmin[k], pa["min"][k])
            bmax[k] = max(bmax[k], pa["max"][k])
        verts += pa["count"]
        tris += gltf["accessors"][prim["indices"]]["count"] // 3
    # Verify no solid-white emissive washout
    for mat in gltf.get("materials", []):
        ef = mat.get("emissiveFactor")
        if ef is not None:
            assert not (ef[0] > 0.99 and ef[1] > 0.99 and ef[2] > 0.99), f"Solid white emissiveFactor in {path}: {mat}"
    bmin = [round(v, 4) for v in bmin]
    bmax = [round(v, 4) for v in bmax]
    assert abs(bmin[1]) <= 0.001, f"Non-zero ground pivot boundsMin.y={bmin[1]} in {path}"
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
        "pack": "stage4_kingdom_landmarks",
        "style": "HDOS_2008_2010_PBR",
        "generator": "tools/blender/pack_world_kingdoms.py (Blender 4.5.9 LTS, 38-deg AutoSmooth + Multi-Slot PBR)",
        "count": 0,
        "models": {},
    }
    total_tris, total_bytes = 0, 0
    for name, cat, pivot, fn in KINGDOM_REGISTRY:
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
        print(f"[OK] {name:22s} | tris={stats['triangles']:4d} | prims={stats['primitives']} | size={stats['size']} | {stats['bytes']:6d} B")

    manifest["count"] = len(manifest["models"])
    manifest["totalTriangles"] = total_tris
    manifest["totalBytes"] = total_bytes
    mpath = os.path.join(OUT_DIR, "manifest_kingdoms.json")
    with open(mpath, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)
    print(f"\nSUCCESS: Exported {manifest['count']} HDOS Kingdom Landmarks ({total_tris} tris, {total_bytes / 1024:.1f} KB) -> {mpath}")


if __name__ == "__main__":
    main()
