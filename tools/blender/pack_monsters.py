#!/usr/bin/env python3
"""
Gielinor 2007 (HDOS Edition) — Extended Monster & Boss Rigged Character Pack
(Blender 4.5.9 LTS headless -> 10 rigged & animated GLBs + manifest_extended.json)

Run:
  blender --background --python tools/blender/pack_monsters.py
Optional studio preview renders:
  blender --background --python tools/blender/pack_monsters.py -- --preview /tmp/monster_previews

Conventions (matched 100% to engine-3d / build_characters.py / board #88):
  - 1 OSRS Tile = 1.0m, Human height = 1.75m, Origin (0,0,0) on ground between feet soles.
  - Blender Z-up (+Z Up, -Y Forward, +X Character Left, -X Character Right)
    -> glTF export_yup=True (+Y Up, +Z Forward, +X Character Left, -X Character Right).
  - Vertex Colors: BYTE_COLOR CORNER written via .color_srgb (NEVER linear .color).
  - HDOS Smooth Shading: smooth 10-12 sided organic geometry + 38 deg BMesh crease edge-split
    with 100% preserved bone weights via BMesh deform layer!
  - HDOS PBR Materials:
      * matte:     Metallic=0.00, Roughness=0.84, Specular IOR Level=0.35 (skin, cloth, fur, wood, leather)
      * scales:    Metallic=0.06, Roughness=0.50, Specular IOR Level=0.45 (reptilian emerald dragon scales)
      * amphibian: Metallic=0.04, Roughness=0.44, Specular IOR Level=0.50 (wet swamp frog hide)
      * metal:     Metallic=0.78, Roughness=0.26, Specular IOR Level=0.55 (steel, iron, gleaming white plate)
      * gold:      Metallic=0.84, Roughness=0.22, Specular IOR Level=0.55 (gilded trim, royal emblems)
      * emissive:  Metallic=0.00, Roughness=0.32, Emission Strength=1.75  (glowing eyes, dragonfire!)
  - Animations: 30 FPS (18 frames = 600ms OSRS tick), export_animation_mode='ACTIONS'.
    Exact 4 clips per model: idle, walk, attack, death.
"""

import bpy
import bmesh
from mathutils import Vector, Matrix, Euler
import math
import os
import sys
import json
import struct
import random
from pathlib import Path

# ==============================================================================
# PATHS & CONSTANTS
# ==============================================================================
SCRIPT_DIR = Path(__file__).resolve().parent
REPO_ROOT = SCRIPT_DIR.parent.parent
NPC_OUT_DIR = REPO_ROOT / "public" / "assets" / "models" / "npcs"

FPS = 30
TICK_FRAMES = 18  # 600ms OSRS tick @ 30 FPS
CREASE_ANGLE_DEG = 38.0

EXPECTED_MONSTERS = [
    "imp",
    "giant_frog",
    "highwayman",
    "dwarf",
    "white_knight",
    "barbarian",
    "al_kharid_warrior",
    "count_draynor",
    "elvarg_dragon",
    "zombie",
]


# ==============================================================================
# COLOR & HDOS PBR MATERIAL HELPERS (Blender 4.5.9 LTS Verified Pipeline)
# ==============================================================================
def hex_to_srgb(h: str):
    h = h.lstrip("#")
    return (int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0)


def srgb_ch_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_to_linear(h: str):
    r, g, b = hex_to_srgb(h)
    return (srgb_ch_to_linear(r), srgb_ch_to_linear(g), srgb_ch_to_linear(b), 1.0)


def clamp01(v: float) -> float:
    return 0.0 if v < 0.0 else (1.0 if v > 1.0 else v)


def shade_srgb(rgb, factor: float):
    if isinstance(rgb, str):
        rgb = hex_to_srgb(rgb)
    return (clamp01(rgb[0] * factor), clamp01(rgb[1] * factor), clamp01(rgb[2] * factor))


def lerp_srgb(c0, c1, t: float):
    a = hex_to_srgb(c0) if isinstance(c0, str) else c0
    b = hex_to_srgb(c1) if isinstance(c1, str) else c1
    t = clamp01(t)
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = FPS
    bpy.context.scene.render.fps_base = 1.0


def make_hdos_material(name: str, pbr: str = "matte", emissive_hex: str = None, emissive_strength: float = 1.75):
    """
    Create HDOS-grade PBR vertex-colored material (Blender 4.5.9 LTS).
    """
    mat = bpy.data.materials.get(name)
    if mat is not None:
        return mat
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")

    if pbr == "metal":
        bsdf.inputs["Metallic"].default_value = 0.78
        bsdf.inputs["Roughness"].default_value = 0.26
        bsdf.inputs["Specular IOR Level"].default_value = 0.55
    elif pbr == "gold":
        bsdf.inputs["Metallic"].default_value = 0.84
        bsdf.inputs["Roughness"].default_value = 0.22
        bsdf.inputs["Specular IOR Level"].default_value = 0.55
    elif pbr == "scales":
        bsdf.inputs["Metallic"].default_value = 0.06
        bsdf.inputs["Roughness"].default_value = 0.50
        bsdf.inputs["Specular IOR Level"].default_value = 0.45
    elif pbr == "amphibian":
        bsdf.inputs["Metallic"].default_value = 0.04
        bsdf.inputs["Roughness"].default_value = 0.44
        bsdf.inputs["Specular IOR Level"].default_value = 0.50
    elif pbr == "emissive":
        bsdf.inputs["Metallic"].default_value = 0.0
        bsdf.inputs["Roughness"].default_value = 0.32
        bsdf.inputs["Specular IOR Level"].default_value = 0.40
        bsdf.inputs["Emission Strength"].default_value = emissive_strength
        if emissive_hex is not None:
            bsdf.inputs["Emission Color"].default_value = hex_to_linear(emissive_hex)
    else:
        bsdf.inputs["Metallic"].default_value = 0.0
        bsdf.inputs["Roughness"].default_value = 0.84
        bsdf.inputs["Specular IOR Level"].default_value = 0.35

    vc = nt.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Color"
    nt.links.new(vc.outputs["Color"], bsdf.inputs["Base Color"])

    if pbr == "emissive" and emissive_hex is None:
        nt.links.new(vc.outputs["Color"], bsdf.inputs["Emission Color"])

    return mat


def export_glb(filepath: Path):
    filepath.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(filepath),
        export_format="GLB",
        export_yup=True,
        export_apply=False,
        export_materials="EXPORT",
        export_vertex_color="MATERIAL",
        export_all_vertex_colors=False,
        export_normals=True,
        export_texcoords=False,
        export_skins=True,
        export_animations=True,
        export_animation_mode="ACTIONS",
        export_force_sampling=True,
        export_frame_step=1,
        export_optimize_animation_size=True,
        export_lights=False,
        export_cameras=False,
    )


# ==============================================================================
# HDOS SMOOTH-SHADED SCULPTING ENGINE (BMesh + 38 deg Crease Split + Deform Layer)
# ==============================================================================
class MonsterMeshBuilder:
    """
    Smooth-shaded HDOS character & creature builder:
      - High-craft tapered organic lofts, limbs, sculpted lobes, blades, capes & bat wings
      - Per-face sRGB vertex color + directional/vertical HDOS AO shading
      - Exact 38 deg BMesh crease edge-splitting while preserving 100% exact bone weights
        via Blender's native BMesh deform layer (zero unweighted or mis-weighted verts!)
    """

    def __init__(self, name: str):
        self.name = name
        self.bm = bmesh.new()
        self.face_colors = {}      # BMFace -> (r, g, b) sRGB
        self.face_shade_mode = {}  # BMFace -> float AO strength
        # Create custom int layer BEFORE any vertices exist so BMesh never reallocates BMVerts!
        # bmesh.ops.split_edges & triangulate automatically propagate this ID to split vertices.
        self._wid_layer = self.bm.verts.layers.int.new("wid")
        self._next_wid = 1
        self._weights_by_id = {}   # int wid -> dict[bone_name, float]

    def _add_vert(self, co, weights=None):
        v = self.bm.verts.new(Vector(co))
        if weights:
            wid = self._next_wid
            self._next_wid += 1
            v[self._wid_layer] = wid
            self._weights_by_id[wid] = dict(weights)
        return v

    def _add_face(self, verts, color_srgb, ao_strength=1.0, smooth=True):
        if len(verts) > 4:
            created = None
            for i in range(1, len(verts) - 1):
                f = self._add_face([verts[0], verts[i], verts[i + 1]], color_srgb, ao_strength, smooth)
                if f is not None and created is None:
                    created = f
            return created
        try:
            f = self.bm.faces.new(verts)
        except ValueError:
            return None
        f.smooth = smooth
        self.face_colors[f] = color_srgb
        self.face_shade_mode[f] = ao_strength
        return f

    def _ensure_outward(self, faces, center_pt):
        valid = [f for f in faces if f is not None and f.is_valid]
        if valid:
            bmesh.ops.recalc_face_normals(self.bm, faces=valid)
        c = Vector(center_pt)
        for f in valid:
            f.normal_update()
            fc = f.calc_center_median()
            if (fc - c).dot(f.normal) < 0.0:
                f.normal_flip()

    def add_loft(
        self,
        rings,
        color,
        cap_bottom=True,
        cap_top=True,
        smooth=True,
        ao_strength=1.0,
        ring_colors=None,
        checkered_color=None,
        top_color=None,
        bottom_color=None,
        color_fn=None,
    ):
        rgb_default = hex_to_srgb(color) if isinstance(color, str) else color
        rgb_alt = (
            (hex_to_srgb(checkered_color) if isinstance(checkered_color, str) else checkered_color)
            if checkered_color else None
        )
        bm_rings = []
        centers = []
        for r in rings:
            if isinstance(r, dict):
                c = Vector(r["c"])
                rx = r["rx"]
                ry = r["ry"]
                n = r.get("n", 12)
                rot = r.get("rot", 0.0)
                w = r.get("w", None)
                fy = r.get("front_y", 1.0)
                by = r.get("back_y", 1.0)
                tx = r.get("tilt_x", 0.0)
                ty = r.get("tilt_y", 0.0)
                keel = r.get("keel_front", 0.0)
                pts = []
                for i in range(n):
                    a = rot + (2.0 * math.pi * i / n)
                    ca = math.cos(a)
                    sa = math.sin(a)
                    lx = ca * rx
                    ly = sa * ry * (fy if sa < 0 else by)
                    if keel != 0.0 and sa < -0.5:
                        ly -= keel * (-sa)
                    lz = lx * tx + ly * ty
                    pts.append((c.x + lx, c.y + ly, c.z + lz))
                bm_rings.append([self._add_vert(p, w) for p in pts])
                centers.append(c)
            else:
                pts, w = r
                bm_rings.append([self._add_vert(p, w) for p in pts])
                centers.append(sum((Vector(p) for p in pts), Vector()) / max(1, len(pts)))

        created = []
        n_rings = len(bm_rings)
        for ri in range(n_rings - 1):
            r0 = bm_rings[ri]
            r1 = bm_rings[ri + 1]
            n = len(r0)
            seg_rgb = rgb_default
            if ring_colors and ri < len(ring_colors) and ring_colors[ri] is not None:
                rc = ring_colors[ri]
                seg_rgb = hex_to_srgb(rc) if isinstance(rc, str) else rc
            for i in range(n):
                j = (i + 1) % n
                f_rgb = seg_rgb
                if rgb_alt is not None and ((ri + i) % 2 == 1):
                    f_rgb = rgb_alt
                f = self._add_face([r0[i], r0[j], r1[j], r1[i]], f_rgb, ao_strength, smooth)
                if f:
                    if color_fn is not None:
                        override = color_fn(f.calc_center_median(), ri, i, n)
                        if override is not None:
                            self.face_colors[f] = hex_to_srgb(override) if isinstance(override, str) else override
                    created.append(f)

        if cap_bottom and len(bm_rings[0]) >= 3:
            bc = bottom_color if bottom_color is not None else rgb_default
            bc = hex_to_srgb(bc) if isinstance(bc, str) else bc
            rev = list(reversed(bm_rings[0]))
            for i in range(1, len(rev) - 1):
                f = self._add_face([rev[0], rev[i], rev[i + 1]], bc, ao_strength, smooth=False)
                if f:
                    created.append(f)
        if cap_top and len(bm_rings[-1]) >= 3:
            tc = top_color if top_color is not None else rgb_default
            tc = hex_to_srgb(tc) if isinstance(tc, str) else tc
            top_v = list(bm_rings[-1])
            for i in range(1, len(top_v) - 1):
                f = self._add_face([top_v[0], top_v[i], top_v[i + 1]], tc, ao_strength, smooth=False)
                if f:
                    created.append(f)

        mid_c = sum(centers, Vector()) / max(1, len(centers))
        self._ensure_outward(created, mid_c)
        return created, bm_rings

    def add_limb(
        self,
        points_radii_weights,
        color,
        n_sides=10,
        cap_start=True,
        cap_end=True,
        smooth=True,
        ao_strength=1.0,
        ring_colors=None,
        checkered_color=None,
        color_fn=None,
    ):
        n_pts = len(points_radii_weights)
        pts = [Vector(p[0]) for p in points_radii_weights]
        rings = []
        for i in range(n_pts):
            if i == 0:
                tang = (pts[1] - pts[0]).normalized()
            elif i == n_pts - 1:
                tang = (pts[-1] - pts[-2]).normalized()
            else:
                t1 = (pts[i] - pts[i - 1]).normalized()
                t2 = (pts[i + 1] - pts[i]).normalized()
                tang = t1 + t2
                tang = tang.normalized() if tang.length > 1e-5 else t1
            ref = Vector((0.0, -1.0, 0.0))
            if abs(tang.dot(ref)) > 0.92:
                ref = Vector((1.0, 0.0, 0.0))
            side_x = tang.cross(ref).normalized()
            side_y = side_x.cross(tang).normalized()
            c, rx, ry, w = points_radii_weights[i]
            c = Vector(c)
            ring_pts = []
            for k in range(n_sides):
                a = (2.0 * math.pi * k / n_sides) + (math.pi / n_sides)
                p = c + side_x * (math.cos(a) * rx) + side_y * (math.sin(a) * ry)
                ring_pts.append(p)
            rings.append((ring_pts, w))
        return self.add_loft(
            rings, color=color, cap_bottom=cap_start, cap_top=cap_end,
            smooth=smooth, ao_strength=ao_strength, ring_colors=ring_colors,
            checkered_color=checkered_color, color_fn=color_fn,
        )

    def add_lobe(
        self, center, radii, color, weights=None, subdiv=2, jitter=0.0, seed=0,
        smooth=True, ao_strength=1.0, rot_euler=(0.0, 0.0, 0.0), color_fn=None,
    ):
        rgb = hex_to_srgb(color) if isinstance(color, str) else color
        tmp = bmesh.new()
        bmesh.ops.create_icosphere(tmp, subdivisions=subdiv, radius=1.0)
        rng = random.Random(seed)
        rmat = Euler(rot_euler, "XYZ").to_matrix()
        c = Vector(center)
        rx, ry, rz = radii
        vmap = {}
        for tv in tmp.verts:
            co = tv.co.copy()
            if jitter > 0.0:
                co *= (1.0 + rng.uniform(-jitter, jitter))
            co = Vector((co.x * rx, co.y * ry, co.z * rz))
            co = rmat @ co + c
            vmap[tv] = self._add_vert(co, weights)
        faces = []
        for tf in tmp.faces:
            f = self._add_face([vmap[v] for v in tf.verts], rgb, ao_strength, smooth)
            if f:
                if color_fn is not None:
                    ov = color_fn(f.calc_center_median())
                    if ov is not None:
                        self.face_colors[f] = hex_to_srgb(ov) if isinstance(ov, str) else ov
                faces.append(f)
        tmp.free()
        self._ensure_outward(faces, c)
        return faces

    def add_wedge(
        self, center, dims, taper_top=(0.6, 0.6), color="#FFFFFF", weights=None,
        rot_euler=(0, 0, 0), smooth=False, ao_strength=1.0,
    ):
        rgb = hex_to_srgb(color) if isinstance(color, str) else color
        dx, dy, dz = dims[0] * 0.5, dims[1] * 0.5, dims[2] * 0.5
        tx, ty = taper_top
        rmat = Euler(rot_euler, "XYZ").to_matrix()
        c = Vector(center)
        local_bot = [(-dx, -dy, -dz), (dx, -dy, -dz), (dx, dy, -dz), (-dx, dy, -dz)]
        local_top = [(-dx * tx, -dy * ty, dz), (dx * tx, -dy * ty, dz), (dx * tx, dy * ty, dz), (-dx * tx, dy * ty, dz)]
        bot = [rmat @ Vector(p) + c for p in local_bot]
        top = [rmat @ Vector(p) + c for p in local_top]
        return self.add_loft([(bot, weights), (top, weights)], rgb, True, True, smooth, ao_strength)

    def add_diamond_blade(self, sections, color_edge, color_spine=None, weights=None, ao_strength=1.0):
        rgb_e = hex_to_srgb(color_edge) if isinstance(color_edge, str) else color_edge
        rgb_s = (
            (hex_to_srgb(color_spine) if isinstance(color_spine, str) else color_spine)
            if color_spine else shade_srgb(rgb_e, 0.86)
        )
        rings = []
        for cx, cy, cz, width, thick in sections:
            hw = width * 0.5
            ht = thick * 0.5
            pts = [
                (cx, cy - hw, cz),
                (cx + ht, cy, cz),
                (cx, cy + hw, cz),
                (cx - ht, cy, cz),
            ]
            rings.append(([self._add_vert(p, weights) for p in pts], Vector((cx, cy, cz))))

        faces = []
        for ri in range(len(rings) - 1):
            r0, _ = rings[ri]
            r1, _ = rings[ri + 1]
            for i in range(4):
                j = (i + 1) % 4
                fcol = rgb_e if i in (0, 3) else rgb_s
                f = self._add_face([r0[i], r0[j], r1[j], r1[i]], fcol, ao_strength, smooth=False)
                if f:
                    faces.append(f)
        f0 = self._add_face(list(reversed(rings[0][0])), rgb_s, ao_strength, False)
        if f0:
            faces.append(f0)
        top_r, top_c = rings[-1]
        if (top_r[0].co - top_r[2].co).length > 0.004:
            tip_v = self._add_vert((top_c.x, top_c.y - 0.008, top_c.z + 0.048), weights)
            for i in range(4):
                j = (i + 1) % 4
                f = self._add_face([top_r[i], top_r[j], tip_v], rgb_e, ao_strength, False)
                if f:
                    faces.append(f)
        else:
            f1 = self._add_face(list(top_r), rgb_e, ao_strength, False)
            if f1:
                faces.append(f1)
        mid_c = sum((c for _, c in rings), Vector()) / max(1, len(rings))
        self._ensure_outward(faces, mid_c)
        return faces

    def add_thick_sheet(self, poly_pts_weights, thickness: float, normal_hint, color_front, color_back=None, smooth=True, ao_strength=1.0):
        """
        Build a solid, closed double-sided thin sheet (capes, wing membranes, tatters) with
        explicit per-corner bone weights so THREE.FrontSide renders solidly from every angle!
        poly_pts_weights: list of (pos_3tuple, weights_dict) around polygon perimeter (3 or 4+ pts)
        """
        c_f = hex_to_srgb(color_front) if isinstance(color_front, str) else color_front
        c_b = (hex_to_srgb(color_back) if isinstance(color_back, str) else color_back) if color_back else shade_srgb(c_f, 0.88)
        nh = Vector(normal_hint).normalized()
        off = nh * (thickness * 0.5)
        vf = [self._add_vert(Vector(p) + off, w) for p, w in poly_pts_weights]
        vb = [self._add_vert(Vector(p) - off, w) for p, w in poly_pts_weights]
        n = len(vf)
        faces = []
        # Front face (triangulated fan if >4)
        f_front = self._add_face(vf, c_f, ao_strength, smooth)
        if f_front:
            faces.append(f_front)
        # Back face (reversed winding)
        f_back = self._add_face(list(reversed(vb)), c_b, ao_strength, smooth)
        if f_back:
            faces.append(f_back)
        # Perimeter edge strip
        for i in range(n):
            j = (i + 1) % n
            fe = self._add_face([vf[i], vb[i], vb[j], vf[j]], c_b, ao_strength, smooth=False)
            if fe:
                faces.append(fe)
        mid = sum((Vector(p) for p, _ in poly_pts_weights), Vector()) / max(1, n)
        self._ensure_outward(faces, mid)
        return faces

    def add_quad_patch(self, p0, p1, p2, p3, color, weights=None, ao_strength=0.15):
        rgb = hex_to_srgb(color) if isinstance(color, str) else color
        vs = [self._add_vert(p, weights) for p in (p0, p1, p2, p3)]
        return self._add_face(vs, rgb, ao_strength, smooth=False)

    def finalize(self, material, arm_obj=None, collection=None, crease_angle_deg=CREASE_ANGLE_DEG, fallback_bone="Root"):
        """
        Finalize BMesh into Blender Mesh Object with:
          - HDOS smooth shading + exact 38 deg BMesh crease edge-splitting
          - 100% preserved bone weights via BMesh deform layer (every vertex guaranteed weighted!)
          - Accurate sRGB BYTE_COLOR CORNER vertex colors via .color_srgb
        """
        if len(self.bm.faces) == 0:
            self.bm.free()
            return None

        # Triangulate any N-gons while preserving face colors
        ngons = [f for f in self.bm.faces if len(f.verts) > 4]
        if ngons:
            orig_col = {
                f: (self.face_colors.get(f, (0.85, 0.85, 0.85)), self.face_shade_mode.get(f, 1.0))
                for f in ngons
            }
            ret = bmesh.ops.triangulate(self.bm, faces=ngons)
            for new_f, old_f in ret.get("face_map", {}).items():
                if old_f in orig_col:
                    self.face_colors[new_f], self.face_shade_mode[new_f] = orig_col[old_f]

        # Apply exact 38 deg crease edge-splitting (BMesh automatically propagates _wid_layer onto split verts!)
        self.bm.normal_update()
        thresh = math.radians(crease_angle_deg)
        sharp_edges = []
        for e in self.bm.edges:
            if len(e.link_faces) == 2:
                f0, f1 = e.link_faces[0], e.link_faces[1]
                if (not f0.smooth) or (not f1.smooth) or (e.calc_face_angle(0.0) > thresh):
                    sharp_edges.append(e)
        if sharp_edges:
            bmesh.ops.split_edges(self.bm, edges=sharp_edges)

        self.bm.verts.ensure_lookup_table()
        self.bm.faces.ensure_lookup_table()
        self.bm.normal_update()

        # Resolve per-vertex bone weights from preserved _wid_layer BEFORE stripping temporary int layer
        bone_names = []
        bone_name_set = set()
        v_weights_by_idx = {}
        unknown_bones = set()
        if arm_obj is not None:
            bone_names = [b.name for b in arm_obj.data.bones]
            bone_name_set = set(bone_names)
            fb_bone = fallback_bone if fallback_bone in bone_name_set else (bone_names[0] if bone_names else None)
            wid_layer = self._wid_layer
            for i, v in enumerate(self.bm.verts):
                wdict = self._weights_by_id.get(v[wid_layer])
                if wdict:
                    valid = {}
                    for bn, wt in wdict.items():
                        if wt > 1e-6:
                            if bn in bone_name_set:
                                valid[bn] = wt
                            else:
                                unknown_bones.add(bn)
                    if valid:
                        v_weights_by_idx[i] = valid
                        continue
                if fb_bone is not None:
                    v_weights_by_idx[i] = {fb_bone: 1.0}
            if unknown_bones:
                print(f"[WARN] {self.name}: unknown bone weights ignored: {sorted(unknown_bones)}")
        self.bm.verts.layers.int.remove(self._wid_layer)

        # Compute per-face sRGB color with subtle HDOS top-down directional & vertical AO lift
        face_meta = []
        z_vals = [v.co.z for v in self.bm.verts] or [0.0]
        z_min, z_max = min(z_vals), max(z_vals)
        z_span = max(0.05, z_max - z_min)

        for f in self.bm.faces:
            rgb = self.face_colors.get(f, (0.85, 0.85, 0.85))
            ao = self.face_shade_mode.get(f, 1.0)
            nz = f.normal.z
            ny = f.normal.y
            fc_z = f.calc_center_median().z
            vert_grad = ((fc_z - z_min) / z_span - 0.5) * 0.07
            light_mod = 1.0 + ao * (nz * 0.09 + (-ny) * 0.03 + vert_grad)
            face_meta.append(shade_srgb(rgb, light_mod))

        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        self.bm.free()

        # Assign sRGB Vertex Colors via .color_srgb (CRITICAL Blender 4.5.9 rule!)
        ca = mesh.color_attributes.new(name="Color", type="BYTE_COLOR", domain="CORNER")
        for poly in mesh.polygons:
            r, g, b = face_meta[poly.index]
            for li in poly.loop_indices:
                ca.data[li].color_srgb = (r, g, b, 1.0)

        mesh.materials.append(material)
        obj = bpy.data.objects.new(self.name, mesh)
        col = collection if collection is not None else bpy.context.scene.collection
        col.objects.link(obj)

        if arm_obj is not None:
            obj.parent = arm_obj
            mod = obj.modifiers.new(name="Armature", type="ARMATURE")
            mod.object = arm_obj
            vgroups = {bn: obj.vertex_groups.new(name=bn) for bn in bone_names}
            for vi, wdict in v_weights_by_idx.items():
                total = sum(wdict.values())
                if total <= 1e-6:
                    continue
                for bn, wt in wdict.items():
                    vgroups[bn].add([vi], wt / total, "REPLACE")

        return obj


# ==============================================================================
# ARMATURE & ARMATURE-SPACE ANIMATION SYSTEM
# ==============================================================================
def create_armature(name: str, bone_defs):
    arm_data = bpy.data.armatures.new(name)
    arm_obj = bpy.data.objects.new(name, arm_data)
    bpy.context.scene.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")

    ebones = {}
    for bname, head, tail, parent, align_z in bone_defs:
        eb = arm_data.edit_bones.new(bname)
        eb.head = Vector(head)
        eb.tail = Vector(tail)
        if align_z is not None:
            eb.align_roll(Vector(align_z))
        else:
            eb.roll = 0.0
        eb.use_connect = False
        ebones[bname] = eb

    for bname, _, _, parent, _ in bone_defs:
        if parent is not None:
            ebones[bname].parent = ebones[parent]

    bpy.ops.object.mode_set(mode="OBJECT")
    return arm_obj


UPRIGHT_BONES = {"Root", "Pelvis", "Spine", "Chest", "Neck", "Head", "Cape_Back"}


def set_pose_armature_rot(arm_obj, bone_name: str, rx_deg: float, ry_deg: float, rz_deg: float, frame: int):
    pb = arm_obj.pose.bones.get(bone_name)
    if pb is None:
        return
    m_rest = pb.bone.matrix_local.to_3x3()
    order = "ZYX" if bone_name in UPRIGHT_BONES else "YXZ"
    r_arm = Euler((math.radians(rx_deg), math.radians(ry_deg), math.radians(rz_deg)), order).to_matrix()
    r_local = m_rest.inverted() @ r_arm @ m_rest
    pb.rotation_mode = "XYZ"
    pb.rotation_euler = r_local.to_euler("XYZ")
    pb.keyframe_insert("rotation_euler", frame=frame)


def set_pose_armature_loc(arm_obj, bone_name: str, dx: float, dy: float, dz: float, frame: int):
    pb = arm_obj.pose.bones.get(bone_name)
    if pb is None:
        return
    m_rest = pb.bone.matrix_local.to_3x3()
    pb.location = m_rest.inverted() @ Vector((dx, dy, dz))
    pb.keyframe_insert("location", frame=frame)


def set_pose_local_scale(arm_obj, bone_name: str, sx: float, sy: float, sz: float, frame: int):
    pb = arm_obj.pose.bones.get(bone_name)
    if pb is None:
        return
    pb.scale = (sx, sy, sz)
    pb.keyframe_insert("scale", frame=frame)


def up_rot(fwd=0.0, lean_L=0.0, turn_L=0.0):
    return (fwd, lean_L, turn_L)


def limb_L(fwd=0.0, out=0.0, twist=0.0):
    return (-fwd, -out, -twist)


def limb_R(fwd=0.0, out=0.0, twist=0.0):
    return (-fwd, out, twist)


def cape_rot(billow=0.0, sway_L=0.0):
    """Cape_Back: keeps cape hanging naturally vertically with gentle billow (+billow <= 14 deg)."""
    return (billow, sway_L, 0.0)


def quad_leg(fwd_deg=0.0, out_deg=0.0):
    return (-fwd_deg, out_deg, 0.0)


def reset_pose(arm_obj):
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "XYZ"
        pb.rotation_euler = (0.0, 0.0, 0.0)
        pb.location = (0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)


def author_action(arm_obj, clip_name: str, frame_end: int, keyframes):
    """
    keyframes: list of (frame, rdict, ldict) OR (frame, rdict, ldict, sdict)
    """
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")
    if arm_obj.animation_data is None:
        arm_obj.animation_data_create()
    reset_pose(arm_obj)

    act = bpy.data.actions.new(name=clip_name)
    act.use_fake_user = True
    arm_obj.animation_data.action = act

    rot_bones = set()
    loc_bones = set()
    scl_bones = set()
    norm_kfs = []
    for kf in keyframes:
        if len(kf) == 3:
            frame, rdict, ldict = kf
            sdict = None
        else:
            frame, rdict, ldict, sdict = kf
        norm_kfs.append((frame, rdict or {}, ldict or {}, sdict or {}))
        if rdict:
            rot_bones.update(rdict.keys())
        if ldict:
            loc_bones.update(ldict.keys())
        if sdict:
            scl_bones.update(sdict.keys())
    rot_bones.add("Root")

    for frame, rdict, ldict, sdict in norm_kfs:
        for bname in rot_bones:
            rx, ry, rz = rdict.get(bname, (0.0, 0.0, 0.0))
            set_pose_armature_rot(arm_obj, bname, rx, ry, rz, frame)
        for bname in loc_bones:
            dx, dy, dz = ldict.get(bname, (0.0, 0.0, 0.0))
            set_pose_armature_loc(arm_obj, bname, dx, dy, dz, frame)
        for bname in scl_bones:
            sx, sy, sz = sdict.get(bname, (1.0, 1.0, 1.0))
            set_pose_local_scale(arm_obj, bname, sx, sy, sz, frame)

    act.frame_start = 0
    act.frame_end = frame_end
    act.use_frame_range = True
    bpy.ops.object.mode_set(mode="OBJECT")
    return act


def add_socket_attachment_to_mb(target_mb: MonsterMeshBuilder, arm_obj, bone_name: str, build_fn):
    """Build local-space weapon/shield/cape geometry and attach rigidly to socket bone."""
    tmp_mb = MonsterMeshBuilder("_tmp_attach")
    build_fn(tmp_mb)
    bone = arm_obj.data.bones[bone_name]
    mat_bone = bone.matrix_local
    w = {bone_name: 1.0}
    vmap = {}
    for v in tmp_mb.bm.verts:
        p_loc = Vector((v.co.x, v.co.z, -v.co.y))
        vmap[v] = target_mb._add_vert(mat_bone @ p_loc, w)
    for f in tmp_mb.bm.faces:
        col = tmp_mb.face_colors.get(f, (0.85, 0.85, 0.85))
        ao = tmp_mb.face_shade_mode.get(f, 1.0)
        target_mb._add_face([vmap[v] for v in f.verts], col, ao, f.smooth)
    tmp_mb.bm.free()


# ==============================================================================
# SHARED HUMANOID RIG, ANATOMY & EQUIPMENT SCULPTORS
# ==============================================================================
def make_human_bone_defs(
    scale=1.0,
    shoulder_w=0.21,
    hip_x=0.10,
    hunch_y=0.0,
    leg_ratio=1.0,
    torso_ratio=1.0,
    tail_bones=False,
    cloak_wings=False,
):
    """
    Flexible canonical 23+ bone HumanRig supporting normal humans, stout broad dwarves,
    crouched imps, hunched zombies, and bat-winged Count Draynor!
    """
    s = scale
    sw = shoulder_w * s
    hx = hip_x * s
    hy = hunch_y * s

    z_hip = 0.86 * s * leg_ratio
    z_knee = 0.46 * s * leg_ratio
    z_ankle = 0.10 * s * leg_ratio
    z_spine = z_hip + 0.16 * s * torso_ratio
    z_chest = z_spine + 0.20 * s * torso_ratio
    z_neck = z_chest + 0.22 * s * torso_ratio
    z_head0 = z_neck + 0.07 * s
    z_head1 = z_head0 + 0.24 * s
    z_sh = z_neck - 0.04 * s
    z_elb = z_sh - 0.27 * s * torso_ratio
    z_wri = z_elb - 0.25 * s * torso_ratio
    z_hand = z_wri - 0.10 * s

    defs = [
        ("Root",       (0.0, 0.0, 0.0),                (0.0, 0.0, 0.14 * s),                   None,         None),
        ("Pelvis",     (0.0, 0.0, z_hip),              (0.0, 0.0, z_spine),                    "Root",       None),
        ("Spine",      (0.0, 0.0, z_spine),            (0.0, hy * 0.5, z_chest),               "Pelvis",     None),
        ("Chest",      (0.0, hy * 0.5, z_chest),       (0.0, hy, z_neck),                      "Spine",      None),
        ("Neck",       (0.0, hy, z_neck),              (0.0, hy * 1.15, z_head0),              "Chest",      None),
        ("Head",       (0.0, hy * 1.15, z_head0),      (0.0, hy * 1.15, z_head1),              "Neck",       None),

        ("Shoulder_L", ( 0.05 * s, hy, z_sh),          ( sw, hy, z_sh - 0.01 * s),             "Chest",      None),
        ("UpperArm_L", ( sw, hy, z_sh - 0.01 * s),     ( sw + 0.025 * s, hy + 0.015 * s, z_elb), "Shoulder_L", None),
        ("Forearm_L",  ( sw + 0.025 * s, hy + 0.015 * s, z_elb), (sw + 0.035 * s, hy - 0.02 * s, z_wri), "UpperArm_L", None),
        ("Hand_L",     ( sw + 0.035 * s, hy - 0.02 * s, z_wri), (sw + 0.035 * s, hy - 0.04 * s, z_hand), "Forearm_L", None),

        ("Shoulder_R", (-0.05 * s, hy, z_sh),          (-sw, hy, z_sh - 0.01 * s),             "Chest",      None),
        ("UpperArm_R", (-sw, hy, z_sh - 0.01 * s),     (-sw - 0.025 * s, hy + 0.015 * s, z_elb), "Shoulder_R", None),
        ("Forearm_R",  (-sw - 0.025 * s, hy + 0.015 * s, z_elb), (-sw - 0.035 * s, hy - 0.02 * s, z_wri), "UpperArm_R", None),
        ("Hand_R",     (-sw - 0.035 * s, hy - 0.02 * s, z_wri), (-sw - 0.035 * s, hy - 0.04 * s, z_hand), "Forearm_R", None),

        ("Thigh_L",    ( hx, 0.0, z_hip),              ( hx, -0.01 * s, z_knee),               "Pelvis",     None),
        ("Shin_L",     ( hx, -0.01 * s, z_knee),       ( hx,  0.01 * s, z_ankle),              "Thigh_L",    None),
        ("Foot_L",     ( hx,  0.01 * s, z_ankle),      ( hx, -0.14 * s, 0.02 * s),             "Shin_L",     None),

        ("Thigh_R",    (-hx, 0.0, z_hip),              (-hx, -0.01 * s, z_knee),               "Pelvis",     None),
        ("Shin_R",     (-hx, -0.01 * s, z_knee),       (-hx,  0.01 * s, z_ankle),              "Thigh_R",    None),
        ("Foot_R",     (-hx,  0.01 * s, z_ankle),      (-hx, -0.14 * s, 0.02 * s),             "Shin_R",     None),

        ("Weapon_R",   (-sw - 0.035 * s, hy - 0.04 * s, z_hand + 0.04 * s), (-sw - 0.035 * s, hy - 0.15 * s, z_hand + 0.08 * s), "Hand_R", (0.0, -0.34, -0.94)),
        ("Shield_L",   ( sw + 0.085 * s, hy - 0.01 * s, z_wri + 0.07 * s),  ( sw + 0.085 * s, hy - 0.01 * s, z_wri + 0.19 * s),  "Forearm_L", None),
        ("Cape_Back",  ( 0.0, hy + 0.115 * s, z_sh + 0.01 * s),             ( 0.0, hy + 0.115 * s, z_sh + 0.13 * s),             "Chest", None),
    ]
    if tail_bones:
        defs.extend([
            ("Tail_1", (0.0, 0.10 * s, z_hip - 0.02 * s), (0.0, 0.36 * s, z_hip - 0.10 * s), "Pelvis", None),
            ("Tail_2", (0.0, 0.36 * s, z_hip - 0.10 * s), (0.0, 0.64 * s, z_hip + 0.02 * s), "Tail_1", None),
            ("Tail_3", (0.0, 0.64 * s, z_hip + 0.02 * s), (0.0, 0.84 * s, z_hip + 0.24 * s), "Tail_2", None),
        ])
    if cloak_wings:
        defs.extend([
            ("Cloak_L", ( 0.15 * s, hy + 0.12 * s, z_sh), ( 0.56 * s, hy + 0.16 * s, z_sh - 0.22 * s), "Chest", None),
            ("Cloak_R", (-0.15 * s, hy + 0.12 * s, z_sh), (-0.56 * s, hy + 0.16 * s, z_sh - 0.22 * s), "Chest", None),
            ("Collar_L", ( 0.08 * s, hy + 0.09 * s, z_neck), ( 0.22 * s, hy + 0.14 * s, z_head1 + 0.04 * s), "Chest", None),
            ("Collar_R", (-0.08 * s, hy + 0.09 * s, z_neck), (-0.22 * s, hy + 0.14 * s, z_head1 + 0.04 * s), "Chest", None),
        ])
    return defs


def build_humanoid_body(
    mb: MonsterMeshBuilder,
    s=1.0,
    skin="#DFA984",
    torso="#3F7E34",
    sleeves=None,
    legs="#6A5640",
    boots="#422E1C",
    hands=None,
    shoulder_w=0.21,
    hip_w=0.156,
    waist_w=0.146,
    chest_w=0.232,
    arm_r=1.02,
    leg_r=1.0,
    hip_x=0.10,
    hunch_y=0.0,
    leg_ratio=1.0,
    torso_ratio=1.0,
    head_scale=1.0,
    include_eyes=True,
    eye_color="#161412",
    brow_color="#3A3028",
    belt_color=None,
    bare_chest=False,
    boot_cuff=True,
    skin_color_fn=None,
):
    """Sculpt rich 12-sided smooth HDOS humanoid anatomy matching arm_obj bone proportions."""
    sw = shoulder_w * s
    hx = hip_x * s
    hy = hunch_y * s
    hs = head_scale * s

    z_hip = 0.86 * s * leg_ratio
    z_knee = 0.46 * s * leg_ratio
    z_ankle = 0.10 * s * leg_ratio
    z_spine = z_hip + 0.16 * s * torso_ratio
    z_chest = z_spine + 0.20 * s * torso_ratio
    z_neck = z_chest + 0.22 * s * torso_ratio
    z_head0 = z_neck + 0.07 * s
    z_sh = z_neck - 0.04 * s
    z_elb = z_sh - 0.27 * s * torso_ratio
    z_wri = z_elb - 0.25 * s * torso_ratio
    z_hand = z_wri - 0.10 * s

    sl_col = sleeves if sleeves is not None else torso
    ha_col = hands if hands is not None else skin
    belt_c = belt_color if belt_color is not None else shade_srgb(torso, 0.62)

    # Neck
    mb.add_loft([
        {"c": (0, hy, z_neck - 0.03 * s),        "rx": 0.060 * s, "ry": 0.056 * s, "n": 10, "w": {"Chest": 0.5, "Neck": 0.5}},
        {"c": (0, hy * 1.10, z_neck + 0.04 * s), "rx": 0.050 * s, "ry": 0.050 * s, "n": 10, "w": {"Neck": 0.7, "Head": 0.3}},
        {"c": (0, hy * 1.15, z_head0 + 0.02 * s), "rx": 0.048 * s, "ry": 0.048 * s, "n": 10, "w": {"Head": 1.0}},
    ], color=skin, cap_bottom=True, cap_top=False, smooth=True)

    # Head
    hw = {"Head": 1.0}
    hy_h = hy * 1.15
    mb.add_loft([
        {"c": (0, hy_h - 0.030 * hs, z_head0),              "rx": 0.038 * hs, "ry": 0.050 * hs, "n": 12, "rot": math.pi / 12, "w": hw},
        {"c": (0, hy_h - 0.015 * hs, z_head0 + 0.040 * hs), "rx": 0.068 * hs, "ry": 0.082 * hs, "n": 12, "rot": math.pi / 12, "w": hw, "front_y": 1.08},
        {"c": (0, hy_h - 0.008 * hs, z_head0 + 0.093 * hs), "rx": 0.086 * hs, "ry": 0.097 * hs, "n": 12, "rot": math.pi / 12, "w": hw, "front_y": 1.05},
        {"c": (0, hy_h - 0.004 * hs, z_head0 + 0.146 * hs), "rx": 0.090 * hs, "ry": 0.104 * hs, "n": 12, "rot": math.pi / 12, "w": hw, "front_y": 1.06},
        {"c": (0, hy_h + 0.002 * hs, z_head0 + 0.202 * hs), "rx": 0.084 * hs, "ry": 0.098 * hs, "n": 12, "rot": math.pi / 12, "w": hw},
        {"c": (0, hy_h + 0.006 * hs, z_head0 + 0.240 * hs), "rx": 0.046 * hs, "ry": 0.058 * hs, "n": 12, "rot": math.pi / 12, "w": hw},
    ], color=skin, cap_bottom=True, cap_top=True, smooth=True, color_fn=skin_color_fn)

    # Sculpted nose & ears
    mb.add_wedge(
        (0.0, hy_h - 0.104 * hs, z_head0 + 0.094 * hs), (0.025 * hs, 0.030 * hs, 0.044 * hs),
        taper_top=(0.55, 0.45), color=shade_srgb(skin, 0.95),
        weights=hw, rot_euler=(math.radians(16), 0, 0), smooth=True,
    )
    for sx in (-1.0, 1.0):
        mb.add_lobe(
            (sx * 0.090 * hs, hy_h + 0.004 * hs, z_head0 + 0.106 * hs), (0.015 * hs, 0.020 * hs, 0.028 * hs),
            shade_srgb(skin, 0.92), hw, subdiv=1, smooth=True,
        )

    if include_eyes:
        for sx in (-1.0, 1.0):
            ex = sx * 0.033 * hs
            ey = hy_h - 0.100 * hs
            ez = z_head0 + 0.120 * hs
            ew = 0.013 * hs
            eh = 0.0085 * hs
            mb.add_quad_patch(
                (ex - ew, ey, ez - eh), (ex + ew, ey, ez - eh),
                (ex + ew, ey, ez + eh), (ex - ew, ey, ez + eh),
                color=eye_color, weights=hw, ao_strength=0.05,
            )
            mb.add_quad_patch(
                (ex - ew * 1.25, ey - 0.002 * hs, ez + eh * 1.45),
                (ex + ew * 1.25, ey - 0.002 * hs, ez + eh * 1.45),
                (ex + ew * 1.25, ey - 0.002 * hs, ez + eh * 2.20),
                (ex - ew * 1.25, ey - 0.002 * hs, ez + eh * 2.20),
                color=brow_color, weights=hw, ao_strength=0.08,
            )
        mb.add_quad_patch(
            (-0.019 * hs, hy_h - 0.094 * hs, z_head0 + 0.051 * hs),
            ( 0.019 * hs, hy_h - 0.094 * hs, z_head0 + 0.051 * hs),
            ( 0.017 * hs, hy_h - 0.094 * hs, z_head0 + 0.058 * hs),
            (-0.017 * hs, hy_h - 0.094 * hs, z_head0 + 0.058 * hs),
            color="#6E5248", weights=hw, ao_strength=0.08,
        )

    # Torso
    t_col = skin if bare_chest else torso
    mb.add_loft([
        {"c": (0, 0.0, z_hip + 0.04 * s * torso_ratio),      "rx": (hip_w + 0.012) * s, "ry": 0.108 * s, "n": 12, "rot": math.pi / 12, "w": {"Pelvis": 0.75, "Spine": 0.25}},
        {"c": (0, 0.0, z_spine - 0.02 * s * torso_ratio),    "rx": waist_w * s,         "ry": 0.096 * s, "n": 12, "rot": math.pi / 12, "w": {"Pelvis": 0.25, "Spine": 0.75}},
        {"c": (0, 0.0, z_spine + 0.04 * s * torso_ratio),    "rx": (waist_w + 0.008) * s, "ry": 0.100 * s, "n": 12, "rot": math.pi / 12, "w": {"Spine": 0.85, "Chest": 0.15}},
        {"c": (0, hy * 0.5 - 0.004 * s, z_chest),            "rx": (chest_w * 0.90) * s, "ry": 0.118 * s, "n": 12, "rot": math.pi / 12, "w": {"Spine": 0.25, "Chest": 0.75}, "keel_front": 0.014 * s},
        {"c": (0, hy - 0.004 * s, z_neck - 0.08 * s * torso_ratio), "rx": chest_w * s,  "ry": 0.124 * s, "n": 12, "rot": math.pi / 12, "w": {"Chest": 1.0}, "keel_front": 0.016 * s},
        {"c": (0, hy + 0.002 * s, z_neck),                   "rx": (chest_w * 0.72) * s, "ry": 0.092 * s, "n": 12, "rot": math.pi / 12, "w": {"Chest": 0.9, "Neck": 0.1}},
    ], color=t_col, ring_colors=[t_col, belt_c, t_col, t_col, t_col], cap_bottom=True, cap_top=True, smooth=True)

    # Arms & Hands
    for side, sx in (("L", 1.0), ("R", -1.0)):
        sh_b, ua_b, fa_b, ha_b = f"Shoulder_{side}", f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}"
        # Sleek blended HDOS deltoid transition (no boxy ball-joint bump!)
        mb.add_lobe(
            (sx * (sw - 0.018 * s), hy, z_sh - 0.022 * s),
            (0.062 * arm_r * s, 0.060 * arm_r * s, 0.056 * arm_r * s),
            sl_col, {"Chest": 0.45, sh_b: 0.30, ua_b: 0.25}, subdiv=2, smooth=True,
        )
        arm_fore_col = skin if bare_chest else sl_col
        mb.add_limb([
            ((sx * (sw - 0.028 * s), hy, z_sh - 0.01 * s),               0.064 * arm_r * s, 0.062 * arm_r * s, {"Chest": 0.5, sh_b: 0.5}),
            ((sx * (sw + 0.004 * s), hy + 0.005 * s, z_sh - 0.065 * s * torso_ratio), 0.060 * arm_r * s, 0.058 * arm_r * s, {sh_b: 0.25, ua_b: 0.75}),
            ((sx * (sw + 0.018 * s), hy + 0.012 * s, (z_sh + z_elb) * 0.5), 0.056 * arm_r * s, 0.054 * arm_r * s, {ua_b: 1.0}),
            ((sx * (sw + 0.025 * s), hy + 0.015 * s, z_elb),             0.049 * arm_r * s, 0.049 * arm_r * s, {ua_b: 0.5, fa_b: 0.5}),
            ((sx * (sw + 0.030 * s), hy + 0.002 * s, (z_elb + z_wri) * 0.5), 0.047 * arm_r * s, 0.046 * arm_r * s, {fa_b: 1.0}),
            ((sx * (sw + 0.035 * s), hy - 0.020 * s, z_wri),             0.038 * arm_r * s, 0.036 * arm_r * s, {fa_b: 0.75, ha_b: 0.25}),
        ], color=sl_col, ring_colors=[sl_col, sl_col, arm_fore_col, arm_fore_col, arm_fore_col], n_sides=10, cap_start=True, cap_end=True, smooth=True)

        hw_m = {ha_b: 1.0}
        hand_x = sx * (sw + 0.035 * s)
        mb.add_loft([
            {"c": (hand_x, hy - 0.020 * s, z_wri),                "rx": 0.036 * arm_r * s, "ry": 0.038 * arm_r * s, "n": 10, "w": hw_m},
            {"c": (hand_x, hy - 0.032 * s, (z_wri + z_hand) * 0.5), "rx": 0.039 * arm_r * s, "ry": 0.044 * arm_r * s, "n": 10, "w": hw_m},
            {"c": (hand_x, hy - 0.040 * s, z_hand),               "rx": 0.027 * arm_r * s, "ry": 0.032 * arm_r * s, "n": 10, "w": hw_m},
        ], color=ha_col, cap_bottom=True, cap_top=True, smooth=True)
        mb.add_lobe(
            (hand_x - sx * 0.026 * s, hy - 0.050 * s, (z_wri + z_hand) * 0.52),
            (0.015 * arm_r * s, 0.018 * arm_r * s, 0.026 * s),
            shade_srgb(ha_col, 0.94), hw_m, subdiv=1, smooth=True,
        )

    # Pelvis & Legs
    mb.add_loft([
        {"c": (0, 0.0, z_hip - 0.07 * s * leg_ratio), "rx": hip_w * s,           "ry": 0.102 * s, "n": 12, "rot": math.pi / 12, "w": {"Pelvis": 1.0}},
        {"c": (0, 0.0, z_hip + 0.02 * s * leg_ratio), "rx": (hip_w + 0.008) * s, "ry": 0.108 * s, "n": 12, "rot": math.pi / 12, "w": {"Pelvis": 1.0}},
        {"c": (0, 0.0, z_hip + 0.09 * s * leg_ratio), "rx": (hip_w - 0.006) * s, "ry": 0.100 * s, "n": 12, "rot": math.pi / 12, "w": {"Pelvis": 0.8, "Spine": 0.2}},
    ], color=legs, cap_bottom=True, cap_top=True, smooth=True)

    cuff_c = shade_srgb(boots, 1.12)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        th_b, sh_b, ft_b = f"Thigh_{side}", f"Shin_{side}", f"Foot_{side}"
        bx = sx * hx
        mb.add_limb([
            ((bx, 0.0, z_hip),                               0.088 * leg_r * s, 0.090 * leg_r * s, {"Pelvis": 0.35, th_b: 0.65}),
            ((bx, -0.006 * s, (z_hip + z_knee) * 0.5),       0.076 * leg_r * s, 0.078 * leg_r * s, {th_b: 1.0}),
            ((bx, -0.012 * s, z_knee),                       0.062 * leg_r * s, 0.065 * leg_r * s, {th_b: 0.5, sh_b: 0.5}),
            ((bx,  0.003 * s, (z_knee + z_ankle) * 0.62),    0.062 * leg_r * s, 0.064 * leg_r * s, {sh_b: 1.0}),
            ((bx,  0.008 * s, z_ankle + 0.09 * s * leg_ratio), 0.046 * leg_r * s, 0.048 * leg_r * s, {sh_b: 1.0}),
        ], color=legs, n_sides=10, cap_start=True, cap_end=True, smooth=True)

        # Boots flush at Z = 0.00
        mb.add_loft([
            {"c": (bx, 0.008 * s, z_ankle - 0.02 * s * leg_ratio), "rx": 0.050 * leg_r * s, "ry": 0.055 * leg_r * s, "n": 10, "w": {sh_b: 0.3, ft_b: 0.7}},
            {"c": (bx, 0.008 * s, z_ankle + 0.08 * s * leg_ratio), "rx": 0.052 * leg_r * s, "ry": 0.054 * leg_r * s, "n": 10, "w": {sh_b: 0.9, ft_b: 0.1}},
            {"c": (bx, 0.006 * s, z_ankle + 0.13 * s * leg_ratio), "rx": (0.060 if boot_cuff else 0.052) * leg_r * s, "ry": (0.062 if boot_cuff else 0.054) * leg_r * s, "n": 10, "w": {sh_b: 1.0}},
        ], color=boots, ring_colors=[boots, cuff_c if boot_cuff else boots], cap_bottom=False, cap_top=True, smooth=True)
        fw = {ft_b: 1.0}
        fw_x = 0.050 * leg_r * s
        mb.add_loft([
            ([(bx - fw_x,        0.064 * s, 0.000), (bx + fw_x,        0.064 * s, 0.000),
              (bx + fw_x * 1.06, -0.055 * s, 0.000), (bx + fw_x * 0.72, -0.168 * s, 0.003 * s),
              (bx - fw_x * 0.72, -0.168 * s, 0.003 * s), (bx - fw_x * 1.06, -0.055 * s, 0.000)], fw),
            ([(bx - fw_x * 0.90,  0.054 * s, 0.088 * s * leg_ratio), (bx + fw_x * 0.90,  0.054 * s, 0.088 * s * leg_ratio),
              (bx + fw_x * 0.94, -0.045 * s, 0.072 * s * leg_ratio), (bx + fw_x * 0.56, -0.155 * s, 0.040 * s * leg_ratio),
              (bx - fw_x * 0.56, -0.155 * s, 0.040 * s * leg_ratio), (bx - fw_x * 0.94, -0.045 * s, 0.072 * s * leg_ratio)], fw),
        ], color=boots, cap_bottom=True, cap_top=True, smooth=True)

    return {
        "z_hip": z_hip, "z_knee": z_knee, "z_ankle": z_ankle,
        "z_spine": z_spine, "z_chest": z_chest, "z_neck": z_neck,
        "z_head0": z_head0, "z_sh": z_sh, "z_elb": z_elb, "z_wri": z_wri, "z_hand": z_hand,
        "hy": hy, "hy_h": hy_h, "sw": sw, "hx": hx, "hs": hs,
    }


def add_vertical_cape_geom(mb: MonsterMeshBuilder, origin=(0, 0, 0), s=1.0, color="#1A1A20", inner_color=None, trim_color=None, length=1.02, width_top=0.20, width_bot=0.29, weights=None):
    """Gracefully pleated vertical HDOS cloak hanging straight down Cape_Back (zero surfboard bug!)."""
    ox, oy, oz = origin
    c_out = hex_to_srgb(color) if isinstance(color, str) else color
    c_in = (hex_to_srgb(inner_color) if isinstance(inner_color, str) else inner_color) if inner_color else shade_srgb(c_out, 0.82)
    c_tr = (hex_to_srgb(trim_color) if isinstance(trim_color, str) else trim_color) if trim_color else shade_srgb(c_out, 0.88)

    # Vertical drape along -Z with gentle realistic +Y sway of only 0.08m at hem
    sections = [
        ( 0.00 * s,           width_top * s, 0.00 * s, 0.020 * s),
        (-0.22 * length * s,  (width_top + 0.025) * s, 0.025 * s, 0.018 * s),
        (-0.52 * length * s,  (width_top + 0.055) * s, 0.052 * s, 0.016 * s),
        (-0.80 * length * s,  (width_bot - 0.015) * s, 0.072 * s, 0.015 * s),
        (-1.00 * length * s,  width_bot * s, 0.085 * s, 0.012 * s),
    ]
    rings = []
    for dz, hw, by, th in sections:
        pts = [
            (ox - hw,        oy + by - 0.01 * s, oz + dz),
            (ox - hw * 0.45, oy + by - th,       oz + dz),
            (ox,             oy + by - th * 0.5, oz + dz),
            (ox + hw * 0.45, oy + by - th,       oz + dz),
            (ox + hw,        oy + by - 0.01 * s, oz + dz),
            (ox + hw * 0.50, oy + by + th,       oz + dz),
            (ox,             oy + by + th * 1.4, oz + dz),
            (ox - hw * 0.50, oy + by + th,       oz + dz),
        ]
        rings.append((pts, weights))

    def cape_side_color(fc, ri, i, n):
        # Indices 0..3 face inward (-Y toward back), indices 4..7 face outward (+Y)
        if ri == len(sections) - 2 and trim_color is not None:
            return c_tr
        if i in (0, 1, 2, 3):
            return c_in
        return c_out

    mb.add_loft(rings, color=c_out, cap_bottom=True, cap_top=True, smooth=True, color_fn=cape_side_color)
    mb.add_wedge((ox, oy - 0.015 * s, oz + 0.012 * s), (width_top * 1.85 * s, 0.062 * s, 0.038 * s), taper_top=(0.88, 0.8), color=c_tr, weights=weights, smooth=True)


def add_hair_short_geom(mb: MonsterMeshBuilder, z0: float, s: float, color, weights=None, hy=0.0):
    mb.add_loft([
        {"c": (0, hy + 0.018 * s, z0 + 0.115 * s), "rx": 0.095 * s, "ry": 0.100 * s, "n": 12, "rot": math.pi / 12, "w": weights, "front_y": 0.85, "back_y": 1.15},
        {"c": (0, hy + 0.006 * s, z0 + 0.168 * s), "rx": 0.099 * s, "ry": 0.113 * s, "n": 12, "rot": math.pi / 12, "w": weights, "front_y": 1.02, "back_y": 1.08},
        {"c": (0, hy + 0.004 * s, z0 + 0.220 * s), "rx": 0.093 * s, "ry": 0.107 * s, "n": 12, "rot": math.pi / 12, "w": weights},
        {"c": (0, hy + 0.006 * s, z0 + 0.260 * s), "rx": 0.056 * s, "ry": 0.068 * s, "n": 12, "rot": math.pi / 12, "w": weights},
    ], color=color, cap_bottom=True, cap_top=True, smooth=True)
    mb.add_wedge(
        (0.0, hy - 0.095 * s, z0 + 0.180 * s), (0.125 * s, 0.036 * s, 0.034 * s),
        taper_top=(0.82, 0.75), color=color, weights=weights, rot_euler=(math.radians(-18), 0, 0), smooth=True,
    )


def author_humanoid_4_clips(arm_obj, scale=1.0, attack_style="slash", hunch_pitch=0.0, heavy=False, has_tail=False, has_cloak_wings=False):
    """Author crisp tick-synced 30 FPS idle, walk, attack, death clips for humanoid monsters."""
    s = scale
    hp = hunch_pitch
    t_idle_a = {"Tail_1": (-10, 0, 18), "Tail_2": (18, 0, 24), "Tail_3": (22, 0, 20)} if has_tail else {}
    t_idle_b = {"Tail_1": (-14, 0, -18), "Tail_2": (22, 0, -24), "Tail_3": (18, 0, -22)} if has_tail else {}
    t_walk_a = {"Tail_1": (-16, 0, 24), "Tail_2": (18, 0, -20), "Tail_3": (20, 0, 22)} if has_tail else {}
    t_walk_b = {"Tail_1": (-16, 0, -24), "Tail_2": (18, 0, 20), "Tail_3": (20, 0, -22)} if has_tail else {}
    cw_rest = {"Cloak_L": (0, 10, -8), "Cloak_R": (0, -10, 8)} if has_cloak_wings else {}
    cw_breathe = {"Cloak_L": (0, 2, -2), "Cloak_R": (0, -2, 2)} if has_cloak_wings else {}
    cw_flare = {"Cloak_L": (6, -42, 34), "Cloak_R": (6, 42, -34)} if has_cloak_wings else {}
    cw_wrap = {"Cloak_L": (-12, 22, -26), "Cloak_R": (-12, -22, 26)} if has_cloak_wings else {}

    # Natural relaxed arms hanging down at sides + lively breathing, shoulder heave & alert weight-shift (ZERO zombie arms!)
    idle_a = {
        "Pelvis": up_rot(1 + hp * 0.15, -2, -4),
        "Spine": up_rot(2 + hp * 0.55, 1, 2),
        "Chest": up_rot(2 + hp * 0.25, 0, 2),
        "Head": up_rot(-hp * 0.65 - 1, 0, 6),
        "Shoulder_L": up_rot(0, 0, 0), "Shoulder_R": up_rot(0, 0, 0),
        "UpperArm_R": limb_R(3, 5, 0), "Forearm_R": limb_R(12, -3, 0),
        "UpperArm_L": limb_L(3, 5, 0), "Forearm_L": limb_L(12, -3, 0),
        "Thigh_L": limb_L(7 if hp > 0 else 4, 3, 0), "Shin_L": limb_L(-11 if hp > 0 else -7, 0, 0),
        "Thigh_R": limb_R(4 if hp > 0 else 2, 3, 0), "Shin_R": limb_R(-7 if hp > 0 else -4, 0, 0),
        "Cape_Back": cape_rot(3, -3),
        **t_idle_a, **cw_rest,
    }
    idle_b = dict(idle_a)
    idle_b.update({
        "Pelvis": up_rot(-1 + hp * 0.15, 2, 4),
        "Spine": up_rot(-4 + hp * 0.55, -2, -4),
        "Chest": up_rot(-5 + hp * 0.25, 0, -3),
        "Head": up_rot(-hp * 0.65 - 5, 2, -13),
        "Shoulder_L": up_rot(0, 5, 0), "Shoulder_R": up_rot(0, -5, 0),
        "UpperArm_R": limb_R(6, 7, 0), "Forearm_R": limb_R(17, -4, 0),
        "UpperArm_L": limb_L(6, 7, 0), "Forearm_L": limb_L(17, -4, 0),
        "Thigh_L": limb_L(4 if hp > 0 else 2, 3, 0), "Shin_L": limb_L(-7 if hp > 0 else -4, 0, 0),
        "Thigh_R": limb_R(7 if hp > 0 else 5, 3, 0), "Shin_R": limb_R(-11 if hp > 0 else -8, 0, 0),
        "Cape_Back": cape_rot(9, 4),
        **t_idle_b, **cw_breathe,
    })
    author_action(arm_obj, "idle", 72, [
        (0,  idle_a, {"Pelvis": (-0.010 * s, 0, -0.014 * s)}),
        (36, idle_b, {"Pelvis": ( 0.012 * s, 0,  0.024 * s)}),
        (72, idle_a, {"Pelvis": (-0.010 * s, 0, -0.014 * s)}),
    ])

    wf = 42 if heavy else 36
    q1, q2, q3 = wf // 4, wf // 2, (3 * wf) // 4
    sw_l = 24 if heavy else 28
    wL = {
        "Pelvis": up_rot(3 + hp * 0.2, 4 if heavy else 2, 9),
        "Spine": up_rot(4 + hp * 0.55, -2, -7),
        "Head": up_rot(-hp * 0.65, 0, 0),
        "Thigh_L": limb_L(sw_l, 3, 0), "Shin_L": limb_L(-10, 0, 0), "Foot_L": limb_L(12, 0, 0),
        "Thigh_R": limb_R(-sw_l * 0.85, 3, 0), "Shin_R": limb_R(-20, 0, 0), "Foot_R": limb_R(-16, 0, 0),
        "UpperArm_R": limb_R(28, 7, 0), "Forearm_R": limb_R(34, -5, 0),
        "UpperArm_L": limb_L(-18, 7, 0), "Forearm_L": limb_L(28, -8, 0),
        "Cape_Back": cape_rot(8, -3),
        **t_walk_a, **cw_rest,
    }
    wP1 = {
        "Pelvis": up_rot(2 + hp * 0.2, 0, 0), "Spine": up_rot(3 + hp * 0.55, 0, 0), "Head": up_rot(-hp * 0.65, 0, 0),
        "Thigh_L": limb_L(5, 3, 0), "Shin_L": limb_L(-6, 0, 0),
        "Thigh_R": limb_R(10, 3, 0), "Shin_R": limb_R(-46, 0, 0),
        "UpperArm_R": limb_R(6, 7, 0), "Forearm_R": limb_R(30, -5, 0),
        "UpperArm_L": limb_L(6, 7, 0), "Forearm_L": limb_L(32, -8, 0),
        "Cape_Back": cape_rot(6, 0), **cw_breathe,
    }
    wR = {
        "Pelvis": up_rot(3 + hp * 0.2, -4 if heavy else -2, -9),
        "Spine": up_rot(4 + hp * 0.55, 2, 7),
        "Head": up_rot(-hp * 0.65, 0, 0),
        "Thigh_R": limb_R(sw_l, 3, 0), "Shin_R": limb_R(-10, 0, 0), "Foot_R": limb_R(12, 0, 0),
        "Thigh_L": limb_L(-sw_l * 0.85, 3, 0), "Shin_L": limb_L(-20, 0, 0), "Foot_L": limb_L(-16, 0, 0),
        "UpperArm_L": limb_L(28, 7, 0), "Forearm_L": limb_L(36, -8, 0),
        "UpperArm_R": limb_R(-18, 7, 0), "Forearm_R": limb_R(26, -5, 0),
        "Cape_Back": cape_rot(8, 3),
        **t_walk_b, **cw_rest,
    }
    wP2 = {
        "Pelvis": up_rot(2 + hp * 0.2, 0, 0), "Spine": up_rot(3 + hp * 0.55, 0, 0), "Head": up_rot(-hp * 0.65, 0, 0),
        "Thigh_R": limb_R(5, 3, 0), "Shin_R": limb_R(-6, 0, 0),
        "Thigh_L": limb_L(10, 3, 0), "Shin_L": limb_L(-46, 0, 0),
        "UpperArm_R": limb_R(6, 7, 0), "Forearm_R": limb_R(30, -5, 0),
        "UpperArm_L": limb_L(6, 7, 0), "Forearm_L": limb_L(32, -8, 0),
        "Cape_Back": cape_rot(6, 0), **cw_breathe,
    }
    author_action(arm_obj, "walk", wf, [
        (0,  wL,  {"Pelvis": ( 0.015 * s, 0, -0.024 * s)}),
        (q1, wP1, {"Pelvis": ( 0.000,     0,  0.028 * s)}),
        (q2, wR,  {"Pelvis": (-0.015 * s, 0, -0.024 * s)}),
        (q3, wP2, {"Pelvis": ( 0.000,     0,  0.028 * s)}),
        (wf, wL,  {"Pelvis": ( 0.015 * s, 0, -0.024 * s)}),
    ])

    if attack_style == "crush":
        a_up = {
            "Spine": up_rot(-14 + hp * 0.4, 0, -10), "Head": up_rot(-8, 0, 10),
            "UpperArm_R": limb_R(152, 22, 0), "Forearm_R": limb_R(28, -10, 0),
            "UpperArm_L": limb_L(118, 12, 0), "Forearm_L": limb_L(48, -16, 0),
            "Thigh_L": limb_L(14, 8, 0), "Shin_L": limb_L(-18, 0, 0),
            "Cape_Back": cape_rot(10, 0),
        }
        a_hit = {
            "Pelvis": up_rot(14, 0, 10), "Spine": up_rot(32 + hp * 0.5, 0, 14), "Head": up_rot(-16, 0, -10),
            "UpperArm_R": limb_R(24, 4, 0), "Forearm_R": limb_R(14, 0, 0), "Hand_R": limb_R(-30, 0, 0),
            "UpperArm_L": limb_L(-14, 24, 0), "Forearm_L": limb_L(36, 0, 0),
            "Thigh_L": limb_L(32, 10, 0), "Shin_L": limb_L(-42, 0, 0),
            "Thigh_R": limb_R(20, 10, 0), "Shin_R": limb_R(-34, 0, 0),
            "Cape_Back": cape_rot(14, 0),
        }
        author_action(arm_obj, "attack", 30, [
            (0, idle_a, {"Pelvis": (0, 0, 0)}),
            (10, a_up,  {"Pelvis": (0, 0.06 * s, 0.04 * s)}),
            (16, a_hit, {"Pelvis": (0, -0.14 * s, -0.11 * s)}),
            (21, a_hit, {"Pelvis": (0, -0.10 * s, -0.09 * s)}),
            (30, idle_a, {"Pelvis": (0, 0, 0)}),
        ])
    elif attack_style == "vampire_claw":
        a_rear = {
            "Spine": up_rot(-16, 0, -8), "Head": up_rot(-18, 0, 6),
            "UpperArm_R": limb_R(118, 62, 0), "Forearm_R": limb_R(46, -12, 0),
            "UpperArm_L": limb_L(118, 62, 0), "Forearm_L": limb_L(46, -12, 0),
            "Cape_Back": cape_rot(14, 0),
            **cw_flare,
        }
        a_swipe = {
            "Pelvis": up_rot(12, 0, 8), "Spine": up_rot(30, 0, 14), "Head": up_rot(-10, 0, -8),
            "UpperArm_R": limb_R(64, -38, 0), "Forearm_R": limb_R(24, -22, 0),
            "UpperArm_L": limb_L(64, -38, 0), "Forearm_L": limb_L(24, -22, 0),
            "Thigh_L": limb_L(28, 8, 0), "Shin_L": limb_L(-32, 0, 0),
            "Cape_Back": cape_rot(12, 0),
            **cw_flare,
        }
        author_action(arm_obj, "attack", 30, [
            (0,  idle_a,  {"Pelvis": (0, 0, 0)}),
            (9,  a_rear,  {"Pelvis": (0, 0.07 * s, 0.08 * s)}),
            (15, a_swipe, {"Pelvis": (0, -0.18 * s, -0.06 * s)}),
            (21, a_swipe, {"Pelvis": (0, -0.12 * s, -0.04 * s)}),
            (30, idle_a,  {"Pelvis": (0, 0, 0)}),
        ])
    else:  # crisp melee sword/scimitar slash
        a_w = {
            "Spine": up_rot(-6, -4, -28), "Head": up_rot(4, 0, 26),
            "UpperArm_R": limb_R(122, 44, 0), "Forearm_R": limb_R(32, -10, 0),
            "UpperArm_L": limb_L(42, 16, 0), "Forearm_L": limb_L(66, -24, 0),
            "Cape_Back": cape_rot(8, 6),
        }
        a_h = {
            "Spine": up_rot(18, 6, 34), "Head": up_rot(-8, 0, -28),
            "UpperArm_R": limb_R(36, -34, 0), "Forearm_R": limb_R(18, -20, 0), "Hand_R": limb_R(-26, 0, 0),
            "UpperArm_L": limb_L(-14, 26, 0), "Forearm_L": limb_L(48, -10, 0),
            "Thigh_L": limb_L(26, 6, 0), "Shin_L": limb_L(-26, 0, 0),
            "Cape_Back": cape_rot(13, -8),
        }
        author_action(arm_obj, "attack", 27, [
            (0,  idle_a, {"Pelvis": (0, 0, 0)}),
            (8,  a_w,    {"Pelvis": (0, 0.05 * s, -0.02 * s)}),
            (13, a_h,    {"Pelvis": (0, -0.14 * s, -0.06 * s)}),
            (18, a_h,    {"Pelvis": (0, -0.10 * s, -0.04 * s)}),
            (27, idle_a, {"Pelvis": (0, 0, 0)}),
        ])

    # Dramatic grounded death fall (holds fallen pose cleanly at end)
    d_stagger = {
        "Pelvis": up_rot(-12, 6, -8), "Spine": up_rot(-22, 10, -10), "Head": up_rot(-26, 0, 0),
        "UpperArm_R": limb_R(46, 38, 0), "Forearm_R": limb_R(56, 0, 0),
        "UpperArm_L": limb_L(42, 34, 0), "Forearm_L": limb_L(60, 0, 0),
        "Thigh_L": limb_L(28, 8, 0), "Shin_L": limb_L(-42, 0, 0),
        "Thigh_R": limb_R(16, 8, 0), "Shin_R": limb_R(-30, 0, 0),
        "Cape_Back": cape_rot(10, 6),
        **cw_wrap,
    }
    d_flat = {
        "Root": up_rot(-88, 0, 8),
        "Spine": up_rot(-6, 4, 0), "Head": up_rot(12, 8, 12),
        "UpperArm_R": limb_R(16, 66, 0), "Forearm_R": limb_R(18, 0, 0),
        "UpperArm_L": limb_L(12, 58, 0), "Forearm_L": limb_L(22, 0, 0),
        "Thigh_L": limb_L(8, 14, 0), "Shin_L": limb_L(-14, 0, 0),
        "Thigh_R": limb_R(4, 10, 0), "Shin_R": limb_R(-10, 0, 0),
        "Cape_Back": cape_rot(4, 0),
        **cw_wrap,
    }
    author_action(arm_obj, "death", 48, [
        (0,  idle_a,    {"Root": (0, 0, 0), "Pelvis": (0, 0, 0)}),
        (12, d_stagger, {"Root": (0, 0.08 * s, 0), "Pelvis": (0, 0, -0.14 * s)}),
        (30, d_flat,    {"Root": (0, 0.45 * s, 0.14 * s), "Pelvis": (0, 0, 0)}),
        (48, d_flat,    {"Root": (0, 0.45 * s, 0.14 * s), "Pelvis": (0, 0, 0)}),
    ])


# ==============================================================================
# 1. IMP (0.95m mischievous crimson horned imp w/ pointed tail, yellow eyes & crouch)
# ==============================================================================
def build_imp_glb():
    clear_scene()
    s = 0.486  # head top ~0.84m, curved demon horn tips ~0.95m exact!
    arm_obj = create_armature(
        "ImpRig",
        make_human_bone_defs(
            scale=s, shoulder_w=0.22, hip_x=0.11, hunch_y=-0.06,
            leg_ratio=0.92, torso_ratio=1.00, tail_bones=True,
        ),
    )
    mb = MonsterMeshBuilder("Imp_Body")
    mb_eye = MonsterMeshBuilder("Imp_Eyes")
    mb_metal = MonsterMeshBuilder("Imp_Metal")

    c_red = "#C82020"
    c_red_d = "#861014"
    c_belly = "#DE4236"
    c_horn = "#221E24"
    c_cloth = "#3B2618"
    c_fang = "#F6F0DC"

    hy = -0.06 * s
    z_hip = 0.86 * s * 0.92
    z_knee = 0.46 * s * 0.92
    z_ankle = 0.10 * s * 0.92
    z_spine = z_hip + 0.16 * s
    z_chest = z_spine + 0.20 * s
    z_neck = z_chest + 0.22 * s
    z_head0 = z_neck + 0.07 * s
    z_sh = z_neck - 0.04 * s
    z_elb = z_sh - 0.27 * s
    z_wri = z_elb - 0.25 * s
    z_hand = z_wri - 0.10 * s

    # Wiry mischievous pot-bellied crimson torso
    mb.add_loft([
        {"c": (0, 0.0, z_hip - 0.04 * s),        "rx": 0.175 * s, "ry": 0.130 * s, "n": 12, "w": {"Pelvis": 1.0}},
        {"c": (0, -0.02 * s, z_spine + 0.02 * s), "rx": 0.195 * s, "ry": 0.155 * s, "n": 12, "w": {"Pelvis": 0.35, "Spine": 0.65}, "front_y": 1.24},
        {"c": (0, hy * 0.5, z_chest),            "rx": 0.215 * s, "ry": 0.145 * s, "n": 12, "w": {"Spine": 0.3, "Chest": 0.7}},
        {"c": (0, hy, z_sh + 0.02 * s),          "rx": 0.245 * s, "ry": 0.145 * s, "n": 12, "w": {"Chest": 1.0}},
        {"c": (0, hy, z_neck + 0.02 * s),        "rx": 0.125 * s, "ry": 0.105 * s, "n": 12, "w": {"Chest": 0.5, "Neck": 0.5}},
    ], color=c_red, ring_colors=[c_cloth, c_belly, c_red, c_red], cap_bottom=True, cap_top=True, smooth=True)

    # Tattered dark leather imp loincloth flaps + brass buckle
    for sy in (-1.0, 1.0):
        mb.add_wedge(
            (0.0, sy * 0.135 * s, z_hip - 0.12 * s), (0.20 * s, 0.032 * s, 0.22 * s),
            taper_top=(1.15, 0.85), color=c_cloth, weights={"Pelvis": 1.0}, smooth=True,
        )
    mb_metal.add_wedge((0.0, -0.150 * s, z_hip + 0.04 * s), (0.075 * s, 0.032 * s, 0.065 * s), color="#DFA82C", weights={"Pelvis": 1.0}, smooth=False)

    # Expressive oversized mischievous Imp head!
    hw = {"Head": 1.0}
    hy_h = hy * 1.15
    hs = 1.24 * s
    mb.add_loft([
        {"c": (0, hy_h - 0.045 * hs, z_head0 - 0.01 * hs), "rx": 0.042 * hs, "ry": 0.056 * hs, "n": 12, "w": hw, "front_y": 1.20},
        {"c": (0, hy_h - 0.022 * hs, z_head0 + 0.05 * hs), "rx": 0.095 * hs, "ry": 0.108 * hs, "n": 12, "w": hw, "front_y": 1.15},
        {"c": (0, hy_h - 0.010 * hs, z_head0 + 0.12 * hs), "rx": 0.118 * hs, "ry": 0.122 * hs, "n": 12, "w": hw, "front_y": 1.08},
        {"c": (0, hy_h + 0.004 * hs, z_head0 + 0.19 * hs), "rx": 0.110 * hs, "ry": 0.115 * hs, "n": 12, "w": hw},
        {"c": (0, hy_h + 0.010 * hs, z_head0 + 0.24 * hs), "rx": 0.060 * hs, "ry": 0.070 * hs, "n": 12, "w": hw},
    ], color=c_red, cap_bottom=True, cap_top=True, smooth=True)

    # Pointed hooked imp nose & cheeky wide fanged grin
    mb.add_limb([
        ((0.0, hy_h - 0.11 * hs, z_head0 + 0.115 * hs), 0.026 * hs, 0.024 * hs, hw),
        ((0.0, hy_h - 0.17 * hs, z_head0 + 0.095 * hs), 0.016 * hs, 0.014 * hs, hw),
        ((0.0, hy_h - 0.18 * hs, z_head0 + 0.072 * hs), 0.008 * hs, 0.008 * hs, hw),
    ], color=c_red_d, n_sides=8, smooth=True)
    mb.add_quad_patch(
        (-0.062 * hs, hy_h - 0.118 * hs, z_head0 + 0.044 * hs),
        ( 0.062 * hs, hy_h - 0.118 * hs, z_head0 + 0.044 * hs),
        ( 0.056 * hs, hy_h - 0.118 * hs, z_head0 + 0.064 * hs),
        (-0.056 * hs, hy_h - 0.118 * hs, z_head0 + 0.064 * hs),
        color="#260808", weights=hw, ao_strength=0.05,
    )
    for sx in (-1.0, 1.0):
        # Cheeky sharp fangs
        mb.add_wedge(
            (sx * 0.036 * hs, hy_h - 0.122 * hs, z_head0 + 0.052 * hs),
            (0.014 * hs, 0.014 * hs, 0.030 * hs), taper_top=(0.15, 0.15),
            color=c_fang, weights=hw, rot_euler=(math.radians(180), 0, 0), smooth=False,
        )
        # Long swept-back pointed devil ears
        mb.add_limb([
            ((sx * 0.105 * hs, hy_h + 0.00 * hs, z_head0 + 0.115 * hs), 0.032 * hs, 0.038 * hs, hw),
            ((sx * 0.210 * hs, hy_h + 0.06 * hs, z_head0 + 0.165 * hs), 0.022 * hs, 0.022 * hs, hw),
            ((sx * 0.300 * hs, hy_h + 0.13 * hs, z_head0 + 0.205 * hs), 0.007 * hs, 0.007 * hs, hw),
        ], color=c_red, n_sides=8, smooth=True)
        # Iconic curved black Imp horns reaching ~0.96m!
        mb.add_limb([
            ((sx * 0.058 * hs, hy_h - 0.025 * hs, z_head0 + 0.205 * hs), 0.034 * hs, 0.034 * hs, hw),
            ((sx * 0.115 * hs, hy_h - 0.005 * hs, z_head0 + 0.285 * hs), 0.026 * hs, 0.026 * hs, hw),
            ((sx * 0.145 * hs, hy_h + 0.045 * hs, z_head0 + 0.355 * hs), 0.015 * hs, 0.015 * hs, hw),
            ((sx * 0.118 * hs, hy_h + 0.035 * hs, z_head0 + 0.415 * hs), 0.005 * hs, 0.005 * hs, hw),
        ], color=c_horn, n_sides=10, smooth=True)
        # Sly furrowed crimson brows
        mb.add_wedge(
            (sx * 0.048 * hs, hy_h - 0.125 * hs, z_head0 + 0.154 * hs),
            (0.056 * hs, 0.024 * hs, 0.018 * hs), color=c_red_d, weights=hw,
            rot_euler=(0, sx * math.radians(20), 0), smooth=True,
        )
        # Bright glowing mischievous yellow Imp eyes!
        mb_eye.add_lobe(
            (sx * 0.046 * hs, hy_h - 0.118 * hs, z_head0 + 0.124 * hs),
            (0.026 * hs, 0.018 * hs, 0.020 * hs), "#FFE628", hw, subdiv=2, smooth=True, ao_strength=0.02,
        )

    # Nimble clawed Imp limbs & dark cloven hooves
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa, ha, th, sh, ft = f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}", f"Thigh_{side}", f"Shin_{side}", f"Foot_{side}"
        mb.add_limb([
            ((sx * 0.21 * s, hy, z_sh),               0.072 * s, 0.070 * s, {"Chest": 0.35, ua: 0.65}),
            ((sx * 0.245 * s, hy + 0.015 * s, z_elb), 0.056 * s, 0.056 * s, {ua: 0.5, fa: 0.5}),
            ((sx * 0.255 * s, hy - 0.02 * s, z_wri),  0.048 * s, 0.048 * s, {fa: 0.75, ha: 0.25}),
            ((sx * 0.255 * s, hy - 0.04 * s, z_hand), 0.054 * s, 0.060 * s, {ha: 1.0}),
        ], color=c_red, n_sides=10, smooth=True)
        for oy in (-0.022, 0.0, 0.022):
            mb.add_wedge(
                (sx * 0.255 * s, hy - (0.045 + oy) * s, z_hand - 0.045 * s),
                (0.014 * s, 0.018 * s, 0.078 * s), taper_top=(0.15, 0.15),
                color=c_horn, weights={ha: 1.0}, rot_euler=(math.radians(172), 0, 0), smooth=False,
            )
        mb.add_limb([
            ((sx * 0.11 * s, 0.0, z_hip),         0.088 * s, 0.092 * s, {"Pelvis": 0.3, th: 0.7}),
            ((sx * 0.12 * s, -0.025 * s, z_knee), 0.068 * s, 0.072 * s, {th: 0.5, sh: 0.5}),
            ((sx * 0.11 * s,  0.025 * s, z_ankle), 0.052 * s, 0.056 * s, {sh: 1.0}),
        ], color=c_red, n_sides=10, smooth=True)
        mb.add_wedge(
            (sx * 0.11 * s, -0.045 * s, 0.042 * s), (0.095 * s, 0.175 * s, 0.084 * s),
            taper_top=(0.72, 0.76), color=c_horn, weights={ft: 1.0}, smooth=True,
        )

    # Long sinuous pointed spade-tipped crimson Imp tail!
    mb.add_limb([
        ((0.0, 0.10 * s, z_hip - 0.02 * s), 0.040 * s, 0.040 * s, {"Pelvis": 0.3, "Tail_1": 0.7}),
        ((0.0, 0.36 * s, z_hip - 0.10 * s), 0.028 * s, 0.028 * s, {"Tail_1": 0.5, "Tail_2": 0.5}),
        ((0.0, 0.64 * s, z_hip + 0.02 * s), 0.020 * s, 0.020 * s, {"Tail_2": 0.5, "Tail_3": 0.5}),
        ((0.0, 0.84 * s, z_hip + 0.24 * s), 0.012 * s, 0.012 * s, {"Tail_3": 1.0}),
    ], color=c_red_d, n_sides=10, smooth=True)
    # Crisp spade arrow tip on tail
    mb.add_wedge(
        (0.0, 0.90 * s, z_hip + 0.31 * s), (0.115 * s, 0.165 * s, 0.034 * s),
        taper_top=(0.12, 0.12), color=c_horn, weights={"Tail_3": 1.0},
        rot_euler=(math.radians(48), 0, 0), smooth=False,
    )

    mb.finalize(make_hdos_material("HDOS_Imp_Matte", pbr="matte"), arm_obj)
    mb_metal.finalize(make_hdos_material("HDOS_Imp_Metal", pbr="gold"), arm_obj)
    mb_eye.finalize(make_hdos_material("HDOS_Imp_Eyes", pbr="emissive", emissive_hex="#FFE628"), arm_obj)

    # Custom mischievous impish-crouch animations!
    crouch_a = {
        "Pelvis": up_rot(10, 0, 0), "Spine": up_rot(20, 0, 0), "Chest": up_rot(10, 0, 0),
        "Head": up_rot(-26, 4, 8),
        "UpperArm_R": limb_R(46, 18, 0), "Forearm_R": limb_R(76, -24, 0),
        "UpperArm_L": limb_L(46, 18, 0), "Forearm_L": limb_L(76, -24, 0),
        "Thigh_L": limb_L(34, 12, 0), "Shin_L": limb_L(-48, 0, 0), "Foot_L": limb_L(14, 0, 0),
        "Thigh_R": limb_R(32, 12, 0), "Shin_R": limb_R(-46, 0, 0), "Foot_R": limb_R(14, 0, 0),
        "Tail_1": (-10, 0, 22), "Tail_2": (18, 0, 28), "Tail_3": (24, 0, 32),
    }
    crouch_b = dict(crouch_a)
    crouch_b.update({
        "Spine": up_rot(24, 0, -6), "Head": up_rot(-28, -6, -14),
        "UpperArm_R": limb_R(56, 12, 0), "Forearm_R": limb_R(84, -30, 0),
        "UpperArm_L": limb_L(40, 22, 0), "Forearm_L": limb_L(68, -20, 0),
        "Tail_1": (-16, 0, -24), "Tail_2": (22, 0, -30), "Tail_3": (26, 0, -34),
    })
    author_action(arm_obj, "idle", 54, [
        (0,  crouch_a, {"Pelvis": (0, 0, -0.055)}),
        (18, crouch_b, {"Pelvis": (0, 0, -0.038)}),
        (36, crouch_a, {"Pelvis": (0, 0, -0.062)}),
        (54, crouch_a, {"Pelvis": (0, 0, -0.055)}),
    ])

    # Nimble scampering imp trot (18f = 1 tick)
    w_l = {
        "Pelvis": up_rot(12, 6, 12), "Spine": up_rot(22, -4, -10), "Head": up_rot(-24, 0, 0),
        "Thigh_L": limb_L(46, 12, 0), "Shin_L": limb_L(-34, 0, 0),
        "Thigh_R": limb_R(-22, 12, 0), "Shin_R": limb_R(-36, 0, 0),
        "UpperArm_R": limb_R(62, 22, 0), "Forearm_R": limb_R(56, -12, 0),
        "UpperArm_L": limb_L(-12, 24, 0), "Forearm_L": limb_L(64, -10, 0),
        "Tail_1": (-20, 0, 28), "Tail_2": (24, 0, -24), "Tail_3": (24, 0, 28),
    }
    w_r = {
        "Pelvis": up_rot(12, -6, -12), "Spine": up_rot(22, 4, 10), "Head": up_rot(-24, 0, 0),
        "Thigh_R": limb_R(46, 12, 0), "Shin_R": limb_R(-34, 0, 0),
        "Thigh_L": limb_L(-22, 12, 0), "Shin_L": limb_L(-36, 0, 0),
        "UpperArm_L": limb_L(62, 22, 0), "Forearm_L": limb_L(56, -12, 0),
        "UpperArm_R": limb_R(-12, 24, 0), "Forearm_R": limb_R(64, -10, 0),
        "Tail_1": (-20, 0, -28), "Tail_2": (24, 0, 24), "Tail_3": (24, 0, -28),
    }
    author_action(arm_obj, "walk", 18, [
        (0,  w_l, {"Pelvis": ( 0.015, 0, -0.055)}),
        (5,  crouch_a, {"Pelvis": (0, 0, -0.010)}),
        (9,  w_r, {"Pelvis": (-0.015, 0, -0.055)}),
        (14, crouch_a, {"Pelvis": (0, 0, -0.010)}),
        (18, w_l, {"Pelvis": ( 0.015, 0, -0.055)}),
    ])

    # Mischievous leaping claw-swipe attack (24f)
    imp_coil = dict(crouch_a)
    imp_coil.update({
        "Spine": up_rot(30, 0, 0),
        "UpperArm_R": limb_R(-20, 32, 0), "Forearm_R": limb_R(88, 0, 0),
        "UpperArm_L": limb_L(-20, 32, 0), "Forearm_L": limb_L(88, 0, 0),
        "Thigh_L": limb_L(54, 14, 0), "Shin_L": limb_L(-76, 0, 0),
        "Thigh_R": limb_R(54, 14, 0), "Shin_R": limb_R(-76, 0, 0),
        "Tail_1": (16, 0, 0), "Tail_2": (30, 0, 0),
    })
    imp_rake = {
        "Pelvis": up_rot(16, 0, 0), "Spine": up_rot(28, 0, 14), "Head": up_rot(-16, 0, -10),
        "UpperArm_R": limb_R(112, -24, 0), "Forearm_R": limb_R(18, -12, 0),
        "UpperArm_L": limb_L(102, -20, 0), "Forearm_L": limb_L(22, -12, 0),
        "Thigh_L": limb_L(-24, 10, 0), "Shin_L": limb_L(-12, 0, 0),
        "Thigh_R": limb_R(-24, 10, 0), "Shin_R": limb_R(-12, 0, 0),
        "Tail_1": (-32, 0, -28), "Tail_2": (26, 0, 34), "Tail_3": (28, 0, 36),
    }
    author_action(arm_obj, "attack", 24, [
        (0,  crouch_a, {"Pelvis": (0, 0, -0.055)}),
        (6,  imp_coil, {"Pelvis": (0, 0.05, -0.11)}),
        (12, imp_rake, {"Pelvis": (0, -0.18, 0.10)}),
        (17, imp_rake, {"Pelvis": (0, -0.12, 0.02)}),
        (24, crouch_a, {"Pelvis": (0, 0, -0.055)}),
    ])

    # Comical spinning flop death (45f)
    author_action(arm_obj, "death", 45, [
        (0,  crouch_a, {"Root": (0, 0, 0), "Pelvis": (0, 0, -0.055)}),
        (12, {"Root": up_rot(-26, 14, 90), "UpperArm_R": limb_R(120, 48, 0), "UpperArm_L": limb_L(120, 48, 0), "Tail_1": (-28, 0, 36)}, {"Root": (0, 0.04, 0.14), "Pelvis": (0, 0, 0)}),
        (28, {"Root": up_rot(-88, 0, 170), "UpperArm_R": limb_R(14, 72, 0), "UpperArm_L": limb_L(14, 72, 0), "Thigh_L": limb_L(20, 26, 0), "Thigh_R": limb_R(16, 22, 0), "Tail_1": (12, 0, 26), "Tail_2": (18, 0, 32)}, {"Root": (0, 0.18, 0.09), "Pelvis": (0, 0, 0)}),
        (45, {"Root": up_rot(-88, 0, 170), "UpperArm_R": limb_R(14, 72, 0), "UpperArm_L": limb_L(14, 72, 0), "Thigh_L": limb_L(20, 26, 0), "Thigh_R": limb_R(16, 22, 0), "Tail_1": (12, 0, 26), "Tail_2": (18, 0, 32)}, {"Root": (0, 0.18, 0.09), "Pelvis": (0, 0, 0)}),
    ])

    out = NPC_OUT_DIR / "imp.glb"
    export_glb(out)
    return out


# ==============================================================================
# 2. GIANT FROG (1.15m chunky Lumbridge Swamp green-and-cream spotted giant frog!)
# ==============================================================================
def build_giant_frog_glb():
    clear_scene()
    # Top of bulging golden eye domes sits right around Z = 1.14m!
    bones = [
        ("Root",       (0.0,  0.00, 0.00), (0.0,  0.00, 0.14), None,        None),
        ("Body",       (0.0,  0.14, 0.44), (0.0, -0.28, 0.72), "Root",      None),
        ("Throat",     (0.0, -0.36, 0.56), (0.0, -0.58, 0.50), "Body",      None),
        ("Head",       (0.0, -0.26, 0.78), (0.0, -0.68, 0.80), "Body",      None),
        ("Jaw",        (0.0, -0.30, 0.64), (0.0, -0.66, 0.62), "Head",      None),
        ("Tongue",     (0.0, -0.38, 0.68), (0.0, -0.46, 0.68), "Jaw",       None),
        ("FrontLeg_L", ( 0.34, -0.24, 0.52), ( 0.42, -0.36, 0.24), "Body",      None),
        ("FrontFoot_L", ( 0.42, -0.36, 0.24), ( 0.44, -0.48, 0.02), "FrontLeg_L", None),
        ("FrontLeg_R", (-0.34, -0.24, 0.52), (-0.42, -0.36, 0.24), "Body",      None),
        ("FrontFoot_R", (-0.42, -0.36, 0.24), (-0.44, -0.48, 0.02), "FrontLeg_R", None),
        ("HindThigh_L", ( 0.32,  0.22, 0.36), ( 0.50, -0.02, 0.46), "Body",      None),
        ("HindShin_L",  ( 0.50, -0.02, 0.46), ( 0.46,  0.34, 0.10), "HindThigh_L", None),
        ("HindFoot_L",  ( 0.46,  0.34, 0.10), ( 0.56, -0.06, 0.02), "HindShin_L", None),
        ("HindThigh_R", (-0.32,  0.22, 0.36), (-0.50, -0.02, 0.46), "Body",      None),
        ("HindShin_R",  (-0.50, -0.02, 0.46), (-0.46,  0.34, 0.10), "HindThigh_R", None),
        ("HindFoot_R",  (-0.46,  0.34, 0.10), (-0.56, -0.06, 0.02), "HindShin_R", None),
    ]
    arm_obj = create_armature("GiantFrogRig", bones)
    mb = MonsterMeshBuilder("GiantFrog_Body")
    mb_eye = MonsterMeshBuilder("GiantFrog_Eyes")

    c_green = "#4A822D"
    c_green_d = "#2B561A"
    c_spot = "#1F3F13"
    c_lime = "#6BA63E"
    c_cream = "#EAE0A8"
    c_cream_d = "#CFC286"
    c_gold = "#F6C820"
    c_pupil = "#121010"
    c_mouth = "#8E3440"
    c_tongue = "#DF5A70"

    bw = {"Body": 1.0}
    hw = {"Head": 1.0}
    jw = {"Jaw": 1.0}

    # Swamp spot pattern callback for organic Lumbridge giant frog skin!
    spot_centers = [
        Vector(( 0.00,  0.08, 0.80)), Vector(( 0.24,  0.18, 0.70)), Vector((-0.24,  0.16, 0.70)),
        Vector(( 0.18, -0.10, 0.86)), Vector((-0.18, -0.10, 0.86)), Vector(( 0.00,  0.34, 0.56)),
        Vector(( 0.34, -0.02, 0.54)), Vector((-0.34, -0.02, 0.54)), Vector(( 0.46,  0.12, 0.44)),
        Vector((-0.46,  0.12, 0.44)), Vector(( 0.00, -0.34, 0.94)),
    ]

    def frog_torso_color(fc, *_args):
        # Soft cream belly strictly on central underside; lush swamp green + dark spots above!
        if abs(fc.x) < 0.34 and fc.z < 0.38 + max(0.0, -fc.y) * 0.24:
            return c_cream if fc.z > 0.24 else c_cream_d
        for sc in spot_centers:
            if (fc - sc).length < 0.125:
                return c_spot
        if abs(fc.x) < 0.075 and fc.z > 0.58:
            return c_lime
        return c_green

    def frog_limb_color(fc, *_args):
        for sc in spot_centers:
            if (fc - sc).length < 0.12:
                return c_spot
        if fc.z < 0.16:
            return c_green_d
        return c_green

    # Chunky sloped amphibian torso w/ rounded rump (no flat rear cap!)
    mb.add_limb([
        ((0.0,  0.60, 0.26), 0.06, 0.06, bw),
        ((0.0,  0.54, 0.32), 0.24, 0.20, bw),
        ((0.0,  0.34, 0.44), 0.43, 0.32, bw),
        ((0.0,  0.08, 0.56), 0.48, 0.36, bw),
        ((0.0, -0.18, 0.68), 0.44, 0.32, {"Body": 0.7, "Head": 0.3}),
        ((0.0, -0.36, 0.74), 0.34, 0.23, {"Body": 0.2, "Head": 0.8}),
    ], color=c_green, n_sides=14, smooth=True, color_fn=frog_torso_color)

    # Raised dark swamp-wart spots across frog's back & flanks for unmistakable Lumbridge Swamp look!
    for sp_pos, sp_r in (
        (( 0.00,  0.08, 0.88), (0.085, 0.095, 0.032)),
        (( 0.24,  0.18, 0.72), (0.078, 0.085, 0.035)),
        ((-0.24,  0.18, 0.72), (0.078, 0.085, 0.035)),
        (( 0.16,  0.38, 0.58), (0.068, 0.072, 0.032)),
        ((-0.16,  0.38, 0.58), (0.068, 0.072, 0.032)),
        (( 0.22, -0.12, 0.84), (0.070, 0.075, 0.030)),
        ((-0.22, -0.12, 0.84), (0.070, 0.075, 0.030)),
    ):
        mb.add_lobe(sp_pos, sp_r, c_spot, bw, subdiv=2, smooth=True)

    # Big creamy inflatable vocal throat sac!
    mb.add_lobe(
        (0.0, -0.44, 0.50), (0.29, 0.24, 0.20), c_cream,
        {"Body": 0.25, "Throat": 0.75}, subdiv=2, smooth=True,
    )

    # Broad domed upper Frog head & wide snout
    mb.add_loft([
        {"c": (0.0, -0.36, 0.66), "rx": 0.34, "ry": 0.24, "n": 14, "w": hw, "front_y": 1.45},
        {"c": (0.0, -0.44, 0.76), "rx": 0.33, "ry": 0.26, "n": 14, "w": hw, "front_y": 1.38},
        {"c": (0.0, -0.44, 0.88), "rx": 0.27, "ry": 0.22, "n": 14, "w": hw, "front_y": 1.25},
        {"c": (0.0, -0.40, 0.96), "rx": 0.16, "ry": 0.14, "n": 14, "w": hw},
    ], color=c_green, cap_bottom=True, cap_top=True, smooth=True, color_fn=frog_torso_color)

    # Raised nostrils & dark mouth crease
    for sx in (-1.0, 1.0):
        mb.add_lobe((sx * 0.10, -0.71, 0.83), (0.032, 0.028, 0.024), c_green_d, hw, subdiv=1, smooth=True)
    # Articulated wide Lower Jaw (cream chin + rosy mouth interior)
    mb.add_loft([
        {"c": (0.0, -0.40, 0.56), "rx": 0.31, "ry": 0.21, "n": 12, "w": jw, "front_y": 1.35},
        {"c": (0.0, -0.42, 0.65), "rx": 0.32, "ry": 0.22, "n": 12, "w": jw, "front_y": 1.38},
    ], color=c_cream, top_color=c_mouth, cap_bottom=True, cap_top=True, smooth=True)

    # Tucked elastic pink Frog Tongue (expands forward during leaping attack!)
    mb.add_limb([
        ((0.0, -0.42, 0.66), 0.022, 0.015, {"Tongue": 1.0}),
        ((0.0, -0.50, 0.66), 0.024, 0.014, {"Tongue": 1.0}),
    ], color=c_tongue, n_sides=8, smooth=True)

    # Iconic BULGING GOLDEN FROG EYES perched high on twin raised green orbital sockets (~1.14m top!)
    for sx in (-1.0, 1.0):
        ex = sx * 0.21
        ey = -0.45
        ez = 1.00
        mb.add_lobe((ex, ey + 0.01, ez + 0.02), (0.125, 0.128, 0.128), c_green_d, hw, subdiv=2, smooth=True)
        mb_eye.add_lobe((ex + sx * 0.024, ey - 0.045, ez + 0.015), (0.096, 0.096, 0.098), c_gold, hw, subdiv=2, smooth=True, ao_strength=0.10)
        mb.add_lobe((ex + sx * 0.048, ey - 0.128, ez + 0.018), (0.052, 0.024, 0.022), c_pupil, hw, subdiv=2, smooth=True, ao_strength=0.02)

    # Stout Swamp-Green Front Legs + splayed webbed toes planted FLUSH at Z=0.0!
    for side, sx in (("L", 1.0), ("R", -1.0)):
        fl, ff = f"FrontLeg_{side}", f"FrontFoot_{side}"
        mb.add_limb([
            ((sx * 0.34, -0.24, 0.52), 0.125, 0.125, {"Body": 0.4, fl: 0.6}),
            ((sx * 0.42, -0.34, 0.26), 0.095, 0.095, {fl: 0.55, ff: 0.45}),
            ((sx * 0.44, -0.42, 0.08), 0.076, 0.080, {ff: 1.0}),
        ], color=c_green, n_sides=10, smooth=True, color_fn=frog_limb_color)
        mb.add_lobe((sx * 0.44, -0.46, 0.048), (0.095, 0.105, 0.046), c_green_d, {ff: 1.0}, subdiv=2, smooth=True)
        for ang in (-34, 0, 34):
            rad = math.radians(ang)
            tx = sx * 0.44 + math.sin(rad) * 0.16
            ty = -0.46 - math.cos(rad) * 0.17
            mb.add_limb([
                ((sx * 0.44, -0.46, 0.040), 0.030, 0.024, {ff: 1.0}),
                ((tx, ty, 0.028), 0.024, 0.018, {ff: 1.0}),
            ], color=c_lime, n_sides=8, smooth=True)
            mb.add_lobe((tx, ty, 0.026), (0.030, 0.030, 0.022), c_cream_d, {ff: 1.0}, subdiv=1, smooth=True)

    # Powerful muscular folded Z-shaped Hind Haunches + big webbed leaping feet flush at Z=0.0!
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ht, hs_b, hf = f"HindThigh_{side}", f"HindShin_{side}", f"HindFoot_{side}"
        mb.add_lobe(
            (sx * 0.42, 0.12, 0.42), (0.19, 0.25, 0.18), c_green,
            {"Body": 0.25, ht: 0.75}, subdiv=2, rot_euler=(math.radians(16), 0, sx * math.radians(-18)),
            smooth=True, color_fn=frog_limb_color,
        )
        # Distinct dark swamp spot on outer hind haunch
        mb.add_lobe((sx * 0.56, 0.10, 0.44), (0.045, 0.075, 0.055), c_spot, {ht: 1.0}, subdiv=1, smooth=True)
        mb.add_limb([
            ((sx * 0.50, -0.02, 0.46), 0.125, 0.125, {ht: 0.5, hs_b: 0.5}),
            ((sx * 0.48,  0.18, 0.26), 0.095, 0.098, {hs_b: 1.0}),
            ((sx * 0.46,  0.34, 0.11), 0.070, 0.074, {hs_b: 0.4, hf: 0.6}),
        ], color=c_green, n_sides=10, smooth=True, color_fn=frog_limb_color)
        # Horizontal webbed hind foot: use add_loft with explicit flat bottom at Z=0.002 so minY == 0.000 exact!
        mb.add_loft([
            {"c": (sx * 0.46,  0.34, 0.056), "rx": 0.068, "ry": 0.054, "n": 10, "w": {hf: 1.0}},
            {"c": (sx * 0.52,  0.12, 0.044), "rx": 0.072, "ry": 0.042, "n": 10, "w": {hf: 1.0}},
            {"c": (sx * 0.56, -0.06, 0.036), "rx": 0.084, "ry": 0.034, "n": 10, "w": {hf: 1.0}},
        ], color=c_green_d, cap_bottom=True, cap_top=True, smooth=True)
        for ang in (-30, 0, 32):
            rad = math.radians(ang)
            tx = sx * 0.56 + math.sin(rad + sx * 0.18) * 0.20
            ty = -0.06 - math.cos(rad + sx * 0.18) * 0.21
            mb.add_limb([
                ((sx * 0.56, -0.06, 0.034), 0.022, 0.028, {hf: 1.0}),
                ((tx, ty, 0.024), 0.018, 0.022, {hf: 1.0}),
            ], color=c_lime, n_sides=8, smooth=True)

    mb.finalize(make_hdos_material("HDOS_GiantFrog_Hide", pbr="amphibian"), arm_obj)
    mb_eye.finalize(make_hdos_material("HDOS_GiantFrog_GoldEyes", pbr="emissive", emissive_hex="#F0BE20"), arm_obj)

    # 1. Idle (72f): Lively croaking Giant Frog — unmistakable throat-sac inflation, breathing & leg shift!
    gf_rest = {"Body": (4, 0, 0),   "Head": (4, 0, -6),   "Jaw": (0, 0, 0),  "FrontLeg_L": quad_leg(6),   "FrontLeg_R": quad_leg(6)}
    gf_croak1 = {"Body": (-14, 0, 0), "Head": (-10, 0, 10), "Jaw": (12, 0, 0), "FrontLeg_L": quad_leg(-14), "FrontLeg_R": quad_leg(-14), "HindThigh_L": quad_leg(12), "HindThigh_R": quad_leg(12)}
    gf_croak2 = {"Body": (-12, 0, 4), "Head": (-10, 0, -12),"Jaw": (10, 0, 0), "FrontLeg_L": quad_leg(-12), "FrontLeg_R": quad_leg(-12), "HindThigh_L": quad_leg(10), "HindThigh_R": quad_leg(10)}
    author_action(arm_obj, "idle", 72, [
        (0,  gf_rest,   {"Body": (0, 0, -0.018)}, {"Throat": (1.0, 1.0, 1.0),   "Tongue": (1.0, 1.0, 1.0)}),
        (18, gf_croak1, {"Body": (0, 0,  0.045)}, {"Throat": (1.52, 1.44, 1.50),"Tongue": (1.0, 1.0, 1.0)}),
        (36, gf_rest,   {"Body": (0, 0, -0.020)}, {"Throat": (0.94, 0.94, 0.94),"Tongue": (1.0, 1.0, 1.0)}),
        (54, gf_croak2, {"Body": (0, 0,  0.048)}, {"Throat": (1.56, 1.48, 1.54),"Tongue": (1.0, 1.0, 1.0)}),
        (72, gf_rest,   {"Body": (0, 0, -0.018)}, {"Throat": (1.0, 1.0, 1.0),   "Tongue": (1.0, 1.0, 1.0)}),
    ])

    # 2. Walk (24f): Authentic chunky frog hop!
    hop_coil = {
        "Body": (12, 0, 0), "Head": (-8, 0, 0),
        "HindThigh_L": quad_leg(18), "HindShin_L": quad_leg(-20),
        "HindThigh_R": quad_leg(18), "HindShin_R": quad_leg(-20),
        "FrontLeg_L": quad_leg(-18), "FrontLeg_R": quad_leg(-18),
    }
    hop_air = {
        "Body": (-22, 0, 0), "Head": (12, 0, 0),
        "HindThigh_L": quad_leg(-58, -10), "HindShin_L": quad_leg(62), "HindFoot_L": quad_leg(38),
        "HindThigh_R": quad_leg(-58,  10), "HindShin_R": quad_leg(62), "HindFoot_R": quad_leg(38),
        "FrontLeg_L": quad_leg(46), "FrontLeg_R": quad_leg(46),
    }
    hop_land = {
        "Body": (16, 0, 0), "Head": (-10, 0, 0),
        "HindThigh_L": quad_leg(12), "HindShin_L": quad_leg(-14),
        "HindThigh_R": quad_leg(12), "HindShin_R": quad_leg(-14),
        "FrontLeg_L": quad_leg(-24), "FrontLeg_R": quad_leg(-24),
    }
    author_action(arm_obj, "walk", 24, [
        (0,  hop_coil, {"Body": (0, 0, -0.07)}),
        (6,  hop_air,  {"Body": (0, -0.10, 0.30)}),
        (12, hop_air,  {"Body": (0, -0.14, 0.24)}),
        (18, hop_land, {"Body": (0, -0.04, -0.09)}),
        (24, hop_coil, {"Body": (0, 0, -0.07)}),
    ])

    # 3. Attack (24f): Explosive LEAPING ATTACK w/ gaping jaws & snapping tongue!
    atk_launch = {
        "Body": (-28, 0, 0), "Head": (-14, 0, 0), "Jaw": (42, 0, 0),
        "HindThigh_L": quad_leg(-72, -14), "HindShin_L": quad_leg(78), "HindFoot_L": quad_leg(48),
        "HindThigh_R": quad_leg(-72,  14), "HindShin_R": quad_leg(78), "HindFoot_R": quad_leg(48),
        "FrontLeg_L": quad_leg(62, -14), "FrontLeg_R": quad_leg(62, 14),
    }
    atk_snap = {
        "Body": (18, 0, 0), "Head": (12, 0, 0), "Jaw": (8, 0, 0),
        "HindThigh_L": quad_leg(-20), "HindShin_L": quad_leg(24),
        "HindThigh_R": quad_leg(-20), "HindShin_R": quad_leg(24),
        "FrontLeg_L": quad_leg(-28), "FrontLeg_R": quad_leg(-28),
    }
    author_action(arm_obj, "attack", 24, [
        (0,  {},         {"Body": (0, 0, 0)},        {"Tongue": (1.0, 1.0, 1.0)}),
        (5,  hop_coil,   {"Body": (0, 0.08, -0.12)}, {"Tongue": (1.0, 1.0, 1.0)}),
        (10, atk_launch, {"Body": (0, -0.34, 0.42)}, {"Tongue": (1.4, 8.5, 1.4)}),
        (15, atk_snap,   {"Body": (0, -0.22, 0.00)}, {"Tongue": (1.0, 1.0, 1.0)}),
        (24, {},         {"Body": (0, 0, 0)},        {"Tongue": (1.0, 1.0, 1.0)}),
    ])

    # 4. Death (45f): Flops upside-down exposing cream belly!
    frog_dead = {
        "Root": (0, 174, 0), "Jaw": (26, 0, 0),
        "FrontLeg_L": quad_leg(42, -26), "FrontLeg_R": quad_leg(36, 28),
        "HindThigh_L": quad_leg(-34, -22), "HindShin_L": quad_leg(42),
        "HindThigh_R": quad_leg(-28,  20), "HindShin_R": quad_leg(38),
    }
    author_action(arm_obj, "death", 45, [
        (0,  {},        {"Root": (0, 0, 0)}),
        (12, {"Root": (-24, 60, 0)}, {"Root": (0, 0.04, 0.34)}),
        (28, frog_dead, {"Root": (0, 0.06, 0.86)}),
        (45, frog_dead, {"Root": (0, 0.06, 0.86)}),
    ])

    out = NPC_OUT_DIR / "giant_frog.glb"
    export_glb(out)
    return out


# ==============================================================================
# 3. HIGHWAYMAN (1.75m ominous black-caped, black-masked road bandit w/ iron sword)
# ==============================================================================
def build_highwayman_glb():
    clear_scene()
    s = 1.00  # exact 1.75m height
    arm_obj = create_armature("HighwaymanRig", make_human_bone_defs(scale=s, shoulder_w=0.21))
    mb = MonsterMeshBuilder("Highwayman_Body")
    mb_metal = MonsterMeshBuilder("Highwayman_Metal")

    c_skin = "#D49E7A"
    c_black = "#1B1C22"
    c_charcoal = "#2B2D36"
    c_leather = "#36271D"
    c_cape = "#14151A"
    c_cape_in = "#3A161E"
    c_iron = "#98A2AE"
    c_iron_d = "#5C646E"

    g = build_humanoid_body(
        mb, s=s, skin=c_skin, torso=c_black, sleeves=c_black, legs=c_charcoal,
        boots="#181514", hands="#1A1A20", belt_color=c_leather, include_eyes=True,
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz = g["z_head0"]

    # Tousled dark bandit hair
    add_hair_short_geom(mb, hz, s, "#261E18", hw)

    # ICONIC BLACK HIGHWAYMAN MASK wrapped tightly around upper face & eyes!
    mb.add_loft([
        {"c": (0, -0.008 * s, hz + 0.090 * s), "rx": 0.092 * s, "ry": 0.104 * s, "n": 12, "rot": math.pi / 12, "w": hw, "front_y": 1.06},
        {"c": (0, -0.005 * s, hz + 0.150 * s), "rx": 0.096 * s, "ry": 0.110 * s, "n": 12, "rot": math.pi / 12, "w": hw, "front_y": 1.08},
    ], color=c_black, cap_bottom=False, cap_top=False, smooth=True)
    # Sharp pale-tinted eye slits peering menacingly through mask
    for sx in (-1.0, 1.0):
        ex = sx * 0.034 * s
        ey = -0.118 * s
        ez = hz + 0.122 * s
        mb.add_quad_patch(
            (ex - 0.015 * s, ey, ez - 0.006 * s), (ex + 0.015 * s, ey, ez - 0.006 * s),
            (ex + 0.014 * s, ey, ez + 0.006 * s), (ex - 0.014 * s, ey, ez + 0.006 * s),
            color="#E4DCD0", weights=hw, ao_strength=0.05,
        )
        mb.add_lobe((ex, ey - 0.002 * s, ez), (0.0055 * s, 0.004 * s, 0.0055 * s), "#141212", hw, subdiv=1, ao_strength=0.05)
    # Trailing mask knot tails at back of head
    for sx in (-1.0, 1.0):
        mb.add_wedge(
            (sx * 0.032 * s, 0.118 * s, hz + 0.095 * s), (0.024 * s, 0.018 * s, 0.11 * s),
            taper_top=(0.5, 0.7), color=c_black, weights=hw,
            rot_euler=(math.radians(18), sx * math.radians(16), 0), smooth=True,
        )

    # Diagonal leather bandit baldric chest strap + buckled belt + metallic clasp
    mb.add_limb([
        ((-0.17 * s, -0.115 * s, 1.40 * s), 0.028 * s, 0.016 * s, cw),
        (( 0.00 * s, -0.132 * s, 1.22 * s), 0.028 * s, 0.016 * s, cw),
        (( 0.16 * s, -0.112 * s, 1.02 * s), 0.028 * s, 0.016 * s, {"Spine": 1.0}),
    ], color=c_leather, n_sides=8, smooth=True)
    mb_metal.add_wedge((0.0, -0.138 * s, 1.22 * s), (0.050 * s, 0.022 * s, 0.050 * s), color="#C49A36", weights=cw, smooth=False)
    mb_metal.add_wedge((0.0, -0.108 * s, 1.00 * s), (0.058 * s, 0.024 * s, 0.048 * s), color="#C49A36", weights={"Spine": 1.0}, smooth=False)

    # High bandit cape collar + dramatic VERTICAL Black Highwayman Cape!
    mb.add_loft([
        {"c": (0, 0.004 * s, 1.41 * s), "rx": 0.138 * s, "ry": 0.112 * s, "n": 12, "w": cw},
        {"c": (0, 0.016 * s, 1.49 * s), "rx": 0.124 * s, "ry": 0.106 * s, "n": 12, "w": cw, "front_y": 0.65, "back_y": 1.15},
    ], color=c_cape, cap_bottom=False, cap_top=False, smooth=True)
    add_socket_attachment_to_mb(
        mb, arm_obj, "Cape_Back",
        lambda m: add_vertical_cape_geom(m, (0, 0, 0), s, color=c_cape, inner_color=c_cape_in, trim_color="#282832", length=1.08),
    )

    # Gleaming Iron Sword in Weapon_R (metal blade/guard + matte leather grip)
    def build_iron_sword_metal(m):
        m.add_lobe((0, 0, -0.095 * s), (0.028 * s, 0.028 * s, 0.028 * s), c_iron_d, subdiv=2, smooth=True)
        m.add_wedge((0, 0, 0.105 * s), (0.046 * s, 0.20 * s, 0.030 * s), taper_top=(0.85, 0.90), color=c_iron_d, smooth=False)
        m.add_diamond_blade([
            (0, 0, 0.12 * s, 0.070 * s, 0.024 * s),
            (0, 0, 0.45 * s, 0.062 * s, 0.020 * s),
            (0, 0, 0.74 * s, 0.036 * s, 0.014 * s),
        ], c_iron, shade_srgb(c_iron, 0.78))

    def build_iron_sword_grip(m):
        m.add_loft([
            {"c": (0, 0, -0.08 * s), "rx": 0.020 * s, "ry": 0.024 * s, "n": 10},
            {"c": (0, 0,  0.10 * s), "rx": 0.022 * s, "ry": 0.026 * s, "n": 10},
        ], color=c_leather, cap_bottom=True, cap_top=True, smooth=True)

    add_socket_attachment_to_mb(mb_metal, arm_obj, "Weapon_R", build_iron_sword_metal)
    add_socket_attachment_to_mb(mb, arm_obj, "Weapon_R", build_iron_sword_grip)

    mb.finalize(make_hdos_material("HDOS_Highwayman_Matte", pbr="matte"), arm_obj)
    mb_metal.finalize(make_hdos_material("HDOS_Highwayman_Metal", pbr="metal"), arm_obj)

    author_humanoid_4_clips(arm_obj, scale=s, attack_style="slash")
    out = NPC_OUT_DIR / "highwayman.glb"
    export_glb(out)
    return out


# ==============================================================================
# 4. DWARF (1.28m stout broad-shouldered Dwarven Mine dwarf w/ orange-brown beard, iron helm & pickaxe)
# ==============================================================================
def build_dwarf_glb():
    clear_scene()
    # Stout authentic Dwarven proportions: compact legs (0.68x), thick broad torso, wide shoulders (0.31), large head!
    # Total height to top of iron mining helm = ~1.28m!
    s = 0.80
    arm_obj = create_armature(
        "DwarfRig",
        make_human_bone_defs(
            scale=s, shoulder_w=0.315, hip_x=0.135, hunch_y=-0.015,
            leg_ratio=0.72, torso_ratio=0.94,
        ),
    )
    mb = MonsterMeshBuilder("Dwarf_Body")
    mb_metal = MonsterMeshBuilder("Dwarf_Metal")
    mb_gold = MonsterMeshBuilder("Dwarf_Gold")

    c_skin = "#DDA07C"
    c_jerkin = "#684426"
    c_tunic = "#4E5948"
    c_pants = "#4A3F36"
    c_boots = "#2C221A"
    c_beard = "#BD5E20"
    c_beard_hi = "#D87830"
    c_beard_d = "#7E3A10"
    c_iron = "#86909C"
    c_iron_d = "#5C646E"
    c_gold = "#E2AE2E"
    c_wood = "#6E4A26"

    g = build_humanoid_body(
        mb, s=s, skin=c_skin, torso=c_jerkin, sleeves=c_tunic, legs=c_pants,
        boots=c_boots, hands=c_skin,
        shoulder_w=0.315, hip_w=0.225, waist_w=0.225, chest_w=0.315,
        arm_r=1.34, leg_r=1.32, hip_x=0.135, hunch_y=-0.015,
        leg_ratio=0.72, torso_ratio=0.94, head_scale=1.18,
        belt_color="#3E2816",
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz = g["z_head0"]
    hs = g["hs"]
    hy_h = g["hy_h"]

    # Bulbous ruddy dwarven nose & bushy orange-brown brows
    mb.add_lobe((0.0, hy_h - 0.118 * hs, hz + 0.088 * hs), (0.032 * hs, 0.032 * hs, 0.028 * hs), shade_srgb(c_skin, 0.92), hw, subdiv=2, smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_wedge(
            (sx * 0.038 * hs, hy_h - 0.108 * hs, hz + 0.142 * hs), (0.048 * hs, 0.028 * hs, 0.022 * hs),
            color=c_beard_hi, weights=hw, rot_euler=(0, sx * math.radians(10), 0), smooth=True,
        )

    # THICK VOLUMINOUS ORANGE-BROWN DWARVEN BEARD cascading down broad chest + gleaming brass clasp!
    mb.add_loft([
        {"c": (0, hy_h - 0.115 * hs, hz - 0.22 * hs), "rx": 0.055 * hs, "ry": 0.045 * hs, "n": 12, "w": {"Head": 0.35, "Chest": 0.65}},
        {"c": (0, hy_h - 0.105 * hs, hz - 0.11 * hs), "rx": 0.108 * hs, "ry": 0.082 * hs, "n": 12, "w": {"Head": 0.65, "Chest": 0.35}},
        {"c": (0, hy_h - 0.075 * hs, hz - 0.01 * hs), "rx": 0.125 * hs, "ry": 0.095 * hs, "n": 12, "w": hw, "front_y": 1.18},
        {"c": (0, hy_h - 0.042 * hs, hz + 0.075 * hs), "rx": 0.118 * hs, "ry": 0.092 * hs, "n": 12, "w": hw, "front_y": 1.15},
    ], color=c_beard, ring_colors=[c_beard_d, c_beard, c_beard_hi], cap_bottom=True, cap_top=True, smooth=True)
    # Twin thick sweeping dwarven mustache wings
    for sx in (-1.0, 1.0):
        mb.add_limb([
            ((0.0, hy_h - 0.115 * hs, hz + 0.068 * hs), 0.028 * hs, 0.024 * hs, hw),
            ((sx * 0.068 * hs, hy_h - 0.118 * hs, hz + 0.055 * hs), 0.030 * hs, 0.024 * hs, hw),
            ((sx * 0.115 * hs, hy_h - 0.098 * hs, hz + 0.025 * hs), 0.018 * hs, 0.016 * hs, hw),
        ], color=c_beard_hi, n_sides=8, smooth=True)
    # Brass dwarven beard clasp ring!
    mb_gold.add_loft([
        {"c": (0, hy_h - 0.112 * hs, hz - 0.16 * hs), "rx": 0.078 * hs, "ry": 0.058 * hs, "n": 12, "w": {"Head": 0.45, "Chest": 0.55}},
        {"c": (0, hy_h - 0.110 * hs, hz - 0.12 * hs), "rx": 0.084 * hs, "ry": 0.062 * hs, "n": 12, "w": {"Head": 0.55, "Chest": 0.45}},
    ], color=c_gold, cap_bottom=False, cap_top=False, smooth=True)

    # GLEAMING RIVETED IRON MINING HELM
    mb_metal.add_loft([
        {"c": (0, hy_h + 0.002 * hs, hz + 0.145 * hs), "rx": 0.116 * hs, "ry": 0.124 * hs, "n": 14, "w": hw},
        {"c": (0, hy_h + 0.002 * hs, hz + 0.178 * hs), "rx": 0.124 * hs, "ry": 0.132 * hs, "n": 14, "w": hw},
        {"c": (0, hy_h + 0.004 * hs, hz + 0.238 * hs), "rx": 0.104 * hs, "ry": 0.114 * hs, "n": 14, "w": hw},
        {"c": (0, hy_h + 0.006 * hs, hz + 0.285 * hs), "rx": 0.048 * hs, "ry": 0.058 * hs, "n": 14, "w": hw},
    ], color=c_iron, ring_colors=[c_iron_d, c_iron, c_iron], cap_bottom=True, cap_top=True, smooth=True)
    # Helm central iron crest strip & iron noseguard + cheek plates
    mb_metal.add_wedge((0.0, hy_h + 0.004 * hs, hz + 0.278 * hs), (0.026 * hs, 0.21 * hs, 0.036 * hs), taper_top=(0.6, 0.8), color=c_iron_d, weights=hw, smooth=False)
    mb_metal.add_wedge((0.0, hy_h - 0.126 * hs, hz + 0.122 * hs), (0.024 * hs, 0.024 * hs, 0.088 * hs), taper_top=(0.8, 0.8), color=c_iron, weights=hw, smooth=False)
    for sx in (-1.0, 1.0):
        mb_metal.add_wedge((sx * 0.108 * hs, hy_h - 0.006 * hs, hz + 0.095 * hs), (0.026 * hs, 0.082 * hs, 0.115 * hs), color=c_iron, weights=hw, smooth=True)

    # Heavy leather tool belt w/ brass buckle, leather shoulder straps & iron-capped boots flush at Z=0!
    mb_gold.add_wedge((0.0, -0.118 * s, g["z_spine"]), (0.095 * s, 0.042 * s, 0.072 * s), color=c_gold, weights={"Spine": 1.0}, smooth=False)
    mb.add_lobe((0.23 * s, -0.02 * s, g["z_hip"] + 0.06 * s), (0.065 * s, 0.075 * s, 0.085 * s), "#4E321A", {"Pelvis": 1.0}, subdiv=2, smooth=True)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        mb_metal.add_lobe((sx * g["hx"], -0.155 * s, 0.045 * s), (0.060 * s, 0.066 * s, 0.040 * s), c_iron_d, {f"Foot_{side}": 1.0}, subdiv=2, smooth=True)

    # MINING PICKAXE in Weapon_R (wooden haft on matte + curved sharp gleaming iron pick head on metal!)
    def build_pick_haft(m):
        m.add_loft([
            {"c": (0, 0, -0.22 * s), "rx": 0.028 * s, "ry": 0.032 * s, "n": 10},
            {"c": (0, 0,  0.76 * s), "rx": 0.032 * s, "ry": 0.036 * s, "n": 10},
        ], color=c_wood, cap_bottom=True, cap_top=True, smooth=True)

    def build_pick_head(m):
        m.add_limb([
            ((0, -0.34 * s, 0.56 * s), 0.008 * s, 0.008 * s, None),
            ((0, -0.18 * s, 0.68 * s), 0.028 * s, 0.032 * s, None),
            ((0,  0.00 * s, 0.73 * s), 0.044 * s, 0.046 * s, None),
            ((0,  0.18 * s, 0.68 * s), 0.028 * s, 0.032 * s, None),
            ((0,  0.32 * s, 0.57 * s), 0.010 * s, 0.010 * s, None),
        ], color=c_iron, n_sides=6, smooth=False)

    add_socket_attachment_to_mb(mb, arm_obj, "Weapon_R", build_pick_haft)
    add_socket_attachment_to_mb(mb_metal, arm_obj, "Weapon_R", build_pick_head)

    mb.finalize(make_hdos_material("HDOS_Dwarf_Matte", pbr="matte"), arm_obj)
    mb_metal.finalize(make_hdos_material("HDOS_Dwarf_Iron", pbr="metal"), arm_obj)
    mb_gold.finalize(make_hdos_material("HDOS_Dwarf_Gold", pbr="gold"), arm_obj)

    author_humanoid_4_clips(arm_obj, scale=s, attack_style="crush", heavy=True)
    out = NPC_OUT_DIR / "dwarf.glb"
    export_glb(out)
    return out


# ==============================================================================
# 5. WHITE KNIGHT (1.80m gleaming white-and-gold Falador plate knight w/ plumed helm, kite shield & sword)
# ==============================================================================
def build_white_knight_glb():
    clear_scene()
    s = 1.028  # ~1.80m heroic Falador White Knight!
    arm_obj = create_armature("WhiteKnightRig", make_human_bone_defs(scale=s, shoulder_w=0.22))
    mb_matte = MonsterMeshBuilder("WhiteKnight_Cloth")
    mb_plate = MonsterMeshBuilder("WhiteKnight_WhitePlate")
    mb_gold = MonsterMeshBuilder("WhiteKnight_Gold")

    c_white = "#F0F3F8"
    c_white_sh = "#CFD6E2"
    c_gold = "#F0BE32"
    c_blue = "#224FA8"
    c_visor = "#14161A"
    c_chain = "#BCC4D0"

    # Under-body (chainmail joints & dark visor liner beneath gleaming white plate)
    g = build_humanoid_body(
        mb_matte, s=s, skin=c_visor, torso=c_chain, sleeves=c_chain, legs=c_chain,
        boots=c_white_sh, hands=c_white, shoulder_w=0.22, chest_w=0.238, include_eyes=False,
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz, cz = g["z_head0"], g["z_chest"]

    # GLEAMING WHITE PLATEBODY CUIRASS w/ central keel & golden Falador trim!
    mb_plate.add_loft([
        {"c": (0, 0.0, cz - 0.30 * s),      "rx": 0.186 * s, "ry": 0.124 * s, "n": 12, "rot": math.pi / 12, "w": {"Pelvis": 0.6, "Spine": 0.4}},
        {"c": (0, 0.0, cz - 0.18 * s),      "rx": 0.170 * s, "ry": 0.114 * s, "n": 12, "rot": math.pi / 12, "w": {"Spine": 0.8, "Chest": 0.2}},
        {"c": (0, -0.008 * s, cz - 0.02 * s), "rx": 0.226 * s, "ry": 0.140 * s, "n": 12, "rot": math.pi / 12, "w": cw, "keel_front": 0.036 * s},
        {"c": (0, -0.010 * s, cz + 0.15 * s), "rx": 0.264 * s, "ry": 0.150 * s, "n": 12, "rot": math.pi / 12, "w": cw, "keel_front": 0.040 * s},
        {"c": (0,  0.002 * s, cz + 0.24 * s), "rx": 0.190 * s, "ry": 0.114 * s, "n": 12, "rot": math.pi / 12, "w": cw},
    ], color=c_white, cap_bottom=True, cap_top=True, smooth=True)

    # Golden gorget neck guard, proud chest Falador Cross emblem & golden waist belt band!
    mb_plate.add_loft([
        {"c": (0, 0.0, cz + 0.21 * s), "rx": 0.115 * s, "ry": 0.100 * s, "n": 12, "w": {"Chest": 0.6, "Neck": 0.4}},
        {"c": (0, 0.0, hz + 0.01 * s), "rx": 0.092 * s, "ry": 0.088 * s, "n": 12, "w": {"Neck": 0.7, "Head": 0.3}},
    ], color=c_white, cap_bottom=True, cap_top=True, smooth=True)
    mb_gold.add_loft([
        {"c": (0, 0.0, cz + 0.215 * s), "rx": 0.122 * s, "ry": 0.106 * s, "n": 12, "w": cw},
        {"c": (0, 0.0, cz + 0.248 * s), "rx": 0.112 * s, "ry": 0.098 * s, "n": 12, "w": {"Chest": 0.7, "Neck": 0.3}},
    ], color=c_gold, cap_bottom=False, cap_top=False, smooth=True)
    mb_gold.add_loft([
        {"c": (0, 0.0, cz - 0.21 * s), "rx": 0.180 * s, "ry": 0.122 * s, "n": 12, "w": {"Spine": 1.0}},
        {"c": (0, 0.0, cz - 0.15 * s), "rx": 0.182 * s, "ry": 0.124 * s, "n": 12, "w": {"Spine": 1.0}},
    ], color=c_gold, cap_bottom=False, cap_top=False, smooth=True)
    # Proud golden Falador Chest Cross sitting cleanly in front of the white platebody keel!
    mb_gold.add_wedge((0.0, -0.196 * s, cz + 0.08 * s), (0.036 * s, 0.024 * s, 0.24 * s), taper_top=(0.9, 0.9), color=c_gold, weights=cw, smooth=False)
    mb_gold.add_wedge((0.0, -0.194 * s, cz + 0.12 * s), (0.175 * s, 0.024 * s, 0.038 * s), taper_top=(0.95, 0.9), color=c_gold, weights=cw, smooth=False)
    mb_matte.add_lobe((0.0, -0.206 * s, cz + 0.12 * s), (0.024 * s, 0.014 * s, 0.024 * s), c_blue, cw, subdiv=2, smooth=True)

    # Layered gleaming white & gold Pauldrons, Vambraces, Gauntlets & Platelegs!
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa, ha, th, sh, ft = f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}", f"Thigh_{side}", f"Shin_{side}", f"Foot_{side}"
        ws = {"Chest": 0.35, ua: 0.65}
        mb_plate.add_wedge(
            (sx * 0.262 * s, 0.0, cz + 0.205 * s), (0.148 * s, 0.175 * s, 0.122 * s),
            taper_top=(0.70, 0.72), color=c_white, weights=ws,
            rot_euler=(0, sx * math.radians(24), 0), smooth=False,
        )
        mb_gold.add_wedge(
            (sx * 0.285 * s, 0.0, cz + 0.152 * s), (0.156 * s, 0.182 * s, 0.022 * s),
            taper_top=(0.95, 0.95), color=c_gold, weights=ws,
            rot_euler=(0, sx * math.radians(24), 0), smooth=False,
        )
        # White armored rerebrace & vambrace
        mb_plate.add_loft([
            {"c": (sx * 0.245 * s,  0.012 * s, g["z_elb"] + 0.02 * s), "rx": 0.068 * s, "ry": 0.068 * s, "n": 10, "w": {ua: 0.5, fa: 0.5}},
            {"c": (sx * 0.232 * s,  0.006 * s, g["z_sh"] - 0.05 * s),  "rx": 0.080 * s, "ry": 0.080 * s, "n": 10, "w": {ua: 1.0}},
        ], color=c_white, cap_bottom=True, cap_top=True, smooth=True)
        mb_plate.add_loft([
            {"c": (sx * 0.255 * s, -0.018 * s, g["z_wri"]),            "rx": 0.054 * s, "ry": 0.054 * s, "n": 10, "w": {fa: 0.7, ha: 0.3}},
            {"c": (sx * 0.248 * s,  0.010 * s, g["z_elb"] - 0.02 * s), "rx": 0.062 * s, "ry": 0.062 * s, "n": 10, "w": {fa: 1.0}},
        ], color=c_white, cap_bottom=True, cap_top=True, smooth=True)

        # White Platelegs, Gold Knee Cops & White Armored Sabatons
        lx = sx * 0.102 * s
        mb_plate.add_loft([
            {"c": (lx,  0.008 * s, g["z_ankle"] + 0.06 * s), "rx": 0.062 * s, "ry": 0.064 * s, "n": 10, "w": {sh: 1.0}},
            {"c": (lx, -0.010 * s, g["z_knee"]),             "rx": 0.078 * s, "ry": 0.082 * s, "n": 10, "w": {th: 0.5, sh: 0.5}},
            {"c": (lx, -0.006 * s, (g["z_knee"] + g["z_hip"]) * 0.5), "rx": 0.092 * s, "ry": 0.094 * s, "n": 10, "w": {th: 1.0}},
            {"c": (lx,  0.000 * s, g["z_hip"]),              "rx": 0.096 * s, "ry": 0.098 * s, "n": 10, "w": {"Pelvis": 0.4, th: 0.6}},
        ], color=c_white, cap_bottom=True, cap_top=True, smooth=True)
        mb_gold.add_lobe((lx, -0.086 * s, g["z_knee"]), (0.048 * s, 0.032 * s, 0.058 * s), c_gold, {th: 0.5, sh: 0.5}, subdiv=2, smooth=True)
        mb_plate.add_wedge(
            (lx, -0.055 * s, 0.046 * s), (0.112 * s, 0.235 * s, 0.092 * s),
            taper_top=(0.80, 0.76), color=c_white, weights={ft: 1.0}, smooth=True,
        )

    # White armored waist tassets / hip faulds
    mb_plate.add_loft([
        {"c": (0, 0.0, g["z_hip"] - 0.10 * s), "rx": 0.194 * s, "ry": 0.130 * s, "n": 12, "rot": math.pi / 12, "w": {"Pelvis": 1.0}},
        {"c": (0, 0.0, g["z_hip"] + 0.08 * s), "rx": 0.180 * s, "ry": 0.120 * s, "n": 12, "rot": math.pi / 12, "w": {"Pelvis": 1.0}},
    ], color=c_white, cap_bottom=True, cap_top=True, smooth=True)

    # GLEAMING PLUMED WHITE KNIGHT GREAT-HELM!
    mb_plate.add_loft([
        {"c": (0, -0.008 * s, hz - 0.015 * s), "rx": 0.102 * s, "ry": 0.116 * s, "n": 12, "rot": math.pi / 12, "w": hw, "keel_front": 0.020 * s},
        {"c": (0, -0.008 * s, hz + 0.068 * s), "rx": 0.110 * s, "ry": 0.124 * s, "n": 12, "rot": math.pi / 12, "w": hw, "keel_front": 0.024 * s},
        {"c": (0, -0.004 * s, hz + 0.158 * s), "rx": 0.114 * s, "ry": 0.128 * s, "n": 12, "rot": math.pi / 12, "w": hw, "keel_front": 0.022 * s},
        {"c": (0,  0.002 * s, hz + 0.232 * s), "rx": 0.102 * s, "ry": 0.118 * s, "n": 12, "rot": math.pi / 12, "w": hw, "keel_front": 0.014 * s},
        {"c": (0,  0.008 * s, hz + 0.280 * s), "rx": 0.050 * s, "ry": 0.070 * s, "n": 12, "rot": math.pi / 12, "w": hw},
    ], color=c_white, cap_bottom=True, cap_top=True, smooth=True)
    # Golden helm crown ridge & brow trim + deep black T-visor
    mb_gold.add_wedge((0.0, 0.008 * s, hz + 0.284 * s), (0.028 * s, 0.195 * s, 0.040 * s), taper_top=(0.55, 0.78), color=c_gold, weights=hw, smooth=False)
    vy = -0.150 * s
    mb_matte.add_quad_patch((-0.074 * s, vy, hz + 0.116 * s), (0.074 * s, vy, hz + 0.116 * s), (0.076 * s, vy, hz + 0.144 * s), (-0.076 * s, vy, hz + 0.144 * s), c_visor, hw, 0.05)
    mb_matte.add_quad_patch((-0.016 * s, vy - 0.002 * s, hz + 0.025 * s), (0.016 * s, vy - 0.002 * s, hz + 0.025 * s), (0.017 * s, vy - 0.002 * s, hz + 0.132 * s), (-0.017 * s, vy - 0.002 * s, hz + 0.132 * s), c_visor, hw, 0.05)

    # Sweeping Falador Royal Plume arching proudly from helm crest!
    mb_matte.add_limb([
        ((0.0,  0.00 * s, hz + 0.295 * s), 0.026 * s, 0.032 * s, hw),
        ((0.0,  0.05 * s, hz + 0.375 * s), 0.044 * s, 0.054 * s, hw),
        ((0.0,  0.14 * s, hz + 0.365 * s), 0.046 * s, 0.056 * s, hw),
        ((0.0,  0.22 * s, hz + 0.295 * s), 0.034 * s, 0.040 * s, hw),
        ((0.0,  0.25 * s, hz + 0.205 * s), 0.014 * s, 0.018 * s, hw),
    ], color="#F6F8FC", ring_colors=["#F6F8FC", c_blue, "#F6F8FC", c_blue], n_sides=10, smooth=True)

    # Vertical White-and-Falador-Blue Knight Cape
    add_socket_attachment_to_mb(
        mb_matte, arm_obj, "Cape_Back",
        lambda m: add_vertical_cape_geom(m, (0, 0, 0), s, color="#EDF0F6", inner_color=c_blue, trim_color=c_gold, length=0.98),
    )

    # GLEAMING WHITE KITE SHIELD w/ Gold Rim & Falador Blue-and-Gold Cross Emblem in Shield_L!
    def build_white_kite_plate(m):
        outline = [
            (-0.23 * s,  0.30 * s), ( 0.00 * s,  0.34 * s), ( 0.23 * s,  0.30 * s),
            ( 0.22 * s,  0.04 * s), ( 0.14 * s, -0.18 * s), ( 0.00 * s, -0.36 * s),
            (-0.14 * s, -0.18 * s), (-0.22 * s,  0.04 * s),
        ]
        r0 = [(-0.022 * s, py, pz) for py, pz in outline]
        r1 = [( 0.024 * s, py, pz) for py, pz in outline]
        r2 = [( 0.058 * s, py * 0.44, pz * 0.66) for py, pz in outline]
        m.add_loft([(r0, None), (r1, None), (r2, None)], color=c_white, ring_colors=[c_white_sh, c_white], top_color=c_white, bottom_color=c_white_sh, cap_bottom=True, cap_top=True, smooth=False)

    def build_white_kite_gold(m):
        m.add_wedge((0.064 * s, 0.0, -0.01 * s), (0.026 * s, 0.052 * s, 0.56 * s), taper_top=(0.6, 0.6), color=c_gold, smooth=False)
        m.add_wedge((0.064 * s, 0.0,  0.08 * s), (0.026 * s, 0.34 * s, 0.052 * s), taper_top=(0.8, 0.8), color=c_gold, smooth=False)
        m.add_lobe((0.072 * s, 0.0, 0.08 * s), (0.022 * s, 0.062 * s, 0.062 * s), c_blue, subdiv=2, smooth=True)

    add_socket_attachment_to_mb(mb_plate, arm_obj, "Shield_L", build_white_kite_plate)
    add_socket_attachment_to_mb(mb_gold, arm_obj, "Shield_L", build_white_kite_gold)

    # GLEAMING WHITE KNIGHT LONGSWORD w/ Golden Crossguard & Pommel in Weapon_R!
    def build_wk_blade(m):
        m.add_diamond_blade([
            (0, 0, 0.13 * s, 0.070 * s, 0.024 * s),
            (0, 0, 0.52 * s, 0.060 * s, 0.020 * s),
            (0, 0, 0.86 * s, 0.036 * s, 0.014 * s),
        ], c_white, c_white_sh)

    def build_wk_gold_hilt(m):
        m.add_lobe((0, 0, -0.11 * s), (0.030 * s, 0.030 * s, 0.030 * s), c_gold, subdiv=2, smooth=True)
        m.add_wedge((0, 0, 0.115 * s), (0.048 * s, 0.24 * s, 0.032 * s), taper_top=(0.85, 0.90), color=c_gold, smooth=False)

    def build_wk_grip(m):
        m.add_loft([
            {"c": (0, 0, -0.09 * s), "rx": 0.020 * s, "ry": 0.024 * s, "n": 10},
            {"c": (0, 0,  0.10 * s), "rx": 0.022 * s, "ry": 0.026 * s, "n": 10},
        ], color=c_blue, cap_bottom=True, cap_top=True, smooth=True)

    add_socket_attachment_to_mb(mb_plate, arm_obj, "Weapon_R", build_wk_blade)
    add_socket_attachment_to_mb(mb_gold, arm_obj, "Weapon_R", build_wk_gold_hilt)
    add_socket_attachment_to_mb(mb_matte, arm_obj, "Weapon_R", build_wk_grip)

    mb_matte.finalize(make_hdos_material("HDOS_WhiteKnight_Cloth", pbr="matte"), arm_obj)
    mb_plate.finalize(make_hdos_material("HDOS_WhiteKnight_Plate", pbr="metal"), arm_obj)
    mb_gold.finalize(make_hdos_material("HDOS_WhiteKnight_Gold", pbr="gold"), arm_obj)

    author_humanoid_4_clips(arm_obj, scale=s, attack_style="slash")
    out = NPC_OUT_DIR / "white_knight.glb"
    export_glb(out)
    return out


# ==============================================================================
# 6. BARBARIAN (1.82m muscular tanned Barbarian Village warrior w/ horned iron helm, fur pelts & battleaxe)
# ==============================================================================
def build_barbarian_glb():
    clear_scene()
    s = 1.04  # ~1.82m broad-shouldered muscular Barbarian!
    arm_obj = create_armature("BarbarianRig", make_human_bone_defs(scale=s, shoulder_w=0.245, hip_x=0.112))
    mb = MonsterMeshBuilder("Barbarian_Body")
    mb_metal = MonsterMeshBuilder("Barbarian_Metal")

    c_tan = "#C68458"
    c_tan_d = "#9A603C"
    c_fur = "#6E4D30"
    c_fur_hi = "#9E7E5A"
    c_leather = "#4B301A"
    c_hair = "#563418"
    c_iron = "#828A96"
    c_iron_d = "#565E68"
    c_horn = "#EBE2C8"
    c_horn_tip = "#3C3024"

    g = build_humanoid_body(
        mb, s=s, skin=c_tan, torso=c_tan, sleeves=c_tan, legs=c_leather,
        boots="#482E1C", hands=c_tan,
        shoulder_w=0.245, hip_w=0.168, waist_w=0.155, chest_w=0.265,
        arm_r=1.22, leg_r=1.14, hip_x=0.112, bare_chest=True, belt_color=c_leather,
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz = g["z_head0"]

    # Sculpted broad masculine muscular chest plates & heavy leather cross-harness!
    for sx in (-1.0, 1.0):
        mb.add_wedge(
            (sx * 0.105 * s, -0.118 * s, 1.32 * s), (0.155 * s, 0.056 * s, 0.125 * s),
            taper_top=(0.86, 0.65), color=c_tan, weights=cw,
            rot_euler=(math.radians(-6), sx * math.radians(-8), sx * math.radians(14)), smooth=True,
        )
    mb.add_limb([
        ((-0.20 * s, -0.132 * s, 1.42 * s), 0.032 * s, 0.018 * s, cw),
        (( 0.00 * s, -0.154 * s, 1.24 * s), 0.032 * s, 0.018 * s, cw),
        (( 0.17 * s, -0.122 * s, 1.02 * s), 0.032 * s, 0.018 * s, {"Spine": 1.0}),
    ], color=c_leather, n_sides=8, smooth=True)
    mb_metal.add_lobe((0.0, -0.162 * s, 1.24 * s), (0.048 * s, 0.022 * s, 0.048 * s), c_iron, cw, subdiv=2, smooth=True)

    # Cohesive draped wolf/bear FUR PELT MANTLE across broad shoulders & upper back!
    mb.add_loft([
        {"c": (0, 0.015 * s, 1.36 * s), "rx": 0.305 * s, "ry": 0.165 * s, "n": 14, "w": cw, "front_y": 0.72, "back_y": 1.25},
        {"c": (0, 0.010 * s, 1.44 * s), "rx": 0.275 * s, "ry": 0.155 * s, "n": 14, "w": cw, "front_y": 0.75, "back_y": 1.20},
        {"c": (0, 0.005 * s, 1.48 * s), "rx": 0.165 * s, "ry": 0.118 * s, "n": 14, "w": cw},
    ], color=c_fur, ring_colors=[c_fur_hi, c_fur], cap_bottom=True, cap_top=True, smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_lobe((sx * 0.23 * s, 0.02 * s, 1.42 * s), (0.115 * s, 0.125 * s, 0.075 * s), c_fur_hi, {"Chest": 0.65, f"UpperArm_{'L' if sx > 0 else 'R'}": 0.35}, subdiv=2, jitter=0.10, seed=51 + int(sx > 0), smooth=True)
    mb.add_lobe((0.0, 0.14 * s, 1.34 * s), (0.21 * s, 0.095 * s, 0.14 * s), c_fur, cw, subdiv=2, jitter=0.10, seed=55, smooth=True)

    # Fur-trimmed barbarian loincloth kilt, studded bracers & fur-cuffed boots!
    mb.add_loft([
        {"c": (0, 0.0, 0.62 * s), "rx": 0.215 * s, "ry": 0.150 * s, "n": 12, "w": {"Pelvis": 0.45, "Thigh_L": 0.275, "Thigh_R": 0.275}},
        {"c": (0, 0.0, 0.84 * s), "rx": 0.195 * s, "ry": 0.132 * s, "n": 12, "w": {"Pelvis": 1.0}},
        {"c": (0, 0.0, 0.99 * s), "rx": 0.175 * s, "ry": 0.118 * s, "n": 12, "w": {"Pelvis": 0.5, "Spine": 0.5}},
    ], color=c_leather, ring_colors=[c_fur_hi, c_leather], cap_bottom=True, cap_top=True, smooth=True)
    mb_metal.add_wedge((0.0, -0.128 * s, 0.96 * s), (0.092 * s, 0.032 * s, 0.072 * s), color=c_iron, weights={"Spine": 1.0}, smooth=False)

    for side, sx in (("L", 1.0), ("R", -1.0)):
        fa, sh = f"Forearm_{side}", f"Shin_{side}"
        mb.add_loft([
            {"c": (sx * 0.278 * s, -0.016 * s, g["z_wri"] + 0.01 * s), "rx": 0.060 * s, "ry": 0.060 * s, "n": 10, "w": {fa: 1.0}},
            {"c": (sx * 0.274 * s,  0.002 * s, g["z_wri"] + 0.13 * s), "rx": 0.066 * s, "ry": 0.066 * s, "n": 10, "w": {fa: 1.0}},
        ], color=c_leather, cap_bottom=True, cap_top=True, smooth=True)
        # Shaggy fur boot cuff
        mb.add_lobe((sx * 0.112 * s, 0.006 * s, 0.24 * s), (0.078 * s, 0.082 * s, 0.055 * s), c_fur_hi, {sh: 1.0}, subdiv=2, jitter=0.10, seed=58, smooth=True)

    # Wild shaggy barbarian beard & flowing warrior hair
    mb.add_loft([
        {"c": (0, -0.068 * s, hz - 0.095 * s), "rx": 0.026 * s, "ry": 0.026 * s, "n": 10, "w": hw},
        {"c": (0, -0.058 * s, hz - 0.010 * s), "rx": 0.066 * s, "ry": 0.058 * s, "n": 10, "w": hw},
        {"c": (0, -0.036 * s, hz + 0.070 * s), "rx": 0.088 * s, "ry": 0.076 * s, "n": 10, "w": hw, "front_y": 1.12},
    ], color=c_hair, cap_bottom=True, cap_top=True, smooth=True)
    # Trailing warrior braids at back of neck
    for sx in (-1.0, 1.0):
        mb.add_limb([
            ((sx * 0.062 * s, 0.092 * s, hz + 0.14 * s), 0.028 * s, 0.028 * s, hw),
            ((sx * 0.078 * s, 0.118 * s, hz - 0.04 * s), 0.024 * s, 0.024 * s, hw),
            ((sx * 0.082 * s, 0.120 * s, hz - 0.14 * s), 0.012 * s, 0.012 * s, hw),
        ], color=c_hair, n_sides=8, smooth=True)

    # ICONIC HORNED IRON BARBARIAN HELM!
    mb_metal.add_loft([
        {"c": (0, 0.002 * s, hz + 0.145 * s), "rx": 0.108 * s, "ry": 0.118 * s, "n": 12, "rot": math.pi / 12, "w": hw},
        {"c": (0, 0.002 * s, hz + 0.175 * s), "rx": 0.116 * s, "ry": 0.126 * s, "n": 12, "rot": math.pi / 12, "w": hw},
        {"c": (0, 0.004 * s, hz + 0.232 * s), "rx": 0.098 * s, "ry": 0.110 * s, "n": 12, "rot": math.pi / 12, "w": hw},
        {"c": (0, 0.006 * s, hz + 0.278 * s), "rx": 0.045 * s, "ry": 0.056 * s, "n": 12, "rot": math.pi / 12, "w": hw},
    ], color=c_iron, ring_colors=[c_iron_d, c_iron, c_iron], cap_bottom=True, cap_top=True, smooth=True)
    mb_metal.add_wedge((0.0, -0.118 * s, hz + 0.118 * s), (0.024 * s, 0.024 * s, 0.088 * s), color=c_iron_d, weights=hw, smooth=False)
    # Dramatic sweeping curved ivory-bone bull horns!
    for sx in (-1.0, 1.0):
        mb.add_limb([
            ((sx * 0.098 * s, -0.004 * s, hz + 0.195 * s), 0.036 * s, 0.036 * s, hw),
            ((sx * 0.215 * s, -0.012 * s, hz + 0.245 * s), 0.028 * s, 0.028 * s, hw),
            ((sx * 0.275 * s, -0.035 * s, hz + 0.340 * s), 0.018 * s, 0.018 * s, hw),
            ((sx * 0.235 * s, -0.068 * s, hz + 0.425 * s), 0.006 * s, 0.006 * s, hw),
        ], color=c_horn, ring_colors=[c_horn, c_horn, c_horn_tip], n_sides=10, smooth=True)

    # HEAVY DOUBLE-BLADED BARBARIAN IRON BATTLEAXE in Weapon_R!
    def build_baxe_haft(m):
        m.add_loft([
            {"c": (0, 0, -0.28 * s), "rx": 0.024 * s, "ry": 0.026 * s, "n": 10},
            {"c": (0, 0,  0.84 * s), "rx": 0.026 * s, "ry": 0.028 * s, "n": 10},
        ], color="#5B3B1E", cap_bottom=True, cap_top=True, smooth=True)

    def build_baxe_head(m):
        for sy in (-1.0, 1.0):
            m.add_loft([
                ([(-0.026 * s, sy * 0.024 * s, 0.58 * s), (0.026 * s, sy * 0.024 * s, 0.58 * s),
                  ( 0.026 * s, sy * 0.024 * s, 0.78 * s), (-0.026 * s, sy * 0.024 * s, 0.78 * s)], None),
                ([(-0.018 * s, sy * 0.155 * s, 0.50 * s), (0.018 * s, sy * 0.155 * s, 0.50 * s),
                  ( 0.018 * s, sy * 0.155 * s, 0.86 * s), (-0.018 * s, sy * 0.155 * s, 0.86 * s)], None),
                ([(-0.004 * s, sy * 0.240 * s, 0.43 * s), (0.004 * s, sy * 0.240 * s, 0.43 * s),
                  ( 0.004 * s, sy * 0.240 * s, 0.92 * s), (-0.004 * s, sy * 0.240 * s, 0.92 * s)], None),
            ], color=c_iron, ring_colors=[c_iron_d, "#A6B0BC"], cap_bottom=True, cap_top=True, smooth=False)
        m.add_wedge((0, 0, 0.92 * s), (0.034 * s, 0.048 * s, 0.16 * s), taper_top=(0.14, 0.14), color="#A6B0BC", smooth=False)

    add_socket_attachment_to_mb(mb, arm_obj, "Weapon_R", build_baxe_haft)
    add_socket_attachment_to_mb(mb_metal, arm_obj, "Weapon_R", build_baxe_head)

    mb.finalize(make_hdos_material("HDOS_Barbarian_Matte", pbr="matte"), arm_obj)
    mb_metal.finalize(make_hdos_material("HDOS_Barbarian_Iron", pbr="metal"), arm_obj)

    author_humanoid_4_clips(arm_obj, scale=s, attack_style="crush", heavy=True)
    out = NPC_OUT_DIR / "barbarian.glb"
    export_glb(out)
    return out


# ==============================================================================
# 7. AL KHARID WARRIOR (1.76m palace guard w/ rich purple turban, gilded tunic & curved steel scimitar)
# ==============================================================================
def build_al_kharid_warrior_glb():
    clear_scene()
    s = 1.006  # ~1.76m proud desert palace guard!
    arm_obj = create_armature("AlKharidWarriorRig", make_human_bone_defs(scale=s, shoulder_w=0.21))
    mb = MonsterMeshBuilder("AlKharid_Cloth")
    mb_steel = MonsterMeshBuilder("AlKharid_Steel")
    mb_gold = MonsterMeshBuilder("AlKharid_Gold")

    c_skin = "#BA7C52"
    c_purple = "#6C2286"
    c_purple_d = "#48145C"
    c_purple_hi = "#8634A4"
    c_cream = "#EAE0C6"
    c_crimson = "#A82032"
    c_gold = "#F0BE30"
    c_steel = "#B8C4D0"
    c_steel_d = "#7C8896"
    c_boots = "#4E341C"
    c_beard = "#201814"

    g = build_humanoid_body(
        mb, s=s, skin=c_skin, torso=c_purple, sleeves=c_cream, legs=c_cream,
        boots=c_boots, hands=c_skin, belt_color=c_crimson,
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz = g["z_head0"]

    # Neat trimmed desert warrior goatee & mustache
    mb.add_loft([
        {"c": (0, -0.056 * s, hz - 0.015 * s), "rx": 0.044 * s, "ry": 0.042 * s, "n": 10, "w": hw},
        {"c": (0, -0.036 * s, hz + 0.048 * s), "rx": 0.068 * s, "ry": 0.060 * s, "n": 10, "w": hw, "front_y": 1.12},
    ], color=c_beard, cap_bottom=True, cap_top=True, smooth=True)
    mb.add_wedge((0.0, -0.095 * s, hz + 0.072 * s), (0.088 * s, 0.024 * s, 0.020 * s), color=c_beard, weights=hw, smooth=True)

    # RICH LAYERED PURPLE PALACE TURBAN w/ gleaming Gold Clasp & Turquoise Jewel!
    mb.add_loft([
        {"c": (0,  0.004 * s, hz + 0.148 * s), "rx": 0.118 * s, "ry": 0.128 * s, "n": 14, "w": hw},
        {"c": (0,  0.006 * s, hz + 0.195 * s), "rx": 0.156 * s, "ry": 0.166 * s, "n": 14, "w": hw},
        {"c": (0,  0.010 * s, hz + 0.258 * s), "rx": 0.158 * s, "ry": 0.168 * s, "n": 14, "w": hw},
        {"c": (0,  0.012 * s, hz + 0.308 * s), "rx": 0.116 * s, "ry": 0.124 * s, "n": 14, "w": hw},
        {"c": (0,  0.012 * s, hz + 0.340 * s), "rx": 0.056 * s, "ry": 0.062 * s, "n": 14, "w": hw},
    ], color=c_purple, ring_colors=[c_purple_d, c_purple, c_purple_hi, c_purple], cap_bottom=True, cap_top=True, smooth=True)
    # Crossed turban cloth fold ridges
    for sx in (-1.0, 1.0):
        mb.add_limb([
            ((0.0, -0.158 * s, hz + 0.205 * s), 0.028 * s, 0.026 * s, hw),
            ((sx * 0.145 * s, -0.055 * s, hz + 0.245 * s), 0.032 * s, 0.028 * s, hw),
            ((sx * 0.110 * s,  0.120 * s, hz + 0.265 * s), 0.026 * s, 0.024 * s, hw),
        ], color=c_purple_hi, n_sides=8, smooth=True)
    # Gleaming Gold Turban Brooch & Feather Accent
    mb_gold.add_lobe((0.0, -0.166 * s, hz + 0.228 * s), (0.034 * s, 0.020 * s, 0.044 * s), c_gold, hw, subdiv=2, smooth=True)
    mb.add_lobe((0.0, -0.180 * s, hz + 0.228 * s), (0.018 * s, 0.014 * s, 0.024 * s), "#1EC8CC", hw, subdiv=2, smooth=True, ao_strength=0.1)
    # Trailing silk turban tail down back of neck
    mb.add_wedge((0.0, 0.132 * s, hz + 0.08 * s), (0.095 * s, 0.026 * s, 0.22 * s), taper_top=(0.75, 0.8), color=c_purple_d, weights=hw, rot_euler=(math.radians(12), 0, 0), smooth=True)

    # GILDED PURPLE DESERT TUNIC OVER-SKIRT, GOLD BROCADE TRIM & CRIMSON/GOLD SASH!
    mb.add_loft([
        {"c": (0, 0.0, 0.64 * s), "rx": 0.236 * s, "ry": 0.160 * s, "n": 14, "w": {"Pelvis": 0.45, "Thigh_L": 0.275, "Thigh_R": 0.275}},
        {"c": (0, 0.0, 0.90 * s), "rx": 0.188 * s, "ry": 0.128 * s, "n": 14, "w": {"Pelvis": 1.0}},
        {"c": (0, 0.0, 1.04 * s), "rx": 0.168 * s, "ry": 0.114 * s, "n": 14, "w": {"Spine": 1.0}},
    ], color=c_purple, ring_colors=[c_purple_d, c_crimson], cap_bottom=True, cap_top=True, smooth=True)
    # Gleaming gold tunic hem band, waist sash, V-neckline brocade & gilded shoulder epaulettes!
    mb_gold.add_loft([
        {"c": (0, 0.0, 0.63 * s), "rx": 0.242 * s, "ry": 0.164 * s, "n": 14, "w": {"Pelvis": 0.45, "Thigh_L": 0.275, "Thigh_R": 0.275}},
        {"c": (0, 0.0, 0.69 * s), "rx": 0.234 * s, "ry": 0.158 * s, "n": 14, "w": {"Pelvis": 0.50, "Thigh_L": 0.25, "Thigh_R": 0.25}},
    ], color=c_gold, cap_bottom=False, cap_top=False, smooth=True)
    mb_gold.add_loft([
        {"c": (0, 0.0, 0.99 * s), "rx": 0.172 * s, "ry": 0.118 * s, "n": 12, "w": {"Spine": 1.0}},
        {"c": (0, 0.0, 1.06 * s), "rx": 0.172 * s, "ry": 0.118 * s, "n": 12, "w": {"Spine": 1.0}},
    ], color=c_gold, cap_bottom=False, cap_top=False, smooth=True)
    mb_gold.add_wedge((0.0, -0.130 * s, 1.24 * s), (0.046 * s, 0.020 * s, 0.36 * s), color=c_gold, weights=cw, smooth=False)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa = f"UpperArm_{side}", f"Forearm_{side}"
        mb_gold.add_lobe((sx * 0.225 * s, 0.0, 1.40 * s), (0.088 * s, 0.086 * s, 0.054 * s), c_gold, {"Chest": 0.5, ua: 0.5}, subdiv=2, smooth=True)
        # Gold-trimmed desert wrist bracers
        mb_gold.add_loft([
            {"c": (sx * 0.245 * s, -0.016 * s, 0.89 * s), "rx": 0.052 * s, "ry": 0.052 * s, "n": 10, "w": {fa: 1.0}},
            {"c": (sx * 0.242 * s, -0.004 * s, 0.99 * s), "rx": 0.056 * s, "ry": 0.056 * s, "n": 10, "w": {fa: 1.0}},
        ], color=c_gold, cap_bottom=True, cap_top=True, smooth=True)

    # ICONIC CURVED STEEL SCIMITAR w/ Golden Knuckle-Bow Guard in Weapon_R!
    def build_scim_blade(m):
        m.add_diamond_blade([
            (0,  0.000 * s, 0.11 * s, 0.054 * s, 0.020 * s),
            (0,  0.024 * s, 0.30 * s, 0.068 * s, 0.020 * s),
            (0,  0.042 * s, 0.54 * s, 0.098 * s, 0.022 * s),
            (0,  0.015 * s, 0.76 * s, 0.132 * s, 0.020 * s),
            (0, -0.058 * s, 0.90 * s, 0.068 * s, 0.014 * s),
        ], c_steel, c_steel_d)

    def build_scim_gold(m):
        m.add_lobe((0, 0, -0.095 * s), (0.028 * s, 0.028 * s, 0.028 * s), c_gold, subdiv=2, smooth=True)
        m.add_wedge((0, 0, 0.105 * s), (0.042 * s, 0.155 * s, 0.028 * s), color=c_gold, smooth=False)
        m.add_limb([
            ((0, -0.070 * s,  0.10 * s), 0.012 * s, 0.012 * s, None),
            ((0, -0.102 * s,  0.01 * s), 0.012 * s, 0.012 * s, None),
            ((0, -0.060 * s, -0.08 * s), 0.012 * s, 0.012 * s, None),
        ], color=c_gold, n_sides=8, smooth=True)

    def build_scim_grip(m):
        m.add_loft([
            {"c": (0, 0, -0.08 * s), "rx": 0.020 * s, "ry": 0.024 * s, "n": 10},
            {"c": (0, 0,  0.10 * s), "rx": 0.022 * s, "ry": 0.026 * s, "n": 10},
        ], color=c_purple_d, cap_bottom=True, cap_top=True, smooth=True)

    add_socket_attachment_to_mb(mb_steel, arm_obj, "Weapon_R", build_scim_blade)
    add_socket_attachment_to_mb(mb_gold, arm_obj, "Weapon_R", build_scim_gold)
    add_socket_attachment_to_mb(mb, arm_obj, "Weapon_R", build_scim_grip)

    mb.finalize(make_hdos_material("HDOS_AlKharid_Matte", pbr="matte"), arm_obj)
    mb_steel.finalize(make_hdos_material("HDOS_AlKharid_Steel", pbr="metal"), arm_obj)
    mb_gold.finalize(make_hdos_material("HDOS_AlKharid_Gold", pbr="gold"), arm_obj)

    author_humanoid_4_clips(arm_obj, scale=s, attack_style="slash")
    out = NPC_OUT_DIR / "al_kharid_warrior.glb"
    export_glb(out)
    return out


# ==============================================================================
# 8. COUNT DRAYNOR (1.92m terrifying Vampyre Slayer boss w/ pale gaunt face, glowing red eyes,
#    tall crimson-lined black cloak, clawed hands & bat-wing silhouette!)
# ==============================================================================
def build_count_draynor_glb():
    clear_scene()
    s = 1.095  # ~1.92m towering aristocratic vampire boss!
    arm_obj = create_armature(
        "CountDraynorRig",
        make_human_bone_defs(scale=s, shoulder_w=0.22, cloak_wings=True),
    )
    mb = MonsterMeshBuilder("CountDraynor_Body")
    mb_gold = MonsterMeshBuilder("CountDraynor_Gold")
    mb_eye = MonsterMeshBuilder("CountDraynor_Eyes")

    c_pale = "#D6DCE4"
    c_pale_sh = "#9EA6B6"
    c_coat = "#14141C"
    c_waist = "#8C121E"
    c_crimson = "#A81420"
    c_cravat = "#EAE4DC"
    c_hair = "#121218"
    c_fang = "#FAF8F0"
    c_claw = "#241016"
    c_gold = "#E8B42E"

    g = build_humanoid_body(
        mb, s=s, skin=c_pale, torso=c_coat, sleeves=c_coat, legs="#181822",
        boots="#101014", hands=c_pale, shoulder_w=0.22, hip_w=0.148, waist_w=0.132,
        chest_w=0.236, arm_r=0.96, include_eyes=False, belt_color=c_waist,
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz = g["z_head0"]

    # Gaunt sculpted cheekbones, sharp vampiric pointed ears, widow's peak raven hair & fangs!
    for sx in (-1.0, 1.0):
        # Hollow dark eye sockets framing glowing red eyes
        mb.add_lobe((sx * 0.036 * s, -0.095 * s, hz + 0.124 * s), (0.026 * s, 0.016 * s, 0.018 * s), c_pale_sh, hw, subdiv=1, smooth=True)
        # Glowing piercing RED VAMPIRE EYES!
        mb_eye.add_lobe((sx * 0.036 * s, -0.106 * s, hz + 0.125 * s), (0.015 * s, 0.012 * s, 0.010 * s), "#FF1620", hw, subdiv=2, smooth=True, ao_strength=0.02)
        # Severe angled dark vampire brows
        mb.add_wedge(
            (sx * 0.038 * s, -0.108 * s, hz + 0.146 * s), (0.044 * s, 0.018 * s, 0.012 * s),
            color=c_hair, weights=hw, rot_euler=(0, sx * math.radians(18), 0), smooth=False,
        )
        # Pointed aristocratic vampire ears
        mb.add_limb([
            ((sx * 0.088 * s, 0.005 * s, hz + 0.106 * s), 0.018 * s, 0.024 * s, hw),
            ((sx * 0.142 * s, 0.038 * s, hz + 0.148 * s), 0.007 * s, 0.010 * s, hw),
        ], color=c_pale_sh, n_sides=8, smooth=True)
        # Razor-sharp gleaming ivory FANGS!
        mb.add_wedge(
            (sx * 0.018 * s, -0.098 * s, hz + 0.046 * s), (0.009 * s, 0.009 * s, 0.028 * s),
            taper_top=(0.15, 0.15), color=c_fang, weights=hw, rot_euler=(math.radians(180), 0, 0), smooth=False,
        )
    # Snarling crimson-dark mouth
    mb.add_quad_patch(
        (-0.026 * s, -0.094 * s, hz + 0.044 * s), (0.026 * s, -0.094 * s, hz + 0.044 * s),
        ( 0.024 * s, -0.094 * s, hz + 0.060 * s), (-0.024 * s, -0.094 * s, hz + 0.060 * s),
        color="#360A10", weights=hw, ao_strength=0.05,
    )
    # Slicked-back raven widow's-peak hair
    add_hair_short_geom(mb, hz, s, c_hair, hw)
    mb.add_wedge((0.0, -0.100 * s, hz + 0.172 * s), (0.042 * s, 0.024 * s, 0.044 * s), taper_top=(0.2, 0.5), color=c_hair, weights=hw, rot_euler=(math.radians(180), 0, 0), smooth=False)

    # Blood-crimson aristocratic V-waistcoat w/ sleek tailored black lapels, lace cravat & gold-ruby medallion!
    mb.add_wedge((0.0, -0.122 * s, 1.21 * s), (0.140 * s, 0.028 * s, 0.34 * s), taper_top=(0.95, 0.9), color=c_waist, weights=cw, smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_wedge(
            (sx * 0.072 * s, -0.130 * s, 1.26 * s), (0.044 * s, 0.024 * s, 0.26 * s),
            taper_top=(1.1, 0.9), color="#1D1D28", weights=cw,
            rot_euler=(0, sx * math.radians(16), 0), smooth=False,
        )
    mb.add_wedge((0.0, -0.134 * s, 1.37 * s), (0.068 * s, 0.028 * s, 0.105 * s), taper_top=(0.75, 0.8), color=c_cravat, weights=cw, smooth=True)
    mb_gold.add_lobe((0.0, -0.146 * s, 1.38 * s), (0.026 * s, 0.016 * s, 0.030 * s), c_gold, cw, subdiv=2, smooth=True)
    mb_eye.add_lobe((0.0, -0.156 * s, 1.38 * s), (0.014 * s, 0.010 * s, 0.016 * s), "#E01422", cw, subdiv=1, smooth=True, ao_strength=0.05)

    # Long aristocratic gothic coat tails
    mb.add_loft([
        {"c": (0, 0.02 * s, 0.44 * s), "rx": 0.24 * s, "ry": 0.16 * s, "n": 12, "w": {"Pelvis": 0.4, "Thigh_L": 0.3, "Thigh_R": 0.3}},
        {"c": (0, 0.01 * s, 0.84 * s), "rx": 0.175 * s, "ry": 0.12 * s, "n": 12, "w": {"Pelvis": 1.0}},
    ], color=c_coat, cap_bottom=True, cap_top=True, smooth=True)

    # LONG GAUNT CLAWED VAMPIRE HANDS (3 splayed curved talons per hand!)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ha = f"Hand_{side}"
        hx_p = sx * (g["sw"] + 0.035 * s)
        for ox, oy, tilt_y in ((-0.022, -0.042, 16), (0.000, -0.055, 0), (0.022, -0.042, -16)):
            mb.add_limb([
                ((hx_p + ox * s, oy * s, g["z_hand"] + 0.01 * s), 0.010 * s, 0.010 * s, {ha: 1.0}),
                ((hx_p + (ox * 1.4) * s, (oy - 0.035) * s, g["z_hand"] - 0.045 * s), 0.008 * s, 0.008 * s, {ha: 1.0}),
                ((hx_p + (ox * 1.1) * s, (oy - 0.062) * s, g["z_hand"] - 0.088 * s), 0.003 * s, 0.003 * s, {ha: 1.0}),
            ], color=c_claw, n_sides=6, smooth=False)

    # TALL SCALLOPED CRIMSON-LINED HIGH VAMPIRE COLLAR (Collar_L / Collar_R)!
    for side, sx in (("L", 1.0), ("R", -1.0)):
        col_w = {f"Collar_{side}": 1.0}
        pts_col = [
            ((0.0,           0.095 * s, 1.42 * s), cw),
            ((sx * 0.13 * s, 0.045 * s, 1.42 * s), cw),
            ((sx * 0.20 * s, 0.095 * s, 1.66 * s), col_w),
            ((sx * 0.14 * s, 0.135 * s, 1.81 * s), col_w),
            ((sx * 0.05 * s, 0.142 * s, 1.72 * s), cw),
            ((0.0,           0.145 * s, 1.74 * s), cw),
        ]
        mb.add_thick_sheet(pts_col, thickness=0.018 * s, normal_hint=(0, -1, 0), color_front=c_crimson, color_back=c_coat, smooth=True)

    # DRAMATIC VERTICAL CRIMSON-LINED BLACK CLOAK (center Cape_Back + curved scalloped BAT-WING Cloak_L/R!)
    add_socket_attachment_to_mb(
        mb, arm_obj, "Cape_Back",
        lambda m: add_vertical_cape_geom(m, (0, 0, 0), s, color=c_coat, inner_color=c_crimson, trim_color=c_crimson, length=1.18, width_top=0.22, width_bot=0.30),
    )

    # Articulated SCALLOPED BAT-WING Cloak Panels (curved dark ribs + concave arched bat-wing hem!)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        wn = f"Cloak_{side}"
        ww = {wn: 1.0}
        sh_pt = (sx * 0.19 * s, 0.115 * s, 1.40 * s)
        apex_pt = (sx * 0.42 * s, 0.215 * s, 1.56 * s)
        tip_pt = (sx * 0.64 * s, 0.285 * s, 1.18 * s)
        sp1 = (sx * 0.56 * s, 0.275 * s, 0.56 * s)
        notch1 = (sx * 0.44 * s, 0.255 * s, 0.72 * s)
        sp2 = (sx * 0.36 * s, 0.235 * s, 0.40 * s)
        notch2 = (sx * 0.26 * s, 0.215 * s, 0.56 * s)
        in_lo = (sx * 0.21 * s, 0.185 * s, 0.32 * s)
        in_mid = (sx * 0.18 * s, 0.145 * s, 0.88 * s)

        # Curved dark bat-wing cloak spine & ribs
        mb.add_limb([
            (sh_pt, 0.026 * s, 0.024 * s, {"Chest": 0.4, wn: 0.6}),
            (apex_pt, 0.022 * s, 0.020 * s, ww),
            (tip_pt, 0.011 * s, 0.011 * s, ww),
        ], color=c_coat, n_sides=8, smooth=True)
        for rib_end in (sp1, sp2):
            mb.add_limb([(apex_pt, 0.014 * s, 0.014 * s, ww), (rib_end, 0.007 * s, 0.007 * s, ww)], color=c_coat, n_sides=6, smooth=True)

        # Concave scalloped bat-wing panels (vivid blood-crimson inside -Y, pitch-black outside +Y!)
        mb.add_thick_sheet(
            [(sh_pt, {"Chest": 0.5, wn: 0.5}), (apex_pt, ww), (sp2, ww), (notch2, ww), (in_lo, {"Chest": 0.25, wn: 0.75}), (in_mid, {"Chest": 0.5, wn: 0.5})],
            thickness=0.018 * s, normal_hint=(0, -1, 0), color_front=c_crimson, color_back=c_coat, smooth=True,
        )
        mb.add_thick_sheet(
            [(apex_pt, ww), (sp1, ww), (notch1, ww), (sp2, ww)],
            thickness=0.016 * s, normal_hint=(0, -1, 0), color_front=c_crimson, color_back=c_coat, smooth=True,
        )
        mb.add_thick_sheet(
            [(apex_pt, ww), (tip_pt, ww), (sp1, ww)],
            thickness=0.015 * s, normal_hint=(0, -1, 0), color_front=c_crimson, color_back=c_coat, smooth=True,
        )

    mb.finalize(make_hdos_material("HDOS_CountDraynor_Matte", pbr="matte"), arm_obj)
    mb_gold.finalize(make_hdos_material("HDOS_CountDraynor_Gold", pbr="gold"), arm_obj)
    mb_eye.finalize(make_hdos_material("HDOS_CountDraynor_Eyes", pbr="emissive", emissive_hex="#FF1824"), arm_obj)

    author_humanoid_4_clips(arm_obj, scale=s, attack_style="vampire_claw", has_cloak_wings=True)
    out = NPC_OUT_DIR / "count_draynor.glb"
    export_glb(out)
    return out


# ==============================================================================
# 9. ELVARG DRAGON (3.2m long iconic winged F2P Green Dragon boss w/ fiery breath attack!)
# ==============================================================================
def build_elvarg_dragon_glb():
    clear_scene()
    # Iconic 3.2m long Green Dragon Boss (snout y ~ -1.36m to tail tip y ~ +1.84m -> ~3.20m length!)
    # Sweeping bat wings ~3.2m wingspan, proud neck & horned head ~2.10m tall, 4 clawed legs grounded at Z=0!
    bones = [
        ("Root",         (0.0,  0.00, 0.00), (0.0,  0.00, 0.18), None,           None),
        ("Pelvis",       (0.0,  0.26, 0.86), (0.0,  0.06, 0.88), "Root",         None),
        ("Spine",        (0.0,  0.06, 0.88), (0.0, -0.22, 0.94), "Pelvis",       None),
        ("Chest",        (0.0, -0.22, 0.94), (0.0, -0.58, 1.06), "Spine",        None),
        ("Neck_1",       (0.0, -0.58, 1.08), (0.0, -0.78, 1.38), "Chest",        None),
        ("Neck_2",       (0.0, -0.78, 1.38), (0.0, -0.94, 1.72), "Neck_1",       None),
        ("Head",         (0.0, -0.94, 1.72), (0.0, -1.34, 1.66), "Neck_2",       None),
        ("Jaw",          (0.0, -1.00, 1.60), (0.0, -1.34, 1.56), "Head",         None),
        ("Fire_Breath",  (0.0, -1.08, 1.62), (0.0, -1.16, 1.61), "Head",         None),

        ("Tail_1",       (0.0,  0.34, 0.84), (0.0,  0.72, 0.72), "Pelvis",       None),
        ("Tail_2",       (0.0,  0.72, 0.72), (0.0,  1.10, 0.56), "Tail_1",       None),
        ("Tail_3",       (0.0,  1.10, 0.56), (0.0,  1.42, 0.50), "Tail_2",       None),
        ("Tail_4",       (0.0,  1.42, 0.50), (0.0,  1.68, 0.60), "Tail_3",       None),

        ("Wing_L_Upper", ( 0.24, -0.34, 1.16), ( 0.74, -0.18, 1.68), "Chest",        None),
        ("Wing_L_Mid",   ( 0.74, -0.18, 1.68), ( 1.28, -0.02, 2.02), "Wing_L_Upper", None),
        ("Wing_L_Tip",   ( 1.28, -0.02, 2.02), ( 1.68,  0.22, 1.62), "Wing_L_Mid",   None),

        ("Wing_R_Upper", (-0.24, -0.34, 1.16), (-0.74, -0.18, 1.68), "Chest",        None),
        ("Wing_R_Mid",   (-0.74, -0.18, 1.68), (-1.28, -0.02, 2.02), "Wing_R_Upper", None),
        ("Wing_R_Tip",   (-1.28, -0.02, 2.02), (-1.68,  0.22, 1.62), "Wing_R_Mid",   None),

        ("Leg_FL_U",     ( 0.30, -0.44, 0.88), ( 0.38, -0.38, 0.46), "Chest",        None),
        ("Leg_FL_L",     ( 0.38, -0.38, 0.46), ( 0.38, -0.50, 0.12), "Leg_FL_U",     None),
        ("Foot_FL",      ( 0.38, -0.50, 0.12), ( 0.40, -0.68, 0.02), "Leg_FL_L",     None),

        ("Leg_FR_U",     (-0.30, -0.44, 0.88), (-0.38, -0.38, 0.46), "Chest",        None),
        ("Leg_FR_L",     (-0.38, -0.38, 0.46), (-0.38, -0.50, 0.12), "Leg_FR_U",     None),
        ("Foot_FR",      (-0.38, -0.50, 0.12), (-0.40, -0.68, 0.02), "Leg_FR_L",     None),

        ("Leg_BL_U",     ( 0.28,  0.30, 0.84), ( 0.38,  0.46, 0.46), "Pelvis",       None),
        ("Leg_BL_L",     ( 0.38,  0.46, 0.46), ( 0.36,  0.32, 0.12), "Leg_BL_U",     None),
        ("Foot_BL",      ( 0.36,  0.32, 0.12), ( 0.38,  0.12, 0.02), "Leg_BL_L",     None),

        ("Leg_BR_U",     (-0.28,  0.30, 0.84), (-0.38,  0.46, 0.46), "Pelvis",       None),
        ("Leg_BR_L",     (-0.38,  0.46, 0.46), (-0.36,  0.32, 0.12), "Leg_BR_U",     None),
        ("Foot_BR",      (-0.36,  0.32, 0.12), (-0.38,  0.12, 0.02), "Leg_BR_L",     None),
    ]
    arm_obj = create_armature("ElvargDragonRig", bones)
    mb_scale = MonsterMeshBuilder("Elvarg_Scales")
    mb_bone = MonsterMeshBuilder("Elvarg_HornsWings")
    mb_fire = MonsterMeshBuilder("Elvarg_FireEyes")

    c_emerald = "#247A30"
    c_emerald_d = "#165220"
    c_jade = "#3C9E46"
    c_belly = "#CCB878"
    c_belly_d = "#9E8C54"
    c_wing_in = "#3E6B2E"
    c_wing_out = "#1B461E"
    c_horn = "#E8DCB8"
    c_horn_d = "#6E6044"
    c_claw = "#26221E"
    c_mouth = "#6E181E"

    def dragon_body_color(fc, ri, i, n):
        # Armored cream-ochre belly scales underneath, darker emerald back ridge!
        if fc.z < 0.72 and abs(fc.x) < 0.24:
            return c_belly if (ri % 2 == 0) else c_belly_d
        if fc.z > 1.12 and abs(fc.x) < 0.16:
            return c_emerald_d
        if (ri + i) % 3 == 0:
            return c_jade
        return c_emerald

    # 1. SCALY EMERALD TORSO & NECK (12-sided muscular dragon chest & arched S-neck!)
    mb_scale.add_limb([
        ((0.0,  0.44, 0.82), 0.22, 0.20, {"Pelvis": 0.6, "Tail_1": 0.4}),
        ((0.0,  0.24, 0.88), 0.32, 0.28, {"Pelvis": 1.0}),
        ((0.0, -0.02, 0.90), 0.30, 0.26, {"Spine": 1.0}),
        ((0.0, -0.32, 1.00), 0.37, 0.34, {"Chest": 1.0}),
        ((0.0, -0.56, 1.08), 0.31, 0.29, {"Chest": 0.7, "Neck_1": 0.3}),
    ], color=c_emerald, n_sides=12, smooth=True, color_fn=dragon_body_color)

    # Armored cream belly plates running under chest & neck
    for py, pz, rx, bw_d in (
        (0.18, 0.64, 0.18, {"Pelvis": 1.0}),
        (-0.04, 0.65, 0.20, {"Spine": 1.0}),
        (-0.28, 0.69, 0.24, {"Chest": 1.0}),
        (-0.52, 0.80, 0.20, {"Chest": 0.7, "Neck_1": 0.3}),
    ):
        mb_scale.add_lobe((0.0, py, pz), (rx, 0.15, 0.08), c_belly, bw_d, subdiv=2, smooth=True)

    # Sinuous armored dragon neck
    mb_scale.add_limb([
        ((0.0, -0.56, 1.08), 0.22, 0.22, {"Chest": 0.35, "Neck_1": 0.65}),
        ((0.0, -0.72, 1.28), 0.175, 0.185, {"Neck_1": 0.7, "Neck_2": 0.3}),
        ((0.0, -0.84, 1.52), 0.155, 0.165, {"Neck_1": 0.2, "Neck_2": 0.8}),
        ((0.0, -0.94, 1.70), 0.145, 0.155, {"Neck_2": 0.3, "Head": 0.7}),
    ], color=c_emerald, n_sides=12, ring_colors=[c_emerald, c_jade, c_emerald], smooth=True)

    # 2. SCULPTED HORNED DRAGON HEAD & ARTICULATED FANGED JAW!
    hw, jw = {"Head": 1.0}, {"Jaw": 1.0}
    # Cranium + snout bridge
    mb_scale.add_limb([
        ((0.0, -0.90, 1.74), 0.165, 0.155, hw),
        ((0.0, -1.08, 1.72), 0.145, 0.125, hw),
        ((0.0, -1.26, 1.67), 0.108, 0.088, hw),
        ((0.0, -1.40, 1.64), 0.068, 0.056, hw),
    ], color=c_emerald, n_sides=10, smooth=True)
    # Armored reptilian brow ridges, flared nostrils & cheek horns
    for sx in (-1.0, 1.0):
        mb_scale.add_wedge(
            (sx * 0.105, -1.06, 1.81), (0.068, 0.155, 0.055),
            taper_top=(0.6, 0.7), color=c_emerald_d, weights=hw,
            rot_euler=(math.radians(8), sx * math.radians(18), 0), smooth=False,
        )
        mb_scale.add_lobe((sx * 0.058, -1.36, 1.69), (0.032, 0.042, 0.028), c_emerald_d, hw, subdiv=1, smooth=True)
        # Sweeping iconic backward-curved ivory Dragon Horns!
        mb_bone.add_limb([
            ((sx * 0.10, -0.94, 1.82), 0.056, 0.056, hw),
            ((sx * 0.21, -0.74, 1.98), 0.042, 0.042, hw),
            ((sx * 0.28, -0.52, 2.12), 0.024, 0.024, hw),
            ((sx * 0.26, -0.36, 2.22), 0.008, 0.008, hw),
        ], color=c_horn, ring_colors=[c_horn, c_horn, c_horn_d], n_sides=10, smooth=True)
        # Secondary lower jaw-cheek spikes
        mb_bone.add_limb([
            ((sx * 0.14, -0.96, 1.68), 0.030, 0.030, hw),
            ((sx * 0.24, -0.82, 1.70), 0.009, 0.009, hw),
        ], color=c_horn_d, n_sides=8, smooth=True)
        # BLAZING EMISSIVE GOLDEN-ORANGE DRAGON EYES!
        mb_fire.add_lobe((sx * 0.112, -1.08, 1.755), (0.030, 0.034, 0.024), "#FFA814", hw, subdiv=2, smooth=True, ao_strength=0.02)
        # Upper jaw ivory dragon fangs
        for fy in (-1.18, -1.26, -1.34):
            mb_bone.add_wedge(
                (sx * 0.072, fy, 1.59), (0.018, 0.018, 0.052), taper_top=(0.15, 0.15),
                color=c_horn, weights=hw, rot_euler=(math.radians(180), 0, 0), smooth=False,
            )

    # Articulated Lower Jaw + lower teeth + dark crimson mouth throat
    mb_scale.add_limb([
        ((0.0, -0.98, 1.58), 0.118, 0.068, jw),
        ((0.0, -1.18, 1.55), 0.092, 0.054, jw),
        ((0.0, -1.36, 1.54), 0.056, 0.042, jw),
    ], color=c_belly, ring_colors=[c_belly_d, c_belly], n_sides=10, smooth=True)
    mb_scale.add_wedge((0.0, -1.16, 1.585), (0.11, 0.28, 0.026), color=c_mouth, weights=jw, smooth=True)
    for sx in (-1.0, 1.0):
        for fy in (-1.20, -1.30):
            mb_bone.add_wedge((sx * 0.058, fy, 1.595), (0.015, 0.015, 0.042), taper_top=(0.15, 0.15), color=c_horn, weights=jw, smooth=False)

    # Tucked FIERY DRAGONBREATH CONE inside mouth on Fire_Breath bone!
    # At rest scale (1,1,1) it is a tiny 0.04m glowing ember core tucked inside Elvarg's throat;
    # during `attack` frames 12..22, Fire_Breath scales up to blast an unforgettable blazing flame plume forward!
    fb_w = {"Fire_Breath": 1.0}
    mb_fire.add_limb([
        ((0.0, -1.08, 1.62), 0.010, 0.010, fb_w),
        ((0.0, -1.11, 1.62), 0.018, 0.016, fb_w),
        ((0.0, -1.15, 1.61), 0.024, 0.022, fb_w),
        ((0.0, -1.18, 1.61), 0.008, 0.008, fb_w),
    ], color="#FF5A10", ring_colors=["#FFF068", "#FF9418", "#E82C0C"], n_sides=10, smooth=True, ao_strength=0.02)

    # 3. LONG SINUOUS SPIKED DRAGON TAIL (reaching y = +1.70m -> ~3.20m exact nose-to-tail!)
    mb_scale.add_limb([
        ((0.0, 0.34, 0.84), 0.20, 0.18, {"Pelvis": 0.35, "Tail_1": 0.65}),
        ((0.0, 0.72, 0.72), 0.14, 0.13, {"Tail_1": 0.5, "Tail_2": 0.5}),
        ((0.0, 1.10, 0.56), 0.10, 0.095, {"Tail_2": 0.5, "Tail_3": 0.5}),
        ((0.0, 1.42, 0.50), 0.068, 0.064, {"Tail_3": 0.5, "Tail_4": 0.5}),
        ((0.0, 1.68, 0.60), 0.026, 0.026, {"Tail_4": 1.0}),
    ], color=c_emerald, n_sides=10, ring_colors=[c_emerald, c_jade, c_emerald, c_emerald_d], smooth=True)
    # Deadly barbed tail spade & double tail spikes at tip!
    mb_bone.add_wedge(
        (0.0, 1.72, 0.63), (0.24, 0.32, 0.048), taper_top=(0.15, 0.15),
        color=c_emerald_d, weights={"Tail_4": 1.0}, rot_euler=(math.radians(34), 0, 0), smooth=False,
    )
    for sx in (-1.0, 1.0):
        mb_bone.add_wedge(
            (sx * 0.10, 1.60, 0.60), (0.036, 0.044, 0.18), taper_top=(0.12, 0.12),
            color=c_horn, weights={"Tail_4": 1.0}, rot_euler=(math.radians(48), sx * math.radians(36), 0), smooth=False,
        )

    # Prominent Dorsal Bone-Ivory Spine Crest running from Head/Neck down the Spiked Tail!
    dorsal_spines = [
        ((0.0, -0.84, 1.80), 0.18, {"Neck_2": 1.0}, 35),
        ((0.0, -0.72, 1.56), 0.21, {"Neck_1": 0.5, "Neck_2": 0.5}, 42),
        ((0.0, -0.56, 1.34), 0.23, {"Neck_1": 1.0}, 52),
        ((0.0, -0.36, 1.32), 0.25, {"Chest": 1.0}, 62),
        ((0.0, -0.10, 1.22), 0.24, {"Spine": 1.0}, 68),
        ((0.0,  0.18, 1.18), 0.22, {"Pelvis": 1.0}, 70),
        ((0.0,  0.46, 1.02), 0.19, {"Tail_1": 1.0}, 72),
        ((0.0,  0.78, 0.86), 0.17, {"Tail_2": 1.0}, 74),
        ((0.0,  1.14, 0.70), 0.15, {"Tail_3": 1.0}, 72),
        ((0.0,  1.44, 0.62), 0.13, {"Tail_4": 1.0}, 60),
    ]
    for pos, h_sp, wt_sp, tilt in dorsal_spines:
        mb_bone.add_wedge(
            pos, (0.048, 0.105, h_sp), taper_top=(0.12, 0.12),
            color=c_horn, weights=wt_sp, rot_euler=(math.radians(tilt), 0, 0), smooth=False,
        )

    # 4. SWEEPING ARTICULATED SCALLOPED BAT-STYLE DRAGON WINGS (~3.35m span!)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        wu, wm, wt = f"Wing_{side}_Upper", f"Wing_{side}_Mid", f"Wing_{side}_Tip"
        p_sh = (sx * 0.24, -0.34, 1.16)
        p_elb = (sx * 0.74, -0.18, 1.68)
        p_wri = (sx * 1.28, -0.02, 2.02)
        p_tip = (sx * 1.72,  0.24, 1.62)
        p_f1 = (sx * 1.54,  0.34, 1.08)
        p_f2 = (sx * 1.10,  0.32, 0.94)
        p_f3 = (sx * 0.64,  0.22, 0.92)
        p_body = (sx * 0.26,  0.08, 0.98)
        # Concave bat-wing scalloped mid-points between each finger strut!
        p_sc1 = (sx * 1.56, 0.26, 1.40)
        p_sc2 = (sx * 1.28, 0.28, 1.16)
        p_sc3 = (sx * 0.86, 0.22, 1.10)
        p_sc4 = (sx * 0.44, 0.14, 1.06)

        mb_scale.add_limb([
            (p_sh,  0.072, 0.068, {"Chest": 0.35, wu: 0.65}),
            (p_elb, 0.056, 0.054, {wu: 0.5, wm: 0.5}),
            (p_wri, 0.046, 0.044, {wm: 0.5, wt: 0.5}),
            (p_tip, 0.018, 0.018, {wt: 1.0}),
        ], color=c_emerald_d, n_sides=10, smooth=True)

        mb_bone.add_limb([
            (p_wri, 0.032, 0.032, {wm: 0.5, wt: 0.5}),
            ((sx * 1.32, -0.16, 2.18), 0.010, 0.010, {wm: 0.5, wt: 0.5}),
        ], color=c_horn, n_sides=8, smooth=True)

        for p_end, w_end in ((p_f1, {wt: 0.7, wm: 0.3}), (p_f2, {wm: 0.8, wu: 0.2}), (p_f3, {wu: 0.7, wm: 0.3})):
            mb_bone.add_limb([
                (p_wri, 0.024, 0.024, {wm: 0.5, wt: 0.5}),
                (p_end, 0.010, 0.010, w_end),
            ], color=c_horn_d, n_sides=6, smooth=True)

        # Concave scalloped leathery bat-wing membrane panels!
        panels = [
            [(p_sh, {"Chest": 0.4, wu: 0.6}), (p_elb, {wu: 0.5, wm: 0.5}), (p_f3, {wu: 0.7, wm: 0.3}), (p_sc4, {wu: 0.6, "Chest": 0.4}), (p_body, {"Chest": 0.6, wu: 0.4})],
            [(p_elb, {wu: 0.5, wm: 0.5}), (p_wri, {wm: 0.5, wt: 0.5}), (p_f2, {wm: 0.8, wu: 0.2}), (p_sc3, {wu: 0.5, wm: 0.5}), (p_f3, {wu: 0.7, wm: 0.3})],
            [(p_wri, {wm: 0.5, wt: 0.5}), (p_f1, {wt: 0.7, wm: 0.3}), (p_sc2, {wm: 0.6, wt: 0.4}), (p_f2, {wm: 0.8, wu: 0.2})],
            [(p_wri, {wm: 0.5, wt: 0.5}), (p_tip, {wt: 1.0}), (p_sc1, {wt: 0.8, wm: 0.2}), (p_f1, {wt: 0.7, wm: 0.3})],
        ]
        for pts_w in panels:
            mb_bone.add_thick_sheet(
                pts_w, thickness=0.024, normal_hint=(0, -0.7, -0.7),
                color_front=c_wing_in, color_back=c_wing_out, smooth=True,
            )

    # 5. FOUR POWERFUL SEAMLESS CLAWED REPTILIAN DRAGON LEGS grounded cleanly at Z = 0.0!
    leg_defs = [
        ("FL",  1.0, ( 0.22, -0.42, 0.90), ( 0.34, -0.43, 0.72), ( 0.38, -0.38, 0.46), ( 0.38, -0.50, 0.10), "Chest"),
        ("FR", -1.0, (-0.22, -0.42, 0.90), (-0.34, -0.43, 0.72), (-0.38, -0.38, 0.46), (-0.38, -0.50, 0.10), "Chest"),
        ("BL",  1.0, ( 0.20,  0.28, 0.86), ( 0.33,  0.34, 0.68), ( 0.38,  0.44, 0.46), ( 0.36,  0.32, 0.10), "Pelvis"),
        ("BR", -1.0, (-0.20,  0.28, 0.86), (-0.33,  0.34, 0.68), (-0.38,  0.44, 0.46), (-0.36,  0.32, 0.10), "Pelvis"),
    ]
    for tag, sx, p_root, p_mid_u, p_knee, p_ank, parent_b in leg_defs:
        lu, ll, lf = f"Leg_{tag}_U", f"Leg_{tag}_L", f"Foot_{tag}"
        p_mid_l = ((p_knee[0] + p_ank[0]) * 0.5, (p_knee[1] + p_ank[1]) * 0.5, (p_knee[2] + p_ank[2]) * 0.5)
        # Smooth 5-ring organic muscular dragon leg flowing directly out of torso (zero sphere seam!)
        mb_scale.add_limb([
            (p_root,  0.175, 0.200, {parent_b: 0.65, lu: 0.35}),
            (p_mid_u, 0.145, 0.160, {parent_b: 0.20, lu: 0.80}),
            (p_knee,  0.108, 0.114, {lu: 0.50, ll: 0.50}),
            (p_mid_l, 0.092, 0.096, {ll: 0.85, lf: 0.15}),
            (p_ank,   0.084, 0.088, {ll: 0.40, lf: 0.60}),
        ], color=c_emerald, ring_colors=[c_emerald, c_emerald, c_emerald_d, c_emerald_d], n_sides=12, smooth=True)
        fw = {lf: 1.0}
        fx, fy = p_ank[0], p_ank[1] - 0.04
        mb_scale.add_lobe((fx, fy, 0.068), (0.115, 0.135, 0.068), c_emerald_d, fw, subdiv=2, smooth=True)
        for ang in (-30, 0, 30):
            rad = math.radians(ang)
            tx = fx + math.sin(rad) * 0.18
            ty = fy - math.cos(rad) * 0.20
            mb_scale.add_limb([
                ((fx, fy, 0.055), 0.036, 0.034, fw),
                ((tx, ty, 0.034), 0.026, 0.026, fw),
            ], color=c_emerald, n_sides=8, smooth=True)
            mb_bone.add_limb([
                ((tx, ty, 0.034), 0.022, 0.022, fw),
                ((tx + math.sin(rad) * 0.08, ty - math.cos(rad) * 0.09, 0.008), 0.006, 0.006, fw),
            ], color=c_claw, n_sides=6, smooth=False)

    mb_scale.finalize(make_hdos_material("HDOS_Elvarg_Scales", pbr="scales"), arm_obj)
    mb_bone.finalize(make_hdos_material("HDOS_Elvarg_HornsWings", pbr="matte"), arm_obj)
    mb_fire.finalize(make_hdos_material("HDOS_Elvarg_Fire", pbr="emissive", emissive_hex="#FF8C14"), arm_obj)

    # 1. Idle (72f): Majestic breathing dragon — proud neck sweep, rhythmic wing mantle rise & sinuous tail sway!
    idle_0 = {
        "Chest": (2, 0, 0), "Neck_1": (4, 0, 4), "Neck_2": (-4, 0, 6), "Head": (4, 0, 6), "Jaw": (4, 0, 0),
        "Wing_L_Upper": (0, -8, -10), "Wing_L_Mid": (0, 6, -6),
        "Wing_R_Upper": (0,  8,  10), "Wing_R_Mid": (0, -6,  6),
        "Tail_1": (0, 0, 12), "Tail_2": (0, 0, 16), "Tail_3": (0, 0, -14), "Tail_4": (0, 0, -18),
    }
    idle_1 = {
        "Chest": (-4, 0, 0), "Neck_1": (-6, 0, -6), "Neck_2": (6, 0, -8), "Head": (-2, 0, -8), "Jaw": (10, 0, 0),
        "Wing_L_Upper": (0, 14, 12), "Wing_L_Mid": (0, -10, 8),
        "Wing_R_Upper": (0, -14, -12), "Wing_R_Mid": (0, 10, -8),
        "Tail_1": (0, 0, -12), "Tail_2": (0, 0, -16), "Tail_3": (0, 0, 14), "Tail_4": (0, 0, 18),
    }
    author_action(arm_obj, "idle", 72, [
        (0,  idle_0, {"Pelvis": (0, 0, -0.02)}, {"Fire_Breath": (1.0, 1.0, 1.0)}),
        (36, idle_1, {"Pelvis": (0, 0,  0.04)}, {"Fire_Breath": (1.0, 1.0, 1.0)}),
        (72, idle_0, {"Pelvis": (0, 0, -0.02)}, {"Fire_Breath": (1.0, 1.0, 1.0)}),
    ])

    # 2. Walk (42f): Heavy predatory quadruped dragon prowl!
    wk_a = {
        "Pelvis": (2, 4, 6), "Spine": (2, -3, -6), "Chest": (2, -3, -4),
        "Neck_1": (6, 0, 6), "Neck_2": (-6, 0, 6), "Head": (2, 0, -6),
        "Leg_FL_U": quad_leg(28), "Leg_FL_L": quad_leg(-12), "Leg_BR_U": quad_leg(26), "Leg_BR_L": quad_leg(-14),
        "Leg_FR_U": quad_leg(-24), "Leg_FR_L": quad_leg(-28), "Leg_BL_U": quad_leg(-22), "Leg_BL_L": quad_leg(-26),
        "Wing_L_Upper": (8, -14, -18), "Wing_L_Mid": (0, 18, -12),
        "Wing_R_Upper": (8,  14,  18), "Wing_R_Mid": (0, -18,  12),
        "Tail_1": (0, 0, -16), "Tail_2": (0, 0, 14), "Tail_3": (0, 0, 18), "Tail_4": (0, 0, -14),
    }
    wk_b = {
        "Pelvis": (2, -4, -6), "Spine": (2, 3, 6), "Chest": (2, 3, 4),
        "Neck_1": (6, 0, -6), "Neck_2": (-6, 0, -6), "Head": (2, 0, 6),
        "Leg_FR_U": quad_leg(28), "Leg_FR_L": quad_leg(-12), "Leg_BL_U": quad_leg(26), "Leg_BL_L": quad_leg(-14),
        "Leg_FL_U": quad_leg(-24), "Leg_FL_L": quad_leg(-28), "Leg_BR_U": quad_leg(-22), "Leg_BR_L": quad_leg(-26),
        "Wing_L_Upper": (4, -6, -12), "Wing_L_Mid": (0, 12, -8),
        "Wing_R_Upper": (4,  6,  12), "Wing_R_Mid": (0, -12,  8),
        "Tail_1": (0, 0, 16), "Tail_2": (0, 0, -14), "Tail_3": (0, 0, -18), "Tail_4": (0, 0, 14),
    }
    author_action(arm_obj, "walk", 42, [
        (0,  wk_a, {"Pelvis": (0, 0, -0.03)}, {"Fire_Breath": (1.0, 1.0, 1.0)}),
        (11, {"Pelvis": (0, 0, 0), "Wing_L_Upper": (6, -10, -15), "Wing_R_Upper": (6, 10, 15)}, {"Pelvis": (0, 0, 0.04)}, {"Fire_Breath": (1.0, 1.0, 1.0)}),
        (21, wk_b, {"Pelvis": (0, 0, -0.03)}, {"Fire_Breath": (1.0, 1.0, 1.0)}),
        (32, {"Pelvis": (0, 0, 0), "Wing_L_Upper": (6, -10, -15), "Wing_R_Upper": (6, 10, 15)}, {"Pelvis": (0, 0, 0.04)}, {"Fire_Breath": (1.0, 1.0, 1.0)}),
        (42, wk_a, {"Pelvis": (0, 0, -0.03)}, {"Fire_Breath": (1.0, 1.0, 1.0)}),
    ])

    # 3. Attack (36f): ICONIC FIERY DRAGONBREATH ATTACK!
    # Rears neck & spreads sweeping wings wide, then lunges forward blasting roaring molten flame from open jaws!
    atk_inhale = {
        "Spine": (-12, 0, 0), "Chest": (-14, 0, 0),
        "Neck_1": (-24, 0, 0), "Neck_2": (-16, 0, 0), "Head": (-14, 0, 0), "Jaw": (18, 0, 0),
        "Wing_L_Upper": (-10, 28, 22), "Wing_L_Mid": (0, -14, 14), "Wing_L_Tip": (0, -8, 10),
        "Wing_R_Upper": (-10, -28, -22), "Wing_R_Mid": (0, 14, -14), "Wing_R_Tip": (0, 8, -10),
        "Leg_FL_U": quad_leg(-18), "Leg_FR_U": quad_leg(-18),
        "Tail_1": (12, 0, 18), "Tail_2": (10, 0, 22), "Tail_3": (8, 0, -18),
    }
    atk_blast_l = {
        "Spine": (10, 0, 0), "Chest": (14, 0, 0),
        "Neck_1": (26, 0, 14), "Neck_2": (18, 0, 12), "Head": (6, 0, 8), "Jaw": (44, 0, 0),
        "Wing_L_Upper": (16, -24, -26), "Wing_L_Mid": (0, 18, -14),
        "Wing_R_Upper": (16,  24,  26), "Wing_R_Mid": (0, -18,  14),
        "Leg_FL_U": quad_leg(24), "Leg_FR_U": quad_leg(24),
        "Tail_1": (-10, 0, -20), "Tail_2": (8, 0, -24), "Tail_3": (10, 0, 22),
    }
    atk_blast_r = dict(atk_blast_l)
    atk_blast_r.update({
        "Neck_1": (28, 0, -16), "Neck_2": (20, 0, -14), "Head": (8, 0, -10), "Jaw": (46, 0, 0),
        "Tail_1": (-10, 0, 20), "Tail_2": (8, 0, 24), "Tail_3": (10, 0, -22),
    })
    author_action(arm_obj, "attack", 36, [
        (0,  idle_0,      {"Pelvis": (0, 0, 0)},        {"Fire_Breath": (1.0,  1.0,  1.0)}),
        (9,  atk_inhale,  {"Pelvis": (0, 0.14, 0.12)},  {"Fire_Breath": (1.5,  1.5,  1.5)}),
        (13, atk_blast_l, {"Pelvis": (0, -0.22, -0.06)}, {"Fire_Breath": (12.0, 22.0, 12.0)}),
        (21, atk_blast_r, {"Pelvis": (0, -0.24, -0.06)}, {"Fire_Breath": (14.0, 26.0, 14.0)}),
        (26, atk_blast_r, {"Pelvis": (0, -0.14, -0.04)}, {"Fire_Breath": (2.0,  2.5,  2.0)}),
        (36, idle_0,      {"Pelvis": (0, 0, 0)},        {"Fire_Breath": (1.0,  1.0,  1.0)}),
    ])

    # 4. Death (54f): Dramatic dragon roar & sprawling wing collapse onto ground!
    d_roar = {
        "Chest": (-18, 0, 0), "Neck_1": (-28, 0, 10), "Neck_2": (-22, 0, 12), "Head": (-18, 0, 8), "Jaw": (42, 0, 0),
        "Wing_L_Upper": (-12, 34, 18), "Wing_R_Upper": (-12, -34, -18),
    }
    d_sprawl = {
        "Pelvis": (10, 18, 0), "Spine": (12, 10, 0), "Chest": (14, 6, 0),
        "Neck_1": (56, 12, 22), "Neck_2": (34, 8, 24), "Head": (18, 12, 14), "Jaw": (26, 0, 0),
        "Wing_L_Upper": (14, -52, -28), "Wing_L_Mid": (0, 32, -16),
        "Wing_R_Upper": (14,  52,  28), "Wing_R_Mid": (0, -32,  16),
        "Leg_FL_U": quad_leg(62, -36), "Leg_FR_U": quad_leg(56, 38),
        "Leg_BL_U": quad_leg(-52, -30), "Leg_BR_U": quad_leg(-48, 32),
        "Tail_1": (-16, 0, -24), "Tail_2": (-10, 0, -26), "Tail_3": (8, 0, 22),
    }
    author_action(arm_obj, "death", 54, [
        (0,  idle_0,   {"Pelvis": (0, 0, 0)},         {"Fire_Breath": (1.0, 1.0, 1.0)}),
        (12, d_roar,   {"Pelvis": (0, 0.08, 0.08)},   {"Fire_Breath": (1.0, 1.0, 1.0)}),
        (34, d_sprawl, {"Pelvis": (0, 0.00, -0.58)},  {"Fire_Breath": (1.0, 1.0, 1.0)}),
        (54, d_sprawl, {"Pelvis": (0, 0.00, -0.58)},  {"Fire_Breath": (1.0, 1.0, 1.0)}),
    ])

    out = NPC_OUT_DIR / "elvarg_dragon.glb"
    export_glb(out)
    return out


# ==============================================================================
# 10. ZOMBIE (1.72m hunched grey-green tattered graveyard/dungeon undead w/ outstretched arms & shuffle!)
# ==============================================================================
def build_zombie_glb():
    clear_scene()
    s = 0.985  # ~1.72m hunched undead!
    arm_obj = create_armature(
        "ZombieRig",
        make_human_bone_defs(scale=s, shoulder_w=0.205, hunch_y=-0.055),
    )
    mb = MonsterMeshBuilder("Zombie_Body")
    mb_eye = MonsterMeshBuilder("Zombie_Eyes")

    c_skin = "#6E8462"
    c_skin_d = "#4A5C42"
    c_rot = "#546648"
    c_bone = "#CFC9B0"
    c_rag = "#4A4136"
    c_rag_d = "#302A22"
    c_pant = "#3B3E38"
    c_boot = "#28221C"
    c_hair = "#2A2E26"

    def zombie_skin_mottle(fc, ri, i, n):
        # Smooth organic necrotic cheek/brow shadowing instead of checkerboard faces
        if fc.z < 1.56 * s and fc.y < -0.04 * s:
            return c_skin_d
        if fc.x > 0.04 * s and fc.z > 1.60 * s:
            return c_rot
        return c_skin

    g = build_humanoid_body(
        mb, s=s, skin=c_skin, torso=c_rag, sleeves=c_rag_d, legs=c_pant,
        boots=c_boot, hands=c_skin_d, shoulder_w=0.205, waist_w=0.132, chest_w=0.218,
        arm_r=0.90, leg_r=0.92, hunch_y=-0.055, include_eyes=False, belt_color=c_rag_d,
        boot_cuff=False, skin_color_fn=zombie_skin_mottle,
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz = g["z_head0"]
    hy = g["hy"]
    hy_h = g["hy_h"]

    # Gaunt sunken dark eye hollows + eerie milky pale undead eyes + slack rotting fanged jaw!
    for sx in (-1.0, 1.0):
        mb.add_lobe((sx * 0.034 * s, hy_h - 0.092 * s, hz + 0.122 * s), (0.025 * s, 0.018 * s, 0.022 * s), "#242A22", hw, subdiv=1, smooth=True)
        mb_eye.add_lobe((sx * 0.034 * s, hy_h - 0.105 * s, hz + 0.123 * s), (0.012 * s, 0.010 * s, 0.010 * s), "#D8EC9A", hw, subdiv=1, smooth=True, ao_strength=0.05)
    # Slack gaping undead mouth w/ crooked bone teeth
    mb.add_quad_patch(
        (-0.032 * s, hy_h - 0.095 * s, hz + 0.038 * s), (0.032 * s, hy_h - 0.095 * s, hz + 0.038 * s),
        ( 0.028 * s, hy_h - 0.095 * s, hz + 0.068 * s), (-0.028 * s, hy_h - 0.095 * s, hz + 0.068 * s),
        color="#241614", weights=hw, ao_strength=0.05,
    )
    for tx in (-0.020, -0.004, 0.014):
        mb.add_wedge((tx * s, hy_h - 0.098 * s, hz + 0.062 * s), (0.010 * s, 0.010 * s, 0.018 * s), color=c_bone, weights=hw, smooth=False)

    # Sparse patchy stringy undead hair clumps
    mb.add_lobe((0.02 * s, hy_h + 0.03 * s, hz + 0.22 * s), (0.088 * s, 0.092 * s, 0.048 * s), c_hair, hw, subdiv=2, jitter=0.14, seed=91, smooth=True)
    mb.add_lobe((-0.05 * s, hy_h + 0.06 * s, hz + 0.16 * s), (0.058 * s, 0.065 * s, 0.062 * s), c_hair, hw, subdiv=2, jitter=0.14, seed=92, smooth=True)

    # Exposed necrotic bone rib tear on chest + bare torn left forearm bone/sinew!
    mb.add_lobe((0.055 * s, hy - 0.120 * s, 1.24 * s), (0.072 * s, 0.024 * s, 0.085 * s), "#2B1E1A", cw, subdiv=2, smooth=True)
    for rz in (1.20, 1.24, 1.28):
        mb.add_wedge((0.055 * s, hy - 0.132 * s, rz * s), (0.098 * s, 0.018 * s, 0.016 * s), color=c_bone, weights=cw, smooth=False)
    # Torn shredded grey-green skin showing on forearms
    for side, sx in (("L", 1.0), ("R", -1.0)):
        fa = f"Forearm_{side}"
        mb.add_loft([
            {"c": (sx * 0.240 * s, hy - 0.014 * s, g["z_wri"] + 0.02 * s), "rx": 0.044 * s, "ry": 0.044 * s, "n": 10, "w": {fa: 1.0}},
            {"c": (sx * 0.236 * s, hy + 0.005 * s, g["z_wri"] + 0.16 * s), "rx": 0.049 * s, "ry": 0.049 * s, "n": 10, "w": {fa: 1.0}},
        ], color=c_skin, cap_bottom=True, cap_top=True, smooth=True)

    # Jagged hanging graveyard rag tatters around waist/hem & torn right shin revealing grey-green flesh!
    for ang, dz, col_t in ((-140, 0.22, c_rag), (-90, 0.28, c_rag_d), (-35, 0.20, c_rag), (25, 0.26, c_rag_d), (85, 0.24, c_rag), (145, 0.21, c_rag_d)):
        rad = math.radians(ang)
        px = math.cos(rad) * 0.168 * s
        py = math.sin(rad) * 0.118 * s
        mb.add_wedge(
            (px, py, 0.86 * s - dz * 0.5 * s), (0.075 * s, 0.024 * s, dz * s),
            taper_top=(1.15, 0.9), color=col_t, weights={"Pelvis": 1.0},
            rot_euler=(math.radians(180), 0, rad + math.pi * 0.5), smooth=True,
        )
    # Torn pant cuff exposing necrotic right shin
    mb.add_loft([
        {"c": (-0.10 * s, 0.006 * s, 0.16 * s), "rx": 0.052 * s, "ry": 0.054 * s, "n": 10, "w": {"Shin_R": 1.0}},
        {"c": (-0.10 * s, 0.002 * s, 0.38 * s), "rx": 0.062 * s, "ry": 0.064 * s, "n": 10, "w": {"Shin_R": 1.0}},
    ], color=c_skin_d, cap_bottom=True, cap_top=True, smooth=True)

    mb.finalize(make_hdos_material("HDOS_Zombie_Matte", pbr="matte"), arm_obj)
    mb_eye.finalize(make_hdos_material("HDOS_Zombie_Eyes", pbr="emissive", emissive_hex="#C8DE88"), arm_obj)

    # Classic ICONIC ZOMBIE ANIMATIONS: hunched outstretched arms & shambling drag-foot walk!
    z_idle_a = {
        "Pelvis": up_rot(8, -4, 0), "Spine": up_rot(22, 6, -4), "Chest": up_rot(10, 4, 0),
        "Head": up_rot(-16, -16, 10),
        "UpperArm_R": limb_R(84, 8, 0),  "Forearm_R": limb_R(14, -8, 0),  "Hand_R": limb_R(-32, 0, 0),
        "UpperArm_L": limb_L(74, 10, 0), "Forearm_L": limb_L(22, -10, 0), "Hand_L": limb_L(-38, 0, 0),
        "Thigh_L": limb_L(12, 4, 0), "Shin_L": limb_L(-18, 0, 0),
        "Thigh_R": limb_R(6, 5, 0),  "Shin_R": limb_R(-10, 0, 0),
    }
    z_idle_b = dict(z_idle_a)
    z_idle_b.update({
        "Spine": up_rot(26, -6, 6), "Head": up_rot(-20, 14, -10),
        "UpperArm_R": limb_R(76, 12, 0), "UpperArm_L": limb_L(88, 6, 0),
    })
    author_action(arm_obj, "idle", 72, [
        (0,  z_idle_a, {"Pelvis": ( 0.012 * s, 0, -0.04 * s)}),
        (36, z_idle_b, {"Pelvis": (-0.015 * s, 0, -0.02 * s)}),
        (72, z_idle_a, {"Pelvis": ( 0.012 * s, 0, -0.04 * s)}),
    ])

    # Outstretched-arms shuffling undead walk (42f) — uneven drag-step shamble!
    zw_step = {
        "Pelvis": up_rot(10, 8, 12), "Spine": up_rot(26, -8, -10), "Chest": up_rot(12, -4, 0),
        "Head": up_rot(-18, -18, 12),
        "UpperArm_R": limb_R(92, 6, 0),  "Forearm_R": limb_R(10, -6, 0),  "Hand_R": limb_R(-36, 0, 0),
        "UpperArm_L": limb_L(78, 10, 0), "Forearm_L": limb_L(22, -10, 0), "Hand_L": limb_L(-40, 0, 0),
        "Thigh_L": limb_L(26, 5, 0), "Shin_L": limb_L(-20, 0, 0), "Foot_L": limb_L(12, 0, 0),
        "Thigh_R": limb_R(-14, 8, 0), "Shin_R": limb_R(-12, 0, 0), "Foot_R": limb_R(-18, 0, 0),
    }
    zw_drag = {
        "Pelvis": up_rot(12, -10, -10), "Spine": up_rot(28, 10, 12), "Chest": up_rot(12, 6, 0),
        "Head": up_rot(-22, 16, -12),
        "UpperArm_R": limb_R(76, 12, 0), "Forearm_R": limb_R(22, -8, 0),  "Hand_R": limb_R(-38, 0, 0),
        "UpperArm_L": limb_L(94, 6, 0),  "Forearm_L": limb_L(12, -8, 0),  "Hand_L": limb_L(-34, 0, 0),
        "Thigh_R": limb_R(16, 8, 0), "Shin_R": limb_R(-34, 0, 0), "Foot_R": limb_R(-12, 0, 0),
        "Thigh_L": limb_L(-12, 4, 0), "Shin_L": limb_L(-18, 0, 0), "Foot_L": limb_L(-8, 0, 0),
    }
    author_action(arm_obj, "walk", 42, [
        (0,  zw_step,  {"Pelvis": ( 0.03 * s, 0, -0.05 * s)}),
        (11, z_idle_a, {"Pelvis": ( 0.00,     0, -0.01 * s)}),
        (21, zw_drag,  {"Pelvis": (-0.04 * s, 0, -0.07 * s)}),
        (32, z_idle_b, {"Pelvis": ( 0.00,     0, -0.02 * s)}),
        (42, zw_step,  {"Pelvis": ( 0.03 * s, 0, -0.05 * s)}),
    ])

    # Clumsy double-armed zombie grab & slam attack (30f)
    za_up = {
        "Spine": up_rot(6, -6, 0), "Head": up_rot(-24, 14, 0),
        "UpperArm_R": limb_R(138, 18, 0), "Forearm_R": limb_R(24, -10, 0),
        "UpperArm_L": limb_L(132, 18, 0), "Forearm_L": limb_L(28, -10, 0),
    }
    za_slam = {
        "Pelvis": up_rot(16, 0, 0), "Spine": up_rot(38, 4, 8), "Head": up_rot(-12, -12, -6),
        "UpperArm_R": limb_R(54, -14, 0), "Forearm_R": limb_R(16, -12, 0),
        "UpperArm_L": limb_L(50, -14, 0), "Forearm_L": limb_L(18, -12, 0),
        "Thigh_L": limb_L(28, 8, 0), "Shin_L": limb_L(-36, 0, 0),
    }
    author_action(arm_obj, "attack", 30, [
        (0,  z_idle_a, {"Pelvis": (0, 0, -0.04 * s)}),
        (10, za_up,    {"Pelvis": (0, 0.06 * s, 0.02 * s)}),
        (16, za_slam,  {"Pelvis": (0, -0.18 * s, -0.10 * s)}),
        (22, za_slam,  {"Pelvis": (0, -0.12 * s, -0.08 * s)}),
        (30, z_idle_a, {"Pelvis": (0, 0, -0.04 * s)}),
    ])

    # Crumpling slack-limbed undead collapse (48f)
    zd_drop = {
        "Root": up_rot(86, 8, -12),
        "Spine": up_rot(14, 8, 0), "Head": up_rot(18, -22, 16),
        "UpperArm_R": limb_R(76, 48, 0), "Forearm_R": limb_R(26, 0, 0),
        "UpperArm_L": limb_L(64, 52, 0), "Forearm_L": limb_L(32, 0, 0),
        "Thigh_L": limb_L(18, 12, 0), "Shin_L": limb_L(-26, 0, 0),
        "Thigh_R": limb_R(10, 14, 0), "Shin_R": limb_R(-18, 0, 0),
    }
    author_action(arm_obj, "death", 48, [
        (0,  z_idle_a, {"Root": (0, 0, 0), "Pelvis": (0, 0, -0.04 * s)}),
        (14, {"Pelvis": up_rot(24, 12, 0), "Spine": up_rot(46, 12, 0), "Thigh_L": limb_L(56, 10, 0), "Shin_L": limb_L(-84, 0, 0), "Thigh_R": limb_R(48, 10, 0), "Shin_R": limb_R(-78, 0, 0)}, {"Root": (0, -0.06 * s, 0), "Pelvis": (0, 0, -0.34 * s)}),
        (30, zd_drop,  {"Root": (0, -0.38 * s, 0.14 * s), "Pelvis": (0, 0, 0)}),
        (48, zd_drop,  {"Root": (0, -0.38 * s, 0.14 * s), "Pelvis": (0, 0, 0)}),
    ])

    out = NPC_OUT_DIR / "zombie.glb"
    export_glb(out)
    return out


# ==============================================================================
# SHARED QUADRUPED 4-CLIP ANIMATOR (Unicorn, Bear, Wolf, Catablepon)
# ==============================================================================
def author_quadruped_4_clips(arm_obj, scale=1.0, rear_attack=False, head_gore=False, has_tail=True, has_jaw=False):
    s = scale
    t_ia = {"Tail_1": (8, 0, 14), "Tail_2": (12, 0, 18)} if has_tail else {}
    t_ib = {"Tail_1": (10, 0, -14), "Tail_2": (10, 0, -18)} if has_tail else {}
    j_o = {"Jaw": (34, 0, 0)} if has_jaw else {}

    j_pant = {"Jaw": (14, 0, 0)} if has_jaw else {}
    q_ia = {"Body": (-2, -2, -3), "Neck": (-10, 0, -10), "Head": (-4, 0, -12), **t_ia}
    q_ib = {"Body": ( 4,  2,  3), "Neck": ( 12, 0,  14), "Head": (12, 0,  14), **t_ib, **j_pant}
    author_action(arm_obj, "idle", 72, [
        (0,  q_ia, {"Body": (0, 0, -0.014 * s)}),
        (36, q_ib, {"Body": (0, 0,  0.032 * s)}),
        (72, q_ia, {"Body": (0, 0, -0.014 * s)}),
    ])

    w0 = {
        "Body": (2, 2, 4), "Neck": (-3, 0, -4), "Head": (2, 0, -4),
        "Leg_FL": quad_leg(28),  "Shin_FL": quad_leg(-10),
        "Leg_BR": quad_leg(26),  "Shin_BR": quad_leg(-12),
        "Leg_FR": quad_leg(-24), "Shin_FR": quad_leg(-26),
        "Leg_BL": quad_leg(-22), "Shin_BL": quad_leg(-24),
        **t_ia,
    }
    w1 = {
        "Body": (0, 0, 0), "Neck": (2, 0, 0), "Head": (-2, 0, 0),
        "Leg_FL": quad_leg(4),   "Shin_FL": quad_leg(-6),
        "Leg_BR": quad_leg(4),   "Shin_BR": quad_leg(-8),
        "Leg_FR": quad_leg(10),  "Shin_FR": quad_leg(-48),
        "Leg_BL": quad_leg(10),  "Shin_BL": quad_leg(-46),
    }
    w2 = {
        "Body": (2, -2, -4), "Neck": (-3, 0, 4), "Head": (2, 0, 4),
        "Leg_FR": quad_leg(28),  "Shin_FR": quad_leg(-10),
        "Leg_BL": quad_leg(26),  "Shin_BL": quad_leg(-12),
        "Leg_FL": quad_leg(-24), "Shin_FL": quad_leg(-26),
        "Leg_BR": quad_leg(-22), "Shin_BR": quad_leg(-24),
        **t_ib,
    }
    w3 = {
        "Body": (0, 0, 0), "Neck": (2, 0, 0), "Head": (-2, 0, 0),
        "Leg_FR": quad_leg(4),   "Shin_FR": quad_leg(-6),
        "Leg_BL": quad_leg(4),   "Shin_BL": quad_leg(-8),
        "Leg_FL": quad_leg(10),  "Shin_FL": quad_leg(-48),
        "Leg_BR": quad_leg(10),  "Shin_BR": quad_leg(-46),
    }
    author_action(arm_obj, "walk", 36, [
        (0,  w0, {"Body": (0, 0, -0.02 * s)}),
        (9,  w1, {"Body": (0, 0,  0.03 * s)}),
        (18, w2, {"Body": (0, 0, -0.02 * s)}),
        (27, w3, {"Body": (0, 0,  0.03 * s)}),
        (36, w0, {"Body": (0, 0, -0.02 * s)}),
    ])

    if rear_attack:
        a_up = {
            "Body": (-38, 0, 0), "Neck": (-16, 0, 0), "Head": (18, 0, 0),
            "Leg_FL": quad_leg(66, -16), "Shin_FL": quad_leg(-42),
            "Leg_FR": quad_leg(66,  16), "Shin_FR": quad_leg(-42),
            "Leg_BL": quad_leg(28), "Shin_BL": quad_leg(-20),
            "Leg_BR": quad_leg(28), "Shin_BR": quad_leg(-20),
            **j_o,
        }
        a_hit = {
            "Body": (10, 0, 8), "Neck": (16, 0, -6), "Head": (14, 0, -6),
            "Leg_FL": quad_leg(52, 8), "Shin_FL": quad_leg(-12),
            "Leg_FR": quad_leg(24, -8), "Shin_FR": quad_leg(-18),
            **j_o,
        }
        author_action(arm_obj, "attack", 30, [
            (0,  q_ia,  {"Body": (0, 0, 0)}),
            (10, a_up,  {"Body": (0, 0.08 * s, 0.22 * s)}),
            (16, a_hit, {"Body": (0, -0.14 * s, -0.04 * s)}),
            (22, a_hit, {"Body": (0, -0.10 * s, -0.02 * s)}),
            (30, q_ia,  {"Body": (0, 0, 0)}),
        ])
    elif head_gore:
        a_low = {
            "Body": (12, 0, 0), "Neck": (36, 0, 0), "Head": (30, 0, 0),
            "Leg_FL": quad_leg(-18), "Leg_FR": quad_leg(-18),
            "Leg_BL": quad_leg(18),  "Leg_BR": quad_leg(18),
            **t_ia,
        }
        a_gore = {
            "Body": (-10, 0, 0), "Neck": (-28, 0, 0), "Head": (-26, 0, 0),
            "Leg_FL": quad_leg(26), "Leg_FR": quad_leg(26),
            **t_ib,
        }
        author_action(arm_obj, "attack", 30, [
            (0,  q_ia,   {"Body": (0, 0, 0)}),
            (9,  a_low,  {"Body": (0, 0.08 * s, -0.08 * s)}),
            (15, a_gore, {"Body": (0, -0.18 * s, 0.05 * s)}),
            (21, a_gore, {"Body": (0, -0.12 * s, 0.03 * s)}),
            (30, q_ia,   {"Body": (0, 0, 0)}),
        ])
    else:
        a_lunge = {
            "Body": (8, 0, 0), "Neck": (18, 0, 0), "Head": (-14, 0, 0),
            "Leg_FL": quad_leg(38), "Leg_FR": quad_leg(38),
            "Leg_BL": quad_leg(-34), "Leg_BR": quad_leg(-34),
            **j_o, **t_ia,
        }
        author_action(arm_obj, "attack", 27, [
            (0,  q_ia,    {"Body": (0, 0, 0)}),
            (7,  {"Body": (-8, 0, 0), "Neck": (-10, 0, 0), "Leg_BL": quad_leg(24), "Leg_BR": quad_leg(24)}, {"Body": (0, 0.10 * s, -0.08 * s)}),
            (13, a_lunge, {"Body": (0, -0.22 * s, 0.08 * s)}),
            (18, a_lunge, {"Body": (0, -0.14 * s, 0.04 * s)}),
            (27, q_ia,    {"Body": (0, 0, 0)}),
        ])

    d_fall = {
        "Root": (0, 86, 0), "Neck": (16, 0, 12), "Head": (18, 0, 18),
        "Leg_FL": quad_leg(22, -16), "Shin_FL": quad_leg(-34),
        "Leg_FR": quad_leg(-14, 16), "Shin_FR": quad_leg(-24),
        "Leg_BL": quad_leg(18, -12), "Shin_BL": quad_leg(-30),
        "Leg_BR": quad_leg(-16, 12), "Shin_BR": quad_leg(-22),
    }
    author_action(arm_obj, "death", 45, [
        (0,  q_ia,   {"Root": (0, 0, 0)}),
        (14, {"Root": (0, 32, 0), "Neck": (-18, 0, 0)}, {"Root": (0, 0, 0.02 * s)}),
        (30, d_fall, {"Root": (0.28 * s, 0, 0.16 * s)}),
        (45, d_fall, {"Root": (0.28 * s, 0, 0.16 * s)}),
    ])


# ==============================================================================
# 11. DUCK (0.37m above waterline — Buoyant Swimming Mallard Duck on River Lum!)
# ==============================================================================
def build_duck_glb():
    """
    Authentic OSRS Swimming Mallard Duck:
      - Waterline sits cleanly across lower buoyant belly (z = 0.000; smooth hull curves down to -0.045m)
      - ZERO exposed dry-land orange standing legs or flat feet!
      - Plump cream/chestnut buoyant hull, folded wings w/ cobalt speculum, upturned tail,
        emerald-green neck w/ white collar ring, sculpted mallard head & flat golden bill!
      - Smooth buoyant water-swimming glide animations (zero chicken leg stride!).
    """
    clear_scene()
    bones = [
        ("Root",      (0.0,  0.00, 0.00), (0.0,  0.00, 0.08), None,     None),
        ("Body",      (0.0,  0.04, 0.12), (0.0, -0.18, 0.14), "Root",   None),
        ("Neck",      (0.0, -0.18, 0.17), (0.0, -0.22, 0.31), "Body",   None),
        ("Head",      (0.0, -0.22, 0.31), (0.0, -0.25, 0.39), "Neck",   None),
        ("Bill",      (0.0, -0.28, 0.32), (0.0, -0.40, 0.31), "Head",   None),
        ("Tail",      (0.0,  0.24, 0.15), (0.0,  0.34, 0.20), "Body",   None),
        ("Tail_Tip",  (0.0,  0.34, 0.20), (0.0,  0.42, 0.24), "Tail",   None),
        ("Wing_L",    ( 0.14, -0.02, 0.14), ( 0.19,  0.12, 0.13), "Body",   None),
        ("WingTip_L", ( 0.19,  0.12, 0.13), ( 0.17,  0.22, 0.15), "Wing_L", None),
        ("Wing_R",    (-0.14, -0.02, 0.14), (-0.19,  0.12, 0.13), "Body",   None),
        ("WingTip_R", (-0.19,  0.12, 0.13), (-0.17,  0.22, 0.15), "Wing_R", None),
    ]
    arm_obj = create_armature("DuckRig", bones)
    mb = MonsterMeshBuilder("Duck_Body")

    c_cream = "#DDD6C4"
    c_belly = "#C5BBA4"
    c_chest = "#6E3A24"
    c_back = "#786A5A"
    c_green = "#1B6842"
    c_white = "#F4F2EC"
    c_bill = "#E8A622"
    c_spec = "#2A58A6"
    bw, nw, hw = {"Body": 1.0}, {"Neck": 1.0}, {"Head": 1.0}

    # Buoyant boat-hull mallard body seated IN the water (lower belly curves smoothly to -0.045m below z=0 waterline!)
    def duck_body_color(fc, ri, _i, _n):
        if fc.z < 0.020:
            return c_belly
        if fc.y < -0.11:
            return c_chest
        if fc.z > 0.155:
            return c_back
        return c_cream

    # Note: in add_limb along -Y, first radius is vertical Z height (~0.115-0.145), second radius is lateral X width (~0.145-0.165)!
    mb.add_limb([
        ((0.0,  0.29, 0.155), 0.052, 0.058, {"Body": 0.55, "Tail": 0.45}),
        ((0.0,  0.15, 0.115), 0.125, 0.150, bw),
        ((0.0, -0.04, 0.105), 0.148, 0.165, bw),  # Lower belly curves gently to z = 0.105 - 0.148 = -0.043m below waterline!
        ((0.0, -0.20, 0.135), 0.120, 0.132, {"Body": 0.78, "Neck": 0.22}),
    ], color=c_cream, color_fn=duck_body_color, n_sides=14, smooth=True)

    # Upturned tail feathers clear above waterline
    mb.add_wedge(
        (0.0, 0.32, 0.195), (0.115, 0.17, 0.056),
        taper_top=(0.38, 0.48), color=c_back, weights={"Tail": 1.0},
        rot_euler=(math.radians(26), 0, 0), smooth=True,
    )
    # Sculpted curved drake tail curl feather
    mb.add_lobe((0.0, 0.34, 0.230), (0.022, 0.042, 0.028), "#2E3034", {"Tail": 0.4, "Tail_Tip": 0.6}, subdiv=1, smooth=True)

    # Arched emerald-green neck w/ crisp narrow white mallard collar ring + sculpted head
    mb.add_limb([
        ((0.0, -0.18, 0.175), 0.074, 0.078, {"Body": 0.35, "Neck": 0.65}),
        ((0.0, -0.195, 0.218), 0.062, 0.066, {"Body": 0.10, "Neck": 0.90}),
        ((0.0, -0.205, 0.242), 0.058, 0.062, nw),
        ((0.0, -0.220, 0.315), 0.056, 0.060, {"Neck": 0.4, "Head": 0.6}),
    ], color=c_green, ring_colors=[c_chest, c_white, c_green], n_sides=12, smooth=True)
    mb.add_lobe((0.0, -0.23, 0.345), (0.068, 0.084, 0.068), c_green, hw, subdiv=2, smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_lobe((sx * 0.056, -0.26, 0.360), (0.015, 0.015, 0.015), "#121212", hw, subdiv=1, smooth=True, ao_strength=0.1)

    # Wide flat golden duck bill
    mb.add_loft([
        {"c": (0.0, -0.30, 0.327), "rx": 0.036, "ry": 0.022, "n": 10, "w": {"Head": 0.5, "Bill": 0.5}},
        {"c": (0.0, -0.40, 0.317), "rx": 0.030, "ry": 0.012, "n": 10, "w": {"Bill": 1.0}},
    ], color=c_bill, cap_bottom=True, cap_top=True, smooth=True)

    # Folded contoured feathered wings w/ vibrant cobalt-blue speculum stripe (ZERO dry-land legs/feet!)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ww = {f"Wing_{side}": 1.0}
        wtw = {f"Wing_{side}": 0.35, f"WingTip_{side}": 0.65}
        mb.add_lobe(
            (sx * 0.165, 0.02, 0.140), (0.052, 0.165, 0.090),
            c_back, ww, subdiv=2, rot_euler=(0, sx * math.radians(-12), sx * math.radians(-10)), smooth=True,
        )
        mb.add_wedge(
            (sx * 0.194, 0.06, 0.135), (0.022, 0.112, 0.042),
            taper_top=(0.8, 0.8), color=c_spec, weights=wtw, smooth=False,
        )
        mb.add_wedge(
            (sx * 0.162, 0.18, 0.146), (0.036, 0.092, 0.048),
            taper_top=(0.35, 0.45), color="#5C5044", weights={f"WingTip_{side}": 1.0},
            rot_euler=(math.radians(10), sx * math.radians(-8), sx * math.radians(14)), smooth=True,
        )

    mb.finalize(make_hdos_material("HDOS_Duck", pbr="matte"), arm_obj)

    # 1. Idle (72f): Buoyant water bob, subtle roll, curious head turn & cheerful bill quack
    ia = {"Body": (0, -2, 0), "Neck": (0, 0, -4), "Head": (0, 0, -4), "Tail": (6, 0, -4), "Wing_L": (0, 0, 0), "Wing_R": (0, 0, 0)}
    ib = {"Body": (3,  2, 0), "Neck": (-5, 0, 14), "Head": (4, 0, 14), "Bill": (12, 0, 0), "Tail": (-6, 0, 10), "Wing_L": (0, -3, 0), "Wing_R": (0, 3, 0)}
    author_action(arm_obj, "idle", 72, [
        (0,  ia, {"Body": (0, 0,  0.000)}),
        (36, ib, {"Body": (0, 0,  0.010)}),
        (72, ia, {"Body": (0, 0,  0.000)}),
    ])
    # 2. Walk (36f): Smooth buoyant water-swimming glide (gentle bow pitch/roll, swimming neck bob & tail rudder wag — ZERO chicken leg stride!)
    sw_a = {"Body": (3,  4, -3), "Neck": ( 7, 0,  4), "Head": (-5, 0,  3), "Tail": (4, 0,  14), "Wing_L": (0, -3, 0), "Wing_R": (0,  2, 0)}
    sw_b = {"Body": (1, -4,  3), "Neck": (-5, 0, -4), "Head": ( 4, 0, -3), "Tail": (4, 0, -14), "Wing_L": (0, -2, 0), "Wing_R": (0,  3, 0)}
    author_action(arm_obj, "walk", 36, [
        (0,  sw_a, {"Body": (0, 0,  0.006)}),
        (9,  {"Body": (4,  0, 0), "Neck": (2, 0, 0), "Head": (0, 0, 0), "Tail": (6, 0, 0)}, {"Body": (0, 0, -0.004)}),
        (18, sw_b, {"Body": (0, 0,  0.006)}),
        (27, {"Body": (4,  0, 0), "Neck": (2, 0, 0), "Head": (0, 0, 0), "Tail": (6, 0, 0)}, {"Body": (0, 0, -0.004)}),
        (36, sw_a, {"Body": (0, 0,  0.006)}),
    ])
    # 3. Attack (24f): Water-tread splash wing-flare & bill lunge!
    author_action(arm_obj, "attack", 24, [
        (0,  ia, {"Body": (0, 0, 0)}),
        (8,  {"Body": (-10, 0, 0), "Neck": (-14, 0, 0), "Wing_L": (0, -64, 0), "Wing_R": (0, 64, 0)}, {"Body": (0, 0.02, 0.04)}),
        (14, {"Body": (14, 0, 0), "Neck": (24, 0, 0), "Head": (12, 0, 0), "Bill": (18, 0, 0), "Wing_L": (0, 20, 0), "Wing_R": (0, -20, 0)}, {"Body": (0, -0.08, 0.01)}),
        (24, ia, {"Body": (0, 0, 0)}),
    ])
    # 4. Death (36f): Floats rolled limp on side right at the water surface!
    d_end = {"Root": (0, 148, 0), "Neck": (20, 0, 16), "Wing_L": (0, -28, 0), "Wing_R": (0, 28, 0)}
    author_action(arm_obj, "death", 36, [(0, ia, {"Root": (0, 0, 0)}), (20, d_end, {"Root": (0, 0, 0.08)}), (36, d_end, {"Root": (0, 0, 0.08)})])

    out = NPC_OUT_DIR / "duck.glb"
    export_glb(out)
    return out


# ==============================================================================
# 12. FROG (0.40m Lumbridge Swamp lively emerald-lime hopping frog!)
# ==============================================================================
def build_frog_glb():
    clear_scene()
    s = 0.38
    bones = [
        ("Root",        (0.0,  0.00, 0.00),     (0.0,  0.00, 0.10 * s), None,          None),
        ("Body",        (0.0,  0.10 * s, 0.42 * s), (0.0, -0.26 * s, 0.68 * s), "Root", None),
        ("Throat",      (0.0, -0.32 * s, 0.50 * s), (0.0, -0.52 * s, 0.45 * s), "Body", None),
        ("Head",        (0.0, -0.24 * s, 0.72 * s), (0.0, -0.60 * s, 0.76 * s), "Body", None),
        ("FrontLeg_L",  ( 0.32 * s, -0.22 * s, 0.48 * s), ( 0.38 * s, -0.36 * s, 0.02), "Body", None),
        ("FrontLeg_R",  (-0.32 * s, -0.22 * s, 0.48 * s), (-0.38 * s, -0.36 * s, 0.02), "Body", None),
        ("HindThigh_L", ( 0.30 * s,  0.20 * s, 0.34 * s), ( 0.48 * s, -0.02 * s, 0.44 * s), "Body", None),
        ("HindShin_L",  ( 0.48 * s, -0.02 * s, 0.44 * s), ( 0.46 * s,  0.26 * s, 0.02), "HindThigh_L", None),
        ("HindThigh_R", (-0.30 * s,  0.20 * s, 0.34 * s), (-0.48 * s, -0.02 * s, 0.44 * s), "Body", None),
        ("HindShin_R",  (-0.48 * s, -0.02 * s, 0.44 * s), (-0.46 * s,  0.26 * s, 0.02), "HindThigh_R", None),
    ]
    arm_obj = create_armature("FrogRig", bones)
    mb = MonsterMeshBuilder("Frog_Body")
    mb_eye = MonsterMeshBuilder("Frog_Eyes")

    c_lime, c_dark, c_belly, c_gold = "#5EB838", "#2B661A", "#EBE5A4", "#F8CE24"
    bw, hw = {"Body": 1.0}, {"Head": 1.0}
    mb.add_limb([
        ((0.0,  0.54 * s, 0.28 * s), 0.14 * s, 0.12 * s, bw),
        ((0.0,  0.26 * s, 0.44 * s), 0.44 * s, 0.32 * s, bw),
        ((0.0, -0.06 * s, 0.58 * s), 0.46 * s, 0.34 * s, bw),
        ((0.0, -0.34 * s, 0.70 * s), 0.34 * s, 0.24 * s, {"Body": 0.3, "Head": 0.7}),
    ], color=c_lime, n_sides=12, smooth=True, color_fn=lambda fc, *_: c_belly if fc.z < 0.34 * s else (c_dark if (abs(fc.x) > 0.22 * s and fc.z > 0.55 * s) else c_lime))
    mb.add_lobe((0.0, -0.40 * s, 0.48 * s), (0.28 * s, 0.22 * s, 0.18 * s), c_belly, {"Body": 0.2, "Throat": 0.8}, subdiv=2, smooth=True)
    mb.add_lobe((0.0, -0.42 * s, 0.74 * s), (0.34 * s, 0.30 * s, 0.20 * s), c_lime, hw, subdiv=2, smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_lobe((sx * 0.20 * s, -0.44 * s, 0.96 * s), (0.12 * s, 0.12 * s, 0.12 * s), c_dark, hw, subdiv=2, smooth=True)
        mb_eye.add_lobe((sx * 0.22 * s, -0.49 * s, 0.97 * s), (0.092 * s, 0.092 * s, 0.092 * s), c_gold, hw, subdiv=2, smooth=True, ao_strength=0.1)
        mb.add_lobe((sx * 0.24 * s, -0.57 * s, 0.97 * s), (0.045 * s, 0.025 * s, 0.025 * s), "#101010", hw, subdiv=1, smooth=True)
        side = "L" if sx > 0 else "R"
        fl, ht, hs = f"FrontLeg_{side}", f"HindThigh_{side}", f"HindShin_{side}"
        mb.add_limb([
            ((sx * 0.32 * s, -0.22 * s, 0.48 * s), 0.11 * s, 0.11 * s, {"Body": 0.3, fl: 0.7}),
            ((sx * 0.38 * s, -0.36 * s, 0.06 * s), 0.075 * s, 0.08 * s, {fl: 1.0}),
        ], color=c_lime, n_sides=8, smooth=True)
        mb.add_lobe((sx * 0.38 * s, -0.42 * s, 0.04 * s), (0.10 * s, 0.11 * s, 0.04 * s), c_dark, {fl: 1.0}, subdiv=1, smooth=True)
        mb.add_limb([
            ((sx * 0.30 * s, 0.20 * s, 0.34 * s), 0.16 * s, 0.14 * s, {"Body": 0.3, ht: 0.7}),
            ((sx * 0.48 * s, -0.02 * s, 0.44 * s), 0.14 * s, 0.13 * s, {ht: 0.6, hs: 0.4}),
            ((sx * 0.46 * s, 0.26 * s, 0.06 * s), 0.09 * s, 0.09 * s, {hs: 1.0}),
        ], color=c_lime, n_sides=10, smooth=True)
        mb.add_lobe((sx * 0.48 * s, 0.14 * s, 0.04 * s), (0.12 * s, 0.18 * s, 0.04 * s), c_dark, {hs: 1.0}, subdiv=1, smooth=True)

    mb.finalize(make_hdos_material("HDOS_Frog_Skin", pbr="amphibian"), arm_obj)
    mb_eye.finalize(make_hdos_material("HDOS_Frog_Eyes", pbr="emissive", emissive_hex="#E8B818", emissive_strength=1.05), arm_obj)

    ia = {"Body": (4, 0, 0), "Head": (4, 0, -6), "FrontLeg_L": (4, 0, 0), "FrontLeg_R": (4, 0, 0)}
    ib = {"Body": (-14, 0, 0), "Head": (-12, 0, 12), "FrontLeg_L": (-14, 0, 0), "FrontLeg_R": (-14, 0, 0), "HindThigh_L": (12, 0, 0), "HindThigh_R": (12, 0, 0)}
    ic = {"Body": (-6, 0, 6), "Head": (-6, 0, -10), "FrontLeg_L": (-6, 0, 0), "FrontLeg_R": (-6, 0, 0)}
    author_action(arm_obj, "idle", 54, [
        (0,  ia, {"Body": (0, 0, -0.015)}, {"Throat": (1.0, 1.0, 1.0)}),
        (18, ib, {"Body": (0, 0,  0.035)}, {"Throat": (1.58, 1.58, 1.48)}),
        (34, ic, {"Body": (0, 0,  0.012)}, {"Throat": (1.12, 1.12, 1.08)}),
        (54, ia, {"Body": (0, 0, -0.015)}, {"Throat": (1.0, 1.0, 1.0)}),
    ])
    hop_air = {"Body": (-22, 0, 0), "HindThigh_L": (42, 0, 0), "HindShin_L": (-55, 0, 0), "HindThigh_R": (42, 0, 0), "HindShin_R": (-55, 0, 0), "FrontLeg_L": (-36, 0, 0), "FrontLeg_R": (-36, 0, 0)}
    author_action(arm_obj, "walk", 24, [
        (0,  ia, {"Body": (0, 0, 0)}),
        (6,  {"Body": (12, 0, 0)}, {"Body": (0, 0, -0.04)}),
        (13, hop_air, {"Body": (0, -0.05, 0.20)}),
        (20, {"Body": (10, 0, 0)}, {"Body": (0, 0, -0.03)}),
        (24, ia, {"Body": (0, 0, 0)}),
    ])
    author_action(arm_obj, "attack", 24, [
        (0,  ia, {"Body": (0, 0, 0)}),
        (10, hop_air, {"Body": (0, -0.14, 0.16)}),
        (24, ia, {"Body": (0, 0, 0)}),
    ])
    d_up = {"Root": (0, 172, 0), "FrontLeg_L": (25, 25, 0), "FrontLeg_R": (25, -25, 0)}
    author_action(arm_obj, "death", 36, [(0, ia, {"Root": (0, 0, 0)}), (20, d_up, {"Root": (0, 0, 0.24)}), (36, d_up, {"Root": (0, 0, 0.24)})])

    out = NPC_OUT_DIR / "frog.glb"
    export_glb(out)
    return out


# ==============================================================================
# 13. SEAGULL (0.54m Port Sarim & Karamja coastal gull!)
# ==============================================================================
def build_seagull_glb():
    clear_scene()
    bones = [
        ("Root",   (0.0,  0.00, 0.00), (0.0,  0.00, 0.10), None,   None),
        ("Body",   (0.0,  0.02, 0.28), (0.0, -0.16, 0.34), "Root", None),
        ("Neck",   (0.0, -0.15, 0.35), (0.0, -0.18, 0.45), "Body", None),
        ("Head",   (0.0, -0.18, 0.45), (0.0, -0.22, 0.52), "Neck", None),
        ("Beak",   (0.0, -0.25, 0.46), (0.0, -0.37, 0.45), "Head", None),
        ("Tail",   (0.0,  0.22, 0.26), (0.0,  0.38, 0.25), "Body", None),
        ("Wing_L", ( 0.12, -0.02, 0.32), ( 0.28,  0.14, 0.28), "Body", None),
        ("Wing_R", (-0.12, -0.02, 0.32), (-0.28,  0.14, 0.28), "Body", None),
        ("Leg_L",  ( 0.06,  0.00, 0.18), ( 0.06, -0.02, 0.00), "Body", None),
        ("Leg_R",  (-0.06,  0.00, 0.18), (-0.06, -0.02, 0.00), "Body", None),
    ]
    arm_obj = create_armature("SeagullRig", bones)
    mb = MonsterMeshBuilder("Seagull_Body")

    c_white, c_grey, c_tip, c_beak, c_red, c_foot = "#F4F5F6", "#9AA5B2", "#20242A", "#ECA624", "#D83024", "#E28228"
    bw, nw, hw = {"Body": 1.0}, {"Neck": 1.0}, {"Head": 1.0}
    mb.add_limb([
        ((0.0,  0.24, 0.26), 0.055, 0.048, {"Body": 0.6, "Tail": 0.4}),
        ((0.0,  0.08, 0.28), 0.135, 0.115, bw),
        ((0.0, -0.08, 0.31), 0.140, 0.125, bw),
        ((0.0, -0.18, 0.36), 0.088, 0.085, {"Body": 0.6, "Neck": 0.4}),
    ], color=c_white, n_sides=12, smooth=True)
    mb.add_wedge((0.0, 0.31, 0.26), (0.14, 0.18, 0.030), taper_top=(0.75, 0.6), color=c_white, weights={"Tail": 1.0}, smooth=False)
    mb.add_limb([((0.0, -0.16, 0.36), 0.058, 0.060, nw), ((0.0, -0.19, 0.45), 0.052, 0.056, {"Neck": 0.4, "Head": 0.6})], color=c_white, n_sides=10, smooth=True)
    mb.add_lobe((0.0, -0.20, 0.475), (0.062, 0.078, 0.062), c_white, hw, subdiv=2, smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_lobe((sx * 0.052, -0.23, 0.488), (0.014, 0.014, 0.014), "#141414", hw, subdiv=1, smooth=True, ao_strength=0.1)
    mb.add_loft([
        {"c": (0.0, -0.26, 0.465), "rx": 0.022, "ry": 0.020, "n": 8, "w": {"Head": 0.4, "Beak": 0.6}},
        {"c": (0.0, -0.35, 0.458), "rx": 0.014, "ry": 0.014, "n": 8, "w": {"Beak": 1.0}},
        {"c": (0.0, -0.39, 0.442), "rx": 0.005, "ry": 0.006, "n": 8, "w": {"Beak": 1.0}},
    ], color=c_beak, ring_colors=[c_beak, c_red], cap_bottom=True, cap_top=True, smooth=True)
    # Pearl-grey coastal wings w/ jet-black primary tips
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ww = {f"Wing_{side}": 1.0}
        mb.add_loft([
            {"c": (sx * 0.13, -0.02, 0.31), "rx": 0.036, "ry": 0.125, "n": 8, "w": ww},
            {"c": (sx * 0.16,  0.14, 0.28), "rx": 0.028, "ry": 0.095, "n": 8, "w": ww},
            {"c": (sx * 0.14,  0.32, 0.25), "rx": 0.014, "ry": 0.045, "n": 8, "w": ww},
        ], color=c_grey, ring_colors=[c_grey, c_tip], cap_bottom=True, cap_top=True, smooth=True)
        lw = {f"Leg_{side}": 1.0}
        mb.add_limb([((sx * 0.06, 0.00, 0.18), 0.015, 0.015, lw), ((sx * 0.06, -0.02, 0.02), 0.013, 0.013, lw)], color=c_foot, n_sides=8, smooth=True)
        mb.add_wedge((sx * 0.06, -0.045, 0.012), (0.064, 0.088, 0.022), taper_top=(0.7, 0.7), color=c_foot, weights=lw, smooth=False)

    mb.finalize(make_hdos_material("HDOS_Seagull", pbr="matte"), arm_obj)

    ia = {"Body": (0, 0, 0), "Head": (0, 0, 0)}
    ib = {"Body": (2, 0, 0), "Neck": (-4, 0, 18), "Head": (8, 0, 22), "Tail": (6, 0, 0)}
    author_action(arm_obj, "idle", 72, [(0, ia, None), (36, ib, None), (72, ia, None)])
    author_action(arm_obj, "walk", 24, [
        (0,  {"Body": (4, 6, 0), "Leg_L": quad_leg(32), "Leg_R": quad_leg(-28), "Head": (-8, 0, 0)}, {"Body": (0, 0, 0.01)}),
        (12, {"Body": (4, -6, 0), "Leg_L": quad_leg(-28), "Leg_R": quad_leg(32), "Head": (6, 0, 0)}, {"Body": (0, 0, 0.01)}),
        (24, {"Body": (4, 6, 0), "Leg_L": quad_leg(32), "Leg_R": quad_leg(-28), "Head": (-8, 0, 0)}, {"Body": (0, 0, 0.01)}),
    ])
    author_action(arm_obj, "attack", 24, [
        (0,  ia, {"Body": (0, 0, 0)}),
        (8,  {"Body": (-14, 0, 0), "Wing_L": (0, -78, 12), "Wing_R": (0, 78, -12)}, {"Body": (0, 0.02, 0.14)}),
        (14, {"Body": (18, 0, 0), "Neck": (26, 0, 0), "Wing_L": (0, 18, 0), "Wing_R": (0, -18, 0)}, {"Body": (0, -0.10, 0.06)}),
        (24, ia, {"Body": (0, 0, 0)}),
    ])
    d_end = {"Root": (0, 88, 0), "Wing_L": (0, -48, 0), "Wing_R": (0, 48, 0), "Neck": (20, 0, 16)}
    author_action(arm_obj, "death", 36, [(0, ia, {"Root": (0, 0, 0)}), (20, d_end, {"Root": (0.14, 0, 0.12)}), (36, d_end, {"Root": (0.14, 0, 0.12)})])

    out = NPC_OUT_DIR / "seagull.glb"
    export_glb(out)
    return out


# ==============================================================================
# 14. UNICORN (1.88m Snowy-White Equine w/ Flowing Mane & Gleaming Golden Horn!)
# ==============================================================================
def build_unicorn_glb():
    clear_scene()
    bones = [
        ("Root",    (0.0,  0.00, 0.00), (0.0,  0.00, 0.16), None,     None),
        ("Body",    (0.0,  0.05, 1.08), (0.0, -0.52, 1.12), "Root",   None),
        ("Neck",    (0.0, -0.50, 1.16), (0.0, -0.78, 1.56), "Body",   None),
        ("Head",    (0.0, -0.78, 1.56), (0.0, -1.14, 1.44), "Neck",   None),
        ("Tail_1",  (0.0,  0.64, 1.16), (0.0,  0.80, 0.86), "Body",   None),
        ("Tail_2",  (0.0,  0.80, 0.86), (0.0,  0.84, 0.46), "Tail_1", None),
        ("Leg_FL",  ( 0.18, -0.44, 0.94), ( 0.18, -0.44, 0.48), "Body",   None),
        ("Shin_FL", ( 0.18, -0.44, 0.48), ( 0.18, -0.44, 0.00), "Leg_FL", None),
        ("Leg_FR",  (-0.18, -0.44, 0.94), (-0.18, -0.44, 0.48), "Body",   None),
        ("Shin_FR", (-0.18, -0.44, 0.48), (-0.18, -0.44, 0.00), "Leg_FR", None),
        ("Leg_BL",  ( 0.18,  0.48, 0.96), ( 0.18,  0.52, 0.48), "Body",   None),
        ("Shin_BL", ( 0.18,  0.52, 0.48), ( 0.18,  0.50, 0.00), "Leg_BL", None),
        ("Leg_BR",  (-0.18,  0.48, 0.96), (-0.18,  0.52, 0.48), "Body",   None),
        ("Shin_BR", (-0.18,  0.52, 0.48), (-0.18,  0.50, 0.00), "Leg_BR", None),
    ]
    arm_obj = create_armature("UnicornRig", bones)
    mb = MonsterMeshBuilder("Unicorn_Body")
    mb_horn = MonsterMeshBuilder("Unicorn_Horn")

    c_white, c_mane, c_hoof, c_gold = "#F4F3EE", "#DCE2EC", "#363A42", "#F2C638"
    bw, nw, hw = {"Body": 1.0}, {"Neck": 1.0}, {"Head": 1.0}
    # Graceful muscular equine barrel
    mb.add_limb([
        ((0.0,  0.66, 1.12), 0.20, 0.22, bw),
        ((0.0,  0.42, 1.10), 0.28, 0.30, bw),
        ((0.0,  0.02, 1.06), 0.25, 0.28, bw),
        ((0.0, -0.38, 1.12), 0.27, 0.31, bw),
        ((0.0, -0.58, 1.18), 0.19, 0.22, {"Body": 0.6, "Neck": 0.4}),
    ], color=c_white, n_sides=12, smooth=True)
    # Arched equine neck + flowing silver-white mane crest
    mb.add_limb([
        ((0.0, -0.50, 1.18), 0.15, 0.19, {"Body": 0.35, "Neck": 0.65}),
        ((0.0, -0.66, 1.38), 0.12, 0.15, nw),
        ((0.0, -0.78, 1.56), 0.10, 0.12, {"Neck": 0.4, "Head": 0.6}),
    ], color=c_white, n_sides=10, smooth=True)
    mb.add_limb([
        ((0.0, -0.44, 1.34), 0.04, 0.08, nw),
        ((0.0, -0.58, 1.52), 0.05, 0.09, nw),
        ((0.0, -0.72, 1.66), 0.04, 0.07, {"Neck": 0.4, "Head": 0.6}),
    ], color=c_mane, n_sides=8, smooth=True)
    # Sculpted noble horse head, ears, dark eyes & gleaming golden spiral horn!
    mb.add_limb([
        ((0.0, -0.76, 1.58), 0.125, 0.135, hw),
        ((0.0, -0.96, 1.50), 0.095, 0.105, hw),
        ((0.0, -1.16, 1.40), 0.068, 0.072, hw),
    ], color=c_white, n_sides=10, smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_lobe((sx * 0.105, -0.88, 1.58), (0.020, 0.022, 0.022), "#16161C", hw, subdiv=1, smooth=True, ao_strength=0.1)
        mb.add_wedge((sx * 0.075, -0.76, 1.72), (0.036, 0.046, 0.12), taper_top=(0.18, 0.25), color=c_white, weights=hw, rot_euler=(math.radians(-10), sx * math.radians(-12), 0), smooth=True)
    mb_horn.add_limb([
        ((0.0, -0.84, 1.67), 0.032, 0.032, hw),
        ((0.0, -0.96, 1.82), 0.020, 0.020, hw),
        ((0.0, -1.08, 1.98), 0.005, 0.005, hw),
    ], color=c_gold, n_sides=8, smooth=False)
    # Sweeping flowing tail
    mb.add_limb([
        ((0.0, 0.64, 1.16), 0.055, 0.055, {"Body": 0.4, "Tail_1": 0.6}),
        ((0.0, 0.80, 0.88), 0.085, 0.075, {"Tail_1": 0.6, "Tail_2": 0.4}),
        ((0.0, 0.85, 0.50), 0.065, 0.055, {"Tail_2": 1.0}),
        ((0.0, 0.84, 0.34), 0.024, 0.024, {"Tail_2": 1.0}),
    ], color=c_mane, n_sides=10, smooth=True)
    # 4 slender jointed equine legs w/ dark hooves at Z=0.0
    for tag, sx, y0, yk, yf in (("FL", 1, -0.44, -0.44, -0.44), ("FR", -1, -0.44, -0.44, -0.44), ("BL", 1, 0.48, 0.52, 0.50), ("BR", -1, 0.48, 0.52, 0.50)):
        lu, ls = f"Leg_{tag}", f"Shin_{tag}"
        mb.add_limb([
            ((sx * 0.18, y0, 0.96), 0.095, 0.105, {"Body": 0.35, lu: 0.65}),
            ((sx * 0.18, yk, 0.48), 0.058, 0.062, {lu: 0.5, ls: 0.5}),
            ((sx * 0.18, yf, 0.10), 0.044, 0.048, {ls: 1.0}),
            ((sx * 0.18, yf - 0.01, 0.00), 0.054, 0.062, {ls: 1.0}),
        ], color=c_white, ring_colors=[c_white, c_white, c_hoof], n_sides=10, smooth=True)

    mb.finalize(make_hdos_material("HDOS_Unicorn", pbr="matte"), arm_obj)
    mb_horn.finalize(make_hdos_material("HDOS_Unicorn_Horn", pbr="gold"), arm_obj)
    author_quadruped_4_clips(arm_obj, scale=1.15, head_gore=True, has_tail=True)

    out = NPC_OUT_DIR / "unicorn.glb"
    export_glb(out)
    return out


# ==============================================================================
# 15. BEAR (1.62m Hulking Grizzly / Forest Bear w/ Rearing Claw-Swipe Attack!)
# ==============================================================================
def build_bear_glb():
    clear_scene()
    bones = [
        ("Root",    (0.0,  0.00, 0.00), (0.0,  0.00, 0.16), None,     None),
        ("Body",    (0.0,  0.06, 0.84), (0.0, -0.46, 0.94), "Root",   None),
        ("Neck",    (0.0, -0.46, 0.96), (0.0, -0.68, 1.02), "Body",   None),
        ("Head",    (0.0, -0.68, 1.02), (0.0, -1.02, 0.98), "Neck",   None),
        ("Jaw",     (0.0, -0.74, 0.92), (0.0, -1.00, 0.88), "Head",   None),
        ("Leg_FL",  ( 0.28, -0.38, 0.78), ( 0.28, -0.38, 0.38), "Body",   None),
        ("Shin_FL", ( 0.28, -0.38, 0.38), ( 0.28, -0.40, 0.00), "Leg_FL", None),
        ("Leg_FR",  (-0.28, -0.38, 0.78), (-0.28, -0.38, 0.38), "Body",   None),
        ("Shin_FR", (-0.28, -0.38, 0.38), (-0.28, -0.40, 0.00), "Leg_FR", None),
        ("Leg_BL",  ( 0.26,  0.46, 0.76), ( 0.26,  0.48, 0.36), "Body",   None),
        ("Shin_BL", ( 0.26,  0.48, 0.36), ( 0.26,  0.46, 0.00), "Leg_BL", None),
        ("Leg_BR",  (-0.26,  0.46, 0.76), (-0.26,  0.48, 0.36), "Body",   None),
        ("Shin_BR", (-0.26,  0.48, 0.36), (-0.26,  0.46, 0.00), "Leg_BR", None),
    ]
    arm_obj = create_armature("BearRig", bones)
    mb = MonsterMeshBuilder("Bear_Body")

    c_fur, c_fur_d, c_snout, c_nose, c_claw = "#5E3D24", "#3E2614", "#8E6844", "#1C1816", "#DDD4BE"
    bw, nw, hw = {"Body": 1.0}, {"Neck": 1.0}, {"Head": 1.0}
    # Massive hunched grizzly barrel + muscular shoulder hump
    mb.add_limb([
        ((0.0,  0.66, 0.82), 0.28, 0.28, bw),
        ((0.0,  0.38, 0.86), 0.39, 0.38, bw),
        ((0.0,  0.00, 0.88), 0.41, 0.40, bw),
        ((0.0, -0.36, 0.96), 0.42, 0.43, bw),
        ((0.0, -0.60, 0.98), 0.28, 0.30, {"Body": 0.5, "Neck": 0.5}),
    ], color=c_fur, n_sides=12, smooth=True)
    mb.add_lobe((0.0, -0.30, 1.24), (0.32, 0.28, 0.18), c_fur_d, bw, subdiv=2, jitter=0.06, seed=71, smooth=True)
    mb.add_lobe((0.0,  0.74, 0.88), (0.10, 0.11, 0.10), c_fur_d, bw, subdiv=2, smooth=True)  # stubby tail
    # Broad bear head, rounded ears, pale tan muzzle, wet nose & jaw
    mb.add_lobe((0.0, -0.74, 1.04), (0.24, 0.24, 0.22), c_fur, hw, subdiv=2, smooth=True)
    mb.add_limb([
        ((0.0, -0.84, 1.00), 0.13, 0.12, hw),
        ((0.0, -1.04, 0.96), 0.088, 0.082, hw),
    ], color=c_snout, n_sides=10, smooth=True)
    mb.add_lobe((0.0, -1.09, 0.99), (0.048, 0.036, 0.036), c_nose, hw, subdiv=2, smooth=True)
    mb.add_lobe((0.0, -0.90, 0.88), (0.10, 0.13, 0.062), c_snout, {"Jaw": 1.0}, subdiv=2, smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_lobe((sx * 0.165, -0.70, 1.24), (0.065, 0.045, 0.068), c_fur_d, hw, subdiv=2, smooth=True)
        mb.add_lobe((sx * 0.125, -0.90, 1.09), (0.024, 0.024, 0.024), "#141212", hw, subdiv=1, smooth=True, ao_strength=0.1)
    # Thick trunk-like bear limbs & clawed paws at Z=0.0
    for tag, sx, y0, yk, yf in (("FL", 1, -0.38, -0.38, -0.40), ("FR", -1, -0.38, -0.38, -0.40), ("BL", 1, 0.46, 0.48, 0.46), ("BR", -1, 0.46, 0.48, 0.46)):
        lu, ls = f"Leg_{tag}", f"Shin_{tag}"
        mb.add_limb([
            ((sx * 0.27, y0, 0.78), 0.165, 0.175, {"Body": 0.35, lu: 0.65}),
            ((sx * 0.27, yk, 0.38), 0.135, 0.145, {lu: 0.5, ls: 0.5}),
            ((sx * 0.27, yf, 0.08), 0.120, 0.130, {ls: 1.0}),
        ], color=c_fur_d, n_sides=10, smooth=True)
        mb.add_lobe((sx * 0.27, yf - 0.06, 0.055), (0.125, 0.165, 0.062), c_fur_d, {ls: 1.0}, subdiv=2, smooth=True)
        for ci in (-0.06, 0.0, 0.06):
            mb.add_wedge((sx * 0.27 + ci, yf - 0.21, 0.042), (0.022, 0.055, 0.028), taper_top=(0.2, 0.2), color=c_claw, weights={ls: 1.0}, rot_euler=(math.radians(-70), 0, 0), smooth=False)

    mb.finalize(make_hdos_material("HDOS_Bear", pbr="matte"), arm_obj)
    author_quadruped_4_clips(arm_obj, scale=1.1, rear_attack=True, has_tail=False, has_jaw=True)

    out = NPC_OUT_DIR / "bear.glb"
    export_glb(out)
    return out


# ==============================================================================
# 16. MINOTAUR (2.15m Stronghold of Security Vault of War Bull-Warrior!)
# ==============================================================================
def build_minotaur_glb():
    clear_scene()
    s = 1.20
    arm_obj = create_armature("MinotaurRig", make_human_bone_defs(scale=s, shoulder_w=0.26, hip_x=0.125, hunch_y=-0.03))
    mb = MonsterMeshBuilder("Minotaur_Body")
    mb_metal = MonsterMeshBuilder("Minotaur_Metal")
    mb_gold = MonsterMeshBuilder("Minotaur_Gold")

    c_hide, c_hide_d, c_mane, c_horn, c_kilt, c_iron, c_gold = "#74442A", "#4F2C1A", "#2C1C12", "#EAE0C6", "#46301E", "#6E7682", "#E6B428"
    g = build_humanoid_body(
        mb, s=s, skin=c_hide, torso=c_hide, sleeves=c_hide, legs=c_hide_d,
        boots="#221E1C", hands=c_hide_d, shoulder_w=0.26, hip_w=0.18, waist_w=0.165, chest_w=0.28,
        arm_r=1.30, leg_r=1.22, hip_x=0.125, bare_chest=True, belt_color=c_kilt,
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz = g["z_head0"]
    hy = -0.03 * s
    # Heavy bovine snout, flared ivory bull horns, brass nose-ring & shaggy mane
    mb.add_limb([
        ((0.0, hy - 0.04 * s, hz + 0.08 * s), 0.115 * s, 0.125 * s, hw),
        ((0.0, hy - 0.21 * s, hz + 0.04 * s), 0.082 * s, 0.072 * s, hw),
    ], color=c_hide_d, n_sides=10, smooth=True)
    mb_gold.add_lobe((0.0, hy - 0.27 * s, hz + 0.015 * s), (0.040 * s, 0.018 * s, 0.040 * s), c_gold, hw, subdiv=2, smooth=True)
    mb.add_lobe((0.0, hy + 0.06 * s, hz + 0.12 * s), (0.16 * s, 0.14 * s, 0.18 * s), c_mane, {"Head": 0.5, "Chest": 0.5}, subdiv=2, jitter=0.08, seed=81, smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_lobe((sx * 0.072 * s, hy - 0.105 * s, hz + 0.14 * s), (0.022 * s, 0.020 * s, 0.020 * s), "#F0A822", hw, subdiv=1, smooth=True, ao_strength=0.1)
        mb.add_limb([
            ((sx * 0.095 * s, hy - 0.01 * s, hz + 0.19 * s), 0.044 * s, 0.044 * s, hw),
            ((sx * 0.23 * s,  hy - 0.04 * s, hz + 0.24 * s), 0.032 * s, 0.032 * s, hw),
            ((sx * 0.29 * s,  hy - 0.15 * s, hz + 0.36 * s), 0.010 * s, 0.010 * s, hw),
        ], color=c_horn, n_sides=10, smooth=True)
        # Spiked iron shoulder pauldron
        mb_metal.add_wedge((sx * 0.275 * s, hy, 1.42 * s), (0.145 * s, 0.17 * s, 0.11 * s), taper_top=(0.7, 0.7), color=c_iron, weights=cw, rot_euler=(0, sx * math.radians(24), 0), smooth=False)
    # Leather war-kilt + metal belt buckle
    mb.add_loft([
        {"c": (0, 0.0, 0.62 * s), "rx": 0.23 * s, "ry": 0.16 * s, "n": 12, "w": {"Pelvis": 0.5, "Thigh_L": 0.25, "Thigh_R": 0.25}},
        {"c": (0, 0.0, 0.94 * s), "rx": 0.19 * s, "ry": 0.13 * s, "n": 12, "w": {"Pelvis": 1.0}},
    ], color=c_kilt, cap_bottom=True, cap_top=True, smooth=True)
    mb_metal.add_wedge((0, -0.14 * s, 0.92 * s), (0.10 * s, 0.035 * s, 0.08 * s), color=c_iron, weights={"Pelvis": 1.0}, smooth=False)
    # Massive double-bladed iron greataxe in Weapon_R
    def build_greataxe_metal(m):
        for sy in (-1.0, 1.0):
            m.add_loft([
                ([(-0.026 * s, sy * 0.025 * s, 0.54 * s), (0.026 * s, sy * 0.025 * s, 0.54 * s), (0.026 * s, sy * 0.025 * s, 0.78 * s), (-0.026 * s, sy * 0.025 * s, 0.78 * s)], None),
                ([(-0.018 * s, sy * 0.18 * s, 0.44 * s), (0.018 * s, sy * 0.18 * s, 0.44 * s), (0.018 * s, sy * 0.18 * s, 0.88 * s), (-0.018 * s, sy * 0.18 * s, 0.88 * s)], None),
                ([(-0.005 * s, sy * 0.27 * s, 0.38 * s), (0.005 * s, sy * 0.27 * s, 0.38 * s), (0.005 * s, sy * 0.27 * s, 0.94 * s), (-0.005 * s, sy * 0.27 * s, 0.94 * s)], None),
            ], color=c_iron, cap_bottom=True, cap_top=True, smooth=False)
    def build_greataxe_haft(m):
        m.add_loft([{"c": (0, 0, -0.32 * s), "rx": 0.025 * s, "ry": 0.025 * s, "n": 10}, {"c": (0, 0, 0.88 * s), "rx": 0.028 * s, "ry": 0.028 * s, "n": 10}], color="#4E341C", cap_bottom=True, cap_top=True, smooth=True)
    add_socket_attachment_to_mb(mb_metal, arm_obj, "Weapon_R", build_greataxe_metal)
    add_socket_attachment_to_mb(mb, arm_obj, "Weapon_R", build_greataxe_haft)

    mb.finalize(make_hdos_material("HDOS_Minotaur_Body", pbr="matte"), arm_obj)
    mb_metal.finalize(make_hdos_material("HDOS_Minotaur_Metal", pbr="metal"), arm_obj)
    mb_gold.finalize(make_hdos_material("HDOS_Minotaur_Gold", pbr="gold"), arm_obj)
    author_humanoid_4_clips(arm_obj, scale=s, attack_style="crush", heavy=True)

    out = NPC_OUT_DIR / "minotaur.glb"
    export_glb(out)
    return out


# ==============================================================================
# 17. WOLF (1.05m Stronghold / White Wolf / Wilderness Timber Wolf!)
# ==============================================================================
def build_wolf_glb():
    clear_scene()
    bones = [
        ("Root",    (0.0,  0.00, 0.00), (0.0,  0.00, 0.14), None,     None),
        ("Body",    (0.0,  0.04, 0.62), (0.0, -0.40, 0.68), "Root",   None),
        ("Neck",    (0.0, -0.40, 0.70), (0.0, -0.60, 0.82), "Body",   None),
        ("Head",    (0.0, -0.60, 0.82), (0.0, -0.92, 0.80), "Neck",   None),
        ("Jaw",     (0.0, -0.64, 0.74), (0.0, -0.90, 0.72), "Head",   None),
        ("Tail_1",  (0.0,  0.50, 0.66), (0.0,  0.74, 0.56), "Body",   None),
        ("Tail_2",  (0.0,  0.74, 0.56), (0.0,  0.92, 0.44), "Tail_1", None),
        ("Leg_FL",  ( 0.15, -0.34, 0.58), ( 0.15, -0.34, 0.28), "Body",   None),
        ("Shin_FL", ( 0.15, -0.34, 0.28), ( 0.15, -0.36, 0.00), "Leg_FL", None),
        ("Leg_FR",  (-0.15, -0.34, 0.58), (-0.15, -0.34, 0.28), "Body",   None),
        ("Shin_FR", (-0.15, -0.34, 0.28), (-0.15, -0.36, 0.00), "Leg_FR", None),
        ("Leg_BL",  ( 0.15,  0.38, 0.58), ( 0.15,  0.42, 0.28), "Body",   None),
        ("Shin_BL", ( 0.15,  0.42, 0.28), ( 0.15,  0.40, 0.00), "Leg_BL", None),
        ("Leg_BR",  (-0.15,  0.38, 0.58), (-0.15,  0.42, 0.28), "Body",   None),
        ("Shin_BR", (-0.15,  0.42, 0.28), (-0.15,  0.40, 0.00), "Leg_BR", None),
    ]
    arm_obj = create_armature("WolfRig", bones)
    mb = MonsterMeshBuilder("Wolf_Body")
    mb_eye = MonsterMeshBuilder("Wolf_Eyes")

    c_grey, c_dark, c_silver, c_amber = "#6E747C", "#42464E", "#C8CED6", "#F4B424"
    bw, nw, hw = {"Body": 1.0}, {"Neck": 1.0}, {"Head": 1.0}
    mb.add_limb([
        ((0.0,  0.50, 0.64), 0.15, 0.16, bw),
        ((0.0,  0.22, 0.62), 0.19, 0.20, bw),
        ((0.0, -0.10, 0.64), 0.20, 0.22, bw),
        ((0.0, -0.38, 0.70), 0.22, 0.24, {"Body": 0.6, "Neck": 0.4}),
    ], color=c_grey, n_sides=12, smooth=True, color_fn=lambda fc, *_: c_silver if fc.z < 0.56 else (c_dark if fc.z > 0.78 else c_grey))
    # Shaggy lupine neck ruff & tapered muzzle w/ white fangs
    mb.add_lobe((0.0, -0.46, 0.76), (0.21, 0.20, 0.21), c_silver, nw, subdiv=2, jitter=0.07, seed=84, smooth=True)
    mb.add_limb([
        ((0.0, -0.58, 0.84), 0.13, 0.13, hw),
        ((0.0, -0.78, 0.82), 0.088, 0.080, hw),
        ((0.0, -0.96, 0.79), 0.048, 0.046, hw),
    ], color=c_grey, n_sides=10, smooth=True)
    mb.add_lobe((0.0, -0.98, 0.80), (0.028, 0.022, 0.022), "#161618", hw, subdiv=1, smooth=True)
    mb.add_lobe((0.0, -0.78, 0.73), (0.068, 0.13, 0.042), c_silver, {"Jaw": 1.0}, subdiv=2, smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_wedge((sx * 0.088, -0.60, 0.99), (0.046, 0.052, 0.12), taper_top=(0.18, 0.2), color=c_dark, weights=hw, rot_euler=(math.radians(-8), sx * math.radians(-14), 0), smooth=True)
        mb_eye.add_lobe((sx * 0.088, -0.72, 0.89), (0.020, 0.020, 0.018), c_amber, hw, subdiv=1, smooth=True, ao_strength=0.1)
    # Bushy sweeping tail
    mb.add_limb([
        ((0.0, 0.50, 0.66), 0.055, 0.055, {"Body": 0.3, "Tail_1": 0.7}),
        ((0.0, 0.74, 0.56), 0.085, 0.082, {"Tail_1": 0.5, "Tail_2": 0.5}),
        ((0.0, 0.96, 0.42), 0.036, 0.036, {"Tail_2": 1.0}),
    ], color=c_dark, ring_colors=[c_grey, c_silver], n_sides=8, smooth=True)
    # 4 lean wolf legs at Z=0.0
    for tag, sx, y0, yk, yf in (("FL", 1, -0.34, -0.34, -0.36), ("FR", -1, -0.34, -0.34, -0.36), ("BL", 1, 0.38, 0.42, 0.40), ("BR", -1, 0.38, 0.42, 0.40)):
        lu, ls = f"Leg_{tag}", f"Shin_{tag}"
        mb.add_limb([
            ((sx * 0.15, y0, 0.58), 0.075, 0.082, {"Body": 0.35, lu: 0.65}),
            ((sx * 0.15, yk, 0.28), 0.050, 0.054, {lu: 0.5, ls: 0.5}),
            ((sx * 0.15, yf, 0.04), 0.044, 0.052, {ls: 1.0}),
        ], color=c_grey, ring_colors=[c_grey, c_silver], n_sides=8, smooth=True)
        mb.add_lobe((sx * 0.15, yf - 0.03, 0.032), (0.048, 0.068, 0.032), c_silver, {ls: 1.0}, subdiv=1, smooth=True)

    mb.finalize(make_hdos_material("HDOS_Wolf", pbr="matte"), arm_obj)
    mb_eye.finalize(make_hdos_material("HDOS_Wolf_Eyes", pbr="emissive"), arm_obj)
    author_quadruped_4_clips(arm_obj, scale=0.90, has_tail=True, has_jaw=True)

    out = NPC_OUT_DIR / "wolf.glb"
    export_glb(out)
    return out


# ==============================================================================
# 18. FLESH CRAWLER (0.88m Stronghold Catacomb of Famine 6-Legged Bug!)
# ==============================================================================
def build_flesh_crawler_glb():
    clear_scene()
    bones = [
        ("Root",       (0.0,  0.00, 0.00), (0.0,  0.00, 0.12), None,   None),
        ("Seg1",       (0.0, -0.14, 0.42), (0.0, -0.44, 0.44), "Root", None),
        ("Seg2",       (0.0,  0.14, 0.40), (0.0,  0.42, 0.38), "Seg1", None),
        ("Seg3",       (0.0,  0.42, 0.38), (0.0,  0.74, 0.30), "Seg2", None),
        ("Head",       (0.0, -0.44, 0.44), (0.0, -0.74, 0.42), "Seg1", None),
        ("Mandible_L", ( 0.12, -0.70, 0.40), ( 0.08, -0.96, 0.38), "Head", None),
        ("Mandible_R", (-0.12, -0.70, 0.40), (-0.08, -0.96, 0.38), "Head", None),
        ("Leg_L1",     ( 0.26, -0.30, 0.36), ( 0.56, -0.44, 0.00), "Seg1", None),
        ("Leg_L2",     ( 0.30,  0.06, 0.36), ( 0.62,  0.06, 0.00), "Seg2", None),
        ("Leg_L3",     ( 0.24,  0.40, 0.34), ( 0.54,  0.54, 0.00), "Seg3", None),
        ("Leg_R1",     (-0.26, -0.30, 0.36), (-0.56, -0.44, 0.00), "Seg1", None),
        ("Leg_R2",     (-0.30,  0.06, 0.36), (-0.62,  0.06, 0.00), "Seg2", None),
        ("Leg_R3",     (-0.24,  0.40, 0.34), (-0.54,  0.54, 0.00), "Seg3", None),
    ]
    arm_obj = create_armature("FleshCrawlerRig", bones)
    mb = MonsterMeshBuilder("FleshCrawler_Body")

    c_flesh, c_rib, c_dark, c_mand = "#C66E68", "#94363A", "#582026", "#2E2022"
    # 3 segmented bulbous ribbed subterranean carapace lobes
    mb.add_lobe((0.0, -0.22, 0.46), (0.32, 0.30, 0.26), c_flesh, {"Seg1": 1.0}, subdiv=2, smooth=True)
    mb.add_lobe((0.0,  0.14, 0.44), (0.34, 0.30, 0.25), c_rib,   {"Seg2": 1.0}, subdiv=2, smooth=True)
    mb.add_lobe((0.0,  0.50, 0.38), (0.28, 0.30, 0.22), c_flesh, {"Seg3": 1.0}, subdiv=2, smooth=True)
    for rz, ry, bn in ((0.70, -0.22, "Seg1"), (0.68, 0.14, "Seg2"), (0.58, 0.48, "Seg3")):
        mb.add_wedge((0.0, ry, rz), (0.14, 0.12, 0.10), taper_top=(0.3, 0.4), color=c_dark, weights={bn: 1.0}, smooth=False)
    # Pale-flesh blind head + twin curved dark pincer mandibles
    mb.add_lobe((0.0, -0.56, 0.44), (0.24, 0.22, 0.18), c_flesh, {"Head": 1.0}, subdiv=2, smooth=True)
    for sx, mname in ((1.0, "Mandible_L"), (-1.0, "Mandible_R")):
        mw = {mname: 1.0}
        mb.add_limb([
            ((sx * 0.12, -0.70, 0.40), 0.046, 0.042, mw),
            ((sx * 0.20, -0.84, 0.39), 0.036, 0.032, mw),
            ((sx * 0.06, -0.98, 0.38), 0.014, 0.014, mw),
        ], color=c_mand, n_sides=8, smooth=False)
    # 6 articulated spiked crawler legs touching Z=0.0
    for idx, (y_in, y_out, seg) in enumerate(((-0.30, -0.44, "Seg1"), (0.06, 0.06, "Seg2"), (0.40, 0.54, "Seg3")), 1):
        for side, sx in (("L", 1.0), ("R", -1.0)):
            lname = f"Leg_{side}{idx}"
            lw = {lname: 1.0}
            mb.add_limb([
                ((sx * 0.26, y_in, 0.36), 0.056, 0.056, {seg: 0.35, lname: 0.65}),
                ((sx * 0.50, (y_in + y_out) * 0.5, 0.48), 0.044, 0.044, lw),
                ((sx * 0.58, y_out, 0.00), 0.022, 0.022, lw),
            ], color=c_dark, ring_colors=[c_rib, c_dark], n_sides=8, smooth=True)

    mb.finalize(make_hdos_material("HDOS_FleshCrawler", pbr="amphibian"), arm_obj)

    ia = {"Seg1": (0, 0, 0), "Mandible_L": (0, 0, -6), "Mandible_R": (0, 0, 6)}
    ib = {"Seg1": (4, 0, 0), "Seg2": (-4, 0, 0), "Mandible_L": (0, 0, 14), "Mandible_R": (0, 0, -14)}
    author_action(arm_obj, "idle", 54, [(0, ia, None), (27, ib, None), (54, ia, None)])
    author_action(arm_obj, "walk", 24, [
        (0,  {"Seg1": (0, 0, 6), "Seg2": (0, 0, -6), "Leg_L1": (18, 0, 18), "Leg_R2": (18, 0, -18), "Leg_L3": (18, 0, 18), "Leg_R1": (-16, 0, 0), "Leg_L2": (-16, 0, 0), "Leg_R3": (-16, 0, 0)}, None),
        (12, {"Seg1": (0, 0, -6), "Seg2": (0, 0, 6), "Leg_R1": (18, 0, -18), "Leg_L2": (18, 0, 18), "Leg_R3": (18, 0, -18), "Leg_L1": (-16, 0, 0), "Leg_R2": (-16, 0, 0), "Leg_L3": (-16, 0, 0)}, None),
        (24, {"Seg1": (0, 0, 6), "Seg2": (0, 0, -6), "Leg_L1": (18, 0, 18), "Leg_R2": (18, 0, -18), "Leg_L3": (18, 0, 18), "Leg_R1": (-16, 0, 0), "Leg_L2": (-16, 0, 0), "Leg_R3": (-16, 0, 0)}, None),
    ])
    author_action(arm_obj, "attack", 24, [
        (0,  ia, {"Seg1": (0, 0, 0)}),
        (8,  {"Seg1": (-20, 0, 0), "Mandible_L": (0, 0, -28), "Mandible_R": (0, 0, 28)}, {"Seg1": (0, 0.04, 0.14)}),
        (14, {"Seg1": (14, 0, 0), "Mandible_L": (0, 0, 24), "Mandible_R": (0, 0, -24)}, {"Seg1": (0, -0.18, 0.02)}),
        (24, ia, {"Seg1": (0, 0, 0)}),
    ])
    d_curl = {"Root": (0, 174, 0), "Seg2": (24, 0, 0), "Seg3": (32, 0, 0), "Leg_L1": (45, 0, 0), "Leg_L2": (45, 0, 0), "Leg_L3": (45, 0, 0), "Leg_R1": (45, 0, 0), "Leg_R2": (45, 0, 0), "Leg_R3": (45, 0, 0)}
    author_action(arm_obj, "death", 36, [(0, ia, {"Root": (0, 0, 0)}), (22, d_curl, {"Root": (0, 0, 0.56)}), (36, d_curl, {"Root": (0, 0, 0.56)})])

    out = NPC_OUT_DIR / "flesh_crawler.glb"
    export_glb(out)
    return out


# ==============================================================================
# 19. CATABLEPON (1.48m Stronghold Pit of Pestilence Cursed Scaly Bull-Beast!)
# ==============================================================================
def build_catablepon_glb():
    clear_scene()
    bones = [
        ("Root",    (0.0,  0.00, 0.00), (0.0,  0.00, 0.16), None,     None),
        ("Body",    (0.0,  0.06, 0.86), (0.0, -0.44, 0.94), "Root",   None),
        ("Neck",    (0.0, -0.44, 0.92), (0.0, -0.68, 0.80), "Body",   None),
        ("Head",    (0.0, -0.68, 0.80), (0.0, -1.00, 0.68), "Neck",   None),
        ("Tail_1",  (0.0,  0.58, 0.88), (0.0,  0.84, 0.72), "Body",   None),
        ("Tail_2",  (0.0,  0.84, 0.72), (0.0,  1.06, 0.56), "Tail_1", None),
        ("Leg_FL",  ( 0.25, -0.36, 0.78), ( 0.25, -0.36, 0.38), "Body",   None),
        ("Shin_FL", ( 0.25, -0.36, 0.38), ( 0.25, -0.38, 0.00), "Leg_FL", None),
        ("Leg_FR",  (-0.25, -0.36, 0.78), (-0.25, -0.36, 0.38), "Body",   None),
        ("Shin_FR", (-0.25, -0.36, 0.38), (-0.25, -0.38, 0.00), "Leg_FR", None),
        ("Leg_BL",  ( 0.24,  0.42, 0.78), ( 0.24,  0.46, 0.38), "Body",   None),
        ("Shin_BL", ( 0.24,  0.46, 0.38), ( 0.24,  0.44, 0.00), "Leg_BL", None),
        ("Leg_BR",  (-0.24,  0.42, 0.78), (-0.24,  0.46, 0.38), "Body",   None),
        ("Shin_BR", (-0.24,  0.46, 0.38), (-0.24,  0.44, 0.00), "Leg_BR", None),
    ]
    arm_obj = create_armature("CatableponRig", bones)
    mb = MonsterMeshBuilder("Catablepon_Body")
    mb_eye = MonsterMeshBuilder("Catablepon_Eyes")

    c_scale, c_plate, c_horn, c_hoof, c_toxic = "#4B6844", "#2E442A", "#B8AE94", "#262824", "#C6F428"
    bw, hw = {"Body": 1.0}, {"Head": 1.0}
    mb.add_limb([
        ((0.0,  0.60, 0.84), 0.25, 0.24, bw),
        ((0.0,  0.28, 0.88), 0.34, 0.34, bw),
        ((0.0, -0.10, 0.94), 0.38, 0.38, bw),
        ((0.0, -0.44, 0.96), 0.34, 0.36, {"Body": 0.6, "Neck": 0.4}),
    ], color=c_scale, n_sides=12, smooth=True)
    # Armored back plates & dorsal ridges
    for py, pz in ((0.40, 1.12), (0.14, 1.24), (-0.14, 1.32), (-0.38, 1.30)):
        mb.add_wedge((0.0, py, pz), (0.34, 0.20, 0.14), taper_top=(0.45, 0.55), color=c_plate, weights=bw, smooth=False)
    # Drooping heavy neck & horned bull-head w/ toxic glowing eyes!
    mb.add_limb([((0.0, -0.44, 0.92), 0.22, 0.24, {"Body": 0.4, "Neck": 0.6}), ((0.0, -0.68, 0.80), 0.20, 0.20, {"Neck": 0.4, "Head": 0.6})], color=c_scale, n_sides=10, smooth=True)
    mb.add_limb([((0.0, -0.68, 0.80), 0.20, 0.20, hw), ((0.0, -0.98, 0.66), 0.14, 0.12, hw)], color=c_plate, n_sides=10, smooth=True)
    for sx in (-1.0, 1.0):
        mb_eye.add_lobe((sx * 0.145, -0.84, 0.82), (0.032, 0.028, 0.028), c_toxic, hw, subdiv=1, smooth=True, ao_strength=0.1)
        mb.add_limb([
            ((sx * 0.16, -0.72, 0.90), 0.055, 0.055, hw),
            ((sx * 0.34, -0.84, 0.86), 0.042, 0.042, hw),
            ((sx * 0.40, -1.04, 0.98), 0.014, 0.014, hw),
        ], color=c_horn, n_sides=8, smooth=True)
    # Barbed reptilian tail
    mb.add_limb([
        ((0.0, 0.58, 0.88), 0.085, 0.085, {"Body": 0.3, "Tail_1": 0.7}),
        ((0.0, 0.84, 0.72), 0.056, 0.056, {"Tail_1": 0.5, "Tail_2": 0.5}),
        ((0.0, 1.08, 0.54), 0.028, 0.028, {"Tail_2": 1.0}),
    ], color=c_plate, n_sides=8, smooth=True)
    mb.add_wedge((0.0, 1.12, 0.52), (0.10, 0.12, 0.08), taper_top=(0.2, 0.2), color=c_horn, weights={"Tail_2": 1.0}, smooth=False)
    for tag, sx, y0, yk, yf in (("FL", 1, -0.36, -0.36, -0.38), ("FR", -1, -0.36, -0.36, -0.38), ("BL", 1, 0.42, 0.46, 0.44), ("BR", -1, 0.42, 0.46, 0.44)):
        lu, ls = f"Leg_{tag}", f"Shin_{tag}"
        mb.add_limb([
            ((sx * 0.24, y0, 0.78), 0.135, 0.145, {"Body": 0.35, lu: 0.65}),
            ((sx * 0.24, yk, 0.38), 0.100, 0.108, {lu: 0.5, ls: 0.5}),
            ((sx * 0.24, yf, 0.10), 0.088, 0.095, {ls: 1.0}),
            ((sx * 0.24, yf - 0.01, 0.02), 0.095, 0.105, {ls: 1.0}),
        ], color=c_scale, ring_colors=[c_scale, c_plate, c_hoof], n_sides=10, smooth=True)

    mb.finalize(make_hdos_material("HDOS_Catablepon", pbr="scales"), arm_obj)
    mb_eye.finalize(make_hdos_material("HDOS_Catablepon_Eyes", pbr="emissive"), arm_obj)
    author_quadruped_4_clips(arm_obj, scale=1.05, head_gore=True, has_tail=True)

    out = NPC_OUT_DIR / "catablepon.glb"
    export_glb(out)
    return out


# ==============================================================================
# 20. ANKOU (1.88m Stronghold Sepulchre of Death Crimson Spectral Skeleton!)
# ==============================================================================
def build_ankou_glb():
    clear_scene()
    s = 1.06
    arm_obj = create_armature("AnkouRig", make_human_bone_defs(scale=s, shoulder_w=0.22, hip_x=0.10))
    mb_bone = MonsterMeshBuilder("Ankou_Bones")
    mb_flesh = MonsterMeshBuilder("Ankou_CrimsonShroud")
    mb_glow = MonsterMeshBuilder("Ankou_GlowingEyes")

    c_bone, c_bone_d, c_crimson, c_dark_red, c_scarlet = "#EAE2CC", "#BEB398", "#8A121C", "#520A10", "#FF202E"
    hw, cw, pw = {"Head": 1.0}, {"Chest": 1.0}, {"Pelvis": 1.0}
    # Exposed skeletal skull, jaw, spine, bold protruding ribcage, pelvis & bony limbs!
    mb_bone.add_lobe((0.0, 0.0, 1.63 * s), (0.094 * s, 0.106 * s, 0.108 * s), c_bone, hw, subdiv=2, smooth=True)
    mb_bone.add_wedge((0.0, -0.044 * s, 1.535 * s), (0.096 * s, 0.084 * s, 0.068 * s), taper_top=(1.05, 1.0), color=c_bone_d, weights=hw, smooth=False)
    for sx in (-1.0, 1.0):
        mb_glow.add_lobe((sx * 0.036 * s, -0.098 * s, 1.635 * s), (0.022 * s, 0.018 * s, 0.024 * s), c_scarlet, hw, subdiv=1, smooth=True, ao_strength=0.05)
    mb_bone.add_limb([((0, 0.02 * s, 0.88 * s), 0.036 * s, 0.036 * s, pw), ((0, 0.02 * s, 1.18 * s), 0.034 * s, 0.034 * s, {"Spine": 1.0}), ((0, 0.02 * s, 1.48 * s), 0.030 * s, 0.030 * s, cw)], color=c_bone_d, n_sides=8, smooth=True)
    for rz in (1.14, 1.22, 1.30, 1.38):
        mb_bone.add_loft([
            {"c": (0, -0.005 * s, (rz - 0.018) * s), "rx": 0.175 * s, "ry": 0.116 * s, "n": 10, "w": cw},
            {"c": (0, -0.005 * s, (rz + 0.018) * s), "rx": 0.180 * s, "ry": 0.120 * s, "n": 10, "w": cw},
        ], color=c_bone, cap_bottom=False, cap_top=False, smooth=True)
    mb_bone.add_loft([{"c": (0, 0, 0.80 * s), "rx": 0.155 * s, "ry": 0.094 * s, "n": 10, "w": pw}, {"c": (0, 0, 0.92 * s), "rx": 0.168 * s, "ry": 0.100 * s, "n": 10, "w": pw}], color=c_bone_d, cap_bottom=True, cap_top=True, smooth=True)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa, ha, th, sh, ft = f"UpperArm_{side}", f"Forearm_{side}", f"Hand_{side}", f"Thigh_{side}", f"Shin_{side}", f"Foot_{side}"
        mb_bone.add_limb([
            ((sx * 0.22 * s, 0, 1.39 * s), 0.036 * s, 0.036 * s, {"Chest": 0.3, ua: 0.7}),
            ((sx * 0.245 * s, 0.015 * s, 1.12 * s), 0.030 * s, 0.030 * s, {ua: 0.5, fa: 0.5}),
            ((sx * 0.255 * s, -0.02 * s, 0.86 * s), 0.026 * s, 0.026 * s, {fa: 0.7, ha: 0.3}),
        ], color=c_bone, n_sides=8, smooth=True)
        mb_flesh.add_wedge((sx * 0.255 * s, -0.04 * s, 0.76 * s), (0.058 * s, 0.068 * s, 0.13 * s), taper_top=(0.25, 0.25), color=c_crimson, weights={ha: 1.0}, smooth=False)
        mb_flesh.add_lobe((sx * 0.22 * s, 0.0, 1.40 * s), (0.072 * s, 0.072 * s, 0.068 * s), c_dark_red, {"Chest": 0.5, ua: 0.5}, subdiv=2, smooth=True)
        mb_bone.add_limb([
            ((sx * 0.10 * s, 0, 0.84 * s), 0.040 * s, 0.040 * s, {"Pelvis": 0.3, th: 0.7}),
            ((sx * 0.10 * s, -0.01 * s, 0.46 * s), 0.034 * s, 0.034 * s, {th: 0.5, sh: 0.5}),
            ((sx * 0.10 * s, 0.01 * s, 0.06 * s), 0.028 * s, 0.028 * s, {sh: 0.7, ft: 0.3}),
        ], color=c_bone, n_sides=8, smooth=True)
        mb_bone.add_wedge((sx * 0.10 * s, -0.05 * s, 0.025 * s), (0.065 * s, 0.16 * s, 0.045 * s), color=c_bone_d, weights={ft: 1.0}, smooth=False)
    # Deep blood-crimson spectral inner torso core (recessed INSIDE pale ribcage!) + crimson tattered cloak!
    mb_flesh.add_loft([
        {"c": (0, 0.01 * s, 0.70 * s), "rx": 0.125 * s, "ry": 0.082 * s, "n": 10, "w": pw},
        {"c": (0, 0.01 * s, 1.04 * s), "rx": 0.115 * s, "ry": 0.078 * s, "n": 10, "w": {"Spine": 1.0}},
        {"c": (0, 0.01 * s, 1.36 * s), "rx": 0.145 * s, "ry": 0.088 * s, "n": 10, "w": cw},
        {"c": (0, 0.01 * s, 1.48 * s), "rx": 0.120 * s, "ry": 0.080 * s, "n": 10, "w": cw},
    ], color=c_crimson, ring_colors=[c_dark_red, c_crimson, c_dark_red], cap_bottom=True, cap_top=True, smooth=True)
    add_vertical_cape_geom(mb_flesh, origin=(0, 0.12 * s, 1.42 * s), s=s, color=c_dark_red, inner_color=c_crimson, trim_color=c_crimson, weights={"Cape_Back": 1.0}, length=1.06, width_top=0.22, width_bot=0.29)

    mb_bone.finalize(make_hdos_material("HDOS_Ankou_Bone", pbr="matte"), arm_obj)
    mb_flesh.finalize(make_hdos_material("HDOS_Ankou_Crimson", pbr="scales"), arm_obj)
    mb_glow.finalize(make_hdos_material("HDOS_Ankou_Eyes", pbr="emissive", emissive_hex=c_scarlet), arm_obj)
    author_humanoid_4_clips(arm_obj, scale=s, attack_style="vampire_claw")

    out = NPC_OUT_DIR / "ankou.glb"
    export_glb(out)
    return out


# ==============================================================================
# 21. GHOST (1.80m Iconic Hovering Pale Spectral Phantom — Restless Ghost / Draynor!)
# ==============================================================================
def build_ghost_glb():
    clear_scene()
    bones = [
        ("Root",        (0.0,  0.00, 0.00), (0.0,  0.00, 0.14), None,          None),
        ("Shroud_Tail", (0.0,  0.06, 0.30), (0.0,  0.18, 0.08), "Shroud_Low",  None),
        ("Shroud_Low",  (0.0,  0.02, 0.72), (0.0,  0.06, 0.30), "Shroud_Mid",  None),
        ("Shroud_Mid",  (0.0,  0.00, 1.12), (0.0,  0.02, 0.72), "Root",        None),
        ("Chest",       (0.0,  0.00, 1.12), (0.0,  0.00, 1.48), "Shroud_Mid",  None),
        ("Head",        (0.0,  0.00, 1.48), (0.0,  0.00, 1.78), "Chest",       None),
        ("Arm_L",       ( 0.21, 0.00, 1.42), ( 0.25, -0.06, 1.14), "Chest",    None),
        ("Forearm_L",   ( 0.25, -0.06, 1.14), ( 0.24, -0.26, 0.96), "Arm_L",   None),
        ("Arm_R",       (-0.21, 0.00, 1.42), (-0.25, -0.06, 1.14), "Chest",    None),
        ("Forearm_R",   (-0.25, -0.06, 1.14), (-0.24, -0.26, 0.96), "Arm_R",   None),
    ]
    arm_obj = create_armature("GhostRig", bones)
    mb_sheet = MonsterMeshBuilder("Ghost_Shroud")
    mb_void = MonsterMeshBuilder("Ghost_Hollows")

    c_ghost, c_cyan, c_deep, c_void = "#E6F4FA", "#B4DCEB", "#8EBED4", "#121822"
    # Continuous flowing spectral funerary sheet tapering to a floating wispy tail above Z=0.08!
    mb_sheet.add_loft([
        {"c": (0.0,  0.20, 0.06), "rx": 0.04, "ry": 0.04, "n": 12, "w": {"Shroud_Tail": 1.0}},
        {"c": (0.0,  0.10, 0.28), "rx": 0.16, "ry": 0.14, "n": 12, "w": {"Shroud_Tail": 0.6, "Shroud_Low": 0.4}},
        {"c": (0.0,  0.03, 0.66), "rx": 0.27, "ry": 0.22, "n": 12, "w": {"Shroud_Low": 0.8, "Shroud_Mid": 0.2}},
        {"c": (0.0,  0.00, 1.04), "rx": 0.25, "ry": 0.18, "n": 12, "w": {"Shroud_Mid": 0.7, "Chest": 0.3}},
        {"c": (0.0, -0.01, 1.38), "rx": 0.26, "ry": 0.16, "n": 12, "w": {"Chest": 1.0}},
        {"c": (0.0,  0.00, 1.54), "rx": 0.16, "ry": 0.14, "n": 12, "w": {"Chest": 0.4, "Head": 0.6}},
        {"c": (0.0,  0.00, 1.72), "rx": 0.13, "ry": 0.14, "n": 12, "w": {"Head": 1.0}},
        {"c": (0.0,  0.01, 1.82), "rx": 0.06, "ry": 0.07, "n": 12, "w": {"Head": 1.0}},
    ], color=c_ghost, ring_colors=[c_deep, c_cyan, c_cyan, c_ghost, c_ghost, c_ghost, c_ghost], cap_bottom=True, cap_top=True, smooth=True, ao_strength=0.35)
    # Haunting dark oval eye sockets & wailing mouth hollow on front of sheet-hood
    hw = {"Head": 1.0}
    for sx in (-1.0, 1.0):
        mb_void.add_lobe((sx * 0.044, -0.134, 1.65), (0.022, 0.016, 0.032), c_void, hw, subdiv=2, smooth=True, ao_strength=0.05)
    mb_void.add_lobe((0.0, -0.136, 1.56), (0.028, 0.016, 0.040), c_void, hw, subdiv=2, smooth=True, ao_strength=0.05)
    # Flowing draped spectral arms & reaching ghostly hands
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, fa = f"Arm_{side}", f"Forearm_{side}"
        mb_sheet.add_limb([
            ((sx * 0.21,  0.00, 1.42), 0.088, 0.085, {"Chest": 0.4, ua: 0.6}),
            ((sx * 0.25, -0.06, 1.14), 0.076, 0.072, {ua: 0.5, fa: 0.5}),
            ((sx * 0.24, -0.26, 0.96), 0.052, 0.048, {fa: 1.0}),
            ((sx * 0.23, -0.36, 0.92), 0.024, 0.022, {fa: 1.0}),
        ], color=c_ghost, ring_colors=[c_ghost, c_cyan, c_deep], n_sides=10, smooth=True, ao_strength=0.35)

    mb_sheet.finalize(make_hdos_material("HDOS_Ghost_Sheet", pbr="emissive"), arm_obj)
    mb_void.finalize(make_hdos_material("HDOS_Ghost_Hollows", pbr="matte"), arm_obj)

    ia = {"Chest": up_rot(4, 0, 0), "Arm_L": limb_L(32, 16, 0), "Forearm_L": limb_L(36, 0, 0), "Arm_R": limb_R(32, 16, 0), "Forearm_R": limb_R(36, 0, 0), "Shroud_Low": (12, 0, 0), "Shroud_Tail": (20, 0, 12)}
    ib = {"Chest": up_rot(-4, 0, 6), "Arm_L": limb_L(46, 22, 0), "Forearm_L": limb_L(26, 0, 0), "Arm_R": limb_R(46, 22, 0), "Forearm_R": limb_R(26, 0, 0), "Shroud_Low": (-8, 0, 0), "Shroud_Tail": (-14, 0, -14)}
    author_action(arm_obj, "idle", 72, [(0, ia, {"Shroud_Mid": (0, 0, -0.04)}), (36, ib, {"Shroud_Mid": (0, 0, 0.12)}), (72, ia, {"Shroud_Mid": (0, 0, -0.04)})])
    wa = {"Chest": up_rot(14, 0, 6), "Head": up_rot(-10, 0, 0), "Arm_L": limb_L(54, 18, 0), "Forearm_L": limb_L(28, 0, 0), "Arm_R": limb_R(42, 18, 0), "Forearm_R": limb_R(34, 0, 0), "Shroud_Low": (28, 0, 8), "Shroud_Tail": (36, 0, 16)}
    wb = {"Chest": up_rot(14, 0, -6), "Head": up_rot(-10, 0, 0), "Arm_L": limb_L(42, 18, 0), "Forearm_L": limb_L(34, 0, 0), "Arm_R": limb_R(54, 18, 0), "Forearm_R": limb_R(28, 0, 0), "Shroud_Low": (28, 0, -8), "Shroud_Tail": (36, 0, -16)}
    author_action(arm_obj, "walk", 36, [(0, wa, {"Shroud_Mid": (0, 0, 0.04)}), (18, wb, {"Shroud_Mid": (0, 0, 0.12)}), (36, wa, {"Shroud_Mid": (0, 0, 0.04)})])
    aa = {"Chest": up_rot(-14, 0, 0), "Head": up_rot(-16, 0, 0), "Arm_L": limb_L(122, 36, 0), "Arm_R": limb_R(122, 36, 0)}
    ab = {"Chest": up_rot(24, 0, 0), "Head": up_rot(-8, 0, 0), "Arm_L": limb_L(92, -16, 0), "Arm_R": limb_R(92, -16, 0), "Shroud_Low": (32, 0, 0)}
    author_action(arm_obj, "attack", 30, [(0, ia, {"Shroud_Mid": (0, 0, 0)}), (10, aa, {"Shroud_Mid": (0, 0.06, 0.14)}), (16, ab, {"Shroud_Mid": (0, -0.22, 0.06)}), (30, ia, {"Shroud_Mid": (0, 0, 0)})])
    dd = {"Chest": up_rot(38, 0, 20), "Arm_L": limb_L(14, 65, 0), "Arm_R": limb_R(14, 65, 0)}
    author_action(arm_obj, "death", 42, [(0, ia, {"Shroud_Mid": (0, 0, 0)}, {"Root": (1, 1, 1)}), (18, dd, {"Shroud_Mid": (0, 0, -0.45)}, {"Root": (0.85, 0.85, 0.45)}), (42, dd, {"Shroud_Mid": (0, 0, -0.80)}, {"Root": (0.65, 0.65, 0.12)})])

    out = NPC_OUT_DIR / "ghost.glb"
    export_glb(out)
    return out


# ==============================================================================
# 22. HOBGOBLIN (1.56m Hunched Tusked Ochre-Tan Brute w/ Iron-Tipped Spear!)
# ==============================================================================
def build_hobgoblin_glb():
    clear_scene()
    s = 0.90
    arm_obj = create_armature("HobgoblinRig", make_human_bone_defs(scale=s, shoulder_w=0.235, hip_x=0.11, hunch_y=-0.055))
    mb = MonsterMeshBuilder("Hobgoblin_Body")
    mb_metal = MonsterMeshBuilder("Hobgoblin_Metal")

    c_skin, c_skin_d, c_hide, c_fur, c_hair, c_tusk, c_iron = "#B68448", "#8C5F2C", "#563820", "#3D2816", "#2E2014", "#EDE6CE", "#7A828E"
    g = build_humanoid_body(
        mb, s=s, skin=c_skin, torso=c_skin, sleeves=c_skin, legs=c_skin_d,
        boots=c_hide, hands=c_skin_d, shoulder_w=0.235, hip_w=0.165, waist_w=0.155, chest_w=0.255,
        arm_r=1.18, leg_r=1.14, hip_x=0.11, hunch_y=-0.055, bare_chest=True, belt_color=c_hide,
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz = g["z_head0"]
    hy = -0.055 * s
    # Heavy overhanging brow, long swept-back ears, jutting underbite tusks & shaggy hair tuft
    mb.add_wedge((0.0, hy - 0.105 * s, hz + 0.155 * s), (0.165 * s, 0.065 * s, 0.044 * s), taper_top=(0.85, 0.7), color=c_skin_d, weights=hw, smooth=True)
    mb.add_wedge((0.0, hy - 0.095 * s, hz + 0.042 * s), (0.150 * s, 0.075 * s, 0.062 * s), taper_top=(0.9, 0.9), color=c_skin_d, weights=hw, smooth=True)
    mb.add_lobe((0.0, hy + 0.02 * s, hz + 0.22 * s), (0.10 * s, 0.11 * s, 0.07 * s), c_hair, hw, subdiv=2, jitter=0.10, seed=91, smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_wedge((sx * 0.145 * s, hy + 0.02 * s, hz + 0.13 * s), (0.12 * s, 0.036 * s, 0.052 * s), taper_top=(0.2, 0.4), color=c_skin, weights=hw, rot_euler=(0, sx * math.radians(-18), sx * math.radians(-26)), smooth=True)
        mb.add_wedge((sx * 0.046 * s, hy - 0.136 * s, hz + 0.078 * s), (0.022 * s, 0.022 * s, 0.055 * s), taper_top=(0.15, 0.15), color=c_tusk, weights=hw, rot_euler=(math.radians(-14), 0, 0), smooth=False)
    # Patchwork leather loincloth & diagonal shoulder harness
    mb.add_loft([
        {"c": (0, 0, 0.62 * s), "rx": 0.205 * s, "ry": 0.145 * s, "n": 12, "w": {"Pelvis": 0.5, "Thigh_L": 0.25, "Thigh_R": 0.25}},
        {"c": (0, 0, 0.94 * s), "rx": 0.175 * s, "ry": 0.122 * s, "n": 12, "w": {"Pelvis": 1.0}},
    ], color=c_hide, ring_colors=[c_fur, c_hide], cap_bottom=True, cap_top=True, smooth=True)
    mb.add_limb([
        ((-0.18 * s, hy - 0.12 * s, 1.40 * s), 0.034 * s, 0.018 * s, cw),
        (( 0.00 * s, hy - 0.14 * s, 1.20 * s), 0.034 * s, 0.018 * s, cw),
        (( 0.15 * s, hy - 0.11 * s, 0.98 * s), 0.034 * s, 0.018 * s, {"Spine": 1.0}),
    ], color=c_fur, n_sides=8, smooth=True)
    # Gnarled wooden spear w/ iron leaf blade in Weapon_R
    def build_hg_shaft(m):
        m.add_loft([{"c": (0, 0, -0.68 * s), "rx": 0.022 * s, "ry": 0.022 * s, "n": 10}, {"c": (0, 0, 0.86 * s), "rx": 0.025 * s, "ry": 0.025 * s, "n": 10}], color="#664526", cap_bottom=True, cap_top=True, smooth=True)
    def build_hg_tip(m):
        m.add_diamond_blade([(0, 0, 0.84 * s, 0.064 * s, 0.026 * s), (0, 0, 0.98 * s, 0.092 * s, 0.024 * s), (0, 0, 1.18 * s, 0.036 * s, 0.012 * s)], c_iron, "#4C525C")
    add_socket_attachment_to_mb(mb, arm_obj, "Weapon_R", build_hg_shaft)
    add_socket_attachment_to_mb(mb_metal, arm_obj, "Weapon_R", build_hg_tip)

    mb.finalize(make_hdos_material("HDOS_Hobgoblin", pbr="matte"), arm_obj)
    mb_metal.finalize(make_hdos_material("HDOS_Hobgoblin_Metal", pbr="metal"), arm_obj)
    author_humanoid_4_clips(arm_obj, scale=s, attack_style="slash", hunch_pitch=16.0)

    out = NPC_OUT_DIR / "hobgoblin.glb"
    export_glb(out)
    return out


# ==============================================================================
# 23. BLACK KNIGHT (1.82m Gleaming Obsidian-Plated Black Knights' Fortress Knight!)
# ==============================================================================
def build_black_knight_glb():
    clear_scene()
    s = 1.04
    arm_obj = create_armature("BlackKnightRig", make_human_bone_defs(scale=s, shoulder_w=0.23, hip_x=0.105))
    mb_cloth = MonsterMeshBuilder("BlackKnight_Cloth")
    mb_plate = MonsterMeshBuilder("BlackKnight_Plate")
    mb_trim = MonsterMeshBuilder("BlackKnight_Trim")

    c_blk, c_blk_hi, c_blk_d, c_red, c_silv = "#262930", "#3D424E", "#17191E", "#A81C24", "#9EA6B4"
    g = build_humanoid_body(
        mb_cloth, s=s, skin="#D6A888", torso=c_blk_d, sleeves=c_blk, legs=c_blk_d,
        boots=c_blk_d, hands=c_blk_d, shoulder_w=0.23, hip_w=0.165, waist_w=0.145, chest_w=0.235,
        arm_r=1.08, leg_r=1.08, hip_x=0.105, belt_color=c_red,
    )
    hw, cw, pw = {"Head": 1.0}, {"Chest": 1.0}, {"Pelvis": 1.0}
    hz = g["z_head0"]
    # Obsidian Great-Helm w/ blood-red horsehair plume & dark visor slit
    mb_plate.add_loft([
        {"c": (0, -0.008 * s, hz - 0.015 * s), "rx": 0.104 * s, "ry": 0.118 * s, "n": 12, "rot": math.pi / 12, "w": hw, "keel_front": 0.022 * s},
        {"c": (0, -0.006 * s, hz + 0.155 * s), "rx": 0.115 * s, "ry": 0.128 * s, "n": 12, "rot": math.pi / 12, "w": hw, "keel_front": 0.024 * s},
        {"c": (0,  0.004 * s, hz + 0.255 * s), "rx": 0.088 * s, "ry": 0.106 * s, "n": 12, "rot": math.pi / 12, "w": hw},
        {"c": (0,  0.008 * s, hz + 0.295 * s), "rx": 0.044 * s, "ry": 0.062 * s, "n": 12, "rot": math.pi / 12, "w": hw},
    ], color=c_blk, cap_bottom=True, cap_top=True, smooth=True)
    mb_cloth.add_quad_patch((-0.072 * s, -0.152 * s, hz + 0.118 * s), (0.072 * s, -0.152 * s, hz + 0.118 * s), (0.074 * s, -0.152 * s, hz + 0.142 * s), (-0.074 * s, -0.152 * s, hz + 0.142 * s), "#0B0B0D", hw, 0.05)
    mb_cloth.add_limb([
        ((0, -0.02 * s, hz + 0.30 * s), 0.032 * s, 0.040 * s, hw),
        ((0,  0.10 * s, hz + 0.34 * s), 0.042 * s, 0.046 * s, hw),
        ((0,  0.22 * s, hz + 0.22 * s), 0.028 * s, 0.032 * s, hw),
    ], color=c_red, n_sides=8, smooth=True)
    # Sculpted Obsidian Platebody, sharp spiked pauldrons & crimson tabard
    mb_plate.add_loft([
        {"c": (0, 0.0, 0.94 * s), "rx": 0.184 * s, "ry": 0.122 * s, "n": 12, "w": {"Pelvis": 0.5, "Spine": 0.5}},
        {"c": (0, -0.006 * s, 1.18 * s), "rx": 0.224 * s, "ry": 0.140 * s, "n": 12, "w": cw, "keel_front": 0.032 * s},
        {"c": (0, -0.008 * s, 1.38 * s), "rx": 0.262 * s, "ry": 0.150 * s, "n": 12, "w": cw, "keel_front": 0.036 * s},
        {"c": (0,  0.002 * s, 1.46 * s), "rx": 0.188 * s, "ry": 0.112 * s, "n": 12, "w": cw},
    ], color=c_blk, ring_colors=[c_blk_hi, c_blk, c_blk], cap_bottom=True, cap_top=True, smooth=True)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua, th, sh = f"UpperArm_{side}", f"Thigh_{side}", f"Shin_{side}"
        mb_plate.add_wedge((sx * 0.258 * s, 0.0, 1.42 * s), (0.148 * s, 0.175 * s, 0.120 * s), taper_top=(0.68, 0.72), color=c_blk_hi, weights={"Chest": 0.6, ua: 0.4}, rot_euler=(0, sx * math.radians(24), 0), smooth=False)
        mb_trim.add_wedge((sx * 0.305 * s, 0.0, 1.48 * s), (0.042 * s, 0.042 * s, 0.095 * s), taper_top=(0.15, 0.15), color=c_silv, weights={"Chest": 0.6, ua: 0.4}, rot_euler=(0, sx * math.radians(-38), 0), smooth=False)
        # Knee poleyns & greaves
        mb_plate.add_lobe((sx * 0.105 * s, -0.072 * s, 0.46 * s), (0.052 * s, 0.036 * s, 0.062 * s), c_blk_hi, {th: 0.5, sh: 0.5}, subdiv=2, smooth=True)
    # Dark-crimson knight cape
    add_vertical_cape_geom(mb_cloth, origin=(0, 0.12 * s, 1.42 * s), s=s, color="#26181A", inner_color=c_red, trim_color=c_red, weights={"Cape_Back": 1.0}, length=1.02)
    # Black Kiteshield w/ crimson/silver chevron in Shield_L (angled -26 deg around Z!)
    def build_bk_kite(m):
        ang = math.radians(-26.0)
        ca, sa = math.cos(ang), math.sin(ang)
        tx = lambda x, y, z: (x * ca - y * sa, x * sa + y * ca, z)
        out = [(-0.24 * s, 0.30 * s), (0, 0.34 * s), (0.24 * s, 0.30 * s), (0.23 * s, 0.04 * s), (0.15 * s, -0.18 * s), (0, -0.36 * s), (-0.15 * s, -0.18 * s), (-0.23 * s, 0.04 * s)]
        m.add_loft([([tx(-0.022 * s, y, z) for y, z in out], None), ([tx(0.028 * s, y, z) for y, z in out], None), ([tx(0.070 * s, y * 0.44, z * 0.66) for y, z in out], None)], color=c_blk, ring_colors=[c_blk_hi, c_blk], cap_bottom=True, cap_top=True, smooth=False)
    def build_bk_emblem(m):
        ang = math.radians(-26.0)
        ca, sa = math.cos(ang), math.sin(ang)
        tx = lambda x, y, z: (x * ca - y * sa, x * sa + y * ca, z)
        m.add_wedge(tx(0.076 * s, 0, 0.0), (0.028 * s, 0.056 * s, 0.52 * s), taper_top=(0.5, 0.5), color=c_red, rot_euler=(0, 0, ang), smooth=False)
    def build_bk_sword(m):
        m.add_diamond_blade([(0, 0, 0.13 * s, 0.070 * s, 0.024 * s), (0, 0, 0.54 * s, 0.060 * s, 0.020 * s), (0, 0, 0.90 * s, 0.034 * s, 0.014 * s)], c_blk_hi, c_blk_d)
        m.add_wedge((0, 0, 0.115 * s), (0.048 * s, 0.24 * s, 0.032 * s), taper_top=(0.85, 0.90), color=c_silv, smooth=False)
    add_socket_attachment_to_mb(mb_plate, arm_obj, "Shield_L", build_bk_kite)
    add_socket_attachment_to_mb(mb_cloth, arm_obj, "Shield_L", build_bk_emblem)
    add_socket_attachment_to_mb(mb_plate, arm_obj, "Weapon_R", build_bk_sword)

    mb_cloth.finalize(make_hdos_material("HDOS_BlackKnight_Cloth", pbr="matte"), arm_obj)
    mb_plate.finalize(make_hdos_material("HDOS_BlackKnight_Plate", pbr="metal"), arm_obj)
    mb_trim.finalize(make_hdos_material("HDOS_BlackKnight_Trim", pbr="metal"), arm_obj)
    author_humanoid_4_clips(arm_obj, scale=s, attack_style="slash")

    out = NPC_OUT_DIR / "black_knight.glb"
    export_glb(out)
    return out


# ==============================================================================
# 24. ICE WARRIOR (1.88m Asgarnian Ice Dungeon Crystalline Glacial Warrior!)
# ==============================================================================
def build_ice_warrior_glb():
    clear_scene()
    s = 1.07
    arm_obj = create_armature("IceWarriorRig", make_human_bone_defs(scale=s, shoulder_w=0.24, hip_x=0.108))
    mb_body = MonsterMeshBuilder("IceWarrior_Body")
    mb_ice = MonsterMeshBuilder("IceWarrior_CrystalArmor")
    mb_glow = MonsterMeshBuilder("IceWarrior_FrostCore")

    c_skin, c_ice, c_ice_hi, c_ice_d, c_cyan = "#A8CBE0", "#68B4E4", "#B8E8FF", "#386F9E", "#64F0FF"
    g = build_humanoid_body(
        mb_body, s=s, skin=c_skin, torso=c_ice_d, sleeves=c_skin, legs=c_ice_d,
        boots=c_ice_d, hands=c_skin, shoulder_w=0.24, hip_w=0.168, waist_w=0.148, chest_w=0.245,
        arm_r=1.14, leg_r=1.12, hip_x=0.108, belt_color=c_ice,
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz = g["z_head0"]
    # Jagged crystalline ice-shard crown/helm + glowing cyan eyes
    mb_ice.add_loft([
        {"c": (0, 0, hz + 0.14 * s), "rx": 0.112 * s, "ry": 0.122 * s, "n": 10, "w": hw},
        {"c": (0, 0, hz + 0.24 * s), "rx": 0.104 * s, "ry": 0.114 * s, "n": 10, "w": hw},
    ], color=c_ice, cap_bottom=True, cap_top=True, smooth=False)
    for k in range(5):
        ang = (k - 2) * 0.48
        mb_ice.add_wedge((math.sin(ang) * 0.095 * s, -math.cos(ang) * 0.095 * s, hz + 0.29 * s), (0.036 * s, 0.036 * s, 0.13 * s), taper_top=(0.1, 0.1), color=c_ice_hi, weights=hw, rot_euler=(math.radians(-12), -ang * 0.4, 0), smooth=False)
    for sx in (-1.0, 1.0):
        mb_glow.add_lobe((sx * 0.038 * s, -0.098 * s, hz + 0.125 * s), (0.018 * s, 0.014 * s, 0.016 * s), c_cyan, hw, subdiv=1, smooth=True, ao_strength=0.05)
    # Faceted crystalline breastplate, glowing arctic chest gem & spiked frost pauldrons
    mb_ice.add_loft([
        {"c": (0, 0, 0.96 * s), "rx": 0.185 * s, "ry": 0.122 * s, "n": 10, "w": {"Pelvis": 0.5, "Spine": 0.5}},
        {"c": (0, -0.008 * s, 1.24 * s), "rx": 0.235 * s, "ry": 0.145 * s, "n": 10, "w": cw, "keel_front": 0.036 * s},
        {"c": (0, -0.008 * s, 1.42 * s), "rx": 0.265 * s, "ry": 0.152 * s, "n": 10, "w": cw, "keel_front": 0.038 * s},
    ], color=c_ice, ring_colors=[c_ice_d, c_ice_hi], cap_bottom=True, cap_top=True, smooth=False)
    mb_glow.add_lobe((0.0, -0.175 * s, 1.30 * s), (0.048 * s, 0.030 * s, 0.072 * s), c_cyan, cw, subdiv=1, smooth=False, ao_strength=0.05)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua = f"UpperArm_{side}"
        mb_ice.add_wedge((sx * 0.268 * s, 0.0, 1.44 * s), (0.14 * s, 0.16 * s, 0.11 * s), taper_top=(0.45, 0.55), color=c_ice_hi, weights={"Chest": 0.55, ua: 0.45}, rot_euler=(0, sx * math.radians(26), 0), smooth=False)
        mb_ice.add_wedge((sx * 0.31 * s, 0.0, 1.54 * s), (0.045 * s, 0.045 * s, 0.14 * s), taper_top=(0.1, 0.1), color=c_ice_hi, weights={"Chest": 0.55, ua: 0.45}, rot_euler=(0, sx * math.radians(-30), 0), smooth=False)
    add_vertical_cape_geom(mb_body, origin=(0, 0.12 * s, 1.42 * s), s=s, color="#DCEFF8", trim_color=c_ice, weights={"Cape_Back": 1.0}, length=0.98)
    # Broad crystalline frost claymore in Weapon_R
    def build_ice_sword(m):
        m.add_diamond_blade([(0, 0, 0.14 * s, 0.095 * s, 0.028 * s), (0, 0, 0.58 * s, 0.088 * s, 0.024 * s), (0, 0, 1.04 * s, 0.044 * s, 0.014 * s)], c_ice_hi, c_ice)
        m.add_wedge((0, 0, 0.12 * s), (0.052 * s, 0.28 * s, 0.036 * s), taper_top=(0.8, 0.8), color=c_ice_d, smooth=False)
    add_socket_attachment_to_mb(mb_ice, arm_obj, "Weapon_R", build_ice_sword)

    mb_body.finalize(make_hdos_material("HDOS_IceWarrior_Body", pbr="matte"), arm_obj)
    mb_ice.finalize(make_hdos_material("HDOS_IceWarrior_Armor", pbr="metal"), arm_obj)
    mb_glow.finalize(make_hdos_material("HDOS_IceWarrior_Glow", pbr="emissive"), arm_obj)
    author_humanoid_4_clips(arm_obj, scale=s, attack_style="slash")

    out = NPC_OUT_DIR / "ice_warrior.glb"
    export_glb(out)
    return out


# ==============================================================================
# 25. OGRESS (2.32m Corsair Cove Dungeon Stout Matriarch Warrior / Shaman!)
# ==============================================================================
def build_ogress_glb():
    clear_scene()
    s = 1.30
    arm_obj = create_armature("OgressRig", make_human_bone_defs(scale=s, shoulder_w=0.265, hip_x=0.135, hunch_y=-0.035))
    mb = MonsterMeshBuilder("Ogress_Body")
    mb_metal = MonsterMeshBuilder("Ogress_Metal")

    c_skin, c_skin_d, c_hair, c_hide, c_bone, c_stone, c_iron = "#7D8C72", "#5A6850", "#2A2420", "#583A22", "#E6DFC8", "#74767C", "#565E68"
    g = build_humanoid_body(
        mb, s=s, skin=c_skin, torso=c_skin, sleeves=c_skin, legs=c_skin_d,
        boots=c_hide, hands=c_skin_d, shoulder_w=0.265, hip_w=0.22, waist_w=0.215, chest_w=0.28,
        arm_r=1.34, leg_r=1.30, hip_x=0.135, hunch_y=-0.035, bare_chest=True, belt_color=c_hide,
    )
    hw, cw, sw_w = {"Head": 1.0}, {"Chest": 1.0}, {"Spine": 1.0}
    hz = g["z_head0"]
    hy = -0.035 * s
    # Heavy rounded ogress belly + patched hide chest wrap & skirt
    mb.add_lobe((0.0, hy - 0.08 * s, 1.06 * s), (0.24 * s, 0.19 * s, 0.18 * s), c_skin, sw_w, subdiv=2, smooth=True)
    mb.add_loft([
        {"c": (0, hy, 1.18 * s), "rx": 0.265 * s, "ry": 0.165 * s, "n": 12, "w": cw},
        {"c": (0, hy, 1.34 * s), "rx": 0.275 * s, "ry": 0.168 * s, "n": 12, "w": cw},
    ], color=c_hide, cap_bottom=True, cap_top=True, smooth=True)
    mb.add_loft([
        {"c": (0, 0.0, 0.56 * s), "rx": 0.285 * s, "ry": 0.205 * s, "n": 12, "w": {"Pelvis": 0.45, "Thigh_L": 0.275, "Thigh_R": 0.275}},
        {"c": (0, 0.0, 0.94 * s), "rx": 0.240 * s, "ry": 0.175 * s, "n": 12, "w": {"Pelvis": 1.0}},
    ], color=c_hide, cap_bottom=True, cap_top=True, smooth=True)
    # Braided dark twin pigtails, tusked jaw & tribal bone necklace + skull shoulder guard!
    mb.add_lobe((0.0, hy + 0.01 * s, hz + 0.18 * s), (0.115 * s, 0.125 * s, 0.085 * s), c_hair, hw, subdiv=2, smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_limb([
            ((sx * 0.11 * s, hy + 0.03 * s, hz + 0.16 * s), 0.036 * s, 0.036 * s, hw),
            ((sx * 0.16 * s, hy + 0.04 * s, hz - 0.02 * s), 0.030 * s, 0.030 * s, hw),
            ((sx * 0.18 * s, hy + 0.02 * s, hz - 0.16 * s), 0.018 * s, 0.018 * s, hw),
        ], color=c_hair, n_sides=8, smooth=True)
        mb.add_wedge((sx * 0.048 * s, hy - 0.125 * s, hz + 0.068 * s), (0.024 * s, 0.024 * s, 0.054 * s), taper_top=(0.15, 0.15), color=c_bone, weights=hw, smooth=False)
    for k in range(5):
        ang = (k - 2) * 0.38
        mb.add_lobe((math.sin(ang) * 0.14 * s, hy - math.cos(ang) * 0.16 * s, 1.38 * s), (0.024 * s, 0.022 * s, 0.036 * s), c_bone, cw, subdiv=1, smooth=False)
    mb.add_lobe((0.285 * s, hy, 1.44 * s), (0.105 * s, 0.115 * s, 0.095 * s), c_bone, {"Chest": 0.6, "UpperArm_L": 0.4}, subdiv=2, smooth=True)
    # Colossal iron-banded boulder warclub in Weapon_R
    def build_ogress_club(m):
        m.add_loft([{"c": (0, 0, -0.26 * s), "rx": 0.028 * s, "ry": 0.028 * s, "n": 10}, {"c": (0, 0, 0.62 * s), "rx": 0.044 * s, "ry": 0.044 * s, "n": 10}], color="#52361C", cap_bottom=True, cap_top=True, smooth=True)
        m.add_lobe((0, 0, 0.78 * s), (0.145 * s, 0.145 * s, 0.210 * s), c_stone, subdiv=2, jitter=0.14, seed=97, smooth=False)
    def build_ogress_band(m):
        m.add_loft([{"c": (0, 0, 0.72 * s), "rx": 0.148 * s, "ry": 0.148 * s, "n": 10}, {"c": (0, 0, 0.80 * s), "rx": 0.148 * s, "ry": 0.148 * s, "n": 10}], color=c_iron, cap_bottom=False, cap_top=False, smooth=False)
    add_socket_attachment_to_mb(mb, arm_obj, "Weapon_R", build_ogress_club)
    add_socket_attachment_to_mb(mb_metal, arm_obj, "Weapon_R", build_ogress_band)

    mb.finalize(make_hdos_material("HDOS_Ogress_Body", pbr="matte"), arm_obj)
    mb_metal.finalize(make_hdos_material("HDOS_Ogress_Metal", pbr="metal"), arm_obj)
    author_humanoid_4_clips(arm_obj, scale=s, attack_style="crush", heavy=True, hunch_pitch=10.0)

    out = NPC_OUT_DIR / "ogress.glb"
    export_glb(out)
    return out


# ==============================================================================
# 26. KING BLACK DRAGON (EPIC 3-Headed Black Dragon Boss — ~3.2m H x 4.0m Wing!)
# ==============================================================================
def build_king_black_dragon_glb():
    clear_scene()
    s = 1.18
    bones = [
        ("Root",         (0.0,  0.00, 0.00),     (0.0,  0.00, 0.16 * s), None,       None),
        ("Pelvis",       (0.0,  0.22 * s, 0.86 * s), (0.0, -0.04 * s, 0.90 * s), "Root",     None),
        ("Spine",        (0.0, -0.04 * s, 0.90 * s), (0.0, -0.34 * s, 1.00 * s), "Pelvis",   None),
        ("Chest",        (0.0, -0.34 * s, 1.00 * s), (0.0, -0.60 * s, 1.12 * s), "Spine",    None),
        # THREE INDEPENDENTLY ARTICULATED S-CURVING DRAGON NECKS, HEADS & JAWS!
        ("Neck_C1",      ( 0.00,     -0.58 * s, 1.12 * s), ( 0.00,     -0.80 * s, 1.54 * s), "Chest",   None),
        ("Head_C",       ( 0.00,     -0.80 * s, 1.54 * s), ( 0.00,     -1.36 * s, 1.72 * s), "Neck_C1", None),
        ("Jaw_C",        ( 0.00,     -0.96 * s, 1.62 * s), ( 0.00,     -1.34 * s, 1.56 * s), "Head_C",  None),
        ("Neck_L1",      ( 0.24 * s, -0.54 * s, 1.10 * s), ( 0.56 * s, -0.78 * s, 1.44 * s), "Chest",   None),
        ("Head_L",       ( 0.56 * s, -0.78 * s, 1.44 * s), ( 0.72 * s, -1.28 * s, 1.54 * s), "Neck_L1", None),
        ("Jaw_L",        ( 0.62 * s, -0.92 * s, 1.44 * s), ( 0.72 * s, -1.26 * s, 1.38 * s), "Head_L",  None),
        ("Neck_R1",      (-0.24 * s, -0.54 * s, 1.10 * s), (-0.56 * s, -0.78 * s, 1.44 * s), "Chest",   None),
        ("Head_R",       (-0.56 * s, -0.78 * s, 1.44 * s), (-0.72 * s, -1.28 * s, 1.54 * s), "Neck_R1", None),
        ("Jaw_R",        (-0.62 * s, -0.92 * s, 1.44 * s), (-0.72 * s, -1.26 * s, 1.38 * s), "Head_R",  None),
        # Sweeping Tail
        ("Tail_1",       (0.0, 0.34 * s, 0.84 * s), (0.0, 0.76 * s, 0.70 * s), "Pelvis", None),
        ("Tail_2",       (0.0, 0.76 * s, 0.70 * s), (0.0, 1.18 * s, 0.56 * s), "Tail_1", None),
        ("Tail_3",       (0.0, 1.18 * s, 0.56 * s), (0.0, 1.68 * s, 0.60 * s), "Tail_2", None),
        # Colossal Crimson-Membraned Bat Wings
        ("Wing_L_Upper", ( 0.26 * s, -0.34 * s, 1.16 * s), ( 0.80 * s, -0.18 * s, 1.72 * s), "Chest",        None),
        ("Wing_L_Mid",   ( 0.80 * s, -0.18 * s, 1.72 * s), ( 1.38 * s, -0.02 * s, 2.08 * s), "Wing_L_Upper", None),
        ("Wing_L_Tip",   ( 1.38 * s, -0.02 * s, 2.08 * s), ( 1.82 * s,  0.24 * s, 1.66 * s), "Wing_L_Mid",   None),
        ("Wing_R_Upper", (-0.26 * s, -0.34 * s, 1.16 * s), (-0.80 * s, -0.18 * s, 1.72 * s), "Chest",        None),
        ("Wing_R_Mid",   (-0.80 * s, -0.18 * s, 1.72 * s), (-1.38 * s, -0.02 * s, 2.08 * s), "Wing_R_Upper", None),
        ("Wing_R_Tip",   (-1.38 * s, -0.02 * s, 2.08 * s), (-1.82 * s,  0.24 * s, 1.66 * s), "Wing_R_Mid",   None),
        # 4 Heavy Clawed Dragon Legs
        ("Leg_FL",       ( 0.30 * s, -0.44 * s, 0.88 * s), ( 0.38 * s, -0.46 * s, 0.08 * s), "Chest",  None),
        ("Leg_FR",       (-0.30 * s, -0.44 * s, 0.88 * s), (-0.38 * s, -0.46 * s, 0.08 * s), "Chest",  None),
        ("Leg_BL",       ( 0.28 * s,  0.30 * s, 0.84 * s), ( 0.36 * s,  0.34 * s, 0.08 * s), "Pelvis", None),
        ("Leg_BR",       (-0.28 * s,  0.30 * s, 0.84 * s), (-0.36 * s,  0.34 * s, 0.08 * s), "Pelvis", None),
    ]
    arm_obj = create_armature("KBDRig", bones)
    mb_scale = MonsterMeshBuilder("KBD_ObsidianScales")
    mb_wing = MonsterMeshBuilder("KBD_HornsWings")
    mb_eyes = MonsterMeshBuilder("KBD_TriEyes")

    c_obs, c_obs_hi, c_obs_d = "#1E2128", "#323742", "#111318"
    c_belly, c_wing_in, c_wing_out = "#5E2620", "#76181E", "#3E0C10"
    c_horn, c_horn_d, c_claw = "#E6DAC0", "#7A6A4C", "#181616"

    # Massive obsidian torso & plated crimson-bronze underbelly
    mb_scale.add_limb([
        ((0.0,  0.46 * s, 0.82 * s), 0.24 * s, 0.22 * s, {"Pelvis": 0.6, "Tail_1": 0.4}),
        ((0.0,  0.24 * s, 0.88 * s), 0.35 * s, 0.30 * s, {"Pelvis": 1.0}),
        ((0.0, -0.04 * s, 0.92 * s), 0.34 * s, 0.29 * s, {"Spine": 1.0}),
        ((0.0, -0.34 * s, 1.04 * s), 0.44 * s, 0.38 * s, {"Chest": 1.0}),
        ((0.0, -0.58 * s, 1.12 * s), 0.38 * s, 0.32 * s, {"Chest": 1.0}),
    ], color=c_obs, n_sides=12, smooth=True, color_fn=lambda fc, ri, i, n: c_belly if (fc.z < 0.76 * s and abs(fc.x) < 0.28 * s) else (c_obs_hi if (ri + i) % 3 == 0 else c_obs))

    # Helper sculpting each of the THREE distinct horned KBD dragon heads!
    def add_kbd_head(neck_b, head_b, jaw_b, p0, p_mid, p_head, yaw_rad, h_scale, eye_hex):
        nw, hw, jw = {neck_b: 1.0}, {head_b: 1.0}, {jaw_b: 1.0}
        mb_scale.add_limb([
            (p0,    0.17 * s * h_scale, 0.17 * s * h_scale, {"Chest": 0.4, neck_b: 0.6}),
            (p_mid, 0.145 * s * h_scale, 0.15 * s * h_scale, nw),
            (p_head, 0.135 * s * h_scale, 0.14 * s * h_scale, {neck_b: 0.3, head_b: 0.7}),
        ], color=c_obs, n_sides=10, smooth=True)
        ca, sa = math.cos(yaw_rad), math.sin(yaw_rad)
        def hp(lx, ly, lz):
            return (p_head[0] + (lx * ca - ly * sa) * s * h_scale, p_head[1] + (lx * sa + ly * ca) * s * h_scale, p_head[2] + lz * s * h_scale)
        # Snout + cranium
        mb_scale.add_limb([
            (hp(0,  0.02, 0.04), 0.155 * s * h_scale, 0.145 * s * h_scale, hw),
            (hp(0, -0.18, 0.02), 0.130 * s * h_scale, 0.115 * s * h_scale, hw),
            (hp(0, -0.38, -0.02), 0.092 * s * h_scale, 0.076 * s * h_scale, hw),
            (hp(0, -0.52, -0.04), 0.058 * s * h_scale, 0.048 * s * h_scale, hw),
        ], color=c_obs_hi, n_sides=10, smooth=True)
        # Articulated fanged lower jaw
        mb_scale.add_limb([
            (hp(0, -0.06, -0.10), 0.105 * s * h_scale, 0.060 * s * h_scale, jw),
            (hp(0, -0.28, -0.13), 0.078 * s * h_scale, 0.048 * s * h_scale, jw),
            (hp(0, -0.46, -0.13), 0.048 * s * h_scale, 0.036 * s * h_scale, jw),
        ], color=c_belly, n_sides=8, smooth=True)
        for sx in (-1.0, 1.0):
            # Sweeping ivory horns + blazing element-colored eyes (gold center / emerald left / frost right!)
            mb_wing.add_limb([
                (hp(sx * 0.09, -0.02, 0.12), 0.046 * s * h_scale, 0.046 * s * h_scale, hw),
                (hp(sx * 0.21,  0.18, 0.28), 0.032 * s * h_scale, 0.032 * s * h_scale, hw),
                (hp(sx * 0.26,  0.38, 0.42), 0.010 * s * h_scale, 0.010 * s * h_scale, hw),
            ], color=c_horn, ring_colors=[c_horn, c_horn_d], n_sides=8, smooth=True)
            mb_eyes.add_lobe(hp(sx * 0.105, -0.16, 0.07), (0.030 * s * h_scale, 0.034 * s * h_scale, 0.024 * s * h_scale), eye_hex, hw, subdiv=1, smooth=True, ao_strength=0.05)
            mb_wing.add_wedge(hp(sx * 0.064, -0.34, -0.08), (0.018 * s * h_scale, 0.018 * s * h_scale, 0.055 * s * h_scale), taper_top=(0.15, 0.15), color=c_horn, weights=hw, rot_euler=(math.radians(180), 0, 0), smooth=False)

    # Center Royal Crown Head (larger, blazing molten-gold eyes) + Left (venom-green) & Right (frost-cyan) heads!
    add_kbd_head("Neck_C1", "Head_C", "Jaw_C", ( 0.00,     -0.58 * s, 1.14 * s), ( 0.00,     -0.74 * s, 1.48 * s), ( 0.00,     -0.90 * s, 1.76 * s),  0.00, 1.06, "#FFAA14")
    add_kbd_head("Neck_L1", "Head_L", "Jaw_L", ( 0.24 * s, -0.52 * s, 1.10 * s), ( 0.46 * s, -0.68 * s, 1.36 * s), ( 0.62 * s, -0.84 * s, 1.54 * s),  0.36, 0.92, "#46FF38")
    add_kbd_head("Neck_R1", "Head_R", "Jaw_R", (-0.24 * s, -0.52 * s, 1.10 * s), (-0.46 * s, -0.68 * s, 1.36 * s), (-0.62 * s, -0.84 * s, 1.54 * s), -0.36, 0.92, "#4CEEFF")

    # Long barbed obsidian tail + dorsal ivory spines
    mb_scale.add_limb([
        ((0.0, 0.34 * s, 0.84 * s), 0.22 * s, 0.20 * s, {"Pelvis": 0.35, "Tail_1": 0.65}),
        ((0.0, 0.78 * s, 0.70 * s), 0.15 * s, 0.14 * s, {"Tail_1": 0.5, "Tail_2": 0.5}),
        ((0.0, 1.24 * s, 0.56 * s), 0.10 * s, 0.095 * s, {"Tail_2": 0.5, "Tail_3": 0.5}),
        ((0.0, 1.72 * s, 0.62 * s), 0.032 * s, 0.032 * s, {"Tail_3": 1.0}),
    ], color=c_obs, n_sides=10, smooth=True)
    mb_wing.add_wedge((0.0, 1.78 * s, 0.65 * s), (0.28 * s, 0.36 * s, 0.055 * s), taper_top=(0.15, 0.15), color=c_obs_hi, weights={"Tail_3": 1.0}, rot_euler=(math.radians(34), 0, 0), smooth=False)
    for py, pz, bname in ((-0.36, 1.38, "Chest"), (-0.06, 1.26, "Spine"), (0.22, 1.20, "Pelvis"), (0.58, 0.98, "Tail_1"), (0.98, 0.80, "Tail_2"), (1.42, 0.68, "Tail_3")):
        mb_wing.add_wedge((0.0, py * s, pz * s), (0.056 * s, 0.12 * s, 0.26 * s), taper_top=(0.12, 0.12), color=c_horn, weights={bname: 1.0}, rot_euler=(math.radians(66), 0, 0), smooth=False)

    # Colossal Crimson-Membraned Bat Wings (~4.0m span!)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        wu, wm, wt = f"Wing_{side}_Upper", f"Wing_{side}_Mid", f"Wing_{side}_Tip"
        p_sh = (sx * 0.26 * s, -0.34 * s, 1.18 * s)
        p_elb = (sx * 0.80 * s, -0.18 * s, 1.74 * s)
        p_wri = (sx * 1.38 * s, -0.02 * s, 2.08 * s)
        p_tip = (sx * 1.82 * s,  0.24 * s, 1.66 * s)
        p_f1 = (sx * 1.62 * s, 0.36 * s, 1.10 * s)
        p_f2 = (sx * 1.16 * s, 0.34 * s, 0.96 * s)
        p_f3 = (sx * 0.68 * s, 0.24 * s, 0.94 * s)
        p_body = (sx * 0.28 * s, 0.08 * s, 1.00 * s)
        mb_scale.add_limb([
            (p_sh,  0.078 * s, 0.074 * s, {"Chest": 0.35, wu: 0.65}),
            (p_elb, 0.060 * s, 0.058 * s, {wu: 0.5, wm: 0.5}),
            (p_wri, 0.048 * s, 0.046 * s, {wm: 0.5, wt: 0.5}),
            (p_tip, 0.020 * s, 0.020 * s, {wt: 1.0}),
        ], color=c_obs_d, n_sides=10, smooth=True)
        for pts_w in (
            [(p_sh, {"Chest": 0.4, wu: 0.6}), (p_elb, {wu: 0.5, wm: 0.5}), (p_f3, {wu: 0.7, wm: 0.3}), (p_body, {"Chest": 0.6, wu: 0.4})],
            [(p_elb, {wu: 0.5, wm: 0.5}), (p_wri, {wm: 0.5, wt: 0.5}), (p_f2, {wm: 0.8, wu: 0.2}), (p_f3, {wu: 0.7, wm: 0.3})],
            [(p_wri, {wm: 0.5, wt: 0.5}), (p_f1, {wt: 0.7, wm: 0.3}), (p_f2, {wm: 0.8, wu: 0.2})],
            [(p_wri, {wm: 0.5, wt: 0.5}), (p_tip, {wt: 1.0}), (p_f1, {wt: 0.7, wm: 0.3})],
        ):
            mb_wing.add_thick_sheet(pts_w, thickness=0.028 * s, normal_hint=(0, -0.7, -0.7), color_front=c_wing_in, color_back=c_wing_out, smooth=True)

    # 4 Massive Clawed Dragon Legs flush at Z=0.0
    for tag, sx, p_r, p_k, p_a, pb in (
        ("FL",  1, ( 0.24 * s, -0.42 * s, 0.90 * s), ( 0.38 * s, -0.38 * s, 0.46 * s), ( 0.38 * s, -0.48 * s, 0.10 * s), "Chest"),
        ("FR", -1, (-0.24 * s, -0.42 * s, 0.90 * s), (-0.38 * s, -0.38 * s, 0.46 * s), (-0.38 * s, -0.48 * s, 0.10 * s), "Chest"),
        ("BL",  1, ( 0.22 * s,  0.28 * s, 0.86 * s), ( 0.38 * s,  0.44 * s, 0.46 * s), ( 0.36 * s,  0.32 * s, 0.10 * s), "Pelvis"),
        ("BR", -1, (-0.22 * s,  0.28 * s, 0.86 * s), (-0.38 * s,  0.44 * s, 0.46 * s), (-0.36 * s,  0.32 * s, 0.10 * s), "Pelvis"),
    ):
        lw = f"Leg_{tag}"
        mb_scale.add_limb([
            (p_r, 0.18 * s, 0.20 * s, {pb: 0.55, lw: 0.45}),
            (p_k, 0.118 * s, 0.125 * s, {lw: 1.0}),
            (p_a, 0.092 * s, 0.096 * s, {lw: 1.0}),
        ], color=c_obs, n_sides=10, smooth=True)
        mb_scale.add_lobe((p_a[0], p_a[1] - 0.04 * s, 0.072 * s), (0.125 * s, 0.145 * s, 0.068 * s), c_obs_d, {lw: 1.0}, subdiv=2, smooth=True)
        for ang in (-28, 0, 28):
            rad = math.radians(ang)
            cx0, cy0 = p_a[0] + math.sin(rad) * 0.11 * s, p_a[1] - 0.04 * s - math.cos(rad) * 0.12 * s
            cx1, cy1 = p_a[0] + math.sin(rad) * 0.25 * s, p_a[1] - 0.04 * s - math.cos(rad) * 0.27 * s
            mb_wing.add_limb([
                ((cx0, cy0, 0.062 * s), 0.026 * s, 0.024 * s, {lw: 1.0}),
                ((cx1, cy1, 0.024 * s), 0.008 * s, 0.008 * s, {lw: 1.0}),
            ], color=c_horn_d, n_sides=6, smooth=False)

    mb_scale.finalize(make_hdos_material("HDOS_KBD_Scales", pbr="scales"), arm_obj)
    mb_wing.finalize(make_hdos_material("HDOS_KBD_WingsHorns", pbr="matte"), arm_obj)
    mb_eyes.finalize(make_hdos_material("HDOS_KBD_Eyes", pbr="emissive", emissive_hex="#FF7810", emissive_strength=1.15), arm_obj)

    i0 = {"Neck_C1": (4, 0, 6), "Head_C": (4, 0, 6), "Neck_L1": (-6, 0, 14), "Head_L": (6, 0, 10), "Neck_R1": (6, 0, -10), "Head_R": (-4, 0, -14), "Wing_L_Upper": (0, -8, -8), "Wing_R_Upper": (0, 8, 8), "Tail_1": (0, 0, 14), "Tail_2": (0, 0, -16)}
    i1 = {"Neck_C1": (-6, 0, -6), "Head_C": (-2, 0, -8), "Neck_L1": (8, 0, -8), "Head_L": (-4, 0, -6), "Neck_R1": (-8, 0, 12), "Head_R": (6, 0, 10), "Wing_L_Upper": (0, 14, 12), "Wing_R_Upper": (0, -14, -12), "Tail_1": (0, 0, -14), "Tail_2": (0, 0, 16)}
    author_action(arm_obj, "idle", 72, [(0, i0, {"Pelvis": (0, 0, -0.02)}), (36, i1, {"Pelvis": (0, 0, 0.05)}), (72, i0, {"Pelvis": (0, 0, -0.02)})])
    wa = {"Pelvis": (2, 4, 6), "Leg_FL": quad_leg(24), "Leg_BR": quad_leg(22), "Leg_FR": quad_leg(-20), "Leg_BL": quad_leg(-18), "Wing_L_Upper": (8, -12, -14), "Wing_R_Upper": (8, 12, 14), "Tail_1": (0, 0, -16)}
    wb = {"Pelvis": (2, -4, -6), "Leg_FR": quad_leg(24), "Leg_BL": quad_leg(22), "Leg_FL": quad_leg(-20), "Leg_BR": quad_leg(-18), "Wing_L_Upper": (4, -6, -10), "Wing_R_Upper": (4, 6, 10), "Tail_1": (0, 0, 16)}
    author_action(arm_obj, "walk", 42, [(0, wa, {"Pelvis": (0, 0, -0.03)}), (21, wb, {"Pelvis": (0, 0, -0.03)}), (42, wa, {"Pelvis": (0, 0, -0.03)})])
    a_in = {"Spine": (-12, 0, 0), "Chest": (-14, 0, 0), "Neck_C1": (-24, 0, 0), "Jaw_C": (20, 0, 0), "Neck_L1": (-20, 0, 18), "Jaw_L": (20, 0, 0), "Neck_R1": (-20, 0, -18), "Jaw_R": (20, 0, 0), "Wing_L_Upper": (-10, 28, 22), "Wing_R_Upper": (-10, -28, -22)}
    a_roar = {"Spine": (10, 0, 0), "Chest": (14, 0, 0), "Neck_C1": (26, 0, 0), "Jaw_C": (48, 0, 0), "Neck_L1": (22, 0, -10), "Jaw_L": (46, 0, 0), "Neck_R1": (22, 0, 10), "Jaw_R": (46, 0, 0), "Wing_L_Upper": (16, -24, -22), "Wing_R_Upper": (16, 24, 22)}
    author_action(arm_obj, "attack", 36, [(0, i0, {"Pelvis": (0, 0, 0)}), (10, a_in, {"Pelvis": (0, 0.16, 0.14)}), (16, a_roar, {"Pelvis": (0, -0.24, -0.06)}), (24, a_roar, {"Pelvis": (0, -0.18, -0.04)}), (36, i0, {"Pelvis": (0, 0, 0)})])
    d_flat = {"Root": (0, 86, 0), "Neck_C1": (22, 0, 16), "Neck_L1": (18, 0, 28), "Neck_R1": (26, 0, -22), "Wing_L_Upper": (12, -36, -24), "Wing_R_Upper": (12, 36, 24)}
    author_action(arm_obj, "death", 54, [(0, i0, {"Root": (0, 0, 0)}), (16, a_in, {"Root": (0, 0, 0.08)}), (34, d_flat, {"Root": (0.45 * s, 0, 0.24 * s)}), (54, d_flat, {"Root": (0.45 * s, 0, 0.24 * s)})])

    out = NPC_OUT_DIR / "king_black_dragon.glb"
    export_glb(out)
    return out


# ==============================================================================
# 27. BLUE DRAGON (2.70m Taverley Dungeon Sapphire-Scaled Winged Dragon!)
# ==============================================================================
def build_blue_dragon_glb():
    clear_scene()
    s = 1.0
    bones = [
        ("Root",         (0.0,  0.00, 0.00), (0.0,  0.00, 0.16), None,       None),
        ("Pelvis",       (0.0,  0.22, 0.86), (0.0, -0.04, 0.90), "Root",     None),
        ("Spine",        (0.0, -0.04, 0.90), (0.0, -0.34, 1.00), "Pelvis",   None),
        ("Chest",        (0.0, -0.34, 1.00), (0.0, -0.58, 1.10), "Spine",    None),
        ("Neck_1",       (0.0, -0.58, 1.10), (0.0, -0.82, 1.48), "Chest",    None),
        ("Head",         (0.0, -0.82, 1.48), (0.0, -1.36, 1.66), "Neck_1",   None),
        ("Jaw",          (0.0, -0.96, 1.56), (0.0, -1.34, 1.50), "Head",     None),
        ("Tail_1",       (0.0,  0.34, 0.84), (0.0,  0.76, 0.70), "Pelvis",   None),
        ("Tail_2",       (0.0,  0.76, 0.70), (0.0,  1.20, 0.56), "Tail_1",   None),
        ("Tail_3",       (0.0,  1.20, 0.56), (0.0,  1.66, 0.60), "Tail_2",   None),
        ("Wing_L_Upper", ( 0.24, -0.34, 1.16), ( 0.76, -0.18, 1.68), "Chest",        None),
        ("Wing_L_Mid",   ( 0.76, -0.18, 1.68), ( 1.30, -0.02, 2.02), "Wing_L_Upper", None),
        ("Wing_L_Tip",   ( 1.30, -0.02, 2.02), ( 1.72,  0.24, 1.62), "Wing_L_Mid",   None),
        ("Wing_R_Upper", (-0.24, -0.34, 1.16), (-0.76, -0.18, 1.68), "Chest",        None),
        ("Wing_R_Mid",   (-0.76, -0.18, 1.68), (-1.30, -0.02, 2.02), "Wing_R_Upper", None),
        ("Wing_R_Tip",   (-1.30, -0.02, 2.02), (-1.72,  0.24, 1.62), "Wing_R_Mid",   None),
        ("Leg_FL",       ( 0.28, -0.44, 0.88), ( 0.36, -0.46, 0.08), "Chest",  None),
        ("Leg_FR",       (-0.28, -0.44, 0.88), (-0.36, -0.46, 0.08), "Chest",  None),
        ("Leg_BL",       ( 0.26,  0.30, 0.84), ( 0.34,  0.34, 0.08), "Pelvis", None),
        ("Leg_BR",       (-0.26,  0.30, 0.84), (-0.34,  0.34, 0.08), "Pelvis", None),
    ]
    arm_obj = create_armature("BlueDragonRig", bones)
    mb_scale = MonsterMeshBuilder("BlueDragon_Scales")
    mb_wing = MonsterMeshBuilder("BlueDragon_HornsWings")
    mb_eyes = MonsterMeshBuilder("BlueDragon_Eyes")

    c_blue, c_blue_hi, c_blue_d = "#1E56A8", "#3B82DE", "#12346C"
    c_belly, c_wing_in, c_wing_out = "#B4D8F2", "#4E92DF", "#1F4B8A"
    c_horn, c_horn_d, c_cyan = "#EEF2F6", "#8A98A8", "#64F4FF"

    mb_scale.add_limb([
        ((0.0,  0.44, 0.82), 0.22, 0.20, {"Pelvis": 0.6, "Tail_1": 0.4}),
        ((0.0,  0.24, 0.88), 0.32, 0.28, {"Pelvis": 1.0}),
        ((0.0, -0.04, 0.90), 0.30, 0.26, {"Spine": 1.0}),
        ((0.0, -0.34, 1.00), 0.37, 0.34, {"Chest": 1.0}),
        ((0.0, -0.58, 1.10), 0.30, 0.28, {"Chest": 0.7, "Neck_1": 0.3}),
    ], color=c_blue, n_sides=12, smooth=True, color_fn=lambda fc, ri, i, n: c_belly if (fc.z < 0.72 and abs(fc.x) < 0.24) else (c_blue_hi if (ri + i) % 3 == 0 else c_blue))
    mb_scale.add_limb([
        ((0.0, -0.56, 1.10), 0.21, 0.21, {"Chest": 0.35, "Neck_1": 0.65}),
        ((0.0, -0.74, 1.38), 0.165, 0.175, {"Neck_1": 0.75, "Head": 0.25}),
        ((0.0, -0.90, 1.66), 0.145, 0.155, {"Neck_1": 0.25, "Head": 0.75}),
    ], color=c_blue, n_sides=10, smooth=True)
    hw, jw = {"Head": 1.0}, {"Jaw": 1.0}
    mb_scale.add_limb([((0.0, -0.88, 1.70), 0.16, 0.15, hw), ((0.0, -1.10, 1.68), 0.135, 0.12, hw), ((0.0, -1.36, 1.61), 0.072, 0.060, hw)], color=c_blue_hi, n_sides=10, smooth=True)
    mb_scale.add_limb([((0.0, -0.96, 1.56), 0.11, 0.065, jw), ((0.0, -1.20, 1.52), 0.082, 0.050, jw), ((0.0, -1.34, 1.51), 0.052, 0.038, jw)], color=c_belly, n_sides=8, smooth=True)
    for sx in (-1.0, 1.0):
        mb_wing.add_limb([((sx * 0.10, -0.92, 1.78), 0.050, 0.050, hw), ((sx * 0.21, -0.70, 1.96), 0.036, 0.036, hw), ((sx * 0.27, -0.44, 2.14), 0.010, 0.010, hw)], color=c_horn, ring_colors=[c_horn, c_horn_d], n_sides=8, smooth=True)
        mb_eyes.add_lobe((sx * 0.11, -1.06, 1.72), (0.030, 0.034, 0.024), c_cyan, hw, subdiv=1, smooth=True, ao_strength=0.05)
        mb_wing.add_wedge((sx * 0.068, -1.24, 1.56), (0.018, 0.018, 0.052), taper_top=(0.15, 0.15), color=c_horn, weights=hw, rot_euler=(math.radians(180), 0, 0), smooth=False)
    mb_scale.add_limb([
        ((0.0, 0.34, 0.84), 0.20, 0.18, {"Pelvis": 0.35, "Tail_1": 0.65}),
        ((0.0, 0.78, 0.70), 0.14, 0.13, {"Tail_1": 0.5, "Tail_2": 0.5}),
        ((0.0, 1.24, 0.56), 0.095, 0.090, {"Tail_2": 0.5, "Tail_3": 0.5}),
        ((0.0, 1.66, 0.60), 0.026, 0.026, {"Tail_3": 1.0}),
    ], color=c_blue, n_sides=10, smooth=True)
    mb_wing.add_wedge((0.0, 1.72, 0.63), (0.24, 0.32, 0.048), taper_top=(0.15, 0.15), color=c_blue_d, weights={"Tail_3": 1.0}, rot_euler=(math.radians(34), 0, 0), smooth=False)
    for py, pz, bn in ((-0.70, 1.54, "Neck_1"), (-0.36, 1.32, "Chest"), (-0.08, 1.22, "Spine"), (0.20, 1.18, "Pelvis"), (0.56, 0.96, "Tail_1"), (0.98, 0.78, "Tail_2")):
        mb_wing.add_wedge((0.0, py, pz), (0.048, 0.105, 0.22), taper_top=(0.12, 0.12), color=c_horn, weights={bn: 1.0}, rot_euler=(math.radians(66), 0, 0), smooth=False)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        wu, wm, wt = f"Wing_{side}_Upper", f"Wing_{side}_Mid", f"Wing_{side}_Tip"
        p_sh, p_elb, p_wri, p_tip = (sx * 0.24, -0.34, 1.16), (sx * 0.76, -0.18, 1.68), (sx * 1.30, -0.02, 2.02), (sx * 1.72, 0.24, 1.62)
        p_f1, p_f2, p_f3, p_body = (sx * 1.54, 0.34, 1.08), (sx * 1.10, 0.32, 0.94), (sx * 0.64, 0.22, 0.92), (sx * 0.26, 0.08, 0.98)
        mb_scale.add_limb([(p_sh, 0.070, 0.068, {"Chest": 0.35, wu: 0.65}), (p_elb, 0.056, 0.054, {wu: 0.5, wm: 0.5}), (p_wri, 0.044, 0.042, {wm: 0.5, wt: 0.5}), (p_tip, 0.018, 0.018, {wt: 1.0})], color=c_blue_d, n_sides=10, smooth=True)
        for pts_w in (
            [(p_sh, {"Chest": 0.4, wu: 0.6}), (p_elb, {wu: 0.5, wm: 0.5}), (p_f3, {wu: 0.7, wm: 0.3}), (p_body, {"Chest": 0.6, wu: 0.4})],
            [(p_elb, {wu: 0.5, wm: 0.5}), (p_wri, {wm: 0.5, wt: 0.5}), (p_f2, {wm: 0.8, wu: 0.2}), (p_f3, {wu: 0.7, wm: 0.3})],
            [(p_wri, {wm: 0.5, wt: 0.5}), (p_f1, {wt: 0.7, wm: 0.3}), (p_f2, {wm: 0.8, wu: 0.2})],
            [(p_wri, {wm: 0.5, wt: 0.5}), (p_tip, {wt: 1.0}), (p_f1, {wt: 0.7, wm: 0.3})],
        ):
            mb_wing.add_thick_sheet(pts_w, thickness=0.024, normal_hint=(0, -0.7, -0.7), color_front=c_wing_in, color_back=c_wing_out, smooth=True)
    for tag, sx, p_r, p_k, p_a, pb in (
        ("FL",  1, ( 0.22, -0.42, 0.90), ( 0.36, -0.38, 0.46), ( 0.36, -0.48, 0.10), "Chest"),
        ("FR", -1, (-0.22, -0.42, 0.90), (-0.36, -0.38, 0.46), (-0.36, -0.48, 0.10), "Chest"),
        ("BL",  1, ( 0.20,  0.28, 0.86), ( 0.36,  0.44, 0.46), ( 0.34,  0.32, 0.10), "Pelvis"),
        ("BR", -1, (-0.20,  0.28, 0.86), (-0.36,  0.44, 0.46), (-0.34,  0.32, 0.10), "Pelvis"),
    ):
        lw = f"Leg_{tag}"
        mb_scale.add_limb([(p_r, 0.17, 0.19, {pb: 0.55, lw: 0.45}), (p_k, 0.11, 0.115, {lw: 1.0}), (p_a, 0.084, 0.088, {lw: 1.0})], color=c_blue, n_sides=10, smooth=True)
        mb_scale.add_lobe((p_a[0], p_a[1] - 0.04, 0.072), (0.115, 0.135, 0.068), c_blue_d, {lw: 1.0}, subdiv=2, smooth=True)
        for ang in (-28, 0, 28):
            rad = math.radians(ang)
            cx0, cy0 = p_a[0] + math.sin(rad) * 0.10, p_a[1] - 0.04 - math.cos(rad) * 0.11
            cx1, cy1 = p_a[0] + math.sin(rad) * 0.23, p_a[1] - 0.04 - math.cos(rad) * 0.24
            mb_wing.add_limb([
                ((cx0, cy0, 0.058), 0.024, 0.022, {lw: 1.0}),
                ((cx1, cy1, 0.022), 0.007, 0.007, {lw: 1.0}),
            ], color=c_horn, n_sides=6, smooth=False)

    mb_scale.finalize(make_hdos_material("HDOS_BlueDragon_Scales", pbr="scales"), arm_obj)
    mb_wing.finalize(make_hdos_material("HDOS_BlueDragon_Wings", pbr="matte"), arm_obj)
    mb_eyes.finalize(make_hdos_material("HDOS_BlueDragon_Eyes", pbr="emissive", emissive_hex="#18B4EA", emissive_strength=1.10), arm_obj)

    i0 = {"Neck_1": (4, 0, 6), "Head": (4, 0, 6), "Wing_L_Upper": (0, -8, -8), "Wing_R_Upper": (0, 8, 8), "Tail_1": (0, 0, 14), "Tail_2": (0, 0, -16)}
    i1 = {"Neck_1": (-6, 0, -6), "Head": (-2, 0, -8), "Wing_L_Upper": (0, 14, 12), "Wing_R_Upper": (0, -14, -12), "Tail_1": (0, 0, -14), "Tail_2": (0, 0, 16)}
    author_action(arm_obj, "idle", 72, [(0, i0, {"Pelvis": (0, 0, -0.02)}), (36, i1, {"Pelvis": (0, 0, 0.04)}), (72, i0, {"Pelvis": (0, 0, -0.02)})])
    wa = {"Pelvis": (2, 4, 6), "Leg_FL": quad_leg(24), "Leg_BR": quad_leg(22), "Leg_FR": quad_leg(-20), "Leg_BL": quad_leg(-18), "Wing_L_Upper": (8, -12, -14), "Wing_R_Upper": (8, 12, 14), "Tail_1": (0, 0, -16)}
    wb = {"Pelvis": (2, -4, -6), "Leg_FR": quad_leg(24), "Leg_BL": quad_leg(22), "Leg_FL": quad_leg(-20), "Leg_BR": quad_leg(-18), "Wing_L_Upper": (4, -6, -10), "Wing_R_Upper": (4, 6, 10), "Tail_1": (0, 0, 16)}
    author_action(arm_obj, "walk", 42, [(0, wa, {"Pelvis": (0, 0, -0.03)}), (21, wb, {"Pelvis": (0, 0, -0.03)}), (42, wa, {"Pelvis": (0, 0, -0.03)})])
    a_in = {"Spine": (-12, 0, 0), "Chest": (-14, 0, 0), "Neck_1": (-24, 0, 0), "Jaw": (20, 0, 0), "Wing_L_Upper": (-10, 28, 22), "Wing_R_Upper": (-10, -28, -22)}
    a_bl = {"Spine": (10, 0, 0), "Chest": (14, 0, 0), "Neck_1": (26, 0, 0), "Jaw": (46, 0, 0), "Wing_L_Upper": (16, -24, -22), "Wing_R_Upper": (16, 24, 22)}
    author_action(arm_obj, "attack", 36, [(0, i0, {"Pelvis": (0, 0, 0)}), (10, a_in, {"Pelvis": (0, 0.14, 0.12)}), (16, a_bl, {"Pelvis": (0, -0.22, -0.06)}), (24, a_bl, {"Pelvis": (0, -0.16, -0.04)}), (36, i0, {"Pelvis": (0, 0, 0)})])
    d_flat = {"Root": (0, 86, 0), "Neck_1": (22, 0, 16), "Wing_L_Upper": (12, -36, -24), "Wing_R_Upper": (12, 36, 24)}
    author_action(arm_obj, "death", 54, [(0, i0, {"Root": (0, 0, 0)}), (16, a_in, {"Root": (0, 0, 0.08)}), (34, d_flat, {"Root": (0.42, 0, 0.22)}), (54, d_flat, {"Root": (0.42, 0, 0.22)})])

    out = NPC_OUT_DIR / "blue_dragon.glb"
    export_glb(out)
    return out


# ==============================================================================
# 28. GIANT MOLE (1.85m Falador Park Cavern Boss — Chunky Clawed Pink-Nosed Mole!)
# ==============================================================================
def build_giant_mole_glb():
    clear_scene()
    bones = [
        ("Root",     (0.0,  0.00, 0.00), (0.0,  0.00, 0.16), None,     None),
        ("Body",     (0.0,  0.14, 0.82), (0.0, -0.52, 0.84), "Root",   None),
        ("Head",     (0.0, -0.52, 0.84), (0.0, -1.04, 0.72), "Body",   None),
        ("Nose",     (0.0, -1.04, 0.72), (0.0, -1.36, 0.66), "Head",   None),
        ("Tail",     (0.0,  0.96, 0.56), (0.0,  1.28, 0.44), "Body",   None),
        ("Arm_L",    ( 0.56, -0.46, 0.62), ( 0.78, -0.68, 0.22), "Body",  None),
        ("Paw_L",    ( 0.78, -0.68, 0.22), ( 0.90, -0.94, 0.06), "Arm_L", None),
        ("Arm_R",    (-0.56, -0.46, 0.62), (-0.78, -0.68, 0.22), "Body",  None),
        ("Paw_R",    (-0.78, -0.68, 0.22), (-0.90, -0.94, 0.06), "Arm_R", None),
        ("Leg_BL",   ( 0.46,  0.54, 0.52), ( 0.56,  0.58, 0.06), "Body",  None),
        ("Leg_BR",   (-0.46,  0.54, 0.52), (-0.56,  0.58, 0.06), "Body",  None),
    ]
    arm_obj = create_armature("GiantMoleRig", bones)
    mb = MonsterMeshBuilder("GiantMole_Body")

    c_fur, c_fur_d, c_belly, c_pink, c_pink_d, c_claw = "#4D3B2E", "#33261E", "#6B5644", "#E8929A", "#C46E78", "#E6DCC2"
    bw, hw, nw = {"Body": 1.0}, {"Head": 1.0}, {"Nose": 1.0}
    # Massive plush domed velvety Giant Mole body!
    mb.add_limb([
        ((0.0,  1.06, 0.58), 0.34, 0.32, bw),
        ((0.0,  0.74, 0.76), 0.68, 0.60, bw),
        ((0.0,  0.22, 0.88), 0.78, 0.70, bw),
        ((0.0, -0.32, 0.86), 0.74, 0.66, {"Body": 0.75, "Head": 0.25}),
        ((0.0, -0.70, 0.78), 0.52, 0.46, {"Body": 0.2, "Head": 0.8}),
    ], color=c_fur, n_sides=14, smooth=True, color_fn=lambda fc, *_: c_belly if fc.z < 0.38 else (c_fur_d if fc.z > 1.24 else c_fur))
    # Tapered pointed furry head -> iconic bulbous rosy-pink mole snout & pink whiskers!
    mb.add_limb([
        ((0.0, -0.68, 0.78), 0.46, 0.40, hw),
        ((0.0, -0.98, 0.72), 0.26, 0.22, {"Head": 0.4, "Nose": 0.6}),
        ((0.0, -1.26, 0.67), 0.13, 0.11, nw),
        ((0.0, -1.40, 0.65), 0.075, 0.068, nw),
    ], color=c_fur_d, ring_colors=[c_fur_d, c_pink_d, c_pink], n_sides=12, smooth=True)
    # Star-nose fleshy pink lobes & tiny squinting dark beady eyes
    for k in range(6):
        ang = k * (math.pi / 3.0)
        mb.add_lobe((math.cos(ang) * 0.08, -1.42, 0.65 + math.sin(ang) * 0.07), (0.036, 0.048, 0.036), c_pink, nw, subdiv=1, smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_lobe((sx * 0.22, -0.94, 0.84), (0.026, 0.026, 0.026), "#121010", hw, subdiv=1, smooth=True, ao_strength=0.1)
    # Stubby pink mole tail
    mb.add_limb([((0.0, 0.96, 0.56), 0.065, 0.065, {"Body": 0.3, "Tail": 0.7}), ((0.0, 1.28, 0.44), 0.032, 0.032, {"Tail": 1.0})], color=c_pink_d, n_sides=8, smooth=True)
    # COLOSSAL SPLAYED PINK SHOVEL-PAWS w/ 5 huge curved ivory digging claws each!
    for side, sx in (("L", 1.0), ("R", -1.0)):
        aw, pw = {f"Arm_{side}": 1.0}, {f"Paw_{side}": 1.0}
        mb.add_limb([
            ((sx * 0.54, -0.44, 0.62), 0.24, 0.22, {"Body": 0.4, f"Arm_{side}": 0.6}),
            ((sx * 0.76, -0.66, 0.26), 0.20, 0.18, {f"Arm_{side}": 0.5, f"Paw_{side}": 0.5}),
        ], color=c_fur_d, n_sides=10, smooth=True)
        mb.add_lobe((sx * 0.86, -0.82, 0.14), (0.28, 0.24, 0.13), c_pink, pw, subdiv=2, smooth=True)
        for ci in range(5):
            off_x = sx * (0.64 + ci * 0.11)
            fan = sx * (ci - 2.0) * 0.025
            mb.add_limb([
                ((off_x,             -0.98, 0.145), 0.034, 0.032, pw),
                ((off_x + fan,       -1.18, 0.115), 0.026, 0.024, pw),
                ((off_x + fan * 1.6, -1.34, 0.032), 0.008, 0.008, pw),
            ], color=c_claw, n_sides=6, smooth=False)
        # Rear sturdy mole feet at Z=0.0
        lw = {f"Leg_B{side}": 1.0}
        mb.add_limb([((sx * 0.46, 0.54, 0.52), 0.20, 0.20, {"Body": 0.35, f"Leg_B{side}": 0.65}), ((sx * 0.54, 0.58, 0.12), 0.15, 0.16, lw)], color=c_fur_d, n_sides=10, smooth=True)
        mb.add_lobe((sx * 0.56, 0.52, 0.075), (0.17, 0.22, 0.075), c_pink_d, lw, subdiv=2, smooth=True)

    mb.finalize(make_hdos_material("HDOS_GiantMole", pbr="matte"), arm_obj)

    ia = {"Body": (0, 0, 0), "Nose": (4, 0, 6)}
    ib = {"Body": (3, 0, 4), "Head": (-8, 0, -10), "Nose": (-10, 0, -14), "Tail": (0, 0, 18)}
    author_action(arm_obj, "idle", 72, [(0, ia, {"Body": (0, 0, 0)}), (36, ib, {"Body": (0, 0, 0.03)}), (72, ia, {"Body": (0, 0, 0)})])
    wa = {"Body": (4, 6, -6), "Arm_L": quad_leg(34), "Arm_R": quad_leg(-24), "Leg_BR": quad_leg(24), "Leg_BL": quad_leg(-20)}
    wb = {"Body": (4, -6, 6), "Arm_R": quad_leg(34), "Arm_L": quad_leg(-24), "Leg_BL": quad_leg(24), "Leg_BR": quad_leg(-20)}
    author_action(arm_obj, "walk", 36, [(0, wa, {"Body": (0, 0, -0.02)}), (18, wb, {"Body": (0, 0, -0.02)}), (36, wa, {"Body": (0, 0, -0.02)})])
    aa = {"Body": (-26, 0, 0), "Head": (-14, 0, 0), "Arm_L": quad_leg(72, -16), "Arm_R": quad_leg(72, 16)}
    ab = {"Body": (16, 0, 0), "Head": (18, 0, 0), "Arm_L": quad_leg(-18, 8), "Arm_R": quad_leg(-18, -8)}
    author_action(arm_obj, "attack", 30, [(0, ia, {"Body": (0, 0, 0)}), (10, aa, {"Body": (0, 0.08, 0.18)}), (16, ab, {"Body": (0, -0.18, -0.06)}), (30, ia, {"Body": (0, 0, 0)})])
    dd = {"Root": (0, 174, 0), "Arm_L": (24, 30, 0), "Arm_R": (24, -30, 0)}
    author_action(arm_obj, "death", 45, [(0, ia, {"Root": (0, 0, 0)}), (26, dd, {"Root": (0, 0, 1.15)}), (45, dd, {"Root": (0, 0, 1.15)})])

    out = NPC_OUT_DIR / "giant_mole.glb"
    export_glb(out)
    return out


# ==============================================================================
# 29. CYCLOPS (2.55m Burthorpe Warriors' Guild Towering One-Eyed Giant!)
# ==============================================================================
def build_cyclops_glb():
    clear_scene()
    s = 1.42
    arm_obj = create_armature("CyclopsRig", make_human_bone_defs(scale=s, shoulder_w=0.265, hip_x=0.13, hunch_y=-0.03))
    mb = MonsterMeshBuilder("Cyclops_Body")
    mb_metal = MonsterMeshBuilder("Cyclops_Metal")

    c_skin, c_skin_d, c_hair, c_hide, c_iron = "#C89664", "#986B42", "#462C18", "#5A3B22", "#68707C"
    g = build_humanoid_body(
        mb, s=s, skin=c_skin, torso=c_skin, sleeves=c_skin, legs=c_skin_d,
        boots=c_hide, hands=c_skin_d, shoulder_w=0.265, hip_w=0.20, waist_w=0.19, chest_w=0.285,
        arm_r=1.34, leg_r=1.28, hip_x=0.13, hunch_y=-0.03, bare_chest=True, belt_color=c_hide,
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz = g["z_head0"]
    hy = -0.03 * s
    # Thick sloping trapezius & broad muscular giant shoulders joining chest smoothly into neck
    mb.add_loft([
        {"c": (0, hy * 0.6, 1.38 * s), "rx": 0.29 * s, "ry": 0.165 * s, "n": 12, "w": cw},
        {"c": (0, hy * 0.8, 1.47 * s), "rx": 0.22 * s, "ry": 0.135 * s, "n": 12, "w": {"Chest": 0.6, "Neck": 0.4}},
        {"c": (0, hy,       hz + 0.02 * s), "rx": 0.125 * s, "ry": 0.110 * s, "n": 12, "w": {"Neck": 0.7, "Head": 0.3}},
    ], color=c_skin, cap_bottom=True, cap_top=True, smooth=True)
    # Cover default two eyes w/ prominent cyclops brow ridge & ONE HUGE CENTRAL EXPRESSIVE EYE!
    mb.add_lobe((0.0, hy - 0.088 * s, hz + 0.132 * s), (0.098 * s, 0.034 * s, 0.056 * s), c_skin, hw, subdiv=2, smooth=True)
    mb.add_wedge((0.0, hy - 0.114 * s, hz + 0.172 * s), (0.165 * s, 0.058 * s, 0.038 * s), taper_top=(0.85, 0.7), color=c_skin_d, weights=hw, smooth=True)
    # Huge central white sclera + amber iris + black pupil!
    mb.add_lobe((0.0, hy - 0.116 * s, hz + 0.130 * s), (0.048 * s, 0.026 * s, 0.036 * s), "#F8F6EE", hw, subdiv=2, smooth=True, ao_strength=0.1)
    mb.add_lobe((0.0, hy - 0.136 * s, hz + 0.130 * s), (0.024 * s, 0.014 * s, 0.024 * s), "#C87822", hw, subdiv=1, smooth=True, ao_strength=0.05)
    mb.add_lobe((0.0, hy - 0.146 * s, hz + 0.130 * s), (0.012 * s, 0.010 * s, 0.012 * s), "#101012", hw, subdiv=1, smooth=True, ao_strength=0.02)
    # Shaggy cyclops beard & wild mane
    mb.add_lobe((0.0, hy - 0.056 * s, hz + 0.01 * s), (0.088 * s, 0.072 * s, 0.095 * s), c_hair, hw, subdiv=2, jitter=0.10, seed=101, smooth=True)
    mb.add_lobe((0.0, hy + 0.02 * s, hz + 0.22 * s), (0.11 * s, 0.12 * s, 0.08 * s), c_hair, hw, subdiv=2, jitter=0.10, seed=102, smooth=True)
    # Patched hide loincloth + diagonal studded chest strap
    mb.add_loft([
        {"c": (0, 0.0, 0.58 * s), "rx": 0.25 * s, "ry": 0.18 * s, "n": 12, "w": {"Pelvis": 0.45, "Thigh_L": 0.275, "Thigh_R": 0.275}},
        {"c": (0, 0.0, 0.94 * s), "rx": 0.21 * s, "ry": 0.15 * s, "n": 12, "w": {"Pelvis": 1.0}},
    ], color=c_hide, cap_bottom=True, cap_top=True, smooth=True)
    mb.add_limb([((-0.20 * s, hy - 0.14 * s, 1.42 * s), 0.038 * s, 0.020 * s, cw), ((0.0, hy - 0.16 * s, 1.22 * s), 0.038 * s, 0.020 * s, cw), ((0.18 * s, hy - 0.12 * s, 0.98 * s), 0.038 * s, 0.020 * s, {"Spine": 1.0})], color="#3C2614", n_sides=8, smooth=True)
    # Giant iron-spiked oak club in Weapon_R
    def build_cyc_club(m):
        m.add_loft([{"c": (0, 0, -0.22 * s), "rx": 0.028 * s, "ry": 0.028 * s, "n": 10}, {"c": (0, 0, 0.46 * s), "rx": 0.068 * s, "ry": 0.072 * s, "n": 10}, {"c": (0, 0, 0.92 * s), "rx": 0.115 * s, "ry": 0.120 * s, "n": 10}, {"c": (0, 0, 1.08 * s), "rx": 0.072 * s, "ry": 0.076 * s, "n": 10}], color="#664424", cap_bottom=True, cap_top=True, smooth=True)
    def build_cyc_spikes(m):
        for bz in (0.58, 0.84):
            for k in range(5):
                ang = k * (2.0 * math.pi / 5.0)
                m.add_lobe((math.cos(ang) * 0.115 * s, math.sin(ang) * 0.115 * s, bz * s), (0.024 * s, 0.024 * s, 0.024 * s), c_iron, subdiv=1, smooth=False)
    add_socket_attachment_to_mb(mb, arm_obj, "Weapon_R", build_cyc_club)
    add_socket_attachment_to_mb(mb_metal, arm_obj, "Weapon_R", build_cyc_spikes)

    mb.finalize(make_hdos_material("HDOS_Cyclops_Body", pbr="matte"), arm_obj)
    mb_metal.finalize(make_hdos_material("HDOS_Cyclops_Metal", pbr="metal"), arm_obj)
    author_humanoid_4_clips(arm_obj, scale=s, attack_style="crush", heavy=True, hunch_pitch=8.0)

    out = NPC_OUT_DIR / "cyclops.glb"
    export_glb(out)
    return out


# ==============================================================================
# 30. BARROWS BROTHER (1.92m Spectral Glowing Armored Barrows Wight!)
# ==============================================================================
def build_barrows_brother_glb():
    clear_scene()
    s = 1.08
    arm_obj = create_armature("BarrowsBrotherRig", make_human_bone_defs(scale=s, shoulder_w=0.24, hip_x=0.108))
    mb_cloth = MonsterMeshBuilder("Barrows_SpectralCloth")
    mb_plate = MonsterMeshBuilder("Barrows_OxidizedPlate")
    mb_glow = MonsterMeshBuilder("Barrows_WightGlow")

    c_bar, c_bar_hi, c_bar_d = "#4C5E52", "#6A8072", "#2C3630"
    c_spec, c_glow, c_horn = "#7CA896", "#66FFB8", "#C8C2AA"
    g = build_humanoid_body(
        mb_cloth, s=s, skin=c_spec, torso=c_bar_d, sleeves=c_bar_d, legs=c_bar_d,
        boots=c_bar_d, hands=c_bar_d, shoulder_w=0.24, hip_w=0.17, waist_w=0.15, chest_w=0.25,
        arm_r=1.14, leg_r=1.12, hip_x=0.108, belt_color=c_bar_hi,
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz = g["z_head0"]
    # Horned Barrows Great-Helm + blazing spectral seafoam-green eyes!
    mb_plate.add_loft([
        {"c": (0, -0.008 * s, hz - 0.015 * s), "rx": 0.108 * s, "ry": 0.122 * s, "n": 12, "w": hw, "keel_front": 0.024 * s},
        {"c": (0, -0.006 * s, hz + 0.15 * s),  "rx": 0.118 * s, "ry": 0.132 * s, "n": 12, "w": hw, "keel_front": 0.026 * s},
        {"c": (0,  0.004 * s, hz + 0.28 * s),  "rx": 0.078 * s, "ry": 0.096 * s, "n": 12, "w": hw},
    ], color=c_bar, ring_colors=[c_bar_d, c_bar_hi], cap_bottom=True, cap_top=True, smooth=True)
    for sx in (-1.0, 1.0):
        mb_glow.add_lobe((sx * 0.042 * s, -0.145 * s, hz + 0.132 * s), (0.020 * s, 0.015 * s, 0.018 * s), c_glow, hw, subdiv=1, smooth=True, ao_strength=0.05)
        mb_plate.add_limb([
            ((sx * 0.095 * s, -0.01 * s, hz + 0.21 * s), 0.036 * s, 0.036 * s, hw),
            ((sx * 0.21 * s,  -0.03 * s, hz + 0.27 * s), 0.024 * s, 0.024 * s, hw),
            ((sx * 0.26 * s,  -0.11 * s, hz + 0.38 * s), 0.008 * s, 0.008 * s, hw),
        ], color=c_horn, n_sides=8, smooth=True)
    # Heavy oxidized Barrows Platebody + armored gorget neck collar + glowing ghostly chest fissure + spiked pauldrons
    mb_plate.add_loft([
        {"c": (0, 0, 0.94 * s), "rx": 0.188 * s, "ry": 0.126 * s, "n": 12, "w": {"Pelvis": 0.5, "Spine": 0.5}},
        {"c": (0, -0.008 * s, 1.24 * s), "rx": 0.238 * s, "ry": 0.148 * s, "n": 12, "w": cw, "keel_front": 0.036 * s},
        {"c": (0, -0.008 * s, 1.44 * s), "rx": 0.268 * s, "ry": 0.154 * s, "n": 12, "w": cw, "keel_front": 0.038 * s},
    ], color=c_bar, ring_colors=[c_bar_d, c_bar_hi], cap_bottom=True, cap_top=True, smooth=True)
    mb_plate.add_loft([
        {"c": (0, 0, 1.41 * s), "rx": 0.135 * s, "ry": 0.118 * s, "n": 12, "w": {"Chest": 0.6, "Neck": 0.4}},
        {"c": (0, 0, hz + 0.04 * s), "rx": 0.108 * s, "ry": 0.106 * s, "n": 12, "w": {"Neck": 0.5, "Head": 0.5}},
    ], color=c_bar_d, cap_bottom=True, cap_top=True, smooth=True)
    mb_glow.add_wedge((0.0, -0.184 * s, 1.26 * s), (0.040 * s, 0.022 * s, 0.24 * s), taper_top=(0.35, 0.5), color="#28C884", weights=cw, smooth=False)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        ua = f"UpperArm_{side}"
        mb_plate.add_wedge((sx * 0.268 * s, 0.0, 1.44 * s), (0.155 * s, 0.180 * s, 0.125 * s), taper_top=(0.65, 0.70), color=c_bar_hi, weights={"Chest": 0.55, ua: 0.45}, rot_euler=(0, sx * math.radians(24), 0), smooth=False)
    add_vertical_cape_geom(mb_cloth, origin=(0, 0.12 * s, 1.42 * s), s=s, color="#3A5448", inner_color=c_spec, trim_color=c_spec, weights={"Cape_Back": 1.0}, length=1.08)
    # Colossal weathered Dharok Greataxe in Weapon_R!
    def build_barrows_axe_blade(m):
        m.add_loft([
            ([(-0.028 * s, 0.025 * s, 0.56 * s), (0.028 * s, 0.025 * s, 0.56 * s), (0.028 * s, 0.025 * s, 0.92 * s), (-0.028 * s, 0.025 * s, 0.92 * s)], None),
            ([(-0.020 * s, -0.22 * s, 0.42 * s), (0.020 * s, -0.22 * s, 0.42 * s), (0.020 * s, -0.22 * s, 1.06 * s), (-0.020 * s, -0.22 * s, 1.06 * s)], None),
            ([(-0.005 * s, -0.35 * s, 0.34 * s), (0.005 * s, -0.35 * s, 0.34 * s), (0.005 * s, -0.35 * s, 1.14 * s), (-0.005 * s, -0.35 * s, 1.14 * s)], None),
        ], color=c_bar_hi, ring_colors=[c_bar_d, c_bar_hi], cap_bottom=True, cap_top=True, smooth=False)
    def build_barrows_axe_haft(m):
        m.add_loft([{"c": (0, 0, -0.36 * s), "rx": 0.024 * s, "ry": 0.026 * s, "n": 10}, {"c": (0, 0, 0.96 * s), "rx": 0.028 * s, "ry": 0.030 * s, "n": 10}], color="#382B22", cap_bottom=True, cap_top=True, smooth=True)
    add_socket_attachment_to_mb(mb_plate, arm_obj, "Weapon_R", build_barrows_axe_blade)
    add_socket_attachment_to_mb(mb_cloth, arm_obj, "Weapon_R", build_barrows_axe_haft)

    mb_cloth.finalize(make_hdos_material("HDOS_Barrows_Cloth", pbr="matte"), arm_obj)
    mb_plate.finalize(make_hdos_material("HDOS_Barrows_Plate", pbr="metal"), arm_obj)
    mb_glow.finalize(make_hdos_material("HDOS_Barrows_Glow", pbr="emissive", emissive_hex="#1FA86E", emissive_strength=0.90), arm_obj)
    author_humanoid_4_clips(arm_obj, scale=s, attack_style="crush", heavy=True)

    out = NPC_OUT_DIR / "barrows_brother.glb"
    export_glb(out)
    return out


# ==============================================================================
# 31. HELLHOUND (1.28m Taverley / Wilderness Fiery Red-Eyed Demon Hound!)
# ==============================================================================
def build_hellhound_glb():
    clear_scene()
    s = 1.16
    bones = [
        ("Root",    (0.0,  0.00, 0.00),     (0.0,  0.00, 0.14 * s), None,     None),
        ("Body",    (0.0,  0.04 * s, 0.66 * s), (0.0, -0.42 * s, 0.72 * s), "Root",   None),
        ("Neck",    (0.0, -0.42 * s, 0.74 * s), (0.0, -0.64 * s, 0.88 * s), "Body",   None),
        ("Head",    (0.0, -0.64 * s, 0.88 * s), (0.0, -0.98 * s, 0.84 * s), "Neck",   None),
        ("Jaw",     (0.0, -0.68 * s, 0.78 * s), (0.0, -0.96 * s, 0.74 * s), "Head",   None),
        ("Tail_1",  (0.0,  0.54 * s, 0.70 * s), (0.0,  0.80 * s, 0.62 * s), "Body",   None),
        ("Tail_2",  (0.0,  0.80 * s, 0.62 * s), (0.0,  1.04 * s, 0.74 * s), "Tail_1", None),
        ("Leg_FL",  ( 0.18 * s, -0.36 * s, 0.62 * s), ( 0.18 * s, -0.36 * s, 0.30 * s), "Body",   None),
        ("Shin_FL", ( 0.18 * s, -0.36 * s, 0.30 * s), ( 0.18 * s, -0.38 * s, 0.00),     "Leg_FL", None),
        ("Leg_FR",  (-0.18 * s, -0.36 * s, 0.62 * s), (-0.18 * s, -0.36 * s, 0.30 * s), "Body",   None),
        ("Shin_FR", (-0.18 * s, -0.36 * s, 0.30 * s), (-0.18 * s, -0.38 * s, 0.00),     "Leg_FR", None),
        ("Leg_BL",  ( 0.18 * s,  0.40 * s, 0.62 * s), ( 0.18 * s,  0.44 * s, 0.30 * s), "Body",   None),
        ("Shin_BL", ( 0.18 * s,  0.44 * s, 0.30 * s), ( 0.18 * s,  0.42 * s, 0.00),     "Leg_BL", None),
        ("Leg_BR",  (-0.18 * s,  0.40 * s, 0.62 * s), (-0.18 * s,  0.44 * s, 0.30 * s), "Body",   None),
        ("Shin_BR", (-0.18 * s,  0.44 * s, 0.30 * s), (-0.18 * s,  0.42 * s, 0.00),     "Leg_BR", None),
    ]
    arm_obj = create_armature("HellhoundRig", bones)
    mb = MonsterMeshBuilder("Hellhound_Body")
    mb_fire = MonsterMeshBuilder("Hellhound_Embers")

    c_red, c_char, c_horn, c_fang, c_fire = "#7E1B18", "#341012", "#261E1E", "#ECE4CE", "#FF6814"
    bw, nw, hw = {"Body": 1.0}, {"Neck": 1.0}, {"Head": 1.0}
    # Muscular crimson-and-charcoal demonic mastiff torso + obsidian spine ridges!
    mb.add_limb([
        ((0.0,  0.54 * s, 0.68 * s), 0.17 * s, 0.18 * s, bw),
        ((0.0,  0.22 * s, 0.66 * s), 0.21 * s, 0.22 * s, bw),
        ((0.0, -0.12 * s, 0.70 * s), 0.24 * s, 0.26 * s, bw),
        ((0.0, -0.42 * s, 0.76 * s), 0.26 * s, 0.28 * s, {"Body": 0.6, "Neck": 0.4}),
    ], color=c_red, n_sides=12, smooth=True, color_fn=lambda fc, *_: c_char if fc.z > 0.84 * s else c_red)
    for py, pz in ((0.36, 0.88), (0.10, 0.90), (-0.16, 0.96), (-0.38, 1.02)):
        mb.add_wedge((0.0, py * s, pz * s), (0.055 * s, 0.12 * s, 0.16 * s), taper_top=(0.12, 0.12), color=c_horn, weights=bw, rot_euler=(math.radians(42), 0, 0), smooth=False)
    # Fierce horned demonic mastiff head, snarling white fangs & blazing molten eyes!
    mb.add_limb([((0.0, -0.42 * s, 0.76 * s), 0.19 * s, 0.20 * s, nw), ((0.0, -0.64 * s, 0.88 * s), 0.16 * s, 0.16 * s, {"Neck": 0.4, "Head": 0.6})], color=c_red, n_sides=10, smooth=True)
    mb.add_limb([((0.0, -0.62 * s, 0.88 * s), 0.16 * s, 0.15 * s, hw), ((0.0, -0.86 * s, 0.85 * s), 0.105 * s, 0.095 * s, hw), ((0.0, -1.04 * s, 0.81 * s), 0.062 * s, 0.055 * s, hw)], color=c_char, n_sides=10, smooth=True)
    mb.add_lobe((0.0, -0.84 * s, 0.75 * s), (0.082 * s, 0.15 * s, 0.048 * s), c_red, {"Jaw": 1.0}, subdiv=2, smooth=True)
    for sx in (-1.0, 1.0):
        mb.add_limb([((sx * 0.10 * s, -0.64 * s, 0.98 * s), 0.036 * s, 0.036 * s, hw), ((sx * 0.18 * s, -0.50 * s, 1.14 * s), 0.012 * s, 0.012 * s, hw)], color=c_horn, n_sides=8, smooth=True)
        mb_fire.add_lobe((sx * 0.098 * s, -0.78 * s, 0.93 * s), (0.026 * s, 0.028 * s, 0.022 * s), c_fire, hw, subdiv=1, smooth=True, ao_strength=0.05)
        mb.add_wedge((sx * 0.055 * s, -0.96 * s, 0.79 * s), (0.018 * s, 0.018 * s, 0.052 * s), taper_top=(0.15, 0.15), color=c_fang, weights=hw, rot_euler=(math.radians(180), 0, 0), smooth=False)
    # Curved demonic whip tail w/ blazing ember barb tip
    mb.add_limb([
        ((0.0, 0.54 * s, 0.70 * s), 0.056 * s, 0.056 * s, {"Body": 0.3, "Tail_1": 0.7}),
        ((0.0, 0.80 * s, 0.62 * s), 0.042 * s, 0.042 * s, {"Tail_1": 0.5, "Tail_2": 0.5}),
        ((0.0, 1.06 * s, 0.76 * s), 0.024 * s, 0.024 * s, {"Tail_2": 1.0}),
    ], color=c_char, n_sides=8, smooth=True)
    mb_fire.add_wedge((0.0, 1.10 * s, 0.78 * s), (0.075 * s, 0.11 * s, 0.075 * s), taper_top=(0.2, 0.2), color=c_fire, weights={"Tail_2": 1.0}, smooth=False)
    for tag, sx, y0, yk, yf in (("FL", 1, -0.36, -0.36, -0.38), ("FR", -1, -0.36, -0.36, -0.38), ("BL", 1, 0.40, 0.44, 0.42), ("BR", -1, 0.40, 0.44, 0.42)):
        lu, ls = f"Leg_{tag}", f"Shin_{tag}"
        mb.add_limb([
            ((sx * 0.18 * s, y0 * s, 0.62 * s), 0.095 * s, 0.102 * s, {"Body": 0.35, lu: 0.65}),
            ((sx * 0.18 * s, yk * s, 0.30 * s), 0.062 * s, 0.066 * s, {lu: 0.5, ls: 0.5}),
            ((sx * 0.18 * s, yf * s, 0.04 * s), 0.054 * s, 0.064 * s, {ls: 1.0}),
        ], color=c_red, ring_colors=[c_red, c_char], n_sides=8, smooth=True)
        mb.add_lobe((sx * 0.18 * s, (yf - 0.04) * s, 0.036 * s), (0.062 * s, 0.088 * s, 0.036 * s), c_char, {ls: 1.0}, subdiv=1, smooth=True)

    mb.finalize(make_hdos_material("HDOS_Hellhound_Body", pbr="matte"), arm_obj)
    mb_fire.finalize(make_hdos_material("HDOS_Hellhound_Embers", pbr="emissive", emissive_hex=c_fire), arm_obj)
    author_quadruped_4_clips(arm_obj, scale=s, has_tail=True, has_jaw=True)

    out = NPC_OUT_DIR / "hellhound.glb"
    export_glb(out)
    return out


# ==============================================================================
# 32. TZTOK-JAD (3.15m Fight Caves Boss — Volcanic Obsidian Titan w/ Molten Lava Cracks, Giant Horns & Stomp Roar!)
# ==============================================================================
def build_tztok_jad_glb():
    clear_scene()
    s = 1.24
    bones = [
        ("Root",      (0.0,  0.00, 0.00),       (0.0,  0.00, 0.20 * s), None,        None),
        ("Pelvis",    (0.0,  0.34 * s, 0.96 * s), (0.0,  0.02 * s, 1.08 * s), "Root",      None),
        ("Spine",     (0.0,  0.02 * s, 1.08 * s), (0.0, -0.34 * s, 1.28 * s), "Pelvis",    None),
        ("Chest",     (0.0, -0.34 * s, 1.28 * s), (0.0, -0.66 * s, 1.48 * s), "Spine",     None),
        ("Neck",      (0.0, -0.66 * s, 1.48 * s), (0.0, -0.94 * s, 1.62 * s), "Chest",     None),
        ("Head",      (0.0, -0.94 * s, 1.62 * s), (0.0, -1.44 * s, 1.56 * s), "Neck",      None),
        ("Jaw",       (0.0, -1.00 * s, 1.44 * s), (0.0, -1.40 * s, 1.34 * s), "Head",      None),
        ("Tail_1",    (0.0,  0.48 * s, 0.90 * s), (0.0,  0.96 * s, 0.68 * s), "Pelvis",    None),
        ("Tail_2",    (0.0,  0.96 * s, 0.68 * s), (0.0,  1.44 * s, 0.56 * s), "Tail_1",    None),
        ("Arm_L",     ( 0.58 * s, -0.46 * s, 1.38 * s), ( 0.84 * s, -0.58 * s, 0.72 * s), "Chest",     None),
        ("Forearm_L", ( 0.84 * s, -0.58 * s, 0.72 * s), ( 0.86 * s, -0.78 * s, 0.14 * s), "Arm_L",     None),
        ("Hand_L",    ( 0.86 * s, -0.78 * s, 0.14 * s), ( 0.88 * s, -1.04 * s, 0.06 * s), "Forearm_L", None),
        ("Arm_R",     (-0.58 * s, -0.46 * s, 1.38 * s), (-0.84 * s, -0.58 * s, 0.72 * s), "Chest",     None),
        ("Forearm_R", (-0.84 * s, -0.58 * s, 0.72 * s), (-0.86 * s, -0.78 * s, 0.14 * s), "Arm_R",     None),
        ("Hand_R",    (-0.86 * s, -0.78 * s, 0.14 * s), (-0.88 * s, -1.04 * s, 0.06 * s), "Forearm_R", None),
        ("Leg_BL",    ( 0.44 * s,  0.42 * s, 0.94 * s), ( 0.52 * s,  0.50 * s, 0.46 * s), "Pelvis",    None),
        ("Shin_BL",   ( 0.52 * s,  0.50 * s, 0.46 * s), ( 0.50 * s,  0.38 * s, 0.08 * s), "Leg_BL",    None),
        ("Leg_BR",    (-0.44 * s,  0.42 * s, 0.94 * s), (-0.52 * s,  0.50 * s, 0.46 * s), "Pelvis",    None),
        ("Shin_BR",   (-0.52 * s,  0.50 * s, 0.46 * s), (-0.50 * s,  0.38 * s, 0.08 * s), "Leg_BR",    None),
    ]
    arm_obj = create_armature("JadRig", bones)
    mb_obs = MonsterMeshBuilder("Jad_Obsidian")
    mb_horn = MonsterMeshBuilder("Jad_HornsClaws")
    mb_lava = MonsterMeshBuilder("Jad_MoltenLava")

    c_obs, c_obs_hi, c_obs_d = "#222028", "#3A3644", "#121016"
    c_red_rock = "#4E1B16"
    c_horn, c_horn_d = "#E6DAC0", "#7E6B4C"
    c_lava, c_gold = "#F24C0A", "#FFA618"

    # Colossal volcanic obsidian boulder torso w/ jagged basalt shoulder plates!
    mb_obs.add_limb([
        ((0.0,  0.64 * s, 0.88 * s), 0.42 * s, 0.38 * s, {"Pelvis": 0.7, "Tail_1": 0.3}),
        ((0.0,  0.32 * s, 1.00 * s), 0.56 * s, 0.50 * s, {"Pelvis": 1.0}),
        ((0.0, -0.04 * s, 1.18 * s), 0.62 * s, 0.56 * s, {"Spine": 1.0}),
        ((0.0, -0.40 * s, 1.40 * s), 0.74 * s, 0.64 * s, {"Chest": 1.0}),
        ((0.0, -0.74 * s, 1.54 * s), 0.54 * s, 0.46 * s, {"Chest": 0.55, "Neck": 0.45}),
    ], color=c_obs, n_sides=12, smooth=False, color_fn=lambda fc, ri, i, n: c_red_rock if (fc.z < 1.02 * s and abs(fc.x) < 0.40 * s) else (c_obs_hi if (ri + i) % 3 == 0 else c_obs))

    # Vivid protruding molten lava fissure veins across chest, flanks, shoulders & arched volcanic back!
    for py, pz, rx, rz, bn in (
        (-0.62, 1.30, 0.56, 0.14, "Chest"),
        (-0.38, 1.48, 0.78, 0.12, "Chest"),
        (-0.10, 1.32, 0.66, 0.11, "Spine"),
        ( 0.22, 1.18, 0.58, 0.11, "Pelvis"),
    ):
        mb_lava.add_wedge((0.0, py * s, pz * s), (rx * 2.0 * s, 0.14 * s, rz * 2.0 * s), taper_top=(0.78, 0.72), color=c_lava, weights={bn: 1.0}, smooth=False)
    for sx in (-1.0, 1.0):
        # Diagonal fiery magma rib stripes blazing brightly along both obsidian flanks!
        for ry, rz, bn in ((-0.46, 1.44, "Chest"), (-0.18, 1.28, "Spine"), (0.14, 1.14, "Pelvis")):
            mb_lava.add_limb([
                ((sx * 0.52 * s, (ry - 0.12) * s, (rz + 0.18) * s), 0.055 * s, 0.045 * s, {bn: 1.0}),
                ((sx * 0.68 * s, (ry + 0.04) * s, (rz - 0.06) * s), 0.048 * s, 0.040 * s, {bn: 1.0}),
                ((sx * 0.56 * s, (ry + 0.16) * s, (rz - 0.24) * s), 0.032 * s, 0.028 * s, {bn: 1.0}),
            ], color=c_gold, ring_colors=[c_lava, c_gold], n_sides=6, smooth=False)
    # Towering jagged molten-and-obsidian dorsal volcano spines!
    for py, pz, h_sp, bn in (
        (-0.62, 1.98, 0.58, "Chest"),
        (-0.32, 2.06, 0.66, "Chest"),
        ( 0.02, 1.84, 0.52, "Spine"),
        ( 0.36, 1.56, 0.42, "Pelvis"),
        ( 0.78, 1.06, 0.34, "Tail_1"),
        ( 1.18, 0.80, 0.26, "Tail_2"),
    ):
        mb_obs.add_wedge((0.0, py * s, pz * s), (0.14 * s, 0.26 * s, h_sp * s), taper_top=(0.15, 0.18), color=c_obs_hi, weights={bn: 1.0}, rot_euler=(math.radians(38), 0, 0), smooth=False)
        mb_lava.add_wedge((0.0, (py - 0.04) * s, (pz - 0.04) * s), (0.06 * s, 0.12 * s, h_sp * 0.65 * s), taper_top=(0.2, 0.2), color=c_gold, weights={bn: 1.0}, rot_euler=(math.radians(38), 0, 0), smooth=False)

    # Fierce horned volcanic TzTok-Jad head + fiery roaring magma jaw!
    hw, jw = {"Head": 1.0}, {"Jaw": 1.0}
    mb_obs.add_limb([
        ((0.0, -0.78 * s, 1.56 * s), 0.36 * s, 0.32 * s, {"Neck": 0.45, "Head": 0.55}),
        ((0.0, -1.06 * s, 1.62 * s), 0.34 * s, 0.30 * s, hw),
        ((0.0, -1.36 * s, 1.56 * s), 0.24 * s, 0.20 * s, hw),
        ((0.0, -1.54 * s, 1.50 * s), 0.14 * s, 0.12 * s, hw),
    ], color=c_obs_hi, n_sides=10, smooth=False)
    mb_obs.add_limb([
        ((0.0, -1.02 * s, 1.40 * s), 0.24 * s, 0.12 * s, jw),
        ((0.0, -1.28 * s, 1.34 * s), 0.20 * s, 0.10 * s, jw),
        ((0.0, -1.48 * s, 1.32 * s), 0.12 * s, 0.08 * s, jw),
    ], color=c_obs_d, n_sides=8, smooth=False)
    mb_lava.add_lobe((0.0, -1.24 * s, 1.42 * s), (0.14 * s, 0.18 * s, 0.07 * s), c_lava, jw, subdiv=1, smooth=True, ao_strength=0.05)

    for sx in (-1.0, 1.0):
        # Blazing molten-gold volcanic eyes!
        mb_lava.add_lobe((sx * 0.22 * s, -1.18 * s, 1.68 * s), (0.062 * s, 0.068 * s, 0.046 * s), c_gold, hw, subdiv=1, smooth=True, ao_strength=0.05)
        # ICONIC MASSIVE CURVED IVORY TZTOK-JAD BULL HORNS sweeping wide & forward-upward!
        mb_horn.add_limb([
            ((sx * 0.24 * s, -0.96 * s, 1.76 * s), 0.105 * s, 0.105 * s, hw),
            ((sx * 0.56 * s, -0.90 * s, 2.02 * s), 0.082 * s, 0.082 * s, hw),
            ((sx * 0.78 * s, -1.06 * s, 2.34 * s), 0.050 * s, 0.050 * s, hw),
            ((sx * 0.68 * s, -1.32 * s, 2.54 * s), 0.014 * s, 0.014 * s, hw),
        ], color=c_horn, ring_colors=[c_horn, c_horn, c_horn_d], n_sides=8, smooth=True)
        # Lower cheek horn & sharp fangs
        mb_horn.add_limb([
            ((sx * 0.22 * s, -1.04 * s, 1.48 * s), 0.055 * s, 0.055 * s, hw),
            ((sx * 0.44 * s, -1.16 * s, 1.56 * s), 0.014 * s, 0.014 * s, hw),
        ], color=c_horn_d, n_sides=6, smooth=True)
        mb_horn.add_wedge((sx * 0.12 * s, -1.44 * s, 1.44 * s), (0.042 * s, 0.042 * s, 0.11 * s), taper_top=(0.15, 0.15), color=c_horn, weights=hw, rot_euler=(math.radians(180), 0, 0), smooth=False)

    # Heavy spiked obsidian tail
    mb_obs.add_limb([
        ((0.0, 0.48 * s, 0.90 * s), 0.30 * s, 0.28 * s, {"Pelvis": 0.4, "Tail_1": 0.6}),
        ((0.0, 0.98 * s, 0.68 * s), 0.20 * s, 0.19 * s, {"Tail_1": 0.5, "Tail_2": 0.5}),
        ((0.0, 1.48 * s, 0.56 * s), 0.08 * s, 0.08 * s, {"Tail_2": 1.0}),
    ], color=c_obs, n_sides=8, smooth=False)
    mb_obs.add_lobe((0.0, 1.54 * s, 0.56 * s), (0.18 * s, 0.22 * s, 0.16 * s), c_obs_hi, {"Tail_2": 1.0}, subdiv=1, smooth=False)

    # COLOSSAL MAGMA-VEINED STOMPING FORELIMBS (grounded cleanly at minY >= +0.005!)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        au, af, ah = f"Arm_{side}", f"Forearm_{side}", f"Hand_{side}"
        mb_obs.add_limb([
            ((sx * 0.56 * s, -0.44 * s, 1.38 * s), 0.30 * s, 0.32 * s, {"Chest": 0.35, au: 0.65}),
            ((sx * 0.84 * s, -0.58 * s, 0.74 * s), 0.24 * s, 0.25 * s, {au: 0.5, af: 0.5}),
            ((sx * 0.86 * s, -0.78 * s, 0.18 * s), 0.22 * s, 0.24 * s, {af: 0.6, ah: 0.4}),
        ], color=c_obs, n_sides=10, smooth=False)
        # Protruding molten lava shoulder & forearm magma fissure veins!
        mb_lava.add_limb([
            ((sx * 0.72 * s, -0.52 * s, 1.42 * s), 0.095 * s, 0.085 * s, {au: 1.0}),
            ((sx * 0.94 * s, -0.64 * s, 1.02 * s), 0.080 * s, 0.072 * s, {au: 0.6, af: 0.4}),
            ((sx * 0.96 * s, -0.78 * s, 0.52 * s), 0.072 * s, 0.064 * s, {af: 1.0}),
            ((sx * 0.94 * s, -0.88 * s, 0.22 * s), 0.055 * s, 0.048 * s, {af: 0.5, ah: 0.5}),
        ], color=c_lava, ring_colors=[c_gold, c_lava, c_gold], n_sides=6, smooth=False)
        # Heavy magma-knuckled stomping palm & 3 forward-curving ivory claws flush above Z=0
        mb_obs.add_lobe((sx * 0.86 * s, -0.84 * s, 0.12 * s), (0.24 * s, 0.26 * s, 0.115 * s), c_obs_d, {ah: 1.0}, subdiv=1, smooth=False)
        for ci in (-1, 0, 1):
            cx = (sx * 0.86 + ci * 0.11) * s
            mb_horn.add_limb([
                ((cx, -1.02 * s, 0.11 * s), 0.044 * s, 0.040 * s, {ah: 1.0}),
                ((cx + ci * 0.03 * s, -1.24 * s, 0.032 * s), 0.012 * s, 0.012 * s, {ah: 1.0}),
            ], color=c_horn, n_sides=6, smooth=False)

        # Heavy stout obsidian hind pillars grounded cleanly above Z=0
        lu, ls = f"Leg_B{side}", f"Shin_B{side}"
        mb_obs.add_limb([
            ((sx * 0.44 * s, 0.42 * s, 0.94 * s), 0.26 * s, 0.28 * s, {"Pelvis": 0.4, lu: 0.6}),
            ((sx * 0.52 * s, 0.50 * s, 0.46 * s), 0.20 * s, 0.22 * s, {lu: 0.5, ls: 0.5}),
            ((sx * 0.50 * s, 0.38 * s, 0.14 * s), 0.18 * s, 0.20 * s, {ls: 1.0}),
        ], color=c_obs, n_sides=10, smooth=False)
        mb_obs.add_lobe((sx * 0.50 * s, 0.32 * s, 0.105 * s), (0.21 * s, 0.24 * s, 0.100 * s), c_obs_d, {ls: 1.0}, subdiv=1, smooth=False)
        for ci in (-1, 0, 1):
            cx = (sx * 0.50 + ci * 0.09) * s
            mb_horn.add_limb([
                ((cx, 0.14 * s, 0.095 * s), 0.038 * s, 0.036 * s, {ls: 1.0}),
                ((cx, -0.04 * s, 0.028 * s), 0.010 * s, 0.010 * s, {ls: 1.0}),
            ], color=c_horn_d, n_sides=6, smooth=False)

    mb_obs.finalize(make_hdos_material("HDOS_Jad_Obsidian", pbr="scales"), arm_obj, crease_angle_deg=28.0)
    mb_horn.finalize(make_hdos_material("HDOS_Jad_Horns", pbr="matte"), arm_obj)
    mb_lava.finalize(make_hdos_material("HDOS_Jad_Lava", pbr="emissive", emissive_hex="#D83606", emissive_strength=1.10), arm_obj)

    i0 = {"Spine": (0, 0, 0), "Head": (4, 0, 6), "Jaw": (8, 0, 0), "Tail_1": (0, 0, 12)}
    i1 = {"Spine": (-4, 0, 0), "Chest": (-4, 0, 0), "Head": (-6, 0, -6), "Jaw": (18, 0, 0), "Tail_1": (0, 0, -12)}
    author_action(arm_obj, "idle", 72, [(0, i0, {"Pelvis": (0, 0, 0)}), (36, i1, {"Pelvis": (0, 0, 0.06)}), (72, i0, {"Pelvis": (0, 0, 0)})])
    wa = {"Pelvis": (3, 5, 5), "Arm_L": quad_leg(28), "Leg_BR": quad_leg(22), "Arm_R": quad_leg(-20), "Leg_BL": quad_leg(-18), "Tail_1": (0, 0, -14)}
    wb = {"Pelvis": (3, -5, -5), "Arm_R": quad_leg(28), "Leg_BL": quad_leg(22), "Arm_L": quad_leg(-20), "Leg_BR": quad_leg(-18), "Tail_1": (0, 0, 14)}
    author_action(arm_obj, "walk", 42, [(0, wa, {"Pelvis": (0, 0, -0.04)}), (21, wb, {"Pelvis": (0, 0, -0.04)}), (42, wa, {"Pelvis": (0, 0, -0.04)})])
    # ICONIC TZTOK-JAD REAR-UP STOMP / MAGMA ROAR!
    a_rear = {"Spine": (-24, 0, 0), "Chest": (-22, 0, 0), "Neck": (-16, 0, 0), "Head": (-12, 0, 0), "Jaw": (48, 0, 0), "Arm_L": quad_leg(74, -18), "Forearm_L": (-24, 0, 0), "Arm_R": quad_leg(74, 18), "Forearm_R": (-24, 0, 0)}
    a_slam = {"Spine": (18, 0, 0), "Chest": (14, 0, 0), "Neck": (12, 0, 0), "Jaw": (26, 0, 0), "Arm_L": quad_leg(-16, 10), "Arm_R": quad_leg(-16, -10)}
    author_action(arm_obj, "attack", 36, [(0, i0, {"Pelvis": (0, 0, 0)}), (12, a_rear, {"Pelvis": (0, 0.18, 0.28)}), (20, a_slam, {"Pelvis": (0, -0.22, -0.10)}), (36, i0, {"Pelvis": (0, 0, 0)})])
    d_fall = {"Root": (0, 88, 0), "Neck": (20, 0, 14), "Jaw": (34, 0, 0), "Arm_L": quad_leg(28, -24), "Arm_R": quad_leg(-18, 24)}
    author_action(arm_obj, "death", 54, [(0, i0, {"Root": (0, 0, 0)}), (16, a_rear, {"Root": (0, 0, 0.14)}), (36, d_fall, {"Root": (0.65 * s, 0, 0.42 * s)}), (54, d_fall, {"Root": (0.65 * s, 0, 0.42 * s)})])

    out = NPC_OUT_DIR / "tztok_jad.glb"
    export_glb(out)
    return out


# ==============================================================================
# 33. GENERAL GRAARDOR (2.82m God Wars Bandos Boss — Hulking Ourg Titan w/ Spiked War-Pauldron, Tassets & Spiked Gauntlet!)
# ==============================================================================
def build_general_graardor_glb():
    clear_scene()
    s = 1.56
    arm_obj = create_armature("GraardorRig", make_human_bone_defs(scale=s, shoulder_w=0.31, hip_x=0.145, hunch_y=-0.04))
    mb_body = MonsterMeshBuilder("Graardor_Body")
    mb_armor = MonsterMeshBuilder("Graardor_Armor")
    mb_eyes = MonsterMeshBuilder("Graardor_Eyes")

    c_skin, c_skin_d, c_scar = "#6E7B64", "#4A5444", "#8A2A26"
    c_iron, c_iron_hi, c_iron_d = "#545C62", "#7E8890", "#2C3236"
    c_leather, c_bone, c_bone_d = "#4B3320", "#E4DAC0", "#82745A"

    g = build_humanoid_body(
        mb_body, s=s, skin=c_skin, torso=c_skin, sleeves=c_skin, legs=c_skin_d,
        boots=c_iron_d, hands=c_skin_d,
        shoulder_w=0.31, hip_w=0.225, waist_w=0.215, chest_w=0.34,
        arm_r=1.52, leg_r=1.40, hip_x=0.145, hunch_y=-0.04, bare_chest=True,
        belt_color=c_leather, include_eyes=False,
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz = g["z_head0"]
    hy = -0.04 * s

    # Massive sloping Ourg traps, bulging chest pecs & crimson battle scars!
    mb_body.add_loft([
        {"c": (0, hy * 0.6, 1.38 * s), "rx": 0.34 * s, "ry": 0.19 * s, "n": 12, "w": cw},
        {"c": (0, hy * 0.85, 1.49 * s), "rx": 0.25 * s, "ry": 0.15 * s, "n": 12, "w": {"Chest": 0.55, "Neck": 0.45}},
        {"c": (0, hy, hz + 0.03 * s), "rx": 0.145 * s, "ry": 0.125 * s, "n": 12, "w": {"Neck": 0.6, "Head": 0.4}},
    ], color=c_skin, cap_bottom=True, cap_top=True, smooth=True)
    # Broad chiseled masculine Ourg pectoral plates (angular warrior chest, NOT round!) & crimson diagonal war-scar
    for sx in (-1.0, 1.0):
        mb_body.add_wedge(
            (sx * 0.145 * s, hy - 0.138 * s, 1.31 * s), (0.215 * s, 0.062 * s, 0.145 * s),
            taper_top=(0.86, 0.60), color=c_skin, weights=cw,
            rot_euler=(math.radians(-6), sx * math.radians(-8), sx * math.radians(12)), smooth=True,
        )
    mb_body.add_limb([
        ((-0.18 * s, hy - 0.182 * s, 1.39 * s), 0.015 * s, 0.011 * s, cw),
        (( 0.02 * s, hy - 0.195 * s, 1.25 * s), 0.016 * s, 0.011 * s, cw),
        (( 0.16 * s, hy - 0.172 * s, 1.11 * s), 0.013 * s, 0.009 * s, {"Spine": 1.0}),
    ], color=c_scar, n_sides=6, smooth=False)

    # Fierce Ourg Warlord Head: heavy scarred brow, blazing orange-red war eyes, massive jutting lower tusks & warlock topknot!
    mb_body.add_wedge((0.0, hy - 0.118 * s, hz + 0.158 * s), (0.18 * s, 0.068 * s, 0.044 * s), taper_top=(0.85, 0.72), color=c_skin_d, weights=hw, smooth=True)
    mb_body.add_wedge((0.0, hy - 0.105 * s, hz + 0.028 * s), (0.165 * s, 0.092 * s, 0.075 * s), taper_top=(0.88, 0.85), color=c_skin_d, weights=hw, smooth=True)
    mb_armor.add_loft([
        {"c": (0, hy, hz + 0.17 * s), "rx": 0.104 * s, "ry": 0.114 * s, "n": 12, "w": hw},
        {"c": (0, hy, hz + 0.21 * s), "rx": 0.106 * s, "ry": 0.116 * s, "n": 12, "w": hw},
    ], color=c_iron, cap_bottom=False, cap_top=False, smooth=False)
    for sx in (-1.0, 1.0):
        mb_eyes.add_lobe((sx * 0.044 * s, hy - 0.118 * s, hz + 0.132 * s), (0.020 * s, 0.018 * s, 0.015 * s), "#FF7A18", hw, subdiv=1, smooth=True, ao_strength=0.05)
        # Huge upward-curving ivory Ourg war-tusks!
        mb_body.add_limb([
            ((sx * 0.064 * s, hy - 0.132 * s, hz + 0.032 * s), 0.024 * s, 0.024 * s, hw),
            ((sx * 0.088 * s, hy - 0.165 * s, hz + 0.082 * s), 0.016 * s, 0.016 * s, hw),
            ((sx * 0.078 * s, hy - 0.178 * s, hz + 0.135 * s), 0.005 * s, 0.005 * s, hw),
        ], color=c_bone, ring_colors=[c_bone, c_bone_d], n_sides=8, smooth=True)

    # ICONIC COLOSSAL SPIKED BANDOS LEFT WAR-PAULDRON (Asymmetrical! Towering over Shoulder_L/UpperArm_L!)
    ws_l = {"Chest": 0.45, "UpperArm_L": 0.55}
    mb_armor.add_lobe((0.35 * s, hy * 0.3, 1.46 * s), (0.22 * s, 0.24 * s, 0.19 * s), c_iron, ws_l, subdiv=2, smooth=False)
    mb_armor.add_lobe((0.39 * s, hy * 0.3, 1.36 * s), (0.19 * s, 0.21 * s, 0.13 * s), c_iron_d, ws_l, subdiv=2, smooth=False)
    # 4 colossal curved tusk-spikes bristling out of Bandos Pauldron!
    for dy, dz, ty, tz in ((-0.10, 1.60, -0.18, 1.88), (0.02, 1.62, 0.04, 1.94), (0.13, 1.56, 0.22, 1.80), (-0.04, 1.44, -0.12, 1.54)):
        mb_body.add_limb([
            ((0.38 * s, dy * s, dz * s), 0.044 * s, 0.044 * s, ws_l),
            ((0.58 * s, ty * s, tz * s), 0.010 * s, 0.010 * s, ws_l),
        ], color=c_bone, ring_colors=[c_bone_d, c_bone], n_sides=8, smooth=True)
    # Heavy Bandos diagonal iron-studded leather baldric across scarred chest
    mb_body.add_limb([
        (( 0.26 * s, hy - 0.16 * s, 1.46 * s), 0.046 * s, 0.022 * s, cw),
        (( 0.00 * s, hy - 0.20 * s, 1.24 * s), 0.046 * s, 0.022 * s, cw),
        ((-0.22 * s, hy - 0.15 * s, 1.00 * s), 0.046 * s, 0.022 * s, {"Spine": 1.0}),
    ], color=c_leather, n_sides=8, smooth=False)

    # ICONIC HEAVY BANDOS TASSETS (Layered iron battle-kilt plates + giant war-belt buckle!) & Bandos Boots!
    mb_armor.add_loft([
        {"c": (0, 0.0, 0.56 * s), "rx": 0.29 * s, "ry": 0.21 * s, "n": 12, "w": {"Pelvis": 0.45, "Thigh_L": 0.275, "Thigh_R": 0.275}},
        {"c": (0, 0.0, 0.86 * s), "rx": 0.26 * s, "ry": 0.18 * s, "n": 12, "w": {"Pelvis": 1.0}},
        {"c": (0, 0.0, 1.01 * s), "rx": 0.24 * s, "ry": 0.165 * s, "n": 12, "w": {"Pelvis": 0.5, "Spine": 0.5}},
    ], color=c_iron, ring_colors=[c_iron_d, c_iron_hi], cap_bottom=True, cap_top=True, smooth=False)
    mb_armor.add_wedge((0.0, -0.185 * s, 0.96 * s), (0.16 * s, 0.055 * s, 0.12 * s), taper_top=(0.85, 0.85), color=c_iron_hi, weights={"Spine": 1.0}, smooth=False)
    for side, sx in (("L", 1.0), ("R", -1.0)):
        sh, ft = f"Shin_{side}", f"Foot_{side}"
        lx = sx * 0.145 * s
        mb_armor.add_loft([
            {"c": (lx, 0.005 * s, 0.12 * s), "rx": 0.095 * s, "ry": 0.098 * s, "n": 10, "w": {sh: 1.0}},
            {"c": (lx, 0.000 * s, 0.36 * s), "rx": 0.108 * s, "ry": 0.112 * s, "n": 10, "w": {sh: 1.0}},
        ], color=c_iron_d, cap_bottom=True, cap_top=True, smooth=False)
        mb_armor.add_wedge((lx, -0.055 * s, 0.050 * s), (0.155 * s, 0.27 * s, 0.100 * s), taper_top=(0.82, 0.78), color=c_iron, weights={ft: 1.0}, smooth=False)

    # COLOSSAL SPIKED IRON BANDOS WAR-GAUNTLET / CESTUS on right forearm & fist (Weapon_R)!
    mb_armor.add_loft([
        {"c": (-0.345 * s, -0.025 * s, g["z_wri"]),          "rx": 0.105 * s, "ry": 0.108 * s, "n": 10, "w": {"Forearm_R": 0.6, "Hand_R": 0.4}},
        {"c": (-0.340 * s,  0.004 * s, g["z_elb"] - 0.02 * s), "rx": 0.115 * s, "ry": 0.118 * s, "n": 10, "w": {"Forearm_R": 1.0}},
    ], color=c_iron, cap_bottom=True, cap_top=True, smooth=False)
    def build_bandos_cestus(m):
        m.add_lobe((0, 0, 0.02 * s), (0.115 * s, 0.125 * s, 0.120 * s), c_iron_d, subdiv=2, smooth=False)
        for sy in (-0.065, 0.0, 0.065):
            m.add_limb([
                ((0.0, sy * s, 0.08 * s), 0.026 * s, 0.026 * s, None),
                ((-0.02 * s, (sy - 0.06) * s, 0.24 * s), 0.008 * s, 0.008 * s, None),
            ], color=c_iron_hi, n_sides=6, smooth=False)
    add_socket_attachment_to_mb(mb_armor, arm_obj, "Weapon_R", build_bandos_cestus)

    mb_body.finalize(make_hdos_material("HDOS_Graardor_Body", pbr="matte"), arm_obj)
    mb_armor.finalize(make_hdos_material("HDOS_Graardor_Armor", pbr="metal"), arm_obj)
    mb_eyes.finalize(make_hdos_material("HDOS_Graardor_Eyes", pbr="emissive", emissive_hex="#E85C10", emissive_strength=1.15), arm_obj)
    author_humanoid_4_clips(arm_obj, scale=s, attack_style="crush", heavy=True, hunch_pitch=10.0)

    out = NPC_OUT_DIR / "general_graardor.glb"
    export_glb(out)
    return out


# ==============================================================================
# 34. ABYSSAL DEMON (2.12m Slayer Tower Hunched Crimson-Violet Otherworldly Demon w/ Giant Horns & Razor Claws!)
# ==============================================================================
def build_abyssal_demon_glb():
    clear_scene()
    s = 1.18
    bones = make_human_bone_defs(scale=s, shoulder_w=0.225, hip_x=0.105, hunch_y=-0.085) + [
        ("Tail_1", (0.0, 0.14 * s, 0.92 * s), (0.0, 0.48 * s, 0.80 * s), "Pelvis", None),
        ("Tail_2", (0.0, 0.48 * s, 0.80 * s), (0.0, 0.86 * s, 0.96 * s), "Tail_1", None),
    ]
    arm_obj = create_armature("AbyssalDemonRig", bones)
    mb_body = MonsterMeshBuilder("Abyssal_Body")
    mb_eyes = MonsterMeshBuilder("Abyssal_Eyes")

    c_abyss, c_abyss_hi, c_abyss_d = "#7A182E", "#A62642", "#3A0E22"
    c_horn, c_horn_d, c_claw = "#CEC6B4", "#32222A", "#1C141A"

    g = build_humanoid_body(
        mb_body, s=s, skin=c_abyss, torso=c_abyss, sleeves=c_abyss_d, legs=c_abyss_d,
        boots=c_claw, hands=c_abyss_d,
        shoulder_w=0.225, hip_w=0.145, waist_w=0.125, chest_w=0.24,
        arm_r=0.92, leg_r=0.94, hip_x=0.105, hunch_y=-0.085, bare_chest=True,
        belt_color=c_abyss_d, include_eyes=False,
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz = g["z_head0"]
    hy = -0.098 * s

    # Sinister elongated abyssal skull crest + glowing piercing white eyes + twin colossal swept demon horns!
    mb_body.add_limb([
        ((0.0, hy - 0.02 * s, hz + 0.14 * s), 0.105 * s, 0.115 * s, hw),
        ((0.0, hy + 0.12 * s, hz + 0.25 * s), 0.082 * s, 0.092 * s, hw),
        ((0.0, hy + 0.24 * s, hz + 0.30 * s), 0.032 * s, 0.036 * s, hw),
    ], color=c_abyss_d, n_sides=8, smooth=False)
    mb_body.add_wedge((0.0, hy - 0.105 * s, hz + 0.04 * s), (0.095 * s, 0.095 * s, 0.068 * s), taper_top=(0.82, 0.72), color=c_abyss_hi, weights=hw, smooth=False)
    for sx in (-1.0, 1.0):
        # Piercing glowing pale-white Abyssal eyes!
        mb_eyes.add_lobe((sx * 0.044 * s, hy - 0.106 * s, hz + 0.132 * s), (0.024 * s, 0.018 * s, 0.016 * s), "#E8FAFF", hw, subdiv=1, smooth=True, ao_strength=0.05)
        # Twin massive backward-sweeping curved Abyssal Demon horns!
        mb_body.add_limb([
            ((sx * 0.085 * s, hy + 0.00 * s, hz + 0.20 * s), 0.044 * s, 0.044 * s, hw),
            ((sx * 0.185 * s, hy + 0.10 * s, hz + 0.34 * s), 0.032 * s, 0.032 * s, hw),
            ((sx * 0.235 * s, hy + 0.24 * s, hz + 0.48 * s), 0.018 * s, 0.018 * s, hw),
            ((sx * 0.195 * s, hy + 0.34 * s, hz + 0.58 * s), 0.006 * s, 0.006 * s, hw),
        ], color=c_horn_d, ring_colors=[c_horn_d, c_abyss_d, c_horn], n_sides=8, smooth=True)
        # Wicked elongated 3-talon razor claws welded cleanly into BOTH hands (matching hunch_y=-0.085)!
        hand_b = f"Hand_{'L' if sx > 0 else 'R'}"
        hx_c = sx * 0.260 * s
        hy_h = -0.085 * s
        for ci in (-1, 0, 1):
            mb_body.add_limb([
                ((hx_c + ci * 0.020 * s, hy_h - 0.034 * s, g["z_hand"] + 0.020 * s), 0.013 * s, 0.015 * s, {hand_b: 1.0}),
                ((hx_c + ci * 0.028 * s, hy_h - 0.075 * s, g["z_hand"] - 0.095 * s), 0.009 * s, 0.011 * s, {hand_b: 1.0}),
                ((hx_c + ci * 0.032 * s, hy_h - 0.125 * s, g["z_hand"] - 0.185 * s), 0.003 * s, 0.004 * s, {hand_b: 1.0}),
            ], color=c_claw, n_sides=6, smooth=False)

    # Jagged abyssal dorsal spine fins down hunched back & whip-like demonic tail!
    for py, pz, bn in ((0.06, 1.44, "Chest"), (0.11, 1.30, "Chest"), (0.12, 1.16, "Spine"), (0.11, 1.02, "Pelvis")):
        mb_body.add_wedge((0.0, py * s, pz * s), (0.034 * s, 0.11 * s, 0.16 * s), taper_top=(0.15, 0.18), color=c_abyss_hi, weights={bn: 1.0}, rot_euler=(math.radians(52), 0, 0), smooth=False)
    mb_body.add_limb([
        ((0.0, 0.12 * s, 0.92 * s), 0.048 * s, 0.048 * s, {"Pelvis": 0.4, "Tail_1": 0.6}),
        ((0.0, 0.48 * s, 0.80 * s), 0.036 * s, 0.036 * s, {"Tail_1": 0.5, "Tail_2": 0.5}),
        ((0.0, 0.88 * s, 0.98 * s), 0.016 * s, 0.016 * s, {"Tail_2": 1.0}),
    ], color=c_abyss_d, n_sides=8, smooth=True)
    mb_body.add_wedge((0.0, 0.92 * s, 1.00 * s), (0.09 * s, 0.14 * s, 0.036 * s), taper_top=(0.15, 0.15), color=c_abyss_hi, weights={"Tail_2": 1.0}, rot_euler=(math.radians(24), 0, 0), smooth=False)

    mb_body.finalize(make_hdos_material("HDOS_Abyssal_Scales", pbr="scales"), arm_obj)
    mb_eyes.finalize(make_hdos_material("HDOS_Abyssal_Eyes", pbr="emissive", emissive_hex="#B8EEFF", emissive_strength=1.05), arm_obj)
    author_humanoid_4_clips(arm_obj, scale=s, attack_style="slash", hunch_pitch=18.0)

    out = NPC_OUT_DIR / "abyssal_demon.glb"
    export_glb(out)
    return out


# ==============================================================================
# 35. GARGOYLE (1.95m Slayer Tower Winged Gothic Slate-Stone Cathedral Monster!)
# ==============================================================================
def build_gargoyle_glb():
    clear_scene()
    s = 1.06
    bones = make_human_bone_defs(scale=s, shoulder_w=0.245, hip_x=0.112, hunch_y=-0.065) + [
        ("Wing_L_Upper", ( 0.18 * s, 0.10 * s, 1.38 * s), ( 0.72 * s, 0.34 * s, 1.82 * s), "Chest",        None),
        ("Wing_L_Tip",   ( 0.72 * s, 0.34 * s, 1.82 * s), ( 1.24 * s, 0.52 * s, 1.48 * s), "Wing_L_Upper", None),
        ("Wing_R_Upper", (-0.18 * s, 0.10 * s, 1.38 * s), (-0.72 * s, 0.34 * s, 1.82 * s), "Chest",        None),
        ("Wing_R_Tip",   (-0.72 * s, 0.34 * s, 1.82 * s), (-1.24 * s, 0.52 * s, 1.48 * s), "Wing_R_Upper", None),
    ]
    arm_obj = create_armature("GargoyleRig", bones)
    mb_stone = MonsterMeshBuilder("Gargoyle_Stone")
    mb_eyes = MonsterMeshBuilder("Gargoyle_Eyes")

    c_st, c_st_hi, c_st_d = "#5A626E", "#7B8492", "#383E48"

    g = build_humanoid_body(
        mb_stone, s=s, skin=c_st, torso=c_st, sleeves=c_st_d, legs=c_st_d,
        boots=c_st_d, hands=c_st_hi,
        shoulder_w=0.245, hip_w=0.17, waist_w=0.145, chest_w=0.265,
        arm_r=1.18, leg_r=1.14, hip_x=0.112, hunch_y=-0.065, bare_chest=True,
        belt_color=c_st_d, include_eyes=False,
    )
    hw, cw = {"Head": 1.0}, {"Chest": 1.0}
    hz = g["z_head0"]
    hy = -0.075 * s

    # Chiseled gothic gargoyle brow, grimacing fanged stone jaw, long pointed stone ears & sweeping fluted horns!
    mb_stone.add_wedge((0.0, hy - 0.112 * s, hz + 0.155 * s), (0.155 * s, 0.056 * s, 0.036 * s), taper_top=(0.8, 0.7), color=c_st_hi, weights=hw, smooth=False)
    mb_stone.add_wedge((0.0, hy - 0.100 * s, hz + 0.042 * s), (0.132 * s, 0.088 * s, 0.066 * s), taper_top=(0.82, 0.8), color=c_st_d, weights=hw, smooth=False)
    for sx in (-1.0, 1.0):
        # Glowing molten-amber gothic stone eyes!
        mb_eyes.add_lobe((sx * 0.042 * s, hy - 0.108 * s, hz + 0.128 * s), (0.022 * s, 0.016 * s, 0.016 * s), "#FFA218", hw, subdiv=1, smooth=True, ao_strength=0.05)
        # Swept fluted curved cathedral-stone horns & long pointed stone ears
        mb_stone.add_limb([
            ((sx * 0.088 * s, hy - 0.01 * s, hz + 0.19 * s), 0.040 * s, 0.040 * s, hw),
            ((sx * 0.200 * s, hy + 0.08 * s, hz + 0.30 * s), 0.026 * s, 0.026 * s, hw),
            ((sx * 0.245 * s, hy + 0.18 * s, hz + 0.42 * s), 0.008 * s, 0.008 * s, hw),
        ], color=c_st_hi, n_sides=6, smooth=False)
        mb_stone.add_limb([
            ((sx * 0.095 * s, hy + 0.00 * s, hz + 0.11 * s), 0.022 * s, 0.032 * s, hw),
            ((sx * 0.215 * s, hy + 0.08 * s, hz + 0.16 * s), 0.006 * s, 0.010 * s, hw),
        ], color=c_st_d, n_sides=6, smooth=False)
        # Sharp stone talon claws welded cleanly into hands (matching hunch_y=-0.065)!
        hb = f"Hand_{'L' if sx > 0 else 'R'}"
        hy_h = -0.065 * s
        for ci in (-1, 0, 1):
            mb_stone.add_limb([
                ((sx * 0.280 * s + ci * 0.020 * s, hy_h - 0.034 * s, g["z_hand"] + 0.020 * s), 0.014 * s, 0.014 * s, {hb: 1.0}),
                ((sx * 0.280 * s + ci * 0.026 * s, hy_h - 0.088 * s, g["z_hand"] - 0.085 * s), 0.004 * s, 0.004 * s, {hb: 1.0}),
            ], color=c_st_hi, n_sides=5, smooth=False)

    # COLOSSAL JAGGED SCALLOPED GOTHIC STONE BAT WINGS (~2.5m span!) w/ upper wing-thumb claw hooks!
    for side, sx in (("L", 1.0), ("R", -1.0)):
        wu, wt = f"Wing_{side}_Upper", f"Wing_{side}_Tip"
        p_sh = (sx * 0.18 * s, 0.10 * s, 1.38 * s)
        p_el = (sx * 0.72 * s, 0.34 * s, 1.88 * s)
        p_tp = (sx * 1.28 * s, 0.52 * s, 1.54 * s)
        p_f1 = (sx * 1.08 * s, 0.48 * s, 0.88 * s)
        p_sc = (sx * 0.86 * s, 0.42 * s, 1.14 * s)   # scalloped arch cutout between outer & inner wing fingers!
        p_f2 = (sx * 0.62 * s, 0.36 * s, 0.86 * s)
        p_sc2 = (sx * 0.40 * s, 0.24 * s, 1.08 * s)  # scalloped inner arch!
        p_bd = (sx * 0.18 * s, 0.14 * s, 0.98 * s)
        mb_stone.add_limb([
            (p_sh, 0.060 * s, 0.058 * s, {"Chest": 0.4, wu: 0.6}),
            (p_el, 0.046 * s, 0.044 * s, {wu: 0.5, wt: 0.5}),
            (p_tp, 0.018 * s, 0.018 * s, {wt: 1.0}),
        ], color=c_st_hi, n_sides=6, smooth=False)
        # Sharp stone thumb-claw spur at top of each bat wing arch!
        mb_stone.add_limb([
            (p_el, 0.032 * s, 0.032 * s, {wu: 0.5, wt: 0.5}),
            ((sx * 0.78 * s, 0.24 * s, 2.08 * s), 0.008 * s, 0.008 * s, {wu: 0.5, wt: 0.5}),
        ], color=c_st_hi, n_sides=5, smooth=False)
        for pts_w in (
            [(p_sh, {"Chest": 0.4, wu: 0.6}), (p_el, {wu: 0.5, wt: 0.5}), (p_sc2, {wu: 0.7, "Chest": 0.3}), (p_bd, {"Chest": 0.6, wu: 0.4})],
            [(p_el, {wu: 0.5, wt: 0.5}), (p_f2, {wu: 0.7, wt: 0.3}), (p_sc2, {wu: 0.7, "Chest": 0.3})],
            [(p_el, {wu: 0.5, wt: 0.5}), (p_sc, {wt: 0.5, wu: 0.5}), (p_f2, {wu: 0.7, wt: 0.3})],
            [(p_el, {wu: 0.5, wt: 0.5}), (p_tp, {wt: 1.0}), (p_f1, {wt: 0.8, wu: 0.2}), (p_sc, {wt: 0.5, wu: 0.5})],
        ):
            mb_stone.add_thick_sheet(pts_w, thickness=0.026 * s, normal_hint=(0, -0.7, -0.5), color_front=c_st_d, color_back=c_st, smooth=False)

    # Barbed stone gargoyle tail
    mb_stone.add_limb([
        ((0.0, 0.14 * s, 0.92 * s), 0.052 * s, 0.052 * s, {"Pelvis": 1.0}),
        ((0.0, 0.48 * s, 0.76 * s), 0.036 * s, 0.036 * s, {"Pelvis": 1.0}),
        ((0.0, 0.74 * s, 0.90 * s), 0.016 * s, 0.016 * s, {"Pelvis": 1.0}),
    ], color=c_st_d, n_sides=6, smooth=False)

    mb_stone.finalize(make_hdos_material("HDOS_Gargoyle_Stone", pbr="matte"), arm_obj, crease_angle_deg=26.0)
    mb_eyes.finalize(make_hdos_material("HDOS_Gargoyle_Eyes", pbr="emissive", emissive_hex="#F09418", emissive_strength=1.15), arm_obj)
    author_humanoid_4_clips(arm_obj, scale=s, attack_style="slash", heavy=True, hunch_pitch=14.0)

    # Layer dramatic stone bat-wing flapping directly onto all 4 Gargoyle clips!
    wing_anim_keys = {
        "idle":   [(0, -6, 6), (36, 12, -12), (72, -6, 6)],
        "walk":   [(0, -10, 10), (21, 18, -18), (42, -10, 10)],
        "attack": [(0, -6, 6), (10, 28, -28), (18, -22, 22), (30, -6, 6)],
        "death":  [(0, -6, 6), (26, -34, 34), (48, -34, 34)],
    }
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="POSE")
    for cname, wframes in wing_anim_keys.items():
        act = bpy.data.actions.get(cname)
        if act is None:
            continue
        arm_obj.animation_data.action = act
        if hasattr(arm_obj.animation_data, "action_slot") and len(act.slots) > 0:
            arm_obj.animation_data.action_slot = act.slots[0]
        for fr, wl, wr in wframes:
            set_pose_armature_rot(arm_obj, "Wing_L_Upper", 0.0, wl, wl * 0.6, fr)
            set_pose_armature_rot(arm_obj, "Wing_R_Upper", 0.0, wr, wr * 0.6, fr)

    out = NPC_OUT_DIR / "gargoyle.glb"
    export_glb(out)
    return out


# ==============================================================================
# STRICT GLB VALIDATOR (POSITION, NORMAL, COLOR_0, JOINTS_0, WEIGHTS_0, skins, 4 clips, 0 NaNs!)
# ==============================================================================
TYPE_COUNT = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT2": 4, "MAT3": 9, "MAT4": 16}


def validate_rigged_glb(path: Path, expect_clips=("idle", "walk", "attack", "death")):
    data = path.read_bytes()
    assert len(data) >= 20, f"{path.name}: file too small"
    magic, version, length = struct.unpack_from("<4sII", data, 0)
    assert magic == b"glTF" and version == 2, f"{path.name}: invalid GLB header"
    jlen, jtype = struct.unpack_from("<I4s", data, 12)
    assert jtype == b"JSON", f"{path.name}: missing JSON chunk"
    gltf = json.loads(data[20 : 20 + jlen].decode("utf-8"))

    bin_offset = 20 + jlen
    bin_data = b""
    if bin_offset + 8 <= len(data):
        blen, btype = struct.unpack_from("<I4s", data, bin_offset)
        if btype == b"BIN\x00":
            bin_data = data[bin_offset + 8 : bin_offset + 8 + blen]

    accessors = gltf.get("accessors", [])
    bviews = gltf.get("bufferViews", [])
    for ai, acc in enumerate(accessors):
        if acc.get("componentType") == 5126 and "bufferView" in acc:
            bv = bviews[acc["bufferView"]]
            stride = bv.get("byteStride", 0)
            ncomp = TYPE_COUNT[acc["type"]]
            elem_bytes = 4 * ncomp
            base = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
            step = stride if stride else elem_bytes
            for i in range(acc["count"]):
                vals = struct.unpack_from(f"<{ncomp}f", bin_data, base + i * step)
                for fv in vals:
                    if math.isnan(fv) or math.isinf(fv):
                        raise AssertionError(f"{path.name}: NaN/Inf in accessor {ai} idx {i}")

    total_tris = 0
    total_verts = 0
    mesh_names = []
    min_xyz = [1e9, 1e9, 1e9]
    max_xyz = [-1e9, -1e9, -1e9]

    required_attrs = ("POSITION", "NORMAL", "COLOR_0", "JOINTS_0", "WEIGHTS_0")
    for m in gltf.get("meshes", []):
        mesh_names.append(m.get("name", ""))
        for prim in m.get("primitives", []):
            attrs = prim.get("attributes", {})
            for req in required_attrs:
                assert req in attrs, f"{path.name}: mesh '{m.get('name')}' missing required attribute '{req}' (got {list(attrs.keys())})"
            pos_acc = accessors[attrs["POSITION"]]
            total_verts += pos_acc["count"]
            if "min" in pos_acc and "max" in pos_acc:
                for k in range(3):
                    min_xyz[k] = min(min_xyz[k], pos_acc["min"][k])
                    max_xyz[k] = max(max_xyz[k], pos_acc["max"][k])
            total_tris += (accessors[prim["indices"]]["count"] if "indices" in prim else pos_acc["count"]) // 3

    skins = gltf.get("skins", [])
    assert len(skins) >= 1, f"{path.name}: expected rigged skin!"
    nodes = gltf.get("nodes", [])
    joint_names = [nodes[ji].get("name", "") for ji in skins[0].get("joints", [])]
    assert len(joint_names) >= 10, f"{path.name}: too few joints ({len(joint_names)})"

    anims = gltf.get("animations", [])
    anim_names = [a.get("name", "") for a in anims]
    clip_durations = {}
    for a in anims:
        aname = a.get("name", "")
        assert len(a.get("channels", [])) > 0, f"{path.name}: clip '{aname}' has 0 channels"
        max_t = 0.0
        for samp in a.get("samplers", []):
            inp = accessors[samp["input"]]
            if "max" in inp and inp["max"]:
                max_t = max(max_t, float(inp["max"][0]))
        clip_durations[aname] = round(max_t, 3)

    for cname in expect_clips:
        assert cname in anim_names, f"{path.name}: missing required clip '{cname}' (found {anim_names})"
        assert clip_durations.get(cname, 0.0) > 0.0, f"{path.name}: clip '{cname}' has 0 duration"

    mat_names = [m.get("name", "") for m in gltf.get("materials", [])]

    return {
        "file": str(path.relative_to(REPO_ROOT / "public")),
        "bytes": len(data),
        "tris": total_tris,
        "verts": total_verts,
        "joints": joint_names,
        "clips": sorted(anim_names),
        "clipDurationsSec": clip_durations,
        "meshes": mesh_names,
        "materials": mat_names,
        "boundsMeters": {
            "width": round(max_xyz[0] - min_xyz[0], 3),
            "height": round(max_xyz[1] - min_xyz[1], 3),
            "depth": round(max_xyz[2] - min_xyz[2], 3),
            "minY": round(min_xyz[1], 3),
            "maxY": round(max_xyz[1], 3),
        },
    }


# ==============================================================================
# OPTIONAL MULTI-ANGLE CYCLES STUDIO VISUAL INSPECTION RENDERER
# ==============================================================================
def render_studio_previews(preview_dir: Path, monster_paths: dict):
    preview_dir.mkdir(parents=True, exist_ok=True)
    print(f"\n=== Rendering Multi-Angle Cycles Studio Previews into {preview_dir} ===")

    def setup_studio(res_x=1440, res_y=860, samples=20):
        clear_scene()
        sc = bpy.context.scene
        sc.render.engine = "CYCLES"
        sc.cycles.device = "CPU"
        sc.cycles.samples = samples
        sc.cycles.use_adaptive_sampling = True
        sc.cycles.max_bounces = 4
        sc.cycles.diffuse_bounces = 2
        sc.cycles.glossy_bounces = 2
        sc.render.resolution_x = res_x
        sc.render.resolution_y = res_y
        sc.render.image_settings.file_format = "PNG"
        sc.view_settings.view_transform = "AgX"

        # Soft HDOS sunlit sky world
        w = bpy.data.worlds.new("StudioWorld")
        sc.world = w
        w.use_nodes = True
        bg = w.node_tree.nodes.get("Background")
        bg.inputs["Color"].default_value = (0.36, 0.44, 0.56, 1.0)
        bg.inputs["Strength"].default_value = 0.75

        # Neutral stone studio floor
        bpy.ops.mesh.primitive_plane_add(size=40.0, location=(0, 0, 0))
        fl = bpy.context.active_object
        fl_mat = bpy.data.materials.new("StudioFloor")
        fl_mat.use_nodes = True
        bsdf = fl_mat.node_tree.nodes.get("Principled BSDF")
        bsdf.inputs["Base Color"].default_value = (0.28, 0.30, 0.27, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.90
        fl.data.materials.append(fl_mat)

        # Warm sunlit key + cool fill + rim sun
        def add_sun(name, energy, color, rot_deg):
            ld = bpy.data.lights.new(name, type="SUN")
            ld.energy = energy
            ld.color = color
            ld.angle = math.radians(3.0)
            lo = bpy.data.objects.new(name, ld)
            lo.rotation_euler = tuple(math.radians(a) for a in rot_deg)
            sc.collection.objects.link(lo)
            return lo

        add_sun("KeySun", 3.4, (1.0, 0.95, 0.86), (48, -18, 32))
        add_sun("FillSun", 1.1, (0.76, 0.88, 1.0), (55, 22, -130))
        add_sun("RimSun", 1.3, (1.0, 0.92, 0.80), (35, 0, 180))

        cam_d = bpy.data.cameras.new("StudioCam")
        cam_d.lens = 45.0
        cam_o = bpy.data.objects.new("StudioCam", cam_d)
        sc.collection.objects.link(cam_o)
        sc.camera = cam_o
        return sc, cam_o

    def point_cam(cam_o, pos, target):
        cam_o.location = Vector(pos)
        direction = Vector(target) - Vector(pos)
        cam_o.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    def import_glb_placed(glb_path: Path, loc=(0, 0, 0), yaw_deg=0.0, clip_name=None, frame=0):
        before_objs = set(bpy.data.objects)
        before_acts = set(bpy.data.actions)
        bpy.ops.import_scene.gltf(filepath=str(glb_path))
        new_objs = [o for o in bpy.data.objects if o not in before_objs]
        new_acts = [a for a in bpy.data.actions if a not in before_acts]
        roots = [o for o in new_objs if o.parent is None]
        arm = next((o for o in new_objs if o.type == "ARMATURE"), None)
        if arm is not None and clip_name is not None:
            # Blender glTF importer names actions either "<clip>" or "<ArmatureName>_<clip>" or via NLA strips!
            act = None
            if arm.animation_data and arm.animation_data.nla_tracks:
                for tr in arm.animation_data.nla_tracks:
                    if tr.name == clip_name or tr.name.startswith(clip_name + "."):
                        if len(tr.strips) > 0 and tr.strips[0].action is not None:
                            act = tr.strips[0].action
                            break
            if act is None:
                for a in new_acts:
                    if a.name == clip_name or a.name.startswith(clip_name + ".") or a.name.endswith("_" + clip_name):
                        act = a
                        break
            if act is not None:
                if arm.animation_data is None:
                    arm.animation_data_create()
                for tr in list(arm.animation_data.nla_tracks):
                    arm.animation_data.nla_tracks.remove(tr)
                arm.animation_data.action = act
                if hasattr(act, "slots") and len(act.slots) > 0:
                    arm.animation_data.action_slot = act.slots[0]
                bpy.context.scene.frame_set(frame)
                deps = bpy.context.evaluated_depsgraph_get()
                arm_eval = arm.evaluated_get(deps)
                snap = {pb.name: pb.matrix_basis.copy() for pb in arm_eval.pose.bones}
                arm.animation_data_clear()
                for pb in arm.pose.bones:
                    pb.matrix_basis = snap[pb.name]
                bpy.context.view_layer.update()
        holder = bpy.data.objects.new(f"Holder_{glb_path.stem}", None)
        bpy.context.scene.collection.objects.link(holder)
        holder.location = Vector(loc)
        holder.rotation_euler = (0.0, 0.0, math.radians(yaw_deg))
        for r in roots:
            r.parent = holder
        return holder

    # 1. FULL 10-MONSTER STUDIO LINEUP (Front 3/4 + Back 3/4 — wide framing catching ALL 10!)
    sc, cam = setup_studio(1680, 920, samples=22)
    cam.data.lens = 35.0
    placements = [
        ("imp",               (-3.6, -1.6, 0.0),  18.0),
        ("giant_frog",        (-1.9, -1.5, 0.0),  18.0),
        ("dwarf",             (-0.1, -1.6, 0.0),  10.0),
        ("zombie",            ( 1.5, -1.6, 0.0), -12.0),
        ("highwayman",        ( 3.1, -1.6, 0.0), -18.0),
        ("white_knight",      (-3.9,  1.2, 0.0),  16.0),
        ("barbarian",         (-2.1,  1.2, 0.0),  12.0),
        ("al_kharid_warrior", (-0.3,  1.2, 0.0),   4.0),
        ("count_draynor",     ( 1.5,  1.2, 0.0), -12.0),
        ("elvarg_dragon",     ( 4.1,  1.4, 0.0), -34.0),
    ]
    for mid, loc, yaw in placements:
        import_glb_placed(monster_paths[mid], loc=loc, yaw_deg=yaw)

    point_cam(cam, (0.3, -10.8, 3.4), (0.3, 0.1, 0.95))
    sc.render.filepath = str(preview_dir / "lineup_front.png")
    bpy.ops.render.render(write_still=True)

    point_cam(cam, (0.3, 11.2, 3.6), (0.3, 0.0, 0.95))
    sc.render.filepath = str(preview_dir / "lineup_back.png")
    bpy.ops.render.render(write_still=True)

    # 2. CLOSE-UP HERO SHOWCASE: 5 WARRIORS (Highwayman, Dwarf, White Knight, Barbarian, Al Kharid Warrior)
    sc, cam = setup_studio(1600, 760, samples=24)
    cam.data.lens = 36.0
    for mid, x, yaw in (
        ("highwayman",        -3.2,  18.0),
        ("dwarf",             -1.6,  14.0),
        ("white_knight",       0.0,  10.0),
        ("barbarian",          1.6, -12.0),
        ("al_kharid_warrior",  3.2, -18.0),
    ):
        import_glb_placed(monster_paths[mid], loc=(x, 0.0, 0.0), yaw_deg=yaw, clip_name="idle", frame=0)
    point_cam(cam, (0.0, -7.2, 1.55), (0.0, 0.0, 0.96))
    sc.render.filepath = str(preview_dir / "hero_warriors.png")
    bpy.ops.render.render(write_still=True)

    # 3. LIVE ACTION-POSE HERO SHOWCASE: Imp crouch, Frog mid-leap, Zombie shamble, Count Draynor bat-wing flare, Elvarg FIRE BREATH!
    sc, cam = setup_studio(1680, 860, samples=24)
    cam.data.lens = 35.0
    import_glb_placed(monster_paths["imp"],           loc=(-4.0, -0.5, 0.0), yaw_deg=22.0,  clip_name="idle",   frame=18)
    import_glb_placed(monster_paths["giant_frog"],    loc=(-2.4, -0.4, 0.0), yaw_deg=26.0,  clip_name="attack", frame=10)
    import_glb_placed(monster_paths["zombie"],        loc=(-0.7, -0.3, 0.0), yaw_deg=18.0,  clip_name="walk",   frame=0)
    import_glb_placed(monster_paths["count_draynor"], loc=( 1.1, -0.2, 0.0), yaw_deg=-10.0, clip_name="attack", frame=9)
    import_glb_placed(monster_paths["elvarg_dragon"], loc=( 3.7,  0.2, 0.0), yaw_deg=-48.0, clip_name="attack", frame=18)
    point_cam(cam, (0.2, -9.2, 2.55), (0.2, -0.1, 1.05))
    sc.render.filepath = str(preview_dir / "hero_creatures_action.png")
    bpy.ops.render.render(write_still=True)

    # 4. DEDICATED ELVARG GREEN DRAGON BOSS MULTI-ANGLE TURNTABLE (Full 3.2m Rest Profile + Roaring Fire-Breath Attack!)
    sc, cam = setup_studio(1600, 820, samples=26)
    cam.data.lens = 35.0
    import_glb_placed(monster_paths["elvarg_dragon"], loc=(-2.4, 0.0, 0.0), yaw_deg=-52.0, clip_name="idle",   frame=0)
    import_glb_placed(monster_paths["elvarg_dragon"], loc=( 2.4, 0.0, 0.0), yaw_deg= 54.0, clip_name="attack", frame=18)
    point_cam(cam, (0.0, -9.4, 2.70), (0.0, 0.0, 1.15))
    sc.render.filepath = str(preview_dir / "elvarg_showcase.png")
    bpy.ops.render.render(write_still=True)
    print(f"  Rendered 5 studio preview PNGs in {preview_dir}")


# ==============================================================================
# MAIN BUILD, VALIDATE & MANIFEST PIPELINE
# ==============================================================================
def build_all():
    NPC_OUT_DIR.mkdir(parents=True, exist_ok=True)

    builders_original = [
        ("imp",               build_imp_glb),
        ("giant_frog",        build_giant_frog_glb),
        ("highwayman",        build_highwayman_glb),
        ("dwarf",             build_dwarf_glb),
        ("white_knight",      build_white_knight_glb),
        ("barbarian",         build_barbarian_glb),
        ("al_kharid_warrior", build_al_kharid_warrior_glb),
        ("count_draynor",     build_count_draynor_glb),
        ("elvarg_dragon",     build_elvarg_dragon_glb),
        ("zombie",            build_zombie_glb),
    ]
    builders_wave1 = [
        ("duck",              build_duck_glb),
        ("frog",              build_frog_glb),
        ("seagull",           build_seagull_glb),
        ("unicorn",           build_unicorn_glb),
        ("bear",              build_bear_glb),
        ("minotaur",          build_minotaur_glb),
        ("wolf",              build_wolf_glb),
        ("flesh_crawler",     build_flesh_crawler_glb),
        ("catablepon",        build_catablepon_glb),
        ("ankou",             build_ankou_glb),
        ("ghost",             build_ghost_glb),
        ("hobgoblin",         build_hobgoblin_glb),
        ("black_knight",      build_black_knight_glb),
        ("ice_warrior",       build_ice_warrior_glb),
        ("ogress",            build_ogress_glb),
    ]
    builders_wave4 = [
        ("king_black_dragon", build_king_black_dragon_glb),
        ("blue_dragon",       build_blue_dragon_glb),
        ("giant_mole",        build_giant_mole_glb),
        ("cyclops",           build_cyclops_glb),
        ("barrows_brother",   build_barrows_brother_glb),
        ("hellhound",         build_hellhound_glb),
    ]
    builders_wave6 = [
        ("tztok_jad",         build_tztok_jad_glb),
        ("general_graardor",  build_general_graardor_glb),
        ("abyssal_demon",     build_abyssal_demon_glb),
        ("gargoyle",          build_gargoyle_glb),
    ]
    wave1_only = "--wave1-only" in sys.argv
    wave4_only = "--wave4-only" in sys.argv
    wave6_only = "--wave6-only" in sys.argv
    only_arg = next((a.split("=", 1)[1] for a in sys.argv if a.startswith("--only=")), None)
    all_builders = builders_original + builders_wave1 + builders_wave4 + builders_wave6
    if only_arg:
        wanted = {k.strip() for k in only_arg.split(",") if k.strip()}
        builders = [(k, fn) for k, fn in all_builders if k in wanted]
        assert builders, f"No builders matched --only={only_arg}"
    elif wave6_only:
        builders = builders_wave6
    elif wave4_only:
        builders = builders_wave4
    elif wave1_only:
        builders = builders_wave1
    else:
        builders = all_builders

    manifest = {
        "version": 2,
        "pack": "monsters_extended",
        "style": "HDOS (2008-2010 Smooth-Shaded PBR + Gleaming Metal)",
        "fps": FPS,
        "tickFrames": TICK_FRAMES,
        "creaseAngleDeg": CREASE_ANGLE_DEG,
        "worldScale": "1 OSRS tile = 1.0m, human height = 1.75m, glTF +Y up / +Z forward / +X left",
        "materialConvention": {
            "vertexColors": "COLOR_0 sRGB (BYTE_COLOR CORNER)",
            "threeMaterial": "MeshStandardMaterial({ vertexColors: true }) preserving GLTF metalness/roughness/emissive & smooth normals",
            "metalPbr": {"metalness": 0.78, "roughness": 0.26},
            "goldPbr": {"metalness": 0.84, "roughness": 0.22},
            "scalesPbr": {"metalness": 0.06, "roughness": 0.50},
            "amphibianPbr": {"metalness": 0.04, "roughness": 0.44},
            "mattePbr": {"metalness": 0.0, "roughness": 0.84},
        },
        "npcs": {},
    }

    print(f"=== Building {len(builders)} HDOS Smooth-Shaded Rigged & Animated Monsters & Critters ===")
    monster_paths = {}
    total_tris = 0
    total_bytes = 0

    for npc_id, fn in builders:
        p = fn()
        st = validate_rigged_glb(p, expect_clips=("idle", "walk", "attack", "death"))
        monster_paths[npc_id] = p
        total_tris += st["tris"]
        total_bytes += st["bytes"]
        b = st["boundsMeters"]
        manifest["npcs"][npc_id] = {
            "path": "/" + st["file"],
            "bytes": st["bytes"],
            "tris": st["tris"],
            "verts": st["verts"],
            "bones": st["joints"],
            "clips": st["clips"],
            "clipDurationsSec": st["clipDurationsSec"],
            "boundsMeters": b,
            "materials": st["materials"],
        }
        print(
            f"  OK {npc_id:18s}.glb | {st['tris']:5d} tris | {len(st['joints']):2d} bones | "
            f"{len(st['clips'])} clips | W={b['width']:.2f} H={b['height']:.2f} L={b['depth']:.2f} "
            f"(minY={b['minY']:+.3f}) | {st['bytes']//1024:3d} KB"
        )

    # Merge into manifest_extended.json (preserving all extended entries even under --wave*-only or --only=!)
    manifest_path = NPC_OUT_DIR / "manifest_extended.json"
    if (only_arg or wave1_only or wave4_only or wave6_only) and manifest_path.exists():
        prev_ext = json.loads(manifest_path.read_text(encoding="utf-8"))
        merged = dict(prev_ext.get("npcs", {}))
        merged.update(manifest["npcs"])
        manifest["npcs"] = dict(sorted(merged.items()))
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")

    # Sync ALL public/assets/models/npcs/*.glb into public/assets/models/characters/manifest.json!
    char_manifest_path = REPO_ROOT / "public" / "assets" / "models" / "characters" / "manifest.json"
    if char_manifest_path.exists():
        cm = json.loads(char_manifest_path.read_text(encoding="utf-8"))
        npcs_map = cm.get("npcs", {})
        for p in sorted(NPC_OUT_DIR.glob("*.glb")):
            nid = p.stem
            if nid in manifest["npcs"]:
                e = manifest["npcs"][nid]
                npcs_map[nid] = {
                    "path": e["path"],
                    "bytes": e["bytes"],
                    "tris": e["tris"],
                    "bones": e["bones"],
                    "clips": e["clips"],
                }
            elif nid not in npcs_map:
                st = validate_rigged_glb(p, expect_clips=("idle", "walk", "attack", "death"))
                npcs_map[nid] = {
                    "path": "/" + st["file"],
                    "bytes": st["bytes"],
                    "tris": st["tris"],
                    "bones": st["joints"],
                    "clips": st["clips"],
                }
        cm["npcs"] = dict(sorted(npcs_map.items()))
        char_manifest_path.write_text(json.dumps(cm, indent=2) + "\n", encoding="utf-8")
        print(f"  Synced characters/manifest.json -> {len(cm['npcs'])} total NPC/monster GLBs!")

    print(
        f"\n=== ALL {len(builders)} MONSTERS VALIDATED (0 NaNs, 0 errors)! ===\n"
        f"Total built: {len(builders)} GLBs | {total_tris:,} tris | {total_bytes/1024.0:.1f} KB\n"
        f"Manifest: {manifest_path}"
    )

    # Parse optional --preview <dir> CLI flag after Blender's "--" separator
    if "--" in sys.argv:
        extra = sys.argv[sys.argv.index("--") + 1 :]
        if "--preview" in extra:
            idx = extra.index("--preview")
            pdir = Path(extra[idx + 1]) if idx + 1 < len(extra) else Path("/tmp/monster_previews")
            render_studio_previews(pdir, monster_paths)


if __name__ == "__main__":
    build_all()
