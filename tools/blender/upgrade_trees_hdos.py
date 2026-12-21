#!/usr/bin/env python3
"""
Open OldRune — Wave 14 HDOS Art-Director Tree Overhaul (12 Sculpted Trees)
==========================================================================
Run with:
  blender --background --python tools/blender/upgrade_trees_hdos.py

Rebuilds all 12 canonical tree .glb models in public/assets/models/world/:
  tree_regular, tree_regular_v2, tree_oak, tree_oak_gnarled,
  tree_willow, tree_yew, tree_evergreen, tree_birch,
  tree_dead, tree_palm, tree_banana, tree_stump

Art-Director & GPU Guarantees:
  - Flared buttress root bases anchored ~0.22m below y=0 (zero slope floating!)
  - Twisted multi-segment sculpted bark trunks + 3-5 forked boughs
  - Faceted organic layered leaf-cluster canopies w/ sun-dappled top-to-shade AO
  - Strict BatchedMesh3D GPU budget: 260..480 triangles, 1..2 PBR materials each
  - Zero NaNs, BYTE_COLOR CORNER color_srgb, export_vertex_color='MATERIAL'
"""

import bpy
import bmesh
from mathutils import Vector, Matrix, Euler
import math
import os
import sys
import json
import struct

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_DIR = os.path.join(PROJECT_ROOT, "public", "assets", "models", "world")
SUN_DIR = Vector((-0.44, 0.38, 0.81)).normalized()

ROOT_ANCHOR_Z = -0.22  # Anchored 0.22m below y=0 ground plane so slopes never float!

HDOS_MAT_SPECS = {
    "wood":    ("HDOS_Wood",    0.82, 0.00, 0.30),
    "foliage": ("HDOS_Foliage", 0.88, 0.00, 0.16),
}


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


def create_hdos_material(mat_key: str):
    name, rough, metal, spec = HDOS_MAT_SPECS[mat_key]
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
    return mat


class PartSpec:
    __slots__ = (
        "bm", "col_mid", "col_hi", "col_lo", "mat_key",
        "smooth", "jitter", "ao_z", "color_fn",
    )

    def __init__(
        self, bm, col_mid, col_hi=None, col_lo=None, mat_key="wood",
        smooth=False, jitter=0.04, ao_z=0.22, color_fn=None,
    ):
        self.bm = bm
        self.col_mid = col_mid if isinstance(col_mid, tuple) else hex_rgb(col_mid)
        self.col_hi = (col_hi if isinstance(col_hi, tuple) else hex_rgb(col_hi)) if col_hi is not None else scale_rgb(self.col_mid, 1.24)
        self.col_lo = (col_lo if isinstance(col_lo, tuple) else hex_rgb(col_lo)) if col_lo is not None else scale_rgb(self.col_mid, 0.62)
        self.mat_key = mat_key
        self.smooth = smooth
        self.jitter = jitter
        self.ao_z = ao_z
        self.color_fn = color_fn


class TreeBuilder:
    """Compact HDOS low-poly organic tree sculptor (strict 260..480 tri discipline)."""

    def __init__(self, name: str, anchor_z: float = ROOT_ANCHOR_Z):
        self.name = name
        self.anchor_z = anchor_z
        self.parts: list[PartSpec] = []

    def _finish(self, bm, col_mid, col_hi=None, col_lo=None, mat="wood", smooth=False, jitter=0.04, ao_z=0.22, color_fn=None):
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        self.parts.append(PartSpec(bm, col_mid, col_hi, col_lo, mat, smooth, jitter, ao_z, color_fn))
        return bm

    def tube(
        self, pts, radii, sides=5, col="#684828", col_hi=None, col_lo=None,
        cap_start=False, cap_end=True, twist=0.0, root_flare=0.0, root_lobes=4,
        mat="wood", smooth=True, jitter=0.035, ao_z=0.24, color_fn=None,
    ):
        """Twisted sculpted organic branch / buttressed trunk loft."""
        bm = bmesh.new()
        n = len(pts)
        vecs = [Vector(p) for p in pts]
        rings = []
        up_ref = Vector((0.0, 0.0, 1.0))
        prev_u = None

        for i in range(n):
            t_norm = i / max(1, n - 1)
            if i == 0:
                tang = (vecs[1] - vecs[0]).normalized()
            elif i == n - 1:
                tang = (vecs[-1] - vecs[-2]).normalized()
            else:
                tang = (vecs[i + 1] - vecs[i - 1]).normalized()
            if tang.length < 1e-6:
                tang = Vector((0.0, 0.0, 1.0))

            if prev_u is None:
                ref = up_ref if abs(tang.dot(up_ref)) < 0.92 else Vector((1.0, 0.0, 0.0))
                u = tang.cross(ref).normalized()
            else:
                u = (prev_u - tang * prev_u.dot(tang))
                if u.length < 1e-6:
                    ref = up_ref if abs(tang.dot(up_ref)) < 0.92 else Vector((1.0, 0.0, 0.0))
                    u = tang.cross(ref).normalized()
                else:
                    u.normalize()
            v = tang.cross(u).normalized()
            prev_u = u

            r = radii[i]
            ring = []
            ang_off = twist * t_norm
            for s in range(sides):
                a = 2.0 * math.pi * s / sides + ang_off
                rf = 1.0
                if root_flare > 0.0 and i <= 1:
                    w_fl = 1.0 if i == 0 else 0.42
                    rf += w_fl * root_flare * max(0.0, math.cos(a * root_lobes))
                pos = vecs[i] + (u * math.cos(a) + v * math.sin(a)) * (r * rf)
                ring.append(bm.verts.new(pos))
            rings.append(ring)

        for i in range(n - 1):
            r0, r1 = rings[i], rings[i + 1]
            for s in range(sides):
                s2 = (s + 1) % sides
                bm.faces.new([r0[s], r0[s2], r1[s2], r1[s]])

        if cap_start and radii[0] > 1e-4:
            bm.faces.new(list(reversed(rings[0])))
        if cap_end and radii[-1] > 1e-4:
            bm.faces.new(rings[-1])

        return self._finish(bm, col, col_hi, col_lo, mat=mat, smooth=smooth, jitter=jitter, ao_z=ao_z, color_fn=color_fn)

    def root_spurs(
        self, count=4, z_top=0.46, r_in=0.18, r_mid=0.50, r_out=0.76,
        rad_top=0.14, rad_mid=0.095, rad_end=0.042, phase=0.35, sides=3,
        col="#66482C", col_hi="#926A44", col_lo="#342212", color_fn=None,
    ):
        """Sculpted gripping buttress root spurs plunging cleanly to -0.22m below y=0."""
        for k in range(count):
            a = phase + k * (2.0 * math.pi / count) + 0.14 * det_hash(k * 1.7, z_top, r_out, 31)
            ca, sa = math.cos(a), math.sin(a)
            spread = 1.0 + 0.12 * det_hash(ca, sa, k, 43)
            self.tube(
                [
                    (ca * r_in, sa * r_in, z_top),
                    (ca * r_mid * spread, sa * r_mid * spread, 0.08),
                    (ca * r_out * spread, sa * r_out * spread, self.anchor_z),
                ],
                [rad_top, rad_mid, rad_end],
                sides=sides, col=col, col_hi=col_hi, col_lo=col_lo,
                cap_start=False, cap_end=False, color_fn=color_fn,
            )

    def leaf_clump(
        self, center, rx, ry, rz, seed=1, col="#3B8C30", col_hi="#78D44E", col_lo="#163E1E",
        disp=0.18, flat_under=0.22, rot=(0.0, 0.0, 0.0), mat="foliage",
    ):
        """Crisp 20-tri faceted organic HDOS foliage cluster (ZERO smooth balloon look!)."""
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1.0)
        rot_m = Euler(rot, "XYZ").to_matrix()
        ctr = Vector(center)
        for v in bm.verts:
            d = v.co.normalized()
            n_val = det_hash(d.x * 3.1, d.y * 3.1, d.z * 3.1, seed)
            p = Vector((
                v.co.x * rx * (1.0 + disp * n_val),
                v.co.y * ry * (1.0 + disp * det_hash(d.y * 3.7, d.z * 2.9, d.x * 3.3, seed + 7)),
                v.co.z * rz * (1.0 + disp * 0.75 * n_val),
            ))
            # Flatten underside gently like real layered foliage boughs!
            if p.z < 0.0 and flat_under > 0.0:
                p.z *= (1.0 - flat_under)
            v.co = (rot_m @ p) + ctr
        return self._finish(bm, col, col_hi, col_lo, mat=mat, smooth=False, jitter=0.055, ao_z=0.28)

    def frond(
        self, pts, widths, arch_v=0.08, col="#409A34", col_hi="#86E25A", col_lo="#1B521A",
        mat="foliage", jitter=0.04,
    ):
        """3D V-folded arched palm/banana/willow frond ribbon (~12-16 tris, lush organic curl!)."""
        bm = bmesh.new()
        n = len(pts)
        vecs = [Vector(p) for p in pts]
        rows = []
        up_ref = Vector((0.0, 0.0, 1.0))

        for i in range(n):
            if i == 0:
                tang = (vecs[1] - vecs[0]).normalized()
            elif i == n - 1:
                tang = (vecs[-1] - vecs[-2]).normalized()
            else:
                tang = (vecs[i + 1] - vecs[i - 1]).normalized()
            side = tang.cross(up_ref)
            if side.length < 1e-4:
                side = Vector((1.0, 0.0, 0.0))
            else:
                side.normalize()
            up = side.cross(tang).normalized()
            w = widths[i]
            if w <= 1e-4:
                rows.append([bm.verts.new(vecs[i])])
            else:
                # 3-vertex V-folded spine + two drooping edges for rich 3D volume!
                vl = bm.verts.new(vecs[i] - side * w - up * (arch_v * w))
                vm = bm.verts.new(vecs[i] + up * (arch_v * 0.55 * w))
                vr = bm.verts.new(vecs[i] + side * w - up * (arch_v * w))
                rows.append([vl, vm, vr])

        for i in range(n - 1):
            a, b = rows[i], rows[i + 1]
            if len(a) == 3 and len(b) == 3:
                bm.faces.new([a[0], a[1], b[1], b[0]])
                bm.faces.new([a[1], a[2], b[2], b[1]])
            elif len(a) == 3 and len(b) == 1:
                bm.faces.new([a[0], a[1], b[0]])
                bm.faces.new([a[1], a[2], b[0]])
            elif len(a) == 1 and len(b) == 3:
                bm.faces.new([a[0], b[1], b[0]])
                bm.faces.new([a[0], b[2], b[1]])

        return self._finish(bm, col, col_hi, col_lo, mat=mat, smooth=False, jitter=jitter, ao_z=0.20)

    def curtain_ribbon(
        self, pts, widths, col="#569C48", col_hi="#92D66A", col_lo="#255A32", mat="foliage",
    ):
        """Gracefully tapering 2-sided curved drooping willow curtain frond (10 tris, crisp front/back normals!)."""
        bm = bmesh.new()
        n = len(pts)
        vecs = [Vector(p) for p in pts]
        front_rows, back_rows = [], []
        # Orient ribbon tangentially around trunk so it reads richly from all 360 deg!
        rad_dir = Vector((vecs[0].x, vecs[0].y, 0.0))
        if rad_dir.length < 1e-4:
            rad_dir = Vector((1.0, 0.0, 0.0))
        else:
            rad_dir.normalize()
        tang_side = Vector((-rad_dir.y, rad_dir.x, 0.0))
        thick = rad_dir * 0.016

        for i in range(n):
            w = widths[i]
            if w <= 1e-4:
                front_rows.append([bm.verts.new(vecs[i] + thick * 0.4)])
                back_rows.append([bm.verts.new(vecs[i] - thick * 0.4)])
            else:
                curve = rad_dir * (0.14 * w)
                front_rows.append([
                    bm.verts.new(vecs[i] - tang_side * w - curve + thick),
                    bm.verts.new(vecs[i] + tang_side * w - curve + thick),
                ])
                back_rows.append([
                    bm.verts.new(vecs[i] - tang_side * w - curve - thick),
                    bm.verts.new(vecs[i] + tang_side * w - curve - thick),
                ])

        for i in range(n - 1):
            af, bf = front_rows[i], front_rows[i + 1]
            ab, bb = back_rows[i], back_rows[i + 1]
            if len(af) == 2 and len(bf) == 2:
                bm.faces.new([af[0], af[1], bf[1], bf[0]])
                bm.faces.new([bb[0], bb[1], ab[1], ab[0]])
            elif len(af) == 2 and len(bf) == 1:
                bm.faces.new([af[0], af[1], bf[0]])
                bm.faces.new([bb[0], ab[1], ab[0]])

        return self._finish(bm, col, col_hi, col_lo, mat=mat, smooth=False, jitter=0.05, ao_z=0.22)

    def spruce_bough_skirt(
        self, z_base, z_top, r_outer, r_inner, branches=6, phase=0.0, seed=1,
        col="#205834", col_hi="#4CA462", col_lo="#0C2A1A", mat="foliage",
    ):
        """Volumetric sculpted 3D pine-bough skirt tier w/ raised spines, drooping bough tips & shaded undersides."""
        bm = bmesh.new()
        top_v = bm.verts.new(Vector((0.0, 0.0, z_top)))
        spine_ring = []
        tip_ring = []
        notch_ring = []
        under_ring = []
        z_spine = z_base + (z_top - z_base) * 0.44
        for k in range(branches):
            a_b = phase + 2.0 * math.pi * k / branches
            a_n = phase + 2.0 * math.pi * (k + 0.5) / branches
            jit_r = 1.0 + 0.13 * det_hash(math.cos(a_b), math.sin(a_b), z_base, seed + k)
            jit_z = 0.08 * det_hash(math.sin(a_b), math.cos(a_b), z_top, seed + k * 3)
            # Mid-bough raised volumetric needle hump (gives thick lush 3D bough depth!)
            spine_ring.append(bm.verts.new(Vector((
                math.cos(a_b) * r_outer * 0.62 * jit_r,
                math.sin(a_b) * r_outer * 0.62 * jit_r,
                z_spine + 0.10 + jit_z * 0.5,
            ))))
            # Heavy drooping snow-shedding spruce bough tip
            tip_ring.append(bm.verts.new(Vector((
                math.cos(a_b) * r_outer * jit_r,
                math.sin(a_b) * r_outer * jit_r,
                z_base - 0.14 + jit_z,
            ))))
            # Indented shaded valley notch between neighboring boughs
            notch_ring.append(bm.verts.new(Vector((
                math.cos(a_n) * r_outer * 0.58,
                math.sin(a_n) * r_outer * 0.58,
                z_base + 0.14,
            ))))
            # Dark shaded underside collar anchoring onto trunk
            under_ring.append(bm.verts.new(Vector((
                math.cos(a_b) * r_inner,
                math.sin(a_b) * r_inner,
                z_base + 0.04,
            ))))

        for k in range(branches):
            k2 = (k + 1) % branches
            # Volumetric beveled upper bough hood (4 crisp sculpted tris per bough!)
            bm.faces.new([top_v, spine_ring[k], notch_ring[k]])
            bm.faces.new([top_v, notch_ring[k], spine_ring[k2]])
            bm.faces.new([spine_ring[k], tip_ring[k], notch_ring[k]])
            bm.faces.new([spine_ring[k2], notch_ring[k], tip_ring[k2]])
            # Shaded bough underside closure
            bm.faces.new([under_ring[k], notch_ring[k], tip_ring[k]])
            bm.faces.new([under_ring[k], tip_ring[k2], notch_ring[k]])

        return self._finish(bm, col, col_hi, col_lo, mat=mat, smooth=False, jitter=0.05, ao_z=0.26)

    def finalize(self):
        # Normalize lowest root vertex to exact self.anchor_z (-0.22m below y=0)!
        all_z = [v.co.z for p in self.parts for v in p.bm.verts]
        if all_z:
            dz = self.anchor_z - min(all_z)
            if abs(dz) > 1e-5:
                shift = Vector((0.0, 0.0, dz))
                for p in self.parts:
                    for v in p.bm.verts:
                        v.co += shift

        all_z = [v.co.z for p in self.parts for v in p.bm.verts]
        min_z, max_z = (min(all_z), max(all_z)) if all_z else (0.0, 1.0)
        span_z = max(0.20, max_z - min_z)

        mat_key_to_idx: dict[str, int] = {}
        ordered_mat_keys: list[str] = []
        for part in self.parts:
            if part.mat_key not in mat_key_to_idx:
                mat_key_to_idx[part.mat_key] = len(ordered_mat_keys)
                ordered_mat_keys.append(part.mat_key)

        merged_bm = bmesh.new()
        meta_layer = merged_bm.faces.layers.int.new("part_meta")
        part_specs_meta = []
        for p_idx, part in enumerate(self.parts):
            vert_map = {v.index: merged_bm.verts.new(v.co) for v in part.bm.verts}
            part.bm.verts.ensure_lookup_table()
            m_idx = mat_key_to_idx[part.mat_key]
            part_specs_meta.append((
                part.col_mid, part.col_hi, part.col_lo,
                part.jitter, part.ao_z, part.color_fn, p_idx,
            ))
            for f in part.bm.faces:
                try:
                    nf = merged_bm.faces.new([vert_map[v.index] for v in f.verts])
                    nf.smooth = part.smooth
                    nf.material_index = m_idx
                    nf[meta_layer] = p_idx
                except ValueError:
                    pass
            part.bm.free()

        bmesh.ops.triangulate(merged_bm, faces=merged_bm.faces[:])
        merged_bm.faces.ensure_lookup_table()
        poly_meta = [f[meta_layer] for f in merged_bm.faces]

        mesh = bpy.data.meshes.new(self.name)
        merged_bm.to_mesh(mesh)
        merged_bm.free()
        mesh.update()

        ca = mesh.color_attributes.new(name="Color", type="BYTE_COLOR", domain="CORNER")
        verts, loops = mesh.vertices, mesh.loops
        for poly_idx, poly in enumerate(mesh.polygons):
            p_idx = poly_meta[poly_idx]
            col_mid, col_hi, col_lo, jitter, ao_z, color_fn, _ = part_specs_meta[p_idx]
            face_n = poly.normal
            f_jit = det_hash(poly.center.x * 4.7, poly.center.y * 4.7, poly.center.z * 4.7, p_idx * 37 + poly_idx) * jitter
            for li in poly.loop_indices:
                v = verts[loops[li].vertex_index]
                n = v.normal if poly.use_smooth else face_n
                ndotl = n.dot(SUN_DIR)
                if color_fn is not None:
                    c = color_fn(v.co, n, ndotl, min_z, span_z, f_jit)
                else:
                    # Warm sun-dappled top-to-deep-shade bottom artistic ramp!
                    if ndotl >= 0.0:
                        c = lerp_rgb(col_mid, col_hi, ndotl * 0.78)
                    else:
                        c = lerp_rgb(col_mid, col_lo, (-ndotl) * 0.88)
                    hz = clamp01((v.co.z - min_z) / span_z)
                    # Extra top sun warmth + grounded root/under-canopy AO
                    ao_mult = (1.0 - ao_z * (1.0 - hz)) + (ao_z * 0.42) * hz + f_jit
                    c = scale_rgb(c, ao_mult)
                ca.data[li].color_srgb = (clamp01(c[0]), clamp01(c[1]), clamp01(c[2]), 1.0)

        for mk in ordered_mat_keys:
            mesh.materials.append(create_hdos_material(mk))

        obj = bpy.data.objects.new(self.name, mesh)
        mod = obj.modifiers.new("HDOS_AutoSmooth", "EDGE_SPLIT")
        mod.use_edge_angle = True
        mod.split_angle = math.radians(42.0)
        return obj


# ===========================================================================
# ALL 12 REDESIGNED HDOS ART-DIRECTOR TREES (STRICT 260..480 TRIS!)
# ===========================================================================

def build_tree_regular():
    """1. Stately English woodland tree w/ gripping buttress roots, 4 forked boughs & 12 sun-dappled faceted foliage clusters."""
    b = TreeBuilder("tree_regular")
    bark, bk_hi, bk_lo = "#6A4B2E", "#986E47", "#342212"
    b.tube(
        [(0.0, 0.0, -0.22), (0.04, -0.03, 0.45), (-0.04, 0.04, 1.25), (0.02, 0.02, 2.05)],
        [0.42, 0.30, 0.24, 0.18], sides=6, twist=0.55, root_flare=0.32, root_lobes=4,
        col=bark, col_hi=bk_hi, col_lo=bk_lo, cap_end=False,
    )
    b.root_spurs(count=4, z_top=0.46, r_in=0.18, r_mid=0.48, r_out=0.72, rad_top=0.14, rad_mid=0.09, rad_end=0.04, phase=0.40, col=bark, col_hi=bk_hi, col_lo=bk_lo)
    boughs = [
        [(0.01, 0.01, 1.72), (0.58, 0.34, 2.48), (0.94, 0.52, 2.94)],
        [(0.00, 0.02, 1.80), (-0.64, 0.24, 2.52), (-1.02, 0.42, 2.90)],
        [(0.02, 0.00, 1.78), (0.28, -0.62, 2.46), (0.48, -0.96, 2.86)],
        [(-0.02, 0.02, 1.92), (-0.28, -0.44, 2.74), (-0.36, -0.58, 3.24)],
    ]
    for pts in boughs:
        b.tube(pts, [0.15, 0.10, 0.055], sides=4, col=bark, col_hi=bk_hi, col_lo=bk_lo, cap_end=False)
    l_a = ("#3B8D30", "#7EE052", "#163F1E")
    l_b = ("#4DA236", "#9AEE64", "#1D4D22")
    l_c = ("#2E792C", "#66C44A", "#12341A")
    clumps = [
        (( 0.98,  0.54, 3.06), 0.80, 0.74, 0.58, 11, l_a),
        ((-1.04,  0.42, 3.02), 0.78, 0.74, 0.56, 12, l_c),
        (( 0.52, -0.98, 2.96), 0.76, 0.70, 0.54, 13, l_a),
        ((-0.58, -0.82, 3.10), 0.74, 0.70, 0.54, 14, l_c),
        (( 0.08,  0.96, 3.16), 0.78, 0.72, 0.56, 15, l_b),
        (( 0.68, -0.22, 3.52), 0.78, 0.72, 0.58, 16, l_b),
        ((-0.62,  0.14, 3.56), 0.80, 0.74, 0.58, 17, l_a),
        (( 0.14,  0.42, 3.68), 0.82, 0.78, 0.62, 18, l_b),
        ((-0.24, -0.34, 3.62), 0.76, 0.72, 0.58, 19, l_a),
        (( 0.10,  0.04, 4.10), 0.80, 0.76, 0.58, 20, l_b),
        ((-0.30,  0.22, 2.68), 0.64, 0.60, 0.44, 21, l_c),
        (( 0.56,  0.66, 3.64), 0.68, 0.64, 0.50, 22, l_b),
    ]
    for ctr, rx, ry, rz, sd, pal in clumps:
        b.leaf_clump(ctr, rx, ry, rz, seed=sd, col=pal[0], col_hi=pal[1], col_lo=pal[2], disp=0.19)
    return b


def build_tree_regular_v2():
    """2. Asymmetric forked twin-trunk woodland tree w/ gripping roots, 5 boughs & 12 warm-olive foliage clusters."""
    b = TreeBuilder("tree_regular_v2")
    bark, bk_hi, bk_lo = "#644428", "#926840", "#322011"
    b.tube(
        [(0.0, 0.0, -0.22), (0.06, -0.04, 0.48), (0.02, 0.02, 1.26)],
        [0.44, 0.32, 0.26], sides=6, twist=0.4, root_flare=0.34, root_lobes=4,
        col=bark, col_hi=bk_hi, col_lo=bk_lo, cap_end=False,
    )
    b.root_spurs(count=4, z_top=0.48, r_in=0.18, r_mid=0.50, r_out=0.76, rad_top=0.14, rad_mid=0.095, rad_end=0.042, phase=0.20, col=bark, col_hi=bk_hi, col_lo=bk_lo)
    b.tube([(0.02, 0.02, 1.18), (0.34, 0.20, 2.24), (0.48, 0.28, 3.22)], [0.21, 0.15, 0.08], sides=5, col=bark, col_hi=bk_hi, col_lo=bk_lo, cap_end=False)
    b.tube([(0.00, 0.00, 1.20), (-0.54, -0.30, 2.02), (-1.02, -0.52, 2.66)], [0.18, 0.13, 0.07], sides=5, col=bark, col_hi=bk_hi, col_lo=bk_lo, cap_end=False)
    b.tube([(0.22, 0.12, 1.98), (1.02, -0.36, 2.74)], [0.12, 0.055], sides=4, col=bark, col_hi=bk_hi, col_lo=bk_lo, cap_end=False)
    b.tube([(0.32, 0.18, 2.38), (-0.28, 0.80, 3.16)], [0.11, 0.055], sides=4, col=bark, col_hi=bk_hi, col_lo=bk_lo, cap_end=False)
    b.tube([(-0.46, -0.24, 1.92), (-0.98, 0.36, 2.62)], [0.10, 0.05], sides=4, col=bark, col_hi=bk_hi, col_lo=bk_lo, cap_end=False)

    l_hi = ("#5CAE32", "#AEF666", "#22521C")
    l_md = ("#41922D", "#86DE50", "#18421B")
    l_sh = ("#307929", "#68C246", "#123418")
    clumps = [
        ((-1.10, -0.56, 2.84), 0.82, 0.76, 0.56, 31, l_md),
        ((-0.98,  0.36, 2.80), 0.74, 0.70, 0.52, 32, l_sh),
        (( 1.08, -0.40, 2.94), 0.80, 0.74, 0.54, 33, l_md),
        (( 0.24, -0.78, 3.12), 0.74, 0.68, 0.52, 34, l_sh),
        ((-0.30,  0.86, 3.32), 0.80, 0.76, 0.58, 35, l_md),
        (( 0.92,  0.54, 3.44), 0.78, 0.74, 0.56, 36, l_hi),
        ((-0.44, -0.18, 3.40), 0.80, 0.74, 0.58, 37, l_md),
        (( 0.36, -0.12, 3.74), 0.84, 0.78, 0.60, 38, l_hi),
        (( 0.60,  0.32, 3.92), 0.84, 0.78, 0.62, 39, l_hi),
        ((-0.08,  0.38, 4.02), 0.78, 0.74, 0.58, 40, l_hi),
        (( 0.34,  0.14, 4.38), 0.76, 0.72, 0.54, 41, l_hi),
        ((-0.68, -0.38, 3.24), 0.68, 0.64, 0.48, 42, l_hi),
    ]
    for ctr, rx, ry, rz, sd, pal in clumps:
        b.leaf_clump(ctr, rx, ry, rz, seed=sd, col=pal[0], col_hi=pal[1], col_lo=pal[2], disp=0.20)
    return b


def build_tree_oak():
    """3. Classic stout OSRS Broad Oak w/ 5 buttress roots, 4 wide limbs & 13 rich lobed oak crown clusters."""
    b = TreeBuilder("tree_oak")
    bark, bk_hi, bk_lo = "#5C3F24", "#88603A", "#2A1B0D"
    b.tube(
        [(0.0, 0.0, -0.22), (0.04, 0.02, 0.52), (-0.03, -0.02, 1.32), (0.0, 0.0, 2.08)],
        [0.60, 0.45, 0.38, 0.32], sides=6, twist=0.5, root_flare=0.34, root_lobes=5,
        col=bark, col_hi=bk_hi, col_lo=bk_lo, cap_end=False,
    )
    b.root_spurs(count=5, z_top=0.56, r_in=0.28, r_mid=0.68, r_out=0.98, rad_top=0.18, rad_mid=0.12, rad_end=0.05, phase=0.22, col=bark, col_hi=bk_hi, col_lo=bk_lo)
    for k in range(4):
        a = k * (math.pi * 0.5) + 0.38
        ca, sa = math.cos(a), math.sin(a)
        b.tube(
            [(ca * 0.22, sa * 0.22, 1.82), (ca * 0.96, sa * 0.96, 2.36), (ca * 1.44, sa * 1.44, 2.86)],
            [0.21, 0.145, 0.08], sides=4, col=bark, col_hi=bk_hi, col_lo=bk_lo, cap_end=False,
        )
    o_a = ("#36822A", "#74CE4E", "#153A16")
    o_b = ("#4A942E", "#8EE25E", "#1E4818")
    o_c = ("#2B6E24", "#5EB644", "#113013")
    clumps = [
        (( 1.36,  0.54, 3.04), 0.98, 0.90, 0.66, 51, o_a),
        ((-0.56,  1.36, 3.08), 0.96, 0.90, 0.66, 52, o_b),
        ((-1.38, -0.48, 3.00), 0.98, 0.92, 0.64, 53, o_c),
        (( 0.52, -1.34, 3.02), 0.94, 0.88, 0.64, 54, o_a),
        (( 1.08, -0.86, 3.24), 0.88, 0.82, 0.62, 55, o_c),
        ((-1.04,  0.86, 3.28), 0.90, 0.84, 0.62, 56, o_a),
        (( 0.84,  0.96, 3.44), 0.90, 0.84, 0.64, 57, o_b),
        ((-0.82, -0.94, 3.36), 0.88, 0.82, 0.62, 58, o_c),
        (( 0.44,  0.22, 3.92), 0.98, 0.92, 0.68, 59, o_b),
        ((-0.48, -0.18, 3.88), 0.96, 0.90, 0.66, 60, o_a),
        (( 0.02, -0.46, 3.84), 0.90, 0.86, 0.64, 61, o_a),
        (( 0.04,  0.14, 4.34), 0.94, 0.90, 0.60, 62, o_b),
        (( 0.02,  0.04, 3.48), 0.92, 0.88, 0.60, 63, o_c),
    ]
    for ctr, rx, ry, rz, sd, pal in clumps:
        b.leaf_clump(ctr, rx, ry, rz, seed=sd, col=pal[0], col_hi=pal[1], col_lo=pal[2], disp=0.19, flat_under=0.28)
    return b


def build_tree_oak_gnarled():
    """4. Massive ancient spreading Gnarled Great Oak w/ 5 heavy buttress claws, 5 crooked limbs & 14 full clusters."""
    b = TreeBuilder("tree_oak_gnarled")
    bark, bk_hi, bk_lo = "#52361E", "#7E5734", "#24160A"
    b.tube(
        [(0.0, 0.0, -0.24), (0.14, -0.06, 0.64), (-0.10, 0.08, 1.56), (0.04, -0.02, 2.38)],
        [0.74, 0.54, 0.46, 0.42], sides=6, twist=0.95, root_flare=0.38, root_lobes=5,
        col=bark, col_hi=bk_hi, col_lo=bk_lo, cap_end=False,
    )
    b.root_spurs(count=5, z_top=0.64, r_in=0.34, r_mid=0.82, r_out=1.22, rad_top=0.22, rad_mid=0.14, rad_end=0.055, phase=0.15, col=bark, col_hi=bk_hi, col_lo=bk_lo)
    for k in range(5):
        a = k * (2.0 * math.pi / 5.0) + 0.28
        ca, sa = math.cos(a), math.sin(a)
        dist = 1.68 + (k % 2) * 0.22
        zh = 2.94 + (k % 3) * 0.20
        b.tube(
            [(ca * 0.30, sa * 0.30, 1.98), (ca * dist * 0.60, sa * dist * 0.60, zh - 0.34), (ca * dist, sa * dist, zh)],
            [0.23, 0.15, 0.08], sides=4, col=bark, col_hi=bk_hi, col_lo=bk_lo, cap_end=False,
        )
    o_a = ("#327828", "#6EC44C", "#133614")
    o_b = ("#4F8E2C", "#94DC5A", "#204615")
    o_c = ("#266624", "#54AE42", "#0F2B12")
    clumps = [
        (( 1.66,  0.48, 3.24), 1.06, 0.98, 0.72, 71, o_b),
        (( 0.16,  1.80, 3.36), 1.04, 0.96, 0.72, 72, o_a),
        ((-1.58,  0.76, 3.44), 1.06, 0.98, 0.74, 73, o_b),
        ((-1.32, -1.28, 3.18), 1.02, 0.94, 0.70, 74, o_c),
        (( 0.88, -1.52, 3.26), 1.04, 0.96, 0.70, 75, o_a),
        (( 1.18,  1.28, 3.64), 0.96, 0.90, 0.68, 76, o_a),
        ((-0.94,  1.42, 3.74), 0.94, 0.88, 0.66, 77, o_c),
        ((-1.56, -0.32, 3.58), 0.94, 0.88, 0.66, 78, o_a),
        ((-0.26, -1.48, 3.54), 0.96, 0.90, 0.66, 79, o_c),
        (( 1.48, -0.58, 3.58), 0.96, 0.90, 0.66, 80, o_b),
        (( 0.62,  0.38, 4.10), 1.08, 1.00, 0.74, 81, o_b),
        ((-0.62, -0.28, 4.06), 1.06, 0.98, 0.72, 82, o_a),
        (( 0.04,  0.04, 3.62), 1.10, 1.04, 0.72, 84, o_c),
        (( 0.08, -0.06, 4.58), 1.04, 0.98, 0.66, 83, o_b),
    ]
    for ctr, rx, ry, rz, sd, pal in clumps:
        b.leaf_clump(ctr, rx, ry, rz, seed=sd, col=pal[0], col_hi=pal[1], col_lo=pal[2], disp=0.20, flat_under=0.28)
    return b


def build_tree_willow():
    """5. Sweeping leaning riverside Weeping Willow w/ riverbank roots, soft layered dome & 16 slender draping curtains."""
    b = TreeBuilder("tree_willow")
    bark, bk_hi, bk_lo = "#62533A", "#8E7B58", "#2E2619"
    b.tube(
        [(0.0, 0.0, -0.22), (0.14, -0.06, 0.56), (0.28, -0.10, 1.44), (0.18, -0.04, 2.28)],
        [0.46, 0.34, 0.27, 0.22], sides=6, twist=0.6, root_flare=0.32, root_lobes=4,
        col=bark, col_hi=bk_hi, col_lo=bk_lo, cap_end=False,
    )
    b.root_spurs(count=4, z_top=0.46, r_in=0.20, r_mid=0.56, r_out=0.86, rad_top=0.14, rad_mid=0.095, rad_end=0.042, phase=0.50, col=bark, col_hi=bk_hi, col_lo=bk_lo)
    for k in range(4):
        a = k * (math.pi * 0.5) + 0.45
        ca, sa = math.cos(a), math.sin(a)
        b.tube(
            [(0.18, -0.04, 2.12), (0.18 + ca * 0.74, -0.04 + sa * 0.74, 2.88), (0.18 + ca * 1.26, -0.04 + sa * 1.26, 2.74)],
            [0.14, 0.095, 0.05], sides=4, col=bark, col_hi=bk_hi, col_lo=bk_lo, cap_end=False,
        )
    w_top = ("#5EA44B", "#9EE676", "#265830")
    w_mid = ("#4B8E42", "#84CE64", "#1E482A")
    dome = [
        (( 0.18, -0.04, 3.68), 1.20, 1.14, 0.84, 91, w_top),
        (( 0.98,  0.42, 3.22), 0.88, 0.82, 0.68, 92, w_mid),
        ((-0.66,  0.58, 3.24), 0.90, 0.84, 0.68, 93, w_mid),
        ((-0.58, -0.80, 3.18), 0.86, 0.80, 0.66, 94, w_mid),
        (( 0.96, -0.66, 3.20), 0.88, 0.82, 0.66, 95, w_top),
        (( 0.16,  0.84, 3.36), 0.84, 0.78, 0.64, 97, w_mid),
        (( 0.16,  0.04, 4.18), 0.92, 0.86, 0.66, 96, w_top),
    ]
    for ctr, rx, ry, rz, sd, pal in dome:
        b.leaf_clump(ctr, rx, ry, rz, seed=sd, col=pal[0], col_hi=pal[1], col_lo=pal[2], disp=0.16, flat_under=0.12)
    # 16 gracefully draping, organically swayed riverside willow curtains (16 * 10 = 160 tris)!
    for k in range(16):
        a = k * (2.0 * math.pi / 16.0) + 0.10
        ca, sa = math.cos(a), math.sin(a)
        tx, ty = -sa, ca
        sway = (0.09 if k % 2 == 0 else -0.07) * (1.0 + 0.25 * (k % 3))
        r0 = 1.06 + (k % 3) * 0.14
        r1 = r0 + 0.24
        r2 = r1 + 0.06
        z_top = 3.28 - (k % 3) * 0.12
        z_bot = 0.76 + (k % 4) * 0.24
        cx, cy = 0.18, -0.04
        pts = [
            (cx + ca * r0,                       cy + sa * r0,                       z_top),
            (cx + ca * r1 + tx * sway * 0.3,     cy + sa * r1 + ty * sway * 0.3,     z_top * 0.64 + z_bot * 0.36),
            (cx + ca * r2 + tx * sway * 0.7,     cy + sa * r2 + ty * sway * 0.7,     z_top * 0.28 + z_bot * 0.72),
            (cx + ca * (r2 - 0.12) + tx * sway,  cy + sa * (r2 - 0.12) + ty * sway,  z_bot),
        ]
        c_hi = "#9CE672" if k % 2 == 0 else "#86CE64"
        c_md = "#529B46" if k % 2 == 0 else "#42883C"
        b.curtain_ribbon(pts, [0.27, 0.23, 0.14, 0.0], col=c_md, col_hi=c_hi, col_lo="#1F4B2C")
    return b


def build_tree_yew():
    """6. Ancient majestic OSRS Yew w/ thick dark-redwood buttressed trunk, 5 boughs & 14 deep-emerald tiered clusters."""
    b = TreeBuilder("tree_yew")
    bark, bk_hi, bk_lo = "#4C291D", "#7C4632", "#200F09"
    b.tube(
        [(0.0, 0.0, -0.24), (0.04, -0.03, 0.68), (-0.04, 0.03, 1.66), (0.0, 0.0, 2.66)],
        [0.68, 0.52, 0.44, 0.34], sides=6, twist=0.8, root_flare=0.36, root_lobes=5,
        col=bark, col_hi=bk_hi, col_lo=bk_lo, cap_end=False,
    )
    b.root_spurs(count=5, z_top=0.66, r_in=0.32, r_mid=0.78, r_out=1.14, rad_top=0.20, rad_mid=0.13, rad_end=0.055, phase=0.30, col=bark, col_hi=bk_hi, col_lo=bk_lo)
    for k in range(5):
        a = k * (2.0 * math.pi / 5.0) + 0.2
        ca, sa = math.cos(a), math.sin(a)
        b.tube(
            [(ca * 0.26, sa * 0.26, 2.02), (ca * 1.10, sa * 1.10, 2.74), (ca * 1.56, sa * 1.56, 3.24)],
            [0.20, 0.14, 0.075], sides=4, col=bark, col_hi=bk_hi, col_lo=bk_lo, cap_end=False,
        )
    y_a = ("#1C5B32", "#449654", "#0A2816")
    y_b = ("#256A3A", "#56AC62", "#0E321C")
    y_c = ("#164B2A", "#368046", "#081F12")
    clumps = [
        (( 1.52,  0.34, 3.24), 1.04, 0.96, 0.68, 101, y_c),
        (( 0.24,  1.54, 3.30), 1.02, 0.94, 0.68, 102, y_a),
        ((-1.44,  0.62, 3.26), 1.04, 0.96, 0.68, 103, y_c),
        ((-1.18, -1.12, 3.20), 1.00, 0.92, 0.66, 104, y_a),
        (( 0.90, -1.30, 3.22), 1.02, 0.94, 0.66, 105, y_c),
        (( 0.96,  0.84, 4.06), 0.94, 0.88, 0.66, 106, y_b),
        ((-0.88,  0.94, 4.10), 0.94, 0.88, 0.66, 107, y_a),
        ((-0.96, -0.68, 4.04), 0.92, 0.86, 0.64, 108, y_a),
        (( 0.84, -0.78, 4.08), 0.92, 0.86, 0.64, 109, y_b),
        (( 0.02,  0.04, 4.18), 1.08, 1.02, 0.72, 110, y_a),
        (( 0.44, -0.20, 4.78), 0.84, 0.80, 0.60, 111, y_b),
        ((-0.42,  0.24, 4.82), 0.84, 0.80, 0.60, 112, y_b),
        (( 0.06, -0.52, 4.70), 0.78, 0.74, 0.56, 114, y_a),
        (( 0.00,  0.00, 5.24), 0.80, 0.76, 0.58, 113, y_b),
    ]
    for ctr, rx, ry, rz, sd, pal in clumps:
        b.leaf_clump(ctr, rx, ry, rz, seed=sd, col=pal[0], col_hi=pal[1], col_lo=pal[2], disp=0.19, flat_under=0.26)
    return b


def build_tree_evergreen():
    """7. Sculpted northern HDOS Spruce/Pine Conifer w/ 6 volumetric bough skirts & buttressed trunk (ZERO plain cone!)."""
    b = TreeBuilder("tree_evergreen")
    bark, bk_hi, bk_lo = "#5A3A22", "#845836", "#2A190D"
    b.tube(
        [(0.0, 0.0, -0.22), (0.02, -0.02, 0.52), (0.0, 0.0, 1.48), (0.0, 0.0, 3.80)],
        [0.40, 0.28, 0.22, 0.08], sides=6, twist=0.3, root_flare=0.32, root_lobes=4,
        col=bark, col_hi=bk_hi, col_lo=bk_lo, cap_end=False,
    )
    b.root_spurs(count=4, z_top=0.42, r_in=0.18, r_mid=0.48, r_out=0.74, rad_top=0.13, rad_mid=0.085, rad_end=0.038, phase=0.55, col=bark, col_hi=bk_hi, col_lo=bk_lo)
    # 3 visible gnarled lower woody pine branch stubs emerging beneath the lowest bough skirt
    for k in range(3):
        a = k * (2.0 * math.pi / 3.0) + 0.5
        b.tube([(0.0, 0.0, 1.06), (math.cos(a) * 0.72, math.sin(a) * 0.72, 0.88)], [0.08, 0.035], sides=4, col=bark, col_hi=bk_hi, col_lo=bk_lo, cap_end=False)
    # 6 lush broad staggered volumetric sculpted 3D pine-bough skirt tiers (clean natural spruce spire!)
    sp1 = ("#1E5B36", "#4EAE68", "#0B2918")
    sp2 = ("#256B3E", "#5EC274", "#0E321D")
    sp3 = ("#2D7C48", "#72DA86", "#123C22")
    tiers = [
        (0.92, 2.26, 1.74, 0.24, 8, 0.10, 121, sp1),
        (1.62, 2.96, 1.52, 0.20, 8, 0.50, 122, sp2),
        (2.32, 3.64, 1.28, 0.17, 7, 0.22, 123, sp1),
        (3.00, 4.26, 1.04, 0.14, 7, 0.70, 124, sp2),
        (3.66, 4.84, 0.78, 0.10, 6, 0.34, 125, sp1),
        (4.28, 5.44, 0.48, 0.04, 5, 0.84, 126, sp3),
    ]
    for zb, zt, ro, ri, br, ph, sd, pal in tiers:
        b.spruce_bough_skirt(zb, zt, ro, ri, branches=br, phase=ph, seed=sd, col=pal[0], col_hi=pal[1], col_lo=pal[2])
    return b


def build_tree_birch():
    """8. Crisp peeling white-and-charcoal Silver Birch w/ bold charcoal bands, 4 white boughs & 12 golden-lime clusters."""
    b = TreeBuilder("tree_birch")
    white_m, white_h, white_l = hex_rgb("#ECEAE2"), hex_rgb("#FFFFFF"), hex_rgb("#A4A096")
    charc_m, charc_l = hex_rgb("#1E1D1E"), hex_rgb("#0E0D0E")

    def birch_bark_color(co, n, ndotl, min_z, span_z, f_jit):
        base = lerp_rgb(white_m, white_h, ndotl * 0.78) if ndotl >= 0.0 else lerp_rgb(white_m, white_l, (-ndotl) * 0.74)
        # Grounded dark charcoal flared root collar!
        if co.z < 0.18:
            return lerp_rgb(charc_m, base, clamp01((co.z + 0.04) / 0.22))
        # Crisp narrow horizontal charcoal peeling-bark streaks along the snow-white trunk!
        for z_band, half_w in ((0.64, 0.065), (1.28, 0.065), (1.92, 0.065), (2.52, 0.06)):
            if abs(co.z - z_band) < half_w:
                return lerp_rgb(charc_m, charc_l, 0.35)
        return scale_rgb(base, 1.0 + f_jit)

    # 10-ring gracefully S-curved peeling silver birch trunk anchored -0.22m -> 3.36m
    trunk_pts = [
        ( 0.00,  0.00, -0.22),
        ( 0.05, -0.02,  0.22),
        ( 0.09, -0.04,  0.64),
        ( 0.04,  0.01,  0.96),
        (-0.04,  0.05,  1.28),
        (-0.06,  0.06,  1.60),
        (-0.01,  0.04,  1.92),
        ( 0.03,  0.02,  2.22),
        ( 0.05,  0.01,  2.52),
        ( 0.08, -0.02,  3.34),
    ]
    trunk_rads = [0.32, 0.25, 0.21, 0.19, 0.175, 0.16, 0.145, 0.13, 0.115, 0.075]
    b.tube(
        trunk_pts, trunk_rads, sides=5, twist=0.30, root_flare=0.32, root_lobes=4,
        col="#ECEAE2", color_fn=birch_bark_color, cap_end=False,
    )
    b.root_spurs(count=4, z_top=0.34, r_in=0.14, r_mid=0.40, r_out=0.62, rad_top=0.11, rad_mid=0.075, rad_end=0.035, phase=0.42, col="#1E1D1E", color_fn=birch_bark_color)
    branches = [
        [(-0.02, 0.04, 1.98), (-0.64, 0.36, 2.86), (-0.98, 0.56, 3.40)],
        [(0.03, 0.02, 2.24), (0.68, -0.28, 3.06), (1.02, -0.44, 3.56)],
        [(0.05, 0.01, 2.52), (0.28, 0.68, 3.44)],
        [(0.00, 0.04, 2.18), (-0.34, -0.64, 3.06)],
    ]
    for pts in branches:
        b.tube(pts, [0.09, 0.058, 0.038][:len(pts)], sides=4, col="#ECEAE2", color_fn=birch_bark_color, cap_end=False)
    b_hi = ("#9CD434", "#E6FF72", "#4A7A18")
    b_md = ("#78C036", "#C2F666", "#346818")
    b_sh = ("#60A834", "#9EE45C", "#265418")
    clumps = [
        ((-1.02,  0.58, 3.52), 0.72, 0.68, 0.56, 131, b_md),
        (( 1.06, -0.44, 3.66), 0.74, 0.68, 0.56, 132, b_hi),
        (( 0.32,  0.76, 3.62), 0.70, 0.66, 0.54, 133, b_md),
        ((-0.38, -0.72, 3.22), 0.68, 0.64, 0.52, 134, b_sh),
        (( 0.78,  0.46, 3.82), 0.70, 0.66, 0.54, 135, b_hi),
        ((-0.78, -0.28, 3.58), 0.68, 0.64, 0.54, 136, b_sh),
        (( 0.24, -0.58, 3.86), 0.70, 0.66, 0.54, 137, b_md),
        ((-0.26,  0.34, 4.02), 0.74, 0.70, 0.58, 138, b_hi),
        (( 0.44,  0.06, 4.18), 0.72, 0.68, 0.56, 139, b_hi),
        ((-0.18, -0.18, 4.38), 0.70, 0.66, 0.54, 140, b_hi),
        (( 0.14,  0.20, 4.68), 0.66, 0.62, 0.50, 141, b_hi),
        (( 0.04, -0.02, 4.96), 0.54, 0.50, 0.42, 142, b_hi),
    ]
    for ctr, rx, ry, rz, sd, pal in clumps:
        b.leaf_clump(ctr, rx, ry, rz, seed=sd, col=pal[0], col_hi=pal[1], col_lo=pal[2], disp=0.20)
    return b


def build_tree_palm():
    """9. Curved 3D-ringed coastal Coconut Palm w/ 4 coastal roots, 3 chunky coconuts & 12 sweeping tropical fronds."""
    b = TreeBuilder("tree_palm")
    bark_m, bark_h, bark_l = hex_rgb("#966A3E"), hex_rgb("#C69660"), hex_rgb("#482E18")
    ring_l = hex_rgb("#4D3118")

    def palm_ring_color(co, n, ndotl, min_z, span_z, f_jit):
        base = lerp_rgb(bark_m, bark_h, ndotl * 0.72) if ndotl >= 0.0 else lerp_rgb(bark_m, bark_l, (-ndotl) * 0.80)
        # Bold alternating horizontal palm trunk rings synced to the 11-ring geometry!
        band = int(math.floor((co.z + 0.25) / 0.42)) % 2
        if band == 1:
            base = lerp_rgb(base, ring_l, 0.48)
        hz = clamp01((co.z - min_z) / span_z)
        return scale_rgb(base, (0.86 + 0.22 * hz) + f_jit)

    # 11-ring curved coastal palm trunk w/ authentic stepped horizontal 3D rings!
    trunk_pts = []
    trunk_rads = []
    for i in range(11):
        t = i / 10.0
        z = -0.22 + t * 4.54
        x = 0.62 * math.sin(t * math.pi * 0.68)
        y = -0.18 * math.sin(t * math.pi * 0.65)
        r_base = 0.36 * (1.0 - t) + 0.165 * t
        # Alternate slightly stepped ring ridges so silhouette shows real palm trunk segments!
        r_step = r_base * (1.07 if i % 2 == 0 else 0.93)
        if i == 0:
            r_step = 0.38
        trunk_pts.append((x, y, z))
        trunk_rads.append(r_step)
    b.tube(
        trunk_pts, trunk_rads, sides=6,
        root_flare=0.30, root_lobes=4, col="#966A3E", color_fn=palm_ring_color, cap_end=True,
    )
    b.root_spurs(count=4, z_top=0.36, r_in=0.18, r_mid=0.46, r_out=0.68, rad_top=0.12, rad_mid=0.08, rad_end=0.036, phase=0.35, col="#966A3E", color_fn=palm_ring_color)
    cx, cy, cz = trunk_pts[-1]
    # 3 chunky sculpted dark-brown coconuts clustered visibly beneath the palm crown from every angle!
    for k in range(3):
        a = k * (2.0 * math.pi / 3.0) + 0.15
        b.leaf_clump(
            (cx + math.cos(a) * 0.31, cy + math.sin(a) * 0.31, cz - 0.26),
            0.20, 0.20, 0.23, seed=150 + k, col="#5C341A", col_hi="#965E34", col_lo="#281408",
            disp=0.05, flat_under=0.0, mat="wood",
        )
    # 8 long gracefully drooping outer coastal palm fronds!
    for k in range(8):
        a = k * (2.0 * math.pi / 8.0) + 0.18
        ca, sa = math.cos(a), math.sin(a)
        reach = 2.18 if k % 2 == 0 else 1.88
        lift = 0.78 if k % 2 == 0 else 1.02
        drop = -0.68 if k % 2 == 0 else -0.22
        pts = [
            (cx + ca * 0.08, cy + sa * 0.08, cz),
            (cx + ca * (reach * 0.32), cy + sa * (reach * 0.32), cz + lift * 0.88),
            (cx + ca * (reach * 0.64), cy + sa * (reach * 0.64), cz + lift * 0.55),
            (cx + ca * (reach * 0.88), cy + sa * (reach * 0.88), cz + drop * 0.45),
            (cx + ca * reach,          cy + sa * reach,          cz + drop),
        ]
        c_m = "#3C9832" if k % 2 == 0 else "#4EAD3A"
        b.frond(pts, [0.15, 0.42, 0.38, 0.22, 0.0], arch_v=0.44, col=c_m, col_hi="#8EEB60", col_lo="#195218")
    # 4 sunlit upright inner crown shoots completing the tropical palm crown!
    for k in range(4):
        a = k * (math.pi * 0.5) + 0.55
        ca, sa = math.cos(a), math.sin(a)
        pts = [
            (cx, cy, cz + 0.05),
            (cx + ca * 0.52, cy + sa * 0.52, cz + 0.82),
            (cx + ca * 1.04, cy + sa * 1.04, cz + 0.96),
            (cx + ca * 1.32, cy + sa * 1.32, cz + 0.66),
        ]
        b.frond(pts, [0.13, 0.30, 0.24, 0.0], arch_v=0.40, col="#5AB83E", col_hi="#A2F470", col_lo="#24641E")
    return b


def build_tree_banana():
    """10. Lush Karamja Banana Tree w/ ringed pseudostem, flared roots, 2 golden banana hands + flower buds & 11 broad fronds."""
    b = TreeBuilder("tree_banana")
    stem_m, stem_h, stem_l = hex_rgb("#6E6234"), hex_rgb("#A09054"), hex_rgb("#362F16")
    band_l = hex_rgb("#48401E")

    def banana_stem_color(co, n, ndotl, min_z, span_z, f_jit):
        base = lerp_rgb(stem_m, stem_h, ndotl * 0.72) if ndotl >= 0.0 else lerp_rgb(stem_m, stem_l, (-ndotl) * 0.80)
        if int(math.floor((co.z + 0.22) / 0.40)) % 2 == 1:
            base = lerp_rgb(base, band_l, 0.36)
        hz = clamp01((co.z - min_z) / span_z)
        return scale_rgb(base, (0.85 + 0.22 * hz) + f_jit)

    # 7-ring slightly curved tropical banana pseudostem anchored -0.22m -> 2.34m
    stem_pts = [
        (0.00,  0.00, -0.22), (0.03, -0.01, 0.22), (0.06, -0.02, 0.66),
        (0.09, -0.03,  1.10), (0.12, -0.04, 1.54), (0.13, -0.04, 1.96), (0.14, -0.04, 2.34),
    ]
    stem_rads = [0.38, 0.30, 0.27, 0.24, 0.22, 0.20, 0.185]
    b.tube(
        stem_pts, stem_rads, sides=6, twist=0.25, root_flare=0.30, root_lobes=4,
        col=stem_m, color_fn=banana_stem_color, cap_end=True,
    )
    b.root_spurs(count=4, z_top=0.34, r_in=0.18, r_mid=0.44, r_out=0.66, rad_top=0.12, rad_mid=0.08, rad_end=0.036, phase=0.28, col=stem_m, color_fn=banana_stem_color)
    cx, cy, cz = 0.14, -0.04, 2.32
    # 2 prominent golden Karamja banana bunches + dark crimson-purple hanging banana blossom buds!
    for a_ban in (0.72, 3.86):
        ca, sa = math.cos(a_ban), math.sin(a_ban)
        bx, by = cx + ca * 0.38, cy + sa * 0.38
        # Stalk + hanging crimson banana flower bud underneath
        b.tube(
            [(cx + ca * 0.14, cy + sa * 0.14, cz - 0.04), (bx, by, cz - 0.34), (bx + ca * 0.05, by + sa * 0.05, cz - 0.82)],
            [0.055, 0.042, 0.028], sides=4, col="#524822", col_hi="#786A34", col_lo="#28220E", mat="wood", cap_end=False,
        )
        b.tube(
            [(bx + ca * 0.05, by + sa * 0.05, cz - 0.74), (bx + ca * 0.06, by + sa * 0.06, cz - 0.88), (bx + ca * 0.05, by + sa * 0.05, cz - 1.00)],
            [0.032, 0.075, 0.015], sides=4, col="#7A2238", col_hi="#B43C58", col_lo="#3A0D18", mat="wood", cap_end=True,
        )
        # 3 plump curved golden-yellow bananas per hanging hand!
        for j in (-1, 0, 1):
            ang_f = a_ban + j * 0.36
            fx, fy = bx + math.cos(ang_f) * 0.11, by + math.sin(ang_f) * 0.11
            b.tube(
                [
                    (fx, fy, cz - 0.24),
                    (fx + math.cos(ang_f) * 0.16, fy + math.sin(ang_f) * 0.16, cz - 0.50),
                    (fx + math.cos(ang_f) * 0.06, fy + math.sin(ang_f) * 0.06, cz - 0.74),
                ],
                [0.072, 0.084, 0.034], sides=4, col="#F5CE24", col_hi="#FFF886", col_lo="#A47A0A", mat="wood",
            )
    # 8 sweeping 5-pt broad tropical banana paddle fronds!
    for k in range(8):
        a = k * (2.0 * math.pi / 8.0) + 0.18
        ca, sa = math.cos(a), math.sin(a)
        reach = 1.66 if k % 2 == 0 else 1.44
        lift = 0.68 if k % 2 == 0 else 0.90
        drop = -0.46 if k % 2 == 0 else -0.04
        pts = [
            (cx + ca * 0.08, cy + sa * 0.08, cz),
            (cx + ca * (reach * 0.30), cy + sa * (reach * 0.30), cz + lift * 0.88),
            (cx + ca * (reach * 0.62), cy + sa * (reach * 0.62), cz + lift * 0.52),
            (cx + ca * (reach * 0.86), cy + sa * (reach * 0.86), cz + drop * 0.42),
            (cx + ca * reach,          cy + sa * reach,          cz + drop),
        ]
        c_m = "#389C30" if k % 2 == 0 else "#4DB43A"
        b.frond(pts, [0.16, 0.48, 0.46, 0.28, 0.0], arch_v=0.34, col=c_m, col_hi="#8EF064", col_lo="#185216")
    # 3 upright lush unfurling central heart leaves crowning the banana apex!
    for k in range(3):
        a = k * (2.0 * math.pi / 3.0) + 0.5
        ca, sa = math.cos(a), math.sin(a)
        pts = [
            (cx, cy, cz + 0.04),
            (cx + ca * 0.34, cy + sa * 0.34, cz + 0.78),
            (cx + ca * 0.72, cy + sa * 0.72, cz + 1.08),
            (cx + ca * 0.94, cy + sa * 0.94, cz + 0.90),
        ]
        b.frond(pts, [0.14, 0.34, 0.28, 0.0], arch_v=0.30, col="#5EC442", col_hi="#A8F872", col_lo="#24661C")
    return b


def build_tree_dead():
    """11. Iconic Draynor/Wilderness crooked gnarly Dead Tree w/ 5 gnarled root claws & 16 skeletal branches/twigs."""
    b = TreeBuilder("tree_dead")
    bark, bk_hi, bk_lo = "#5C4E41", "#8E7E6C", "#241E18"
    # Hunched crooked 5-ring buttressed dead trunk anchored -0.22m -> 2.18m
    b.tube(
        [(0.0, 0.0, -0.22), (0.14, -0.08, 0.42), (-0.08, 0.06, 1.02), (-0.14, 0.09, 1.62), (0.04, 0.04, 2.14)],
        [0.44, 0.31, 0.26, 0.21, 0.15], sides=6, twist=1.10, root_flare=0.38, root_lobes=5,
        col=bark, col_hi=bk_hi, col_lo=bk_lo, cap_end=False,
    )
    # 5 dramatic gnarled clutching root claws gripping outward into the soil!
    b.root_spurs(count=5, z_top=0.52, r_in=0.20, r_mid=0.62, r_out=0.96, rad_top=0.15, rad_mid=0.095, rad_end=0.036, phase=0.25, col=bark, col_hi=bk_hi, col_lo=bk_lo)
    # 6 jagged main skeletal boughs + 10 sharp secondary clawing dead twigs!
    limbs = [
        ([(0.02, 0.04, 1.98), (0.58, 0.30, 2.70), (0.94, 0.48, 3.48), (1.16, 0.38, 3.92)], [0.14, 0.10, 0.06, 0.016]),
        ([(0.00, 0.04, 2.02), (-0.56, 0.24, 2.62), (-1.04, 0.50, 3.30), (-1.28, 0.44, 3.74)], [0.135, 0.09, 0.055, 0.016]),
        ([(-0.10, 0.07, 1.54), (0.52, -0.60, 2.18), (0.94, -0.88, 2.78)], [0.115, 0.072, 0.018]),
        ([(-0.12, 0.08, 1.64), (-0.46, -0.58, 2.30), (-0.70, -0.96, 2.98)], [0.105, 0.068, 0.016]),
        ([(0.04, 0.04, 2.06), (-0.08, 0.52, 3.04), (0.16, 0.74, 3.82)], [0.10, 0.062, 0.016]),
        ([(-0.08, 0.06, 1.18), (-0.64, -0.06, 1.68), (-1.04, -0.24, 2.16)], [0.095, 0.055, 0.015]),
        # Secondary clawing twigs forking dramatically off primary limbs!
        ([(0.58, 0.30, 2.70), (1.06, -0.08, 3.16)], [0.068, 0.014]),
        ([(0.94, 0.48, 3.48), (0.68, 0.94, 3.94)], [0.048, 0.012]),
        ([(0.94, 0.48, 3.48), (1.36, 0.72, 3.72)], [0.042, 0.012]),
        ([(-0.56, 0.24, 2.62), (-0.48, 0.82, 3.34)], [0.062, 0.014]),
        ([(-1.04, 0.50, 3.30), (-1.42, 0.12, 3.54)], [0.048, 0.012]),
        ([(-1.04, 0.50, 3.30), (-0.94, 0.88, 3.78)], [0.042, 0.012]),
        ([(0.52, -0.60, 2.18), (0.24, -1.04, 2.72)], [0.058, 0.012]),
        ([(0.52, -0.60, 2.18), (0.98, -0.44, 2.52)], [0.050, 0.012]),
        ([(-0.46, -0.58, 2.30), (-0.98, -0.46, 2.68)], [0.052, 0.012]),
        ([(-0.08, 0.52, 3.04), (-0.44, 0.74, 3.56)], [0.046, 0.012]),
    ]
    for pts, rads in limbs:
        b.tube(pts, rads, sides=4, col=bark, col_hi=bk_hi, col_lo=bk_lo, cap_end=True)
    return b


def build_tree_stump():
    """12. Richly sculpted Chopped Tree Stump w/ flared root claws, concentric heartwood rings, axe splinters & shelf fungi."""
    b = TreeBuilder("tree_stump")
    bark_m, bark_h, bark_l = hex_rgb("#68482B"), hex_rgb("#966D46"), hex_rgb("#322011")
    wood_hi, wood_lo = hex_rgb("#EDD092"), hex_rgb("#926A38")

    def stump_bark_color(co, n, ndotl, min_z, span_z, f_jit):
        base = lerp_rgb(bark_m, bark_h, ndotl * 0.72) if ndotl >= 0.0 else lerp_rgb(bark_m, bark_l, (-ndotl) * 0.82)
        hz = clamp01((co.z - min_z) / span_z)
        return scale_rgb(base, (0.78 + 0.30 * hz) + f_jit)

    def growth_ring_color(co, n, ndotl, min_z, span_z, f_jit):
        r = math.hypot(co.x, co.y)
        ring = 0.5 + 0.5 * math.cos(r * 42.0)
        c = lerp_rgb(wood_lo, wood_hi, 0.24 + 0.76 * ring)
        # Subtle dark radial heartwood check crack
        if r > 0.05 and abs(math.atan2(co.y, co.x) + 0.9) < 0.16:
            c = scale_rgb(c, 0.66)
        if r > 0.35:
            c = lerp_rgb(c, bark_m, clamp01((r - 0.35) / 0.11))
        return scale_rgb(c, 0.94 + 0.10 * max(0.0, ndotl) + f_jit)

    # Heavy 12-sided buttressed flared stump base anchored -0.22m -> 0.48m
    b.tube(
        [(0.0, 0.0, -0.22), (0.0, 0.0, 0.04), (0.0, 0.0, 0.28), (0.0, 0.0, 0.48)],
        [0.64, 0.48, 0.41, 0.43], sides=12, twist=0.18, root_flare=0.40, root_lobes=5,
        col=bark_m, color_fn=stump_bark_color, cap_end=False,
    )
    # 5 heavy protruding sculpted root spurs gripping outward across ground slopes!
    for k in range(5):
        a = k * (2.0 * math.pi / 5.0) + 0.25
        ca, sa = math.cos(a), math.sin(a)
        b.tube(
            [(ca * 0.30, sa * 0.30, 0.27), (ca * 0.66, sa * 0.66, 0.05), (ca * 0.90, sa * 0.90, -0.22)],
            [0.145, 0.105, 0.045], sides=5, col=bark_m, color_fn=stump_bark_color, cap_end=False,
        )
    # Multi-ring 12-sided concentric growth-ring chopped top face (5 crisp concentric rings!)
    bm_top = bmesh.new()
    ctr_v = bm_top.verts.new(Vector((0.0, 0.0, 0.515)))
    ring_radii = [0.09, 0.17, 0.25, 0.34, 0.42]
    rings = []
    for ri, rad in enumerate(ring_radii):
        ring = []
        z_r = 0.51 - ri * 0.007
        for s in range(12):
            a = 2.0 * math.pi * s / 12.0 + 0.18
            # Authentic sloped axe-chop bevel wedge dip on one side!
            chop = -0.055 if (math.cos(a) > 0.52 and ri >= 2) else 0.0
            ring.append(bm_top.verts.new(Vector((math.cos(a) * rad, math.sin(a) * rad, z_r + chop))))
        rings.append(ring)
    for s in range(12):
        s2 = (s + 1) % 12
        bm_top.faces.new([ctr_v, rings[0][s], rings[0][s2]])
    for ri in range(len(rings) - 1):
        r0, r1 = rings[ri], rings[ri + 1]
        for s in range(12):
            s2 = (s + 1) % 12
            bm_top.faces.new([r0[s], r1[s], r1[s2], r0[s2]])
    b._finish(bm_top, wood_hi, mat="wood", smooth=False, jitter=0.025, color_fn=growth_ring_color)
    # 2 fallen axe-chopped wood chips resting naturally on the grass beside the roots + 2 woodland bracket shelf fungi!
    b.leaf_clump((0.52, -0.46, 0.03), 0.16, 0.08, 0.032, seed=173, rot=(0.0, 0.0, 0.42), col="#D8B67A", col_hi="#F4DBA4", col_lo="#7C5A2C", disp=0.08, flat_under=0.5, mat="wood")
    b.leaf_clump((0.68, -0.28, 0.025), 0.13, 0.065, 0.026, seed=174, rot=(0.0, 0.0, -0.35), col="#CBA668", col_hi="#EACE92", col_lo="#705024", disp=0.08, flat_under=0.5, mat="wood")
    b.leaf_clump((-0.44, 0.16, 0.28), 0.16, 0.14, 0.048, seed=171, col="#C98F3A", col_hi="#F4CB72", col_lo="#6E4418", disp=0.10, flat_under=0.4, mat="wood")
    b.leaf_clump((-0.40, 0.26, 0.20), 0.12, 0.11, 0.038, seed=172, col="#B87E32", col_hi="#E6B862", col_lo="#5C3814", disp=0.10, flat_under=0.4, mat="wood")
    return b


TREE_REGISTRY = [
    ("tree_regular",     build_tree_regular),
    ("tree_regular_v2",  build_tree_regular_v2),
    ("tree_oak",         build_tree_oak),
    ("tree_oak_gnarled", build_tree_oak_gnarled),
    ("tree_willow",      build_tree_willow),
    ("tree_yew",         build_tree_yew),
    ("tree_evergreen",   build_tree_evergreen),
    ("tree_birch",       build_tree_birch),
    ("tree_palm",        build_tree_palm),
    ("tree_banana",      build_tree_banana),
    ("tree_dead",        build_tree_dead),
    ("tree_stump",       build_tree_stump),
]


def inspect_glb(path: str):
    with open(path, "rb") as f:
        magic, version, _ = struct.unpack("<4sII", f.read(12))
        assert magic == b"glTF" and version == 2, f"Invalid GLB header in {path}"
        chunk_len, chunk_type = struct.unpack("<I4s", f.read(8))
        assert chunk_type == b"JSON"
        gltf = json.loads(f.read(chunk_len).decode("utf-8"))

    prims = gltf["meshes"][0]["primitives"]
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

    bmin = [round(v, 4) for v in bmin]
    bmax = [round(v, 4) for v in bmax]
    issues = []
    if not (1 <= len(prims) <= 2):
        issues.append(f"prims={len(prims)} (must be 1..2)")
    if not (-0.28 <= bmin[1] <= -0.18):
        issues.append(f"minY={bmin[1]} (must be -0.28..-0.18)")
    if not (260 <= tris <= 480):
        issues.append(f"tris={tris} (must be 260..480)")
    return {
        "boundsMin": bmin,
        "boundsMax": bmax,
        "size": [round(bmax[i] - bmin[i], 3) for i in range(3)],
        "triangles": tris,
        "vertices": verts,
        "primitives": len(prims),
        "materials": [m.get("name", "?") for m in gltf.get("materials", [])],
        "bytes": os.path.getsize(path),
        "issues": issues,
    }


def main():
    only_set = None
    for arg in sys.argv:
        if arg.startswith("--only="):
            only_set = {s.strip() for s in arg.split("=", 1)[1].split(",") if s.strip()}

    os.makedirs(OUT_DIR, exist_ok=True)
    total_tris, total_bytes, count = 0, 0, 0
    failures = []
    for name, fn in TREE_REGISTRY:
        if only_set is not None and name not in only_set:
            continue
        bpy.ops.wm.read_factory_settings(use_empty=True)
        obj = fn().finalize()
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
        count += 1
        tag = "OK  " if not stats["issues"] else "FAIL"
        issue_str = f"  !! {', '.join(stats['issues'])}" if stats["issues"] else ""
        print(
            f"[{tag}] {name:18s} | tris={stats['triangles']:3d} | prims={stats['primitives']} | "
            f"minY={stats['boundsMin'][1]:+.2f} | size={stats['size']} | {stats['bytes']:5d} B{issue_str}"
        )
        if stats["issues"]:
            failures.append((name, stats["issues"]))

    if failures:
        raise RuntimeError(f"Budget/anchor failures in {len(failures)} trees: {failures}")
    print(f"\nSUCCESS: Upgraded {count}/12 HDOS trees ({total_tris} tris total, {total_bytes / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
